// Minigame "Siga a sequência": aparece uma sequência de setas, uma de cada vez. Depois todo mundo repete
// com as setas (ou WASD). Errou uma seta ou acabou o tempo, está fora. A cada fase a sequência ganha mais
// uma seta. O último de pé vence (se todos erram na mesma fase, empatam).
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const SEQ = {
  id: 'sequencia',
  name: 'Siga a sequência',
  hint: 'Decore as setas que aparecem e depois repita com as setas do teclado (ou WASD, ou os botões). Errou, saiu!',
  introSec: 3, maxLevels: 14, startLen: 3,
  showEach: 0.6, gap: 0.15, inputBase: 2, inputEach: 0.75, pause: 1.1,
};
export const SEQ_ICONS = ['⬆️', '➡️', '⬇️', '⬅️'];

export function createSeq(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed);
  const run = {
    seed, rnd, t: -SEQ.introSec, over: false, maxSec: opts.maxSec ?? Infinity,
    seq: Array.from({ length: SEQ.startLen + SEQ.maxLevels }, () => Math.floor(rnd() * 4)),
    level: 0, len: SEQ.startLen, ph: 'ver', phT: 0,
    players: new Map(ids.map(id => [id, { id, alive: true, prog: 0, done: false, outLevel: null, outProg: 0 }])),
  };
  return run;
}

const showTime = len => len * (SEQ.showEach + SEQ.gap) + 0.3;
const inputTime = len => SEQ.inputBase + len * SEQ.inputEach;

export function seqKey(run, id, d) {
  const p = run.players.get(id);
  d = d | 0;
  if (!p?.alive || p.done || run.ph !== 'vez' || d < 0 || d > 3) return;
  if (run.seq[p.prog] === d) { p.prog++; if (p.prog >= run.len) p.done = true; }
  else out(run, p);
}
function out(run, p) { p.alive = false; p.outLevel = run.level; p.outProg = p.prog; }

export function stepSeq(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) return;
  run.phT += dt;
  if (run.ph === 'ver' && run.phT >= showTime(run.len)) { run.ph = 'vez'; run.phT = 0; }
  else if (run.ph === 'vez') {
    const list = [...run.players.values()].filter(p => p.alive);
    if (run.phT >= inputTime(run.len) || list.every(p => p.done)) {
      for (const p of list) if (!p.done) out(run, p);
      const left = [...run.players.values()].filter(p => p.alive);
      if ((run.players.size > 1 && left.length <= 1) || !left.length || run.level + 1 >= SEQ.maxLevels || run.t >= run.maxSec) { run.over = true; return; }
      run.ph = 'pausa'; run.phT = 0;
    }
  } else if (run.ph === 'pausa' && run.phT >= SEQ.pause) {
    run.level++; run.len++; run.ph = 'ver'; run.phT = 0;
    for (const p of run.players.values()) { p.prog = 0; p.done = false; }
  }
}

// qual seta está acesa agora na fase de mostrar (ou -1 no intervalo)
export function showing(run) {
  if (run.ph !== 'ver' || run.t < 0) return -1;
  const k = Math.floor(run.phT / (SEQ.showEach + SEQ.gap));
  return k < run.len && run.phT - k * (SEQ.showEach + SEQ.gap) < SEQ.showEach ? k : -1;
}
export const seqTimeLeft = run => (run.ph === 'vez' ? Math.max(0, inputTime(run.len) - run.phT) : 0);

export const seqRanking = run => rankBy(run.players, p => (p.alive ? Infinity : p.outLevel * 100 + p.outProg));

// Bot: aperta uma seta a cada ~0,4 s; a chance de errar cresce com o tamanho da sequência.
export function seqBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p?.alive || p.done || run.ph !== 'vez') return null;
  if (mem.level !== run.level) {
    mem.level = run.level; mem.next = 0.6 + run.rnd() * 0.5;
    const pFail = Math.min(0.9, 0.012 * run.len * run.len * 0.35 * (mem.skill ?? 1));
    mem.failAt = run.rnd() < pFail ? Math.floor(run.rnd() * run.len) : -1;
  }
  if (run.phT < mem.next) return null;
  mem.next = run.phT + 0.3 + run.rnd() * 0.3;
  const right = run.seq[p.prog];
  return { k: 'key', d: p.prog === mem.failAt ? (right + 1 + Math.floor(run.rnd() * 3)) % 4 : right };
}
