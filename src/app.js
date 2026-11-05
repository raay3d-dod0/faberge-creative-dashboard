// Request handler shared by the local server (src/server.js) and the Vercel function (api/index.js).
// Data is re-read from the APIs when it is older than REFRESH_MINUTES, so a new week appears by itself.
import fs from 'node:fs';
import path from 'node:path';
import { config, missingKeys } from './config.js';
import { buildSnapshot, DEFAULT_MODEL } from './store.js';
import { periodNumbers, weekly, breakdowns, dailyTotals, attributionModels } from './report.js';
import { settingsView, saveConnection, testConnection, saveAi, summary as aiSummary, ai } from './settings.js';
import crypto from 'node:crypto';
const sameToken = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const allowedHosts = () => new Set(['localhost', '127.0.0.1', '[::1]', ...(process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)]);

let snap = null;
let building = null;
let lastError = null;

export async function refresh() {
  if (building) return building;
  building = buildSnapshot()
    .then((s) => {
      const failed = Object.entries(s.status).filter(([, v]) => !v.ok);
      // Keep the previous snapshot if every main source failed this time.
      if (!snap || failed.length < Object.keys(s.status).length / 2) snap = s;
      lastError = failed.length ? failed.map(([k, v]) => `${k}: ${v.error}`).join('; ') : null;
      console.log(`[refresh] ${s.creatives.size} creatives, data ${s.dataStart}..${s.dataThrough}, ${s.buildMs} ms${failed.length ? `, ${failed.length} source errors` : ''}`);
      return snap;
    })
    .catch((e) => { lastError = String(e.message || e); console.error('[refresh] failed', lastError); return snap; })
    .finally(() => { building = null; });
  return building;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

function info(s) {
  return {
    label: s.label, builtAt: s.builtAt, timezone: s.timezone, currency: s.currency, dataStart: s.dataStart, dataThrough: s.dataThrough,
    accountToday: s.accountToday, weeks: s.weeks, channels: s.channels, stages: s.stages, twModels: s.twModels, defaultModel: DEFAULT_MODEL,
    status: s.status, sources: s.sources, lastError, refreshMinutes: config.refreshMinutes, aiEnabled: !!(ai.enabled && ai.provider), aiProvider: ai.provider || null,
    creatives: [...s.creatives.values()],
  };
}

export function ensureFresh() {
  const age = snap ? Date.now() - new Date(snap.builtAt).getTime() : Infinity;
  if (age > config.refreshMinutes * 60 * 1000) {
    const p = refresh();
    if (!snap) return p; // first load: wait
  }
  return Promise.resolve(snap);
}

function readJson(req) { return new Promise((ok, bad) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e6) bad(new Error('Too large')); }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { bad(e); } }); }); }

/**
 * MCP over HTTP (Streamable HTTP, stateless, JSON responses) at /mcp, for hosted use from Claude, ChatGPT and other clients.
 * Needs MCP_TOKEN: sent as "Authorization: Bearer <token>", or as the last part of the URL (/mcp/<token>) for clients
 * whose connector screen only takes a URL. Without MCP_TOKEN it only answers on localhost.
 */
async function mcpHttp(req, res, u) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase());
  const want = process.env.MCP_TOKEN || '';
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || decodeURIComponent(u.pathname.slice('/mcp/'.length));
  if (want ? !sameToken(given, want) : !local) { res.writeHead(401, { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer' }); return res.end(JSON.stringify({ error: want ? 'MCP token required.' : 'Set MCP_TOKEN to use the MCP endpoint on a hosted deployment.' })); }
  const origin = req.headers.origin;
  if (origin) { let oh = ''; try { oh = new URL(origin).host; } catch { /* bad origin */ } if (oh !== req.headers.host && !allowedHosts().has(oh.replace(/:\d+$/, '').toLowerCase())) return send(res, 403, { error: 'Origin not allowed.' }); }
  if (req.method === 'GET' || req.method === 'DELETE') { res.writeHead(405, { Allow: 'POST' }); return res.end(); }
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  let body; try { body = await readJson(req); } catch { return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  const { handleMessage } = await import('../mcp/protocol.js');
  const msgs = Array.isArray(body) ? body : [body];
  const out = (await Promise.all(msgs.map((m) => handleMessage(m)))).filter(Boolean);
  if (!out.length) { res.writeHead(202); return res.end(); }
  return send(res, 200, Array.isArray(body) ? out : out[0]);
}

export async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/mcp' || u.pathname.startsWith('/mcp/')) return await mcpHttp(req, res, u);
    if (u.pathname.startsWith('/api/') || u.pathname === '/healthz') await ensureFresh();
    if (u.pathname === '/healthz') return send(res, 200, { ok: !!snap, dataThrough: snap?.dataThrough, builtAt: snap?.builtAt, lastError });
    if (u.pathname.startsWith('/api/')) {
      if (!snap) await refresh();
      if (!snap) return send(res, 503, { error: lastError || 'Data not loaded yet' });
      const q = Object.fromEntries(u.searchParams);
      const model = q.model || DEFAULT_MODEL.model; const window = q.window || DEFAULT_MODEL.window;
      if (u.pathname === '/api/info') return send(res, 200, info(snap));
      if (u.pathname === '/api/refresh' && req.method === 'POST') { await refresh(); return send(res, 200, { builtAt: snap.builtAt, dataThrough: snap.dataThrough, lastError }); }
      if (u.pathname === '/api/numbers') {
        const [cur, prev] = await Promise.all([
          periodNumbers(snap, q.start, q.end, model, window),
          q.cstart ? periodNumbers(snap, q.cstart, q.cend, model, window) : null,
        ]);
        return send(res, 200, { builtAt: snap.builtAt, model, window, current: cur, compare: prev });
      }
      if (u.pathname === '/api/daily' && req.method === 'POST') {
        const body = await new Promise((ok, bad) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 2e6) bad(new Error('Too large')); }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { bad(e); } }); });
        const keys = Array.isArray(body.keys) ? body.keys.map(String) : [...snap.creatives.keys()];
        const [cur, cmp] = await Promise.all([
          dailyTotals(snap, body.start, body.end, keys, model, window),
          body.cstart ? dailyTotals(snap, body.cstart, body.cend, keys, model, window) : null,
        ]);
        return send(res, 200, { current: cur, compare: cmp });
      }
      if (u.pathname === '/api/weekly') return send(res, 200, await weekly(snap, model, window));
      if (u.pathname === '/api/settings' && req.method === 'GET') return send(res, 200, settingsView(snap.status));
      if (u.pathname.startsWith('/api/settings/') || u.pathname === '/api/ai/summary') {
        // Settings can only be changed by the dashboard itself: same-origin JSON POST, plus SETTINGS_TOKEN when one is set.
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
        if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON' });
        const origin = req.headers.origin || (req.headers.referer ? new URL(req.headers.referer).origin : null);
        const hostName = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
        if (!origin || new URL(origin).host !== req.headers.host || !allowedHosts().has(hostName)) return send(res, 403, { error: 'Settings can only be changed from the dashboard page on an allowed host (localhost, or ALLOWED_HOSTS).' });
        if (process.env.SETTINGS_TOKEN && !sameToken(req.headers['x-settings-token'], process.env.SETTINGS_TOKEN)) return send(res, 401, { error: 'Settings token required.' });
        const body = await readJson(req);
        try {
          if (u.pathname === '/api/settings/test') return send(res, 200, await testConnection(body.key, String(body.value || '').trim()));
          if (u.pathname === '/api/settings/connection') { const r = await saveConnection(body.key, String(body.value || '').trim()); refresh(); return send(res, 200, r); }
          if (u.pathname === '/api/settings/ai') return send(res, 200, await saveAi(body));
          if (u.pathname === '/api/ai/summary') return send(res, 200, await aiSummary(body.facts || {}, String(body.kind || 'report').slice(0, 20)));
        } catch (e) { return send(res, 400, { error: String(e.message || e).replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***') }); }
      }
      if (u.pathname === '/api/breakdowns') return send(res, 200, await breakdowns(snap, q.start, q.end));
      if (u.pathname === '/api/attribution-models') return send(res, 200, await attributionModels(snap, q.start, q.end, window));
      return send(res, 404, { error: 'Not found' });
    }
    // static files
    const file = path.join(config.root, 'public', u.pathname === '/' ? 'index.html' : path.normalize(u.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(path.join(config.root, 'public'))) return send(res, 403, 'Forbidden', 'text/plain');
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
}

const missing = missingKeys();
if (missing.length) console.warn(`Missing settings: ${missing.join(', ')} — copy .env.example to .env and fill them in.`);
