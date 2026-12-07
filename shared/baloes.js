// Minigame "Balões": balões sobem do pé da tela balançando. Clique (ou toque) para estourar: colorido vale
// 1, dourado vale 3, o preto com caveira tira 2. Cada balão só estoura uma vez, para quem clicou primeiro.
// Os balões saem de uma lista fixa pela semente; o cliente calcula onde cada um está pelo relógio.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const BALLOON = {
  id: 'baloes',
  name: 'Balões',
  hint: 'Clique (ou toque) nos balões para estourar: colorido +1, dourado +3, o preto tira 2!',
  introSec: 3, durSec: 40,
  w: 900, h: 560, r: 30,
  lag: 0.8,
  pts: { n: 1, g: 3, x: -2 },
};

// posição do balão b no tempo t (ou null se não está na tela)
export function balloonAt(b, t) {
  const a = t - b.t0;
  if (a < 0) return null;
  const y = BALLOON.h + 40 - a * b.v;
  if (y < -50) return null;
  return [b.x0 + Math.sin(a * b.f + b.ph) * b.amp, y];
}

export function createBalloon(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed), list = [];
  let t = 0.2;
  while (t < BALLOON.durSec - 1) {
    const r = rnd();
    list.push({
      id: list.length + 1, t0: Math.round(t * 100) / 100, x0: Math.round(60 + rnd() * (BALLOON.w - 120)),
      v: Math.round(110 + rnd() * 70 + t * 2.5), amp: Math.round(10 + rnd() * 30), f: Math.round((1 + rnd() * 1.5) * 100) / 100,
      ph: Math.round(rnd() * 6.28 * 100) / 100, type: r < 0.1 ? 'g' : r < 0.24 ? 'x' : 'n', c: (rnd() * 6) | 0,
    });
    t += Math.max(0.16, 0.42 - t * 0.006) * (0.5 + rnd());
  }
  const players = new Map(ids.map(id => [id, { id, score: 0, pops: 0 }]));
  return { seed, rnd: rng32(seed ^ 0xb0b), t: -BALLOON.introSec, dur: Math.min(BALLOON.durSec, opts.maxSec ?? BALLOON.durSec), over: false, list, popped: new Map(), players };
}

// jogada: { k:'pop', n: id do balão, at: tempo do jogo em que o cliente clicou }
export function balloonPop(run, id, n, at) {
  const p = run.players.get(id), b = run.list[(n | 0) - 1];
  at = +at;
  if (!p || !b || run.popped.has(b.id) || !Number.isFinite(at) || run.t < 0) return;
  if (at > run.t + 0.1 || at < run.t - BALLOON.lag || !balloonAt(b, at)) return; // fora da tela no momento do clique
  run.popped.set(b.id, id);
  p.score += BALLOON.pts[b.type]; p.pops++;
}

export function stepBalloon(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t >= run.dur) run.over = true;
}

export const balloonRanking = run => rankBy(run.players, p => p.score);

// Bot: escolhe um balão bom à vista, demora o tempo de reação e às vezes erra (ou cai no preto).
export function balloonBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  if (mem.n && (run.popped.has(mem.n) || !balloonAt(run.list[mem.n - 1], run.t))) mem.n = 0;
  if (!mem.n) {
    const vis = run.list.filter(b => b.t0 <= run.t && !run.popped.has(b.id) && balloonAt(b, run.t) && (b.type !== 'x' || run.rnd() < 0.03 * skill));
    if (!vis.length) return null;
    const b = vis.find(q => q.type === 'g' && run.rnd() < 0.7) || vis[(run.rnd() * vis.length) | 0];
    mem.n = b.id; mem.when = run.t + (0.75 + run.rnd() * 0.8) * skill; mem.miss = run.rnd() < 0.18 * skill;
  }
  if (run.t < mem.when) return null;
  const n = mem.n; mem.n = 0;
  return mem.miss ? null : { k: 'pop', n, at: run.t };
}
