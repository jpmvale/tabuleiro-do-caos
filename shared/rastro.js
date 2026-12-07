// Minigame "Rastro": cada um é uma risca que anda sem parar num quadriculado e deixa um rastro da sua cor.
// Bateu na parede, num rastro (até no seu) ou de frente com alguém, saiu. Só dá para virar (WASD/setas ou
// deslizar o dedo), nunca voltar. A velocidade sobe com o tempo. São 3 baterias: em cada uma, ganha um
// ponto por pessoa que saiu antes de você (o último riscando leva mais um). Mais pontos no fim vence.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const TRAIL = {
  id: 'rastro',
  name: 'Rastro',
  hint: 'Vire com WASD/setas (ou deslizando o dedo) e não bata em parede nem em rastro. 3 baterias!',
  introSec: 3, durSec: 85, heats: 3, heatMax: 26, pause: 2,
  cols: 60, rows: 36, cell: 15,
  speed: 9, speedUp: 0.12, maxSpeed: 16,   // casas por segundo
};
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // cima, direita, baixo, esquerda

export function createTrail(ids, seed = Date.now(), opts = {}) {
  const players = new Map(ids.map((id, i) => [id, { id, n: i + 1, pts: 0 }]));
  const run = { seed, rnd: rng32(seed ^ 0x7a1), t: -TRAIL.introSec, dur: Math.min(TRAIL.durSec, opts.maxSec ?? TRAIL.durSec), over: false, players, heat: 0, pause: 0, ht: 0 };
  startHeat(run);
  return run;
}

function startHeat(run) {
  const { cols, rows } = TRAIL, ids = [...run.players.keys()], rnd = rng32((run.seed + run.heat * 7919) >>> 0);
  run.heat++; run.ht = 0; run.acc = 0; run.pause = 0;
  // cada bateria gira as posições de largada
  ids.forEach((id, j) => {
    const i = (j + run.heat - 1) % ids.length;
    // em volta de uma roda, olhando para o lado (girando todos no mesmo sentido)
    const a = (i / ids.length) * Math.PI * 2 + rnd() * 0.2;
    const x = Math.round(cols / 2 + Math.cos(a) * cols * 0.36), y = Math.round(rows / 2 + Math.sin(a) * rows * 0.34);
    const tx = -Math.sin(a), ty = Math.cos(a);
    const d = Math.abs(tx) > Math.abs(ty) ? (tx > 0 ? 1 : 3) : (ty > 0 ? 2 : 0);
    Object.assign(run.players.get(id), { x, y, d, want: d, alive: true, outAt: 0 });
  });
  run.grid = new Uint8Array(cols * rows);
  for (const p of run.players.values()) run.grid[p.y * cols + p.x] = p.n;
}

export function trailInput(run, id, d) {
  const p = run.players.get(id);
  d |= 0;
  if (!p || !p.alive || d < 0 || d > 3 || (d + 2) % 4 === p.d) return;
  p.want = d;
}

const free = (run, x, y) => x >= 0 && y >= 0 && x < TRAIL.cols && y < TRAIL.rows && !run.grid[y * TRAIL.cols + x];

function stepOnce(run) {
  const alive = [...run.players.values()].filter(p => p.alive);
  const next = new Map();
  for (const p of alive) {
    if ((p.want + 2) % 4 !== p.d) p.d = p.want;
    const [dx, dy] = DIRS[p.d];
    next.set(p, [p.x + dx, p.y + dy]);
  }
  const dead = new Set(), count = new Map();
  for (const [p, [x, y]] of next) { if (!free(run, x, y)) dead.add(p); const k = y * TRAIL.cols + x; count.set(k, (count.get(k) || 0) + 1); }
  for (const [p, [x, y]] of next) if (count.get(y * TRAIL.cols + x) > 1) dead.add(p); // de frente na mesma casa
  for (const [p, [x, y]] of next) {
    if (dead.has(p)) { p.alive = false; p.outAt = run.ht; continue; }
    p.x = x; p.y = y; run.grid[y * TRAIL.cols + x] = p.n;
  }
}

export function stepTrail(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  if (run.pause > 0) {
    run.pause -= dt;
    if (run.pause <= 0) { if (run.heat >= TRAIL.heats) run.over = true; else startHeat(run); }
  } else {
    run.ht += dt;
    run.acc += dt * Math.min(TRAIL.maxSpeed, TRAIL.speed + run.ht * TRAIL.speedUp * 2);
    while (run.acc >= 1) { run.acc -= 1; stepOnce(run); }
    const list = [...run.players.values()];
    if (list.filter(p => p.alive).length <= 1 || run.ht >= TRAIL.heatMax) {
      // pontos: quantos saíram antes de você; quem terminou riscando ganha um a mais
      for (const p of list) p.pts += list.filter(o => !o.alive && (p.alive || o.outAt < p.outAt)).length + (p.alive ? 1 : 0);
      run.pause = TRAIL.pause;
    }
  }
  if (run.t >= run.dur) run.over = true;
}

export const trailRanking = run => rankBy(run.players, p => p.pts);
export const trailGrid = run => Array.from(run.grid, n => (n ? n.toString(36) : '.')).join('');

// espaço livre alcançável a partir de (x, y), até um limite (inundação)
function room(run, x, y, limit) {
  if (!free(run, x, y)) return 0;
  const seen = new Set([y * TRAIL.cols + x]), q = [[x, y]];
  while (q.length && seen.size < limit) {
    const [cx, cy] = q.shift();
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy, k = ny * TRAIL.cols + nx;
      if (!seen.has(k) && free(run, nx, ny)) { seen.add(k); q.push([nx, ny]); }
    }
  }
  return seen.size;
}

// Bot: entre seguir reto, virar para um lado ou para o outro, fica com o que tem mais espaço livre
// (olhando menos longe quando é mais fraco) e evita a casa onde outra cabeça pode chegar junto.
export function trailBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || !p.alive || run.t < 0 || run.pause > 0) return null;
  if (mem.x === p.x && mem.y === p.y) return null; // já decidiu nesta casa
  mem.x = p.x; mem.y = p.y;
  const skill = mem.skill ?? 1, limit = Math.round(220 / skill);
  const heads = [...run.players.values()].filter(o => o !== p && o.alive);
  let best = p.d, bs = -Infinity;
  for (const d of [p.d, (p.d + 1) % 4, (p.d + 3) % 4]) {
    const [dx, dy] = DIRS[d], nx = p.x + dx, ny = p.y + dy;
    let sc = room(run, nx, ny, limit);
    if (heads.some(o => Math.abs(o.x - nx) + Math.abs(o.y - ny) === 1)) sc *= 0.3;
    if (d === p.d) sc += 3;
    sc += run.rnd() * 6 * skill;
    if (sc > bs) { bs = sc; best = d; }
  }
  if (run.rnd() < 0.015 * skill) best = (p.d + (run.rnd() < 0.5 ? 1 : 3)) % 4; // vacilo
  return best === p.d ? null : { k: 'dir', d: best };
}
