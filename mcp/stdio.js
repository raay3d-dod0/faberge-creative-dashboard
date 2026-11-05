#!/usr/bin/env node
// Local MCP server over standard input/output (newline-delimited JSON-RPC 2.0), no dependencies.
// Claude Desktop, Claude Code or Codex starts this script; nothing is hosted. Keys come from .env and never reach the model.
// stdout carries protocol messages only, so every log goes to stderr.
console.log = (...a) => console.error(...a);
console.info = console.log;
const { handleMessage } = await import('./protocol.js');
const { refresh } = await import('../src/app.js');

const send = (msg) => { if (msg) process.stdout.write(`${JSON.stringify(msg)}\n`); };
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    for (const one of Array.isArray(msg) ? msg : [msg]) handleMessage(one).then(send);
  }
});
process.stdin.on('end', () => process.exit(0));
refresh(); // load the stored data now (no API calls unless nothing is stored yet) so the first question is fast
console.error('[mcp] Fabergé creative dashboard MCP server ready on stdio (Sandbox data)');
