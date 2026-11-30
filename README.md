# Pond Fishing (working title)

A cozy third-person fishing game where you reel fish in by scrolling your mouse wheel to the beat.
Built with Vite and Three.js. All the art is procedural and all the sound is synthesized, so there are no asset files.

![Golden hour on the dock](docs/screenshots/golden-hour-dock.jpg)

| Reeling to the beat | Night at the pond |
| --- | --- |
| ![Reeling](docs/screenshots/reeling.jpg) | ![Night](docs/screenshots/night.jpg) |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Walk (on the dock and in the clearing) / row the boat |
| `Shift` | Jog |
| Hold left click | Charge a cast; release to throw (the gold zone is a perfect cast) |
| Left click | Hook the fish when the bobber dunks. Clicking during nibbles spooks it |
| Scroll ↓ / ↑ | Hit the reel notes: teal = scroll down, orange = scroll up (give line) |
| `Q` / `E` (or `← →`, right-drag) | Look left / right |
| Scroll (when not reeling) | Zoom |
| `F` | Talk to Gil (shop), board the rowboat, step onto the dock |
| `Tab` / `M` / `Esc` | Fish log / world map (after buying the boat) / menu |

## How it plays

- **Cast, wait, hook.** A fish's shadow swims up to the bobber, nibbles a few times, then pulls it under. Click on the big dip.
- **Reel to the rhythm.** Notes slide into the ring in time with the music. Hits reel the fish in. Misses add line tension, and if tension maxes out the line snaps.
  When a fish **runs** (orange zone), scroll up to give it line.
- **Rarity comes from distance.** Fish farther from shore are rarer. Bubbling hotspots and nighttime (catfish!) improve the odds.
- **Gear (Gil's Bait & Tackle):** the rod sets cast range, the reel sets the timing window, the line sets snap resistance, and the lure changes what bites.
- **Rowboat ($300):** paddle anywhere on the pond, reach the deep middle (Old Whiskers lives there), and unlock the world map.
  Other map areas (Lake, River, Coast, Ocean) are placeholders that show their unlock requirements.
- Progress saves to `localStorage`. You can reset it from the menu.

## Project layout

```
src/
  main.js            game loop, wiring, interactions, save hooks
  camera.js          third-person rig (follow / reel / showcase / boat)
  input.js           keyboard + mouse; wheel notches -> discrete ticks
  audio.js           WebAudio synth: sfx, ambience, idle music, reel groove
  save.js            localStorage persistence
  world/             terrain, water shader, sky + stars, props, dock + shack,
                     particles, ambient life, day/night palettes
  actors/            character builder, player controller, rowboat
  fishing/           cast/bite state machine, rhythm minigame, rod, fish models
  data/              fish species + fight tuning, gear, map areas
  ui/                HUD, panels (shop, map, fish log, pause, title), icons
scripts/
  check-terrain.mjs  prints heights/depths at key spots
  sim-difficulty.mjs Monte-Carlo catch rates per rarity, gear and skill level
```

### Tuning difficulty

`node scripts/sim-difficulty.mjs 40` simulates players with human-like timing error fighting every rarity tier.
The knobs are `FIGHT` in `src/data/fish.js`, the timing windows in `src/fishing/rhythm.js`, and gear stats in `src/data/gear.js`.

### Debug hooks (dev console)

`__game.step(seconds)` advances the simulation, `__game.debugView(px,py,pz, tx,ty,tz)` renders from any angle,
`__game.dayT = 0.8` jumps to night, and `__game.save.data.money = 1000` gives test money.
