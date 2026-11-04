// Small fetch wrapper: timeout, retries on 429/5xx, readable errors (never logs tokens).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function request(url, { method = 'GET', headers = {}, body, timeoutMs = 60000, retries = 3, label = 'api' } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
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
      if (res.status !== 429 && res.status < 500) throw lastErr;
    } catch (e) {
      lastErr = e.name === 'AbortError' ? new Error(`${label}: timed out`) : e;
      if (lastErr.status && lastErr.status !== 429 && lastErr.status < 500) throw lastErr;
    } finally {
      clearTimeout(t);
    }
    if (attempt < retries) await sleep(800 * 2 ** attempt);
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
