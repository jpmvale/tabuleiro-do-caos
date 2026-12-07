// Minigame "Troncos rolando": troncos atravessam a clareira rolando, de um lado para o outro (e, com o
// tempo, de cima para baixo também), cada vez mais rápidos e mais compridos. Encostou num tronco, saiu.
// O último de pé vence.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring } from './arena.js';

export const LOGS = {
  id: 'troncos',
  name: 'Troncos rolando',
  hint: 'Desvie dos troncos que atravessam a clareira (WASD/setas ou segure o mouse/dedo). Encostou, saiu!',
  introSec: 3, durSec: 75,
  w: 900, h: 560, r: 15, speed: 240, logR: 16,
};

// tronco: segmento que anda; horizontal (vai de lado a lado, em pé no eixo y) ou vertical
function spawn(run) {
  const t = run.t, rnd = run.rnd, vert = t > 20 && rnd() < 0.35;
  const span = vert ? LOGS.w : LOGS.h, len = Math.min(span * 0.7, 110 + t * 5 + rnd() * 110);
  const from = rnd() * (span - len), dir = rnd() < 0.5 ? 1 : -1, speed = 110 + t * 3 + rnd() * 60;
  const startPos = dir > 0 ? -30 : (vert ? LOGS.h : LOGS.w) + 30;
  run.logs.push({ id: ++run.lid, vert, a: from, b: from + len, pos: startPos, dir, speed });
}

export function createLogs(ids, seed = Date.now(), opts = {}) {
  return {
    seed, rnd: rng32(seed), t: -LOGS.introSec, dur: Math.min(LOGS.durSec, opts.maxSec ?? LOGS.durSec), over: false,
    players: ring(ids, LOGS.w, LOGS.h, 300, 180, () => ({ alive: true, outAt: 0 })), logs: [], lid: 0, next: 1,
  };
}

export function logsInput(run, id, x, y) { const p = run.players.get(id); if (p && p.alive) setDir(p, x, y); }

// distância do ponto até o tronco (segmento)
export function logDist(L, x, y) {
  if (L.vert) { const cy = L.pos, cx = Math.max(L.a, Math.min(L.b, x)); return Math.hypot(x - cx, y - cy); }
  const cx = L.pos, cy = Math.max(L.a, Math.min(L.b, y)); return Math.hypot(x - cx, y - cy);
}

export function stepLogs(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  run.next -= dt;
  if (run.next <= 0) { spawn(run); run.next = Math.max(0.5, 2 - run.t * 0.028) * (0.7 + run.rnd() * 0.6); }
  for (const L of run.logs) L.pos += L.dir * L.speed * dt;
  run.logs = run.logs.filter(L => L.pos > -60 && L.pos < (L.vert ? LOGS.h : LOGS.w) + 60);
  const list = [...run.players.values()].filter(p => p.alive);
  for (const p of list) walk(p, dt, LOGS.speed, LOGS.w, LOGS.h, LOGS.r);
  separate(list, LOGS.r, LOGS.w, LOGS.h);
  for (const p of list) if (run.logs.some(L => logDist(L, p.x, p.y) < LOGS.r + LOGS.logR - 3)) { p.alive = false; p.outAt = run.t; }
  const alive = [...run.players.values()].filter(p => p.alive).length;
  if (alive <= 1 || run.t >= run.dur) run.over = true;
}

export function logsRanking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, k: p.alive ? Infinity : p.outAt }));
  list.sort((a, b) => b.k - a.k);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.k !== last) { place = i + 1; last = e.k; } return { id: e.id, place }; });
}

// Bot: testa ficar parado ou andar em 8 direções, prevendo os troncos um pouco à frente, e fica com a mais folgada.
export function logsBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || !p.alive || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  if ((mem.cool = (mem.cool ?? 0) - 1 / 30) > 0) return null;
  mem.cool = 0.12 * skill + run.rnd() * 0.1;
  const look = 0.8 / skill;
  let best = [0, 0], bs = -Infinity;
  for (let k = -1; k < 8; k++) {
    const dx = k < 0 ? 0 : Math.cos(k * Math.PI / 4), dy = k < 0 ? 0 : Math.sin(k * Math.PI / 4);
    let worst = Infinity;
    for (const tt of [0.15, look * 0.6, look]) {
      const x = Math.max(LOGS.r, Math.min(LOGS.w - LOGS.r, p.x + dx * LOGS.speed * tt)), y = Math.max(LOGS.r, Math.min(LOGS.h - LOGS.r, p.y + dy * LOGS.speed * tt));
      for (const L of run.logs) worst = Math.min(worst, logDist({ ...L, pos: L.pos + L.dir * L.speed * tt }, x, y));
    }
    // prefere o meio da clareira, e um pouco de sorte
    const sc = Math.min(worst, 140) - Math.hypot(p.x + dx * 40 - LOGS.w / 2, p.y + dy * 40 - LOGS.h / 2) * 0.05 + run.rnd() * 25 * skill;
    if (sc > bs) { bs = sc; best = [dx, dy]; }
  }
  return { k: 'mv', x: best[0], y: best[1] };
}
