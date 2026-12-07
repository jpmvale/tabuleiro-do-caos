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

export const SPACES = makeBoard();
export const next = i => (i + 1) % SPACE_COUNT;
// quantas casas faltam de a até b andando para a frente
export const distance = (a, b) => (b - a + SPACE_COUNT) % SPACE_COUNT;
// casas do caminho de a até b (sem a, com b): a "luz dourada" até o baú
export const pathTo = (a, b) => { const out = []; for (let i = next(a); ; i = next(i)) { out.push(i); if (i === b) return out; } };

// Casas onde o baú pode aparecer: qualquer uma menos o início e as vizinhas dele.
export const CHEST_SPOTS = SPACES.filter(s => distance(0, s.i) >= 3 && distance(s.i, 0) >= 3).map(s => s.i);

// Sorteia a nova casa do baú, longe de onde ele estava.
export function pickChest(rng = Math.random, from = -1) {
  const ok = CHEST_SPOTS.filter(i => from < 0 || Math.min(distance(from, i), distance(i, from)) >= 8);
  return ok[Math.floor(rng() * ok.length)];
}
