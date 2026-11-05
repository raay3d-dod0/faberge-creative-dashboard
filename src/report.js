// Turns the snapshot into numbers for any period, plus a comparison period.
import { meta } from './sources/meta.js';
import { tripleWhale } from './sources/triplewhale.js';
import { google } from './sources/google.js';
import { twToMap, DEFAULT_MODEL } from './store.js';
import { addDays, daysBetween, completeWeeks } from './dates.js';
import { saveExtrasSoon } from './persist.js';

/**
 * Lookups that only happen on request are kept with the snapshot (snap.extras) and saved, so each is fetched from
 * the API once per refresh. The standard ones (precompute below) are always kept. Ad-hoc ones (a custom date range,
 * another attribution model) are capped and have an hourly API budget, so odd requests cannot pile up stored data
 * or call the APIs again and again.
 */
const inflight = new Map();
const AD_HOC_KEEP = 80; const AD_HOC_PER_HOUR = 40;
let budget = { from: Date.now(), used: 0 };
const std = new WeakMap();
function isStandard(snap, key) {
  if (!std.has(snap)) std.set(snap, new Set(standardKeys(snap)));
  return std.get(snap).has(key) || key.startsWith('tw|');
}
function cached(snap, key, fetcher) {
  if (!snap.extras) snap.extras = new Map();
  if (snap.extras.has(key)) return Promise.resolve(snap.extras.get(key));
  const k = `${snap.builtAt}|${key}`;
  if (inflight.has(k)) return inflight.get(k);
  const standard = isStandard(snap, key);
  if (!standard) {
    if (Date.now() - budget.from > 3600000) budget = { from: Date.now(), used: 0 };
    if (budget.used >= AD_HOC_PER_HOUR) return Promise.reject(Object.assign(new Error('Too many custom lookups this hour; try a standard period or wait a few minutes.'), { status: 429 }));
    budget.used++;
  }
  inflight.set(k, fetcher().then((v) => {
    snap.extras.set(key, v);
    if (!standard) { const adHoc = [...snap.extras.keys()].filter((x) => !isStandard(snap, x)); for (const old of adHoc.slice(0, Math.max(0, adHoc.length - AD_HOC_KEEP))) snap.extras.delete(old); }
    saveExtrasSoon(snap); return v;
  }).finally(() => inflight.delete(k)));
  return inflight.get(k);
}
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

export function sumRange(byDate, start, end) {
  const out = {};
  if (!byDate) return out;
  for (const [d, m] of byDate) {
    if (d < start || d > end) continue;
    for (const [k, v] of Object.entries(m)) out[k] = (out[k] || 0) + v;
  }
  return out;
}

export async function twMap(snap, model = DEFAULT_MODEL.model, window = DEFAULT_MODEL.window) {
  const k = `${model}|${window}`;
  if (snap.tw.has(k)) return snap.tw.get(k);
  if (!snap.twModels.some((m) => m.model === model && m.window === window)) throw new Error(`Unknown Triple Whale model/window: ${k}`);
  const m = await cached(snap, `tw|${k}`, () => tripleWhale.daily(addDays(snap.dataThrough, -400), snap.dataThrough, model, window).then((rows) => twToMap(rows, snap.creatives).map));
  snap.tw.set(k, m);
  return m;
}

/** Meta reach + frequency for the exact period (not additive across days). */
export async function metaReach(snap, start, end) {
  return cached(snap, `reach|${start}|${end}`, () => meta.periodReach(start, end).then((rows) => Object.fromEntries(rows.map((r) => [`meta:${r.ad_id}`, { reach: Number(r.reach) || 0, frequency: Number(r.frequency) || 0 }]))));
}

function clampRange(snap, start, end) {
  for (const d of [start, end]) if (d && !(typeof d === 'string' && isDate(d))) throw Object.assign(new Error('Dates must be real dates written YYYY-MM-DD.'), { status: 400 });
  let s = start || snap.dataStart; let e = end || snap.dataThrough;
  if (s < snap.dataStart) s = snap.dataStart;
  if (e > snap.dataThrough) e = snap.dataThrough;
  if (s > e) s = e;
  return { start: s, end: e, days: daysBetween(s, e) };
}

/** Numbers for every creative in one period: platform, Triple Whale, GA4, Meta reach. */
export async function periodNumbers(snap, start, end, model, window) {
  const r = clampRange(snap, start, end);
  const [tw, reach] = await Promise.all([twMap(snap, model, window), metaReach(snap, r.start, r.end).catch(() => ({}))]);
  const rows = {};
  for (const key of snap.creatives.keys()) {
    const p = sumRange(snap.platform.get(key), r.start, r.end);
    const t = sumRange(tw.get(key), r.start, r.end);
    const g = sumRange(snap.ga.get(key), r.start, r.end);
    if (!Object.keys(p).length && !Object.keys(t).length && !Object.keys(g).length) continue;
    rows[key] = { p, tw: t, ga: g, reach: reach[key] || null };
  }
  return { range: r, rows };
}

/** Weekly series per creative (for trends and fatigue). */
export async function weekly(snap, model, window) {
  const weeks = completeWeeks(snap.dataStart, snap.dataThrough);
  const tw = await twMap(snap, model, window);
  let reachRows = [];
  try { if (weeks.length) reachRows = await metaReachWeekly(snap, weeks[0].start, weeks[weeks.length - 1].end); } catch { reachRows = []; }
  const reachBy = new Map();
  for (const r of reachRows) reachBy.set(`meta:${r.ad_id}|${r.date_start}`, { reach: Number(r.reach) || 0, frequency: Number(r.frequency) || 0 });
  const series = {};
  for (const key of snap.creatives.keys()) {
    const pts = weeks.map((w) => {
      const p = sumRange(snap.platform.get(key), w.start, w.end);
      const t = sumRange(tw.get(key), w.start, w.end);
      const rf = reachBy.get(`${key}|${w.start}`);
      return { w: w.start, spend: p.spend || 0, impressions: p.impressions || 0, clicks: p.clicks || 0, atc: p.atc || 0, twRevenue: t.revenue || 0, twOrders: t.orders || 0, frequency: rf?.frequency ?? null, reach: rf?.reach ?? null };
    });
    if (pts.some((x) => x.impressions || x.spend)) series[key] = pts;
  }
  return { weeks, series };
}

async function metaReachWeekly(snap, start, end) {
  return cached(snap, `wreach|${start}|${end}`, () => meta.weeklyReach(start, end));
}

/** Breakdowns that only exist for a period: Meta placements and countries, Google products and locations. */
export async function breakdowns(snap, start, end) {
  const r = clampRange(snap, start, end);
  return cached(snap, `bd|${r.start}|${r.end}`, async () => {
    const [placements, countries, products, geo] = await Promise.all([
      meta.breakdown(r.start, r.end, 'publisher_platform,platform_position').catch(() => null),
      meta.breakdown(r.start, r.end, 'country').catch(() => null),
      google.products(r.start, r.end).catch(() => null),
      google.geo(r.start, r.end).catch(() => null),
    ]);
    const n = (v) => Number(v) || 0;
    const act = (list, types) => { for (const t of types) { const a = (list || []).find((x) => x.action_type === t); if (a) return n(a.value); } return 0; };
    return {
      range: r,
      metaPlacements: placements && placements.map((x) => ({ key: `meta:${x.ad_id}`, platform: x.publisher_platform, position: x.platform_position, spend: n(x.spend), impressions: n(x.impressions), clicks: n(x.clicks), linkClicks: n(x.inline_link_clicks), atc: act(x.actions, ['omni_add_to_cart', 'add_to_cart']) })),
      metaCountries: countries && countries.map((x) => ({ key: `meta:${x.ad_id}`, country: x.country, spend: n(x.spend), impressions: n(x.impressions), clicks: n(x.clicks), atc: act(x.actions, ['omni_add_to_cart', 'add_to_cart']) })),
      googleProducts: products && products.map((x) => ({ campaignId: x.campaign.id, id: x.segments.productItemId, title: x.segments.productTitle, spend: n(x.metrics.costMicros) / 1e6, impressions: n(x.metrics.impressions), clicks: n(x.metrics.clicks), conversions: n(x.metrics.allConversions), value: n(x.metrics.allConversionsValue) })),
      googleGeo: geo && geo.map((x) => ({ campaignId: x.campaign.id, countryId: x.geographicView.countryCriterionId, locationType: x.geographicView.locationType, spend: n(x.metrics.costMicros) / 1e6, impressions: n(x.metrics.impressions), clicks: n(x.metrics.clicks) })),
    };
  });
}

/** Day-by-day totals for a set of creatives (for the main chart), per source. */
export async function dailyTotals(snap, start, end, keys, model, window) {
  const r = clampRange(snap, start, end);
  const tw = await twMap(snap, model, window);
  const days = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) days.push(d);
  const idx = new Map(days.map((d, i) => [d, i]));
  const mk = () => days.map((d) => ({ d }));
  const out = { range: r, p: mk(), tw: mk(), ga: mk() };
  const addInto = (arr, byDate) => {
    if (!byDate) return;
    for (const [d, m] of byDate) {
      const i = idx.get(d);
      if (i === undefined) continue;
      for (const [k, v] of Object.entries(m)) arr[i][k] = (arr[i][k] || 0) + v;
    }
  };
  for (const k of keys) {
    if (!snap.creatives.has(k)) continue;
    addInto(out.p, snap.platform.get(k));
    addInto(out.tw, tw.get(k));
    addInto(out.ga, snap.ga.get(k));
  }
  return out;
}

/** Orders and revenue per creative under several Triple Whale models for one period, so models can sit side by side. */
export const ATTR_MODELS = ['First Click', 'Linear Paid', 'Triple Attribution', 'Last Click', 'Total Impact'];
export async function attributionModels(snap, start, end, window = DEFAULT_MODEL.window) {
  const r = clampRange(snap, start, end);
  const models = ATTR_MODELS.filter((m) => snap.twModels.some((x) => x.model === m && x.window === window));
  const maps = await Promise.all(models.map((m) => twMap(snap, m, window)));
  const out = {};
  for (const key of snap.creatives.keys()) {
    const row = {};
    models.forEach((m, i) => { const t = sumRange(maps[i].get(key), r.start, r.end); if (t.orders || t.revenue) row[m] = { orders: t.orders || 0, revenue: t.revenue || 0 }; });
    if (Object.keys(row).length) out[key] = row;
  }
  return { range: r, window, models, rows: out };
}

/**
 * At each refresh, fetch the lookups the screens and the MCP tools ask for on every visit, so normal use reads only
 * stored data: Meta reach for the standard periods and their comparisons, weekly reach, the latest week's breakdowns,
 * and the five Triple Whale attribution models. Failures are logged and left to be fetched on request.
 */
/** The periods every screen and tool asks for: latest week, last 2/4/8 weeks and all data, plus their comparison periods. */
function standardRanges(snap) {
  const W = snap.weeks; if (!W.length) return [];
  const last = W[W.length - 1]; const nW = (n) => ({ start: W[Math.max(0, W.length - n)].start, end: last.end });
  const ranges = new Map();
  const addRange = (p) => { const c = clampRange(snap, p.start, p.end); ranges.set(`${c.start}|${c.end}`, c); };
  for (const p of [{ start: last.start, end: last.end }, nW(2), nW(4), nW(8), { start: snap.dataStart, end: snap.dataThrough }]) {
    addRange(p);
    const len = daysBetween(p.start, p.end);
    for (const c of [{ start: addDays(p.start, -28), end: addDays(p.start, -1) }, { start: addDays(p.start, -len), end: addDays(p.start, -1) }]) {
      if (c.start < snap.dataStart) c.start = snap.dataStart;
      if (c.end >= snap.dataStart && c.start <= c.end) addRange(c);
    }
  }
  return [...ranges.values()];
}
function standardKeys(snap) {
  const W = snap.weeks; if (!W.length) return [];
  const last = W[W.length - 1];
  return [...standardRanges(snap).map((r) => `reach|${r.start}|${r.end}`), `wreach|${W[0].start}|${last.end}`, `bd|${last.start}|${last.end}`];
}

export async function precompute(snap) {
  const W = snap.weeks; if (!W.length) return { done: 0, failed: 0 };
  const last = W[W.length - 1];
  const ranges = new Map(standardRanges(snap).map((r) => [`${r.start}|${r.end}`, r]));
  const jobs = [
    ...[...ranges.values()].map((r) => () => metaReach(snap, r.start, r.end)),
    () => metaReachWeekly(snap, W[0].start, last.end),
    () => breakdowns(snap, last.start, last.end),
    ...ATTR_MODELS.filter((m) => snap.twModels.some((x) => x.model === m && x.window === DEFAULT_MODEL.window)).map((m) => () => twMap(snap, m, DEFAULT_MODEL.window)),
  ];
  let done = 0; let failed = 0; let i = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { while (i < jobs.length) { const j = jobs[i++]; try { await j(); done++; } catch (e) { failed++; console.warn('[precompute]', e.message); } } }));
  return { done, failed };
}
