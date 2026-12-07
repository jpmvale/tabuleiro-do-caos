// Minigame "Chuva de estrelas": estrelas caem na arena; junte o máximo em 40 s. Estrela dourada vale 3.
// Bombinhas caem também: a sombra avisa onde. Quem estiver embaixo fica tonto e perde 2 estrelas.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring, rankBy, unit } from './arena.js';

export const RAIN = {
  id: 'estrelas',
  name: 'Chuva de estrelas',
  hint: 'Ande com WASD ou setas (ou segure o mouse/dedo) e junte estrelas. Fuja das sombras: é bomba caindo!',
  introSec: 3, durSec: 40,
  w: 900, h: 560, r: 16, speed: 235,
  maxStars: 14, starLife: 8, bombFall: 1.3, bombR: 60, stun: 1.4, bombLoss: 2,
};

export function createRain(ids, seed = Date.now(), opts = {}) {
  return {
    seed, rnd: rng32(seed), t: -RAIN.introSec, dur: Math.min(RAIN.durSec, opts.maxSec ?? RAIN.durSec), over: false,
    stars: [], bombs: [], booms: [], nextStar: 0, nextBomb: 2, nid: 1,
    players: ring(ids, RAIN.w, RAIN.h, 200, 140, () => ({ score: 0, stun: 0 })),
  };
}

export const rainInput = (run, id, x, y) => { const p = run.players.get(id); if (p) setDir(p, x, y); };

export function stepRain(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const r = run.rnd, M = 40;
  run.nextStar -= dt;
  if (run.nextStar <= 0 && run.stars.length < RAIN.maxStars) {
    run.nextStar = 0.32 + r() * 0.25;
    run.stars.push({ id: run.nid++, x: M + r() * (RAIN.w - 2 * M), y: M + r() * (RAIN.h - 2 * M), v: r() < 0.12 ? 3 : 1, life: RAIN.starLife });
  }
  run.nextBomb -= dt;
  if (run.nextBomb <= 0) {
    run.nextBomb = Math.max(0.45, 1.5 - run.t * 0.025);
    // metade das bombas mira perto de alguém
    const ps = [...run.players.values()], tgt = r() < 0.5 && ps.length ? ps[Math.floor(r() * ps.length)] : null;
    const x = tgt ? tgt.x + (r() - 0.5) * 120 : M + r() * (RAIN.w - 2 * M), y = tgt ? tgt.y + (r() - 0.5) * 120 : M + r() * (RAIN.h - 2 * M);
    run.bombs.push({ id: run.nid++, x: Math.max(M, Math.min(RAIN.w - M, x)), y: Math.max(M, Math.min(RAIN.h - M, y)), fall: RAIN.bombFall });
  }
  for (const s of run.stars) s.life -= dt;
  run.stars = run.stars.filter(s => s.life > 0);
  const list = [...run.players.values()];
  for (const p of list) {
    p.stun = Math.max(0, p.stun - dt);
    if (p.stun <= 0) walk(p, dt, RAIN.speed, RAIN.w, RAIN.h, RAIN.r);
  }
  separate(list, RAIN.r, RAIN.w, RAIN.h);
  for (const p of list) if (p.stun <= 0) for (const s of run.stars) if (s.life > 0 && Math.hypot(s.x - p.x, s.y - p.y) < RAIN.r + 14) { p.score += s.v; s.life = 0; }
  for (const b of run.bombs) {
    b.fall -= dt;
    if (b.fall <= 0) {
      run.booms.push({ x: b.x, y: b.y, t: run.t });
      for (const p of list) if (Math.hypot(p.x - b.x, p.y - b.y) < RAIN.bombR + RAIN.r * 0.5 && p.stun <= 0) { p.stun = RAIN.stun; p.score = Math.max(0, p.score - RAIN.bombLoss); }
    }
  }
  run.bombs = run.bombs.filter(b => b.fall > 0);
  run.booms = run.booms.filter(b => run.t - b.t < 1);
  if (run.t >= run.dur) run.over = true;
}

export const rainRanking = run => rankBy(run.players, p => p.score);

// Bot: vai para a melhor estrela (valor ÷ distância) e foge de sombra de bomba.
export function rainBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  let fx = 0, fy = 0;
  for (const b of run.bombs) {
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < RAIN.bombR + 45 && b.fall < 1.1) { fx += (p.x - b.x) / (d || 1); fy += (p.y - b.y) / (d || 1); }
  }
  if (fx || fy) { const [x, y] = unit(fx, fy); return { k: 'mv', x, y }; }
  mem.pickT = (mem.pickT ?? 0) - 1 / 30;
  let tgt = run.stars.find(s => s.id === mem.star && s.life > 0);
  if (!tgt || mem.pickT <= 0) {
    mem.pickT = 0.4;
    let best = -Infinity;
    for (const s of run.stars) {
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      const rival = [...run.players.values()].some(o => o !== p && Math.hypot(s.x - o.x, s.y - o.y) < d * 0.6);
      const v = (s.v / (d + 80)) * (rival ? 0.4 : 1) * (s.life < d / RAIN.speed ? 0.1 : 1) + run.rnd() * 0.004 * (mem.skill ?? 1);
      if (v > best) { best = v; tgt = s; }
    }
    mem.star = tgt?.id;
  }
  if (!tgt) return { k: 'mv', x: 0, y: 0 };
  const [x, y] = unit(tgt.x - p.x, tgt.y - p.y);
  return { k: 'mv', x, y };
}
