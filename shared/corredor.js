// Minigame "Corredor": todos correm lado a lado, cada um na sua raia, com os mesmos obstáculos.
// Pule (Espaço, ↑, clique ou toque). Encostou, caiu fora. O último de pé vence.
// Simulação pura e determinística pela semente: o servidor roda, o cliente só desenha.

export const RUN = {
  id: 'corredor',
  name: 'Corredor',
  hint: 'Pule os obstáculos: Espaço, ↑, clique ou toque. O último de pé vence.',
  introSec: 3,        // contagem antes de começar
  maxSec: 75,         // se ainda houver gente viva, empata em 1º
  viewW: 900,         // largura visível da pista
  playerX: 120,       // onde o corredor fica na tela
  pw: 30, ph: 38,     // tamanho do corredor
  gravity: 2600,
  jumpV: 860,
  speed0: 360,
  speedGain: 10,      // px/s a mais a cada segundo
  speedMax: 1100,
};

// gerador pseudoaleatório pequeno (mulberry32)
export function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRun(ids, seed = Date.now(), opts = {}) {
  const run = {
    seed, t: -RUN.introSec, speed: RUN.speed0, maxSec: opts.maxSec ?? RUN.maxSec,
    rnd: rng32(seed), obs: [], nextGap: RUN.viewW, players: new Map(), over: false, nextObsId: 1,
  };
  for (const id of ids) run.players.set(id, { id, y: 0, vy: 0, alive: true, deadAt: null, jump: false });
  return run;
}

export function jump(run, id) {
  const p = run.players.get(id);
  if (p && p.alive) p.jump = true;
}

function spawn(run) {
  const r = run.rnd;
  const kind = r() < 0.25 ? 'duplo' : 'simples';
  const w = kind === 'duplo' ? 44 + Math.floor(r() * 16) : 18 + Math.floor(r() * 18);
  const h = 28 + Math.floor(r() * (kind === 'duplo' ? 18 : 30));
  run.obs.push({ id: run.nextObsId++, x: RUN.viewW + 40, w, h });
  // espaço até o próximo: sempre maior que um pulo inteiro, cada vez mais curto em segundos
  const air = (2 * RUN.jumpV) / RUN.gravity;
  const minS = air + 0.18 + Math.max(0, 0.5 - run.t * 0.008);
  run.nextGap = run.speed * (minS + r() * 0.9);
}

export function stepRun(run, dt) {
  if (run.over) return;
  run.t += dt;
  if (run.t < 0) { for (const p of run.players.values()) p.jump = false; return; }
  run.speed = Math.min(RUN.speedMax, RUN.speed0 + RUN.speedGain * run.t);
  const dx = run.speed * dt;
  for (const o of run.obs) o.x -= dx;
  run.obs = run.obs.filter(o => o.x + o.w > -50);
  run.nextGap -= dx;
  if (run.nextGap <= 0) spawn(run);

  for (const p of run.players.values()) {
    if (!p.alive) continue;
    if (p.jump && p.y <= 0) p.vy = RUN.jumpV;
    p.jump = false;
    p.vy -= RUN.gravity * dt;
    p.y = Math.max(0, p.y + p.vy * dt);
    if (p.y === 0) p.vy = 0;
    // colisão com uma folga de 4 px de cada lado (perdoa o raspão)
    const x0 = RUN.playerX + 4, x1 = RUN.playerX + RUN.pw - 4;
    for (const o of run.obs) {
      if (o.x < x1 && o.x + o.w > x0 && p.y < o.h - 4) { p.alive = false; p.deadAt = run.t; break; }
    }
  }
  const alive = [...run.players.values()].filter(p => p.alive).length;
  // acaba quando sobra um (ou nenhum) — com uma pessoa só, quando ela cair
  if ((run.players.size > 1 && alive <= 1) || alive === 0 || run.t >= run.maxSec) run.over = true;
}

// Classificação: quem durou mais fica na frente. Empate (mesmo instante ou vivos no fim) divide a posição.
// Devolve [{ id, place }] com place começando em 1.
export function ranking(run) {
  const list = [...run.players.values()].map(p => ({ id: p.id, score: p.alive ? Infinity : p.deadAt }));
  list.sort((a, b) => b.score - a.score);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.score !== last) { place = i + 1; last = e.score; } return { id: e.id, place }; });
}
