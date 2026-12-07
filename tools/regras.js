// Regras puras: tabuleiro, baú e minigame (sem servidor).
import assert from 'node:assert/strict';
import { SPACES, SPACE_COUNT, SPACE, next, distance, pathTo, pickChest, CHEST_SPOTS } from '../shared/board.js';
import { createRun, stepRun, jump, ranking, rng32, RUN } from '../shared/corredor.js';
import { botRun } from '../server/bot.js';
import { roll, DICE_MAX, MG_PRIZES, MAX_PLAYERS } from '../shared/constants.js';

// tabuleiro
assert.equal(SPACES.length, SPACE_COUNT);
assert.equal(SPACES[0].type, 'inicio');
for (const s of SPACES) assert.ok(SPACE[s.type], `tipo ${s.type}`);
for (let i = 0; i < SPACE_COUNT; i++) {
  const a = SPACES[i], b = SPACES[next(i)];
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(d > 40 && d < 90, `casas ${i} e ${next(i)} a ${d.toFixed(0)}`);
}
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
console.log('regras ok');
