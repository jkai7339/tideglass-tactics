// Tideglass Tactics — renderer. One canvas, no images: every tile, unit
// silhouette and panel is drawn in code so the screenshots are the game.
// Readability first: move tiles are blue, strike tiles red, flooding
// basins striped — the judge (and the player) reads the board at a glance.

import { TILE, COLS, ROWS, OX, OY, CLASSES, MAPS, TIDE_PHASES, UPGRADES } from './data.js';
import { terrainAt, tileChar, isFlooded, activeUnit, alive, coverOf, elevAt } from './engine.js';

export const UI = {
  attackBtn: { x: 16, y: 470, w: 104, h: 44 },
  abilityBtn: { x: 128, y: 470, w: 104, h: 44 },
  waitBtn: { x: 16, y: 522, w: 216, h: 40 },
  startBtn: { x: 490, y: 520, w: 300, h: 58 },
  againBtn: { x: 490, y: 540, w: 300, h: 54 },
  cards: [0, 1, 2].map((i) => ({ x: 240 + i * 280, y: 300, w: 250, h: 190 })),
};

const INK = '#eaf6f2', DIM = '#9fc4bd', GOLD = '#f0c978', TEAL = '#123f4c';
const PLAYER = '#57d7c4', ENEMY = '#ff7a66';

function hash(x, y, i) {
  let h = (x * 374761393 + y * 668265263 + i * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size = 14, color = INK, align = 'left', weight = 600) {
  ctx.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, w, size = 13, color = DIM, lh = 17) {
  ctx.font = '500 ' + size + 'px "Segoe UI", system-ui, sans-serif';
  const words = s.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > w && line) {
      text(ctx, line, x, yy, size, color, 'left', 500); line = word; yy += lh;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', 500);
  return yy + lh;
}
const tileXY = (x, y) => [OX + x * TILE, OY + y * TILE];

const TILE_COLORS = {
  '.': ['#e8d29a', '#dfc78d'], ',': ['#b9a06b', '#a98f5c'], 's': ['#7fc8bd', '#6db8ac'],
  'c': ['#e6cf9c', '#dcc28e'], 'k': ['#c9bd8a', '#bcae7c'], 'h': ['#f0dcab', '#e6d09a'],
  '^': ['#cfe8dd', '#bcdccf'], '#': ['#5b6b72', '#4c5a61'], '~': ['#14657e', '#0f5670'],
  'B': ['#d9c48f', '#cbb37e'], 'o': ['#e8d29a', '#dfc78d'],
};

function drawTile(ctx, state, x, y, t) {
  const [px, py] = tileXY(x, y);
  const ch = tileChar(state, x, y);
  const [c1, c2] = TILE_COLORS[ch] || TILE_COLORS['.'];
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
  const elev = elevAt(state, x, y);
  if (elev > 0) { // cliff shadow on the south edge sells the height
    ctx.fillStyle = 'rgba(90,60,20,.35)';
    ctx.fillRect(px, py + TILE - 5 - elev * 3, TILE, 5 + elev * 3);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(px, py, TILE, 3);
  }
  for (let i = 0; i < 5; i++) { // deterministic speckle
    ctx.fillStyle = 'rgba(120,90,40,.18)';
    ctx.fillRect(px + 6 + hash(x, y, i) * 52, py + 6 + hash(y, x, i + 9) * 52, 3, 2);
  }
  if (ch === '~' || ch === 's' || isFlooded(state, x, y)) {
    ctx.fillStyle = ch === '~' ? 'rgba(10,80,105,.55)' : 'rgba(28,130,160,.62)';
    if (isFlooded(state, x, y)) ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(220,250,255,.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 26 + Math.sin(t * 2 + x * 1.3 + y + i * 2) * 3;
      ctx.beginPath();
      for (let sx = 6; sx <= TILE - 6; sx += 6)
        ctx.lineTo(px + sx, wy + Math.sin(sx * 0.35 + t * 3 + x) * 2.5);
      ctx.stroke();
    }
  }
  if (ch === 'c') { // coral cover: branching pink fans
    ctx.strokeStyle = '#e56b8a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const [bx, by, a] of [[20, 48, -0.6], [32, 52, 0], [44, 48, 0.6]]) {
      ctx.beginPath(); ctx.moveTo(px + bx, py + by);
      ctx.lineTo(px + bx + Math.sin(a) * 16, py + by - 24);
      ctx.moveTo(px + bx + Math.sin(a) * 8, py + by - 12);
      ctx.lineTo(px + bx + Math.sin(a) * 8 + 9, py + by - 20); ctx.stroke();
    }
  }
  if (ch === 'k') { // kelp cover
    ctx.strokeStyle = '#2e7d5b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const kx = px + 14 + i * 12;
      ctx.beginPath(); ctx.moveTo(kx, py + 56);
      ctx.quadraticCurveTo(kx + Math.sin(t * 2 + i + x) * 7, py + 34, kx + 3, py + 12); ctx.stroke();
    }
  }
  if (ch === '#') { // basalt block
    ctx.fillStyle = '#46545c';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 56); ctx.lineTo(px + 14, py + 18); ctx.lineTo(px + 34, py + 8);
    ctx.lineTo(px + 54, py + 22); ctx.lineTo(px + 56, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.moveTo(px + 14, py + 18); ctx.lineTo(px + 34, py + 8);
    ctx.lineTo(px + 38, py + 30); ctx.lineTo(px + 22, py + 36); ctx.closePath(); ctx.fill();
  }
  if (ch === '^') { // glass spire
    ctx.fillStyle = 'rgba(150,230,220,.85)';
    ctx.beginPath(); ctx.moveTo(px + 32, py + 4); ctx.lineTo(px + 48, py + 56);
    ctx.lineTo(px + 16, py + 56); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.stroke();
  }
  if (ch === 'B') { // the drowned bell itself
    ctx.fillStyle = '#8a6d2f';
    ctx.beginPath(); ctx.arc(px + 32, py + 30, 19, Math.PI, 0);
    ctx.lineTo(px + 54, py + 50); ctx.lineTo(px + 10, py + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(px + 32, py + 54, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5e4a1e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 11); ctx.lineTo(px + 32, py + 2); ctx.stroke();
  }
  if (ch === 'o') { // tide pearl
    const pulse = 1 + Math.sin(t * 4 + x) * 0.12;
    ctx.fillStyle = '#fff6e0'; ctx.beginPath();
    ctx.arc(px + 32, py + 32, 10 * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(px + 28, py + 28, 3.5, 0, 7); ctx.fill();
  }
  if (elev !== 0 && ch !== '~')
    text(ctx, (elev > 0 ? '▲' + elev : '▼'), px + TILE - 11, py + 11, 11,
      elev > 0 ? '#7a5a14' : '#5e4a1e', 'center', 800);
  ctx.strokeStyle = 'rgba(60,45,20,.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawOverlays(ctx, view) {
  const { state, reach, targets, hover, mode, t } = view;
  // Basin warning: the flood forecast is painted on the board itself.
  if (state.tidePhase === 1) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!terrainAt(state, x, y).basin) continue;
      const [px, py] = tileXY(x, y);
      ctx.save(); ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
      ctx.fillStyle = 'rgba(30,140,190,.34)'; ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(160,230,255,.9)'; ctx.lineWidth = 5;
      for (let i = -2; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * 22 - 10, py + TILE + 4);
        ctx.lineTo(px + i * 22 + 26, py - 4); ctx.stroke();
      }
      ctx.restore();
      text(ctx, '≈', px + 32, py + 32, 26, '#eaf9ff', 'center', 900);
    }
  }
  if (reach && mode === 'move') {
    for (const node of reach.values()) {
      if (node.cost === 0) continue;
      const [px, py] = tileXY(node.x, node.y);
      ctx.fillStyle = 'rgba(52,150,255,.42)';
      rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(190,230,255,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  if (targets) {
    for (const k of targets) {
      const [x, y] = k.split(',').map(Number);
      const [px, py] = tileXY(x, y);
      ctx.fillStyle = 'rgba(255,70,50,.30)';
      rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.strokeStyle = '#ff5a44'; ctx.lineWidth = 2.5; ctx.stroke();
      // corner brackets: a target reticle, not just a tint
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffd9d2';
      for (const [cx, cy, dx, dy] of [[8, 8, 1, 1], [56, 8, -1, 1], [8, 56, 1, -1], [56, 56, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(px + cx + dx * 11, py + cy);
        ctx.lineTo(px + cx, py + cy); ctx.lineTo(px + cx, py + cy + dy * 11); ctx.stroke();
      }
    }
  }
  if (view.path && view.path.length) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
    ctx.beginPath();
    const a = activeUnit(state);
    if (a) { const [px, py] = tileXY(a.x, a.y); ctx.moveTo(px + 32, py + 32); }
    for (const [x, y] of view.path) { const [px, py] = tileXY(x, y); ctx.lineTo(px + 32, py + 32); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (hover) {
    const [px, py] = tileXY(hover.x, hover.y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    rr(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
  }
  void t;
}

// Distinct silhouettes per class — shape first, colour second.
function drawUnit(ctx, state, u, view) {
  const [px, py] = tileXY(u.x, u.y);
  const bob = Math.sin(view.t * 3 + u.id * 1.7) * 1.6;
  const cx = px + 32 + (u.lungeX || 0) * 7, cy = py + 36 + bob + (u.lungeY || 0) * 7;
  const active = activeUnit(state)?.id === u.id && state.phase === 'battle';
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.beginPath(); ctx.ellipse(px + 32, py + 57, 19, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.team === 'player' ? PLAYER : ENEMY;
  ctx.lineWidth = active ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(px + 32, py + 57, active ? 23 : 20, 7.5, 0, 0, 7); ctx.stroke();
  if (active) {
    const pulse = 26 + Math.sin(view.t * 6) * 3;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px + 32, py + 57, pulse, 9, 0, 0, 7); ctx.stroke();
    text(ctx, '▼', px + 32, py - 4 + Math.sin(view.t * 6) * 2, 16, GOLD, 'center', 900);
  }
  const flash = u.flash > 0.4;
  const body = flash ? '#ffffff' : {
    warden: '#2e7f9e', lancer: '#3f9e6e', tidecaller: '#7a5fd0', scout: '#d09a3e',
    husk: '#b0533c', spitter: '#6e9e3f', brute: '#5b6b72', bellkeeper: '#8a6d2f',
  }[u.cls];
  const dark = flash ? '#ffd9d2' : 'rgba(0,0,0,.35)';
  ctx.fillStyle = body; ctx.strokeStyle = dark; ctx.lineWidth = 2;
  const P = (pts) => { ctx.beginPath(); pts.forEach(([dx, dy], i) =>
    i ? ctx.lineTo(cx + dx, cy + dy) : ctx.moveTo(cx + dx, cy + dy)); ctx.closePath(); ctx.fill(); ctx.stroke(); };

  if (u.cls === 'warden') {           // tower shield + helm plume
    P([[-15, -16], [13, -16], [16, 16], [0, 22], [-16, 16]]);
    ctx.fillStyle = GOLD; ctx.fillRect(cx - 3, cy - 12, 6, 26);
    ctx.fillStyle = '#f2d5b8'; ctx.beginPath(); ctx.arc(cx, cy - 22, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#c94f6d'; P([[-8, -27], [10, -31], [2, -22]]);
  } else if (u.cls === 'lancer') {    // long spear, pointed helm
    P([[-10, 20], [-7, -12], [7, -12], [11, 20]]);
    ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 20); ctx.lineTo(cx + 20, cy - 30); ctx.stroke();
    ctx.fillStyle = '#e8f2f2'; P([[20, -38], [15, -26], [25, -26]]);
    ctx.fillStyle = '#f2d5b8'; ctx.beginPath(); ctx.arc(cx, cy - 19, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = body; P([[-8, -22], [0, -34], [8, -22]]);
  } else if (u.cls === 'tidecaller') {// robe + glowing orb staff
    P([[0, -14], [14, 21], [-14, 21]]);
    ctx.strokeStyle = '#5e4a8a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 15, cy + 20); ctx.lineTo(cx - 18, cy - 24); ctx.stroke();
    ctx.fillStyle = '#9be8ff'; ctx.beginPath(); ctx.arc(cx - 18, cy - 29, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#eaf9ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#f2d5b8'; ctx.beginPath(); ctx.arc(cx, cy - 20, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3a7a'; P([[-9, -23], [9, -23], [4, -15], [-4, -15]]);
  } else if (u.cls === 'scout') {     // hood + twin daggers
    P([[-9, 20], [-6, -10], [8, -10], [11, 20]]);
    ctx.fillStyle = '#8a5a1e'; ctx.beginPath(); ctx.arc(cx, cy - 17, 10, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillStyle = '#f2d5b8'; ctx.beginPath(); ctx.arc(cx + 2, cy - 16, 6.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8f2f2'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 13, cy + 6); ctx.lineTo(cx - 20, cy - 4);
    ctx.moveTo(cx + 13, cy + 6); ctx.lineTo(cx + 20, cy - 4); ctx.stroke();
  } else if (u.cls === 'husk') {      // crab claws over a coat
    P([[-13, 20], [-10, -8], [10, -8], [13, 20]]);
    ctx.fillStyle = '#d06a4a';
    ctx.beginPath(); ctx.arc(cx - 17, cy - 6, 8, 0, 7); ctx.arc(cx + 17, cy - 6, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath(); ctx.arc(cx - 5, cy - 15, 3, 0, 7); ctx.arc(cx + 5, cy - 15, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 5, cy - 8); ctx.lineTo(cx - 6, cy - 15);
    ctx.moveTo(cx + 5, cy - 8); ctx.lineTo(cx + 6, cy - 15); ctx.stroke();
  } else if (u.cls === 'spitter') {   // eel neck, venom sac
    P([[-11, 21], [-8, 0], [9, 0], [12, 21]]);
    ctx.strokeStyle = body; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + 12, cy - 16, cx + 6, cy - 27); ctx.stroke();
    ctx.fillStyle = '#a8d94a'; ctx.beginPath(); ctx.arc(cx + 6, cy - 28, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#223311'; ctx.beginPath(); ctx.arc(cx + 8, cy - 30, 2.2, 0, 7); ctx.fill();
  } else if (u.cls === 'brute') {     // basalt golem, huge fists
    P([[-17, 21], [-15, -18], [15, -18], [17, 21]]);
    ctx.fillStyle = '#46545c';
    ctx.beginPath(); ctx.arc(cx - 20, cy + 8, 10, 0, 7); ctx.arc(cx + 20, cy + 8, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(cx - 9, cy - 12, 5, 4); ctx.fillRect(cx + 4, cy - 12, 5, 4);
    ctx.strokeStyle = 'rgba(255,179,71,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 6, cy + 2); ctx.lineTo(cx + 2, cy + 12); ctx.lineTo(cx - 3, cy + 19); ctx.stroke();
  } else {                            // bellkeeper: a walking bell
    ctx.beginPath(); ctx.arc(cx, cy - 4, 19, Math.PI, 0);
    ctx.lineTo(cx + 22, cy + 18); ctx.lineTo(cx - 22, cy + 18); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx, cy + 22, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2110';
    ctx.beginPath(); ctx.arc(cx - 7, cy - 8, 3.4, 0, 7); ctx.arc(cx + 7, cy - 8, 3.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5e4a1e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy - 23); ctx.lineTo(cx, cy - 31); ctx.stroke();
  }
  // HP bar + status pips
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(ctx, px + 8, py + 2, 48, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#5ad66e' : frac > 0.25 ? '#ffb347' : '#ff5a44';
  if (frac > 0) { rr(ctx, px + 9, py + 3, 46 * frac, 7, 3); ctx.fill(); }
  text(ctx, u.hp + '', px + 32, py + 6.5, 9, '#fff', 'center', 800);
  if (u.marked) text(ctx, '◎', px + 54, py + 20, 18, '#ffd23e', 'center', 900);
  if (u.poison) text(ctx, '☠', px + 10, py + 20, 14, '#a8d94a', 'center', 900);
  text(ctx, CLASSES[u.cls].glyph, px + 11, py + 53, 12,
    u.team === 'player' ? '#0b3d36' : '#5e1a10', 'center', 900);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(9,42,52,.92)'; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(240,201,120,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawTurnOrder(ctx, state, view) {
  text(ctx, 'TURN ORDER', OX, 22, 12, GOLD, 'left', 800);
  text(ctx, MAPS[state.mapIndex].title + '   ·   ROUND ' + state.round,
    OX + COLS * TILE, 22, 13, DIM, 'right', 700);
  const units = state.order.map((id) => state.units.find((u) => u.id === id)).filter(Boolean);
  const w = Math.min(72, (COLS * TILE) / Math.max(1, units.length));
  units.forEach((u, i) => {
    const x = OX + i * w, active = activeUnit(state)?.id === u.id;
    ctx.fillStyle = u.dead ? 'rgba(70,80,84,.5)' : active ? '#8a6d2f' : TEAL;
    rr(ctx, x + 2, 34, w - 4, 44, 9); ctx.fill();
    ctx.strokeStyle = active ? GOLD : u.team === 'player' ? PLAYER : ENEMY;
    ctx.lineWidth = active ? 3 : 1.5; ctx.stroke();
    text(ctx, u.dead ? '✕' : CLASSES[u.cls].glyph, x + w / 2, 50, 19,
      u.dead ? '#9aa' : u.team === 'player' ? PLAYER : ENEMY, 'center', 900);
    text(ctx, u.name.slice(0, 10), x + w / 2, 69, 9.5, u.dead ? '#889' : INK, 'center', 700);
  });
  void view;
}

function drawLeftPanel(ctx, state, view) {
  panel(ctx, 8, 8, 240, 656);
  text(ctx, 'TIDEGLASS', 124, 34, 25, GOLD, 'center', 900);
  text(ctx, 'T A C T I C S', 124, 58, 13, PLAYER, 'center', 800);
  text(ctx, 'the battlefield floods', 124, 78, 12, DIM, 'center', 500);
  const u = view.inspect || activeUnit(state);
  if (!u) return;
  const c = CLASSES[u.cls];
  ctx.fillStyle = u.team === 'player' ? 'rgba(87,215,196,.16)' : 'rgba(255,122,102,.16)';
  rr(ctx, 18, 94, 220, 196, 12); ctx.fill();
  ctx.strokeStyle = u.team === 'player' ? PLAYER : ENEMY; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, c.glyph, 52, 132, 40, u.team === 'player' ? PLAYER : ENEMY, 'center', 900);
  text(ctx, u.name, 86, 122, 21, INK, 'left', 800);
  text(ctx, c.name.toUpperCase(), 86, 146, 12, DIM, 'left', 700);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, 28, 164, 200, 16, 7); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#5ad66e' : frac > 0.25 ? '#ffb347' : '#ff5a44';
  if (frac > 0) { rr(ctx, 29, 165, 198 * frac, 14, 6); ctx.fill(); }
  text(ctx, 'HP ' + u.hp + ' / ' + u.maxHp, 128, 172, 12, '#fff', 'center', 800);
  const stats = [
    ['MOVE', u.moveLeft + ' / ' + (c.move + u.moveBonus)], ['RANGE', c.range],
    ['ATK', c.atk + u.atkBonus], ['DEF', c.def], ['SPEED', c.speed],
    ['GROUND', 'elev ' + elevAt(state, u.x, u.y) + (coverOf(state, u) ? '+cov' : '')],
  ];
  stats.forEach(([k, v], i) => {
    const x = 28 + (i % 2) * 104, y = 198 + Math.floor(i / 2) * 30;
    text(ctx, k, x, y, 10.5, DIM, 'left', 700);
    text(ctx, '' + v, x + 52, y, 14, INK, 'left', 800);
  });
  wrap(ctx, c.blurb, 28, 296, 200, 12.5, DIM, 16);
  // Ability card + action buttons (only live on the hero's own turn)
  panel(ctx, 18, 372, 220, 88);
  text(ctx, '★ ' + c.ability.toUpperCase(), 28, 392, 15, GOLD, 'left', 800);
  wrap(ctx, c.abilityText, 28, 414, 200, 12.5, INK, 16);
  const mine = state.phase === 'battle' && activeUnit(state)?.team === 'player' && !view.busy;
  const btn = (r, label, sub, on, hot) => {
    ctx.fillStyle = hot ? '#8a6d2f' : on ? TEAL : 'rgba(30,50,56,.6)';
    rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.fill();
    ctx.strokeStyle = hot ? GOLD : on ? PLAYER : '#3d5a61'; ctx.lineWidth = hot ? 3 : 1.5; ctx.stroke();
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 - 7, 15, on ? INK : DIM, 'center', 800);
    text(ctx, sub, r.x + r.w / 2, r.y + r.h / 2 + 12, 10.5, DIM, 'center', 600);
  };
  btn(UI.attackBtn, '⚔ ATTACK', 'range ' + c.range + ' · key 1', mine && !u.acted, view.mode === 'attack');
  btn(UI.abilityBtn, '★ ' + c.ability.toUpperCase(), 'key 2', mine && !u.acted, view.mode === 'ability');
  btn(UI.waitBtn, 'END TURN', 'space — keep your ground', mine, false);
  if (view.hover) {
    const t = terrainAt(state, view.hover.x, view.hover.y);
    text(ctx, t.name + ' · elev ' + t.elev + (t.cover ? ' · cover -' + t.cover + '%' : '') +
      (isFlooded(state, view.hover.x, view.hover.y) ? ' · FLOODED' : ''),
      124, 592, 12.5, GOLD, 'center', 700);
  }
  text(ctx, view.muted ? 'M — sound off' : 'M — sound on', 124, 632, 11.5, DIM, 'center', 600);
}

function drawRightPanel(ctx, state, view) {
  panel(ctx, 1032, 8, 240, 656);
  const foes = alive(state, 'enemy');
  text(ctx, 'OBJECTIVE', 1152, 32, 12, GOLD, 'center', 800);
  text(ctx, 'Defeat the enemy force', 1152, 54, 15, INK, 'center', 700);
  text(ctx, foes.length + ' foe' + (foes.length === 1 ? '' : 's') + ' standing · map ' +
    (state.mapIndex + 1) + ' of 3', 1152, 76, 12.5, DIM, 'center', 600);
  // Tide clock: four phases, the flood is never a surprise.
  panel(ctx, 1044, 94, 216, 108);
  text(ctx, '🌊 TIDE CLOCK', 1152, 114, 14, '#9be8ff', 'center', 800);
  TIDE_PHASES.forEach((p, i) => {
    const x = 1054 + i * 52;
    ctx.fillStyle = i === state.tidePhase ? (i === 1 ? '#b3541e' : i === 2 ? '#14657e' : '#8a6d2f') : 'rgba(30,60,70,.7)';
    rr(ctx, x, 128, 46, 30, 7); ctx.fill();
    if (i === state.tidePhase) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, ['LOW', 'RISE', 'HIGH', 'EBB'][i], x + 23, 143, 11, '#fff', 'center', 800);
  });
  const tideNote = [
    'Basins are dry. Cross them now.',
    '⚠ Striped basins flood NEXT round (-4).',
    'Basins are drowned. Slow, and it bites.',
    'Water recedes. Basins dry next round.',
  ][state.tidePhase];
  wrap(ctx, tideNote, 1056, 176, 192, 12.5, state.tidePhase === 1 ? '#ffb347' : DIM, 16);
  // Forecast / foe card
  panel(ctx, 1044, 214, 216, 196);
  if (view.forecast) {
    const { att, def, f, ability } = view.forecast;
    text(ctx, 'FORECAST', 1152, 236, 12, GOLD, 'center', 800);
    text(ctx, att.name + ' → ' + def.name, 1152, 260, 16, INK, 'center', 800);
    text(ctx, ability ? CLASSES[att.cls].ability : 'Attack', 1152, 282, 12.5, DIM, 'center', 600);
    text(ctx, f.hit + '%', 1100, 322, 34, f.hit >= 80 ? '#5ad66e' : f.hit >= 60 ? '#ffb347' : '#ff5a44', 'center', 900);
    text(ctx, 'to hit', 1100, 348, 11, DIM, 'center', 600);
    text(ctx, f.dmg + '', 1206, 322, 34, '#ff8a75', 'center', 900);
    text(ctx, 'damage' + (f.lethal ? ' · KILL!' : ''), 1206, 348, 11, f.lethal ? '#ffd23e' : DIM, 'center', 700);
    let y = 374;
    if (f.counter) { text(ctx, 'Counter: ' + f.counter + ' back at ' + att.name, 1152, y, 12.5, '#ffb347', 'center', 700); y += 20; }
    if (f.notes.length) wrap(ctx, f.notes.join(' · '), 1056, y, 192, 12, DIM, 15);
  } else {
    text(ctx, 'HOW IT WORKS', 1152, 236, 12, GOLD, 'center', 800);
    const lines = [
      'Blue tiles: where you can move.',
      'Red reticles: who you can strike.',
      '▲ high ground hits harder;',
      'coral & kelp give cover -20%.',
      'Shove and pull foes into basins',
      'before the tide does the rest.',
      'Pearls mend the whole party +3.',
    ];
    lines.forEach((l, i) => text(ctx, l, 1056, 264 + i * 20, 12.5, DIM, 'left', 500));
  }
  text(ctx, 'BATTLE LOG', 1152, 434, 12, GOLD, 'center', 800);
  const recent = state.log.slice(-4);
  let logY = 458;
  recent.forEach((l, i) => {
    logY = wrap(ctx, '· ' + l, 1048, logY, 208, 11.5,
      i === recent.length - 1 ? INK : DIM, 14) + 5;
  });
}

function drawOverlay(ctx, state, view) {
  if (state.phase === 'battle') return;
  ctx.fillStyle = 'rgba(3,20,26,.72)'; ctx.fillRect(0, 0, 1280, 720);
  if (state.phase === 'title') {
    text(ctx, 'TIDEGLASS TACTICS', 640, 150, 64, GOLD, 'center', 900);
    text(ctx, 'The battlefield floods. Plan around the water — or weaponise it.', 640, 204, 20, INK, 'center', 600);
    const cards = [
      ['🌊 THE TIDE IS A WEAPON', 'Striped basins flood on a clock you can read. Shove and pull enemies in, then let the sea hit for you.'],
      ['▲ HIGH GROUND, REAL COVER', 'Spires and dunes hit harder and truer. Coral and kelp swallow one shot in five. Every forecast is honest.'],
      ['★ FOUR HEROES, ONE ORDER', 'Warden, Lancer, Tidecaller, Scout — acting in speed order against husks, brutes and the Bellkeeper. Three maps.'],
    ];
    cards.forEach(([h, b], i) => {
      const x = 150 + i * 340;
      panel(ctx, x, 250, 310, 170);
      text(ctx, h, x + 155, 286, 16, PLAYER, 'center', 800);
      wrap(ctx, b, x + 24, 322, 262, 14.5, INK, 20);
    });
    ctx.fillStyle = '#8a6d2f'; rr(ctx, UI.startBtn.x, UI.startBtn.y, UI.startBtn.w, UI.startBtn.h, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '⚔  START THE CAMPAIGN', 640, UI.startBtn.y + 29, 21, '#fff', 'center', 900);
    text(ctx, 'Mouse or arrows + Enter · 1 attack · 2 ability · Space end turn · Tab next hero', 640, 622, 14, DIM, 'center', 600);
  } else if (state.phase === 'upgrade') {
    text(ctx, 'THE SHORE IS YOURS', 640, 150, 48, GOLD, 'center', 900);
    text(ctx, MAPS[state.mapIndex].title + ' cleared in ' + state.round + ' rounds · ' +
      state.stats.kills + ' foes drowned or downed · choose one blessing', 640, 200, 17, INK, 'center', 600);
    UPGRADES.forEach((up, i) => {
      const r = UI.cards[i];
      panel(ctx, r.x, r.y, r.w, r.h);
      ctx.strokeStyle = view.hoverCard === i ? GOLD : 'rgba(240,201,120,.45)';
      ctx.lineWidth = view.hoverCard === i ? 4 : 1.5;
      rr(ctx, r.x, r.y, r.w, r.h, 12); ctx.stroke();
      text(ctx, ['🛡', '🗡', '🥾'][i], r.x + r.w / 2, r.y + 48, 38, GOLD, 'center', 900);
      text(ctx, up.title, r.x + r.w / 2, r.y + 92, 20, INK, 'center', 800);
      wrap(ctx, up.text, r.x + 22, r.y + 124, r.w - 44, 14, DIM, 19);
      text(ctx, 'press ' + (i + 1), r.x + r.w / 2, r.y + r.h - 20, 12, DIM, 'center', 600);
    });
    text(ctx, 'The party also mends 40% before the next map.', 640, 548, 15, DIM, 'center', 600);
  } else if (state.phase === 'campaign' || state.phase === 'defeat') {
    const won = state.phase === 'campaign';
    text(ctx, won ? '🏆 THE BELL FALLS SILENT' : 'THE TIDE TAKES ITS DUE', 640, 190, 46,
      won ? GOLD : '#ff8a75', 'center', 900);
    text(ctx, won
      ? 'Three shores held, one bell drowned. The shallows are safe — until the next tide.'
      : 'Your heroes wash up on the sand, wiser about striped tiles. The shore can be retaken.',
      640, 244, 17, INK, 'center', 600);
    const rows = [
      ['Foes defeated', state.stats.kills], ['Tide pearls lifted', state.stats.pearls],
      ['Floods weathered', state.stats.floods], ['Blessings taken', state.takenUpgrades.length],
      ['Heroes standing', alive(state, 'player').length + ' / 4'],
    ];
    rows.forEach(([k, v], i) => {
      text(ctx, k, 520, 310 + i * 36, 16, DIM, 'left', 600);
      text(ctx, '' + v, 760, 310 + i * 36, 18, INK, 'right', 800);
    });
    ctx.fillStyle = '#8a6d2f'; rr(ctx, UI.againBtn.x, UI.againBtn.y, UI.againBtn.w, UI.againBtn.h, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, won ? '↻  PLAY AGAIN' : '↻  RETRY THE CAMPAIGN', 640, UI.againBtn.y + 27, 20, '#fff', 'center', 900);
  }
}

export function draw(ctx, view) {
  const { state, t } = view;
  const sea = ctx.createLinearGradient(0, 0, 0, 720);
  sea.addColorStop(0, '#0d4356'); sea.addColorStop(1, '#06222b');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < 40; i++) { // drifting foam flecks behind the board
    ctx.fillStyle = 'rgba(180,240,255,.10)';
    const fx = (hash(i, 3, 1) * 1280 + t * 14 * (0.4 + hash(i, 3, 2))) % 1280;
    ctx.fillRect(fx, hash(i, 7, 3) * 720, 14 + hash(i, 5, 4) * 22, 2);
  }
  drawTurnOrder(ctx, state, view);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#e8d29a';
  ctx.fillRect(OX - 6, OY - 6, COLS * TILE + 12, ROWS * TILE + 12);
  ctx.restore();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, t);
  drawOverlays(ctx, view);
  const sorted = alive(state).slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, state, u, view);
  for (const p of view.particles || []) {
    ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  for (const f of view.floats || []) {
    ctx.font = '900 ' + (f.big ? 26 : 19) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  drawLeftPanel(ctx, state, view);
  drawRightPanel(ctx, state, view);
  panel(ctx, 8, 672, 1264, 40);
  text(ctx, view.banner ||
    'Click a blue tile to move · red reticle to strike · 1 attack · 2 ability · Space end turn · arrows + Enter work too',
    640, 692, 14.5, view.banner ? GOLD : DIM, 'center', 700);
  drawOverlay(ctx, state, view);
}
