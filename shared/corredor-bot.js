// Bot do Corredor: puro, roda no servidor (e nos testes).
import { RUN } from './corredor.js';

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
