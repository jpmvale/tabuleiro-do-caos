// Registro dos minigames. Cada um é uma simulação pura com a mesma cara:
//   create(ids, seed, opts) · step(run, dt) · input(run, id, msg) · ranking(run) → [{id, place}]
//   snap(run) → foto pequena para o cliente · bot(run, id, mem) → mensagem de entrada ou null
import { RUN, createRun, stepRun, jump, ranking } from './corredor.js';
import { BOMB, createBomb, stepBomb, bombInput, bombRanking, bombBot } from './bomba.js';
import { botRun } from './corredor-bot.js';
import { FLOOR, createFloor, stepFloor, floorInput, floorRanking, floorTiles, floorBot } from './chao.js';
import { RAIN, createRain, stepRain, rainInput, rainRanking, rainBot } from './estrelas.js';
import { HILL, createHill, stepHill, hillInput, hillRanking, hillBot } from './colina.js';
import { BEAT, createBeat, stepBeat, beatHit, beatRanking, beatBot } from './ritmo.js';
import { SPOT, createSpot, stepSpot, spotInput, spotRanking, spotBot, lightsOn, flashing } from './holofotes.js';
import { SEQ, createSeq, stepSeq, seqKey, seqRanking, seqBot, showing, seqTimeLeft } from './sequencia.js';
import { STAGE, createStage, stepStage, stageInput, stageRanking, stageBot, stageMult } from './palco.js';
import { FLOE, createFloe, stepFloe, floeInput, floeRanking, floeBot } from './banquisa.js';
import { COUNT, createCount, stepCount, countInput, countRanking, countBot, countPhase, animalsAt } from './contagem.js';
import { PAINT, createPaint, stepPaint, paintInput, paintRanking, paintBot, paintGrid } from './tinta.js';
import { SAFE, createSafe, stepSafe, safeGuess, safeRanking, safeBot } from './cofre.js';
import { BALLOON, createBalloon, stepBalloon, balloonPop, balloonRanking, balloonBot, balloonAt } from './baloes.js';
import { TRAIL, createTrail, stepTrail, trailInput, trailRanking, trailBot, trailGrid } from './rastro.js';
import { QUIZ, createQuiz, stepQuiz, quizAnswer, quizRanking, quizBot } from './conta.js';
import { STUMP, createStump, stepStump, stumpInput, stumpRanking, stumpBot } from './tocos.js';
import { PAIRS, createPairs, stepPairs, pairsFlip, pairsRanking, pairsBot } from './memoria.js';
import { LOGS, createLogs, stepLogs, logsInput, logsRanking, logsBot } from './troncos.js';
import { PUMP, createPump, stepPump, pumpInput, pumpRanking, pumpBot } from './infla.js';
import { MAZE, createMaze, stepMaze, mazeInput, mazeRanking, mazeBot } from './labirinto.js';
import { ODD, createOdd, stepOdd, oddPick, oddRanking, oddBot } from './intruso.js';
import { KART, createKart, stepKart, kartInput, kartRanking, kartBot } from './kart.js';

const r = v => Math.round(v);

export const MINIGAMES = {
  corredor: {
    info: RUN,
    create: (ids, seed, opts) => createRun(ids, seed, opts),
    step: stepRun,
    input: (run, id, m) => { if (m.k === 'jump') jump(run, id); },
    ranking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, sp: r(run.speed),
      o: run.obs.map(o => [o.id, r(o.x), o.w, o.h]),
      p: [...run.players.values()].map(p => [p.id, r(p.y), p.alive ? 1 : 0]),
    }),
    bot: (run, id, mem) => (botRun(run, id, mem) ? { k: 'jump' } : null),
  },
  bomba: {
    info: BOMB,
    create: (ids, seed) => createBomb(ids, seed),
    step: stepBomb,
    input: (run, id, m) => { if (m.k === 'mv') bombInput(run, id, m.x, m.y); },
    ranking: bombRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, h: run.holder, f: Math.round(Math.max(0, run.fuse) * 10) / 10, fl: run.fuseLen,
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? 1 : 0]),
      b: run.booms.slice(-5).map(b => [r(b.x), r(b.y), Math.round(b.t * 10) / 10]),
    }),
    bot: (run, id, mem) => { const [x, y] = bombBot(run, id, mem); return { k: 'mv', x, y }; },
  },
  kart: {
    info: KART,
    create: (ids, seed, opts) => createKart(ids, seed, opts),
    step: stepKart,
    input: (run, id, m) => { if (m.k === 'drv') kartInput(run, id, m); },
    ranking: kartRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100,
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), Math.round(p.hd * 100) / 100, Math.max(0, p.lap), p.done ? p.place : 0, p.prog]),
    }),
    bot: kartBot,
  },
  chao: {
    info: FLOOR,
    create: (ids, seed, opts) => createFloor(ids, seed, opts),
    step: stepFloor,
    input: (run, id, m) => { if (m.k === 'mv') floorInput(run, id, m.x, m.y); },
    ranking: floorRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, g: floorTiles(run),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? 1 : 0]),
    }),
    bot: floorBot,
  },
  estrelas: {
    info: RAIN,
    create: (ids, seed, opts) => createRain(ids, seed, opts),
    step: stepRain,
    input: (run, id, m) => { if (m.k === 'mv') rainInput(run, id, m.x, m.y); },
    ranking: rainRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur,
      s: run.stars.map(s => [s.id, r(s.x), r(s.y), s.v, Math.round(s.life * 10) / 10]),
      b: run.bombs.map(b => [b.id, r(b.x), r(b.y), Math.round(b.fall * 100) / 100]),
      x: run.booms.map(b => [r(b.x), r(b.y), Math.round(b.t * 10) / 10]),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.score, p.stun > 0 ? 1 : 0]),
    }),
    bot: rainBot,
  },
  colina: {
    info: HILL,
    create: (ids, seed, opts) => createHill(ids, seed, opts),
    step: stepHill,
    input: hillInput,
    ranking: hillRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur,
      z: [r(run.zone.x), r(run.zone.y)], nz: run.nextZone ? [r(run.nextZone.x), r(run.nextZone.y)] : null, zt: Math.round(run.zoneT * 10) / 10,
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), Math.round(p.score * 10) / 10, p.dashT > 0 ? 1 : 0, Math.round(p.cool * 10) / 10]),
    }),
    bot: hillBot,
  },
  ritmo: {
    info: BEAT,
    create: (ids, seed, opts) => createBeat(ids, seed, opts),
    step: stepBeat,
    input: (run, id, m) => { if (m.k === 'hit') beatHit(run, id, m.n, m.off); },
    ranking: beatRanking,
    // as notas próximas (o cliente desenha e mede o próprio atraso) e o placar
    snap: run => ({
      tt: Math.round(run.t * 1000) / 1000, end: run.end,
      n: run.notes.filter(n => n.t > run.t - 0.6 && n.t < run.t + BEAT.approach + 0.6).map(n => [n.id, n.x, n.y, n.t, n.num]),
      p: [...run.players.values()].map(p => [p.id, p.score, p.combo, p.last ? p.last.n : 0, p.last ? p.last.pts : -1]),
    }),
    bot: beatBot,
  },
  holofotes: {
    info: SPOT,
    create: (ids, seed, opts) => createSpot(ids, seed, opts),
    step: stepSpot,
    input: (run, id, m) => { if (m.k === 'mv') spotInput(run, id, m.x, m.y); },
    ranking: spotRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, on: lightsOn(run) ? 1 : 0, fl: flashing(run) ? 1 : 0,
      l: run.lights.map(L => [r(L.x), r(L.y), r(L.r)]),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? 1 : 0, Math.round(p.expo * 100) / 100]),
    }),
    bot: spotBot,
  },
  sequencia: {
    info: SEQ,
    create: (ids, seed, opts) => createSeq(ids, seed, opts),
    step: stepSeq,
    input: (run, id, m) => { if (m.k === 'key') seqKey(run, id, m.d); },
    ranking: seqRanking,
    // a sequência só vai junto enquanto está sendo mostrada
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, ph: run.ph, lv: run.level + 1, len: run.len, cur: showing(run),
      sq: run.ph === 'ver' ? run.seq.slice(0, run.len) : null, left: Math.round(seqTimeLeft(run) * 10) / 10,
      p: [...run.players.values()].map(p => [p.id, p.prog, p.alive ? 1 : 0, p.done ? 1 : 0]),
    }),
    bot: seqBot,
  },
  palco: {
    info: STAGE,
    create: (ids, seed, opts) => createStage(ids, seed, opts),
    step: stepStage,
    input: stageInput,
    ranking: stageRanking,
    snap: run => ({
      tt: Math.round(run.t * 1000) / 1000, end: run.end,
      n: run.notes.filter(n => n.t > run.t - 0.6 && n.t < run.t + STAGE.fall + 0.6).map(n => [n.id, n.lane, n.t]),
      p: [...run.players.values()].map(p => [p.id, p.score, p.combo, p.last ? p.last.n : -1, p.last ? p.last.pts : -1, stageMult(p.combo)]),
    }),
    bot: stageBot,
  },
  banquisa: {
    info: FLOE,
    create: (ids, seed, opts) => createFloe(ids, seed, opts),
    step: stepFloe,
    input: floeInput,
    ranking: floeRanking,
    // o contorno sai da semente (o cliente refaz); vai só a escala
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, sd: run.seed, sc: Math.round(run.scale * 1000) / 1000,
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? (p.sinkT ? 2 : 1) : 0, p.dashT > 0 ? 1 : 0, Math.round(p.cool * 10) / 10]),
    }),
    bot: floeBot,
  },
  contagem: {
    info: COUNT,
    create: (ids, seed, opts) => createCount(ids, seed, opts),
    step: stepCount,
    input: countInput,
    ranking: countRanking,
    // o palpite de cada um só aparece na revelação; antes vai só o seu (o cliente filtra pelo id)
    snap: run => {
      const ph = countPhase(run), rd = run.rounds[run.ri] || run.rounds.at(-1);
      return {
        tt: Math.round(run.t * 100) / 100, ph, ri: run.ri + 1, nr: run.rounds.length, tg: rd.target,
        ans: ph === 'conta' ? rd.answer : null, a: ph === 'passa' || ph === 'fecha' ? animalsAt(run) : [],
        left: Math.round(Math.max(0, (ph === 'fecha' ? rd.close : ph === 'conta' ? rd.end : rd.start) - run.t) * 10) / 10,
        p: [...run.players.values()].map(p => [p.id, p.score, ph === 'conta' ? p.guess : null, p.guess]),
      };
    },
    bot: countBot,
  },
  tinta: {
    info: PAINT,
    create: (ids, seed, opts) => createPaint(ids, seed, opts),
    step: stepPaint,
    input: (run, id, m) => { if (m.k === 'mv') paintInput(run, id, m.x, m.y); },
    ranking: paintRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur, g: paintGrid(run),
      bk: run.buckets.map(b => [b.id, r(b.x), r(b.y)]),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.n, p.cells]),
    }),
    bot: paintBot,
  },
  cofre: {
    info: SAFE,
    create: (ids, seed, opts) => createSafe(ids, seed, opts),
    step: stepSafe,
    input: (run, id, m) => { if (m.k === 'g') safeGuess(run, id, m.v); },
    ranking: safeRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur,
      p: [...run.players.values()].map(p => [p.id, p.opened, p.tries, p.last, p.hint, p.lo, p.hi, p.total]),
    }),
    bot: safeBot,
  },
  baloes: {
    info: BALLOON,
    create: (ids, seed, opts) => createBalloon(ids, seed, opts),
    step: stepBalloon,
    input: (run, id, m) => { if (m.k === 'pop') balloonPop(run, id, m.n, m.at); },
    ranking: balloonRanking,
    // vão os parâmetros dos balões na tela (o cliente anima pelo relógio) e quem estourou os últimos
    snap: run => ({
      tt: Math.round(run.t * 1000) / 1000, end: run.dur,
      b: run.list.filter(b => b.t0 <= run.t + 0.5 && !run.popped.has(b.id) && (b.t0 > run.t || balloonAt(b, run.t))).map(b => [b.id, b.t0, b.x0, b.v, b.amp, b.f, b.ph, b.type, b.c]),
      x: [...run.popped].slice(-12).map(([n, who]) => [n, who]),
      p: [...run.players.values()].map(p => [p.id, p.score, p.pops]),
    }),
    bot: balloonBot,
  },
  rastro: {
    info: TRAIL,
    create: (ids, seed, opts) => createTrail(ids, seed, opts),
    step: stepTrail,
    input: (run, id, m) => { if (m.k === 'dir') trailInput(run, id, m.d); },
    ranking: trailRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, g: trailGrid(run), h: run.heat, nh: TRAIL.heats, pz: run.pause > 0 ? 1 : 0,
      p: [...run.players.values()].map(p => [p.id, p.x, p.y, p.n, p.alive ? 1 : 0, p.d, p.pts]),
    }),
    bot: trailBot,
  },
  conta: {
    info: QUIZ,
    create: (ids, seed, opts) => createQuiz(ids, seed, opts),
    step: stepQuiz,
    input: (run, id, m) => { if (m.k === 'g') quizAnswer(run, id, m.v); },
    ranking: quizRanking,
    // a resposta só vai junto depois que a pergunta fecha
    snap: run => {
      const q = run.qs[Math.min(run.qi, run.qs.length - 1)];
      return {
        tt: Math.round(run.t * 100) / 100, ph: run.ph, qi: run.qi + 1, nq: run.qs.length, q: q.q,
        a: run.ph === 'resposta' ? q.a : null, left: Math.round(Math.max(0, run.phT) * 10) / 10,
        p: [...run.players.values()].map(p => [p.id, p.score, p.ok ? 1 : 0, p.lockT > 0 ? 1 : 0, p.last]),
      };
    },
    bot: quizBot,
  },
  tocos: {
    info: STUMP,
    create: (ids, seed, opts) => createStump(ids, seed, opts),
    step: stepStump,
    input: (run, id, m) => { if (m.k === 'mv') stumpInput(run, id, m.x, m.y); },
    ranking: stumpRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, ph: run.ph, rd: run.round, left: Math.round(Math.max(0, run.phT) * 10) / 10,
      s: run.stumps.map(s => [s.id, r(s.x), r(s.y), s.owner]),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? 1 : 0, p.seat ? 1 : 0]),
    }),
    bot: stumpBot,
  },
  memoria: {
    info: PAIRS,
    create: (ids, seed, opts) => createPairs(ids, seed, opts),
    step: stepPairs,
    input: (run, id, m) => { if (m.k === 'flip') pairsFlip(run, id, m.i); },
    ranking: pairsRanking,
    // de cada um vão só as cartas abertas (as viradas não saem do servidor)
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur, ic: run.icons,
      p: [...run.players.values()].map(p => [p.id, p.pairs, p.finish ? Math.round(p.finish * 10) / 10 : 0,
        [...p.done].map(i => [i, p.deck[i]]), p.open.map(i => [i, p.deck[i]]), p.shut > 0 ? 1 : 0]),
    }),
    bot: pairsBot,
  },
  troncos: {
    info: LOGS,
    create: (ids, seed, opts) => createLogs(ids, seed, opts),
    step: stepLogs,
    input: (run, id, m) => { if (m.k === 'mv') logsInput(run, id, m.x, m.y); },
    ranking: logsRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100,
      l: run.logs.map(L => [L.id, L.vert ? 1 : 0, r(L.a), r(L.b), r(L.pos), L.dir * r(L.speed)]),
      p: [...run.players.values()].map(p => [p.id, r(p.x), r(p.y), p.alive ? 1 : 0]),
    }),
    bot: logsBot,
  },
  infla: {
    info: PUMP,
    create: (ids, seed, opts) => createPump(ids, seed, opts),
    step: stepPump,
    input: pumpInput,
    ranking: pumpRanking,
    // o limite só aparece no fim da rodada; o tamanho dos outros também (antes, só se encheu, parou ou estourou)
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, ph: run.ph, ri: run.ri + 1, nr: PUMP.rounds, left: Math.round(Math.max(0, run.phT) * 10) / 10,
      lim: run.ph === 'mostra' ? run.limits[run.ri] : null,
      p: [...run.players.values()].map(p => [p.id, p.total, p.state, p.size, run.ph === 'mostra' ? p.got.at(-1) : null]),
    }),
    bot: pumpBot,
  },
  labirinto: {
    info: MAZE,
    create: (ids, seed, opts) => createMaze(ids, seed, opts),
    step: stepMaze,
    input: (run, id, m) => { if (m.k === 'mv') mazeInput(run, id, m.x, m.y); },
    ranking: mazeRanking,
    snap: run => ({
      tt: Math.round(run.t * 100) / 100, end: run.dur, sd: run.seed,
      p: [...run.players.values()].map(p => [p.id, p.cell, p.finish ? Math.round(p.finish * 10) / 10 : 0, run.dist[p.cell]]),
    }),
    bot: mazeBot,
  },
  intruso: {
    info: ODD,
    create: (ids, seed, opts) => createOdd(ids, seed, opts),
    step: stepOdd,
    input: (run, id, m) => { if (m.k === 'pick') oddPick(run, id, m.i); },
    ranking: oddRanking,
    snap: run => {
      const q = run.qs[Math.min(run.qi, run.qs.length - 1)];
      return {
        tt: Math.round(run.t * 100) / 100, ph: run.ph, qi: run.qi + 1, nq: run.qs.length, left: Math.round(Math.max(0, run.phT) * 10) / 10,
        g: [q.cols, q.rows, q.base, q.odd, q.at],
        p: [...run.players.values()].map(p => [p.id, p.score, p.ok ? 1 : 0, p.lockT > 0 ? 1 : 0]),
      };
    },
    bot: oddBot,
  },
};
export const MINIGAME_IDS = Object.keys(MINIGAMES);
