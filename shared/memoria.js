// Minigame "Caça-pares": cada um tem o seu tabuleiro de 20 cartas viradas (10 pares de bichos e frutas, em
// posições diferentes para cada pessoa, então espiar a tela do lado não ajuda). Vire duas: se forem iguais,
// ficam abertas; se não, voltam a virar. Quem achar todos os pares primeiro vence; no tempo, conta quantos achou.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const PAIRS = {
  id: 'memoria',
  name: 'Caça-pares',
  hint: 'Clique em duas cartas: iguais ficam abertas. Ache todos os pares antes dos outros!',
  introSec: 3, durSec: 50,
  cols: 5, rows: 4, show: 0.8,
};
export const PAIR_ICONS = ['🍉', '🍋', '🍇', '🥕', '🌽', '🍄', '🐞', '🐌', '🦋', '🐟', '🌵', '🍒'];

export function createPairs(ids, seed = Date.now(), opts = {}) {
  const n = PAIRS.cols * PAIRS.rows / 2;
  const icons = PAIR_ICONS.slice(0, n);
  const players = new Map(ids.map((id, k) => {
    const rnd = rng32((seed ^ (0x51ed * (k + 1))) >>> 0);
    const deck = [...icons.keys(), ...icons.keys()];
    for (let i = deck.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
    return [id, { id, deck, done: new Set(), open: [], shut: 0, pairs: 0, finish: 0, flips: 0 }];
  }));
  return { seed, rnd: rng32(seed ^ 0x9a1), t: -PAIRS.introSec, dur: Math.min(PAIRS.durSec, opts.maxSec ?? PAIRS.durSec), over: false, icons, players };
}

export function pairsFlip(run, id, i) {
  const p = run.players.get(id);
  i |= 0;
  if (!p || run.t < 0 || run.over || p.finish || p.shut > 0 || i < 0 || i >= p.deck.length || p.done.has(i) || p.open.includes(i)) return;
  p.open.push(i); p.flips++;
  if (p.open.length < 2) return;
  const [a, b] = p.open;
  if (p.deck[a] === p.deck[b]) {
    p.done.add(a); p.done.add(b); p.open = []; p.pairs++;
    if (p.done.size === p.deck.length) p.finish = run.t;
  } else p.shut = PAIRS.show;
}

export function stepPairs(run, dt) {
  if (run.over) return;
  run.t += dt;
  for (const p of run.players.values()) if (p.shut > 0) { p.shut -= dt; if (p.shut <= 0) { p.shut = 0; p.open = []; } }
  if (run.t >= run.dur || [...run.players.values()].every(p => p.finish)) run.over = true;
}

// quem terminou vem antes (mais cedo, melhor); depois quem achou mais pares
export const pairsRanking = run => rankBy(run.players, p => (p.finish ? 100000 - Math.round(p.finish * 100) : 0) + p.pairs * 10);

// Bot: lembra das cartas que viu (e às vezes esquece); vira um par conhecido ou arrisca uma carta nova.
export function pairsBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0 || p.finish || p.shut > 0) return null;
  const skill = mem.skill ?? 1;
  mem.seen ??= new Map(); mem.wait ??= 0;
  for (const i of p.open) mem.seen.set(i, p.deck[i]);
  if ((mem.wait -= 1 / 30) > 0) return null;
  mem.wait = (0.55 + run.rnd() * 0.6) * skill;
  for (const [i] of mem.seen) if (p.done.has(i) || run.rnd() < 0.012 * skill) mem.seen.delete(i); // esquece um pouco
  const closed = p.deck.map((_, i) => i).filter(i => !p.done.has(i) && !p.open.includes(i));
  if (p.open.length === 1) {
    const a = p.open[0], v = p.deck[a];
    const known = [...mem.seen].find(([i, w]) => i !== a && w === v && !p.done.has(i));
    if (known && run.rnd() > 0.08 * skill) return { k: 'flip', i: known[0] };
    const fresh = closed.filter(i => !mem.seen.has(i));
    return { k: 'flip', i: (fresh.length ? fresh : closed)[(run.rnd() * (fresh.length || closed.length)) | 0] };
  }
  // começa por um par que já conhece, se tiver
  const byVal = new Map();
  for (const [i, v] of mem.seen) if (!p.done.has(i)) { if (byVal.has(v)) return { k: 'flip', i: byVal.get(v) }; byVal.set(v, i); }
  const fresh = closed.filter(i => !mem.seen.has(i));
  const pool = fresh.length ? fresh : closed;
  return { k: 'flip', i: pool[(run.rnd() * pool.length) | 0] };
}
