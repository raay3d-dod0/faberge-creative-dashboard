// Checks the dashboard's numbers against the sandbox APIs, asked independently (no shared code path for the sums).
// Usage: npm start (in another terminal), then: npm run verify   [optional: BASE_URL=http://localhost:3000]
import { config } from '../src/config.js';
import { request } from '../src/http.js';

const BASE = process.env.BASE_URL || `http://localhost:${config.port}`;
const metaUrl = (path, params) => {
  const u = new URL(`${config.hosts.meta}/${config.metaVersion}/${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  u.searchParams.set('access_token', config.meta.token);
  return u.toString();
};
async function metaAll(path, params) {
  let url = metaUrl(path, { limit: '500', ...params }); const rows = [];
  while (url) { const r = await request(url); rows.push(...(r.data || [])); url = r.paging?.next ? r.paging.next : null; }
  return rows;
}
async function gaql(query) {
  const r = await request(`${config.hosts.googleAds}/${config.googleAdsVersion}/customers/${config.google.customer}/googleAds:search`, {
    method: 'POST', body: { query },
    headers: { Authorization: `Bearer ${config.google.token}`, 'developer-token': config.google.devToken, 'login-customer-id': config.google.manager },
  });
  return r.results || [];
}
async function twSql(query, s, e) {
  const r = await request(`${config.hosts.tripleWhale}/api/v2/orcabase/api/sql`, { method: 'POST', headers: { 'x-api-key': config.tw.key }, body: { shopId: config.tw.shop, query, period: { startDate: s, endDate: e } } });
  return r.data || [];
}

let pass = 0; let fail = 0;
function check(label, ours, theirs) {
  // Exact to the penny (counts exact to 0.01 because Google conversions are fractional).
  const ok = Math.abs(ours - theirs) < 0.01;
  ok ? pass++ : fail++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${label.padEnd(58)} dashboard ${fmt(ours).padStart(16)}   API ${fmt(theirs).padStart(16)}`);
}
const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('en-GB');
const sum = (rows, f) => rows.reduce((s, r) => s + (Number(f(r)) || 0), 0);

const info = await (await fetch(`${BASE}/api/info`)).json();
const weeks = info.weeks;
const periods = [
  ['Latest week', weeks[weeks.length - 1].start, weeks[weeks.length - 1].end],
  ['Previous 4 weeks', weeks[weeks.length - 5].start, weeks[weeks.length - 2].end],
  ['All data', info.dataStart, info.dataThrough],
];
console.log(`Sandbox data · dashboard ${BASE} · data ${info.dataStart} → ${info.dataThrough} · ${info.creatives.length} creatives\n`);

for (const [label, s, e] of periods) {
  console.log(`${label}: ${s} → ${e}`);
  const nums = await (await fetch(`${BASE}/api/numbers?start=${s}&end=${e}`)).json();
  const rows = nums.current.rows;
  const C = new Map(info.creatives.map((c) => [c.key, c]));
  const mine = (pred, f) => Object.entries(rows).filter(([k]) => pred(C.get(k))).reduce((t, [, r]) => t + (f(r) || 0), 0);
  const isMeta = (c) => c.platform === 'Meta'; const isGoogle = (c) => c.platform === 'Google';

  // Meta: account-level totals for the same dates.
  const [acct] = await metaAll(`${config.meta.account}/insights`, { level: 'account', time_range: { since: s, until: e }, fields: 'spend,impressions,clicks,inline_link_clicks' });
  check('Meta spend (account level)', mine(isMeta, (r) => r.p.spend), Number(acct?.spend || 0));
  check('Meta impressions', mine(isMeta, (r) => r.p.impressions), Number(acct?.impressions || 0));
  check('Meta clicks', mine(isMeta, (r) => r.p.clicks), Number(acct?.clicks || 0));
  // Meta reach for one ad: dashboard vs a fresh query.
  const metaAds = await metaAll(`${config.meta.account}/insights`, { level: 'ad', time_range: { since: s, until: e }, fields: 'ad_id,reach,spend,actions', filtering: [{ field: 'ad.effective_status', operator: 'IN', value: ['ACTIVE', 'PAUSED', 'ARCHIVED', 'DELETED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED', 'IN_PROCESS', 'WITH_ISSUES', 'PENDING_REVIEW', 'DISAPPROVED', 'PREAPPROVED', 'PENDING_BILLING_INFO'] }] });
  check(`Meta: every ad with spend is in the dashboard (${metaAds.filter((a) => Number(a.spend) > 0).length} ads)`, metaAds.filter((a) => Number(a.spend) > 0 && rows[`meta:${a.ad_id}`]).length, metaAds.filter((a) => Number(a.spend) > 0).length);
  const top = metaAds.sort((a, b) => b.spend - a.spend)[0];
  if (top) {
    check(`Meta reach, top ad ${top.ad_id}`, rows[`meta:${top.ad_id}`]?.reach?.reach || 0, Number(top.reach));
    const atc = (top.actions || []).find((a) => a.action_type === 'omni_add_to_cart' || a.action_type === 'add_to_cart');
    check(`Meta add to carts, top ad ${top.ad_id}`, rows[`meta:${top.ad_id}`]?.p?.atc || 0, Number(atc?.value || 0));
  }

  // Google: customer-level totals = ads + PMax asset groups.
  const [cust] = await gaql(`SELECT metrics.cost_micros, metrics.impressions, metrics.clicks FROM customer WHERE segments.date BETWEEN '${s}' AND '${e}'`);
  check('Google spend (customer level)', mine(isGoogle, (r) => r.p.spend), Number(cust?.metrics?.costMicros || 0) / 1e6);
  check('Google impressions', mine(isGoogle, (r) => r.p.impressions), Number(cust?.metrics?.impressions || 0));
  check('Google clicks', mine(isGoogle, (r) => r.p.clicks), Number(cust?.metrics?.clicks || 0));
  const conv = await gaql(`SELECT segments.conversion_action_category, metrics.all_conversions FROM customer WHERE segments.date BETWEEN '${s}' AND '${e}'`);
  check('Google add to carts (all conversions, ADD_TO_CART)', mine(isGoogle, (r) => r.p.atc), sum(conv.filter((r) => r.segments.conversionActionCategory === 'ADD_TO_CART'), (r) => r.metrics.allConversions));

  // Triple Whale: same model + window.
  const [tw] = await twSql(`SELECT sum(spend) s, sum(order_revenue) r, sum(orders_quantity) o FROM pixel_joined_tvf WHERE event_date BETWEEN '${s}' AND '${e}' AND model='${nums.model}' AND attribution_window='${nums.window}' AND channel IN ('facebook-ads','google-ads')`, s, e);
  check(`Triple Whale spend (${nums.model}, ${nums.window})`, mine(() => true, (r) => r.tw.spend), Number(tw?.s || 0));
  check('Triple Whale revenue', mine(() => true, (r) => r.tw.revenue), Number(tw?.r || 0));
  check('Triple Whale orders', mine(() => true, (r) => r.tw.orders), Number(tw?.o || 0));
  console.log('');
}
console.log(`${pass} checks passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
