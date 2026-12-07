// Minigame "Holofotes": arena escura vista de cima. Depois de uns 5 s, holofotes acendem e passeiam ao
// acaso. Quem ficar mais de 1 s seguido dentro de uma luz está fora. Ninguém se enxerga no escuro: só
// dentro da luz e num clarão fraquinho que acontece a cada 5 s. O último de pé vence.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring, rankBy, unit, clamp } from './arena.js';

export const SPOT = {
  id: 'holofotes',
  name: 'Holofotes',
  hint: 'Está escuro! Ande com WASD ou setas e fuja das luzes: mais de 1 s seguido dentro de uma e você sai. A cada 5 s um clarão mostra onde todos estão.',
  introSec: 3, maxSec: 75,
  w: 900, h: 560, r: 14, speed: 185,
  warmup: 5,             // segundos até os holofotes acenderem
  burn: 1,               // segundos seguidos na luz para sair
  flashEvery: 5, flashLen: 0.45,
  lightR: 78, lightSpeed: 105,
};

function newLight(rnd) {
  return { x: 80 + rnd() * (SPOT.w - 160), y: 80 + rnd() * (SPOT.h - 160), a: rnd() * Math.PI * 2, turn: 0, r: SPOT.lightR * (0.85 + rnd() * 0.35) };
}

export function createSpot(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed), n = ids.length;
  return {
    seed, rnd, t: -SPOT.introSec, maxSec: opts.maxSec ?? SPOT.maxSec, over: false,
    lights: Array.from({ length: 2 + Math.floor(n / 3) }, () => newLight(rnd)), added: 0,
    players: ring(ids, SPOT.w, SPOT.h, 330, 200, () => ({ alive: true, deadAt: null, expo: 0 })),
  };
}

export const spotInput = (run, id, x, y) => { const p = run.players.get(id); if (p?.alive) setDir(p, x, y); };
export const lightsOn = run => run.t >= SPOT.warmup;
// clarão: nos primeiros instantes de cada bloco de 5 s (e o tempo todo antes de acender, para se achar)
export const flashing = run => run.t >= 0 && (run.t < SPOT.warmup || run.t % SPOT.flashEvery < SPOT.flashLen);

export function stepSpot(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const rnd = run.rnd;
  // mais holofotes com o tempo
  // um holofote a mais a cada 10 s depois que acendem
  const want = Math.floor(Math.max(0, run.t - SPOT.warmup) / 10);
  while (run.added < want) { run.lights.push(newLight(rnd)); run.added++; }
  const sp = SPOT.lightSpeed + Math.max(0, run.t - SPOT.warmup) * 1.4;
  for (const L of run.lights) {
    // passeio aleatório suave: a curva muda de tempos em tempos
    if (rnd() < dt * 0.8) L.turn = (rnd() - 0.5) * 2.4;
    L.a += L.turn * dt;
    // com o tempo os holofotes passam a farejar: puxam de leve para quem estiver mais perto
    const hunt = Math.min(1.6, Math.max(0, run.t - 15) * 0.04);
    if (hunt > 0) {
      let best = null, bd = Infinity;
      for (const p of run.players.values()) if (p.alive) { const d = Math.hypot(p.x - L.x, p.y - L.y); if (d < bd) { bd = d; best = p; } }
      if (best) { let da = Math.atan2(best.y - L.y, best.x - L.x) - L.a; da = Math.atan2(Math.sin(da), Math.cos(da)); L.a += Math.sign(da) * Math.min(Math.abs(da), hunt * dt); }
    }
    L.r = Math.min(SPOT.lightR * 1.7, L.r + dt * 0.6);
    L.x += Math.cos(L.a) * sp * dt; L.y += Math.sin(L.a) * sp * dt;
    if (L.x < L.r * 0.5 || L.x > SPOT.w - L.r * 0.5) { L.a = Math.PI - L.a; L.x = clamp(L.x, L.r * 0.5, SPOT.w - L.r * 0.5); }
    if (L.y < L.r * 0.5 || L.y > SPOT.h - L.r * 0.5) { L.a = -L.a; L.y = clamp(L.y, L.r * 0.5, SPOT.h - L.r * 0.5); }
  }
  const alive = [...run.players.values()].filter(p => p.alive);
  for (const p of alive) walk(p, dt, SPOT.speed, SPOT.w, SPOT.h, SPOT.r);
  separate(alive, SPOT.r, SPOT.w, SPOT.h);
  if (lightsOn(run)) for (const p of alive) {
    const lit = run.lights.some(L => Math.hypot(p.x - L.x, p.y - L.y) < L.r);
    p.expo = lit ? p.expo + dt : 0;
    if (p.expo >= SPOT.burn) { p.alive = false; p.deadAt = run.t; }
  }
  const left = alive.filter(p => p.alive).length;
  if ((run.players.size > 1 && left <= 1) || left === 0 || run.t >= run.maxSec) run.over = true;
}

export const spotRanking = run => rankBy(run.players, p => (p.alive ? Infinity : p.deadAt));

// Bot: como as pessoas, não se enxerga no escuro. Guarda onde acha que está (acerta no clarão ou quando
// a luz bate nele) e vai somando o próprio passo, com erro. Foge das luzes a partir desse palpite.
export function spotBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p?.alive || run.t < 0) return null;
  const skill = mem.skill ?? 1, dt = 1 / 30;
  if (mem.bx == null || flashing(run) || p.expo > 0) { mem.bx = p.x; mem.by = p.y; }
  else if (mem.dir) {
    const err = 1 + (run.rnd() - 0.5) * 0.5 * skill;
    mem.bx = clamp(mem.bx + mem.dir.x * SPOT.speed * dt * err + (run.rnd() - 0.5) * 3 * skill, SPOT.r, SPOT.w - SPOT.r);
    mem.by = clamp(mem.by + mem.dir.y * SPOT.speed * dt * err + (run.rnd() - 0.5) * 3 * skill, SPOT.r, SPOT.h - SPOT.r);
  }
  mem.react = (mem.react ?? 0) - dt;
  if (mem.react > 0 && mem.dir) return mem.dir; // tempo de reação
  mem.react = 0.1 + run.rnd() * 0.2 * skill;
  const bx = mem.bx, by = mem.by;
  let fx = 0, fy = 0;
  const look = 0.4 / skill, sp = SPOT.lightSpeed + Math.max(0, run.t - SPOT.warmup) * 1.4;
  for (const L of run.lights) {
    const lx = L.x + Math.cos(L.a) * sp * look, ly = L.y + Math.sin(L.a) * sp * look;
    for (const [x, y] of [[L.x, L.y], [lx, ly]]) {
      const d = Math.hypot(bx - x, by - y), danger = L.r + 60;
      if (d < danger) { const w = (danger - d) / danger; fx += ((bx - x) / (d || 1)) * w; fy += ((by - y) / (d || 1)) * w; }
    }
  }
  const m = 50;
  if (bx < m) fx += 0.6; if (bx > SPOT.w - m) fx -= 0.6; if (by < m) fy += 0.6; if (by > SPOT.h - m) fy -= 0.6;
  if (Math.hypot(fx, fy) < 0.05) {
    mem.wob = (mem.wob ?? run.rnd() * 6) + 0.15;
    fx = Math.cos(mem.wob) * 0.3; fy = Math.sin(mem.wob) * 0.3;
  }
  const [x, y] = Math.hypot(fx, fy) > 0.3 ? unit(fx, fy) : [fx, fy];
  mem.dir = { k: 'mv', x, y };
  return mem.dir;
}
