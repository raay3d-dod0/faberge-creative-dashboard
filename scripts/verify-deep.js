// Deeper checks than verify.js: per-channel totals, every attribution model, funnel steps, GA4, comparison periods,
// and that the daily / weekly / attribution endpoints agree with the period numbers. Asks the sandbox APIs directly.
// Usage: npm start (in another terminal), then: npm run verify:deep
import { config } from '../src/config.js';
import { request } from '../src/http.js';

const BASE = process.env.BASE_URL || `http://localhost:${config.port}`;
const metaUrl = (path, params) => { const u = new URL(`${config.hosts.meta}/${config.metaVersion}/${path}`); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v)); u.searchParams.set('access_token', config.meta.token); return u.toString(); };
async function metaAll(path, params) { let url = metaUrl(path, { limit: '500', ...params }); const rows = []; while (url) { const r = await request(url); rows.push(...(r.data || [])); url = r.paging?.next || null; } return rows; }
async function gaql(query) { const r = await request(`${config.hosts.googleAds}/${config.googleAdsVersion}/customers/${config.google.customer}/googleAds:search`, { method: 'POST', body: { query }, headers: { Authorization: `Bearer ${config.google.token}`, 'developer-token': config.google.devToken, 'login-customer-id': config.google.manager } }); return r.results || []; }
async function twSql(query, s, e) { const r = await request(`${config.hosts.tripleWhale}/api/v2/orcabase/api/sql`, { method: 'POST', headers: { 'x-api-key': config.tw.key }, body: { shopId: config.tw.shop, query, period: { startDate: s, endDate: e } } }); return r.data || []; }
async function ga4(body) { const r = await request(`${config.hosts.ga4Data}/v1beta/properties/${config.ga4.property}:runReport`, { method: 'POST', headers: { Authorization: `Bearer ${config.google.token}` }, body: { ...body, limit: 100000 } }); return (r.rows || []).map((row) => ({ d: row.dimensionValues.map((v) => v.value), m: row.metricValues.map((v) => Number(v.value)) })); }
const get = async (p) => (await fetch(`${BASE}${p}`)).json();
const post = async (p, body) => (await fetch(`${BASE}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

let pass = 0; let fail = 0; const fails = [];
function check(label, ours, theirs, tol = 0.01) { const ok = Math.abs(ours - theirs) < tol; ok ? pass++ : (fail++, fails.push(label)); console.log(`${ok ? '  ✓' : '  ✗'} ${label.padEnd(66)} dashboard ${fmt(ours).padStart(14)}   API ${fmt(theirs).padStart(14)}`); }
const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('en-GB');
const num = (v) => Number(v) || 0;
const sum = (rows, f) => rows.reduce((s, r) => s + num(f(r)), 0);

const info = await get('/api/info');
const W = info.weeks; const last = W[W.length - 1];
const C = new Map(info.creatives.map((c) => [c.key, c]));
const CH_TYPE = { 'Performance Max': 'PERFORMANCE_MAX', 'Demand Gen': 'DEMAND_GEN', Shopping: 'SHOPPING', YouTube: 'VIDEO', Search: 'SEARCH' };
console.log(`Deep checks · ${BASE} · data ${info.dataStart} → ${info.dataThrough} · ${info.creatives.length} creatives · default ${info.defaultModel.model} / ${info.defaultModel.window}\n`);

const periods = [['Latest week', last.start, last.end], ['Last 4 weeks', W[W.length - 4].start, last.end], ['All data', info.dataStart, info.dataThrough]];
for (const [label, s, e] of periods) {
  console.log(`${label}: ${s} → ${e}`);
  const nums = await get(`/api/numbers?start=${s}&end=${e}`); const rows = nums.current.rows;
  const mine = (pred, f) => Object.entries(rows).filter(([k]) => pred(C.get(k))).reduce((t, [, r]) => t + num(f(r)), 0);

  // --- Channel tiles: Google split by campaign type, straight from campaign-level GAQL.
  const camp = await gaql(`SELECT campaign.advertising_channel_type, metrics.cost_micros, metrics.impressions, metrics.clicks FROM campaign WHERE segments.date BETWEEN '${s}' AND '${e}'`);
  for (const ch of info.channels.filter((c) => c !== 'Meta')) {
    const theirs = camp.filter((r) => r.campaign.advertisingChannelType === CH_TYPE[ch]);
    if (!theirs.length && !mine((c) => c.channel === ch, (r) => r.p.spend)) continue;
    check(`${ch} spend`, mine((c) => c.channel === ch, (r) => r.p.spend), sum(theirs, (r) => r.metrics.costMicros) / 1e6);
    check(`${ch} clicks`, mine((c) => c.channel === ch, (r) => r.p.clicks), sum(theirs, (r) => r.metrics.clicks));
  }
  // --- Every Google ad / asset group with spend is in the dashboard.
  const gAds = await gaql(`SELECT ad_group_ad.ad.id, metrics.cost_micros FROM ad_group_ad WHERE segments.date BETWEEN '${s}' AND '${e}' AND metrics.cost_micros > 0`);
  const gAdIds = new Set(gAds.map((r) => r.adGroupAd.ad.id));
  check(`Google: every ad with spend is in the dashboard (${gAdIds.size} ads)`, [...gAdIds].filter((id) => rows[`google:${id}`]).length, gAdIds.size);
  const gAgs = await gaql(`SELECT asset_group.id, metrics.cost_micros FROM asset_group WHERE segments.date BETWEEN '${s}' AND '${e}' AND metrics.cost_micros > 0`);
  const gAgIds = new Set(gAgs.map((r) => r.assetGroup.id));
  check(`Google: every PMax asset group with spend is in the dashboard (${gAgIds.size})`, [...gAgIds].filter((id) => rows[`pmax:${id}`]).length, gAgIds.size);
  // --- Google purchases + value (PURCHASE category) and checkouts.
  const conv = await gaql(`SELECT segments.conversion_action_category, metrics.all_conversions, metrics.all_conversions_value FROM customer WHERE segments.date BETWEEN '${s}' AND '${e}'`);
  const cat = (c) => conv.filter((r) => r.segments.conversionActionCategory === c);
  check('Google purchases (all conversions, PURCHASE)', mine((c) => c.platform === 'Google', (r) => r.p.purchases), sum(cat('PURCHASE'), (r) => r.metrics.allConversions));
  check('Google purchase value', mine((c) => c.platform === 'Google', (r) => r.p.revenue), sum(cat('PURCHASE'), (r) => r.metrics.allConversionsValue));
  check('Google checkouts (BEGIN_CHECKOUT)', mine((c) => c.platform === 'Google', (r) => r.p.checkouts), sum(cat('BEGIN_CHECKOUT'), (r) => r.metrics.allConversions));
  // --- Meta landing page views, checkouts, purchases at account level.
  const [acct] = await metaAll(`${config.meta.account}/insights`, { level: 'account', time_range: { since: s, until: e }, fields: 'actions,action_values,inline_link_clicks' });
  const act = (t) => num((acct?.actions || []).find((a) => a.action_type === t)?.value);
  check('Meta landing page views', mine((c) => c.platform === 'Meta', (r) => r.p.lpv), act('landing_page_view'));
  check('Meta add to carts (account level)', mine((c) => c.platform === 'Meta', (r) => r.p.atc), act('omni_add_to_cart') || act('add_to_cart'));
  check('Meta checkouts (account level)', mine((c) => c.platform === 'Meta', (r) => r.p.checkouts), act('omni_initiated_checkout') || act('initiate_checkout'));
  check('Meta purchases (account level)', mine((c) => c.platform === 'Meta', (r) => r.p.purchases), act('omni_purchase') || act('purchase'));
  check('Meta link clicks', mine((c) => c.platform === 'Meta', (r) => r.p.linkClicks), num(acct?.inline_link_clicks));
  // --- Triple Whale per channel and the funnel fields, default model.
  const twCh = await twSql(`SELECT channel, sum(orders_quantity) o, sum(order_revenue) r, sum(sessions) se, sum(add_to_carts) a, sum(checkouts) c, sum(new_customer_orders) nco FROM pixel_joined_tvf WHERE event_date BETWEEN '${s}' AND '${e}' AND model='${nums.model}' AND attribution_window='${nums.window}' AND channel IN ('facebook-ads','google-ads') GROUP BY channel`, s, e);
  const twc = (ch) => twCh.find((r) => r.channel === ch) || {};
  check('TW orders, Meta (facebook-ads)', mine((c) => c.platform === 'Meta', (r) => r.tw.orders), num(twc('facebook-ads').o));
  check('TW revenue, Meta', mine((c) => c.platform === 'Meta', (r) => r.tw.revenue), num(twc('facebook-ads').r));
  check('TW orders, Google (google-ads)', mine((c) => c.platform === 'Google', (r) => r.tw.orders), num(twc('google-ads').o));
  check('TW revenue, Google', mine((c) => c.platform === 'Google', (r) => r.tw.revenue), num(twc('google-ads').r));
  check('TW sessions (funnel step)', mine(() => true, (r) => r.tw.sessions), num(twc('facebook-ads').se) + num(twc('google-ads').se));
  check('TW add to carts (funnel step)', mine(() => true, (r) => r.tw.atc), num(twc('facebook-ads').a) + num(twc('google-ads').a));
  check('TW checkouts (funnel step)', mine(() => true, (r) => r.tw.checkouts), num(twc('facebook-ads').c) + num(twc('google-ads').c));
  check('TW new-customer orders', mine(() => true, (r) => r.tw.ncOrders), num(twc('facebook-ads').nco) + num(twc('google-ads').nco));
  // --- Every attribution model the cross-channel block uses, against raw SQL.
  const am = await get(`/api/attribution-models?start=${s}&end=${e}&window=${nums.window}`);
  for (const m of am.models) {
    const [t] = await twSql(`SELECT sum(orders_quantity) o, sum(order_revenue) r FROM pixel_joined_tvf WHERE event_date BETWEEN '${s}' AND '${e}' AND model='${m}' AND attribution_window='${nums.window}' AND channel IN ('facebook-ads','google-ads')`, s, e);
    const ours = Object.values(am.rows).reduce((a, row) => ({ o: a.o + num(row[m]?.orders), r: a.r + num(row[m]?.revenue) }), { o: 0, r: 0 });
    check(`Attribution block · ${m} orders`, ours.o, num(t?.o)); check(`Attribution block · ${m} revenue`, ours.r, num(t?.r));
  }
  // --- A second model/window through /api/numbers (the attribution pill) against raw SQL.
  const alt = info.twModels.find((x) => x.model === 'Last Click' && x.window === '7_days') || info.twModels.find((x) => x.model !== nums.model);
  if (alt) {
    const n2 = await get(`/api/numbers?start=${s}&end=${e}&model=${encodeURIComponent(alt.model)}&window=${alt.window}`);
    const [t] = await twSql(`SELECT sum(order_revenue) r, sum(orders_quantity) o FROM pixel_joined_tvf WHERE event_date BETWEEN '${s}' AND '${e}' AND model='${alt.model}' AND attribution_window='${alt.window}' AND channel IN ('facebook-ads','google-ads')`, s, e);
    check(`TW revenue under ${alt.model} / ${alt.window}`, Object.values(n2.current.rows).reduce((a, r) => a + num(r.tw.revenue), 0), num(t?.r));
    check(`TW orders under ${alt.model} / ${alt.window}`, Object.values(n2.current.rows).reduce((a, r) => a + num(r.tw.orders), 0), num(t?.o));
  }
  // --- GA4: sessions the dashboard attributes to creatives never exceed the raw paid sessions, and match the match stats.
  const gaG = await ga4({ dateRanges: [{ startDate: s, endDate: e }], dimensions: [{ name: 'sessionGoogleAdsCampaignId' }], metrics: [{ name: 'sessions' }] });
  const gaRawGoogle = sum(gaG.filter((r) => r.d[0] !== '(not set)'), (r) => r.m[0]);
  const ours = mine((c) => c.platform === 'Google', (r) => r.ga.sessions);
  check(`GA4 Google sessions in dashboard ≤ raw Google Ads sessions (${fmt(gaRawGoogle)})`, ours <= gaRawGoogle ? 1 : 0, 1);
  const gaM = await ga4({ dateRanges: [{ startDate: s, endDate: e }], dimensions: [{ name: 'sessionSource' }, { name: 'sessionMedium' }], metrics: [{ name: 'sessions' }] });
  const gaRawMeta = sum(gaM.filter((r) => /facebook|instagram|^ig$|^fb$|meta/i.test(r.d[0]) && /paid|cpc|ppc/i.test(r.d[1])), (r) => r.m[0]);
  check(`GA4 Meta sessions in dashboard ≤ raw paid Meta sessions (${fmt(gaRawMeta)})`, mine((c) => c.platform === 'Meta', (r) => r.ga.sessions) <= gaRawMeta ? 1 : 0, 1);
  // --- Internal consistency: /api/daily summed over the period equals /api/numbers.
  const d = await post(`/api/daily`, { start: s, end: e });
  check('Daily endpoint · platform spend adds up to the period', sum(d.current.p, (x) => x.spend), mine(() => true, (r) => r.p.spend));
  check('Daily endpoint · platform clicks add up', sum(d.current.p, (x) => x.clicks), mine(() => true, (r) => r.p.clicks));
  check('Daily endpoint · TW revenue adds up', sum(d.current.tw, (x) => x.revenue), mine(() => true, (r) => r.tw.revenue));
  check('Daily endpoint · GA4 sessions add up', sum(d.current.ga, (x) => x.sessions), mine(() => true, (r) => r.ga.sessions));
  check(`Daily endpoint · one row per day (${d.current.p.length})`, d.current.p.length, (new Date(e) - new Date(s)) / 86400000 + 1);
  console.log('');
}

// --- Weekly series: each week's sum equals /api/numbers for that week; the latest-week spend equals the account totals.
console.log('Weekly series (chart bars, trends, fatigue):');
const wk = await get('/api/weekly');
for (const w of [W[0], W[Math.floor(W.length / 2)], last]) {
  const n = await get(`/api/numbers?start=${w.start}&end=${w.end}`);
  const inWeek = (f) => Object.values(wk.series).reduce((a, pts) => a + num(f(pts.find((p) => p.w === w.start) || {})), 0);
  check(`Week of ${w.start} · spend`, inWeek((p) => p.spend), Object.values(n.current.rows).reduce((a, r) => a + num(r.p.spend), 0));
  check(`Week of ${w.start} · clicks`, inWeek((p) => p.clicks), Object.values(n.current.rows).reduce((a, r) => a + num(r.p.clicks), 0));
  check(`Week of ${w.start} · TW revenue`, inWeek((p) => p.twRevenue), Object.values(n.current.rows).reduce((a, r) => a + num(r.tw.revenue), 0));
  check(`Week of ${w.start} · add to carts (platform)`, inWeek((p) => p.atc), Object.values(n.current.rows).reduce((a, r) => a + num(r.p.atc), 0));
}
// --- Comparison period returned with cstart/cend equals asking for that period on its own.
console.log('\nComparison periods:');
const cs = W[W.length - 5].start; const ce = W[W.length - 2].end;
const both = await get(`/api/numbers?start=${last.start}&end=${last.end}&cstart=${cs}&cend=${ce}`);
const alone = await get(`/api/numbers?start=${cs}&end=${ce}`);
check('Previous 4 weeks via compare = asked directly (spend)', Object.values(both.compare.rows).reduce((a, r) => a + num(r.p.spend), 0), Object.values(alone.current.rows).reduce((a, r) => a + num(r.p.spend), 0));
check('Previous 4 weeks via compare = asked directly (TW revenue)', Object.values(both.compare.rows).reduce((a, r) => a + num(r.tw.revenue), 0), Object.values(alone.current.rows).reduce((a, r) => a + num(r.tw.revenue), 0));
check('Comparison range is 28 days', (new Date(both.compare.range.end) - new Date(both.compare.range.start)) / 86400000 + 1, 28);
// --- Weeks are Monday–Sunday and contiguous.
check('Weeks are contiguous Monday–Sunday', W.every((w, i) => new Date(w.start).getUTCDay() === 1 && (new Date(w.end) - new Date(w.start)) / 86400000 === 6 && (i === 0 || new Date(w.start) - new Date(W[i - 1].end) === 86400000)) ? 1 : 0, 1);
// --- Meta reach for the latest week: dashboard vs raw for every ad with reach, and frequency = impressions / reach.
console.log('\nMeta reach (latest week):');
const reachRaw = await metaAll(`${config.meta.account}/insights`, { level: 'ad', time_range: { since: last.start, until: last.end }, fields: 'ad_id,reach,frequency,impressions', filtering: [{ field: 'ad.effective_status', operator: 'IN', value: ['ACTIVE', 'PAUSED', 'ARCHIVED', 'DELETED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED', 'DISAPPROVED', 'PENDING_REVIEW', 'WITH_ISSUES'] }] });
const lw = (await get(`/api/numbers?start=${last.start}&end=${last.end}`)).current.rows;
check(`Reach matches for every Meta ad (${reachRaw.length} ads)`, reachRaw.filter((r) => Math.abs(num(lw[`meta:${r.ad_id}`]?.reach?.reach) - num(r.reach)) < 0.01).length, reachRaw.length);
check('Frequency matches Meta for every ad', reachRaw.filter((r) => Math.abs(num(lw[`meta:${r.ad_id}`]?.reach?.frequency) - num(r.frequency)) < 0.01).length, reachRaw.length);

console.log(`\n${pass} checks passed, ${fail} failed.${fail ? `\nFailed: ${fails.join(' | ')}` : ''}`);
process.exit(fail ? 1 : 0);
