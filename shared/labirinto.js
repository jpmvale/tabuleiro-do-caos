// Minigame "Labirinto": o mesmo labirinto para todo mundo (cada um vê os outros como fantasminhas, sem
// trombar). Saia do canto de cima à esquerda e chegue à saída, embaixo à direita. Quem chega primeiro vence;
// no tempo, conta quem ficou mais perto da saída. Ande segurando as setas/WASD (ou o mouse/dedo).
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const MAZE = {
  id: 'labirinto',
  name: 'Labirinto',
  hint: 'Segure as setas/WASD (ou o mouse/dedo) para andar pelo labirinto. Primeiro na saída vence!',
  introSec: 3, durSec: 55,
  cols: 17, rows: 10, cell: 52,
  stepSec: 0.13,
};
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// labirinto perfeito por busca em profundidade, mais alguns atalhos para ter mais de um caminho.
// walls[c] = 4 bits (cima, direita, baixo, esquerda); 1 = parede
export function makeMaze(seed) {
  const { cols, rows } = MAZE, rnd = rng32(seed), walls = new Array(cols * rows).fill(15), seen = new Set([0]), stack = [0];
  const open = (a, d) => { const [dx, dy] = DIRS[d], b = a + dx + dy * cols; walls[a] &= ~(1 << d); walls[b] &= ~(1 << ((d + 2) % 4)); };
  while (stack.length) {
    const a = stack.at(-1), x = a % cols, y = (a / cols) | 0;
    const opts = [0, 1, 2, 3].filter(d => { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen.has(nx + ny * cols); });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[(rnd() * opts.length) | 0], b = a + DIRS[d][0] + DIRS[d][1] * cols;
    open(a, d); seen.add(b); stack.push(b);
  }
  for (let k = 0; k < 14; k++) {
    const a = (rnd() * cols * rows) | 0, x = a % cols, y = (a / cols) | 0, d = (rnd() * 4) | 0, nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) open(a, d);
  }
  return walls;
}

export const canGo = (walls, a, d) => !(walls[a] & (1 << d));

// distância (em casas) de cada casa até a saída
function distMap(walls) {
  const { cols, rows } = MAZE, dist = new Array(cols * rows).fill(Infinity), exit = cols * rows - 1, q = [exit];
  dist[exit] = 0;
  while (q.length) {
    const a = q.shift();
    for (let d = 0; d < 4; d++) if (canGo(walls, a, d)) { const b = a + DIRS[d][0] + DIRS[d][1] * cols; if (dist[b] === Infinity) { dist[b] = dist[a] + 1; q.push(b); } }
  }
  return dist;
}

export function createMaze(ids, seed = Date.now(), opts = {}) {
  const walls = makeMaze(seed);
  const players = new Map(ids.map(id => [id, { id, cell: 0, dir: -1, wait: 0, finish: 0 }]));
  return { seed, rnd: rng32(seed ^ 0x3a2e), t: -MAZE.introSec, dur: Math.min(MAZE.durSec, opts.maxSec ?? MAZE.durSec), over: false, walls, dist: distMap(walls), players };
}

// entrada: { k:'mv', x, y } como nas arenas; vira a direção dominante (ou parado)
export function mazeInput(run, id, x, y) {
  const p = run.players.get(id);
  if (!p || p.finish) return;
  x = +x || 0; y = +y || 0;
  p.dir = !x && !y ? -1 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
}

export function stepMaze(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  const exit = MAZE.cols * MAZE.rows - 1;
  for (const p of run.players.values()) {
    if (p.finish) continue;
    p.wait -= dt;
    if (p.dir < 0 || p.wait > 0 || !canGo(run.walls, p.cell, p.dir)) continue;
    p.cell += DIRS[p.dir][0] + DIRS[p.dir][1] * MAZE.cols; p.wait = MAZE.stepSec;
    if (p.cell === exit) p.finish = run.t;
  }
  if (run.t >= run.dur || [...run.players.values()].every(p => p.finish)) run.over = true;
}

export const mazeRanking = run => rankBy(run.players, p => (p.finish ? 100000 - Math.round(p.finish * 100) : 0) - run.dist[p.cell]);

// Bot: anda pelo labirinto "à mão": em cada bifurcação pensa um pouco e às vezes entra no corredor errado,
// percebe depois de algumas casas e volta.
export function mazeBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || p.finish || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  if (mem.cell !== p.cell) {
    mem.cell = p.cell;
    const opts = [0, 1, 2, 3].filter(d => canGo(run.walls, p.cell, d) && d !== (mem.came ?? -9));
    const good = opts.filter(d => run.dist[p.cell + DIRS[d][0] + DIRS[d][1] * MAZE.cols] < run.dist[p.cell]);
    if (mem.lost > 0) mem.lost--;
    let d;
    if (mem.lost > 0 && opts.length) d = opts[(run.rnd() * opts.length) | 0];
    else if (opts.length > 1 && run.rnd() < 0.45 * skill) { mem.lost = 3 + ((run.rnd() * 5) | 0); d = opts[(run.rnd() * opts.length) | 0]; }
    else d = good[0] ?? [0, 1, 2, 3].find(k => canGo(run.walls, p.cell, k) && run.dist[p.cell + DIRS[k][0] + DIRS[k][1] * MAZE.cols] < run.dist[p.cell]);
    if (d == null) d = [0, 1, 2, 3].find(k => canGo(run.walls, p.cell, k));
    mem.d = d; mem.came = (d + 2) % 4;
    mem.pause = (opts.length > 1 ? 0.6 + run.rnd() * 0.9 : 0.12 + run.rnd() * 0.2) * skill;
  }
  if ((mem.pause -= 1 / 30) > 0) return { k: 'mv', x: 0, y: 0 };
  const [x, y] = DIRS[mem.d];
  return { k: 'mv', x, y };
}
