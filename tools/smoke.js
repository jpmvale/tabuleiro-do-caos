// Sobe o servidor de verdade com tempos curtos, entra uma pessoa, completa com bots e joga uma
// partida inteira de 3 rodadas: ordem, turnos, dado, baú, minigame, prêmios e pódio.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { STARS } from '../shared/constants.js';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, TEMPO: '0.04', MG_SEC: '4' }, stdio: ['ignore', 'pipe', 'inherit'] });
const fail = e => { console.error(e); srv.kill(); process.exit(1); };
setTimeout(() => fail('tempo esgotado'), 120000).unref();
await new Promise(r => srv.stdout.once('data', r));

const health = await (await fetch(`http://localhost:${PORT}/api/health`)).json();
assert.equal(health.status, 'ok');
const page = await fetch(`http://localhost:${PORT}/`);
assert.equal(page.status, 200);
assert.match(page.headers.get('content-security-policy'), /nonce-/);
assert.match(await page.text(), /<script type="module" nonce="/);
for (const f of ['/client/main.js', '/client/draw.js', '/shared/board.js', '/shared/corredor.js']) assert.equal((await fetch(`http://localhost:${PORT}${f}`)).status, 200, f);
assert.equal((await fetch(`http://localhost:${PORT}/client/../server/index.js`)).status, 404);

function client(name) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  const c = { ws, msgs: [], waiters: [], state: null };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); if (m.t === 'state') c.state = m; c.waiters = c.waiters.filter(w => !w(m)); });
  c.next = (pred, ms = 30000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`${name} esperando mensagem`)), ms);
    c.waiters.push(m => { if (pred(m)) { clearTimeout(t); res(m); return true; } return false; });
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.open = new Promise(r => ws.on('open', () => { c.send({ t: 'name', name }); r(); }));
  return c;
}

const a = client('Ana');
await a.open;
const BOARD = process.env.TABULEIRO || 'cruzamento';
a.send({ t: 'join', create: true, priv: true, rounds: 3, board: BOARD });
const w = await a.next(m => m.t === 'welcome');
assert.ok(w.code.length === 6);
const st0 = await a.next(m => m.t === 'state');
assert.equal(st0.host, w.id); assert.equal(st0.rounds, 3); assert.equal(st0.board, BOARD);
a.send({ t: 'start' });
await a.next(m => m.t === 'log' && /pelo menos 3/.test(m.text), 3000);

// segunda pessoa entra pelo código; depois bots completam
const b = client('Bia');
await b.open;
b.send({ t: 'join', code: w.code });
const wb = await b.next(m => m.t === 'welcome');
assert.ok(wb.id && !wb.spectator);
b.send({ t: 'bot', add: true }); // só o anfitrião põe bot: ignorado
for (let i = 0; i < 3; i++) a.send({ t: 'bot', add: true });
await a.next(m => m.t === 'state' && m.players.length === 5, 3000);
a.send({ t: 'start' });
await a.next(m => m.t === 'state' && m.phase === 'ordem', 3000);
assert.ok(a.state.players.every(p => p.stars === STARS.start));

// alguém que chega agora só assiste
const c = client('Caio');
await c.open;
c.send({ t: 'join', code: w.code });
assert.ok((await c.next(m => m.t === 'welcome')).spectator);

// Ana e Bia jogam: rolam quando é a vez, usam item quando têm, abrem o baú quando podem
const seen = { phases: new Set(), dice: 0, minigames: 0, items: 0, mgIds: new Set(), forks: 0 };
for (const [cl, id] of [[a, w.id], [b, wb.id]]) {
  cl.ws.on('message', d => {
    const m = JSON.parse(d);
    if (m.t === 'fx' && m.k === 'dado' && cl === a) seen.dice++;
    if (m.t === 'mgstart' && cl === a) { seen.minigames++; seen.mgIds.add(m.id); }
    if (m.t !== 'state') return;
    if (cl === a) seen.phases.add(m.phase);
    if (m.phase === 'ordem' && m.orderRolls[id] == null) cl.send({ t: 'roll' });
    if (m.phase === 'minigame') { cl.send({ t: 'mi', k: 'jump' }); cl.send({ t: 'mi', k: 'mv', x: Math.random() * 2 - 1, y: Math.random() * 2 - 1 }); }
    if (m.turn?.pid !== id) return;
    const me = m.players.find(p => p.id === id);
    if (m.turn.step === 'decidir') {
      if (!m.turn.item && me.items.length) {
        const k = me.items[0], other = m.players.find(p => p.id !== id);
        cl.send({ t: 'item', k, target: other.id }); if (cl === a) seen.items++;
      } else cl.send({ t: 'roll' });
    }
    if (m.turn.step === 'bau') cl.send({ t: 'buy', yes: true });
    if (m.turn.step === 'caminho') { assert.ok(m.turn.options.length >= 2); seen.forks++; cl.send({ t: 'path', to: m.turn.options.at(-1) }); }
  });
}

const order = await a.next(m => m.t === 'state' && m.phase === 'tabuleiro', 10000);
assert.equal(order.order.length, 5);
assert.equal(order.round, 1);
const mg = await a.next(m => m.t === 'mg', 20000);
assert.equal(mg.p.length, 5);
const awards = await a.next(m => m.t === 'state' && m.phase === 'premios', 20000);
assert.equal(awards.results.length, 5);

const firstPlaces = awards.results.filter(r => r.place === 1).map(r => r.id);
assert.ok(firstPlaces.includes(awards.order[0]), 'quem venceu o minigame começa a próxima rodada');

// Bia sai no meio: um bot assume a peça
b.ws.close();
const after = await a.next(m => m.t === 'state' && m.players.find(p => p.id === wb.id)?.bot, 5000);
assert.equal(after.players.length, 5);

const fim = await a.next(m => m.t === 'state' && m.phase === 'fim', 60000);
assert.equal(fim.round, 3);
assert.equal(fim.final.length, 5);
for (let i = 1; i < fim.final.length; i++) {
  const x = fim.final[i - 1], y = fim.final[i];
  assert.ok(x.trophies > y.trophies || (x.trophies === y.trophies && x.stars >= y.stars), 'pódio por troféus e depois estrelas');
}
const trophies = fim.players.reduce((s, p) => s + p.trophies, 0);

// volta para a espera: o bot que substituiu a Bia sai e o Caio, que assistia, entra
const back = await a.next(m => m.t === 'state' && m.phase === 'espera', 10000);
assert.ok(!back.players.find(p => p.id === wb.id), 'substituto sai');
assert.ok(back.players.find(p => p.name === 'Caio'), 'quem assistia entra');
assert.ok(back.players.every(p => p.stars === STARS.start && p.trophies === 0));

console.log(`tabuleiro: ${BOARD} · fases: ${[...seen.phases].join(' → ')} · dados: ${seen.dice} · minigames: ${seen.minigames} · itens da Ana: ${seen.items} · troféus: ${trophies} · minigames: ${[...seen.mgIds].join(', ')}`);
assert.equal(seen.minigames, 3);
assert.ok(seen.mgIds.size >= 2, 'os minigames se revezam');
a.ws.close(); c.ws.close(); srv.kill();
console.log('smoke ok');
process.exit(0);
