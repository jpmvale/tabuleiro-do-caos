// Tabuleiros: grafos de casas com sentido único. Em todo cruzamento quem está andando escolhe por onde
// seguir. O mesmo arquivo desenha (cliente) e decide (servidor). Para pôr um tabuleiro novo: descreva
// os pontos fixos e as trilhas, registre em BOARDS e confira com `node tools/regras.js`.
import { rng32 } from './corredor.js';

export const STEP = 82; // distância desejada entre casas vizinhas

// Tipos de casa
export const SPACE = {
  inicio:   { name: 'Início', color: '#e8e8e8' },
  azul:     { name: 'Azul: +3 estrelas', color: '#3d8bfd' },
  vermelho: { name: 'Vermelha: −3 estrelas', color: '#e5484d' },
  item:     { name: 'Item: ganha um item', color: '#30c48d' },
  sorte:    { name: 'Sorte: algo inesperado', color: '#b06cff' },
};

// ---------- montagem ----------
// Catmull-Rom: curva que passa por todos os pontos
function spline(pts, per = 24) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// def: { anchors: {nome: [x, y]}, start, routes: [{ name, pts: [nome...], kinds, bend?, fixed?, wiggle? }] }
//  - bend: entorta cada trecho num arco (tabuleiro 1)
//  - wiggle: entorta cada trecho com curvas irregulares sorteadas (tabuleiro 2)
function makeBoard(def) {
  const spaces = [], edges = [], id = {}, rnd = rng32(def.seed || 1);
  const add = (x, y, type, anchor = null) => { const s = { i: spaces.length, x: Math.round(x), y: Math.round(y), type, anchor }; spaces.push(s); return s.i; };
  // o início primeiro (casa 0), depois os outros pontos fixos
  const names = [def.start, ...Object.keys(def.anchors).filter(k => k !== def.start)];
  for (const k of names) { const [x, y] = def.anchors[k]; id[k] = add(x, y, k === def.start ? 'inicio' : 'azul', k); }
  let flip = 1;
  for (const r of def.routes) {
    let kind = 0;
    for (let s = 0; s + 1 < r.pts.length; s++) {
      const a = def.anchors[r.pts[s]], b = def.anchors[r.pts[s + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      // a linha do trecho, já curvada
      let line;
      if (r.wiggle) {
        const ctrl = [a];
        for (const t of [0.3, 0.65]) { const off = (rnd() * 2 - 1) * r.wiggle * len; ctrl.push([a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off]); }
        ctrl.push(b);
        line = spline(ctrl);
      } else {
        const bend = r.fixed ? r.bend : r.bend * (flip = -flip);
        line = Array.from({ length: 49 }, (_, j) => { const t = j / 48, off = Math.sin(t * Math.PI) * bend; return [a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off]; });
      }
      // casas espalhadas pelo comprimento da curva
      const acc = [0];
      for (let j = 1; j < line.length; j++) acc.push(acc[j - 1] + Math.hypot(line[j][0] - line[j - 1][0], line[j][1] - line[j - 1][1]));
      const total = acc[acc.length - 1], n = Math.max(0, Math.round(total / STEP) - 1);
      let prev = id[r.pts[s]], j = 0;
      for (let q = 1; q <= n; q++) {
        const want = (q / (n + 1)) * total;
        while (acc[j] < want) j++;
        const cur = add(line[j][0], line[j][1], r.kinds[kind++ % r.kinds.length]);
        spaces[cur].route = r.name;
        edges.push([prev, cur]); prev = cur;
      }
      edges.push([prev, id[r.pts[s + 1]]]);
    }
  }
  relax(spaces);
  return finish(def, spaces, edges);
}

// afasta casas que ficaram encostadas (duas trilhas chegando juntas num cruzamento); pontos fixos não se mexem
function relax(spaces, min = 58) {
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < spaces.length; i++) for (let j = i + 1; j < spaces.length; j++) {
      const a = spaces[i], b = spaces[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      if (d >= min || (a.anchor && b.anchor)) continue;
      const push = (min - d) / (a.anchor || b.anchor ? 1 : 2), nx = dx / d, ny = dy / d;
      if (!a.anchor) { a.x -= nx * push; a.y -= ny * push; }
      if (!b.anchor) { b.x += nx * push; b.y += ny * push; }
      moved = true;
    }
    if (!moved) break;
  }
  for (const p of spaces) { p.x = Math.round(p.x); p.y = Math.round(p.y); }
}

function finish(def, SPACES, EDGES) {
  const NEXT = SPACES.map(() => []);
  for (const [a, b] of EDGES) NEXT[a].push(b);
  const START = 0;
  // menor número de casas de cada casa até cada outra (andando só para a frente)
  const DIST = SPACES.map(({ i: from }) => {
    const d = new Array(SPACES.length).fill(Infinity), q = [from];
    d[from] = 0;
    for (let h = 0; h < q.length; h++) { const u = q[h]; for (const v of NEXT[u]) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  });
  // quantas casas faltam de a até b (se a === b, a volta mais curta até voltar ali)
  const distance = (a, b) => (a === b ? Math.min(...NEXT[a].map(n => 1 + DIST[n][b])) : DIST[a][b]);
  // casas do menor caminho de a até b (sem a, com b): a "luz dourada" até o baú
  const pathTo = (a, b) => {
    const out = [];
    let cur = a;
    do {
      cur = NEXT[cur].reduce((best, n) => (DIST[n][b] < DIST[best][b] ? n : best), NEXT[cur][0]);
      out.push(cur);
    } while (cur !== b && out.length < SPACES.length);
    return out;
  };
  const arrowTo = (a, b) => {
    const ang = Math.atan2(SPACES[b].y - SPACES[a].y, SPACES[b].x - SPACES[a].x);
    return ARROWS[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
  };
  // casas onde o baú pode aparecer: casas comuns (não cruzamento) longe do início
  const CHEST_SPOTS = SPACES.filter(s => !s.anchor && s.i !== START && distance(START, s.i) >= 4).map(s => s.i);
  const pickChest = (rng = Math.random, from = -1) => {
    const ok = CHEST_SPOTS.filter(i => from < 0 || Math.min(distance(from, i), distance(i, from)) >= 10);
    return ok[Math.floor(rng() * ok.length)];
  };
  return { id: def.id, name: def.name, desc: def.desc, W: def.W, H: def.H, theme: def.theme, deco: def.deco || [], SPACES, EDGES, NEXT, START, distance, pathTo, arrowTo, CHEST_SPOTS, pickChest };
}
export const ARROWS = ['➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️', '⬆️', '↗️'];

// mancha irregular (lagos, ilhas): um polígono com o raio variando pelo sorteio
function blob(rnd, cx, cy, rx, ry, n = 18, rough = 0.28) {
  const pts = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, f = 1 - rough / 2 + rnd() * rough; pts.push([Math.round(cx + Math.cos(a) * rx * f), Math.round(cy + Math.sin(a) * ry * f)]); }
  return pts;
}

// tufos espalhados ao acaso dentro de uma área (juncos, mato)
function scatter(rnd, cx, cy, rx, ry, n) {
  const pts = [];
  while (pts.length < n) { const x = rnd() * 2 - 1, y = rnd() * 2 - 1; if (x * x + y * y < 1) pts.push([Math.round(cx + x * rx), Math.round(cy + y * ry)]); }
  return pts;
}
// pedra irregular para desenhar uma casa: 9 cantos com raio sorteado pela casa (sempre igual para a mesma casa)
export function stoneShape(i) {
  const r = rng32(i * 7919 + 13), pts = [];
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2 + r() * 0.3, f = 0.8 + r() * 0.35; pts.push([Math.cos(a) * f, Math.sin(a) * f]); }
  return pts;
}

// ---------- Tabuleiro 1: Grande Cruzamento ----------
const CRUZ = makeBoard({
  id: 'cruzamento', name: 'Grande Cruzamento', desc: 'Um anel enorme e seis trilhas que se cruzam no meio.',
  W: 2400, H: 1600, start: 'R0', theme: 'cruz',
  anchors: {
    R0: [190, 800], R1: [330, 330], R2: [860, 150], RT: [1200, 140], R3: [1540, 150], R4: [2070, 330],
    R5: [2210, 800], R6: [2070, 1270], R7: [1540, 1450], RB: [1200, 1460], R8: [860, 1450], R9: [330, 1270],
    C: [1200, 800], M1: [680, 800], M2: [1720, 800], V1: [1200, 470], V2: [1200, 1130],
    X1: [800, 470], X2: [1600, 470], Y1: [800, 1140], Y2: [1600, 1140],
  },
  routes: [
    { name: 'Anel', pts: ['R0', 'R1', 'R2', 'RT', 'R3', 'R4', 'R5', 'R6', 'R7', 'RB', 'R8', 'R9', 'R0'], bend: -40, fixed: true,
      kinds: ['azul', 'azul', 'vermelho', 'azul', 'item', 'azul', 'sorte', 'azul', 'vermelho', 'azul', 'item'] },
    { name: 'Avenida', pts: ['R0', 'M1', 'C', 'M2', 'R5'], bend: 30, kinds: ['azul', 'sorte', 'azul', 'vermelho', 'azul', 'item'] },
    { name: 'Descida', pts: ['RT', 'V1', 'C', 'V2', 'RB'], bend: 25, kinds: ['vermelho', 'azul', 'sorte', 'azul', 'item'] },
    { name: 'Mirante', pts: ['R1', 'X1', 'V1', 'X2', 'R4'], bend: 30, kinds: ['azul', 'item', 'azul', 'sorte', 'vermelho'] },
    { name: 'Vale', pts: ['R6', 'Y2', 'V2', 'Y1', 'R9'], bend: 30, kinds: ['azul', 'sorte', 'vermelho', 'azul', 'item'] },
    { name: 'Ladeira oeste', pts: ['R2', 'X1', 'M1', 'Y1', 'R8'], bend: 20, kinds: ['sorte', 'vermelho', 'azul', 'vermelho', 'item'] },
    { name: 'Ladeira leste', pts: ['R7', 'Y2', 'M2', 'X2', 'R3'], bend: 20, kinds: ['vermelho', 'sorte', 'azul', 'item', 'vermelho'] },
  ],
});

// ---------- Tabuleiro 2: Pântano Torto ----------
// Nada de anel redondo: trilhas tortas de lama entre lagos de contorno irregular.
const prnd = rng32(77);
const PANT = makeBoard({
  id: 'pantano', name: 'Pântano Torto', desc: 'Trilhas tortas de lama entre lagos, pontes podres e atalhos de sapo.',
  W: 2600, H: 1700, start: 'S', theme: 'pantano', seed: 2026,
  anchors: {
    S: [230, 1230], A: [470, 700], B: [930, 380], C: [1420, 250], D: [1960, 330], E: [2380, 760],
    F: [2240, 1290], G: [1760, 1520], H: [1230, 1390], I: [700, 1520],
    L: [690, 1060], J: [1130, 860], K: [1610, 880], M: [1960, 830],
  },
  routes: [
    { name: 'Trilha da lama', pts: ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'S'], wiggle: 0.22,
      kinds: ['azul', 'item', 'azul', 'vermelho', 'azul', 'sorte', 'azul', 'azul', 'vermelho', 'item', 'azul', 'sorte'] },
    { name: 'Trilha do lodo', pts: ['B', 'J', 'H'], wiggle: 0.25, kinds: ['vermelho', 'azul', 'sorte', 'azul', 'item'] },
    { name: 'Ponte podre', pts: ['C', 'K', 'G'], wiggle: 0.2, kinds: ['sorte', 'vermelho', 'item', 'vermelho', 'azul'] },
    { name: 'Brejo', pts: ['A', 'L', 'I'], wiggle: 0.25, kinds: ['azul', 'sorte', 'vermelho', 'item'] },
    { name: 'Vau dos sapos', pts: ['L', 'J', 'K', 'M', 'E'], wiggle: 0.22, kinds: ['item', 'azul', 'vermelho', 'sorte', 'azul'] },
    { name: 'Raiz velha', pts: ['D', 'M', 'F'], wiggle: 0.25, kinds: ['vermelho', 'sorte', 'azul', 'item'] },
  ],
  deco: [
    { k: 'lago', pts: blob(prnd, 900, 700, 150, 95, 22) },
    { k: 'lago', pts: blob(prnd, 1400, 560, 110, 80, 20) },
    { k: 'lago', pts: blob(prnd, 1420, 1150, 150, 85, 22) },
    { k: 'lago', pts: blob(prnd, 2000, 1080, 90, 120, 20) },
    { k: 'lago', pts: blob(prnd, 420, 1000, 70, 120, 18) },
    { k: 'junco', pts: scatter(prnd, 1700, 640, 90, 60, 16) },
    { k: 'junco', pts: scatter(prnd, 950, 1180, 100, 60, 18) },
    { k: 'junco', pts: scatter(prnd, 2300, 450, 70, 100, 14) },
    { k: 'junco', pts: scatter(prnd, 600, 330, 120, 50, 12) },
    { k: 'junco', pts: scatter(prnd, 1150, 1600, 160, 40, 14) },
  ],
});
// contorno da terra firme: irregular, em volta de todas as casas
PANT.deco.unshift({ k: 'terra', pts: blob(rng32(5), PANT.W / 2, PANT.H / 2, PANT.W * 0.53, PANT.H * 0.56, 40, 0.12) });

// enfeites que caem longe das trilhas (árvores, flores, pedras): sorteia e descarta o que ficaria em cima de casa
function clearOf(board, pts, d) {
  return pts.filter(([x, y]) => board.SPACES.every(sp => Math.hypot(sp.x - x, sp.y - y) > d));
}
function sprinkle(board, rnd, k, icons, n, d = 70) {
  const pts = clearOf(board, scatter(rnd, board.W / 2, board.H / 2, board.W * 0.47, board.H * 0.45, n), d);
  return { k, icons, pts: pts.map(([x, y], i) => [x, y, i % icons.length, Math.round(26 + rnd() * 18)]) };
}
// Grande Cruzamento: um vale florido de contorno torto, com lagoas nos vãos entre as trilhas
{
  const r = rng32(404);
  CRUZ.deco.push({ k: 'campo', pts: blob(rng32(11), CRUZ.W / 2, CRUZ.H / 2, CRUZ.W * 0.53, CRUZ.H * 0.56, 44, 0.1) });
  for (const [x, y, rx, ry] of [[1000, 640, 70, 55], [1420, 980, 80, 50], [520, 560, 60, 80], [1880, 1040, 60, 75], [1210, 300, 60, 34]]) {
    const lake = blob(r, x, y, rx, ry, 18, 0.3);
    if (clearOf(CRUZ, lake, 34).length === lake.length) CRUZ.deco.push({ k: 'lago', pts: lake });
  }
  CRUZ.deco.push(sprinkle(CRUZ, r, 'emoji', ['🌳', '🌲', '🌳', '🌼', '🪨', '🌷', '🍄'], 260, 62));
}
PANT.deco.push(sprinkle(PANT, rng32(909), 'emoji', ['🪵', '🍄', '🪷', '🐸', '🪨'], 90, 70));

export const BOARDS = { cruzamento: CRUZ, pantano: PANT };
export const BOARD_IDS = Object.keys(BOARDS);
export const getBoard = id => BOARDS[id] || CRUZ;
