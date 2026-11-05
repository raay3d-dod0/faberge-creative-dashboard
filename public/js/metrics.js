// Metric definitions: where each number comes from, how it is calculated, and when it is "no data".
// A value is either a number or { na: 'reason' } — so the screen can say *why* a number is missing.

export const NA = (why) => ({ na: why });
export const isNA = (v) => v && typeof v === 'object' && 'na' in v;
const div = (a, b) => (b ? a / b : null);

export const SOURCES = {
  tw: { label: 'Triple Whale', short: 'TW' },
  platform: { label: 'Ad platforms', short: 'Platform' },
  ga4: { label: 'GA4', short: 'GA4' },
};

/**
 * Metric list. kind: 'sum' (adds up; compared per week when periods differ in length) or 'ratio'.
 * better: 'up' | 'down' | null — which direction is good (for colouring changes).
 */
export const METRICS = [
  { key: 'spend', label: 'Spend', fmt: 'money', kind: 'sum', better: null, group: 'Delivery', def: 'Cost reported by Meta / Google Ads.' },
  { key: 'impressions', label: 'Impressions', fmt: 'int', kind: 'sum', better: 'up', group: 'Delivery', def: 'Times the ad was shown.' },
  { key: 'reach', label: 'Reach', fmt: 'int', kind: 'ratio', better: 'up', group: 'Delivery', def: 'Unique people reached in the period (Meta only; asked from Meta for the exact period, because reach cannot be added up across days or ads).' },
  { key: 'frequency', label: 'Frequency', fmt: 'dec2', kind: 'ratio', better: null, group: 'Delivery', def: 'Impressions ÷ reach (Meta only).' },
  { key: 'cpm', label: 'CPM', fmt: 'money2', kind: 'ratio', better: 'down', group: 'Delivery', def: 'Spend ÷ impressions × 1,000.' },
  { key: 'clicks', label: 'Clicks', fmt: 'int', kind: 'sum', better: 'up', group: 'Engagement', def: 'All clicks as reported by the platform (Meta "clicks (all)", Google "clicks").' },
  { key: 'ctr', label: 'CTR', fmt: 'pct2', kind: 'ratio', better: 'up', group: 'Engagement', def: 'Clicks ÷ impressions.' },
  { key: 'cpc', label: 'CPC', fmt: 'money2', kind: 'ratio', better: 'down', group: 'Engagement', def: 'Spend ÷ clicks.' },
  { key: 'lpv', label: 'Landing page views', fmt: 'int', kind: 'sum', better: 'up', group: 'Engagement', def: 'Meta landing page views (page loaded after the click). Google Ads does not report this.' },
  { key: 'sessions', label: 'Sessions', fmt: 'int', kind: 'sum', better: 'up', group: 'Site', src: true, def: 'Website sessions from the selected site source (Triple Whale pixel or GA4).' },
  { key: 'atc', label: 'Add to carts', fmt: 'int', kind: 'sum', better: 'up', group: 'Site', src: true, def: 'Add-to-cart events from the selected source.' },
  { key: 'checkouts', label: 'Checkouts', fmt: 'int', kind: 'sum', better: 'up', group: 'Site', src: true, def: 'Checkouts started, from the selected source.' },
  { key: 'purchases', label: 'Purchases', fmt: 'dec1', kind: 'sum', better: 'up', group: 'Sales', src: true, def: 'Orders from the selected source. Triple Whale = orders credited to the ad under the chosen attribution model.' },
  { key: 'revenue', label: 'Revenue', fmt: 'money', kind: 'sum', better: 'up', group: 'Sales', src: true, def: 'Order revenue from the selected source.' },
  { key: 'cpa', label: 'Cost / purchase', fmt: 'money', kind: 'ratio', better: 'down', group: 'Sales', src: true, def: 'Spend ÷ purchases.' },
  { key: 'twRoas', label: 'TW ROAS', fmt: 'roas', kind: 'ratio', better: 'up', group: 'Sales', def: 'Triple Whale revenue ÷ spend, for the chosen Triple Whale attribution model and window. Always from Triple Whale.' },
  { key: 'bookings', label: 'Appointments', fmt: 'dec1', kind: 'sum', better: 'up', group: 'Leads', src: true, def: 'Appointment bookings (Meta custom conversions of type "Schedule", Google "Book appointment" actions, Triple Whale appointment events).' },
  { key: 'enquiries', label: 'Enquiries', fmt: 'dec1', kind: 'sum', better: 'up', group: 'Leads', src: true, def: 'Other qualified leads: bespoke / contact enquiries, callbacks, WhatsApp, lead forms.' },
  { key: 'videoViews', label: 'Video views', fmt: 'int', kind: 'sum', better: 'up', group: 'Engagement', def: 'Meta 3-second video views / Google TrueView views.' },
];
export const METRIC = Object.fromEntries(METRICS.map((m) => [m.key, m]));

/** Which site source supplies each metric, for each platform. */
function siteValue(c, row, key, source, info) {
  const p = row?.p || {}; const tw = row?.tw || {}; const ga = row?.ga || {};
  if (source === 'tw') {
    if (!c.inTripleWhale) return NA('This ad does not appear in Triple Whale.');
    const map = { sessions: 'sessions', atc: 'atc', checkouts: 'checkouts', purchases: 'orders', revenue: 'revenue', bookings: 'bookings', enquiries: 'enquiries' };
    return tw[map[key]] || 0;
  }
  if (source === 'ga4') {
    if (key === 'bookings' || key === 'enquiries') return NA('Lead events are not split by ad in GA4 here.');
    if (!c.inGa4) return NA(c.platform === 'Meta' ? (c.sharedName ? 'GA4 tags Meta ads by name; this name is shared by several ads and could not be told apart.' : 'No GA4 sessions carry this ad’s UTM tag.') : 'GA4 has no sessions for this Google creative ID.');
    return ga[key] || 0;
  }
  // Ad platforms
  if (key === 'sessions') return NA('Ad platforms do not report website sessions. Choose Triple Whale or GA4.');
  const reports = c.platform === 'Meta' ? info.sources.meta.reports : info.sources.google.reports;
  if (!reports.includes(key)) {
    const who = c.platform === 'Meta' ? 'Meta' : 'Google Ads';
    const what = { atc: 'add-to-cart', checkouts: 'checkout', purchases: 'purchase', revenue: 'purchase value', bookings: 'appointment', enquiries: 'lead' }[key];
    return NA(`${who} reports no ${what} events for this account in the sandbox.`);
  }
  return p[key] || 0;
}

/** All metric values for one creative in one period. */
export function creativeValues(c, row, source, info) {
  const p = row?.p || {}; const tw = row?.tw || {};
  const spend = p.spend || 0; const imp = p.impressions || 0; const clicks = p.clicks || 0;
  const v = {
    spend, impressions: imp, clicks,
    ctr: div(clicks, imp), cpc: div(spend, clicks), cpm: imp ? (spend / imp) * 1000 : null,
    lpv: c.platform === 'Meta' ? (p.lpv || 0) : NA('Google Ads does not report landing page views.'),
    videoViews: p.videoViews || 0,
  };
  if (c.platform === 'Meta') {
    const noReach = globalThis.__SNAPSHOT_LIVE ? 'In this static snapshot Meta reach is kept for the preset periods only: Meta counts unique people for each exact period. Pick a preset, or use the live dashboard.' : 'Reach not returned for this period.';
    v.reach = row?.reach ? row.reach.reach : (imp ? NA(noReach) : 0);
    v.frequency = row?.reach ? row.reach.frequency : (imp ? NA(noReach) : null);
  } else {
    v.reach = NA('Google Ads does not report reach per ad.');
    v.frequency = NA('Google Ads does not report frequency per ad.');
  }
  for (const k of ['sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'bookings', 'enquiries']) v[k] = siteValue(c, row, k, source, info);
  v.cpa = isNA(v.purchases) ? v.purchases : (v.purchases ? spend / v.purchases : null);
  v.twRoas = c.inTripleWhale ? div(tw.revenue || 0, spend) : NA('This ad does not appear in Triple Whale.');
  v._tw = tw; v._p = p; v._ga = row?.ga || {};
  return v;
}

/** Totals for a group of creatives. Ratios are recomputed from the sums. */
export function totalValues(list, rows, source, info) {
  const t = { spend: 0, impressions: 0, clicks: 0, videoViews: 0, _twRev: 0, _twSpend: 0 };
  const site = {};
  let lpv = 0; let lpvAny = false;
  for (const c of list) {
    const v = creativeValues(c, rows[c.key], source, info);
    t.spend += v.spend; t.impressions += v.impressions; t.clicks += v.clicks; t.videoViews += v.videoViews || 0;
    if (!isNA(v.lpv)) { lpv += v.lpv; lpvAny = true; }
    if (c.inTripleWhale) { t._twRev += v._tw.revenue || 0; t._twSpend += v.spend; }
    for (const k of ['sessions', 'atc', 'checkouts', 'purchases', 'revenue', 'bookings', 'enquiries']) {
      const s = site[k] || (site[k] = { sum: 0, covered: 0, missing: 0, why: null });
      if (isNA(v[k])) { s.missing += v.spend; s.why = s.why || v[k].na; } else { s.sum += v[k]; s.covered += v.spend; }
    }
  }
  const out = {
    spend: t.spend, impressions: t.impressions, clicks: t.clicks, videoViews: t.videoViews,
    ctr: div(t.clicks, t.impressions), cpc: div(t.spend, t.clicks), cpm: t.impressions ? (t.spend / t.impressions) * 1000 : null,
    lpv: lpvAny ? lpv : NA('Only Meta reports landing page views.'),
    reach: NA('Reach cannot be added up across ads: people overlap. See each Meta ad.'),
    frequency: NA('Frequency needs de-duplicated reach; shown per Meta ad.'),
    twRoas: t._twSpend ? t._twRev / t._twSpend : (list.length ? NA(list.some((c) => c.inTripleWhale) ? 'No spend on these ads in this period, so ROAS cannot be worked out.' : 'None of these ads appear in Triple Whale.') : null),
    _coverage: {}, _twRev: t._twRev, _twSpend: t._twSpend,
  };
  for (const [k, s] of Object.entries(site)) {
    if (!s.covered && s.missing) out[k] = NA(s.why);
    else { out[k] = s.sum; if (s.missing > 0.005 * (s.covered + s.missing)) out._coverage[k] = { share: s.covered / (s.covered + s.missing), why: s.why }; }
  }
  out.cpa = isNA(out.purchases) ? out.purchases : (out.purchases ? out.spend / out.purchases : null);
  return out;
}

/** Change between periods. Sums are compared per day (shown as per-week when lengths differ). */
export function change(metricKey, cur, prev, ratio) {
  if (cur == null || prev == null || isNA(cur) || isNA(prev)) return null;
  // Reach and frequency are not additive and cannot be scaled: only compare them over periods of equal length.
  if ((metricKey === 'reach' || metricKey === 'frequency') && ratio !== 1) return null;
  const m = METRIC[metricKey];
  const base = m && m.kind === 'sum' ? prev * ratio : prev;
  if (!base) return cur ? { pct: null, abs: cur - base, base, newly: true } : null;
  return { pct: (cur - base) / base, abs: cur - base, base };
}

// ---------- formatting ----------
let CUR = 'GBP';
export const setCurrency = (c) => { CUR = c || 'GBP'; };
const nf = (o) => new Intl.NumberFormat('en-GB', o);
export function fmt(v, kind) {
  if (v == null) return '–';
  if (isNA(v)) return 'n/a';
  if (!Number.isFinite(v)) return '–';
  switch (kind) {
    case 'money': if (v === 0) return nf({ style: 'currency', currency: CUR, maximumFractionDigits: 0 }).format(0);
      return nf({ style: 'currency', currency: CUR, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }).format(v);
    case 'money2': return nf({ style: 'currency', currency: CUR, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
    case 'int': return Math.abs(v) >= 1e6 ? `${nf({ maximumFractionDigits: 2 }).format(v / 1e6)}M` : nf({ maximumFractionDigits: 0 }).format(v);
    case 'dec1': return nf({ maximumFractionDigits: v < 10 && v % 1 ? 1 : 0 }).format(v);
    case 'dec2': return nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
    case 'pct2': return `${nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v * 100)}%`;
    case 'pct0': return `${nf({ maximumFractionDigits: 0 }).format(v * 100)}%`;
    case 'roas': return `${nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}×`;
    default: return String(v);
  }
}
export const fmtM = (key, v) => fmt(v, METRIC[key]?.fmt);
export function fmtPct(p) {
  if (p == null || !Number.isFinite(p)) return '';
  const s = Math.abs(p) >= 10 ? '>999%' : `${Math.abs(p * 100).toFixed(Math.abs(p) < 0.1 ? 1 : 0)}%`;
  return `${p > 0 ? '+' : p < 0 ? '−' : '±'}${s}`;
}
