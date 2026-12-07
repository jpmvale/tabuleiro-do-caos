// Peças comuns dos minigames de arena vista de cima (andar, bater na parede, empurrar).
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// guarda a direção desejada (-1..1 em cada eixo, normalizada)
export function setDir(p, x, y) {
  const ix = clamp(+x || 0, -1, 1), iy = clamp(+y || 0, -1, 1), l = Math.hypot(ix, iy);
  p.ix = l > 1 ? ix / l : ix; p.iy = l > 1 ? iy / l : iy;
}

// anda na direção desejada, preso na arena e contornando pilares redondos [x, y, raio]
export function walk(p, dt, speed, w, h, r, pillars = []) {
  p.x = clamp(p.x + p.ix * speed * dt, r, w - r);
  p.y = clamp(p.y + p.iy * speed * dt, r, h - r);
  for (const [cx, cy, cr] of pillars) {
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy), min = cr + r;
    if (d < min && d > 0.001) { p.x = cx + (dx / d) * min; p.y = cy + (dy / d) * min; }
  }
}

// separa quem se encostou; onTouch(a, b) é chamado para cada par que se tocou
export function separate(list, r, w, h, onTouch) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    if (d >= r * 2) continue;
    const push = (r * 2 - d) / 2, nx = dx / d, ny = dy / d;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    onTouch?.(a, b, nx, ny);
  }
  for (const p of list) { p.x = clamp(p.x, r, w - r); p.y = clamp(p.y, r, h - r); }
}

// todos começam numa roda em volta do centro
export function ring(ids, w, h, rx, ry, make) {
  const m = new Map();
  ids.forEach((id, i) => { const a = (i / ids.length) * Math.PI * 2; m.set(id, { id, x: w / 2 + Math.cos(a) * rx, y: h / 2 + Math.sin(a) * ry, ix: 0, iy: 0, ...make() }); });
  return m;
}

// classificação por pontuação (maior na frente); empate divide a colocação
export function rankBy(players, score) {
  const list = [...players.values()].map(p => ({ id: p.id, score: score(p) }));
  list.sort((a, b) => b.score - a.score);
  let place = 0, last = null;
  return list.map((e, i) => { if (e.score !== last) { place = i + 1; last = e.score; } return { id: e.id, place }; });
}

export const unit = (x, y) => { const l = Math.hypot(x, y); return l > 0.001 ? [x / l, y / l] : [0, 0]; };
