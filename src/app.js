// Request handler shared by the local server (src/server.js) and the Vercel function (api/index.js).
// Data comes from storage (src/persist.js): a scheduled refresh reads the four APIs and saves the result, and every
// request, dashboard copy and MCP server only reads what was saved. That keeps the APIs from being called again and again.
import fs from 'node:fs';
import path from 'node:path';
import { config, missingKeys } from './config.js';
import { buildSnapshot, DEFAULT_MODEL } from './store.js';
import { periodNumbers, weekly, breakdowns, dailyTotals, attributionModels, precompute } from './report.js';
import { loadStored, saveSnapshot, storedVersion, withRefreshLock, storageName, lastAttemptAt } from './persist.js';
import { settingsView, saveConnection, testConnection, saveAi, summary as aiSummary, ai } from './settings.js';
import crypto from 'node:crypto';
const sameToken = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const allowedHosts = () => new Set(['localhost', '127.0.0.1', '[::1]', ...(process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)]);

let snap = null;
let refreshing = null;
let loading = null;
let lastError = null;
let lastCheck = 0;
let lastRefresh = null; // { at, ok, saved, note }

/** Sources without which numbers would be silently wrong (a missing one shows as zero spend or zero orders). */
const CORE = ['meta.ads', 'meta.insights', 'google.ads', 'google.adDaily', 'google.assetGroups', 'google.assetGroupDaily', 'tw.daily'];

/**
 * Read the four APIs once and save the result. Only the schedule (hourly), the refresh button (at most every
 * 5 minutes) or a first run with nothing stored call this. A result with a core source missing is never saved:
 * the last complete data stays in use and the next scheduled run tries again.
 */
export async function refreshAndStore({ reason = 'schedule' } = {}) {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const out = await withRefreshLock(async () => {
      const prev = snap || await loadStored().catch(() => null);
      const s = await buildSnapshot();
      const failed = Object.entries(s.status).filter(([, v]) => !v.ok);
      const coreFailed = failed.map(([k]) => k).filter((k) => CORE.includes(k));
      const why = failed.map(([k, v]) => `${k}: ${v.error}`).join('; ');
      if (coreFailed.length) {
        if (prev && !prev.incomplete) { snap = prev; lastError = `Kept the stored data from ${prev.builtAt}: ${coreFailed.join(', ')} did not answer this refresh (${why})`; return { ok: false, saved: false, kept: prev.builtAt, coreFailed }; }
        s.incomplete = coreFailed; s.extras = new Map(); snap = s; lastError = why;
        return { ok: false, saved: false, kept: null, coreFailed }; // shown with a warning, never saved
      }
      s.incomplete = null; s.extras = new Map();
      const saved = await saveSnapshot(s, prev?.builtAt); // save first, so the data is safe even if the extras run out of time
      snap = s; lastError = failed.length ? why : null;
      const pre = await precompute(s);
      if (saved) await saveSnapshot(s, null);
      return { ok: true, saved, precomputed: pre };
    });
    if (out.locked) { await reloadFromStore(true); return { ok: true, skipped: `another copy is refreshing (${out.by}, since ${out.since})` }; }
    const r = out.result;
    lastRefresh = { at: new Date().toISOString(), reason, ...r };
    console.log(`[refresh:${reason}] ${snap ? `${snap.creatives.size} creatives, data ${snap.dataStart}..${snap.dataThrough}` : 'no data'}${r.saved ? `, saved to ${storageName()}` : ''}${r.precomputed ? `, ${r.precomputed.done} lookups stored${r.precomputed.failed ? ` (${r.precomputed.failed} failed)` : ''}` : ''}${r.coreFailed ? `, NOT saved: ${r.coreFailed.join(', ')} missing${r.kept ? `; kept ${r.kept}` : ''}` : ''}`);
    return r;
  })().catch((e) => { lastError = String(e.message || e); console.error('[refresh] failed', lastError); return { ok: false, error: lastError }; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Load whatever is stored if it changed since we last looked (checked at most once a minute). */
async function reloadFromStore(force = false) {
  if (loading) return loading;
  if (!force && snap && Date.now() - lastCheck < 60000) return snap;
  lastCheck = Date.now();
  loading = (async () => {
    const v = await storedVersion().catch(() => null);
    if (v && snap && v === snap.storedVersion) return snap;
    const s = await loadStored().catch((e) => { console.error('[persist] read failed', e.message); return null; });
    if (s && (!snap || snap.incomplete || s.builtAt >= snap.builtAt)) snap = s;
    return snap;
  })().finally(() => { loading = null; });
  return loading;
}

/** Data for a request: stored data, never a fresh API read, unless nothing has ever been stored. */
export async function ensureFresh() {
  await reloadFromStore();
  if (!snap) await refreshAndStore({ reason: 'first run' });
  return snap;
}
export const refresh = ensureFresh; // kept for callers that only want data ready
export const status = () => ({ storage: storageName(), lastRefresh, builtAt: snap?.builtAt || null });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

function info(s) {
  return {
    label: s.label, builtAt: s.builtAt, timezone: s.timezone, currency: s.currency, dataStart: s.dataStart, dataThrough: s.dataThrough,
    accountToday: s.accountToday, weeks: s.weeks, channels: s.channels, stages: s.stages, twModels: s.twModels, defaultModel: DEFAULT_MODEL,
    status: s.status, sources: s.sources, lastError, incomplete: s.incomplete || null, refreshMinutes: process.env.VERCEL ? 60 : config.refreshMinutes, storage: storageName(), aiEnabled: !!(ai.enabled && ai.provider), aiProvider: ai.provider || null, mcpPublic: process.env.MCP_PUBLIC === '1',
    creatives: [...s.creatives.values()],
  };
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
  // MCP_PUBLIC=1 opens /mcp to anyone (read-only, the same sandbox data the public dashboard shows), so judges can paste the link
  // from the Connect AI page; a token is then optional. Custom lookups stay capped per hour, so it cannot drive the APIs.
  const open = process.env.MCP_PUBLIC === '1';
  if (!open && (want ? !sameToken(given, want) : !local)) { res.writeHead(401, { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer' }); return res.end(JSON.stringify({ error: want ? 'MCP token required.' : 'Set MCP_TOKEN to use the MCP endpoint on a hosted deployment.' })); }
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
    if (u.pathname === '/healthz') return send(res, 200, { ok: !!snap && !snap.incomplete, dataThrough: snap?.dataThrough, builtAt: snap?.builtAt, incomplete: snap?.incomplete || null, storage: storageName(), lastRefresh, lastError });
    if (u.pathname === '/api/cron/refresh') {
      // Called by the hourly GitHub job (Authorization: Bearer CRON_SECRET). The only regular caller of the APIs on Vercel.
      if (!process.env.CRON_SECRET || !sameToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), process.env.CRON_SECRET)) return send(res, 401, { error: 'Refresh needs the CRON_SECRET.' });
      const r = await refreshAndStore({ reason: 'schedule' });
      return send(res, r.ok ? 200 : 503, { ...r, builtAt: snap?.builtAt, dataThrough: snap?.dataThrough, storage: storageName() });
    }
    if (u.pathname.startsWith('/api/')) {
      if (!snap) await refresh();
      if (!snap) return send(res, 503, { error: lastError || 'Data not loaded yet' });
      const q = Object.fromEntries(u.searchParams);
      const model = q.model || DEFAULT_MODEL.model; const window = q.window || DEFAULT_MODEL.window;
      if (u.pathname === '/api/info') return send(res, 200, info(snap));
      if (u.pathname === '/api/refresh' && req.method === 'POST') {
        // The refresh button. Same gate as Settings (from the dashboard page on an allowed host, plus SETTINGS_TOKEN when
        // one is set). It reads the APIs at most once every 5 minutes across all copies, counting failed attempts too;
        // otherwise it just reloads what is stored.
        const origin = req.headers.origin || (req.headers.referer ? new URL(req.headers.referer).origin : null);
        const hostName = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
        let originHost = ''; try { originHost = origin ? new URL(origin).host : ''; } catch { /* bad origin */ }
        if (!origin || originHost !== req.headers.host || !allowedHosts().has(hostName)) return send(res, 403, { error: 'The refresh button only works from the dashboard page on an allowed host (localhost, or ALLOWED_HOSTS). The data refreshes itself every hour.' });
        if (process.env.SETTINGS_TOKEN && !sameToken(req.headers['x-settings-token'], process.env.SETTINGS_TOKEN)) return send(res, 401, { error: 'Settings token required.' });
        const last = Math.max(await lastAttemptAt() || 0, snap ? new Date(snap.builtAt).getTime() : 0, lastRefresh ? Date.parse(lastRefresh.at) : 0);
        const r = Date.now() - last > 5 * 60 * 1000 ? await refreshAndStore({ reason: 'button' }) : (await reloadFromStore(true), { ok: true, skipped: 'a refresh ran less than 5 minutes ago' });
        return send(res, 200, { ...r, builtAt: snap?.builtAt, dataThrough: snap?.dataThrough, lastError });
      }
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
          if (u.pathname === '/api/settings/connection') { const r = await saveConnection(body.key, String(body.value || '').trim()); refreshAndStore({ reason: 'key changed' }); return send(res, 200, r); }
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
    send(res, e.status && e.status < 500 ? e.status : 500, { error: String(e.message || e) });
  }
}

const missing = missingKeys();
if (missing.length) console.warn(`Missing settings: ${missing.join(', ')} — copy .env.example to .env and fill them in.`);
