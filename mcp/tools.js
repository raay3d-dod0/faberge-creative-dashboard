// The MCP tools. Transport-agnostic: each tool is a plain async function over the same snapshot and the same
// metric code the dashboard uses (src/report.js for sums, public/js/metrics.js and insights.js for values and rules),
// so an answer from Claude can never disagree with the screen. mcp/stdio.js serves them locally; an HTTP route can
// serve the same list later when the dashboard is hosted.
import { ensureFresh } from '../src/app.js';
import { periodNumbers, weekly, attributionModels, breakdowns } from '../src/report.js';
import { DEFAULT_MODEL } from '../src/store.js';
import { METRIC, creativeValues, totalValues, change, isNA, SOURCES } from '../public/js/metrics.js';
import { fatigue, suggest, median, smallSample, STAGE_KPI } from '../public/js/insights.js';

export const LABEL = 'Sandbox data (synthetic, generated for the hackathon; not real Fabergé results)';

// ------------------------------------------------------------------ dates
const D = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000));
const days = (a, b) => Math.round((D(b) - D(a)) / 86400000) + 1;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

class InputError extends Error {}

/** Same rules as the dashboard's period picker. */
function resolvePeriod(snap, a) {
  const W = snap.weeks; if (!W.length) throw new InputError('The sandbox has no complete Monday–Sunday week yet.');
  const last = W[W.length - 1]; const nW = (n) => ({ start: W[Math.max(0, W.length - n)].start, end: last.end });
  let r;
  switch (a.period || 'latest') {
    case 'latest': r = { start: last.start, end: last.end }; break;
    case 'last_2_weeks': r = nW(2); break; case 'last_4_weeks': r = nW(4); break; case 'last_8_weeks': r = nW(8); break;
    case 'all': r = { start: snap.dataStart, end: snap.dataThrough }; break;
    case 'custom':
      if (!DATE.test(a.start || '') || !DATE.test(a.end || '')) throw new InputError('A custom period needs start and end as YYYY-MM-DD.');
      r = { start: a.start, end: a.end }; break;
    default: throw new InputError(`Unknown period "${a.period}".`);
  }
  const notes = [];
  if (r.start < snap.dataStart) { r.start = snap.dataStart; notes.push(`start moved to ${snap.dataStart}, the first day with data`); }
  if (r.end > snap.dataThrough) { r.end = snap.dataThrough; notes.push(`end moved to ${snap.dataThrough}, the last complete day of data`); }
  if (r.start > r.end) r.start = r.end;
  const len = days(r.start, r.end); const mode = a.compare || 'prev4';
  let c = null;
  if (mode === 'prev4') c = { start: addDays(r.start, -28), end: addDays(r.start, -1) };
  else if (mode === 'prev') c = { start: addDays(r.start, -len), end: addDays(r.start, -1) };
  else if (mode === 'custom') {
    if (!DATE.test(a.compare_start || '') || !DATE.test(a.compare_end || '') || a.compare_start > a.compare_end) throw new InputError('compare=custom needs compare_start and compare_end as YYYY-MM-DD, start before end.');
    c = { start: a.compare_start, end: a.compare_end > snap.dataThrough ? snap.dataThrough : a.compare_end };
  } else if (mode !== 'none') throw new InputError(`Unknown compare "${mode}".`);
  if (c) { if (c.start < snap.dataStart) c.start = snap.dataStart; if (c.end < snap.dataStart || c.start > c.end) { c = null; notes.push('no data before this period, so there is no comparison'); } }
  const ratio = c ? len / days(c.start, c.end) : 1;
  return { cur: { ...r, days: len }, cmp: c ? { ...c, days: days(c.start, c.end), kind: mode === 'prev4' ? 'previous 4 calendar weeks' : mode === 'custom' ? 'chosen comparison period' : 'previous period of the same length' } : null, ratio, notes };
}

// ------------------------------------------------------------------ context for one question
const numCache = new Map();
async function nums(snap, start, end, model, window) {
  const k = `${snap.builtAt}|${start}|${end}|${model}|${window}`;
  if (!numCache.has(k)) { if (numCache.size > 40) numCache.clear(); numCache.set(k, periodNumbers(snap, start, end, model, window).catch((e) => { numCache.delete(k); throw e; })); }
  return numCache.get(k);
}
const weeklyCache = new Map();
async function weeklyFor(snap, model, window) {
  const k = `${snap.builtAt}|${model}|${window}`;
  if (!weeklyCache.has(k)) { weeklyCache.clear(); weeklyCache.set(k, weekly(snap, model, window).catch((e) => { weeklyCache.delete(k); throw e; })); }
  return weeklyCache.get(k);
}

async function context(a = {}) {
  const snap = await ensureFresh();
  if (!snap) throw new Error('Data is not loaded yet: the sandbox APIs could not be read. Check the keys in .env.');
  const model = a.attribution_model || DEFAULT_MODEL.model; const window = a.attribution_window || DEFAULT_MODEL.window;
  if (!snap.twModels.some((m) => m.model === model && m.window === window)) throw new InputError(`Triple Whale has no model "${model}" with window "${window}". Available: ${[...new Set(snap.twModels.map((m) => m.model))].join(', ')}; windows: ${[...new Set(snap.twModels.map((m) => m.window))].join(', ')}.`);
  const source = a.site_source || 'tw'; if (!SOURCES[source]) throw new InputError('site_source must be tw, platform or ga4.');
  const P = resolvePeriod(snap, a);
  const [cur, cmp, wk] = await Promise.all([nums(snap, P.cur.start, P.cur.end, model, window), P.cmp ? nums(snap, P.cmp.start, P.cmp.end, model, window) : null, weeklyFor(snap, model, window)]);
  const info = { sources: snap.sources };
  const all = [...snap.creatives.values()];
  const q = String(a.search || '').trim().toLowerCase();
  const sets = { channel: new Set(a.channels || []), stage: new Set(a.stages || []), format: new Set(a.formats || []), market: new Set(a.markets || []) };
  for (const ch of sets.channel) if (!snap.channels.includes(ch)) throw new InputError(`Unknown channel "${ch}". Channels: ${snap.channels.join(', ')}.`);
  for (const st of sets.stage) if (!snap.stages.includes(st)) throw new InputError(`Unknown stage "${st}". Stages: ${snap.stages.join(', ')}.`);
  const status = a.status || 'delivered';
  const ran = (rows, c) => rows?.[c.key]?.p?.impressions || rows?.[c.key]?.p?.spend;
  /** Same filter as the dashboard. which='compare' applies "ran" to the comparison period, so stopped ads stay in the baseline. */
  const pick = (which) => all.filter((c) => {
    if (sets.channel.size && !sets.channel.has(c.channel)) return false;
    if (sets.stage.size && !sets.stage.has(c.stage)) return false;
    if (sets.format.size && !sets.format.has(c.format)) return false;
    if (sets.market.size && !sets.market.has(c.market)) return false;
    if (q && !`${c.name} ${c.id} ${c.creativeId || ''} ${c.campaign} ${c.group || ''}`.toLowerCase().includes(q)) return false;
    const rows = which === 'compare' ? cmp?.rows : cur.rows;
    if (status === 'delivered' && !ran(rows, c)) return false;
    if (status === 'active' && !/^(ACTIVE|ENABLED)$/.test(c.status)) return false;
    if (status === 'stopped' && !(!ran(cur.rows, c) && cmp?.rows?.[c.key]?.p?.spend)) return false;
    return true;
  });
  const list = pick('current'); const cmpList = cmp ? pick('compare') : [];
  const vals = (c, which = 'current') => creativeValues(c, (which === 'compare' ? cmp : cur)?.rows?.[c.key], source, info);
  const tot = (ls, which = 'current') => totalValues(ls, (which === 'compare' ? cmp : cur).rows, source, info);
  const items = list.map((c) => ({ c, v: vals(c), pv: cmp ? vals(c, 'compare') : null }));
  const endWeek = snap.weeks.filter((w) => w.end <= P.cur.end).slice(-1)[0]?.start;
  const fat = new Map(); if (endWeek) for (const [k, s] of Object.entries(wk.series)) { const f = fatigue(s, endWeek); if (f) fat.set(k, f); }
  const med = {}; for (const st of snap.stages) { const vs = items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100).map((x) => x.v); med[st] = { cpm: median(vs.map((v) => v.cpm)), ctr: median(vs.map((v) => v.ctr)), twRoas: median(vs.map((v) => (isNA(v.twRoas) ? null : v.twRoas))), spendPerCreative: median(vs.map((v) => v.spend)) }; }
  return { snap, a, model, window, source, P, cur, cmp, wk, list, cmpList, items, vals, tot, fat, med, info };
}

// ------------------------------------------------------------------ output helpers
const r4 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10000) / 10000);
const ADD = ['spend', 'impressions', 'clicks', 'lpv', 'sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'bookings', 'enquiries', 'videoViews'];
/** One metric as { value, comparison, change_pct } or { value: null, missing: why }. Comparison sums are scaled to the current length, as on screen. */
function metric(X, k, cur, prev) {
  if (isNA(cur)) return { value: null, missing: cur.na };
  const out = { value: r4(cur) };
  if (X.cmp && prev != null && !isNA(prev)) {
    const c = change(k, cur, prev, X.P.ratio);
    out.comparison = r4(METRIC[k]?.kind === 'sum' ? prev * X.P.ratio : prev);
    if (c) out.change_pct = c.newly ? 'new' : (c.pct == null ? null : Math.round(c.pct * 1000) / 10);
  }
  return out;
}
const metrics = (X, keys, t, pt) => Object.fromEntries(keys.map((k) => [k, metric(X, k, t[k], pt?.[k])]));
const KEY = ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'atc', 'purchases', 'revenue', 'twRoas'];
function periodBlock(X) {
  const { P } = X;
  return {
    label: LABEL,
    period: { start: P.cur.start, end: P.cur.end, days: P.cur.days, timezone: X.snap.timezone, currency: X.snap.currency },
    comparison: P.cmp ? { start: P.cmp.start, end: P.cmp.end, days: P.cmp.days, kind: P.cmp.kind, note: P.ratio !== 1 ? `Comparison sums are scaled from ${P.cmp.days} to ${P.cur.days} days so periods of different length compare fairly; rates are not scaled; reach and frequency are not compared.` : null } : null,
    attribution: { triple_whale_model: X.model, window: X.window, site_numbers_from: SOURCES[X.source].label },
    filters: Object.fromEntries(Object.entries({ channels: X.a.channels, stages: X.a.stages, formats: X.a.formats, markets: X.a.markets, search: X.a.search, status: X.a.status }).filter(([, v]) => v != null && (!Array.isArray(v) || v.length))),
    ...(P.notes.length ? { period_notes: P.notes } : {}),
    ...(X.snap.incomplete?.length ? { warning: `Incomplete data: ${X.snap.incomplete.join(', ')} did not answer on the last refresh (rate limit), so their figures read as zero. Tell the user and do not draw conclusions from them; the server retries every minute.` } : {}),
  };
}
const ptot = (X, pred = () => true) => (X.cmp ? X.tot(X.cmpList.filter(pred), 'compare') : null);
const coverage = (t) => Object.fromEntries(Object.entries(t._coverage || {}).map(([k, c]) => [k, { share_of_spend_covered: r4(c.share), why: c.why }]));
const creativeRef = (c) => ({ id: c.id, key: c.key, name: c.name, channel: c.channel, stage: c.stage, format: c.format, campaign: c.campaign, status: c.status, preview_image: c.preview?.image || null });

function flags(X, x) {
  const f = []; const fa = X.fat.get(x.c.key);
  if (fa) f.push(`Fatigue: ${fa.text}`);
  if (x.c.stage === 'Conversion' && x.v.spend > 1000 && !(x.v._tw?.orders)) f.push(`No orders: £${Math.round(x.v.spend)} spent, 0 Triple Whale orders`);
  const small = smallSample(x.v); if (small.length && x.v.spend) f.push(`Small sample: ${small.join(', ')}`);
  if (x.c.sharedName) f.push(`Name shared by ${x.c.sharedName} ads: always use the ID`);
  return f;
}

/** Funnel steps: each step rate only over creatives that report both steps (same rule as the dashboard). */
function steps(X, ls, which) {
  const t = X.tot(ls, which); const per = ls.map((c) => X.vals(c, which));
  const KS = [['impressions', 'Impressions'], ['clicks', 'Clicks'], ['sessions', 'Sessions'], ['atc', 'Add to carts'], ['checkouts', 'Checkouts'], ['purchases', 'Purchases']];
  const out = KS.map(([k, l]) => ({ k, l, v: isNA(t[k]) ? null : t[k], na: isNA(t[k]) ? t[k].na : null, cov: t._coverage?.[k] || null, rate: null, from: null }));
  for (let j = 1; j < out.length; j++) {
    if (out[j].v == null) continue;
    let i = j - 1; while (i > 0 && out[i].v == null) i--;
    let num = 0; let den = 0;
    for (const v of per) { const a = v[out[i].k]; const b = v[out[j].k]; if (isNA(a) || isNA(b) || a == null || b == null) continue; num += b; den += a; }
    out[j].rate = den ? num / den : null; out[j].from = out[i].l;
  }
  return out;
}
function funnelBlock(X) {
  const fs = steps(X, X.list, 'current'); const fp = X.cmp ? steps(X, X.cmpList, 'compare') : null;
  let worst = -1; for (let j = 2; j < fs.length; j++) if (fs[j].rate != null && (worst < 0 || fs[j].rate < fs[worst].rate)) worst = j;
  const t = X.tot(X.list);
  return {
    site_numbers_from: SOURCES[X.source].label,
    steps: fs.map((s, j) => ({ step: s.l, volume: r4(s.v), ...(s.na ? { missing: s.na } : {}), ...(j ? { step_rate: r4(s.rate), rate_from_step: s.from, comparison_step_rate: fp ? r4(fp[j].rate) : null, step_rate_change_pct: fp && s.rate != null && fp[j].rate ? Math.round(((s.rate - fp[j].rate) / fp[j].rate) * 1000) / 10 : null } : {}), ...(s.cov ? { coverage: { share_of_spend_covered: r4(s.cov.share), why: s.cov.why } } : {}) })),
    largest_drop: worst > 0 ? { from: fs[worst].from, to: fs[worst].l, step_rate: r4(fs[worst].rate) } : null,
    revenue_from_site_source: isNA(t.revenue) ? null : r4(t.revenue), triple_whale_revenue: r4(t._twRev), spend: r4(t.spend), tw_roas: isNA(t.twRoas) ? null : r4(t.twRoas),
    rule: 'Each step rate counts only creatives that report both that step and the earlier one, so one source is never divided by another.',
  };
}
function stageBlock(X) {
  return X.snap.stages.map((st) => {
    const kpi = STAGE_KPI[st]; let key = kpi.key;
    let pool = X.items.filter((x) => x.c.stage === st && x.v.spend >= 100 && x.v.clicks >= 100);
    if (key === 'twRoas' && !pool.some((x) => !isNA(x.v.twRoas) && x.v.twRoas > 0)) key = 'ctr';
    pool = pool.filter((x) => x.v[key] != null && !isNA(x.v[key])).sort((a, b) => (kpi.better === 'down' && key === kpi.key ? a.v[key] - b.v[key] : b.v[key] - a.v[key]));
    const one = (x) => (x ? { ...creativeRef(x.c), value: r4(x.v[key]), spend: r4(x.v.spend), clicks: x.v.clicks } : null);
    return { stage: st, judged_on: METRIC[key].label, better_when: key === kpi.key && kpi.better === 'down' ? 'lower' : 'higher', ...(key !== kpi.key ? { note: 'No Triple Whale revenue in this stage, so it is judged on CTR instead of TW ROAS.' } : {}), creatives: X.items.filter((x) => x.c.stage === st).length, ranked: pool.length, spend: r4(X.tot(X.list.filter((c) => c.stage === st)).spend), median: r4(X.med[st]?.[key]), strongest: one(pool[0]), weakest: pool.length > 1 ? one(pool[pool.length - 1]) : null };
  });
}
const ACTIONS = [['Scale', 'Working well above its stage median: give it more budget.'], ['Refresh', 'Fatigue signs or a weak stage metric: new creative on the same idea.'], ['Review / pause', 'Spend without orders: check tracking, then pause or cut.'], ['Test new version', 'Below the stage median: test a variant before deciding.'], ['Keep', 'In line with its stage.'], ['Wait', 'Too little data to judge yet.']];
const suggestion = (X, x) => suggest(x.c, x.v, x.pv, X.fat.get(x.c.key), X.med, X.info);

// ------------------------------------------------------------------ tool argument schemas
const P_ARGS = {
  period: { type: 'string', enum: ['latest', 'last_2_weeks', 'last_4_weeks', 'last_8_weeks', 'all', 'custom'], description: 'latest = most recent complete Monday–Sunday week (default). custom needs start and end.' },
  start: { type: 'string', description: 'YYYY-MM-DD, only with period=custom.' },
  end: { type: 'string', description: 'YYYY-MM-DD, only with period=custom.' },
  compare: { type: 'string', enum: ['prev4', 'prev', 'custom', 'none'], description: 'prev4 = the previous 4 calendar weeks before the period (default; sums scaled to the period length). prev = the previous period of the same length. custom = compare_start to compare_end.' },
  compare_start: { type: 'string', description: 'YYYY-MM-DD, only with compare=custom.' },
  compare_end: { type: 'string', description: 'YYYY-MM-DD, only with compare=custom.' },
  site_source: { type: 'string', enum: ['tw', 'platform', 'ga4'], description: 'Where sessions, add to carts, checkouts, purchases and revenue come from: Triple Whale pixel (default), the ad platforms, or GA4.' },
  attribution_model: { type: 'string', description: 'Triple Whale attribution model, e.g. "Triple Attribution" (default), "First Click", "Last Click", "Linear Paid", "Total Impact".' },
  attribution_window: { type: 'string', description: 'Triple Whale window, e.g. "lifetime" (default), "1_day", "7_days", "28_days".' },
};
const F_ARGS = {
  channels: { type: 'array', items: { type: 'string' }, description: 'Meta, Performance Max, Demand Gen, Shopping, YouTube, Search.' },
  stages: { type: 'array', items: { type: 'string' }, description: 'Awareness, Consideration, Conversion.' },
  formats: { type: 'array', items: { type: 'string' }, description: 'e.g. Video, Carousel, Image, Catalogue (DPA), Asset group (PMax).' },
  markets: { type: 'array', items: { type: 'string' }, description: 'e.g. UK, UK London.' },
  search: { type: 'string', description: 'Matches creative name, ad ID, creative ID, campaign or ad set/ad group name.' },
  status: { type: 'string', enum: ['delivered', 'active', 'stopped', 'all'], description: 'delivered = ran in the period (default); active = active now; stopped = spent in the comparison period but not this one; all.' },
};
const obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

// ------------------------------------------------------------------ tools
export const TOOLS = [
  {
    name: 'get_data_status',
    title: 'Data status',
    description: 'What data the dashboard has: date range, complete weeks, time zone, currency, which APIs answered, what each platform reports (and what it does not), how GA4 matched ads, and the Triple Whale attribution models available. Call this first to know the latest complete week.',
    inputSchema: obj({}), annotations: RO,
    async run() {
      const snap = await ensureFresh(); if (!snap) throw new Error('Data is not loaded yet.');
      const s = snap.sources;
      return {
        label: LABEL, built_at: snap.builtAt, incomplete: snap.incomplete || null, data_start: snap.dataStart, data_through: snap.dataThrough, timezone: snap.timezone, currency: snap.currency,
        latest_complete_week: snap.weeks.at(-1) || null, complete_weeks: snap.weeks.length, weeks: snap.weeks,
        creatives: snap.creatives.size, channels: snap.channels, stages: snap.stages,
        sources: {
          meta: { account: s.meta.account, reports: s.meta.reports, does_not_report: ['purchases', 'revenue', 'checkouts', 'atc', 'bookings', 'enquiries'].filter((k) => !s.meta.reports.includes(k)) },
          google_ads: { account: s.google.account, reports: s.google.reports, does_not_report: ['purchases', 'revenue', 'checkouts', 'atc', 'bookings', 'enquiries'].filter((k) => !s.google.reports.includes(k)), conversion_actions: (s.google.conversionActions || []).map((x) => `${x.name} (${x.category})`) },
          triple_whale: { shop: s.tripleWhale.account, unmatched_rows: s.tripleWhale.unmatched },
          ga4: { property: s.ga4.account, how_ads_were_matched: s.ga4.match },
        },
        api_status: Object.fromEntries(Object.entries(snap.status).map(([k, v]) => [k, v.ok ? 'ok' : `error: ${v.error}`])),
        triple_whale_models: [...new Set(snap.twModels.map((m) => m.model))], triple_whale_windows: [...new Set(snap.twModels.map((m) => m.window))],
        default_attribution: DEFAULT_MODEL,
        limits: ['Reach and frequency exist only for Meta, per ad, and are not added across ads.', 'Meta sends no purchase events in the sandbox, so Triple Whale is the sales source for Meta ads.', 'Google purchase value is pennies per order in the sandbox, so Google platform ROAS is not reliable.', 'GA4 links Meta sessions by UTM ad name; untagged or shared names stay unmatched.'],
      };
    },
  },
  {
    name: 'get_performance_summary',
    title: 'Performance summary',
    description: 'Totals for a period against the comparison period: spend, impressions, clicks, CTR, CPC, CPM, add to carts, purchases, revenue, TW ROAS, sessions, checkouts, leads, with change %. Also spend and CTR per channel. The same numbers as the dashboard Overview.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS }), annotations: RO,
    async run(a) {
      const X = await context(a); const t = X.tot(X.list); const pt = ptot(X);
      const byCh = X.snap.channels.map((ch) => { const ls = X.list.filter((c) => c.channel === ch); if (!ls.length) return null; const T = X.tot(ls); const PT = ptot(X, (c) => c.channel === ch); return { channel: ch, creatives: ls.length, active_now: ls.filter((c) => /^(ACTIVE|ENABLED)$/.test(c.status)).length, share_of_spend: r4(t.spend ? T.spend / t.spend : 0), ...metrics(X, ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'twRoas'], T, PT) }; }).filter(Boolean).sort((a2, b) => b.spend.value - a2.spend.value);
      return { ...periodBlock(X), creatives: X.list.length, active_now: X.list.filter((c) => /^(ACTIVE|ENABLED)$/.test(c.status)).length, need_attention: X.items.filter((x) => flags(X, x).some((f) => /^(Fatigue|No orders)/.test(f))).length, totals: metrics(X, [...KEY, 'sessions', 'checkouts', 'cpa', 'bookings', 'enquiries', 'lpv', 'videoViews'], t, pt), triple_whale_revenue: r4(t._twRev), coverage: coverage(t), channels: byCh };
    },
  },
  {
    name: 'list_creatives',
    title: 'List creatives',
    description: 'Use this for "top / best / worst N creatives" and any question about which creatives are working. Returns creatives (Meta ads, Google ads, Performance Max asset groups, one row each, never merged) with their numbers for the period, change against the comparison, flags (fatigue, no orders, small sample) and the rule-based next step. For "working in our favour" set ranked_only=true and sort by twRoas (sales), ctr (engagement) or cpm with order=asc (cheap reach); set limit to the number asked for. Names repeat, so always quote the ID.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS, sort_by: { type: 'string', description: 'Metric to sort by (default spend), e.g. spend, ctr, cpc, cpm, atc, purchases, revenue, twRoas, impressions, clicks.' }, order: { type: 'string', enum: ['desc', 'asc'] }, limit: { type: 'integer', minimum: 1, maximum: 100, description: 'How many to return (default 20). Use the number the user asked for.' }, offset: { type: 'integer', minimum: 0 }, ranked_only: { type: 'boolean', description: 'Only creatives with at least 100 clicks and £100 spend in the period (the dashboard rule for ranking), so a tiny sample cannot top the list. Use for best / worst questions.' } }), annotations: RO,
    async run(a) {
      const X = await context(a); const by = a.sort_by || 'spend'; if (!METRIC[by]) throw new InputError(`Unknown metric "${by}". Metrics: ${Object.keys(METRIC).join(', ')}.`);
      const dir = a.order === 'asc' ? 1 : -1; const val = (x) => (isNA(x.v[by]) || x.v[by] == null ? null : x.v[by]);
      let pool = a.ranked_only ? X.items.filter((x) => x.v.spend >= 100 && x.v.clicks >= 100) : X.items;
      const dirDesc = a.order !== 'asc'; let dropped = 0;
      // In a best-of list, a creative with nothing on the chosen measure (e.g. 0.00× ROAS: no sales) is not "working"; leave it out and say so.
      if (a.ranked_only && dirDesc) { const before = pool.length; pool = pool.filter((x) => !isNA(x.v[by]) && x.v[by] != null && x.v[by] > 0); dropped = before - pool.length; }
      const sorted = [...pool].sort((p, q) => { const u = val(p); const w = val(q); if (u == null && w == null) return 0; if (u == null) return 1; if (w == null) return -1; return (u - w) * dir; });
      const off = a.offset || 0; const lim = Math.min(a.limit || 20, 100);
      return { ...periodBlock(X), total_matching: sorted.length, sorted_by: by, order: dir > 0 ? 'asc' : 'desc', offset: off, ranked_only: !!a.ranked_only, ...(a.ranked_only ? { rule: `Only creatives with ≥100 clicks and ≥£100 spend in the period${dirDesc ? `, and more than zero ${METRIC[by].label}` : ''}.` } : {}), ...(dropped ? { left_out: `${dropped} ranked creatives had no ${METRIC[by].label} in the period and are left out.` } : {}), creatives: sorted.slice(off, off + lim).map((x) => ({ ...creativeRef(x.c), metrics: metrics(X, KEY, x.v, x.pv), triple_whale_orders: r4(x.v._tw?.orders || 0), flags: flags(X, x), next_step: suggestion(X, x) })) };
    },
  },
  {
    name: 'get_creative',
    title: 'One creative in detail',
    description: 'Everything about one creative: what it is (channel, format, campaign, ad set, stage and why, audience, market, product, copy), all metrics for the period against the comparison, its weekly trend, the same numbers from the platform, Triple Whale and GA4 side by side, fatigue signs, the rule-based next step, and for Meta ads the placement and country split.',
    inputSchema: obj({ id: { type: 'string', description: 'Ad ID, asset group ID, creative ID or key (e.g. meta:120…). Names are not unique, so use an ID from list_creatives.' }, include_breakdowns: { type: 'boolean', description: 'Meta placement and country split (default true).' }, ...P_ARGS }, ['id']), annotations: RO,
    async run(a) {
      const X = await context({ ...a, status: 'all' });
      const id = String(a.id).trim(); const all = [...X.snap.creatives.values()];
      const c = all.find((x) => x.key === id) || all.find((x) => x.id === id) || all.find((x) => x.creativeId === id);
      if (!c) { const byName = all.filter((x) => x.name.toLowerCase() === id.toLowerCase()); throw new InputError(byName.length ? `"${id}" is a name shared by ${byName.length} creatives; use one of these IDs: ${byName.map((x) => `${x.id} (${x.channel}, ${x.campaign})`).join('; ')}.` : `No creative with ID "${id}". Use list_creatives to find IDs.`); }
      const x = { c, v: X.vals(c), pv: X.cmp ? X.vals(c, 'compare') : null };
      const row = X.cur.rows[c.key] || {}; const p = row.p || {}; const tw = row.tw || {}; const ga = row.ga || {};
      let bd = null;
      if (c.platform === 'Meta' && a.include_breakdowns !== false) {
        try { const b = await breakdowns(X.snap, X.P.cur.start, X.P.cur.end); bd = { placements: (b.metaPlacements || []).filter((r) => r.key === c.key).sort((m, n) => n.spend - m.spend).slice(0, 10).map((r) => ({ placement: `${r.platform} · ${r.position}`, spend: r4(r.spend), impressions: r.impressions, clicks: r.clicks })), countries: (b.metaCountries || []).filter((r) => r.key === c.key).sort((m, n) => n.spend - m.spend).slice(0, 8).map((r) => ({ country: r.country, spend: r4(r.spend), impressions: r.impressions, clicks: r.clicks })) }; } catch { bd = null; }
      }
      const series = X.wk.series[c.key] || [];
      return {
        ...periodBlock(X),
        creative: { ...creativeRef(c), creative_id: c.creativeId, platform: c.platform, ad_set_or_ad_group: c.group, campaign_id: c.campaignId, stage_reason: c.stageWhy, audience: c.audience || null, market: c.market || null, featured_product: c.product || null, landing_url: c.url || null, copy: c.copy ? { title: c.copy.title || null, body: c.copy.body || null, headlines: c.copy.headlines || undefined } : null, first_day: c.firstDay, last_day: c.lastDay, in_triple_whale: !!c.inTripleWhale, in_ga4: !!c.inGa4, daily_budget: c.budget || null },
        metrics: metrics(X, Object.keys(METRIC), x.v, x.pv),
        weekly: series.map((s) => ({ week_start: s.w, in_period: s.w <= X.P.cur.end && addDays(s.w, 6) >= X.P.cur.start, spend: r4(s.spend), impressions: s.impressions, clicks: s.clicks, ctr: s.impressions ? r4(s.clicks / s.impressions) : null, add_to_carts_platform: r4(s.atc), tw_orders: r4(s.twOrders), tw_revenue: r4(s.twRevenue), frequency: s.frequency })),
        three_sources: { platform: { spend: r4(p.spend || 0), add_to_carts: r4(p.atc || 0), purchases: c.platform === 'Meta' ? 'not sent by Meta' : r4(p.purchases || 0), revenue: c.platform === 'Meta' ? 'not sent by Meta' : r4(p.revenue || 0), landing_page_views: c.platform === 'Meta' ? r4(p.lpv || 0) : 'not reported by Google' }, triple_whale: c.inTripleWhale ? { spend: r4(tw.spend || 0), sessions: r4(tw.sessions || 0), add_to_carts: r4(tw.atc || 0), orders: r4(tw.orders || 0), revenue: r4(tw.revenue || 0) } : 'not in Triple Whale', ga4: c.inGa4 ? { sessions: r4(ga.sessions || 0), add_to_carts: r4(ga.atc || 0), purchases: r4(ga.purchases || 0), revenue: r4(ga.revenue || 0) } : 'no GA4 sessions matched to this ad' },
        flags: flags(X, x), next_step: suggestion(X, x), stage_median: X.med[c.stage] ? Object.fromEntries(Object.entries(X.med[c.stage]).map(([k, v]) => [k, r4(v)])) : null,
        ...(bd ? { meta_breakdowns: bd } : {}),
      };
    },
  },
  {
    name: 'get_funnel',
    title: 'Funnel',
    description: 'Impressions → clicks → sessions → add to carts → checkouts → purchases for the selection, with step rates against the comparison, the largest drop, and how much of spend each site source covers. Step rates only use creatives that report both steps.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS }), annotations: RO,
    async run(a) { const X = await context(a); return { ...periodBlock(X), creatives: X.list.length, ...funnelBlock(X) }; },
  },
  {
    name: 'get_stage_winners',
    title: 'Best and worst by funnel stage',
    description: 'For Awareness (judged on CPM, lower is better), Consideration (CTR) and Conversion (Triple Whale ROAS), the strongest and weakest creative with the stage median. A creative needs at least 100 clicks and £100 spend to be ranked; creatives are only compared within their own stage.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS }), annotations: RO,
    async run(a) { const X = await context(a); return { ...periodBlock(X), rule: 'Ranked only with ≥100 clicks and ≥£100 spend; compared only within a stage.', stages: stageBlock(X) }; },
  },
  {
    name: 'get_group_performance',
    title: 'Performance by group',
    description: 'Totals per campaign, channel (Meta, Performance Max, Demand Gen, Shopping, YouTube, Search), funnel stage, market or format, with change against the comparison and share of spend.',
    inputSchema: obj({ group_by: { type: 'string', enum: ['campaign', 'channel', 'stage', 'market', 'format'] }, ...P_ARGS, ...F_ARGS }, ['group_by']), annotations: RO,
    async run(a) {
      const X = await context(a); const kf = { campaign: (c) => c.campaign, channel: (c) => c.channel, stage: (c) => c.stage, market: (c) => c.market || '—', format: (c) => c.format || '—' }[a.group_by];
      if (!kf) throw new InputError('group_by must be campaign, channel, stage, market or format.');
      const T = X.tot(X.list); const gm = new Map(); for (const c of X.list) { const g = kf(c); if (!gm.has(g)) gm.set(g, []); gm.get(g).push(c); }
      const groups = [...gm.entries()].map(([g, cs]) => { const t = X.tot(cs); const pt = ptot(X, (c) => kf(c) === g); return { [a.group_by]: g, creatives: cs.length, active_now: cs.filter((c) => /^(ACTIVE|ENABLED)$/.test(c.status)).length, share_of_spend: r4(T.spend ? t.spend / T.spend : 0), ...(a.group_by === 'campaign' ? { channel: cs[0].channel, daily_budget: cs[0].budget || null } : {}), metrics: metrics(X, [...KEY, 'sessions', 'bookings', 'enquiries'], t, pt) }; }).sort((p, q) => q.metrics.spend.value - p.metrics.spend.value);
      return { ...periodBlock(X), grouped_by: a.group_by, groups };
    },
  },
  {
    name: 'compare_attribution_models',
    title: 'Cross-channel attribution',
    description: 'How Triple Whale credits the same orders to each channel under First Click, Linear Paid, Triple Attribution, Last Click and Total Impact. A channel with more first-click than last-click credit opens journeys (Opener); the reverse closes them (Closer). Also says when the click models agree exactly and when orders are too few to read.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS }), annotations: RO,
    async run(a) {
      const X = await context(a); const d = await attributionModels(X.snap, X.P.cur.start, X.P.cur.end, X.window);
      const M = d.models; const keys = new Set(X.list.map((c) => c.key)); const byKey = new Map(X.list.map((c) => [c.key, c]));
      const chans = X.snap.channels.filter((ch) => X.list.some((c) => c.channel === ch));
      const agg = Object.fromEntries(chans.map((ch) => [ch, Object.fromEntries(M.map((m) => [m, { orders: 0, revenue: 0 }]))]));
      const totals = Object.fromEntries(M.map((m) => [m, { orders: 0, revenue: 0 }]));
      for (const [k, row] of Object.entries(d.rows)) { if (!keys.has(k)) continue; const ch = byKey.get(k).channel; for (const m of M) { const v = row[m]; if (!v) continue; agg[ch][m].orders += v.orders; agg[ch][m].revenue += v.revenue; totals[m].orders += v.orders; totals[m].revenue += v.revenue; } }
      const share = (ch, m) => (totals[m].orders ? agg[ch][m].orders / totals[m].orders : null);
      const role = (ch) => { const f = share(ch, 'First Click') || 0; const l = share(ch, 'Last Click') || 0; const n = Math.max(...M.map((m) => agg[ch][m].orders)); if (n < 3) return 'Too few orders'; if (f >= l + 0.08 && f >= l * 1.25) return 'Opener'; if (l >= f + 0.08 && l >= f * 1.25) return 'Closer'; return 'Balanced'; };
      const click = M.filter((m) => m !== 'Total Impact'); const sig = (m) => chans.map((ch) => `${agg[ch][m].orders}|${Math.round(agg[ch][m].revenue)}`).join(',');
      const identical = click.length > 1 && click.every((m) => sig(m) === sig(click[0]));
      const maxOrders = Math.max(0, ...click.map((m) => totals[m].orders));
      return {
        ...periodBlock(X), models: M, window: X.window,
        totals: Object.fromEntries(M.map((m) => [m, { orders: r4(totals[m].orders), revenue: r4(totals[m].revenue) }])),
        channels: chans.map((ch) => ({ channel: ch, role: role(ch), by_model: Object.fromEntries(M.map((m) => [m, { orders: r4(agg[ch][m].orders), revenue: r4(agg[ch][m].revenue), share_of_orders: r4(share(ch, m)) }])) })),
        notes: [
          ...(identical ? ['The click-based models credit exactly the same orders to the same ads, so every order had a single paid click before it: there is no first-versus-last difference to read and no channel can be called an opener or closer.'] : []),
          ...(maxOrders < 20 ? [`Small sample: at most ${r4(maxOrders)} orders under any click model, so shares move a lot with a single order.`] : []),
          'Total Impact also credits ads that were seen but not clicked, so it is on a different basis from the four click models.',
          'Customer journeys (which ad came first, then which) are not in the sandbox data, so this shows how credit moves between channels rather than individual paths.',
        ],
      };
    },
  },
  {
    name: 'get_weekly_report',
    title: 'Weekly paid creative report',
    description: 'Only when the user asks for the weekly report as a whole (not for questions about particular creatives, channels or numbers, which have their own tools). The weekly report Fabergé asked for, as data: the most recent complete Monday–Sunday week against the previous 4 calendar weeks (by default), with totals, best and worst creative per funnel stage, the funnel and its largest drop, Google split by YouTube / Performance Max / Shopping and the other channels, recommendations grouped by action with the rule behind each, fatigue, and the platform-versus-Triple-Whale attribution check. Every figure is the same as the dashboard Weekly report page.',
    inputSchema: obj({ ...P_ARGS, ...F_ARGS }), annotations: RO,
    async run(a) {
      const X = await context(a); const t = X.tot(X.list); const pt = ptot(X);
      const sugg = X.items.filter((x) => x.v.spend > 0).map((x) => ({ x, s: suggestion(X, x) }));
      const rows = X.cur.rows;
      const plat = (pf) => { const ys = X.items.filter((x) => x.c.platform === pf); const s = (f) => ys.reduce((acc, x) => acc + f(x), 0); const rep = (pf === 'Meta' ? X.snap.sources.meta : X.snap.sources.google).reports; return { platform: pf === 'Meta' ? 'Meta' : 'Google Ads', spend_platform: r4(s((x) => x.v.spend)), spend_triple_whale: r4(s((x) => rows[x.c.key]?.tw?.spend || 0)), purchases_platform: rep.includes('purchases') ? r4(s((x) => x.v._p?.purchases || 0)) : 'not tracked', revenue_platform: rep.includes('revenue') ? r4(s((x) => x.v._p?.revenue || 0)) : 'not tracked', orders_triple_whale: r4(s((x) => x.v._tw?.orders || 0)), revenue_triple_whale: r4(s((x) => x.v._tw?.revenue || 0)), purchases_ga4: r4(s((x) => rows[x.c.key]?.ga?.purchases || 0)) }; };
      const byCh = X.snap.channels.map((ch) => { const ls = X.list.filter((c) => c.channel === ch); if (!ls.length) return null; return { channel: ch, creatives: ls.length, metrics: metrics(X, ['spend', 'impressions', 'ctr', 'cpc', 'atc', 'twRoas'], X.tot(ls), ptot(X, (c) => c.channel === ch)) }; }).filter(Boolean);
      return {
        ...periodBlock(X), title: 'Weekly paid creative performance · Fabergé UK', method: 'Fixed rules, no AI. Strongest/weakest and next steps follow the rules stated with them.',
        at_a_glance: { creatives: X.list.length, ...metrics(X, ['spend', 'impressions', 'clicks', 'ctr', 'atc', 'purchases', 'revenue', 'twRoas'], t, pt), triple_whale_orders: r4(X.items.reduce((acc, x) => acc + (x.v._tw?.orders || 0), 0)), triple_whale_revenue: r4(t._twRev) },
        by_funnel_stage: stageBlock(X), funnel: funnelBlock(X), by_channel: byCh,
        recommendations: ACTIONS.map(([action, meaning]) => ({ action, meaning, creatives: sugg.filter((y) => y.s.action === action).sort((p, q) => q.x.v.spend - p.x.v.spend).slice(0, 15).map((y) => ({ ...creativeRef(y.x.c), spend: r4(y.x.v.spend), why: y.s.why })), count: sugg.filter((y) => y.s.action === action).length })).filter((g) => g.count),
        fatigue: X.items.filter((x) => X.fat.has(x.c.key)).map((x) => ({ ...creativeRef(x.c), spend: r4(x.v.spend), signs: X.fat.get(x.c.key).text })),
        attribution_check: [plat('Meta'), plat('Google')],
        limits: ['All numbers are synthetic sandbox data.', 'Purchases are rare, so ROAS rests on very few orders; add to carts and leads are steadier signals.', 'Meta sends no purchase events; Triple Whale is the sales source for Meta ads.', 'Reach is Meta-only and per ad; it is not added across ads.'],
      };
    },
  },
  {
    name: 'show_panel',
    title: 'Show panel',
    description: 'Opens an interactive panel in the chat. The other tools only return data; this is the only one the user sees as a panel. Call it when the user asks to see something ("show me", "open it", "let me see the list", "chart") or when a visual is clearly easier than text, such as a ranked list to click through, one creative\'s card, the attribution chart or the full weekly report. Do not call it for quick questions answered in a sentence or two. Pass the same arguments you used for the data tool, so the panel shows exactly what you just described.',
    inputSchema: obj({
      view: { type: 'string', enum: ['creatives', 'creative', 'attribution', 'report', 'summary', 'funnel', 'stages', 'groups'], description: 'What to show: creatives (a list, like list_creatives), creative (one creative, needs id), attribution, report (the full weekly report), summary, funnel, stages (best and worst per funnel stage), groups (needs group_by).' },
      id: { type: 'string', description: 'For view=creative: the ad ID or asset group ID.' },
      group_by: { type: 'string', enum: ['campaign', 'channel', 'stage', 'market', 'format'], description: 'For view=groups.' },
      sort_by: { type: 'string', description: 'For view=creatives, as in list_creatives.' }, order: { type: 'string', enum: ['desc', 'asc'] },
      limit: { type: 'integer', minimum: 1, maximum: 100 }, ranked_only: { type: 'boolean' },
      ...P_ARGS, ...F_ARGS,
    }, ['view']), annotations: RO,
    async run(a) {
      const VIEW_TOOL = { creatives: 'list_creatives', creative: 'get_creative', attribution: 'compare_attribution_models', report: 'get_weekly_report', summary: 'get_performance_summary', funnel: 'get_funnel', stages: 'get_stage_winners', groups: 'get_group_performance' };
      const { view, ...rest } = a; const toolName = VIEW_TOOL[view];
      if (!toolName) throw new InputError(`view must be one of: ${Object.keys(VIEW_TOOL).join(', ')}.`);
      if (view === 'creative' && !rest.id) throw new InputError('view=creative needs the creative\'s id.');
      if (view === 'groups' && !rest.group_by) rest.group_by = 'channel';
      const tool = TOOLS.find((t) => t.name === toolName);
      return { ...(await tool.run(rest)), view: toolName, panel: view };
    },
  },
];

/** Run a tool by name. Returns { result } or { error, isInput }. */
export async function callTool(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { error: `Unknown tool "${name}".`, isInput: true };
  try { return { result: await tool.run(args || {}) }; } catch (e) { return { error: String(e.message || e).replace(/access_token=[^&\s]+/g, 'access_token=***'), isInput: e instanceof InputError }; }
}
export const toolList = () => TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, ...(annotations ? { annotations } : {}) }));
