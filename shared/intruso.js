// Minigame "Ache o intruso": uma grade cheia do mesmo desenho e um só diferente, parecido. Clique no
// diferente: o primeiro ganha 6, o segundo 4, o terceiro 3, os outros que acharem 2. Clicou errado: −1 e
// fica 1 s travado. São 8 rodadas, cada vez com a grade maior.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const ODD = {
  id: 'intruso',
  name: 'Ache o intruso',
  hint: 'Tem um desenho diferente no meio dos iguais. Clique nele antes dos outros!',
  introSec: 3, count: 8, timeEach: 7, reveal: 1.4, lock: 1,
  pts: [6, 4, 3], rest: 2,
};
// pares parecidos: [igual, diferente]
export const ODD_PAIRS = [['🐶', '🐱'], ['🍎', '🍅'], ['😀', '😃'], ['🐻', '🐨'], ['🌕', '🌝'], ['🍊', '🍑'], ['🐸', '🐢'], ['⭐', '🌟'],
  ['🌲', '🌳'], ['🐝', '🐞'], ['🍪', '🍩'], ['🐟', '🐠'], ['🌻', '🌼'], ['🐮', '🐷'], ['🧀', '🍰'], ['🐧', '🐦']];

export function createOdd(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed), pairs = ODD_PAIRS.slice().sort(() => rnd() - 0.5);
  const qs = Array.from({ length: ODD.count }, (_, k) => {
    const cols = 5 + Math.min(4, k), rows = 3 + Math.min(3, (k / 2) | 0), [base, odd] = pairs[k % pairs.length];
    return { cols, rows, base, odd, at: (rnd() * cols * rows) | 0 };
  });
  const players = new Map(ids.map(id => [id, { id, score: 0, ok: false, lockT: 0 }]));
  return { seed, rnd: rng32(seed ^ 0x0dd), t: -ODD.introSec, qs, qi: 0, ph: 'busca', phT: ODD.timeEach, order: 0, players, over: false, maxSec: opts.maxSec ?? Infinity };
}

export function oddPick(run, id, i) {
  const p = run.players.get(id), q = run.qs[run.qi];
  i |= 0;
  if (!p || run.t < 0 || run.ph !== 'busca' || p.ok || p.lockT > 0 || i < 0 || i >= q.cols * q.rows) return;
  if (i === q.at) { p.ok = true; p.score += ODD.pts[run.order] ?? ODD.rest; run.order++; }
  else { p.score -= 1; p.lockT = ODD.lock; }
}

export function stepOdd(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  for (const p of run.players.values()) p.lockT = Math.max(0, p.lockT - dt);
  run.phT -= dt;
  if (run.ph === 'busca' && (run.phT <= 0 || [...run.players.values()].every(p => p.ok))) { run.ph = 'mostra'; run.phT = ODD.reveal; }
  else if (run.ph === 'mostra' && run.phT <= 0) {
    run.qi++;
    if (run.qi >= run.qs.length) { run.over = true; return; }
    run.ph = 'busca'; run.phT = ODD.timeEach; run.order = 0;
    for (const p of run.players.values()) { p.ok = false; p.lockT = 0; }
  }
  if (run.t >= run.maxSec) run.over = true;
}

export const oddRanking = run => rankBy(run.players, p => p.score);

// Bot: leva um tempo para achar (mais com a grade maior) e às vezes clica num igual por engano.
export function oddBot(run, id, mem) {
  const p = run.players.get(id), q = run.qs[run.qi];
  if (!p || run.t < 0 || run.ph !== 'busca' || p.ok || p.lockT > 0) return null;
  const skill = mem.skill ?? 1;
  if (mem.qi !== run.qi || mem.retry) {
    mem.qi = run.qi; mem.retry = false;
    mem.when = ODD.timeEach - run.phT + (1.1 + q.cols * q.rows * 0.06) * skill * (0.6 + run.rnd() * 0.9);
    mem.wrong = run.rnd() < 0.1 * skill;
  }
  if (ODD.timeEach - run.phT < mem.when) return null;
  if (mem.wrong) { mem.retry = true; return { k: 'pick', i: (q.at + 1 + ((run.rnd() * (q.cols * q.rows - 1)) | 0)) % (q.cols * q.rows) }; }
  return { k: 'pick', i: q.at };
}
