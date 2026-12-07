// Cliente: rede, lobby, painéis e o laço de desenho.
import { ITEMS, STARS, MIN_PLAYERS, ROUNDS, AVATARS } from '/shared/constants.js';
import { SPACE, getBoard, BOARDS } from '/shared/board.js';
import { camera, drawBoard, drawRun, drawBomb, drawKart, kartScreenToWorld, drawFloor, drawRain, drawHill, arenaScreenToWorld,
  drawBeat, beatReset, beatOnSnap, beatTry, beatCursor, drawSpot, drawSeq,
  drawStage, stageReset, stageTry, stageLaneAt, drawFloe, drawCount,
  drawPaint, drawSafe, drawBalloons, balloonReset, balloonTry, drawTrail, drawQuiz, drawStumps,
  drawPairs, drawLogs, drawPump, drawMaze, drawOdd, gridHit, mazeCellXY } from './draw.js';
import { beep } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ARENA_MG = new Set(['bomba', 'chao', 'estrelas', 'colina', 'holofotes', 'banquisa', 'tinta', 'tocos', 'troncos', 'labirinto']);
const GRID_MG = { memoria: 'flip', intruso: 'pick' };
const NUM_MG = new Set(['cofre', 'conta']);
const TRAIL_DIR = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
const DASH_MG = new Set(['colina', 'banquisa']);
const LANE_CODE = { KeyD: 0, Digit1: 0, ArrowLeft: 0, KeyF: 1, Digit2: 1, ArrowDown: 1, KeyJ: 2, Digit3: 2, ArrowUp: 2, KeyK: 3, Digit4: 3, ArrowRight: 3 };
const HINTS = {
  bomba: '<b>WASD</b> ou <b>setas</b> para andar (ou segure o mouse/dedo). Encoste em alguém para passar a 💣!',
  chao: '<b>WASD</b> ou <b>setas</b> (ou segure o mouse/dedo). Pisou, rachou; pisou de novo, caiu. Não fique parado!',
  estrelas: '<b>WASD</b> ou <b>setas</b> (ou segure o mouse/dedo). Junte estrelas e fuja das sombras!',
  colina: '<b>WASD</b>/<b>setas</b> andam, <b>Espaço</b> (ou dois toques) dá um tranco. Fique sozinho no círculo!',
  kart: '<b>↑</b> acelera, <b>↓</b> freia, <b>← →</b> vira (ou segure o mouse/dedo para onde quer ir). 4 voltas!',
  corredor: '<b>Espaço</b>, <b>↑</b>, clique ou toque para pular!',
  ritmo: 'Clique (ou toque) no círculo quando o anel encostar nele. <b>Z</b>/<b>X</b> com o mouse em cima também vale.',
  holofotes: 'Está escuro! <b>WASD</b>/<b>setas</b> (ou segure o mouse/dedo). Fuja das luzes: 1 s seguido nelas e você sai.',
  sequencia: 'Decore e repita com <b>setas</b>/<b>WASD</b> ou os botões:',
  palco: 'Aperte <b>D F J K</b> (ou <b>1 2 3 4</b>, ou toque na pista) quando a nota chegar na linha. Apertar à toa zera o combo!',
  banquisa: '<b>WASD</b>/<b>setas</b> andam (o gelo escorrega), <b>Espaço</b> (ou dois toques) dá um tranco. Não caia na água!',
  tinta: '<b>WASD</b> ou <b>setas</b> (ou segure o mouse/dedo). Pinte o chão com a sua cor e pegue os 🪣!',
  cofre: 'Chute de 1 a 100 e aperte <b>Enter</b>:',
  baloes: 'Clique (ou toque) nos balões: colorido <b>+1</b>, dourado <b>+3</b>, o preto 💀 tira <b>2</b>.',
  rastro: 'Vire com <b>WASD</b>/<b>setas</b> (ou deslize o dedo). Não bata em parede nem em rastro! 3 baterias.',
  conta: 'Resposta e <b>Enter</b>:',
  tocos: '<b>WASD</b>/<b>setas</b> (ou segure o mouse/dedo). Quando a música parar, corra para um toco livre!',
  memoria: 'Clique em duas cartas: iguais ficam abertas. Ache todos os pares!',
  troncos: '<b>WASD</b>/<b>setas</b> (ou segure o mouse/dedo). Desvie dos troncos rolando!',
  infla: '<b>Espaço</b> (ou o botão) enche; <b>Enter</b> (ou Parar) guarda. Passou do limite, estoura!',
  labirinto: 'Segure <b>setas</b>/<b>WASD</b> (ou o mouse/dedo) para andar. Primeiro na 🏁 vence!',
  intruso: 'Clique no desenho diferente antes dos outros!',
  contagem: 'Conte só o bicho pedido: <b>Espaço</b> ou <b>+1</b> soma, <b>↓</b> ou <b>−1</b> desfaz.',
};
let cofreFocus = false;
function tryCofre() { const el = $('cofreIn'); if (!el) return; const v = +el.value; if (el.value !== '' && Number.isFinite(v)) send({ t: 'mi', k: 'g', v }); el.value = ''; el.focus(); }
let mgId = null, ws, me = null, S = null, roomCode = '', deadline = 0, snaps = [], picking = null, lastActions = '';
const fx = { dice: null, floats: [] };

// ---------- rede ----------
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.onopen = () => { $('status').textContent = ''; send({ t: 'name', name: myName(), avatar: myAvatar }); if (auto) { auto = false; join(autoCode); } };
  ws.onclose = () => { $('status').textContent = 'Conexão perdida. Tentando de novo…'; showLobby(); setTimeout(connect, 2000); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
}
const send = m => ws?.readyState === 1 && ws.send(JSON.stringify(m));
const myName = () => ($('name').value.trim() || 'Jogador').slice(0, 16);

function onMsg(m) {
  switch (m.t) {
    case 'hello': case 'rooms': renderRooms(m.rooms); break;
    case 'error': $('status').textContent = m.msg; showLobby(); break;
    case 'welcome':
      me = m.id; roomCode = m.code;
      history.replaceState(null, '', `/?sala=${m.code}`);
      $('lobby').classList.add('hidden'); $('game').classList.remove('hidden');
      $('roomCode').textContent = `Sala ${m.code}${m.spectator ? ' · assistindo' : ''}`;
      resize();
      break;
    case 'left': showLobby(); break;
    case 'state': {
      const prev = S; S = m; deadline = performance.now() + m.wait * 1000;
      if (S.phase !== 'minigame') snaps = [];
      if (prev && prev.turn?.pid !== S.turn?.pid) { if (!camera.map) camera.follow(); if (S.turn?.pid === me) beep('vez'); }
      render();
      break;
    }
    case 'log': addLog(esc(m.text), m.k); break;
    case 'chat': addLog(`<b style="color:${esc(m.color)}">${esc(m.name)}:</b> ${esc(m.text)}`, 'chat'); break;
    case 'fx': {
      const p = S?.players.find(p => p.id === m.id);
      if (m.k === 'dado') { fx.dice = { text: m.dice.length > 1 ? `${m.dice.join('+')}=${m.total}` : String(m.total), name: p?.name || '', until: performance.now() + 1500 }; beep('dado'); }
      if (m.k === 'trofeu') { fx.floats.push({ id: m.id, text: '🏆 +1', t0: performance.now() }); beep('trofeu'); }
      break;
    }
    case 'mgstart': snaps = []; mgId = m.id; keys.clear(); lastMv = ''; beatReset(); stageReset(); balloonReset(); cofreFocus = false; break;
    case 'mg': mgId = m.id; { const at = performance.now(); snaps.push({ ...m, at }); if (m.id === 'ritmo' || m.id === 'palco' || m.id === 'baloes') beatOnSnap(m, at); if (NUM_MG.has(m.id) && !cofreFocus && $('cofreIn') && document.activeElement !== $('chatIn')) { $('cofreIn').focus(); cofreFocus = true; } } if (snaps.length > 30) snaps.shift(); break;
  }
}

// ---------- lobby ----------
function renderRooms(list) {
  const el = $('roomList');
  if (!list?.length) { el.innerHTML = '<em>Nenhuma sala aberta. Crie uma!</em>'; return; }
  el.innerHTML = '';
  for (const r of list) {
    const b = document.createElement('button');
    const ph = { espera: 'esperando', minigame: 'minigame', fim: 'acabando' }[r.phase] || 'em jogo';
    b.innerHTML = `<span><b>${esc(r.code)}</b> · ${ph}</span><span>${r.players}/${r.max}</span>`;
    b.onclick = () => join(r.code);
    el.appendChild(b);
  }
}
function join(code, create = false) {
  localStorage.setItem('caos.name', myName());
  send({ t: 'name', name: myName(), avatar: myAvatar });
  send({ t: 'join', code, create, priv: create, rounds: +$('roundSel').value, board: $('boardSel').value });
}
function showLobby() {
  me = null; S = null;
  $('game').classList.add('hidden'); $('lobby').classList.remove('hidden');
  $('log').innerHTML = '';
  history.replaceState(null, '', '/');
  send({ t: 'rooms' });
}
$('name').value = localStorage.getItem('caos.name') || '';
// bicho da peça: escolhido no lobby (fica guardado) e trocável na sala de espera
let myAvatar = localStorage.getItem('caos.avatar') || AVATARS[(Math.random() * AVATARS.length) | 0];
function renderAvPick() { $('avPick').innerHTML = AVATARS.map(a => `<button class="av ${a === myAvatar ? 'on' : ''}" data-av="${a}">${a}</button>`).join(''); }
function chooseAvatar(a) { myAvatar = a; localStorage.setItem('caos.avatar', a); renderAvPick(); send({ t: 'avatar', a }); }
$('avPick').addEventListener('click', e => { const b = e.target.closest('[data-av]'); if (b) chooseAvatar(b.dataset.av); });
$('overlay').addEventListener('click', e => { const b = e.target.closest('[data-av]'); if (b && !b.disabled) chooseAvatar(b.dataset.av); });
renderAvPick();
for (const b of Object.values(BOARDS)) $('boardSel').insertAdjacentHTML('beforeend', `<option value="${b.id}">${esc(b.name)}</option>`);
for (const n of ROUNDS.options) $('roundSel').insertAdjacentHTML('beforeend', `<option value="${n}" ${n === ROUNDS.default ? 'selected' : ''}>${n} rodadas</option>`);
$('playPub').onclick = () => join('PUBLICA');
$('playNew').onclick = () => join('', true);
$('jGo').onclick = () => $('jCode').value.trim() && join($('jCode').value.trim());
$('jCode').onkeydown = e => { if (e.key === 'Enter') $('jGo').click(); };
$('quit').onclick = () => send({ t: 'leave' });
$('copyInv').onclick = () => {
  const link = `${location.origin}/?sala=${roomCode}`;
  navigator.clipboard?.writeText(link).then(() => addLog(`Link copiado: ${esc(link)}`, 'info'), () => addLog(esc(link), 'info'));
};
$('chatIn').onkeydown = e => {
  if (e.key === 'Enter') { const t = $('chatIn').value.trim(); if (t) send({ t: 'chat', text: t }); $('chatIn').value = ''; $('chatIn').blur(); }
  if (e.key === 'Escape') $('chatIn').blur();
  e.stopPropagation();
};

// ---------- painéis ----------
const nameOf = id => S?.players.find(p => p.id === id)?.name || '?';
const meP = () => S?.players.find(p => p.id === me);
function addLog(html, k = '') {
  const el = $('log'), d = document.createElement('div');
  d.className = k; d.innerHTML = html; el.appendChild(d);
  while (el.children.length > 200) el.firstChild.remove();
  el.scrollTop = el.scrollHeight;
}

const PHASE = { espera: 'Esperando', ordem: 'Ordem de jogo', tabuleiro: 'Tabuleiro', minigame: 'Minigame', premios: 'Prêmios', fim: 'Fim de jogo' };
function render() {
  if (!S) return;
  $('tRound').textContent = S.round ? `Rodada ${S.round}/${S.rounds}` : `${S.rounds} rodadas`;
  $('tPhase').textContent = PHASE[S.phase] + (S.turn ? ` · vez de ${nameOf(S.turn.pid)}` : '');
  $('mapBtn').classList.toggle('hidden', S.phase === 'minigame');
  renderPlayers(); renderActions(); renderOverlay();
}

function renderPlayers() {
  const order = S.order.length ? S.order : S.players.map(p => p.id);
  const list = order.map(id => S.players.find(p => p.id === id)).filter(Boolean);
  $('plist').innerHTML = list.map((p, i) => `
    <div class="pl ${S.turn?.pid === p.id ? 'turn' : ''} ${p.id === me ? 'me' : ''}">
      <span class="ord">${S.order.length ? i + 1 + 'º' : ''}</span>
      <span class="avt" style="background:${esc(p.color)}">${esc(p.avatar || '')}</span>
      <span class="nm">${S.host === p.id ? '👑 ' : ''}${esc(p.name)} ${p.bot ? '<small>bot</small>' : ''}</span>
      <span class="sc">⭐ ${p.stars} · 🏆 ${p.trophies}</span>
      <span class="its">${p.items.map(k => `<span title="${esc(ITEMS[k].name)}">${ITEMS[k].icon}</span>`).join('')}</span>
    </div>`).join('');
}

function renderActions() {
  const el = $('actions'), p = meP(), tu = S.turn, { SPACES, distance, arrowTo } = getBoard(S.board);
  let h = '';
  if (!p) h = '<span class="msg">Você está assistindo. Entra na próxima partida.</span>';
  else if (S.phase === 'espera') {
    if (S.host === me) {
      h = `<button data-a="bot+">+ bot</button><button data-a="bot-">− bot</button>
        <select data-a="board" style="width:auto">${Object.values(BOARDS).map(b => `<option value="${b.id}" ${b.id === S.board ? 'selected' : ''}>🗺 ${esc(b.name)}</option>`).join('')}</select>
        <select data-a="rounds" style="width:auto">${ROUNDS.options.map(n => `<option value="${n}" ${n === S.rounds ? 'selected' : ''}>${n} rodadas</option>`).join('')}</select>
        <button class="primary" data-a="start" ${S.players.length < MIN_PLAYERS ? 'disabled' : ''}>Começar (${S.players.length}/${MIN_PLAYERS}+)</button>`;
    } else h = `<span class="msg">Esperando ${esc(nameOf(S.host))} começar a partida…</span>`;
  } else if (S.phase === 'ordem') {
    h = S.orderRolls[me] == null ? '<button class="primary" data-a="roll">🎲 Rolar para a ordem (Espaço)</button>' : `<span class="msg">Você tirou <b>${S.orderRolls[me]}</b>. Esperando os outros…</span>`;
  } else if (S.phase === 'tabuleiro' && tu?.pid === me) {
    if (tu.step === 'decidir') {
      if (picking) {
        h = `<span class="msg">${ITEMS[picking].icon} Em quem?</span>` +
          S.players.filter(o => o.id !== me).map(o => `<button data-a="target" data-id="${o.id}"><span style="color:${esc(o.color)}">●</span> ${esc(o.name)} · ⭐${o.stars}</button>`).join('') +
          '<button data-a="cancel">Cancelar</button>';
      } else {
        if (!tu.item) h += p.items.map(k => `<button class="item" data-a="item" data-k="${k}" title="${esc(ITEMS[k].desc)}">${ITEMS[k].icon} ${esc(ITEMS[k].name)}<small>${esc(ITEMS[k].desc)}</small></button>`).join('');
        else h += `<span class="msg">${ITEMS[tu.item].icon} usado.</span>`;
        h += `<button class="primary" data-a="roll">🎲 Rolar o dado (Espaço)</button><span class="msg">Baú a ${distance(p.pos, S.chest)} casas</span>`;
      }
    } else if (tu.step === 'caminho') {
      h = '<span class="msg">Cruzamento! Por onde? (teclas 1, 2, 3)</span>' + tu.options.map((o, n) => `<button data-a="path" data-to="${o}">
        <b>${n + 1}</b> ${arrowTo(p.pos, o)} ${esc(SPACES[o].route || 'trilha')}<small style="display:block;font-size:11px;color:#ccc">baú a ${1 + distance(o, S.chest)} casas</small></button>`).join('');
    } else if (tu.step === 'bau') {
      h = `<span class="msg">Abrir o baú por <b>${STARS.chestCost} ⭐</b>? Você tem ${p.stars}.</span>
        <button class="gold" data-a="buy">🏆 Abrir</button><button data-a="nobuy">Agora não</button>`;
    } else h = `<span class="msg">Andando… faltam ${tu.left}</span>`;
  } else if (S.phase === 'tabuleiro' && tu) {
    const sp = SPACES[meP().pos];
    h = `<span class="msg">Vez de <b>${esc(nameOf(tu.pid))}</b>${tu.step === 'bau' ? ' (decidindo se abre o baú)' : tu.step === 'caminho' ? ' (escolhendo o caminho)' : ''} · você está numa casa ${esc(SPACE[sp.type].name.split(':')[0].toLowerCase())}, a ${distance(p.pos, S.chest)} casas do baú</span>`;
  } else if (S.phase === 'minigame') h = `<span class="msg">${HINTS[mgId] || ''}</span>` + (mgId === 'sequencia' ? `<span class="seqpad">${SEQ_KEYS.map((d, i) => `<button data-a="seq" data-d="${i}">${d}</button>`).join('')}</span>` : '')
    + (NUM_MG.has(mgId) ? '<span class="seqpad"><input id="cofreIn" type="number" inputmode="numeric" placeholder="' + (mgId === 'conta' ? '?' : '1–100') + '" style="width:110px;font-size:22px;text-align:center"><button class="primary" data-a="cofre">' + (mgId === 'conta' ? 'Responder' : 'Tentar') + '</button></span>' : '')
    + (mgId === 'infla' ? '<span class="seqpad"><button class="primary" data-a="pump">🎈 Encher</button><button data-a="pstop">✋ Parar</button></span>' : '')
    + (mgId === 'contagem' ? '<span class="seqpad"><button data-a="cnt" data-d="-1">−1</button><button class="primary" data-a="cnt" data-d="1">+1</button></span>' : '');
  if (h !== lastActions) { el.innerHTML = h; lastActions = h; }
}

$('actions').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'SELECT') return;
  const a = b.dataset.a;
  if (a === 'bot+') send({ t: 'bot', add: true });
  if (a === 'bot-') send({ t: 'bot', add: false });
  if (a === 'start') send({ t: 'start' });
  if (a === 'roll') send({ t: 'roll' });
  if (a === 'buy') send({ t: 'buy', yes: true });
  if (a === 'nobuy') send({ t: 'buy', yes: false });
  if (a === 'path') send({ t: 'path', to: +b.dataset.to });
  if (a === 'seq') send({ t: 'mi', k: 'key', d: +b.dataset.d });
  if (a === 'cofre') tryCofre();
  if (a === 'pump') send({ t: 'mi', k: 'pump' });
  if (a === 'pstop') send({ t: 'mi', k: 'stop' });
  if (a === 'cnt') send({ t: 'mi', k: 'cnt', d: +b.dataset.d });
  if (a === 'item') { const k = b.dataset.k; if (ITEMS[k].target) { picking = k; renderActions(); } else send({ t: 'item', k }); }
  if (a === 'target') { send({ t: 'item', k: picking, target: b.dataset.id }); picking = null; }
  if (a === 'cancel') { picking = null; renderActions(); }
});
$('actions').addEventListener('change', e => {
  if (e.target.dataset.a === 'rounds') send({ t: 'rounds', n: +e.target.value });
  if (e.target.dataset.a === 'board') send({ t: 'board', id: e.target.value });
});

function renderOverlay() {
  const el = $('overlay');
  let h = '';
  if (S.phase === 'espera') {
    h = `<div class="card"><h2>Sala ${esc(S.code)}</h2>
      <p>Tabuleiro: <b>${esc(getBoard(S.board).name)}</b> · ${esc(getBoard(S.board).desc)}</p>
      <p>Jogadores (${S.players.length}/10, mínimo ${MIN_PLAYERS}):</p>
      <div class="waitlist">${S.players.map(p => `<span style="border:1px solid ${esc(p.color)}">${esc(p.avatar || '')} ${S.host === p.id ? '👑 ' : ''}${esc(p.name)}${p.bot ? ' 🤖' : ''}</span>`).join('')}</div>
      <p>Seu bicho (toque para trocar):</p>
      <div class="avrow">${AVATARS.map(a => { const who = S.players.find(p => p.avatar === a); return `<button class="av ${who?.id === me ? 'on' : ''}" data-av="${a}" ${who && who.id !== me ? 'disabled' : ''}>${a}</button>`; }).join('')}</div>
      ${S.spectators.length ? `<p class="help">Assistindo: ${S.spectators.map(esc).join(', ')}</p>` : ''}
      <p class="help">Chame os amigos com o botão <b>Convite</b>. O anfitrião (👑) pode completar com bots e escolher quantas rodadas.</p></div>`;
  } else if (S.phase === 'premios' && S.results) {
    h = `<div class="card"><h2>🏁 Resultado do minigame</h2><table>${S.results.map(r => `<tr><td>${r.place}º</td><td>${esc(nameOf(r.id))}</td>
      <td class="n">+${r.prize} ⭐</td><td>${r.item ? ITEMS[r.item].icon + ' ' + esc(ITEMS[r.item].name) : ''}</td></tr>`).join('')}</table>
      <p class="help">Essa é a ordem da próxima rodada.</p></div>`;
  } else if (S.phase === 'fim' && S.final) {
    const medal = ['🥇', '🥈', '🥉'];
    h = `<div class="card"><h2>👑 ${esc(nameOf(S.final[0].id))} venceu!</h2><table>${S.final.map(r => `<tr><td>${medal[r.place - 1] || r.place + 'º'}</td>
      <td>${esc(nameOf(r.id))}</td><td class="n">🏆 ${r.trophies}</td><td class="n">⭐ ${r.stars}</td></tr>`).join('')}</table>
      <p class="help">Voltando para a sala de espera…</p></div>`;
  }
  el.innerHTML = h; el.classList.toggle('hidden', !h);
}

// ---------- entrada ----------
const keys = new Set();
const SEQ_KEYS = ['⬆️', '➡️', '⬇️', '⬅️'];
const SEQ_CODE = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
let lastMv = '', pointer = null, lastTap = 0;
const MOVE_KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
// Racha de carrinhos: virar/acelerar pelas teclas, ou um ponto-alvo pelo mouse/dedo
function sendDrive() {
  let s = 0, a = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) s -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) s += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) a += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) a -= 1;
  let msg = { t: 'mi', k: 'drv', s, a };
  if (!s && !a && pointer) { const w = kartScreenToWorld(pointer[0], pointer[1]); if (w) msg = { t: 'mi', k: 'drv', tx: Math.round(w[0]), ty: Math.round(w[1]) }; }
  const key = JSON.stringify(msg);
  if (key !== lastMv) { lastMv = key; send(msg); }
}
// Bomba-relógio: manda a direção só quando ela muda
function sendMove() {
  if (S?.phase !== 'minigame') return;
  if (mgId === 'kart') return sendDrive();
  if (!ARENA_MG.has(mgId)) return;
  let x = 0, y = 0;
  for (const k of keys) { const d = MOVE_KEYS[k]; if (d) { x += d[0]; y += d[1]; } }
  if (!x && !y && pointer) {
    const meSnap = snaps.at(-1)?.p.find(p => p[0] === me), w = arenaScreenToWorld(pointer[0], pointer[1]);
    const mp = meSnap && (mgId === 'labirinto' ? mazeCellXY(meSnap[1]) : [meSnap[1], meSnap[2]]);
    if (mp && w) { const dx = w[0] - mp[0], dy = w[1] - mp[1], l = Math.hypot(dx, dy); if (l > 12) { x = dx / l; y = dy / l; } }
  }
  const key = `${x.toFixed(2)},${y.toFixed(2)}`;
  if (key !== lastMv) { lastMv = key; send({ t: 'mi', k: 'mv', x: +x.toFixed(2), y: +y.toFixed(2) }); }
}
setInterval(() => { if (pointer) sendMove(); }, 80);

addEventListener('keydown', e => {
  if (document.activeElement?.id === 'cofreIn') { if (e.key === 'Enter') { tryCofre(); e.preventDefault(); } return; }
  if (!S || document.activeElement === $('chatIn')) return;
  if (e.key === 'Enter') { $('chatIn').focus(); e.preventDefault(); return; }
  if (S.phase !== 'minigame' && e.code === 'KeyM') { toggleMap(); return; }
  if (S.turn?.pid === me && S.turn.step === 'caminho' && /^Digit[1-9]$/.test(e.code)) {
    const o = S.turn.options[+e.code.slice(5) - 1]; if (o != null) send({ t: 'path', to: o }); return;
  }
  if (S.phase === 'minigame' && mgId === 'sequencia') {
    if (SEQ_CODE[e.code] != null && !e.repeat) { send({ t: 'mi', k: 'key', d: SEQ_CODE[e.code] }); e.preventDefault(); }
    return;
  }
  if (S.phase === 'minigame' && mgId === 'infla') {
    if (e.code === 'Space' && !e.repeat) { send({ t: 'mi', k: 'pump' }); e.preventDefault(); }
    if (e.code === 'Enter' || e.code === 'KeyS') { send({ t: 'mi', k: 'stop' }); e.preventDefault(); }
    return;
  }
  if (S.phase === 'minigame' && GRID_MG[mgId]) return;
  if (S.phase === 'minigame' && mgId === 'rastro') {
    if (TRAIL_DIR[e.code] != null) { e.preventDefault(); if (!e.repeat) send({ t: 'mi', k: 'dir', d: TRAIL_DIR[e.code] }); }
    return;
  }
  if (S.phase === 'minigame' && NUM_MG.has(mgId)) {
    const el = $('cofreIn'), d = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (el && (d || e.key === 'Enter')) { e.preventDefault(); el.focus(); if (d) el.value += d[2]; else tryCofre(); }
    return;
  }
  if (S.phase === 'minigame' && mgId === 'palco') {
    if (LANE_CODE[e.code] != null) { e.preventDefault(); if (!e.repeat) { const m = stageTry(LANE_CODE[e.code], performance.now(), snaps); if (m) send(m); } }
    return;
  }
  if (S.phase === 'minigame' && mgId === 'contagem') {
    const d = ['Space', 'ArrowUp', 'KeyW', 'Equal', 'NumpadAdd'].includes(e.code) ? 1 : ['ArrowDown', 'KeyS', 'Minus', 'NumpadSubtract', 'Backspace'].includes(e.code) ? -1 : 0;
    if (d) { e.preventDefault(); if (!e.repeat) send({ t: 'mi', k: 'cnt', d }); }
    return;
  }
  if (S.phase === 'minigame' && mgId === 'ritmo') {
    if ((e.code === 'KeyZ' || e.code === 'KeyX') && !e.repeat && mousePos) { const m = beatTry(mousePos[0], mousePos[1], performance.now(), snaps); if (m) send(m); }
    return;
  }
  if (S.phase === 'minigame' && (ARENA_MG.has(mgId) || mgId === 'kart')) {
    if (MOVE_KEYS[e.code]) { keys.add(e.code); sendMove(); e.preventDefault(); }
    if (e.code === 'Space' && DASH_MG.has(mgId) && !e.repeat) { send({ t: 'mi', k: 'dash' }); e.preventDefault(); }
    return;
  }
  if (e.code === 'Space' || e.key === 'ArrowUp' || e.code === 'KeyW') {
    if (S.phase === 'minigame') { send({ t: 'mi', k: 'jump' }); e.preventDefault(); }
    else if (e.code === 'Space' && (S.phase === 'ordem' || (S.turn?.pid === me && S.turn.step === 'decidir')) && !e.repeat) { send({ t: 'roll' }); e.preventDefault(); }
  }
});
addEventListener('keyup', e => { if (keys.delete(e.code)) sendMove(); });
addEventListener('blur', () => { keys.clear(); pointer = null; sendMove(); });
const toCanvas = e => { const r = $('view').getBoundingClientRect(); return [(e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio]; };
$('view').addEventListener('pointerdown', e => {
  if (S?.phase !== 'minigame') return;
  if (DASH_MG.has(mgId) && e.timeStamp - lastTap < 300) send({ t: 'mi', k: 'dash' });
  lastTap = e.timeStamp;
  if (mgId === 'ritmo') { const p = toCanvas(e); const m = beatTry(p[0], p[1], performance.now(), snaps); if (m) send(m); return; }
  if (mgId === 'palco') { const l = stageLaneAt(toCanvas(e)[0]); if (l >= 0) { const m = stageTry(l, performance.now(), snaps); if (m) send(m); } return; }
  if (mgId === 'baloes') { const p = toCanvas(e); const m = balloonTry(p[0], p[1], performance.now(), snaps); if (m) send(m); return; }
  if (mgId === 'rastro') { swipe = toCanvas(e); return; }
  if (GRID_MG[mgId]) { const i = gridHit(...toCanvas(e)); if (i >= 0) send({ t: 'mi', k: GRID_MG[mgId], i }); return; }
  if (mgId === 'infla') { send({ t: 'mi', k: 'pump' }); return; }
  if (mgId === 'sequencia' || mgId === 'contagem' || NUM_MG.has(mgId)) return;
  if (ARENA_MG.has(mgId) || mgId === 'kart') { pointer = toCanvas(e); $('view').setPointerCapture(e.pointerId); sendMove(); }
  else send({ t: 'mi', k: 'jump' });
});
let mousePos = null, swipe = null;
// Rastro: deslizar o dedo (ou arrastar o mouse) vira para o lado do arrasto
$('view').addEventListener('pointermove', e => {
  if (!swipe || mgId !== 'rastro') return;
  const p = toCanvas(e), dx = p[0] - swipe[0], dy = p[1] - swipe[1];
  if (Math.hypot(dx, dy) < 30 * devicePixelRatio) return;
  send({ t: 'mi', k: 'dir', d: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0) }); swipe = p;
});
addEventListener('pointerup', () => { swipe = null; });
$('view').addEventListener('pointermove', e => { mousePos = toCanvas(e); if (mgId === 'ritmo') beatCursor(...mousePos); if (pointer) pointer = toCanvas(e); });
const release = () => { if (pointer) { pointer = null; sendMove(); } };
$('view').addEventListener('pointerup', release);
$('view').addEventListener('pointercancel', release);
$('view').style.touchAction = 'none';

// câmera do tabuleiro: arrastar move, roda aproxima, M ou o botão mostram o mapa inteiro
let drag = null;
function toggleMap() { const on = camera.toggleMap(); $('mapBtn').classList.toggle('on', on); }
$('mapBtn').onclick = toggleMap;
$('view').addEventListener('pointerdown', e => { if (S && S.phase !== 'minigame') { drag = toCanvas(e); $('view').setPointerCapture(e.pointerId); } });
$('view').addEventListener('pointermove', e => {
  if (!drag) return;
  const p = toCanvas(e), dx = p[0] - drag[0], dy = p[1] - drag[1];
  if (Math.abs(dx) + Math.abs(dy) > 2) { camera.pan(dx, dy); drag = p; $('mapBtn').classList.remove('on'); }
});
addEventListener('pointerup', () => { drag = null; });
$('view').addEventListener('wheel', e => {
  if (!S || S.phase === 'minigame') return;
  e.preventDefault();
  const [x, y] = toCanvas(e);
  camera.zoomBy(Math.exp(-e.deltaY * 0.0015), x, y); $('mapBtn').classList.remove('on');
}, { passive: false });

// ---------- laço ----------
const cv = $('view'), ctx = cv.getContext('2d');
function resize() { const r = cv.getBoundingClientRect(); cv.width = Math.max(300, r.width * devicePixelRatio); cv.height = Math.max(200, r.height * devicePixelRatio); ctx.setTransform(1, 0, 0, 1, 0, 0); }
addEventListener('resize', resize);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S && !$('game').classList.contains('hidden')) {
    if (cv.width !== Math.round(cv.getBoundingClientRect().width * devicePixelRatio)) resize();
    if (S.phase === 'minigame') ({ bomba: drawBomb, kart: drawKart, chao: drawFloor, estrelas: drawRain, colina: drawHill, ritmo: drawBeat, holofotes: drawSpot, sequencia: drawSeq, palco: drawStage, banquisa: drawFloe, contagem: drawCount, tinta: drawPaint, cofre: drawSafe, baloes: drawBalloons, rastro: drawTrail, conta: drawQuiz, tocos: drawStumps,
      memoria: drawPairs, troncos: drawLogs, infla: drawPump, labirinto: drawMaze, intruso: drawOdd }[mgId] || drawRun)(ctx, cv, S, me, snaps, now);
    else drawBoard(ctx, cv, S, me, now, dt, fx, S.turn?.pid === me && S.turn.step === 'caminho' ? S.turn.options : null);
    fx.floats = fx.floats.filter(f => now - f.t0 < 1800);
    const left = Math.max(0, (deadline - now) / 1000);
    $('tTimer').textContent = S.phase !== 'espera' && S.phase !== 'minigame' && left > 0 ? `${Math.ceil(left)}s` : '';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const qs = new URLSearchParams(location.search);
const autoCode = qs.get('sala') || '';
let auto = !!autoCode || qs.get('auto') === '1';
if (autoCode) $('jCode').value = autoCode;
connect();
