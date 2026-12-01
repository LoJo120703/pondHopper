# Pond Hopper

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
| `W A S D` | Walk (on the dock and in the clearing) / row or drive the boat |
| `Shift` | Jog |
| Hold left click | Charge a cast; release to throw (the gold zone is a perfect cast) |
| Left click | Hook the fish when the bobber dunks. Clicking during nibbles spooks it |
| Scroll ↓ / ↑ | Hit the reel notes: teal = scroll down, orange = scroll up (give line). Keep scrolling down through **hold** notes; hit **double** notes twice, fast |
| `Q` / `E` (or `← →`, right-drag) | Look left / right |
| `R` | Drop / lift the anchor (Bramble River) |
| Scroll (when not reeling) | Zoom |
| `F` | Talk to the shopkeeper (Gil / Bea / Wren), board the boat, step onto the dock, wade in at a gravel bar |
| `I` | Tackle box: swap any rod, reel, line, lure or engine you own, anywhere (not while the line is out) |
| `Tab` / `M` / `Esc` | Fish log / world map (after buying the boat) / menu |
| `Ctrl + Shift + D` | Toggle dev mode (password prompt) |

## How it plays

- **Cast, wait, hook.** A fish's shadow swims up to the bobber, nibbles a few times, then pulls it under. Click on the big dip.
- **Reel to the rhythm.** Notes slide into the ring in time with the music. Hits reel the fish in. Misses add line tension, and if tension maxes out the line snaps.
  When a fish **runs** (orange zone), scroll up to give it line.
- **Big fish fight back.** Rarer fish only feel part of your reel and line bonus, so gear helps but can't buy a legendary.
  Rare, epic and legendary fish also **surge** near the end of the fight (the red marker on the progress bar): the tempo jumps,
  they run more, and misses hurt more.
- **Rarity comes from distance.** Fish farther from shore are rarer. Bubbling hotspots and nighttime (catfish!) improve the odds.
- **Gear (Gil's Bait & Tackle):** the rod sets cast range, the reel sets the timing window, the line sets snap resistance, and the lure changes what bites.
- **Rowboat ($300):** paddle anywhere on the pond, reach the deep middle (Old Whiskers lives there), and unlock the world map.
- **Lake Mirren:** buy the Jon Boat from Gil ($1,200), then pay the $1,500 permit on the world map. You start on an island campsite
  with a short dock and **Bea's Marina**, which sells a gear tier above Gil's plus outboard engines.
  - **Five zones**, each with its own fish: Island Shallows, Weed Bay, Rocky Point, Open Water and the Deep Channel.
    Ten new species, including **Old Mirra**, a legendary that only bites in the deepest part of the channel.
  - **Boats and engines (Bea's Boats and Engines tabs):** the jon boat comes with a 5 HP tiller outboard and takes up to 15 HP.
    The **Bass Boat** ($4,500) is a metal-flake fibreglass boat with casting decks, a console and a steering wheel. It takes up to 60 HP.
    Engines go from 5 to 60 HP (13 to 41 mph), carry over to any boat that fits them, and the outboard's cowling takes the engine's colour.
    Buying a bigger boat fits the biggest engine you own. The rowboat stays at the pond.
  - **Topwater Plug ($420 at Bea's):** a cast with this lure doesn't sit still. Each scroll-down pops it toward you with a splash.
    A steady pop (about two a second) draws fish in fastest, while spamming it or letting it sit barely works. Strikes skip the nibbles and the fish
    blows up on the surface, so click (or keep scrolling) to set the hook. Bass, pike and pickerel love it. If you work it back into the shallows, it reels in.
  - **New note types:** *hold* notes (keep scrolling down until the bar ends) and *double* notes (two quick ticks). Each species
    has its own fight personality.
- **Bramble River:** to unlock it you need a Jon Boat (or bigger), a $3,000 permit, and **6 of the 10 Lake Mirren species** in your fish log.
  You start at **Wren's mill**, which has a water wheel, a covered bridge downstream, and **Wren's Fly Shop** inside.
  - **The current pushes back.** With the throttle off, the river carries your boat downstream. Press `R` to drop the anchor
    (touching the throttle lifts it again). Bigger engines make the rapids easier.
  - **Floats drift.** Anything you cast drifts with the current, so cast upstream and let it come down to the fish.
  - **Wading:** motor up to a gravel bar and press `F` to **wade in**. There are three: the Gravel Bar, the Middle Riffle below
    the rapids, and the Canyon Pool under the waterfall. The boat anchors itself and waits. Some trout only bite while you're wading.
  - **Fly fishing:** fly rods and flies come from Wren. A fly only works on a fly rod (the game ties one on for you when you swap).
    To cast, click on the beat to **false cast** (up to 3 for full distance), then stop clicking to shoot the line. A click off the beat throws a tailing loop that lands short.
  - **Nine species,** including brook and golden trout that only take flies, flathead catfish at night, browns at sunset,
    and **Old Speckle**, a giant brown trout that only rises to a dry fly in the canyon pool at dusk.
- Coast and Ocean are still placeholders on the map that show their unlock requirements.
- Progress saves to `localStorage`. You can reset it from the menu.

## Project layout

```
src/
  main.js            game loop, wiring, interactions, save hooks
  camera.js          third-person rig (follow / reel / showcase / boat)
  input.js           keyboard + mouse; wheel notches -> discrete ticks
  audio.js           WebAudio synth: sfx, ambience, idle music, reel groove
  save.js            localStorage persistence
  dev.js             dev mode (Ctrl+Shift+D): unlimited money for testing
  areas/             one folder per playable area (pond/, lake/): terrain, layout,
                     props, structures, zones and fish rules
  world/             shared world systems: terrain mesh, water shader, sky + stars,
                     flora, shack builder, particles, ambient life, day/night
  actors/            character builder, player controller, rowboat
  fishing/           cast/bite state machine, rhythm minigame, rod, fish models
  data/              fish species + fight tuning, gear, map areas
  ui/                HUD, panels (shop, map, fish log, pause, title), icons
scripts/
  check-terrain.mjs  prints pond heights/depths at key spots
  check-lake.mjs     same for Lake Mirren
  sim-difficulty.mjs Monte-Carlo catch rates per rarity, gear and skill level
```

### Tuning difficulty

`node scripts/sim-difficulty.mjs 40` simulates players with human-like timing error fighting every rarity tier.
The knobs are `FIGHT`, `GEAR_GRIP`, `SURGE` and per-species `fight` mods in `src/data/fish.js`, the timing windows in `src/fishing/rhythm.js`, and gear stats in `src/data/gear.js`.

### Debug hooks (dev console)

Add `?sandbox` to the URL to play on a separate save slot, so testing never touches real progress.
`__game.step(seconds)` advances the simulation, `__game.debugView(px,py,pz, tx,ty,tz)` renders from any angle,
`__game.dayT = 0.8` jumps to night, and `__game.save.data.money = 1000` gives test money (or use dev mode).

The reel minigame runs on the audio clock, not on `step()`. To bot-test a fight, replace `__game.audio.now` with a fake clock and advance it
alongside `__game.frame(dt, false)`.

### Dev mode

Press `Ctrl + Shift + D` and enter the password `DEV` to get unlimited money (the balance refills after every purchase).
Do the same again to turn it off, and your previous balance comes back. Anything you bought while it was on stays bought.
