// Minigame "Cofre": cada um tem uma fila de cofres com senhas de 1 a 100. Digite um número e o cofre
// responde "mais alto" ou "mais baixo". Abriu, vem o próximo. Quem abrir mais cofres em 40 s vence
// (empate: quem estiver mais perto de abrir o próximo, com menos tentativas).
// As senhas de cada um são diferentes (sai da semente com o número do jogador), então espiar não ajuda.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const SAFE = {
  id: 'cofre',
  name: 'Cofre',
  hint: 'Digite um número de 1 a 100 e aperte Enter. O cofre diz se é mais alto ou mais baixo. Abra o máximo!',
  introSec: 3, durSec: 40,
  max: 100, gap: 0.35,             // intervalo mínimo entre tentativas
};

export function createSafe(ids, seed = Date.now(), opts = {}) {
  const players = new Map(ids.map((id, i) => {
    const rnd = rng32((seed ^ (0x9e37 * (i + 1))) >>> 0);
    const codes = Array.from({ length: 40 }, () => 1 + ((rnd() * SAFE.max) | 0));
    return [id, { id, codes, opened: 0, tries: 0, lo: 1, hi: SAFE.max, last: null, hint: '', at: -9, total: 0 }];
  }));
  return { seed, rnd: rng32(seed), t: -SAFE.introSec, dur: Math.min(SAFE.durSec, opts.maxSec ?? SAFE.durSec), over: false, players };
}

export function safeGuess(run, id, v) {
  const p = run.players.get(id);
  v = Math.round(+v);
  if (!p || run.t < 0 || run.over || !Number.isFinite(v) || v < 1 || v > SAFE.max || run.t - p.at < SAFE.gap) return;
  p.at = run.t; p.tries++; p.total++; p.last = v;
  const code = p.codes[p.opened];
  if (v === code) { p.opened++; p.tries = 0; p.lo = 1; p.hi = SAFE.max; p.hint = 'abriu'; }
  else if (v < code) { p.hint = 'alto'; p.lo = Math.max(p.lo, v + 1); }
  else { p.hint = 'baixo'; p.hi = Math.min(p.hi, v - 1); }
}

export function stepSafe(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t >= run.dur) run.over = true;
}

// quanto mais estreita a faixa que sobrou, mais perto de abrir
export const safeRanking = run => rankBy(run.players, p => p.opened * 1000 + (SAFE.max - (p.hi - p.lo)));

// Bot: busca pelo meio da faixa (às vezes chuta torto) com o tempo de quem digita.
export function safeBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  mem.wait ??= 0.8 + run.rnd();
  if (run.t - p.at < mem.wait) return null;
  mem.wait = (1.0 + run.rnd() * 0.9) * (0.8 + skill * 0.25);
  const mid = (p.lo + p.hi) / 2, spread = (p.hi - p.lo) * 0.3 * skill;
  const v = Math.max(p.lo, Math.min(p.hi, Math.round(mid + (run.rnd() - 0.5) * 2 * spread)));
  return { k: 'g', v };
}
