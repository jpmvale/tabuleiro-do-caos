// Bots: decidem no tabuleiro e pulam no minigame. Simples de propósito.
import { STARS, ITEMS } from '../shared/constants.js';
import { distance } from '../shared/board.js';
import { RUN } from '../shared/corredor.js';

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

// Minigame: para cada obstáculo novo à frente, escolhe a distância em que vai pular, com erro.
// O erro cresce com a velocidade: no começo quase sempre acerta, no fim erra mais.
export function botRun(run, id, mem) {
  const p = run.players.get(id);
  if (!p || !p.alive || run.t < 0) return false;
  const front = RUN.playerX + RUN.pw;
  const o = run.obs.filter(o => o.x + o.w > RUN.playerX).sort((a, b) => a.x - b.x)[0];
  if (!o) return false;
  if (mem.obs !== o.id) {
    mem.obs = o.id;
    const err = 0.05 + Math.min(0.3, run.t * 0.006) * (mem.skill ?? 1);
    mem.at = run.speed * (0.2 + (Math.random() * 2 - 1) * err);
    mem.done = false;
  }
  if (!mem.done && p.y <= 0 && o.x - front <= mem.at) { mem.done = true; return true; }
  return false;
}
