// Minigame "Toque no ritmo" (inspirado nos jogos de clicar no compasso): círculos numerados aparecem pela
// arena com um anel encolhendo em volta. Clique (ou aperte Z/X com o mouse em cima) quando o anel encostar
// no círculo. Quanto mais na hora, mais pontos; acertos seguidos viram combo. Todos recebem as mesmas notas.
// O cliente mede o próprio atraso (o tempo dele) e o servidor confere se a jogada é possível.
import { rng32 } from './corredor.js';
import { rankBy } from './arena.js';

export const BEAT = {
  id: 'ritmo',
  name: 'Toque no ritmo',
  hint: 'Clique no círculo (ou Z/X com o mouse em cima) quando o anel encostar nele. Na hora certa vale mais!',
  introSec: 3, durSec: 42,
  w: 900, h: 560, r: 38,          // raio do círculo
  approach: 1.1,                   // segundos que o anel leva para fechar
  windows: [[0.05, 300], [0.10, 100], [0.16, 50]],
  lag: 0.7,                        // folga de rede para o servidor aceitar a jogada
};

function makeNotes(rnd) {
  const notes = [];
  let t = 1, x = BEAT.w / 2, y = BEAT.h / 2, num = 0, ang = rnd() * Math.PI * 2;
  while (t < BEAT.durSec - 1.5) {
    // as notas andam em "frases": a direção gira um pouco a cada nota, às vezes vira de vez
    ang += (rnd() - 0.5) * 1.6 + (rnd() < 0.2 ? Math.PI * 0.8 : 0);
    const d = 120 + rnd() * 130;
    let nx = x + Math.cos(ang) * d, ny = y + Math.sin(ang) * d;
    if (nx < 70 || nx > BEAT.w - 70) { ang = Math.PI - ang; nx = x + Math.cos(ang) * d; }
    if (ny < 70 || ny > BEAT.h - 70) { ang = -ang; ny = y + Math.sin(ang) * d; }
    x = Math.max(70, Math.min(BEAT.w - 70, nx)); y = Math.max(70, Math.min(BEAT.h - 70, ny));
    num = num % 4 + 1;
    notes.push({ id: notes.length + 1, x: Math.round(x), y: Math.round(y), t: Math.round(t * 1000) / 1000, num });
    const gap = Math.max(0.42, 0.85 - t * 0.012);
    t += num === 4 ? gap * 1.6 : gap; // respiro no fim de cada frase
  }
  return notes;
}

export function createBeat(ids, seed = Date.now(), opts = {}) {
  const rnd = rng32(seed);
  const notes = makeNotes(rnd);
  const players = new Map(ids.map(id => [id, { id, score: 0, combo: 0, best: 0, hit: new Set(), judged: new Set(), last: null }]));
  const end = Math.min(notes[notes.length - 1].t + 1.5, opts.maxSec ?? Infinity);
  return { seed, rnd, t: -BEAT.introSec, notes, players, end, over: false };
}

export const judge = off => { const a = Math.abs(off); for (const [w, pts] of BEAT.windows) if (a <= w) return pts; return 0; };

// jogada: { n: id da nota, off: atraso em segundos medido no cliente (negativo = cedo) }
export function beatHit(run, id, n, off) {
  const p = run.players.get(id), note = run.notes[(n | 0) - 1];
  off = +off;
  if (!p || !note || p.judged.has(note.id) || !Number.isFinite(off)) return;
  const pts = judge(off);
  if (!pts || Math.abs(run.t - (note.t + off)) > BEAT.lag) return; // fora da janela ou impossível pelo relógio
  p.judged.add(note.id); p.hit.add(note.id);
  p.combo++; p.best = Math.max(p.best, p.combo);
  p.score += pts + Math.min(p.combo, 30) * 5;
  p.last = { n: note.id, pts };
}

export function stepBeat(run, dt) {
  if (run.over) return;
  run.t += dt;
  // nota que passou da janela (mais a folga de rede) sem jogada: erro, combo zera
  for (const p of run.players.values()) for (const note of run.notes) {
    if (note.t + BEAT.windows[2][0] + BEAT.lag > run.t) break;
    if (!p.judged.has(note.id)) { p.judged.add(note.id); p.combo = 0; p.last = { n: note.id, pts: 0 }; }
  }
  if (run.t >= run.end) run.over = true;
}

export const beatRanking = run => rankBy(run.players, p => p.score);

// Bot: para cada nota sorteia o atraso (cada vez mais impreciso quando as notas apertam) e às vezes erra.
export function beatBot(run, id, mem) {
  const p = run.players.get(id);
  if (!p || run.t < 0) return null;
  const skill = mem.skill ?? 1;
  const note = run.notes.find(n => !p.judged.has(n.id) && n.t + 0.3 > run.t);
  if (!note) return null;
  if (mem.n !== note.id) {
    mem.n = note.id;
    const sd = 0.035 * skill + Math.max(0, run.t - 15) * 0.0015;
    mem.off = (run.rnd() + run.rnd() + run.rnd() - 1.5) * sd * 2;
    mem.miss = run.rnd() < 0.05 * skill + Math.max(0, run.t - 20) * 0.003;
  }
  if (mem.miss || run.t < note.t + mem.off) return null;
  return { k: 'hit', n: note.id, off: mem.off };
}
