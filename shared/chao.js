// Minigame "Chão que cai": arena de ladrilhos de gelo fino. A primeira pisada racha o ladrilho; pisar de
// novo num rachado faz ele cair logo depois. Ficar parado também derruba. Depois de um tempo, ladrilhos
// começam a cair sozinhos. O último de pé vence.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring, rankBy, unit } from './arena.js';

export const FLOOR = {
  id: 'chao',
  name: 'Chão que cai',
  hint: 'Ande com WASD ou setas (ou segure o mouse/dedo). Pisou, rachou; pisou de novo, caiu. E não fique parado!',
  introSec: 3, maxSec: 75,
  cols: 20, rows: 12, tile: 45,
  w: 900, h: 540, r: 13, speed: 175,
  crumble: 0.5,         // segundos entre pisar no rachado e cair
  standMax: 1.4,        // parado no mesmo ladrilho por esse tempo, ele cai
  heal: 4,              // rachado volta a ficar firme depois disso (se ninguém pisar de novo)
  chaosAfter: 25,       // a partir daqui ladrilhos caem sozinhos
};

const idx = (x, y) => Math.floor(y / FLOOR.tile) * FLOOR.cols + Math.floor(x / FLOOR.tile);
const inside = (x, y) => x >= 0 && y >= 0 && x < FLOOR.w && y < FLOOR.h;

export function createFloor(ids, seed = Date.now(), opts = {}) {
  return {
    seed, rnd: rng32(seed), t: -FLOOR.introSec, maxSec: opts.maxSec ?? FLOOR.maxSec, over: false, chaosT: 0,
    crackT: new Float32Array(FLOOR.cols * FLOOR.rows),
    tiles: new Float32Array(FLOOR.cols * FLOOR.rows), // 0 firme, -2 rachado, >0 caindo (segundos), -1 caiu
    players: ring(ids, FLOOR.w, FLOOR.h, 300, 180, () => ({ alive: true, deadAt: null, tile: -1, stand: 0 })),
  };
}

export const floorInput = (run, id, x, y) => { const p = run.players.get(id); if (p?.alive) setDir(p, x, y); };

export function stepFloor(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const T = run.tiles;
  for (let i = 0; i < T.length; i++) {
    if (T[i] > 0) { T[i] += dt; if (T[i] >= FLOOR.crumble) T[i] = -1; }
    else if (T[i] === -2 && (run.crackT[i] += dt) >= FLOOR.heal) T[i] = 0;
  }
  // caos: ladrilhos firmes começam a rachar sozinhos, cada vez mais rápido
  if (run.t > FLOOR.chaosAfter) {
    run.chaosT -= dt;
    if (run.chaosT <= 0) {
      run.chaosT = Math.max(0.12, 0.7 - (run.t - FLOOR.chaosAfter) * 0.012);
      const firm = []; for (let i = 0; i < T.length; i++) if (T[i] === 0 || T[i] === -2) firm.push(i);
      if (firm.length) T[firm[Math.floor(run.rnd() * firm.length)]] = 0.0001;
    }
  }
  const alive = [...run.players.values()].filter(p => p.alive);
  for (const p of alive) walk(p, dt, FLOOR.speed, FLOOR.w, FLOOR.h, FLOOR.r);
  separate(alive, FLOOR.r, FLOOR.w, FLOOR.h);
  for (const p of alive) {
    const i = idx(p.x, p.y);
    if (T[i] === -1) { p.alive = false; p.deadAt = run.t; continue; }
    if (i !== p.tile) {
      // entrou num ladrilho: firme racha, rachado começa a cair
      if (T[i] === 0) { T[i] = -2; run.crackT[i] = 0; } else if (T[i] === -2) T[i] = 0.0001;
      p.tile = i; p.stand = 0;
    } else if ((p.stand += dt) >= FLOOR.standMax && T[i] <= 0) T[i] = 0.0001;
  }
  const left = alive.filter(p => p.alive).length;
  if ((run.players.size > 1 && left <= 1) || left === 0 || run.t >= run.maxSec) run.over = true;
}

export const floorRanking = run => rankBy(run.players, p => (p.alive ? Infinity : p.deadAt));

// foto: um caractere por ladrilho (0 firme, 5 rachado, 1–3 caindo, 4 caiu)
export const floorTiles = run => Array.from(run.tiles, v => (v === -1 ? '4' : v === -2 ? '5' : v === 0 ? '0' : String(1 + Math.min(2, Math.floor((v / FLOOR.crumble) * 3))))).join('');

// Bot: olha 8 direções e vai para onde há mais chão firme à frente, longe dos outros.
const DIRS = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
export function floorBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p?.alive || run.t < 0) return null;
  // decide a cada passo; o "ruído" de cada direção só muda de vez em quando (senão o bot treme)
  mem.t = (mem.t ?? 0) - 1 / 30;
  if (mem.t <= 0 || !mem.noise) { mem.t = 0.3 + run.rnd() * 0.3; mem.noise = DIRS.map(() => (run.rnd() - 0.5) * 0.8 * (mem.skill ?? 1)); }
  const T = run.tiles;
  const here = idx(p.x, p.y);
  // firme vale 1; rachando vale menos quanto mais perto de cair; caído ou fora da arena é péssimo
  const solid = (x, y) => { if (!inside(x, y)) return -4; const i = idx(x, y), v = T[i]; if (i === here) return 0; return v === 0 ? 1 : v === -2 ? -1.5 : v === -1 ? -4 : -3; };
  // tamanho da área de chão firme ligada a cada ladrilho (para não entrar em beco sem saída)
  const C = FLOOR.cols, R = FLOOR.rows, area = new Map();
  const region = i => {
    if (area.has(i)) return area.get(i);
    const seen = new Set([i]), q = [i];
    for (let h = 0; h < q.length && q.length < 60; h++) {
      const u = q[h], ux = u % C, uy = (u / C) | 0;
      for (const [vx, vy] of [[ux + 1, uy], [ux - 1, uy], [ux, uy + 1], [ux, uy - 1]]) {
        if (vx < 0 || vy < 0 || vx >= C || vy >= R) continue;
        const v = vy * C + vx;
        if (!seen.has(v) && T[v] === 0 && v !== here) { seen.add(v); q.push(v); }
      }
    }
    area.set(i, q.length); return q.length;
  };
  let best = null, bestS = -Infinity, curS = -Infinity;
  for (let k = 0; k < DIRS.length; k++) {
    const [dx, dy] = DIRS[k];
    let s = solid(p.x + dx * 25, p.y + dy * 25) * 4 + solid(p.x + dx * 55, p.y + dy * 55) * 3;
    const ax = p.x + dx * 60, ay = p.y + dy * 60;
    if (inside(ax, ay) && T[idx(ax, ay)] === 0) s += Math.min(60, region(idx(ax, ay))) / 6;
    for (const o of run.players.values()) if (o !== p && o.alive && Math.hypot(o.x - (p.x + dx * 80), o.y - (p.y + dy * 80)) < 60) s -= 1;
    s += mem.noise[k];
    if (mem.k === k) curS = s;
    if (s > bestS) { bestS = s; best = k; }
  }
  // só troca de rumo se o novo for claramente melhor (senão o bot fica indo e voltando)
  // mantém o rumo por um tempo mínimo, a não ser que o caminho logo à frente esteja ruim
  mem.hold = (mem.hold ?? 0) - 1 / 30;
  const ahead = mem.k != null ? solid(p.x + DIRS[mem.k][0] * 25, p.y + DIRS[mem.k][1] * 25) : -9;
  if (mem.k != null && ((mem.hold > 0 && ahead > -2) || curS > bestS - 1)) best = mem.k;
  if (best !== mem.k) mem.hold = 0.45;
  mem.k = best;
  mem.dir = { k: 'mv', x: DIRS[best][0], y: DIRS[best][1] };
  return mem.dir;
}
export { unit };
