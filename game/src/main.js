// main.js — Ashen Banner game state and flow: campaign of three battles,
// player/enemy phases, input (mouse + keyboard), combat resolution with
// animation, side panels, overlays (title, help, intermission, victory) and
// the ?scene= staging used for screenshots. Rules live in engine.js,
// drawing in render.js, numbers in data.js, sound in audio.js.
import { COLS, ROWS, TILE, TERRAIN, CLASSES, SQUAD, DIFFICULTY, MAPS } from './data.js';
import { makeRng, key, manhattan, terrainAt, unitAt, movementRange, pathTo, threatTiles, inRangeOf, forecast, chooseEnemyAction } from './engine.js';
import { drawBoard } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261213', 10);
const scene = params.get('scene');
const rng = makeRng(seed);

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);

const state = {
  map: MAPS[0], battleIndex: 0, units: [], squad: [],
  turn: 1, phase: 'player', selected: null, range: null, threat: null,
  targets: new Set(), healTargets: new Set(), path: null,
  hover: null, cursor: { x: 1, y: 4 }, keyboardMode: false,
  floaters: [], particles: [], projectiles: [],
  busy: false, paused: false, over: false, started: false,
  difficulty: 'warden', undo: null, movedThisTurn: 0,
  stats: { damage: 0, kills: 0, lost: 0, turns: 0, heals: 0 },
  log: [], frozen: !!scene, forecastUnit: null,
};

let nextId = 1;
function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    px: x * TILE + 32, py: y * TILE + 56,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, skl: c.skl, spd: c.spd,
    level: 1, xp: 0, acted: false, flash: 0, deathT: 0,
  };
}

function log(text, cls = '') {
  state.log.unshift({ text, cls });
  state.log = state.log.slice(0, 30);
  el('log').innerHTML = state.log.map((l) => `<div class="${l.cls}">${l.text}</div>`).join('');
}

function sleep(ms) {
  if (state.frozen) return Promise.resolve();
  return new Promise((resolve) => {
    const step = () => {
      if (state.paused) { setTimeout(step, 120); return; }
      setTimeout(resolve, ms);
    };
    step();
  });
}

function floater(unit, text, color = '#ffe9c4', size = 21) {
  state.floaters.push({ x: unit.px, y: unit.py - 78, text, color, size, life: 1.4, vy: -34 });
}
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng());
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + rng() * 3.2, color, life: 0.7 + rng() * 0.6,
    });
  }
}

// ---------- campaign flow ----------
function newCampaign(difficulty) {
  state.difficulty = difficulty;
  state.squad = SQUAD.map((s) => makeUnit(s.cls, s.name, 'player', 0, 0));
  state.stats = { damage: 0, kills: 0, lost: 0, turns: 0, heals: 0 };
  state.started = true;
  startBattle(0);
}

function startBattle(index) {
  state.battleIndex = index;
  state.map = MAPS[index];
  state.turn = 1;
  state.phase = 'player';
  state.over = false;
  state.selected = null; state.range = null; state.threat = null; state.path = null;
  state.targets = new Set(); state.healTargets = new Set();
  state.floaters = []; state.particles = []; state.projectiles = [];
  const diff = DIFFICULTY[state.difficulty];
  state.squad.forEach((u, i) => {
    const [x, y] = state.map.playerSpawns[i];
    u.x = x; u.y = y; u.px = x * TILE + 32; u.py = y * TILE + 56;
    u.acted = false; u.deathT = 0; u.flash = 0;
    if (index > 0) u.hp = Math.min(u.maxHp, Math.max(Math.ceil(u.maxHp * 0.5), u.hp) + Math.ceil(u.maxHp * 0.45));
    else u.hp = u.maxHp;
  });
  const enemies = state.map.enemies.map(([cls, x, y]) => {
    const u = makeUnit(cls, CLASSES[cls].label, 'enemy', x, y);
    u.atk += diff.enemyAtk;
    u.hp += diff.enemyHp; u.maxHp += diff.enemyHp;
    if (cls === 'vaulteater') u.name = 'Gorath, the Vault-Eater';
    return u;
  });
  state.units = [...state.squad, ...enemies];
  hideOverlay();
  state.log = [];
  log(`<b>${state.map.name}</b> — ${state.map.objective}`, 'sys');
  showBanner(state.map.name.replace(/^Battle \w+ — /, ''), state.map.objective, 1900);
  sfx.turn();
  const first = state.squad.find((u) => u.hp > 0);
  if (first) selectUnit(first);
  updatePanels();
}

function showBanner(title, sub, ms = 1500) {
  el('banner-title').textContent = title;
  el('banner-sub').textContent = sub || '';
  el('banner').classList.remove('hidden');
  if (!state.frozen) setTimeout(() => el('banner').classList.add('hidden'), ms);
}
function hideBanner() { el('banner').classList.add('hidden'); }

function showOverlay(html) {
  hideBanner();
  el('overlay').innerHTML = html;
  el('overlay').classList.remove('hidden');
}
function hideOverlay() { el('overlay').classList.add('hidden'); }

// ---------- selection & actions ----------
function refreshTargets(unit) {
  state.targets = new Set();
  state.healTargets = new Set();
  if (!unit || unit.side !== 'player') return;
  const cls = CLASSES[unit.cls];
  for (const other of state.units) {
    if (other.hp <= 0 || other === unit) continue;
    if (!inRangeOf(unit, other)) continue;
    if (cls.heal) { if (other.side === 'player' && other.hp < other.maxHp) state.healTargets.add(other.id); }
    else if (other.side === 'enemy') state.targets.add(other.id);
  }
}

function selectUnit(unit) {
  state.selected = unit;
  state.undo = null;
  state.movedThisTurn = 0;
  state.path = null;
  if (unit && unit.side === 'player' && !unit.acted && state.phase === 'player') {
    state.range = movementRange(state.map, state.units, unit);
    state.threat = threatTiles(state.map, state.units, unit, state.range);
  } else {
    state.range = null; state.threat = null;
  }
  refreshTargets(unit);
  updatePanels();
}

function clearSelection() {
  state.selected = null; state.range = null; state.threat = null; state.path = null;
  state.targets = new Set(); state.healTargets = new Set();
  updatePanels();
}

async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.px, y: unit.py };
    const to = { x: path[i].x * TILE + 32, y: path[i].y * TILE + 56 };
    const steps = state.frozen ? 1 : 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * (s / steps);
      unit.py = from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 5;
      await sleep(16);
    }
    unit.x = path[i].x; unit.y = path[i].y;
  }
  unit.px = unit.x * TILE + 32; unit.py = unit.y * TILE + 56;
}

async function moveSelectedTo(x, y) {
  const unit = state.selected;
  const path = pathTo(state.range, x, y);
  if (!unit || !path || path.length < 2) return;
  state.busy = true;
  state.undo = { unit, x: unit.x, y: unit.y };
  state.movedThisTurn = path.length - 1;
  state.range = null; state.threat = null; state.path = null;
  await animateMove(unit, path);
  state.busy = false;
  refreshTargets(unit);
  if (state.targets.size === 0 && state.healTargets.size === 0) {
    log(`${unit.name} moves. No target in reach — Wait, or Undo.`);
  }
  updatePanels();
}

function gainXp(unit, amount) {
  if (unit.side !== 'player' || unit.hp <= 0) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 10);
    unit.atk += 1;
    if (unit.level % 2 === 0) unit.skl += 1; else unit.def += 1;
    unit.spd += unit.level % 3 === 0 ? 1 : 0;
    floater(unit, `LEVEL ${unit.level}!`, '#ffd23d', 24);
    burst(unit.px, unit.py - 34, '#ffd23d', 22, 110);
    log(`${unit.name} reaches level ${unit.level}! +3 HP, +1 Atk.`, 'good');
    sfx.levelup();
  }
}

async function strike(attacker, defender, isCounter = false) {
  const f = forecast(state.map, state.units, attacker, defender, attacker.x, attacker.y,
    attacker.side === 'player' ? state.movedThisTurn : 0);
  const ranged = CLASSES[attacker.cls].range[1] > 1 && manhattan(attacker, defender) > 1;
  if (attacker.cls === 'pyromancer' || attacker.cls === 'acolyte') sfx.fire();
  else if (ranged) sfx.bow();
  else sfx.sword();
  if (ranged || attacker.cls === 'pyromancer' || attacker.cls === 'acolyte') {
    const proj = {
      x: attacker.px, y: attacker.py - 44, vx: 0, vy: 0,
      color: attacker.cls === 'pyromancer' ? '#ff9a3d' : attacker.cls === 'spitter' ? '#b8d86a' : '#e8dcc4',
      width: attacker.cls === 'pyromancer' ? 6 : 3, r: attacker.cls === 'pyromancer' ? 6 : 3,
    };
    state.projectiles.push(proj);
    const steps = state.frozen ? 1 : 11;
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      const nx = attacker.px + (defender.px - attacker.px) * k;
      const ny = (attacker.py - 44) + (defender.py - 34 - (attacker.py - 44)) * k - Math.sin(k * Math.PI) * 34;
      proj.vx = (nx - proj.x) * 60; proj.vy = (ny - proj.y) * 60;
      proj.x = nx; proj.y = ny;
      await sleep(22);
    }
    state.projectiles = state.projectiles.filter((p) => p !== proj);
  } else {
    const ox = attacker.px, oy = attacker.py;
    attacker.px += (defender.px - ox) * 0.34;
    attacker.py += (defender.py - oy) * 0.34;
    await sleep(110);
    attacker.px = ox; attacker.py = oy;
  }
  const roll = rng() * 100;
  if (roll > f.hit) {
    floater(defender, 'MISS', '#c9d4de', 20);
    log(`${attacker.name} attacks ${defender.name} — miss! (${f.hit}% to hit)`, attacker.side === 'player' ? '' : 'good');
    sfx.miss();
    return { hit: false, killed: false };
  }
  const crit = rng() * 100 < f.crit;
  const dmg = crit ? Math.floor(f.dmg * 1.6) : f.dmg;
  defender.hp -= dmg;
  defender.flash = 1;
  if (attacker.side === 'player') state.stats.damage += dmg;
  floater(defender, crit ? `${dmg} CRIT!` : `${dmg}`, crit ? '#ffd23d' : '#ff9a7a', crit ? 27 : 22);
  burst(defender.px, defender.py - 32, crit ? '#ffd23d' : '#ff7a4a', crit ? 24 : 14);
  if (crit) sfx.crit(); else sfx.hurt();
  log(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}. ${defender.name} HP ${Math.max(0, defender.hp)}/${defender.maxHp}.`,
    attacker.side === 'player' ? 'good' : 'bad');
  gainXp(attacker, 12);
  // Emberburst splash: foes beside the target take half.
  if (CLASSES[attacker.cls].splash && !isCounter) {
    for (const other of state.units) {
      if (other.hp > 0 && other.side === defender.side && other !== defender && manhattan(other, defender) === 1) {
        const splash = Math.max(1, Math.floor(dmg / 2));
        other.hp -= splash; other.flash = 1;
        floater(other, `${splash}`, '#ffb45e', 18);
        burst(other.px, other.py - 30, '#ff9a3d', 10, 90);
        log(`Emberburst splashes ${other.name} for ${splash}.`, attacker.side === 'player' ? 'good' : 'bad');
        if (other.hp <= 0) await killUnit(other, attacker);
      }
    }
  }
  let killed = false;
  if (defender.hp <= 0) { killed = true; await killUnit(defender, attacker); }
  updatePanels();
  return { hit: true, killed };
}

async function killUnit(unit, killer) {
  unit.hp = 0;
  unit.deathT = 1;
  floater(unit, 'FALLEN', '#ff6a5a', 22);
  burst(unit.px, unit.py - 26, '#b8a88f', 26, 120);
  sfx.death();
  log(`${unit.name} has fallen!`, unit.side === 'player' ? 'bad' : 'good');
  if (unit.side === 'enemy') state.stats.kills++;
  else state.stats.lost++;
  if (killer) gainXp(killer, 30);
  await sleep(420);
  unit.deathT = 0;
  unit.px = -200; unit.py = -200;
}

async function doAttack(attacker, defender) {
  state.busy = true;
  state.undo = null;
  state.range = null; state.threat = null; state.path = null;
  state.targets = new Set(); state.healTargets = new Set();
  updatePanels();
  const result = await strike(attacker, defender);
  if (!result.killed && defender.hp > 0 && !CLASSES[defender.cls].heal
      && inRangeOf(defender, attacker) && !checkBattleEnd()) {
    await sleep(240);
    log(`${defender.name} counterattacks!`, 'sys');
    await strike(defender, attacker, true);
  }
  state.busy = false;
  if (attacker.side === 'player') finishUnit(attacker);
  checkBattleEnd();
  updatePanels();
}

async function doHeal(healer, ally) {
  state.busy = true;
  state.undo = null;
  sfx.heal();
  const amount = Math.min(CLASSES[healer.cls].heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  state.stats.heals += amount;
  floater(ally, `+${amount}`, '#8fd14f', 24);
  burst(ally.px, ally.py - 34, '#8fd14f', 18, 80);
  log(`${healer.name} mends ${ally.name} for ${amount} HP.`, 'good');
  gainXp(healer, 16);
  await sleep(480);
  state.busy = false;
  finishUnit(healer);
}

function finishUnit(unit) {
  unit.acted = true;
  state.undo = null;
  if (state.over) { clearSelection(); return; }
  const next = state.squad.find((u) => u.hp > 0 && !u.acted);
  if (next) selectUnit(next);
  else {
    clearSelection();
    log('All wardens have acted. Ending turn…', 'sys');
    setTimeout(() => { if (!state.over && state.phase === 'player') endTurn(); }, state.frozen ? 0 : 650);
  }
  updatePanels();
}

function terrainPhaseEffects(side) {
  for (const u of state.units) {
    if (u.hp <= 0 || u.side !== side) continue;
    const terr = terrainAt(state.map, u.x, u.y);
    if (terr.heal && u.hp < u.maxHp) {
      const amount = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += amount;
      floater(u, `+${amount}`, '#8fd14f', 17);
      log(`The wardstone mends ${u.name} for ${amount}.`, side === 'player' ? 'good' : 'bad');
    }
  }
}
async function ventBurns(side) {
  for (const u of state.units) {
    if (u.hp <= 0 || u.side !== side) continue;
    const terr = terrainAt(state.map, u.x, u.y);
    if (terr.burn) {
      u.hp -= terr.burn; u.flash = 1;
      floater(u, `-${terr.burn} 🔥`, '#ff9a3d', 17);
      log(`The ember vent burns ${u.name} for ${terr.burn}.`, side === 'player' ? 'bad' : 'good');
      if (u.hp <= 0) await killUnit(u, null);
    }
  }
}

async function endTurn() {
  if (state.busy || state.over || state.phase !== 'player') return;
  state.busy = true;
  clearSelection();
  await ventBurns('player');
  if (checkBattleEnd()) { state.busy = false; return; }
  state.phase = 'enemy';
  showBanner('ENEMY PHASE', 'The ash-born move…', 1250);
  sfx.enemyTurn();
  updatePanels();
  await sleep(1050);
  terrainPhaseEffects('enemy');
  for (const enemy of state.units.filter((u) => u.side === 'enemy' && u.hp > 0)) {
    if (state.over) break;
    const action = chooseEnemyAction(state.map, state.units, enemy, rng);
    const path = pathTo(action.range || movementRange(state.map, state.units, enemy), action.dest.x, action.dest.y);
    if (path && path.length > 1) await animateMove(enemy, path);
    if (action.target && action.target.hp > 0 && inRangeOf(enemy, action.target)) {
      state.movedThisTurn = path ? path.length - 1 : 0;
      await strike(enemy, action.target);
      if (action.target.hp > 0 && !CLASSES[action.target.cls].heal
          && inRangeOf(action.target, enemy) && !checkBattleEnd()) {
        await sleep(220);
        await strike(action.target, enemy, true);
      }
    }
    if (checkBattleEnd()) break;
    await sleep(230);
  }
  await ventBurns('enemy');
  state.busy = false;
  if (checkBattleEnd()) return;
  state.turn++;
  state.stats.turns++;
  state.phase = 'player';
  for (const u of state.squad) u.acted = false;
  terrainPhaseEffects('player');
  showBanner(`TURN ${state.turn}`, 'Player phase — the banner holds.', 1150);
  sfx.turn();
  const first = state.squad.find((u) => u.hp > 0);
  if (first) selectUnit(first);
  updatePanels();
}

function checkBattleEnd() {
  if (state.over || !state.started) return state.over;
  const leader = state.squad[0];
  const playersAlive = state.squad.some((u) => u.hp > 0);
  const enemiesAlive = state.units.some((u) => u.side === 'enemy' && u.hp > 0);
  const boss = state.units.find((u) => u.cls === 'vaulteater');
  if (!playersAlive || leader.hp <= 0) {
    state.over = true;
    showDefeat(leader.hp <= 0 ? 'Sera Vane has fallen, and the banner with her.' : 'The wardens are ash on the wind.');
    return true;
  }
  const won = state.map.win === 'boss' ? (boss && boss.hp <= 0) : !enemiesAlive;
  if (won) {
    state.over = true;
    if (state.battleIndex >= MAPS.length - 1) showVictory();
    else showIntermission();
    return true;
  }
  return false;
}

function statsHtml() {
  const s = state.stats;
  return `<div class="stats">
    <div><b>${s.turns + state.turn}</b>turns</div>
    <div><b>${s.kills}</b>foes felled</div>
    <div><b>${s.damage}</b>damage dealt</div>
    <div><b>${s.heals}</b>HP mended</div>
    <div><b>${s.lost}</b>wardens lost</div>
  </div>`;
}

function showIntermission() {
  sfx.victory();
  const rows = state.squad.map((u) =>
    `<tr><td style="color:${CLASSES[u.cls].color}">●</td><td>${u.name}</td><td>${CLASSES[u.cls].label}</td><td>Lv ${u.level}</td><td>${Math.max(0, u.hp)}/${u.maxHp} HP</td></tr>`).join('');
  showOverlay(`
    <h2>⚑ ${state.map.name.split('—')[1].trim()} — WON</h2>
    <div class="sub">The wardens rest by emberlight. Wounds mend, levels hold.</div>
    <table>${rows}</table>
    ${statsHtml()}
    <p>Next: <b>${MAPS[state.battleIndex + 1].name}</b> — ${MAPS[state.battleIndex + 1].objective}</p>
    <button class="start" id="ov-continue">March on →</button>`);
  el('ov-continue').onclick = () => { sfx.select(); startBattle(state.battleIndex + 1); };
}

function showVictory() {
  sfx.victory();
  showBanner('VICTORY', 'Gorath is ash. The Ember Vault breathes again.', 2600);
  showOverlay(`
    <h1>⚑ VICTORY</h1>
    <div class="sub">The Vault-Eater is slain and the Ember Vault is sealed once more.</div>
    <p>Sera plants the ashen banner in cooling cinder. Somewhere below,
    the vault's heart beats on — guarded, as it should be, by wardens.</p>
    ${statsHtml()}
    <p>Difficulty: <b>${DIFFICULTY[state.difficulty].label}</b> · Seed ${seed}</p>
    <button class="start" id="ov-restart">Play again</button>`);
  el('ov-restart').onclick = () => showTitle();
}

function showDefeat(reason) {
  sfx.defeat();
  showOverlay(`
    <h1 style="color:#e85a4a">THE BANNER FALLS</h1>
    <div class="sub">${reason}</div>
    <p>The ash settles over ${state.map.name.split('—')[1].trim()}. Another dawn, another banner.</p>
    ${statsHtml()}
    <button class="start" id="ov-retry">Try the campaign again</button>`);
  el('ov-retry').onclick = () => showTitle();
}

function showTitle() {
  state.over = false;
  clearSelection();
  let diff = state.difficulty;
  const render = () => {
    showOverlay(`
      <h1>ASHEN BANNER</h1>
      <div class="sub">Wardens of the Ember Vault — a turn-based tactics campaign in three battles</div>
      <p>Lead six wardens — sword, shield, lance, bow, ember and mend — across the ashen ford
      and the Cinderwood to the Ember Vault itself. Terrain is cover, forecasts are honest,
      and every counterattack is earned. If Sera falls, all falls.</p>
      <div class="diff-row">${Object.entries(DIFFICULTY).map(([k, d]) =>
        `<button class="diff ${k === diff ? 'sel' : ''}" data-diff="${k}">${d.label}<br><small>${d.desc}</small></button>`).join('')}
      </div>
      <button class="start" id="ov-start">⚑ Raise the banner</button>
      <p style="margin-top:10px;font-size:13px">Mouse or keyboard · H for help · seed ${seed} (add ?seed=N for a new fate)</p>`);
    document.querySelectorAll('[data-diff]').forEach((b) => {
      b.onclick = () => { diff = b.dataset.diff; sfx.select(); render(); };
    });
    el('ov-start').onclick = () => { sfx.turn(); newCampaign(diff); };
  };
  render();
}

function showHelp() {
  showOverlay(`
    <h2>How to play</h2>
    <div class="sub">Three battles. One banner. No second chances for Sera.</div>
    <table>
      <tr><td><b>Select</b></td><td>Click a warden (or Tab). Blue tiles are movement, red tiles are everywhere they could strike.</td></tr>
      <tr><td><b>Move</b></td><td>Click a blue tile — the dotted path previews the route. Undo (U) before acting.</td></tr>
      <tr><td><b>Attack</b></td><td>Hover an enemy for the forecast: damage, hit %, crit %, and their counterattack. Click to strike.</td></tr>
      <tr><td><b>Terrain</b></td><td>Cinderwood +2 Def/+20 evade · Hill +1 Def, ranged +10 hit · Wardstone +3 Def and heals · Ember vents burn.</td></tr>
      <tr><td><b>Abilities</b></td><td>Lancer charges (+3 after 4+ tiles) · Pyromancer splashes · Bulwark shields neighbours · Mender heals · Archer crits from high ground.</td></tr>
      <tr><td><b>Keys</b></td><td>Arrows/WASD + Enter · Tab next unit · E end turn · Space wait · Esc cancel · M mute · P pause</td></tr>
    </table>
    <button class="start" id="ov-close">Back to the battle</button>`);
  el('ov-close').onclick = () => { hideOverlay(); if (!state.started) showTitle(); };
}

// ---------- panels ----------
function unitCardHtml(u) {
  if (!u) return '<div class="unit-name">No unit selected</div><div class="ability">Click a warden to command them, or any unit to inspect it.</div>';
  const c = CLASSES[u.cls];
  const frac = Math.max(0, u.hp / u.maxHp);
  return `
    <div class="unit-head"><span class="unit-name" style="color:${c.color}">${u.name}</span>
    <span class="unit-class">${c.label} · Lv ${u.level}${u.side === 'player' ? ` · XP ${u.xp}` : ''}</span></div>
    <div class="hpbar ${u.side === 'enemy' ? 'enemy' : frac < 0.32 ? 'low' : ''}"><div style="width:${frac * 100}%"></div></div>
    <div style="font-size:13px">HP <b>${Math.max(0, u.hp)} / ${u.maxHp}</b> · ${c.weapon} · Range ${c.range[0]}–${c.range[1]}${u.acted && u.side === 'player' ? ' · <i>acted</i>' : ''}</div>
    <div class="stat-grid">
      <span>Atk <b>${u.atk}</b></span><span>Def <b>${u.def}</b></span><span>Move <b>${c.mov}</b></span><span>Skill <b>${u.skl}</b></span>
      <span>Speed <b>${u.spd}</b></span><span>Side <b>${u.side === 'player' ? 'Wardens' : 'Ash-born'}</b></span>
    </div>
    <div class="ability">${c.ability}</div>`;
}

function updatePanels() {
  el('battle-name').textContent = state.map.name;
  el('turn-info').textContent = `Turn ${state.turn}`;
  const phaseEl = el('phase-info');
  phaseEl.textContent = state.over ? 'BATTLE OVER' : state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  phaseEl.className = state.phase === 'player' ? 'phase-player' : 'phase-enemy';
  const foes = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  el('objective').textContent = `Objective: ${state.map.objective} (${foes} foes remain)`;
  const hovered = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  el('unit-card').innerHTML = unitCardHtml(hovered || state.selected);
  if (state.hover) {
    const terr = terrainAt(state.map, state.hover.x, state.hover.y);
    el('terrain-card').innerHTML = `<b>${terr.name}</b> — ${terr.desc}`;
  } else {
    el('terrain-card').innerHTML = '<b>Terrain</b> — hover a tile: woods and wardstones are cover, vents burn.';
  }
  // damage forecast for the hovered / staged target
  const fc = el('forecast');
  const sel = state.selected;
  const target = state.forecastUnit && state.forecastUnit.hp > 0 ? state.forecastUnit
    : (hovered && sel && state.targets.has(hovered.id) ? hovered : null);
  if (sel && target && sel.side === 'player') {
    const f = forecast(state.map, state.units, sel, target, sel.x, sel.y, state.movedThisTurn);
    fc.innerHTML = `<h3>⚔ FORECAST — ${sel.name} → ${target.name}</h3>
      <div class="fc-row"><span>Damage</span><b>${f.dmg}${f.kills ? ' <span class="kill">— lethal!</span>' : ''}</b></div>
      <div class="fc-row"><span>Hit / Crit</span><b>${f.hit}% / ${f.crit}%</b></div>
      <div class="fc-row"><span>${target.name} HP</span><b>${target.hp} → ${Math.max(0, target.hp - f.dmg)}</b></div>
      <div class="fc-row"><span>Counter</span><b>${f.counter ? `${f.counter.dmg} dmg · ${f.counter.hit}% hit` : 'none'}</b></div>
      ${CLASSES[sel.cls].splash ? '<div class="fc-row"><span>Emberburst</span><b>splashes neighbours</b></div>' : ''}
      <div style="font-size:12px;color:#d9bd8f">Click the enemy to strike.</div>`;
    fc.classList.remove('hidden');
  } else if (sel && hovered && state.healTargets.has(hovered.id)) {
    fc.innerHTML = `<h3>✚ MEND — ${sel.name} → ${hovered.name}</h3>
      <div class="fc-row"><span>Heals</span><b>${Math.min(CLASSES[sel.cls].heal, hovered.maxHp - hovered.hp)} HP</b></div>
      <div style="font-size:12px;color:#d9bd8f">Click the ally to mend.</div>`;
    fc.classList.remove('hidden');
  } else fc.classList.add('hidden');
  el('btn-end').disabled = state.busy || state.over || state.phase !== 'player' || !state.started;
  el('btn-undo').disabled = !state.undo || state.busy;
  el('btn-wait').disabled = !sel || sel.side !== 'player' || sel.acted || state.busy || state.phase !== 'player';
  el('roster').innerHTML = state.squad.map((u) => `
    <div class="roster-row ${u.hp <= 0 ? 'dead' : u.acted ? 'acted' : ''}" data-unit="${u.id}">
      <span class="roster-dot" style="background:${CLASSES[u.cls].color}"></span>
      ${u.name} <span style="color:#c9ab7a">${CLASSES[u.cls].label} Lv${u.level}</span>
      <span class="roster-hp">${Math.max(0, u.hp)}/${u.maxHp}</span>
    </div>`).join('');
  document.querySelectorAll('[data-unit]').forEach((row) => {
    row.onclick = () => {
      const u = state.squad.find((s) => s.id === Number(row.dataset.unit));
      if (u && u.hp > 0 && !state.busy && state.phase === 'player') { sfx.select(); selectUnit(u); }
    };
  });
}

// ---------- input ----------
function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / TILE);
  const y = Math.floor((ev.clientY - rect.top) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

async function clickTile(x, y) {
  if (state.busy || state.over || !state.started || state.phase !== 'player') return;
  if (!el('overlay').classList.contains('hidden')) return;
  const clicked = unitAt(state.units, x, y);
  const sel = state.selected;
  if (sel && clicked && state.targets.has(clicked.id)) { await doAttack(sel, clicked); return; }
  if (sel && clicked && state.healTargets.has(clicked.id)) { await doHeal(sel, clicked); return; }
  if (sel && state.range && state.range.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
    await moveSelectedTo(x, y);
    return;
  }
  if (clicked) { sfx.select(); selectUnit(clicked); return; }
  if (sel && sel.side === 'player' && !sel.acted && x === sel.x && y === sel.y) return;
  clearSelection();
}

canvas.addEventListener('mousemove', (ev) => {
  const tile = tileFromEvent(ev);
  state.hover = tile;
  state.keyboardMode = false;
  if (tile && state.selected && state.range && state.range.has(key(tile.x, tile.y))) {
    state.path = pathTo(state.range, tile.x, tile.y);
  } else state.path = null;
  updatePanels();
});
canvas.addEventListener('mouseleave', () => { state.hover = null; state.path = null; updatePanels(); });
canvas.addEventListener('click', (ev) => {
  const tile = tileFromEvent(ev);
  if (tile) { state.cursor = tile; clickTile(tile.x, tile.y); }
});
canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (state.undo) undoMove(); else clearSelection();
});

function undoMove() {
  if (!state.undo || state.busy) return;
  const { unit, x, y } = state.undo;
  unit.x = x; unit.y = y; unit.px = x * TILE + 32; unit.py = y * TILE + 56;
  state.undo = null;
  sfx.select();
  selectUnit(unit);
  log(`${unit.name} steps back. Move undone.`);
}

el('btn-end').onclick = () => endTurn();
el('btn-undo').onclick = () => undoMove();
el('btn-wait').onclick = () => {
  if (state.selected && !state.busy) { log(`${state.selected.name} waits.`); finishUnit(state.selected); }
};
el('btn-help').onclick = () => showHelp();
el('btn-mute').onclick = () => {
  setMuted(!isMuted());
  el('btn-mute').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
};
el('btn-pause').onclick = () => {
  state.paused = !state.paused;
  el('btn-pause').textContent = state.paused ? '▶ Resume' : '❚❚ Pause';
};

document.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { showHelp(); return; }
  if (k === 'm') { el('btn-mute').click(); return; }
  if (k === 'p') { el('btn-pause').click(); return; }
  if (!el('overlay').classList.contains('hidden')) return;
  if (k === 'escape') { if (state.undo) undoMove(); else clearSelection(); return; }
  if (k === 'e') { endTurn(); return; }
  if (k === 'u') { undoMove(); return; }
  if (k === 'tab') {
    ev.preventDefault();
    const ready = state.squad.filter((u) => u.hp > 0 && !u.acted);
    if (ready.length) {
      const idx = ready.indexOf(state.selected);
      const next = ready[(idx + 1) % ready.length];
      state.cursor = { x: next.x, y: next.y };
      sfx.select(); selectUnit(next);
    }
    return;
  }
  if (k === ' ') {
    ev.preventDefault();
    if (state.selected && !state.busy && state.phase === 'player') finishUnit(state.selected);
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    ev.preventDefault();
    state.keyboardMode = true;
    state.cursor.x = Math.max(0, Math.min(COLS - 1, state.cursor.x + dirs[k][0]));
    state.cursor.y = Math.max(0, Math.min(ROWS - 1, state.cursor.y + dirs[k][1]));
    state.hover = { ...state.cursor };
    if (state.selected && state.range && state.range.has(key(state.cursor.x, state.cursor.y))) {
      state.path = pathTo(state.range, state.cursor.x, state.cursor.y);
    } else state.path = null;
    updatePanels();
    return;
  }
  if (k === 'enter') clickTile(state.cursor.x, state.cursor.y);
});

// ---------- render loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastT);
  lastT = now;
  if (!state.frozen && !state.paused) {
    for (const f of state.floaters) { f.y += f.vy * dt / 1000; f.life -= dt / 1000; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const p of state.particles) {
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
      p.vy += 260 * dt / 1000; p.life -= dt / 1000;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 260);
  }
  drawBoard(ctx, state, state.frozen ? 4200 : now);
  requestAnimationFrame(frame);
}

// ---------- screenshot staging (?scene=...) ----------
// Each scene is a real game state built with the same units, rules and
// overlays as play; only the clock is frozen so the shot is stable.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x * TILE + 32; unit.py = y * TILE + 56;
  if (hp !== undefined) unit.hp = hp;
}
function stageScene(name) {
  state.started = true;
  if (name === 'title') {
    newCampaign('warden');
    hideBanner();
    showTitle();
    return;
  }
  if (name === 'cover') {
    newCampaign('warden');
    hideBanner();
    state.turn = 3;
    const [sera, bram, ilka, fen, odile, maud] = state.squad;
    place(sera, 5, 4, 26); place(bram, 6, 5, 34); place(ilka, 6, 4, 27);
    place(fen, 4, 3, 23); place(odile, 4, 5, 19); place(maud, 3, 4, 24);
    sera.level = 2; ilka.level = 2;
    const foes = state.units.filter((u) => u.side === 'enemy');
    place(foes[0], 7, 4, 14); place(foes[1], 9, 3, 20); place(foes[2], 9, 6, 17);
    place(foes[3], 10, 5, 16); place(foes[4], 11, 2, 17); place(foes[5], 8, 7, 20);
    place(foes[6], 10, 8, 12); place(foes[7], 12, 6, 17);
    bram.acted = true;
    selectUnit(ilka);
    state.path = pathTo(state.range, 6, 6);
    state.hover = { x: 7, y: 4 };
    // forecast staged from Ilka's charge position beside the bridge husk
    state.forecastUnit = foes[0];
    state.movedThisTurn = 4;
    log('Ilka Renn charges the bridge — forecast ready.', 'sys');
    log('Fen Aurel hits Ash Husk for 9. Ash Husk HP 11/20.', 'good');
    log('The wardstone mends Odile Pyre for 4.', 'good');
    updatePanels();
    return;
  }
  if (name === 'enemy') {
    newCampaign('warden');
    startBattle(1);
    hideBanner();
    state.turn = 4;
    state.phase = 'enemy';
    const [sera, bram, ilka, fen, odile, maud] = state.squad;
    place(sera, 6, 4, 21); place(bram, 7, 5, 29); place(ilka, 5, 6, 18);
    place(fen, 4, 3, 23); place(odile, 5, 4, 15); place(maud, 4, 5, 24);
    sera.level = 3; odile.level = 2; bram.level = 2;
    const foes = state.units.filter((u) => u.side === 'enemy');
    place(foes[0], 7, 3, 9); place(foes[1], 8, 4, 13); place(foes[2], 9, 2, 18);
    place(foes[3], 9, 5, 27); place(foes[4], 8, 6, 20); place(foes[5], 11, 7, 17);
    place(foes[6], 6, 7, 16); place(foes[7], 11, 3, 20);
    place(foes[8], 12, 5, 18); place(foes[9], 10, 8, 11);
    clearSelection();
    state.hover = { x: 8, y: 4 };
    // Odile's Emberburst mid-explosion over the clustered ash-born
    burst(8 * TILE + 32, 4 * TILE + 30, '#ff9a3d', 70, 230);
    for (let i = 0; i < 14; i++) state.particles.push({ x: 8 * TILE + 32 + (rng() - 0.5) * 90, y: 4 * TILE + 26 + (rng() - 0.5) * 70, vx: 0, vy: -30, r: 7 + rng() * 9, color: i % 2 ? '#ff9a3d' : '#ffd23d', life: 1.2 });
    burst(8 * TILE + 32, 4 * TILE + 30, '#ffd23d', 24, 130);
    burst(9 * TILE + 32, 5 * TILE + 30, '#ff7a4a', 18, 120);
    state.floaters.push(
      { x: 8 * TILE + 32, y: 4 * TILE - 6, text: '13 CRIT!', color: '#ffd23d', size: 27, life: 1.4, vy: 0 },
      { x: 9 * TILE + 32, y: 5 * TILE - 2, text: '6', color: '#ffb45e', size: 20, life: 1.4, vy: 0 },
      { x: 7 * TILE + 32, y: 3 * TILE - 2, text: '7', color: '#ffb45e', size: 20, life: 1.4, vy: 0 },
      { x: 6 * TILE + 32, y: 4 * TILE - 8, text: 'LEVEL 3!', color: '#ffd23d', size: 22, life: 1.4, vy: 0 },
    );
    showBanner('ENEMY PHASE', 'The ash-born move…', 99999);
    log('Odile Pyre’s Emberburst splashes Cinder Brute for 6.', 'good');
    log('Sera Vane reaches level 3! +3 HP, +1 Atk.', 'good');
    log('Stinger hits Ilka Renn for 7. Ilka Renn HP 18/27.', 'bad');
    updatePanels();
    return;
  }
  if (name === 'victory') {
    newCampaign('warden');
    startBattle(2);
    hideBanner();
    state.turn = 9;
    const [sera, bram, ilka, fen, odile, maud] = state.squad;
    place(sera, 7, 3, 18); place(bram, 6, 4, 22); place(ilka, 8, 4, 14);
    place(fen, 5, 6, 23); place(odile, 9, 6, 12); place(maud, 7, 5, 24);
    sera.level = 5; bram.level = 4; ilka.level = 4; fen.level = 4; odile.level = 5; maud.level = 3;
    for (const u of state.units.filter((e) => e.side === 'enemy')) { u.hp = 0; u.px = -200; u.py = -200; }
    state.stats = { damage: 412, kills: 29, lost: 1, turns: 21, heals: 96 };
    state.over = true;
    clearSelection();
    burst(7 * TILE + 32, 2 * TILE + 30, '#ffd23d', 36, 170);
    showVictory();
    updatePanels();
    return;
  }
  newCampaign('warden');
}

if (scene) stageScene(scene);
else {
  // Title over the first battlefield, deployment visible behind the panel.
  state.squad = SQUAD.map((s) => makeUnit(s.cls, s.name, 'player', 0, 0));
  startBattle(0);
  state.started = false;
  hideBanner();
  showTitle();
}
updatePanels();
window.__ashen = state; // console/debug handle for play-testing
requestAnimationFrame(frame);
