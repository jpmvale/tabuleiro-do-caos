// Sala: uma partida do Tabuleiro do caos. O servidor decide tudo: ordem, dado, movimento,
// estrelas, baú, itens e o minigame. O cliente só pede ("rolar", "usar item", "pular") e desenha.
import { MIN_PLAYERS, MAX_PLAYERS, MAX_BOTS, STARS, ROUNDS, MAX_ITEMS, TIMES, ITEMS, ITEM_IDS,
  LUVA_STEAL, TURBO_BONUS, MG_PRIZES, COLORS, BOT_NAMES, AVATARS, roll } from '../shared/constants.js';
import { getBoard, BOARDS } from '../shared/board.js';
import { MINIGAMES, MINIGAME_IDS } from '../shared/minigames.js';
import { botItem, botBuys } from './bot.js';

const HZ = 30;
const MG_SNAP_EVERY = 2; // foto do minigame a cada 2 passos (15 por segundo)
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
let nextId = 1;

export class Room {
  constructor({ code, onEmpty, opts = {} }) {
    this.code = code;
    this.onEmpty = onEmpty;
    this.private = false;
    this.opts = opts;
    this.T = { ...TIMES, ...(opts.times || {}) };
    this.mgMaxSec = opts.mgMaxSec;
    this.rounds = ROUNDS.options.includes(+opts.rounds) ? +opts.rounds : ROUNDS.default;
    this.board = getBoard(opts.board);
    this.players = new Map();     // id -> jogador (pessoas e bots), na ordem em que entraram
    this.spectators = new Set();  // clientes que chegaram com a partida andando
    this.hostId = null;
    this.phase = 'espera';        // espera | ordem | tabuleiro | minigame | premios | fim
    this.resetGame();
    this.dirty = true;
    this.timer = setInterval(() => this.tick(1 / HZ), 1000 / HZ);
  }

  resetGame() {
    this.round = 0; this.order = []; this.turnIdx = 0; this.turn = null;
    this.chest = this.board.pickChest(); this.wait = 0; this.botT = 0;
    this.orderRolls = new Map(); this.results = null; this.final = null; this.run = null;
    for (const p of this.players.values()) Object.assign(p, { pos: this.board.START, stars: STARS.start, trophies: 0, items: [] });
  }

  get humans() { return [...this.players.values()].filter(p => p.client); }
  info() { return { code: this.code, players: this.players.size, humans: this.humans.length + this.spectators.size, phase: this.phase, max: MAX_PLAYERS }; }

  // ---------- entrar e sair ----------
  join(client) {
    if (this.phase !== 'espera' || this.players.size >= MAX_PLAYERS) {
      // partida andando (ou cheia): assiste e entra na próxima
      this.spectators.add(client); client.room = this; client.player = null;
      client.send({ t: 'welcome', id: null, code: this.code, spectator: true });
      this.log(`${client.name} chegou e vai assistir até a próxima partida.`);
      this.dirty = true;
      return null;
    }
    const p = this.newPlayer(client.name, client);
    client.player = p; client.room = this;
    if (!this.hostId || !this.players.get(this.hostId)?.client) this.hostId = p.id;
    client.send({ t: 'welcome', id: p.id, code: this.code });
    this.log(`${p.name} entrou na sala.`);
    this.dirty = true;
    return p;
  }
  newPlayer(name, client) {
    const used = new Set([...this.players.values()].map(p => p.color));
    const usedAv = new Set([...this.players.values()].map(p => p.avatar));
    const want = client?.avatar;
    const p = {
      id: String(nextId++), name, client, bot: !client,
      color: COLORS.find(c => !used.has(c)) || pick(COLORS),
      // o bicho que a pessoa escolheu, se ninguém na sala estiver com ele; senão um livre ao acaso
      avatar: want && AVATARS.includes(want) && !usedAv.has(want) ? want : pick(AVATARS.filter(a => !usedAv.has(a))) || pick(AVATARS),
      pos: 0, stars: STARS.start, trophies: 0, items: [], lastChat: 0,
    };
    this.players.set(p.id, p);
    return p;
  }
  // troca de bicho: só para um que ninguém da sala esteja usando
  setAvatar(p, a) {
    if (!AVATARS.includes(a) || [...this.players.values()].some(o => o !== p && o.avatar === a)) return;
    p.avatar = a; this.dirty = true;
  }
  addBot() {
    if (this.phase !== 'espera') return false;
    if ([...this.players.values()].filter(p => p.bot).length >= MAX_BOTS || this.players.size >= MAX_PLAYERS) return false;
    const used = new Set([...this.players.values()].map(p => p.name));
    this.newPlayer(BOT_NAMES.find(n => !used.has(n)) || `Bot ${nextId}`, null);
    this.dirty = true;
    return true;
  }
  removeBot() {
    if (this.phase !== 'espera') return false;
    const b = [...this.players.values()].reverse().find(p => p.bot);
    if (!b) return false;
    this.players.delete(b.id); this.dirty = true;
    return true;
  }
  leave(client) {
    client.room = null;
    if (this.spectators.delete(client)) { this.dirty = true; return this.checkEmpty(); }
    const p = client.player;
    if (!p) return;
    client.player = null;
    if (this.phase === 'espera') {
      this.players.delete(p.id);
      this.log(`${p.name} saiu da sala.`);
    } else {
      // no meio da partida a peça fica: um bot assume para não travar ninguém
      p.client = null; p.bot = true; p.replaced = true;
      this.log(`${p.name} saiu. Um bot assume a peça até o fim.`);
    }
    if (this.hostId === p.id) this.hostId = this.humans[0]?.id || null;
    this.dirty = true;
    this.checkEmpty();
  }
  checkEmpty() {
    if (!this.humans.length && !this.spectators.size) { clearInterval(this.timer); this.onEmpty?.(this); }
  }

  // ---------- pedidos de quem joga ----------
  start(p) {
    if (this.phase !== 'espera' || p.id !== this.hostId) return;
    if (this.players.size < MIN_PLAYERS) return this.note(p, `Precisa de pelo menos ${MIN_PLAYERS} jogadores (pode pôr bots).`);
    this.resetGame();
    this.phase = 'ordem';
    this.wait = this.T.decide;
    this.botT = this.T.botThink;
    this.log('Todo mundo rola o dado: quem tirar mais começa.');
    this.dirty = true;
  }
  setBoard(p, id) {
    if (this.phase === 'espera' && p.id === this.hostId && BOARDS[id]) { this.board = BOARDS[id]; this.resetGame(); this.dirty = true; }
  }
  setRounds(p, n) {
    if (this.phase === 'espera' && p.id === this.hostId && ROUNDS.options.includes(+n)) { this.rounds = +n; this.dirty = true; }
  }
  roll(p) {
    if (this.phase === 'ordem' && !this.orderRolls.has(p.id)) return this.orderRoll(p);
    const tu = this.turn;
    if (this.phase === 'tabuleiro' && tu?.pid === p.id && tu.step === 'decidir') this.rollMove(p);
  }
  useItem(p, k, targetId) {
    const tu = this.turn;
    if (this.phase !== 'tabuleiro' || tu?.pid !== p.id || tu.step !== 'decidir' || tu.item) return;
    const i = p.items.indexOf(k);
    if (i < 0 || !ITEMS[k]) return;
    const target = ITEMS[k].target ? this.players.get(String(targetId)) : null;
    if (ITEMS[k].target && (!target || target.id === p.id)) return this.note(p, 'Escolha outro jogador como alvo.');
    p.items.splice(i, 1);
    tu.item = k;
    if (k === 'dado_duplo') this.log(`${p.name} usou ${ITEMS[k].icon} Dado duplo: vai rolar dois dados.`);
    if (k === 'turbo') this.log(`${p.name} usou ${ITEMS[k].icon} Turbo: +${TURBO_BONUS} no dado.`);
    if (k === 'luva') {
      const n = Math.min(LUVA_STEAL, target.stars);
      target.stars -= n; p.stars += n;
      this.log(`${p.name} usou ${ITEMS[k].icon} Luva do ladrão e roubou ${n} ⭐ de ${target.name}!`, 'bad');
    }
    if (k === 'espelho') {
      [p.pos, target.pos] = [target.pos, p.pos];
      this.log(`${p.name} usou ${ITEMS[k].icon} Espelho e trocou de lugar com ${target.name}!`, 'bad');
    }
    this.botT = this.T.botThink;
    this.dirty = true;
  }
  buy(p, yes) {
    const tu = this.turn;
    if (this.phase !== 'tabuleiro' || tu?.pid !== p.id || tu.step !== 'bau') return;
    if (yes && p.stars >= STARS.chestCost) {
      p.stars -= STARS.chestCost; p.trophies++;
      this.log(`🏆 ${p.name} abriu o baú e ganhou um troféu! (${p.trophies} no total)`, 'good');
      this.chest = this.board.pickChest(Math.random, this.chest);
      this.broadcast({ t: 'fx', k: 'trofeu', id: p.id });
    } else this.log(`${p.name} passou pelo baú e não abriu.`);
    tu.step = 'andando'; this.wait = this.T.step;
    this.dirty = true;
  }
  choosePath(p, to) {
    const tu = this.turn;
    if (this.phase !== 'tabuleiro' || tu?.pid !== p.id || tu.step !== 'caminho') return;
    to = +to;
    if (!tu.options.includes(to)) return;
    tu.path = to; tu.options = null;
    tu.step = 'andando'; this.wait = 0;
    this.walkStep();
  }
  mgInput(p, m) { if (this.phase === 'minigame' && this.run) this.mg.input(this.run, p.id, m); }
  chat(p, text) {
    const now = Date.now();
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!text || now - p.lastChat < 600) return;
    p.lastChat = now;
    this.broadcast({ t: 'chat', id: p.id, name: p.name, color: p.color, text });
  }

  // ---------- ordem inicial ----------
  orderRoll(p) {
    const r = roll();
    this.orderRolls.set(p.id, r);
    this.log(`${p.name} rolou ${r} para a ordem.`);
    this.dirty = true;
    if (this.orderRolls.size === this.players.size) this.finishOrder();
  }
  finishOrder() {
    for (const p of this.players.values()) if (!this.orderRolls.has(p.id)) this.orderRoll(p);
    if (this.phase !== 'ordem' || this.order.length) return;
    // maior para o menor; empate decidido na sorte
    const tie = new Map([...this.players.keys()].map(id => [id, Math.random()]));
    this.order = [...this.players.keys()].sort((a, b) => (this.orderRolls.get(b) - this.orderRolls.get(a)) || (tie.get(a) - tie.get(b)));
    this.log(`Ordem: ${this.order.map(id => this.players.get(id).name).join(', ')}.`);
    this.wait = this.T.orderShow;
    this.dirty = true;
  }

  // ---------- tabuleiro ----------
  startRound() {
    this.round++;
    this.phase = 'tabuleiro';
    this.turnIdx = -1;
    this.log(`— Rodada ${this.round} de ${this.rounds} —`, 'info');
    this.nextTurn();
  }
  nextTurn() {
    this.turnIdx++;
    if (this.turnIdx >= this.order.length) return this.startMinigame();
    const p = this.players.get(this.order[this.turnIdx]);
    if (!p) return this.nextTurn();
    this.turn = { pid: p.id, step: 'decidir', item: null, dice: null, total: 0, left: 0 };
    this.wait = this.T.decide; this.botT = this.T.botThink;
    this.dirty = true;
  }
  rollMove(p) {
    const tu = this.turn;
    tu.dice = tu.item === 'dado_duplo' ? [roll(), roll()] : [roll()];
    tu.total = tu.dice.reduce((a, b) => a + b, 0) + (tu.item === 'turbo' ? TURBO_BONUS : 0);
    tu.left = tu.total;
    tu.step = 'dado';
    this.wait = 1.1;
    this.log(`${p.name} rolou ${tu.dice.join(' + ')}${tu.item === 'turbo' ? ` + ${TURBO_BONUS}` : ''} = ${tu.total}.`);
    this.broadcast({ t: 'fx', k: 'dado', id: p.id, dice: tu.dice, total: tu.total });
    this.dirty = true;
  }
  walkStep() {
    const tu = this.turn, p = this.players.get(tu.pid);
    if (tu.left <= 0) return this.land(p);
    const opts = this.board.NEXT[p.pos];
    if (opts.length > 1 && tu.path == null) {
      // bifurcação: quem joga escolhe (bots e tempo esgotado decidem sozinhos)
      tu.step = 'caminho'; tu.options = opts; this.wait = this.T.chest; this.botT = this.T.botThink;
      this.dirty = true;
      return;
    }
    p.pos = opts.length > 1 ? tu.path : opts[0]; tu.path = null; tu.left--;
    this.wait = this.T.step;
    this.dirty = true;
    if (p.pos === this.chest) {
      if (p.stars >= STARS.chestCost) {
        tu.step = 'bau'; this.wait = this.T.chest; this.botT = this.T.botThink;
      } else this.note(p, `Você passou pelo baú, mas precisa de ${STARS.chestCost} ⭐ para abrir.`);
    }
  }
  land(p) {
    const s = this.board.SPACES[p.pos];
    if (s.type === 'azul' || s.type === 'inicio') { p.stars += STARS.blue; this.log(`${p.name} caiu numa casa azul: +${STARS.blue} ⭐.`); }
    if (s.type === 'vermelho') { const n = Math.min(STARS.red, p.stars); p.stars -= n; this.log(`${p.name} caiu numa casa vermelha: −${n} ⭐.`, 'bad'); }
    if (s.type === 'item') {
      if (p.items.length < MAX_ITEMS) { const k = pick(ITEM_IDS); p.items.push(k); this.log(`${p.name} ganhou um item: ${ITEMS[k].icon} ${ITEMS[k].name}.`, 'good'); }
      else this.log(`${p.name} caiu numa casa de item, mas a mochila está cheia.`);
    }
    if (s.type === 'sorte') this.luck(p);
    this.turn.step = 'fim';
    this.wait = 1.2;
    this.dirty = true;
  }
  luck(p) {
    const others = [...this.players.values()].filter(o => o.id !== p.id);
    const evs = [
      () => { p.stars += 6; this.log(`🍀 Sorte! ${p.name} achou 6 ⭐ no chão.`, 'good'); },
      () => { const n = Math.min(5, p.stars); p.stars -= n; this.log(`💸 Azar! ${p.name} deixou cair ${n} ⭐.`, 'bad'); },
      () => { for (const o of this.players.values()) o.stars += 3; this.log(`🎉 Festa! Todo mundo ganha 3 ⭐ por causa de ${p.name}.`, 'good'); },
      () => { const o = pick(others); [p.pos, o.pos] = [o.pos, p.pos]; this.log(`🌀 Caos! ${p.name} trocou de lugar com ${o.name}.`, 'bad'); },
      () => { this.chest = this.board.pickChest(Math.random, this.chest); this.log('📦 O baú fugiu para outra casa!', 'info'); },
      () => { if (p.items.length < MAX_ITEMS) { const k = pick(ITEM_IDS); p.items.push(k); this.log(`🎁 ${p.name} ganhou ${ITEMS[k].icon} ${ITEMS[k].name} de presente.`, 'good'); } else { p.stars += 4; this.log(`🎁 ${p.name} ganhou 4 ⭐ de presente.`, 'good'); } },
    ];
    pick(evs)();
  }

  // ---------- minigame ----------
  startMinigame() {
    this.turn = null;
    this.phase = 'minigame';
    // saco embaralhado: só repete um minigame depois de passar por todos (a sala guarda o saco entre
    // partidas). MINIGAME fixa um só, para testes.
    if (this.opts.minigame && MINIGAMES[this.opts.minigame]) this.mgId = this.opts.minigame;
    else {
      if (!this.mgBag?.length) {
        // os que fecharam o saco anterior vão para o fim do novo: entre duas vezes do mesmo
        // minigame passam pelo menos metade dos outros
        const recent = new Set((this.mgRecent || []).slice(-Math.floor(MINIGAME_IDS.length / 2)));
        const bag = shuffle(MINIGAME_IDS.slice());
        this.mgBag = [...bag.filter(id => !recent.has(id)), ...bag.filter(id => recent.has(id))];
      }
      this.mgId = this.mgBag.shift();
      this.mgRecent = [...(this.mgRecent || []), this.mgId].slice(-MINIGAME_IDS.length);
    }
    this.mg = MINIGAMES[this.mgId];
    this.run = this.mg.create(this.order, (Math.random() * 2 ** 31) | 0, { maxSec: this.mgMaxSec });
    this.botMem = new Map(this.order.map(id => [id, { skill: 0.7 + Math.random() * 0.8 }]));
    this.snapN = 0;
    const info = this.mg.info;
    this.log(`Minigame: ${info.name}! ${info.hint}`, 'info');
    this.broadcast({ t: 'mgstart', id: info.id, name: info.name, hint: info.hint, ids: this.order });
    this.dirty = true;
  }
  tickMinigame(dt) {
    const run = this.run;
    for (const id of this.order) {
      const p = this.players.get(id);
      if (!p?.bot) continue;
      const m = this.mg.bot(run, id, this.botMem.get(id));
      for (const x of [].concat(m || [])) this.mg.input(run, id, x);
    }
    this.mg.step(run, dt);
    if (this.mgMaxSec && run.t >= this.mgMaxSec) run.over = true;
    if (++this.snapN % MG_SNAP_EVERY === 0 || run.over) this.broadcast({ t: 'mg', id: this.mgId, ...this.mg.snap(run) });
    if (run.over) this.finishMinigame();
  }
  finishMinigame() {
    const rank = this.mg.ranking(this.run);
    this.results = rank.map(({ id, place }) => {
      const p = this.players.get(id), prize = MG_PRIZES[place - 1] || 0;
      let item = null;
      if (p) {
        p.stars += prize;
        if (place === 1 && p.items.length < MAX_ITEMS) { item = pick(ITEM_IDS); p.items.push(item); }
      }
      return { id, place, prize, item };
    });
    // a nova ordem segue a classificação (empates na sorte)
    const tie = new Map(rank.map(r => [r.id, Math.random()]));
    this.order = rank.slice().sort((a, b) => (a.place - b.place) || (tie.get(a.id) - tie.get(b.id))).map(r => r.id);
    const first = this.results.filter(r => r.place === 1).map(r => this.players.get(r.id)?.name).join(' e ');
    this.log(`🏁 ${first} venceu o minigame!`, 'good');
    this.run = null;
    this.phase = 'premios';
    this.wait = this.T.awards;
    this.dirty = true;
  }

  // ---------- fim ----------
  standings() {
    return [...this.players.values()]
      .sort((a, b) => (b.trophies - a.trophies) || (b.stars - a.stars))
      .map((p, i) => ({ id: p.id, place: i + 1, trophies: p.trophies, stars: p.stars }));
  }
  finishGame() {
    this.phase = 'fim';
    this.final = this.standings();
    const w = this.players.get(this.final[0].id);
    this.log(`👑 ${w.name} venceu a partida com ${w.trophies} troféu(s) e ${w.stars} ⭐!`, 'good');
    this.wait = this.T.end;
    this.dirty = true;
  }
  backToLobby() {
    // bots que substituíram gente saem; quem estava assistindo entra
    for (const p of [...this.players.values()]) if (p.replaced) this.players.delete(p.id);
    this.phase = 'espera';
    for (const c of this.spectators) {
      if (this.players.size >= MAX_PLAYERS) break;
      this.spectators.delete(c);
      const p = this.newPlayer(c.name, c); c.player = p;
      c.send({ t: 'welcome', id: p.id, code: this.code });
    }
    if (!this.players.get(this.hostId)?.client) this.hostId = this.humans[0]?.id || null;
    this.resetGame();
    this.dirty = true;
  }

  // ---------- relógio ----------
  tick(dt) {
    if (this.phase === 'minigame') this.tickMinigame(dt);
    else if (this.phase !== 'espera') {
      this.wait -= dt;
      this.botT -= dt;
      this.tickPhase();
    }
    if (this.dirty) { this.dirty = false; this.broadcastState(); }
  }
  tickPhase() {
    if (this.phase === 'ordem') {
      if (this.order.length) { if (this.wait <= 0) this.startRound(); return; }
      if (this.botT <= 0) { const b = [...this.players.values()].find(p => p.bot && !this.orderRolls.has(p.id)); if (b) { this.orderRoll(b); this.botT = 0.3; } }
      if (this.wait <= 0) this.finishOrder();
      return;
    }
    if (this.phase === 'premios') { if (this.wait <= 0) { if (this.round >= this.rounds) this.finishGame(); else this.startRound(); } return; }
    if (this.phase === 'fim') { if (this.wait <= 0) this.backToLobby(); return; }
    if (this.phase !== 'tabuleiro' || !this.turn) return;
    const tu = this.turn, p = this.players.get(tu.pid);
    if (!p) return this.nextTurn();
    if (tu.step === 'decidir') {
      if (p.bot && this.botT <= 0) {
        if (!tu.item && !tu.botTried) { tu.botTried = true; const c = botItem(this, p); if (c) return this.useItem(p, c.item, c.target); }
        return this.rollMove(p);
      }
      if (this.wait <= 0) this.rollMove(p);
    } else if (tu.step === 'caminho') {
      if (p.bot && this.botT <= 0) {
        // vai pelo caminho mais curto até o baú; às vezes erra o caminho
        const best = tu.options.slice().sort((a, b) => this.board.distance(a, this.chest) - this.board.distance(b, this.chest))[0];
        return this.choosePath(p, Math.random() < 0.15 ? pick(tu.options) : best);
      }
      if (this.wait <= 0) this.choosePath(p, tu.options[0]); // tempo esgotado: segue a trilha
    } else if (tu.step === 'bau') {
      if (p.bot && this.botT <= 0) return this.buy(p, botBuys(p));
      if (this.wait <= 0) this.buy(p, true); // tempo esgotado: abre (é quase sempre o que se quer)
    } else if (this.wait <= 0) {
      if (tu.step === 'dado') { tu.step = 'andando'; this.wait = 0; }
      if (tu.step === 'andando') this.walkStep();
      else if (tu.step === 'fim') this.nextTurn();
    }
  }

  // ---------- envio ----------
  stateMsg() {
    return {
      t: 'state', code: this.code, board: this.board.id, phase: this.phase, host: this.hostId, rounds: this.rounds, round: this.round,
      order: this.order, turn: this.turn && { pid: this.turn.pid, step: this.turn.step, options: this.turn.options || null, item: this.turn.item, dice: this.turn.dice, total: this.turn.total, left: this.turn.left },
      chest: this.chest, wait: Math.max(0, Math.round(this.wait * 10) / 10),
      orderRolls: Object.fromEntries(this.orderRolls), results: this.phase === 'premios' ? this.results : null, final: this.final,
      spectators: [...this.spectators].map(c => c.name),
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, bot: p.bot, pos: p.pos, stars: p.stars, trophies: p.trophies, items: p.items })),
    };
  }
  broadcastState() { this.broadcast(this.stateMsg()); }
  broadcast(m) {
    const s = JSON.stringify(m);
    for (const p of this.players.values()) p.client?.sendRaw(s);
    for (const c of this.spectators) c.sendRaw(s);
  }
  log(text, k = '') { this.broadcast({ t: 'log', text, k }); }
  note(p, text) { p.client?.send({ t: 'log', text, k: 'bad' }); }
}
