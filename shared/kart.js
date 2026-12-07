// Minigame "Racha de carrinhos": corrida vista de cima numa pista fechada, 4 voltas.
// Acelera, freia e vira (setas/WASD) ou segura o mouse/dedo para onde quer ir. Fora da pista o carrinho
// atola na grama. Classificação pela chegada; quem não terminar a tempo fica pela distância percorrida.
// Simulação pura e determinística pela semente: o servidor roda, o cliente só desenha.
import { rng32 } from './corredor.js';

export const KART = {
  id: 'kart',
  name: 'Racha de carrinhos',
  hint: 'Setas ou WASD: ↑ acelera, ↓ freia, ← → vira (ou segure o mouse/dedo para onde quer ir). 4 voltas!',
  introSec: 3,
  maxSec: 90,
  laps: 4,
  w: 1000, h: 640,
  width: 96,          // largura da pista
  r: 13,              // raio de colisão do carrinho
  maxSpeed: 340,
  accel: 420,
  brake: 700,
  drag: 0.6,          // perda por segundo sem acelerar (fração)
  turn: 3.0,          // rad/s na velocidade máxima
  grassMax: 0.42,     // fração da velocidade máxima fora da pista
};

// linha central da pista, amostrada em N pontos
const N = 240;
const center = t => [500 + 400 * Math.cos(t) + 30 * Math.cos(2 * t), 320 + 210 * Math.sin(t) + 75 * Math.sin(3 * t)];
export const TRACK = Array.from({ length: N }, (_, i) => center((i / N) * Math.PI * 2));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ponto da linha central mais perto de (x, y), procurando perto do último conhecido
function nearest(x, y, from) {
  let best = from, bd = Infinity;
  for (let k = -12; k <= 12; k++) {
    const i = (from + k + N) % N, d = Math.hypot(TRACK[i][0] - x, TRACK[i][1] - y);
    if (d < bd) { bd = d; best = i; }
  }
  return [best, bd];
}

export function createKart(ids, seed = Date.now(), opts = {}) {
  const run = { seed, rnd: rng32(seed), t: -KART.introSec, maxSec: opts.maxSec ?? KART.maxSec, players: new Map(), over: false, finished: 0 };
  // largada em fila dupla, atrás da linha (índice 0), apontando no sentido da pista
  const [x0, y0] = TRACK[0], [x1, y1] = TRACK[1];
  const hd = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(hd), ny = Math.cos(hd);
  ids.forEach((id, i) => {
    const row = Math.floor(i / 2) + 1, side = i % 2 ? 1 : -1;
    run.players.set(id, {
      id, x: x0 - Math.cos(hd) * row * 34 + nx * side * 22, y: y0 - Math.sin(hd) * row * 34 + ny * side * 22,
      hd, v: 0, steer: 0, gas: 0, target: null,
      idx: 0, lap: -1, prog: 0, done: false, doneAt: null, place: 0,
    });
  });
  return run;
}

// entrada: { s: -1..1 virar, a: -1..1 acelerar/frear } ou { tx, ty } ponto da pista para onde ir
export function kartInput(run, id, m) {
  const p = run.players.get(id);
  if (!p) return;
  if (m.tx != null && m.ty != null) { p.target = [+m.tx || 0, +m.ty || 0]; return; }
  p.target = null;
  p.steer = clamp(+m.s || 0, -1, 1); p.gas = clamp(+m.a || 0, -1, 1);
}

export function stepKart(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  for (const p of run.players.values()) {
    let steer = p.steer, gas = p.gas;
    if (p.done) { steer = 0; gas = 0; }
    else if (p.target) {
      const want = Math.atan2(p.target[1] - p.y, p.target[0] - p.x), d = wrapA(want - p.hd);
      steer = clamp(d * 2, -1, 1); gas = Math.abs(d) > 2.2 ? 0.3 : 1;
    }
    const [i, off] = nearest(p.x, p.y, p.idx);
    const onTrack = off <= KART.width / 2;
    const vmax = KART.maxSpeed * (onTrack ? 1 : KART.grassMax);
    if (gas > 0) p.v += KART.accel * gas * dt;
    else if (gas < 0) p.v += (p.v > 0 ? KART.brake : KART.accel * 0.5) * gas * dt;
    else p.v -= p.v * KART.drag * dt;
    p.v = clamp(p.v, -vmax * 0.4, Math.max(vmax, p.v - KART.brake * dt)); // na grama, perde velocidade aos poucos
    if (p.v > vmax) p.v = Math.max(vmax, p.v - KART.brake * 1.5 * dt);
    p.hd = wrapA(p.hd + steer * KART.turn * dt * clamp(Math.abs(p.v) / 140, 0, 1) * Math.sign(p.v || 1));
    p.x = clamp(p.x + Math.cos(p.hd) * p.v * dt, KART.r, KART.w - KART.r);
    p.y = clamp(p.y + Math.sin(p.hd) * p.v * dt, KART.r, KART.h - KART.r);
    // voltas: cruzar o índice 0 para a frente conta uma volta; para trás desconta
    const [ni] = nearest(p.x, p.y, i);
    if (p.idx > N * 0.75 && ni < N * 0.25) p.lap++;
    else if (p.idx < N * 0.25 && ni > N * 0.75) p.lap--;
    p.idx = ni;
    p.prog = p.lap * N + p.idx;
    if (!p.done && p.lap >= KART.laps) { p.done = true; p.doneAt = run.t; p.place = ++run.finished; }
  }
  // batidas: empurra um para o lado do outro e tira um pouco de velocidade
  const list = [...run.players.values()];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const A = list[a], B = list[b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.001, min = KART.r * 2;
    if (d >= min) continue;
    const push = (min - d) / 2;
    A.x -= (dx / d) * push; A.y -= (dy / d) * push; B.x += (dx / d) * push; B.y += (dy / d) * push;
    A.v *= 0.97; B.v *= 0.97;
  }
  const racing = list.filter(p => !p.done).length;
  // acaba quando todos chegam, ou 12 s depois do primeiro, ou no tempo máximo
  if (!racing || run.t >= run.maxSec || (run.firstAt != null && run.t - run.firstAt >= 12)) run.over = true;
  if (run.finished && run.firstAt == null) run.firstAt = run.t;
}

// Classificação: quem chegou, pela ordem de chegada; o resto pela distância percorrida.
export function kartRanking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, score: p.done ? 1e9 - p.place : p.prog }));
  list.sort((a, b) => b.score - a.score);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.score !== last) { place = i + 1; last = e.score; } return { id: e.id, place }; });
}

// Bot: mira num ponto da linha central um pouco à frente (com erro) e acelera.
export function kartBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || p.done || run.t < 0) return null;
  mem.look ??= 9 + Math.floor(run.rnd() * 5);
  mem.wob = (mem.wob ?? run.rnd() * 6) + 0.04;
  const [tx, ty] = TRACK[(p.idx + mem.look) % N];
  const want = Math.atan2(ty - p.y, tx - p.x) + Math.sin(mem.wob) * 0.18 * (mem.skill ?? 1);
  const d = wrapA(want - p.hd);
  const s = clamp(d * 2.2, -1, 1);
  const a = Math.abs(d) > 0.7 ? 0.25 : 1 - 0.18 * (mem.skill ?? 1) * (0.5 + 0.5 * Math.sin(mem.wob * 0.7));
  return { k: 'drv', s, a };
}
