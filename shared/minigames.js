// Registro dos minigames. Cada um é uma simulação pura com a mesma cara:
//   create(ids, seed, opts) · step(run, dt) · input(run, id, msg) · ranking(run) → [{id, place}]
//   snap(run) → foto pequena para o cliente · bot(run, id, mem) → mensagem de entrada ou null
import { RUN, createRun, stepRun, jump, ranking } from './corredor.js';
import { BOMB, createBomb, stepBomb, bombInput, bombRanking, bombBot } from './bomba.js';
import { botRun } from './corredor-bot.js';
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
};
export const MINIGAME_IDS = Object.keys(MINIGAMES);
