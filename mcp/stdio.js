#!/usr/bin/env node
// Local MCP server over standard input/output (newline-delimited JSON-RPC 2.0), no dependencies.
// Claude Desktop or Claude Code starts this script; nothing is hosted. Keys come from .env and never reach the model.
// stdout carries protocol messages only, so every log goes to stderr.
console.log = (...a) => console.error(...a);
console.info = console.log;
const { toolList, callTool, LABEL } = await import('./tools.js');
const { refresh } = await import('../src/app.js');

const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'faberge-creative-dashboard', title: 'Fabergé creative dashboard (Sandbox data)', version: '1.0.0' };
const INSTRUCTIONS = `${LABEL}. Read-only tools over Fabergé's paid creatives (Meta ads, Google ads, Performance Max asset groups) with Triple Whale attribution and GA4. Start with get_data_status to learn the latest complete Monday–Sunday week. Periods default to that week compared with the previous 4 calendar weeks. Creative names repeat, so always quote the ID. Numbers are identical to the dashboard; where data is missing a tool says why instead of guessing. Say that figures are sandbox data when you report them.`;

const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(m) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') { if (m && m.id !== undefined) fail(m.id ?? null, -32600, 'Invalid request'); return; }
  const isRequest = m.id !== undefined && m.id !== null;
  switch (m.method) {
    case 'initialize': {
      const asked = m.params?.protocolVersion;
      return reply(m.id, { protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    }
    case 'notifications/initialized': case 'notifications/cancelled': return;
    case 'ping': return reply(m.id, {});
    case 'tools/list': return reply(m.id, { tools: toolList() });
    case 'tools/call': {
      const name = m.params?.name; const args = m.params?.arguments || {};
      const r = await callTool(name, args);
      if (r.error && r.isInput && !toolList().some((t) => t.name === name)) return fail(m.id, -32602, r.error);
      if (r.error) return reply(m.id, { content: [{ type: 'text', text: r.error }], isError: true });
      return reply(m.id, { content: [{ type: 'text', text: JSON.stringify(r.result) }], structuredContent: r.result });
    }
    default: if (isRequest) fail(m.id, -32601, `Method not found: ${m.method}`);
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { fail(null, -32700, 'Parse error'); continue; }
    for (const one of Array.isArray(msg) ? msg : [msg]) handle(one).catch((e) => { if (one?.id != null) fail(one.id, -32603, String(e.message || e)); });
  }
});
process.stdin.on('end', () => process.exit(0));
refresh(); // start reading the APIs now so the first question is fast
console.error('[mcp] Fabergé creative dashboard MCP server ready on stdio (Sandbox data)');
