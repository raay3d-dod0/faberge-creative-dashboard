// Stored data: the snapshot read from the four APIs is saved once and every copy of the tool (dashboard, Vercel
// instances, MCP servers started by ChatGPT / Claude / Codex) reads it from here instead of calling the APIs.
// - On Vercel: a private Vercel Blob store (needs the store connected to the project: BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN).
// - Anywhere else: files in .cache/ next to the code (never committed), shared by every process on that machine.
// Only a scheduled refresh (hourly GitHub job on Vercel, hourly timer in the local server) or a first run with
// nothing stored reads the APIs. A refresh is saved only when every core source answered.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const MAIN = 'faberge/snapshot.json';
const LOCK = 'faberge/refresh-lock.json';
const LAST = 'faberge/last-refresh-attempt.json';
const extrasName = (builtAt) => `faberge/extras-${String(builtAt).replace(/[^0-9TZ]/g, '')}.json`;

// Maps survive JSON as { __m: [[k, v], ...] }.
const enc = (_k, v) => (v instanceof Map ? { __m: [...v.entries()] } : v);
const dec = (_k, v) => (v && typeof v === 'object' && Array.isArray(v.__m) && Object.keys(v).length === 1 ? new Map(v.__m) : v);
export const serialize = (obj) => JSON.stringify(obj, enc);
export const deserialize = (text) => JSON.parse(text, dec);

// ------------------------------------------------------------------ backends
const fileDir = path.join(config.root, '.cache');
const fileBackend = {
  name: 'file',
  file: (name) => path.join(fileDir, name.replace(/\//g, '__')),
  async read(name) { try { const f = this.file(name); return { text: fs.readFileSync(f, 'utf8'), version: String(fs.statSync(f).mtimeMs) }; } catch { return null; } },
  async version(name) { try { return String(fs.statSync(this.file(name)).mtimeMs); } catch { return null; } },
  async write(name, text) { fs.mkdirSync(fileDir, { recursive: true }); const f = this.file(name); const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, f); },
  async remove(name) { try { fs.unlinkSync(this.file(name)); } catch { /* already gone */ } },
};

let blobSdk = null;
const sdk = async () => (blobSdk ||= await import('@vercel/blob'));
const streamText = async (stream) => new Response(stream).text();
const blobBackend = {
  name: 'vercel-blob',
  async read(name, { fresh = false } = {}) {
    const { get } = await sdk();
    const r = await get(name, { access: 'private', ...(fresh ? { useCache: false } : {}) }).catch((e) => { if (/not.?found|404/i.test(String(e?.message))) return null; throw e; });
    if (!r || r.statusCode !== 200) return null;
    return { text: await streamText(r.stream), version: r.blob?.etag || r.blob?.uploadedAt || null };
  },
  async version(name) {
    const { head } = await sdk();
    try { const h = await head(name); return h?.etag || String(h?.uploadedAt || '') || null; } catch { return null; }
  },
  async write(name, text) {
    const { put } = await sdk();
    await put(name, text, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 });
  },
  async remove(name) { const { del } = await sdk(); try { await del(name); } catch { /* already gone */ } },
};

const onVercel = !!process.env.VERCEL;
const blobConfigured = !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
/** null = nowhere to store (a Vercel deployment without a Blob store connected): the tool then works from memory as before. */
export const backend = onVercel ? (blobConfigured ? blobBackend : null) : fileBackend;
export const storageName = () => (backend ? backend.name : 'memory only (no Blob store connected)');

// ------------------------------------------------------------------ snapshot
/** The stored snapshot with its saved extras merged in, or null when nothing is stored yet. */
export async function loadStored() {
  if (!backend) return null;
  const main = await backend.read(MAIN);
  if (!main) return null;
  const snap = deserialize(main.text);
  snap.storedVersion = main.version;
  snap.extras = new Map();
  const ex = await backend.read(extrasName(snap.builtAt)).catch(() => null);
  if (ex) { try { snap.extras = deserialize(ex.text); } catch { /* start without extras */ } }
  return snap;
}
export const storedVersion = () => (backend ? backend.version(MAIN) : Promise.resolve(null));

export async function saveSnapshot(snap, previousBuiltAt) {
  if (!backend) return false;
  const { extras, storedVersion: _v, ...rest } = snap;
  await backend.write(MAIN, serialize(rest));
  await saveExtrasNow(snap);
  if (previousBuiltAt && previousBuiltAt !== snap.builtAt) await backend.remove(extrasName(previousBuiltAt));
  snap.storedVersion = await backend.version(MAIN);
  return true;
}

let extrasTimer = null;
async function saveExtrasNow(snap) { if (backend && snap.extras?.size) await backend.write(extrasName(snap.builtAt), serialize(snap.extras)); }
/** On-demand lookups (reach for a custom period, another Triple Whale model, breakdowns) are saved a moment after they arrive. */
export function saveExtrasSoon(snap) {
  if (!backend) return;
  clearTimeout(extrasTimer);
  extrasTimer = setTimeout(() => { saveExtrasNow(snap).catch((e) => console.error('[persist] extras not saved:', e.message)); }, 1500);
  extrasTimer.unref?.();
}

// ------------------------------------------------------------------ one refresh at a time
/** Runs fn only if no other copy is refreshing. The lock lasts longer than the longest refresh (Vercel stops a function after 5 minutes), and only the copy that took it removes it. */
const LOCK_MS = 7 * 60 * 1000;
export async function withRefreshLock(fn) {
  if (!backend) return { result: await fn() };
  const now = Date.now();
  const cur = await (backend === blobBackend ? backend.read(LOCK, { fresh: true }) : backend.read(LOCK)).catch(() => null);
  if (cur) { try { const l = JSON.parse(cur.text); if (l.until > now) return { locked: true, by: l.by, since: l.since }; } catch { /* broken lock: take it */ } }
  const me = `${process.env.VERCEL ? 'vercel' : 'local'}:${process.pid}:${Math.random().toString(36).slice(2, 8)}`;
  await backend.write(LOCK, JSON.stringify({ by: me, since: new Date(now).toISOString(), until: now + LOCK_MS }));
  await backend.write(LAST, JSON.stringify({ at: new Date(now).toISOString(), by: me }));
  try { return { result: await fn() }; } finally {
    const held = await (backend === blobBackend ? backend.read(LOCK, { fresh: true }) : backend.read(LOCK)).catch(() => null);
    let mine = false; try { mine = !!held && JSON.parse(held.text).by === me; } catch { /* unreadable: leave it to expire */ }
    if (mine) await backend.remove(LOCK);
  }
}

/** When any copy last started a refresh (shared, so the refresh button's limit counts failed attempts and every copy). */
export async function lastAttemptAt() {
  if (!backend) return null;
  const r = await (backend === blobBackend ? backend.read(LAST, { fresh: true }) : backend.read(LAST)).catch(() => null);
  try { return r ? Date.parse(JSON.parse(r.text).at) : null; } catch { return null; }
}
