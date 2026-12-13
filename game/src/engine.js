// engine.js — pure tactics rules: seeded RNG, movement ranges (Dijkstra over
// terrain costs), attack ranges, damage forecasts and the enemy AI's choices.
// No DOM and no canvas here, so the rules can be reasoned about on their own.
import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const terrainAt = (map, x, y) => TERRAIN[map.rows[y][x]];

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra from the unit's tile. Enemies block passage; allies can be passed
// through but not stopped on. Returns Map key -> {x, y, cost, prev}.
export function movementRange(map, units, unit) {
  const cls = CLASSES[unit.cls];
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terr = terrainAt(map, x, y);
      if (terr.cost > 90) continue;
      const occupant = unitAt(units, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > cls.mov) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, prev: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Tiles occupied by allies are pass-through only, never a destination.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(range, x, y) {
  const node = range.get(key(x, y));
  if (!node) return null;
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Every tile the unit could strike from any tile it can reach (the red overlay),
// plus the tiles it could strike right now from where it stands.
export function attackTilesFrom(map, unit, fromX, fromY) {
  const cls = CLASSES[unit.cls];
  const tiles = new Set();
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= cls.range[0] && d <= cls.range[1]) tiles.add(key(x, y));
  }
  return tiles;
}

export function threatTiles(map, units, unit, range) {
  const tiles = new Set();
  for (const node of range.values()) {
    for (const t of attackTilesFrom(map, unit, node.x, node.y)) tiles.add(t);
  }
  return tiles;
}

export function inRangeOf(unit, target, fromX = unit.x, fromY = unit.y) {
  const cls = CLASSES[unit.cls];
  const d = Math.abs(target.x - fromX) + Math.abs(target.y - fromY);
  return d >= cls.range[0] && d <= cls.range[1];
}

// Full damage forecast for attacker striking defender from (fromX, fromY),
// including terrain, class abilities and the defender's counterattack.
export function forecast(map, units, attacker, defender, fromX = attacker.x, fromY = attacker.y, movedTiles = 0) {
  const a = CLASSES[attacker.cls];
  const dTerr = terrainAt(map, defender.x, defender.y);
  const aTerr = terrainAt(map, fromX, fromY);
  let dmg = attacker.atk - defender.def - dTerr.def;
  if (attacker.cls === 'lancer' && movedTiles >= 4) dmg += 3; // Charge
  const aegis = units.some((u) => u.hp > 0 && u.side === defender.side && u.cls === 'bulwark'
    && u !== defender && manhattan(u, defender) === 1);
  if (aegis) dmg -= 2;
  dmg = Math.max(0, dmg);
  let hit = 86 + (attacker.skl - defender.spd) * 3 - dTerr.evade;
  if (attacker.cls === 'warden' && units.some((u) => u.hp > 0 && u.side === attacker.side
    && u !== attacker && Math.abs(u.x - fromX) + Math.abs(u.y - fromY) === 1)) hit += 10; // Bond
  if (a.range[1] > 1 && (map.rows[fromY][fromX] === 'h')) hit += 10; // high ground
  hit = Math.max(5, Math.min(100, hit));
  let crit = Math.max(0, attacker.skl - 4) + (attacker.cls === 'archer'
    && (map.rows[fromY][fromX] === 'h' || map.rows[fromY][fromX] === 'F') ? 15 : 0);
  crit = Math.min(60, crit);
  const canCounter = inRangeOf(defender, { x: fromX, y: fromY }) && !CLASSES[defender.cls].heal;
  let counter = null;
  if (canCounter) {
    let cdmg = Math.max(0, defender.atk - attacker.def - aTerr.def);
    let chit = Math.max(5, Math.min(100, 86 + (defender.skl - attacker.spd) * 3 - aTerr.evade));
    counter = { dmg: cdmg, hit: chit, crit: Math.max(0, defender.skl - 4) };
  }
  return { dmg, hit, crit, kills: dmg >= defender.hp, counter, aegis };
}

// Enemy AI: score every (destination, target) pair by expected damage, kill
// bonus and terrain safety, then pick the best. Ranged units prefer to keep
// their distance; everyone advances on the nearest warden when nothing is in
// reach. Returns {dest, target} where target may be null (just move).
export function chooseEnemyAction(map, units, enemy, rng) {
  const range = movementRange(map, units, enemy);
  const foes = units.filter((u) => u.hp > 0 && u.side !== enemy.side);
  if (!foes.length) return { dest: { x: enemy.x, y: enemy.y }, target: null };
  const ranged = CLASSES[enemy.cls].range[1] > 1;
  let best = null;
  for (const node of range.values()) {
    const terr = terrainAt(map, node.x, node.y);
    const safety = terr.def * 1.6 + terr.evade * 0.05 - (terr.burn ? 6 : 0);
    for (const foe of foes) {
      if (!inRangeOf(enemy, foe, node.x, node.y)) continue;
      const moved = Math.abs(node.x - enemy.x) + Math.abs(node.y - enemy.y);
      const f = forecast(map, units, enemy, foe, node.x, node.y, moved);
      let score = f.dmg * (f.hit / 100) * 2 + safety + rng() * 1.5;
      if (f.kills) score += 26;
      if (foe.hp <= foe.maxHp * 0.4) score += 5;               // finish the wounded
      if (foe.cls === 'mender' || foe.cls === 'pyromancer') score += 4; // hunt soft targets
      if (foe.cls === 'warden') score += 3;
      if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 1.1;
      if (ranged) score += manhattan(node, foe) * 0.8;          // keep distance
      if (!best || score > best.score) best = { score, dest: node, target: foe };
    }
    // Advance-only option: close on the nearest foe, preferring good ground.
    const nearest = Math.min(...foes.map((foe) => manhattan(node, foe)));
    const advance = -nearest * 2.2 + safety + rng() * 1.2;
    if (!best || advance > best.score) best = { score: advance, dest: node, target: null };
  }
  return { dest: { x: best.dest.x, y: best.dest.y }, target: best.target, range };
}
