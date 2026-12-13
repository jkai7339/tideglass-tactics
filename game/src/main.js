// Tideglass Tactics — game shell: input, turn flow, enemy sequencing,
// floating combat text. Rules live in engine.js, drawing in render.js.

import { TILE, COLS, ROWS, OX, OY, CLASSES, UPGRADES } from './data.js';
import {
  newCampaign, startMap, activeUnit, reachable, forecast, doMove, doAttack,
  doToll, endTurn, applyUpgrade, unitAt, dist, hasLineOfSight, abilityRange,
  terrainAt, key,
} from './engine.js';
import { planEnemyTurn } from './ai.js';
import { draw, UI } from './render.js';
import { applyShot } from './shots.js';
import { sfx, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let state = newCampaign(Number(params.get('seed')) || 20261214);
startMap(state, 0);
state.phase = 'title';

const view = {
  state, t: 0, hover: null, inspect: null, mode: 'move',
  reach: null, targets: null, path: null, forecast: null,
  floats: [], particles: [], banner: '', busy: false,
  muted: false, hoverCard: -1,
};
let lastActiveId = null;
let enemyTimer = null;

if (shotName) applyShot(state, view, shotName);

function refreshRanges() {
  const u = activeUnit(state);
  view.reach = null; view.targets = null; view.path = null;
  if (state.phase !== 'battle' || !u || u.team !== 'player' || view.busy) return;
  if (view.mode === 'move') view.reach = reachable(state, u);
  else {
    const range = view.mode === 'ability' ? abilityRange(u) : CLASSES[u.cls].range;
    view.targets = new Set(state.units
      .filter((e) => !e.dead && e.team === 'enemy' && dist(u, e) <= range &&
        (range === 1 || hasLineOfSight(state, u, e)))
      .map((e) => key(e.x, e.y)));
  }
  if (view.hover && view.reach) {
    const node = view.reach.get(key(view.hover.x, view.hover.y));
    if (node && node.cost) view.path = node.path;
  }
}

function updateForecast() {
  view.forecast = null;
  const u = activeUnit(state);
  if (!u || !view.hover || state.phase !== 'battle') return;
  const target = unitAt(state, view.hover.x, view.hover.y);
  if (!target) return;
  view.inspect = target;
  if (u.team === 'player' && target.team === 'enemy' && !u.acted) {
    const ability = view.mode === 'ability';
    const range = ability ? abilityRange(u) : CLASSES[u.cls].range;
    if (dist(u, target) <= range && (range === 1 || hasLineOfSight(state, u, target)))
      view.forecast = { att: u, def: target, f: forecast(state, u, target, ability), ability };
  }
}

function spawnFloat(unit, text, color = '#fff', big = false) {
  view.floats.push({
    x: OX + unit.x * TILE + 32, y: OY + unit.y * TILE - 6,
    text, color, big, life: 1.4,
  });
}
function burst(unit, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 90;
    view.particles.push({
      x: OX + unit.x * TILE + 32, y: OY + unit.y * TILE + 32,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      r: 2 + Math.random() * 3.5, color, life: 0.9,
    });
  }
}

function playEvents(events) {
  for (const e of events || []) {
    if (e.type === 'damage') {
      spawnFloat(e.unit, '-' + e.amount, e.unit.team === 'player' ? '#ff8a75' : '#ffd23e', e.amount >= 8);
      burst(e.unit, e.why === 'flood' ? '#57c8e8' : '#ff7a66', 10);
      sfx.hit();
    } else if (e.type === 'miss') {
      spawnFloat(e.unit, 'MISS', '#cfe8dd');
      if (e.why) view.banner = 'Missed — ' + e.why + '. Cover and height are real.';
      sfx.miss();
    } else if (e.type === 'text') {
      spawnFloat(e.unit, e.text, '#9be8ff', true);
      if (e.text.includes('PEARL')) sfx.pearl();
      if (e.text === 'MARKED') sfx.mark();
    } else if (e.type === 'death') {
      spawnFloat(e.unit, 'DOWN', '#fff', true);
      burst(e.unit, '#eaf6f2', 22); sfx.death();
    } else if (e.type === 'flood') {
      view.banner = '🌊 HIGH TIDE — the basins drown!';
      sfx.flood();
    } else if (e.type === 'toll') { view.banner = '🔔 The bell tolls!'; sfx.bell(); }
    else if (e.type === 'move') sfx.move();
    else if (e.type === 'victory') { sfx.win(); view.banner = ''; }
    else if (e.type === 'defeat') sfx.lose();
  }
  refreshRanges(); updateForecast();
}

function afterPlayerAction() {
  const u = activeUnit(state);
  refreshRanges(); updateForecast();
  if (state.phase !== 'battle') return;
  if (u && u.team === 'player' && u.acted && u.moveLeft <= 0) {
    view.busy = true;
    setTimeout(() => { view.busy = false; advanceTurn(); }, 550);
  } else if (u && u.team === 'player' && !u.acted) {
    // After moving, offer the strike if anyone is in reach.
    const range = CLASSES[u.cls].range;
    const anyTarget = state.units.some((e) => !e.dead && e.team === 'enemy' &&
      dist(u, e) <= range && (range === 1 || hasLineOfSight(state, u, e)));
    if (anyTarget && view.mode === 'move') { view.mode = 'attack'; refreshRanges(); }
  }
}

function advanceTurn() {
  view.mode = 'move'; view.banner = '';
  playEvents(endTurn(state));
  onTurnStart();
}

function onTurnStart() {
  const u = activeUnit(state);
  view.inspect = u;
  refreshRanges(); updateForecast();
  if (state.phase !== 'battle' || !u || shotName) return;
  if (u.id === lastActiveId) return;
  lastActiveId = u.id;
  if (u.team === 'player') {
    view.banner = u.name + ' the ' + CLASSES[u.cls].name + ' — move ' +
      (CLASSES[u.cls].move + u.moveBonus) + ', range ' + CLASSES[u.cls].range +
      (state.tidePhase === 1 ? ' · ⚠ basins flood next round!' : '');
    sfx.turn();
  } else {
    view.banner = u.name + ' moves…';
    view.busy = true;
    enemyTimer = setTimeout(() => runEnemy(u), 620);
  }
}

function runEnemy(unit) {
  if (state.phase !== 'battle' || unit.dead) { view.busy = false; advanceTurn(); return; }
  const plan = planEnemyTurn(state, unit);
  let i = 0;
  const step = () => {
    if (state.phase !== 'battle') { view.busy = false; refreshRanges(); return; }
    if (i >= plan.length) {
      view.busy = false;
      setTimeout(advanceTurn, 420);
      return;
    }
    const action = plan[i++];
    if (action.kind === 'move') playEvents(doMove(state, unit, action.to) || []);
    else if (action.kind === 'attack') playEvents(doAttack(state, unit, action.target, action.ability));
    else if (action.kind === 'toll') playEvents(doToll(state, unit));
    enemyTimer = setTimeout(step, 640);
  };
  step();
}

function playerStrike(target, ability) {
  const u = activeUnit(state);
  if (!u || u.acted) return;
  playEvents(doAttack(state, u, target, ability));
  view.mode = 'move';
  afterPlayerAction();
}

function boardTile(mx, my) {
  const x = Math.floor((mx - OX) / TILE), y = Math.floor((my - OY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}
const inRect = (mx, my, r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

function handleClick(mx, my) {
  if (shotName) return;
  if (state.phase === 'title') {
    if (inRect(mx, my, UI.startBtn)) {
      state = newCampaign(Number(params.get('seed')) || 20261214);
      view.state = state; startMap(state, 0);
      lastActiveId = null; view.mode = 'move'; sfx.win(); onTurnStart();
    }
    return;
  }
  if (state.phase === 'upgrade') {
    const i = UI.cards.findIndex((r) => inRect(mx, my, r));
    if (i >= 0) { applyUpgrade(state, UPGRADES[i]); lastActiveId = null; view.mode = 'move'; sfx.pearl(); onTurnStart(); }
    return;
  }
  if (state.phase === 'campaign' || state.phase === 'defeat') {
    if (inRect(mx, my, UI.againBtn)) {
      state = newCampaign((Math.random() * 1e9) | 0);
      view.state = state; startMap(state, 0); state.phase = 'title';
      lastActiveId = null;
    }
    return;
  }
  const u = activeUnit(state);
  if (!u || u.team !== 'player' || view.busy) return;
  if (inRect(mx, my, UI.attackBtn) && !u.acted) { view.mode = 'attack'; sfx.select(); refreshRanges(); updateForecast(); return; }
  if (inRect(mx, my, UI.abilityBtn) && !u.acted) { view.mode = 'ability'; sfx.select(); refreshRanges(); updateForecast(); return; }
  if (inRect(mx, my, UI.waitBtn)) { advanceTurn(); return; }
  const tile = boardTile(mx, my);
  if (!tile) return;
  const target = unitAt(state, tile.x, tile.y);
  if (target && target.team === 'enemy' && !u.acted) {
    const ability = view.mode === 'ability';
    const range = ability ? abilityRange(u) : CLASSES[u.cls].range;
    if (dist(u, target) <= range && (range === 1 || hasLineOfSight(state, u, target))) {
      playerStrike(target, ability); return;
    }
    view.inspect = target; view.banner = target.name + ' is out of range — move closer (blue tiles).';
    return;
  }
  if (target && target.team === 'player') { view.inspect = target; return; }
  if (view.mode !== 'move') { view.mode = 'move'; refreshRanges(); }
  const events = doMove(state, u, tile);
  if (events) { playEvents(events); afterPlayerAction(); }
  else view.banner = terrainAt(state, tile.x, tile.y).solid
    ? 'Solid rock and deep water block the way.' : 'Too far — blue tiles are this turn’s reach.';
}

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return [(ev.clientX - r.left) * (1280 / r.width), (ev.clientY - r.top) * (720 / r.height)];
}
canvas.addEventListener('pointermove', (ev) => {
  const [mx, my] = canvasPos(ev);
  view.hover = boardTile(mx, my);
  view.hoverCard = state.phase === 'upgrade' ? UI.cards.findIndex((r) => inRect(mx, my, r)) : -1;
  refreshRanges(); updateForecast();
});
canvas.addEventListener('pointerdown', (ev) => {
  const [mx, my] = canvasPos(ev);
  handleClick(mx, my);
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { view.muted = toggleMute(); return; }
  if (state.phase === 'title' && (k === 'enter' || k === ' ')) {
    handleClick(UI.startBtn.x + 5, UI.startBtn.y + 5); return;
  }
  if (state.phase === 'upgrade' && ['1', '2', '3'].includes(k)) {
    applyUpgrade(state, UPGRADES[Number(k) - 1]);
    lastActiveId = null; view.mode = 'move'; onTurnStart(); return;
  }
  if (state.phase !== 'battle') return;
  const u = activeUnit(state);
  if (!view.hover && u) view.hover = { x: u.x, y: u.y };
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k] && view.hover) {
    view.hover = {
      x: Math.max(0, Math.min(COLS - 1, view.hover.x + dirs[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, view.hover.y + dirs[k][1])),
    };
    ev.preventDefault(); refreshRanges(); updateForecast(); return;
  }
  if (!u || u.team !== 'player' || view.busy) return;
  if (k === '1' && !u.acted) { view.mode = 'attack'; refreshRanges(); updateForecast(); }
  else if (k === '2' && !u.acted) { view.mode = 'ability'; refreshRanges(); updateForecast(); }
  else if (k === 'escape') { view.mode = 'move'; refreshRanges(); }
  else if (k === ' ' || k === 'tab') { ev.preventDefault(); advanceTurn(); }
  else if (k === 'enter' && view.hover) {
    handleClick(OX + view.hover.x * TILE + 32, OY + view.hover.y * TILE + 32);
  }
});

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (!shotName) {
    view.t += dt;
    for (const u of state.units) {
      u.flash = Math.max(0, u.flash - dt * 2.2);
      u.lungeX *= Math.pow(0.001, dt); u.lungeY *= Math.pow(0.001, dt);
    }
    view.floats = view.floats.filter((f) => (f.life -= dt) > 0);
    for (const f of view.floats) f.y -= dt * 34;
    view.particles = view.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of view.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; }
  }
  draw(ctx, view);
  requestAnimationFrame(frame);
}
refreshRanges();
requestAnimationFrame(frame);
void enemyTimer; void isMuted;
