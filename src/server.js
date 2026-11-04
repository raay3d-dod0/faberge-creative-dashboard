// Local server: npm start  ->  http://localhost:3000
import http from 'node:http';
import { config } from './config.js';
import { handler, refresh } from './app.js';

http.createServer(handler).listen(config.port, () => console.log(`Fabergé creative dashboard (${config.label}) on http://localhost:${config.port}`));
refresh();
// Re-read every API on a timer so a new week (or new ads) shows up without a restart.
setInterval(refresh, config.refreshMinutes * 60 * 1000).unref();
