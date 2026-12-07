// Regras do Tabuleiro do caos. Roda no servidor e no cliente: nada de DOM aqui.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const MAX_BOTS = 9;

export const STARS = {
  start: 35,       // cada um começa com 35 estrelas
  chestCost: 40,   // abrir o baú custa 40 e dá 1 troféu
  blue: 3,         // casa azul
  red: 3,          // casa vermelha (perde)
};

export const DICE_MAX = 9;           // dado de 0 a 9
export const ROUNDS = { default: 10, options: [3, 5, 10, 15] };
export const MAX_ITEMS = 3;          // quantos itens cada um carrega

// Tempos (segundos). O servidor aceita sobrescrever para os testes.
export const TIMES = {
  decide: 25,      // usar item / rolar o dado
  chest: 15,       // comprar ou não o baú
  target: 15,      // escolher o alvo de um item
  step: 0.28,      // uma casa andada
  orderShow: 3,    // mostra a rolagem de ordem antes de começar
  awards: 6,       // tela de prêmios do minigame
  end: 20,         // pódio final antes de voltar para a espera
  botThink: 0.9,   // pausa dos bots antes de cada decisão
};

// Itens: no máximo um por turno, antes do dado.
export const ITEMS = {
  dado_duplo: { name: 'Dado duplo', icon: '🎲', desc: 'Rola dois dados e soma (0 a 18).' },
  turbo:      { name: 'Turbo', icon: '🍄', desc: 'Soma +4 ao dado.' },
  luva:       { name: 'Luva do ladrão', icon: '🧤', desc: 'Rouba até 6 estrelas de quem você escolher.', target: true },
  espelho:    { name: 'Espelho', icon: '🪞', desc: 'Troca de lugar com quem você escolher.', target: true },
};
export const ITEM_IDS = Object.keys(ITEMS);
export const LUVA_STEAL = 6;
export const TURBO_BONUS = 4;

// Prêmio em estrelas pela colocação no minigame (1º, 2º, ...). O 1º ainda ganha um item.
export const MG_PRIZES = [10, 7, 5, 4, 3, 2, 1, 1, 0, 0];

export const COLORS = ['#ff5a5a', '#4fa3ff', '#6ddb6d', '#ffd23f', '#c77dff', '#ff9f43', '#2ee6d6', '#ff6ec7', '#a3a3a3', '#8d6e63'];
// bichos para a peça de cada um no tabuleiro (cada sala não repete)
export const AVATARS = ['🦊', '🐸', '🐼', '🐨', '🐯', '🦁', '🐷', '🐵', '🐙', '🦉', '🐧', '🐢', '🦄', '🐰', '🐻', '🐮', '🦖', '🐝', '🦀', '🐳', '🦔', '🐌'];
export const BOT_NAMES = ['Biscoito', 'Pipoca', 'Trovão', 'Tampinha', 'Faísca', 'Bolota', 'Rabisco', 'Paçoca', 'Cometa', 'Zé Dado'];

export const roll = (rng = Math.random) => Math.floor(rng() * (DICE_MAX + 1));
