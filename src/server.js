// Local server: npm start  ->  http://localhost:3000
// The local server is the one place on this machine that reads the APIs on a schedule; it saves to .cache/, and the
// dashboard plus every MCP server started by ChatGPT, Claude or Codex read from there.
import http from 'node:http';
import { config } from './config.js';
import { handler, ensureFresh, refreshAndStore } from './app.js';

const EVERY_MIN = Number(process.env.REFRESH_EVERY_MINUTES || 60);
http.createServer(handler).listen(config.port, () => console.log(`Fabergé creative dashboard (${config.label}) on http://localhost:${config.port} · refresh every ${EVERY_MIN} min`));
// Use stored data straight away; read the APIs only if the stored data is older than the schedule.
ensureFresh().then((s) => { const age = s ? Date.now() - new Date(s.builtAt).getTime() : Infinity; if (age > EVERY_MIN * 60 * 1000) refreshAndStore({ reason: 'start (stored data too old)' }); });
setInterval(() => refreshAndStore({ reason: 'schedule' }), EVERY_MIN * 60 * 1000).unref();
