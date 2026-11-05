// Builds dashboard.html: the whole dashboard as ONE static file that opens from disk with no server and no internet.
// It freezes the numbers the dashboard would ask the server for (every preset period, every single week, both
// comparison options, the default Triple Whale model) and answers the page's requests from that frozen copy.
// Usage: npm start (in another terminal), then: npm run snapshot   [optional: BASE_URL=http://localhost:3000]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || `http://localhost:${config.port}`;
const LIVE = 'https://faberge-creative-dashboard.vercel.app';
const OUT = path.join(root, 'dashboard.html');

const get = async (p, opts) => { const r = await fetch(BASE + p, opts); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${j.error || r.status}`); return j; };
const D = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000));
const days = (a, b) => Math.round((D(b) - D(a)) / 86400000) + 1;
const log = (...a) => console.log(...a);

const info = await get('/api/info');
const M = info.defaultModel.model; const W = info.defaultModel.window;
const { weeks, dataStart, dataThrough } = info;
const last = weeks[weeks.length - 1];
log(`Data ${dataStart} → ${dataThrough}, ${weeks.length} weeks, ${info.creatives.length} creatives, model ${M} · ${W}`);

// Every period the date menu offers without typing dates, with both comparison options (same rules as resolve() in app.js).
const nW = (n) => ({ start: weeks[Math.max(0, weeks.length - n)].start, end: last.end });
const currents = new Map();
for (const r of [{ start: last.start, end: last.end }, nW(2), nW(4), nW(8), { start: dataStart, end: dataThrough }, ...weeks.map((w) => ({ start: w.start, end: w.end }))]) currents.set(`${r.start}|${r.end}`, r);
const ranges = new Map(currents);
for (const r of currents.values()) {
  const len = days(r.start, r.end);
  for (const c of [{ start: addDays(r.start, -28), end: addDays(r.start, -1) }, { start: addDays(r.start, -len), end: addDays(r.start, -1) }]) {
    if (c.start < dataStart) c.start = dataStart;
    if (c.end < dataStart || c.start > c.end) continue;
    ranges.set(`${c.start}|${c.end}`, c);
  }
}
log(`${currents.size} periods, ${ranges.size} ranges with comparisons`);

const numbers = {};
for (const [k, r] of ranges) { numbers[k] = (await get(`/api/numbers?${new URLSearchParams({ start: r.start, end: r.end, model: M, window: W })}`)).current; process.stdout.write('.'); }
log(' numbers');
const weekly = await get(`/api/weekly?${new URLSearchParams({ model: M, window: W })}`);
const attribution = {};
for (const [k, r] of currents) { attribution[k] = await get(`/api/attribution-models?${new URLSearchParams({ start: r.start, end: r.end, window: W })}`); process.stdout.write('.'); }
log(' attribution');
const breakdowns = { [`${last.start}|${last.end}`]: await get(`/api/breakdowns?${new URLSearchParams({ start: last.start, end: last.end })}`) };
// Daily numbers per creative for the whole history (sparse), so the chart can be summed for any filter in the page.
const daily = {};
for (const c of info.creatives) {
  const d = (await get(`/api/daily?${new URLSearchParams({ model: M, window: W })}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: [c.key], start: dataStart, end: dataThrough }) })).current;
  const sparse = {};
  for (const src of ['p', 'tw', 'ga']) { const rows = d[src].filter((x) => Object.keys(x).length > 1); if (rows.length) sparse[src] = rows; }
  daily[c.key] = sparse;
}
log(`daily for ${info.creatives.length} creatives`);

const DATA = { info: { ...info, mcpPublic: true, aiEnabled: false, snapshot: true }, numbers, weekly, attribution, breakdowns, daily, live: LIVE, madeAt: new Date().toISOString() };

// ---- one inline script from the ES modules (they only use named imports/exports between themselves)
const js = (f) => fs.readFileSync(path.join(root, 'public/js', f), 'utf8');
const logo = (f, type) => `data:${type};base64,${fs.readFileSync(path.join(root, 'public/logos', f)).toString('base64')}`;
const LOGOS = { '/logos/meta.svg': logo('meta.svg', 'image/svg+xml'), '/logos/google-ads.svg': logo('google-ads.svg', 'image/svg+xml'), '/logos/youtube.webp': logo('youtube.webp', 'image/webp') };
const swapLogos = (s) => Object.entries(LOGOS).reduce((t, [k, v]) => t.split(k).join(v), s);
function wrap(name, src) {
  const exportsList = [...src.matchAll(/^export\s+(?:async\s+)?(?:const|let|function)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  let body = src.replace(/^import\s+\{([^}]+)\}\s+from\s+'\.\/([\w-]+)\.js';/gm, (_, names, mod) => `const {${names}} = __m_${mod};`).replace(/^export\s+/gm, '');
  if (/^import\s|^export\s/m.test(body)) throw new Error(`${name}: an import/export form the snapshot builder does not handle`);
  return `const __m_${name} = (() => {\n${body}\nreturn { ${exportsList.join(', ')} };\n})();`;
}
const bundle = swapLogos(['metrics', 'charts', 'insights', 'app', 'tour'].map((m) => wrap(m, js(`${m}.js`))).join('\n'));
const shim = fs.readFileSync(path.join(root, 'scripts/snapshot-shim.js'), 'utf8');
const css = swapLogos(fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8'));
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

let html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
html = html.replace('<link rel="stylesheet" href="/styles.css" />', () => `<style>\n${css}\n</style>`);
html = html.replace(/\s*<script type="module" src="\/js\/app.js"><\/script>\s*<script type="module" src="\/js\/tour.js"><\/script>/, () => `
  <script id="snapshot-data" type="application/json">${safe(JSON.stringify(DATA))}</script>
  <script>${safe(shim)}</script>
  <script type="module">${safe(bundle)}</script>`);
html = html.replace('<title>Fabergé · Creative dashboard — Sandbox data</title>', `<title>Fabergé · Creative dashboard (snapshot, data through ${dataThrough}) — Sandbox data</title>`);
if (/src="\/js\/|href="\/styles\.css"/.test(html)) throw new Error('index.html changed: the snapshot builder could not inline the scripts');
html = `<!-- Sandbox data. Static snapshot of the Fabergé creative dashboard, data through ${dataThrough}, made ${DATA.madeAt}. Open this file in a browser; no server or internet needed. Live version: ${LIVE} -->\n${html}`;
fs.writeFileSync(OUT, html);
log(`wrote ${path.relative(root, OUT)} (${(html.length / 1e6).toFixed(1)} MB)`);
