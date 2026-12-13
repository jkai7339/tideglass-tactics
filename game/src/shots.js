// Tideglass Tactics — staged screenshot scenes (?shot=cover|tide|boss|victory).
// Each one is the real game state, posed mid-decision: move tiles, strike
// reticles, the forecast, the tide clock and the turn order all on show.

import { TILE, OX, OY } from './data.js';
import { startMap, reachable, forecast, key } from './engine.js';

function place(state, name, x, y, hp = null) {
  const u = state.units.find((v) => v.name === name && !v.dead) ||
    state.units.filter((v) => v.name === name).pop();
  if (!u) return null;
  u.x = x; u.y = y;
  if (hp != null) u.hp = hp;
  return u;
}
function activate(state, unit) {
  const i = state.order.indexOf(unit.id);
  if (i >= 0) state.turnIdx = i;
}
function float(view, x, y, text, color = '#ffd23e') {
  view.floats.push({ x: OX + x * TILE + 32, y: OY + y * TILE - 8, text, color, big: true, life: 9 });
}

export function applyShot(state, view, name) {
  view.t = 1.35;
  view.busy = false;
  if (name === 'tide') {
    startMap(state, 0);
    state.round = 2; state.tidePhase = 1; // TIDE RISING: basins striped
    const mara = place(state, 'Mara', 3, 4);
    place(state, 'Ivo', 2, 2); place(state, 'Sef', 1, 6, 15); place(state, 'Nia', 8, 6);
    const husk = place(state, 'Husk', 4, 4, 11);
    place(state, 'Spitter', 9, 3);
    const otherHusks = state.units.filter((u) => u.name === 'Husk' && u !== husk);
    if (otherHusks[0]) { otherHusks[0].x = 9; otherHusks[0].y = 5; }
    if (otherHusks[1]) { otherHusks[1].x = 6; otherHusks[1].y = 7; otherHusks[1].marked = true; }
    activate(state, mara);
    view.mode = 'ability';
    view.hover = { x: husk.x, y: husk.y };
    view.inspect = mara;
    view.targets = new Set([key(husk.x, husk.y)]);
    view.forecast = { att: mara, def: husk, f: forecast(state, mara, husk, true), ability: true };
    view.banner = 'Shove the husk east — the striped basin floods next round. The sea hits for you.';
    state.log.push('The tide is rising — striped basins flood next round.');
    state.log.push('Nia marks the Spitter. Every hit bites +3.');
    float(view, 4, 4, 'SHOVE → BASIN', '#9be8ff');
  } else if (name === 'boss') {
    startMap(state, 2);
    state.round = 3; state.tidePhase = 2; // HIGH TIDE: basins drowned
    state.stats.kills = 9; state.stats.pearls = 3; state.stats.floods = 2;
    const sef = place(state, 'Sef', 6, 3, 13);
    place(state, 'Mara', 7, 5, 19); place(state, 'Ivo', 8, 4, 16); place(state, 'Nia', 3, 2, 17);
    const bell = place(state, 'Bellkeeper', 9, 3, 18);
    bell.marked = true;
    place(state, 'Basalt Brute', 8, 5, 21);
    place(state, 'Spitter', 10, 6);
    const husks = state.units.filter((u) => u.name === 'Husk');
    if (husks[0]) { husks[0].x = 8; husks[0].y = 1; husks[0].hp = 9; }
    if (husks[1]) { husks[1].dead = true; husks[1].hp = 0; }
    activate(state, sef);
    view.mode = 'ability';
    view.hover = { x: bell.x, y: bell.y };
    view.inspect = sef;
    view.targets = new Set([key(bell.x, bell.y), key(8, 5)]);
    view.forecast = { att: sef, def: bell, f: forecast(state, sef, bell, true), ability: true };
    view.banner = 'Riptide: drag the marked Bellkeeper off its shrine, into reach of everyone.';
    state.log.push('HIGH TIDE — the basins drown. Whoever stood there pays.');
    state.log.push('Nia marks the Bellkeeper — every hit now bites +3.');
    state.log.push('Mara shoves the Brute into the flood for 3.');
    float(view, 9, 3, 'MARKED ◎', '#ffd23e');
    float(view, 8, 5, '-6', '#ffd23e');
  } else if (name === 'victory') {
    startMap(state, 2);
    state.round = 6; state.tidePhase = 1;
    place(state, 'Mara', 8, 4, 21); place(state, 'Ivo', 8, 3, 18);
    place(state, 'Sef', 6, 5, 15); place(state, 'Nia', 9, 4, 19);
    for (const u of state.units) if (u.team === 'enemy') { u.dead = true; u.hp = 0; }
    state.stats = { kills: 15, pearls: 4, floods: 3, rounds: 17 };
    state.takenUpgrades = ['hull', 'edge'];
    state.phase = 'campaign';
    view.inspect = state.units[0];
    view.banner = '';
  } else { // cover: Reef Gate, the whole game in one frame
    startMap(state, 1);
    state.round = 2; state.tidePhase = 1;
    const ivo = place(state, 'Ivo', 6, 4);
    place(state, 'Mara', 3, 5, 24); place(state, 'Sef', 2, 6); place(state, 'Nia', 3, 1, 17);
    const brute = place(state, 'Gate Brute', 8, 4, 29);
    place(state, 'Spitter', 10, 5);
    const husks = state.units.filter((u) => u.name === 'Husk');
    if (husks[0]) { husks[0].x = 9; husks[0].y = 2; }
    if (husks[1]) { husks[1].x = 5; husks[1].y = 7; husks[1].hp = 12; }
    const spitters = state.units.filter((u) => u.name === 'Spitter');
    if (spitters[1]) { spitters[1].x = 10; spitters[1].y = 1; }
    activate(state, ivo);
    view.mode = 'move';
    view.reach = reachable(state, ivo);
    view.hover = { x: brute.x, y: brute.y };
    view.inspect = ivo;
    view.targets = new Set([key(brute.x, brute.y)]);
    view.forecast = { att: ivo, def: brute, f: forecast(state, ivo, brute, false), ability: false };
    view.banner = 'Blue = move · red = strike · striped basins flood next round · forecast never lies';
    state.log.push('The tide is rising — striped basins flood next round.');
    state.log.push('Sef drags a Husk into the basin. It will not enjoy the next round.');
    float(view, 5, 7, 'IN THE BASIN…', '#9be8ff');
  }
  view.state = state;
}
