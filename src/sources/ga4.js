// Google Analytics 4 Data API reader.
import { config } from '../config.js';
import { request } from '../http.js';
import { chunks } from '../dates.js';

async function runReport(body) {
  const u = `${config.hosts.ga4Data}/v1beta/properties/${config.ga4.property}:runReport`;
  const rows = [];
  let offset = 0;
  for (;;) {
    const res = await request(u, { method: 'POST', headers: { Authorization: `Bearer ${config.google.token}` }, body: { ...body, limit: 100000, offset }, label: 'GA4' });
    const dims = (res.dimensionHeaders || []).map((h) => h.name);
    const mets = (res.metricHeaders || []).map((h) => h.name);
    for (const r of res.rows || []) {
      const o = {};
      r.dimensionValues.forEach((v, i) => { o[dims[i]] = v.value; });
      r.metricValues.forEach((v, i) => { o[mets[i]] = Number(v.value); });
      rows.push(o);
    }
    offset += (res.rows || []).length;
    if (!res.rows?.length || offset >= (res.rowCount || 0)) break;
  }
  return rows;
}

const METRICS = ['sessions', 'engagedSessions', 'addToCarts', 'checkouts', 'ecommercePurchases', 'purchaseRevenue', 'keyEvents'].map((name) => ({ name }));

export const ga4 = {
  runReport,
  async property() {
    return request(`${config.hosts.ga4Admin}/v1beta/properties/${config.ga4.property}`, { headers: { Authorization: `Bearer ${config.google.token}` }, label: 'GA4 admin' });
  },
  /** Sessions per Google Ads creative, per day. */
  async googleCreativeDaily(start, end) {
    const out = [];
    for (const [s, e] of chunks(start, end, 92)) {
      out.push(...await runReport({ dateRanges: [{ startDate: s, endDate: e }], dimensions: [{ name: 'date' }, { name: 'sessionGoogleAdsCampaignId' }, { name: 'sessionGoogleAdsCampaignType' }, { name: 'sessionGoogleAdsCreativeId' }, { name: 'sessionGoogleAdsAdGroupName' }], metrics: METRICS }));
    }
    return out;
  },
  /** Sessions per UTM ad content (Meta ads are tagged with the ad name), per day. */
  async utmDaily(start, end) {
    const out = [];
    for (const [s, e] of chunks(start, end, 92)) {
      out.push(...await runReport({ dateRanges: [{ startDate: s, endDate: e }], dimensions: [{ name: 'date' }, { name: 'sessionSource' }, { name: 'sessionMedium' }, { name: 'sessionCampaignName' }, { name: 'sessionManualAdContent' }], metrics: METRICS }));
    }
    return out;
  },
};
