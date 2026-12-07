// Minigame "Banquisa": todo mundo em cima de um bloco de gelo de contorno torto que vai derretendo pelas
// bordas. Quem sai do gelo cai na água e está fora. Andar escorrega; Espaço dá um tranco que empurra quem
// estiver na frente. O último em cima do gelo vence.
import { rng32 } from './corredor.js';
import { clamp, setDir, separate, ring, unit } from './arena.js';

export const FLOE = {
  id: 'banquisa',
  name: 'Banquisa',
  hint: 'O gelo está derretendo! WASD/setas andam (escorrega), Espaço dá um tranco. Quem cair na água sai.',
  introSec: 3, durSec: 50,
  w: 900, h: 560, r: 16,
  cx: 450, cy: 280, R: 250,        // tamanho do gelo no começo (o contorno é torto em volta disso)
  accel: 900, maxSpeed: 210, friction: 1.6,
  dash: 520, dashCool: 2,
  meltFrom: 4, meltTo: 38, minScale: 0.16,
  sink: 0.6,                       // segundos afundando antes de sair (só visual)
};

// contorno: raio em função do ângulo, soma de ondas com fases sorteadas (sem círculo nem quadrado)
export function floeShape(seed) {
  const rnd = rng32(seed ^ 0x1ce);
  const waves = [[2, 0.12], [3, 0.1], [5, 0.06], [7, 0.04], [11, 0.025]].map(([k, a]) => [k, a * (0.6 + rnd() * 0.8), rnd() * Math.PI * 2]);
  return { waves, sx: 1.55, sy: 0.95 }; // achatado para caber na tela larga
}
export function floeRadius(shape, ang) {
  let f = 1;
  for (const [k, a, ph] of shape.waves) f += a * Math.sin(k * ang + ph);
  return f;
}
export const floeScale = t => {
  const k = clamp((t - FLOE.meltFrom) / (FLOE.meltTo - FLOE.meltFrom), 0, 1);
  return 1 - (1 - FLOE.minScale) * (k * k * 0.4 + k * 0.6);
};
// quanto de gelo sobra sob (x, y): >0 dentro, <0 fora (em fração do raio)
export function onFloe(shape, scale, x, y) {
  const dx = (x - FLOE.cx) / (FLOE.R * shape.sx * scale), dy = (y - FLOE.cy) / (FLOE.R * shape.sy * scale);
  return floeRadius(shape, Math.atan2(dy, dx)) - Math.hypot(dx, dy);
}
// pontos do contorno (para desenhar)
export function floeOutline(shape, scale, n = 72) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, f = floeRadius(shape, a) * scale;
    pts.push([FLOE.cx + Math.cos(a) * f * FLOE.R * shape.sx, FLOE.cy + Math.sin(a) * f * FLOE.R * shape.sy]);
  }
  return pts;
}

export function createFloe(ids, seed = Date.now(), opts = {}) {
  const shape = floeShape(seed);
  const players = ring(ids, FLOE.w, FLOE.h, FLOE.R * 0.75, FLOE.R * 0.45, () => ({ vx: 0, vy: 0, fx: 1, fy: 0, cool: 0, dashT: 0, dash: false, alive: true, outAt: 0, sinkT: 0 }));
  return { seed, rnd: rng32(seed), shape, t: -FLOE.introSec, dur: Math.min(FLOE.durSec, opts.maxSec ?? FLOE.durSec), over: false, players, scale: 1 };
}

export function floeInput(run, id, m) {
  const p = run.players.get(id);
  if (!p || !p.alive) return;
  if (m.k === 'mv') { setDir(p, m.x, m.y); if (p.ix || p.iy) { const [fx, fy] = unit(p.ix, p.iy); p.fx = fx; p.fy = fy; } }
  if (m.k === 'dash') p.dash = true;
}

export function stepFloe(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) { for (const p of run.players.values()) p.dash = false; return; }
  run.scale = floeScale(run.t);
  const list = [...run.players.values()].filter(p => p.alive && !p.sinkT);
  for (const p of list) {
    p.cool = Math.max(0, p.cool - dt); p.dashT = Math.max(0, p.dashT - dt);
    if (p.dash && p.cool <= 0) { p.vx += p.fx * FLOE.dash; p.vy += p.fy * FLOE.dash; p.cool = FLOE.dashCool; p.dashT = 0.3; }
    p.dash = false;
    p.vx += p.ix * FLOE.accel * dt; p.vy += p.iy * FLOE.accel * dt;
    const sp = Math.hypot(p.vx, p.vy), lim = p.dashT > 0 ? FLOE.maxSpeed + FLOE.dash : FLOE.maxSpeed;
    if (sp > lim) { p.vx *= lim / sp; p.vy *= lim / sp; }
    const f = Math.exp(-FLOE.friction * dt); // gelo: freia pouco
    p.vx *= f; p.vy *= f;
    p.x = clamp(p.x + p.vx * dt, FLOE.r, FLOE.w - FLOE.r); p.y = clamp(p.y + p.vy * dt, FLOE.r, FLOE.h - FLOE.r);
  }
  separate(list, FLOE.r, FLOE.w, FLOE.h, (a, b, nx, ny) => {
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) return;
    const k = rel * 0.95;
    a.vx -= nx * k * 0.45; a.vy -= ny * k * 0.45; b.vx += nx * k; b.vy += ny * k;
  });
  for (const p of list) if (onFloe(run.shape, run.scale, p.x, p.y) < 0) { p.sinkT = FLOE.sink; p.outAt = run.t; p.ix = p.iy = 0; }
  for (const p of run.players.values()) if (p.sinkT) { p.sinkT -= dt; p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt; if (p.sinkT <= 0) { p.sinkT = 0; p.alive = false; } }
  const standing = [...run.players.values()].filter(p => p.alive && !p.sinkT);
  if (standing.length <= 1 && ![...run.players.values()].some(p => p.sinkT > 0)) run.over = true;
  if (run.t >= run.dur) run.over = true;
}

// quem caiu depois fica na frente; quem não caiu divide o 1º
export function floeRanking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, k: p.alive ? Infinity : p.outAt }));
  list.sort((a, b) => b.k - a.k);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.k !== last) { place = i + 1; last = e.k; } return { id: e.id, place }; });
}

// Bot: fica perto do miolo do gelo (o ponto mais seguro) e dá tranco em quem está entre ele e a borda.
export function floeBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || !p.alive || p.sinkT || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  mem.wob = (mem.wob ?? run.rnd() * 6) + 0.05;
  const margin = onFloe(run.shape, run.scale, p.x, p.y);
  const spread = FLOE.R * run.scale * 0.35 * skill;
  const tx = FLOE.cx + Math.cos(mem.wob) * spread * 1.4, ty = FLOE.cy + Math.sin(mem.wob * 1.3) * spread * 0.8;
  // freia antes de chegar: mira no alvo descontando a velocidade
  let [x, y] = unit(tx - p.x - p.vx * 0.5, ty - p.y - p.vy * 0.5);
  if (margin > 0.35 && Math.hypot(tx - p.x, ty - p.y) < 40) { x *= 0.2; y *= 0.2; }
  if (p.cool <= 0 && margin > 0.12) {
    for (const o of run.players.values()) {
      if (o === p || !o.alive || o.sinkT) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d > 90) continue;
      const om = onFloe(run.shape, run.scale, o.x, o.y);
      if (om < margin && run.rnd() < 0.2 / skill) { const [dx, dy] = unit(o.x - p.x, o.y - p.y); return [{ k: 'mv', x: dx, y: dy }, { k: 'dash' }]; }
    }
  }
  if (run.rnd() < 0.04 * skill) { x += (run.rnd() - 0.5) * 1.5; y += (run.rnd() - 0.5) * 1.5; }
  return { k: 'mv', x, y };
}
