// Checks the MCP server the way Claude uses it: starts mcp/stdio.js, speaks MCP over stdio, calls every tool,
// and compares the answers with the dashboard's own API. Usage: npm start (other terminal), then npm run mcp:check
import { spawn } from 'node:child_process';
import { config } from '../src/config.js';

const BASE = process.env.BASE_URL || `http://localhost:${config.port}`;
const srv = spawn(process.execPath, ['mcp/stdio.js'], { stdio: ['pipe', 'pipe', 'pipe'] });
let stderr = ''; srv.stderr.on('data', (d) => { stderr += d; });
let buf = ''; const waiting = new Map(); const stray = [];
srv.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(line); } catch { stray.push(line); continue; } waiting.get(m.id)?.(m); waiting.delete(m.id); } });
let id = 0;
const rpc = (method, params) => new Promise((ok, bad) => { const n = ++id; const t = setTimeout(() => bad(new Error(`timeout: ${method}`)), 180000); waiting.set(n, (m) => { clearTimeout(t); ok(m); }); srv.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
const call = async (name, args = {}) => { const m = await rpc('tools/call', { name, arguments: args }); if (m.error) throw new Error(`${name}: ${m.error.message}`); if (m.result.isError) throw new Error(`${name}: ${m.result.content[0].text}`); return JSON.parse(m.result.content[0].text); };
const get = async (p) => (await fetch(`${BASE}${p}`)).json();

let pass = 0; let fail = 0;
const ok = (label, cond, detail = '') => { cond ? pass++ : fail++; console.log(`${cond ? '  ✓' : '  ✗'} ${label}${detail ? `  (${detail})` : ''}`); };
const near = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.01;
const sum = (rows, f) => Object.values(rows).reduce((s, r) => s + (Number(f(r)) || 0), 0);

try {
  console.log('Protocol');
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-check', version: '1' } });
  ok('initialize answers with the requested protocol version', init.result?.protocolVersion === '2025-06-18');
  ok('server declares tools and gives instructions', !!init.result?.capabilities?.tools && /Sandbox data/.test(init.result?.instructions || ''));
  srv.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  ok('ping', !!(await rpc('ping')).result);
  const list = (await rpc('tools/list')).result.tools;
  ok(`tools/list returns ${list.length} tools with input schemas`, list.length >= 9 && list.every((t) => t.inputSchema?.type === 'object' && t.description));
  ok('unknown method is a JSON-RPC error', (await rpc('nope/nope')).error?.code === -32601);
  ok('unknown tool is an error', !!(await rpc('tools/call', { name: 'nope', arguments: {} })).error);
  const badArg = await rpc('tools/call', { name: 'list_creatives', arguments: { sort_by: 'shoe size' } });
  ok('bad argument comes back as a readable tool error', badArg.result?.isError === true && /Unknown metric/.test(badArg.result.content[0].text));
  const shared = await rpc('tools/call', { name: 'get_creative', arguments: { id: 'Discover Signature | Post 01' } });
  ok('a creative name instead of an ID is refused with a pointer to IDs', shared.result?.isError === true);

  console.log('\nNumbers against the dashboard API');
  const st = await call('get_data_status');
  const info = await get('/api/info');
  ok('data range and latest week match the dashboard', st.data_through === info.dataThrough && st.latest_complete_week.start === info.weeks.at(-1).start, `${st.latest_complete_week.start} → ${st.latest_complete_week.end}`);
  const W = info.weeks; const last = W.at(-1); const cs = W[W.length - 5].start; const ce = W[W.length - 2].end;
  const n = await get(`/api/numbers?start=${last.start}&end=${last.end}&cstart=${cs}&cend=${ce}`);
  const S = await call('get_performance_summary');
  ok('every answer carries the Sandbox data label', /Sandbox data/.test(S.label));
  ok('period is the latest complete week vs the previous 4 weeks', S.period.start === last.start && S.comparison.start === cs && S.comparison.end === ce);
  ok('spend', near(S.totals.spend.value, sum(n.current.rows, (r) => r.p.spend)), String(S.totals.spend.value));
  ok('clicks', near(S.totals.clicks.value, sum(n.current.rows, (r) => r.p.clicks)));
  ok('impressions', near(S.totals.impressions.value, sum(n.current.rows, (r) => r.p.impressions)));
  ok('Triple Whale revenue', near(S.triple_whale_revenue, sum(n.current.rows, (r) => r.tw.revenue)));
  const prevSpend = sum(n.compare.rows, (r) => r.p.spend) / 4; const want = Math.round(((S.totals.spend.value - prevSpend) / prevSpend) * 1000) / 10;
  ok('spend change uses the whole comparison period, scaled to 7 days', S.totals.spend.change_pct === want, `${S.totals.spend.change_pct}%`);
  const chSpend = S.channels.reduce((a, c) => a + c.spend.value, 0);
  ok('channel spends add up to total spend', near(chSpend, S.totals.spend.value));
  const L = await call('list_creatives', { limit: 100, status: 'delivered' });
  ok('list_creatives covers every creative that ran', L.total_matching === Object.values(n.current.rows).filter((r) => r.p?.impressions || r.p?.spend).length, String(L.total_matching));
  const top = L.creatives[0];
  ok('list is sorted by spend', L.creatives.every((c, i, a) => i === 0 || a[i - 1].metrics.spend.value >= c.metrics.spend.value));
  const C = await call('get_creative', { id: top.id });
  ok('get_creative matches the dashboard row for the top creative', near(C.metrics.spend.value, n.current.rows[top.key].p.spend) && near(C.metrics.clicks.value, n.current.rows[top.key].p.clicks), top.id);
  ok('get_creative weekly series covers every week', C.weekly.length === W.length);
  const F = await call('get_funnel');
  ok('funnel impressions and clicks match', near(F.steps[0].volume, S.totals.impressions.value) && near(F.steps[1].volume, S.totals.clicks.value));
  const Fp = await call('get_funnel', { site_source: 'platform' });
  ok('platform source: checkout→purchase is not a cross-platform division', !Fp.steps.find((s) => s.step === 'Purchases')?.step_rate || Fp.steps.find((s) => s.step === 'Purchases').coverage);
  const G = await call('get_group_performance', { group_by: 'channel' });
  ok('group by channel agrees with the summary channels', G.groups.every((g) => near(g.metrics.spend.value, S.channels.find((c) => c.channel === g.channel)?.spend.value)));
  const Wn = await call('get_stage_winners');
  ok('stage winners name a creative per stage with enough data', Wn.stages.every((s) => !s.ranked || s.strongest?.id));
  const A = await call('compare_attribution_models', { period: 'last_4_weeks' });
  const am = await get(`/api/attribution-models?start=${A.period.start}&end=${A.period.end}&window=lifetime`);
  for (const m of A.models) ok(`attribution ${m}: orders match the dashboard`, near(A.totals[m].orders, sum(am.rows, (r) => r[m]?.orders)), String(A.totals[m].orders));
  const R = await call('get_weekly_report');
  ok('weekly report: totals equal the summary', near(R.at_a_glance.spend.value, S.totals.spend.value) && R.at_a_glance.spend.change_pct === S.totals.spend.change_pct);
  ok('weekly report has stages, funnel, channels, recommendations, attribution check', R.by_funnel_stage.length === 3 && R.funnel.steps.length === 6 && R.by_channel.length > 0 && R.recommendations.length > 0 && R.attribution_check.length === 2);
  const C2 = await call('get_performance_summary', { period: 'custom', start: '2026-10-01', end: '2026-10-13', compare: 'prev', channels: ['Meta'], attribution_model: 'Last Click', attribution_window: '7_days' });
  const n2 = await get(`/api/numbers?start=2026-10-01&end=2026-10-13&model=Last+Click&window=7_days`);
  const metaKeys = new Set(info.creatives.filter((c) => c.channel === 'Meta').map((c) => c.key));
  ok('custom dates + Meta filter + another attribution model', near(C2.triple_whale_revenue, Object.entries(n2.current.rows).filter(([k, r]) => metaKeys.has(k) && (r.p?.spend || r.p?.impressions)).reduce((a, [, r]) => a + (r.tw.revenue || 0), 0)));
  const bad = await rpc('tools/call', { name: 'get_performance_summary', arguments: { attribution_model: 'Made Up' } });
  ok('unknown attribution model is explained, with the valid ones', bad.result?.isError && /Available:/.test(bad.result.content[0].text));
  ok('nothing but JSON-RPC was written to stdout', stray.length === 0, stray.length ? stray[0].slice(0, 80) : '');
} catch (e) { fail++; console.log(`  ✗ ${e.message}\n${stderr.slice(-800)}`); }
srv.kill();
console.log(`\n${pass} checks passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
