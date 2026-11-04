// Meta Marketing API reader (same paths as graph.facebook.com, through the sandbox host).
import { config } from '../config.js';
import { request } from '../http.js';
import { chunks } from '../dates.js';

const base = () => `${config.hosts.meta}/${config.metaVersion}`;
const ALL_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED', 'DELETED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED', 'IN_PROCESS', 'WITH_ISSUES', 'PENDING_REVIEW', 'DISAPPROVED', 'PREAPPROVED', 'PENDING_BILLING_INFO'];
// Ad-level insights hide deleted / archived / 'with issues' ads unless every status is asked for explicitly.
const EVERY_AD = [{ field: 'ad.effective_status', operator: 'IN', value: ALL_STATUSES }];

function url(path, params = {}) {
  const u = new URL(`${base()}/${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  u.searchParams.set('access_token', config.meta.token);
  return u.toString();
}

/** Follows paging.next (or the 'after' cursor) until every row is read. */
async function getAll(path, params = {}) {
  const rows = [];
  let next = url(path, { limit: '500', ...params });
  const seen = new Set();
  while (next && !seen.has(next)) {
    seen.add(next);
    const res = await request(next, { label: `Meta ${path}` });
    rows.push(...(res.data || []));
    if (res.paging?.next) {
      // Keep requests on the configured host even if a page link points elsewhere.
      const n = new URL(res.paging.next);
      const b = new URL(base());
      next = `${b.origin}${b.pathname}${n.pathname.replace(/^.*?\/v\d+\.\d+/, '')}${n.search}`;
    } else next = null;
  }
  return rows;
}

export const meta = {
  async account() {
    return request(url(config.meta.account, { fields: 'name,currency,timezone_name,account_status' }), { label: 'Meta account' });
  },

  /** 'Today' as Meta sees it in the account time zone (end of date_preset=maximum). */
  async lastDate() {
    const res = await request(url(`${config.meta.account}/insights`, { level: 'account', date_preset: 'maximum', fields: 'spend' }), { label: 'Meta range' });
    return res.data?.[0]?.date_stop || null;
  },

  async campaigns() {
    return getAll(`${config.meta.account}/campaigns`, {
      fields: 'id,name,objective,status,effective_status,daily_budget,lifetime_budget,start_time,stop_time,buying_type',
      filtering: [{ field: 'effective_status', operator: 'IN', value: ALL_STATUSES }],
    });
  },

  async adsets() {
    return getAll(`${config.meta.account}/adsets`, {
      fields: 'id,name,campaign_id,optimization_goal,status,effective_status,daily_budget,lifetime_budget,targeting{geo_locations}',
      filtering: [{ field: 'effective_status', operator: 'IN', value: ALL_STATUSES }],
    });
  },

  async ads() {
    return getAll(`${config.meta.account}/ads`, {
      fields: 'id,name,status,effective_status,adset_id,campaign_id,created_time,creative{id,name,object_type,thumbnail_url,image_url,video_id,title,body,call_to_action_type,object_story_spec,asset_feed_spec}',
      filtering: [{ field: 'effective_status', operator: 'IN', value: ALL_STATUSES }],
    });
  },

  async customConversions() {
    try {
      return await getAll(`${config.meta.account}/customconversions`, { fields: 'id,name,custom_event_type' });
    } catch { return []; }
  },

  /** One row per ad per day. */
  async dailyAdInsights(start, end) {
    const fields = 'ad_id,ad_name,campaign_id,adset_id,spend,impressions,clicks,inline_link_clicks,actions,action_values,video_play_actions,video_p100_watched_actions';
    const rows = [];
    for (const [s, e] of chunks(start, end, 31)) {
      rows.push(...await getAll(`${config.meta.account}/insights`, { level: 'ad', time_increment: '1', time_range: { since: s, until: e }, fields, filtering: EVERY_AD }));
    }
    return rows;
  },

  /** Reach and frequency are not additive: ask Meta for the exact period. */
  async periodReach(start, end) {
    return getAll(`${config.meta.account}/insights`, { level: 'ad', time_range: { since: start, until: end }, fields: 'ad_id,reach,frequency,impressions', filtering: EVERY_AD });
  },

  /** Weekly reach/frequency per ad (time_increment=7 from a Monday). */
  async weeklyReach(start, end) {
    return getAll(`${config.meta.account}/insights`, { level: 'ad', time_increment: '7', time_range: { since: start, until: end }, fields: 'ad_id,reach,frequency,impressions,clicks', filtering: EVERY_AD });
  },

  async breakdown(start, end, breakdowns, level = 'ad') {
    return getAll(`${config.meta.account}/insights`, {
      level, time_range: { since: start, until: end }, breakdowns, filtering: EVERY_AD,
      fields: 'ad_id,campaign_id,spend,impressions,reach,clicks,inline_link_clicks,actions,action_values',
    });
  },
};
