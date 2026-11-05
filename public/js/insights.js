// Fixed, explainable rules (no AI): fatigue signs, small samples, strongest/weakest, suggested next steps.
import { isNA, fmt, fmtPct } from './metrics.js';

export const SMALL = { clicks: 100, spend: 100, purchases: 5 };

/** Is this number based on too little data to trust? */
export function smallSample(v) {
  const notes = [];
  if (v.clicks < SMALL.clicks) notes.push(`only ${fmt(v.clicks, 'int')} clicks`);
  if (v.spend < SMALL.spend) notes.push(`only ${fmt(v.spend, 'money')} spend`);
  return notes;
}

/**
 * Fatigue: a creative that ran for 4+ weeks, whose CTR in the last 2 weeks fell well below its own best 2 weeks,
 * while (for Meta) the same people saw it more often.
 */
export function fatigue(series, endWeek) {
  if (!series) return null;
  const pts = series.filter((p) => p.w <= endWeek);
  const live = pts.filter((p) => p.impressions >= 2000);
  if (live.length < 4 || pts[pts.length - 1].impressions < 2000) return null;
  const ctr = (a) => { const i = a.reduce((s, p) => s + p.impressions, 0); return i ? a.reduce((s, p) => s + p.clicks, 0) / i : 0; };
  const recent = live.slice(-2); const earlier = live.slice(0, -2);
  let best = 0; let bestAt = null;
  for (let i = 0; i + 1 < earlier.length; i++) { const c = ctr(earlier.slice(i, i + 2)); if (c > best) { best = c; bestAt = earlier[i].w; } }
  const now = ctr(recent);
  if (!best) return null;
  const drop = (best - now) / best;
  const freqs = live.map((p) => p.frequency).filter((f) => f != null);
  const fFirst = freqs.length ? freqs.slice(0, 2).reduce((a, b) => a + b, 0) / Math.min(2, freqs.length) : null;
  const fLast = freqs.length ? freqs[freqs.length - 1] : null;
  const freqUp = fFirst != null && fLast != null && fLast >= fFirst * 1.15;
  const hasFreq = fFirst != null;
  const flagged = hasFreq ? drop >= 0.2 && (freqUp || fLast >= 2.5) : drop >= 0.3;
  if (!flagged) return null;
  const parts = [`CTR ${fmt(now, 'pct2')} in the last 2 weeks vs ${fmt(best, 'pct2')} at its best (2 weeks from ${new Date(bestAt+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})}), ${fmtPct(-drop)}`];
  if (hasFreq) parts.push(`weekly frequency ${fmt(fFirst, 'dec2')} → ${fmt(fLast, 'dec2')}`);
  return { drop, text: parts.join('; '), weeks: live.length };
}

/** What "good" means for each funnel stage — so creatives are only compared with their own kind. */
export const STAGE_KPI = {
  Awareness: { key: 'cpm', label: 'CPM', better: 'down', alt: 'ctr' },
  Consideration: { key: 'ctr', label: 'CTR', better: 'up', alt: 'cpc' },
  Conversion: { key: 'twRoas', label: 'TW ROAS', better: 'up', alt: 'costPerAtc' },
};

/** Suggested next step from fixed rules. Returns { action, why }. */
export function suggest(c, v, prevV, fat, stageMedians, info) {
  const k = STAGE_KPI[c.stage] || STAGE_KPI.Consideration;
  const small = smallSample(v);
  if (!v.spend && !v.impressions) return { action: 'Not running', why: 'No delivery in this period.' };
  if (small.length) return { action: 'Wait', why: `Too little data to judge (${small.join(', ')}).` };
  const val = (x) => (x == null || isNA(x) ? null : x);
  const med = stageMedians[c.stage] || {};
  if (fat) return { action: 'Refresh', why: `Fatigue signs: ${fat.text}.` };
  if (c.stage === 'Conversion') {
    const roas = val(v.twRoas);
    const twOrders = v._tw?.orders || 0;
    if (roas != null && twOrders >= SMALL.purchases && roas >= Math.max(1, (med.twRoas || 0) * 1.25)) return { action: 'Scale', why: `TW ROAS ${fmt(roas, 'roas')} on ${fmt(twOrders, 'dec1')} orders, above the stage median ${fmt(med.twRoas || 0, 'roas')}.` };
    const cpatc = v.atc && !isNA(v.atc) && v.atc > 0 ? v.spend / v.atc : null;
    if (!twOrders && v.spend >= 3 * (med.spendPerCreative || 0) && v.spend > 500) return { action: 'Review / pause', why: `${fmt(v.spend, 'money')} spent with no Triple Whale orders in this period${cpatc ? `; ${fmt(cpatc, 'money')} per add to cart` : ''}.` };
    if (twOrders > 0 && twOrders < SMALL.purchases) return { action: 'Keep', why: `${fmt(twOrders, 'dec1')} ${twOrders === 1 ? 'order' : 'orders'} so far — too few to rank; keep collecting data.` };
  }
  const kv = val(v[k.key]); const m = med[k.key];
  if (kv != null && m) {
    const ratio = k.better === 'up' ? kv / m : m / kv;
    // A conversion creative is never told to scale while it loses money, whatever the stage median is.
    if (ratio >= 1.3 && !(k.key === 'twRoas' && kv < 1)) return { action: 'Scale', why: `${k.label} ${fmt(kv, k.key === 'cpm' ? 'money2' : k.key === 'twRoas' ? 'roas' : 'pct2')} is ${Math.round((ratio - 1) * 100)}% better than the ${c.stage.toLowerCase()} median.` };
    if (ratio <= 0.7) return { action: c.stage === 'Awareness' ? 'Refresh' : 'Test new version', why: `${k.label} ${fmt(kv, k.key === 'cpm' ? 'money2' : k.key === 'twRoas' ? 'roas' : 'pct2')} is ${Math.round((1 - ratio) * 100)}% worse than the ${c.stage.toLowerCase()} median.` };
  }
  return { action: 'Keep', why: `In line with other ${c.stage.toLowerCase()} creatives.` };
}

export function median(arr) {
  const a = arr.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
