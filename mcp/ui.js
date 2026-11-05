// MCP Apps (SEP-1865) UI resource: one self-contained HTML page that hosts such as Claude and ChatGPT draw inline
// when any of our tools returns. The page reuses the dashboard's chart code and logos, inlined, because the host's
// sandbox only allows scripts, styles and images that ship inside the page (plus the image host we declare below).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

export const APP_URI = 'ui://faberge-dashboard/app.html';
export const APP_MIME = 'text/html;profile=mcp-app';
const origin = (u) => { try { return new URL(u).origin; } catch { return null; } };
/** Creative previews are images on the sandbox host (and YouTube thumbnails); declared so the host's CSP allows them. */
export const APP_META = { ui: { prefersBorder: true, csp: { resourceDomains: [...new Set([origin(config.hosts.meta), origin(config.hosts.ytThumbs)].filter(Boolean))] } } };
const DASHBOARD_URL = (process.env.DASHBOARD_URL || 'https://faberge-creative-dashboard.vercel.app').replace(/\/$/, '');

const dataUri = (file, mime) => `data:${mime};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
let cached = null;
export function appHtml() {
  if (cached) return cached;
  const charts = fs.readFileSync(path.join(root, 'public/js/charts.js'), 'utf8').replace(/^export\s+/gm, '');
  const logos = { meta: dataUri('public/logos/meta.svg', 'image/svg+xml'), google: dataUri('public/logos/google-ads.svg', 'image/svg+xml'), youtube: dataUri('public/logos/youtube.webp', 'image/webp') };
  cached = fs.readFileSync(path.join(here, 'app.html'), 'utf8')
    .replace('/*__CHARTS__*/', () => charts)
    .replace('"__LOGOS__"', () => JSON.stringify(logos))
    .replace('"__DASHBOARD_URL__"', () => JSON.stringify(DASHBOARD_URL));
  return cached;
}
export const appResource = () => ({ uri: APP_URI, name: 'faberge-dashboard-app', title: 'Fabergé creative dashboard (Sandbox data)', description: 'Interactive view for every tool: KPIs, creatives, one creative, funnel, stage winners, groups, attribution and the weekly report.', mimeType: APP_MIME, _meta: APP_META });
