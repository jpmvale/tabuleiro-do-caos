// Desenho em canvas 2D: o tabuleiro e o minigame Corredor. Nada de rede aqui.
import { SPACES, SPACE, BOARD_W, BOARD_H, NEXT, SPACE_COUNT, FORK, pathTo } from '/shared/board.js';
import { STARS } from '/shared/constants.js';
import { RUN } from '/shared/corredor.js';
import { BOMB } from '/shared/bomba.js';
import { KART, TRACK } from '/shared/kart.js';

const ICON = { item: '🎁', sorte: '?', inicio: '★' };

// encaixa o espaço virtual do tabuleiro no canvas
function fit(cv, w, h, pad = 30) {
  const top = 50, bottom = 90;
  const s = Math.min((cv.width - pad * 2) / w, (cv.height - top - bottom) / h);
  return { s, ox: (cv.width - w * s) / 2, oy: top + (cv.height - top - bottom - h * s) / 2 };
}

// posição desenhada de cada peça (anda suave até a casa do servidor)
const tokens = new Map();
export function tokenXY(id) { return tokens.get(id); }

export function drawBoard(ctx, cv, S, me, now, dt, fx) {
  const { s, ox, oy } = fit(cv, BOARD_W, BOARD_H);
  const X = x => ox + x * s, Y = y => oy + y * s;
  ctx.fillStyle = '#120f1c'; ctx.fillRect(0, 0, cv.width, cv.height);
  const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, 50, cv.width / 2, cv.height / 2, Math.max(cv.width, cv.height) * 0.7);
  g.addColorStop(0, '#2d2150'); g.addColorStop(1, '#120f1c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);

  // trilha
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3b2f5c'; ctx.lineWidth = 26 * s;
  ctx.beginPath(); SPACES.slice(0, SPACE_COUNT).forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); ctx.closePath(); ctx.stroke();
  // atalho: trilha mais estreita e avermelhada
  ctx.strokeStyle = '#4a2440'; ctx.lineWidth = 18 * s;
  ctx.beginPath(); ctx.moveTo(X(SPACES[FORK].x), Y(SPACES[FORK].y));
  for (let i = SPACE_COUNT; ; i = NEXT[i][0]) { ctx.lineTo(X(SPACES[i].x), Y(SPACES[i].y)); if (i < SPACE_COUNT) break; }
  ctx.stroke();
  ctx.fillStyle = '#ff9a9a'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`; ctx.textAlign = 'left';
  ctx.fillText('⚡ Atalho do caos', X(SPACES[SPACE_COUNT].x) + 22 * s, Y(SPACES[SPACE_COUNT].y));

  // luz dourada: de quem está jogando (ou de mim) até o baú
  const focus = S.players.find(p => p.id === (S.turn?.pid || me)) || S.players[0];
  if (focus && S.chest != null && S.phase !== 'espera') {
    const route = [focus.pos, ...pathTo(focus.pos, S.chest)];
    const pulse = 0.55 + 0.35 * Math.sin(now / 250);
    ctx.save();
    ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18;
    ctx.strokeStyle = `rgba(255,210,63,${pulse})`; ctx.lineWidth = 8 * s;
    ctx.beginPath(); route.forEach((i, k) => (k ? ctx.lineTo(X(SPACES[i].x), Y(SPACES[i].y)) : ctx.moveTo(X(SPACES[i].x), Y(SPACES[i].y)))); ctx.stroke();
    ctx.restore();
  }

  // casas
  const r = 16 * s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of SPACES) {
    ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2);
    ctx.fillStyle = SPACE[p.type].color; ctx.fill();
    ctx.lineWidth = 2.5 * s; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
    if (ICON[p.type]) { ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(14 * s)}px system-ui`; ctx.fillText(ICON[p.type], X(p.x), Y(p.y) + 1); }
  }

  // baú
  if (S.chest != null) {
    const c = SPACES[S.chest], cx = X(c.x), cy = Y(c.y) - 30 * s, bob = Math.sin(now / 300) * 3 * s;
    ctx.save(); ctx.shadowColor = '#ffcc33'; ctx.shadowBlur = 25;
    ctx.fillStyle = '#9a5a16'; ctx.fillRect(cx - 17 * s, cy - 8 * s + bob, 34 * s, 20 * s);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(cx - 17 * s, cy - 15 * s + bob, 34 * s, 9 * s);
    ctx.fillStyle = '#5a3208'; ctx.fillRect(cx - 3 * s, cy - 8 * s + bob, 6 * s, 8 * s);
    ctx.restore();
    ctx.fillStyle = '#ffd23f'; ctx.font = `bold ${Math.round(12 * s)}px system-ui`;
    ctx.fillText(`${STARS.chestCost} ⭐`, cx, cy - 24 * s + bob);
  }

  // peças: várias na mesma casa ficam em roda
  const bySpace = new Map();
  for (const p of S.players) { if (!bySpace.has(p.pos)) bySpace.set(p.pos, []); bySpace.get(p.pos).push(p); }
  const k = 1 - Math.exp(-dt * 12);
  for (const [pos, list] of bySpace) list.forEach((p, i) => {
    const sp = SPACES[pos], n = list.length;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, rr = n > 1 ? 14 * s : 0;
    const tx = sp.x + (rr / s) * Math.cos(a), ty = sp.y + (rr / s) * Math.sin(a);
    const t = tokens.get(p.id) || { x: tx, y: ty };
    t.x += (tx - t.x) * k; t.y += (ty - t.y) * k;
    tokens.set(p.id, t);
  });
  for (const p of S.players) {
    const t = tokens.get(p.id), active = S.turn?.pid === p.id;
    const tr = (active ? 13 : 10) * s, hop = active && S.turn.step === 'andando' ? Math.abs(Math.sin(now / 90)) * 6 * s : 0;
    ctx.beginPath(); ctx.arc(X(t.x), Y(t.y) - hop, tr, 0, Math.PI * 2);
    ctx.fillStyle = p.color; ctx.fill();
    ctx.lineWidth = (active ? 3 : 2) * s; ctx.strokeStyle = active ? '#fff' : '#000'; ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = `bold ${Math.round(tr * 1.1)}px system-ui`;
    ctx.fillText(p.name[0]?.toUpperCase() || '?', X(t.x), Y(t.y) - hop + 1);
    if (p.id === me) { ctx.fillStyle = '#fff'; ctx.font = `${Math.round(10 * s)}px system-ui`; ctx.fillText('você', X(t.x), Y(t.y) - hop - tr - 7 * s); }
  }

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
  bombView = { s, ox, oy };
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
