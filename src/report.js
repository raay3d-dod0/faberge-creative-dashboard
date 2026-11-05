// Turns the snapshot into numbers for any period, plus a comparison period.
import { meta } from './sources/meta.js';
import { tripleWhale } from './sources/triplewhale.js';
import { google } from './sources/google.js';
import { twToMap, DEFAULT_MODEL } from './store.js';
import { addDays, daysBetween, completeWeeks } from './dates.js';

const reachCache = new Map();
const twPending = new Map();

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
  if (!twPending.has(k)) {
    twPending.set(k, tripleWhale.daily(addDays(snap.dataThrough, -400), snap.dataThrough, model, window)
      .then((rows) => { const m = twToMap(rows, snap.creatives).map; snap.tw.set(k, m); return m; })
      .finally(() => twPending.delete(k)));
  }
  return twPending.get(k);
}

/** Meta reach + frequency for the exact period (not additive across days). */
export async function metaReach(snap, start, end) {
  const k = `${snap.builtAt}|${start}|${end}`;
  if (!reachCache.has(k)) {
    reachCache.set(k, meta.periodReach(start, end).then((rows) => Object.fromEntries(rows.map((r) => [`meta:${r.ad_id}`, { reach: Number(r.reach) || 0, frequency: Number(r.frequency) || 0 }]))).catch((e) => { reachCache.delete(k); throw e; }));
    if (reachCache.size > 200) reachCache.delete(reachCache.keys().next().value);
  }
  return reachCache.get(k);
}

function clampRange(snap, start, end) {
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

const weeklyReachCache = new Map();
async function metaReachWeekly(snap, start, end) {
  const k = `${snap.builtAt}|${start}|${end}`;
  if (!weeklyReachCache.has(k)) {
    weeklyReachCache.clear();
    weeklyReachCache.set(k, meta.weeklyReach(start, end).catch((e) => { weeklyReachCache.delete(k); throw e; }));
  }
  return weeklyReachCache.get(k);
}

/** Breakdowns that only exist for a period: Meta placements and countries, Google products and locations. */
const bdCache = new Map();
export async function breakdowns(snap, start, end) {
  const r = clampRange(snap, start, end);
  const k = `${snap.builtAt}|${r.start}|${r.end}`;
  if (bdCache.has(k)) return bdCache.get(k);
  const job = (async () => {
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
  })();
  bdCache.set(k, job);
  if (bdCache.size > 50) bdCache.delete(bdCache.keys().next().value);
  job.catch(() => bdCache.delete(k));
  return job;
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
