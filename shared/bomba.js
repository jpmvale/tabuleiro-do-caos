// Minigame "Bomba-relógio": arena vista de cima. Alguém começa com a bomba; encostar em outro passa a
// bomba para ele. Quando o pavio acaba, quem estiver com ela explode e sai. Uma nova bomba vai para
// alguém ao acaso e o pavio recomeça. O último de pé vence.
// Simulação pura e determinística pela semente: o servidor roda, o cliente só desenha.
import { rng32 } from './corredor.js';

export const BOMB = {
  id: 'bomba',
  name: 'Bomba-relógio',
  hint: 'Ande com WASD ou setas (ou segure o dedo/mouse para onde quer ir). Encoste em alguém para passar a bomba!',
  introSec: 3,
  w: 900, h: 560,         // arena
  r: 16,                  // raio de cada jogador
  speed: 230,             // px/s
  holderBoost: 1.12,      // quem está com a bomba corre um pouco mais
  passCooldown: 0.6,      // quem acabou de passar não recebe de volta na hora
  fuseTotal: 80,          // a soma dos pavios mira nesse tempo de partida (s)
  fuseMin: 7, fuseMax: 16,
  // pilares redondos para dar volta e se esconder
  pillars: [[250, 170, 38], [650, 170, 38], [450, 280, 52], [250, 390, 38], [650, 390, 38]],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createBomb(ids, seed = Date.now()) {
  const rnd = rng32(seed);
  const n = ids.length;
  const run = {
    seed, rnd, t: -BOMB.introSec, players: new Map(), holder: null, fuse: 0, over: false, order: 0,
    fuseLen: clamp(BOMB.fuseTotal / Math.max(1, n - 1), BOMB.fuseMin, BOMB.fuseMax), booms: [],
  };
  // começam numa roda em volta do centro
  ids.forEach((id, i) => {
    const a = (i / n) * Math.PI * 2;
    run.players.set(id, { id, x: BOMB.w / 2 + Math.cos(a) * 230, y: BOMB.h / 2 + Math.sin(a) * 200, ix: 0, iy: 0, alive: true, deadAt: null, deadOrder: 0, cool: 0 });
  });
  giveBomb(run);
  return run;
}

function giveBomb(run) {
  const alive = [...run.players.values()].filter(p => p.alive);
  if (!alive.length) return;
  run.holder = alive[Math.floor(run.rnd() * alive.length)].id;
  run.fuse = run.fuseLen;
}

// entrada: direção desejada (-1..1 em cada eixo)
export function bombInput(run, id, x, y) {
  const p = run.players.get(id);
  if (!p) return;
  const ix = clamp(+x || 0, -1, 1), iy = clamp(+y || 0, -1, 1), l = Math.hypot(ix, iy);
  p.ix = l > 1 ? ix / l : ix; p.iy = l > 1 ? iy / l : iy;
}

export function stepBomb(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const R = BOMB.r;
  for (const p of run.players.values()) {
    if (!p.alive) continue;
    p.cool = Math.max(0, p.cool - dt);
    const sp = BOMB.speed * (p.id === run.holder ? BOMB.holderBoost : 1);
    p.x = clamp(p.x + p.ix * sp * dt, R, BOMB.w - R);
    p.y = clamp(p.y + p.iy * sp * dt, R, BOMB.h - R);
    for (const [cx, cy, cr] of BOMB.pillars) {
      const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy), min = cr + R;
      if (d < min && d > 0.001) { p.x = cx + (dx / d) * min; p.y = cy + (dy / d) * min; }
    }
  }
  // empurrão entre jogadores e passe da bomba
  const alive = [...run.players.values()].filter(p => p.alive);
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    if (d >= R * 2) continue;
    const push = (R * 2 - d) / 2;
    a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push;
    const h = run.holder === a.id ? a : run.holder === b.id ? b : null;
    if (h) {
      const o = h === a ? b : a;
      if (o.cool <= 0 && h.cool <= 0) { run.holder = o.id; h.cool = BOMB.passCooldown; }
    }
  }
  // o empurrão pode jogar alguém para fora: volta para dentro
  for (const p of alive) { p.x = clamp(p.x, R, BOMB.w - R); p.y = clamp(p.y, R, BOMB.h - R); }
  run.fuse -= dt;
  if (run.fuse <= 0) {
    const h = run.players.get(run.holder);
    if (h) { h.alive = false; h.deadAt = run.t; h.deadOrder = ++run.order; run.booms.push({ x: h.x, y: h.y, t: run.t, id: h.id }); }
    const left = [...run.players.values()].filter(p => p.alive);
    if (left.length <= 1) { run.over = true; run.holder = null; return; }
    giveBomb(run);
  }
}

// Classificação: quem explodiu por último fica na frente; quem sobrou vence.
export function bombRanking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, score: p.alive ? Infinity : p.deadOrder }));
  list.sort((a, b) => b.score - a.score);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.score !== last) { place = i + 1; last = e.score; } return { id: e.id, place }; });
}

// Bot: com a bomba, persegue o mais perto; sem, foge de quem está com ela (e das paredes).
export function bombBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p?.alive || run.t < 0) return [0, 0];
  mem.wob = (mem.wob ?? run.rnd() * 6) + 0.05;
  const others = [...run.players.values()].filter(o => o.alive && o.id !== id);
  let vx = 0, vy = 0;
  if (run.holder === id) {
    const t = others.filter(o => o.cool <= 0).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (t) { vx = t.x - p.x; vy = t.y - p.y; }
  } else {
    const h = run.players.get(run.holder);
    if (h) {
      const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
      const fear = d < 260 ? 1 : 0.25;
      vx = (dx / d) * fear; vy = (dy / d) * fear;
    }
    // fica longe das paredes para não ser encurralado
    const m = 90;
    if (p.x < m) vx += (m - p.x) / m; if (p.x > BOMB.w - m) vx -= (p.x - (BOMB.w - m)) / m;
    if (p.y < m) vy += (m - p.y) / m; if (p.y > BOMB.h - m) vy -= (p.y - (BOMB.h - m)) / m;
    vx += Math.cos(mem.wob) * 0.35 * (mem.skill ?? 1); vy += Math.sin(mem.wob) * 0.35 * (mem.skill ?? 1);
  }
  const l = Math.hypot(vx, vy);
  return l > 0.05 ? [vx / l, vy / l] : [0, 0];
}
