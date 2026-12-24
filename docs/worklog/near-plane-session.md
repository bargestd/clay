# Near plane over roofs and decks (Quality.nearTops)

11 Dec 2026. Started from the houses session: its roof tanks were cut close up on Legon's roof deck (62.8 m) because
the near plane followed the height over the terrain only (`min(2, max(0.2, (y - terrain) * 0.12), power lines)`): on
a roof 20 to 30 m up it was 1 to 2 m, and the deck, its tanks and parapets within that were cut away, the yard showing
through. Nothing committed (shared tree; several files carry other sessions' hunks).

## What changed

- `src/gen/tops.ts` (new): `TopsGrid`, the highest flat surface (normal within 70° of vertical) per 8 m cell of a
  result's triangles, cells within 1.5 m of the lowest terrain round them (a 32 m lattice) emptied, the grid cropped
  to what is left; a byte a cell over a per-grid base, 0 none, 255 "base + 255 or more". Null when nothing stands off
  the ground.
- `src/workers/gen.worker.ts`: each buildings / roof parts / roads / bridges result sends one (`chunkTops`: the
  shells or the parts' tiles, the authored buildings' opaque faces, the road surface's raised stretch only, its `up`
  and concrete), and each landmark (`landmarkTops`). `src/gen/roads.ts` `buildRoadBase` records where the decks,
  bridges and rail spans lie in the surface's index (`raised`), so the carriageways are not walked.
- `src/workers/structures.worker.ts`, `src/roads/structures.ts`: footbridges and interchange kits send theirs (their
  meshes turned by the heading), added and taken out with the structure.
- `src/render/surfaceTops.ts` (new): the grids listed by 500 m square; `topNear(x, y, r)` reads the point's square's
  list and at most 2 x 2 cells of each. `src/stream/streaming.ts` adds a result's grid in `attach` and removes it
  wherever the attached objects go (`dropOld`, `evict`), for every layer, through `Attached.tops`.
- `src/main.ts`: `under = max(terrain, topNear(camera, 4 m))`; the rule is otherwise as it was (0.2 to 2 m, 0.12 of
  the height, the power-line clearance). Under a deck or beside something taller the top stands over the camera and
  the near plane is 0.2 m. `stats().nearTops` gives grids, kB, how many made and their worker time.
- `src/core/quality.ts`: `nearTops: true` on all four presets (a correction, not detail); `?qset=nearTops:0` is the
  old rule with nothing made.

## Look check (tools/looks/nearcheck.mjs, docs/screens/looks/near/, git-ignored)

Same views with nearTops 0 and 1, fresh page each, Ultra 1600 x 900, look server :5271:

| View | near before -> after | What the shot shows |
|---|---|---|
| Legon deck (t7) foot / eye | 1.26 / 1.44 -> 0.2 | before: deck cut straight across, yard through it, near tank sliced open; after: deck and tanks whole |
| roof 0 (16 m, 7.5 over the terrain) foot / eye / away | 0.93 / 1.09 -> 0.2 | before: lower third cut, yard below; after: whole |
| roof 1 (26.9 m) foot / eye / away | 1.65 / 1.81 -> 0.2 | the same |
| Obetsebi Lamptey flyover deck (17.1 m) on the lanes, 4 eye + foot | 1.53 -> 0.2 | before at foot: deck cut, pier and road below seen; after whole; eye level alike |
| Kaneshie footbridge (floor 17.76 m) centre, 2 eye + 2 foot + down | 1.02 / 0.85 -> 0.2 | before at foot: the floor's edges cut away; after whole |
| street 1.7 m, 40 m, bench 150 m, air 600 m | 0.204 -> 0.2, 2 -> 2 | the same pictures (traffic aside) |

Low (n3low): the deck and street / air the same as Ultra. Its roof views are not valid: they reuse Ultra's deck
positions and Low's plain shells stand differently, so the camera is inside them. Roofs on Low not checked.

Seen in passing, not this change's: on Legon's deck at 35 cm a red corrugated roof and a twisted red cap piece stand
right at the camera (the houses session's roof parts, hidden before by the cut); the Kaneshie footbridge's far landing
runs into the four-storey building beside it.

## Perf

Machine: Apple M3 Pro, Chromium (Playwright, uncapped), look server. Load average 16 to 41 all session (Spotlight's
mds_stores at 280%, another session's headless game page): whole-frame numbers swung between ~12 and ~25 ms from load
to load in both settings.

- Frame loop: `topNear` 9 to 90 ns a call (1e6 calls in the page), once a frame. No allocation, no GPU work, no
  shader, no pass. Draws change only where things were wrongly cut (Legon 404 -> 432 in one run, equal in another).
- A/B on High, 1920 x 1080, fresh loads ABBA: the loads in the 12 ms class overlap: street off 12.46 / on 13.18,
  12.34; roof1 off 11.61, 12.25 / on 12.74, 12.19; deck off 12.28, 12.50 / on 12.91, 12.17; air off 11.43 / on 12.19,
  11.47. No difference resolvable above the noise; a clean A/B wants a quiet machine.
- Workers: Ultra, 800 to 830 results with a grid per load, 1.0 to 2.0 s of worker time in all (1.2 to 2.4 ms each on
  average); the longest 15 to 46 ms, a different chunk each run (preemption: the same pass over 228k triangles takes
  4.7 to 6.5 ms alone in node; dense chunks have 30k to 120k). Low: 504 results, 287 ms in all, longest 4.9 ms.
- Page memory: 0.7 to 0.9 MB on Ultra and High at these poses (216 to 273 grids), 0.36 MB on Low. CPU heap, not
  registered with `memory` (GPU estimate).
- Bench flight: not run (machine load). The change does nothing more than 17 m over the highest surface near the
  camera (the near plane is 2 m there either way).

## The raster in Rust (12 Dec, Kobina: "let's do the ts to rust/wasm work and also deal with bumping up the perf")

- `wasm/accra-tops` (new crate, 26 KB, `npm run wasm -- tops`, `tools/build-wasm.mjs` learns it): the triangle pass
  and the crop. A crate of its own, not a module of accra-gen: accra-gen carries another session's uncommitted roof
  work, and the structures worker has no other wasm. Loaded by the generation and structures workers only when
  `Quality.nearTops` is on (`initTops`, once a worker); nothing fetched when it is off.
- One kernel a worker, its buffers kept and reused (positions, indices, the grid, the lattice, the result): nothing
  allocated once they have grown to the busiest chunk. Crossings a job: `begin`, one copy in and one call a mesh (at
  most six a chunk), `marked`, the lattice's terrain written straight into wasm memory (the terrain sampler stays
  TypeScript), `finish`, one copy out into the transferred buffer.
- f64 arithmetic on the f32 inputs, tops stored as f32, the turned mesh's cosine and sine taken in TypeScript: the
  same bytes as the TypeScript it replaced (checked below). `src/gen/tops.ts` is now the glue, same `TopsGrid` API.
- Two further cuts once it ran on real chunks: the terrain is sampled only at the corners of the 32 m squares that
  hold a marked cell (the kernel marks them in `need`), and 16-bit index buffers go across as they are (`mesh16`),
  not widened to 32 bits on the way.
- Tried and dropped: a branch-free fill (`max`) and exclusive row ranges. No change once V8 has tiered the module up
  (0.50 to 0.53 ms for 80k triangles either way); the simpler code is kept.

### Same bytes

- Node (V8, the same engine): 60 synthetic chunks mixing indexed, listed, turned and face meshes, offsets and headings:
  0 differences.
- In the game, Ultra, six places (Legon, roof 1, the Obetsebi deck, the Kaneshie footbridge, the CBD, the airport):
  `tops.ts` temporarily ran both rasters on every grid the workers made and compared the results. Three runs, 850 to
  900 grids each, 8.5 to 8.9 million triangles: 0 differences.

### Faster (Apple M3 Pro; machine load 20 to 41 all along, so read the ratios, not the absolute ms)

| What | TypeScript | Rust |
|---|---|---|
| node, warm, one grid of 4k / 40k / 120k triangles (median) | 0.10 / 1.03 / 6.65 ms | 0.03 / 0.31 / 1.75 ms |
| node, 120k triangles, p90 | 15.0 ms | 3.7 ms |
| in the game, both on the same grids, interleaved, 900 grids, all workers | 1,593 ms | 839 ms |
| the same, a grid: median / p90 / longest | 0.34 / 4.5 / 54 ms | 0.20 / 1.8 / 34 ms |
| the 137 grids that took TS over 3 ms | 1,133 ms | 500 ms |

The Rust side's 839 ms, by part: copying the meshes in 193 ms, the raster 322 ms, the terrain lattice (TypeScript's
sampler) 189 ms, the crop and copy out 29 ms, the rest (faces, turned meshes) the remainder. Before the two cuts the
copy was 284 ms and the lattice 221 ms (another run, load 28). The raster itself is 6 ns a triangle warm in node;
in the workers it is several times that (fresh meshes, the machine's load, the first calls before V8 tiers it up).

Not done, and why: the copy into wasm is now the biggest single part after the raster. It would go only by making the
tops where the meshes are made: the buildings' shells come out of the M5 kernel in accra-gen, which carries another
session's uncommitted work. The terrain lattice would need the terrain sampler in Rust.

The frame is untouched by this port: the page reads the same grids the same way (`topNear`, 9 to 90 ns a frame).

### Look check after the port (n5: n4's 21 views + the footbridge centre's 5, Ultra, tops off and on)

Every near value is the one n4 gave with the TypeScript: Legon 1.26 / 1.44 -> 0.2, roof 0 0.93 / 1.09 -> 0.2, roof 1
1.65 / 1.81 -> 0.2, the deck 1.53 -> 0.2, the footbridge landing 1.04 / 0.88 -> 0.2 and centre 1.02 / 0.85 -> 0.2,
street 0.204 -> 0.2, bench / air / 40 m 2 -> 2. The pictures (sheets `sheet-legon-roofs.jpg`, `sheet-deck-fb.jpg`,
`sheet-street-air.jpg` in docs/screens/looks/near/n5, git-ignored) show what n4 showed: off, the deck cut with the
pier below, the roofs' lower third gone with the yard through them, the footbridge floor's edges cut; on, all whole;
street, 40 m, bench and air the same pictures but for the traffic. Not this change's, seen again: the red roof part
twisted against the camera on Legon's deck (houses session), a car's body at the camera in deck-eye2 (the camera
stands in a lane).

Worker time through the same run, the same views, against n4's (TypeScript): after Legon 428 -> 175 ms (226 grids),
the deck 1,170 -> 477 ms (463), the bench 1,583 -> 670 ms (605), the air 1,917 -> 849 ms (807), the 40 m view 1,984
-> 875 ms (831); the longest grid 45.7 -> 34.1 ms at that point. One grid later in the run (the jump to the
footbridge) took 133.5 ms: no grid's work comes near that (the largest is a few ms warm), so it is the worker held
off the CPU at load 20 to 26; not reproduced.

Open: roofs on Low unchecked; nearcheck's footbridge heading search (`walkway along undefined°`).
