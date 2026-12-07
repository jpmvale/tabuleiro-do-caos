// Regras puras: tabuleiro, baú e minigame (sem servidor).
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { BOARDS, SPACE } from '../shared/board.js';
import { createRun, stepRun, jump, ranking, rng32, RUN } from '../shared/corredor.js';
import { botRun } from '../shared/corredor-bot.js';
import { roll, DICE_MAX, MG_PRIZES, MAX_PLAYERS } from '../shared/constants.js';

// tabuleiros: grandes, cheios de cruzamentos, sem casas encostadas nem trilhas passando por cima de trilha
assert.ok(Object.keys(BOARDS).length >= 2, 'pelo menos dois tabuleiros');
for (const B of Object.values(BOARDS)) {
  const { SPACES, NEXT, EDGES, START, distance, pathTo, pickChest, CHEST_SPOTS } = B;
  assert.ok(SPACES.length >= 120, `${B.id}: tabuleiro grande (${SPACES.length} casas)`);
  assert.equal(SPACES[START].type, 'inicio');
  const crossings = SPACES.filter(s => NEXT[s.i].length > 1).length;
  assert.ok(crossings >= 6, `${B.id}: cruzamentos (${crossings})`);
  for (const s of SPACES) {
    assert.ok(SPACE[s.type], `tipo ${s.type}`);
    assert.ok(NEXT[s.i].length >= 1, `${B.id}: casa ${s.i} sem saída`);
    assert.ok(s.x > 0 && s.x < B.W && s.y > 0 && s.y < B.H, `${B.id}: casa ${s.i} fora do tabuleiro`);
  }
  for (const [a, b] of EDGES) {
    const d = Math.hypot(SPACES[a].x - SPACES[b].x, SPACES[a].y - SPACES[b].y);
    assert.ok(d > 50 && d < 120, `${B.id}: casas ${a} e ${b} a ${d.toFixed(0)}`);
  }
  for (const a of SPACES) for (const b of SPACES) if (a.i < b.i) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 45, `${B.id}: casas ${a.i} e ${b.i} encostadas`);
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  for (let i = 0; i < EDGES.length; i++) for (let j = i + 1; j < EDGES.length; j++) {
    const [a, b] = EDGES[i], [c, d] = EDGES[j];
    if (new Set([a, b, c, d]).size < 4) continue;
    const A = SPACES[a], Bp = SPACES[b], C = SPACES[c], D = SPACES[d];
    assert.ok(!(side(A, Bp, C) !== side(A, Bp, D) && side(C, D, A) !== side(C, D, Bp)), `${B.id}: trilhas ${a}-${b} e ${c}-${d} se cruzam fora de casa`);
  }
  for (const a of SPACES) for (const b of SPACES) assert.ok(Number.isFinite(distance(a.i, b.i)), `${B.id}: ${a.i} → ${b.i}`);
  for (let k = 0; k < 300; k++) {
    const a = Math.floor(Math.random() * SPACES.length), b = Math.floor(Math.random() * SPACES.length);
    const path = pathTo(a, b);
    assert.equal(path.length, distance(a, b), 'luz dourada é o menor caminho');
    let cur = a; for (const n of path) { assert.ok(NEXT[cur].includes(n)); cur = n; }
  }
  for (let i = 0; i < 200; i++) {
    const a = pickChest(), b = pickChest(Math.random, a);
    assert.ok(CHEST_SPOTS.includes(b));
    assert.ok(Math.min(distance(a, b), distance(b, a)) >= 10, 'baú foge para longe');
  }
  assert.ok(!CHEST_SPOTS.includes(START));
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
  return import('../shared/minigames.js');
}).then(({ MINIGAMES, MINIGAME_IDS }) => {
  // todos os minigames, pelo registro: terminam no tempo, classificam todo mundo e aceitam bots
  assert.ok(MINIGAME_IDS.length >= 6, `minigames: ${MINIGAME_IDS.join(', ')}`);
  for (const id of MINIGAME_IDS) {
    const mg = MINIGAMES[id];
    for (const n of [3, 10]) {
      let sum = 0;
      for (let k = 0; k < 6; k++) {
        const ids = Array.from({ length: n }, (_, i) => String(i));
        const run = mg.create(ids, k * 17 + n, {});
        const mems = new Map(ids.map(i => [i, { skill: 1 }]));
        while (!run.over && run.t < 120) {
          for (const i of ids) for (const m of [].concat(mg.bot(run, i, mems.get(i)) || [])) mg.input(run, i, m);
          mg.step(run, 1 / 30);
        }
        assert.ok(run.over, `${id} termina`);
        const r = mg.ranking(run);
        assert.equal(r.length, n, `${id} classifica todos`);
        assert.equal(r[0].place, 1);
        JSON.stringify(mg.snap(run)); // a foto sai em JSON
        sum += run.t;
      }
      console.log(`${id} com ${n}: ${(sum / 6).toFixed(1)} s`);
      assert.ok(sum / 6 <= 95, `${id} dentro do tempo`);
    }
  }
  // entrada inválida não quebra nada
  for (const id of MINIGAME_IDS) {
    const run = MINIGAMES[id].create(['a', 'b'], 1, {});
    for (const m of [{}, { k: 'mv', x: 'x', y: null }, { k: 'drv', s: 99, a: -99 }, { k: 'dash' }, { k: 'jump' }]) MINIGAMES[id].input(run, 'a', m);
    MINIGAMES[id].input(run, 'zzz', { k: 'mv', x: 1, y: 1 });
    for (let i = 0; i < 200; i++) MINIGAMES[id].step(run, 1 / 30);
  }
  // sorteio dos minigames: passa por todos antes de repetir, e entre duas vezes do mesmo passam
  // pelo menos metade dos outros; e cada um na sala tem um bicho diferente
  {
    const room = new Room({ code: 'TESTE', onEmpty() {} });
    clearInterval(room.timer);
    for (let i = 0; i < 10; i++) room.addBot();
    const seq = [];
    for (let i = 0; i < MINIGAME_IDS.length * 5; i++) { room.order = [...room.players.keys()]; room.startMinigame(); seq.push(room.mgId); }
    assert.equal(new Set(seq.slice(0, MINIGAME_IDS.length)).size, MINIGAME_IDS.length, 'o primeiro saco tem todos os minigames');
    const last = new Map();
    seq.forEach((id, i) => { if (last.has(id)) assert.ok(i - last.get(id) > MINIGAME_IDS.length / 2, `${id} repetiu cedo demais`); last.set(id, i); });
    const avs = [...room.players.values()].map(p => p.avatar);
    assert.equal(new Set(avs).size, avs.length, 'bichos repetidos na sala');
  }
  console.log('regras ok');
});
