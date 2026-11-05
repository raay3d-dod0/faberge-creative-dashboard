// Small fetch wrapper: timeout, retries on 429/5xx and on rate limits sent as 400s, readable errors (never logs tokens).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Meta reports throttling as HTTP 400 with these codes ("too many calls from this ad-account"); Google uses RESOURCE_EXHAUSTED.
const RATE_CODES = new Set([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80014]);
const isRateLimited = (status, json, msg) => status === 429 || RATE_CODES.has(Number(json?.error?.code)) || /too many (calls|requests)|rate.?limit|RESOURCE_EXHAUSTED|try again later|wait a bit/i.test(String(msg || ''));
// Waits stay under ~40 s in total so a first load still fits a 60 s serverless limit.
const RATE_WAITS = [3000, 6000, 12000, 18000];

export async function request(url, { method = 'GET', headers = {}, body, timeoutMs = 60000, retries = 3, label = 'api' } = {}) {
  let lastErr; let rateHits = 0;
  for (let attempt = 0; attempt <= Math.max(retries, RATE_WAITS.length); attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const text = await res.text();
      let json;
      try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
      if (res.ok) return json;
      const msg = json?.error?.message || json?.message || text.slice(0, 300);
      lastErr = new Error(`${label} ${res.status}: ${msg}`);
      lastErr.status = res.status;
      lastErr.body = json;
      lastErr.rateLimited = isRateLimited(res.status, json, msg);
      if (!lastErr.rateLimited && res.status < 500) throw lastErr;
    } catch (e) {
      lastErr = e.name === 'AbortError' ? new Error(`${label}: timed out`) : e;
      if (lastErr.status && !lastErr.rateLimited && lastErr.status < 500) throw lastErr;
    } finally {
      clearTimeout(t);
    }
    if (lastErr?.rateLimited) { if (rateHits >= RATE_WAITS.length) break; await sleep(RATE_WAITS[rateHits++]); continue; }
    if (attempt >= retries) break;
    await sleep(800 * 2 ** attempt);
  }
  throw lastErr;
}

/** Run async tasks with a concurrency limit. */
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}
