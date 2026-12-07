// Minigame "Infla e para": cada rodada todo mundo enche o seu balão (Espaço ou clique), e cada sopro deixa ele
// maior. Em algum tamanho escondido (o mesmo para todos naquela rodada) o balão estoura e a rodada vale zero.
// Aperte "Parar" (Enter) para guardar o tamanho. Quatro rodadas; soma o tamanho de cada uma.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const PUMP = {
  id: 'infla',
  name: 'Infla e para',
  hint: 'Espaço (ou clique) enche o balão; Enter (ou Parar) guarda o tamanho. Passou do limite escondido, estourou!',
  introSec: 3, rounds: 4, roundSec: 11, pause: 3,
  step: 3, minGap: 0.11,
  limit: [36, 96],
};

export function createPump(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed);
  const limits = Array.from({ length: PUMP.rounds }, () => PUMP.limit[0] + Math.round(rnd() * (PUMP.limit[1] - PUMP.limit[0])));
  const players = new Map(ids.map(id => [id, { id, size: 0, state: 'enche', at: -9, total: 0, got: [] }]));
  return { seed, rnd: rng32(seed ^ 0x1f1a), t: -PUMP.introSec, limits, ri: 0, ph: 'enche', phT: PUMP.roundSec, players, over: false, maxSec: opts.maxSec ?? Infinity };
}

export function pumpInput(run, id, m) {
  const p = run.players.get(id);
  if (!p || run.t < 0 || run.ph !== 'enche' || p.state !== 'enche') return;
  if (m.k === 'stop') { p.state = 'parou'; return; }
  if (m.k !== 'pump' || run.t - p.at < PUMP.minGap) return;
  p.at = run.t; p.size += PUMP.step;
  if (p.size > run.limits[run.ri]) p.state = 'estourou';
}

function closeRound(run) {
  for (const p of run.players.values()) { const v = p.state === 'estourou' ? 0 : p.size; p.total += v; p.got.push(v); }
  run.ph = 'mostra'; run.phT = PUMP.pause;
}

export function stepPump(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  run.phT -= dt;
  if (run.ph === 'enche' && (run.phT <= 0 || [...run.players.values()].every(p => p.state !== 'enche'))) closeRound(run);
  else if (run.ph === 'mostra' && run.phT <= 0) {
    run.ri++;
    if (run.ri >= PUMP.rounds) { run.over = true; return; }
    run.ph = 'enche'; run.phT = PUMP.roundSec;
    for (const p of run.players.values()) Object.assign(p, { size: 0, state: 'enche', at: -9 });
  }
  if (run.t >= run.maxSec) run.over = true;
}

export const pumpRanking = run => rankBy(run.players, p => p.total);

// Bot: cada rodada escolhe até onde vai (uns mais ousados), sopra no ritmo de um dedo e para lá.
export function pumpBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0 || run.ph !== 'enche' || p.state !== 'enche') return null;
  if (mem.ri !== run.ri) { mem.ri = run.ri; mem.goal = 30 + run.rnd() * 50 + (1 - (mem.skill ?? 1)) * 15; mem.gap = 0.14 + run.rnd() * 0.12; }
  if (p.size >= mem.goal) return { k: 'stop' };
  return run.t - p.at >= mem.gap ? { k: 'pump' } : null;
}
