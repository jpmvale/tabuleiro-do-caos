// Bots: decidem no tabuleiro e pulam no minigame. Simples de propósito.
import { STARS, ITEMS } from '../shared/constants.js';
import { distance } from '../shared/board.js';

// Turno no tabuleiro: às vezes usa um item, depois rola. Devolve { item, target } ou null.
export function botItem(room, p) {
  if (!p.items.length || Math.random() < 0.35) return null;
  const others = [...room.players.values()].filter(o => o.id !== p.id);
  const k = p.items[Math.floor(Math.random() * p.items.length)];
  if (!ITEMS[k].target) return { item: k };
  if (k === 'luva') {
    const rich = others.sort((a, b) => b.stars - a.stars)[0];
    return rich && rich.stars > 0 ? { item: k, target: rich.id } : null;
  }
  if (k === 'espelho') {
    // troca com quem estiver mais perto do baú (se for melhor que a própria posição)
    const best = others.sort((a, b) => distance(a.pos, room.chest) - distance(b.pos, room.chest))[0];
    return best && distance(best.pos, room.chest) < distance(p.pos, room.chest) ? { item: k, target: best.id } : null;
  }
  return null;
}

export const botBuys = p => p.stars >= STARS.chestCost;
