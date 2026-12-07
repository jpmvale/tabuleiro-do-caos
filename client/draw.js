// Desenho em canvas 2D: o tabuleiro e o minigame Corredor. Nada de rede aqui.
import { SPACE, getBoard, stoneShape } from '/shared/board.js';
let BOARD_W = 2400, BOARD_H = 1600;
import { STARS } from '/shared/constants.js';
import { RUN } from '/shared/corredor.js';
import { BOMB } from '/shared/bomba.js';
import { KART, TRACK } from '/shared/kart.js';
import { FLOOR } from '/shared/chao.js';
import { RAIN } from '/shared/estrelas.js';
import { HILL } from '/shared/colina.js';
import { BEAT, judge } from '/shared/ritmo.js';
import { SPOT } from '/shared/holofotes.js';
import { SEQ_ICONS } from '/shared/sequencia.js';
import { STAGE, LANE_KEYS, LANE_COLORS } from '/shared/palco.js';
import { FLOE, floeShape, floeOutline } from '/shared/banquisa.js';
import { COUNT } from '/shared/contagem.js';
import { PAINT } from '/shared/tinta.js';
import { TRAIL } from '/shared/rastro.js';
import { STUMP, stumpShape } from '/shared/tocos.js';
import { BALLOON, balloonAt } from '/shared/baloes.js';
import { PAIRS } from '/shared/memoria.js';
import { LOGS } from '/shared/troncos.js';
import { PUMP } from '/shared/infla.js';
import { MAZE, makeMaze } from '/shared/labirinto.js';

const SPACE_ICON = { item: '🎁', sorte: '?', inicio: '★', azul: '+', vermelho: '−' };

// encaixa o espaço virtual do tabuleiro no canvas
function fit(cv, w, h, pad = 30) {
  const top = 50, bottom = 90;
  const s = Math.min((cv.width - pad * 2) / w, (cv.height - top - bottom) / h);
  return { s, ox: (cv.width - w * s) / 2, oy: top + (cv.height - top - bottom - h * s) / 2 };
}

// posição desenhada de cada peça (anda suave até a casa do servidor)
const tokens = new Map();
export function tokenXY(id) { return tokens.get(id); }

// ---------- câmera do tabuleiro ----------
// Segue quem está jogando; arrastar move, a roda (ou pinça) aproxima, "mapa" mostra tudo.
const TOP = 50, BOTTOM = 90;
const cam = { x: BOARD_W / 2, y: BOARD_H / 2, s: 0, zoom: 1, map: false, free: false, fx: 0, fy: 0, cv: null };
const fitScale = cv => Math.min((cv.width - 40) / BOARD_W, (cv.height - TOP - BOTTOM) / BOARD_H);
const nearScale = cv => Math.max(fitScale(cv) * 1.2, 0.95 * devicePixelRatio);
export const camera = {
  toggleMap() { cam.map = !cam.map; cam.free = false; return cam.map; },
  get map() { return cam.map; },
  follow() { cam.free = false; cam.map = false; },
  pan(dx, dy) { if (!cam.s) return; cam.free = true; cam.map = false; cam.x -= dx / cam.s; cam.y -= dy / cam.s; },
  zoomBy(f, sx, sy) {
    if (!cam.cv) return;
    const before = toWorld(sx, sy);
    cam.map = false; cam.zoom = Math.max(0.3, Math.min(2.2, cam.zoom * f));
    const s = Math.max(fitScale(cam.cv), nearScale(cam.cv) * cam.zoom);
    cam.s = s;
    // mantém o ponto sob o mouse no lugar
    cam.free = true; cam.x = before[0] - (sx - cam.cv.width / 2) / s; cam.y = before[1] - (sy - (TOP + (cam.cv.height - TOP - BOTTOM) / 2)) / s;
  },
};
function toWorld(sx, sy) { const cv = cam.cv; return [cam.x + (sx - cv.width / 2) / cam.s, cam.y + (sy - (TOP + (cv.height - TOP - BOTTOM) / 2)) / cam.s]; }

export function drawBoard(ctx, cv, S, me, now, dt, fx, choice) {
  const B = getBoard(S.board), { SPACES, NEXT, EDGES, pathTo } = B;
  if (B.W !== BOARD_W || B.H !== BOARD_H) { BOARD_W = B.W; BOARD_H = B.H; cam.s = 0; tokens.clear(); }
  cam.cv = cv;
  // alvo da câmera
  const focusId = S.turn?.pid || me;
  const ft = tokens.get(focusId);
  const fit = fitScale(cv);
  const wantS = cam.map || S.phase === 'espera' ? fit : Math.max(fit, nearScale(cv) * cam.zoom);
  let tx = cam.x, ty = cam.y;
  if (cam.map || S.phase === 'espera') { tx = BOARD_W / 2; ty = BOARD_H / 2; }
  else if (!cam.free && ft) { tx = ft.x; ty = ft.y; }
  const k0 = 1 - Math.exp(-dt * 5);
  if (!cam.s) { cam.s = wantS; cam.x = tx; cam.y = ty; }
  cam.s += (wantS - cam.s) * k0; cam.x += (tx - cam.x) * k0; cam.y += (ty - cam.y) * k0;
  // não deixa a câmera sair muito do tabuleiro
  const hw = (cv.width / 2) / cam.s, hh = ((cv.height - TOP - BOTTOM) / 2) / cam.s;
  cam.x = hw * 2 >= BOARD_W ? BOARD_W / 2 : Math.max(hw - 40, Math.min(BOARD_W - hw + 40, cam.x));
  cam.y = hh * 2 >= BOARD_H ? BOARD_H / 2 : Math.max(hh - 40, Math.min(BOARD_H - hh + 40, cam.y));
  const s = cam.s, cy0 = TOP + (cv.height - TOP - BOTTOM) / 2;
  const X = x => cv.width / 2 + (x - cam.x) * s, Y = y => cy0 + (y - cam.y) * s;

  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  // chão: o fundo e a terra firme de contorno torto, lagos, juncos e enfeites
  const pant = B.theme === 'pantano';
  ctx.fillStyle = pant ? '#0d1a17' : '#0f1f2a'; ctx.fillRect(0, 0, cv.width, cv.height);
  const poly = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); };
  // água em volta, com ondinhas
  ctx.strokeStyle = pant ? 'rgba(90,140,120,.12)' : 'rgba(120,180,255,.10)'; ctx.lineWidth = 2;
  for (let k = -2; k < 30; k++) {
    const wy = Y(k * 80) + Math.sin(now / 1500 + k) * 4;
    if (wy < -10 || wy > cv.height + 10) continue;
    ctx.beginPath(); for (let x = 0; x <= cv.width; x += 40) { const yy = wy + Math.sin(x / 70 + k + now / 900) * 4; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke();
  }
  const emojis = [];
  for (const d of B.deco) {
    if (d.k === 'terra' || d.k === 'campo') {
      // beira de areia + gramado com luz no meio
      poly(d.pts); ctx.lineWidth = 26 * s; ctx.strokeStyle = pant ? '#2b2a1a' : '#c9b37a'; ctx.stroke();
      const g = ctx.createRadialGradient(X(B.W / 2), Y(B.H / 2), 50 * s, X(B.W / 2), Y(B.H / 2), B.W * 0.6 * s);
      if (pant) { g.addColorStop(0, '#3a4a2a'); g.addColorStop(1, '#25301d'); } else { g.addColorStop(0, '#5f9a48'); g.addColorStop(1, '#3d7034'); }
      poly(d.pts); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5 * s; ctx.strokeStyle = pant ? '#1a2414' : '#2f5a2a'; ctx.stroke();
    }
    if (d.k === 'lago') {
      poly(d.pts); ctx.fillStyle = pant ? '#1f4a4a' : '#3d86b8'; ctx.fill(); ctx.lineWidth = 5 * s; ctx.strokeStyle = pant ? '#2f6a5e' : '#9fd3ef'; ctx.stroke();
    }
    if (d.k === 'junco') {
      ctx.strokeStyle = '#6b8a3a'; ctx.lineWidth = 2 * s;
      for (const [x, y] of d.pts) { ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + 4), Y(y - 22)); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x - 6), Y(y - 16)); ctx.stroke(); }
    }
    if (d.k === 'emoji') emojis.push(d);
  }
  // enfeites com sombrinha, só os que estão na tela
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of emojis) for (const [x, y, i, size] of d.pts) {
    const ex = X(x), ey = Y(y);
    if (ex < -60 || ex > cv.width + 60 || ey < -60 || ey > cv.height + 60) continue;
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(ex, ey + size * 0.42 * s, size * 0.38 * s, size * 0.13 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `${Math.round(size * s)}px system-ui`; ctx.fillText(d.icons[i], ex, ey);
  }

  // trilhas: borda escura, terra batida por cima e setinhas no sentido
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const edgePath = () => { ctx.beginPath(); for (const [a, b] of EDGES) { ctx.moveTo(X(SPACES[a].x), Y(SPACES[a].y)); ctx.lineTo(X(SPACES[b].x), Y(SPACES[b].y)); } };
  edgePath(); ctx.strokeStyle = pant ? '#2e2216' : '#6b5232'; ctx.lineWidth = 32 * s; ctx.stroke();
  edgePath(); ctx.strokeStyle = pant ? '#5a4630' : '#c9a46a'; ctx.lineWidth = 22 * s; ctx.stroke();
  edgePath(); ctx.strokeStyle = pant ? 'rgba(255,255,255,.05)' : 'rgba(255,240,200,.25)'; ctx.lineWidth = 8 * s; ctx.setLineDash([3 * s, 14 * s]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = pant ? 'rgba(255,255,255,.22)' : 'rgba(90,60,25,.55)';
  for (const [a, b] of EDGES) {
    const A = SPACES[a], B = SPACES[b], mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, ang = Math.atan2(B.y - A.y, B.x - A.x);
    ctx.save(); ctx.translate(X(mx), Y(my)); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(6 * s, 0); ctx.lineTo(-4 * s, -5 * s); ctx.lineTo(-4 * s, 5 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // luz dourada: de quem está jogando (ou de mim) até o baú
  const focus = S.players.find(p => p.id === focusId) || S.players[0];
  if (focus && S.chest != null && S.phase !== 'espera') {
    const route = [focus.pos, ...pathTo(focus.pos, S.chest)];
    const pulse = 0.55 + 0.35 * Math.sin(now / 250);
    ctx.save();
    ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18;
    ctx.strokeStyle = `rgba(255,210,63,${pulse})`; ctx.lineWidth = 8 * s;
    ctx.beginPath(); route.forEach((i, k) => (k ? ctx.lineTo(X(SPACES[i].x), Y(SPACES[i].y)) : ctx.moveTo(X(SPACES[i].x), Y(SPACES[i].y)))); ctx.stroke();
    ctx.restore();
  }

  // casas: pedras de contorno torto com sombra, brilho e o símbolo do tipo
  const r = 17 * s;
  const stone = (x, y, rr, i) => { ctx.beginPath(); stoneShape(i).forEach(([a, b], k) => (k ? ctx.lineTo(x + a * rr, y + b * rr) : ctx.moveTo(x + a * rr, y + b * rr))); ctx.closePath(); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of SPACES) {
    const x = X(p.x), y = Y(p.y);
    if (x < -40 || x > cv.width + 40 || y < -40 || y > cv.height + 40) continue;
    const cross = NEXT[p.i].length > 1, rr = cross ? r * 1.25 : r;
    stone(x + 2 * s, y + 4 * s, rr, p.i); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    stone(x, y, rr, p.i); ctx.fillStyle = SPACE[p.type].color; ctx.fill();
    ctx.lineWidth = (cross ? 4 : 2.5) * s; ctx.strokeStyle = cross ? '#ffe9a8' : 'rgba(0,0,0,.5)'; ctx.stroke();
    stone(x - rr * 0.18, y - rr * 0.22, rr * 0.5, p.i + 1); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill();
    const icon = cross ? '✚' : SPACE_ICON[p.type];
    if (icon) { ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round((p.type === 'item' ? 13 : 15) * s)}px system-ui`; ctx.fillText(icon, x, y + 1); }
  }
  // opções da bifurcação (numeradas como os botões)
  if (choice) choice.forEach((o, n) => {
    const p = SPACES[o], pulse = 1 + 0.15 * Math.sin(now / 150);
    stone(X(p.x), Y(p.y), r * 1.6 * pulse, p.i + 3);
    ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(p.x) + r * 1.2, Y(p.y) - r * 1.2, 10 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = `bold ${Math.round(13 * s)}px system-ui`; ctx.fillText(String(n + 1), X(p.x) + r * 1.2, Y(p.y) - r * 1.2 + 1);
  });

  // baú
  if (S.chest != null) {
    const c = SPACES[S.chest], cx = X(c.x), cy = Y(c.y) - 32 * s, bob = Math.sin(now / 300) * 3 * s;
    // brilho no chão e faíscas girando
    const gl = ctx.createRadialGradient(X(c.x), Y(c.y), 4 * s, X(c.x), Y(c.y), 60 * s);
    gl.addColorStop(0, 'rgba(255,215,80,.55)'); gl.addColorStop(1, 'rgba(255,215,80,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(X(c.x), Y(c.y), 60 * s, 34 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${Math.round(12 * s)}px system-ui`;
    for (let k = 0; k < 4; k++) { const a = now / 700 + k * Math.PI / 2; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 200 + k); ctx.fillText('✨', cx + Math.cos(a) * 30 * s, cy + bob + Math.sin(a) * 16 * s); }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.shadowColor = '#ffcc33'; ctx.shadowBlur = 25;
    // caixa de madeira com tampa abaulada e ferragens douradas
    ctx.fillStyle = '#8a4f14'; roundRect(ctx, cx - 18 * s, cy - 6 * s + bob, 36 * s, 20 * s, 3 * s); ctx.fill();
    ctx.fillStyle = '#b8701f'; ctx.beginPath(); ctx.moveTo(cx - 18 * s, cy - 6 * s + bob); ctx.quadraticCurveTo(cx, cy - 22 * s + bob, cx + 18 * s, cy - 6 * s + bob); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(cx - 18 * s, cy - 7 * s + bob, 36 * s, 3 * s);
    ctx.fillRect(cx - 12 * s, cy - 14 * s + bob, 3 * s, 28 * s); ctx.fillRect(cx + 9 * s, cy - 14 * s + bob, 3 * s, 28 * s);
    ctx.fillStyle = '#5a3208'; roundRect(ctx, cx - 3.5 * s, cy - 3 * s + bob, 7 * s, 8 * s, 2 * s); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`;
    ctx.fillText(`${STARS.chestCost} ⭐`, cx, cy - 30 * s + bob);
    // fora da tela: seta na borda apontando para o baú
    const ex = X(c.x), ey = Y(c.y);
    if (ex < 0 || ex > cv.width || ey < TOP || ey > cv.height - BOTTOM) {
      const ang = Math.atan2(ey - cy0, ex - cv.width / 2);
      const bx = Math.max(30, Math.min(cv.width - 30, cv.width / 2 + Math.cos(ang) * cv.width)), by = Math.max(TOP + 30, Math.min(cv.height - BOTTOM - 10, cy0 + Math.sin(ang) * cv.height));
      ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.font = 'bold 13px system-ui'; ctx.fillText('baú', bx - Math.cos(ang) * 26, by - Math.sin(ang) * 26);
    }
  }

  // peças: o bicho de cada um numa base de contorno torto na cor dele; várias na mesma casa ficam em roda
  const bySpace = new Map();
  for (const p of S.players) { if (!bySpace.has(p.pos)) bySpace.set(p.pos, []); bySpace.get(p.pos).push(p); }
  const k = 1 - Math.exp(-dt * 12);
  for (const [pos, list] of bySpace) list.forEach((p, i) => {
    const sp = SPACES[pos], n = list.length;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, rr = n > 1 ? 16 + n * 2.5 : 0;
    const tx = sp.x + rr * Math.cos(a), ty = sp.y + rr * Math.sin(a);
    const t = tokens.get(p.id) || { x: tx, y: ty };
    t.x += (tx - t.x) * k; t.y += (ty - t.y) * k;
    tokens.set(p.id, t);
  });
  // quem está jogando vai por cima; de cima para baixo para a perspectiva
  const drawOrder = S.players.slice().sort((a, b) => (S.turn?.pid === a.id) - (S.turn?.pid === b.id) || tokens.get(a.id).y - tokens.get(b.id).y);
  for (const p of drawOrder) {
    const t = tokens.get(p.id), active = S.turn?.pid === p.id, idx = S.players.indexOf(p);
    const tr = (active ? 19 : 15) * s, hop = active && S.turn.step === 'andando' ? Math.abs(Math.sin(now / 90)) * 8 * s : active ? Math.sin(now / 300) * 2 * s : 0;
    const x = X(t.x), y = Y(t.y) - 6 * s;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, Y(t.y) + tr * 0.55, tr * 0.9, tr * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    if (active) { ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 18; }
    stone(x, y - hop, tr, 500 + idx); ctx.fillStyle = p.color; ctx.fill();
    ctx.lineWidth = (active ? 3.5 : 2.5) * s; ctx.strokeStyle = active ? '#fff' : 'rgba(0,0,0,.7)'; ctx.stroke();
    if (active) ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = `${Math.round(tr * 1.25)}px system-ui`; ctx.fillText(p.avatar || p.name[0]?.toUpperCase() || '?', x, y - hop + tr * 0.06);
    if (p.id === me) {
      // setinha "você" em cima da peça
      const ay = y - hop - tr - 8 * s;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x, ay + 6 * s); ctx.lineTo(x - 6 * s, ay - 2 * s); ctx.lineTo(x + 6 * s, ay - 2 * s); ctx.closePath(); ctx.fill();
    }
    if (active || cam.s > 1.1 * devicePixelRatio) {
      ctx.font = `bold ${Math.round(11 * s)}px system-ui`;
      const w = ctx.measureText(p.name).width + 10 * s, ly = y - hop + tr + 12 * s;
      ctx.fillStyle = 'rgba(0,0,0,.6)'; roundRect(ctx, x - w / 2, ly - 8 * s, w, 16 * s, 8 * s); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(p.name, x, ly + 1);
    }
  }
  // borda escurecida da tela (vinheta)
  const vg = ctx.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.45, cv.width / 2, cv.height / 2, Math.max(cv.width, cv.height) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, cv.width, cv.height);

  // dado rolando no meio
  if (fx.dice && now < fx.dice.until) {
    const rolling = now < fx.dice.until - 700;
    const txt = rolling ? String(Math.floor(Math.random() * 10)) : fx.dice.text;
    const cx = cv.width / 2, cy = cv.height / 2, size = 90;
    ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 20;
    ctx.fillStyle = '#fff'; roundRect(ctx, cx - size / 2 - (txt.length > 2 ? 40 : 0), cy - size / 2, size + (txt.length > 2 ? 80 : 0), size, 18); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#222'; ctx.font = `bold ${txt.length > 2 ? 40 : 60}px system-ui`; ctx.fillText(txt, cx, cy + 3);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui'; ctx.fillText(fx.dice.name, cx, cy + size / 2 + 18);
  }
  // troféu subindo
  for (const f of fx.floats) {
    const a = (now - f.t0) / 1800; if (a > 1) continue;
    const t = tokens.get(f.id); if (!t) continue;
    ctx.globalAlpha = 1 - a; ctx.font = `bold ${Math.round(22 * s)}px system-ui`; ctx.fillStyle = '#ffd23f';
    ctx.fillText(f.text, X(t.x), Y(t.y) - 30 * s - a * 40 * s); ctx.globalAlpha = 1;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------- minigame Corredor ----------
// snaps: fotos do servidor com hora local de chegada; desenha ~100 ms no passado, interpolando
export function drawRun(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#1b1530'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const rt = now - 100;
  let a = snaps[0], b = snaps[0];
  for (let i = 0; i < snaps.length; i++) { if (snaps[i].at <= rt) a = snaps[i]; if (snaps[i].at >= rt) { b = snaps[i]; break; } b = snaps[i]; }
  const f = b.at > a.at ? Math.min(1, Math.max(0, (rt - a.at) / (b.at - a.at))) : 1;
  const lerp = (x, y) => x + (y - x) * f;
  const obsA = new Map(a.o.map(o => [o[0], o]));
  const obs = b.o.map(o => { const p = obsA.get(o[0]); return [p ? lerp(p[1], o[1]) : o[1], o[2], o[3]]; });
  const yA = new Map(a.p.map(p => [p[0], p[1]]));

  const ids = b.p.map(p => p[0]);
  const top = 56, bottom = 70, laneH = Math.min(110, (cv.height - top - bottom) / Math.max(1, ids.length));
  const sx = (cv.width - 40) / RUN.viewW, sy = (laneH - 22) / 170;
  const x0 = 20;
  const byId = new Map(S.players.map(p => [p.id, p]));
  ctx.textBaseline = 'middle';
  b.p.forEach(([id, y, alive], i) => {
    const pl = byId.get(id) || { name: '?', color: '#888' };
    const ly = top + i * laneH, ground = ly + laneH - 8;
    ctx.fillStyle = id === me ? 'rgba(255,210,63,.10)' : (i % 2 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.08)');
    ctx.fillRect(0, ly, cv.width, laneH);
    ctx.fillStyle = '#4a3d73'; ctx.fillRect(0, ground, cv.width, 3);
    // obstáculos (iguais em todas as raias)
    for (const [ox, w, h] of obs) {
      ctx.fillStyle = alive ? '#3fbf6f' : '#2e5a3e';
      ctx.fillRect(x0 + ox * sx, ground - h * sy, w * sx, h * sy);
    }
    // corredor
    const py = lerp(yA.get(id) ?? y, y);
    // a raia achata o eixo vertical; o corredor mantém a proporção, centrado na própria caixa de colisão
    const ph = RUN.ph * sy, pw = Math.min(RUN.pw * sx, ph * 0.85), px = x0 + (RUN.playerX + RUN.pw / 2) * sx - pw / 2;
    ctx.fillStyle = alive ? pl.color : '#555';
    roundRect(ctx, px, ground - ph - py * sy, pw, ph, 5); ctx.fill();
    ctx.fillStyle = alive ? '#111' : '#222';
    ctx.fillRect(px + pw * 0.62, ground - ph - py * sy + ph * 0.22, Math.max(3, pw * 0.16), Math.max(3, ph * 0.14));
    if (!alive) { ctx.strokeStyle = '#ff6a6e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, ground - ph); ctx.lineTo(px + pw, ground); ctx.moveTo(px + pw, ground - ph); ctx.lineTo(px, ground); ctx.stroke(); }
    ctx.fillStyle = alive ? '#fff' : '#888'; ctx.font = `bold ${Math.min(14, laneH * 0.3)}px system-ui`; ctx.textAlign = 'left';
    ctx.fillText(pl.name + (id === me ? ' (você)' : ''), 8, ly + 12);
  });
  ctx.textAlign = 'center';
  if (b.tt < 0) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 80px system-ui';
    ctx.fillText(String(Math.ceil(-b.tt)), cv.width / 2, cv.height / 2);
  }
  ctx.fillStyle = '#ddd'; ctx.font = '14px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.max(0, b.tt).toFixed(1)} s · velocidade ${b.sp}`, cv.width - 14, 26);
}

// ---------- minigame Bomba-relógio ----------
let bombView = null; // último encaixe da arena (para converter o toque em direção)
export function bombScreenToWorld(px, py) { if (!bombView) return null; return [(px - bombView.ox) / bombView.s, (py - bombView.oy) / bombView.s]; }

export function drawBomb(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#16122a'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const rt = now - 100;
  let a = snaps[0], b = snaps[0];
  for (let i = 0; i < snaps.length; i++) { if (snaps[i].at <= rt) a = snaps[i]; if (snaps[i].at >= rt) { b = snaps[i]; break; } b = snaps[i]; }
  const f = b.at > a.at ? Math.min(1, Math.max(0, (rt - a.at) / (b.at - a.at))) : 1;
  const posA = new Map(a.p.map(p => [p[0], p]));
  const { s, ox, oy } = fit(cv, BOMB.w, BOMB.h, 20);
  bombView = { s, ox, oy }; arenaView = null;
  const X = x => ox + x * s, Y = y => oy + y * s;
  // chão
  ctx.fillStyle = '#2a2244'; ctx.fillRect(X(0), Y(0), BOMB.w * s, BOMB.h * s);
  ctx.strokeStyle = '#5a4b8a'; ctx.lineWidth = 4; ctx.strokeRect(X(0), Y(0), BOMB.w * s, BOMB.h * s);
  ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.lineWidth = 1;
  for (let x = 60; x < BOMB.w; x += 60) { ctx.beginPath(); ctx.moveTo(X(x), Y(0)); ctx.lineTo(X(x), Y(BOMB.h)); ctx.stroke(); }
  for (let y = 60; y < BOMB.h; y += 60) { ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(BOMB.w), Y(y)); ctx.stroke(); }
  for (const [cx, cy, cr] of BOMB.pillars) {
    ctx.beginPath(); ctx.arc(X(cx), Y(cy), cr * s, 0, Math.PI * 2); ctx.fillStyle = '#463a6e'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#6b5aa3'; ctx.stroke();
  }
  // explosões recentes
  for (const [bx, by, bt] of b.b || []) {
    const age = b.tt - bt; if (age < 0 || age > 1.2) continue;
    ctx.beginPath(); ctx.arc(X(bx), Y(by), (30 + age * 140) * s, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,${Math.round(160 - age * 100)},40,${0.6 * (1 - age / 1.2)})`; ctx.fill();
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [id, x1, y1, alive] of b.p) {
    const pa = posA.get(id) || [id, x1, y1];
    const x = pa[1] + (x1 - pa[1]) * f, y = pa[2] + (y1 - pa[2]) * f;
    const pl = byId.get(id) || { name: '?', color: '#888' }, R = BOMB.r * s;
    if (!alive) {
      ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(X(x), Y(y), R, 0, Math.PI * 2); ctx.fillStyle = '#555'; ctx.fill();
      ctx.fillStyle = '#ff6a6e'; ctx.font = `bold ${Math.round(R * 1.3)}px system-ui`; ctx.fillText('✕', X(x), Y(y)); ctx.globalAlpha = 1;
      continue;
    }
    const holder = b.h === id;
    if (holder) {
      const pulse = 0.5 + 0.5 * Math.sin(now / (60 + 140 * Math.min(1, (b.f || 0) / 5)));
      ctx.beginPath(); ctx.arc(X(x), Y(y), R + 8 * s + pulse * 6 * s, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,70,70,${0.5 + pulse * 0.5})`; ctx.lineWidth = 4 * s; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(X(x), Y(y), R, 0, Math.PI * 2); ctx.fillStyle = pl.color; ctx.fill();
    ctx.lineWidth = (id === me ? 3 : 1.5) * s; ctx.strokeStyle = id === me ? '#fff' : '#000'; ctx.stroke();
    if (holder) {
      ctx.beginPath(); ctx.arc(X(x), Y(y) - R - 6 * s, 9 * s, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
      ctx.fillStyle = Math.sin(now / 50) > 0 ? '#ffd23f' : '#ff7a1a'; ctx.beginPath(); ctx.arc(X(x) + 7 * s, Y(y) - R - 14 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`;
    ctx.fillText(pl.name + (id === me ? ' (você)' : ''), X(x), Y(y) + R + 12 * s);
  }
  // pavio e contagem
  if (b.tt < 0) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 80px system-ui';
    ctx.fillText(String(Math.ceil(-b.tt)), cv.width / 2, cv.height / 2);
  } else if (b.h) {
    const w = Math.min(420, cv.width * 0.5), k = Math.max(0, Math.min(1, b.f / b.fl));
    const bx = cv.width / 2 - w / 2, by = 56;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(bx, by, w, 14);
    ctx.fillStyle = k < 0.3 ? '#ff4a4a' : '#ffb12a'; ctx.fillRect(bx, by, w * k, 14);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui';
    ctx.fillText(`💣 com ${byId.get(b.h)?.name || '?'}${b.h === me ? ' — PASSA PARA ALGUÉM!' : ''}`, cv.width / 2, by + 30);
  }
}

// ---------- minigame Racha de carrinhos ----------
let kartView = null;
export function kartScreenToWorld(px, py) { if (!kartView) return null; return [(px - kartView.ox) / kartView.s, (py - kartView.oy) / kartView.s]; }

export function drawKart(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#1d3a22'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const rt = now - 100;
  let a = snaps[0], b = snaps[0];
  for (let i = 0; i < snaps.length; i++) { if (snaps[i].at <= rt) a = snaps[i]; if (snaps[i].at >= rt) { b = snaps[i]; break; } b = snaps[i]; }
  const f = b.at > a.at ? Math.min(1, Math.max(0, (rt - a.at) / (b.at - a.at))) : 1;
  const posA = new Map(a.p.map(p => [p[0], p]));
  const { s, ox, oy } = fit(cv, KART.w, KART.h, 20);
  kartView = { s, ox, oy };
  const X = x => ox + x * s, Y = y => oy + y * s;
  // grama e pista
  ctx.fillStyle = '#2f6b34'; ctx.fillRect(X(0), Y(0), KART.w * s, KART.h * s);
  const path = () => { ctx.beginPath(); TRACK.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); };
  ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = (KART.width + 10) * s; ctx.stroke();
  path(); ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = KART.width * s; ctx.stroke();
  path(); ctx.setLineDash([14 * s, 14 * s]); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2 * s; ctx.stroke(); ctx.setLineDash([]);
  // linha de chegada quadriculada
  const [x0, y0] = TRACK[0], [x1, y1] = TRACK[1], hd = Math.atan2(y1 - y0, x1 - x0);
  ctx.save(); ctx.translate(X(x0), Y(y0)); ctx.rotate(hd);
  const half = KART.width / 2, sq = 8;
  for (let i = 0; i < KART.width / sq; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#fff' : '#111'; ctx.fillRect(j * sq * s - sq * s, (-half + i * sq) * s, sq * s, sq * s);
  }
  ctx.restore();
  const byId = new Map(S.players.map(p => [p.id, p]));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let mine = null;
  const order = b.p.slice().sort((p, q) => (q[5] ? 1e9 - q[5] : q[6]) - (p[5] ? 1e9 - p[5] : p[6]));
  for (const pp of b.p) {
    const [id, x1b, y1b, h1, lap, done] = pp;
    const pa = posA.get(id) || pp;
    let dh = h1 - pa[3]; if (dh > Math.PI) dh -= Math.PI * 2; if (dh < -Math.PI) dh += Math.PI * 2;
    const x = pa[1] + (x1b - pa[1]) * f, y = pa[2] + (y1b - pa[2]) * f, h = pa[3] + dh * f;
    const pl = byId.get(id) || { name: '?', color: '#888' };
    if (id === me) mine = { lap, done, pos: order.findIndex(q => q[0] === id) + 1 };
    ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(h);
    ctx.fillStyle = '#111'; ctx.fillRect(-11 * s, -10 * s, 7 * s, 4 * s); ctx.fillRect(-11 * s, 6 * s, 7 * s, 4 * s); ctx.fillRect(5 * s, -10 * s, 7 * s, 4 * s); ctx.fillRect(5 * s, 6 * s, 7 * s, 4 * s);
    ctx.fillStyle = pl.color; roundRect(ctx, -14 * s, -7 * s, 28 * s, 14 * s, 4 * s); ctx.fill();
    ctx.lineWidth = (id === me ? 2.5 : 1) * s; ctx.strokeStyle = id === me ? '#fff' : '#000'; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(2 * s, -5 * s, 6 * s, 10 * s);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(11 * s)}px system-ui`;
    ctx.fillText((done ? `${done}º ` : '') + pl.name + (id === me ? ' (você)' : ''), X(x), Y(y) - 18 * s);
  }
  if (b.tt < 0) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 80px system-ui';
    ctx.fillText(String(Math.ceil(-b.tt)), cv.width / 2, cv.height / 2);
  } else if (mine) {
    ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(ctx, 14, 60, 190, 52, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = 'bold 18px system-ui';
    ctx.fillText(mine.done ? `Chegou em ${mine.done}º!` : `Volta ${Math.min(KART.laps, mine.lap + 1)}/${KART.laps}`, 26, 78);
    ctx.font = '14px system-ui'; ctx.fillText(`Posição ${mine.pos}º de ${b.p.length} · ${b.tt.toFixed(0)} s`, 26, 99);
  }
}

// ---------- peças comuns das arenas vistas de cima ----------
let arenaView = null;
export function arenaScreenToWorld(px, py) { const v = arenaView || bombView; if (!v) return null; return [(px - v.ox) / v.s, (py - v.oy) / v.s]; }
function arenaFrame(cv, snaps, now, w, h) {
  const rt = now - 100;
  let a = snaps[0], b = snaps[0];
  for (let i = 0; i < snaps.length; i++) { if (snaps[i].at <= rt) a = snaps[i]; if (snaps[i].at >= rt) { b = snaps[i]; break; } b = snaps[i]; }
  const f = b.at > a.at ? Math.min(1, Math.max(0, (rt - a.at) / (b.at - a.at))) : 1;
  const posA = new Map(a.p.map(p => [p[0], p]));
  const v = fit(cv, w, h, 20);
  arenaView = v; bombView = null;
  return { a, b, f, posA, ...v, X: x => v.ox + x * v.s, Y: y => v.oy + y * v.s };
}
const lerpPos = (fr, p) => { const q = fr.posA.get(p[0]) || p; return [q[1] + (p[1] - q[1]) * fr.f, q[2] + (p[2] - q[2]) * fr.f]; };
function dot(ctx, x, y, R, color, me, label, s, dim = false) {
  ctx.globalAlpha = dim ? 0.4 : 1;
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = (me ? 3 : 1.5) * s; ctx.strokeStyle = me ? '#fff' : '#000'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + R + 12 * s);
  ctx.globalAlpha = 1;
}
function countdown(ctx, cv, tt) {
  if (tt >= 0) return false;
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 80px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.ceil(-tt)), cv.width / 2, cv.height / 2);
  return true;
}
function scoreboard(ctx, rows, title) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const h = 22 + rows.length * 18;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(ctx, 12, 56, 190, h, 10); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 13px system-ui'; ctx.fillText(title, 22, 70);
  rows.forEach(([name, color, val, me], i) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(26, 89 + i * 18, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = me ? '#fff' : '#ccc'; ctx.font = `${me ? 'bold ' : ''}13px system-ui`;
    ctx.fillText(name.slice(0, 14), 38, 89 + i * 18);
    ctx.textAlign = 'right'; ctx.fillText(String(val), 192, 89 + i * 18); ctx.textAlign = 'left';
  });
}

// ---------- minigame Chão que cai ----------
const TILE_COLOR = { 0: '#8fd3ff', 5: '#b9c9d6', 1: '#7d8c99', 2: '#5c6873', 3: '#3d454d' };
export function drawFloor(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0a0814'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, FLOOR.w, FLOOR.h), { b, s, X, Y } = fr, T = FLOOR.tile;
  for (let i = 0; i < b.g.length; i++) {
    const c = b.g[i]; if (c === '4') continue;
    const x = (i % FLOOR.cols) * T, y = Math.floor(i / FLOOR.cols) * T;
    const shake = c >= '1' && c <= '3' ? Math.sin(now / 25 + i) * 2 * s : 0;
    ctx.fillStyle = TILE_COLOR[c]; ctx.fillRect(X(x) + 1.5 * s + shake, Y(y) + 1.5 * s, (T - 3) * s, (T - 3) * s);
    if (c !== '0') {
      ctx.strokeStyle = 'rgba(20,30,40,.7)'; ctx.lineWidth = 1.5 * s; ctx.beginPath();
      ctx.moveTo(X(x + 8) + shake, Y(y + 10)); ctx.lineTo(X(x + 22) + shake, Y(y + 24)); ctx.lineTo(X(x + 18) + shake, Y(y + 38));
      ctx.moveTo(X(x + 22) + shake, Y(y + 24)); ctx.lineTo(X(x + 38) + shake, Y(y + 20)); ctx.stroke();
    }
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const p of b.p) {
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    dot(ctx, X(x), Y(y), FLOOR.r * s * (p[3] ? 1 : 0.6), p[3] ? pl.color : '#333', p[0] === me, pl.name + (p[0] === me ? ' (você)' : ''), s, !p[3]);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const alive = b.p.filter(p => p[3]).length;
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`${alive} de pé · ${b.tt.toFixed(0)} s${b.tt > FLOOR.chaosAfter ? ' · o chão está desabando!' : ''}`, cv.width / 2, 64);
  }
}

// ---------- minigame Chuva de estrelas ----------
function star(ctx, x, y, R, color) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? R * 0.45 : R, a = -Math.PI / 2 + (k * Math.PI) / 5; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
export function drawRain(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0c0a1a'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, RAIN.w, RAIN.h), { b, s, X, Y } = fr;
  const g = ctx.createLinearGradient(0, Y(0), 0, Y(RAIN.h)); g.addColorStop(0, '#1e2b52'); g.addColorStop(1, '#2b1d45');
  ctx.fillStyle = g; ctx.fillRect(X(0), Y(0), RAIN.w * s, RAIN.h * s);
  for (const [, x, y, fall] of b.b) {
    const k = 1 - Math.max(0, Math.min(1, fall / RAIN.bombFall));
    ctx.beginPath(); ctx.arc(X(x), Y(y), RAIN.bombR * s * (0.4 + 0.6 * k), 0, Math.PI * 2); ctx.fillStyle = `rgba(0,0,0,${0.25 + k * 0.35})`; ctx.fill();
    ctx.lineWidth = 2 * s; ctx.strokeStyle = `rgba(255,80,80,${0.4 + k * 0.6})`; ctx.stroke();
    ctx.beginPath(); ctx.arc(X(x), Y(y) - (1 - k) * 200 * s, 10 * s, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
  }
  for (const [x, y, t] of b.x) {
    const age = b.tt - t; if (age < 0 || age > 0.8) continue;
    ctx.beginPath(); ctx.arc(X(x), Y(y), RAIN.bombR * s * (0.6 + age), 0, Math.PI * 2); ctx.fillStyle = `rgba(255,150,40,${0.7 * (1 - age / 0.8)})`; ctx.fill();
  }
  for (const [, x, y, v, life] of b.s) {
    if (life < 1.5 && Math.sin(now / 70) > 0) continue; // pisca antes de sumir
    star(ctx, X(x), Y(y), (v > 1 ? 15 : 10) * s, v > 1 ? '#ffb300' : '#ffe680');
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const p of b.p) {
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    dot(ctx, X(x), Y(y), RAIN.r * s, pl.color, p[0] === me, `${pl.name} · ${p[3]}⭐`, s, p[4]);
    if (p[4]) { ctx.fillStyle = '#ffd23f'; ctx.font = `${Math.round(14 * s)}px system-ui`; ctx.fillText('💫', X(x), Y(y) - RAIN.r * s - 6 * s); }
  }
  if (!countdown(ctx, cv, b.tt)) {
    const rows = b.p.slice().sort((p, q) => q[3] - p[3]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[3], p[0] === me]; });
    scoreboard(ctx, rows, `⭐ Estrelas · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Rei da colina ----------
export function drawHill(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0e1410'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, HILL.w, HILL.h), { b, s, X, Y } = fr;
  ctx.fillStyle = '#2c4a2f'; ctx.fillRect(X(0), Y(0), HILL.w * s, HILL.h * s);
  ctx.strokeStyle = '#5a8a4a'; ctx.lineWidth = 4; ctx.strokeRect(X(0), Y(0), HILL.w * s, HILL.h * s);
  if (b.nz) {
    ctx.setLineDash([10 * s, 8 * s]); ctx.beginPath(); ctx.arc(X(b.nz[0]), Y(b.nz[1]), HILL.zoneR * s, 0, Math.PI * 2);
    ctx.lineWidth = 3 * s; ctx.strokeStyle = 'rgba(255,210,63,.7)'; ctx.stroke(); ctx.setLineDash([]);
  }
  const pulse = 0.75 + 0.25 * Math.sin(now / 200);
  ctx.beginPath(); ctx.arc(X(b.z[0]), Y(b.z[1]), HILL.zoneR * s, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,210,63,${0.22 * pulse})`; ctx.fill(); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,210,63,.8)'; ctx.font = `bold ${Math.round(28 * s)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('👑', X(b.z[0]), Y(b.z[1]));
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const p of b.p) {
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    if (p[4]) { ctx.beginPath(); ctx.arc(X(x), Y(y), (HILL.r + 7) * s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill(); }
    dot(ctx, X(x), Y(y), HILL.r * s, pl.color, p[0] === me, pl.name + (p[0] === me ? (p[5] > 0 ? ' · ⏳' : ' · tranco pronto') : ''), s);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const rows = b.p.slice().sort((p, q) => q[3] - p[3]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[3].toFixed(1), p[0] === me]; });
    scoreboard(ctx, rows, `👑 Pontos · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Toque no ritmo ----------
// relógio da música no cliente: hora local − atraso estimado (o menor atraso visto, subindo devagar)
const beat = { off: null, hits: new Map(), pops: [], cursor: null };
export function beatReset() { beat.off = null; beat.hits.clear(); beat.pops = []; }
export function beatOnSnap(m, at) { const est = at / 1000 - m.tt; beat.off = beat.off == null ? est : Math.min(beat.off + 0.004, est); }
const songT = now => now / 1000 - (beat.off ?? 0);
export function beatCursor(px, py) { beat.cursor = [px, py]; }
// tenta acertar a nota sob (px, py); devolve a jogada para mandar ao servidor, ou null
export function beatTry(px, py, now, snaps) {
  const b = snaps.at(-1), w = arenaScreenToWorld(px, py);
  if (!b || !w || beat.off == null) return null;
  const t = songT(now);
  const cand = b.n.filter(([id, x, y, nt]) => !beat.hits.has(id) && Math.hypot(w[0] - x, w[1] - y) <= BEAT.r * 1.15 && Math.abs(t - nt) <= BEAT.windows[2][0] + 0.12)
    .sort((p, q) => p[3] - q[3])[0];
  if (!cand) return null;
  const off = t - cand[3], pts = judge(off);
  beat.hits.set(cand[0], pts);
  beat.pops.push({ x: cand[1], y: cand[2], pts, t0: now });
  return pts ? { t: 'mi', k: 'hit', n: cand[0], off: Math.round(off * 1000) / 1000 } : null;
}
const COMBO_COLORS = ['#ff6ec7', '#4fa3ff', '#6ddb6d', '#ffb12a'];
export function drawBeat(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#100c1e'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), v = fit(cv, BEAT.w, BEAT.h, 20);
  arenaView = v; bombView = null;
  const { s } = v, X = x => v.ox + x * s, Y = y => v.oy + y * s;
  const g = ctx.createRadialGradient(X(BEAT.w / 2), Y(BEAT.h / 2), 20, X(BEAT.w / 2), Y(BEAT.h / 2), BEAT.w * 0.6 * s);
  g.addColorStop(0, '#2a1f4a'); g.addColorStop(1, '#151028');
  ctx.fillStyle = g; ctx.fillRect(X(0), Y(0), BEAT.w * s, BEAT.h * s);
  const t = songT(now), R = BEAT.r * s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // de trás para a frente: a próxima nota fica por cima
  const visible = b.n.filter(([id, , , nt]) => nt - t < BEAT.approach && t - nt < 0.25 && !beat.hits.has(id)).sort((p, q) => q[3] - p[3]);
  for (const [id, x, y, nt, num] of visible) {
    const k = (nt - t) / BEAT.approach, fade = k > 0.85 ? (1 - k) / 0.15 : 1;
    const late = t > nt + BEAT.windows[2][0];
    ctx.globalAlpha = late ? Math.max(0, 1 - (t - nt) / 0.25) * 0.5 : fade;
    ctx.beginPath(); ctx.arc(X(x), Y(y), R, 0, Math.PI * 2); ctx.fillStyle = COMBO_COLORS[id % 4]; ctx.fill();
    ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(R * 0.9)}px system-ui`; ctx.fillText(String(num), X(x), Y(y) + 2);
    if (k > 0) { ctx.beginPath(); ctx.arc(X(x), Y(y), R * (1 + 2.2 * k), 0, Math.PI * 2); ctx.lineWidth = 3 * s; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  beat.pops = beat.pops.filter(p => now - p.t0 < 700);
  for (const p of beat.pops) {
    const a = (now - p.t0) / 700;
    ctx.globalAlpha = 1 - a; ctx.font = `bold ${Math.round(26 * s)}px system-ui`;
    ctx.fillStyle = { 300: '#7fe0ff', 100: '#8fe39a', 50: '#ffd23f', 0: '#ff6a6e' }[p.pts];
    ctx.fillText(p.pts ? String(p.pts) : '✕', X(p.x), Y(p.y) - a * 30 * s); ctx.globalAlpha = 1;
  }
  // erros que o servidor marcou (nota passou sem clique)
  const mine = b.p.find(p => p[0] === me);
  if (mine && mine[4] === 0 && !beat.hits.has(mine[3])) { beat.hits.set(mine[3], 0); }
  if (beat.cursor) { ctx.beginPath(); ctx.arc(beat.cursor[0], beat.cursor[1], 9, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,210,63,.9)'; ctx.fill(); }
  if (!countdown(ctx, cv, b.tt)) {
    const byId = new Map(S.players.map(p => [p.id, p]));
    const rows = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `${p[1]}${p[2] > 1 ? ` ×${p[2]}` : ''}`, p[0] === me]; });
    scoreboard(ctx, rows, `🎵 Pontos · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Holofotes ----------
export function drawSpot(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, SPOT.w, SPOT.h), { b, s, X, Y } = fr;
  const byId = new Map(S.players.map(p => [p.id, p]));
  const floor = alpha => {
    ctx.globalAlpha = alpha; ctx.fillStyle = '#3a3550'; ctx.fillRect(X(0), Y(0), SPOT.w * s, SPOT.h * s);
    ctx.strokeStyle = '#4d4768'; ctx.lineWidth = 1;
    for (let x = 0; x <= SPOT.w; x += 45) { ctx.beginPath(); ctx.moveTo(X(x), Y(0)); ctx.lineTo(X(x), Y(SPOT.h)); ctx.stroke(); }
    for (let y = 0; y <= SPOT.h; y += 45) { ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(SPOT.w), Y(y)); ctx.stroke(); }
    ctx.globalAlpha = 1;
  };
  const people = alpha => {
    for (const p of b.p) {
      if (!p[3]) continue;
      const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
      ctx.globalAlpha = alpha; dot(ctx, X(x), Y(y), SPOT.r * s, pl.color, p[0] === me, pl.name + (p[0] === me ? ' (você)' : ''), s); ctx.globalAlpha = 1;
      if (p[4] > 0) { ctx.beginPath(); ctx.arc(X(x), Y(y), (SPOT.r + 6) * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p[4] / SPOT.burn)); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#ff4a4a'; ctx.stroke(); }
    }
  };
  // clarão fraquinho: todo mundo aparece, bem apagado
  if (b.fl) { floor(0.22); people(0.45); }
  // contorno da arena, sempre visível de leve
  ctx.strokeStyle = 'rgba(120,110,170,.35)'; ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(0), SPOT.w * s, SPOT.h * s);
  if (b.on) {
    // luz: chão e pessoas só aparecem dentro dela
    ctx.save(); ctx.beginPath();
    for (const [x, y, r] of b.l) { ctx.moveTo(X(x) + r * s, Y(y)); ctx.arc(X(x), Y(y), r * s, 0, Math.PI * 2); }
    ctx.clip(); floor(1); people(1);
    for (const [x, y, r] of b.l) {
      const g = ctx.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * s);
      g.addColorStop(0, 'rgba(255,240,180,.35)'); g.addColorStop(1, 'rgba(255,220,120,.05)');
      ctx.fillStyle = g; ctx.fillRect(X(x) - r * s, Y(y) - r * s, r * 2 * s, r * 2 * s);
    }
    ctx.restore();
  } else if (b.tt >= 0) {
    // ainda aquecendo: só o contorno piscando
    for (const [x, y, r] of b.l) {
      ctx.beginPath(); ctx.arc(X(x), Y(y), r * s, 0, Math.PI * 2);
      ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.strokeStyle = `rgba(255,220,120,${0.25 + 0.2 * Math.sin(now / 90)})`; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (!countdown(ctx, cv, b.tt)) {
    const alive = b.p.filter(p => p[3]).length, mine = b.p.find(p => p[0] === me);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    const msg = !b.on ? `Os holofotes acendem em ${Math.max(0, SPOT.warmup - b.tt).toFixed(0)} s — decore onde você está!`
      : mine && !mine[3] ? `Você foi pego pela luz · ${alive} ainda no escuro`
      : mine && mine[4] > 0 ? '⚠️ VOCÊ ESTÁ NA LUZ! SAIA!' : `${alive} no escuro · próximo clarão em ${(SPOT.flashEvery - (b.tt % SPOT.flashEvery)).toFixed(0)} s`;
    if (mine && mine[4] > 0) ctx.fillStyle = '#ff6a6e';
    ctx.fillText(msg, cv.width / 2, 64);
  }
}

// ---------- minigame Siga a sequência ----------
export function drawSeq(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#14101f'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), cx = cv.width / 2, cy = cv.height * 0.42;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (countdown(ctx, cv, b.tt)) return;
  const mine = b.p.find(p => p[0] === me);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 20px system-ui';
  ctx.fillText(`Fase ${b.lv} · ${b.len} setas`, cx, 70);
  const big = Math.min(160, cv.height * 0.22);
  if (b.ph === 'ver') {
    ctx.fillStyle = '#ccc'; ctx.font = '18px system-ui'; ctx.fillText('Decore!', cx, cy - big * 0.9);
    if (b.cur >= 0 && b.sq) { ctx.font = `${big}px system-ui`; ctx.fillText(SEQ_ICONS[b.sq[b.cur]], cx, cy); }
    for (let i = 0; i < b.len; i++) { ctx.beginPath(); ctx.arc(cx + (i - (b.len - 1) / 2) * 22, cy + big * 0.85, 6, 0, Math.PI * 2); ctx.fillStyle = i <= b.cur ? '#ffd23f' : '#444'; ctx.fill(); }
  } else if (b.ph === 'vez') {
    const done = mine?.[3], out = mine && !mine[2];
    ctx.fillStyle = out ? '#ff6a6e' : done ? '#8fe39a' : '#fff'; ctx.font = `bold ${Math.round(big * 0.35)}px system-ui`;
    ctx.fillText(out ? 'Você saiu' : done ? 'Certo! Esperando os outros…' : 'Sua vez! Repita as setas', cx, cy - big * 0.4);
    if (mine) for (let i = 0; i < b.len; i++) { ctx.beginPath(); ctx.arc(cx + (i - (b.len - 1) / 2) * 26, cy + big * 0.2, 8, 0, Math.PI * 2); ctx.fillStyle = i < mine[1] ? '#8fe39a' : '#444'; ctx.fill(); }
    const w = Math.min(400, cv.width * 0.5);
    ctx.fillStyle = '#333'; ctx.fillRect(cx - w / 2, cy + big * 0.5, w, 10);
    ctx.fillStyle = '#ffb12a'; ctx.fillRect(cx - w / 2, cy + big * 0.5, w * Math.min(1, b.left / (2 + b.len * 0.75)), 10);
  } else { ctx.fillStyle = '#ccc'; ctx.font = '20px system-ui'; ctx.fillText('Próxima fase: mais uma seta…', cx, cy); }
  // quem ainda está no jogo
  const byId = new Map(S.players.map(p => [p.id, p]));
  const rows = b.p.map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', !p[2] ? '✕' : p[3] ? '✓' : b.ph === 'vez' ? `${p[1]}/${b.len}` : '…', p[0] === me]; });
  scoreboard(ctx, rows, '🧠 Na disputa');
}

// ---------- minigame Palco ----------
// usa o mesmo relógio do "Toque no ritmo" (beatOnSnap alimenta os dois)
const lanes = { hits: new Map(), pops: [], press: [0, 0, 0, 0], view: null };
export function stageReset() { lanes.hits.clear(); lanes.pops = []; lanes.press = [0, 0, 0, 0]; }
export function stageLaneAt(px) { const v = lanes.view; if (!v) return -1; const l = Math.floor((px - v.x0) / v.lw); return l >= 0 && l < 4 ? l : -1; }
// apertou a pista: acerta a nota mais próxima dela ou é um aperto à toa (zera o combo)
export function stageTry(lane, now, snaps) {
  const b = snaps.at(-1);
  if (!b || beat.off == null || b.tt < 0) return null;
  lanes.press[lane] = now;
  const t = songT(now);
  const cand = b.n.filter(([id, l, nt]) => l === lane && !lanes.hits.has(id) && Math.abs(t - nt) <= BEAT.windows[2][0] + 0.1).sort((p, q) => Math.abs(t - p[2]) - Math.abs(t - q[2]))[0];
  if (!cand) { lanes.pops.push({ lane, pts: -1, t0: now }); return { t: 'mi', k: 'bad' }; }
  const off = t - cand[2], pts = judge(off);
  lanes.hits.set(cand[0], pts);
  lanes.pops.push({ lane, pts, t0: now });
  return pts ? { t: 'mi', k: 'hit', n: cand[0], off: Math.round(off * 1000) / 1000 } : { t: 'mi', k: 'bad' };
}
export function drawStage(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0d0a16'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), t = songT(now);
  const top = 60 * devicePixelRatio, bottom = cv.height - 110 * devicePixelRatio, H = bottom - top, lw = Math.min(110 * devicePixelRatio, (cv.width - 260) / 4), x0 = cv.width / 2 - lw * 2;
  const hitY = bottom - H * 0.12;
  lanes.view = { x0, lw };
  // pista em perspectiva leve: fundo, divisórias e a linha do palco
  const g = ctx.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, '#1a1330'); g.addColorStop(1, '#2b1d48');
  ctx.fillStyle = g; ctx.fillRect(x0, top, lw * 4, H);
  for (let l = 0; l < 4; l++) {
    const lit = Math.max(0, 1 - (now - lanes.press[l]) / 180);
    if (lit) { ctx.fillStyle = LANE_COLORS[l] + '33'; ctx.fillRect(x0 + l * lw, top, lw, H); }
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + l * lw, top); ctx.lineTo(x0 + l * lw, bottom); ctx.stroke();
  }
  ctx.strokeRect(x0, top, lw * 4, H);
  // marcas do compasso descendo, para dar a sensação de velocidade
  ctx.strokeStyle = 'rgba(255,255,255,.05)';
  for (let k = 0; k < 8; k++) { const y = hitY - (((k * 0.25 - t) % 2 + 2) % 2) / STAGE.fall * (hitY - top); if (y > top) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + lw * 4, y); ctx.stroke(); } }
  ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x0, hitY); ctx.lineTo(x0 + lw * 4, hitY); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let l = 0; l < 4; l++) {
    const cx = x0 + (l + 0.5) * lw, lit = Math.max(0, 1 - (now - lanes.press[l]) / 180);
    ctx.beginPath(); ctx.ellipse(cx, hitY, lw * 0.36, lw * 0.16, 0, 0, Math.PI * 2);
    ctx.fillStyle = lit ? LANE_COLORS[l] : 'rgba(0,0,0,.5)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = LANE_COLORS[l]; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(lw * 0.16)}px system-ui`; ctx.fillText(LANE_KEYS[l], cx, hitY + lw * 0.32);
  }
  // notas: descem da borda de cima até a linha
  for (const [id, l, nt] of b.n) {
    if (lanes.hits.has(id)) continue;
    const k = (nt - t) / STAGE.fall;
    if (k > 1 || t - nt > 0.3) continue;
    const y = hitY - k * (hitY - top), cx = x0 + (l + 0.5) * lw;
    ctx.globalAlpha = t > nt + BEAT.windows[2][0] ? 0.35 : 1;
    ctx.beginPath(); ctx.ellipse(cx, y, lw * 0.34, lw * 0.14, 0, 0, Math.PI * 2);
    ctx.fillStyle = LANE_COLORS[l]; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, y - lw * 0.03, lw * 0.16, lw * 0.05, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  const mine = b.p.find(p => p[0] === me);
  if (mine && mine[4] === 0 && mine[3] > 0 && !lanes.hits.has(mine[3])) {
    lanes.hits.set(mine[3], 0);
    const n = b.n.find(q => q[0] === mine[3]); if (n) lanes.pops.push({ lane: n[1], pts: 0, t0: now });
  }
  lanes.pops = lanes.pops.filter(p => now - p.t0 < 600);
  for (const p of lanes.pops) {
    const a = (now - p.t0) / 600;
    ctx.globalAlpha = 1 - a; ctx.font = `bold ${Math.round(lw * 0.22)}px system-ui`;
    ctx.fillStyle = { 300: '#7fe0ff', 100: '#8fe39a', 50: '#ffd23f', 0: '#ff6a6e', '-1': '#ff6a6e' }[p.pts];
    ctx.fillText(p.pts > 0 ? String(p.pts) : p.pts === 0 ? 'passou' : 'à toa', x0 + (p.lane + 0.5) * lw, hitY - lw * 0.5 - a * 30);
    ctx.globalAlpha = 1;
  }
  if (mine) {
    ctx.font = `bold ${Math.round(lw * 0.24)}px system-ui`; ctx.fillStyle = '#ffd23f';
    ctx.fillText(mine[2] > 2 ? `${mine[2]} seguidas · ×${mine[5]}` : `×${mine[5]}`, x0 + lw * 4 + lw * 0.9, hitY - lw * 0.2);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const byId = new Map(S.players.map(p => [p.id, p]));
    const rows = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `${p[1]} ×${p[5]}`, p[0] === me]; });
    scoreboard(ctx, rows, `🎸 Pontos · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Banquisa ----------
let floeCache = { sd: null, shape: null };
export function drawFloe(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0b2a44'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, FLOE.w, FLOE.h), { b, s, X, Y } = fr;
  if (floeCache.sd !== b.sd) floeCache = { sd: b.sd, shape: floeShape(b.sd) };
  // água com ondinhas
  ctx.fillStyle = '#12406a'; ctx.fillRect(X(0), Y(0), FLOE.w * s, FLOE.h * s);
  ctx.strokeStyle = 'rgba(160,210,255,.18)'; ctx.lineWidth = 2 * s;
  for (let k = 0; k < 14; k++) {
    const y = 20 + k * 40, ph = now / 900 + k;
    ctx.beginPath();
    for (let x = 0; x <= FLOE.w; x += 30) { const yy = y + Math.sin(x / 60 + ph) * 5; x ? ctx.lineTo(X(x), Y(yy)) : ctx.moveTo(X(x), Y(yy)); }
    ctx.stroke();
  }
  const outline = (sc, fill, stroke, lw) => {
    const pts = floeOutline(floeCache.shape, sc);
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw * s; ctx.stroke(); }
  };
  outline(b.sc * 1.04, 'rgba(200,235,255,.25)');       // gelo fino da borda, derretendo
  outline(b.sc, '#dff3ff', '#9fd0ef', 4);
  outline(b.sc * 0.7, 'rgba(180,220,245,.45)');
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const p of b.p) {
    if (!p[3]) continue;
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    if (p[4]) { ctx.beginPath(); ctx.arc(X(x), Y(y), (FLOE.r + 7) * s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill(); }
    dot(ctx, X(x), Y(y), FLOE.r * s * (p[3] === 2 ? 0.7 : 1), pl.color, p[0] === me, pl.name + (p[0] === me && p[3] === 1 ? (p[5] > 0 ? ' · ⏳' : ' · tranco pronto') : ''), s, p[3] === 2);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const alive = b.p.filter(p => p[3] === 1).length, mine = b.p.find(p => p[0] === me);
    ctx.fillStyle = mine && !mine[3] ? '#ff8a8e' : '#fff'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(mine && mine[3] !== 1 ? `Splash! Você caiu na água · ${alive} ainda no gelo` : `${alive} no gelo · o gelo está derretendo`, cv.width / 2, 64);
  }
}

// ---------- minigame Conta-bichos ----------
export function drawCount(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#16260f'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), v = fit(cv, COUNT.w, COUNT.h, 20), { s } = v, X = x => v.ox + x * s, Y = y => v.oy + y * s;
  arenaView = v; bombView = null;
  ctx.fillStyle = '#3f7a32'; ctx.fillRect(X(0), Y(0), COUNT.w * s, COUNT.h * s);
  ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(0), COUNT.w * s, COUNT.h * s); ctx.clip();
  // tufos de capim espalhados (sempre os mesmos)
  ctx.fillStyle = '#4f8f3d';
  for (let k = 0; k < 60; k++) { const x = (k * 137.5) % COUNT.w, y = (k * 71.3 + (k % 7) * 23) % COUNT.h; ctx.beginPath(); ctx.ellipse(X(x), Y(y), 14 * s, 6 * s, (k % 5) * 0.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const dt = (now - b.at) / 1000;
  ctx.font = `${Math.round(40 * s)}px system-ui`;
  for (const [type, x, y, vx] of b.a) {
    const xx = x + vx * Math.min(dt, 0.2), hop = Math.abs(Math.sin((xx + y) / 18)) * 6;
    ctx.save(); ctx.translate(X(xx), Y(y) - hop * s);
    if (vx > 0) ctx.scale(-1, 1); // os emojis olham para a esquerda
    ctx.fillText(type, 0, 0); ctx.restore();
  }
  ctx.restore();
  if (countdown(ctx, cv, b.tt)) return;
  const mine = b.p.find(p => p[0] === me);
  const panel = (txt, y, size, color = '#fff') => { ctx.font = `bold ${size}px system-ui`; ctx.fillStyle = 'rgba(0,0,0,.55)'; const w = ctx.measureText(txt).width + 40; roundRect(ctx, cv.width / 2 - w / 2, y - size * 0.8, w, size * 1.6, 12); ctx.fill(); ctx.fillStyle = color; ctx.fillText(txt, cv.width / 2, y); };
  if (b.ph === 'mostra') { panel(`Rodada ${b.ri} de ${b.nr}: conte ${b.tg}`, cv.height / 2, Math.round(44 * s)); return; }
  if (b.ph === 'passa' || b.ph === 'fecha') {
    panel(`Contando ${b.tg} · você: ${mine ? mine[3] : 0}`, Y(40), Math.round(24 * s), '#ffd23f');
    if (b.ph === 'fecha') panel(`Último ajuste! ${b.left.toFixed(1)} s`, cv.height / 2, Math.round(36 * s));
    return;
  }
  if (b.ph === 'conta') {
    panel(`Eram ${b.ans} ${b.tg}`, Y(110), Math.round(46 * s), '#ffd23f');
    const byId = new Map(S.players.map(p => [p.id, p]));
    const rows = b.p.slice().sort((p, q) => Math.abs(p[2] - b.ans) - Math.abs(q[2] - b.ans));
    ctx.font = `bold ${Math.round(18 * s)}px system-ui`;
    rows.forEach((p, i) => {
      const pl = byId.get(p[0]) || {}, e = Math.abs(p[2] - b.ans), pts = COUNT.pts[e] ?? 0;
      const y = Y(190) + i * 26 * s;
      ctx.fillStyle = p[0] === me ? '#fff' : '#e8e8e8';
      ctx.fillText(`${pl.name || '?'}: ${p[2]} ${pts ? `(+${pts})` : ''}`, cv.width / 2, y);
    });
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  scoreboard(ctx, b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[1], p[0] === me]; }), `🐾 Pontos · rodada ${b.ri}/${b.nr}`);
}

// ---------- minigame Tinta ----------
export function drawPaint(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#1a1620'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, PAINT.w, PAINT.h), { b, s, X, Y } = fr;
  const byId = new Map(S.players.map(p => [p.id, p])), colorOf = new Map(b.p.map(p => [p[3], (byId.get(p[0]) || {}).color || '#888']));
  ctx.fillStyle = '#ece6da'; ctx.fillRect(X(0), Y(0), PAINT.w * s, PAINT.h * s);
  const C = PAINT.cell * s;
  for (let i = 0; i < b.g.length; i++) {
    const ch = b.g[i];
    if (ch === '.') continue;
    const c = i % PAINT.cols, r = (i / PAINT.cols) | 0;
    ctx.fillStyle = colorOf.get(parseInt(ch, 36)) || '#888';
    ctx.fillRect(X(c * PAINT.cell) - 0.5, Y(r * PAINT.cell) - 0.5, C + 1, C + 1);
  }
  ctx.strokeStyle = 'rgba(0,0,0,.06)'; ctx.lineWidth = 1;
  for (let c = 1; c < PAINT.cols; c++) { ctx.beginPath(); ctx.moveTo(X(c * PAINT.cell), Y(0)); ctx.lineTo(X(c * PAINT.cell), Y(PAINT.h)); ctx.stroke(); }
  for (let r = 1; r < PAINT.rows; r++) { ctx.beginPath(); ctx.moveTo(X(0), Y(r * PAINT.cell)); ctx.lineTo(X(PAINT.w), Y(r * PAINT.cell)); ctx.stroke(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(30 * s * (1 + 0.08 * Math.sin(now / 150)))}px system-ui`;
  for (const [, x, y] of b.bk) ctx.fillText('🪣', X(x), Y(y));
  for (const p of b.p) {
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    dot(ctx, X(x), Y(y), PAINT.r * s, pl.color, p[0] === me, pl.name, s);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const total = PAINT.cols * PAINT.rows;
    const rows = b.p.slice().sort((p, q) => q[4] - p[4]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `${Math.round(p[4] / total * 100)}%`, p[0] === me]; });
    scoreboard(ctx, rows, `🎨 Chão pintado · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Cofre ----------
export function drawSafe(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#14161c'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), mine = b.p.find(p => p[0] === me), u = Math.min(cv.width, cv.height) / 560;
  const cx = cv.width / 2, cy = cv.height / 2 - 20 * u, W = 300 * u, H = 260 * u;
  // o cofre: caixa de aço com o mostrador girando um pouco a cada tentativa
  ctx.fillStyle = '#4a5260'; roundRect(ctx, cx - W / 2, cy - H / 2, W, H, 18 * u); ctx.fill();
  ctx.lineWidth = 6 * u; ctx.strokeStyle = '#2b3038'; ctx.stroke();
  ctx.fillStyle = '#5c6575'; roundRect(ctx, cx - W / 2 + 18 * u, cy - H / 2 + 18 * u, W - 36 * u, H - 36 * u, 10 * u); ctx.fill();
  const open = mine && mine[4] === 'abriu' && b.tt - 0 >= 0;
  ctx.beginPath(); ctx.arc(cx, cy - 18 * u, 58 * u, 0, Math.PI * 2); ctx.fillStyle = open ? '#ffd23f' : '#c9ced6'; ctx.fill();
  ctx.lineWidth = 4 * u; ctx.strokeStyle = '#2b3038'; ctx.stroke();
  const ang = ((mine?.[7] || 0) * 0.9) % (Math.PI * 2);
  for (let k = 0; k < 20; k++) { const a = ang + k / 20 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 46 * u, cy - 18 * u + Math.sin(a) * 46 * u); ctx.lineTo(cx + Math.cos(a) * 56 * u, cy - 18 * u + Math.sin(a) * 56 * u); ctx.stroke(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2b3038'; ctx.font = `bold ${Math.round(34 * u)}px system-ui`;
  ctx.fillText(mine?.[3] ?? '?', cx, cy - 18 * u);
  if (countdown(ctx, cv, b.tt)) return;
  if (mine) {
    const msg = { alto: '⬆️ Mais alto!', baixo: '⬇️ Mais baixo!', abriu: '🔓 Abriu! Próximo cofre…' }[mine[4]] || 'Chute um número de 1 a 100';
    ctx.fillStyle = mine[4] === 'abriu' ? '#ffd23f' : '#fff'; ctx.font = `bold ${Math.round(26 * u)}px system-ui`;
    ctx.fillText(msg, cx, cy + 70 * u);
    ctx.fillStyle = '#aab'; ctx.font = `${Math.round(17 * u)}px system-ui`;
    ctx.fillText(`Cofre nº ${mine[1] + 1} · está entre ${mine[5]} e ${mine[6]} · ${mine[2]} tentativa${mine[2] === 1 ? '' : 's'}`, cx, cy + H / 2 + 30 * u);
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  const rows = b.p.slice().sort((p, q) => q[1] - p[1] || (p[6] - p[5]) - (q[6] - q[5])).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `🔓 ${p[1]}`, p[0] === me]; });
  scoreboard(ctx, rows, `🔐 Cofres · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
}

// ---------- minigame Balões ----------
// usa o relógio do "Toque no ritmo" (beatOnSnap) para animar os balões
const bal = { mine: new Set(), last: new Map(), seen: new Set(), pops: [], view: null };
export function balloonReset() { bal.mine.clear(); bal.last.clear(); bal.seen.clear(); bal.pops = []; }
const BAL_COLORS = ['#ff5a5f', '#4fa3ff', '#5bd46a', '#c77dff', '#ff9f43', '#3dd6d0'];
const balObj = q => ({ id: q[0], t0: q[1], x0: q[2], v: q[3], amp: q[4], f: q[5], ph: q[6], type: q[7], c: q[8] });
export function balloonTry(px, py, now, snaps) {
  const b = snaps.at(-1), w = arenaScreenToWorld(px, py);
  if (!b || !w || beat.off == null || b.tt < 0) return null;
  const t = songT(now);
  let best = null, bd = BALLOON.r * 1.2;
  for (const q of b.b) {
    if (bal.mine.has(q[0])) continue;
    const pos = balloonAt(balObj(q), t); if (!pos) continue;
    const d = Math.hypot(w[0] - pos[0], (w[1] - pos[1]) * 0.85);
    if (d < bd) { bd = d; best = [q, pos]; }
  }
  if (!best) return null;
  bal.mine.add(best[0][0]);
  bal.pops.push({ x: best[1][0], y: best[1][1], t0: now, txt: { n: '+1', g: '+3', x: '−2' }[best[0][7]], color: '#fff' });
  return { t: 'mi', k: 'pop', n: best[0][0], at: Math.round(t * 1000) / 1000 };
}
export function drawBalloons(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#0f1a2c'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), v = fit(cv, BALLOON.w, BALLOON.h, 20), { s } = v, X = x => v.ox + x * s, Y = y => v.oy + y * s;
  arenaView = v; bombView = null;
  const g = ctx.createLinearGradient(0, Y(0), 0, Y(BALLOON.h)); g.addColorStop(0, '#6fb7ff'); g.addColorStop(1, '#cfe9ff');
  ctx.fillStyle = g; ctx.fillRect(X(0), Y(0), BALLOON.w * s, BALLOON.h * s);
  ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(0), BALLOON.w * s, BALLOON.h * s); ctx.clip();
  // nuvens de contorno torto
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  for (let k = 0; k < 4; k++) { const cx = ((k * 260 + now / 60) % (BALLOON.w + 200)) - 100, cy = 70 + k * 90; for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.ellipse(X(cx + j * 28), Y(cy + (j % 2) * 8), 34 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill(); } }
  const t = songT(now), byId = new Map(S.players.map(p => [p.id, p])), R = BALLOON.r * s;
  const popped = new Map(b.x.map(([n, who]) => [n, who]));
  for (const [n, who] of popped) {
    if (bal.seen.has(n)) continue;
    bal.seen.add(n);
    const pos = bal.last.get(n);
    if (pos && who !== me) bal.pops.push({ x: pos[0], y: pos[1], t0: now, txt: '💥', color: (byId.get(who) || {}).color || '#fff' });
  }
  for (const q of b.b) {
    if (bal.mine.has(q[0]) || popped.has(q[0])) continue;
    const o = balObj(q), pos = balloonAt(o, t);
    if (!pos) continue;
    bal.last.set(o.id, pos);
    const x = X(pos[0]), y = Y(pos[1]);
    ctx.strokeStyle = 'rgba(60,60,60,.6)'; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.moveTo(x, y + R * 1.15);
    ctx.quadraticCurveTo(x + Math.sin(t * 3 + o.ph) * 8 * s, y + R * 1.8, x, y + R * 2.6); ctx.stroke();
    const color = o.type === 'g' ? '#ffd23f' : o.type === 'x' ? '#24242c' : BAL_COLORS[o.c];
    ctx.beginPath(); ctx.ellipse(x, y, R * 0.92, R * 1.12, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5 * s, y + R * 1.2); ctx.lineTo(x + 5 * s, y + R * 1.2); ctx.lineTo(x, y + R * 1.05); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - R * 0.35, y - R * 0.45, R * 0.18, R * 0.3, -0.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
    if (o.type === 'g') { ctx.lineWidth = 3 * s; ctx.strokeStyle = '#c98a00'; ctx.beginPath(); ctx.ellipse(x, y, R * 0.92, R * 1.12, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (o.type !== 'n') { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold ${Math.round(R * (o.type === 'g' ? 0.75 : 0.9))}px system-ui`; ctx.fillStyle = '#7a4a00'; ctx.fillText(o.type === 'g' ? '+3' : '💀', x, y + 2); }
  }
  ctx.restore();
  bal.pops = bal.pops.filter(p => now - p.t0 < 600);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of bal.pops) {
    const a = (now - p.t0) / 600;
    ctx.globalAlpha = 1 - a; ctx.font = `bold ${Math.round(26 * s)}px system-ui`; ctx.fillStyle = p.color;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(p.txt, X(p.x), Y(p.y) - a * 30 * s); ctx.fillText(p.txt, X(p.x), Y(p.y) - a * 30 * s);
    ctx.globalAlpha = 1;
  }
  if (!countdown(ctx, cv, b.tt)) {
    const rows = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[1], p[0] === me]; });
    scoreboard(ctx, rows, `🎈 Pontos · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
  }
}

// ---------- minigame Rastro ----------
export function drawTrail(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#07070d'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), W = TRAIL.cols * TRAIL.cell, H = TRAIL.rows * TRAIL.cell, v = fit(cv, W, H, 20), { s } = v, X = x => v.ox + x * s, Y = y => v.oy + y * s;
  arenaView = v; bombView = null;
  ctx.fillStyle = '#10111c'; ctx.fillRect(X(0), Y(0), W * s, H * s);
  ctx.strokeStyle = 'rgba(120,140,255,.07)'; ctx.lineWidth = 1;
  for (let c = 0; c <= TRAIL.cols; c += 2) { ctx.beginPath(); ctx.moveTo(X(c * TRAIL.cell), Y(0)); ctx.lineTo(X(c * TRAIL.cell), Y(H)); ctx.stroke(); }
  for (let r = 0; r <= TRAIL.rows; r += 2) { ctx.beginPath(); ctx.moveTo(X(0), Y(r * TRAIL.cell)); ctx.lineTo(X(W), Y(r * TRAIL.cell)); ctx.stroke(); }
  const byId = new Map(S.players.map(p => [p.id, p])), colorOf = new Map(b.p.map(p => [p[3], (byId.get(p[0]) || {}).color || '#888']));
  const aliveN = new Set(b.p.filter(p => p[4]).map(p => p[3])), C = TRAIL.cell * s;
  for (let i = 0; i < b.g.length; i++) {
    const ch = b.g[i]; if (ch === '.') continue;
    const n = parseInt(ch, 36), c = i % TRAIL.cols, r = (i / TRAIL.cols) | 0;
    ctx.globalAlpha = aliveN.has(n) ? 1 : 0.35; ctx.fillStyle = colorOf.get(n) || '#888';
    ctx.fillRect(X(c * TRAIL.cell) + 1, Y(r * TRAIL.cell) + 1, C - 2, C - 2);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#6b74ff'; ctx.lineWidth = 3; ctx.strokeRect(X(0), Y(0), W * s, H * s);
  for (const p of b.p) {
    const pl = byId.get(p[0]) || { name: '?', color: '#888' }, x = X((p[1] + 0.5) * TRAIL.cell), y = Y((p[2] + 0.5) * TRAIL.cell);
    ctx.globalAlpha = p[4] ? 1 : 0.4;
    ctx.beginPath(); ctx.arc(x, y, C * 0.85, 0, Math.PI * 2); ctx.fillStyle = pl.color; ctx.fill();
    ctx.lineWidth = (p[0] === me ? 3 : 1.5) * s; ctx.strokeStyle = p[0] === me ? '#fff' : '#000'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p[4] ? pl.name : '💥', x, y - C * 1.6);
    ctx.globalAlpha = 1;
  }
  if (countdown(ctx, cv, b.tt)) return;
  const mine = b.p.find(p => p[0] === me), alive = b.p.filter(p => p[4]).length;
  ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = b.pz ? '#ffd23f' : mine && !mine[4] ? '#ff8a8e' : '#fff';
  ctx.fillText(b.pz ? (b.h < b.nh ? `Fim da bateria ${b.h}! A próxima já vem…` : 'Fim!') : `Bateria ${b.h} de ${b.nh} · ${alive} riscando${mine && !mine[4] ? ' · você bateu' : ''}`, cv.width / 2, 64);
  const rows = b.p.slice().sort((p, q) => q[6] - p[6]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[6], p[0] === me]; });
  scoreboard(ctx, rows, '🏁 Pontos');
}

// ---------- minigame Conta rápida ----------
export function drawQuiz(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#132024'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), u = Math.min(cv.width, cv.height) / 560, cx = cv.width / 2, cy = cv.height / 2 - 30 * u;
  // lousa
  ctx.fillStyle = '#5a3d22'; roundRect(ctx, cx - 300 * u, cy - 140 * u, 600 * u, 260 * u, 16 * u); ctx.fill();
  ctx.fillStyle = '#1f3b2e'; roundRect(ctx, cx - 284 * u, cy - 124 * u, 568 * u, 228 * u, 10 * u); ctx.fill();
  if (countdown(ctx, cv, b.tt)) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `${Math.round(18 * u)}px system-ui`;
  ctx.fillText(`Conta ${b.qi} de ${b.nq}`, cx, cy - 95 * u);
  ctx.fillStyle = '#f4f1e8'; ctx.font = `bold ${Math.round(64 * u)}px system-ui`;
  ctx.fillText(b.ph === 'resposta' ? `${b.q} = ${b.a}` : `${b.q} = ?`, cx, cy - 15 * u);
  const mine = b.p.find(p => p[0] === me);
  if (b.ph === 'pergunta') {
    const k = Math.max(0, b.left) / 7;
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(cx - 220 * u, cy + 60 * u, 440 * u, 10 * u);
    ctx.fillStyle = k > 0.3 ? '#8fe39a' : '#ff6a6e'; ctx.fillRect(cx - 220 * u, cy + 60 * u, 440 * u * k, 10 * u);
  }
  if (mine) {
    const msg = mine[2] ? '✅ Acertou!' : mine[3] ? `❌ ${mine[4]} não é. Espere um instante…` : b.ph === 'resposta' ? '⌛ Acabou o tempo' : 'Digite a resposta e aperte Enter';
    ctx.fillStyle = mine[2] ? '#8fe39a' : mine[3] ? '#ff8a8e' : '#fff'; ctx.font = `bold ${Math.round(22 * u)}px system-ui`;
    ctx.fillText(msg, cx, cy + 150 * u);
  }
  const byId = new Map(S.players.map(p => [p.id, p]));
  const rows = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `${p[2] ? '✓ ' : ''}${p[1]}`, p[0] === me]; });
  scoreboard(ctx, rows, '🧮 Pontos');
}

// ---------- minigame Dança dos tocos ----------
function stumpPath(ctx, x, y, R, i) {
  const f = stumpShape(i);
  ctx.beginPath();
  for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, rr = R * f(a); k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85); }
  ctx.closePath();
}
export function drawStumps(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#16200f'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, STUMP.w, STUMP.h), { b, s, X, Y } = fr;
  ctx.fillStyle = '#5f8f3a'; ctx.fillRect(X(0), Y(0), STUMP.w * s, STUMP.h * s);
  // manchas de grama e terra de contorno torto (sempre as mesmas)
  for (let k = 0; k < 9; k++) { ctx.fillStyle = k % 3 ? 'rgba(70,110,40,.6)' : 'rgba(120,95,55,.35)'; stumpPath(ctx, X(80 + (k * 211) % 760), Y(60 + (k * 137) % 440), (40 + (k % 4) * 18) * s, k + 50); ctx.fill(); }
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const [id, x, y, owner] of b.s) {
    const R = STUMP.stumpR * s;
    stumpPath(ctx, X(x), Y(y), R * 1.1, id); ctx.fillStyle = '#5a3a1e'; ctx.fill();
    stumpPath(ctx, X(x), Y(y), R * 0.95, id); ctx.fillStyle = '#c99a5b'; ctx.fill();
    ctx.strokeStyle = 'rgba(110,70,30,.6)'; ctx.lineWidth = 1.5 * s;
    for (const k of [0.65, 0.35]) { stumpPath(ctx, X(x), Y(y), R * k, id + 3); ctx.stroke(); }
    if (owner) { stumpPath(ctx, X(x), Y(y), R * 1.25, id); ctx.strokeStyle = (byId.get(owner) || {}).color || '#fff'; ctx.lineWidth = 3 * s; ctx.stroke(); }
  }
  for (const p of b.p) {
    if (!p[3]) continue;
    const [x, y] = p[4] ? [p[1], p[2]] : lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    dot(ctx, X(x), Y(y), STUMP.r * s, pl.color, p[0] === me, pl.name + (p[4] ? ' 🪑' : ''), s);
  }
  if (b.ph === 'musica') {
    ctx.font = `${Math.round(26 * s)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < 6; k++) { const a = now / 700 + k; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(a * 2); ctx.fillText(k % 2 ? '🎵' : '🎶', X(120 + k * 130), Y(40 + Math.sin(a) * 15)); }
    ctx.globalAlpha = 1;
  }
  if (countdown(ctx, cv, b.tt)) return;
  const mine = b.p.find(p => p[0] === me), alive = b.p.filter(p => p[3]).length;
  const msg = mine && !mine[3] ? `Você ficou em pé e saiu · ${alive} na roda` : b.ph === 'musica' ? `🎵 Rodada ${b.rd} · a música está tocando… ${alive} na roda` : b.ph === 'corre' ? `A MÚSICA PAROU! Sente num toco! ${b.left.toFixed(1)} s` : 'Quem ficou em pé saiu!';
  ctx.font = `bold ${b.ph === 'corre' ? 20 : 16}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = b.ph === 'corre' ? '#ffd23f' : mine && !mine[3] ? '#ff8a8e' : '#fff';
  ctx.fillText(msg, cv.width / 2, 64);
}

// ---------- peças comuns dos minigames de clicar numa grade ----------
let gridView = null; // { x0, y0, cw, ch, cols, rows }
export function gridHit(px, py) {
  const v = gridView; if (!v) return -1;
  const c = Math.floor((px - v.x0) / v.cw), r = Math.floor((py - v.y0) / v.ch);
  return c >= 0 && r >= 0 && c < v.cols && r < v.rows ? r * v.cols + c : -1;
}
// carta de cantos tortos (nada de retângulo perfeito)
function card(ctx, x, y, w, h, seed) {
  const j = k => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const r = Math.min(w, h) * 0.18;
  ctx.beginPath();
  ctx.moveTo(x + r, y + j(1) * 3); ctx.lineTo(x + w - r, y + j(2) * 3);
  ctx.quadraticCurveTo(x + w, y, x + w - j(3) * 3, y + r); ctx.lineTo(x + w - j(4) * 3, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h - j(5) * 3); ctx.lineTo(x + r, y + h - j(6) * 3);
  ctx.quadraticCurveTo(x, y + h, x + j(7) * 3, y + h - r); ctx.lineTo(x + j(8) * 3, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y + j(1) * 3); ctx.closePath();
}

// ---------- minigame Caça-pares ----------
export function drawPairs(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#1a2230'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), mine = b.p.find(p => p[0] === me), byId = new Map(S.players.map(p => [p.id, p]));
  const top = 70 * devicePixelRatio, bottom = cv.height - 100 * devicePixelRatio, H = bottom - top;
  const ch = Math.min(H / PAIRS.rows, (cv.width - 460) / PAIRS.cols / 0.8), cw = ch * 0.8;
  const x0 = cv.width / 2 - cw * PAIRS.cols / 2, y0 = top + (H - ch * PAIRS.rows) / 2;
  gridView = { x0, y0, cw, ch, cols: PAIRS.cols, rows: PAIRS.rows };
  const shown = new Map([...(mine?.[3] || []), ...(mine?.[4] || [])]), done = new Set((mine?.[3] || []).map(c => c[0]));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < PAIRS.cols * PAIRS.rows; i++) {
    const c = i % PAIRS.cols, r = (i / PAIRS.cols) | 0, x = x0 + c * cw + 5, y = y0 + r * ch + 5, w = cw - 10, h = ch - 10;
    card(ctx, x + 3, y + 5, w, h, i); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    card(ctx, x, y, w, h, i);
    if (shown.has(i)) {
      ctx.fillStyle = done.has(i) ? '#d9f2d2' : '#fff7e0'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = done.has(i) ? '#6ddb6d' : '#ffd23f'; ctx.stroke();
      ctx.globalAlpha = done.has(i) ? 0.6 : 1; ctx.fillStyle = '#fff'; ctx.font = `${Math.round(h * 0.5)}px system-ui`; ctx.fillText(b.ic[shown.get(i)], x + w / 2, y + h / 2 + 2); ctx.globalAlpha = 1;
    } else {
      const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#5a4bb5'); g.addColorStop(1, '#3b2f7a');
      ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#8f80ff'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.font = `bold ${Math.round(h * 0.35)}px system-ui`; ctx.fillText('?', x + w / 2, y + h / 2 + 2);
    }
  }
  if (countdown(ctx, cv, b.tt)) return;
  if (mine?.[2]) { ctx.fillStyle = '#8fe39a'; ctx.font = 'bold 20px system-ui'; ctx.fillText(`Achou todos em ${mine[2]} s!`, cv.width / 2, 40 * devicePixelRatio + 10); }
  const rows = b.p.slice().sort((p, q) => (q[2] ? 1e5 - q[2] : 0) + q[1] - ((p[2] ? 1e5 - p[2] : 0) + p[1])).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[2] ? `✓ ${p[2]}s` : `${p[1]}/10`, p[0] === me]; });
  scoreboard(ctx, rows, `🃏 Pares · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
}

// ---------- minigame Troncos rolando ----------
export function drawLogs(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#16200f'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const fr = arenaFrame(cv, snaps, now, LOGS.w, LOGS.h), { b, s, X, Y } = fr;
  ctx.fillStyle = '#6f9a43'; ctx.fillRect(X(0), Y(0), LOGS.w * s, LOGS.h * s);
  for (let k = 0; k < 9; k++) { ctx.fillStyle = k % 2 ? 'rgba(90,130,55,.7)' : 'rgba(150,120,70,.3)'; ctx.beginPath(); ctx.ellipse(X((k * 211) % 860 + 20), Y((k * 137) % 520 + 20), (50 + (k % 3) * 20) * s, (28 + (k % 4) * 8) * s, k, 0, Math.PI * 2); ctx.fill(); }
  const dt = Math.min(0.2, (now - b.at) / 1000), R = LOGS.logR * s;
  ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(0), LOGS.w * s, LOGS.h * s); ctx.clip();
  for (const [id, vert, a, bb, pos, v] of b.l) {
    const p = pos + v * dt, roll = p / 8;
    const x1 = vert ? X(a) : X(p), y1 = vert ? Y(p) : Y(a), x2 = vert ? X(bb) : X(p), y2 = vert ? Y(p) : Y(bb);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = R * 2; ctx.beginPath(); ctx.moveTo(x1 + 4 * s, y1 + 6 * s); ctx.lineTo(x2 + 4 * s, y2 + 6 * s); ctx.stroke();
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = R * 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // casca: riscos que giram com o rolar
    ctx.strokeStyle = '#5a3416'; ctx.lineWidth = 2 * s;
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    for (let k = 1; k < len / (18 * s); k++) {
      const off = Math.sin(roll + k * 1.7) * R * 0.8, cx = x1 + ux * k * 18 * s, cy = y1 + uy * k * 18 * s;
      ctx.beginPath(); ctx.moveTo(cx - uy * off - ux * 6 * s, cy + ux * off - uy * 6 * s); ctx.lineTo(cx - uy * off + ux * 6 * s, cy + ux * off + uy * 6 * s); ctx.stroke();
    }
    for (const [ex, ey] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.95, R * 0.95, 0, 0, Math.PI * 2); ctx.fillStyle = '#c99a5b'; ctx.fill(); ctx.strokeStyle = '#8a5a2a'; ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.5, R * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.restore();
  const byId = new Map(S.players.map(p => [p.id, p]));
  for (const p of b.p) {
    const [x, y] = lerpPos(fr, p), pl = byId.get(p[0]) || { name: '?', color: '#888' };
    dot(ctx, X(x), Y(y), LOGS.r * s, pl.color, p[0] === me, p[3] ? pl.name : '💫 ' + pl.name, s, !p[3]);
  }
  if (!countdown(ctx, cv, b.tt)) {
    const alive = b.p.filter(p => p[3]).length, mine = b.p.find(p => p[0] === me);
    ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = mine && !mine[3] ? '#ff8a8e' : '#fff';
    ctx.fillText(mine && !mine[3] ? `O tronco te pegou · ${alive} ainda de pé` : `${alive} de pé · ${b.tt.toFixed(0)} s`, cv.width / 2, 64);
  }
}

// ---------- minigame Infla e para ----------
function balloonShape(ctx, x, y, R, color) {
  ctx.beginPath(); ctx.moveTo(x, y + R * 1.15);
  ctx.bezierCurveTo(x - R * 1.35, y + R * 0.6, x - R * 1.1, y - R * 1.2, x, y - R * 1.1);
  ctx.bezierCurveTo(x + R * 1.1, y - R * 1.2, x + R * 1.35, y + R * 0.6, x, y + R * 1.15);
  ctx.fillStyle = color; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x - R * 0.35, y - R * 0.45, R * 0.16, R * 0.3, -0.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
}
export function drawPump(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#1b1530'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), byId = new Map(S.players.map(p => [p.id, p])), mine = b.p.find(p => p[0] === me);
  const u = Math.min(cv.width, cv.height) / 560, cx = cv.width / 2, cy = cv.height * 0.42;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (mine) {
    const pl = byId.get(me) || {}, size = mine[3], R = (22 + size * 1.5) * u, wob = mine[2] === 'enche' ? Math.sin(now / 90) * 2 * u : 0;
    if (mine[2] === 'estourou') { ctx.font = `${Math.round(110 * u)}px system-ui`; ctx.fillStyle = '#fff'; ctx.fillText('💥', cx, cy); }
    else {
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy + R * 1.15); ctx.quadraticCurveTo(cx + 12 * u, cy + R * 1.15 + 50 * u, cx, cy + R * 1.15 + 90 * u); ctx.stroke();
      balloonShape(ctx, cx, cy + wob, R, pl.color || '#ff5a5a');
    }
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(24 * u)}px system-ui`;
    const st = { enche: `Tamanho ${size}`, parou: `Guardou ${size}!`, estourou: 'Estourou! Esta rodada vale 0' }[mine[2]];
    ctx.fillText(st, cx, cv.height * 0.12 + 20);
  }
  // os outros: só o que fizeram (o tamanho aparece no fim da rodada)
  const others = b.p.filter(p => p[0] !== me), w = Math.min(110 * u, (cv.width - 260) / Math.max(1, others.length));
  others.forEach((p, i) => {
    const pl = byId.get(p[0]) || {}, x = cx - (others.length - 1) * w / 2 + i * w, y = cv.height - 150 * u;
    if (p[2] === 'estourou') { ctx.font = `${Math.round(30 * u)}px system-ui`; ctx.fillStyle = '#fff'; ctx.fillText('💥', x, y); }
    else balloonShape(ctx, x, y, (p[2] === 'parou' ? 14 : 11 + Math.sin(now / 120 + i) * 1.5) * u, pl.color || '#888');
    ctx.fillStyle = '#ddd'; ctx.font = `${Math.round(12 * u)}px system-ui`;
    ctx.fillText(`${pl.name || '?'}${p[4] != null ? ` · ${p[4]}` : p[2] === 'parou' ? ' · parou' : ''}`, x, y + 30 * u);
  });
  if (countdown(ctx, cv, b.tt)) return;
  ctx.fillStyle = '#ffd23f'; ctx.font = `bold ${Math.round(18 * u)}px system-ui`;
  ctx.fillText(b.ph === 'mostra' ? `O limite era ${b.lim}` : `Rodada ${b.ri} de ${b.nr} · ${b.left.toFixed(1)} s`, cx, cv.height * 0.12 - 8);
  const rows = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[1], p[0] === me]; });
  scoreboard(ctx, rows, '🎈 Total');
}

// ---------- minigame Labirinto ----------
let mazeCache = { sd: null, walls: null };
const mazeXY = cell => [((cell % MAZE.cols) + 0.5) * MAZE.cell, (((cell / MAZE.cols) | 0) + 0.5) * MAZE.cell];
export const mazeCellXY = mazeXY;
// a largada fica no canto de cima à esquerda, onde mora o placar: em tela larga o labirinto abre espaço para ele
function mazeFit(cv, W, H) {
  const left = cv.width > 760 ? 214 : 20, top = 50, bottom = 90;
  const s = Math.min((cv.width - left - 20) / W, (cv.height - top - bottom) / H);
  return { s, ox: left + (cv.width - left - 20 - W * s) / 2, oy: top + (cv.height - top - bottom - H * s) / 2 };
}
export function drawMaze(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#132016'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), a = snaps.length > 1 ? snaps.at(-2) : b;
  if (mazeCache.sd !== b.sd) mazeCache = { sd: b.sd, walls: makeMaze(b.sd) };
  const W = MAZE.cols * MAZE.cell, H = MAZE.rows * MAZE.cell, v = mazeFit(cv, W, H), { s } = v, X = x => v.ox + x * s, Y = y => v.oy + y * s;
  arenaView = v; bombView = null;
  ctx.fillStyle = '#c9b48a'; ctx.fillRect(X(0), Y(0), W * s, H * s);
  // cerca viva: linhas grossas de pontas redondas, com folhinhas
  ctx.lineCap = 'round'; ctx.strokeStyle = '#2f6b2a'; ctx.lineWidth = 10 * s;
  const C = MAZE.cell, walls = mazeCache.walls;
  ctx.beginPath();
  for (let i = 0; i < walls.length; i++) {
    const x = (i % MAZE.cols) * C, y = ((i / MAZE.cols) | 0) * C, w = walls[i];
    if (w & 1) { ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x + C), Y(y)); }
    if (w & 8) { ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x), Y(y + C)); }
    if ((w & 2) && i % MAZE.cols === MAZE.cols - 1) { ctx.moveTo(X(x + C), Y(y)); ctx.lineTo(X(x + C), Y(y + C)); }
    if ((w & 4) && ((i / MAZE.cols) | 0) === MAZE.rows - 1) { ctx.moveTo(X(x), Y(y + C)); ctx.lineTo(X(x + C), Y(y + C)); }
  }
  ctx.stroke();
  ctx.strokeStyle = '#4f9a3f'; ctx.lineWidth = 5 * s; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(30 * s)}px system-ui`; ctx.fillStyle = '#fff';
  const [ex, ey] = mazeXY(MAZE.cols * MAZE.rows - 1); ctx.fillText('🏁', X(ex), Y(ey));
  const byId = new Map(S.players.map(p => [p.id, p])), prev = new Map(a.p.map(p => [p[0], p[1]])), f = Math.min(1, (now - b.at) / 130);
  for (const p of b.p.slice().sort(q => (q[0] === me ? 1 : -1))) {
    const pl = byId.get(p[0]) || { name: '?', color: '#888' }, [x1, y1] = mazeXY(prev.get(p[0]) ?? p[1]), [x2, y2] = mazeXY(p[1]);
    const near = Math.abs(x1 - x2) + Math.abs(y1 - y2) <= C;
    const x = near ? x1 + (x2 - x1) * f : x2, y = near ? y1 + (y2 - y1) * f : y2;
    ctx.globalAlpha = p[0] === me ? 1 : 0.55;
    dot(ctx, X(x), Y(y), 13 * s, pl.color, p[0] === me, p[0] === me ? pl.name : '', s);
    ctx.globalAlpha = 1;
  }
  if (countdown(ctx, cv, b.tt)) return;
  const rows = b.p.slice().sort((p, q) => (q[2] ? 1e5 - q[2] : -q[3]) - (p[2] ? 1e5 - p[2] : -p[3])).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', p[2] ? `🏁 ${p[2]}s` : `faltam ${p[3]}`, p[0] === me]; });
  scoreboard(ctx, rows, `🌿 Labirinto · ${Math.max(0, b.end - b.tt).toFixed(0)} s`);
}

// ---------- minigame Ache o intruso ----------
export function drawOdd(ctx, cv, S, me, snaps, now) {
  ctx.fillStyle = '#20182e'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!snaps.length) return;
  const b = snaps.at(-1), [cols, rows, base, odd, at] = b.g, mine = b.p.find(p => p[0] === me), byId = new Map(S.players.map(p => [p.id, p]));
  const top = 80 * devicePixelRatio, bottom = cv.height - 100 * devicePixelRatio, H = bottom - top;
  const cs = Math.min(H / rows, (cv.width - 420) / cols), x0 = cv.width / 2 - cs * cols / 2, y0 = top + (H - cs * rows) / 2;
  gridView = { x0, y0, cw: cs, ch: cs, cols, rows };
  if (countdown(ctx, cv, b.tt)) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < cols * rows; i++) {
    const c = i % cols, r = (i / cols) | 0, x = x0 + c * cs, y = y0 + r * cs;
    card(ctx, x + 4, y + 4, cs - 8, cs - 8, i + b.qi * 31); ctx.fillStyle = b.ph === 'mostra' && i === at ? '#ffd23f' : 'rgba(255,255,255,.07)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `${Math.round(cs * 0.6)}px system-ui`;
    ctx.fillText(i === at ? odd : base, x + cs / 2, y + cs / 2 + 2);
  }
  const msg = mine?.[2] ? '✅ Achou!' : mine?.[3] ? '❌ Esse é igual! Espere…' : b.ph === 'mostra' ? '⌛ Era esse' : `Ache o diferente · ${b.left.toFixed(1)} s`;
  ctx.fillStyle = mine?.[2] ? '#8fe39a' : mine?.[3] ? '#ff8a8e' : '#fff'; ctx.font = 'bold 18px system-ui';
  ctx.fillText(`Rodada ${b.qi} de ${b.nq} · ${msg}`, cv.width / 2, 40 * devicePixelRatio + 16);
  const rws = b.p.slice().sort((p, q) => q[1] - p[1]).map(p => { const pl = byId.get(p[0]) || {}; return [pl.name || '?', pl.color || '#888', `${p[2] ? '✓ ' : ''}${p[1]}`, p[0] === me]; });
  scoreboard(ctx, rws, '🔎 Pontos');
}
