// data.js — terrain, unit classes and the three campaign maps of Ashen Banner.
// Everything balance-related lives here so engine.js and render.js stay generic.

export const COLS = 14;
export const ROWS = 10;
export const TILE = 64;

// Terrain: move cost to enter (99 = impassable), defence bonus, evade bonus,
// and a one-line description shown in the terrain card.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, def: 0, evade: 0, desc: 'Open ash. No cover.' },
  'r': { name: 'Old Road', cost: 1, def: 0, evade: 0, desc: 'Cracked flagstones. Fast going.' },
  'f': { name: 'Cinderwood', cost: 2, def: 2, evade: 20, desc: 'Charred pines. +2 Def, +20 evade, slow.' },
  'h': { name: 'Ember Hill', cost: 2, def: 1, evade: 10, desc: 'High ground. +1 Def, +10 evade, +10 hit for ranged.' },
  'F': { name: 'Wardstone', cost: 1, def: 3, evade: 15, heal: 4, desc: 'A warded shrine. +3 Def, +15 evade, heals 4 HP each turn.' },
  '=': { name: 'Stone Bridge', cost: 1, def: 0, evade: 0, desc: 'The only dry crossing.' },
  '~': { name: 'Blackwater', cost: 99, def: 0, evade: 0, desc: 'Silt-black river. Impassable.' },
  '#': { name: 'Ruined Wall', cost: 99, def: 0, evade: 0, desc: 'Fallen masonry. Impassable.' },
  'e': { name: 'Ember Vent', cost: 1, def: 0, evade: 0, burn: 3, desc: 'Cracked crust over fire. Burns for 3 HP at turn end.' },
};

// Unit classes. range is [min, max] in Manhattan tiles; splash = AoE radius for
// the pyromancer; heal = HP restored by the mender instead of attacking.
export const CLASSES = {
  warden:    { label: 'Warden',     hp: 30, atk: 14, def: 7, skl: 9,  spd: 7,  mov: 5, range: [1, 1], weapon: 'Emberbrand',   color: '#ffb45e', ability: 'Leader. If Sera falls, the banner falls. +10 hit beside an ally (Bond).' },
  bulwark:   { label: 'Bulwark',    hp: 38, atk: 12, def: 10, skl: 6, spd: 4,  mov: 4, range: [1, 1], weapon: 'Tower Maul',   color: '#9fd3f5', ability: 'Aegis: adjacent allies take −2 damage.' },
  lancer:    { label: 'Lancer',     hp: 27, atk: 13, def: 6, skl: 8,  spd: 10, mov: 7, range: [1, 1], weapon: 'Ash Lance',    color: '#b7e26b', ability: 'Charge: +3 damage after moving 4+ tiles.' },
  archer:    { label: 'Archer',     hp: 23, atk: 12, def: 4, skl: 11, spd: 9,  mov: 5, range: [2, 3], weapon: 'Yew Longbow',  color: '#7fe0c3', ability: 'Deadeye: +15 crit from a hill or wardstone.' },
  pyromancer:{ label: 'Pyromancer', hp: 22, atk: 15, def: 3, skl: 8,  spd: 6,  mov: 5, range: [1, 2], weapon: 'Cinder Staff', color: '#ff8a4a', splash: 1, ability: 'Emberburst: hits the target and every foe beside it for half.' },
  mender:    { label: 'Mender',     hp: 24, atk: 8,  def: 5, skl: 7,  spd: 8,  mov: 5, range: [1, 2], weapon: 'Mending Rod',  color: '#ffd9ec', heal: 14, ability: 'Mend: restore 14 HP to an ally within 2 tiles.' },
  husk:      { label: 'Ash Husk',   hp: 20, atk: 11, def: 3, skl: 5,  spd: 5,  mov: 4, range: [1, 1], weapon: 'Rust Blade',   color: '#b8a88f', ability: 'A warden of the old vault, hollowed by ash.' },
  stinger:   { label: 'Stinger',    hp: 16, atk: 12, def: 2, skl: 10, spd: 12, mov: 6, range: [1, 1], weapon: 'Glass Sting',  color: '#d16ad1', ability: 'Fast and fragile. Hunts the wounded.' },
  spitter:   { label: 'Spitter',    hp: 17, atk: 11, def: 2, skl: 8,  spd: 6,  mov: 4, range: [2, 3], weapon: 'Bile Sacs',    color: '#a8c256', ability: 'Lobs bile from 2–3 tiles. Cannot counter up close.' },
  brute:     { label: 'Cinder Brute', hp: 34, atk: 15, def: 6, skl: 4, spd: 3, mov: 4, range: [1, 1], weapon: 'Slag Fist',    color: '#e2704a', ability: 'Slow, huge, hits like a falling chimney.' },
  acolyte:   { label: 'Ash Acolyte', hp: 18, atk: 14, def: 2, skl: 7, spd: 6,  mov: 5, range: [1, 2], weapon: 'Hex Censer',   color: '#8a7fe0', ability: 'Burns the faithful and the faithless alike.' },
  vaulteater:{ label: 'Vault-Eater', hp: 54, atk: 17, def: 8, skl: 8, spd: 5,  mov: 5, range: [1, 1], weapon: 'Maw of Cinders', color: '#ff4a3d', ability: 'Gorath, who ate the Ember Vault’s heart. Slay him to end it.' },
};

export const SQUAD = [
  { cls: 'warden', name: 'Sera Vane' },
  { cls: 'bulwark', name: 'Bram Holt' },
  { cls: 'lancer', name: 'Ilka Renn' },
  { cls: 'archer', name: 'Fen Aurel' },
  { cls: 'pyromancer', name: 'Odile Pyre' },
  { cls: 'mender', name: 'Maud Wren' },
];

export const DIFFICULTY = {
  story:  { label: 'Story',     enemyAtk: -2, enemyHp: -4, desc: 'A gentler ash.' },
  warden: { label: 'Warden',    enemyAtk: 0,  enemyHp: 0,  desc: 'The intended trial.' },
  ember:  { label: 'Emberhard', enemyAtk: 2,  enemyHp: 6,  desc: 'The vault fights back.' },
};

// Three battles. Map rows use the TERRAIN legend; spawns are [class, x, y].
export const MAPS = [
  {
    name: 'Battle I — The Ashen Ford',
    objective: 'Rout every ash husk. Hold the bridge, use the Cinderwood.',
    win: 'rout',
    rows: [
      '....ff..~.f...',
      '..f.....~..h..',
      '....h...~.....',
      '.ff.....~..f..',
      '....rr====rr..',
      '..f...r.~...f.',
      '......r.~.h...',
      '.h....r.~.....',
      '...ff...~..f..',
      '....F...~.....',
    ],
    playerSpawns: [[1, 4], [2, 5], [1, 3], [0, 6], [0, 2], [0, 4]],
    enemies: [
      ['husk', 10, 4], ['husk', 11, 3], ['husk', 11, 6], ['stinger', 12, 5],
      ['spitter', 12, 2], ['husk', 9, 7], ['stinger', 10, 8], ['spitter', 13, 7],
    ],
  },
  {
    name: 'Battle II — Cinderwood Ambush',
    objective: 'Rout the ambush. The wardstone heals — fight around it.',
    win: 'rout',
    rows: [
      'ff....f...ff..',
      'f..h....f...f.',
      '...ff..F...h..',
      '.f....ff....f.',
      '....h....##...',
      '..ff....f.#e..',
      '.f...ee...f...',
      '....f....ff.h.',
      'h..f...f......',
      '..f....h...ff.',
    ],
    playerSpawns: [[1, 4], [2, 5], [1, 3], [0, 6], [0, 2], [0, 4]],
    enemies: [
      ['stinger', 6, 1], ['husk', 8, 3], ['acolyte', 10, 2], ['brute', 11, 5],
      ['husk', 9, 6], ['spitter', 12, 8], ['stinger', 7, 8], ['husk', 12, 3],
      ['acolyte', 13, 6], ['husk', 10, 8],
    ],
  },
  {
    name: 'Battle III — The Ember Vault',
    objective: 'Slay Gorath, the Vault-Eater. Sera must survive.',
    win: 'boss',
    rows: [
      '..#....FF...#.',
      '..#..e....e#..',
      '....##..##....',
      '.f..........f.',
      '....h....h....',
      '..e....FF...e.',
      '....##..##....',
      '.f..........f.',
      '....h.rr.h....',
      '......rr......',
    ],
    playerSpawns: [[6, 9], [5, 8], [7, 9], [4, 9], [8, 9], [6, 8]],
    enemies: [
      ['vaulteater', 7, 1], ['brute', 5, 3], ['brute', 9, 3], ['acolyte', 3, 1],
      ['acolyte', 10, 1], ['husk', 4, 4], ['husk', 10, 4], ['spitter', 2, 6],
      ['spitter', 12, 6], ['stinger', 6, 5], ['stinger', 8, 5],
    ],
  },
];
