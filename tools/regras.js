// Regras puras: tabuleiro, baú e minigame (sem servidor).
import assert from 'node:assert/strict';
import { SPACES, SPACE_COUNT, SPACE, NEXT, FORK, REJOIN, distance, pathTo, pickChest, CHEST_SPOTS } from '../shared/board.js';
import { createRun, stepRun, jump, ranking, rng32, RUN } from '../shared/corredor.js';
import { botRun } from '../shared/corredor-bot.js';
import { roll, DICE_MAX, MG_PRIZES, MAX_PLAYERS } from '../shared/constants.js';

// tabuleiro
assert.ok(SPACES.length > SPACE_COUNT, 'tem atalho');
assert.equal(SPACES[0].type, 'inicio');
for (const s of SPACES) assert.ok(SPACE[s.type], `tipo ${s.type}`);
for (const a of SPACES) for (const n of NEXT[a.i]) {
  const b = SPACES[n], d = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(d > 40 && d < 90, `casas ${a.i} e ${n} a ${d.toFixed(0)}`);
}
// casas não se encostam (nem as do atalho com as do laço)
for (const a of SPACES) for (const b of SPACES) if (a.i < b.i) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 36, `casas ${a.i} e ${b.i} encostadas`);
// bifurcação: só a casa FORK tem duas saídas, e o atalho volta para REJOIN mais curto que a trilha
assert.deepEqual(SPACES.filter(s => NEXT[s.i].length > 1).map(s => s.i), [FORK]);
assert.ok(distance(NEXT[FORK][1], REJOIN) < distance(NEXT[FORK][0], REJOIN));
assert.deepEqual(pathTo(FORK - 1, REJOIN + 1).slice(0, 2), [FORK, SPACE_COUNT], 'luz dourada usa o atalho quando compensa');
// de qualquer casa dá para chegar em qualquer outra
for (const a of SPACES) for (const b of SPACES) assert.ok(Number.isFinite(distance(a.i, b.i)), `${a.i} → ${b.i}`);
assert.equal(distance(38, 2), 4);
assert.deepEqual(pathTo(38, 1), [39, 0, 1]);
assert.ok(!CHEST_SPOTS.includes(0));
for (let i = 0; i < 200; i++) {
  const a = pickChest(), b = pickChest(Math.random, a);
  assert.ok(CHEST_SPOTS.includes(b));
  assert.ok(Math.min(distance(a, b), distance(b, a)) >= 8, 'baú foge para longe');
}
// dado de 0 a 9
const seen = new Set(); for (let i = 0; i < 2000; i++) seen.add(roll());
assert.deepEqual([...seen].sort((a, b) => a - b), [...Array(DICE_MAX + 1).keys()]);
assert.ok(MG_PRIZES.length >= MAX_PLAYERS);

// minigame: parado morre no primeiro obstáculo
{
  const run = createRun(['a'], 1);
  while (!run.over) stepRun(run, 1 / 30);
  assert.ok(run.t > 0 && run.t < 6, `parado morre logo (${run.t.toFixed(1)} s)`);
}
// pular na hora certa sempre passa: o bot "perfeito" (sem erro) sobrevive até o fim
{
  const run = createRun(['a', 'b'], 7, { maxSec: 40 });
  const mem = { skill: 0 };
  const mem2 = { skill: 0 };
  while (!run.over) { if (botRun(run, 'a', mem)) jump(run, 'a'); if (botRun(run, 'b', mem2)) jump(run, 'b'); stepRun(run, 1 / 30); }
  assert.ok(run.t >= 40, `bot perfeito chega ao fim (${run.t.toFixed(1)} s)`);
  assert.deepEqual(ranking(run).map(r => r.place), [1, 1], 'vivos no fim empatam em 1º');
}
// bots comuns: o minigame termina entre 15 e 75 s na maioria das vezes, e a classificação é coerente
let sum = 0;
for (let k = 0; k < 20; k++) {
  const ids = Array.from({ length: 10 }, (_, i) => String(i));
  const run = createRun(ids, k + 100);
  const mems = new Map(ids.map(id => [id, { skill: 0.7 + rng32(k)() * 0.8 }]));
  while (!run.over) { for (const id of ids) if (botRun(run, id, mems.get(id))) jump(run, id); stepRun(run, 1 / 30); }
  sum += run.t;
  const r = ranking(run);
  assert.equal(r.length, 10); assert.equal(r[0].place, 1);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].place >= r[i - 1].place);
}
console.log(`minigame com 10 bots dura em média ${(sum / 20).toFixed(1)} s (alvo 30 a 90)`);
assert.ok(sum / 20 > 15 && sum / 20 <= RUN.maxSec);

// Bomba-relógio: sempre termina com um só de pé, e quem explodiu antes fica atrás
import('../shared/bomba.js').then(({ createBomb, stepBomb, bombInput, bombRanking, bombBot, BOMB }) => {
  for (const n of [3, 6, 10]) {
    let sum = 0;
    for (let k = 0; k < 15; k++) {
      const ids = Array.from({ length: n }, (_, i) => String(i));
      const run = createBomb(ids, k * 13 + n);
      const mems = new Map(ids.map(id => [id, { skill: 1 }]));
      let passes = 0, last = run.holder;
      while (!run.over && run.t < 300) {
        for (const id of ids) { const [x, y] = bombBot(run, id, mems.get(id)); bombInput(run, id, x, y); }
        stepBomb(run, 1 / 30);
        if (run.holder && run.holder !== last) { passes++; last = run.holder; }
        for (const p of run.players.values()) {
          assert.ok(p.x >= BOMB.r - 0.01 && p.x <= BOMB.w - BOMB.r + 0.01 && p.y >= BOMB.r - 0.01 && p.y <= BOMB.h - BOMB.r + 0.01, 'dentro da arena');
        }
      }
      assert.ok(run.over, 'a bomba termina');
      const r = bombRanking(run);
      assert.equal(r.filter(x => x.place === 1).length, 1, 'um vencedor');
      assert.equal(new Set(r.map(x => x.place)).size, n, 'cada explosão é uma colocação');
      assert.ok(passes > 0, 'a bomba troca de mão');
      sum += run.t;
    }
    console.log(`bomba com ${n}: dura em média ${(sum / 15).toFixed(1)} s`);
    assert.ok(sum / 15 <= 95, 'bomba dentro do alvo');
  }
  return import('../shared/kart.js');
}).then(({ createKart, stepKart, kartInput, kartRanking, kartBot, TRACK, KART }) => {
  // pista sem cruzamentos e com trechos bem separados
  const n = TRACK.length;
  let gap = Infinity;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (k > 30) gap = Math.min(gap, Math.hypot(TRACK[i][0] - TRACK[j][0], TRACK[i][1] - TRACK[j][1])); }
  assert.ok(gap > KART.width * 1.3, `trechos da pista separados (${gap.toFixed(0)})`);
  for (const n of [3, 10]) {
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const ids = Array.from({ length: n }, (_, i) => String(i));
      const run = createKart(ids, k * 5 + n);
      const mems = new Map(ids.map(id => [id, { skill: 1 }]));
      while (!run.over) { for (const id of ids) { const m = kartBot(run, id, mems.get(id)); if (m) kartInput(run, id, m); } stepKart(run, 1 / 30); }
      assert.ok(run.finished >= 1, 'alguém completa as voltas');
      const r = kartRanking(run);
      assert.equal(r[0].place, 1);
      assert.equal(run.players.get(r[0].id).place, 1, 'o 1º é quem chegou primeiro');
      sum += run.t;
    }
    console.log(`racha com ${n}: dura em média ${(sum / 8).toFixed(1)} s`);
    assert.ok(sum / 8 >= 25 && sum / 8 <= 90, 'racha dentro do alvo');
  }
  // parado não anda e dar ré na largada não conta volta
  const run = createKart(['a'], 1);
  kartInput(run, 'a', { s: 0, a: -1 });
  for (let i = 0; i < 300; i++) stepKart(run, 1 / 30);
  assert.ok(run.players.get('a').lap <= -1, 'ré não conta volta');
  console.log('regras ok');
});
