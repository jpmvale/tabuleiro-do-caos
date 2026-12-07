// Tabuleiro: um grafo de casas com sentido único. Um anel grande por fora e várias trilhas cortando o
// meio, que se cruzam umas com as outras. Em todo cruzamento quem está andando escolhe por onde seguir.
// O mesmo arquivo desenha (cliente) e decide (servidor). Coordenadas num espaço virtual de 2400 × 1600.

export const BOARD_W = 2400, BOARD_H = 1600;
export const STEP = 82; // distância desejada entre casas vizinhas

// Tipos de casa
export const SPACE = {
  inicio:   { name: 'Início', color: '#e8e8e8' },
  azul:     { name: 'Azul: +3 estrelas', color: '#3d8bfd' },
  vermelho: { name: 'Vermelha: −3 estrelas', color: '#e5484d' },
  item:     { name: 'Item: ganha um item', color: '#30c48d' },
  sorte:    { name: 'Sorte: algo inesperado', color: '#b06cff' },
};

// Pontos fixos (cruzamentos e curvas). Cada um vira uma casa.
const P = {
  // anel, no sentido horário
  R0: [190, 800], R1: [330, 330], R2: [860, 150], RT: [1200, 140], R3: [1540, 150], R4: [2070, 330],
  R5: [2210, 800], R6: [2070, 1270], R7: [1540, 1450], RB: [1200, 1460], R8: [860, 1450], R9: [330, 1270],
  // miolo
  C: [1200, 800], M1: [680, 800], M2: [1720, 800], V1: [1200, 470], V2: [1200, 1130],
  X1: [800, 470], X2: [1600, 470], Y1: [800, 1140], Y2: [1600, 1140],
};

// Trilhas: sequências de pontos fixos, percorridas nessa ordem. Entre dois pontos nascem casas comuns.
// `bend` entorta o trecho para a trilha não ficar reta demais.
const ROUTES = [
  { name: 'Anel', pts: ['R0', 'R1', 'R2', 'RT', 'R3', 'R4', 'R5', 'R6', 'R7', 'RB', 'R8', 'R9', 'R0'], bend: -40, fixed: true,
    kinds: ['azul', 'azul', 'vermelho', 'azul', 'item', 'azul', 'sorte', 'azul', 'vermelho', 'azul', 'item'] },
  { name: 'Avenida', pts: ['R0', 'M1', 'C', 'M2', 'R5'], bend: 30, kinds: ['azul', 'sorte', 'azul', 'vermelho', 'azul', 'item'] },
  { name: 'Descida', pts: ['RT', 'V1', 'C', 'V2', 'RB'], bend: 25, kinds: ['vermelho', 'azul', 'sorte', 'azul', 'item'] },
  { name: 'Mirante', pts: ['R1', 'X1', 'V1', 'X2', 'R4'], bend: 30, kinds: ['azul', 'item', 'azul', 'sorte', 'vermelho'] },
  { name: 'Vale', pts: ['R6', 'Y2', 'V2', 'Y1', 'R9'], bend: 30, kinds: ['azul', 'sorte', 'vermelho', 'azul', 'item'] },
  { name: 'Ladeira oeste', pts: ['R2', 'X1', 'M1', 'Y1', 'R8'], bend: 20, kinds: ['sorte', 'vermelho', 'azul', 'vermelho', 'item'] },
  { name: 'Ladeira leste', pts: ['R7', 'Y2', 'M2', 'X2', 'R3'], bend: 20, kinds: ['vermelho', 'sorte', 'azul', 'item', 'vermelho'] },
];

function build() {
  const spaces = [], edges = [], id = {};
  const add = (x, y, type, anchor = null) => { const s = { i: spaces.length, x: Math.round(x), y: Math.round(y), type, anchor }; spaces.push(s); return s.i; };
  // os pontos fixos primeiro (R0 é o início)
  for (const [k, [x, y]] of Object.entries(P)) id[k] = add(x, y, k === 'R0' ? 'inicio' : 'azul', k);
  let flip = 1;
  for (const r of ROUTES) {
    let kind = 0;
    for (let s = 0; s + 1 < r.pts.length; s++) {
      const a = P[r.pts[s]], b = P[r.pts[s + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(0, Math.round(len / STEP) - 1);
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, bend = r.fixed ? r.bend : r.bend * (flip = -flip);
      let prev = id[r.pts[s]];
      for (let j = 1; j <= n; j++) {
        const t = j / (n + 1), off = Math.sin(t * Math.PI) * bend;
        const cur = add(a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off, r.kinds[kind++ % r.kinds.length]);
        spaces[cur].route = r.name;
        edges.push([prev, cur]); prev = cur;
      }
      edges.push([prev, id[r.pts[s + 1]]]);
    }
  }
  return { spaces, edges };
}

const built = build();
export const SPACES = built.spaces;
export const EDGES = built.edges;
export const SPACE_COUNT = SPACES.length;
// para onde cada casa leva (cruzamentos têm duas saídas ou mais)
export const NEXT = SPACES.map(() => []);
for (const [a, b] of EDGES) NEXT[a].push(b);
export const START = 0;

// menor número de casas de cada casa até cada outra (andando só para a frente)
const DIST = SPACES.map(({ i: from }) => {
  const d = new Array(SPACES.length).fill(Infinity), q = [from];
  d[from] = 0;
  for (let h = 0; h < q.length; h++) { const u = q[h]; for (const v of NEXT[u]) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
  return d;
});
// quantas casas faltam de a até b (se a === b, a volta mais curta até voltar ali)
export const distance = (a, b) => (a === b ? Math.min(...NEXT[a].map(n => 1 + DIST[n][b])) : DIST[a][b]);
// casas do menor caminho de a até b (sem a, com b): a "luz dourada" até o baú
export function pathTo(a, b) {
  const out = [];
  let cur = a;
  do {
    cur = NEXT[cur].reduce((best, n) => (DIST[n][b] < DIST[best][b] ? n : best), NEXT[cur][0]);
    out.push(cur);
  } while (cur !== b && out.length < SPACES.length);
  return out;
}
// direção (em graus de bússola de tela) de uma casa para outra, para as setas da escolha de caminho
export const ARROWS = ['➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️', '⬆️', '↗️'];
export function arrowTo(a, b) {
  const ang = Math.atan2(SPACES[b].y - SPACES[a].y, SPACES[b].x - SPACES[a].x);
  return ARROWS[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
}

// Casas onde o baú pode aparecer: casas comuns (não cruzamento) longe do início.
export const CHEST_SPOTS = SPACES.filter(s => !s.anchor && s.i !== START && distance(START, s.i) >= 4).map(s => s.i);

// Sorteia a nova casa do baú, longe de onde ele estava.
export function pickChest(rng = Math.random, from = -1) {
  const ok = CHEST_SPOTS.filter(i => from < 0 || Math.min(distance(from, i), distance(i, from)) >= 10);
  return ok[Math.floor(rng() * ok.length)];
}
