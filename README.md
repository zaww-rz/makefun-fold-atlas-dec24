# FOLD ATLAS — fold distant districts beside you: 12 districts, 288 landmarks, 4,608 delivery routes

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/zaww-rz/makefun-fold-atlas-dec24/rank.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/zaww-rz/makefun-fold-atlas-dec24/reward.svg)](https://make.fun/c/best-open-world-game-20261224-0000)

The atlas is paper. **Press F and the district you need folds beside you** —
a whole district of the open world creases over like a page, landing next to
yours with its landmarks, buildings, traffic and people. Walk or drive across
the glowing fold crease, deliver the parcel, and fold the next district.

## The world

- **12 districts**, each with its own biome and palette: Ember Quay harbor,
  Neon Bazaar, Frostfall Row, Sunbaked Mesa, Clockwork Heights, Lantern
  Canal, Starfall Observatory and more.
- **288 named landmarks** (24 per district): clock towers, lighthouses,
  windmills, airship docks, grand markets, observatories…
- **4,608 delivery routes**: every landmark curates 16 onward routes to
  landmarks in other districts; quests chain through the real catalog.
- Cross the world **on foot or by vehicle** (E to drive; fuel refills at
  landmarks), with pedestrians, traffic, a day cycle and procedural audio.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrows | Walk and drive (Shift to run) |
| **F** | **Fold the target district beside you** (3 charges, recharge at landmarks) |
| E | Enter / leave a vehicle |
| M | Atlas map (shows the folded district moved) |
| N | Sound on/off |

Pick up a parcel at the ★ landmark, deliver it across the atlas — folding is
the fast route, the long road always works. Deliver 8 parcels to complete
the atlas; score rewards long routes and fast finishes.

## Run it

```sh
node serve.ts          # http://localhost:8080
node test.mjs          # counts, fold adjacency, quest chain, caps
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in bundle + dossier
```

Static files only, no network, no build step. Canvas 2D, fixed 1/60 timestep,
seeded procedural world (`?seed=`), screenshot staging via `?shot=cover|map|quest|drive`.

## Layout

- `game/src/world-data.js` — districts, landmarks, the 4,608-route catalog
- `game/src/fold-mechanics.js` — the paper fold transform and charges
- `game/src/quest-system.js` — delivery quest chain and scoring
- `game/src/render-world.js` — layered districts, buildings, route, crease
- `game/src/render-hud-map.js` — HUD, minimap, full atlas map
- `game/src/audio-synth.js` — procedural WebAudio
- `game/src/main-game.js` — loop, input, vehicles, traffic, state hook

MIT licensed. Original idea, art, names and sounds.
