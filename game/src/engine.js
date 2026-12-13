// Tideglass Tactics — the rules engine. No drawing, no DOM: given a state
// and an order it answers with events the renderer turns into motion.
// Core idea: the tide is a fifth combatant. Basins flood on a clock every
// player can read, so shoves, pulls and high ground are damage too.

import { COLS, ROWS, TERRAIN, CLASSES, PARTY, MAPS } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function nextRand(state) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let nextId = 1;
function makeUnit(cls, name, team, x, y, bonus) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, team, x, y,
    hp: c.hp + (bonus?.hp || 0), maxHp: c.hp + (bonus?.hp || 0),
    atkBonus: bonus?.atk || 0, moveBonus: bonus?.move || 0,
    moveLeft: c.move, acted: false, marked: false, poison: 0,
    flash: 0, lungeX: 0, lungeY: 0, dead: false,
  };
}

export function newCampaign(seed = 1234567) {
  return {
    seed, rng: seed | 0, phase: 'title', mapIndex: 0,
    grid: [], units: [], round: 1, tidePhase: 0,
    order: [], turnIdx: 0, log: [], flags: {},
    stats: { kills: 0, pearls: 0, rounds: 0, floods: 0 },
    partyBonus: { hp: 0, atk: 0, move: 0 }, takenUpgrades: [],
    message: '',
  };
}

export function startMap(state, mapIndex, keepPartyHp = null) {
  const map = MAPS[mapIndex];
  state.mapIndex = mapIndex;
  state.grid = map.rows.map((r) => r.split(''));
  state.round = 1; state.tidePhase = 0; state.turnIdx = 0;
  state.units = [];
  PARTY.forEach((p, i) => {
    const [x, y] = map.partyAt[i];
    const u = makeUnit(p.cls, p.name, 'player', x, y, state.partyBonus);
    if (keepPartyHp && keepPartyHp[p.name] != null)
      u.hp = Math.min(u.maxHp, Math.max(1, keepPartyHp[p.name]));
    state.units.push(u);
  });
  for (const f of map.foes) state.units.push(makeUnit(f.cls, f.name, 'enemy', f.at[0], f.at[1]));
  state.phase = 'battle';
  state.log = [map.title + ' — ' + map.intro];
  beginRound(state, []);
  return state;
}

export const tileChar = (state, x, y) => (inBounds(x, y) ? state.grid[y][x] : '~');
export const terrainAt = (state, x, y) => TERRAIN[tileChar(state, x, y)] || TERRAIN['.'];
export const elevAt = (state, x, y) => terrainAt(state, x, y).elev;
export const isFlooded = (state, x, y) =>
  (state.tidePhase === 2 || state.tidePhase === 3) && !!terrainAt(state, x, y).basin;
export const unitAt = (state, x, y) =>
  state.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
export const alive = (state, team) => state.units.filter((u) => !u.dead && (!team || u.team === team));
export const activeUnit = (state) =>
  state.units.find((u) => u.id === state.order[state.turnIdx]) || null;

export function moveCost(state, unit, x, y) {
  const t = terrainAt(state, x, y);
  if (t.solid) return 99;
  if (isFlooded(state, x, y)) return 3;
  if (t.basin && unit.team === 'player' && state.flags.boots) return 1;
  return t.cost;
}

// Dijkstra over the grid; occupied tiles block, allies may be passed through
// but never stopped on. Returns Map key -> {x,y,cost,path:[[x,y],...]}.
export function reachable(state, unit) {
  const budget = unit.moveLeft;
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.team !== unit.team) continue;
      const cost = cur.cost + moveCost(state, unit, x, y);
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, path: [...cur.path, [x, y]] };
        best.set(k, node); queue.push(node);
      }
    }
  }
  for (const [k, v] of best) if (unitAt(state, v.x, v.y) && !(v.x === unit.x && v.y === unit.y)) best.delete(k);
  return best;
}

export function hasLineOfSight(state, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
    const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    if ((x !== a.x || y !== a.y) && (x !== b.x || y !== b.y) && terrainAt(state, x, y).solid) return false;
  }
  return true;
}

export function coverOf(state, unit) {
  let cover = terrainAt(state, unit.x, unit.y).cover;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    if (tileChar(state, unit.x + dx, unit.y + dy) === '#') cover = Math.max(cover, 15);
  return cover;
}

export function abilityRange(unit) {
  if (unit.cls === 'scout') return 3;
  if (unit.cls === 'tidecaller') return 3;
  if (unit.cls === 'lancer') return 2;
  return 1;
}

// The forecast is the contract: hit chance, damage, cover and elevation
// spelled out before the player commits. Nothing here is hidden later.
export function forecast(state, att, def, useAbility = false) {
  const c = CLASSES[att.cls];
  const elevDiff = elevAt(state, att.x, att.y) - elevAt(state, def.x, def.y);
  const cover = useAbility && att.cls === 'lancer' ? 0 : coverOf(state, def);
  let hit = 86 + elevDiff * 8 - cover;
  let dmg = c.atk + att.atkBonus + Math.max(0, elevDiff) - CLASSES[def.cls].def;
  const notes = [];
  if (elevDiff > 0) notes.push('high ground +' + elevDiff);
  if (elevDiff < 0) notes.push('shooting uphill');
  if (cover) notes.push('cover -' + cover + '%');
  if (def.marked) { dmg += 3; notes.push('marked +3'); }
  if (useAbility) {
    if (att.cls === 'warden' || att.cls === 'brute') { hit = 92; dmg = 3 + Math.max(0, elevDiff); notes.push('shove 2'); }
    if (att.cls === 'tidecaller') { hit = 92; dmg = 3; notes.push('pull 2'); }
    if (att.cls === 'lancer') { dmg += 1; notes.push('pierces through'); }
    if (att.cls === 'scout') { hit = 100; dmg = 0; notes.push('mark: +3 to every hit'); }
    if (att.cls === 'spitter') notes.push('poisons');
  }
  hit = Math.max(40, Math.min(100, hit));
  dmg = Math.max(useAbility && att.cls === 'scout' ? 0 : 1, dmg);
  const canCounter = !useAbility && dmg < def.hp && dist(att, def) <= CLASSES[def.cls].range &&
    (CLASSES[def.cls].range === 1 || hasLineOfSight(state, def, att));
  const counter = canCounter
    ? Math.max(1, Math.round((CLASSES[def.cls].atk - CLASSES[att.cls].def) / 3)) : 0;
  return { hit, dmg, counter, notes, lethal: dmg >= def.hp };
}

function hurt(state, unit, amount, events, why) {
  if (unit.dead || amount <= 0) return;
  unit.hp -= amount; unit.flash = 1;
  events.push({ type: 'damage', unit, amount, why });
  if (unit.hp <= 0) {
    unit.hp = 0; unit.dead = true;
    if (unit.team === 'enemy') state.stats.kills++;
    events.push({ type: 'death', unit });
    state.log.push(unit.name + ' goes under.');
  }
}

// Slide a unit step by step; walls, bodies and deep water turn the slide
// into impact damage. Landing in a basin is its own punishment, later.
export function shoveUnit(state, unit, dx, dy, steps, events) {
  for (let i = 0; i < steps; i++) {
    const nx = unit.x + dx, ny = unit.y + dy;
    const t = terrainAt(state, nx, ny);
    if (!inBounds(nx, ny) || t.solid || unitAt(state, nx, ny)) {
      const slam = t.deep ? 7 : 3;
      events.push({ type: 'text', unit, text: t.deep ? 'THE DEEP!' : 'SLAM +' + slam });
      hurt(state, unit, slam, events, 'slam');
      return;
    }
    unit.x = nx; unit.y = ny;
    events.push({ type: 'slide', unit });
  }
  if (terrainAt(state, unit.x, unit.y).basin)
    events.push({ type: 'text', unit, text: 'IN THE BASIN…' });
}

export function doMove(state, unit, dest) {
  const reach = reachable(state, unit);
  const node = reach.get(key(dest.x, dest.y));
  if (!node) return null;
  unit.x = dest.x; unit.y = dest.y;
  unit.moveLeft -= node.cost;
  const events = [{ type: 'move', unit, path: node.path }];
  if (tileChar(state, dest.x, dest.y) === 'o') {
    state.grid[dest.y][dest.x] = '.';
    state.stats.pearls++;
    for (const p of alive(state, 'player')) p.hp = Math.min(p.maxHp, p.hp + 3);
    events.push({ type: 'text', unit, text: 'PEARL +3 ALL' });
    state.log.push(unit.name + ' lifts a tide pearl — the party mends 3.');
  }
  return events;
}

export function doAttack(state, att, def, useAbility = false) {
  const events = [];
  const f = forecast(state, att, def, useAbility);
  att.acted = true;
  att.lungeX = Math.sign(def.x - att.x); att.lungeY = Math.sign(def.y - att.y);
  const roll = nextRand(state) * 100;
  if (roll > f.hit) {
    events.push({ type: 'miss', unit: def, from: att, why: f.notes.join(', ') });
    state.log.push(att.name + ' misses ' + def.name + (f.notes.length ? ' (' + f.notes.join(', ') + ')' : '') + '.');
    return finishAction(state, events);
  }
  if (useAbility && att.cls === 'scout') {
    def.marked = true;
    events.push({ type: 'text', unit: def, text: 'MARKED' });
    state.log.push(att.name + ' marks ' + def.name + ' — every hit now bites +3.');
    return finishAction(state, events);
  }
  hurt(state, def, f.dmg, events, useAbility ? CLASSES[att.cls].ability : 'attack');
  state.log.push(att.name + (useAbility ? ' ' + CLASSES[att.cls].ability + 's ' : ' hits ') +
    def.name + ' for ' + f.dmg + '.');
  if (useAbility && !def.dead) {
    const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
    const ax = Math.abs(def.x - att.x) >= Math.abs(def.y - att.y) ? dx : 0;
    const ay = ax === 0 ? dy : 0;
    if (att.cls === 'warden' || att.cls === 'brute') shoveUnit(state, def, ax, ay, 2, events);
    if (att.cls === 'tidecaller') shoveUnit(state, def, -ax, -ay, 2, events);
    if (att.cls === 'lancer') {
      const behind = unitAt(state, def.x + ax, def.y + ay);
      if (behind && behind.team !== att.team) {
        hurt(state, behind, 4, events, 'pierce');
        events.push({ type: 'text', unit: behind, text: 'PIERCED' });
      }
    }
    if (att.cls === 'spitter') { def.poison = 2; events.push({ type: 'text', unit: def, text: 'POISONED' }); }
  }
  if (!useAbility && !def.dead && f.counter > 0 && nextRand(state) * 100 <= 80) {
    hurt(state, att, f.counter, events, 'counter');
    events.push({ type: 'text', unit: att, text: 'COUNTER ' + f.counter });
    state.log.push(def.name + ' counters ' + att.name + ' for ' + f.counter + '.');
  }
  return finishAction(state, events);
}

export function doToll(state, bell) {
  const events = [{ type: 'toll', unit: bell }];
  bell.acted = true;
  state.log.push('The Bellkeeper tolls — the shallows shudder.');
  for (const u of alive(state, 'player')) {
    if (dist(bell, u) <= 1) {
      hurt(state, u, 4, events, 'toll');
      if (!u.dead) shoveUnit(state, u, Math.sign(u.x - bell.x), Math.sign(u.y - bell.y), 1, events);
    }
  }
  return finishAction(state, events);
}

function finishAction(state, events) {
  checkEnd(state, events);
  return events;
}

export function checkEnd(state, events = []) {
  if (state.phase !== 'battle') return false;
  if (alive(state, 'enemy').length === 0) {
    state.phase = state.mapIndex >= MAPS.length - 1 ? 'campaign' : 'upgrade';
    state.stats.rounds += state.round;
    events.push({ type: 'victory' });
    state.log.push('The shore is yours. The tide applauds, quietly.');
    return true;
  }
  if (alive(state, 'player').length === 0) {
    state.phase = 'defeat';
    events.push({ type: 'defeat' });
    return true;
  }
  return false;
}

function beginRound(state, events) {
  const order = alive(state).slice().sort((a, b) =>
    CLASSES[b.cls].speed - CLASSES[a.cls].speed ||
    (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1));
  state.order = order.map((u) => u.id);
  state.turnIdx = 0;
  for (const u of alive(state)) {
    u.moveLeft = CLASSES[u.cls].move + u.moveBonus;
    u.acted = false;
  }
  if (state.tidePhase === 2) floodBasins(state, events);
  startTurn(state, events);
}

function floodBasins(state, events) {
  state.stats.floods++;
  events.push({ type: 'flood' });
  state.log.push('HIGH TIDE — the basins drown. Whoever stood there pays.');
  for (const u of alive(state)) {
    if (!terrainAt(state, u.x, u.y).basin) continue;
    hurt(state, u, 4, events, 'flood');
    events.push({ type: 'text', unit: u, text: 'FLOODED -4' });
    if (u.dead) continue;
    // The water throws survivors toward the nearest dry neighbour.
    const dry = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [u.x + dx, u.y + dy])
      .filter(([x, y]) => inBounds(x, y) && !terrainAt(state, x, y).solid &&
        !terrainAt(state, x, y).basin && !unitAt(state, x, y))
      .sort((a, b) => elevAt(state, b[0], b[1]) - elevAt(state, a[0], a[1]))[0];
    if (dry) { u.x = dry[0]; u.y = dry[1]; events.push({ type: 'slide', unit: u }); }
  }
}

function startTurn(state, events) {
  let guard = 0;
  while (guard++ < 40) {
    const u = activeUnit(state);
    if (!u) return;
    if (!u.dead) {
      if (u.poison > 0) {
        u.poison--;
        hurt(state, u, 2, events, 'poison');
        events.push({ type: 'text', unit: u, text: 'VENOM -2' });
        if (checkEnd(state, events)) return;
        if (u.dead) { state.turnIdx++; continue; }
      }
      return;
    }
    state.turnIdx++;
    if (state.turnIdx >= state.order.length) return nextRound(state, events);
  }
}

function nextRound(state, events) {
  state.round++;
  state.tidePhase = (state.round - 1) % 4;
  if (state.tidePhase === 1) state.log.push('The tide is rising — striped basins flood next round.');
  beginRound(state, events);
}

// Advance to the next living unit; wraps into a new round (and a new tide).
export function endTurn(state) {
  const events = [];
  if (state.phase !== 'battle') return events;
  state.turnIdx++;
  if (state.turnIdx >= state.order.length) nextRound(state, events);
  else startTurn(state, events);
  checkEnd(state, events);
  return events;
}

export function applyUpgrade(state, upgrade) {
  state.takenUpgrades.push(upgrade.id);
  if (upgrade.id === 'hull') state.partyBonus.hp += 6;
  if (upgrade.id === 'edge') state.partyBonus.atk += 1;
  if (upgrade.id === 'boots') { state.partyBonus.move += 1; state.flags.boots = true; }
  const keep = {};
  for (const p of alive(state, 'player'))
    keep[p.name] = Math.min(p.maxHp + (upgrade.id === 'hull' ? 6 : 0),
      p.hp + Math.ceil(p.maxHp * 0.4) + (upgrade.id === 'hull' ? 6 : 0));
  startMap(state, state.mapIndex + 1, keep);
}
