// Minigame "Rei da colina": um círculo dourado aparece na arena e troca de lugar de tempos em tempos.
// Ficar sozinho dentro dele soma pontos; dividido, quase nada. Espaço dá um tranco que empurra os outros.
import { rng32 } from './corredor.js';
import { clamp, setDir, separate, ring, rankBy, unit } from './arena.js';

export const HILL = {
  id: 'colina',
  name: 'Rei da colina',
  hint: 'Fique sozinho no círculo dourado para somar pontos. WASD/setas andam; Espaço dá um tranco que empurra!',
  introSec: 3, durSec: 45,
  w: 900, h: 560, r: 17,
  accel: 1300, maxSpeed: 240, friction: 5,
  dash: 560, dashCool: 1.8,
  zoneR: 85, zoneEvery: 9, zoneWarn: 2.5,
  shared: 0.2,          // fração dos pontos quando há mais gente no círculo
};

function newZone(run, from) {
  const M = HILL.zoneR + 20;
  for (let k = 0; k < 30; k++) {
    const z = { x: M + run.rnd() * (HILL.w - 2 * M), y: M + run.rnd() * (HILL.h - 2 * M) };
    if (!from || Math.hypot(z.x - from.x, z.y - from.y) > 280) return z;
  }
  return { x: HILL.w / 2, y: HILL.h / 2 };
}

export function createHill(ids, seed = Date.now(), opts = {}) {
  const run = {
    seed, rnd: rng32(seed), t: -HILL.introSec, dur: Math.min(HILL.durSec, opts.maxSec ?? HILL.durSec), over: false,
    zone: null, nextZone: null, zoneT: HILL.zoneEvery,
    players: ring(ids, HILL.w, HILL.h, 330, 210, () => ({ vx: 0, vy: 0, fx: 1, fy: 0, score: 0, cool: 0, dashT: 0, dash: false })),
  };
  run.zone = { x: HILL.w / 2, y: HILL.h / 2 };
  return run;
}

export function hillInput(run, id, m) {
  const p = run.players.get(id);
  if (!p) return;
  if (m.k === 'mv') { setDir(p, m.x, m.y); if (p.ix || p.iy) { const [fx, fy] = unit(p.ix, p.iy); p.fx = fx; p.fy = fy; } }
  if (m.k === 'dash') p.dash = true;
}

export function stepHill(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) { for (const p of run.players.values()) p.dash = false; return; }
  run.zoneT -= dt;
  if (run.zoneT <= HILL.zoneWarn && !run.nextZone) run.nextZone = newZone(run, run.zone);
  if (run.zoneT <= 0) { run.zone = run.nextZone; run.nextZone = null; run.zoneT = HILL.zoneEvery; }
  const list = [...run.players.values()];
  for (const p of list) {
    p.cool = Math.max(0, p.cool - dt); p.dashT = Math.max(0, p.dashT - dt);
    if (p.dash && p.cool <= 0) { p.vx += p.fx * HILL.dash; p.vy += p.fy * HILL.dash; p.cool = HILL.dashCool; p.dashT = 0.3; }
    p.dash = false;
    p.vx += p.ix * HILL.accel * dt; p.vy += p.iy * HILL.accel * dt;
    const sp = Math.hypot(p.vx, p.vy), lim = p.dashT > 0 ? HILL.maxSpeed + HILL.dash : HILL.maxSpeed;
    if (sp > lim) { p.vx *= lim / sp; p.vy *= lim / sp; }
    const f = Math.exp(-HILL.friction * dt * (p.ix || p.iy ? 0.35 : 1));
    p.vx *= f; p.vy *= f;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < HILL.r || p.x > HILL.w - HILL.r) p.vx *= -0.5;
    if (p.y < HILL.r || p.y > HILL.h - HILL.r) p.vy *= -0.5;
    p.x = clamp(p.x, HILL.r, HILL.w - HILL.r); p.y = clamp(p.y, HILL.r, HILL.h - HILL.r);
  }
  // batida: quem vem mais rápido empurra o outro (o tranco é o que manda)
  separate(list, HILL.r, HILL.w, HILL.h, (a, b, nx, ny) => {
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) return;
    const k = rel * 0.9;
    a.vx -= nx * k * 0.5; a.vy -= ny * k * 0.5; b.vx += nx * k; b.vy += ny * k;
  });
  const inZone = list.filter(p => Math.hypot(p.x - run.zone.x, p.y - run.zone.y) < HILL.zoneR);
  for (const p of inZone) p.score += dt * (inZone.length === 1 ? 1 : HILL.shared);
  if (run.t >= run.dur) run.over = true;
}

export const hillRanking = run => rankBy(run.players, p => Math.round(p.score * 10));

// Bot: vai para o círculo (ou para o próximo, quando ele aparece) e dá tranco em quem estiver lá.
export function hillBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const z = run.nextZone && run.zoneT < 1.2 + run.rnd() * 0.5 ? run.nextZone : run.zone;
  mem.wob = (mem.wob ?? run.rnd() * 6) + 0.06;
  const jitter = 35 * (mem.skill ?? 1);
  let [x, y] = unit(z.x + Math.cos(mem.wob) * jitter - p.x, z.y + Math.sin(mem.wob) * jitter - p.y);
  const near = Math.hypot(z.x - p.x, z.y - p.y) < HILL.zoneR * 0.4;
  if (near) { x *= 0.3; y *= 0.3; }
  const rival = [...run.players.values()].find(o => o !== p && Math.hypot(o.x - z.x, o.y - z.y) < HILL.zoneR && Math.hypot(o.x - p.x, o.y - p.y) < 110);
  if (rival && p.cool <= 0 && run.rnd() < 0.08 / (mem.skill ?? 1)) {
    const [dx, dy] = unit(rival.x - p.x, rival.y - p.y);
    return [{ k: 'mv', x: dx, y: dy }, { k: 'dash' }];
  }
  return { k: 'mv', x, y };
}
