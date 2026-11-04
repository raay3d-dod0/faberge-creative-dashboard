// Google Ads API (REST, GAQL) reader, through the sandbox host.
import { config } from '../config.js';
import { request } from '../http.js';

async function search(query) {
  const u = `${config.hosts.googleAds}/${config.googleAdsVersion}/customers/${config.google.customer}/googleAds:search`;
  const headers = {
    Authorization: `Bearer ${config.google.token}`,
    'developer-token': config.google.devToken,
    'login-customer-id': config.google.manager,
  };
  const rows = [];
  let pageToken;
  const seen = new Set();
  do {
    const res = await request(u, { method: 'POST', headers, body: { query, ...(pageToken ? { pageToken } : {}) }, label: 'Google Ads' });
    rows.push(...(res.results || []));
    pageToken = res.nextPageToken;
    if (pageToken && seen.has(pageToken)) break;
    if (pageToken) seen.add(pageToken);
  } while (pageToken);
  return rows;
}

const range = (s, e) => `segments.date BETWEEN '${s}' AND '${e}'`;
const AD_METRICS = 'metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.video_trueview_views, metrics.engagements, metrics.interactions';

export const google = {
  search,
  async customer() {
    const r = await search('SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer');
    return r[0]?.customer;
  },
  campaigns: () => search('SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.advertising_channel_sub_type, campaign.bidding_strategy_type, campaign_budget.amount_micros FROM campaign'),
  ads: () => search(`SELECT campaign.id, ad_group.id, ad_group.name, ad_group.status, ad_group_ad.status, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.ad.type, ad_group_ad.ad.final_urls,
    ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions,
    ad_group_ad.ad.video_ad.video.asset, ad_group_ad.ad.video_responsive_ad.videos, ad_group_ad.ad.video_responsive_ad.headlines,
    ad_group_ad.ad.demand_gen_video_responsive_ad.videos, ad_group_ad.ad.demand_gen_video_responsive_ad.headlines, ad_group_ad.ad.demand_gen_video_responsive_ad.descriptions,
    ad_group_ad.ad.demand_gen_multi_asset_ad.marketing_images, ad_group_ad.ad.demand_gen_multi_asset_ad.headlines, ad_group_ad.ad.demand_gen_multi_asset_ad.descriptions,
    ad_group_ad.ad.demand_gen_product_ad.headline FROM ad_group_ad`),
  assetGroups: () => search('SELECT campaign.id, asset_group.id, asset_group.name, asset_group.status, asset_group.final_urls FROM asset_group'),
  assetGroupAssets: () => search('SELECT asset_group.id, asset_group_asset.field_type, asset.id, asset.name, asset.type, asset.image_asset.full_size.url, asset.youtube_video_asset.youtube_video_id, asset.text_asset.text FROM asset_group_asset'),
  assets: () => search('SELECT asset.id, asset.name, asset.type, asset.image_asset.full_size.url, asset.youtube_video_asset.youtube_video_id, asset.youtube_video_asset.youtube_video_title FROM asset'),
  conversionActions: () => search('SELECT conversion_action.id, conversion_action.name, conversion_action.category, conversion_action.type, conversion_action.primary_for_goal, conversion_action.status FROM conversion_action'),

  adDaily: (s, e) => search(`SELECT segments.date, ad_group_ad.ad.id, campaign.id, ${AD_METRICS} FROM ad_group_ad WHERE ${range(s, e)}`),
  adConvDaily: (s, e) => search(`SELECT segments.date, ad_group_ad.ad.id, segments.conversion_action_name, segments.conversion_action_category, metrics.all_conversions, metrics.all_conversions_value FROM ad_group_ad WHERE ${range(s, e)}`),
  assetGroupDaily: (s, e) => search(`SELECT segments.date, asset_group.id, campaign.id, metrics.cost_micros, metrics.impressions, metrics.clicks FROM asset_group WHERE ${range(s, e)}`),
  assetGroupConvDaily: (s, e) => search(`SELECT segments.date, asset_group.id, segments.conversion_action_name, segments.conversion_action_category, metrics.all_conversions, metrics.all_conversions_value FROM asset_group WHERE ${range(s, e)}`),
  campaignDaily: (s, e) => search(`SELECT segments.date, campaign.id, metrics.cost_micros, metrics.impressions, metrics.clicks FROM campaign WHERE ${range(s, e)}`),
  products: (s, e) => search(`SELECT campaign.id, segments.product_item_id, segments.product_title, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.all_conversions, metrics.all_conversions_value FROM shopping_performance_view WHERE ${range(s, e)}`),
  geo: (s, e) => search(`SELECT campaign.id, geographic_view.country_criterion_id, geographic_view.location_type, metrics.cost_micros, metrics.impressions, metrics.clicks FROM geographic_view WHERE ${range(s, e)}`),
};
