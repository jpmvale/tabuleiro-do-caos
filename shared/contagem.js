// Minigame "Conta-bichos": uma manada de bichos atravessa o pasto. No começo de cada rodada aparece qual
// bicho contar; cada um vai somando no seu contador (Espaço ou o botão +1, ↓ ou − desfaz) e, quando o
// último passa, todos os palpites aparecem. Acertou em cheio: 10 pontos; errou por 1: 6; por 2: 3.
// Três rodadas, cada uma com mais bichos, mais rápidos e dos dois lados.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const COUNT = {
  id: 'contagem',
  name: 'Conta-bichos',
  hint: 'Conte só o bicho pedido! Espaço (ou o botão +1) soma, ↓ (ou −1) desfaz. Na mosca vale 10.',
  introSec: 3,
  w: 900, h: 560,
  rounds: 3,
  show: 2.2,           // segundos mostrando qual bicho contar
  answer: 2.5,         // tempo para acertar o número depois do último bicho
  reveal: 3.5,
  pts: [10, 6, 3],
  maxGuess: 60,
};
export const ANIMALS = ['🐑', '🐔', '🐷', '🐮', '🦆', '🐐'];

// cada rodada: lista de bichos { type, t (entra), y, dir (1 → direita), speed }
function makeRound(rnd, k) {
  const types = ANIMALS.slice().sort(() => rnd() - 0.5).slice(0, 2 + k), target = types[0];
  const dur = 9 + k * 2, list = [];
  const nTarget = 6 + k * 3 + ((rnd() * 5) | 0), nOther = 7 + k * 5 + ((rnd() * 5) | 0);
  for (let i = 0; i < nTarget + nOther; i++) {
    const type = i < nTarget ? target : types[1 + ((rnd() * (types.length - 1)) | 0)];
    const dir = k === 0 ? 1 : rnd() < 0.5 ? 1 : -1;
    const speed = 170 + k * 50 + rnd() * 90;
    list.push({ type, t: rnd() * (dur - 2.5), y: 105 + rnd() * (COUNT.h - 150), dir, speed });
  }
  list.sort((a, b) => a.t - b.t);
  const crossEnd = Math.max(...list.map(a => a.t + (COUNT.w + 80) / a.speed));
  return { target, list, answer: nTarget, start: 0, runEnd: crossEnd };
}

export function createCount(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed), rounds = [];
  let t = 0;
  for (let k = 0; k < COUNT.rounds; k++) {
    const r = makeRound(rnd, k);
    r.start = t + COUNT.show;                // bichos começam a entrar
    r.runEnd += r.start;                     // último bicho saiu
    r.close = r.runEnd + COUNT.answer;       // palpites travam
    r.end = r.close + COUNT.reveal;
    r.from = t;
    rounds.push(r); t = r.end;
  }
  const players = new Map(ids.map(id => [id, { id, guess: 0, score: 0, err: 0, got: [] }]));
  return { seed, rnd: rng32(seed ^ 0x77), t: -COUNT.introSec, rounds, players, ri: 0, over: false, dur: Math.min(t, opts.maxSec ?? t) };
}

export function countPhase(run) {
  const r = run.rounds[run.ri];
  if (!r || run.t < 0) return 'intro';
  if (run.t < r.start) return 'mostra';
  if (run.t < r.runEnd) return 'passa';
  if (run.t < r.close) return 'fecha';
  return 'conta';
}

export function animalsAt(run, t = run.t) {
  const r = run.rounds[run.ri];
  if (!r) return [];
  const out = [];
  for (const a of r.list) {
    const x = a.dir > 0 ? -40 + (t - r.start - a.t) * a.speed : COUNT.w + 40 - (t - r.start - a.t) * a.speed;
    if (x > -50 && x < COUNT.w + 50) out.push([a.type, Math.round(x), Math.round(a.y), a.dir * Math.round(a.speed)]);
  }
  return out;
}

export function countInput(run, id, m) {
  const p = run.players.get(id), ph = countPhase(run);
  if (!p || m.k !== 'cnt' || (ph !== 'passa' && ph !== 'fecha')) return;
  p.guess = Math.max(0, Math.min(COUNT.maxGuess, p.guess + (m.d < 0 ? -1 : 1)));
}

export function stepCount(run, dt) {
  if (run.over) return;
  run.t += dt;
  const r = run.rounds[run.ri];
  if (!r) { run.over = true; return; }
  if (run.t >= r.close && !r.scored) {
    r.scored = true;
    for (const p of run.players.values()) {
      const e = Math.abs(p.guess - r.answer);
      p.score += COUNT.pts[e] ?? 0; p.err += e; p.got.push(p.guess);
    }
  }
  if (run.t >= r.end) { run.ri++; for (const p of run.players.values()) p.guess = 0; if (run.ri >= run.rounds.length) run.over = true; }
  if (run.t >= run.dur) run.over = true;
}

export const countRanking = run => rankBy(run.players, p => p.score * 1000 - p.err);

// Bot: soma quando vê entrar um bicho do tipo certo, mas às vezes deixa passar ou conta duas vezes.
export function countBot(run, id, mem) {
  const p = run.players.get(id), r = run.rounds[run.ri];
  if (!p || !r || countPhase(run) !== 'passa') { if (mem) mem.seen = null; return null; }
  const skill = mem.skill ?? 1;
  if (!mem.seen || mem.ri !== run.ri) { mem.seen = new Set(); mem.ri = run.ri; }
  const out = [];
  r.list.forEach((a, i) => {
    if (a.type !== r.target || mem.seen.has(i) || run.t - r.start < a.t + 0.4 + (i % 3) * 0.15) return;
    mem.seen.add(i);
    const x = run.rnd();
    if (x < 0.07 * skill + run.ri * 0.04) return;                 // não viu
    out.push({ k: 'cnt', d: 1 });
    if (x > 1 - 0.04 * skill) out.push({ k: 'cnt', d: 1 });       // contou duas vezes
  });
  return out.length ? out : null;
}
