// Rules that label each creative: channel, funnel stage, format, audience temperature, market, product.
// Every label keeps a short "why" so a marketer can see how it was decided.

export const STAGES = ['Awareness', 'Consideration', 'Conversion'];

const META_OBJECTIVE_STAGE = {
  OUTCOME_AWARENESS: 'Awareness', BRAND_AWARENESS: 'Awareness', REACH: 'Awareness', VIDEO_VIEWS: 'Awareness',
  OUTCOME_TRAFFIC: 'Consideration', OUTCOME_ENGAGEMENT: 'Consideration', LINK_CLICKS: 'Consideration', POST_ENGAGEMENT: 'Consideration',
  PAGE_LIKES: 'Consideration', MESSAGES: 'Consideration', OUTCOME_APP_PROMOTION: 'Consideration', APP_INSTALLS: 'Consideration',
  OUTCOME_LEADS: 'Conversion', LEAD_GENERATION: 'Conversion', OUTCOME_SALES: 'Conversion', CONVERSIONS: 'Conversion', PRODUCT_CATALOG_SALES: 'Conversion',
};

const GOOGLE_BIDDING_STAGE = {
  TARGET_CPM: 'Awareness', TARGET_IMPRESSION_SHARE: 'Awareness', CPM: 'Awareness', MANUAL_CPM: 'Awareness',
  TARGET_CPV: 'Consideration', MANUAL_CPV: 'Consideration', TARGET_SPEND: 'Consideration', MAXIMIZE_CLICKS: 'Consideration', MANUAL_CPC: 'Consideration',
  MAXIMIZE_CONVERSIONS: 'Conversion', MAXIMIZE_CONVERSION_VALUE: 'Conversion', TARGET_CPA: 'Conversion', TARGET_ROAS: 'Conversion',
};

export const GOOGLE_CHANNEL = {
  PERFORMANCE_MAX: 'Performance Max', DEMAND_GEN: 'Demand Gen', SHOPPING: 'Shopping', VIDEO: 'YouTube', SEARCH: 'Search', DISPLAY: 'Display',
};
export const CHANNELS = ['Meta', 'Performance Max', 'Demand Gen', 'Shopping', 'YouTube', 'Search'];

const nice = (s) => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** A stage word written in the campaign name is the team's own label, so it wins. */
function stageFromName(name) {
  const n = ` ${String(name || '').toLowerCase()} `;
  if (/\bawareness\b/.test(n)) return 'Awareness';
  if (/\bconsideration\b/.test(n)) return 'Consideration';
  if (/\bconversion\b|\bpurchases?\b|\bsales\b|\bleads?\b/.test(n)) return 'Conversion';
  return null;
}

export function metaStage(campaign) {
  const byName = stageFromName(campaign?.name);
  if (byName) return { stage: byName, why: `Campaign name says "${byName}"` };
  const s = META_OBJECTIVE_STAGE[campaign?.objective];
  if (s) return { stage: s, why: `Meta objective ${nice(campaign.objective.replace('OUTCOME_', ''))}` };
  return { stage: 'Consideration', why: 'Objective not recognised; defaulted' };
}

export function googleStage(campaign) {
  const type = campaign?.advertisingChannelType;
  if (type === 'SEARCH' || type === 'SHOPPING' || type === 'PERFORMANCE_MAX') {
    return { stage: 'Conversion', why: `${GOOGLE_CHANNEL[type]} captures active demand` };
  }
  const byName = stageFromName(campaign?.name);
  if (byName) return { stage: byName, why: `Campaign name says "${byName}"` };
  if (campaign?.advertisingChannelSubType === 'VIDEO_NON_SKIPPABLE') return { stage: 'Awareness', why: 'Non-skippable video' };
  if (campaign?.advertisingChannelSubType === 'VIDEO_ACTION') return { stage: 'Conversion', why: 'Video action campaign' };
  const s = GOOGLE_BIDDING_STAGE[campaign?.biddingStrategyType];
  if (s) return { stage: s, why: `Bidding: ${nice(campaign.biddingStrategyType)}` };
  return { stage: 'Consideration', why: 'Bidding not recognised; defaulted' };
}

/** TOF / MOF / BOF in the campaign name = who the ads are shown to (new vs warm audiences). */
export function audience(name) {
  const n = String(name || '');
  if (/\bTOF\b|prospecting/i.test(n)) return 'Prospecting';
  if (/\bMOF\b/i.test(n)) return 'Warm';
  if (/\bBOF\b|retargeting|remarketing|past purchasers|site visitors/i.test(n)) return 'Retargeting';
  return null;
}

export function metaFormat(ad) {
  const c = ad.creative || {};
  const ld = c.object_story_spec?.link_data;
  const vd = c.object_story_spec?.video_data;
  const name = `${ad.name} ${c.name || ''}`;
  if (c.object_story_spec?.template_data || /\bDPA\b|catalogue|catalog/i.test(name)) return 'Catalogue (DPA)';
  if (ld?.child_attachments?.length) return 'Carousel';
  if (c.asset_feed_spec) return 'Flexible / dynamic';
  if (c.video_id || vd || /video/i.test(c.object_type || '') || /\bvideo|\breel/i.test(name)) return 'Video';
  return 'Image';
}

const GOOGLE_FORMAT = {
  RESPONSIVE_SEARCH_AD: 'Responsive search ad', SHOPPING_PRODUCT_AD: 'Shopping product ad', VIDEO_AD: 'Video (in-stream)',
  VIDEO_RESPONSIVE_AD: 'Video responsive', DEMAND_GEN_VIDEO_RESPONSIVE_AD: 'Demand Gen video', DEMAND_GEN_MULTI_ASSET_AD: 'Demand Gen image',
  DEMAND_GEN_PRODUCT_AD: 'Demand Gen product', DEMAND_GEN_CAROUSEL_AD: 'Demand Gen carousel', RESPONSIVE_DISPLAY_AD: 'Responsive display',
};
export const googleFormat = (type) => GOOGLE_FORMAT[type] || nice(type);

/** What the creative features, read from where it sends people. */
export function productFromUrl(url) {
  if (!url) return null;
  try {
    const p = new URL(url).pathname.replace(/\/$/, '');
    if (!p) return 'Homepage';
    const parts = p.split('/').filter(Boolean);
    const last = decodeURIComponent(parts[parts.length - 1]).replace(/[-_]+/g, ' ');
    const label = last.length <= 4 ? last.toUpperCase() : last.replace(/\b\w/g, (c) => c.toUpperCase());
    if (parts[0] === 'collections') return `${label} (collection)`;
    if (parts[0] === 'products') return `${label} (product)`;
    if (parts[0] === 'pages') return `${label} (page)`;
    return label;
  } catch { return null; }
}

const COUNTRY = { GB: 'UK', US: 'USA', AE: 'UAE', IE: 'Ireland', FR: 'France', DE: 'Germany', CA: 'Canada', CH: 'Switzerland', IT: 'Italy', ES: 'Spain', HK: 'Hong Kong', SG: 'Singapore', SA: 'Saudi Arabia', QA: 'Qatar', AU: 'Australia', JP: 'Japan', CN: 'China', IN: 'India', NL: 'Netherlands' };
export const countryName = (code) => COUNTRY[code] || code;

export function metaMarket(adset, campaign) {
  const g = adset?.targeting?.geo_locations;
  if (g?.cities?.length) return g.cities.map((c) => `${c.name}`).join(', ');
  if (g?.regions?.length && !g?.countries?.length) return g.regions.map((r) => r.name).join(', ');
  if (g?.countries?.length) return g.countries.map(countryName).join(', ');
  const m = String(campaign?.name || '').match(/\b(UK London|UK|USA|US|UAE|EU|Europe|Global)\b/);
  return m ? m[1] : 'Unknown';
}

export function nameMarket(name, fallback = 'Unknown') {
  const m = String(name || '').match(/\b(UK London|UK|USA|US|UAE|EU|Europe|Global)\b/);
  return m ? m[1] : fallback;
}
