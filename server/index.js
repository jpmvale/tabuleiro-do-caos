// Servidor do Tabuleiro do caos: HTTP estático + WebSocket das salas (mesmo arranjo do tiro e do assassino).
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.env.PORT || 8080;
const MAX_ROOMS = +process.env.MAX_ROOMS || 40;
const MAX_CLIENTS = +process.env.MAX_CLIENTS || 400;
const MAX_PER_IP = +process.env.MAX_PER_IP || 10;
const VERSION = process.env.CAOS_VERSION || 'dev';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '';
const TRUST_PROXY = !!process.env.TRUST_PROXY;
// testes: TEMPO multiplica todas as esperas (0.05 = 20× mais rápido) e MG_SEC corta o minigame
const SCALE = +process.env.TEMPO || 1;
const ROOM_OPTS = {
  ...(SCALE !== 1 ? { times: { decide: 25 * SCALE, chest: 15 * SCALE, target: 15 * SCALE, step: 0.28 * SCALE, orderShow: 3 * SCALE, awards: 6 * SCALE, end: 20 * SCALE, botThink: 0.9 * SCALE } } : {}),
  ...(process.env.MG_SEC ? { mgMaxSec: +process.env.MG_SEC } : {}),
  ...(process.env.MINIGAME ? { minigame: process.env.MINIGAME } : {}),
};

const clientIp = req => {
  if (TRUST_PROXY) { const f = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); if (f.length) return f[f.length - 1]; }
  return req.socket.remoteAddress || '?';
};
const csp = nonce => ["default-src 'self'", `script-src 'self' 'nonce-${nonce}'`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "connect-src 'self'", "font-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "object-src 'none'"].join('; ');
const INDEX = fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8');
const STATIC = {
  '/client/': path.join(ROOT, 'client'),
  '/shared/': path.join(ROOT, 'shared'),
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'permissions-policy': 'microphone=(), camera=()' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ status: 'ok', version: VERSION, rooms: rooms.size, clients: clients.size }));
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.writeHead(200, { ...SEC_HEADERS, 'content-type': MIME['.html'], 'cache-control': 'no-cache', 'content-security-policy': csp(nonce) });
    return res.end(INDEX.replace('<script type="module"', `<script type="module" nonce="${nonce}"`));
  }
  let file = null;
  for (const [pre, dir] of Object.entries(STATIC)) if (url.pathname.startsWith(pre)) {
    const f = path.normalize(path.join(dir, url.pathname.slice(pre.length)));
    if (f.startsWith(dir + path.sep)) file = f;
  }
  if (!file) { res.writeHead(404); return res.end('404'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { ...SEC_HEADERS, 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

// ---------- salas ----------
const rooms = new Map(); // código -> sala
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { for (;;) { let c = ''; for (let i = 0; i < 6; i++) c += CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]; if (!rooms.has(c)) return c; } };
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
function getRoom(code, opts = {}) {
  let r = rooms.get(code);
  if (!r) {
    if (rooms.size >= MAX_ROOMS) return null;
    r = new Room({ code, onEmpty: room => rooms.delete(room.code), opts: { ...ROOM_OPTS, ...opts } });
    rooms.set(code, r);
  }
  return r;
}
const listRooms = () => [...rooms.values()].filter(r => !r.private).map(r => r.info()).sort((a, b) => b.humans - a.humans).slice(0, 20);

// ---------- conexões ----------
const clients = new Set();
const perIp = new Map();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
wss.on('connection', (ws, req) => {
  const ip = clientIp(req);
  if (ALLOWED_ORIGIN && req.headers.origin !== ALLOWED_ORIGIN) return ws.close(1008, 'origem');
  if (clients.size >= MAX_CLIENTS || (perIp.get(ip) || 0) >= MAX_PER_IP) return ws.close(1013, 'cheio');
  perIp.set(ip, (perIp.get(ip) || 0) + 1);
  const c = {
    ws, ip, name: 'Jogador', room: null, player: null, budget: 60,
    sendRaw(s) { if (ws.readyState === 1 && ws.bufferedAmount < 1 << 20) ws.send(s); },
    send(m) { this.sendRaw(JSON.stringify(m)); },
  };
  clients.add(c);
  c.send({ t: 'hello', version: VERSION, rooms: listRooms() });
  ws.on('message', (data, isBin) => {
    if (isBin) return;
    if (--c.budget < 0) return; // inundação: ignora até o balde encher de novo
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try { onMsg(c, m); } catch (e) { console.error('mensagem', m.t, e); }
  });
  ws.on('close', () => {
    clients.delete(c);
    perIp.set(ip, (perIp.get(ip) || 1) - 1); if (perIp.get(ip) <= 0) perIp.delete(ip);
    c.room?.leave(c);
  });
});
setInterval(() => { for (const c of clients) c.budget = Math.min(60, c.budget + 30); }, 1000);

function onMsg(c, m) {
  const p = c.player, room = c.room;
  switch (m.t) {
    case 'name': c.name = String(m.name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Jogador'; if (m.avatar) c.avatar = String(m.avatar).slice(0, 8); break;
    case 'avatar': c.avatar = String(m.a || '').slice(0, 8); if (p) room.setAvatar(p, c.avatar); break;
    case 'rooms': c.send({ t: 'rooms', rooms: listRooms() }); break;
    case 'join': {
      if (room) room.leave(c);
      let code = cleanCode(m.code);
      if (m.create) code = newCode();
      if (!code) code = 'PUBLICA';
      const r = getRoom(code, m.create ? { rounds: m.rounds, board: String(m.board || '') } : {});
      if (!r) return c.send({ t: 'error', msg: 'Servidor cheio de salas. Tente de novo em instantes.' });
      if (m.create) r.private = !!m.priv;
      r.join(c);
      break;
    }
    case 'leave': room?.leave(c); c.send({ t: 'left' }); break;
    case 'bot': if (p && p.id === room.hostId) { if (m.add) room.addBot(); else room.removeBot(); } break;
    case 'rounds': if (p) room.setRounds(p, m.n); break;
    case 'board': if (p) room.setBoard(p, String(m.id)); break;
    case 'start': if (p) room.start(p); break;
    case 'roll': if (p) room.roll(p); break;
    case 'item': if (p) room.useItem(p, String(m.k), m.target); break;
    case 'buy': if (p) room.buy(p, !!m.yes); break;
    case 'path': if (p) room.choosePath(p, m.to); break;
    case 'mi': if (p) room.mgInput(p, m); break;
    case 'chat': if (p) room.chat(p, m.text); break;
  }
}

server.listen(PORT, () => console.log(`Tabuleiro do caos em http://localhost:${PORT}`));
const shutdown = () => { for (const c of clients) c.ws.close(1012, 'reiniciando'); server.close(); setTimeout(() => process.exit(0), 300); };
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
