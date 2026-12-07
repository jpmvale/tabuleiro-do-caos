// Minigame "Tinta": o chão da arena é um quadriculado em branco e cada um pinta com a sua cor por onde
// passa (pisar na tinta dos outros cobre com a sua). De tempos em tempos cai um balde que pinta uma
// mancha grande em volta de quem pegar. Quem tiver mais chão pintado no fim vence.
import { rng32 } from './corredor.js';
import { setDir, walk, separate, ring, rankBy, unit } from './arena.js';

export const PAINT = {
  id: 'tinta',
  name: 'Tinta',
  hint: 'Pinte o chão com a sua cor andando por ele (WASD/setas ou segure o mouse/dedo). Pegue os baldes!',
  introSec: 3, durSec: 40,
  w: 900, h: 560, r: 16, speed: 230,
  cell: 30, cols: 30, rows: 18,
  bucketEvery: 6, bucketR: 2.6,     // raio da mancha do balde, em casas
};

export function createPaint(ids, seed = Date.now(), opts = {}) {
  const players = ring(ids, PAINT.w, PAINT.h, 330, 200, () => ({ cells: 0 }));
  ids.forEach((id, i) => { players.get(id).n = i + 1; });
  return {
    seed, rnd: rng32(seed), t: -PAINT.introSec, dur: Math.min(PAINT.durSec, opts.maxSec ?? PAINT.durSec), over: false,
    players, grid: new Uint8Array(PAINT.cols * PAINT.rows), buckets: [], nextBucket: 3, bid: 0,
  };
}

const cellAt = (x, y) => {
  const c = Math.floor(x / PAINT.cell), r = Math.floor(y / PAINT.cell);
  return c >= 0 && r >= 0 && c < PAINT.cols && r < PAINT.rows ? r * PAINT.cols + c : -1;
};
function paint(run, i, n) {
  const old = run.grid[i];
  if (old === n) return;
  for (const p of run.players.values()) { if (p.n === old) p.cells--; if (p.n === n) p.cells++; }
  run.grid[i] = n;
}

export function paintInput(run, id, x, y) { const p = run.players.get(id); if (p) setDir(p, x, y); }

export function stepPaint(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const list = [...run.players.values()];
  for (const p of list) walk(p, dt, PAINT.speed, PAINT.w, PAINT.h, PAINT.r);
  separate(list, PAINT.r, PAINT.w, PAINT.h);
  for (const p of list) {
    // pinta a casa do centro e as vizinhas que o corpo encosta
    for (const [dx, dy] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) { const i = cellAt(p.x + dx, p.y + dy); if (i >= 0) paint(run, i, p.n); }
  }
  run.nextBucket -= dt;
  if (run.nextBucket <= 0 && run.buckets.length < 2) {
    run.nextBucket = PAINT.bucketEvery;
    run.buckets.push({ id: ++run.bid, x: 60 + run.rnd() * (PAINT.w - 120), y: 60 + run.rnd() * (PAINT.h - 120) });
  }
  for (const b of run.buckets.slice()) {
    const p = list.find(q => Math.hypot(q.x - b.x, q.y - b.y) < PAINT.r + 16);
    if (!p) continue;
    run.buckets.splice(run.buckets.indexOf(b), 1);
    const c0 = Math.floor(b.x / PAINT.cell), r0 = Math.floor(b.y / PAINT.cell), R = PAINT.bucketR;
    for (let r = Math.floor(r0 - R); r <= r0 + R; r++) for (let c = Math.floor(c0 - R); c <= c0 + R; c++) {
      // mancha de contorno torto: o raio muda um pouco por casa
      const d = Math.hypot(c - c0, r - r0), wob = ((c * 7 + r * 13 + run.bid) % 5) * 0.25;
      if (d <= R + wob - 0.4 && c >= 0 && r >= 0 && c < PAINT.cols && r < PAINT.rows) paint(run, r * PAINT.cols + c, p.n);
    }
  }
  if (run.t >= run.dur) run.over = true;
}

export const paintRanking = run => rankBy(run.players, p => p.cells);
// grade como texto: um caractere por casa ('.' em branco, '1'..'9','a' para os jogadores)
export const paintGrid = run => Array.from(run.grid, n => (n ? n.toString(36) : '.')).join('');

// Bot: escolhe um pedaço do chão com bastante coisa que não é dele, perto, e vai até lá; balde perto atrai.
export function paintBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  const bucket = run.buckets.find(b => Math.hypot(b.x - p.x, b.y - p.y) < 260 / skill);
  if (bucket) { const [x, y] = unit(bucket.x - p.x, bucket.y - p.y); return { k: 'mv', x, y }; }
  mem.left = (mem.left ?? 0) - 1 / 30;
  if (!mem.tx || mem.left <= 0 || Math.hypot(mem.tx - p.x, mem.ty - p.y) < 20) {
    let best = null, bs = -Infinity;
    for (let k = 0; k < 14; k++) {
      const c = (run.rnd() * PAINT.cols) | 0, r = (run.rnd() * PAINT.rows) | 0;
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc >= 0 && rr >= 0 && cc < PAINT.cols && rr < PAINT.rows && run.grid[rr * PAINT.cols + cc] !== p.n) n++;
      }
      const x = (c + 0.5) * PAINT.cell, y = (r + 0.5) * PAINT.cell, sc = n - Math.hypot(x - p.x, y - p.y) / 55 + run.rnd() * 2 * skill;
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    [mem.tx, mem.ty] = best; mem.left = 1.2 + run.rnd() * 1.5;
  }
  const [x, y] = unit(mem.tx - p.x, mem.ty - p.y);
  return { k: 'mv', x, y };
}
