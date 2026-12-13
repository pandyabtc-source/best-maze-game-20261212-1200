[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/pandyabtc-source/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/pandyabtc-source/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# Lantern Maze — an original torchlit maze game

An original maze game that plays offline in a desktop browser from its own files. You carry a lantern through a seeded maze: torchlight and war fog reveal only what you have explored, the minimap fills in as you go, and the run is timed and counted.

- **Seeded mazes**: every seed deals a new maze with its own route, gems, keys, locked doors and traps.
- **Light and fog**: the lantern lights a small circle around you; explored ground stays on the minimap, the rest stays dark.
- **Timed and counted**: the HUD tracks time, steps, gems, keys and your best run; traps cost +4 seconds, levels get harder as you climb.
- **Play**: WASD or arrow keys to move, or click to pathfind. Synthesized WebAudio sound effects, zero network requests.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library. All art, sounds and names are original; no borrowed assets, no borrowed code, no network requests.
