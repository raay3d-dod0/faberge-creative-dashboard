// Runs inside dashboard.html before the dashboard code. Answers the page's /api requests from the frozen data
// in #snapshot-data, so the page works opened from disk. Built into the file by scripts/snapshot.js.
(function () {
  var DATA = JSON.parse(document.getElementById('snapshot-data').textContent);
  window.__SNAPSHOT_LIVE = DATA.live;
  var info = DATA.info, M = info.defaultModel.model, W = info.defaultModel.window;
  var NOT_HERE = 'This snapshot holds the ' + M + ' model, ' + W.replace('_', ' ') + ' window (the default). Other Triple Whale models and windows need the live dashboard: ' + DATA.live;
  function reply(body, status) { return Promise.resolve(new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } })); }
  function addDays(s, n) { return new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function clamp(s, e) { if (s < info.dataStart) s = info.dataStart; if (e > info.dataThrough) e = info.dataThrough; if (s > e) s = e; return { start: s, end: e }; }
  function daily(keys, s, e) {
    var r = clamp(s, e), dayList = [], idx = {};
    for (var d = r.start; d <= r.end; d = addDays(d, 1)) { idx[d] = dayList.length; dayList.push(d); }
    var out = { range: r };
    ['p', 'tw', 'ga'].forEach(function (src) {
      var arr = dayList.map(function (d) { return { d: d }; });
      keys.forEach(function (k) {
        ((DATA.daily[k] || {})[src] || []).forEach(function (row) {
          var i = idx[row.d]; if (i === undefined) return;
          for (var m in row) if (m !== 'd') arr[i][m] = (arr[i][m] || 0) + row[m];
        });
      });
      out[src] = arr;
    });
    return out;
  }
  // Any period, including typed-in dates: the same sums the server makes (src/report.js periodNumbers), from the frozen
  // daily numbers. Meta reach is kept for the preset periods only, because Meta counts unique people per exact period.
  function sumRange(rows, s, e) { var o = {}; (rows || []).forEach(function (row) { if (row.d < s || row.d > e) return; for (var m in row) if (m !== 'd') o[m] = (o[m] || 0) + row[m]; }); return o; }
  function numbersFor(s, e) {
    var k = s + '|' + e; if (DATA.numbers[k]) return DATA.numbers[k];
    var r = clamp(s, e), rows = {};
    Object.keys(DATA.daily).forEach(function (key) {
      var d = DATA.daily[key], p = sumRange(d.p, r.start, r.end), t = sumRange(d.tw, r.start, r.end), g = sumRange(d.ga, r.start, r.end);
      if (!Object.keys(p).length && !Object.keys(t).length && !Object.keys(g).length) return;
      rows[key] = { p: p, tw: t, ga: g, reach: null };
    });
    return { range: r, rows: rows };
  }
  window.fetch = function (input, init) {
    var url = new URL(typeof input === 'string' ? input : input.url, 'http://snapshot.local/');
    if (url.host !== 'snapshot.local') return reply({ error: 'This static snapshot calls no outside service.' }, 403); // opening the file must not call any API
    var p = url.pathname, q = Object.fromEntries(url.searchParams), method = (init && init.method) || 'GET';
    var otherModel = (q.model && q.model !== M) || (q.window && q.window !== W);
    if (p === '/mcp' || p.indexOf('/mcp/') === 0) return reply({ error: 'The static snapshot calls no service; test the link from the live dashboard.' }, 403);
    if (p === '/healthz') return reply({ ok: true, dataThrough: info.dataThrough, builtAt: info.builtAt, snapshot: true });
    if (p === '/api/info') return reply(info);
    if (p === '/api/numbers') {
      if (otherModel) return reply({ error: NOT_HERE }, 404);
      var cur = numbersFor(q.start, q.end), cmp = q.cstart ? numbersFor(q.cstart, q.cend) : null;
      return reply({ builtAt: info.builtAt, model: M, window: W, current: cur, compare: cmp });
    }
    if (p === '/api/weekly') return otherModel ? reply({ error: NOT_HERE }, 404) : reply(DATA.weekly);
    if (p === '/api/daily' && method === 'POST') {
      if (otherModel) return reply({ error: NOT_HERE }, 404);
      var b = JSON.parse((init && init.body) || '{}'); var keys = Array.isArray(b.keys) ? b.keys : Object.keys(DATA.daily);
      return reply({ current: daily(keys, b.start, b.end), compare: b.cstart ? daily(keys, b.cstart, b.cend) : null });
    }
    if (p === '/api/attribution-models') { var a = DATA.attribution[q.start + '|' + q.end]; return (a && (!q.window || q.window === W)) ? reply(a) : reply({ error: NOT_HERE }, 404); }
    if (p === '/api/breakdowns') { var bd = DATA.breakdowns[q.start + '|' + q.end]; return bd ? reply(bd) : reply({ error: 'Placement and country breakdowns are in this snapshot for the last complete week only.' }, 404); }
    if (p === '/api/refresh') return reply({ ok: true, skipped: 'this is a static snapshot; the live dashboard refreshes every hour', builtAt: info.builtAt, dataThrough: info.dataThrough });
    return reply({ error: 'Not available in this static snapshot (Settings and AI summaries need the server). Live dashboard: ' + DATA.live }, 404);
  };
  // A visible "Snapshot" tag next to the Sandbox data label.
  document.addEventListener('DOMContentLoaded', function () {
    var sb = document.querySelector('.top .sandbox'); if (!sb) return;
    var a = document.createElement('a');
    a.className = 'snaptag'; a.href = DATA.live; a.target = '_blank'; a.rel = 'noopener';
    a.title = 'Static snapshot made ' + DATA.madeAt.slice(0, 16).replace('T', ' ') + ' UTC. Click for the live dashboard.';
    a.textContent = 'Snapshot · ' + new Date(info.dataThrough + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    sb.parentNode.insertBefore(a, sb.nextSibling);
    var st = document.createElement('style');
    st.textContent = '.snaptag{display:inline-flex;align-items:center;height:28px;padding:0 10px;border-radius:999px;background:#e7edf5;color:#16284f;font-weight:600;font-size:11.5px;white-space:nowrap;text-decoration:none}.snaptag:hover{background:#dbe4f0}@media (max-width:760px){.snaptag{display:none}}';
    document.head.appendChild(st);
  });
})();
