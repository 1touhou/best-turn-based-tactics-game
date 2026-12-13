[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) [![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/1touhou/best-turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) [![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/1touhou/best-turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ashen Banner — Wardens of the Ember Vault

A complete turn-based tactics campaign in the browser: lead six wardens — sword,
shield, lance, bow, ember and mend — across three hand-built battles (the Ashen
Ford, the Cinderwood Ambush, and the Ember Vault itself) against the ash-born.
Static files only, no build step, no network: open `game/index.html` in desktop
Chrome and play offline with keyboard and mouse.

## How to play

- **Select** a warden: blue tiles are movement range, red tiles are everywhere
  they could strike from. The dotted line previews the exact path.
- **Move** by clicking a blue tile; **undo** (U) any move before acting.
- **Attack**: hover an enemy for the honest forecast — damage, hit %, crit %,
  and the counterattack you will eat — then click to strike. Misses and crits
  are announced, never hidden.
- **Terrain matters**: Cinderwood gives +2 Def / +20 evade, hills give ranged
  units +10 hit, wardstones heal, ember vents burn whoever ends a turn on them,
  and blackwater forces the fight onto one bridge.
- **Abilities combine**: the Lancer charges (+3 after moving 4+ tiles), the
  Pyromancer's Emberburst splashes neighbours, the Bulwark shields adjacent
  allies, the Archer crits from high ground, the Mender heals, and the Warden
  leader hits harder beside an ally. If Sera falls, the campaign falls.
- **Campaign**: XP, levels and wounds carry between battles; three
  difficulties; `?seed=N` for a reproducible fate. Keys: Tab next unit,
  Arrows/WASD + Enter, E end turn, Space wait, Esc cancel, H help, M mute, P pause.

## Features

- 14×10 grid, 6 player classes vs 6 enemy types including a boss, sensible
  enemy AI (focuses the wounded and the soft, keeps ranged distance, uses cover)
- Movement/attack overlays, path preview, damage forecast with counterattack,
  hit/crit rolls, splash damage, healing, level-ups, battle log, roster panel
- Animated moves, lunges, projectiles, particles, floating combat text,
  phase banners, synthesized WebAudio SFX (no audio files)
- Title, help, intermission, victory/defeat screens with campaign stats;
  `?scene=cover|title|enemy|victory` stages real game states for screenshots

## Source layout

- `game/index.html` + `game/style.css` — page shell and panel styling
- `game/src/data.js` — terrain, classes, difficulties, the three maps
- `game/src/engine.js` — seeded RNG, Dijkstra movement, forecasts, enemy AI
- `game/src/render.js` — canvas terrain art, unit silhouettes, overlays, effects
- `game/src/audio.js` — synthesized sound effects
- `game/src/main.js` — game state, campaign flow, input, panels, overlays
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  (`MAKEFUN_OUTPUT_DIR` locally) and writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed; all art, names and sounds are original and drawn/synthesized in code.
