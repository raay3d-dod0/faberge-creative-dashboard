// Builds one in-memory snapshot from all four APIs: the creatives, plus their daily numbers.
// Nothing is hard-coded about dates, campaigns or ads: everything is read from the APIs on each refresh,
// so a new week (or new ads/campaigns) shows up on the next refresh without code changes.
import { config } from './config.js';
import { meta } from './sources/meta.js';
import { google } from './sources/google.js';
import { tripleWhale } from './sources/triplewhale.js';
import { ga4 } from './sources/ga4.js';
import { addDays, todayIn, completeWeeks, mondayOf } from './dates.js';
import { metaStage, googleStage, audience, metaFormat, googleFormat, productFromUrl, metaMarket, nameMarket, GOOGLE_CHANNEL, CHANNELS, STAGES } from './classify.js';

export const DEFAULT_MODEL = { model: 'Triple Attribution', window: 'lifetime' };

const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v) || 0);
const gaDate = (s) => (s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s);

function add(map, key, date, metrics) {
  let byDate = map.get(key);
  if (!byDate) map.set(key, (byDate = new Map()));
  const cur = byDate.get(date) || {};
  for (const [k, v] of Object.entries(metrics)) if (v) cur[k] = (cur[k] || 0) + v;
  byDate.set(date, cur);
}

// ---------- Meta action types -> our metrics ----------
const PICK = {
  atc: ['omni_add_to_cart', 'add_to_cart', 'offsite_conversion.fb_pixel_add_to_cart'],
  checkouts: ['omni_initiated_checkout', 'initiate_checkout', 'offsite_conversion.fb_pixel_initiate_checkout'],
  purchases: ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase'],
  lpv: ['landing_page_view'],
  videoViews: ['video_view'],
  leadsStd: ['lead', 'offsite_conversion.fb_pixel_lead', 'onsite_conversion.lead_grouped'],
};
function firstOf(list, types) {
  if (!list) return { v: 0, found: false };
  const m = new Map(list.map((a) => [a.action_type, num(a.value)]));
  for (const t of types) if (m.has(t)) return { v: m.get(t), found: true };
  return { v: 0, found: false };
}

function metaRowMetrics(r, customTypes, seen) {
  const out = {
    spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks), linkClicks: num(r.inline_link_clicks),
  };
  for (const k of ['atc', 'checkouts', 'purchases', 'lpv', 'videoViews']) {
    const f = firstOf(r.actions, PICK[k]);
    out[k] = f.v;
    if (f.found) seen.add(k);
  }
  const rev = firstOf(r.action_values, PICK.purchases);
  out.revenue = rev.v;
  if (rev.found) seen.add('revenue');
  let bookings = 0; let enquiries = firstOf(r.actions, PICK.leadsStd).v;
  for (const a of r.actions || []) {
    const m = a.action_type.match(/^offsite_conversion\.custom\.(\d+)$/);
    if (!m) continue;
    const type = customTypes.get(m[1]);
    if (type === 'SCHEDULE') bookings += num(a.value);
    else if (type) enquiries += num(a.value);
  }
  out.bookings = bookings; out.enquiries = enquiries;
  if (bookings) seen.add('bookings');
  if (enquiries) seen.add('enquiries');
  return out;
}

// ---------- Google conversion categories -> our metrics ----------
const GOOGLE_CATEGORY = {
  ADD_TO_CART: 'atc', BEGIN_CHECKOUT: 'checkouts', PURCHASE: 'purchases', BOOK_APPOINTMENT: 'bookings',
  SUBMIT_LEAD_FORM: 'enquiries', REQUEST_QUOTE: 'enquiries', PHONE_CALL_LEAD: 'enquiries', CONTACT: 'enquiries',
  IMPORTED_LEAD: 'enquiries', QUALIFIED_LEAD: 'enquiries', CONVERTED_LEAD: 'enquiries', GET_DIRECTIONS: 'enquiries', STORE_VISIT: 'enquiries',
};
function googleConvMetrics(row, seen) {
  const cat = row.segments?.conversionActionCategory;
  const key = GOOGLE_CATEGORY[cat];
  if (!key) return null;
  const v = num(row.metrics?.allConversions);
  const out = { [key]: v };
  if (key === 'purchases') { out.revenue = num(row.metrics?.allConversionsValue); seen.add('revenue'); }
  seen.add(key);
  return out;
}

function resolveAssetUrl(assetsById, resource) {
  const id = String(resource || '').split('/').pop();
  const a = assetsById.get(id);
  if (!a) return { id };
  return { id, name: a.name, image: a.imageAsset?.fullSize?.url, youtubeId: a.youtubeVideoAsset?.youtubeVideoId, title: a.youtubeVideoAsset?.youtubeVideoTitle };
}

async function settle(label, fn, status) {
  const t = Date.now();
  try {
    const v = await fn();
    status[label] = { ok: true, ms: Date.now() - t };
    return v;
  } catch (e) {
    status[label] = { ok: false, error: String(e.message || e).replace(/access_token=[^&\s]+/g, 'access_token=***') };
    return null;
  }
}

export async function buildSnapshot() {
  const started = Date.now();
  const status = {};
  // 1) Where does complete data end? Meta's 'maximum' range ends on the account's today (a partial day).
  const [acct, metaToday, gCustomer, gaProp] = await Promise.all([
    settle('meta.account', () => meta.account(), status),
    settle('meta.range', () => meta.lastDate(), status),
    settle('google.customer', () => google.customer(), status),
    settle('ga4.property', () => ga4.property(), status),
  ]);
  const tz = acct?.timezone_name || gCustomer?.timeZone || 'Europe/London';
  const realYesterday = addDays(todayIn(tz), -1);
  let dataThrough = metaToday ? addDays(metaToday, -1) : realYesterday;
  if (dataThrough > realYesterday) dataThrough = realYesterday;
  const fetchStart = addDays(dataThrough, -config.historyDays);

  // 2) Pull everything in parallel.
  const R = await Promise.all([
    settle('meta.campaigns', () => meta.campaigns(), status),
    settle('meta.adsets', () => meta.adsets(), status),
    settle('meta.ads', () => meta.ads(), status),
    settle('meta.customConversions', () => meta.customConversions(), status),
    settle('meta.insights', () => meta.dailyAdInsights(fetchStart, dataThrough), status),
    settle('google.campaigns', () => google.campaigns(), status),
    settle('google.ads', () => google.ads(), status),
    settle('google.assetGroups', () => google.assetGroups(), status),
    settle('google.assetGroupAssets', () => google.assetGroupAssets(), status),
    settle('google.assets', () => google.assets(), status),
    settle('google.conversionActions', () => google.conversionActions(), status),
    settle('google.adDaily', () => google.adDaily(fetchStart, dataThrough), status),
    settle('google.adConvDaily', () => google.adConvDaily(fetchStart, dataThrough), status),
    settle('google.assetGroupDaily', () => google.assetGroupDaily(fetchStart, dataThrough), status),
    settle('google.assetGroupConvDaily', () => google.assetGroupConvDaily(fetchStart, dataThrough), status),
    settle('google.campaignDaily', () => google.campaignDaily(fetchStart, dataThrough), status),
    settle('google.products', () => google.products(fetchStart, dataThrough), status),
    settle('tw.models', () => tripleWhale.models(fetchStart, dataThrough), status),
    settle('tw.daily', () => tripleWhale.daily(fetchStart, dataThrough, DEFAULT_MODEL.model, DEFAULT_MODEL.window), status),
    settle('ga4.google', () => ga4.googleCreativeDaily(fetchStart, dataThrough), status),
    settle('ga4.utm', () => ga4.utmDaily(fetchStart, dataThrough), status),
  ]);
  const [mCampaigns, mAdsets, mAds, mCustom, mInsights, gCampaigns, gAds, gAssetGroups, gAgAssets, gAssets, gConvActions,
    gAdDaily, gAdConv, gAgDaily, gAgConv, gCampDaily, gProducts, twModels, twDaily, gaGoogle, gaUtm] = R.map((x) => x || []);

  const creatives = new Map();
  const platform = new Map(); // key -> date -> metrics
  const seenMeta = new Set(); const seenGoogle = new Set();

  // ---------- Meta ----------
  const campById = new Map(mCampaigns.map((c) => [c.id, c]));
  const adsetById = new Map(mAdsets.map((a) => [a.id, a]));
  const customTypes = new Map(mCustom.map((c) => [String(c.id), c.custom_event_type]));
  const metaAdById = new Map(mAds.map((a) => [a.id, a]));
  const addMetaCreative = (adId, fallback = {}) => {
    const ad = metaAdById.get(adId) || { id: adId, name: fallback.ad_name || `Ad ${adId}`, campaign_id: fallback.campaign_id, adset_id: fallback.adset_id, creative: {} };
    const camp = campById.get(ad.campaign_id) || { id: ad.campaign_id, name: `Campaign ${ad.campaign_id}` };
    const adset = adsetById.get(ad.adset_id);
    const c = ad.creative || {};
    const ld = c.object_story_spec?.link_data || {};
    const url = ld.link || c.object_story_spec?.video_data?.call_to_action?.value?.link || null;
    const images = (ld.child_attachments || []).map((x) => x.picture).filter(Boolean);
    const st = metaStage(camp);
    creatives.set(`meta:${adId}`, {
      key: `meta:${adId}`, platform: 'Meta', channel: 'Meta', id: adId, name: ad.name, creativeId: c.id || null,
      campaignId: camp.id, campaign: camp.name, objective: camp.objective || null, groupId: ad.adset_id, group: adset?.name || null,
      status: ad.effective_status || ad.status || 'UNKNOWN', format: metaFormat(ad), stage: st.stage, stageWhy: st.why,
      audience: audience(camp.name), market: metaMarket(adset, camp), url, product: productFromUrl(url),
      preview: { image: c.image_url || c.thumbnail_url || images[0] || null, images, video: !!c.video_id || /video|reel/i.test(ad.name) },
      copy: { title: c.title || ld.name || null, body: c.body || ld.message || null, cta: c.call_to_action_type || null },
      budget: num(camp.daily_budget) / 100 || null, inPlatformList: metaAdById.has(adId),
    });
  };
  for (const a of mAds) addMetaCreative(a.id);
  for (const r of mInsights) {
    if (!creatives.has(`meta:${r.ad_id}`)) addMetaCreative(r.ad_id, r);
    add(platform, `meta:${r.ad_id}`, r.date_start, metaRowMetrics(r, customTypes, seenMeta));
  }

  // ---------- Google ----------
  const gCampById = new Map(gCampaigns.map((r) => [r.campaign.id, { ...r.campaign, budget: num(r.campaignBudget?.amountMicros) / 1e6 }]));
  const assetsById = new Map(gAssets.map((r) => [r.asset.id, r.asset]));
  const productsByCampaign = new Map();
  for (const r of gProducts) {
    const k = r.campaign.id; const t = r.segments.productTitle || r.segments.productItemId;
    const m = productsByCampaign.get(k) || new Map();
    m.set(t, (m.get(t) || 0) + num(r.metrics.costMicros));
    productsByCampaign.set(k, m);
  }
  const topProducts = (campId, n = 3) => [...(productsByCampaign.get(campId) || new Map()).entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([t]) => t);

  const googleBase = (camp) => {
    const st = googleStage(camp);
    return {
      platform: 'Google', channel: GOOGLE_CHANNEL[camp.advertisingChannelType] || camp.advertisingChannelType || 'Google',
      campaignId: camp.id, campaign: camp.name, objective: camp.biddingStrategyType || null, stage: st.stage, stageWhy: st.why,
      audience: audience(camp.name), market: nameMarket(camp.name, 'UK'), budget: camp.budget || null,
    };
  };
  for (const r of gAds) {
    const ad = r.adGroupAd.ad; const camp = gCampById.get(r.campaign.id) || { id: r.campaign.id, name: `Campaign ${r.campaign.id}` };
    const url = ad.finalUrls?.[0] || null;
    const vids = [ad.videoAd?.video?.asset, ...(ad.videoResponsiveAd?.videos || []).map((v) => v.asset), ...(ad.demandGenVideoResponsiveAd?.videos || []).map((v) => v.asset)].filter(Boolean).map((x) => resolveAssetUrl(assetsById, x));
    const imgs = (ad.demandGenMultiAssetAd?.marketingImages || []).map((v) => resolveAssetUrl(assetsById, v.asset));
    const headlines = [...(ad.responsiveSearchAd?.headlines || []), ...(ad.videoResponsiveAd?.headlines || []), ...(ad.demandGenVideoResponsiveAd?.headlines || []), ...(ad.demandGenMultiAssetAd?.headlines || [])].map((h) => h.text).filter(Boolean);
    if (ad.demandGenProductAd?.headline?.text) headlines.push(ad.demandGenProductAd.headline.text);
    const descriptions = [...(ad.responsiveSearchAd?.descriptions || []), ...(ad.demandGenVideoResponsiveAd?.descriptions || []), ...(ad.demandGenMultiAssetAd?.descriptions || [])].map((h) => h.text).filter(Boolean);
    const isShopping = /SHOPPING|PRODUCT_AD/.test(ad.type || '');
    const base = googleBase(camp);
    creatives.set(`google:${ad.id}`, {
      key: `google:${ad.id}`, ...base, id: ad.id, name: ad.name || `${googleFormat(ad.type)} ${ad.id}`, creativeId: ad.id,
      groupId: r.adGroup.id, group: r.adGroup.name, status: r.adGroupAd.status, format: googleFormat(ad.type), adType: ad.type, url,
      product: isShopping ? (topProducts(camp.id).join(' · ') || 'Product feed') : productFromUrl(url),
      preview: { image: imgs.find((i) => i.image)?.image || null, images: imgs.map((i) => i.image).filter(Boolean), video: vids.length > 0, videos: vids, searchAd: ad.type === 'RESPONSIVE_SEARCH_AD', shopping: isShopping },
      copy: { title: headlines[0] || vids[0]?.title || null, body: descriptions[0] || null, headlines, descriptions }, inPlatformList: true,
    });
  }
  const agAssets = new Map();
  for (const r of gAgAssets) {
    const list = agAssets.get(r.assetGroup.id) || [];
    list.push({ field: r.assetGroupAsset.fieldType, type: r.asset.type, name: r.asset.name, image: r.asset.imageAsset?.fullSize?.url, youtubeId: r.asset.youtubeVideoAsset?.youtubeVideoId, text: r.asset.textAsset?.text });
    agAssets.set(r.assetGroup.id, list);
  }
  for (const r of gAssetGroups) {
    const ag = r.assetGroup; const camp = gCampById.get(r.campaign.id) || { id: r.campaign.id, name: `Campaign ${r.campaign.id}`, advertisingChannelType: 'PERFORMANCE_MAX' };
    const assets = agAssets.get(ag.id) || [];
    const url = ag.finalUrls?.[0] || null;
    creatives.set(`pmax:${ag.id}`, {
      key: `pmax:${ag.id}`, ...googleBase(camp), id: ag.id, name: ag.name, creativeId: ag.id, groupId: ag.id, group: ag.name,
      status: ag.status, format: 'Asset group (PMax)', adType: 'ASSET_GROUP', url,
      product: productFromUrl(url) || ag.name, campaignTopProducts: topProducts(camp.id, 5),
      preview: { shopping: assets.length === 0, image: assets.find((a) => a.image)?.image || null, images: assets.filter((a) => a.image).map((a) => a.image).slice(0, 8), video: assets.some((a) => a.youtubeId), videos: assets.filter((a) => a.youtubeId).map((a) => ({ youtubeId: a.youtubeId, name: a.name })) },
      copy: { title: assets.find((a) => a.field === 'HEADLINE')?.text || null, body: assets.find((a) => a.field === 'DESCRIPTION')?.text || null, headlines: assets.filter((a) => a.field === 'HEADLINE').map((a) => a.text), descriptions: assets.filter((a) => a.field === 'DESCRIPTION').map((a) => a.text) },
      inPlatformList: true, assetCount: assets.length,
    });
  }
  const gm = (m) => ({ spend: num(m.costMicros) / 1e6, impressions: num(m.impressions), clicks: num(m.clicks), linkClicks: num(m.clicks), videoViews: num(m.videoTrueviewViews) });
  for (const r of gAdDaily) add(platform, `google:${r.adGroupAd.ad.id}`, r.segments.date, gm(r.metrics));
  for (const r of gAdConv) { const m = googleConvMetrics(r, seenGoogle); if (m) add(platform, `google:${r.adGroupAd.ad.id}`, r.segments.date, m); }
  for (const r of gAgDaily) add(platform, `pmax:${r.assetGroup.id}`, r.segments.date, gm(r.metrics));
  for (const r of gAgConv) { const m = googleConvMetrics(r, seenGoogle); if (m) add(platform, `pmax:${r.assetGroup.id}`, r.segments.date, m); }
  for (const k of platform.keys()) {
    if (!creatives.has(k)) {
      const [kind, id] = k.split(':');
      creatives.set(k, { key: k, platform: kind === 'meta' ? 'Meta' : 'Google', channel: kind === 'meta' ? 'Meta' : 'Google', id, name: `Unlisted ${kind} item ${id}`, status: 'UNKNOWN', stage: 'Consideration', stageWhy: 'Not in the creative list', preview: {}, copy: {}, inPlatformList: false });
    }
  }

  // Google campaign totals (to check creative-level numbers add up to the campaign).
  const googleCampaignTotals = new Map();
  for (const r of gCampDaily) add(googleCampaignTotals, r.campaign.id, r.segments.date, gm(r.metrics));

  // ---------- Triple Whale ----------
  const tw = twToMap(twDaily, creatives);

  // ---------- GA4 ----------
  const ga = new Map();
  const gaStats = { googleMatched: 0, googleUnmatched: 0, metaMatched: 0, metaUnmatched: 0, metaAmbiguous: 0, metaUntagged: 0 };
  const gaM = (r) => ({ sessions: r.sessions, engaged: r.engagedSessions, atc: r.addToCarts, checkouts: r.checkouts, purchases: r.ecommercePurchases, revenue: r.purchaseRevenue });
  const agByCampaignAndName = new Map([...creatives.values()].filter((c) => c.key.startsWith('pmax:')).map((c) => [`${c.campaignId}|${c.name}`, c.key]));
  for (const r of gaGoogle) {
    if (r.sessionGoogleAdsCampaignType === '(not set)' && r.sessionGoogleAdsCreativeId === '(not set)') continue;
    let key = null;
    if (r.sessionGoogleAdsCreativeId !== '(not set)' && creatives.has(`google:${r.sessionGoogleAdsCreativeId}`)) key = `google:${r.sessionGoogleAdsCreativeId}`;
    else if (agByCampaignAndName.has(`${r.sessionGoogleAdsCampaignId}|${r.sessionGoogleAdsAdGroupName}`)) key = agByCampaignAndName.get(`${r.sessionGoogleAdsCampaignId}|${r.sessionGoogleAdsAdGroupName}`);
    if (key) { add(ga, key, gaDate(r.date), gaM(r)); gaStats.googleMatched += r.sessions; } else gaStats.googleUnmatched += r.sessions;
  }
  const metaByName = new Map();
  for (const c of creatives.values()) if (c.platform === 'Meta') metaByName.set(c.name, [...(metaByName.get(c.name) || []), c.key]);
  const isMetaPaid = (r) => /facebook|instagram|^ig$|^fb$|meta/i.test(r.sessionSource) && /paid|cpc|ppc/i.test(r.sessionMedium);
  for (const r of gaUtm) {
    if (!isMetaPaid(r)) continue;
    const keys = metaByName.get(r.sessionManualAdContent);
    if (r.sessionManualAdContent === '(not set)' || !r.sessionManualAdContent) gaStats.metaUntagged += r.sessions;
    else if (!keys) gaStats.metaUnmatched += r.sessions;
    else {
      // Names can repeat: use the UTM campaign name to tell same-named ads apart.
      const pick = keys.length === 1 ? keys : keys.filter((k) => creatives.get(k).campaign === r.sessionCampaignName);
      if (pick.length === 1) { add(ga, pick[0], gaDate(r.date), gaM(r)); gaStats.metaMatched += r.sessions; } else gaStats.metaAmbiguous += r.sessions;
    }
  }
  for (const [name, keys] of metaByName) if (keys.length > 1) for (const k of keys) creatives.get(k).sharedName = keys.length;

  // Video previews: YouTube thumbnail when no image asset exists.
  for (const c of creatives.values()) {
    const yt = (c.preview?.videos || []).find((v) => v.youtubeId);
    if (yt) { c.preview.youtubeId = yt.youtubeId; if (!c.preview.image) c.preview.image = `${config.hosts.ytThumbs}/vi/${yt.youtubeId}/hqdefault.jpg`; }
    c.inGa4 = ga.has(c.key);
    c.inTripleWhale = tw.map.has(c.key);
  }

  // ---------- Data range ----------
  let dataStart = null; let lastSeen = null;
  for (const byDate of platform.values()) for (const [d, m] of byDate) if (m.spend || m.impressions) { if (!dataStart || d < dataStart) dataStart = d; if (!lastSeen || d > lastSeen) lastSeen = d; }
  dataStart = dataStart || addDays(dataThrough, -69);
  // If the APIs' 'today' runs ahead of the data (e.g. data loaded weekly), end at the last day that has data.
  const apiThrough = dataThrough;
  if (lastSeen && lastSeen < dataThrough) dataThrough = lastSeen;
  const weeks = completeWeeks(dataStart, dataThrough);

  // Creative lifetime facts (first/last day with delivery).
  for (const c of creatives.values()) {
    const byDate = platform.get(c.key);
    if (!byDate) { c.firstDay = null; c.lastDay = null; continue; }
    const days = [...byDate.entries()].filter(([, m]) => m.spend || m.impressions).map(([d]) => d).sort();
    c.firstDay = days[0] || null; c.lastDay = days[days.length - 1] || null;
  }

  const sources = {
    meta: { name: 'Meta Marketing API', account: acct ? `${acct.name} (${config.meta.account})` : config.meta.account, currency: acct?.currency, timezone: acct?.timezone_name, reports: [...seenMeta] },
    google: { name: 'Google Ads API', account: gCustomer ? `${gCustomer.descriptiveName} (${gCustomer.id})` : config.google.customer, currency: gCustomer?.currencyCode, timezone: gCustomer?.timeZone, reports: [...seenGoogle], conversionActions: gConvActions.map((r) => r.conversionAction) },
    tripleWhale: { name: 'Triple Whale', account: config.tw.shop, unmatched: tw.unmatched },
    ga4: { name: 'Google Analytics 4', account: gaProp ? `${gaProp.displayName} (${config.ga4.property})` : config.ga4.property, timezone: gaProp?.timeZone, match: gaStats },
  };

  return {
    builtAt: new Date().toISOString(), buildMs: Date.now() - started, label: config.label,
    apiThrough, timezone: tz, currency: acct?.currency || gCustomer?.currencyCode || 'GBP', dataStart, dataThrough, accountToday: metaToday, weeks,
    channels: [...CHANNELS, ...new Set([...creatives.values()].map((c) => c.channel).filter((ch) => !CHANNELS.includes(ch)))], stages: STAGES, status, sources,
    twModels: (twModels || []).map((r) => ({ model: r.model, window: r.attribution_window })),
    creatives, platform, tw: new Map([[`${DEFAULT_MODEL.model}|${DEFAULT_MODEL.window}`, tw.map]]), ga, googleCampaignTotals,
  };
}

/** Triple Whale rows -> per-creative daily map (Meta by ad ID, Google by ad ID, PMax by asset group). */
export function twToMap(rows, creatives) {
  const map = new Map();
  const unmatched = { spend: 0, revenue: 0, rows: 0 };
  for (const r of rows || []) {
    let key = null;
    if (r.channel === 'facebook-ads' && r.ad_id) key = `meta:${r.ad_id}`;
    else if (r.channel === 'google-ads' && r.ad_id) key = `google:${r.ad_id}`;
    else if (r.channel === 'google-ads' && r.adset_id && creatives.has(`pmax:${r.adset_id}`)) key = `pmax:${r.adset_id}`;
    if (!key || !creatives.has(key)) { unmatched.spend += num(r.spend); unmatched.revenue += num(r.revenue); unmatched.rows += 1; continue; }
    add(map, key, r.event_date, {
      spend: num(r.spend), orders: num(r.orders), revenue: num(r.revenue), ncOrders: num(r.nc_orders), ncRevenue: num(r.nc_revenue),
      sessions: num(r.sessions), atc: num(r.atc), checkouts: num(r.checkouts), bookings: num(r.bookings), enquiries: num(r.enquiries),
      chConv: num(r.ch_conv), chValue: num(r.ch_value),
    });
  }
  return { map, unmatched };
}

export { mondayOf };
