// Minigame "Conta rápida": aparece uma conta e todo mundo digita o resultado. Acertou: 5 pontos, mais um
// bônus para os três primeiros (+3, +2, +1). Errou: −1 e fica 1 s sem poder responder. São 8 contas,
// cada vez mais difíceis; cada uma acaba quando todos acertam ou o tempo dela acaba.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const QUIZ = {
  id: 'conta',
  name: 'Conta rápida',
  hint: 'Faça a conta de cabeça, digite o resultado e aperte Enter. Os três primeiros a acertar ganham bônus!',
  introSec: 3,
  count: 8, timeEach: 7, reveal: 1.6, lock: 1,
  pts: 5, bonus: [3, 2, 1],
};

function makeQuestion(rnd, k) {
  const R = (a, b) => a + ((rnd() * (b - a + 1)) | 0);
  const kind = k < 2 ? (rnd() < 0.5 ? '+' : '−') : k < 5 ? ['+', '−', '×'][(rnd() * 3) | 0] : ['×', '+×', '−'][(rnd() * 3) | 0];
  if (kind === '+') { const a = R(5 + k * 6, 20 + k * 15), b = R(4 + k * 5, 15 + k * 12); return { q: `${a} + ${b}`, a: a + b }; }
  if (kind === '−') { const a = R(15 + k * 8, 40 + k * 15), b = R(3 + k * 3, a - 2); return { q: `${a} − ${b}`, a: a - b }; }
  if (kind === '×') { const a = R(2, 5 + k), b = R(3, 9 + Math.min(k, 3)); return { q: `${a} × ${b}`, a: a * b }; }
  const a = R(2, 9), b = R(2, 9), c = R(3, 30); return { q: `${c} + ${a} × ${b}`, a: c + a * b };
}

export function createQuiz(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed);
  const qs = Array.from({ length: QUIZ.count }, (_, k) => makeQuestion(rnd, k));
  const players = new Map(ids.map(id => [id, { id, score: 0, ok: false, lockT: 0, last: null, right: 0 }]));
  return { seed, rnd: rng32(seed ^ 0xc0c0), t: -QUIZ.introSec, qs, qi: 0, ph: 'pergunta', phT: QUIZ.timeEach, order: 0, players, over: false, maxSec: opts.maxSec ?? Infinity };
}

export function quizAnswer(run, id, v) {
  const p = run.players.get(id);
  v = Math.round(+v);
  if (!p || run.t < 0 || run.ph !== 'pergunta' || p.ok || p.lockT > 0 || !Number.isFinite(v)) return;
  p.last = v;
  if (v === run.qs[run.qi].a) { p.ok = true; p.right++; p.score += QUIZ.pts + (QUIZ.bonus[run.order] || 0); run.order++; }
  else { p.score -= 1; p.lockT = QUIZ.lock; }
}

export function stepQuiz(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  for (const p of run.players.values()) p.lockT = Math.max(0, p.lockT - dt);
  run.phT -= dt;
  const all = [...run.players.values()].every(p => p.ok);
  if (run.ph === 'pergunta' && (run.phT <= 0 || all)) { run.ph = 'resposta'; run.phT = QUIZ.reveal; }
  else if (run.ph === 'resposta' && run.phT <= 0) {
    run.qi++;
    if (run.qi >= run.qs.length) { run.over = true; return; }
    run.ph = 'pergunta'; run.phT = QUIZ.timeEach; run.order = 0;
    for (const p of run.players.values()) { p.ok = false; p.lockT = 0; p.last = null; }
  }
  if (run.t >= run.maxSec) run.over = true;
}

export const quizRanking = run => rankBy(run.players, p => p.score);

// Bot: "pensa" um tempo que cresce com a dificuldade e às vezes erra por pouco.
export function quizBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0 || run.ph !== 'pergunta' || p.ok || p.lockT > 0) return null;
  const skill = mem.skill ?? 1, q = run.qs[run.qi];
  if (mem.qi !== run.qi || mem.retry) {
    mem.qi = run.qi; mem.retry = false;
    mem.when = QUIZ.timeEach - run.phT + (1.4 + String(q.a).length * 0.5 + (q.q.includes('×') ? 0.9 : 0)) * skill * (0.75 + run.rnd() * 0.6);
    mem.wrong = run.rnd() < 0.1 * skill + (q.q.length > 7 ? 0.08 : 0);
  }
  if (QUIZ.timeEach - run.phT < mem.when) return null;
  if (mem.wrong) { mem.retry = true; return { k: 'g', v: q.a + (run.rnd() < 0.5 ? -1 : 1) * (1 + ((run.rnd() * 3) | 0)) }; }
  return { k: 'g', v: q.a };
}
