import { METRICS, METRIC, SOURCES, creativeValues, totalValues, change, fmt, fmtM, fmtPct, isNA, setCurrency } from './metrics.js';
import { fatigue, suggest, median, smallSample, STAGE_KPI } from './insights.js';
import { lineChart, tileSpark, sparkBars, sparkLine, donut, hbars, funnelFlow } from './charts.js';

// ================================================================ state
const S = {
  info: null, nums: null, weekly: null, bd: null, daily: null,
  page: 'dashboard', level: 'creatives',
  period: 'latest', start: null, end: null, cmp: 'prev4', cstart: null, cend: null,
  channels: new Set(), stages: new Set(), campaigns: new Set(), markets: new Set(), formats: new Set(), status: 'delivered', q: '',
  source: 'tw', model: null, window: null,
  metric: 'spend', sort: { key: 'spend', dir: -1 }, cols: 'key', groupBy: 'none', showChange: true, rows: 25, pageNo: 0,
  open: null,
};
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CH_COLOR = { Meta: '#2a78d6', 'Performance Max': '#eb6834', 'Demand Gen': '#1baf7a', Shopping: '#eda100', YouTube: '#e05a8a', Search: '#008300' };
const TILE = [['spend', '#6c5dff'], ['impressions', '#0e9f8c'], ['clicks', '#d4802d'], ['ctr', '#3b9bd4'], ['atc', '#93a332'], ['purchases', '#c2557f'], ['revenue', '#7a8a94'], ['twRoas', '#b0742c']];
const TILE_COLOR = Object.fromEntries(TILE);
const VIEWS = [['dashboard', 'Analytics'], ['creatives', 'Creatives'], ['funnel', 'Funnel'], ['attribution', 'Attribution'], ['report', 'Weekly report'], ['data', 'Data & definitions']];
const LEVELS = [['creatives', 'Creatives', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
  ['campaigns', 'Campaigns', '<path d="M3 11v3l11 5V6L3 11z"/><path d="M14 9a3 3 0 0 1 0 6M18 7a6 6 0 0 1 0 10"/>'],
  ['channels', 'Channels', '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.6 10.5l6.8-3M8.6 13.5l6.8 3"/>'],
  ['stages', 'Funnel stages', '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>'],
  ['markets', 'Markets', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>']];
const COLSETS = {
  key: ['spend', 'impressions', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas'],
  delivery: ['spend', 'impressions', 'reach', 'frequency', 'cpm', 'clicks', 'ctr', 'cpc', 'lpv', 'videoViews'],
  funnel: ['spend', 'clicks', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'cpa', 'twRoas', 'bookings', 'enquiries'],
  all: ['spend', 'impressions', 'reach', 'frequency', 'cpm', 'clicks', 'ctr', 'cpc', 'lpv', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'cpa', 'twRoas', 'bookings', 'enquiries', 'videoViews'],
};
const COLSET_NAMES = { key: 'Key metrics', delivery: 'Delivery', funnel: 'Funnel & sales', all: 'All metrics' };
const I = {
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  cols: '<svg viewBox="0 0 24 24"><path d="M5 20V9M10 20V4M15 20v-7M20 20V8"/></svg>',
  bd: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h11M4 18h7"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3"/><path d="M4 4v4h4M20 20v-4h-4"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/></svg>',
};

// ================================================================ dates
const D = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000));
const days = (a, b) => Math.round((D(b) - D(a)) / 86400000) + 1;
const dShort = (s) => D(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dLong = (s) => D(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dRed = (s) => D(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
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
  else if (S.cmp === 'custom') c = { start: S.cstart || addDays(r.start, -len), end: S.cend || addDays(r.start, -1) };
  if (c) { if (c.start < dataStart) c.start = dataStart; if (c.end < dataStart || c.start > c.end) c = null; }
  if (c) { S.cstart = c.start; S.cend = c.end; }
  return { cur: r, cmp: c, ratio: c ? len / days(c.start, c.end) : 1 };
}
const cmpName = () => { const { cmp, ratio } = resolve(); if (!cmp) return 'No comparison'; if (S.cmp === 'prev4') return ratio !== 1 ? 'Previous 4 weeks (weekly avg)' : 'Previous 4 weeks'; if (S.cmp === 'prev') return 'Previous period'; return range(cmp.start, cmp.end); };

// ================================================================ URL state
function writeHash() {
  const p = new URLSearchParams();
  p.set('view', S.page); if (S.level !== 'creatives') p.set('lvl', S.level);
  p.set('p', S.period); if (S.period === 'custom') { p.set('s', S.start); p.set('e', S.end); }
  p.set('c', S.cmp); if (S.cmp === 'custom') { p.set('cs', S.cstart); p.set('ce', S.cend); }
  for (const [k, set] of [['ch', S.channels], ['st', S.stages], ['cp', S.campaigns], ['mk', S.markets], ['fm', S.formats]]) if (set.size) p.set(k, [...set].join('~'));
  if (S.status !== 'delivered') p.set('ss', S.status); if (S.q) p.set('q', S.q); if (S.source !== 'tw') p.set('src', S.source);
  if (S.model) p.set('m', S.model); if (S.window) p.set('w', S.window); if (S.metric !== 'spend') p.set('k', S.metric); if (S.open) p.set('open', S.open);
  history.replaceState(null, '', `#${p}`);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1)); const g = (k, d) => p.get(k) || d;
  S.page = VIEWS.some((v) => v[0] === p.get('view')) ? p.get('view') : 'dashboard'; S.level = g('lvl', 'creatives');
  S.period = g('p', 'latest'); S.start = p.get('s'); S.end = p.get('e'); S.cmp = g('c', 'prev4'); S.cstart = p.get('cs'); S.cend = p.get('ce');
  for (const [k, key] of [['ch', 'channels'], ['st', 'stages'], ['cp', 'campaigns'], ['mk', 'markets'], ['fm', 'formats']]) if (p.get(k)) S[key] = new Set(p.get(k).split('~'));
  S.status = g('ss', 'delivered'); S.q = g('q', ''); S.source = g('src', 'tw'); S.model = p.get('m'); S.window = p.get('w'); S.metric = g('k', 'spend'); S.open = p.get('open');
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
let dailyKey = '';
async function loadDaily(keys) {
  const { cur, cmp } = resolve();
  const k = `${S.info.builtAt}|${cur.start}|${cur.end}|${cmp?.start}|${cmp?.end}|${S.model}|${S.window}|${keys.join(',')}`;
  if (dailyKey === k && S.daily) return S.daily;
  S.daily = await api(`/api/daily?${new URLSearchParams({ model: S.model, window: S.window })}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys, start: cur.start, end: cur.end, cstart: cmp?.start, cend: cmp?.end }) });
  dailyKey = k; return S.daily;
}
async function loadBreakdowns() { const { cur } = resolve(); if (S.bd && S.bd.range.start === cur.start && S.bd.range.end === cur.end) return S.bd; S.bd = await api(`/api/breakdowns?${new URLSearchParams({ start: cur.start, end: cur.end })}`); return S.bd; }
async function reload() { writeHash(); try { await Promise.all([loadNumbers(), loadWeekly()]); S.pageNo = 0; render(); } catch (e) { $('#app').innerHTML = `<div class="error">Could not load numbers: ${esc(e.message)}</div>`; } }

// ================================================================ helpers
function filtered() {
  const rows = S.nums.current.rows; const prev = S.nums.compare?.rows || {}; const q = S.q.trim().toLowerCase();
  return S.info.creatives.filter((c) => {
    if (S.channels.size && !S.channels.has(c.channel)) return false;
    if (S.stages.size && !S.stages.has(c.stage)) return false;
    if (S.campaigns.size && !S.campaigns.has(c.campaignId)) return false;
    if (S.markets.size && !S.markets.has(c.market)) return false;
    if (S.formats.size && !S.formats.has(c.format)) return false;
    const ran = rows[c.key]?.p?.impressions || rows[c.key]?.p?.spend;
    if (S.status === 'delivered' && !ran) return false;
    if (S.status === 'active' && !/^(ACTIVE|ENABLED)$/.test(c.status)) return false;
    if (S.status === 'stopped' && !(!ran && prev[c.key]?.p?.spend)) return false;
    if (q && !`${c.name} ${c.id} ${c.creativeId || ''} ${c.campaign} ${c.group || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
const vals = (c, which = 'current') => creativeValues(c, S.nums[which]?.rows?.[c.key], S.source, S.info);
const ratioNow = () => resolve().ratio;
const tot = (list, which = 'current') => (S.nums[which] ? totalValues(list, S.nums[which].rows, S.source, S.info) : null);
function dl(key, cur, prev) {
  if (!S.nums.compare || !S.showChange) return '';
  const c = change(key, cur, prev, ratioNow()); if (!c) return '';
  if (c.newly) return '<span class="dl new">new</span>';
  const m = METRIC[key]; const good = m?.better ? (m.better === 'up' ? c.pct > 0 : c.pct < 0) : null;
  const cls = Math.abs(c.pct) < 0.005 ? 'flat' : good == null ? 'neutral' : good ? 'good' : 'bad';
  return `<span class="dl ${cls}" data-tip="vs ${esc(cmpName())}: ${esc(fmtM(key, c.base))}${m?.kind === 'sum' && ratioNow() !== 1 ? ' (scaled to the same number of days)' : ''}">${c.pct > 0.005 ? '↑' : c.pct < -0.005 ? '↓' : ''}${fmtPct(c.pct).replace(/^[+−±]/, '')}</span>`;
}
const v$ = (key, v) => (isNA(v) ? `<span class="na" data-tip="${esc(v.na)}">–</span>` : fmtM(key, v));
const chDot = (ch) => `<i class="dot" style="background:${CH_COLOR[ch] || '#7a8a94'}"></i>`;
function thumb(c, big = false) {
  const p = c.preview || {}; const cls = `thumb${big ? ' big' : ''}`;
  if (p.searchAd) return `<div class="${cls} search">${esc((c.copy?.headlines || []).slice(0, 2).join(' | ') || c.name)}</div>`;
  if (p.image) return `<div class="${cls}"><img loading="lazy" src="${esc(p.image)}" alt="" onerror="this.remove()">${p.video ? '<span class="pl">▶</span>' : ''}</div>`;
  if (p.shopping) return `<div class="${cls}">${big ? 'Product feed (Shopping)' : 'Feed'}</div>`;
  return `<div class="${cls}">${p.video ? '▶' : '—'}</div>`;
}
let _fat = null; let _fatKey = '';
function fatigueMap() {
  const k = `${weeklyKey}|${S.end}`; if (_fat && _fatKey === k) return _fat;
  const m = new Map(); const endWeek = S.info.weeks.filter((w) => w.end <= S.end).slice(-1)[0]?.start;
  if (S.weekly && endWeek) for (const [key, s] of Object.entries(S.weekly.series)) { const f = fatigue(s, endWeek); if (f) m.set(key, f); }
  _fat = m; _fatKey = k; return m;
}

// ================================================================ shell
const NAV_ICON = {
  dashboard: '<path d="M4 16v-4M8 16V8M12 16V5M16 16v-6"/>', creatives: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="11" y="3" width="6" height="6" rx="1.5"/><rect x="3" y="11" width="6" height="6" rx="1.5"/><rect x="11" y="11" width="6" height="6" rx="1.5"/>',
  funnel: '<path d="M3 4h14l-5.5 6.5V16l-3 1.5v-7z"/>', attribution: '<circle cx="7" cy="10" r="3.5"/><circle cx="13" cy="10" r="3.5"/>', report: '<path d="M5 2.5h7l3.5 3.5v11.5H5z"/><path d="M11.5 2.5v4h4M7.5 11h5M7.5 14h5"/>', data: '<ellipse cx="10" cy="5" rx="6" ry="2.5"/><path d="M4 5v10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V5M4 10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5"/>',
};
function renderShell() {
  const i = S.info;
  const a = (k, l, sub) => `<a data-view="${k}" class="${S.page === k ? 'on' : ''} ${sub ? 'sub' : ''}">${sub ? '' : `<svg viewBox="0 0 20 20">${NAV_ICON[k]}</svg>`}${l}</a>`;
  $('#side').innerHTML = `${a('dashboard', 'Analytics')}${a('creatives', 'Creatives', true)}${a('funnel', 'Funnel', true)}${a('attribution', 'Attribution', true)}
    <div class="h">Reports</div>${a('report', 'Weekly creative report')}${a('data', 'Data & definitions')}
    <div class="foot"><span class="sandbox">Sandbox data</span><br><br>Synthetic data for the AI Marketing Kombat final — not real Fabergé results. Data through <b>${dLong(i.dataThrough)}</b> (${esc(i.timezone)}). Re-read every ${i.refreshMinutes} min.</div>`;
  const q = $('#q'); q.value = S.q;
  let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value; S.pageNo = 0; writeHash(); if (S.page === 'dashboard' && S.q) go('creatives'); else render(); }, 220); };
}
$('#side').onclick = (e) => { const a = e.target.closest('[data-view]'); if (a) go(a.dataset.view); };
document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#q').focus(); } });
function go(view) { S.page = view; S.pageNo = 0; pop = null; writeHash(); renderShell(); render(); window.scrollTo(0, 0); }

let pop = null;
const VIEW_TITLE = { dashboard: 'Analytics', creatives: 'Creatives', funnel: 'Funnel', attribution: 'Attribution', report: 'Weekly creative report', data: 'Data & definitions' };
function header() {
  const { cur } = resolve();
  const refreshed = new Date(S.info.builtAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const dimLabel = (dim, label) => { const set = S[dim]; if (!set.size) return label; const names = [...set].map((v) => (dim === 'campaigns' ? S.info.creatives.find((c) => c.campaignId === v)?.campaign || v : v)); return names.length === 1 ? (names[0].length > 30 ? `${names[0].slice(0, 28)}…` : names[0]) : `${label}: ${names.length}`; };
  const fb = (id, icon, label, set, clear) => `<span class="fb ${set ? 'set' : ''}" data-pop="${id}">${icon}${esc(label)}${set && clear ? `<span class="x" data-clear="${clear}">✕</span>` : ' <svg viewBox="0 0 20 20"><path d="M6 8l4 4 4-4"/></svg>'}${pop === id ? popFor(id) : ''}</span>`;
  const wl = { '1_day': '1-day', '7_days': '7-day', '14_days': '14-day', '28_days': '28-day', lifetime: 'lifetime' };
  return `<div class="ph"><h1><svg viewBox="0 0 20 20">${NAV_ICON[S.page] || NAV_ICON.dashboard}</svg>${VIEW_TITLE[S.page]}</h1><span class="refr">Last refreshed: ${refreshed}</span>
      <div class="right">${S.page !== 'report' ? '<button class="btn" data-export="csv">Export</button>' : '<button class="btn" data-export="print">Print / PDF</button>'}<button class="btn dark" data-go="report">Weekly report</button></div></div>
    <div class="fl">
      ${fb('date', '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="13" rx="2"/><path d="M3 8h14M7 2.5v3M13 2.5v3"/></svg>', periodText(), true)}
      ${fb('cmp', '<svg viewBox="0 0 20 20"><path d="M4 7h12l-3-3M16 13H4l3 3"/></svg>', S.nums?.compare ? `Compared to: ${cmpName()}` : 'No comparison', true)}
      ${fb('dim:channels', '', dimLabel('channels', 'All channels'), S.channels.size, 'channels')}
      ${fb('dim:stages', '', dimLabel('stages', 'All funnel stages'), S.stages.size, 'stages')}
      ${fb('dim:campaigns', '', dimLabel('campaigns', 'All campaigns'), S.campaigns.size, 'campaigns')}
      ${fb('dim:markets', '', dimLabel('markets', 'All markets'), S.markets.size, 'markets')}
      ${fb('dim:formats', '', dimLabel('formats', 'All formats'), S.formats.size, 'formats')}
      ${S.q ? `<span class="fb set">Search: “${esc(S.q)}”<span class="x" data-clear="q">✕</span></span>` : ''}
      ${fb('attr', '<svg viewBox="0 0 20 20"><circle cx="7" cy="10" r="3.5"/><circle cx="13" cy="10" r="3.5"/></svg>', `${SOURCES[S.source].label} · TW ${S.model}, ${wl[S.window] || S.window}`, true)}
      <span class="fb set" style="cursor:default">£ GBP</span>
    </div>`;
}
function periodText() {
  const { cur } = resolve(); const w = S.info.weeks; const last = w[w.length - 1];
  if (S.period === 'latest') return `Last week (${range(cur.start, cur.end)})`;
  if (S.period === 'all') return `All data (${range(cur.start, cur.end)})`;
  if (['w2', 'w4', 'w8'].includes(S.period)) return `Last ${S.period.slice(1)} weeks (${range(cur.start, cur.end)})`;
  return range(cur.start, cur.end) + (cur.start === last.start && cur.end === last.end ? '' : '');
}
function popFor(id) {
  if (id === 'date') return popDate();
  if (id === 'cmp') return popCmp().replace('class="pop right"', 'class="pop"');
  if (id === 'attr') return `<div class="pop" style="min-width:460px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><h5>Sessions, carts, purchases, revenue from</h5>${Object.entries(SOURCES).map(([v, s]) => `<div class="mi ${S.source === v ? 'on' : ''}" data-src="${v}">${s.label}</div>`).join('')}<h5>Triple Whale window</h5>${S.info.twModels.filter((m) => m.model === S.model).map((m) => `<div class="mi ${S.window === m.window ? 'on' : ''}" data-win="${m.window}">${({ '1_day': '1 day', '7_days': '7 days', '14_days': '14 days', '28_days': '28 days', lifetime: 'Lifetime' })[m.window] || m.window}</div>`).join('')}</div><div><h5>Triple Whale attribution model</h5>${[...new Set(S.info.twModels.map((m) => m.model))].map((m) => `<div class="mi ${S.model === m ? 'on' : ''}" data-model="${esc(m)}">${esc(m)}</div>`).join('')}</div></div><p>TW ROAS always uses Triple Whale with this model and window.</p></div>`;
  if (id.startsWith('dim:')) return dimPop(id.slice(4));
  return '';
}
function fbar() { return ''; }

// ================================================================ analytics dashboard (Shopify Analytics layout)
const KPI4 = ['spend', 'ctr', 'atc', 'twRoas'];
function renderDashboard() {
  const list = filtered(); const t = tot(list); const pt = tot(list, 'compare'); const k = S.metric;
  const wk = S.weekly?.series || {}; const weeks = S.info.weeks.filter((w) => w.end <= S.end).slice(-8);
  const wsum = (f) => weeks.map((w) => { let a = { spend: 0, impressions: 0, clicks: 0, atc: 0, twRevenue: 0 }; for (const c of list) { const p = (wk[c.key] || []).find((x) => x.w === w.start); if (p) for (const key of Object.keys(a)) a[key] += p[key] || 0; } return f(a); });
  const sparkOf = { spend: wsum((a) => a.spend), ctr: wsum((a) => (a.impressions ? a.clicks / a.impressions : null)), atc: wsum((a) => a.atc), twRoas: wsum((a) => (a.spend ? a.twRevenue / a.spend : null)) };
  const items = list.map((c) => ({ c, v: vals(c), pv: S.nums.compare ? vals(c, 'compare') : null }));
  // breakdown list
  const BD = ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'twRoas', 'bookings'];
  // channel donut
  const chs = S.info.channels.map((ch, i) => ({ k: ch, v: tot(list.filter((c) => c.channel === ch)).spend, color: CH_COLOR[ch] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  // top creatives
  const top = [...items].sort((a, b) => b.v.spend - a.v.spend).slice(0, 6).map((x) => ({ k: x.c.name, key: x.c.key, v: x.v.spend, color: CH_COLOR[x.c.channel], pre: x.c.preview?.image ? `<img class="mini-thumb" src="${esc(x.c.preview.image)}" alt="">` : '<span class="mini-thumb"></span>', after: dl('spend', x.v.spend, x.pv?.spend) }));
  // stage, format, market bars
  const groupBars = (kf, metric, n = 6) => { const m = new Map(); for (const x of items) { const g = kf(x.c) || '—'; m.set(g, (m.get(g) || []).concat(x.c)); } return [...m.entries()].map(([g, cs]) => ({ k: g, v: (() => { const v = tot(cs)[metric]; return isNA(v) ? 0 : v; })() })).sort((a, b) => b.v - a.v).slice(0, n); };
  // attention + movers (Dub-style tabbed lists)
  const fat = fatigueMap();
  const attention = { fatigue: items.filter((x) => fat.has(x.c.key)).map((x) => ({ x, why: fat.get(x.c.key).text.split(';')[0], cls: 'warn', w: fat.get(x.c.key).drop })), noorders: items.filter((x) => x.c.stage === 'Conversion' && x.v.spend > 1000 && !(x.v._tw?.orders)).sort((a, b) => b.v.spend - a.v.spend).map((x) => ({ x, why: `${fmtM('spend', x.v.spend)} · 0 orders`, cls: 'bad', w: x.v.spend })), small: items.filter((x) => x.v.spend > 0 && smallSample(x.v).length).map((x) => ({ x, why: smallSample(x.v).join(', '), cls: '', w: x.v.spend })) };
  const movers = (m) => (S.nums.compare ? items.filter((x) => x.v.impressions >= 5000 && x.pv && (x.pv.spend * ratioNow()) >= 100 && !isNA(x.v[m]) && !isNA(x.pv[m])).map((x) => ({ x, ch: change(m, x.v[m], x.pv[m], ratioNow()) })).filter((y) => y.ch?.pct != null && Number.isFinite(y.ch.pct)).sort((a, b) => Math.abs(b.ch.pct) - Math.abs(a.ch.pct)).slice(0, 7) : []);
  S.attTab = S.attTab || 'fatigue'; S.movTab = S.movTab || 'ctr';
  const att = attention[S.attTab]; const maxAtt = Math.max(...att.map((a) => a.w), 0) || 1;
  const mv = movers(S.movTab); const maxMv = Math.max(...mv.map((m) => Math.abs(m.ch.pct)), 0) || 1;
  const fs = steps(list, 'current'); const fp = S.nums.compare ? steps(list, 'compare') : null;
  const rate = (st, j) => (st && j && st[j].v != null && st[j - 1].v ? st[j].v / st[j - 1].v : null);
  let worst = -1; for (let j = 2; j < fs.length; j++) if (rate(fs, j) != null && (worst < 0 || rate(fs, j) < rate(fs, worst))) worst = j;
  const card = (title, def, body, extra = '') => `<section class="card"><div class="card-h"><span class="ct" data-tip="${esc(def)}">${title}</span>${extra ? `<span class="right">${extra}</span>` : ''}</div>${body}</section>`;
  const money = (v) => fmt(v, 'money');
  $('#app').innerHTML = `${header()}
    <div class="g g4">${KPI4.map((key) => { const v = t[key]; return `<section class="card kpi ${key === k ? 'on' : ''}" data-k="${key}"><div class="kl"><span class="ct" data-tip="${esc(METRIC[key].def)}">${METRIC[key].label}</span><div class="kv">${isNA(v) ? '<span class="muted">No data</span>' : fmtM(key, v)} ${isNA(v) ? '' : dl(key, v, pt?.[key]) || '<span class="d flat">—</span>'}</div></div>${tileSpark(sparkOf[key], '#13acf1')}</section>`; }).join('')}</div>
    <div class="g g21">
      <section class="card"><div class="card-h"><span class="ct" data-tip="${esc(METRIC[k].def)}">${METRIC[k].label} over time</span><span class="right">${KPI_SWITCH(k)}</span></div>
        <div class="big">${isNA(t[k]) ? '—' : fmtM(k, t[k])} ${isNA(t[k]) ? '' : dl(k, t[k], pt?.[k])}</div>
        <div class="chart" id="chart"><div class="empty">Loading…</div></div>
        <div class="legend"><span><i></i>${esc(range(S.start, S.end))}</span>${S.nums.compare ? `<span><i class="p"></i>${esc(cmpName())}</span>` : ''}</div></section>
      ${card('Results breakdown', 'Every headline number for the selection, with the change against the comparison period. Hover a name for how it is calculated.', `<div class="bdl">${BD.map((key) => `<div class="r"><a data-tip="${esc(METRIC[key].def + (METRIC[key].src ? ` Source: ${SOURCES[S.source].label}.` : ''))}">${METRIC[key].label}</a><b>${v$(key, t[key])}</b>${isNA(t[key]) ? '<span class="d"></span>' : (dl(key, t[key], pt?.[key]) || '<span class="d flat">—</span>')}</div>`).join('')}</div>`)}
    </div>
    <div class="g g3">
      ${card('Spend by channel', 'Share of spend per channel: Meta and each Google campaign type.', chs.length ? donut(chs, { total: fmtM('spend', t.spend), fmtV: money }) : '<div class="empty">No spend</div>')}
      ${card('TW ROAS over time', 'Triple Whale revenue ÷ spend, per day (weekly for long periods).', '<div class="chart" id="roas"><div class="empty">Loading…</div></div>')}
      ${card('Top creatives by spend', 'The six creatives with the most spend in the selection. Click one for details.', hbars(top, { fmtV: money }), '<a class="lnk" data-go="creatives">View all</a>')}
    </div>
    <section class="card" style="margin-bottom:16px"><div class="card-h"><span class="ct" data-tip="From ad impression to purchase. Site steps use ${esc(SOURCES[S.source].label)}. Band height uses a log scale so every step is visible.">Funnel: impression to purchase</span><span class="right">${worst > 0 ? `<span class="badge bad">Biggest drop: ${fs[worst - 1].l} → ${fs[worst].l}</span>` : ''}<a class="lnk" data-go="funnel">Funnel by channel</a></span></div><div id="flow"></div></section>
    <div class="g g3">
      ${card('Spend by funnel stage', 'Awareness, consideration and conversion are judged on different goals.', hbars(groupBars((c) => c.stage, 'spend'), { fmtV: money, color: '#7c3aed' }))}
      ${card('Add to carts by format', `Add-to-cart events by creative format (${SOURCES[S.source].label}).`, hbars(groupBars((c) => c.format, 'atc'), { fmtV: (v) => fmt(v, 'int'), color: '#0d9488' }))}
      ${card('Spend by campaign', 'Top campaigns by spend in the selection.', hbars(groupBars((c) => c.campaign, 'spend'), { fmtV: money }))}
    </div>
    <div class="g g2">
      <section class="card"><div class="tl-tabs">${[['fatigue', `Fatigue (${attention.fatigue.length})`], ['noorders', `Spend, no orders (${attention.noorders.length})`], ['small', `Small sample (${attention.small.length})`]].map(([v, l]) => `<button class="${S.attTab === v ? 'on' : ''}" data-att="${v}">${l}</button>`).join('')}<span class="right">Needs attention</span></div>
        ${att.slice(0, 7).map((a) => `<div class="tli ${a.cls}" data-open="${esc(a.x.c.key)}" data-tip="${esc(a.why)}"><span class="bg" style="width:${Math.max(8, (a.w / maxAtt) * 100)}%"></span>${thumbXs(a.x.c)}<span class="n">${esc(a.x.c.name)}</span><span class="v">${esc(a.why.length > 34 ? `${a.why.slice(0, 32)}…` : a.why)}</span></div>`).join('') || '<div class="empty" style="height:120px">Nothing here for this selection.</div>'}</section>
      <section class="card"><div class="tl-tabs">${[['ctr', 'CTR'], ['spend', 'Spend'], ['atc', 'Add to carts']].map(([v, l]) => `<button class="${S.movTab === v ? 'on' : ''}" data-mov="${v}">${l}</button>`).join('')}<span class="right">Biggest changes vs comparison</span></div>
        ${mv.map((m) => `<div class="tli ${m.ch.pct > 0 ? 'good' : 'bad'}" data-open="${esc(m.x.c.key)}"><span class="bg" style="width:${Math.max(8, (Math.abs(m.ch.pct) / maxMv) * 100)}%"></span>${thumbXs(m.x.c)}<span class="n">${esc(m.x.c.name)}</span><span class="v">${fmtM(S.movTab, m.x.v[S.movTab])} ${dl(S.movTab, m.x.v[S.movTab], m.x.pv[S.movTab])}</span></div>`).join('') || `<div class="empty" style="height:120px">${S.nums.compare ? 'No big changes with enough data.' : 'Choose a comparison period.'}</div>`}</section>
    </div>`;
  bind();
  // charts
  const f = METRIC[k].fmt;
  const axis = (key) => (v) => { const ff = METRIC[key].fmt; return ff === 'money' || ff === 'money2' ? fmt(v, Math.abs(v) < 10 ? 'money2' : 'money') : ff === 'pct2' ? fmt(v, 'pct2') : ff === 'roas' ? fmt(v, 'roas') : fmt(v, 'int'); };
  funnelFlow($('#flow'), fs.map((s, j) => ({ ...s, rate: rate(fs, j), worst: j === worst, sub: j && rate(fs, j) != null && fp && rate(fp, j) ? `<div class="muted" style="font-size:12px;margin-top:2px">${fmt(rate(fs, j), 'pct2')} of previous ${dl('ctr', rate(fs, j), rate(fp, j))}</div>` : (j && rate(fs, j) != null ? `<div class="muted" style="font-size:12px;margin-top:2px">${fmt(rate(fs, j), 'pct2')} of previous</div>` : '<div class="muted" style="font-size:12px;margin-top:2px">start</div>') })), { fmtV: (key, v) => fmtM(key, v), fmtR: (v) => fmt(v, 'pct2') });
  if (isNA(t[k])) $('#chart').innerHTML = `<div class="empty">${esc(t[k].na)}</div>`;
  loadDaily(list.map((c) => c.key)).then((d) => {
    if (S.page !== 'dashboard') return;
    if (!isNA(t[k]) && $('#chart')) lineChart($('#chart'), chartPoints(d, k), { color: '#13acf1', name: METRIC[k].label, prevName: cmpName(), fmt: (v) => fmtM(k, v), fmtAxis: axis(k), height: 250 });
    if ($('#roas')) lineChart($('#roas'), chartPoints(d, 'twRoas'), { color: '#13acf1', name: 'TW ROAS', prevName: cmpName(), fmt: (v) => fmtM('twRoas', v), fmtAxis: axis('twRoas'), height: 168 });
  }).catch((e) => { if ($('#chart')) $('#chart').innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
}
function KPI_SWITCH(k) {
  return `<span class="fb" data-pop="metric" style="height:24px">${esc(METRIC[k].label)} <svg viewBox="0 0 20 20"><path d="M6 8l4 4 4-4"/></svg>${pop === 'metric' ? `<div class="pop right">${['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'sessions', 'atc', 'purchases', 'revenue', 'twRoas'].map((m) => `<div class="mi ${m === k ? 'on' : ''}" data-k="${m}">${METRIC[m].label}</div>`).join('')}</div>` : ''}</span>`;
}
function thumbXs(c) { const p = c.preview || {}; return p.image ? `<img class="mini-thumb" style="width:22px;height:22px;border-radius:5px" src="${esc(p.image)}" alt="">` : `<span class="mini-thumb" style="width:22px;height:22px;border-radius:5px;background:${CH_COLOR[c.channel] || '#ccc'};opacity:.35"></span>`; }

// ================================================================ creatives index (Shopify index table)
function renderCreatives() {
  const list = filtered();
  $('#app').innerHTML = `${header()}<section class="card tcard">${levelTable(list)}${pager(list)}</section>
    <p class="muted" style="margin:10px 4px;font-size:12px">One row per Meta ad, Google ad or Performance Max asset group — never merged; names repeat, so the ID is shown. Reporting time zone ${esc(S.info.timezone)}. Sandbox data.</p>`;
  bind();
}

function popCmp() {
  const o = (v, l, s) => `<div class="mi ${S.cmp === v ? 'on' : ''}" data-cmp="${v}">${l}${s ? `<small>${s}</small>` : ''}</div>`;
  return `<div class="pop right">${o('prev4', 'Previous 4 weeks', 'weekly average')}${o('prev', 'Previous period', 'same length')}${o('none', 'No comparison')}<p>When the periods differ in length, totals are compared per week; rates (CTR, ROAS) as they are.</p></div>`;
}
let calMonth = null; let pick = null;
function popDate() {
  const i = S.info; const last = i.weeks[i.weeks.length - 1];
  const sel = pick || { a: S.start, b: S.end };
  if (!calMonth) { const e = D(sel.b); calMonth = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - 1, 1)); }
  const month = (m0, arrow) => {
    const y = m0.getUTCFullYear(); const m = m0.getUTCMonth(); const first = new Date(Date.UTC(y, m, 1)); const nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const cells = []; for (let k = 0; k < first.getUTCDay(); k++) cells.push('<span></span>');
    for (let d = 1; d <= nd; d++) {
      const s = iso(new Date(Date.UTC(y, m, d))); const off = s < i.dataStart || s > i.dataThrough;
      const edge = s === sel.a || s === sel.b; const inR = sel.b && s > sel.a && s < sel.b;
      cells.push(`<span class="d ${off ? 'off' : ''} ${edge ? 'edge' : inR ? 'in' : ''}" ${off ? '' : `data-day="${s}"`}>${d}</span>`);
    }
    return `<div><div class="cal-h">${arrow === 'l' ? '<button class="pv" data-cal="-1">‹</button>' : ''}${arrow === 'r' ? '<button class="nx" data-cal="1">›</button>' : ''}${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</div><div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => `<span class="wd">${w}</span>`).join('')}${cells.join('')}</div></div>`;
  };
  const m2 = new Date(Date.UTC(calMonth.getUTCFullYear(), calMonth.getUTCMonth() + 1, 1));
  const ps = (v, l) => `<div class="mi ${S.period === v && !pick ? 'on' : ''}" data-period="${v}">${l}</div>`;
  return `<div class="pop dp"><div class="dp-b">${month(calMonth, 'l')}${month(m2, 'r')}
      <div class="presets">${ps('latest', 'Last complete week')}${ps('w2', 'Last 2 weeks')}${ps('w4', 'Last 4 weeks')}${ps('w8', 'Last 8 weeks')}${ps('all', 'All data')}
        <div class="mi" data-week="${last.start}" style="color:var(--ink-2);font-size:13px">Weeks run Mon–Sun</div></div>
    </div>
    <div class="dp-f"><span class="tzc">🌐 ${esc(i.timezone)}</span><span class="muted small">Data ${dRed(i.dataStart)} – ${dRed(i.dataThrough)}</span>
      <span class="rng">${pick ? `${dRed(pick.a)} - ${pick.b ? dRed(pick.b) : '…'}` : `${dRed(S.start)} - ${dRed(S.end)}`}</span>
      <button class="btn sm" data-dp="cancel">Cancel</button><button class="btn sm dark" data-dp="update">Update</button></div></div>`;
}

const DIMS = [['channels', 'Channel'], ['stages', 'Funnel stage'], ['campaigns', 'Campaign'], ['markets', 'Market'], ['formats', 'Format'], ['status', 'Show']];
function dimOptions(dim) {
  const cs = S.info.creatives;
  if (dim === 'channels') return S.info.channels.map((c) => [c, c]);
  if (dim === 'stages') return S.info.stages.map((c) => [c, c]);
  if (dim === 'campaigns') return [...new Map(cs.map((c) => [c.campaignId, c])).values()].sort((a, b) => a.channel.localeCompare(b.channel) || a.campaign.localeCompare(b.campaign)).map((c) => [c.campaignId, c.campaign, c.channel]);
  if (dim === 'markets') return [...new Set(cs.map((c) => c.market).filter(Boolean))].sort().map((m) => [m, m]);
  if (dim === 'formats') return [...new Set(cs.map((c) => c.format).filter(Boolean))].sort().map((m) => [m, m]);
  return [['delivered', 'Ran in this period'], ['active', 'Active now'], ['stopped', 'Stopped this period'], ['all', 'All creatives']];
}
function dimPop(dim) {
  if (dim === 'status') return `<div class="pop">${dimOptions('status').map(([v, l]) => `<div class="mi ${S.status === v ? 'on' : ''}" data-status="${v}">${l}</div>`).join('')}</div>`;
  const opts = dimOptions(dim);
  return `<div class="pop" style="min-width:${dim === 'campaigns' ? 440 : 260}px">${opts.length > 8 ? '<input class="find" data-find placeholder="Search">' : ''}<div class="scroll">${opts.map(([v, l, ch]) => `<label class="mi" data-label="${esc(String(l).toLowerCase())}"><input type="checkbox" data-dim="${dim}" value="${esc(v)}" ${S[dim].has(v) ? 'checked' : ''}>${dim === 'channels' ? chDot(v) : ch ? chDot(ch) : ''}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l)}</span></label>`).join('')}</div></div>`;
}

// ================================================================ dashboard
function seriesValue(key, comp) {
  const p = comp.p; const src = comp[S.source === 'platform' ? 'p' : S.source] || {};
  const map = { purchases: S.source === 'tw' ? 'orders' : 'purchases' };
  switch (key) {
    case 'spend': case 'impressions': case 'clicks': return p[key] || 0;
    case 'ctr': return p.impressions ? (p.clicks || 0) / p.impressions : null;
    case 'twRoas': return p.spend ? (comp.tw.revenue || 0) / p.spend : null;
    default: return src[map[key] || key] || 0;
  }
}
function bucketize(daily, n, len) {
  const out = []; const size = Math.ceil(len / n);
  for (let b = 0; b < n; b++) { const comp = { p: {}, tw: {}, ga: {} }; for (let i = b * size; i < Math.min(len, (b + 1) * size); i++) for (const s of ['p', 'tw', 'ga']) for (const [k, v] of Object.entries(daily[s][i] || {})) if (k !== 'd') comp[s][k] = (comp[s][k] || 0) + v; out.push(comp); }
  return out;
}
function chartPoints(daily, key) {
  const cur = daily.current; const len = cur.p.length; const weekly = len > 35; const n = weekly ? Math.ceil(len / 7) : len;
  const cb = bucketize(cur, n, len); let pb = null; let prevLabel = cmpName();
  if (daily.compare) {
    const cp = daily.compare; const m = cp.p.length;
    if (m % len === 0 && m > len) {
      const reps = m / len; const f = { p: [], tw: [], ga: [] };
      for (let i = 0; i < len; i++) for (const s of ['p', 'tw', 'ga']) { const o = {}; for (let r = 0; r < reps; r++) for (const [k, v] of Object.entries(cp[s][i + r * len] || {})) if (k !== 'd') o[k] = (o[k] || 0) + v / reps; f[s].push(o); }
      pb = bucketize(f, n, len); prevLabel = `Avg of previous ${reps} ${len === 7 ? 'weeks' : 'periods'}`;
    } else if (m === len) pb = bucketize(cp, n, len);
    else { const r = { p: [], tw: [], ga: [] }; for (let i = 0; i < len; i++) { const j = Math.min(m - 1, Math.floor((i * m) / len)); for (const s of ['p', 'tw', 'ga']) r[s].push(cp[s][j] || {}); } pb = bucketize(r, n, len); }
  }
  return cb.map((c, i) => { const d0 = cur.p[i * (weekly ? 7 : 1)]?.d; return { label: D(d0).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), tipLabel: weekly ? `Week of ${dRed(d0)}` : D(d0).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), cur: seriesValue(key, c), prev: pb ? seriesValue(key, pb[i]) : undefined, prevLabel }; });
}

// ---------- level table ----------
function levelTable(list) {
  const fat = fatigueMap();
  const tabs = `<div class="tabs">${LEVELS.map(([v, l, ic]) => `<button class="tab ${S.level === v ? 'on' : ''}" data-level="${v}"><svg viewBox="0 0 24 24">${ic}</svg>${l}</button>`).join('')}<div class="right"><button class="btn dark sm" data-go="report">${I.doc} Weekly report</button></div></div>`;
  const wl = { '1_day': '1 day', '7_days': '7 days', '14_days': '14 days', '28_days': '28 days', lifetime: 'lifetime' };
  const tb = `<div class="tbar">
    <span class="act" data-pop="src">Site numbers: ${SOURCES[S.source].label} ${I.down}${pop === 'src' ? `<div class="pop">${Object.entries(SOURCES).map(([v, s]) => `<div class="mi ${S.source === v ? 'on' : ''}" data-src="${v}">${s.label}</div>`).join('')}<p>Sessions, add to carts, checkouts, purchases and revenue come from here. TW ROAS is always Triple Whale.</p></div>` : ''}</span>
    <span class="act" data-pop="tw">Attribution: ${esc(S.model)} · ${wl[S.window] || S.window} ${I.down}${pop === 'tw' ? popTw() : ''}</span>
    <div class="right">
      <span class="act" data-toggle="change">Show change <span class="toggle ${S.showChange ? 'on' : ''}"></span></span>
      ${S.level === 'creatives' ? `<span class="act" data-pop="group">${I.bd} Breakdown${S.groupBy !== 'none' ? `: ${S.groupBy}` : ''}${pop === 'group' ? `<div class="pop right">${[['none', 'None'], ['campaign', 'By campaign'], ['channel', 'By channel'], ['stage', 'By funnel stage'], ['format', 'By format']].map(([v, l]) => `<div class="mi ${S.groupBy === v ? 'on' : ''}" data-group="${v}">${l}</div>`).join('')}</div>` : ''}</span>` : ''}
      <span class="act" data-pop="cols">${I.cols} Columns${pop === 'cols' ? `<div class="pop right">${Object.entries(COLSET_NAMES).map(([v, l]) => `<div class="mi ${S.cols === v ? 'on' : ''}" data-cols="${v}">${l}<small>${COLSETS[v].length}</small></div>`).join('')}</div>` : ''}</span>
      <span class="act" data-refresh title="Re-read the APIs">${I.refresh}</span>
    </div></div>`;
  const cols = COLSETS[S.cols];
  const th = (key) => `<th class="r" data-sort="${key}" data-tip="${esc(METRIC[key].def + (METRIC[key].src ? ` Source: ${SOURCES[S.source].label}.` : ''))}">${METRIC[key].label}${S.sort.key === key ? `<span class="ar">${S.sort.dir > 0 ? '↑' : '↓'}</span>` : ''}</th>`;
  const td = (key, v, pv) => `<td class="r">${v$(key, v)}${isNA(v) ? '' : `<span class="sub">${dl(key, v, pv)}</span>`}</td>`;
  const T = tot(list); const TP = tot(list, 'compare') || {};
  if (S.level === 'creatives') {
    const sorted = [...list].sort((a, b) => { const x = sv(a, S.sort.key); const y = sv(b, S.sort.key); return (x > y ? 1 : x < y ? -1 : 0) * S.sort.dir; });
    const pageRows = sorted.slice(S.pageNo * S.rows, (S.pageNo + 1) * S.rows);
    const row = (c) => { const v = vals(c); const pv = S.nums.compare ? vals(c, 'compare') : {}; const on = /^(ACTIVE|ENABLED)$/.test(c.status); const f = fat.get(c.key);
      return `<tr data-open="${esc(c.key)}" class="${S.open === c.key ? 'sel' : ''}"><td class="b-r"><div class="nm">${thumb(c)}<div><div class="n" title="${esc(c.name)}">${esc(c.name)}</div><div class="i">${chDot(c.channel)}${esc(c.channel)} · ${esc(c.id)}${c.sharedName ? ` · <span data-tip="${c.sharedName} creatives share this name; the ID tells them apart">same name ×${c.sharedName}</span>` : ''}</div></div></div></td>
        <td class="b-r"><span class="status ${on ? 'on' : ''}"><i></i>${on ? 'Active' : esc(c.status.charAt(0) + c.status.slice(1).toLowerCase().replace(/_/g, ' '))}</span></td>
        <td class="b-r"><span data-tip="${esc(c.stageWhy)}">${esc(c.stage)}</span>${f ? ` <span class="tag warn" data-tip="${esc(f.text)}">Fatigue</span>` : ''}${smallSample(v).length && v.spend ? ' <span class="tag" data-tip="Too little data to judge rates">Small</span>' : ''}</td>
        ${cols.map((key) => td(key, v[key], pv[key])).join('')}</tr>`; };
    let body = '';
    if (S.groupBy !== 'none') {
      const kf = { campaign: (c) => c.campaign, channel: (c) => c.channel, stage: (c) => c.stage, format: (c) => c.format }[S.groupBy];
      const gm = new Map(); for (const c of sorted) { const g = kf(c); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
      for (const [g, cs] of [...gm.entries()].sort((a, b) => tot(b[1]).spend - tot(a[1]).spend)) { const gv = tot(cs); const gp = tot(cs, 'compare') || {}; body += `<tr class="grp"><td class="b-r">${esc(g)} · ${cs.length}</td><td class="b-r"></td><td class="b-r"></td>${cols.map((key) => td(key, gv[key], gp[key])).join('')}</tr>${cs.map(row).join('')}`; }
    } else body = pageRows.map(row).join('');
    return `${tabs}${tb}<div class="tw"><table class="t"><thead><tr><th data-sort="name">Name</th><th>Status</th><th>Funnel stage</th>${cols.map(th).join('')}</tr></thead>
      <tbody>${body || `<tr><td colspan="${cols.length + 3}" style="text-align:center;color:var(--ink-2);height:120px">There seems to be nothing here.</td></tr>`}</tbody>
      <tfoot><tr><td class="tt" colspan="3">Totals <span>${list.length} creatives · not merged, each counted once</span></td>${cols.map((key) => `<td class="r">${v$(key, T[key])}${isNA(T[key]) ? '' : `<span class="sub" style="font-weight:600">${dl(key, T[key], TP[key])}</span>`}</td>`).join('')}</tr></tfoot></table></div>`;
  }
  const kf = { campaigns: (c) => c.campaign, channels: (c) => c.channel, stages: (c) => c.stage, markets: (c) => c.market || '—' }[S.level];
  const gm = new Map(); for (const c of list) { const g = kf(c); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
  const gs = [...gm.entries()].map(([g, cs]) => ({ g, cs, v: tot(cs), pv: tot(cs, 'compare') || {} })).sort((a, b) => b.v.spend - a.v.spend);
  return `${tabs}${tb}<div class="tw"><table class="t"><thead><tr><th>${LEVELS.find((l) => l[0] === S.level)[1].replace(/s$/, '')}</th><th class="r">Creatives</th>${S.level === 'campaigns' ? '<th class="r" data-tip="Daily budget set on the campaign">Budget / day</th>' : ''}${cols.map(th).join('')}</tr></thead>
    <tbody>${gs.map((x) => `<tr data-drill="${esc(x.g)}" data-tip="Show this ${S.level.replace(/s$/, '')}'s creatives"><td class="b-r"><div class="nm" style="min-width:260px">${S.level === 'channels' ? chDot(x.g) : S.level === 'campaigns' ? chDot(x.cs[0].channel) : ''}<div class="n">${esc(x.g)}</div></div></td><td class="r">${x.cs.length}</td>${S.level === 'campaigns' ? `<td class="r">${x.cs[0].budget ? fmt(x.cs[0].budget, 'money') : '–'}</td>` : ''}${cols.map((key) => td(key, x.v[key], x.pv[key])).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><td class="tt">Totals <span>${gs.length} rows</span></td><td class="r">${list.length}</td>${S.level === 'campaigns' ? '<td></td>' : ''}${cols.map((key) => `<td class="r">${v$(key, T[key])}</td>`).join('')}</tr></tfoot></table></div>`;
}
function popTw() {
  const models = [...new Set(S.info.twModels.map((m) => m.model))]; const wins = S.info.twModels.filter((m) => m.model === S.model).map((m) => m.window);
  const wl = { '1_day': '1 day', '7_days': '7 days', '14_days': '14 days', '28_days': '28 days', lifetime: 'Lifetime' };
  return `<div class="pop" style="min-width:420px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><div><h5>Triple Whale model</h5>${models.map((m) => `<div class="mi ${S.model === m ? 'on' : ''}" data-model="${esc(m)}">${esc(m)}</div>`).join('')}</div><div><h5>Window</h5>${wins.map((w) => `<div class="mi ${S.window === w ? 'on' : ''}" data-win="${w}">${wl[w] || w}</div>`).join('')}</div></div></div>`;
}
function sv(c, k) { if (k === 'name') return c.name.toLowerCase(); const v = vals(c)[k]; return v == null || isNA(v) ? -Infinity : v; }
function pager(list) {
  if (S.page !== 'creatives' || S.level !== 'creatives' || S.groupBy !== 'none') return '';
  const n = list.length; const a = Math.min(n, S.pageNo * S.rows + 1); const b = Math.min(n, (S.pageNo + 1) * S.rows);
  return `<div class="pager"><span class="sel" data-pop="rows" style="border:0;background:none;padding:0">Show ${S.rows} rows ${I.down}${pop === 'rows' ? `<div class="pop">${[10, 25, 50, 100].map((r) => `<div class="mi ${S.rows === r ? 'on' : ''}" data-rows="${r}">${r} rows</div>`).join('')}</div>` : ''}</span>
    <span><button data-pg="-1" ${S.pageNo === 0 ? 'disabled' : ''}>←</button> Rows ${a}-${b} of ${n} <button data-pg="1" ${b >= n ? 'disabled' : ''}>→</button></span></div>`;
}

// ================================================================ side panel
function bars(rows, { label, value, fmtV = (x) => fmt(x, 'int'), pctOf }) {
  const total = pctOf ?? rows.reduce((s, r) => s + r.v, 0); const max = Math.max(...rows.map((r) => r.v), 0) || 1;
  return `<table class="bl"><thead><tr><th>${label}</th><th class="r" style="padding-right:12px">${value}</th><th></th><th class="r">% of total</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.k)}</td><td class="v">${fmtV(r.v)}</td><td class="barc"><div class="pbar"><span style="width:${(r.v / max) * 100}%"></span></div></td><td class="p">${fmt(total ? r.v / total : 0, 'pct2').replace(/\.?0+%$/, '%')}</td></tr>`).join('')}</tbody></table>`;
}
function openPanel(key) {
  const c = S.info.creatives.find((x) => x.key === key); if (!c) return;
  S.open = key; writeHash();
  const v = vals(c); const pv = S.nums.compare ? vals(c, 'compare') : {}; const r = ratioNow();
  const s = S.weekly?.series?.[key] || []; const wl = s.map((x) => `Week of ${dShort(x.w)}`);
  const fat = fatigueMap().get(key); const p = c.preview || {}; const tw = v._tw; const ga = v._ga; const pp = v._p;
  const mini = (k) => `<div class="mini"><span>${METRIC[k].label}</span><b>${v$(k, v[k])}</b>${isNA(v[k]) ? '' : dl(k, v[k], pv[k])}</div>`;
  $('#panel').innerHTML = `<div class="p-h">${chDot(c.channel)}<b>${esc(c.name)}</b><span class="sandbox" style="margin-left:8px">Sandbox data</span><button class="x" aria-label="Close">✕</button></div>
  <div class="p-b">
    ${fat ? `<div class="callout warn">⚠ <div><b>Fatigue signs.</b> ${esc(fat.text)}.</div></div>` : ''}
    <div class="pc"><h4>Creative<span class="right muted small" style="font-weight:400">${p.video ? `Video${p.youtubeId ? ` · YouTube ${esc(p.youtubeId)}` : ''} · ` : ''}placeholder preview</span></h4>
      <div style="display:grid;grid-template-columns:240px minmax(0,1fr);gap:24px">${thumb(c, true)}
      <dl class="facts"><dt>${c.key.startsWith('pmax') ? 'Asset group ID' : 'Ad ID'}</dt><dd><b>${esc(c.id)}</b></dd>${c.creativeId && c.creativeId !== c.id ? `<dt>Creative ID</dt><dd>${esc(c.creativeId)}</dd>` : ''}
        <dt>Channel</dt><dd>${esc(c.channel)} · ${esc(c.format)}</dd><dt>Campaign</dt><dd>${esc(c.campaign)}</dd>${c.group ? `<dt>${c.platform === 'Meta' ? 'Ad set' : 'Ad group'}</dt><dd>${esc(c.group)}</dd>` : ''}
        <dt>Funnel stage</dt><dd>${esc(c.stage)} <span class="muted">— ${esc(c.stageWhy)}</span></dd>${c.audience ? `<dt>Audience</dt><dd>${esc(c.audience)}</dd>` : ''}<dt>Market</dt><dd>${esc(c.market || '—')}</dd>
        <dt>Featured</dt><dd>${esc(c.product || '—')}</dd><dt>Status</dt><dd>${esc(c.status)}</dd><dt>Ran</dt><dd>${c.firstDay ? `${dRed(c.firstDay)} – ${dRed(c.lastDay)}` : '—'}</dd>
        ${c.copy?.title || c.copy?.body ? `<dt>Copy</dt><dd><b>${esc(c.copy.title || '')}</b> ${esc(c.copy.body || '')}</dd>` : ''}</dl></div></div>
    <div class="pc"><h4>Performance <span class="muted small" style="font-weight:400">${esc(range(S.start, S.end))} vs ${esc(cmpName())}</span></h4>
      <div class="minis">${mini('spend')}${mini('ctr')}${mini('atc')}${mini('twRoas')}</div>
      <div class="cols2" style="margin-top:18px">
        <div><div class="muted small">Weekly spend · dark = selected period</div>${sparkBars(s.map((x) => x.spend), { fmt: (x) => fmt(x, 'money'), labels: wl, hi: s.map((x) => x.w >= S.start && x.w <= S.end) })}</div>
        <div><div class="muted small">Weekly CTR</div>${sparkLine(s.map((x) => (x.impressions ? x.clicks / x.impressions : null)), { fmt: (x) => fmt(x, 'pct2'), labels: wl })}</div>
        <div><div class="muted small">Weekly frequency</div>${c.platform === 'Meta' ? sparkLine(s.map((x) => x.frequency), { fmt: (x) => fmt(x, 'dec2'), labels: wl }) : '<div class="muted small" style="margin-top:12px">Google doesn’t report frequency per ad</div>'}</div>
        <div><div class="muted small">Weekly Triple Whale revenue</div>${sparkBars(s.map((x) => x.twRevenue), { fmt: (x) => fmt(x, 'money'), labels: wl, hi: s.map((x) => x.w >= S.start && x.w <= S.end) })}</div>
      </div></div>
    <div class="cols2 pcs">
      <div class="pc" style="margin:0"><h4>All metrics</h4><table class="kv"><thead><tr><th>Metric</th><th>This period</th><th>${S.nums.compare ? `Comparison${r !== 1 ? '*' : ''}` : ''}</th><th></th></tr></thead><tbody>
        ${['spend', 'impressions', 'reach', 'frequency', 'cpm', 'clicks', 'ctr', 'cpc', 'lpv', 'videoViews', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'cpa', 'twRoas', 'bookings', 'enquiries'].map((k) => `<tr><td data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</td><td><b>${v$(k, v[k])}</b></td><td class="muted">${S.nums.compare ? (isNA(pv[k]) ? '–' : fmtM(k, METRIC[k].kind === 'sum' && pv[k] != null ? pv[k] * r : pv[k])) : ''}</td><td>${isNA(v[k]) ? '' : dl(k, v[k], pv[k])}</td></tr>`).join('')}</tbody></table>
        ${r !== 1 ? '<p class="muted small" style="margin:8px 0 0">* scaled to the same number of days</p>' : ''}</div>
      <div><div class="pc" style="margin:0"><h4>Same creative, three sources</h4><table class="kv"><thead><tr><th></th><th>${c.platform === 'Meta' ? 'Meta' : 'Google Ads'}</th><th>Triple Whale</th><th>GA4</th></tr></thead><tbody>
        <tr><td>Spend</td><td>${fmt(pp.spend || 0, 'money')}</td><td>${c.inTripleWhale ? fmt(tw.spend || 0, 'money') : '–'}</td><td>–</td></tr>
        <tr><td>Sessions</td><td>${c.platform === 'Meta' ? `${fmt(pp.lpv || 0, 'int')} LPV` : '–'}</td><td>${c.inTripleWhale ? fmt(tw.sessions || 0, 'int') : '–'}</td><td>${c.inGa4 ? fmt(ga.sessions || 0, 'int') : '<span class="na" data-tip="No GA4 sessions could be tied to this ad">–</span>'}</td></tr>
        <tr><td>Add to carts</td><td>${fmt(pp.atc || 0, 'int')}</td><td>${c.inTripleWhale ? fmt(tw.atc || 0, 'int') : '–'}</td><td>${c.inGa4 ? fmt(ga.atc || 0, 'int') : '–'}</td></tr>
        <tr><td>Purchases</td><td>${c.platform === 'Meta' ? '<span class="na" data-tip="Meta sends no purchase events">–</span>' : fmt(pp.purchases || 0, 'dec1')}</td><td>${c.inTripleWhale ? fmt(tw.orders || 0, 'dec1') : '–'}</td><td>${c.inGa4 ? fmt(ga.purchases || 0, 'dec1') : '–'}</td></tr>
        <tr><td>Revenue</td><td>${c.platform === 'Meta' ? '<span class="na">–</span>' : fmt(pp.revenue || 0, 'money')}</td><td>${c.inTripleWhale ? fmt(tw.revenue || 0, 'money') : '–'}</td><td>${c.inGa4 ? fmt(ga.revenue || 0, 'money') : '–'}</td></tr></tbody></table>
        <p class="muted small" style="margin:10px 0 0">Triple Whale: ${esc(S.model)}, ${esc(S.window.replace('_', ' '))}.</p></div>
        <div id="pbd"></div></div>
    </div>
  </div><div class="p-f"><button class="btn sm" data-close>Close</button></div>`;
  $('#panel').classList.add('open'); $('#scrim').classList.add('on');
  document.querySelectorAll('tr.sel').forEach((x) => x.classList.remove('sel')); document.querySelectorAll(`tr[data-open="${CSS.escape(key)}"]`).forEach((x) => x.classList.add('sel'));
  if (c.platform === 'Meta') loadBreakdowns().then((bd) => {
    if (S.open !== key) return;
    const NICE = (x) => String(x || '').replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    const pl = (bd.metaPlacements || []).filter((x) => x.key === key).sort((a, b) => b.spend - a.spend).slice(0, 8).map((x) => ({ k: `${NICE(x.platform)} · ${NICE(x.position)}`, v: x.spend }));
    const co = (bd.metaCountries || []).filter((x) => x.key === key).sort((a, b) => b.spend - a.spend).slice(0, 6).map((x) => ({ k: x.country, v: x.spend }));
    $('#pbd').innerHTML = `${pl.length ? `<div class="pc pcs"><h4>Placement</h4>${bars(pl, { label: 'Placement', value: 'Spend', fmtV: (x) => fmt(x, 'money') })}</div>` : ''}${co.length ? `<div class="pc pcs"><h4>Country</h4>${bars(co, { label: 'Country', value: 'Spend', fmtV: (x) => fmt(x, 'money') })}</div>` : ''}`;
  }).catch(() => {});
}
function closePanel() { S.open = null; writeHash(); $('#panel').classList.remove('open'); $('#scrim').classList.remove('on'); document.querySelectorAll('tr.sel').forEach((x) => x.classList.remove('sel')); }
$('#scrim').onclick = closePanel;
$('#panel').addEventListener('click', (e) => { if (e.target.closest('.x,[data-close]')) closePanel(); });

// ================================================================ other views
function steps(list, which) {
  const t = tot(list, which); if (!t) return null; const g = (k) => (isNA(t[k]) ? null : t[k]);
  return [{ k: 'impressions', l: 'Impressions', v: t.impressions }, { k: 'clicks', l: 'Clicks', v: t.clicks }, { k: 'sessions', l: 'Sessions', v: g('sessions'), na: isNA(t.sessions) ? t.sessions.na : null }, { k: 'atc', l: 'Add to carts', v: g('atc'), na: isNA(t.atc) ? t.atc.na : null }, { k: 'checkouts', l: 'Checkouts', v: g('checkouts'), na: isNA(t.checkouts) ? t.checkouts.na : null }, { k: 'purchases', l: 'Purchases', v: g('purchases'), na: isNA(t.purchases) ? t.purchases.na : null }];
}
const RATE = ['Click-through', 'Click → session', 'Session → add to cart', 'Add to cart → checkout', 'Checkout → purchase'];
function renderFunnel() {
  const list = filtered(); const cur = steps(list, 'current'); const prev = S.nums.compare ? steps(list, 'compare') : null;
  const rate = (st, i) => (st && i && st[i].v != null && st[i - 1].v ? st[i].v / st[i - 1].v : null);
  let worst = -1; for (let i = 2; i < cur.length; i++) if (rate(cur, i) != null && (worst < 0 || rate(cur, i) < rate(cur, worst))) worst = i;
  const maxL = Math.log10(Math.max(cur[0].v, 10));
  const matrix = (title, kf) => {
    const groups = [...new Set(list.map(kf))].map((g) => { const cs = list.filter((c) => kf(c) === g); return { g, st: steps(cs, 'current'), spend: tot(cs).spend }; }).sort((a, b) => b.spend - a.spend);
    const meds = RATE.map((_, i) => median(groups.map((x) => rate(x.st, i + 1))));
    return `<section class="card gap"><div class="card-t"><h3>${title}</h3><span class="muted small">step conversion rates · highlighted = well below the other rows</span></div><div class="tw" style="margin-top:10px"><table class="t heat"><thead><tr><th>${title.replace('By ', '').replace(/^./, (x) => x.toUpperCase())}</th><th class="r">Spend</th>${RATE.map((n) => `<th class="r">${n}</th>`).join('')}</tr></thead><tbody>
      ${groups.map((x) => `<tr style="cursor:default"><td class="b-r">${title === 'By channel' ? chDot(x.g) + ' ' : ''}${esc(x.g)}</td><td class="r">${fmtM('spend', x.spend)}</td>${RATE.map((_, i) => { const r = rate(x.st, i + 1); if (r == null) return `<td class="r"><span class="na" data-tip="${esc(x.st[i].v === 0 ? `No ${x.st[i].l.toLowerCase()} to start from` : x.st[i + 1].na || x.st[i].na || 'No data')}">–</span></td>`; const low = meds[i] && r < meds[i] * 0.6 && groups.length > 2; return `<td class="r ${low ? 'low' : ''}">${fmt(r, 'pct2')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  };
  $('#app').innerHTML = `${header()}${fbar()}
    <section class="card"><div class="card-t"><h3>From impression to purchase</h3><span class="muted small">${list.length} creatives · site steps from ${SOURCES[S.source].label}</span></div>
      <div style="padding:6px 20px 16px"><table class="bl fl"><thead><tr><th>Step</th><th class="r" style="padding-right:12px">Count</th><th>Volume (log scale)</th><th class="r">Continue to next step</th></tr></thead><tbody>
      ${cur.map((s, i) => { const r = rate(cur, i); const pr = rate(prev, i); const ch = r != null && pr ? (r - pr) / pr : null; return `<tr class="${i === worst ? 'worst' : ''}"><td class="lbl">${s.l}${i === worst ? ' <span class="tag bad">Biggest drop</span>' : ''}</td><td class="v">${s.v == null ? `<span class="na" data-tip="${esc(s.na || '')}">–</span>` : fmtM(s.k, s.v)}</td><td class="barc"><div class="pbar"><span style="width:${s.v > 0 ? Math.max(2, (Math.log10(s.v) / maxL) * 100) : 0}%"></span></div></td><td class="rate">${i === 0 ? '—' : r == null ? '–' : `<b>${fmt(r, 'pct2')}</b>${ch != null && Number.isFinite(ch) ? ` <span class="dl ${ch > 0.005 ? 'good' : ch < -0.005 ? 'bad' : 'flat'}">${ch > 0 ? '↑' : '↓'}${fmtPct(ch).replace(/^[+−±]/, '')}</span>` : ''}`}</td></tr>`; }).join('')}
      </tbody></table><p class="muted small">Purchases are rare in this sandbox data, so the last step rests on very few orders. Change the site source in the Dashboard table bar.</p></div></section>
    ${matrix('By channel', (c) => c.channel)}${matrix('By funnel stage', (c) => c.stage)}${matrix('By format', (c) => c.format)}`;
  bind();
}

function renderAttribution() {
  const list = filtered(); const rows = S.nums.current.rows; const rep = S.info.sources;
  const xs = list.map((c) => { const r = rows[c.key] || {}; return { c, spend: r.p?.spend || 0, twSpend: r.tw?.spend || 0, pP: r.p?.purchases || 0, pR: r.p?.revenue || 0, tw: r.tw || {}, ga: r.ga || {} }; });
  const plat = (p) => { const ys = xs.filter((x) => x.c.platform === p); const s = (f) => ys.reduce((a, x) => a + f(x), 0); return { p, spend: s((x) => x.spend), twSpend: s((x) => x.twSpend), pP: s((x) => x.pP), pR: s((x) => x.pR), twO: s((x) => x.tw.orders || 0), twR: s((x) => x.tw.revenue || 0), gaP: s((x) => x.ga.purchases || 0), rep: (p === 'Meta' ? rep.meta : rep.google).reports.includes('purchases') }; };
  const card = (x) => `<div class="pc"><h4>${x.p}<span class="right">${Math.abs(x.twSpend - x.spend) < Math.max(1, x.spend * 0.001) ? '<span class="tag good">Spend matches Triple Whale</span>' : `<span class="tag bad">Spend differs ${fmtPct((x.twSpend - x.spend) / (x.spend || 1))}</span>`}</span></h4><table class="kv"><thead><tr><th></th><th>${x.p === 'Meta' ? 'Meta reports' : 'Google Ads reports'}</th><th>Triple Whale</th><th>GA4 (matched)</th></tr></thead><tbody>
    <tr><td>Spend</td><td>${fmt(x.spend, 'money')}</td><td>${fmt(x.twSpend, 'money')}</td><td>–</td></tr>
    <tr><td>Purchases</td><td>${x.rep ? fmt(x.pP, 'dec1') : '<span class="na" data-tip="No purchase events are sent">not tracked</span>'}</td><td><b>${fmt(x.twO, 'dec1')}</b></td><td>${fmt(x.gaP, 'dec1')}</td></tr>
    <tr><td>Revenue</td><td>${x.rep ? `${fmt(x.pR, 'money')}${x.pP && x.pR / x.pP < 5 ? ' <span class="tag warn" data-tip="Pennies per order — purchase value tracking looks broken">looks wrong</span>' : ''}` : '<span class="na">not tracked</span>'}</td><td><b>${fmt(x.twR, 'money')}</b></td><td>–</td></tr>
    <tr><td>ROAS</td><td>${x.rep ? fmt(x.spend ? x.pR / x.spend : null, 'roas') : '–'}</td><td><b>${fmt(x.spend ? x.twR / x.spend : null, 'roas')}</b></td><td>–</td></tr></tbody></table></div>`;
  const per = xs.filter((x) => x.spend > 0).sort((a, b) => (b.tw.revenue || 0) - (a.tw.revenue || 0) || b.spend - a.spend);
  $('#app').innerHTML = `${header()}${fbar()}
    <div class="cols2">${card(plat('Meta'))}${card(plat('Google'))}</div>
    <div class="pc pcs"><h4>How to read this</h4><ul class="plain"><li>Triple Whale: <b>${esc(S.model)}</b>, <b>${esc(S.window.replace('_', ' '))}</b> window — change it in the Dashboard table bar ("Attribution").</li><li>Meta: account default attribution setting. ${rep.meta.reports.includes('purchases') ? '' : '<b>Meta sends no purchase events</b>, so Triple Whale is the only sales source for Meta ads.'}</li><li>Google Ads: "all conversions" per action; purchase actions: ${(rep.google.conversionActions || []).filter((a) => a.category === 'PURCHASE').map((a) => `"${esc(a.name)}"`).join(', ')}.</li><li>Models count different things, so gaps are expected; a big gap is a reason to look closer, not proof of cause.</li></ul></div>
    <section class="card gap"><div class="card-t"><h3>Per creative</h3><span class="muted small">sorted by Triple Whale revenue</span></div><div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Name</th><th class="r">Spend</th><th class="r">Platform purchases</th><th class="r">Platform revenue</th><th class="r">TW orders</th><th class="r">TW revenue</th><th class="r">TW ROAS</th><th class="r">GA4 purchases</th><th>Note</th></tr></thead><tbody>
    ${per.map((x) => { const pr = x.c.platform === 'Meta' ? rep.meta.reports.includes('purchases') : rep.google.reports.includes('purchases'); const n = []; if (!x.c.inTripleWhale) n.push(['Not in Triple Whale', '']); if (pr && x.pP && x.pR / x.pP < 5) n.push(['Platform value looks wrong', 'warn']); if ((x.tw.orders || 0) > 0 && (x.tw.orders || 0) < 5) n.push(['Small sample', '']);
      return `<tr data-open="${esc(x.c.key)}"><td class="b-r"><div class="nm">${thumb(x.c)}<div><div class="n">${esc(x.c.name)}</div><div class="i">${chDot(x.c.channel)}${esc(x.c.channel)} · ${esc(x.c.id)}</div></div></div></td><td class="r">${fmt(x.spend, 'money')}</td><td class="r">${pr ? fmt(x.pP, 'dec1') : '<span class="na">–</span>'}</td><td class="r">${pr ? fmt(x.pR, 'money') : '<span class="na">–</span>'}</td><td class="r">${fmt(x.tw.orders || 0, 'dec1')}</td><td class="r">${fmt(x.tw.revenue || 0, 'money')}</td><td class="r">${fmt(x.spend ? (x.tw.revenue || 0) / x.spend : null, 'roas')}</td><td class="r">${x.c.inGa4 ? fmt(x.ga.purchases || 0, 'dec1') : '<span class="na">–</span>'}</td><td>${n.map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  bind();
}

function groupTbl(list, kf, label) {
  const cols = ['spend', 'impressions', 'ctr', 'cpc', 'sessions', 'atc', 'purchases', 'revenue', 'twRoas', 'bookings', 'enquiries'];
  const gm = new Map(); for (const c of list) { const g = kf(c) || '—'; if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
  const gs = [...gm.entries()].map(([g, cs]) => ({ g, cs, v: tot(cs), pv: tot(cs, 'compare') || {} })).sort((a, b) => b.v.spend - a.v.spend);
  return `<div class="tw"><table class="t"><thead><tr><th>${label}</th><th class="r">Creatives</th>${cols.map((k) => `<th class="r" data-tip="${esc(METRIC[k].def)}">${METRIC[k].label}</th>`).join('')}</tr></thead><tbody>${gs.map((x) => `<tr style="cursor:default"><td class="b-r" style="max-width:340px;overflow:hidden;text-overflow:ellipsis">${esc(x.g)}</td><td class="r">${x.cs.length}</td>${cols.map((k) => `<td class="r">${v$(k, x.v[k])}${isNA(x.v[k]) ? '' : `<span class="sub">${dl(k, x.v[k], x.pv[k])}</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderReport() {
  const i = S.info; const list = filtered(); const { cur, cmp } = resolve(); const r = ratioNow(); const fat = fatigueMap();
  const t = tot(list); const pt = tot(list, 'compare');
  const items = list.map((c) => ({ c, v: vals(c), pv: S.nums.compare ? vals(c, 'compare') : null }));
  const med = {}; for (const st of i.stages) { const vs = items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100).map((x) => x.v); med[st] = { cpm: median(vs.map((v) => v.cpm)), ctr: median(vs.map((v) => v.ctr)), twRoas: median(vs.map((v) => (isNA(v.twRoas) ? null : v.twRoas))), spendPerCreative: median(vs.map((v) => v.spend)) }; }
  const link = (c) => `<a data-open="${esc(c.key)}">${esc(c.name)}</a>`;
  const bw = i.stages.map((st) => { const kpi = STAGE_KPI[st]; let key = kpi.key; let pool = items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100); if (key === 'twRoas' && !pool.some((x) => !isNA(x.v.twRoas) && x.v.twRoas > 0)) key = 'ctr'; pool = pool.filter((x) => x.v[key] != null && !isNA(x.v[key])).sort((a, b) => (kpi.better === 'down' && key === kpi.key ? a.v[key] - b.v[key] : b.v[key] - a.v[key])); return { st, key, best: pool[0], worst: pool.length > 1 ? pool[pool.length - 1] : null, n: pool.length }; });
  const fs = steps(list, 'current'); const fp = S.nums.compare ? steps(list, 'compare') : null; const rate = (st, j) => (st && j && st[j].v != null && st[j - 1].v ? st[j].v / st[j - 1].v : null);
  let worst = -1; for (let j = 2; j < fs.length; j++) if (rate(fs, j) != null && (worst < 0 || rate(fs, j) < rate(fs, worst))) worst = j;
  const sugg = items.filter((x) => x.v.spend > 0).map((x) => ({ ...x, s: suggest(x.c, x.v, x.pv, fat.get(x.c.key), med, i) }));
  const order = ['Scale', 'Refresh', 'Review / pause', 'Test new version', 'Wait', 'Keep'];
  const fatList = items.filter((x) => fat.has(x.c.key));
  const pc = (k) => (pt && !isNA(t[k]) && !isNA(pt[k]) ? ` (${fmtPct(change(k, t[k], pt[k], r)?.pct)})` : '');
  const sum = [
    ['£', `Spend <b>${fmtM('spend', t.spend)}</b>${pc('spend')} on ${list.length} creatives; CTR <b>${fmtM('ctr', t.ctr)}</b>${pc('ctr')}; ${fmtM('atc', isNA(t.atc) ? 0 : t.atc)} add to carts${pc('atc')}.`],
    ['TW', `Triple Whale credits <b>${fmtM('purchases', isNA(t.purchases) ? 0 : t.purchases)} orders</b> and <b>${fmtM('revenue', isNA(t.revenue) ? 0 : t.revenue)}</b> (TW ROAS ${isNA(t.twRoas) ? '–' : fmtM('twRoas', t.twRoas)}). Most creatives have no purchases in this data, so add to carts and leads carry more weight.`],
    ...bw.filter((b) => b.best).map((b) => ['↑', `<b>${b.st}</b> — judged on ${METRIC[b.key].label}${b.key !== STAGE_KPI[b.st].key ? ' (no TW revenue in this stage)' : ''}, ${b.n} creatives with enough data. Strongest ${link(b.best.c)} at ${fmtM(b.key, b.best.v[b.key])}.${b.worst ? ` Weakest ${link(b.worst.c)} at ${fmtM(b.key, b.worst.v[b.key])}.` : ''}`]),
    worst > 0 ? ['↓', `Biggest drop-off: <b>${fs[worst - 1].l} → ${fs[worst].l}</b>, ${fmt(rate(fs, worst), 'pct2')} continue${fp && rate(fp, worst) ? ` (comparison ${fmt(rate(fp, worst), 'pct2')})` : ''}.`] : null,
    fatList.length ? ['!', `<b>${fatList.length} creatives show fatigue</b>: ${fatList.slice(0, 3).map((x) => link(x.c)).join(', ')}${fatList.length > 3 ? '…' : ''}.`] : null,
  ].filter(Boolean);
  $('#app').innerHTML = `${header()}${fbar()}
    <div class="pc"><dl class="facts" style="grid-template-columns:140px 1fr"><dt>Period</dt><dd><b>${dLong(cur.start)} – ${dLong(cur.end)}</b></dd>${cmp ? `<dt>Compared with</dt><dd>${dLong(cmp.start)} – ${dLong(cmp.end)}${r !== 1 ? ' (totals per week)' : ''}</dd>` : ''}<dt>Time zone</dt><dd>${esc(i.timezone)} (account reporting time zone)</dd><dt>Attribution</dt><dd>Triple Whale ${esc(S.model)}, ${esc(S.window.replace('_', ' '))}; site numbers from ${SOURCES[S.source].label}</dd><dt>Data</dt><dd><span class="sandbox">Sandbox data</span> synthetic — not real Fabergé results</dd></dl></div>
    <div class="pc pcs"><h4>Summary<span class="right muted small" style="font-weight:400">written by fixed rules, not AI</span></h4><ul class="sum">${sum.map(([ic, x]) => `<li><span class="ic">${ic}</span><span>${x}</span></li>`).join('')}</ul></div>
    <section class="card gap"><div class="card-t"><h3>By platform and channel</h3></div><div style="margin-top:10px">${groupTbl(list, (c) => c.channel, 'Channel')}</div></section>
    <section class="card gap"><div class="card-t"><h3>By funnel stage</h3><span class="muted small">compare creatives only within a stage</span></div><div style="margin-top:10px">${groupTbl(list, (c) => c.stage, 'Stage')}</div></section>
    <section class="card gap"><div class="card-t"><h3>By market</h3></div><div style="margin-top:10px">${groupTbl(list, (c) => c.market, 'Market')}</div></section>
    <section class="card gap"><div class="card-t"><h3>By campaign</h3></div><div style="margin-top:10px">${groupTbl(list, (c) => c.campaign, 'Campaign')}</div></section>
    <section class="card gap"><div class="card-t"><h3>Suggested next steps</h3><span class="muted small">≥100 clicks and ≥£100 spend to judge · ≥5 orders for ROAS</span></div><div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Step</th><th>Creative</th><th>Why</th></tr></thead><tbody>
      ${sugg.filter((x) => !['Keep', 'Not running'].includes(x.s.action)).sort((a, b) => order.indexOf(a.s.action) - order.indexOf(b.s.action) || b.v.spend - a.v.spend).map((x) => `<tr data-open="${esc(x.c.key)}"><td class="b-r"><span class="tag ${{ Scale: 'good', Refresh: 'warn', 'Review / pause': 'bad', 'Test new version': 'vio' }[x.s.action] || ''}">${x.s.action}</span></td><td class="b-r"><div class="nm">${thumb(x.c)}<div><div class="n">${esc(x.c.name)}</div><div class="i">${esc(x.c.channel)} · ${esc(x.c.stage)} · ${fmtM('spend', x.v.spend)}</div></div></div></td><td style="white-space:normal;min-width:360px">${esc(x.s.why)}</td></tr>`).join('')}</tbody></table></div></section>
    <div class="pc pcs"><h4>Limitations</h4><ul class="plain"><li>Reach and frequency exist for Meta only and can't be added across ads.</li><li>${i.sources.meta.reports.includes('purchases') ? '' : 'Meta sends no purchases. '}Google's purchase value is pennies per order, so Google platform revenue isn't reliable.</li><li>Performance Max is reported per asset group; Google gives location per campaign.</li><li>GA4 links Meta sessions by UTM ad name; untagged or shared-name sessions are left unmatched, not guessed.</li><li>Budgets differ a lot between campaigns — compare creatives inside the same campaign or stage.</li></ul></div>`;
  bind();
}

function renderData() {
  const i = S.info; const g = i.sources.ga4.match || {};
  const Y = '<span class="tag good">Yes</span>'; const N = (w) => `<span class="tag" ${w ? `data-tip="${esc(w)}"` : ''}>No</span>`; const rep = (s, k) => i.sources[s].reports.includes(k);
  const m = [['Spend, impressions, clicks, CTR, CPC, CPM', Y, Y, Y, N()], ['Reach, frequency', Y, N('Not reported per ad'), N(), N()], ['Landing page views', Y, N(), N(), N()], ['Sessions', N(), N(), Y, '<span class="tag good">When the ad is tagged</span>'], ['Add to carts', rep('meta', 'atc') ? Y : N(), rep('google', 'atc') ? Y : N(), Y, Y], ['Checkouts', rep('meta', 'checkouts') ? Y : N(), rep('google', 'checkouts') ? Y : N(), Y, Y], ['Purchases, revenue', rep('meta', 'purchases') ? Y : N('No purchase events sent'), rep('google', 'purchases') ? '<span class="tag warn">Yes, value unreliable</span>' : N(), Y, Y], ['Appointments, enquiries', rep('meta', 'bookings') ? Y : N(), rep('google', 'enquiries') ? Y : N(), Y, N()]];
  $('#app').innerHTML = `${header()}
    <div class="cols2"><div class="pc"><h4>Sources</h4><table class="kv"><tbody>${Object.values(i.sources).map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.account || '')}</td></tr>`).join('')}</tbody></table></div>
    <div class="pc" style="margin:0"><h4>Freshness</h4><table class="kv"><tbody><tr><td>Data available</td><td>${range(i.dataStart, i.dataThrough)}</td></tr><tr><td>Complete weeks</td><td>${i.weeks.length} (Mon–Sun)</td></tr><tr><td>Time zone</td><td>${esc(i.timezone)}</td></tr><tr><td>Last read</td><td>${new Date(i.builtAt).toLocaleString('en-GB')}</td></tr><tr><td>Re-read</td><td>every ${i.refreshMinutes} minutes</td></tr></tbody></table><p class="muted small">"Data through" is the day before the account's today. No dates, ads or campaigns are written into the code, so a new week appears on its own.</p></div></div>
    <section class="card gap"><div class="card-t"><h3>What each source can tell us</h3></div><div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th>Metric</th><th>Meta</th><th>Google Ads</th><th>Triple Whale</th><th>GA4</th></tr></thead><tbody>${m.map((row) => `<tr style="cursor:default">${row.map((c, j) => `<td class="${j ? '' : 'b-r'}">${j ? c : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    <div class="cols2 pcs"><div class="pc" style="margin:0"><h4>How sources are joined</h4><ul class="plain"><li>Meta: one row per ad ID; Triple Whale joins on the same ID.</li><li>Google Search, Shopping, YouTube, Demand Gen: one row per ad ID; Triple Whale and GA4 join on it.</li><li>Performance Max: one row per asset group (ID); GA4 on campaign + asset group name.</li><li>GA4 for Meta: UTM ad content = ad name, told apart by UTM campaign. Matched ${fmt(g.metaMatched || 0, 'int')} sessions; untagged ${fmt(g.metaUntagged || 0, 'int')}; ambiguous ${fmt(g.metaAmbiguous || 0, 'int')}.</li></ul></div>
    <div class="pc" style="margin:0"><h4>Funnel stage rules</h4><ul class="plain"><li>A stage written in the campaign name wins.</li><li>Else Meta objective: Awareness → Awareness; Traffic/Engagement → Consideration; Sales/Leads → Conversion.</li><li>Google: Search, Shopping, PMax → Conversion; Video and Demand Gen by bidding.</li><li>TOF/BOF in names is kept as the audience, not the stage.</li></ul></div></div>
    <div class="pc pcs"><h4>Definitions</h4><table class="kv"><tbody>${METRICS.map((x) => `<tr><td style="width:200px;color:var(--ink)"><b>${x.label}</b></td><td style="text-align:left;white-space:normal">${esc(x.def)}</td></tr>`).join('')}</tbody></table></div>
    <div class="pc pcs"><h4>API calls on the last refresh</h4><table class="kv"><tbody>${Object.entries(i.status).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${x.ok ? `<span class="tag good">OK</span> ${x.ms} ms` : `<span class="tag bad">${esc(x.error)}</span>`}</td></tr>`).join('')}</tbody></table></div>`;
  bind();
}

// ================================================================ events
function bind() {
  const q = $('#q');
  if (q) { let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value; S.pageNo = 0; writeHash(); const pos = q.selectionStart; render(); const n = $('#q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); }; }
  const f = document.querySelector('.pop [data-find]');
  if (f) { f.focus(); f.oninput = () => { const v = f.value.toLowerCase(); document.querySelectorAll('.pop label.mi').forEach((el) => { el.style.display = el.dataset.label.includes(v) ? '' : 'none'; }); }; }
}
document.addEventListener('click', async (e) => {
  const t = e.target;
  const inPop = t.closest('.pop');
  const d = (sel) => t.closest(sel);
  // inside popovers
  if (inPop) {
    let x;
    if ((x = d('[data-cal]'))) { calMonth = new Date(Date.UTC(calMonth.getUTCFullYear(), calMonth.getUTCMonth() + Number(x.dataset.cal), 1)); render(); return; }
    if ((x = d('[data-day]'))) { const s = x.dataset.day; if (!pick || pick.b) pick = { a: s, b: null }; else pick = s < pick.a ? { a: s, b: pick.a } : { a: pick.a, b: s }; render(); return; }
    if ((x = d('[data-dp]'))) { if (x.dataset.dp === 'update' && pick?.b) { S.period = 'custom'; S.start = pick.a; S.end = pick.b; pick = null; pop = null; calMonth = null; reload(); return; } pick = null; pop = null; calMonth = null; render(); return; }
    if ((x = d('[data-period]'))) { S.period = x.dataset.period; pick = null; pop = null; calMonth = null; reload(); return; }
    if ((x = d('[data-week]'))) return;
    if ((x = d('[data-k]'))) { S.metric = x.dataset.k; pop = null; writeHash(); render(); return; }
    if ((x = d('[data-cmp]'))) { S.cmp = x.dataset.cmp; pop = null; reload(); return; }
    if ((x = d('[data-go]'))) { pop = null; go(x.dataset.go); return; }
    if ((x = d('[data-adddim]'))) { pop = `dim:${x.dataset.adddim}`; render(); return; }
    if ((x = d('[data-status]'))) { S.status = x.dataset.status; pop = null; S.pageNo = 0; writeHash(); render(); return; }
    if ((x = d('[data-src]'))) { S.source = x.dataset.src; pop = null; writeHash(); render(); return; }
    if ((x = d('[data-model]'))) { S.model = x.dataset.model; const w = S.info.twModels.filter((m) => m.model === S.model).map((m) => m.window); if (!w.includes(S.window)) S.window = w.includes('lifetime') ? 'lifetime' : w[0]; pop = null; weeklyKey = ''; reload(); return; }
    if ((x = d('[data-win]'))) { S.window = x.dataset.win; pop = null; weeklyKey = ''; reload(); return; }
    if ((x = d('[data-group]'))) { S.groupBy = x.dataset.group; pop = null; render(); return; }
    if ((x = d('[data-cols]'))) { S.cols = x.dataset.cols; pop = null; render(); return; }
    if ((x = d('[data-rows]'))) { S.rows = Number(x.dataset.rows); S.pageNo = 0; pop = null; render(); return; }
    if ((x = d('[data-export]'))) { pop = null; render(); if (x.dataset.export === 'csv') csv(filtered()); else { go('report'); setTimeout(() => window.print(), 400); } return; }
    if (t.matches('input[type=checkbox][data-dim]')) { const set = S[t.dataset.dim]; t.checked ? set.add(t.value) : set.delete(t.value); S.pageNo = 0; writeHash(); render(); return; }
    return;
  }
  let x;
  if ((x = d('[data-clear]'))) { const k = x.dataset.clear; if (k === 'status') S.status = 'delivered'; else if (k === 'q') { S.q = ''; $('#q').value = ''; } else S[k].clear(); pop = null; writeHash(); render(); return; }
  if ((x = d('[data-pop]'))) { const id = x.dataset.pop; pop = pop === id ? null : id; if (id === 'date') { pick = null; calMonth = null; } render(); return; }
  if ((x = d('[data-go]'))) { pop = null; go(x.dataset.go); return; }
  if ((x = d('[data-level]'))) { S.level = x.dataset.level; S.pageNo = 0; if (!['creatives'].includes(S.level) && S.sort.key === 'name') S.sort = { key: 'spend', dir: -1 }; writeHash(); render(); return; }
  if ((x = d('[data-att]'))) { S.attTab = x.dataset.att; render(); return; }
  if ((x = d('[data-mov]'))) { S.movTab = x.dataset.mov; render(); return; }
  if ((x = d('[data-toggle]'))) { S.showChange = !S.showChange; render(); return; }
  if ((x = d('[data-refresh]'))) { x.style.opacity = .4; await api('/api/refresh', { method: 'POST' }); S.info = await api('/api/info'); weeklyKey = ''; renderShell(); reload(); return; }
  if ((x = d('[data-sort]'))) { const k = x.dataset.sort; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (k === 'name' ? 1 : -1) }; render(); return; }
  if ((x = d('[data-pg]'))) { S.pageNo += Number(x.dataset.pg); render(); return; }
  if ((x = d('[data-k]'))) { S.metric = x.dataset.k; writeHash(); render(); return; }
  if ((x = d('[data-drill]'))) { const g = x.dataset.drill; const dimMap = { campaigns: 'campaigns', channels: 'channels', stages: 'stages', markets: 'markets' }; const dim = dimMap[S.level]; if (dim === 'campaigns') { const cs = S.info.creatives.find((c) => c.campaign === g); if (cs) S.campaigns = new Set([cs.campaignId]); } else S[dim] = new Set([g]); S.level = 'creatives'; if (S.page !== 'creatives') S.page = 'creatives'; writeHash(); renderShell(); render(); return; }
  if ((x = d('[data-open]'))) { e.preventDefault(); openPanel(x.dataset.open); return; }
  if (pop) { pop = null; render(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pop) { pop = null; render(); } else closePanel(); } });
function csv(list) {
  const { cur, cmp } = resolve(); const cols = COLSETS.all;
  const head = ['label', 'platform', 'channel', 'id', 'name', 'creative_id', 'campaign_id', 'campaign', 'group', 'format', 'funnel_stage', 'market', 'product', 'status', 'period_start', 'period_end', 'site_source', 'tw_model', 'tw_window', ...cols, ...(cmp ? cols.map((k) => `cmp_${k}`) : [])];
  const q = (v) => (v == null ? '' : isNA(v) ? 'n/a' : typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : `"${String(v).replace(/"/g, '""')}"`);
  const lines = [head.join(',')];
  for (const c of list) { const v = vals(c); const pv = cmp ? vals(c, 'compare') : null; lines.push(['Sandbox data', c.platform, c.channel, c.id, c.name, c.creativeId, c.campaignId, c.campaign, c.group, c.format, c.stage, c.market, c.product, c.status, cur.start, cur.end, S.source, S.model, S.window, ...cols.map((k) => v[k]), ...(pv ? cols.map((k) => pv[k]) : [])].map(q).join(',')); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `faberge-creatives_${cur.start}_${cur.end}_SANDBOX.csv`; a.click();
}
const tip = $('#tip');
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest('[data-tip]');
  if (!t || !t.dataset.tip || e.target.closest('.pop')) { tip.classList.remove('on'); return; }
  tip.textContent = t.dataset.tip; tip.classList.add('on');
  const r = t.getBoundingClientRect(); const w = Math.min(300, tip.offsetWidth);
  tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; tip.style.top = `${r.bottom + 8 + window.scrollY}px`;
});

// ================================================================ boot
function render() {
  if (!S.nums) return;
  const y = window.scrollY;
  ({ dashboard: renderDashboard, creatives: renderCreatives, funnel: renderFunnel, attribution: renderAttribution, report: renderReport, data: renderData }[S.page] || renderDashboard)();
  window.scrollTo(0, y);
}
async function boot() {
  readHash();
  try { S.info = await api('/api/info'); } catch (e) { $('#app').innerHTML = `<div class="error">Could not reach the data: ${esc(e.message)}</div>`; return; }
  setCurrency(S.info.currency);
  if (!S.model || !S.info.twModels.some((m) => m.model === S.model)) S.model = S.info.defaultModel.model;
  if (!S.window || !S.info.twModels.some((m) => m.model === S.model && m.window === S.window)) S.window = S.info.defaultModel.window;
  renderShell(); await reload(); if (S.open) openPanel(S.open);
  window.addEventListener('resize', () => { if (S.page === 'dashboard') { clearTimeout(window._rz); window._rz = setTimeout(render, 200); } });
  setInterval(async () => { try { const h = await api('/healthz'); if (h.builtAt && h.builtAt !== S.info.builtAt) { S.info = await api('/api/info'); weeklyKey = ''; renderShell(); await reload(); } } catch { /* ignore */ } }, 60000);
}
boot();
