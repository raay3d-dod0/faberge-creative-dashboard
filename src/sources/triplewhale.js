// Triple Whale reader: the SQL endpoint over the pixel_joined_tvf table (attribution per ad, per day).
import { config } from '../config.js';
import { request } from '../http.js';

async function sql(query, start, end) {
  const res = await request(`${config.hosts.tripleWhale}/api/v2/orcabase/api/sql`, {
    method: 'POST',
    headers: { 'x-api-key': config.tw.key },
    body: { shopId: config.tw.shop, query, period: { startDate: start, endDate: end } },
    label: 'Triple Whale',
  });
  if (res.success === false) throw new Error(`Triple Whale SQL: ${res.message}`);
  return res.data || [];
}

const esc = (s) => String(s).replace(/'/g, "''");

export const tripleWhale = {
  sql,
  async models(start, end) {
    return sql(`SELECT model, attribution_window, count(*) AS n FROM pixel_joined_tvf WHERE event_date BETWEEN '${start}' AND '${end}' GROUP BY model, attribution_window ORDER BY model, attribution_window`, start, end);
  },
  /** One row per day per ad (or per asset group / campaign where the ad ID is empty) for one attribution model + window. */
  async daily(start, end, model, window) {
    return sql(`SELECT event_date, channel, campaign_id, adset_id, ad_id,
        sum(spend) AS spend, sum(impressions) AS impressions, sum(clicks) AS clicks,
        sum(orders_quantity) AS orders, sum(order_revenue) AS revenue,
        sum(new_customer_orders) AS nc_orders, sum(new_customer_order_revenue) AS nc_revenue,
        sum(sessions) AS sessions, sum(add_to_carts) AS atc, sum(checkouts) AS checkouts,
        sum(channel_reported_conversions) AS ch_conv, sum(channel_reported_conversion_value) AS ch_value,
        sum(appointment_embedded_conversion) + sum(appointment_popup_conversion) AS bookings,
        sum(bespoke_enquiries_conversion) + sum(contact_enquiries_conversion) + sum(callbacks_conversion) + sum(whatsapp_contacts_conversion) AS enquiries
      FROM pixel_joined_tvf
      WHERE event_date BETWEEN '${start}' AND '${end}' AND model = '${esc(model)}' AND attribution_window = '${esc(window)}'
        AND channel IN ('facebook-ads', 'google-ads')
      GROUP BY event_date, channel, campaign_id, adset_id, ad_id`, start, end);
  },
  async shopSummary(start, end) {
    return request(`${config.hosts.tripleWhale}/api/v2/summary-page/get-data`, {
      method: 'POST', headers: { 'x-api-key': config.tw.key },
      body: { shopDomain: config.tw.shop, period: { start, end }, todayHour: 25 }, label: 'Triple Whale summary',
    });
  },
};
