// Tabuleiro: um laço de casas. O mesmo arquivo desenha (cliente) e decide (servidor).
// Coordenadas num espaço virtual de 1000 × 640.

export const BOARD_W = 1000, BOARD_H = 640;
export const SPACE_COUNT = 40;

// Tipos de casa
export const SPACE = {
  inicio:   { name: 'Início', color: '#e8e8e8' },
  azul:     { name: 'Azul: +3 estrelas', color: '#3d8bfd' },
  vermelho: { name: 'Vermelha: −3 estrelas', color: '#e5484d' },
  item:     { name: 'Item: ganha um item', color: '#30c48d' },
  sorte:    { name: 'Sorte: algo inesperado', color: '#b06cff' },
};

// Sequência fixa dos tipos (sem contar a casa 0, o início). Repete até fechar o laço.
const PATTERN = ['azul', 'azul', 'vermelho', 'azul', 'item', 'azul', 'sorte', 'azul', 'vermelho', 'azul', 'azul', 'item', 'azul', 'sorte'];

// Curva fechada, meio torta, para não parecer um círculo perfeito.
const curve = t => [
  500 + 400 * Math.cos(t) + 45 * Math.cos(3 * t),
  320 + 235 * Math.sin(t) + 35 * Math.sin(2 * t),
];

function makeBoard() {
  // amostra a curva e distribui as casas por comprimento de arco
  const N = 2000, pts = [], len = [0];
  for (let i = 0; i <= N; i++) pts.push(curve(Math.PI + (i / N) * Math.PI * 2));
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[N], spaces = [];
  let j = 0;
  for (let k = 0; k < SPACE_COUNT; k++) {
    const want = (k / SPACE_COUNT) * total;
    while (len[j] < want) j++;
    spaces.push({
      i: k,
      x: Math.round(pts[j][0]),
      y: Math.round(pts[j][1]),
      type: k === 0 ? 'inicio' : PATTERN[(k - 1) % PATTERN.length],
    });
  }
  return spaces;
}

// Atalho do caos: corta o meio do tabuleiro de cima (casa 11) para baixo (casa 29). Metade do caminho,
// mas quase só casas vermelhas e de sorte. Quem chega na casa 11 escolhe por onde seguir.
export const FORK = 11, REJOIN = 29;
const SHORTCUT_TYPES = ['vermelho', 'sorte', 'vermelho', 'item', 'sorte', 'vermelho', 'sorte', 'vermelho'];

function addShortcut(spaces) {
  const a = spaces[FORK], b = spaces[REJOIN], k = SHORTCUT_TYPES.length;
  SHORTCUT_TYPES.forEach((type, j) => {
    const t = (j + 1) / (k + 1);
    spaces.push({ i: spaces.length, x: Math.round(a.x + (b.x - a.x) * t + 45 * Math.sin(t * Math.PI * 2)), y: Math.round(a.y + (b.y - a.y) * t), type, shortcut: true });
  });
  return spaces;
}

export const SPACES = addShortcut(makeBoard());
// para onde cada casa leva: no laço, a seguinte; na bifurcação, as duas opções (a trilha primeiro)
export const NEXT = SPACES.map(s => (s.shortcut ? [s.i + 1 < SPACES.length ? s.i + 1 : REJOIN] : [(s.i + 1) % SPACE_COUNT]));
NEXT[FORK].push(SPACE_COUNT);

// menor número de casas de cada casa até cada outra (andando só para a frente)
const DIST = SPACES.map(({ i: from }) => {
  const d = new Array(SPACES.length).fill(Infinity), q = [from];
  d[from] = 0;
  while (q.length) { const u = q.shift(); for (const v of NEXT[u]) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }
  return d;
});
// quantas casas faltam de a até b (a volta inteira se a === b)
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

// Casas onde o baú pode aparecer: qualquer uma menos o início e as vizinhas dele.
export const CHEST_SPOTS = SPACES.filter(s => !s.shortcut && s.i !== 0 && distance(0, s.i) >= 3 && distance(s.i, 0) >= 3).map(s => s.i);

// Sorteia a nova casa do baú, longe de onde ele estava.
export function pickChest(rng = Math.random, from = -1) {
  const ok = CHEST_SPOTS.filter(i => from < 0 || Math.min(distance(from, i), distance(i, from)) >= 8);
  return ok[Math.floor(rng() * ok.length)];
}
