// Tideglass Tactics — enemy brain. Each foe scores every tile it can reach
// and every blow it can land from there, then takes the best line it sees:
// kills first, shoves into basins second, high dry ground always. It reads
// the same tide clock the player does — mostly. Brutes are not scholars.

import { CLASSES } from './data.js';
import {
  alive, reachable, forecast, dist, elevAt, coverOf, terrainAt,
  hasLineOfSight, abilityRange, isFlooded,
} from './engine.js';

function groundScore(state, unit) {
  let score = elevAt(state, unit.x, unit.y) * 2.2 + coverOf(state, unit) * 0.08;
  const basin = terrainAt(state, unit.x, unit.y).basin;
  if (basin && state.tidePhase === 1) score -= unit.cls === 'brute' ? 7 : 26; // flood next round
  if (isFlooded(state, unit.x, unit.y)) score -= 18;
  if (basin && state.tidePhase === 0) score -= 3;
  return score;
}

function blowScore(state, unit, target, useAbility) {
  const f = forecast(state, unit, target, useAbility);
  let score = (f.dmg * f.hit) / 100 * 3;
  if (f.lethal) score += 60;
  if (target.hp <= 8) score += 8;
  score -= f.counter * 1.6;
  if (useAbility && (unit.cls === 'brute')) {
    // Where would the victim land? A basin or a wall makes the heave sing.
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    const lx = target.x + dx * 2, ly = target.y + dy * 2;
    if (terrainAt(state, lx, ly).basin) score += state.tidePhase === 1 ? 30 : 14;
    if (terrainAt(state, lx, ly).solid) score += 10;
  }
  if (useAbility && unit.cls === 'spitter' && !target.poison) score += 7;
  return score;
}

// Returns a plan: [{kind:'move',to}?, {kind:'attack',target,ability}?]
// or [{kind:'toll'}]. The caller executes it with pauses so the player
// can follow the enemy's reasoning tile by tile.
export function planEnemyTurn(state, unit) {
  const players = alive(state, 'player');
  if (!players.length) return [];
  const home = { x: unit.x, y: unit.y };
  const reach = reachable(state, unit);
  let best = null;

  const consider = (plan, score) => {
    if (!best || score > best.score) best = { plan, score };
  };

  for (const node of reach.values()) {
    unit.x = node.x; unit.y = node.y;
    const ground = groundScore(state, unit);
    const nearest = Math.min(...players.map((p) => dist(unit, p)));
    // Move-only line: close the distance, keep dry feet.
    consider(node.cost ? [{ kind: 'move', to: node }] : [],
      ground - nearest * 2.4 - node.cost * 0.15);

    if (unit.cls === 'bellkeeper') {
      const adjacent = players.filter((p) => dist(unit, p) <= 1);
      if (adjacent.length)
        consider([...(node.cost ? [{ kind: 'move', to: node }] : []), { kind: 'toll' }],
          ground + adjacent.length * 26);
    }
    for (const target of players) {
      const d = dist(unit, target);
      const range = CLASSES[unit.cls].range;
      if (d <= range && (range === 1 || hasLineOfSight(state, unit, target)))
        consider([...(node.cost ? [{ kind: 'move', to: node }] : []),
          { kind: 'attack', target, ability: false }],
          ground + blowScore(state, unit, target, false));
      const aRange = abilityRange(unit);
      const wantsAbility = unit.cls === 'brute' || unit.cls === 'spitter';
      if (wantsAbility && d <= aRange && (aRange === 1 || hasLineOfSight(state, unit, target)))
        consider([...(node.cost ? [{ kind: 'move', to: node }] : []),
          { kind: 'attack', target, ability: true }],
          ground + blowScore(state, unit, target, true) + 1);
    }
  }
  unit.x = home.x; unit.y = home.y;
  return best ? best.plan : [];
}
