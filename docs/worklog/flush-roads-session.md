# Work log: roads flush on the ground (wheels and feet on the road)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "flush roads" (Claude Desktop, shared checkout), 5 Nov 2026. Kobina: "a lot of places in the city have their
roads slightly above ground (sometimes when the camera goes low enough you see the space between) and so you have car,
motor bike, bicycle wheels and peoples foots sinking below the road onto the ground which is considered the floor. I've
asked you to fix it a number of times but you haven't ... maybe level the roads and ground (ensuring no z-fighting) or
make the roads (pavement, lawns etc. also) the ground on which people walk so they don't sink down to the ground".

Then, on the first fix (roads split at every crease of the terrain mesh, +36 to +52% road triangles): "Road surfaces
are supposed to be flat, so why did you change the road to match the ground and not the other way round, which would
mean flatter ground even more triangles saved and not new triangles created? what you did was stupid. fix it", and
while that was being done: "this flattening should be done under roads only btw. also, manual road edits should handle
this".

## Hand-over (5 Nov 2026, about 11:30)

Kobina asked for a commit and this log, and is continuing from another account. **Committed** on 5 Nov 2026 as "Roads
flush on the ground: the ground levelled under the roads only, the roads laid flat on it" (`git log --grep 'Roads
flush'`). Nothing of this task is left uncommitted.

**What the commit holds, and what it leaves out.** Several of the files this task changed also hold other sessions'
uncommitted work. The commit is HEAD plus this task's changes only, built file by file from the diff; the working tree
still holds everything, merged. Left out on purpose, for their own sessions to commit:

- `src/gen/collide.ts`, `src/gen/roads.ts`, `src/workers/gen.worker.ts`: the open drains as collision (`Pits`,
  `cutGround`, `drawnPits`, the editor's drains and kerbs clipped by block, `clipRings`, `setEditsFrame`, the trains'
  `model` job, `buildWallMesh`'s `chunkSize`), and the decks laid on the pipeline's absolute heights (`deckOf`).
  Their `cutGround` takes this task's `MeshGround` (`drawn`), which is committed.
- `src/render/terrain.ts`: the cutting nodes (`CUT_DROP`, `cutRects`, `gradeFloor`, the cut material).
- `src/main.ts`, `src/game/game.ts`, `src/npc/life.ts`: the trains, the main character, blood, the drivers' steering.
- `src/workers/sim.worker.ts`: `game_give_person`'s seventh argument.
- `wasm/accra-sim`: graph.rs `CROSS_MAX` (a road's edge sample over a cutting's wall replaced) and the drain bits of
  `enowalk`; ped.rs `kerb_up`, `Z_RATE` and the drains beside the walking line; game.rs. In the working tree this
  task's three samples a station are written into the CROSS_MAX loop; in the commit `profile_commit` keeps the three
  as they come. `src/wasm/sim` in the commit was built from the commit's Rust alone, so the working tree's binary
  (built from all of it) still shows as changed: that is the other sessions' part.

Checked on the commit alone (checked out to a scratch folder with node_modules and public linked, its own dev server):
`tsc` clean, `cargo test --release` in wasm/accra-sim passes, the sim wasm builds (367 KB). flushcheck, High: kerb
road over the ground p50 0.0, p99 6.0 cm (the median islands' 6 cm), 0 points under it, vehicles -1.4 to +2.1 cm;
Makola 0.0 / 0.0 cm, vehicles -0.2 to +0.5 cm. flushgame (Kwame Nkrumah Interchange): ankles 9.3 / 8.8 cm over the
road, the road 0.0 cm over the heightfield under both feet and the car. The collision's ground part took 63 ms a part
there, longest 147 ms: a cold start (a new server, nothing cached) with other sessions working, not comparable with
the 41.6 / 57.2 ms below; measure it again warm before trusting either.

**Waiting on Kobina:** whether the roads drawn with the Clay Road tool (src/editor/vendor/roads, `ROAD_SURFACE_LIFT`
18 cm, one 80 m test road in world.json) should be made flush and levelled too. Asked at the end of the session, no
answer yet.

**Next, in order, if he says yes or asks for more:**
1. The Road tool's roads: lay them on `MeshGround` with `ROAD_Y`, mark their surfaces in `bedOf` (roads.ts) as the
   editor's drawn surfaces are, and give them to the collision (collide.ts `raised`).
2. Trees, shrubs and gates beside roads: stand them on the levelled ground (the vegetation worker and the walls'
   gates take `heightAt` without the bed; give their jobs the chunk's tile, as collide.ts `groundOf` does).
3. Walkers mid kerb step a few cm off (ped.rs `kerb_up` eases over a stride; the game session's code).
4. Measure Medium and Ultra, and run the bench flight (`npm run bench`, needs Playwright's Chromium:
   `npx playwright install chromium`), and the collision ground part warm.

**How to work on it.** Dev server: launch config `accra-ground` on :5233 (tools/vite.ground.config.ts: HMR off, reload
by hand; its own dependency cache). Checks: `tools/roads/flushcheck.mjs` (roads and street life on the ground,
`--worst`, `--shots`), `flushgame.mjs --url=` (the game), `flushgpu.mjs` (terrain drawn over the road),
`flatstats.mjs` (how far the ground moved), `flushprof.mjs` (triangles, chunk times, frame times). For an A/B against
the build before this task: a scratch folder with every top-level entry symlinked but `src`, a copy of `src` with this
task's commit reverted (`git show <commit>^:<file>` for its files), its own vite config and launch entry on another
port; interleave the rounds (perf-measure). In the harness, `__accra.bed` has `cpu` (the RoadBed), `atlas` (the
BedAtlas), `reground()` and `terrainU()`.

Slip on 5 Nov, about 02:17 to 02:27: a tolerance sweep's loop (zsh does not split `$v`) wrote a broken line into
roads.ts for ten minutes; any page another session reloaded then built no road chunks. Put right at 02:27.

## Causes (measured, `tools/roads/flushcheck.mjs`, High, seven poses)

1. **The lift.** Every road surface was laid `ROAD_Y` = 5 cm over the terrain (src/gen/roadKinds.ts), shoulders 3.5 cm,
   median islands 11 cm, so that the terrain would not show through.
2. **The wrong ground.** They were laid on `TerrainSampler.heightAt`, the bicubic between the heightmap's samples. The
   terrain draws flat triangles between its 7.8 m mesh corners (src/render/terrain.ts), and the bicubic stands -2 to
   +7 cm off them in the hills (p1 -1.9, p99 +3.4, max +7.1 cm at Circle). With the lift: the asphalt 5 cm over the drawn
   ground at the median, 8 to 10 cm at p99, 15 cm at worst.
3. **The game stands on the drawn ground.** Its collision (src/gen/collide.ts) is a heightfield of those same mesh
   corners, plus the road triangles more than 30 cm up (base: decks) or 9 cm up (detail: sidewalks, kerbs). The
   carriageways were neither, so the player's feet and every wheel in the game stood 5 to 15 cm under the drawn road;
   median islands (11 cm) and the low ends of decks (under 30 cm) were not in the collision at all.
4. **Street life on kerbless sidewalks.** Every sidewalk is drawn raised (roads.ts), but the sim put walkers on one
   without a kerb 2 cm up (ped.rs walk_off): 11 cm into it. People at stops and stalls stood at the bare ground,
   under the sidewalk wherever the stop is on one.
5. **Street life across wide roads.** The sim's height profile kept two samples a station (the edges), straight across:
   where the drawn ground bends across a wide road (Circle), cars in the middle stood up to 7 cm under it.

## What is there now

**The ground is laid flat under the roads, and the roads lie on it.** The terrain's heightmap (the 31 m bicubic of a
30 m survey) wanders by centimetres to a decimetre over 15 to 60 m almost everywhere, so a road laid exactly on the
drawn 7.8 m triangles is cut at every crease. Instead, under the roads only:

- `src/gen/roads.ts` `bedOf` / `roadBed`: each road chunk marks the corners of the terrain mesh's cells that any surface
  the road generators lay on the ground touches (`markRing`: carriageways, shoulders, rings over cuttings, medians,
  sidewalks, as the editor left them, and the surfaces drawn in the editor, flat or raised, of the chunk and its eight
  neighbours), then `levelChunk` (src/gen/terrainSampler.ts) moves the marked corners: a block of the mesh 2^L cells
  across (L = 1..3: 15.6, 31.25, 62.5 m, the road generator's own grids) whose marked corners all stand within
  `FLAT_TOL` (10 cm) of its two big triangles has them put on those triangles (the coarsest block wins; a block's
  corners are moved only by a coarser block, so blocks of two sizes meet without a crease). A chunk's own edges never
  move, so two chunks never disagree. The tile (64 x 64 metres added) is cached per worker for the chunk's base, detail
  and collision jobs (kept by pack, weakly, so a pack the worker's cache lets go takes its tiles with it, and by chunk,
  while the chunk's edits are the same objects).
- Corners off the roads never move. Nothing is levelled where there is no road chunk (beyond the road radius).
- `src/gen/terrainSampler.ts`: `RoadBed` (the tiles by chunk, O(1) from a point, read live), `MeshGround` (the ground
  as drawn: bare corners cached, the bed and the sculpting added live, flat between corners), `TerrainSampler.bed`,
  `heightAt` / `naturalAt` / `highAt` / `unsculptedAt` include the bed (flat between corners), `drawnAt` is exact.
- The road surfaces, lines and kerbs are laid on the `MeshGround` with the chunk's tile, with the exact flatness tests
  of the first fix (`flatPiece` / `chordFits`, 2 / 5 mm for surfaces, 6 / 12 mm for lines): where the ground is levelled
  the coarse pieces pass, so the triangles come back down.
- GPU: `src/render/bedAtlas.ts` (R16F: the chunk table in the first two tile rows, then 64 x 64 tiles, 16 a row, rows
  doubling as needed; a tile comes and goes with its road chunk, src/stream/layers.ts roadLayer), read by the terrain's
  vertex shader at each vertex's corner (`terrain.ts` BED_GLSL `bedAt`) and by the grass blades' field (`bedFlat`).
  Two three.js traps, both handled in bedAtlas.ts: update ranges are counted in RGBA components whatever the format
  (r186 "only RGBA supported"), and a texture's first upload with ranges pending sends only the ranges (the tiles
  copied into a grown texture never reached the GPU: terrain showed through the road at Circle until fixed). The
  editor's sculpt atlas (src/render/sculptAtlas.ts, not this session's) has the second trap too when it grows.
- Main thread (src/main.ts): `roadBed` on the sampler, `bedAtlas` on the terrain, both fed by the road layer; street
  life gets each tile (`StreetLife.bed`, sim.worker.ts `bedTile`: the points things stand at in the chunk put on it
  again, and `Sim.refresh_box` (wasm/accra-sim graph.rs) has the roads reaching into it ask for their profiles again,
  keeping the old until the new come). A second after tiles stop changing, `reground` stands the signal poles and
  heads, the editor's lamps, signs and flags and the junction boards on the ground again.
- Game collision (src/gen/collide.ts): the ground part's heightfield is the levelled corners (its job now also reads
  the chunk's roads pack: game.ts file `b|<buildings>|<walls>|<plants>|<roads>`); the road parts measure what rises
  over that same ground.
- Editor edits: surfaces and kerbs regenerate 'roads' and 'detail' (editor/modules/surfaces.tsx, kerbs.tsx LAYERS), so
  the chunk's tile is made again and every user above follows; road bakes make the packs again, the same.
- Unchanged from the first fix: `ROAD_Y` 0, `DECAL_Y` 1.2 cm, `SIDEWALK_UP` 0.13 m (sidewalks 13 cm over the road, as
  before over the road, 18 cm over the ground before), medians 6 cm, the road material's depth offset (-1, -4), the
  decals' (-2, -8), collision `RISE_BASE` 3 cm, the sim's three-sample profiles and `walk_raise`.
  `src/traffic/signalHeads.ts` (Low, Medium) now uses `ROAD_Y + SIDEWALK_UP` (it still had the old 18 cm).
- Tools: `tools/roads/flushcheck.mjs` (road over the drawn ground; street life on the surface, `--worst`, `--shots`),
  `flushgame.mjs` (the game: ankles and a vehicle against the road and the heightfield), `flushprof.mjs` (road
  triangles by mesh, chunk generation time, frame time at street poses), `flatstats.mjs` (how far the ground moved
  under the roads). All fall back to the machine's Chrome when Playwright's Chromium is missing (it was, 5 Nov).
  The harness has `__accra.bed` (`cpu`: the RoadBed, `atlas`: the BedAtlas).

## Results (High)

| | before 5 Nov | first fix (exact on the mesh) | levelled under the roads |
|---|---|---|---|
| asphalt over the drawn ground, median | 5.0 to 5.2 cm | 0.0 cm | 0.0 cm |
| p99 / worst (no median islands) | 6.1 to 7.4 / 6.7 to 8.0 cm (15 at Circle) | 0.0 to 0.1 / 0.2 to 0.5 cm | 0.0 / 0.0 to 0.4 cm |
| under the ground by more than 3 mm | 0 | 0 | 0 |
| road surface triangles in the scene, street / hills / Tabora | 684k / 392k / 520k | 940k / 596k / 780k | 587k / 338k / 424k |
| markings, street / hills / Tabora | | 189k / 479k / 294k | 168k / 389k / 238k |
| street-life cars, worst sunk (Circle) | -2.1 cm (-6.9 two-sample) | -1.7 cm | -1.4 cm |

The ground under the roads (flatstats, High): 31 to 37% of a road chunk's corners move, p99 within 9 cm either way,
16 cm at most. The game (flushgame, Kwame Nkrumah Interchange): the road 0.0 cm over the heightfield under each foot and
the vehicle; the ankles 9.3 / 8.8 cm over the road (their own height). Signal poles stand on the levelled sidewalk.

Tolerance sweep (levelling the whole ground, before it was restricted to the roads; road surfaces street / hills /
Tabora): 1.5 cm 912k / 573k / 744k, 3 cm 815k / 489k / 626k, 5 cm 704k / 407k / 517k, 10 cm 566k / 324k / 406k,
20 cm 457k / 249k / 309k (the ground then moving up to 30 cm).

## Not done

- The roads drawn in the editor with the Road tool (Clay's, src/editor/vendor/roads: one 80 m test road in
  world.json) are still 18 cm up (`ROAD_SURFACE_LIFT`), not in the collision and not in the levelling.
- The trees and shrubs (their own worker), the walls and gates are stood on the ground without the levelling. Walls have
  a 20 cm footing and buildings 60 cm, so they never float; a tree or a gate beside a road can, by up to the levelling
  there (p99 9 cm, mostly a few).
- Street-life walkers in the middle of a kerb step still read a few cm off (kerb_up eases over a stride).
- Medium and Ultra not measured; the bench flight not run (Playwright's Chromium missing).

## Checks of what is drawn (GPU)

`tools/roads/flushgpu.mjs` (three pictures a pose: as it is, terrain hidden, terrain and roads hidden; road pixels
that change when the terrain goes are terrain over the road). Low, twelve poses: 0.00 to 0.28% of road pixels, the
same as the build before 5 Nov (0.00 to 0.25%), all at the horizon where the terrain is drawn coarse. High: what it
flags is clouds and trees moving between the pictures; nothing on the roads (masks looked at). It found two bugs the
CPU checks could not: the atlas's uploads (above) and a cutting's wall vertices taking the levelling of the corner
they were moved to (the vertex shader now takes its own corner's, `pc`, and a vertex morphing onto the next level
follows the finest triangles, `bedFlat`; the levelling is applied on every level: a block laid flat at 2^L cells is
exactly level L's triangles). Before those fixes Tantra Hills on Low cost +0.24 ms (terrain drawn over the road).

## Perf

Interleaved on one machine (Apple M3 Pro, the machine's Chrome headless, uncapped, 1920 x 1080), the build before 5
Nov (the scratch `beforeroot`, :5234) against this one (:5233); `tools/roads/flushprof.mjs`, median of 3 x 240 frames a
pose; load average 3 to 6 (other sessions working).

```
Perf: ground laid flat under the roads, roads laid on it
Scales with: road chunks in the road radius (Low 1200, Medium 1800, High 2400, Ultra 3200 m); nothing off the roads
Frame, before -> after (uncapped, median of 3 x 240, M3 Pro, 1920 x 1080), final shader, two rounds each:
  High: street 8.98 / 8.92 -> 8.95 / 8.56 ms; Circle 9.92 / 9.60 -> 9.61 / 9.68; Tantra Hills 7.25 / 7.25 -> 7.34 / 7.02;
        Tabora 6.92 / 6.98 -> 6.89 / 6.82; Makola 8.03 / 8.00 -> 7.98 / 7.79
  Low (three rounds each): street 2.90 / 2.91 / 2.90 -> 2.91 / 2.90 / 2.91; Circle 2.99 / 3.00 / 3.00 -> 3.00 / 3.00 / 3.01;
        Tantra Hills 4.40 / 4.28 / 4.30 -> 4.29 / 4.31 / 4.32
Road surfaces in the scene, High: 684k -> 587k, 652k -> 559k, 392k -> 338k, 520k -> 424k, 493k -> 421k (-14 to -18%)
  Low: 189k -> 163k, 247k -> 209k, 130k -> 118k, 128k -> 106k, 192k -> 167k (-9 to -17%)
  markings High -12 to -22%, Low -19 to -26%; street detail High -5 to -12%, Low -5 to -10%
Road base geometry, High: 51.6 -> 43.8, 49.1 -> 41.8, 37.7 -> 31.5, 41.3 -> 33.2, 37.4 -> 31.6 MB (-6 to -8 MB)
  Low: 12.0 -> 10.0, 14.8 -> 12.3, 10.8 -> 9.2, 8.2 -> 6.5, 12.0 -> 10.2 MB (-1.6 to -2.5 MB)
Triangles drawn a frame, Low: 0.86 -> 0.82, 0.80 -> 0.76, 0.79 -> 0.75, 0.75 -> 0.72, 0.72 -> 0.67 M (-4 to -7%)
GPU memory added: the bed atlas, High 1.25 MB (79 tiles), Low 0.5 MB (30 tiles)
Vertex shader: two fetches a vertex (four to six while morphing); with the roads hidden, on against off at Tantra
  Hills on Low: 3.97 to 4.04 against 3.97 to 4.02 ms (no cost to be seen)
Worker: a road base chunk 24 to 34 ms (before 26 to 32), a street detail chunk 22 to 36 ms (before 17 to 28: it works
  out the chunk's levelling itself when another worker made the base); the game's ground part 41.6 ms, longest
  57.2 ms (it now reads the chunk's roads pack too)
Main thread: a tile into the atlas 0.02 to 0.1 ms as each road chunk comes; reground 0.09 ms plus the signal poles'
  rebuild 0.54 ms the next frame, once a second while road chunks come, nothing when they do not; heightAt 0.12 us
Per preset: the same levelling on all four (gameplay: the collision is the same everywhere)
Bench flight: not run: tools/lib.mjs launches Playwright's own Chromium, which is not installed on this machine now
Not measured: Medium and Ultra, other hardware
```

Over a ceiling: a street detail chunk's job is up to 36 ms (the budget is 50), and the game's ground part was 57 ms at
its longest once (the budget is 50; before this change it was not recorded): it reads one more pack now.
