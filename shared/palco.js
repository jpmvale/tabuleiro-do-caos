// Minigame "Palco" (inspirado nos jogos de guitarra de notas caindo): quatro pistas, as notas descem até a
// linha do palco e cada um aperta a tecla da pista (D F J K, 1 2 3 4, ou toca na pista) quando a nota chega.
// Todos recebem as mesmas notas. Acertos seguidos sobem o multiplicador (×2, ×3, ×4); apertar à toa ou
// deixar a nota passar zera. Como no "Toque no ritmo", o cliente mede o próprio atraso e o servidor confere.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';
import { judge } from './ritmo.js';

export const STAGE = {
  id: 'palco',
  name: 'Palco',
  hint: 'Notas descem em 4 pistas: aperte D F J K (ou 1 2 3 4, ou toque na pista) quando a nota chegar na linha!',
  introSec: 3, durSec: 44,
  lanes: 4,
  fall: 1.5,                       // segundos que a nota fica visível descendo
  lag: 0.7,                        // folga de rede
  multEvery: 8,                    // acertos seguidos por degrau do multiplicador
  multMax: 4,
};
export const LANE_KEYS = ['D', 'F', 'J', 'K'];
export const LANE_COLORS = ['#5bd46a', '#ff5a5f', '#ffd23f', '#4fa3ff'];

// a "música": compassos de 4 tempos com padrões que ficam mais cheios (colcheias, acordes) com o tempo
function makeNotes(rnd) {
  const notes = [];
  let t = 1.2, bpm = 112, lane = (rnd() * 4) | 0;
  const add = (tt, l) => notes.push({ id: notes.length + 1, lane: l, t: Math.round(tt * 1000) / 1000 });
  while (t < STAGE.durSec - 2) {
    const beat = 60 / bpm, level = Math.min(3, Math.floor(t / 11));
    for (let b = 0; b < 4; b++) {
      const r = rnd();
      // melodia anda para a pista vizinha quase sempre, às vezes pula
      lane = r < 0.7 ? Math.max(0, Math.min(3, lane + (rnd() < 0.5 ? -1 : 1))) : (rnd() * 4) | 0;
      if (b === 3 && level === 0 && rnd() < 0.5) continue; // respiro
      add(t + b * beat, lane);
      if (level >= 1 && rnd() < 0.18 + level * 0.06) add(t + b * beat, (lane + 2) % 4); // acorde
      if (level >= 2 && rnd() < 0.25 + (level - 2) * 0.2) add(t + (b + 0.5) * beat, (lane + 1) % 4); // colcheia
    }
    t += 4 * beat;
    if (rnd() < 0.15) t += beat; // pausa de um tempo
    bpm = Math.min(150, bpm + 3);
  }
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  notes.forEach((n, i) => { n.id = i + 1; });
  return notes;
}

export function createStage(ids, seed = Date.now(), opts = {}) {
  const notes = makeNotes(rng32(seed));
  const players = new Map(ids.map(id => [id, { id, score: 0, combo: 0, best: 0, judged: new Set(), last: null, hits: 0 }]));
  const end = Math.min(notes[notes.length - 1].t + 1.5, opts.maxSec ?? Infinity);
  return { seed, rnd: rng32(seed ^ 0x5a5a), t: -STAGE.introSec, notes, players, end, over: false };
}

export const stageMult = combo => Math.min(STAGE.multMax, 1 + Math.floor(combo / STAGE.multEvery));

// jogada: { k:'hit', n, off } acertou a nota n com esse atraso · { k:'bad' } apertou sem nota (zera o combo)
export function stageInput(run, id, m) {
  const p = run.players.get(id);
  if (!p || run.t < 0 || run.over) return;
  if (m.k === 'bad') { p.combo = 0; p.last = { n: 0, pts: 0 }; return; }
  if (m.k !== 'hit') return;
  const note = run.notes[(m.n | 0) - 1], off = +m.off;
  if (!note || p.judged.has(note.id) || !Number.isFinite(off)) return;
  const pts = judge(off);
  if (!pts || Math.abs(run.t - (note.t + off)) > STAGE.lag) return;
  p.judged.add(note.id); p.hits++;
  p.combo++; p.best = Math.max(p.best, p.combo);
  p.score += pts * stageMult(p.combo);
  p.last = { n: note.id, pts };
}

export function stepStage(run, dt) {
  if (run.over) return;
  run.t += dt;
  for (const p of run.players.values()) for (const note of run.notes) {
    if (note.t + 0.16 + STAGE.lag > run.t) break;
    if (!p.judged.has(note.id)) { p.judged.add(note.id); p.combo = 0; p.last = { n: note.id, pts: 0 }; }
  }
  if (run.t >= run.end) run.over = true;
}

export const stageRanking = run => rankBy(run.players, p => p.score);

// Bot: como o do ritmo, um atraso sorteado por nota (pior quando aperta) e uma chance de errar.
export function stageBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const skill = mem.skill ?? 1, out = [];
  mem.plan ??= new Map();
  for (const note of run.notes) {
    if (note.t > run.t + 0.3) break;
    if (p.judged.has(note.id) || note.t + 0.3 < run.t) continue;
    let pl = mem.plan.get(note.id);
    if (!pl) {
      const sd = 0.03 * skill + Math.max(0, run.t - 12) * 0.0015;
      pl = { off: (run.rnd() + run.rnd() + run.rnd() - 1.5) * sd * 2, miss: run.rnd() < 0.04 * skill + Math.max(0, run.t - 18) * 0.003 };
      mem.plan.set(note.id, pl);
    }
    if (!pl.miss && run.t >= note.t + pl.off) out.push({ k: 'hit', n: note.id, off: pl.off });
  }
  return out.length ? out : null;
}
