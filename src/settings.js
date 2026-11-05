// Settings that can be changed from the dashboard: data connection keys and the optional AI summary provider.
// Values are written to .env (never sent back to the browser in full) and applied to the running process.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { meta } from './sources/meta.js';
import { google } from './sources/google.js';
import { tripleWhale } from './sources/triplewhale.js';
import { ga4 } from './sources/ga4.js';

const envFile = path.join(config.root, '.env');

/** Each connection setting: where it lives in config, whether it is a secret, and which API call proves it works. */
export const CONNECTIONS = [
  { key: 'META_TOKEN', label: 'Meta access token', group: 'Meta Marketing API', secret: true, apply: (v) => { config.meta.token = v; }, test: () => meta.account() },
  { key: 'META_ACCOUNT', label: 'Meta ad account', group: 'Meta Marketing API', secret: false, apply: (v) => { config.meta.account = v; }, test: () => meta.account() },
  { key: 'GOOGLE_TOKEN', label: 'Google OAuth token (Ads + GA4)', group: 'Google Ads API', secret: true, apply: (v) => { config.google.token = v; }, test: () => google.customer() },
  { key: 'GOOGLE_DEV_TOKEN', label: 'Google Ads developer token', group: 'Google Ads API', secret: true, apply: (v) => { config.google.devToken = v; }, test: () => google.customer() },
  { key: 'GOOGLE_CUSTOMER', label: 'Google Ads customer ID', group: 'Google Ads API', secret: false, apply: (v) => { config.google.customer = v; }, test: () => google.customer() },
  { key: 'GOOGLE_MANAGER', label: 'Google Ads manager (login customer)', group: 'Google Ads API', secret: false, apply: (v) => { config.google.manager = v; }, test: () => google.customer() },
  { key: 'TW_KEY', label: 'Triple Whale API key', group: 'Triple Whale', secret: true, apply: (v) => { config.tw.key = v; }, test: () => tripleWhale.models('2026-01-01', '2026-01-07') },
  { key: 'TW_SHOP', label: 'Triple Whale shop', group: 'Triple Whale', secret: false, apply: (v) => { config.tw.shop = v; }, test: () => tripleWhale.models('2026-01-01', '2026-01-07') },
  { key: 'GA4_PROPERTY', label: 'GA4 property ID', group: 'Google Analytics 4', secret: false, apply: (v) => { config.ga4.property = v; }, test: () => ga4.property() },
];
const current = (c) => ({ META_TOKEN: config.meta.token, META_ACCOUNT: config.meta.account, GOOGLE_TOKEN: config.google.token, GOOGLE_DEV_TOKEN: config.google.devToken, GOOGLE_CUSTOMER: config.google.customer, GOOGLE_MANAGER: config.google.manager, TW_KEY: config.tw.key, TW_SHOP: config.tw.shop, GA4_PROPERTY: config.ga4.property })[c.key];

export const mask = (v) => (v ? `••••${String(v).slice(-4)}` : '');

/** AI providers the summary can use. Each is a plain HTTPS call; no SDKs. */
export const PROVIDERS = {
  anthropic: { label: 'Anthropic Claude', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], keyHint: 'sk-ant-…', url: 'https://api.anthropic.com' },
  openai: { label: 'OpenAI', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'], keyHint: 'sk-…', url: 'https://api.openai.com/v1' },
  gemini: { label: 'Google Gemini', models: ['gemini-2.5-pro', 'gemini-2.5-flash'], keyHint: 'AIza…', url: 'https://generativelanguage.googleapis.com' },
  mistral: { label: 'Mistral', models: ['mistral-large-latest', 'mistral-small-latest'], keyHint: '…', url: 'https://api.mistral.ai/v1' },
  groq: { label: 'Groq', models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'], keyHint: 'gsk_…', url: 'https://api.groq.com/openai/v1' },
  openrouter: { label: 'OpenRouter', models: ['anthropic/claude-sonnet-4.5', 'openai/gpt-5', 'google/gemini-2.5-pro'], keyHint: 'sk-or-…', url: 'https://openrouter.ai/api/v1' },
  azure: { label: 'Azure OpenAI', models: ['gpt-5', 'gpt-4.1'], keyHint: 'Azure key', url: 'https://<resource>.openai.azure.com', needsUrl: true },
  ollama: { label: 'Ollama (local, no key)', models: ['llama3.2', 'qwen2.5', 'mistral'], keyHint: 'not needed', url: 'http://localhost:11434', needsUrl: true, noKey: true },
};
export const ai = { provider: process.env.AI_PROVIDER || '', apiKey: process.env.AI_API_KEY || '', model: process.env.AI_MODEL || '', baseUrl: process.env.AI_BASE_URL || '', enabled: process.env.AI_ENABLED === '1' };

export function readOnlyFs() { try { fs.accessSync(config.root, fs.constants.W_OK); return false; } catch { return true; } }

/** Write KEY=value into .env, keeping everything else. */
export function writeEnv(key, value) {
  if (!/^[A-Z0-9_]+$/.test(key)) throw new Error('Invalid setting name.');
  if (/[\r\n\0]/.test(String(value))) throw new Error('Invalid value.');
  let text = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
  const line = `${key}=${value}`;
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  text = re.test(text) ? text.replace(re, () => line) : `${text.replace(/\n?$/, '\n')}${line}\n`;
  fs.writeFileSync(envFile, text, { mode: 0o600 });
  process.env[key] = value;
}

export function settingsView(status) {
  const groups = {};
  for (const c of CONNECTIONS) { (groups[c.group] ||= []).push({ key: c.key, label: c.label, secret: c.secret, set: !!current(c), value: c.secret ? mask(current(c)) : (current(c) || '') }); }
  return {
    readOnly: readOnlyFs(), sandboxBase: config.hosts.meta.replace('/graph.facebook.com', ''),
    connections: Object.entries(groups).map(([group, items]) => ({ group, items })),
    status,
    ai: { provider: ai.provider, model: ai.model, baseUrl: ai.baseUrl, enabled: ai.enabled, keySet: !!ai.apiKey, key: mask(ai.apiKey), providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, ...p })) },
  };
}

/** Try a new connection value: apply, call the probe, revert on failure. Returns the probe result. */
export async function testConnection(key, value, keep = false) {
  const c = CONNECTIONS.find((x) => x.key === key); if (!c) throw new Error(`Unknown setting ${key}`);
  if (!value || value.length > 2000 || /[^\x21-\x7e]/.test(value)) throw new Error('Value must be printable characters without spaces.');
  const before = current(c); c.apply(value);
  try { const t = Date.now(); const r = await c.test(); if (!keep) c.apply(before); return { ok: true, ms: Date.now() - t, sample: summarise(r) }; } catch (e) { c.apply(before); throw e; }
}
const summarise = (r) => { if (!r) return null; if (Array.isArray(r)) return `${r.length} rows`; const o = r.name || r.descriptive_name || r.displayName || r.id; return o ? String(o) : 'ok'; };

export async function saveConnection(key, value) {
  if (readOnlyFs()) throw new Error('This deployment has a read-only file system. Set the value as an environment variable in the hosting dashboard, then redeploy.');
  const r = await testConnection(key, value, true);
  writeEnv(key, value);
  return r;
}

// ---------------------------------------------------------------- AI
async function post(url, headers, body, label) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) throw new Error(`${label}: the provider tried to redirect; refused.`);
    const text = await res.text(); let json; try { json = JSON.parse(text); } catch { json = {}; }
    if (!res.ok) { const m = typeof json?.error?.message === 'string' ? json.error.message : typeof json?.error === 'string' ? json.error : 'request failed'; throw new Error(`${label} ${res.status}: ${String(m).slice(0, 160)}`); }
    return json;
  } finally { clearTimeout(t); }
}

/** One call: system + user prompt in, text out. Provider differences are kept here. */
/** Only the provider's own host, or for Azure / Ollama a host that matches their pattern. Blocks sending keys anywhere else. */
export function checkBaseUrl(provider, baseUrl) {
  const p = PROVIDERS[provider]; if (!p) throw new Error('Choose an AI provider first.');
  if (!baseUrl) return p.url;
  let u; try { u = new URL(baseUrl); } catch { throw new Error('Base URL is not a valid URL.'); }
  const h = u.hostname.toLowerCase();
  if (provider === 'azure') { if (u.protocol !== 'https:' || !/\.openai\.azure\.com$/.test(h)) throw new Error('Azure base URL must be https://<resource>.openai.azure.com'); }
  else if (provider === 'ollama') { if (u.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]', '::1'].includes(h) || (u.port || '80') !== '11434') throw new Error('Ollama base URL must be http://localhost:11434'); return 'http://localhost:11434'; }
  else { const official = new URL(p.url).hostname; if (u.protocol !== 'https:' || h !== official) throw new Error(`${p.label} is only called at ${p.url}.`); }
  return `${u.origin}${u.pathname.replace(/\/$/, '')}`;
}
export async function complete(s, system, user, maxTokens = 1200) {
  const p = PROVIDERS[s.provider]; if (!p) throw new Error('Choose an AI provider first.');
  if (!p.noKey && !s.apiKey) throw new Error('Add the provider API key first.');
  if (s.model && !/^[A-Za-z0-9._:\/-]{1,80}$/.test(s.model)) throw new Error('Model id has unexpected characters.');
  const model = s.model || p.models[0]; const base = checkBaseUrl(s.provider, s.baseUrl);
  if (s.provider === 'anthropic') {
    const r = await post(`${base}/v1/messages`, { 'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' }, { model, max_tokens: maxTokens, system, fallbacks: 'default', messages: [{ role: 'user', content: user }] }, 'Anthropic');
    if (r.stop_reason === 'refusal') throw new Error(`Claude declined this request${r.stop_details?.explanation ? `: ${r.stop_details.explanation}` : ''}.`);
    return { text: (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim(), model: r.model || model, usage: r.usage };
  }
  if (s.provider === 'gemini') {
    const r = await post(`${base}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(s.apiKey)}`, {}, { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens } }, 'Gemini');
    return { text: (r.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('').trim(), model, usage: r.usageMetadata };
  }
  // OpenAI-compatible chat completions: OpenAI, Mistral, Groq, OpenRouter, Ollama, Azure OpenAI.
  let url = `${base}/chat/completions`; const headers = { Authorization: `Bearer ${s.apiKey}` };
  if (s.provider === 'azure') { url = `${base}/openai/deployments/${model}/chat/completions?api-version=2024-10-21`; delete headers.Authorization; headers['api-key'] = s.apiKey; }
  if (s.provider === 'ollama') { url = `${base}/v1/chat/completions`; delete headers.Authorization; }
  if (s.provider === 'openrouter') { headers['HTTP-Referer'] = 'https://faberge-creative-dashboard'; headers['X-Title'] = 'Faberge creative dashboard'; }
  const r = await post(url, headers, { model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, p.label);
  return { text: (r.choices?.[0]?.message?.content || '').trim(), model: r.model || model, usage: r.usage };
}

export async function saveAi(next) {
  if (readOnlyFs()) throw new Error('This deployment has a read-only file system. Set AI_PROVIDER, AI_API_KEY, AI_MODEL, AI_BASE_URL and AI_ENABLED as environment variables instead.');
  if (next.provider && !PROVIDERS[next.provider]) throw new Error('Unknown provider.');
  const s = { ...ai, ...next };
  const destinationChanged = (next.provider || '') !== (ai.provider || '') || (next.baseUrl || '') !== (ai.baseUrl || '');
  if (next.apiKey === undefined) { s.apiKey = destinationChanged ? '' : ai.apiKey; }
  if (s.provider && !PROVIDERS[s.provider].noKey && !s.apiKey) throw new Error(destinationChanged ? 'Enter the API key again: the provider or base URL changed, and the stored key is never reused for a new destination.' : 'Add the provider API key first.');
  if (s.provider) await complete(s, 'Reply with the single word OK.', 'Connection test.', 8);
  Object.assign(ai, s);
  writeEnv('AI_PROVIDER', s.provider || ''); writeEnv('AI_MODEL', s.model || ''); writeEnv('AI_BASE_URL', s.baseUrl || ''); writeEnv('AI_ENABLED', s.enabled ? '1' : '0');
  if (next.apiKey !== undefined || destinationChanged) writeEnv('AI_API_KEY', s.apiKey || '');
  return { ok: true };
}

const BASE = `You help Fabergé's marketing team read their paid-creative dashboard. You are given the exact numbers a section of the dashboard shows, as JSON. Use only those numbers; never invent figures, never claim causes the data cannot show, and say when a sample is too small to trust. Plain English for a marketer. No headings, no bullet lists, no markdown. Say "sandbox data" once.`;
const KINDS = {
  report: `${BASE} Write 120-180 words: what happened this period, which creatives work at which funnel stage, where people drop off, and what to do this week.`,
  overview: `${BASE} Write 70-110 words on the period as a whole: spend and results against the comparison, which channel carried the spend and whether its efficiency held, and the one number a marketer should look at first.`,
  stages: `${BASE} Write 70-110 words on which creatives work at which funnel stage. Each stage is judged on its own metric (CPM for awareness, CTR for consideration, Triple Whale ROAS for conversion). Name the strongest and weakest per stage and what that suggests, without comparing across stages.`,
  funnel: `${BASE} Write 60-100 words on where people drop off between impression and purchase: the largest drop, how step rates moved against the comparison, and what the revenue-versus-spend line means.`,
  creatives: `${BASE} Write 70-110 words on this table of creatives: where the spend concentrates, which creatives stand out for better or worse on the key metrics, and which flags (fatigue, no orders, small sample) matter most.`,
  attribution: `${BASE} Write 80-120 words on how order credit moves between channels across the Triple Whale attribution models. If the click-based models credit the same orders to the same ads, say plainly that every order had a single paid click and no channel can be called an opener or closer. Explain what Total Impact adds. Flag small samples.`,
  creative: `${BASE} Write 70-110 words on this one creative: how it did in the period against the comparison, its weekly trend, how it compares with its own funnel stage, any flags, and the single next step the rules suggest. Refer to it by name.`,
};
const cache = new Map();
const recent = [];
export async function summary(facts, kind = 'report') {
  const SYSTEM = KINDS[kind] || KINDS.report;
  if (!ai.enabled || !ai.provider) throw new Error('AI summary is switched off. Turn it on in Settings.');
  if (!facts || typeof facts !== 'object' || Array.isArray(facts) || JSON.stringify(facts).length > 20000) throw new Error('Report facts are missing or too large.');
  const now = Date.now(); while (recent.length && recent[0] < now - 60000) recent.shift(); if (recent.length >= 10) throw new Error('Too many AI requests in a minute; try again shortly.'); recent.push(now);
  const key = JSON.stringify([ai.provider, ai.model, kind, facts]); if (cache.has(key)) return cache.get(key);
  const r = await complete(ai, SYSTEM, `Numbers shown in this section (JSON):\n${JSON.stringify(facts, null, 1)}`, 700);
  const out = { text: r.text, provider: PROVIDERS[ai.provider].label, model: r.model, at: new Date().toISOString() };
  if (cache.size > 50) cache.clear(); cache.set(key, out); return out;
}
