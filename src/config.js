// Loads settings from environment variables (or a local .env file that is never committed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const env = (k, d) => (process.env[k] ?? d);
const base = env('SANDBOX_BASE', 'https://api.aimk.tech').replace(/\/$/, '');

export const config = {
  root,
  port: Number(env('PORT', 3000)),
  // Every API host is reached through the sandbox prefix. Set SANDBOX_BASE='' to talk to the real APIs.
  hosts: {
    meta: `${base}/graph.facebook.com`,
    googleAds: `${base}/googleads.googleapis.com`,
    tripleWhale: `${base}/api.triplewhale.com`,
    ga4Data: `${base}/analyticsdata.googleapis.com`,
    ga4Admin: `${base}/analyticsadmin.googleapis.com`,
    ytThumbs: base ? `${base}/i.ytimg.com` : 'https://i.ytimg.com',
  },
  metaVersion: env('META_API_VERSION', 'v26.0'),
  googleAdsVersion: env('GOOGLE_ADS_API_VERSION', 'v24'),
  meta: { token: env('META_TOKEN'), account: env('META_ACCOUNT', 'act_7700000001') },
  google: {
    token: env('GOOGLE_TOKEN'),
    devToken: env('GOOGLE_DEV_TOKEN'),
    customer: env('GOOGLE_CUSTOMER', '7700000002'),
    manager: env('GOOGLE_MANAGER', '7700000001'),
  },
  tw: { key: env('TW_KEY'), shop: env('TW_SHOP', 'aimk-final-sandbox.myshopify.com') },
  ga4: { property: env('GA4_PROPERTY', '7700000003') },
  historyDays: Number(env('HISTORY_DAYS', 400)),
  refreshMinutes: Number(env('REFRESH_EVERY_MINUTES', env('REFRESH_MINUTES', 60))), // how often the local server reads the APIs and stores the result (the live site: hourly GitHub job)
  label: 'Sandbox data',
};

export function missingKeys() {
  const need = { META_TOKEN: config.meta.token, GOOGLE_TOKEN: config.google.token, GOOGLE_DEV_TOKEN: config.google.devToken, TW_KEY: config.tw.key };
  return Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
}
