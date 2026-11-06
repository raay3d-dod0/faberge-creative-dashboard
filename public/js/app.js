import { METRICS, METRIC, SOURCES, creativeValues, totalValues, change, fmt, fmtM, fmtPct, isNA, setCurrency } from './metrics.js';
import { fatigue, suggest, median, smallSample, STAGE_KPI } from './insights.js';
import { barChart, combo, slope } from './charts.js';

// ================================================================ state
const S = {
  info: null, nums: null, weekly: null, bd: null,
  page: 'overview', level: 'creatives',
  period: 'latest', start: null, end: null, cmp: 'prev4', cstart: null, cend: null,
  channels: new Set(), stages: new Set(), campaigns: new Set(), markets: new Set(), formats: new Set(), status: 'delivered', q: '',
  source: 'tw', model: null, window: null,
  chart: 'spend', mix: [], gran: 'week', topSort: 'spend',
  sort: { key: 'spend', dir: -1 }, cols: 'key', groupBy: 'none', showChange: true, rows: 25, pageNo: 0,
  open: null, pmetric: 'spend',
};
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CH_COLOR = { Meta: '#1e4ed8', 'Performance Max': '#e0761a', 'Demand Gen': '#1b8f5a', Shopping: '#c99a00', YouTube: '#d9304f', Search: '#2f7d32' };
const VIEWS = [['overview', 'Overview'], ['creatives', 'Creatives'], ['report', 'Weekly report'], ['attribution', 'Attribution'], ['data', 'Data'], ['connect', 'Connect AI'], ['settings', 'Settings']];
const LEVELS = [['creatives', 'Creatives'], ['campaigns', 'Campaigns'], ['channels', 'Channels'], ['stages', 'Funnel stages'], ['markets', 'Markets'], ['formats', 'Formats']];
const COLSETS = {
  key: ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas'],
  delivery: ['spend', 'impressions', 'reach', 'frequency', 'cpm', 'clicks', 'ctr', 'cpc', 'lpv', 'videoViews'],
  funnel: ['spend', 'clicks', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'cpa', 'twRoas', 'bookings', 'enquiries'],
  all: ['spend', 'impressions', 'reach', 'frequency', 'cpm', 'clicks', 'ctr', 'cpc', 'lpv', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'cpa', 'twRoas', 'bookings', 'enquiries', 'videoViews'],
};
const COLSET_NAMES = { key: 'Key metrics', delivery: 'Delivery', funnel: 'Funnel & sales', all: 'All metrics' };
const I = {
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/></svg>',
  cols: '<svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM10 5v14M16 5v14"/></svg>',
  export: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M4 19h16"/></svg>',
  cmp: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  attr: '<svg viewBox="0 0 24 24"><circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  click: '<svg viewBox="0 0 24 24"><path d="M9 4v5M4 9h5M5 5l3 3M12 12l8 3-3 1-1 3z"/></svg>',
  pct: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.5 11h10l2-7H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/></svg>',
};
const RAIL = {
  overview: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  creatives: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 15l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/>',
  report: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  attribution: '<circle cx="8" cy="12" r="4.5"/><circle cx="16" cy="12" r="4.5"/>',
  connect: '<path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0z"/><path d="M12 16v5"/>',
  data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};

// ================================================================ dates
const D = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000));
const days = (a, b) => Math.round((D(b) - D(a)) / 86400000) + 1;
const dShort = (s) => D(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dLong = (s) => D(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dNum = (s) => D(s).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const range = (a, b) => { const A = D(a); const B = D(b); const y = B.getUTCFullYear(); if (A.getUTCFullYear() !== y) return `${dShort(a)} ${A.getUTCFullYear()} – ${dShort(b)} ${y}`; if (A.getUTCMonth() === B.getUTCMonth()) return `${A.getUTCDate()}–${dShort(b)} ${y}`; return `${dShort(a)} – ${dShort(b)} ${y}`; };
function resolve() {
  const { weeks, dataStart, dataThrough } = S.info;
  const last = weeks[weeks.length - 1];
  const nW = (n) => ({ start: weeks[Math.max(0, weeks.length - n)].start, end: last.end });
  let r;
  switch (S.period) {
    case 'latest': r = { start: last.start, end: last.end }; break;
    case 'w2': r = nW(2); break; case 'w4': r = nW(4); break; case 'w8': r = nW(8); break;
    case 'all': r = { start: dataStart, end: dataThrough }; break;
    default: r = { start: S.start || last.start, end: S.end || last.end };
  }
  if (r.start < dataStart) r.start = dataStart; if (r.end > dataThrough) r.end = dataThrough; if (r.start > r.end) r.start = r.end;
  S.start = r.start; S.end = r.end;
  const len = days(r.start, r.end);
  let c = null;
  if (S.cmp === 'prev4') c = { start: addDays(r.start, -28), end: addDays(r.start, -1) };
  else if (S.cmp === 'prev') c = { start: addDays(r.start, -len), end: addDays(r.start, -1) };
  else if (S.cmp === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(S.cs || '') && /^\d{4}-\d{2}-\d{2}$/.test(S.ce || '') && S.cs <= S.ce) c = { start: S.cs, end: S.ce > dataThrough ? dataThrough : S.ce };
  if (c) { if (c.start < dataStart) c.start = dataStart; if (c.end < dataStart || c.start > c.end) c = null; }
  if (c) { S.cstart = c.start; S.cend = c.end; }
  return { cur: r, cmp: c, ratio: c ? len / days(c.start, c.end) : 1 };
}
const cmpName = () => { const { cur, cmp, ratio } = resolve(); if (!cmp) return 'No comparison'; const base = S.cmp === 'prev4' ? 'Previous 4 weeks' : S.cmp === 'custom' ? `Chosen period ${range(cmp.start, cmp.end)}` : 'Previous period'; return ratio !== 1 ? `${base} · ${range(cmp.start, cmp.end)} (${days(cmp.start, cmp.end)} days, sums scaled to ${days(cur.start, cur.end)})` : base; };
const scaledNote = () => { const { cur, cmp, ratio } = resolve(); return cmp && ratio !== 1 ? `${days(cmp.start, cmp.end)}-day comparison, sums scaled to ${days(cur.start, cur.end)} days` : null; };
const cmpShort = () => (S.cmp === 'prev4' ? 'previous 4 weeks' : S.cmp === 'prev' ? 'previous period' : S.cmp === 'custom' ? 'chosen comparison period' : 'no comparison');
function periodName() { if (S.period === 'latest') return 'Last complete week'; if (S.period === 'all') return 'All data'; if (['w2', 'w4', 'w8'].includes(S.period)) return `Last ${S.period.slice(1)} weeks`; return 'Custom range'; }

// ================================================================ URL state
function writeHash(push = false) {
  const p = new URLSearchParams();
  p.set('view', S.page); if (S.level !== 'creatives') p.set('lvl', S.level);
  p.set('p', S.period); if (S.period === 'custom') { p.set('s', S.start); p.set('e', S.end); }
  p.set('c', S.cmp); if (S.cmp === 'custom') { p.set('cs', S.cs); p.set('ce', S.ce); }
  for (const [k, set] of [['ch', S.channels], ['st', S.stages], ['cp', S.campaigns], ['mk', S.markets], ['fm', S.formats]]) if (set.size) p.set(k, [...set].join('~'));
  if (S.status !== 'delivered') p.set('ss', S.status); if (S.q) p.set('q', S.q); if (S.source !== 'tw') p.set('src', S.source);
  if (S.model) p.set('m', S.model); if (S.window) p.set('w', S.window); if (S.chart !== 'spend') p.set('k', S.chart); if (S.open) p.set('open', S.open);
  const next = `#${p}`; if (push && location.hash !== next) history.pushState(null, '', next); else history.replaceState(null, '', next);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1)); const g = (k, d) => p.get(k) || d;
  S.page = VIEWS.some((v) => v[0] === p.get('view')) ? p.get('view') : 'overview'; S.level = g('lvl', 'creatives');
  const isoD = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v ? v : null); // dates from the link are only taken if they are real dates
  S.period = g('p', 'latest'); S.start = isoD(p.get('s')); S.end = isoD(p.get('e')); S.cmp = ['prev4', 'prev', 'custom', 'none'].includes(p.get('c')) ? p.get('c') : 'prev4'; S.cs = isoD(p.get('cs')); S.ce = isoD(p.get('ce'));
  for (const [k, key] of [['ch', 'channels'], ['st', 'stages'], ['cp', 'campaigns'], ['mk', 'markets'], ['fm', 'formats']]) if (p.get(k)) S[key] = new Set(p.get(k).split('~'));
  S.status = g('ss', 'delivered'); S.q = g('q', ''); S.source = g('src', 'tw'); S.model = p.get('m'); S.window = p.get('w'); S.open = p.get('open'); if (METRIC[p.get('k')]) S.chart = p.get('k');
}

// ================================================================ data
async function api(path, opts) { const r = await fetch(path, opts); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }
let seq = 0;
async function loadNumbers() {
  const { cur, cmp } = resolve();
  const q = new URLSearchParams({ start: cur.start, end: cur.end, model: S.model, window: S.window });
  if (cmp) { q.set('cstart', cmp.start); q.set('cend', cmp.end); }
  const my = ++seq; $('#app').classList.add('busy');
  try { const n = await api(`/api/numbers?${q}`); if (my === seq) { S.nums = n; S.bd = null; } } finally { if (my === seq) $('#app').classList.remove('busy'); }
}
let weeklyKey = '';
async function loadWeekly() { const k = `${S.info.builtAt}|${S.model}|${S.window}`; if (weeklyKey === k && S.weekly) return; S.weekly = await api(`/api/weekly?${new URLSearchParams({ model: S.model, window: S.window })}`); weeklyKey = k; _fat = null; }
const dailyCache = new Map();
async function loadDaily(keys) {
  const { cur } = resolve();
  const k = `${S.info.builtAt}|${cur.start}|${cur.end}|${S.model}|${S.window}|${keys.join(',')}`;
  if (dailyCache.has(k)) return dailyCache.get(k);
  if (dailyCache.size > 30) dailyCache.clear();
  const pr = api(`/api/daily?${new URLSearchParams({ model: S.model, window: S.window })}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys, start: cur.start, end: cur.end }) });
  dailyCache.set(k, pr); return pr;
}
async function loadBreakdowns() { const { cur } = resolve(); if (S.bd && S.bd.range.start === cur.start && S.bd.range.end === cur.end) return S.bd; S.bd = await api(`/api/breakdowns?${new URLSearchParams({ start: cur.start, end: cur.end })}`); return S.bd; }
async function reload() { writeHash(); try { await Promise.all([loadNumbers(), loadWeekly()]); S.pageNo = 0; render(); } catch (e) { $('#app').innerHTML = `<div class="error">Could not load numbers: ${esc(e.message)} <a class="btn sm" data-resetview>Back to the last complete week</a></div>`; } }

// ================================================================ helpers
const clean = (d) => { const s = new Set(S[d]); s.delete('__pending__'); return s; };
/** Creatives that pass the filters. which='compare' applies the "ran in this period" test to the comparison period, so comparison totals include ads that have since stopped. */
function filtered(which = 'current') {
  const rows = (which === 'compare' ? S.nums.compare?.rows : S.nums.current.rows) || {}; const prev = S.nums.compare?.rows || {}; const q = S.q.trim().toLowerCase();
  const ch = clean('channels'); const st = clean('stages'); const cp = clean('campaigns'); const mk = clean('markets'); const fm = clean('formats');
  return S.info.creatives.filter((c) => {
    if (ch.size && !ch.has(c.channel)) return false;
    if (st.size && !st.has(c.stage)) return false;
    if (cp.size && !cp.has(c.campaignId)) return false;
    if (mk.size && !mk.has(c.market)) return false;
    if (fm.size && !fm.has(c.format)) return false;
    const ran = rows[c.key]?.p?.impressions || rows[c.key]?.p?.spend;
    if (S.status === 'delivered' && !ran) return false;
    if (S.status === 'active' && !/^(ACTIVE|ENABLED)$/.test(c.status)) return false;
    if (S.status === 'stopped' && !(!(S.nums.current.rows[c.key]?.p?.impressions || S.nums.current.rows[c.key]?.p?.spend) && prev[c.key]?.p?.spend)) return false;
    if (q && !`${c.name} ${c.id} ${c.creativeId || ''} ${c.campaign} ${c.group || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
const isLive = (c) => /^(ACTIVE|ENABLED)$/.test(c.status);
const statusText = (c) => esc(isLive(c) ? 'Active' : String(c.status || '').charAt(0) + String(c.status || '').slice(1).toLowerCase().replace(/_/g, ' '));
const vals = (c, which = 'current') => creativeValues(c, S.nums[which]?.rows?.[c.key], S.source, S.info);
const ratioNow = () => resolve().ratio;
const tot = (list, which = 'current') => (S.nums[which] ? totalValues(list, S.nums[which].rows, S.source, S.info) : null);
/** Comparison totals for the creatives that match `pred` (default: all) in the comparison period itself. */
const ptot = (pred) => (S.nums.compare ? tot(filtered('compare').filter(pred || (() => true)), 'compare') : null);
const statusWord = () => ({ delivered: 'ran', active: 'active now', stopped: 'stopped this period', all: 'listed' })[S.status] || 'ran';
function dl(key, cur, prev) {
  if (!S.nums.compare || !S.showChange) return '';
  const c = change(key, cur, prev, ratioNow()); if (!c) return '';
  if (c.newly) return '<span class="d new">new</span>';
  const m = METRIC[key]; const good = m?.better ? (m.better === 'up' ? c.pct > 0 : c.pct < 0) : null;
  const k = Math.abs(c.pct) < 0.005 ? 'flat' : good == null ? (c.pct > 0 ? 'good' : 'bad') : good ? 'good' : 'bad';
  return `<span class="d ${k}" data-tip="vs ${esc(cmpName())}: ${esc(fmtM(key, c.base))}${m?.kind === 'sum' && ratioNow() !== 1 ? ' (scaled to the same number of days)' : ''}">${c.pct > 0.005 ? '↑' : c.pct < -0.005 ? '↓' : ''}${fmtPct(c.pct).replace(/^[+−±]/, '')}</span>`;
}
const v$ = (key, v) => (isNA(v) ? `<span class="na" data-tip="${esc(v.na)}">–</span>` : fmtM(key, v));
const LOGO = {
  meta: '<img class="plogo" src="/logos/meta.svg" alt="Meta">',
  google: '<img class="plogo" src="/logos/google-ads.svg" alt="Google Ads">',
  youtube: '<img class="plogo" src="/logos/youtube.webp" alt="YouTube">',
};
const chLogo = (ch) => (ch === 'Meta' ? LOGO.meta : ch === 'YouTube' ? LOGO.youtube : LOGO.google);
const chDot = (ch) => chLogo(ch);
const axisFmt = (key) => (v) => { const f = METRIC[key].fmt; return f === 'money' || f === 'money2' ? fmt(v, Math.abs(v) < 10 && v !== 0 ? 'money2' : 'money') : f === 'pct2' ? fmt(v, 'pct2') : f === 'roas' ? fmt(v, 'roas') : fmt(v, 'int'); };
function preview(c, cls) {
  const p = c.preview || {};
  if (p.searchAd) return `<div class="${cls} search">${esc((c.copy?.headlines || []).slice(0, 3).join(' · ') || c.name)}</div>`;
  if (p.image) return `<div class="${cls}"><img loading="lazy" src="${esc(p.image)}" alt="" onerror="this.remove()">${p.video ? '<span class="pl">▶</span>' : ''}</div>`;
  if (p.shopping) return `<div class="${cls}">${cls === 'cr' ? 'Feed' : 'Product feed'}</div>`;
  return `<div class="${cls}">${p.video ? '▶' : 'No preview'}</div>`;
}
let _fat = null; let _fatKey = '';
function fatigueMap() {
  const k = `${weeklyKey}|${S.end}`; if (_fat && _fatKey === k) return _fat;
  const m = new Map(); const endWeek = S.info.weeks.filter((w) => w.end <= S.end).slice(-1)[0]?.start;
  if (S.weekly && endWeek) for (const [key, s] of Object.entries(S.weekly.series)) { const f = fatigue(s, endWeek); if (f) m.set(key, f); }
  _fat = m; _fatKey = k; return m;
}
function attention(items) {
  const fat = fatigueMap();
  const out = [];
  for (const x of items) { const f = fat.get(x.c.key); if (f) out.push({ x, kind: 'Fatigue', why: f.text.split(';')[0], cls: 'warn' }); else if (x.c.stage === 'Conversion' && x.v.spend > 1000 && !(x.v._tw?.orders)) out.push({ x, kind: 'No orders', why: `${fmtM('spend', x.v.spend)} spent, 0 Triple Whale orders`, cls: 'bad' }); }
  return out.sort((a, b) => b.x.v.spend - a.x.v.spend);
}

// ================================================================ shell
let pop = null;
function renderNav() {
  $('#nav').innerHTML = VIEWS.filter(([k]) => k !== 'settings').map(([k, l]) => `<a data-view="${k}" class="${S.page === k ? 'on' : ''}">${l}</a>`).join('');
  $('#rail').innerHTML = `<div class="grp">${VIEWS.filter(([k]) => k !== 'settings').map(([k, l]) => `<a data-view="${k}" class="${S.page === k ? 'on' : ''}" data-tipr="${l}"><svg viewBox="0 0 24 24">${RAIL[k]}</svg></a>`).join('')}</div>
    <div class="grp"><a data-view="settings" class="${S.page === 'settings' ? 'on' : ''}" data-tipr="Settings"><svg viewBox="0 0 24 24">${RAIL.settings}</svg></a><a data-refresh data-tipr="Re-read the APIs"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/></svg></a><a data-export="csv" data-tipr="Export CSV"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M4 19h16"/></svg></a></div>`;
}
function go(view) { S.page = view; S.pageNo = 0; pop = null; writeHash(S.page !== prevPage); prevPage = S.page; renderNav(); render(); window.scrollTo(0, 0); }
let prevPage = null;
const DIMS = [['channels', 'Channel'], ['stages', 'Funnel stage'], ['campaigns', 'Campaign'], ['markets', 'Market'], ['formats', 'Format']];
function dimOptions(dim) {
  const cs = S.info.creatives;
  if (dim === 'channels') return S.info.channels.map((c) => [c, c]);
  if (dim === 'stages') return S.info.stages.map((c) => [c, c]);
  if (dim === 'campaigns') return [...new Map(cs.map((c) => [c.campaignId, c])).values()].sort((a, b) => a.channel.localeCompare(b.channel) || a.campaign.localeCompare(b.campaign)).map((c) => [c.campaignId, c.campaign, c.channel]);
  if (dim === 'markets') return [...new Set(cs.map((c) => c.market).filter(Boolean))].sort().map((m) => [m, m]);
  if (dim === 'formats') return [...new Set(cs.map((c) => c.format).filter(Boolean))].sort().map((m) => [m, m]);
  return [];
}
const STATUS_OPTS = [['delivered', 'Ran in this period'], ['active', 'Active now'], ['stopped', 'Stopped this period'], ['all', 'All creatives']];
const nFilters = () => DIMS.reduce((n, [d]) => n + clean(d).size, 0) + (S.status !== 'delivered' ? 1 : 0);
function filterPop() {
  const col = (dim, label, style = '') => { const opts = dimOptions(dim); return `<div style="${style}"><h5>${label}</h5>${opts.length > 8 ? `<input class="find" data-find="${dim}" placeholder="Search ${label.toLowerCase()}s">` : ''}<div class="scroll">${opts.map(([v, l, ch]) => `<label class="mi" data-label="${esc(String(l).toLowerCase())}" data-fdim="${dim}"><input type="checkbox" data-dim="${dim}" value="${esc(v)}" ${S[dim].has(v) ? 'checked' : ''}>${dim === 'channels' ? chDot(v) : ch ? chDot(ch) : ''}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l)}</span></label>`).join('')}</div></div>`; };
  return `<div class="pop right fpop"><div class="cols">${col('channels', 'Channel')}${col('stages', 'Funnel stage')}${col('markets', 'Market')}${col('formats', 'Format')}${col('campaigns', 'Campaign', 'grid-column:1/-1')}<div style="grid-column:1/-1"><h5>Show</h5>${STATUS_OPTS.map(([v, l]) => `<div class="mi ${S.status === v ? 'on' : ''}" data-status="${v}">${l}</div>`).join('')}</div></div><div class="pf">${nFilters() ? '<button class="btn sm" data-clear="all">Clear all</button>' : ''}<button class="btn sm dark" data-popclose>Done</button></div></div>`;
}
function chips() {
  const out = [];
  for (const [d, label] of DIMS) for (const v of clean(d)) out.push(`<span class="chip">${label}: ${esc(d === 'campaigns' ? (S.info.creatives.find((c) => c.campaignId === v)?.campaign || v) : v)}<button data-unset="${d}" data-val="${esc(v)}">✕</button></span>`);
  if (S.status !== 'delivered') out.push(`<span class="chip">Show: ${esc(STATUS_OPTS.find((o) => o[0] === S.status)[1])}<button data-clear="status">✕</button></span>`);
  if (S.q) out.push(`<span class="chip">Search: “${esc(S.q)}”<button data-clear="q">✕</button></span>`);
  return out.length ? `<div class="chips">${out.join('')}<span class="chip clear" data-clear="all">Clear all</span></div>` : '';
}
function head(title, sub, noCtl = false) {
  const { cur } = resolve(); const wl = { '1_day': '1-day', '7_days': '7-day', '14_days': '14-day', '28_days': '28-day', lifetime: 'lifetime' };
  const n = nFilters();
  const SRC = { 'meta.ads': 'Meta ads', 'meta.insights': 'Meta numbers', 'google.ads': 'Google ads', 'google.adDaily': 'Google ad numbers', 'google.assetGroups': 'Performance Max asset groups', 'google.assetGroupDaily': 'Performance Max numbers', 'tw.daily': 'Triple Whale' };
  const warn = S.info.incomplete?.length ? `<div class="banner warnb">${I.info}<div><b>Some numbers are missing.</b> ${esc(S.info.incomplete.map((k) => SRC[k] || k).join(', '))} did not answer on the last refresh (usually the API asking us to slow down), so those figures show as zero. The tool retries every minute; use ↻ to try now.</div></div>` : '';
  return `${warn}<div class="greet"><div>${PURPOSE[S.page] ? `<div class="purpose">${PURPOSE[S.page]}</div>` : ''}<h1>${title || `Hello, Fabergé`}</h1><p>${sub || `${esc(periodName())} · ${esc(range(cur.start, cur.end))} · ${S.cmp === 'none' ? 'no comparison' : `compared with the ${esc(cmpShort())}`} · ${esc(S.info.timezone)} · data through ${esc(dLong(S.info.dataThrough))}`}</p></div>
    ${noCtl ? '' : `<div class="ctl">
      <label class="search">${I.search}<input id="q" placeholder="Search creatives by name, ID or campaign" autocomplete="off" value="${esc(S.q)}">${S.q ? '<button class="x" data-clear="q" title="Clear search">✕</button>' : '<kbd>/</kbd>'}</label>
      <span class="pill" data-pop="date">${I.cal}${dNum(cur.start)} – ${dNum(cur.end)}${I.down}${pop === 'date' ? popDate() : ''}</span>
      <span class="pill" data-pop="cmp">${I.cmp}<span class="k">vs</span>${esc(S.cmp === 'prev4' ? 'Previous 4 weeks' : S.cmp === 'prev' ? 'Previous period' : S.cmp === 'custom' && S.cs && S.ce ? range(S.cs, S.ce) : 'No comparison')}${I.down}${pop === 'cmp' ? popCmp() : ''}</span>
      <span class="pill ${n ? 'set' : ''}" data-pop="filter">${I.filter}Filter${n ? `<span class="n">${n}</span>` : ''}${I.down}${pop === 'filter' ? filterPop() : ''}</span>
      <span class="pill" data-pop="attr">${I.attr}<span class="k">TW</span>${esc(S.model)} · ${esc(wl[S.window] || S.window)}${I.down}${pop === 'attr' ? popAttr() : ''}</span>
    </div>`}</div>${noCtl ? '' : chips()}`;
}
// One plain line per page: what question it answers.
const PURPOSE = {
  overview: 'At a glance: what you spent, where, and what it brought in',
  creatives: 'Find any ad and see if it is working',
  report: 'The weekly report, ready to share or print',
  attribution: 'Who gets credit for a sale: Meta and Google, or Triple Whale',
  data: 'Where every number comes from and what it means',
  connect: 'Ask ChatGPT or Claude about these numbers',
};
// Quick questions on the Overview: one click sets the page, period and sort that answer it.
const QUICK = [
  ['money', 'Where did the money go this week?', () => { S.period = 'latest'; S.cmp = 'prev4'; S.level = 'creatives'; S.sort = { key: 'spend', dir: -1 }; return 'creatives'; }],
  ['channels', 'Which channel grew?', () => { S.period = 'latest'; S.cmp = 'prev4'; S.level = 'channels'; S.showChange = true; S.sort = { key: 'spend', dir: -1 }; return 'creatives'; }],
  ['month', 'Last 4 weeks vs the 4 before', () => { S.period = 'w4'; S.cmp = 'prev'; return 'overview'; }],
  ['attention', 'Which ads need attention?', () => { S.period = 'latest'; S.cmp = 'prev4'; return 'overview'; }],
  ['report', "This week's report", () => { S.period = 'latest'; S.cmp = 'prev4'; return 'report'; }],
];
const quickRow = () => `<div class="quick"><span class="quick-k"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>Quick questions</span>${QUICK.map(([k, l]) => `<button class="qq" data-quick="${k}">${l}</button>`).join('')}</div>`;
function popCmp() {
  const o = (v, l, s) => `<div class="mi ${S.cmp === v ? 'on' : ''}" data-cmp="${v}">${l}${s ? `<small>${s}</small>` : ''}</div>`;
  const i = S.info; const { cur } = resolve();
  const cs = S.cs || addDays(cur.start, -28); const ce = S.ce || addDays(cur.start, -1);
  return `<div class="pop right">${o('prev4', 'Previous 4 weeks', 'weekly average')}${o('prev', 'Previous period', 'same length')}${o('none', 'No comparison')}
    <div class="mi ${S.cmp === 'custom' ? 'on' : ''}" style="cursor:default;display:block">Custom dates<small>any period with data, for example the same week last month</small>
      <div class="cmpdates"><input type="date" id="cmp-s" value="${esc(cs < i.dataStart ? i.dataStart : cs)}" min="${esc(i.dataStart)}" max="${esc(i.dataThrough)}"><span>to</span><input type="date" id="cmp-e" value="${esc(ce > i.dataThrough ? i.dataThrough : ce)}" min="${esc(i.dataStart)}" max="${esc(i.dataThrough)}"><button class="btn sm lime" data-cmpapply>Compare</button></div><div class="smsg bad" id="cmp-err" style="display:none"></div></div>
    <p>When the periods differ in length, totals are compared per week; rates (CTR, ROAS) as they are.</p></div>`;
}
function popAttr() {
  const models = [...new Set(S.info.twModels.map((m) => m.model))]; const wins = S.info.twModels.filter((m) => m.model === S.model).map((m) => m.window);
  const wl = { '1_day': '1 day', '7_days': '7 days', '14_days': '14 days', '28_days': '28 days', lifetime: 'Lifetime' };
  return `<div class="pop right" style="min-width:540px"><div style="display:grid;grid-template-columns:1.2fr 1fr;gap:8px"><div><h5>Triple Whale model</h5>${models.map((m) => `<div class="mi ${S.model === m ? 'on' : ''}" data-model="${esc(m)}">${esc(m)}</div>`).join('')}</div><div><h5>Window</h5>${wins.map((w) => `<div class="mi ${S.window === w ? 'on' : ''}" data-win="${w}">${wl[w] || w}</div>`).join('')}<h5>Site numbers from</h5>${Object.entries(SOURCES).map(([v, s]) => `<div class="mi ${S.source === v ? 'on' : ''}" data-src="${v}">${s.label}</div>`).join('')}</div></div><p>Sessions, add to carts, checkouts, purchases and revenue come from the site source. TW ROAS is always Triple Whale with this model and window.</p></div>`;
}
let calMonth = null; let pick = null;
function popDate() {
  const i = S.info; const sel = pick || { a: S.start, b: S.end };
  if (!calMonth) { const e = D(sel.b); calMonth = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 1, 1)); }
  const month = (m0, arrow) => {
    const y = m0.getUTCFullYear(); const m = m0.getUTCMonth(); const first = new Date(Date.UTC(y, m, 1)); const nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const cells = []; for (let k = 0; k < (first.getUTCDay() + 6) % 7; k++) cells.push('<span></span>');
    for (let d = 1; d <= nd; d++) { const s = iso(new Date(Date.UTC(y, m, d))); const off = s < i.dataStart || s > i.dataThrough; const edge = s === sel.a || s === sel.b; const inR = sel.b && s > sel.a && s < sel.b; cells.push(`<span class="d ${off ? 'off' : ''} ${edge ? 'edge' : inR ? 'in' : ''}" ${off ? '' : `data-day="${s}"`}>${d}</span>`); }
    return `<div><div class="cal-h">${arrow === 'l' ? '<button class="pv" data-cal="-1">‹</button>' : ''}${arrow === 'r' ? '<button class="nx" data-cal="1">›</button>' : ''}${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</div><div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w) => `<span class="wd">${w}</span>`).join('')}${cells.join('')}</div></div>`;
  };
  const m2 = new Date(Date.UTC(calMonth.getUTCFullYear(), calMonth.getUTCMonth() + 1, 1));
  const ps = (v, l) => `<div class="mi ${S.period === v && !pick ? 'on' : ''}" data-period="${v}">${l}</div>`;
  return `<div class="pop right dp"><div class="dp-b">${month(calMonth, 'l')}${month(m2, 'r')}<div><h5>Presets</h5>${ps('latest', 'Last complete week')}${ps('w2', 'Last 2 weeks')}${ps('w4', 'Last 4 weeks')}${ps('w8', 'Last 8 weeks')}${ps('all', 'All data')}<p>Weeks run Mon–Sun, ${esc(i.timezone)}.</p></div></div>
    <div class="dp-f"><span class="muted">Data available ${dNum(i.dataStart)} – ${dNum(i.dataThrough)}</span><span class="rng">${pick ? `${dNum(pick.a)} – ${pick.b ? dNum(pick.b) : '…'}` : `${dNum(S.start)} – ${dNum(S.end)}`}</span><button class="btn sm" data-dp="cancel">Cancel</button><button class="btn sm lime" data-dp="update">Apply</button></div></div>`;
}
function alertsPop(items) {
  const att = attention(items);
  return `<div class="pop right" style="min-width:380px"><h5>Needs attention · ${att.length}</h5><div class="scroll">${att.slice(0, 12).map((a) => `<div class="mi" data-open="${esc(a.x.c.key)}">${preview(a.x.c, 'cr')}<div style="min-width:0;flex:1"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.x.c.name)}</div><div class="muted small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.why)}</div></div><span class="tag ${a.cls}">${a.kind}</span></div>`).join('') || '<p>Nothing needs attention in this selection.</p>'}</div><p>Fatigue = CTR in the last 2 weeks ≥20% below its own best while frequency rose. No orders = conversion creative with over £1,000 spend and no Triple Whale orders.</p></div>`;
}

// ================================================================ overview
/** Strongest and weakest creative per funnel stage, judged on that stage's own metric (same rule as the report). */
function stageWinners(items) {
  return S.info.stages.map((st) => { const kpi = STAGE_KPI[st]; let key = kpi.key; let pool = items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100); if (key === 'twRoas' && !pool.some((x) => !isNA(x.v.twRoas) && x.v.twRoas > 0)) key = 'ctr'; pool = pool.filter((x) => x.v[key] != null && !isNA(x.v[key])).sort((a, b) => (kpi.better === 'down' && key === kpi.key ? a.v[key] - b.v[key] : b.v[key] - a.v[key])); return { st, key, fallback: key !== kpi.key, best: pool[0], worst: pool.length > 1 ? pool[pool.length - 1] : null, n: pool.length, all: items.filter((x) => x.c.stage === st).length }; });
}
const STAT = [['impressions', I.eye], ['clicks', I.click], ['ctr', I.pct], ['atc', I.cart]];
const CHART_TABS = ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'revenue'];
// Chart metric catalogue: unit decides which axis a metric can share; totals draw as bars, rates as lines.
const CM = {
  spend: { label: 'Spend', unit: 'money', kind: 'bar', color: '#2b4a7e', fmt: 'money' },
  impressions: { label: 'Impressions', unit: 'impr', kind: 'bar', color: '#8da2c4', fmt: 'int' },
  clicks: { label: 'Clicks', unit: 'clicks', kind: 'bar', color: '#5b78a8', fmt: 'int' },
  atc: { label: 'Add to carts', unit: 'atc', kind: 'bar', color: '#3f7f6a', fmt: 'int' },
  purchases: { label: 'Purchases (TW)', unit: 'orders', kind: 'bar', color: '#2c8a4b', fmt: 'dec1' },
  revenue: { label: 'Revenue (TW)', unit: 'money', kind: 'bar', color: '#7fa88a', fmt: 'money' },
  ctr: { label: 'CTR', unit: 'pct', kind: 'line', color: '#c47a1e', fmt: 'pct2' },
  cpc: { label: 'CPC', unit: 'money2', kind: 'line', color: '#b5541f', fmt: 'money2' },
  cpm: { label: 'CPM', unit: 'money2', kind: 'line', color: '#9a6a1a', fmt: 'money2' },
  cpatc: { label: 'Cost per add to cart', unit: 'money2', kind: 'line', color: '#8a4b9a', fmt: 'money2' },
  twRoas: { label: 'TW ROAS', unit: 'roas', kind: 'line', color: '#1f8a7a', fmt: 'roas' },
};
const PRESETS = [
  ['Delivery', ['spend', 'impressions'], 'Did we buy more reach for the money?'],
  ['Quality', ['impressions', 'ctr'], 'Volume up while CTR falls = fatigue'],
  ['Cost', ['spend', 'cpc'], 'Is each click getting dearer?'],
  ['Conversion', ['clicks', 'atc'], 'Do clicks turn into baskets?'],
  ['Return', ['spend', 'revenue', 'twRoas'], 'Spend vs Triple Whale revenue'],
  ['Efficiency', ['atc', 'cpatc'], 'Baskets and what each one costs'],
];
const unitsOf = (keys) => new Set(keys.map((k) => CM[k].unit));
const canAdd = (keys, k) => !keys.includes(k) && keys.length < 3 && unitsOf([...keys, k]).size <= 2;
const cmFmt = (k) => (v) => fmt(v, CM[k].fmt);
const cmAxis = (k) => (v) => { const f = CM[k].fmt; return f === 'money' ? fmt(v, Math.abs(v) < 10 && v !== 0 ? 'money2' : 'money') : f === 'dec1' ? fmt(v, 'int') : fmt(v, f); };
/** Value of a chart metric from one aggregated bucket { spend, impressions, clicks, atc, revenue, orders }. */
const chartKeys = () => (S.mix.length ? S.mix : [CM[S.chart] ? S.chart : 'spend']);
function cmVal(k, a) {
  const d = (x, y) => (y ? x / y : null);
  switch (k) {
    case 'spend': case 'impressions': case 'clicks': case 'atc': return a[k] || 0;
    case 'purchases': return a.orders || 0; case 'revenue': return a.revenue || 0;
    case 'ctr': return d(a.clicks, a.impressions); case 'cpc': return d(a.spend, a.clicks); case 'cpm': return a.impressions ? (a.spend / a.impressions) * 1000 : null;
    case 'cpatc': return d(a.spend, a.atc); case 'twRoas': return d(a.revenue, a.spend);
    default: return null;
  }
}
function renderOverview() {
  const list = filtered(); const t = tot(list); const pt = ptot();
  const items = list.map((c) => ({ c, v: vals(c), pv: S.nums.compare ? vals(c, 'compare') : null }));
  const live = list.filter(isLive).length;
  const chSel = clean('channels'); const saved = S.channels; S.channels = new Set(); const allCh = filtered(); const allChCmp = S.nums.compare ? filtered('compare') : []; S.channels = saved;
  const chs = S.info.channels.map((ch) => { const cs = allCh.filter((c) => c.channel === ch); const pcs = allChCmp.filter((c) => c.channel === ch); return { ch, cs, t: tot(cs), pt: S.nums.compare ? tot(pcs, 'compare') : null, on: chSel.has(ch) }; }).filter((x) => x.cs.length).sort((a, b) => b.t.spend - a.t.spend);
  const top = [...items].filter((x) => x.v.spend > 0 && !isNA(x.v[S.topSort]) && x.v[S.topSort] != null).sort((a, b) => b.v[S.topSort] - a.v[S.topSort]).slice(0, 6);
  const fat = fatigueMap();
  const fs = steps(list, 'current'); const fp = S.nums.compare ? steps(filtered('compare'), 'compare') : null;
  const rate = (st, j) => (st && j ? st[j].rate : null);
  let worst = -1; for (let j = 2; j < fs.length; j++) if (rate(fs, j) != null && (worst < 0 || rate(fs, j) < rate(fs, worst))) worst = j;
  const maxL = Math.log10(Math.max(fs[0].v, 10));
  const att = attention(items);
  const heroKey = S.mix[0] || S.chart; const stat = ([k, ic]) => `<div class="stat ${heroKey === k ? 'hero' : ''}" data-chart="${k}" data-tip="Show ${METRIC[k].label} by week"><div class="l"><span data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</span><span class="ico">${ic}</span></div><div class="v">${isNA(t[k]) ? `<span class="na" data-tip="${esc(t[k].na)}">No data</span>` : fmtM(k, t[k])}</div><div class="f">${isNA(t[k]) ? '' : dl(k, t[k], pt?.[k])}<span>${S.nums.compare ? (S.cmp === 'prev4' ? 'vs prev. 4 wk' : S.cmp === 'custom' ? 'vs chosen period' : 'vs prev. period') : 'this period'}</span></div></div>`;
  const k = S.chart; const wk = S.weekly?.series || {};
  const weekVals = S.info.weeks.map((w) => { let a = { spend: 0, impressions: 0, clicks: 0, atc: 0, twRevenue: 0, twOrders: 0 }; for (const c of list) { const p = (wk[c.key] || []).find((x) => x.w === w.start); if (p) for (const key of Object.keys(a)) a[key] += p[key] || 0; } return { w, a }; });
  const wv = (a) => ({ spend: a.spend, impressions: a.impressions, clicks: a.clicks, ctr: a.impressions ? a.clicks / a.impressions : null, atc: a.atc, revenue: a.twRevenue, purchases: null, twRoas: a.spend ? a.twRevenue / a.spend : null })[k];
  const chartKey = chartKeys()[0];
  // The chart draws Triple Whale revenue/orders and ad-platform add to carts whatever the site source is, so the headline must use the same numbers.
  const hv = (ls, which) => { const T = tot(ls, which); if (!T) return null; const pa = ls.reduce((a, c) => a + (S.nums[which].rows[c.key]?.p?.atc || 0), 0); const to = ls.reduce((a, c) => a + (S.nums[which].rows[c.key]?.tw?.orders || 0), 0); return { ...T, revenue: T._twRev, atc: pa, purchases: to, cpatc: pa ? T.spend / pa : null }; };
  const H = hv(list, 'current'); const PH = S.nums.compare ? hv(filtered('compare'), 'compare') : null;
  const HL = { revenue: 'Revenue (Triple Whale)', atc: 'Add to carts (ad platforms)', purchases: 'Purchases (Triple Whale)', cpatc: 'Cost per add to cart (ad platforms)' };
  const headVal = (v) => (chartKey === 'cpatc' ? fmt(v, 'money2') : fmtM(chartKey, v));
  const headDl = () => (chartKey === 'cpatc' ? (() => { const c = S.nums.compare && PH?.cpatc && H.cpatc != null ? change('cpatc', H.cpatc, PH.cpatc, 1) : null; return c && c.pct != null ? `<span class="d ${Math.abs(c.pct) < 0.005 ? 'flat' : c.pct < 0 ? 'good' : 'bad'}">${c.pct > 0.005 ? '↑' : c.pct < -0.005 ? '↓' : ''}${fmtPct(c.pct).replace(/^[+−±]/, '')}</span>` : ''; })() : dl(chartKey, H[chartKey], PH?.[chartKey]));
  const ovFacts = { ...factsPeriod(), creatives: list.length, active: live, totals: factsTotals(t, pt, ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas']), channels: chs.map((x) => ({ channel: x.ch, spend: roundv(x.t.spend), spendChangePct: chgPct('spend', x.t.spend, x.pt?.spend), ctr: roundv(x.t.ctr), ctrChangePct: chgPct('ctr', x.t.ctr, x.pt?.ctr), creatives: x.cs.length, active: x.cs.filter(isLive).length })), weeklySpend: weekVals.map(({ w, a }) => ({ week: w.start, spend: Math.round(a.spend), inPeriod: w.start >= S.start && w.end <= S.end })) };
  const stFacts = { ...factsPeriod(), rule: 'a creative needs ≥100 clicks and ≥£100 spend to be ranked; compare only within a stage', stages: stageWinners(items).map((b) => ({ stage: b.st, judgedOn: METRIC[b.key].label, betterWhen: STAGE_KPI[b.st].better === 'down' ? 'lower' : 'higher', creatives: b.all, ranked: b.n, spend: roundv(tot(list.filter((c) => c.stage === b.st)).spend), strongest: b.best ? { name: b.best.c.name, channel: b.best.c.channel, spend: roundv(b.best.v.spend), value: roundv(b.best.v[b.key]) } : null, weakest: b.worst ? { name: b.worst.c.name, channel: b.worst.c.channel, spend: roundv(b.worst.v.spend), value: roundv(b.worst.v[b.key]) } : null })) };
  const fnFacts = { ...factsPeriod(), creatives: list.length, funnel: fs.map((st, j) => ({ step: st.l, volume: roundv(st.v), stepRate: roundv(rate(fs, j)), stepRateComparison: fp ? roundv(rate(fp, j)) : null })), largestDrop: worst > 0 ? { from: fs[worst].from || fs[worst - 1].l, to: fs[worst].l, rate: roundv(rate(fs, worst)) } : null, spend: roundv(t.spend), orders: roundv(t.purchases), revenue: roundv(t.revenue), twRoas: roundv(t.twRoas) };
  $('#app').innerHTML = `${head()}${quickRow()}
    <section class="card"><div class="spendcard"><div><div class="ch"><h3>Total spend</h3><span class="right"><span class="sel" style="cursor:default">£ GBP</span></span></div>
        <div class="big">${fmtM('spend', t.spend)}</div><div>${dl('spend', t.spend, pt?.spend) || ''}<span class="muted small">${S.nums.compare ? ` vs ${esc(cmpShort())}${scaledNote() ? ` <span data-tip="${esc(scaledNote())}">*</span>` : ''}` : ''}</span></div><div class="muted small" style="margin-top:4px">${list.length} creatives ${statusWord()} · ${live} active now · ${esc(range(S.start, S.end))}</div>
        <div class="actions"><button class="btn lime" data-view="report">${I.doc} Weekly report</button><button class="btn" data-export="csv">${I.export} Export</button></div></div>
      <div><div class="minis-h">Spend by channel <span>| ${chs.length} channels · click one to filter, click again to clear</span></div>
        <div class="minis">${chs.map((x) => `<div class="mini ${x.on ? 'on' : chSel.size ? 'dim' : ''}" data-setdim="channels" data-val="${esc(x.ch)}" data-tip="${x.on ? 'Clear the channel filter' : `Show only ${esc(x.ch)}`}">${x.on ? '<span class="x">✕</span>' : ''}<div class="l">${chDot(x.ch)}<span>${esc(x.ch)}</span></div><div class="v">${fmtM('spend', x.t.spend)} ${dl('spend', x.t.spend, x.pt?.spend)}</div><div class="s ${x.cs.some(isLive) ? 'on' : 'off'}">${x.cs.filter(isLive).length}/${x.cs.length} active · CTR ${fmtM('ctr', x.t.ctr)}</div></div>`).join('')}</div></div></div></section>
    <div class="grid">
      <section class="card flex"><div class="stats">${STAT.map(stat).join('')}</div></section>
      <section class="card"><div class="ch"><div><h3>Performance ${S.gran === 'day' ? 'by day' : 'by week'}</h3></div><span class="right">
          <span class="cf-tabs">${CHART_TABS.map((m) => `<button class="${!S.mix.length && chartKey === m ? 'on' : ''}" data-chart="${m}">${{ atc: 'Carts', impressions: 'Impr.' }[m] || METRIC[m].label}</button>`).join('')}</span>
          <span class="sel ${S.mix.length ? 'on' : ''}" data-pop="mix" style="${S.mix.length ? 'background:var(--lime-2);border:1px solid var(--lime)' : ''}">${I.cols}${S.mix.length ? `Mix: ${S.mix.map((k) => CM[k].label).join(' + ')}` : 'Compare metrics'}${I.down}${pop === 'mix' ? mixPop() : ''}</span>
          <span class="cf-tabs"><button class="${S.gran === 'week' ? 'on' : ''}" data-gran="week">Weeks</button><button class="${S.gran === 'day' ? 'on' : ''}" data-gran="day">Days</button></span>${aiBtn('overview', ovFacts)}</span></div>
        <div class="big" style="font-size:24px;margin:2px 0 2px">${H[chartKey] == null || isNA(H[chartKey]) ? '–' : headVal(H[chartKey])} ${H[chartKey] == null || isNA(H[chartKey]) ? '' : headDl()}</div><div class="muted small" style="margin-bottom:8px">${esc(HL[chartKey] || METRIC[chartKey].label)} in the selected period · ${S.gran === 'day' ? `one bar per day, ${esc(range(S.start, S.end))}` : 'all weeks, selected weeks in blue · click a bar to select that week'}${S.mix.length ? ' · totals as bars, rates as lines' : ''}</div>
        <div class="chart" id="chart"></div>
        <div class="legend" id="legend" style="margin-top:8px"></div>${aiOut('overview', ovFacts)}</section>
    </div>
    <section class="card" style="margin-top:16px"><div class="ch"><div><h3>Which creatives work, by funnel stage</h3><div class="sub">each stage judged on its own goal · a creative needs ≥100 clicks and ≥£100 spend to be ranked · compare creatives only within a stage</div></div><span class="right">${aiBtn('stages', stFacts)}<a class="btn sm" data-view="report">Full report</a></span></div>${aiOut('stages', stFacts)}
      <div class="stages3">${stageWinners(items).map((b) => { const m = METRIC[b.key]; const kpi = STAGE_KPI[b.st]; const stSpend = tot(list.filter((c) => c.stage === b.st)).spend; const dir = (kpi.better === 'down' && b.key === kpi.key) ? 'lower is better' : 'higher is better';
        const who = (x, lbl, cls) => (x ? `<div class="sw ${cls}" data-open="${esc(x.c.key)}">${preview(x.c, 'cr')}<div style="min-width:0;flex:1"><div class="sw-l">${lbl}</div><div class="sw-n" title="${esc(x.c.name)}">${esc(x.c.name)}</div><div class="sw-i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.format)} · ${fmtM('spend', x.v.spend)} spend</div></div><div class="sw-v"><b>${fmtM(b.key, x.v[b.key])}</b><span>${m.label}</span></div></div>` : '');
        const empty = !b.all ? `No ${b.st.toLowerCase()} creatives ran in this period.` : !b.n ? `${b.all} ran, none with enough data to rank yet.` : b.n === 1 ? 'Only one creative has enough data, so there is nothing to rank it against.' : '';
        return `<div class="stg"><div class="stg-h"><div><b>${b.st}</b><span class="chip-k" data-tip="${esc(m.def)}">${m.label} · ${dir}${b.fallback ? ' · no Triple Whale revenue in this stage, so CTR is used' : ''}</span></div><div class="stg-s"><span><b>${b.all}</b> creatives</span><span><b>${b.n}</b> ranked</span><span><b>${fmtM('spend', stSpend)}</b> spend</span><a class="lnk" data-setdim="stages" data-val="${esc(b.st)}">Show only ${b.st.toLowerCase()} →</a></div></div>
          ${b.best ? who(b.best, 'Strongest', 'best') + (b.worst ? who(b.worst, 'Weakest', 'worst') : '') : ''}${empty ? `<div class="stg-empty">${I.info}<span>${empty}</span></div>` : ''}</div>`; }).join('')}</div></section>
    <div class="grid2">
      <div class="stack">
        <section class="card fill"><div class="ch"><div><h3>From impression to purchase</h3><div class="sub">Site activity · ${SOURCES[S.source].label}${S.nums.compare ? ` · change = step rate vs ${esc(cmpShort())}` : ''}</div></div><span class="right">${aiBtn('funnel', fnFacts)}</span></div>${aiOut('funnel', fnFacts)}
          <table class="ft"><thead><tr><th>Stage</th><th>Step conversion</th><th class="r">Volume</th><th class="r">Change</th></tr></thead><tbody>
          ${fs.map((s, j) => { const r = rate(fs, j); const pr = rate(fp, j); const ch = r != null && pr ? (r - pr) / pr : null; const cls = ch == null ? 'flat' : Math.abs(ch) < 0.005 ? 'flat' : ch > 0 ? 'good' : 'bad';
            return `<tr class="${j === worst ? 'worst' : ''}"><td class="stage" data-tip="${esc(METRIC[s.k].def)}${s.from && s.from !== fs[j - 1].l ? ` Rate is measured from ${esc(s.from.toLowerCase())}, the nearest earlier step with data.` : ''}">${s.l}</td><td class="conv">${j === 0 ? '<span class="start">Starting volume</span>' : r == null ? `<span class="start na" data-tip="${esc(s.na || 'No data')}">No data</span>` : `<div class="rate">${fmt(r, 'pct2')}</div><div class="rb"><span style="width:${Math.max(1, r * 100)}%"></span></div>`}</td><td class="r vol">${s.v == null ? `<span class="na" data-tip="${esc(s.na || '')}">–</span>` : fmtM(s.k, s.v)}</td><td class="r chg ${cls}">${j === 0 || ch == null || !Number.isFinite(ch) ? '—' : fmtPct(ch)}</td></tr>`; }).join('')}
          </tbody></table>
          ${worst > 0 ? (() => { const from = fs.find((x) => x.l === fs[worst].from) || fs[worst - 1]; return `<div class="drop"><b>Largest drop</b> · Only ${fmt(fs[worst].rate, 'pct2')} of ${from.l.toLowerCase()} ${({ clicks: 'were clicked', sessions: 'led to a session', atc: 'added something to the basket', checkouts: 'started a checkout', purchases: 'became a purchase' })[fs[worst].k]} (${fmtM(fs[worst].k, fs[worst].v)} of ${fmtM(from.k, from.v)}, counting only creatives that report both).</div>`; })() : ''}
          ${fs.some((x) => x.cov != null && x.cov < 0.995) ? `<div class="muted small" style="margin-top:8px">${fs.filter((x) => x.cov != null && x.cov < 0.995).map((x) => `${x.l}: ${esc(SOURCES[S.source].label)} covers ${fmt(x.cov, 'pct0')} of spend${x.covWhy ? ` (${esc(x.covWhy.replace(/\.$/, '').toLowerCase())})` : ''}`).join(' · ')}. Step rates use only the creatives that report both steps.</div>` : ''}
          <div class="ft-foot"><div><span>Revenue (${esc(SOURCES[S.source].short)})</span><b>${isNA(t.revenue) ? '–' : fmtM('revenue', t.revenue)}</b></div><div><span>Ad spend</span><b>${fmtM('spend', t.spend)}</b></div><div><span>TW ROAS</span><b>${isNA(t.twRoas) ? '–' : fmtM('twRoas', t.twRoas)}</b></div></div></section>

      </div>
      <section class="card"><div class="ch"><div><h3>Creatives</h3><div class="sub">${list.length} creatives ${statusWord()} · ${att.length} need attention · click a row for insights</div></div><span class="right"><span class="sel" data-pop="alerts2">${I.bell}Needs attention <span class="tag lime">${att.length}</span>${pop === 'alerts2' ? alertsPop(items) : ''}</span><a class="btn sm dark" data-view="creatives">View all</a></span></div>
        ${levelTable(list, 8)}</section>
    </div>
    <section class="card" style="margin-top:16px"><div class="ch"><div><h3>Top creatives</h3><div class="sub">the ads themselves, ranked by ${esc(METRIC[S.topSort].label.toLowerCase())} in the period · previews are sandbox placeholders · click one for insights</div></div><span class="right"><span class="sel" data-pop="topsort"><span class="k">Rank by</span>${esc(METRIC[S.topSort].label)}${I.down}${pop === 'topsort' ? `<div class="pop right">${['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas'].map((m) => `<div class="mi ${m === S.topSort ? 'on' : ''}" data-topsort="${m}">${METRIC[m].label}</div>`).join('')}</div>` : ''}</span><a class="btn sm" data-view="creatives">All creatives</a></span></div>
      <div class="tops">${top.map((x, i) => { const f = fat.get(x.c.key); const noOrd = x.c.stage === 'Conversion' && x.v.spend > 1000 && !(x.v._tw?.orders); const m4 = S.topSort === 'spend' || S.topSort === 'ctr' || S.topSort === 'atc' || S.topSort === 'twRoas' ? ['spend', 'ctr', 'atc', 'twRoas'] : ['spend', S.topSort, 'ctr', 'atc'];
        return `<div class="tp" data-open="${esc(x.c.key)}" title="${esc(x.c.name)}">${preview(x.c, 'img').replace(/<\/div>$/, `<span class="rk">${i + 1}</span><span class="st ${isLive(x.c) ? '' : 'off'}">${statusText(x.c)}</span></div>`)}
          <div class="n"><span>${esc(x.c.name)}</span>${f ? '<span class="tag warn" data-tip="' + esc(f.text) + '">Fatigue</span>' : noOrd ? '<span class="tag bad" data-tip="Over £1,000 spent with no Triple Whale orders in this period">No orders</span>' : ''}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.stage)} · ${esc(x.c.format)}</div>
          <div class="ms">${m4.map((k) => `<div><span>${METRIC[k].label}</span><b>${v$(k, x.v[k])}</b>${isNA(x.v[k]) ? '' : dl(k, x.v[k], x.pv?.[k])}</div>`).join('')}</div></div>`; }).join('') || '<div class="muted small">No creatives ran in this selection.</div>'}</div></section>
    <p class="foot">One row per Meta ad, Google ad or Performance Max asset group, never merged; names repeat, so the ID is always shown. “–” = the sandbox has no data for it (hover for why). All numbers are synthetic sandbox data, not real Fabergé results.</p>`;
  bind();
  drawMain(list, weekVals);
}

function mixPop() {
  const cur = S.mix.length ? S.mix : [S.chart];
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const item = (k) => { const on = cur.includes(k); const ok = on || canAdd(cur, k); return `<label class="mi ${ok ? '' : 'off'}" data-mixk="${k}"><input type="checkbox" ${on ? 'checked' : ''} ${ok ? '' : 'disabled'}><i class="swatch" style="background:${CM[k].color}"></i>${CM[k].label}<small>${CM[k].kind === 'bar' ? 'bars' : 'line'}</small></label>`; };
  return `<div class="pop right mixpop"><h5>Presets</h5><div class="presets">${PRESETS.map(([n, ks, why]) => `<div class="preset ${same(cur, ks) ? 'on' : ''}" data-preset="${ks.join('~')}"><b>${n} · ${ks.map((k) => CM[k].label).join(' + ')}</b><span>${why}</span></div>`).join('')}</div>
    <div class="cols"><div><h5>Totals (bars)</h5>${['spend', 'impressions', 'clicks', 'atc', 'purchases', 'revenue'].map(item).join('')}</div><div><h5>Rates (lines)</h5>${['ctr', 'cpc', 'cpm', 'cpatc', 'twRoas'].map(item).join('')}</div></div>
    <div class="rule">Up to 3 metrics on 2 axes. Metrics share an axis only when they share a unit, so small numbers are never flattened by big ones. Weekly add to carts come from the ad platforms; purchases and revenue from Triple Whale.</div>
    <div class="pf"><button class="btn sm" data-mixclear>Single metric</button><button class="btn sm lime" data-popclose>Done</button></div></div>`;
}
async function drawMain(list, weekVals) {
  const el = $('#chart'); const lg = $('#legend'); if (!el) return;
  const keys = chartKeys();
  let labels; let tips; let buckets; let hi = [];
  if (S.gran === 'day') {
    el.innerHTML = '<div class="muted small" style="padding:40px 0;text-align:center">Loading days…</div>';
    try { const d = await loadDaily(list.map((c) => c.key)); if (S.page !== 'overview' || !$('#chart')) return;
      const src = { platform: 'p', tw: 'tw', ga4: 'ga' }[S.source] || 'tw';
      buckets = d.current.p.map((p, i) => { const tw = d.current.tw[i] || {}; const site = d.current[src]?.[i] || {}; return { spend: p.spend || 0, impressions: p.impressions || 0, clicks: p.clicks || 0, atc: S.source === 'platform' ? (p.atc || 0) : (site.atc || 0), revenue: tw.revenue || 0, orders: tw.orders || 0 }; });
      labels = d.current.p.map((p) => dShort(p.d)); tips = d.current.p.map((p) => dLong(p.d));
    } catch (e) { el.innerHTML = `<div class="muted small">${esc(e.message)}</div>`; return; }
  } else {
    buckets = weekVals.map(({ a }) => ({ spend: a.spend, impressions: a.impressions, clicks: a.clicks, atc: a.atc, revenue: a.twRevenue, orders: a.twOrders }));
    labels = weekVals.map(({ w }) => dShort(w.start)); tips = weekVals.map(({ w }) => `Week of ${dLong(w.start)}`); hi = weekVals.map(({ w }) => w.start <= S.end && w.end >= S.start);
  }
  const units = [...unitsOf(keys)];
  const series = keys.map((k) => ({ name: CM[k].label, color: CM[k].color, kind: CM[k].kind, axis: units.indexOf(CM[k].unit) === 0 ? 'l' : 'r', values: buckets.map((b) => cmVal(k, b)), fmt: cmFmt(k) }));
  const lk = keys.find((k) => CM[k].unit === units[0]); const rk = keys.find((k) => CM[k].unit === units[1]);
  if (keys.length === 1 && CM[keys[0]].kind === 'bar') {
    barChart(el, buckets.map((b, i) => ({ label: labels[i], tipLabel: tips[i], v: cmVal(keys[0], b), hi: hi[i] })), { fmt: cmFmt(keys[0]), fmtAxis: cmAxis(keys[0]), height: 200 });
    if (S.gran === 'week') el.querySelectorAll('g[data-i]').forEach((g) => { g.style.cursor = 'pointer'; g.addEventListener('click', () => { const w = S.info.weeks[+g.dataset.i]; S.period = 'custom'; S.start = w.start; S.end = w.end; reload(); }); });
    lg.innerHTML = S.gran === 'week' ? `<span><i style="background:var(--lime)"></i>Selected period</span><span><i style="background:#e9ebe6"></i>Other weeks</span><span class="muted">Weeks Mon–Sun · ${S.info.weeks.length} complete weeks in the sandbox</span>` : `<span><i style="background:var(--lime)"></i>${esc(CM[keys[0]].label)} per day</span>`;
    return;
  }
  combo(el, { labels, tipLabels: tips, hi, series, fmtL: cmAxis(lk), fmtR: rk ? cmAxis(rk) : String, height: 220 });
  lg.innerHTML = series.map((sr) => `<span><i class="${sr.kind === 'bar' ? '' : 'ln'}" style="background:${sr.color}"></i>${esc(sr.name)}${sr.axis === 'r' ? ' (right axis)' : ''}</span>`).join('') + (S.gran === 'week' ? '<span class="muted">faded bars = weeks outside the selected period</span>' : '');
}

// ================================================================ creatives page
function renderCreatives() {
  const list = filtered(); const t = tot(list); const pt = tot(list, 'compare'); const fat = fatigueMap();
  const rows = list.map((c) => ({ c, v: vals(c), pv: S.nums.compare ? vals(c, 'compare') : null })).filter((x) => x.v.spend > 0).sort((a, b) => b.v.spend - a.v.spend);
  const crFacts = { ...factsPeriod(), creatives: list.length, active: list.filter(isLive).length, totals: factsTotals(t, pt, ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas']),
    topBySpend: rows.slice(0, 12).map((x) => ({ name: x.c.name, id: x.c.id, channel: x.c.channel, stage: x.c.stage, format: x.c.format, status: x.c.status, fatigue: fat.has(x.c.key) ? fat.get(x.c.key).text : null, spend: roundv(x.v.spend), spendChangePct: chgPct('spend', x.v.spend, x.pv?.spend), ctr: roundv(x.v.ctr), ctrChangePct: chgPct('ctr', x.v.ctr, x.pv?.ctr), atc: roundv(x.v.atc), twRoas: roundv(x.v.twRoas), twRoasChangePct: chgPct('twRoas', x.v.twRoas, x.pv?.twRoas) })),
    bestCtrWithVolume: rows.filter((x) => x.v.impressions > 5000 && !isNA(x.v.ctr)).sort((a, b) => b.v.ctr - a.v.ctr).slice(0, 3).map((x) => ({ name: x.c.name, channel: x.c.channel, ctr: roundv(x.v.ctr), impressions: roundv(x.v.impressions) })),
    bestRoasWithSpend: rows.filter((x) => x.v.spend >= 100 && !isNA(x.v.twRoas) && x.v.twRoas != null).sort((a, b) => b.v.twRoas - a.v.twRoas).slice(0, 3).map((x) => ({ name: x.c.name, channel: x.c.channel, twRoas: roundv(x.v.twRoas), spend: roundv(x.v.spend) })) };
  $('#app').innerHTML = `${head('Creatives', `Every Meta ad, Google ad and Performance Max asset group on its own · ${list.length} match · ${esc(range(S.start, S.end))}`)}
    <section class="card"><div class="ch"><div><h3>${S.level === 'creatives' ? 'Every creative on its own' : 'Grouped by ' + (LEVELS.find(([v]) => v === S.level)?.[1] || S.level).toLowerCase()}</h3><div class="sub">${list.length} creatives · ${esc(range(S.start, S.end))}</div></div><span class="right">${aiBtn('creatives', crFacts)}</span></div>${aiOut('creatives', crFacts)}${levelTable(list)}${pager(list)}</section>
    <p class="foot">Names repeat, so the ID is always shown. “–” = the sandbox has no data for it (hover for why). Sandbox data.</p>`;
  bind();
}
function levelTable(list, limit) {
  const fat = fatigueMap(); const full = !limit;
  const COMPACT = ['spend', 'ctr', 'atc', 'purchases', 'twRoas'];
  const tb = `<div class="tbar"><span class="tabs">${LEVELS.map(([v, l]) => `<button class="${S.level === v ? 'on' : ''}" data-level="${v}">${l}</button>`).join('')}</span>
    <div class="right">
      <span class="sel" data-pop="src"><span class="k">Site numbers</span>${SOURCES[S.source].label}${I.down}${pop === 'src' ? `<div class="pop right">${Object.entries(SOURCES).map(([v, s]) => `<div class="mi ${S.source === v ? 'on' : ''}" data-src="${v}">${s.label}</div>`).join('')}<p>Sessions, add to carts, checkouts, purchases and revenue come from here. TW ROAS is always Triple Whale.</p></div>` : ''}</span>
      ${full && S.level === 'creatives' ? `<span class="sel" data-pop="group"><span class="k">Group</span>${{ none: 'None', campaign: 'Campaign', channel: 'Channel', stage: 'Funnel stage', format: 'Format' }[S.groupBy]}${I.down}${pop === 'group' ? `<div class="pop right">${[['none', 'None'], ['campaign', 'By campaign'], ['channel', 'By channel'], ['stage', 'By funnel stage'], ['format', 'By format']].map(([v, l]) => `<div class="mi ${S.groupBy === v ? 'on' : ''}" data-group="${v}">${l}</div>`).join('')}</div>` : ''}</span>` : ''}
      ${full ? `<span class="sel" data-pop="cols">${I.cols}${COLSET_NAMES[S.cols]}${I.down}${pop === 'cols' ? `<div class="pop right">${Object.entries(COLSET_NAMES).map(([v, l]) => `<div class="mi ${S.cols === v ? 'on' : ''}" data-cols="${v}">${l}<small>${COLSETS[v].length} columns</small></div>`).join('')}</div>` : ''}</span>` : ''}
      <span class="sel" data-toggle="change" data-tip="Show change against the comparison period"><span class="k">Show change</span><span class="switch ${S.showChange ? 'on' : ''}"><i></i></span></span>
    </div></div>`;
  const cols = full ? COLSETS[S.cols] : COMPACT;
  const th = (key) => `<th data-sort="${key}" data-tip="${esc(METRIC[key].def + (METRIC[key].src ? ` Source: ${SOURCES[S.source].label}.` : ''))}">${METRIC[key].label}${S.sort.key === key ? `<span class="ar">${S.sort.dir > 0 ? '↑' : '↓'}</span>` : ''}</th>`;
  const td = (key, v, pv) => `<td>${v$(key, v)}${isNA(v) ? '' : `<span class="sub">${dl(key, v, pv)}</span>`}</td>`;
  const T = tot(list); const TP = ptot() || {};
  if (S.level === 'creatives') {
    const sorted = [...list].sort((a, b) => { const x = sv(a, S.sort.key); const y = sv(b, S.sort.key); return (x > y ? 1 : x < y ? -1 : 0) * S.sort.dir; });
    const pageRows = limit ? sorted.slice(0, limit) : sorted.slice(S.pageNo * S.rows, (S.pageNo + 1) * S.rows);
    const row = (c) => { const v = vals(c); const pv = S.nums.compare ? vals(c, 'compare') : {}; const on = isLive(c); const f = fat.get(c.key); const noOrd = c.stage === 'Conversion' && v.spend > 1000 && !(v._tw?.orders);
      return `<tr data-open="${esc(c.key)}" class="${S.open === c.key ? 'sel-row' : ''}"><td class="l" style="width:1%"><span class="status ${on ? 'on' : ''}"><i></i>${statusText(c)}</span></td>
        <td class="l"><div class="nm">${preview(c, 'cr')}<div><div class="n" title="${esc(c.name)}">${esc(c.name)}${f ? ' <span class="tag warn" data-tip="' + esc(f.text) + '">Fatigue</span>' : noOrd ? ' <span class="tag bad" data-tip="Over £1,000 spent with no Triple Whale orders in this period">No orders</span>' : ''}${smallSample(v).length && v.spend ? ' <span class="tag" data-tip="Too little data to judge rates">Small sample</span>' : ''}</div><div class="i">${chDot(c.channel)}${esc(c.channel)} · <span data-tip="${esc(c.stageWhy)}">${esc(c.stage)}</span> · ${esc(c.format)}${full ? '' : ` · ID ${esc(c.id)}`}${c.sharedName ? ` · <span data-tip="${c.sharedName} creatives share this name; the ID tells them apart">same name ×${c.sharedName}</span>` : ''}</div><div class="i" title="${esc(c.campaign)}"><span style="overflow:hidden;text-overflow:ellipsis">${esc(c.campaign)}</span>${c.product ? ` · <span data-tip="Product or collection featured (from the landing page)">${esc(c.product)}</span>` : ''}</div></div></td>
        ${full ? `<td class="l id" data-tip="${c.key.startsWith('pmax') ? 'Asset group ID' : 'Ad ID'}">${esc(c.id)}</td>` : ''}
        ${cols.map((key) => td(key, v[key], pv[key])).join('')}<td style="width:1%"><span class="more">···</span></td></tr>`; };
    let body = '';
    if (full && S.groupBy !== 'none') {
      const kf = { campaign: (c) => c.campaign, channel: (c) => c.channel, stage: (c) => c.stage, format: (c) => c.format }[S.groupBy];
      const gm = new Map(); for (const c of sorted) { const g = kf(c); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
      for (const [g, cs] of [...gm.entries()].sort((a, b) => tot(b[1]).spend - tot(a[1]).spend)) { const gv = tot(cs); const gp = ptot((c) => kf(c) === g) || {}; body += `<tr class="grp"><td class="l" colspan="${full ? 3 : 2}">${esc(g)} <span class="muted" style="font-weight:400">· ${cs.length} creatives</span></td>${cols.map((key) => td(key, gv[key], gp[key])).join('')}<td></td></tr>${cs.map(row).join('')}`; }
    } else body = pageRows.map(row).join('');
    return `${tb}<div class="tw"><table class="t ${full ? 'full' : ''}"><thead><tr><th class="l">Status</th><th class="l" data-sort="name">Creative${S.sort.key === 'name' ? `<span class="ar">${S.sort.dir > 0 ? '↑' : '↓'}</span>` : ''}</th>${full ? '<th class="l">ID</th>' : ''}${cols.map(th).join('')}<th></th></tr></thead>
      <tbody>${body || `<tr><td colspan="${cols.length + (full ? 4 : 3)}" style="text-align:center;color:var(--ink-3);height:120px;cursor:default">No creatives match. Clear a filter or widen the dates.</td></tr>`}</tbody>
      <tfoot><tr><td class="tt" colspan="${full ? 3 : 2}">Totals <span>${list.length} creatives · each counted once</span></td>${cols.map((key) => `<td>${v$(key, T[key])}${isNA(T[key]) ? '' : `<span class="sub">${dl(key, T[key], TP[key])}</span>`}</td>`).join('')}<td></td></tr></tfoot></table></div>`;
  }
  const kf = { campaigns: (c) => c.campaign, channels: (c) => c.channel, stages: (c) => c.stage, markets: (c) => c.market || '—', formats: (c) => c.format || '—' }[S.level];
  const gm = new Map(); for (const c of list) { const g = kf(c); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
  const gs = [...gm.entries()].map(([g, cs]) => ({ g, cs, v: tot(cs), pv: ptot((c) => kf(c) === g) || {} })).sort((a, b) => b.v.spend - a.v.spend).slice(0, limit || Infinity);
  const name = LEVELS.find((l) => l[0] === S.level)[1].replace(/s$/, '');
  const maxSpend = Math.max(...gs.map((x) => x.v.spend), 0) || 1;
  const rowLogo = (x) => (S.level === 'channels' ? chDot(x.g) : S.level === 'campaigns' ? chDot(x.cs[0].channel) : '');
  return `${tb}<div class="tw"><table class="t grp-t"><thead><tr><th class="l">${name}</th><th class="l" data-tip="Spend per week, last 8 weeks; blue = selected period">8-week trend</th>${S.level === 'campaigns' ? '<th data-tip="Daily budget set on the campaign">Budget / day</th>' : ''}${cols.map(th).join('')}<th></th></tr></thead>
    <tbody>${gs.map((x) => `<tr data-drill="${esc(x.g)}" data-tip="Show this ${name.toLowerCase()}'s creatives"><td class="l"><div class="gname">${rowLogo(x)}<div><div class="n" title="${esc(x.g)}">${esc(x.g)}</div><div class="i">${x.cs.length} creative${x.cs.length === 1 ? '' : 's'} · ${x.cs.filter(isLive).length} active${S.level === 'campaigns' ? ` · ${esc(x.cs[0].channel)}` : ''} · ${fmt(T.spend ? x.v.spend / T.spend : 0, 'pct0')} of spend</div><div class="share"><span style="width:${(x.v.spend / maxSpend) * 100}%"></span></div></div></div></td><td class="l">${trendCell(x.cs)}</td>${S.level === 'campaigns' ? `<td>${x.cs[0].budget ? fmt(x.cs[0].budget, 'money') : '–'}</td>` : ''}${cols.map((key) => td(key, x.v[key], x.pv[key])).join('')}<td class="arrow">→</td></tr>`).join('')}</tbody>
    <tfoot><tr><td class="tt">Totals <span>${gs.length} rows · ${list.length} creatives</span></td><td></td>${S.level === 'campaigns' ? '<td></td>' : ''}${cols.map((key) => `<td>${v$(key, T[key])}${isNA(T[key]) ? '' : `<span class="sub">${dl(key, T[key], TP[key])}</span>`}</td>`).join('')}<td></td></tr></tfoot></table></div>`;
}
/** 8-week trend of a metric for a set of creatives, as tiny bars; selected weeks in blue. */
function trendCell(cs, key = 'spend') {
  const wk = S.weekly?.series || {}; const weeks = S.info.weeks.slice(-8);
  const vals = weeks.map((w) => { let a = 0; for (const c of cs) { const p = (wk[c.key] || []).find((x) => x.w === w.start); if (p) a += p[key] || 0; } return a; });
  const max = Math.max(...vals, 0) || 1; const W = 88; const H = 22; const bw = W / weeks.length;
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${vals.map((v, i) => { const h = Math.max(v ? 2 : 1, (v / max) * (H - 2)); const hi = weeks[i].start >= S.start && weeks[i].end <= S.end; return `<rect x="${i * bw + 1.5}" y="${H - h}" width="${bw - 3}" height="${h}" rx="1.5" fill="${hi ? '#475569' : '#cbd5e1'}"><title>Week of ${dShort(weeks[i].start)}: ${fmtM(key, v)}</title></rect>`; }).join('')}</svg>`;
}
function sv(c, k) { if (k === 'name') return c.name.toLowerCase(); const v = vals(c)[k]; return v == null || isNA(v) ? -Infinity : v; }
function pager(list) {
  if (S.level !== 'creatives' || S.groupBy !== 'none') return '';
  const n = list.length; const a = Math.min(n, S.pageNo * S.rows + 1); const b = Math.min(n, (S.pageNo + 1) * S.rows);
  return `<div class="pager"><span class="sel" data-pop="rows">Show ${S.rows} rows ${I.down}${pop === 'rows' ? `<div class="pop right">${[10, 25, 50, 100].map((r) => `<div class="mi ${S.rows === r ? 'on' : ''}" data-rows="${r}">${r} rows</div>`).join('')}</div>` : ''}</span><span>${a}–${b} of ${n}</span><button data-pg="-1" ${S.pageNo === 0 ? 'disabled' : ''}>‹</button><button data-pg="1" ${b >= n ? 'disabled' : ''}>›</button></div>`;
}

// ================================================================ creative panel
function bars(rows, { label, value, fmtV = (x) => fmt(x, 'int'), pctOf }) {
  const total = pctOf ?? rows.reduce((s, r) => s + r.v, 0); const max = Math.max(...rows.map((r) => r.v), 0) || 1;
  return `<table class="bl"><thead><tr><th>${label}</th><th class="r" style="padding-right:12px">${value}</th><th></th><th class="r">% of total</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.k)}</td><td class="v">${fmtV(r.v)}</td><td class="barc"><div class="pbar"><span style="width:${(r.v / max) * 100}%"></span></div></td><td class="p">${fmt(total ? r.v / total : 0, 'pct2').replace(/\.?0+%$/, '%')}</td></tr>`).join('')}</tbody></table>`;
}
const PTILES = ['spend', 'impressions', 'ctr', 'atc', 'twRoas'];
function openPanel(key) {
  const c = S.info.creatives.find((x) => x.key === key); if (!c) return;
  S.open = key; writeHash();
  const v = vals(c); const pv = S.nums.compare ? vals(c, 'compare') : {}; const r = ratioNow();
  const fat = fatigueMap().get(key); const p = c.preview || {}; const tw = v._tw; const ga = v._ga; const pp = v._p; const on = isLive(c);
  const wl = { '1_day': '1 day', '7_days': '7 days', '14_days': '14 days', '28_days': '28 days', lifetime: 'lifetime' };
  const cFacts = { ...factsPeriod(), creative: { name: c.name, id: c.id, channel: c.channel, format: c.format, stage: c.stage, stageWhy: c.stageWhy, campaign: c.campaign, audience: c.audience || null, market: c.market || null, product: c.product || null, status: c.status, ran: c.firstDay ? `${c.firstDay} to ${c.lastDay}` : null, copy: c.copy?.title || c.copy?.body ? `${c.copy.title || ''} ${c.copy.body || ''}`.trim().slice(0, 300) : null, fatigue: fat ? fat.text : null, inTripleWhale: !!c.inTripleWhale, inGa4: !!c.inGa4 },
    metrics: factsTotals(v, S.nums.compare ? pv : null, COLSETS.all.filter((k) => !isNA(v[k]))), noData: COLSETS.all.filter((k) => isNA(v[k])).map((k) => `${METRIC[k].label}: ${v[k].na}`),
    weekly: (S.weekly?.series?.[key] || []).map((x) => ({ week: x.w, inPeriod: x.w >= S.start && x.w <= S.end, spend: Math.round(x.spend), impressions: x.impressions, clicks: x.clicks, atc: x.atc, twRevenue: Math.round(x.twRevenue || 0) })),
    sources: { platform: { spend: roundv(pp.spend), atc: pp.atc, purchases: c.platform === 'Meta' ? 'not sent' : roundv(pp.purchases), revenue: c.platform === 'Meta' ? 'not sent' : roundv(pp.revenue) }, tripleWhale: c.inTripleWhale ? { spend: roundv(tw.spend), sessions: tw.sessions, atc: tw.atc, orders: roundv(tw.orders), revenue: roundv(tw.revenue) } : null, ga4: c.inGa4 ? { sessions: ga.sessions, atc: ga.atc, purchases: roundv(ga.purchases), revenue: roundv(ga.revenue) } : null } };
  const stat = (k) => `<div class="stat ${S.pmetric === k ? 'sel-a' : ''}" data-ptile="${k}"><div class="l"><span data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</span></div><div class="v">${isNA(v[k]) ? `<span class="na" data-tip="${esc(v[k].na)}">No data</span>` : fmtM(k, v[k])}</div><div class="f">${isNA(v[k]) ? '' : dl(k, v[k], pv[k])}</div></div>`;
  $('#panel').innerHTML = `<div class="p-h"><span class="ic">${p.image ? `<img src="${esc(p.image)}" alt="" onerror="this.remove()">` : 'F'}</span>
      <div style="min-width:0;flex:1"><h2>${esc(c.name)} <span class="tag ${on ? 'good' : ''}">${statusText(c)}</span>${fat ? '<span class="tag warn">Fatigue</span>' : ''}</h2>
      <div class="meta">${esc(c.stage)} · ${esc(c.channel)} · ${esc(c.format)}${c.firstDay ? ` · ran ${dNum(c.firstDay)} – ${dNum(c.lastDay)}` : ''} · ${c.key.startsWith('pmax') ? 'Asset group' : 'Ad'} ID <b>${esc(c.id)}</b></div></div>
      <button class="x" aria-label="Close">✕</button></div>
    <div class="p-sub"><span class="pill" style="height:32px;font-size:12px;cursor:default">${I.cal}${dNum(S.start)} – ${dNum(S.end)}</span><span class="pill" style="height:32px;font-size:12px;cursor:default">${I.attr}TW ${esc(S.model)} · ${esc(wl[S.window] || S.window)}</span><span class="sandbox">Sandbox data</span><span class="muted small" style="margin-left:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46%">Campaign: ${esc(c.campaign)}${c.group ? ` · ${c.platform === 'Meta' ? 'Ad set' : 'Ad group'}: ${esc(c.group)}` : ''}</span></div>
    <div class="p-b">
      ${fat ? `<div class="callout warn">⚠ <div><b>Fatigue signs.</b> ${esc(fat.text)}.</div></div>` : ''}
      <section class="card"><div class="ch"><div><h3>Performance by week</h3><div class="sub">values for ${esc(range(S.start, S.end))}${S.nums.compare ? ` vs ${esc(cmpName())}` : ''} · pick a metric to graph it, blue = selected weeks</div></div><span class="right">${aiBtn('creative', cFacts)}</span></div>${aiOut('creative', cFacts)}
        <div class="stats p">${PTILES.map(stat).join('')}</div><div class="chart" id="pchart"></div></section>
      <section class="card"><div class="ch"><h3>The creative</h3><span class="right muted small">${p.video ? `Video${p.youtubeId ? ` · YouTube ${esc(p.youtubeId)}` : ''} · ` : ''}sandbox placeholder preview</span></div><div class="prev-grid">${preview(c, 'prev')}
        <dl class="facts"><dt>${c.key.startsWith('pmax') ? 'Asset group ID' : 'Ad ID'}</dt><dd><b>${esc(c.id)}</b></dd>${c.creativeId && c.creativeId !== c.id ? `<dt>Creative ID</dt><dd>${esc(c.creativeId)}</dd>` : ''}
          <dt>Channel</dt><dd>${esc(c.channel)} · ${esc(c.format)}</dd><dt>Campaign</dt><dd>${esc(c.campaign)} <span class="muted">· ${esc(c.campaignId)}</span></dd>${c.group ? `<dt>${c.platform === 'Meta' ? 'Ad set' : 'Ad group'}</dt><dd>${esc(c.group)}</dd>` : ''}
          <dt>Funnel stage</dt><dd>${esc(c.stage)} <span class="muted">— ${esc(c.stageWhy)}</span></dd>${c.audience ? `<dt>Audience</dt><dd>${esc(c.audience)}</dd>` : ''}<dt>Market</dt><dd>${esc(c.market || '—')}</dd>
          <dt>Featured</dt><dd>${esc(c.product || '—')}</dd><dt>Status</dt><dd>${esc(c.status)}</dd>
          ${c.copy?.title || c.copy?.body ? `<dt>Copy</dt><dd><b>${esc(c.copy.title || '')}</b> ${esc(c.copy.body || '')}</dd>` : ''}${c.copy?.headlines?.length ? `<dt>Headlines</dt><dd>${c.copy.headlines.map(esc).join(' · ')}</dd>` : ''}</dl></div></section>
      <div class="cols2">
        <section class="card"><div class="ch"><h3>All metrics</h3></div><table class="kv"><thead><tr><th>Metric</th><th>This period</th><th>${S.nums.compare ? `Comparison${r !== 1 ? '*' : ''}` : ''}</th><th></th></tr></thead><tbody>
          ${COLSETS.all.map((k) => `<tr><td data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</td><td><b>${v$(k, v[k])}</b></td><td class="muted">${S.nums.compare ? (isNA(pv[k]) || pv[k] == null ? '–' : fmtM(k, METRIC[k].kind === 'sum' ? pv[k] * r : pv[k])) : ''}</td><td>${isNA(v[k]) ? '' : dl(k, v[k], pv[k])}</td></tr>`).join('')}</tbody></table>${r !== 1 ? '<p class="muted small" style="margin:8px 0 0">* scaled to the same number of days</p>' : ''}</section>
        <div class="stack"><section class="card"><div class="ch"><h3>Same creative, three sources</h3></div><table class="kv"><thead><tr><th></th><th>${c.platform === 'Meta' ? 'Meta' : 'Google Ads'}</th><th>Triple Whale</th><th>GA4</th></tr></thead><tbody>
          <tr><td>Spend</td><td>${fmt(pp.spend || 0, 'money')}</td><td>${c.inTripleWhale ? fmt(tw.spend || 0, 'money') : '–'}</td><td>–</td></tr>
          <tr><td>Sessions</td><td>${c.platform === 'Meta' ? `${fmt(pp.lpv || 0, 'int')} LPV` : '–'}</td><td>${c.inTripleWhale ? fmt(tw.sessions || 0, 'int') : '–'}</td><td>${c.inGa4 ? fmt(ga.sessions || 0, 'int') : '<span class="na" data-tip="No GA4 sessions could be tied to this ad">–</span>'}</td></tr>
          <tr><td>Add to carts</td><td>${fmt(pp.atc || 0, 'int')}</td><td>${c.inTripleWhale ? fmt(tw.atc || 0, 'int') : '–'}</td><td>${c.inGa4 ? fmt(ga.atc || 0, 'int') : '–'}</td></tr>
          <tr><td>Purchases</td><td>${c.platform === 'Meta' ? '<span class="na" data-tip="Meta sends no purchase events">–</span>' : fmt(pp.purchases || 0, 'dec1')}</td><td>${c.inTripleWhale ? fmt(tw.orders || 0, 'dec1') : '–'}</td><td>${c.inGa4 ? fmt(ga.purchases || 0, 'dec1') : '–'}</td></tr>
          <tr><td>Revenue</td><td>${c.platform === 'Meta' ? '<span class="na">–</span>' : fmt(pp.revenue || 0, 'money')}</td><td>${c.inTripleWhale ? fmt(tw.revenue || 0, 'money') : '–'}</td><td>${c.inGa4 ? fmt(ga.revenue || 0, 'money') : '–'}</td></tr></tbody></table></section><div id="pbd" class="stack"></div></div>
      </div>
    </div>`;
  $('#panel').classList.add('open'); $('#scrim').classList.add('on');
  document.querySelectorAll('tr.sel-row').forEach((x) => x.classList.remove('sel-row')); document.querySelectorAll(`tr[data-open="${CSS.escape(key)}"]`).forEach((x) => x.classList.add('sel-row'));
  const s = S.weekly?.series?.[key] || []; const k = S.pmetric;
  const wv = (x) => ({ spend: x.spend, impressions: x.impressions, clicks: x.clicks, ctr: x.impressions ? x.clicks / x.impressions : null, atc: x.atc, twRoas: x.spend ? (x.twRevenue || 0) / x.spend : null })[k];
  if (s.length) barChart($('#pchart'), s.map((x) => ({ label: dShort(x.w), tipLabel: `Week of ${dLong(x.w)}`, v: wv(x), hi: x.w <= S.end && addDays(x.w, 6) >= S.start })), { fmt: (v) => fmtM(k, v), fmtAxis: axisFmt(k), height: 180 });
  else $('#pchart').innerHTML = '<div class="muted small">No weekly data for this creative.</div>';
  if (c.platform === 'Meta') loadBreakdowns().then((bd) => {
    if (S.open !== key) return;
    const NICE = (x) => String(x || '').replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    const pl = (bd.metaPlacements || []).filter((x) => x.key === key).sort((a, b) => b.spend - a.spend).slice(0, 8).map((x) => ({ k: `${NICE(x.platform)} · ${NICE(x.position)}`, v: x.spend }));
    const co = (bd.metaCountries || []).filter((x) => x.key === key).sort((a, b) => b.spend - a.spend).slice(0, 6).map((x) => ({ k: x.country, v: x.spend }));
    const el = $('#pbd'); if (!el) return;
    el.innerHTML = `${pl.length ? `<section class="card" style="margin-top:16px"><div class="ch"><h3>Placement</h3></div>${bars(pl, { label: 'Placement', value: 'Spend', fmtV: (x) => fmt(x, 'money') })}</section>` : ''}${co.length ? `<section class="card" style="margin-top:16px"><div class="ch"><h3>Country</h3></div>${bars(co, { label: 'Country', value: 'Spend', fmtV: (x) => fmt(x, 'money') })}</section>` : ''}`;
  }).catch(() => {});
}
function closePanel() { S.open = null; writeHash(); $('#panel').classList.remove('open'); $('#scrim').classList.remove('on'); document.querySelectorAll('tr.sel-row').forEach((x) => x.classList.remove('sel-row')); }
$('#scrim').onclick = closePanel;
$('#panel').addEventListener('click', (e) => { if (e.target.closest('.x')) return closePanel(); const t = e.target.closest('[data-ptile]'); if (t) { S.pmetric = t.dataset.ptile; openPanel(S.open); return; }
  const g = e.target.closest('[data-aigen]'); if (g) { aiRun(g, () => openPanel(S.open)); return; }
  const c = e.target.closest('[data-aiclear]'); if (c) { delete AI_OUT[c.dataset.aiclear]; openPanel(S.open); return; }
  if (e.target.closest('[data-view="settings"]')) { closePanel(); S.page = 'settings'; writeHash(); render(); } });

// ================================================================ weekly report
/** Funnel steps for a list. Each step rate is worked out only over creatives that report both that step and the previous step with data, so steps never mix one source's numerator with another's denominator. */
function steps(list, which) {
  const t = tot(list, which); if (!t) return null; const g = (k) => (isNA(t[k]) ? null : t[k]);
  const KS = [['impressions', 'Impressions'], ['clicks', 'Clicks'], ['sessions', 'Sessions'], ['atc', 'Add to carts'], ['checkouts', 'Checkouts'], ['purchases', 'Purchases']];
  const per = list.map((c) => vals(c, which));
  const out = KS.map(([k, l]) => ({ k, l, v: g(k), na: isNA(t[k]) ? t[k].na : null, cov: t._coverage?.[k]?.share ?? null, covWhy: t._coverage?.[k]?.why || null, rate: null }));
  for (let j = 1; j < out.length; j++) {
    if (out[j].v == null) continue;
    let i = j - 1; while (i > 0 && out[i].v == null) i--; // compare with the nearest earlier step that has data
    const a = out[i].k; const b = out[j].k; let num = 0; let den = 0;
    for (const v of per) { if (isNA(v[a]) || isNA(v[b]) || v[a] == null || v[b] == null) continue; num += v[b]; den += v[a]; }
    out[j].rate = den ? num / den : null; out[j].from = out[i].l;
  }
  return out;
}
const RATE = ['Click-through', 'Click → session', 'Session → add to cart', 'Add to cart → checkout', 'Checkout → purchase'];
function groupTbl(list, kf, label) {
  const cols = ['spend', 'impressions', 'ctr', 'cpc', 'sessions', 'atc', 'purchases', 'revenue', 'twRoas', 'bookings', 'enquiries'];
  const gm = new Map(); for (const c of list) { const g = kf(c) || '—'; if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
  const gs = [...gm.entries()].map(([g, cs]) => ({ g, cs, v: tot(cs), pv: ptot((c) => (kf(c) || '—') === g) || {} })).sort((a, b) => b.v.spend - a.v.spend);
  return `<div class="tw"><table class="t"><thead><tr><th class="l">${label}</th><th>Creatives</th>${cols.map((k) => `<th data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</th>`).join('')}</tr></thead><tbody>${gs.map((x) => `<tr style="cursor:default"><td class="l" style="max-width:340px;overflow:hidden;text-overflow:ellipsis">${esc(x.g)}</td><td>${x.cs.length}</td>${cols.map((k) => `<td>${v$(k, x.v[k])}${isNA(x.v[k]) ? '' : `<span class="sub">${dl(k, x.v[k], x.pv[k])}</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/** The report's performance table: every creative that ran, each metric Fabergé's request lists, grouped by funnel stage. */
const CT_COLS = [['spend'], ['impressions'], ['reach'], ['frequency'], ['cpm'], ['clicks'], ['ctr'], ['cpc'], ['sessions'], ['lpv', 'LPV'], ['atc', 'Add to carts'], ['checkouts'], ['purchases'], ['revenue'], ['cpa', 'Cost / purchase'], ['twRoas'], ['bookings', 'Appointments'], ['enquiries']];
function creativeTable(items) {
  const ran = items.filter((x) => x.v.spend > 0 || x.v.impressions > 0);
  return S.info.stages.map((st) => {
    const rows = ran.filter((x) => x.c.stage === st).sort((a, b) => b.v.spend - a.v.spend); if (!rows.length) return '';
    const stSpend = rows.reduce((a, x) => a + x.v.spend, 0);
    return `<h3 class="ct-h">${esc(st)} <span class="muted" style="font-weight:500">· ${rows.length} creatives · ${fmtM('spend', stSpend)} spend</span></h3>
      <div class="tw"><table class="t rt ct"><thead><tr><th class="l">Creative</th><th class="l">Format · featured</th><th data-tip="Share of this stage's spend">Share</th>${CT_COLS.map(([k, l]) => `<th data-tip="${esc(METRIC[k].def)}">${l || METRIC[k].label}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((x) => `<tr data-open="${esc(x.c.key)}"><td class="l"><div class="nm">${preview(x.c, 'cr')}<div><div class="n" title="${esc(x.c.name)}">${esc(x.c.name)}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ID ${esc(x.c.id)}</div></div></div></td><td class="l"><div class="fx"><div>${esc(x.c.format || '–')}</div><div class="muted small" title="${esc(x.c.product || '')}">${esc(x.c.product || '–')}</div></div></td><td>${fmt(stSpend ? x.v.spend / stSpend : 0, 'pct0')}</td>${CT_COLS.map(([k]) => `<td>${v$(k, x.v[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }).join('');
}
function renderReport() {
  const i = S.info; const list = filtered(); const { cur, cmp } = resolve(); const r = ratioNow(); const fat = fatigueMap();
  const t = tot(list); const pt = ptot();
  const items = list.map((c) => ({ c, v: vals(c), pv: S.nums.compare ? vals(c, 'compare') : null }));
  const med = {}; for (const st of i.stages) { const vs = items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100).map((x) => x.v); med[st] = { cpm: median(vs.map((v) => v.cpm)), ctr: median(vs.map((v) => v.ctr)), twRoas: median(vs.map((v) => (isNA(v.twRoas) ? null : v.twRoas))), spendPerCreative: median(vs.map((v) => v.spend)) }; }
  const link = (c) => `<a class="rl" data-open="${esc(c.key)}">${esc(c.name)}</a>`;
  const bw = stageWinners(items);
  const fs = steps(list, 'current'); const fp = S.nums.compare ? steps(filtered('compare'), 'compare') : null; const rate = (st, j) => (st && j ? st[j].rate : null);
  let worst = -1; for (let j = 2; j < fs.length; j++) if (rate(fs, j) != null && (worst < 0 || rate(fs, j) < rate(fs, worst))) worst = j;
  const sugg = items.filter((x) => x.v.spend > 0).map((x) => ({ ...x, s: suggest(x.c, x.v, x.pv, fat.get(x.c.key), med, i) }));
  const ACTIONS = [['Scale', 'good', 'Working well above its stage median: give it more budget.'], ['Refresh', 'warn', 'Fatigue signs or a weak stage metric: new creative on the same idea.'], ['Review / pause', 'bad', 'Spend without orders: check tracking, then pause or cut.'], ['Test new version', 'vio', 'Below the stage median: test a variant before deciding.'], ['Wait', '', 'Too little data to judge yet.']];
  const byAction = ACTIONS.map(([a, cls, why]) => ({ a, cls, why, rows: sugg.filter((x) => x.s.action === a).sort((x, y) => y.v.spend - x.v.spend) })).filter((g) => g.rows.length);
  const fatList = items.filter((x) => fat.has(x.c.key));
  const ch = (k) => (pt && !isNA(t[k]) && !isNA(pt[k]) ? change(k, t[k], pt[k], r) : null);
  const pctTxt = (k) => { const c = ch(k); return c && c.pct != null ? `${c.pct >= 0 ? 'up' : 'down'} ${fmtPct(Math.abs(c.pct)).replace(/^[+−±]/, '')}` : ''; };
  const n = (v, k) => `<b>${isNA(v) ? '–' : fmtM(k, v)}</b>`;
  const cmpTxt = cmp ? ` against the ${cmpShort()}` : '';
  // ---- prose summary
  const p1 = `Fabergé spent ${n(t.spend, 'spend')} across <b>${list.length}</b> creatives${cmp ? ` (${pctTxt('spend')}${cmpTxt})` : ''}. They were shown ${n(t.impressions, 'impressions')} times and clicked ${n(t.clicks, 'clicks')} times, a CTR of ${n(t.ctr, 'ctr')}${cmp && pctTxt('ctr') ? ` (${pctTxt('ctr')})` : ''}. ${isNA(t.atc) ? '' : `${n(t.atc, 'atc')} add to carts followed${cmp && pctTxt('atc') ? ` (${pctTxt('atc')})` : ''}.`}`;
  const twO = items.reduce((a, x) => a + (x.v._tw?.orders || 0), 0);
  const p2 = `Triple Whale credits these ads with ${n(twO, 'purchases')} orders worth ${n(t._twRev || 0, 'revenue')}, a TW ROAS of ${n(t.twRoas, 'twRoas')}${S.source !== 'tw' && !isNA(t.purchases) ? ` (${SOURCES[S.source].label} counts ${n(t.purchases, 'purchases')} purchases worth ${n(isNA(t.revenue) ? NAV : t.revenue, 'revenue')})` : ''}. Purchases are rare in this data, so ROAS rests on very few orders; add to carts and leads are the steadier signals this week.`;
  const stageSentences = bw.filter((b) => b.best).map((b) => `<b>${b.st}</b> is judged on ${METRIC[b.key].label}${b.fallback ? ' (no Triple Whale revenue in this stage)' : ''}: ${link(b.best.c)} leads at <b>${fmtM(b.key, b.best.v[b.key])}</b>${b.worst ? `, while ${link(b.worst.c)} trails at <b>${fmtM(b.key, b.worst.v[b.key])}</b>` : ''}.`);
  const dropTxt = worst > 0 ? `The funnel loses most people between <b>${(fs[worst].from || fs[worst - 1].l).toLowerCase()}</b> and <b>${fs[worst].l.toLowerCase()}</b>: only <b>${fmt(rate(fs, worst), 'pct2')}</b> continue${fp && rate(fp, worst) ? ` (${fmt(rate(fp, worst), 'pct2')} in the comparison)` : ''}.` : '';
  const fatTxt = fatList.length ? `<b>${fatList.length}</b> creative${fatList.length === 1 ? ' shows' : 's show'} fatigue, their CTR falling well below their own best while frequency rose: ${fatList.slice(0, 3).map((x) => link(x.c)).join(', ')}${fatList.length > 3 ? ` and ${fatList.length - 3} more` : ''}.` : 'No creative shows fatigue signs this period.';
  const todo = [byAction.find((g) => g.a === 'Scale')?.rows[0], byAction.find((g) => g.a === 'Refresh')?.rows[0], byAction.find((g) => g.a === 'Review / pause')?.rows[0]].filter(Boolean);
  // ---- helpers
  const matrix = (title, kf) => {
    const groups = [...new Set(list.map(kf))].map((g) => { const cs = list.filter((c) => kf(c) === g); return { g, st: steps(cs, 'current'), spend: tot(cs).spend }; }).sort((a, b) => b.spend - a.spend);
    const meds = RATE.map((_, k) => median(groups.map((x) => rate(x.st, k + 1))));
    return `<div class="tw"><table class="t rt heat"><thead><tr><th class="l">${title}</th><th>Spend</th>${RATE.map((nm) => `<th>${nm}</th>`).join('')}</tr></thead><tbody>
      ${groups.map((x) => `<tr style="cursor:default"><td class="l">${title === 'Channel' ? chDot(x.g) + ' ' : ''}${esc(x.g)}</td><td>${fmtM('spend', x.spend)}</td>${RATE.map((_, k) => { const rr = rate(x.st, k + 1); if (rr == null) return `<td><span class="na" data-tip="${esc(x.st[k].v === 0 ? `No ${x.st[k].l.toLowerCase()} to start from` : x.st[k + 1].na || x.st[k].na || 'No data')}">–</span></td>`; const low = meds[k] && rr < meds[k] * 0.6 && groups.length > 2; return `<td class="${low ? 'low' : ''}">${fmt(rr, 'pct2')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const lead = (kf, label) => { const gm = new Map(); for (const x of items) { const g = kf(x.c) || '—'; gm.set(g, (gm.get(g) || []).concat(x)); } const gs = [...gm.entries()].map(([g, xs]) => ({ g, v: tot(xs.map((x) => x.c)) })).sort((a, b) => b.v.spend - a.v.spend); if (!gs.length) return ''; const top = gs[0]; const bestCtr = [...gs].filter((x) => x.v.impressions > 5000).sort((a, b) => (b.v.ctr || 0) - (a.v.ctr || 0))[0]; return `<b>${esc(top.g)}</b> took <b>${fmt(t.spend ? top.v.spend / t.spend : 0, 'pct0')}</b> of spend${gs.length > 1 && bestCtr ? `; the best CTR among ${label}s with real volume was <b>${esc(bestCtr.g)}</b> at <b>${fmtM('ctr', bestCtr.v.ctr)}</b>` : ''}.`; };
  const sec = (num, id, title, body, intro = '') => `<section class="rsec" id="${id}"><div class="eyebrow">${num} — ${title.toUpperCase()}</div><h2>${title}</h2>${intro ? `<p class="prose">${intro}</p>` : ''}${body}</section>`;
  const kpi = (k, label) => `<div class="kpi"><span>${label || METRIC[k].label}</span><b>${isNA(t[k]) ? '–' : fmtM(k, t[k])}</b>${isNA(t[k]) ? '<small class="muted">no data</small>' : (dl(k, t[k], pt?.[k]) || '<small class="muted">no comparison</small>')}</div>`;
  const recRow = (x) => `<tr data-open="${esc(x.c.key)}"><td class="l"><div class="nm">${preview(x.c, 'cr')}<div><div class="n">${esc(x.c.name)}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.stage)} · ${esc(x.c.format)} · ID ${esc(x.c.id)}</div></div></div></td><td>${fmtM('spend', x.v.spend)}</td><td>${v$('ctr', x.v.ctr)}</td><td>${v$('atc', x.v.atc)}</td><td>${v$('twRoas', x.v.twRoas)}</td><td class="l why">${esc(x.s.why)}</td></tr>`;
  const num = (v) => (v == null || isNA(v) ? null : Math.round(v * 10000) / 10000);
  const facts = { label: 'Sandbox data (synthetic)', period: { start: cur.start, end: cur.end, timezone: i.timezone }, comparison: cmp ? { start: cmp.start, end: cmp.end, note: scaledNote() } : null, attribution: { model: S.model, window: S.window, siteSource: SOURCES[S.source].label }, creatives: list.length,
    totals: Object.fromEntries(['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas'].map((k) => [k, { value: num(t[k]), changePct: ch(k)?.pct != null ? Math.round(ch(k).pct * 1000) / 10 : null }])),
    byStage: bw.map((b) => ({ stage: b.st, judgedOn: METRIC[b.key].label, ranked: b.n, strongest: b.best ? { name: b.best.c.name, channel: b.best.c.channel, value: num(b.best.v[b.key]) } : null, weakest: b.worst ? { name: b.worst.c.name, channel: b.worst.c.channel, value: num(b.worst.v[b.key]) } : null })),
    funnel: fs.map((st, j) => ({ step: st.l, volume: num(st.v), stepRate: num(rate(fs, j)) })), largestDrop: worst > 0 ? { from: fs[worst - 1].l, to: fs[worst].l, rate: num(rate(fs, worst)) } : null,
    fatigue: fatList.slice(0, 5).map((x) => x.c.name), recommendations: byAction.map((g) => ({ action: g.a, count: g.rows.length, top: g.rows.slice(0, 2).map((x) => ({ name: x.c.name, why: x.s.why })) })) };
  const TOC = [['glance', 'At a glance'], ['summary', 'Summary'], ['funnel', 'Funnel'], ['stage', 'By funnel stage'], ['channel', 'By channel'], ['market', 'By market'], ['campaign', 'By campaign'], ['creatives', 'Every creative'], ['recs', 'Recommendations'], ['attr', 'Attribution check'], ['limits', 'Limits and method']];
  const rep = i.sources; const plat = (pf) => { const ys = items.filter((x) => x.c.platform === pf); const row = (f) => ys.reduce((a, x) => a + f(x), 0); const rows = S.nums.current.rows; return { pf, spend: row((x) => x.v.spend), twSpend: row((x) => rows[x.c.key]?.tw?.spend || 0), twO: row((x) => x.v._tw?.orders || 0), twR: row((x) => x.v._tw?.revenue || 0), pP: row((x) => x.v._p?.purchases || 0), pR: row((x) => x.v._p?.revenue || 0), reports: (pf === 'Meta' ? rep.meta : rep.google).reports.includes('purchases') }; };
  const attrRow = (x) => `<tr><td class="l">${chDot(x.pf === 'Meta' ? 'Meta' : 'Performance Max')} ${x.pf === 'Meta' ? 'Meta' : 'Google Ads'}</td><td>${fmt(x.spend, 'money')}</td><td>${fmt(x.twSpend, 'money')} ${Math.abs(x.twSpend - x.spend) < Math.max(1, x.spend * 0.001) ? '<span class="tag good">match</span>' : '<span class="tag bad">differs</span>'}</td><td>${x.reports ? fmt(x.pP, 'dec1') : '<span class="na" data-tip="No purchase events are sent">not tracked</span>'}</td><td>${fmt(x.twO, 'dec1')}</td><td>${x.reports ? `${fmt(x.pR, 'money')}${x.pP && x.pR / x.pP < 5 ? ' <span class="tag warn" data-tip="Pennies per order: purchase value tracking looks broken">looks wrong</span>' : ''}` : '<span class="na">not tracked</span>'}</td><td>${fmt(x.twR, 'money')}</td></tr>`;
  $('#app').innerHTML = `${head('Weekly creative report', `${dLong(cur.start)} – ${dLong(cur.end)}${cmp ? ` · compared with ${dLong(cmp.start)} – ${dLong(cmp.end)}${r !== 1 ? ` (${days(cmp.start, cmp.end)} days, sums scaled)` : ''}` : ''} · ${esc(i.timezone)}`)}
    <div class="doc"><article class="rdoc">
      <header class="rhead"><div class="eyebrow"><span class="sandbox">Sandbox data</span> Weekly paid creative performance · Fabergé UK · fixed rules, no AI</div>
        <h1>${days(cur.start, cur.end) === 7 ? `Week of ${dLong(cur.start).replace(/^\w+, /, '')}` : esc(range(cur.start, cur.end))}</h1>
        <p class="prose lead">Covers <b>${dLong(cur.start)}</b> to <b>${dLong(cur.end)}</b> in ${esc(i.timezone)}${cmp ? `, compared with the ${cmpShort()} (<b>${dLong(cmp.start)}</b> to <b>${dLong(cmp.end)}</b>${r !== 1 ? `, ${days(cmp.start, cmp.end)} days with sums scaled to ${days(cur.start, cur.end)}` : ''})` : ''}. Sales and site numbers from ${SOURCES[S.source].label}; attribution Triple Whale <b>${esc(S.model)}</b>, <b>${esc(S.window.replace('_', ' '))}</b> window.</p>
        <div class="ractions"><button class="btn sm" data-export="csv">${I.export} Export CSV</button><button class="btn sm lime" data-export="print">Print / PDF</button></div></header>
      ${sec('01', 'glance', 'At a glance', `<div class="kpis">${kpi('spend')}${kpi('impressions')}${kpi('ctr')}${kpi('atc')}${kpi('revenue', `Revenue (${SOURCES[S.source].short})`)}${kpi('twRoas')}</div>`)}
      ${sec('02', 'summary', 'Summary', `<p class="prose">${p1}</p><p class="prose">${p2}</p><p class="prose">${stageSentences.join(' ')}</p><p class="prose">${dropTxt} ${fatTxt}</p>
        ${todo.length ? `<div class="todo"><div class="eyebrow">This week's three moves</div><ol>${todo.map((x) => `<li><b>${x.s.action}</b> ${link(x.c)} <span class="muted">· ${esc(x.s.why)}</span></li>`).join('')}</ol></div>` : ''}${aiBlock(facts)}`)}
      ${sec('03', 'funnel', 'Funnel', `<table class="ft"><thead><tr><th>Stage</th><th>Step conversion</th><th class="r">Volume</th><th class="r">Change</th></tr></thead><tbody>
          ${fs.map((st, j) => { const rr = rate(fs, j); const pr = rate(fp, j); const c2 = rr != null && pr ? (rr - pr) / pr : null; const cls = c2 == null ? 'flat' : Math.abs(c2) < 0.005 ? 'flat' : c2 > 0 ? 'good' : 'bad'; return `<tr class="${j === worst ? 'worst' : ''}"><td class="stage" data-tip="${esc(METRIC[st.k].def)}">${st.l}</td><td class="conv">${j === 0 ? '<span class="start">Starting volume</span>' : rr == null ? `<span class="start na" data-tip="${esc(st.na || 'No data')}">No data</span>` : `<div class="rate">${fmt(rr, 'pct2')}</div><div class="rb"><span style="width:${Math.max(1, rr * 100)}%"></span></div>`}</td><td class="r vol">${st.v == null ? `<span class="na" data-tip="${esc(st.na || '')}">–</span>` : fmtM(st.k, st.v)}</td><td class="r chg ${cls}">${j === 0 || c2 == null || !Number.isFinite(c2) ? '—' : fmtPct(c2)}</td></tr>`; }).join('')}</tbody></table>
        <h3>Step rates by channel, stage and format</h3><p class="prose small">Highlighted cells are well below the other rows in that column (under 60% of the median). “–” means the sandbox has no data for that step.</p>${matrix('Channel', (c) => c.channel)}${matrix('Funnel stage', (c) => c.stage)}${matrix('Format', (c) => c.format)}`, dropTxt)}
      ${sec('04', 'stage', 'By funnel stage', groupTbl(list, (c) => c.stage, 'Stage'), 'Compare creatives only within a stage: awareness, consideration and conversion creatives are bought for different goals and budgets. ' + stageSentences.join(' '))}
      ${sec('05', 'channel', 'By channel', groupTbl(list, (c) => c.channel, 'Channel'), lead((c) => c.channel, 'channel'))}
      ${sec('06', 'market', 'By market', groupTbl(list, (c) => c.market, 'Market'), lead((c) => c.market, 'market'))}
      ${sec('07', 'campaign', 'By campaign', groupTbl(list, (c) => c.campaign, 'Campaign'), lead((c) => c.campaign, 'campaign'))}
      ${sec('08', 'creatives', 'Every creative', creativeTable(items), `Every creative that ran, on its own row and never merged, grouped by funnel stage so creatives with different objectives are not ranked against each other. Within a stage, sorted by spend; the share of the stage's spend gives the budget context. Site numbers from ${SOURCES[S.source].label}; “–” means the sandbox has no data for that number (hover for why).`)}
      ${sec('09', 'recs', 'Recommendations', `${byAction.map((g) => `<h3><span class="tag ${g.cls}">${g.a}</span> <span class="muted" style="font-weight:500">${g.rows.length} creative${g.rows.length === 1 ? '' : 's'} · ${g.why}</span></h3><div class="tw"><table class="t rt"><thead><tr><th class="l">Creative</th><th>Spend</th><th>CTR</th><th>Add to carts</th><th>TW ROAS</th><th class="l">Why</th></tr></thead><tbody>${g.rows.map(recRow).join('')}</tbody></table></div>`).join('')}`, 'Each recommendation comes from a fixed rule and links to the number behind it: a creative needs at least 100 clicks and £100 spend to be judged, and at least 5 orders before ROAS counts. Click a row to open the creative.')}
      ${sec('10', 'attr', 'Attribution check', `<div class="tw"><table class="t rt"><thead><tr><th class="l">Platform</th><th>Spend (platform)</th><th>Spend (Triple Whale)</th><th>Purchases (platform)</th><th>Orders (TW)</th><th>Revenue (platform)</th><th>Revenue (TW)</th></tr></thead><tbody>${attrRow(plat('Meta'))}${attrRow(plat('Google'))}</tbody></table></div>`, `Triple Whale <b>${esc(S.model)}</b> with a <b>${esc(S.window.replace('_', ' '))}</b> window against what Meta and Google Ads report for the same period. Models count different things, so gaps are expected; a big gap is a reason to look closer, not proof of cause.${rep.meta.reports.includes('purchases') ? '' : ' Meta sends no purchase events in this account, so Triple Whale is the only sales source for Meta ads.'}`)}
      ${sec('11', 'limits', 'Limits and method', `<ul class="prose-list"><li>Reach and frequency exist for Meta only and cannot be added across ads; they are requested for the exact period.</li><li>${rep.meta.reports.includes('purchases') ? '' : 'Meta sends no purchases. '}Google's purchase value is pennies per order, so Google platform revenue is not reliable; Triple Whale is used for revenue.</li><li>Performance Max is reported per asset group; Google gives location per campaign.</li><li>GA4 links Meta sessions by UTM ad name; untagged or shared-name sessions are left unmatched, not guessed.</li><li>Budgets differ a lot between campaigns: compare creatives inside the same campaign or stage.</li><li>Funnel stage comes from the campaign name, else the Meta objective or Google bidding; the reason is shown on hover in the tool.</li><li>All numbers are synthetic sandbox data, not real Fabergé results.</li></ul>`)}
    </article>
    <nav class="rtoc"><div class="eyebrow">Contents</div>${TOC.map(([id, l], k) => `<a href="#${id}" data-toc="${id}">${String(k + 1).padStart(2, '0')} ${l}</a>`).join('')}</nav></div>`;
  bind();
}
const NAV = { na: 'no data' };

// ================================================================ attribution
function renderAttribution() {
  const list = filtered(); const rows = S.nums.current.rows; const rep = S.info.sources;
  const xs = list.map((c) => { const r = rows[c.key] || {}; return { c, spend: r.p?.spend || 0, twSpend: r.tw?.spend || 0, pP: r.p?.purchases || 0, pR: r.p?.revenue || 0, tw: r.tw || {}, ga: r.ga || {} }; });
  const plat = (p) => { const ys = xs.filter((x) => x.c.platform === p); const s = (f) => ys.reduce((a, x) => a + f(x), 0); return { p, spend: s((x) => x.spend), twSpend: s((x) => x.twSpend), pP: s((x) => x.pP), pR: s((x) => x.pR), twO: s((x) => x.tw.orders || 0), twR: s((x) => x.tw.revenue || 0), gaP: s((x) => x.ga.purchases || 0), rep: (p === 'Meta' ? rep.meta : rep.google).reports.includes('purchases') }; };
  const card = (x) => `<section class="card"><div class="ch"><h3>${x.p}</h3><span class="right">${Math.abs(x.twSpend - x.spend) < Math.max(1, x.spend * 0.001) ? '<span class="tag good">Spend matches Triple Whale</span>' : `<span class="tag bad">Spend differs ${fmtPct((x.twSpend - x.spend) / (x.spend || 1))}</span>`}</span></div><table class="kv"><thead><tr><th></th><th>${x.p === 'Meta' ? 'Meta reports' : 'Google Ads reports'}</th><th>Triple Whale</th><th>GA4 (matched)</th></tr></thead><tbody>
    <tr><td>Spend</td><td>${fmt(x.spend, 'money')}</td><td>${fmt(x.twSpend, 'money')}</td><td>–</td></tr>
    <tr><td>Purchases</td><td>${x.rep ? fmt(x.pP, 'dec1') : '<span class="na" data-tip="No purchase events are sent">not tracked</span>'}</td><td><b>${fmt(x.twO, 'dec1')}</b></td><td>${fmt(x.gaP, 'dec1')}</td></tr>
    <tr><td>Revenue</td><td>${x.rep ? `${fmt(x.pR, 'money')}${x.pP && x.pR / x.pP < 5 ? ' <span class="tag warn" data-tip="Pennies per order — purchase value tracking looks broken">looks wrong</span>' : ''}` : '<span class="na">not tracked</span>'}</td><td><b>${fmt(x.twR, 'money')}</b></td><td>–</td></tr>
    <tr><td>ROAS</td><td>${x.rep ? fmt(x.spend ? x.pR / x.spend : null, 'roas') : '–'}</td><td><b>${fmt(x.spend ? x.twR / x.spend : null, 'roas')}</b></td><td>–</td></tr></tbody></table></section>`;
  const per = xs.filter((x) => x.spend > 0).sort((a, b) => (b.tw.revenue || 0) - (a.tw.revenue || 0) || b.spend - a.spend);
  $('#app').innerHTML = `${head('Attribution', `Triple Whale ${esc(S.model)}, ${esc(S.window.replace('_', ' '))} window, against what Meta and Google report · ${esc(range(S.start, S.end))}`)}
    <div class="cols2">${card(plat('Meta'))}${card(plat('Google'))}</div>
    <section class="card" style="margin-top:16px" id="attr-models"><div class="ch"><div><h3>Cross-channel: first touch to last touch</h3><div class="sub">reading five Triple Whale attribution models…</div></div></div></section>
    <div class="banner">${I.info}<div>Models count different things, so gaps are expected; a big gap is a reason to look closer, not proof of cause. ${rep.meta.reports.includes('purchases') ? '' : '<b>Meta sends no purchase events</b>, so Triple Whale is the only sales source for Meta ads.'} Google purchase actions: ${(rep.google.conversionActions || []).filter((a) => a.category === 'PURCHASE').map((a) => `“${esc(a.name)}”`).join(', ') || 'none'}.</div></div>
    <section class="card"><div class="ch"><h3>Per creative</h3><span class="right muted small">sorted by Triple Whale revenue</span></div><div class="tw"><table class="t"><thead><tr><th class="l">Creative</th><th class="l">ID</th><th>Spend</th><th>Platform purchases</th><th>Platform revenue</th><th>TW orders</th><th>TW revenue</th><th>TW ROAS</th><th>GA4 purchases</th><th class="l">Note</th></tr></thead><tbody>
    ${per.map((x) => { const pr = x.c.platform === 'Meta' ? rep.meta.reports.includes('purchases') : rep.google.reports.includes('purchases'); const n = []; if (!x.c.inTripleWhale) n.push(['Not in Triple Whale', '']); if (pr && x.pP && x.pR / x.pP < 5) n.push(['Platform value looks wrong', 'warn']); if ((x.tw.orders || 0) > 0 && (x.tw.orders || 0) < 5) n.push(['Small sample', '']);
      return `<tr data-open="${esc(x.c.key)}"><td class="l"><div class="nm">${preview(x.c, 'cr')}<div><div class="n">${esc(x.c.name)}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.stage)}</div></div></div></td><td class="l id">${esc(x.c.id)}</td><td>${fmt(x.spend, 'money')}</td><td>${pr ? fmt(x.pP, 'dec1') : '<span class="na">–</span>'}</td><td>${pr ? fmt(x.pR, 'money') : '<span class="na">–</span>'}</td><td>${fmt(x.tw.orders || 0, 'dec1')}</td><td>${fmt(x.tw.revenue || 0, 'money')}</td><td>${fmt(x.spend ? (x.tw.revenue || 0) / x.spend : null, 'roas')}</td><td>${x.c.inGa4 ? fmt(x.ga.purchases || 0, 'dec1') : '<span class="na">–</span>'}</td><td class="l">${n.map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  bind();
  drawAttrModels(list);
}
async function drawAttrModels(list) {
  const el = $('#attr-models'); if (!el) return;
  let d; try { d = await api(`/api/attribution-models?${new URLSearchParams({ start: S.start, end: S.end, window: S.window })}`); } catch (e) { el.insertAdjacentHTML('beforeend', `<div class="smsg bad">${esc(e.message)}</div>`); return; }
  if (S.page !== 'attribution' || !$('#attr-models')) return;
  const M = d.models; const keys = new Set(list.map((c) => c.key)); const byKey = new Map(list.map((c) => [c.key, c]));
  const chans = S.info.channels.filter((ch) => list.some((c) => c.channel === ch));
  const agg = {}; for (const ch of chans) agg[ch] = Object.fromEntries(M.map((m) => [m, { orders: 0, revenue: 0 }]));
  const totals = Object.fromEntries(M.map((m) => [m, { orders: 0, revenue: 0 }]));
  for (const [key, row] of Object.entries(d.rows)) { if (!keys.has(key)) continue; const ch = byKey.get(key).channel; for (const m of M) { const v = row[m]; if (!v) continue; agg[ch][m].orders += v.orders; agg[ch][m].revenue += v.revenue; totals[m].orders += v.orders; totals[m].revenue += v.revenue; } }
  const share = (ch, m) => (totals[m].orders ? agg[ch][m].orders / totals[m].orders : 0);
  const role = (ch) => { const f = share(ch, 'First Click'); const l = share(ch, 'Last Click'); const n = Math.max(...M.map((m) => agg[ch][m].orders)); if (n < 3) return ['Too few orders', '', `${fmt(n, 'dec1')} order${n === 1 ? '' : 's'} at most under any model`]; if (f >= l + 0.08 && f >= l * 1.25) return ['Opener', 'vio', `${fmt(f, 'pct0')} of first-click credit vs ${fmt(l, 'pct0')} of last-click`]; if (l >= f + 0.08 && l >= f * 1.25) return ['Closer', 'good', `${fmt(l, 'pct0')} of last-click credit vs ${fmt(f, 'pct0')} of first-click`]; return ['Balanced', '', `${fmt(f, 'pct0')} first-click vs ${fmt(l, 'pct0')} last-click`]; };
  const bar = (m) => `<div class="cbar">${chans.map((ch) => { const sh = share(ch, m); return sh > 0 ? `<span style="width:${sh * 100}%;background:${CH_COLOR[ch]}" data-tip="${esc(ch)}: ${fmt(agg[ch][m].orders, 'dec1')} orders (${fmt(sh, 'pct0')}) · ${fmt(agg[ch][m].revenue, 'money')}"></span>` : ''; }).join('')}</div>`;
  const anyOrders = M.some((m) => totals[m].orders > 0);
  const perCreative = Object.entries(d.rows).filter(([k]) => keys.has(k)).map(([k, row]) => ({ c: byKey.get(k), row, max: Math.max(...M.map((m) => row[m]?.orders || 0)) })).sort((a, b) => b.max - a.max || (b.row['Triple Attribution']?.revenue || 0) - (a.row['Triple Attribution']?.revenue || 0)).slice(0, 25);
  const clickModels = M.filter((m) => m !== 'Total Impact'); const maxOrders = Math.max(...clickModels.map((m) => totals[m].orders));
  const sig = (m) => chans.map((ch) => `${agg[ch][m].orders}|${Math.round(agg[ch][m].revenue)}`).join(',');
  const identical = clickModels.length > 1 && clickModels.every((m) => sig(m) === sig(clickModels[0]));
  const atFacts = { ...factsPeriod(), models: M, note: 'Total Impact also counts ads seen but not clicked; the other four are click models', identicalClickModels: identical, channels: chans.map((ch) => ({ channel: ch, role: role(ch)[0], byModel: Object.fromEntries(M.map((m) => [m, { orders: roundv(agg[ch][m].orders), revenue: Math.round(agg[ch][m].revenue), sharePct: Math.round(share(ch, m) * 1000) / 10 }])) })), totals: Object.fromEntries(M.map((m) => [m, { orders: roundv(totals[m].orders), revenue: Math.round(totals[m].revenue) }])) };
  el.innerHTML = `<div class="ch"><div><h3>Cross-channel: first touch to last touch</h3><div class="sub">the same orders credited under ${M.length} Triple Whale models, ${esc(S.window.replace('_', ' '))} window · a channel with more credit on First Click than on Last Click <b>opens</b> journeys; the reverse <b>closes</b> them · ${esc(range(S.start, S.end))}</div></div><span class="right">${anyOrders ? aiBtn('attribution', atFacts) : ''}</span></div>
    ${!anyOrders ? '<div class="empty">No Triple Whale orders in this selection under any model.</div>' : `
    <div class="chart" id="attr-slope"></div>${aiOut('attribution', atFacts)}
    <div class="legend" style="margin-top:6px">${M.map((m) => `<span><b>${esc(m)}</b>&nbsp;${fmt(totals[m].orders, 'dec1')} orders · ${fmt(totals[m].revenue, 'money')}</span>`).join('')}</div>
    <p class="muted small" style="margin:8px 0 0">Each line is a channel's share of the orders a model credits. Falling left to right = opens journeys; rising = closes them; flat = the models agree. Total Impact, after the divider, also counts ads that were seen but not clicked, so it is on a different basis.</p>
    <div class="tw" style="margin-top:14px"><table class="t rt"><thead><tr><th class="l">Channel</th><th class="l">Role</th>${M.map((m) => `<th>${esc(m)}</th>`).join('')}</tr></thead><tbody>
      ${chans.map((ch) => { const [r, cls, why] = role(ch); return `<tr style="cursor:default"><td class="l">${chDot(ch)} ${esc(ch)}</td><td class="l"><span class="tag ${cls}" data-tip="${esc(why)}">${r}</span></td>${M.map((m) => `<td>${fmt(agg[ch][m].orders, 'dec1')}<span class="sub muted">${fmt(share(ch, m), 'pct0')} · ${fmt(agg[ch][m].revenue, 'money')}</span></td>`).join('')}</tr>`; }).join('')}
      <tr class="grp"><td class="l" colspan="2">All channels</td>${M.map((m) => `<td>${fmt(totals[m].orders, 'dec1')}<span class="sub muted">${fmt(totals[m].revenue, 'money')}</span></td>`).join('')}</tr></tbody></table></div>
    <p class="prose small" style="margin:10px 0 0">Orders per channel under each model, with the channel's share of that model's credit and its revenue. Roles need at least 3 orders and an 8-point gap between first-click and last-click share. ${maxOrders < 20 ? '<b>Small sample:</b> fewer than 20 orders in this period, so shares move a lot with a single order. ' : ''}${identical ? '<b>In this period the four click-based models credit exactly the same orders to the same ads.</b> That means every order had a single paid click before it, so there is no first-versus-last difference to read and no channel can be called an opener or closer. Total Impact differs because it also credits ads that were seen but not clicked. ' : ''}Journeys themselves (which ad came first, then which) are not in the sandbox data, so the tool shows how credit moves between channels rather than inventing paths.</p>
    <h3 style="margin:22px 0 8px;font-size:14px">Per creative</h3><div class="tw"><table class="t rt"><thead><tr><th class="l">Creative</th>${M.map((m) => `<th>${esc(m)}</th>`).join('')}</tr></thead><tbody>
      ${perCreative.map((x) => `<tr data-open="${esc(x.c.key)}"><td class="l"><div class="nm">${preview(x.c, 'cr')}<div><div class="n">${esc(x.c.name)}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.stage)} · ID ${esc(x.c.id)}</div></div></div></td>${M.map((m) => { const v = x.row[m]; return `<td>${v ? `${fmt(v.orders, 'dec1')}<span class="sub muted">${fmt(v.revenue, 'money')}</span>` : '<span class="muted">0</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`}`;
  const SL = { Meta: '#1e3a8a', 'Performance Max': '#b45309', 'Demand Gen': '#047857', Shopping: '#a16207', YouTube: '#b91c1c', Search: '#4d7c0f' };
  const MD = M.filter((m) => totals[m].orders > 0);
  const sel = $('#attr-slope'); if (sel && anyOrders) slope(sel, { columns: MD, divider: MD.indexOf('Total Impact'), series: chans.filter((ch) => MD.some((m) => agg[ch][m].orders > 0)).map((ch) => ({ name: ch, color: SL[ch] || '#475569', values: MD.map((m) => share(ch, m)), tips: MD.map((m) => `${fmt(agg[ch][m].orders, 'dec1')} orders (${fmt(share(ch, m), 'pct0')}) · ${fmt(agg[ch][m].revenue, 'money')}`) })), height: 300, fmt: (v) => fmt(v, 'pct0') });
}

// ================================================================ data & definitions
/** Connect AI: how anyone (judges included) adds the read-only MCP server to ChatGPT, Claude, Claude Code, Codex or another MCP app. */
let connectTab = 'chatgpt';
function renderConnect() {
  const url = `${window.__SNAPSHOT_LIVE || location.origin}/mcp`; const pub = !!S.info.mcpPublic || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const code = (txt, label = 'Copy') => `<div class="codebox"><pre>${esc(txt)}</pre><button class="btn sm" data-copy="${esc(txt)}">${label}</button></div>`;
  const TABS = [
    ['chatgpt', 'ChatGPT', `<ol class="steps"><li>Open <b>Settings → Apps &amp; Connectors → Advanced settings</b> and switch on <b>Developer mode</b> (needed for custom connectors).</li><li>Back in <b>Apps &amp; Connectors</b>, click <b>Create</b>.</li><li>Name it <b>Fabergé dashboard</b>, paste the link above as the <b>MCP server URL</b>, choose <b>No authentication</b>, tick that you trust it, and click <b>Create</b>. It should list 10 tools.</li><li>Start a new chat, turn the connector on from the <b>+</b> menu, and ask a question below.</li></ol>`],
    ['claude', 'Claude', `<ol class="steps"><li>In Claude (web or desktop app), open <b>Settings → Connectors</b> and choose <b>Add custom connector</b>.</li><li>Name it <b>Fabergé dashboard</b>, paste the link above as the URL, and click <b>Add</b>.</li><li>In a chat, turn it on from the tools menu and ask a question below.</li></ol>`],
    ['claudecode', 'Claude Code', `<p class="prose small">Run this in a terminal, then start Claude Code:</p>${code(`claude mcp add --transport http faberge-dashboard ${url}`)}`],
    ['codex', 'Codex', `<p class="prose small">Add this to <code>~/.codex/config.toml</code>, then open a new Codex chat:</p>${code(`[mcp_servers.faberge-dashboard]\nurl = "${url}"`)}`],
    ['other', 'Other apps', `<p class="prose small">Cursor, VS Code, Windsurf and most MCP apps accept a server entry like this in their MCP settings:</p>${code(JSON.stringify({ mcpServers: { 'faberge-dashboard': { url } } }, null, 2))}`],
  ];
  const ASK = ['What is the latest complete week in the Fabergé data, and how did spend change against the 4 weeks before?', 'Which creatives have the best click-through rate this week? Show me.', 'Which conversion creatives spent over £1,000 with no Triple Whale orders?', 'Show me the attribution chart for the last 4 weeks.', 'Show me the full weekly report.'];
  $('#app').innerHTML = `${head('Connect AI', 'Ask ChatGPT or Claude about this data, from your own AI app · read-only · Sandbox data', true)}
    <div class="connectwrap"><section class="card"><div class="ch"><div><h3>1 · Copy the link</h3><div class="sub">the dashboard's MCP server: the same numbers as these screens, read-only</div></div></div>
      ${pub ? `${code(url, 'Copy link')}<div style="display:flex;gap:10px;align-items:center;margin-top:10px"><button class="btn sm lime" data-mcptest>Test connection</button><span class="muted small" id="mcp-test">Checks the link answers and lists its tools.</span></div>`
        : '<p class="prose small">This deployment keeps its MCP link private (no <code>MCP_PUBLIC=1</code>). Ask the owner for a connection link.</p>'}</section>
    <section class="card"><div class="ch"><div><h3>2 · Add it to your AI app</h3><div class="sub">pick yours; menu names can differ slightly between app versions</div></div></div>
      <div class="seg-tabs">${TABS.map(([k, l]) => `<button class="${connectTab === k ? 'on' : ''}" data-ctab="${k}">${l}</button>`).join('')}</div>
      <div class="ctab">${(TABS.find(([k]) => k === connectTab) || TABS[0])[2]}</div></section>
    <section class="card"><div class="ch"><div><h3>3 · Ask</h3><div class="sub">answers come as text with the dashboard's numbers; say “show me” to open a clickable panel in the chat (in apps that support MCP Apps)</div></div></div>
      <div class="asks">${ASK.map((q) => `<div class="ask"><span>${esc(q)}</span><button class="btn sm" data-copy="${esc(q)}">Copy</button></div>`).join('')}</div></section>
    <section class="card"><div class="ch"><h3>What it can and cannot do</h3></div><ul class="prose-list">
      <li>Ten read-only tools: data status, performance summary, creatives, one creative, funnel, best and worst per stage, groups, attribution models, the weekly report, and <b>show_panel</b> for the interactive panel.</li>
      <li>It reads the same stored data as this dashboard, so the numbers match; where data is missing, it says why instead of guessing.</li>
      <li>It cannot change anything in Meta, Google Ads, Triple Whale or GA4, and it never sees or returns API keys.</li>
      <li>All numbers are synthetic sandbox data, not real Fabergé results.</li></ul></section></div>`;
  bind();
}
function renderData() {
  const i = S.info; const g = i.sources.ga4.match || {};
  const Y = '<span class="tag good">Yes</span>'; const N = (w) => `<span class="tag" ${w ? `data-tip="${esc(w)}"` : ''}>No</span>`; const rep = (s, k) => i.sources[s].reports.includes(k);
  const m = [['Spend, impressions, clicks, CTR, CPC, CPM', Y, Y, Y, N()], ['Reach, frequency', Y, N('Not reported per ad'), N(), N()], ['Landing page views', Y, N(), N(), N()], ['Sessions', N(), N(), Y, '<span class="tag good">When tagged</span>'], ['Add to carts', rep('meta', 'atc') ? Y : N(), rep('google', 'atc') ? Y : N(), Y, Y], ['Checkouts', rep('meta', 'checkouts') ? Y : N(), rep('google', 'checkouts') ? Y : N(), Y, Y], ['Purchases, revenue', rep('meta', 'purchases') ? Y : N('No purchase events sent'), rep('google', 'purchases') ? '<span class="tag warn">Yes, value unreliable</span>' : N(), Y, Y], ['Appointments, enquiries', rep('meta', 'bookings') ? Y : N(), rep('google', 'enquiries') ? Y : N(), Y, N()]];
  const sec = (num, title, body, sub = '') => `<section class="rsec"><div class="eyebrow">${num} — ${title.toUpperCase()}</div><h2>${title}</h2>${sub ? `<p class="prose">${sub}</p>` : ''}${body}</section>`;
  const kv = (rows) => `<table class="kv"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
  $('#app').innerHTML = `${head('Data & definitions', 'Where every number comes from, how the four sources are joined, and what each metric means', true)}
    <div class="doc"><article class="rdoc">
      <header class="rhead"><div class="eyebrow"><span class="sandbox">Sandbox data</span> Synthetic data from the AI Marketing Kombat sandbox · not real Fabergé results</div><h1>Data &amp; definitions</h1>
        <p class="prose lead">Four sources, read once every <b>${i.refreshMinutes} minutes</b> by a scheduled refresh and stored${i.storage ? ` (${esc(i.storage === 'vercel-blob' ? 'private Vercel Blob storage' : i.storage === 'file' ? 'a local file' : i.storage)})` : ''}; every page and AI chat reads the stored copy, so the APIs are not called again and again. Data from <b>${dLong(i.dataStart)}</b> to <b>${dLong(i.dataThrough)}</b>, <b>${i.weeks.length}</b> complete Monday-to-Sunday weeks, reporting time zone <b>${esc(i.timezone)}</b>. Last refreshed ${new Date(i.builtAt).toLocaleString('en-GB')}. No dates, ads or campaigns are written into the code, so a new week appears on its own.</p></header>
      ${sec('01', 'Sources', `<div class="cols2">${kv(Object.values(i.sources).map((x) => [esc(x.name), `<b>${esc(x.account || '')}</b>`]))}${kv([['Data available', `<b>${range(i.dataStart, i.dataThrough)}</b>`], ['Complete weeks', `<b>${i.weeks.length}</b> (Mon–Sun)`], ['Time zone', esc(i.timezone)], ['Re-read', `every ${i.refreshMinutes} minutes`], ['Attribution default', `Triple Whale ${esc(i.defaultModel.model)}, ${esc(i.defaultModel.window.replace('_', ' '))}`]])}</div>`)}
      ${sec('02', 'What each source can tell us', `<div class="tw"><table class="t rt"><thead><tr><th class="l">Metric</th><th class="l">Meta</th><th class="l">Google Ads</th><th class="l">Triple Whale</th><th class="l">GA4</th></tr></thead><tbody>${m.map((row) => `<tr style="cursor:default">${row.map((c, j) => `<td class="l">${j ? c : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, 'Where a source cannot report a number, the tool shows “–” with the reason on hover rather than a zero.')}
      ${sec('03', 'How sources are joined', `<ul class="prose-list"><li><b>Meta</b>: one row per ad ID; Triple Whale joins on the same ID.</li><li><b>Google Search, Shopping, YouTube, Demand Gen</b>: one row per ad ID; Triple Whale and GA4 join on it.</li><li><b>Performance Max</b>: one row per asset group ID; GA4 joins on campaign plus asset group name.</li><li><b>GA4 for Meta</b>: UTM ad content equals the ad name, told apart by UTM campaign. Matched <b>${fmt(g.metaMatched || 0, 'int')}</b> sessions; untagged <b>${fmt(g.metaUntagged || 0, 'int')}</b>; ambiguous <b>${fmt(g.metaAmbiguous || 0, 'int')}</b>, left unmatched rather than guessed.</li></ul>`)}
      ${sec('04', 'Funnel stage rules', `<ul class="prose-list"><li>A stage written in the campaign name wins.</li><li>Else the Meta objective: Awareness → Awareness; Traffic or Engagement → Consideration; Sales or Leads → Conversion.</li><li>Google: Search, Shopping and Performance Max → Conversion; Video and Demand Gen by bidding strategy.</li><li>TOF and BOF in names are kept as the audience, not the stage. The reason for every stage is shown on hover in the tool.</li></ul>`)}
      ${sec('05', 'Definitions', `<div class="defs">${METRICS.map((x) => `<div class="def"><b>${x.label}</b><span>${esc(x.def)}</span></div>`).join('')}</div>`)}
      ${sec('06', 'Rules behind the flags', `<ul class="prose-list"><li><b>Fatigue</b>: the creative ran 4+ weeks, its CTR in the last 2 weeks is at least 20% below its own best 2 weeks, and (for Meta) frequency rose. Without frequency, a 30% CTR drop.</li><li><b>No orders</b>: a conversion creative with over £1,000 spend and no Triple Whale orders in the period.</li><li><b>Small sample</b>: under 100 clicks or under £100 spend; rates are shown but not ranked.</li><li><b>Recommendations</b>: judged against the median of the creative's own stage; Scale at 30% better, Refresh or Test at 30% worse, Review when spend runs with no orders. ROAS needs 5 orders before it counts.</li></ul>`)}
      ${sec('07', 'API calls on the last refresh', `<div class="tw"><table class="t rt"><thead><tr><th class="l">Call</th><th class="l">Result</th><th>Time</th></tr></thead><tbody>${Object.entries(i.status).map(([k, x]) => `<tr style="cursor:default"><td class="l mono-cell">${esc(k)}</td><td class="l">${x.ok ? '<span class="tag good">OK</span>' : `<span class="tag bad">${esc(x.error)}</span>`}</td><td>${x.ok ? `${x.ms} ms` : ''}</td></tr>`).join('')}</tbody></table></div>`)}
    </article></div>`;
  bind();
}

// ================================================================ settings
let SET = null; let setEdit = null; let setMsg = {};
const STATUS_KEY = { 'Meta Marketing API': 'meta.account', 'Google Ads API': 'google.customer', 'Triple Whale': 'tw.models', 'Google Analytics 4': 'ga4.property' };
async function renderSettings() {
  if (!SET) { $('#app').innerHTML = `${head('Settings', 'Data connections and the optional AI summary', true)}<div class="loading">Loading…</div>`; try { SET = await api('/api/settings'); } catch (e) { $('#app').innerHTML = `<div class="error">${esc(e.message)}</div>`; return; } }
  const st = SET.status || {};
  const row = (it) => { const m = setMsg[it.key]; const editing = setEdit === it.key; return `<div class="srow"><div class="sl"><b>${esc(it.label)}</b><span class="muted small">${it.key}</span></div>
    <div class="sv">${editing ? `<input class="sin" id="in-${it.key}" type="${it.secret ? 'password' : 'text'}" placeholder="${it.secret ? 'Paste the new value' : esc(it.value)}" autocomplete="off"><button class="btn sm" data-stest="${it.key}">Test</button><button class="btn sm lime" data-ssave="${it.key}">Save</button><button class="btn sm" data-scancel>Cancel</button>` : `<code class="mono">${it.set ? esc(it.value) : '<span class="muted">not set</span>'}</code><button class="btn sm" data-sedit="${it.key}" ${SET.readOnly ? 'disabled title="Read-only deployment"' : ''}>Replace</button>`}</div>
    ${m ? `<div class="smsg ${m.ok ? 'good' : 'bad'}">${esc(m.text)}</div>` : ''}</div>`; };
  const group = (g) => { const k = STATUS_KEY[g.group]; const x = st[k]; return `<section class="card"><div class="ch"><div><h3>${esc(g.group)}</h3><div class="sub">${x ? (x.ok ? `Last read OK · ${x.ms} ms` : `Last read failed: ${esc(x.error)}`) : 'Not read yet'}</div></div><span class="right">${x ? `<span class="tag ${x.ok ? 'good' : 'bad'}">${x.ok ? 'Connected' : 'Error'}</span>` : ''}</span></div>${g.items.map(row).join('')}</section>`; };
  const A = SET.ai; const prov = A.providers.find((p) => p.id === A.provider);
  $('#app').innerHTML = `${head('Settings', 'Data connections and the optional AI summary · keys stay on this server and are never sent to the browser', true)}
    ${SET.readOnly ? `<div class="banner">${I.info}<div>This deployment has a read-only file system, so values cannot be changed here. Set them as environment variables in the hosting dashboard and redeploy.</div></div>` : ''}
    <div class="cols2 setwrap"><div class="stack"><div class="eyebrow" style="margin:4px 0 10px">Data connections · sandbox ${esc(SET.sandboxBase)}</div>${SET.connections.map(group).join('')}
      <section class="card"><div class="ch"><h3>How a replacement works</h3></div><ul class="prose-list"><li>Paste the new value and press <b>Test</b>: the server calls that API once with the new value and shows what came back.</li><li><b>Save</b> tests again, writes the value to the server's <code>.env</code> file and re-reads all data.</li><li>If the test fails, nothing changes and the old value stays in use.</li><li>Values are shown masked; the full value never leaves the server.</li></ul></section></div>
    <div class="stack"><div class="eyebrow" style="margin:4px 0 10px">AI summary · optional</div>
      <section class="card"><div class="ch"><div><h3>AI provider</h3><div class="sub">Writes a plain-English summary on the Weekly report from the report's own numbers. The fixed-rule summary stays; this is an extra.</div></div><span class="right"><span class="tag ${A.enabled && A.provider ? 'good' : ''}">${A.enabled && A.provider ? 'On' : 'Off'}</span></span></div>
        <div class="sform">
          <label><span>Provider</span><select id="ai-provider" class="sin">${['', ...A.providers.map((p) => p.id)].map((id) => `<option value="${id}" ${A.provider === id ? 'selected' : ''}>${id ? esc(A.providers.find((p) => p.id === id).label) : 'Choose a provider'}</option>`).join('')}</select></label>
          <label><span>Model</span><input id="ai-model" class="sin" list="ai-models" value="${esc(A.model)}" placeholder="${prov ? esc(prov.models[0]) : 'model id'}"><datalist id="ai-models">${(prov?.models || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist></label>
          <label><span>API key</span><input id="ai-key" class="sin" type="password" placeholder="${A.keySet ? esc(A.key) + ' (leave blank to keep)' : (prov?.keyHint || 'paste key')}" autocomplete="off"></label>
          <label><span>Base URL <small class="muted">(Azure, Ollama, or a proxy)</small></span><input id="ai-url" class="sin" value="${esc(A.baseUrl)}" placeholder="${prov?.url ? esc(prov.url) : 'optional'}"></label>
          <label class="srow-switch"><span>Show the AI summary on the Weekly report</span><span class="switch ${A.enabled ? 'on' : ''}" id="ai-enabled"><i></i></span></label>
          <div class="sactions"><button class="btn lime" data-aisave>Test and save</button>${setMsg.ai ? `<span class="smsg ${setMsg.ai.ok ? 'good' : 'bad'}" style="margin:0">${esc(setMsg.ai.text)}</span>` : ''}</div></div></section>
      <section class="card"><div class="ch"><h3>Providers you can use</h3></div><table class="kv"><thead><tr><th>Provider</th><th>Models to try</th><th>Key</th></tr></thead><tbody>${A.providers.map((p) => `<tr><td style="color:var(--ink);font-weight:600">${esc(p.label)}</td><td style="text-align:left;white-space:normal;color:var(--ink-2)">${p.models.map(esc).join(', ')}</td><td>${p.noKey ? 'none' : esc(p.keyHint)}</td></tr>`).join('')}</tbody></table><p class="prose small" style="margin-top:10px">Each provider is called over plain HTTPS from this server. The model only ever sees the aggregated numbers the report shows, never the raw API keys or creative previews.</p></section>
      <section class="card"><div class="ch"><h3>Where AI is used in this tool</h3></div><ul class="prose-list"><li>Nowhere by default. Every number, flag and recommendation comes from fixed rules in code.</li><li>With a provider switched on: one call per report view writes the AI summary from the report's numbers. It is labelled, cached, and shown under the rule-based summary, never instead of it.</li></ul></section></div></div>`;
  bind();
}
document.addEventListener('click', async (e) => {
  const t = e.target; let x;
  if ((x = t.closest('[data-sedit]'))) { setEdit = x.dataset.sedit; setMsg = {}; render(); $(`#in-${CSS.escape(setEdit)}`)?.focus(); return; }
  if (t.closest('[data-scancel]')) { setEdit = null; render(); return; }
  if ((x = t.closest('[data-stest]')) || (x = t.closest('[data-ssave]'))) {
    const key = x.dataset.stest || x.dataset.ssave; const value = $(`#in-${CSS.escape(key)}`)?.value || ''; const save = !!x.dataset.ssave;
    x.disabled = true; x.textContent = save ? 'Saving…' : 'Testing…';
    try { const r = await api(save ? '/api/settings/connection' : '/api/settings/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) }); setMsg = { [key]: { ok: true, text: `${save ? 'Saved and re-reading the data. ' : ''}API answered in ${r.ms} ms${r.sample ? ` · ${r.sample}` : ''}` } }; if (save) { setEdit = null; SET = null; } }
    catch (err) { setMsg = { [key]: { ok: false, text: err.message } }; }
    render(); return;
  }
  if (t.closest('#ai-enabled')) { t.closest('#ai-enabled').classList.toggle('on'); return; }
  if (t.closest('[data-aisave]')) {
    const b = t.closest('[data-aisave]'); b.disabled = true; b.textContent = 'Testing…';
    const body = { provider: $('#ai-provider').value, model: $('#ai-model').value.trim(), baseUrl: $('#ai-url').value.trim(), enabled: $('#ai-enabled').classList.contains('on') }; const k = $('#ai-key').value; if (k) body.apiKey = k;
    try { await api('/api/settings/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); setMsg = { ai: { ok: true, text: body.provider ? 'Provider answered. Saved.' : 'Saved.' } }; SET = null; S.info = await api('/api/info'); }
    catch (err) { setMsg = { ai: { ok: false, text: err.message } }; }
    render(); return;
  }
  if ((x = t.closest('[data-copy]'))) { const txt = x.dataset.copy; const was = x.textContent; try { await navigator.clipboard.writeText(txt); x.textContent = 'Copied'; } catch { x.textContent = 'Select and copy'; } setTimeout(() => { x.textContent = was; }, 1600); return; }
  if ((x = t.closest('[data-ctab]'))) { connectTab = x.dataset.ctab; render(); return; }
  if ((x = t.closest('[data-mcptest]'))) {
    if (window.__SNAPSHOT_LIVE) { $('#mcp-test').innerHTML = `This static snapshot calls no service. Paste the link into your AI app, or test it on the <a href="${esc(window.__SNAPSHOT_LIVE)}/#view=connect" target="_blank" rel="noopener">live dashboard</a>.`; return; }
    const out = $('#mcp-test'); x.disabled = true; out.textContent = 'Testing…'; out.className = 'muted small';
    const rpc = async (method, params) => { const r = await fetch('/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }) }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error?.message || j.error || r.statusText); return j.result; };
    try {
      const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'connect-page', version: '1' } });
      const tools = (await rpc('tools/list')).tools; const st = (await rpc('tools/call', { name: 'get_data_status', arguments: {} })).structuredContent;
      out.innerHTML = `<b style="color:var(--good, #15803d)">Connected.</b> ${esc(init.serverInfo.name)} answered with ${tools.length} tools; latest complete week ${esc(range(st.latest_complete_week.start, st.latest_complete_week.end))}.`;
    } catch (err) { out.innerHTML = `<b style="color:#b91c1c">Not reachable:</b> ${esc(err.message)}`; }
    x.disabled = false; return;
  }
  if ((x = t.closest('[data-aigen]'))) { aiRun(x, render); return; }
  if ((x = t.closest('[data-aiclear]'))) { delete AI_OUT[x.dataset.aiclear]; render(); return; }
});
document.getElementById('app').addEventListener('change', (e) => { if (e.target.id === 'ai-provider') { const p = SET?.ai.providers.find((q) => q.id === e.target.value); if (p) { $('#ai-model').placeholder = p.models[0]; $('#ai-model').value = ''; $('#ai-url').placeholder = p.url; $('#ai-url').value = p.needsUrl ? p.url : ''; $('#ai-models').innerHTML = p.models.map((m) => `<option value="${esc(m)}">`).join(''); $('#ai-key').placeholder = p.noKey ? 'not needed' : p.keyHint; } } });
const AI_OUT = {};
const I_SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>';
const AI_LABEL = `${I_SPARK} Summarise with AI`;
/** "Summarise with AI" for one section: a button until the text is there, then the labelled text. The model only sees `facts`. */
function aiPanel(kind, facts) {
  const key = JSON.stringify([kind, facts]); const out = AI_OUT[key];
  if (!S.info.aiEnabled) return `<a class="aibtn off" data-view="settings" data-tip="Switch on an AI provider in Settings to summarise this section">${AI_LABEL}</a>`;
  if (!out) return `<button class="aibtn" data-aigen data-facts="${esc(key)}" data-tip="One call to ${esc(S.info.aiProvider || 'your provider')} with the figures in this section. Nothing else is sent.">${AI_LABEL}</button>`;
  return `<div class="aibox"><div class="eyebrow">${I_SPARK} AI summary · ${esc(out.provider)} · ${esc(out.model)} · from the figures in this section only</div><p class="prose" style="margin:6px 0 4px">${esc(out.text)}</p><p class="muted small" style="margin:0">Check it against the numbers shown. Generated ${new Date(out.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. <a class="lnk" data-aiclear="${esc(key)}">Hide</a></p></div>`;
}
const aiBtn = (kind, facts) => (AI_OUT[JSON.stringify([kind, facts])] ? '' : aiPanel(kind, facts));
const aiOut = (kind, facts) => (AI_OUT[JSON.stringify([kind, facts])] ? aiPanel(kind, facts) : '');
function aiBlock(facts) { return `<div class="aiwrap">${aiPanel('report', facts)}</div>`; }
async function aiRun(x, after) {
  x.disabled = true; x.textContent = 'Writing…'; const [kind, facts] = JSON.parse(x.dataset.facts);
  try { AI_OUT[x.dataset.facts] = await api('/api/ai/summary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, facts }) }); after(); }
  catch (err) { x.insertAdjacentHTML('afterend', `<span class="smsg bad" style="display:inline-block;margin-left:8px">${esc(err.message)}</span>`); x.disabled = false; x.innerHTML = AI_LABEL; }
}
const roundv = (v) => (v == null || isNA(v) ? null : Math.round(v * 10000) / 10000);
const chgPct = (k, cur, prev) => { const c = S.nums.compare && prev != null && cur != null && !isNA(prev) && !isNA(cur) ? change(k, cur, prev, ratioNow()) : null; return c && c.pct != null && Number.isFinite(c.pct) ? Math.round(c.pct * 1000) / 10 : null; };
function factsPeriod() { const { cur, cmp } = resolve(); return { label: 'Sandbox data (synthetic)', period: { start: cur.start, end: cur.end, timezone: S.info.timezone }, comparison: cmp ? { start: cmp.start, end: cmp.end, note: scaledNote() } : null, attribution: { model: S.model, window: S.window, siteSource: SOURCES[S.source].label }, filters: { channels: [...S.channels], search: S.q || null } }; }
function factsTotals(t, pt, keys) { return Object.fromEntries(keys.map((k) => [k, { value: roundv(t[k]), changePct: chgPct(k, t[k], pt?.[k]) }])); }

// ================================================================ events
let qFocus = null;
function bind() {
  const q = $('#q');
  if (q) { let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value; S.pageNo = 0; qFocus = q.selectionStart; writeHash(); render(); }, 220); }; if (qFocus != null) { q.focus(); q.setSelectionRange(qFocus, qFocus); qFocus = null; } }
  document.querySelectorAll('.pop [data-find]').forEach((f) => { f.oninput = () => { const v = f.value.toLowerCase(); document.querySelectorAll(`.pop label.mi[data-fdim="${f.dataset.find}"]`).forEach((el) => { el.style.display = el.dataset.label.includes(v) ? '' : 'none'; }); }; });
  const n = attention(filtered().map((c) => ({ c, v: vals(c) }))).length; const b = $('#alertbtn .badge'); if (b) b.style.display = n ? '' : 'none';
}
document.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.closest('#panel')) return;
  const inPop = t.closest('.pop');
  const d = (sel) => t.closest(sel);
  let x;
  if (inPop) {
    if ((x = d('[data-cal]'))) { calMonth = new Date(Date.UTC(calMonth.getUTCFullYear(), calMonth.getUTCMonth() + Number(x.dataset.cal), 1)); render(); return; }
    if ((x = d('[data-day]'))) { const s = x.dataset.day; if (!pick || pick.b) pick = { a: s, b: null }; else pick = s < pick.a ? { a: s, b: pick.a } : { a: pick.a, b: s }; render(); return; }
    if ((x = d('[data-dp]'))) { if (x.dataset.dp === 'update' && pick?.b) { S.period = 'custom'; S.start = pick.a; S.end = pick.b; pick = null; pop = null; calMonth = null; reload(); return; } pick = null; pop = null; calMonth = null; render(); return; }
    if ((x = d('[data-period]'))) { S.period = x.dataset.period; pick = null; pop = null; calMonth = null; reload(); return; }
    if ((x = d('[data-cmp]'))) { S.cmp = x.dataset.cmp; pop = null; reload(); return; }
    if ((x = d('[data-cmpapply]'))) {
      const a = $('#cmp-s').value; const b = $('#cmp-e').value; const err = $('#cmp-err'); const i = S.info;
      const bad = !a || !b ? 'Pick both dates.' : a > b ? 'The start must be before the end.' : b < i.dataStart || a > i.dataThrough ? `Data runs from ${dLong(i.dataStart)} to ${dLong(i.dataThrough)}.` : null;
      if (bad) { err.textContent = bad; err.style.display = 'block'; return; }
      S.cmp = 'custom'; S.cs = a < i.dataStart ? i.dataStart : a; S.ce = b > i.dataThrough ? i.dataThrough : b; pop = null; reload(); return;
    }
    if ((x = d('[data-status]'))) { S.status = x.dataset.status; S.pageNo = 0; writeHash(); render(); return; }
    if ((x = d('[data-src]'))) { S.source = x.dataset.src; pop = null; writeHash(); render(); return; }
    if ((x = d('[data-model]'))) { S.model = x.dataset.model; const w = S.info.twModels.filter((m) => m.model === S.model).map((m) => m.window); if (!w.includes(S.window)) S.window = w.includes('lifetime') ? 'lifetime' : w[0]; pop = null; weeklyKey = ''; reload(); return; }
    if ((x = d('[data-win]'))) { S.window = x.dataset.win; pop = null; weeklyKey = ''; reload(); return; }
    if ((x = d('[data-group]'))) { S.groupBy = x.dataset.group; pop = null; render(); return; }
    if ((x = d('[data-cols]'))) { S.cols = x.dataset.cols; pop = null; render(); return; }
    if ((x = d('[data-rows]'))) { S.rows = Number(x.dataset.rows); S.pageNo = 0; pop = null; render(); return; }
    if ((x = d('[data-topsort]'))) { S.topSort = x.dataset.topsort; pop = null; render(); return; }
    if ((x = d('[data-preset]'))) { S.mix = x.dataset.preset.split('~'); S.chart = S.mix[0]; writeHash(); render(); return; }
    if ((x = d('[data-mixclear]'))) { S.mix = []; render(); return; }
    if ((x = d('[data-mixk]'))) { e.preventDefault(); if (x.classList.contains('off')) return; const k = x.dataset.mixk; const cur = S.mix.length ? [...S.mix] : [S.chart]; const i = cur.indexOf(k); if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); } else if (canAdd(cur, k)) cur.push(k); S.mix = cur.length > 1 ? cur : []; S.chart = cur[0]; writeHash(); render(); return; }
    if ((x = d('[data-clear]'))) { clearAll(x.dataset.clear); pop = x.dataset.clear === 'all' ? pop : pop; render(); return; }
    if ((x = d('[data-popclose]'))) { pop = null; render(); return; }
    if ((x = d('[data-open]'))) { pop = null; render(); openPanel(x.dataset.open); return; }
    if (t.matches('input[type=checkbox][data-dim]')) { const set = S[t.dataset.dim]; t.checked ? set.add(t.value) : set.delete(t.value); S.pageNo = 0; writeHash(); render(); return; }
    return;
  }
  if ((x = d('[data-toc]'))) { e.preventDefault(); document.getElementById(x.dataset.toc)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if ((x = d('[data-unset]'))) { S[x.dataset.unset].delete(x.dataset.val); S.pageNo = 0; writeHash(); render(); return; }
  if ((x = d('[data-clear]'))) { clearAll(x.dataset.clear); pop = null; render(); return; }
  if ((x = d('[data-setdim]'))) { const cur = clean(x.dataset.setdim); S[x.dataset.setdim] = cur.size === 1 && cur.has(x.dataset.val) ? new Set() : new Set([x.dataset.val]); S.pageNo = 0; writeHash(); render(); return; }
  if ((x = d('[data-focus-q]'))) { $('#q')?.focus(); return; }
  if ((x = d('[data-pop]'))) { const id = x.dataset.pop; pop = pop === id ? null : id; if (id === 'date') { pick = null; calMonth = null; } render(); return; }
  if ((x = d('[data-quick]'))) { const q = QUICK.find((z) => z[0] === x.dataset.quick); if (q) { closePanel(); S.page = q[2](); S.pageNo = 0; pop = q[0] === 'attention' ? 'alerts' : null; writeHash(true); prevPage = S.page; renderNav(); await reload(); window.scrollTo(0, 0); } return; }
  if (d('[data-resetview]')) { S.period = 'latest'; S.cmp = 'prev4'; S.model = S.info.defaultModel.model; S.window = S.info.defaultModel.window; pop = null; reload(); return; }
  if ((x = d('[data-view]'))) { go(x.dataset.view); return; }
  if ((x = d('[data-level]'))) { S.level = x.dataset.level; S.pageNo = 0; if (S.level !== 'creatives' && S.sort.key === 'name') S.sort = { key: 'spend', dir: -1 }; writeHash(); render(); return; }
  if ((x = d('[data-chart]'))) { S.chart = x.dataset.chart; S.mix = []; writeHash(); render(); return; }
  if ((x = d('[data-gran]'))) { S.gran = x.dataset.gran; render(); return; }
  if ((x = d('[data-toggle]'))) { if (x.dataset.toggle === 'change') S.showChange = !S.showChange; render(); return; }
  if ((x = d('[data-refresh]'))) { x.style.opacity = .4; await api('/api/refresh', { method: 'POST' }); S.info = await api('/api/info'); weeklyKey = ''; reload(); return; }
  if ((x = d('[data-sort]'))) { const k = x.dataset.sort; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (k === 'name' ? 1 : -1) }; render(); return; }
  if ((x = d('[data-pg]'))) { S.pageNo += Number(x.dataset.pg); render(); return; }
  if ((x = d('[data-export]'))) { if (x.dataset.export === 'csv') csv(filtered()); else { if (S.page !== 'report') go('report'); setTimeout(() => window.print(), 400); } return; }
  if ((x = d('[data-drill]'))) { const g = x.dataset.drill; const dim = { campaigns: 'campaigns', channels: 'channels', stages: 'stages', markets: 'markets', formats: 'formats' }[S.level]; if (dim === 'campaigns') { const cs = S.info.creatives.find((c) => c.campaign === g); if (cs) S.campaigns = new Set([cs.campaignId]); } else S[dim] = new Set([g]); S.level = 'creatives'; S.page = 'creatives'; writeHash(); renderNav(); render(); return; }
  if ((x = d('[data-open]'))) { e.preventDefault(); openPanel(x.dataset.open); return; }
  if (pop) { pop = null; render(); }
});
function clearAll(k) { if (k === 'all') { for (const [dim] of DIMS) S[dim].clear(); S.status = 'delivered'; S.q = ''; } else if (k === 'status') S.status = 'delivered'; else if (k === 'q') S.q = ''; else S[k].clear(); S.pageNo = 0; writeHash(); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pop) { pop = null; render(); } else closePanel(); } if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#q')?.focus(); } });
function csv(list) {
  const { cur, cmp } = resolve(); const cols = COLSETS.all;
  const head = ['label', 'platform', 'channel', 'id', 'name', 'creative_id', 'campaign_id', 'campaign', 'group', 'format', 'funnel_stage', 'market', 'product', 'status', 'period_start', 'period_end', 'site_source', 'tw_model', 'tw_window', ...cols, ...(cmp ? cols.map((k) => `cmp_${k}`) : [])];
  const q = (v) => (v == null ? '' : isNA(v) ? 'n/a' : typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : `"${String(v).replace(/"/g, '""')}"`);
  const out = [head.join(',')];
  for (const c of list) { const v = vals(c); const pv = cmp ? vals(c, 'compare') : null; out.push(['Sandbox data', c.platform, c.channel, c.id, c.name, c.creativeId, c.campaignId, c.campaign, c.group, c.format, c.stage, c.market, c.product, c.status, cur.start, cur.end, S.source, S.model, S.window, ...cols.map((k) => v[k]), ...(pv ? cols.map((k) => pv[k]) : [])].map(q).join(',')); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/csv' })); a.download = `faberge-creatives_${cur.start}_${cur.end}_SANDBOX.csv`; a.click();
}
const tip = $('#tip');
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest('[data-tip]');
  if (!t || !t.dataset.tip || e.target.closest('.pop')) { tip.classList.remove('on'); return; }
  tip.textContent = t.dataset.tip; tip.classList.add('on');
  const r = t.getBoundingClientRect(); const w = Math.min(320, tip.offsetWidth);
  tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; tip.style.top = `${r.bottom + 8 + window.scrollY}px`;
});

// ================================================================ boot
function render() {
  if (!S.nums) return;
  const y = window.scrollY;
  ({ overview: renderOverview, creatives: renderCreatives, report: renderReport, attribution: renderAttribution, data: renderData, connect: renderConnect, settings: renderSettings }[S.page] || renderOverview)();
  const ab = $('#alertbtn'); ab.querySelector('.pop')?.remove(); if (pop === 'alerts') ab.insertAdjacentHTML('beforeend', alertsPop(filtered().map((c) => ({ c, v: vals(c) }))));
  window.scrollTo(0, y);
}
async function boot() {
  readHash();
  try { S.info = await api('/api/info'); } catch (e) { $('#app').innerHTML = `<div class="error">Could not reach the data: ${esc(e.message)}</div>`; return; }
  setCurrency(S.info.currency);
  if (!S.model || !S.info.twModels.some((m) => m.model === S.model)) S.model = S.info.defaultModel.model;
  if (!S.window || !S.info.twModels.some((m) => m.model === S.model && m.window === S.window)) S.window = S.info.defaultModel.window;
  prevPage = S.page; renderNav(); await reload(); if (S.open) openPanel(S.open);
  // Back and Forward: restore what the address says (page, period, comparison, filters, open creative).
  window.addEventListener('popstate', async () => {
    for (const k of ['channels', 'stages', 'campaigns', 'markets', 'formats']) S[k] = new Set();
    readHash(); pop = null; S.pageNo = 0; prevPage = S.page;
    if (!S.model || !S.info.twModels.some((m) => m.model === S.model)) S.model = S.info.defaultModel.model;
    if (!S.window || !S.info.twModels.some((m) => m.model === S.model && m.window === S.window)) S.window = S.info.defaultModel.window;
    const open = S.open; $('#panel').classList.remove('open'); $('#scrim').classList.remove('on');
    renderNav(); await reload(); if (open) openPanel(open); window.scrollTo(0, 0);
  });
  window.addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(render, 200); });
  setInterval(async () => { try { const h = await api('/healthz'); if (h.builtAt && h.builtAt !== S.info.builtAt) { S.info = await api('/api/info'); weeklyKey = ''; await reload(); } } catch { /* ignore */ } }, 60000);
}
boot();
