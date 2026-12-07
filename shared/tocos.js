// Minigame "Dança dos tocos": enquanto a música toca, todo mundo anda pela clareira. Quando ela para,
// aparecem tocos para sentar, sempre menos tocos do que gente. Encostou num toco livre, sentou. Quem ficar
// em pé quando os tocos acabarem (ou o tempo da parada acabar) sai. Rodada após rodada, até sobrar um.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring, unit } from './arena.js';

export const STUMP = {
  id: 'tocos',
  name: 'Dança dos tocos',
  hint: 'Ande enquanto a música toca (WASD/setas ou segure o mouse/dedo). Parou? Corra para um toco livre!',
  introSec: 3,
  w: 900, h: 560, r: 16, speed: 235, stumpR: 22,
  music: [4, 7], grab: 6, pause: 1.6,
};

// formato torto do toco i (raio por ângulo), igual nos dois lados
export function stumpShape(i) {
  const a = ((i * 2654435761) >>> 0) / 4294967296, b = ((i * 40503 + 7) % 97) / 97;
  return k => 1 + 0.12 * Math.sin(k * 3 + a * 6.28) + 0.07 * Math.sin(k * 5 + b * 6.28);
}

export function createStump(ids, seed = Date.now(), opts = {}) {
  const run = {
    seed, rnd: rng32(seed), t: -STUMP.introSec, over: false, maxSec: opts.maxSec ?? Infinity,
    players: ring(ids, STUMP.w, STUMP.h, 300, 190, () => ({ alive: true, seat: 0, outRound: 0 })),
    ph: 'musica', phT: 0, round: 1, stumps: [], sid: 0,
  };
  run.phT = musicLen(run);
  return run;
}
const musicLen = run => STUMP.music[0] + run.rnd() * (STUMP.music[1] - STUMP.music[0]);
const alive = run => [...run.players.values()].filter(p => p.alive);

function placeStumps(run, n) {
  run.stumps = [];
  for (let k = 0; k < 200 && run.stumps.length < n; k++) {
    const s = { id: ++run.sid, x: 60 + run.rnd() * (STUMP.w - 120), y: 60 + run.rnd() * (STUMP.h - 120), owner: null };
    if (run.stumps.every(o => Math.hypot(o.x - s.x, o.y - s.y) > 110)) run.stumps.push(s);
  }
}

export function stumpInput(run, id, x, y) { const p = run.players.get(id); if (p && p.alive && !p.seat) setDir(p, x, y); }

export function stepStump(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  run.phT -= dt;
  const list = alive(run);
  for (const p of list) if (!p.seat) walk(p, dt, STUMP.speed, STUMP.w, STUMP.h, STUMP.r);
  separate(list.filter(p => !p.seat), STUMP.r, STUMP.w, STUMP.h);
  if (run.ph === 'musica' && run.phT <= 0) {
    // menos tocos que gente: com muita gente saem dois por rodada
    placeStumps(run, Math.max(1, list.length - (list.length > 6 ? 2 : 1)));
    run.ph = 'corre'; run.phT = STUMP.grab;
  } else if (run.ph === 'corre') {
    for (const s of run.stumps) {
      if (s.owner) continue;
      const p = list.find(q => !q.seat && Math.hypot(q.x - s.x, q.y - s.y) < STUMP.r + STUMP.stumpR);
      if (p) { s.owner = p.id; p.seat = s.id; p.x = s.x; p.y = s.y; p.ix = p.iy = 0; }
    }
    if (run.phT <= 0 || run.stumps.every(s => s.owner)) {
      for (const p of list) if (!p.seat) { p.alive = false; p.outRound = run.round; }
      run.ph = 'pausa'; run.phT = STUMP.pause;
    }
  } else if (run.ph === 'pausa' && run.phT <= 0) {
    if (alive(run).length <= 1) { run.over = true; return; }
    run.round++; run.stumps = [];
    for (const p of alive(run)) p.seat = 0;
    run.ph = 'musica'; run.phT = musicLen(run);
  }
  if (run.t >= run.maxSec) run.over = true;
}

export function stumpRanking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, k: p.alive ? Infinity : p.outRound }));
  list.sort((a, b) => b.k - a.k);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.k !== last) { place = i + 1; last = e.k; } return { id: e.id, place }; });
}

// Bot: na música passeia pelo meio; na parada, demora um tico para reagir e corre para o toco livre
// mais perto (troca de alvo se alguém sentar antes).
export function stumpBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || !p.alive || p.seat || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  if (run.ph === 'corre') {
    if (mem.round !== run.round) { mem.round = run.round; mem.react = STUMP.grab - run.phT + (0.15 + run.rnd() * 0.45) * skill; }
    if (STUMP.grab - run.phT < mem.react) return null;
    let best = null, bd = Infinity;
    for (const s of run.stumps) if (!s.owner) { const d = Math.hypot(s.x - p.x, s.y - p.y) * (0.85 + run.rnd() * 0.3 * skill); if (d < bd) { bd = d; best = s; } }
    if (!best) return { k: 'mv', x: 0, y: 0 };
    const [x, y] = unit(best.x - p.x, best.y - p.y);
    return { k: 'mv', x, y };
  }
  mem.wob = (mem.wob ?? run.rnd() * 6) + 0.03 + run.rnd() * 0.02;
  const tx = STUMP.w / 2 + Math.cos(mem.wob) * 260, ty = STUMP.h / 2 + Math.sin(mem.wob * 1.4) * 170;
  const [x, y] = unit(tx - p.x, ty - p.y);
  return { k: 'mv', x: x * 0.8, y: y * 0.8 };
}
