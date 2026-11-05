// MCP protocol handling shared by both transports: mcp/stdio.js (local) and the /mcp HTTP route in src/app.js (hosted).
// handleMessage takes one parsed JSON-RPC message and returns the response object, or null for a notification.
import { toolList, callTool, LABEL } from './tools.js';
import { APP_URI, APP_META, APP_MIME, appHtml, appResource } from './ui.js';

/** Every tool opens the same interactive view (MCP Apps); hosts without MCP Apps just show the text result. */
/** The data tools only return data. One tool, show_panel, opens the interactive view, and the AI decides when to call it. */
export const UI_TOOLS = new Set(['show_panel']);
const withUi = (t) => (UI_TOOLS.has(t.name) ? { ...t, _meta: { ...(t._meta || {}), ui: { resourceUri: APP_URI } } } : t);

export const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
export const SERVER = { name: 'faberge-creative-dashboard', title: 'Fabergé creative dashboard (Sandbox data)', version: '1.0.0' };
export const INSTRUCTIONS = `${LABEL}. Read-only tools over Fabergé's paid creatives (Meta ads, Google ads, Performance Max asset groups) with Triple Whale attribution and GA4. Start with get_data_status to learn the latest complete Monday–Sunday week. Pick the narrowest tool for the question: for top, best or worst creatives use list_creatives with sort_by, limit and ranked_only; for one creative use get_creative; use get_weekly_report only when the full weekly report is asked for. Answer in text. Call show_panel only when the user wants to see something or a visual is clearly easier than text, with the same arguments, so the panel shows just that. Periods default to that week compared with the previous 4 calendar weeks. Creative names repeat, so always quote the ID. Numbers are identical to the dashboard; where data is missing a tool says why instead of guessing. Say that figures are sandbox data when you report them.`;

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

export async function handleMessage(m) {
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return err(m?.id ?? null, -32600, 'Invalid request');
  const isRequest = m.id !== undefined && m.id !== null;
  try {
    switch (m.method) {
      case 'initialize': {
        const asked = m.params?.protocolVersion;
        return ok(m.id, { protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0], capabilities: { tools: { listChanged: false }, resources: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
      }
      case 'ping': return ok(m.id, {});
      case 'tools/list': return ok(m.id, { tools: toolList().map(withUi) });
      case 'resources/list': return ok(m.id, { resources: [appResource()] });
      case 'resources/templates/list': return ok(m.id, { resourceTemplates: [] });
      case 'resources/read': {
        if (m.params?.uri !== APP_URI) return err(m.id, -32002, `Resource not found: ${m.params?.uri}`);
        return ok(m.id, { contents: [{ uri: APP_URI, mimeType: APP_MIME, text: appHtml(), _meta: APP_META }] });
      }
      case 'tools/call': {
        const name = m.params?.name;
        if (!toolList().some((t) => t.name === name)) return err(m.id, -32602, `Unknown tool "${name}".`);
        const r = await callTool(name, m.params?.arguments || {});
        if (r.error) return ok(m.id, { content: [{ type: 'text', text: r.error }], isError: true });
        // The panel's data is for the panel; the model already has the numbers from the data tool, so it gets a one-line note.
        const text = name === 'show_panel' ? `Showing the ${r.result.panel} panel in the chat (${LABEL}). Same numbers as the data tools; the user can click to change the period, sort or open a creative.` : JSON.stringify(r.result);
        return ok(m.id, { content: [{ type: 'text', text }], structuredContent: { view: name, ...r.result } });
      }
      default:
        if (m.method.startsWith('notifications/')) return null;
        return isRequest ? err(m.id, -32601, `Method not found: ${m.method}`) : null;
    }
  } catch (e) { return isRequest ? err(m.id, -32603, String(e.message || e)) : null; }
}
