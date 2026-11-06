// Phase 0 spike: receives JSON log records and binary payloads from the PS probe panel.
// Binds to 127.0.0.1 only. Writes one JSONL file per experiment into spike/results/.
import { WebSocketServer } from 'ws';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';

const PORT = Number(process.env.PORT ?? 47821);
const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(here, '..', 'results');
mkdirSync(resultsDir, { recursive: true });

// S4 discovery test: write port + token where the plugin might read it.
const token = randomBytes(16).toString('hex');
const discoveryDir = join(process.env.APPDATA ?? join(homedir(), '.config'), 'ps-timelapse');
mkdirSync(discoveryDir, { recursive: true });
writeFileSync(join(discoveryDir, 'companion.json'), JSON.stringify({ port: PORT, token, pid: process.pid }, null, 2));

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const streams = new Map();
function out(exp) {
  const key = String(exp ?? 'misc').replace(/[^a-z0-9_-]/gi, '_');
  if (!streams.has(key)) streams.set(key, createWriteStream(join(resultsDir, `${key}-${stamp}.jsonl`), { flags: 'a' }));
  return streams.get(key);
}

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT, maxPayload: 64 * 1024 * 1024 });
wss.on('connection', (ws, req) => {
  console.log(`[server] connected from ${req.socket.remoteAddress}`);
  ws.on('message', (data, isBinary) => {
    const t = Date.now();
    if (isBinary) {
      // Binary throughput test: ack with size and server receive time.
      const len = data.length ?? data.byteLength;
      out('s4').write(JSON.stringify({ t, kind: 'binary_recv', bytes: len }) + '\n');
      ws.send(JSON.stringify({ type: 'binary_ack', bytes: len, t }));
      return;
    }
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { msg = { raw: data.toString() }; }
    if (msg.type === 'ping') { ws.send(JSON.stringify({ type: 'pong', id: msg.id, t })); return; }
    out(msg.exp).write(JSON.stringify({ t, ...msg }) + '\n');
    if (msg.echo) console.log(`[${msg.exp}]`, msg.kind ?? '', JSON.stringify(msg).slice(0, 200));
  });
  ws.on('close', (code) => console.log(`[server] closed ${code}`));
});
console.log(`[server] listening ws://127.0.0.1:${PORT}  results -> ${resultsDir}`);
console.log(`[server] discovery file -> ${join(discoveryDir, 'companion.json')}`);

process.on('SIGINT', () => { for (const s of streams.values()) s.end(); process.exit(0); });
