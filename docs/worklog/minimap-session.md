# Work log: the minimap

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "minimap" (Claude Desktop, the shared checkout), 30 Oct 2026. Kobina: "let's add a mini map to the game",
then, while it was being built: "make the mini map frame a circle". Committed on his word ("A round minimap, drawn by its own worker").

## What it is

A round map bottom left, over the view, in flight and in the game (`?game=1`):

- turned with the camera (the way the camera looks is up), the player a white arrow at the centre turned by how they
  face against the camera, north a badge on the rim;
- the player's place and facing while the game's camera follows them (on foot: the way they move, held while they
  stand; driving or riding: the vehicle's nose), the camera's otherwise;
- closer on foot (1.1 m a CSS pixel, about 200 m across), further out with speed (1.9 m a pixel at 67 km/h) and
  height (15 m a pixel at 700 m up; 48 at most), eased;
- the ground classes coloured (built-over ground lighter, water, grass), roads by class (widest first), rivers and
  streams, railways dashed, runways; the colours a scheme for the day and one for the night (below: Verdant and Neon,
  Kobina's picks), swapped when the sky turns;
- above the editor's status bar while U shows it; hidden while editing (the editor carries it into its view with the
  canvas and the HUD);
- the road route to the waypoint in yellow-green, the waypoint a pin (on the rim when it lies outside), and a
  full-screen map on M (below: "The route guide").

## How it is built

The main thread draws nothing of it (Kobina's standing rule: `main-thread-is-for-webgl-only`).

| File | What |
|---|---|
| `src/ui/minimap.ts` | the page's side: the canvas (`#minimap`), handed to the worker with `transferControlToOffscreen`; `update()` a frame writes eight floats into a SharedArrayBuffer (no canvas call, no message, no allocation); a ResizeObserver sends the size (0 while hidden: the worker's frames stop); registers its GPU memory with `memory.add('minimap')` |
| `src/ui/minimapWire.ts` | the pose's layout, the tile size and bound, the messages |
| `src/ui/minimapColours.json` | the colours: every scheme's parts by name (ground classes, waterways, roads, railways, runways, route, pin, player, north badge, rim), and the two in use |
| `src/ui/minimapSchemes.ts` | reads the JSON: its types, a scheme as the worker draws with it (`toScheme`), a change laid over one (`withColours`) |
| `src/ui/waypoint.ts` | the waypoint, one at a time: `set`, `clear`, `get`, `route`, `subscribe` (game logic and scripts; `__accra.waypoint`) |
| `src/ui/bigMap.ts` | the full-screen map's element and input (M): drag, wheel, click, right-click, keys; its canvas handed to the minimap's worker |
| `src/workers/minimap.worker.ts` | owns the canvas; on its own `requestAnimationFrame` reads the pose, redraws only if the view moved a tenth of a pixel, turned or zoomed; paints missing tiles nearest first within 6 ms a frame (a coarser tile's part stands in meanwhile); tiles kept in a Map in drawing order (least recently drawn evicted, `ImageBitmap.close()`) |
| `wasm/accra-map` (Rust, 50 kB, 22 kB gzipped) -> `src/wasm/map` | holds the ground and the overview's lines once; a 500 m grid over the lines (counting sort); per tile the ground's RGBA (a pixel the mean of up to 4 x 4 cells, through a 256-entry colour table) and the lines cut to the tile, thinned (0.6 px) and in drawing order. `npm run wasm -- map` (added to `tools/build-wasm.mjs`) |
| `src/core/quality.ts` | `minimap` (canvas pixel ratio at most; 0 = none) and `minimapHz` (redraws a second at most, 0 = with the screen) |
| `src/main.ts` | made after the labels (before the editor mounts), started on `ready`, `minimap?.update(...)` after the ground height in the loop; `__accra.minimap` |
| `src/style.css`, `src/editor/GameViewport.tsx` | placement and size (`clamp(140px, 12.5vw, 210px)`, 120 px under 640 px wide); `'minimap'` added to the ids the editor moves into its view |
| `tools/minimapprof.mjs` | the measurement below |
| `tools/minimapschemes.mjs` | the schemes side by side at four places, a sheet for the day and one for the night |
| `wasm/accra-map/src/route.rs` | routes: traffic.bin's roads fed in as it unpacks, a 250 m grid, A* (`Roads`) |
| `wasm/accra-map/examples/routecheck.rs` | routes on the real roads, natively: speed, junctions settled, checks; or one route's points |
| `tools/minimaproute.mjs` | the route guide in a page: by script, M, a click, a right-click, K, the search, arriving; screenshots |

Tiles: 256 px at eight levels, 0.5 to 64 m a pixel; the level drawn is the one whose pixels are nearest the screen's
(0.64 to 1.57 of their size, with a margin so it does not flap). Data: `ground.bin` (10 m classes) and `overview.bin`
(roads `rd`, waterways `ww`, railways `rl`, aeroways `ae`), fetched again in the worker after flyable; in the shipped
build they come from the browser's cache (`/data/*` max-age 3600), on the dev server they are read again (no-store).

### Per preset

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| `minimap` (pixel ratio at most) | 1 | 1.5 | 2 | 2 |
| ground kept | 20 m (fed in row bands: the 10 m grid is never whole in wasm) | 10 m | 10 m | 10 m |
| `minimapHz` | 30 | 60 | screen | screen |
| tiles kept at most (256 kB each) | 24 (6 MB) | 32 (8 MB) | 50 at ratio 2 (12.5 MB) | 50 |

Off (`?qset=minimap:0`, also `harness` and `?ui=0`): no canvas, no worker, no fetch, nothing a frame.

## Numbers

Apple M3 Pro, headless Chromium on the GPU (`tools/lib.mjs`), uncapped, the :5231 dev server, 1920 x 1080. Load
average 4 to 7.7 from other sessions throughout: rounds vary by 0.3 ms at 9 ms frames and by up to 6 ms at 19 ms.
Interleaved rounds of 300 frames on one page: `hidden` (worker's frames stopped), `still` (shown, view still: nothing
redrawn), `redraw` (shown and redrawn every frame: the worst case, the view always moving). Medians of the rounds' medians.

| Preset, ratio | Pose | hidden | still | redraw | redraw - hidden |
|---|---|---|---|---|---|
| High, 1 (round frame) | street | 8.74 | 8.72 | 8.82 | +0.08 |
| | bench | 8.81 | 8.83 | 8.88 | +0.07 |
| | air (700 m) | 10.94 | 10.90 | 10.94 | 0.00 |
| High, 2 (6 rounds) | street | 19.83 | 19.72 | 19.76 | -0.07 |
| High, 2 (3 rounds) | bench | 17.99 | 17.82 | 17.79 | -0.20 |
| Medium, 1 | street / bench | 3.11 / 5.06 | 2.96 / 5.13 | 2.98 / 5.12 | -0.13 / +0.06 |
| Low, 1 | street / bench | 2.70 / 4.00 | 2.72 / 4.07 | 2.71 / 4.05 | +0.01 / +0.05 |

(High at ratio 2 first read +0.34 at street over 3 rounds; six rounds read -0.07. It is noise either way.)
Pages loaded off (`qset=minimap:0`) and on in turn, at bench: High 8.72 / 8.74 ms, Medium 4.88 / 5.03, Low 4.09 /
4.01; page heap the same within the runs' spread.

- **Main thread**: `Minimap.update` 0.03 to 0.06 us a call (200,000 calls timed). Nothing else a frame.
- **Worker**: a redraw 0.07 to 0.16 ms; a tile 0.06 to 1.24 ms on average, the longest 8.1 ms (coarse tiles in the
  centre, High ratio 2); loading 245 to 615 ms after flyable (fetch, gunzip, wasm).
- **Worker memory**: High/Medium/Ultra 25.8 MB held (19.7 of it the 10 m ground) in 35 MB of wasm memory; Low 11.7 MB
  held in 20.9 (it was 25 before the ground came in bands). The rest is the line arrays' copies at load, freed into
  wasm's heap.
- **GPU memory registered**: 6.3 MB at ratio 1, 13.8 MB at ratio 2 (tile bound + the canvas).
- **Download**: none of its own but the module, 29 kB (13 kB gzipped) and the worker's 12.6 kB.
- **Draws, triangles**: none in the game's WebGL; the canvas is a layer the compositor puts over the frame.

The bench was not run: it loads the page as `harness`, which has no minimap, so its numbers cannot change.

Repeat (send any game tab in the Browser pane away first):

```bash
node tools/minimapprof.mjs --url=http://127.0.0.1:5231/ --q=high --rounds=3 --loads=2 --shots=<dir>
node tools/minimapprof.mjs --url=http://127.0.0.1:5231/ --q=high --dpr=2 --rounds=6 --loads=0 '--poses=street:1089.5,-4326.9,1.7,77,-3'
```

Checked besides: in the game (`?game=1&bm=kotoka-runway`) the pose is the game's focus point exactly, on foot and
driving; the car's heading from its body -154.2 deg against its velocity's -154.1. The editor open: `display: none`,
0 redraws a second; shut: back at 60. The production build (`vite build`, no editor) runs it.

## Colours: a day scheme and a night scheme (30 Oct, afternoon)

Kobina: "I want to change the mini map colors. 1. let's have a color scheme for daytime and night time. 2. make 4
color variations each for these times, let me choose".

- A scheme (`src/ui/minimapSchemes.ts`) is the ten ground classes' colours, the built-over and off-map colours, a
  colour for each of the ten line groups, and the rim, the north badge and the arrow. The worker's `STYLES` keep only
  the shapes (widths, levels, caps, dashes).
- Day: Slate (the first look), Paper (a printed atlas), Laterite (red earth), **Verdant** (green-grey, teal water).
  Night: Midnight (navy), Sodium (street-light amber), **Neon** (violet-black, cyan roads, pink motorways and rim),
  Blueprint. His picks: Verdant by day, Neon at night (`DAY_SCHEME`, `NIGHT_SCHEME`).
- The page sends the night's scheme when `sky.night` turns (N, `?night=1`, the editor) and the day's when it turns
  back: one comparison a frame. The worker sets the colour table in wasm and drops its tiles; those in view are
  painted again over the next frames within the 6 ms budget. `?mmday=<name>&mmnight=<name>` tries any of the eight;
  `__accra.minimap.preview(name)` shows one until the sky next turns.
- The first night sheet's sea was nearly black on three of the four: the night schemes' water was lifted before he
  chose.

Sheets (outside git): `node tools/minimapschemes.mjs --url=http://127.0.0.1:5231/ --out=<dir> [--only=day|night]`.

Cost, High, ratio 1, same tool with a fourth variant `swap` (shown, the scheme swapped every 20 frames: every tile in
view painted again each time). The machine was busier than in the morning (frames 13 to 15 ms at poses that were 8.8;
rounds spread by about 1 ms):

| Pose | hidden | still | redraw | swap | swap - hidden |
|---|---|---|---|---|---|
| street | 13.45 | 13.50 | 13.58 | 13.64 | +0.19 |
| bench | 14.81 | 14.77 | 14.67 | 15.04 | +0.23 |
| air (700 m) | 15.21 | 15.05 | 15.22 | 15.22 | +0.01 |

Within the spread. In the worker a repaint after a swap is 0.14 to 0.63 ms a tile on average, the longest 9.7 ms
(a coarse tile at 700 m). A real swap happens when the sky turns, not every 20 frames.

## The route guide (30 Oct, evening)

Kobina: "does the map support a route guide to a destination? if not let's add it. make it yellow-green. let's make
the coloring of map parts configurable a map/json object". The waypoint is set (his choices) by game logic, by K
aimed at the view, by Route to in the search, and by a click on a full-screen map.

- **The waypoint** (`src/ui/waypoint.ts`): `waypoint.set(x, y, name?)`, `clear()`, `get()`, `route` (ok, length,
  left), `subscribe((w, why) => ...)` with why `set`, `cleared`, `arrived`, `route`. Game code imports it; scripts
  use `__accra.waypoint`.
- **K**: the ground along the ray under the mouse (the screen's centre while the game holds the pointer), stepped
  and halved on the CPU as the editor's brushes do (0.07 ms a press; the picker was 17 ms, a draw and a read-back).
  At the sky, or within 25 m of the waypoint: cleared.
- **The search**: a road button on every row, or Shift+Enter, sets the waypoint there with the place's name.
- **M**: the full-screen map, north up, from the minimap's tiles in the same worker; drag, wheel or + and -,
  arrows; a click sets the waypoint (on it: clears), a right-click clears; M or Esc shuts. While open no other key
  reaches the page or the game, the pointer lock is let go, and the 3D view is not drawn (`minimap.covering`, one
  check in the loop). Shut, its canvas is 1 x 1 and the tiles' bound is the minimap's again.
- **Routes** (`wasm/accra-map/src/route.rs`): the lane graph's roads from traffic.bin (129,342 junctions, 165,521
  roads), read the first time a waypoint is set: unpacked as it streams and fed to wasm in pieces until the roads are
  whole (9.3 of its 11.8 MB unpacked; the rest never). Kept: nodes, edges, points as the file's int16 steps, a node's
  edges, a 250 m grid; 11.4 MB. A* by time driving (speed by class; one-way roads one way), by distance on foot
  (either way; motorways count 4 times). Each end may use any road within 20 m of its nearest (the far side of a dual
  carriageway), the walk beyond the nearest counted; a vehicle starts on its own road. Three modes in the pose
  (`MM.drive`): 0 on foot, 1 in a vehicle, 2 the free camera.
- **Followed** in the worker a frame: the nearest of the 43 segments round the last; off it by 30 m driving or 20 on
  foot (plus half the height above ground) for 0.9 s, and moved 10 m since, it is found again (not more than every
  1.5 s); between walking and driving, found again; within 30 m (12 on foot), low, arrived: the waypoint is cleared.
  What is left is told every half second.
- **Drawn** (as Kobina showed, 30 Oct night: "thick and going from src to dest... the only break (with a
  radial/circular fade out) should be around current position indicator... the indicator should be on top"): the
  whole route, from where it was found to the waypoint, so the trail runs on behind the arrow; a flat yellow-green
  line 8 CSS px wide, no edge (a third wider on the full-screen map); round the arrow it fades out in a circle, clear
  within 11 px and whole from 30 (a radial gradient as the stroke's colour: one stroke, no layer); the arrow and the
  pin on top; dotted, faded the same, where the player or the waypoint is off the roads. The path is laid in metres
  under the map's transform and stroked in device pixels, so widths and fade are the screen's. A route found again
  (off it, or between walking and driving) starts where the player is then.
- **Colours** are now the JSON (`src/ui/minimapColours.json`), parts by name; the route is `route.line` /
  `route.edge` (`"none"` in every scheme: no edge), the pin `pin.fill` / `pin.edge` (`#a8e532` in every scheme). `__accra.minimap.colours({...})` lays a
  change over the scheme shown (a ground colour that is not `#rrggbb` is refused before anything changes).
- `Quality.bigMap` (new): the full-screen map's pixel ratio at most, 0 none. Low, Medium, High 1; Ultra 1.5.

### Numbers (30 Oct evening; load average 4 to 9.4 from other sessions)

- Routes natively (M3 Pro, `cargo run --release --example routecheck`, 200 random pairs over the city): driving
  0.62 ms a route, 7,989 junctions settled on average (11.6 km routes); on foot 0.33 ms; the first of a run up to
  10 ms. None shorter than the straight line; the longest 2.95 times it; 67 of the 68 not found have an end with no
  road within 3 km (the sea). Heavier estimates (1.2, 1.5) save little and lengthen routes on foot: kept at 1.
- In the page's worker: 0.4 to 3.9 ms a route (1,591 to 5,730 junctions); the roads in 64 to 141 ms; wasm memory 35
  -> 44.4 MB on High, 20.9 -> 30.3 on Low.
- Frame, `tools/minimapprof.mjs`, uncapped, 1920 x 1080, 3 rounds x 300 frames, same build: `route` (redrawn every
  frame with a 3 to 5 km route on it) against `redraw`: High bench -0.27, street +0.47, air -0.06 ms; Low bench
  -0.05, street +0.03. Within the rounds' spread (0.5 to 1 ms at this load).
- Map open (`map`): 18.1 ms a frame uncapped on every preset, but the page's frame callback is 0.6 ms (12.7 with the
  view drawn) and with vsync it holds the screen's rate (16.7 ms in headless): uncapped headless Chromium paces
  frames that draw no WebGL itself. Not a cost.
- Pages off/on at bench (High): 12.82 / 13.09 ms, the "on" rounds 13.09 and 12.69: within spread.
- The trail (whole route, faded round the arrow), same tool, High: `route` against `redraw` bench 9.32 / 9.03
  (rounds 2 and 3: 9.32, 8.87 / 9.03, 8.88), street 9.18 / 9.18, air 10.94 / 10.86 ms; air again over 5 rounds
  14.50 / 14.14 with rounds 2 to 5 within 0.2 of each other and p99 19.52 / 19.51 (a first run's air p99 of 22 was
  the machine: load average 4 to 7.5 during it). The worker's redraw 0.16 to 0.64 ms.
- Main thread: `Minimap.update` 0.055 us a call; a K press 0.07 ms (median of 12, 0.39 at most).
- Download: the module 13.2 -> 22.2 kB gzipped. traffic.bin is street life's (on every preset), so in the shipped
  build the route reads it from the browser's cache; on the dev server it is read again.

Repeat:

```bash
node tools/minimaproute.mjs --url=http://127.0.0.1:5231/ --out=<dir> [--night=1]
node tools/minimapprof.mjs --url=http://127.0.0.1:5231/ --q=high --rounds=3 --loads=2
gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw
cd wasm/accra-map && cargo run --release --example routecheck -- /tmp/traffic.raw 200
```

## Gotchas

- `rd_width` in overview.bin is 0 for every road: the widths are the worker's per group (`STYLES`), not the data's.
- Footways and paths (classes 15 to 19) are not drawn: in the centre they are mostly pavements mapped beside the road,
  which drew as extra parallel lines. The group exists (`G_PATH`, `last: -1`).
- Service roads (13) and tracks (14) are their own group, thinner and only on the three finest levels.
- Built-over cover is eased in (0.15 to 0.6 of a cell, smoothstep): a straight ramp speckled the outskirts.
- `new ImageData(new Uint8ClampedArray(wasm.memory.buffer, ptr, n), w, h)` works in the worker: no copy.
- A waypoint just across a dual carriageway sent the route 2 km to a U-turn until each end could use any road within
  20 m of its nearest. A car still turns round where a side street joins only the far carriageway: that is the
  roads' rule, not a fault.
- After a route is found, where the player is along it must be worked out at once: a player standing still gives no
  redraw, and the minimap kept the line without its dotted link to the road.
- Headless Chromium is pixel ratio 1 unless `--dpr=2` (Playwright `deviceScaleFactor`), which also doubles the
  game's pixels.

## Take me there (1 Jan 2027)

Kobina: "Selecting a point on the big map should give you an option to take you there straight there as well. Pressing enter should do same".

- A point or a sign picked has a button under it, "Take me there", and Enter does the same (`src/ui/bigMap.ts`; `minimap.onGo` in `src/main.ts`). With nothing picked there
  is no button and Enter does nothing. Once there the waypoint is cleared and the map shuts.
- In the free view the camera goes there. Playing, the game's physics finds the place (`wasm/accra-phys/src/arrive.rs`): on foot the very point where it is open ground or water, the
  road's edge nearest a sign or a building, never a roof, a deck or a canopy; driving, the kerb-side lane of the nearest road, still in the vehicle as it was. A vehicle taken to
  sea is left where it stood. Out of a jet, a train cab or a train's seat first. Nowhere to stand (past the city's edge): back where they were, and told.
- The mall and the airport have a front door (`door` in `src/services/sights.ts`: east, north, the way one faces); a sight without one gets the road's edge.
- The map's keys are heard first while it is open (one capture listener from the start): the train's desk and the jet took them. M opens it from a jet too, and the jet holds still.
- Found on the way: a cell with no pack (open sea) was never answered, so whatever waited for its ground waited up to 60 s. It is answered empty now (`none` in `src/game/game.ts`).
- The game stands still behind the map and goes on when it shuts, the mouse the game's again (`cover` in `src/game/kit/index.ts`). Before, M with the mouse taken brought the pause
  menu up under the map, and it was still there when the map shut.
- Work only on the press, nothing a frame. TypeScript left: the page's elements, keys and messages.
- `node tools/search/gocheck.mjs [--only=view,foot,drive,jet,train]` clicks and presses for real on the look server; `tools/search/mapcheck.mjs` still holds. Checked on Medium only.

## Open

- Building footprints are not on it (the ground's built-over shading stands in); they live in the packs.
- Roads drawn in the editor (`src/roads/drawn.ts`) and its edits are not on it; it is the overview's roads.
- No blips (vehicles, landmarks), no street names, no toggle key, no tilt as GTA's radar has.
- The route is on the minimap and the full-screen map only, not in the 3D view (no line on the road, no arrows).
- No names on the full-screen map; no pinch to zoom on a touch screen (one finger drags).
- Roads drawn in the editor are not in traffic.bin's graph until the traffic stage is run again, so routes do not
  use them.
- Safari before 16.4 and any page that is not cross-origin isolated get no minimap (no OffscreenCanvas in a worker or
  no SharedArrayBuffer).
- Not measured on a phone, an M1 or a discrete GPU; not in Safari or Firefox.
