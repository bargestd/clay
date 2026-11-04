# Work log: vegetation (M8)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Vegetation" (Claude Desktop), 12 Oct 2026, on Kobina's word: "let's build the vegetation system of the game
at various levels of quality. plant models should look like what we have in spiderbench. let's implement LODs, nanite
and culling, know when to draw something and at what quality and which side of it to draw".

State: **built, not committed, on by default on every preset** since 12 Oct 2026, on Kobina's word ("yes, turn it
on by default"), given after he was told that High was already over its gate before this work and that the licence
question below is open. `?veg=0` or the **Trees** button turns it off; other sessions' A/B runs can also pass
`qset=veg:0` (or `vegRadius:0`, which the stream session already does).

**Open before anything is published: the licence of the models.** spiderbench is not Kobina's repository by its own
files: `github.com/xikhar/spiderbench`, "Copyright (c) 2026 Shikhar", a view-only licence that forbids using any part
of it in another game without written permission. Found after the bake was built (12 Oct). The models, the five
textures and the three shaders that follow its GLSL are therefore marked not cleared in `ATTRIBUTION.md`. If Kobina
has the rights or the permission, nothing changes; if not, they are replaced by original models, textures and shaders
of the same kind (the pipeline, the selector, the ladder, the caps and the tools do not depend on where the models
come from: `public/veg/models.bin` is five models with named parts).

**Seeing it:** it is on. The **Trees** button in the top bar reloads where the camera is with vegetation off (or
on again); `?veg=0|1` does the same. The default start view (428 m over Ussher Town and Makola) shows almost none even when on: central Accra has
few trees and from there they are specks. Leafy views: `?veg=1&bm=legon&view=low`, `?veg=1&bm=achimota-forest&view=low`,
`?veg=1#@5.60017,-0.18625,1.7,278,3` (Agostinho Neto Road, Airport Residential, at eye level).

Fixed later on 12 Oct, after Kobina said "I can't see the vegetation": the selector culled with the view matrix of the
last drawn frame, so after a jump (Fly-to, a bookmark, `look()`) into an area already loaded, every tree large enough
for a crown or leaf cards was culled until the camera next moved. `select()` now brings the camera's matrices up to
date first (`tools/veg` scripts had hidden it: chunks arriving after a jump forced a second selection).

## Second round, 12 Oct 2026 (after "yes, turn it on by default")

Kobina's asks, in his words, and what was done:

1. **"add slightly lighter green, yellow-green, yellow, pink, white options ... each having a frequency weight"**:
   `TONES` in `pipeline/accra_pipeline/vegetation.py` is the table of weights (lighter green 10%, yellow-green 8%,
   yellow 3.5%, pink 2%, white 2%, and the flamboyant's red 1.2% on umbrella crowns only; the main green takes the
   rest, 73%, in two shades by stand). The two greens come in patches (a stand field), the flowers tree by tree. The
   colours are `VEG_TONES` in `src/veg/species.ts`: a flowering tone keeps green as its shaded colour, so a crown in
   flower is colour over leaves. Change a weight, run the stage (about a minute), reload.
2. **"I hope we're not drawing the trees on the main thread"**: no tree is transformed or animated on the CPU. The one
   piece of tree work that was on the main thread, the selector, is now in its own worker
   (`src/workers/veg.worker.ts`). (The copy into vertex buffers this left on the main thread went in the third round,
   below.)
3. **"add palm trees because some places have coconut palms"**: a sixth model, made in `tools/veg/bake.mjs` (not from
   spiderbench, which has none): a leaning ringed stem, 19 fronds on the golden angle with a leaflet every 30 cm
   (1,406 triangles), two cheaper crowns (208 and 64) and three stems. Its own material (`frondMaterial`: two-sided
   blades, no texture). 57,285 placed: groves on the beaches and behind them thinning out over 500 m, about 1.5% of
   compound trees anywhere, and OSM's palm points.
4. **"replace the old jubilee house, supreme court, high court, accra academy, and the Koomson's vegetation with this
   new one"**: the five Blender scripts no longer put trees in their models (`A.take_plants` / `A.write_plants` in
   `blender/lib/accra.py`; Jubilee House's rows were part of a mesh and are skipped there). Each writes
   `blender/sites/<id>-plants.json` (108, 43, 31, 444 and 18 plants) and the vegetation stage plants exactly those,
   forced (no thinning, no spacing test), and nothing else inside a hand-built site. The five GLBs were re-exported
   (the old ones are not kept in the repo: `git stash`-free way back is to revert the scripts and re-run Blender).
   The Koomson's weeds at the foot of the wall stay in its model; its low model lost its lathed palms too.
   `landmark_registry.py` was not re-run (bounds only shrink) and `landmark_parity.mjs` was not run.
5. **"a grass shader for where grass is supposed to be"**: in the terrain's own fragment shader
   (`src/render/terrain.ts`, `#if GRASS`), where the ground classes say grass (and under half of "sparse"): the
   dry-season photograph's light and dark are kept, its hue goes to grass, in patches, greener in the rains
   (`?season=wet|dry`, the vegetation's switch). `Quality.grass`: 1 the colour (Low, Medium), 2 also a blade grain
   within 75 m and gusts crossing it (High, Ultra), 0 none. No draw, texture or memory. The hand-built sites' own
   lawns are flat green model surfaces and do not take it yet.

## Third round, 12 Oct 2026: "all vegetation should be off the main thread"

Kobina's word, after the selector had moved to a worker. What that became, and where it stops:

**Nothing about a plant is computed, copied or kept on the main thread any more.** Its part is WebGL calls and a few
uniforms a frame. Measured by `tools/veg/mainprof.mjs` (below, Cost).

| Was on the main thread | Now |
|---|---|
| A chunk's records copied (three `slice()`s, up to 94 kB) to send the selector its own copy; the originals kept as CPU mirrors of the impostors' vertex buffers | The generator's worker's buffers go on to the vegetation's worker untouched (transferred, no copy); nothing stays in the page |
| A selection's lists copied list by list into 24 vertex arrays, 48 uploads | The worker writes each list at a fixed place in two buffers; the page's vertex attributes point at those places once (`List`: an `InterleavedBufferAttribute` whose offset is the list's place) and an answer is drawn by swapping the buffers in (`listF.array = f`). No copy, no allocation: ranges are reused objects |
| The camera's 40 numbers cloned into each request | They ride in the head of the buffer that travels anyway (`VEG_HEAD`, `src/veg/wire.ts`), and the answer's counts, thresholds and runs come back the same way |
| The impostors: one mesh, one draw and one frustum test a 500 m chunk (35 to 80 draws in view on High) | The worker packs every chunk's impostors as vertices into blocks of 16,384 plants (`far_alloc` in the Rust), lists the runs in view with each answer (joined where they touch: about 20 runs for 115 chunks), and a block draws its runs in one `multiDrawElements` call. 2 to 15 draws, set by the plants loaded, not the chunks |
| Bark textures read back layer by layer through a canvas (2 to 2.4 ms a layer, six layers) | The worker fetches, decodes (`ImageDecoder`: exact bytes, alpha not multiplied in; a bitmap where a browser has none), flips and cuts all four textures; the page's part is one `texSubImage` a frame (0.3 to 1.2 ms) |
| Ten lit materials (cards, mid and far of leaf, crown, bark, frond): ten sets of uniforms three sends a frame | The rung rides in each record (on the scale: `scale + 4 * rung`), so a material serves every rung: six materials |
| Every program compiled in one task after flying started (7 to 8 ms) | One a frame (1.9 ms at most) |
| `getExtension('WEBGL_multi_draw')` in flight would wait on the GPU process for a frame (18 ms seen) | Asked for while loading (`main.ts`) |

**Where it stops.** The draws themselves and the buffer and texture uploads are WebGL calls, and a WebGL context
belongs to the thread that made it: the game's renderer is on the main thread, so three.js submits the vegetation's
draws there as it does everything else's. Taking that off the main thread means running the whole renderer in a
worker on an `OffscreenCanvas` (every system in `src/main.ts`, with the HUD, labels, toolbox and input talking to it
by messages). That is a change to the whole game and every session's code, not to the vegetation. Not done; Kobina's
call. A second WebGL context for the trees alone would be worse on every count: no shared depth buffer or shadows, a
full-screen copy between contexts each frame, and a frame of lag between trees and buildings.

What the impostor blocks cost: a plant is four vertices of 20 bytes instead of one instance record (WebGL2 cannot
start an instanced draw at an instance other than the first, which is what forced a mesh a chunk), in buffers of
1.5 MB. High at Legon: 14.4 MB where the chunk buffers were 3.2 MB.

Also since the first round: the radius tapers with height (`vegRadiusAt`: all of it up to 0.4 of the radius above
ground, none from 0.8) with a dithered edge, because from 1,500 m every chunk is in view at once (+182 draws on High
for specks); size classes now run 0.15 to 2.88 (small shrubs); `src/veg/models.gen.ts` carries the models' measures
so the impostor-only preset needs no model file.

Tried and taken out again (measured as nothing, High, forest at eye level): the crown lists nearest first and the
rungs drawn nearest first (0.0 +- 0.2 ms); tree shadows off (0.0 to 0.1); receiving shadows off (0.1 to 0.4); half
the leaf-card trees (0.0). What the frame pays for at eye level among trees is the number of pixels trees cover,
whichever rung draws them.

## Also, 12 Oct 2026: the terrain's texture-unit warning on Low and Medium

Seen while measuring: on Low and Medium three logged "Trying to use 17 texture units while this GPU supports only
16" and "... 18 ..." every frame (also with vegetation and grass off; the street-life session's worklog had noted it).
Kobina: fix it here.

- **What it was.** The terrain's program, the only one over 13 units (`getActiveUniform` on the program in use at the
  warning): 18 samplers on Low and Medium, of which the fragment shader used 15 and the vertex shader 5 (the coast and
  grade fields are read in both). That is legal: WebGL limits each stage (16 here) and the units bound in all (32 at
  least). three compares all of a program's units with the fragment stage's limit. On High and Ultra the same program
  has 19 (16 in the fragment stage) and did not warn only because the lighting already sets three's number to the
  combined limit (`src/render/lighting/index.ts`), which Low and Medium never load. Nothing was drawn wrong.
- **The fix.** `src/main.ts` sets `renderer.capabilities.maxTextures` to the combined limit for every preset, where
  the renderer is made (three reads that number for this warning only). And the terrain no longer carries the sampler
  for gpuocean's inland water frame on presets that never have one (`TerrainOptions.water` = `Quality.ocean` 2, the
  define `WATER_TEX`): Low and Medium 17 units, 14 in the fragment stage.
- **Checked.** No such warning on Low, Medium, High, Ultra, or High with `light=0` (which warned too). Lossless
  screenshots at five poses on Low and Medium, vegetation and street life off, twice before and once after: Low's
  three poses that were pixel-identical between the two before runs differ after by one level in one or two pixels
  of 377,000; the others move as much between the two before runs as after (signals, sea, flags; Medium from
  1,500 m: 19 pixels by one level between the before runs, 5 and 24 after).
- **Cost.** Not measurable. Alternating page loads with three's stock number and with the fix (four loads a preset,
  three poses, the median interval of 3 x 240 frames): Low 2.70 to 2.81 ms stock, 2.69 to 2.88 fixed; Medium 3.89 to
  4.79 stock, 3.84 to 4.75 fixed; the frame callback the same within 0.1 ms but at one Medium pose (legon-eye: 1.93
  and 2.00 stock, 1.59 and 1.77 fixed). Flights on one build, the stock number through a switch since removed
  (`docs/perf/2026-10-12-tex-*`): Low p50 2.8 → 3.0, p99 6.8 → 7.3; Medium 4.6 → 4.6, 9.0 → 9.0. They were
  flown with a game tab open in the Browser pane, so they read higher than the afternoon's (Low 2.2 and 3.8) and
  their gate verdicts do not count.
- **What it leaves.** The terrain's fragment shader is at 16 of 16 texture units on High and Ultra: the next sampler
  anyone adds there fails at link. Said in a comment where the samplers are declared (`FRAG_PARS` in
  `src/render/terrain.ts`).
- **Found on the way, not this layer's:** Medium stalls for 370 to 450 ms at 3.31 s into the bench flight, three
  flights out of three, vegetation on or off (`tex-fixed-noveg-medium-veg-0.json`). Not looked into; flagged.

```
Perf: the terrain's texture units (three's warning on Low and Medium)
Scales with: nothing (one uniform sampler less in one program; a limit three checks)
Frame, before -> after (median of 3 x 240 frames, alternating page loads, M3 Pro, a game tab also open):
  Low: 2.70 to 2.81 -> 2.69 to 2.88 ms; Medium: 3.89 to 4.79 -> 3.84 to 4.75 ms (no change either can show)
Draws / triangles / GPU MB / heap MB: unchanged (55 / 0.58 M / 110 on Low's flight; 145 / 1.44 M / 158 on Medium's)
Main thread: two console warnings a frame fewer, under what this method resolves (0.1 ms)   Worker: none   Download: none
Per preset: low and medium 17 units, 14 in the fragment stage (were 18, 15); high and ultra 19, 16 (unchanged)
Bench flight: Low 3.0 / 7.3 / 14.6 ms, Medium 4.6 / 9.0 / 387 ms, flown busy: against the stock flight no change
  beyond flight-to-flight; Medium's 387 ms is the stall above, there with vegetation off too
Not measured: a quiet-machine flight after the fix; browsers other than Chromium; a real phone
```

## Fourth round, 14 Oct 2026: grass blades, and the two lawns

Kobina: "I'm not feeling the grass shader you made. Seems like a low-mid quality thing. I want a shader that shows
grass blades at high to ultra, using with varying density based on what you use for the current density. then
replace the supreme court and jubilee house grass texture paint with it." Mid-task, on the first version's field
redraw: "move it from the main thread".

- **One look for all grass** (`src/render/grassGlsl.ts`): the patches, the green, the share of the ground that is
  grass, the season and the gusts, taken out of the terrain's grass block (which now calls them; the formulas are the
  same) and used by the lawns and the blades. `shared.uGrass` (time, dryness, the blades' radius) replaces the
  terrain's own uniform, so all three move together.
- **Blades** (`src/render/grass.ts`, `Quality.grassBlades` D and `grassBladeR`: High 96 / 28 m, Ultra 160 / 40 m, Low
  and Medium 0). Three instanced draws, rings of tiles snapped to the world round the camera: 1 m tiles at 4 D to
  d0 (6 m High, 8 m Ultra), 2 m tiles at D to 2 d0, 4 m tiles of single triangles at D / 4 to the radius, each square
  the hole of the next. The vertex shader places each blade from its tile and its offset, reads the field under it,
  and drops it (all vertices outside the clip volume) when it is out of view, beyond its share of the density at
  that distance (4 D to d0 / 2, then 1 / d^2, nothing at the radius), or where the field has less grass than its
  threshold. Blades left widen with distance to a pixel and a half. Height, lean, colour from the ground's patch and
  photograph, the gusts the terrain shows lay them over; a lawn's blades are short and dense. Lit by three's
  standard material with the normal mostly the ground's (dark cards otherwise), sun through them towards the camera,
  shadows received, none cast. Nothing a frame on the CPU but uniforms; none of it from the air (above 0.9 R).
- **The field** (0.5 m, a square R + 26 m round the camera, drawn again when the camera has moved 21 m or a road,
  detail, drain or landmark mesh within it came or went): three GPU passes. The ground (the terrain's height code,
  the grass shader's classes with their jittered borders, the photograph's brightness); what lies on it, at 4 x 4
  samples a texel, by stand-ins for the city's own road, street-detail, drain and hand-built meshes (the same
  BufferGeometry, so the same GPU buffers) seen from above, everything more than 2.2 m above the ground or 3 m below it
  discarded so the highest surface near the ground wins; and the two together (no blade where any sample has
  something on the ground; on a lawn the blades grow from the lawn's own surface).
- **First version and why it changed.** It drew the field with three's render of the whole scene (layers and swapped
  materials) and took the lowest surface seen from below: 3.5 ms of main thread a redraw at best, 27 to 75 ms the
  first times. The stand-in scene is now all that is walked. Lowest-from-below also failed at Jubilee House, whose
  forecourt paving lies 4 cm over an OSM lawn polygon (blades through the paving), and missed kerbs and hedge feet
  between 0.5 m samples; highest-near-the-ground at 0.125 m fixed both. `patch` is a reserved word in GLSL ES 3.0:
  the first build broke the terrain's and the hero materials' programs until renamed.
- **The lawns.** A `lawn` finish (FIN 14; `src/gen/landmark.ts`, `blender/lib/accra.py`), shaded in
  `heroMaterial.ts` with the grass's own colour (watered: never below 0.85 lush), its gusts and faint mowing stripes,
  on every preset. `supreme_court.py` and `jubilee_house.py` use it for LAWN (the Supreme Court's three lawns; Jubilee
  House's OSM lawns, roundabout islands and the berms under the wings); the GLBs were re-exported and their geometry is
  byte-identical, only the material names changed. Within the blades' radius the ground and the lawns under them are
  shaded darker (to 0.72), as grass shades its own roots.
- **Where the cost was, and the rings as built.** The first version (three rings, 2 and 4 m tiles, full density to 6
  m, the Ultra values 160 blades / m2 to 40 m) cost +0.7 ms on High and +3.9 on Ultra at Legon's open grass. A
  sixteenth of the pixels (`pixelRatioCap:0.25`) still cost +0.3 to +0.5 on High and half the density +0.0 to +0.2:
  it was the blades the vertex shader walks, most of them dropped (a tile's vertices run whatever happens to its
  blades). Now: four rings (1, 2, 4, 8 m tiles at 4 D, D, D / 4, D / 16), each sized so the camera can sit anywhere in
  its snapped middle without a step in the density (the first version had one, a few metres out, when the camera was
  off-centre), each drawn as four quarters that three leaves out when out of view (bounds round the ground under the
  camera), single triangles beyond the first ring, full density to `Quality.grassNear` (4 m). Ultra brought to High's
  density and reach plus 4 m (96 / m2 to 32 m). A new stand-in waits for its mesh's first draw (a one-shot
  `onAfterRender`): its index buffer goes up with that draw, and the field must not be the one that sends it (2 to
  24 ms on the main thread in the first measurements, chunks behind the camera).
- **Measured** (`tools/veg/prof.mjs --toggle=grass`: blades on and off interleaved on one page, the median of 6
  rounds x 240 frames, uncapped; quiet machine, bracketed by the bench pose at both ends; main thread on an isolated
  page, `grassmain.mjs` in the session scratchpad: the update and the field redraw timed by wrapping them, the field's
  GPU cost as 8 redraws a frame against none):

| High, 1920 x 1080 | off | on | | Ultra, 2560 x 1440 | off | on | |
|---|---|---|---|---|---|---|---|
| bench (150 m up) | 7.6 | 7.5 | -0.1 | bench | 18.9 | 18.9 | 0.0 |
| legon-eye (open grass) | 7.3 | 7.5 | +0.2 | legon-eye | 27.2 | 28.6 | +1.4 |
| sc-lawn-down | 7.5 | 7.7 | +0.2 | sc-lawn-down | 37.3 | 37.6 | +0.3 |
| sc-lawn-eye | 7.0 | 7.2 | +0.2 | sc-lawn-eye | 29.1 | 29.4 | +0.3 |
| legon-road | 7.9 | 8.0 | +0.1 | airport-res-eye | 28.7 | 28.6 | -0.1 |
| airport-res-eye | 8.6 | 8.7 | +0.1 | achimota-eye | 29.0 | 29.1 | +0.1 |
| achimota-eye | 8.6 | 8.6 | 0.0 | | | | |

  (High's last two rows from the run before, whose second half was quiet: bench 7.6 at its end.) Main thread: the
  update 0.005 to 0.014 ms a frame (mean over 240 frames, standing or moving); a field redraw 0.1 to 0.35 ms, once
  every 21 m of travel or when a road, detail, drain or landmark mesh in it comes or goes; one redraw of 28 ms on Ultra
  at Jubilee House, the first there (not seen on High; most likely Metal building the pipeline for that model's first
  draw with the stand-in's program, not proven). A field redraw on the GPU: 0.08 to 0.19 ms on High, 0.08 to 0.30 on
  Ultra. GPU memory 5.8 MB on High, 6.6 on Ultra (`memory.add('grass')`).

```
Perf: grass blades (Quality.grassBlades, grassBladeR, grassNear) and the two lawns (the `lawn` finish)
Scales with: the ground's grass within R of the camera, capped by the rings: 1, 2, 4, 8 m tiles of 400 blades, about
  210k blades walked on High a frame before three leaves out the quarters out of view; none above 0.9 R
Frame, before -> after (uncapped interval, median of 6 x 240 frames, interleaved, M3 Pro, quiet, bracketed):
  High 1920x1080: from the air 7.6 -> 7.5; at eye level in grass +0.1 to +0.2 (legon-eye 7.3 -> 7.5, sc-lawn-down
  7.5 -> 7.7, sc-lawn-eye 7.0 -> 7.2); in trees and streets +0.0 to +0.1
  Ultra 2560x1440: from the air 18.9 -> 18.9; open grass all round +1.4 (legon-eye 27.2 -> 28.6); lawns +0.3; streets
  and trees -0.1 to +0.1
Draws / triangles / GPU MB: up to 16 draws more (4 rings x 4 quarters in view), none from the air; three's triangle
  count +0.3 to +0.6 M (it counts the dropped blades); 5.8 MB High, 6.6 MB Ultra; heap not compared
Main thread: 0.005 to 0.014 ms a frame; a field redraw 0.1 to 0.35 ms (about every 21 m), once 28 ms on Ultra
Worker: none   Download: none (the two GLBs re-exported at the same size)
Per preset: low and medium 0 (no field, mesh or program; the lawn finish's colour wherever the sites show); high 96
  blades / m2, 28 m, full density to 4 m; ultra 96, 32 m, 4 m
Bench flight: not run: it flies at 150 m, where the blades are off (the bench pose: -0.1 on High, 0.0 on Ultra)
Not measured: a low, fast drive as a flight (field redraws in a row), night, other GPUs and browsers, a phone (Low
  and Medium have none)
```

## What there is

- **2,051,916 plants** over the detail domain (689k broad crowns, 648k umbrella crowns, 255k small crowns, 171k young
  round trees, 39k casuarinas by the sea, 194k shrubs, 57k coconut palms), placed by the pipeline where the real
  canopy is.
- **Models from spiderbench itself**: `tools/veg/bake.mjs` serves spiderbench's checkout with its own Vite, runs its
  `buildTrees()` and `RoofPlants` in a browser and reads the geometry out of the pools they fill. Nothing of it is
  retyped. Its five tree kinds, each with: the leaf-card canopy (118 to 240 cards round a lumpy core), two solid
  crowns for the middle distance, three trunk meshes; and its shrub mound and grass cards (baked, not placed yet).
  Its textures are copied with `cp` and compared (leaf atlas and normals, bark arrays, planting atlas).
- **A ladder by height on screen in pixels**, with a dithered cross-fade between rungs and a cap on each:
  leaf cards and trunk (836 to 1,062 + 216 to 570 triangles) → solid crown and far trunk (240 to 400 + 16 to 40) →
  solid far crown (60 to 100) → a two-triangle impostor shaded as the crown's ellipsoid → nothing under `vegMinPx`.
- **Continuous detail inside a canopy** (what was built for "nanite", see below): each leaf card has a rank; a tree
  shows the share of its cards its size on screen calls for and the rest shrink to nothing in the vertex shader.
- **Which side**: cards deep on the far side of a crown are shrunk away too (not close up); solid crowns and trunks
  are back-face culled; the impostor is by construction the side that faces the camera; shadow passes draw a tree as
  its far crown only.
- **Culling, cheapest first**: not loaded (streaming radius, and nothing at all from very high up) → the chunk
  (distance for its tallest plant, then the frustum) → the 125 m cell (the same two tests) → the plant (size on
  screen; frustum only where its cell straddles it). Cells are stored tallest plant first, so a far cell is read only
  as far down as a plant can still matter.

## Where things are

| Part | File |
|---|---|
| Placement, once, city-wide | `pipeline/accra_pipeline/vegetation.py` → `public/data/v1/veg/v_<i>_<j>.bin`, `index.json` (710 bytes: a bit a chunk), `stats.json` |
| Models and textures | `tools/veg/bake.mjs` → `public/veg/models.bin` (216 kB) and the five copied textures (1.8 MB) |
| Tables shared by all sides | `src/veg/species.ts` (species, models, shapes, tones, bark) |
| The layer's shell (all that loads before flying) | `src/veg/layer.ts` |
| Worker: a chunk's records | `src/gen/vegetation.ts`, the `'veg'` job in `src/workers/gen.worker.ts` |
| The vegetation's own worker: the plants held, which on which rung, the impostors packed into blocks and culled, the textures decoded | `src/workers/veg.worker.ts` over `wasm/accra-veg/src/lib.rs` (Rust, 61 kB of wasm) → `src/wasm/veg` (`npm run wasm -- veg`); what crosses to the page: `src/veg/wire.ts` |
| The main thread: WebGL only | `src/render/vegetation.ts` (materials after spiderbench's leaf, crown and bark shaders; the lists' and the blocks' buffers; uniforms) |
| Quality | `src/core/quality.ts`: `veg`, `vegRadius`, `vegCardPx`, `vegCrownPx`, `vegMinPx`, `vegCardMax`, `vegCrownMax`, `vegDensity`, `vegShadowR`, `vegShadowMax`, `vegWind`, `vegClod`, `vegSides` |
| Shared files touched (small hunks) | `src/main.ts`, `src/workers/protocol.ts`, `src/workers/gen.worker.ts`, `src/render/lighting/index.ts` (caster and probe names), `tools/build-wasm.mjs`, `.claude/launch.json` |
| Tools | `tools/veg/shots.mjs` (pictures and counts at `tools/veg/poses.json`), `tools/veg/prof.mjs` (frame time, interleaved on and off), `tools/veg/mainprof.mjs` (the main thread's time: the frame callback off and on, the vegetation's own meters, the load), `tools/veg/server.mjs` (their own dev server, :5184) |

## Design, and why

**Placement in the pipeline, not at run time.** The stage has the whole city in front of it. A 3.125 m jittered grid
of candidates is thinned by the green fraction of the ground and by the crown each would carry, kept off buildings
(with their distance: a crown stays off the wall beside it), road surfaces, pitches, aprons, water and the hand-built
landmarks' sites (which bring their own planting), then spaced biggest first so stands have a size hierarchy.
The green fraction is the Sentinel-2 dry-season NDVI at 10 m (in the dry season what is still green is tree, not
grass), WorldCover's tree, shrub and mangrove classes, and OSM's 7,454 mapped trees and tree rows. Species, tone and
age come from low-frequency fields, so neighbours share them, as spiderbench's park does. A plant is 6 bytes:
12 + 12 bits of position in its chunk, 3 of species, 5 of size, 3 + 2 of crown shape, 3 of tone.

**One of each.** Six models, each part once on the GPU (0.4 MB for all of them); a plant on the selected rungs is
a 20-byte record (position, scale and rung, four parameter bytes) and the vertex shader builds its transform. An
impostor is the same record on each of its four vertices (eight with a trunk strip, where it is the whole tree), the
corner taken from the vertex's number; a chunk's impostors are a run of a block (third round, above).

**The preset sets the cost.** `vegCardMax` and `vegCrownMax` are the most plants on the card rung and the crown
rungs. The selector counts the plants in view by size on screen, and where more qualify than a cap it raises that
rung's pixel threshold until they fit: the nearest keep the rung, the rest step down. The thresholds in force go to
the shaders as uniforms, so the fades follow. Achimota Forest and a bare street cost the same at worst.

**Selection is not per frame, and not on the main thread.** `Vegetation.update` asks the worker when the camera has
moved 4% of its height above ground (at least 0.8 m), turned 4.6 degrees, a chunk arrived or left, or the radius
changed by a twentieth. One request at a time. Between answers the lists and the impostors' runs hold a margin (5% in
size, 14 degrees of field) and the vertex shaders fade by the live distance.

**"Nanite".** Real Nanite is a hierarchy of triangle clusters chosen per cluster on the GPU and drawn through a
visibility buffer, part of it by a software rasteriser in compute shaders. WebGL2, the baseline every preset runs on,
has none of that (no compute, no indirect draws, no storage buffers), and its gain is on dense solid meshes: Epic had
to build a separate system for foliage. What was built is the idea that carries over: detail follows pixels,
continuously, in clusters, with no pop. Clusters are leaf cards (ranked so any share of them is spread evenly through
the crown), chosen per tree in the vertex shader from its size on screen, plus the rungs above. A true cluster-DAG
renderer would be a WebGPU project on a second device, composited by depth as gpuocean is; it would pay off on the
buildings, not the trees. Not built; Kobina's call.

**What is spiderbench's and what is not.** Geometry and textures: spiderbench's, unaltered (only reordered and
packed). Shaders: its GLSL, kept line for line where the renderer allows; changed where it does not (instance
unpacking, no TAA so no per-frame dither offset, this game's haze, sky light through leaves from a uniform). Tones:
not spiderbench's (a New York autumn) but Accra's evergreens under dust (`VEG_TONES`), with `?season=wet|dry`.
Palms: spiderbench has none; the coconut palm is original work (second round, above).

## Cost

Measured 12 Oct 2026, 15:34 to 16:30, with nothing else drawing (Apple M3 Pro, Playwright Chromium, ANGLE on Metal,
uncapped). Everything timed earlier that day read about twice as long, base frame included (14.5 ms at the bench
pose against 7.6). Most likely a game tab drawing in this session's own Browser pane: the app's GPU process fell from
60% of a core to idle and the base frame halved in the minutes after that tab was sent to a still image (another
session's pipeline stage ended in the same minutes, so it is not proven). None of those earlier numbers are kept here.
Before measuring: no game tab in any pane, and the bench pose's base frame checked against the last known one.

**Frame time, vegetation off → on** (`tools/veg/prof.mjs`: `veg.setEnabled` on one page, interleaved, the median
interval of 4 rounds x 240 frames; the first pose again at the end agreed within 0.2 ms on every run):

| Pose | Low 412 x 915 | Medium 1600 x 900 | High 1920 x 1080 | Ultra 2560 x 1440 |
|---|---|---|---|---|
| the bench's start, CBD, 150 m up | 2.4 → 2.4 | 3.8 → 3.8 | 7.6 → 7.8 (+0.2) | 19.1 → 19.3 (+0.2) |
| campus from 150 m (legon-air) | 2.5 → 2.6 | 3.8 → 3.7 | 6.6 → 6.8 (+0.2) | |
| forest from 180 m (achimota-air) | 2.3 → 2.3 | | 7.0 → 7.0 | |
| from 1,500 m (high) | | | 9.8 → 10.0 (+0.2) | |
| leafy street, eye level (airport-res-eye) | 2.0 → 2.0 | 2.6 → 2.8 (+0.2) | 8.0 → 8.9 (+0.9; +1.2 in three later runs) | |
| palms on the coast, eye level (labadi-eye) | | | 6.8 → 7.6 (+0.8) | |
| gardens, eye level (legon-eye) | 2.0 → 1.9 | | 5.5 → 7.6 (+2.1) | 19.1 → 27.7 (+8.6) |
| in the forest, eye level (achimota-eye) | 1.7 → 1.9 | 2.4 → 2.8 (+0.4) | 6.7 → 9.0 (+2.3) | 21.6 → 29.3 (+7.7) |
| golf course, eye level (golf-eye) | | | 6.8 → 9.1 (+2.3) | |

(Low's intervals are two-humped on this machine uncapped, 0.4 ms and 2.5 ms: its medians are good to 0.2 ms.)

So: nothing to speak of from the air on any preset; at eye level among dense trees +2.1 to +2.3 ms on High and
+7.7 to +8.6 ms on Ultra. **That is the regression to weigh**: High's gate is 7.0 ms and those places sit at 5.5 to
6.8 without trees; Ultra's is 14 and it is at 19 to 22 without them.

**Where the eye-level cost is** (High; `prof.mjs --ablate`, parts hidden one after another):

| Part hidden | legon-eye | achimota-eye | golf-eye |
|---|---|---|---|
| leaf cards | -1.0 | -1.2 | -0.7 |
| their trunks | -0.2 | -0.3 | -0.1 |
| mid crowns and far trunks | -0.4 | -0.4 | -0.5 |
| far crowns | -0.4 | -0.2 | -0.6 |
| impostors | -0.1 | -0.3 | +0.1 |
| shadow casters | +0.2 | +0.1 | -0.3 |

And what does not move it (High, the four eye-level poses, `--qset`): 24 leaf-card trees instead of 60: nothing
(+1.8 to +2.4 still); cards only above 220 px instead of 110: nothing; 24 cards from 160 px and 450 crowns: nothing;
**no leaf cards at all, crowns in their place: 0.3 to 0.6 ms less** (+1.4 to +1.8 still); the leaves' lighting
replaced by a flat colour (a throwaway switch): 0.3 to 0.5 ms less. So it is not the card rung as such, not the
count of trees on a rung and not the lighting: it is the screen area trees cover, drawn through shaders that
`discard` (the leaf texture's cut-out on every leafy rung, and the dithered cross-fade in every vegetation material,
trunks and solid crowns included), which this GPU cannot reject before shading as it does opaque surfaces. The next
levers, none tried: the cross-fade's `discard` only in the plants that are fading (the selector knows which); leaf
cards cut to their leaves (fewer see-through pixels, in `tools/veg/bake.mjs`); opaque far crowns for the leafy
models. A depth pre-pass was costed and not built: the flat-colour test bounds its gain at 0.3 to 0.5 ms.

**Main thread** (`tools/veg/mainprof.mjs`; High unless said):

- The vegetation's own code: 0.002 to 0.003 ms a frame standing still (Low and Medium 0.001 to 0.002); turning,
  0.006 to 0.009 ms a frame, which is a request to the worker every ten frames (0.03 to 0.055 ms: the message) and
  its answer (0.010 to 0.014 ms, 0.05 at most; before the third round 0.02 to 0.03, 0.06 at most and once 1.6).
- The whole frame callback, vegetation off → on, with the GPU unloaded (a quarter-resolution buffer, the pixel
  thresholds scaled so the trees and draws are the same): +0.02 to +0.14 ms at the bench pose, +0.12 to +0.14 over
  the campus, +0.15 to +0.26 at eye level among trees, on a callback of 1.2 to 2.4 ms. That is three.js submitting
  the vegetation's draws, WebGL calls included. (The same reading before the third round was +0.17 to +0.35, on the
  busier machine: the two are not comparable to better than that.)
- At full resolution the callback's time is mostly WebGL calls waiting for the GPU, so it follows the frame time
  above and says nothing about CPU work.
- Loading, after the city is flyable (High; the vegetation is ready 1.0 to 1.6 s later): the longest unbroken
  stretches of its own code are 1.9 to 4.6 ms (three putting one program's source together), 1.2 to 2.2 ms (the lists
  and meshes made), 0.5 to 3.2 ms (a leaf texture's bytes copied to WebGL), 0.6 ms (a bark layer). Before: 6.8 to
  8.3 ms (every program in one task), 1.7 to 50 ms (a leaf texture as a bitmap, which can wait on the GPU process),
  2 to 2.4 ms six times (bark layers read back through a canvas). Low: 0.3 ms, one program. The 12 s after flyable
  hold 13 frames over 16.7 ms with or without vegetation: not its doing.
- The worker: a selection 0.0 to 0.6 ms (median), 3 ms at most (Ultra, 50,000 plants looked at); a chunk's records
  in the generator's worker 0.2 to 0.65 ms.

**The benchmark flight** (131 s, `npm run bench`, `docs/perf/2026-10-12-veg-*.json`):

| | p50 | p99 | worst after 2 s | frames over 33 ms | draws max | triangles max | GPU MB max |
|---|---|---|---|---|---|---|---|
| High, vegetation and grass off | 8.6 | 16.3 | 46.6 | 2 | 661 | 6.84 M | 360 |
| High, on (`veg-on`, `veg-on2`: before the fix below) | 8.7, 8.8 | 15.9, 16.0 | 228, 234 | 3 | 692 | 6.98 M | 387 |
| High, on (`veg-on3`) | 8.6 | 15.4 | 33 | 0 | 690 | 6.98 M | 388 |
| Low, off | 2.1 | 3.9 | | 0 | 53 | 0.58 M | 109 |
| Low, on | 2.2 | 3.8 | 14.4 | 0 | 55 | 0.57 M | 110 |

Low passes its gate. High fails it with or without vegetation (p50 8.6 against 7.0, p99 15 to 16 against 8.3,
triangles 6.84 M against 6 M without a single tree): the preset's state, not this layer's; the flight is from 150 m,
where vegetation adds 0.0 to 0.2 ms.

**What the flight found: 230 ms, once, at the same second of two flights.** A compiled program is not yet the GPU's
pipeline; on this GPU that is made at the program's first draw, and the leaf cards' first draw came 57 s into the
flight, when a tree first stood tall enough on screen. `load()` now draws every vegetation program once on nothing
(a record of zeros a list, for six frames) before the layer streams. Gone in `veg-on3`. Not covered: the shadow
casters' depth program is warmed only if a shadow cascade is redrawn during those frames.

**Memory and download** (High, at Legon; Medium; Low): textures 18.7 MB (leaf atlas and normals, two bark arrays,
uncompressed; Medium 9.3; Low none); models and the lists' buffers 0.9 MB (0.3; none); impostor blocks 14.4 MB at
Legon, 4.3 at the bench's start, up to 21.6 over the campus from the air (Medium and Low 1.4 to 7.5): 1.5 MB a block
of 16,384 plants, where the buffers a chunk had were 3.2 MB at Legon. Flying out and back returns the blocks, chunks
and plants to what they were (10 blocks, 105 chunks, 160,643 plants at legon-eye, twice). Before flyable: the
710-byte index. After: 43 kB of code (15 gzip), the worker's 9 kB and 62 kB of wasm (24 gzip; Low now takes these
too, since the worker holds its impostors), 253 kB of models (Medium and up), 0.7 MB (Medium) or 1.4 MB of textures,
then the packs as the camera moves (8.26 MB for the whole city).

Draws, the vegetation's own, High at achimota-eye: 22 list meshes (six materials), 4 shadow casters a cascade drawn,
12 blocks of impostors holding 21 runs; before the third round the impostors were 78 draws there, one a chunk in
view. Low: 2 to 5 blocks where it had 3 to 10 chunk draws.

Per preset as set now: Low impostors with a trunk strip only, radius 1.2 km, half the plants; Medium solid crowns
(450) and impostors, 1.8 km, three quarters of the plants; High 60 leaf-card trees, 600 crowns, shadows from 400
trees within 140 m, 2.6 km; Ultra 120 leaf-card trees from 80 px, 1,200 crowns, 600 shadow trees within 200 m, 3.6 km.
Ultra's eye-level cost says its values are too rich for what they buy; they were not changed (Kobina's look to trade).

```
Perf: vegetation (trees, shrubs, palms), on by default on every preset
Scales with: the screen area trees cover (not their number); caps per preset: leaf-card trees 0 / 0 / 60 / 120,
  crowns 0 / 450 / 600 / 1,200, shadow trees 0 / 0 / 400 / 600, radius 1.2 / 1.8 / 2.6 / 3.6 km
Frame, off -> on (uncapped interval, median of 4 x 240 frames, M3 Pro, the preset's viewport):
  from the air (bench, legon-air, achimota-air, 1,500 m): Low +0.0 to +0.1, Medium +0.0, High +0.0 to +0.2, Ultra +0.2
  leafy street at eye level: Low +0.0, Medium +0.2, High +0.9 to +1.2
  among dense trees at eye level (worst): Low +0.0 to +0.2, Medium +0.4, High +2.1 to +2.3, Ultra +7.7 to +8.6
Draws / triangles / GPU MB / heap MB (High flight max): 661 -> 690 / 6.84 -> 6.98 M / 360 -> 388 / not compared
Main thread: its own code 0.002 ms a frame (0.006 to 0.009 turning); three's submission of its draws +0.02 to +0.26
  Worker: 0.0 to 0.6 ms a selection (3 at most), 0.2 to 0.65 ms a chunk
  Download: 710 bytes before flyable; after, 0.1 MB (Low), 1.1 MB (Medium), 1.8 MB (High, Ultra), then the packs
Per preset: low impostors only; medium crowns; high and ultra leaf cards, shadows (values above)
Bench flight: High p50 8.6 / p99 15.4 / worst 33 ms, gate FAILS as it does with vegetation off (8.6 / 16.3 / 46.6);
  Low 2.2 / 3.8 / 14.4, gate passes
Not measured: any hardware but this machine (Low and Medium are scaled for slower devices); Safari and Firefox
  (the worker's ImageDecoder path, the multi-draw extension); night; Medium and Ultra on the flight; the grass
  shader on its own to better than 0.3 ms, which is what two loads of the same page differ by (High, a screen of
  grass at eye level, vegetation off: 6.4 to 6.7 ms with it, 6.3 to 6.9 without, two loads each; Low the same way:
  2.5 to 2.7 against 2.6 to 2.7)
```

## Not done, in order of worth

1. **The eye-level cost on High and Ultra** (above): the `discard` out of the plants that are not fading, cards cut
   to their leaves, opaque far crowns. And Ultra's values.
2. **Kobina's review of the look and the density** at places he knows (it follows satellite greenness: empty plots
   that are green in the imagery get trees).
3. **The licence** of the models, five textures and three shaders (top of this file).
4. **Ground cover**: grass blades are in (fourth round); the shrub mound is baked but not placed. The other three
   hand-built sites (Law Courts, Accra Academy, the Koomson's) still paint their grass; the `lawn` finish is one line
   in each script. The 28 ms first field redraw on Ultra at Jubilee House is not explained.
5. **Night**: trees take the moon and sky light only; the street-light texture is not applied to them yet.
6. `landmark_registry.py` and `landmark_parity.mjs` after the five re-exports; a close look at the Koomson's yard.
7. **Trunk close-up rung** (spiderbench's ridged near trunk, 700 to 2,000 triangles) within a few metres.
8. **Occlusion** at street level (not built anywhere in the game yet).
9. The renderer in a worker, if Kobina wants the draws themselves off the main thread (third round, above).

## Commands

```bash
cd pipeline && uv run python -m accra_pipeline.vegetation            # all packs, about 2 to 6 minutes (VEG_PROCS=6)
cd pipeline && VEG_PREVIEW=/tmp/vegprev uv run python -m accra_pipeline.vegetation 11,4   # one pack, with a picture
node tools/veg/bake.mjs                                               # the models, from /Users/kobina/WebstormProjects/spiderbench
npm run wasm -- veg && (cd wasm/accra-veg && cargo test --release)    # the selector
node tools/veg/shots.mjs --out=veg --q=high                           # pictures and counts (its own server on :5184)
node tools/veg/prof.mjs --q=high                                      # frame time, interleaved on and off
node tools/veg/mainprof.mjs --q=high --load                           # the main thread: per frame, and while loading
node tools/veg/mainprof.mjs --q=high --qset=pixelRatioCap:0.25,vegCardPx:27.5,vegCrownPx:2.5,vegMinPx:0.5   # the same with the GPU unloaded
```

Gotchas:
- `preview_start` may refuse a sixth dev server in this folder; the tools start their own (`tools/veg/server.mjs`).
- The picker and the probes must never draw vegetation meshes (their shape comes from their vertex shaders):
  everything hangs under two roots that `main.ts` hides from the picker.
- three frees a geometry's GPU buffers with it, shared or not: each block of impostors has its own index attribute
  over the one shared array.
- The blocks' vertex buffers are WebGL's own (`GLBufferAttribute`): three draws from them and never fills them; the
  page uploads a chunk's run as it arrives from the worker (`onFar`), before any answer can list it (messages keep
  their order). A block's first run is three's draw; the rest go in `onAfterRender` with the program and vertex array
  three has just bound (three 0.186: nothing between `renderBufferDirect` and `onAfterRender`).
- The lists' attributes rely on an `InterleavedBufferAttribute`'s offset being a plain offset into the buffer (three
  0.186 `WebGLBindingStates`): it is the list's place, far beyond one record. Two pairs of buffers travel: the one
  being drawn is never the one sent.
- `performance.now()` resolves 0.1 ms unless the page is cross-origin isolated: `mainprof.mjs` serves it so
  (`VEG_ISOLATE`); and with the GPU as the bottleneck the frame callback's time is mostly WebGL calls waiting on the
  GPU process, so the main thread's own work is read with the GPU unloaded (a quarter-resolution buffer and the
  pixel thresholds scaled to match: the same trees, the same draws).
- A plant's size on screen is computed three times (Rust `walk`, `VERT_PARS` `vegInstance`, the impostor's vertex
  shader) and must stay the same formula, or the cross-fades open holes.
- A record's scale carries its rung (`scale + 4 * rung`, Rust `select`; taken off again in `vegInstance`): scales
  stay under 4 (the largest size class is 2.88).

## 17 Oct 2026 (editor session): palms for High and Ultra, the royal palm, the trunk bend

Kobina: "since we made great hedge plants, let's improve the coconut plant: the trunk doesn't look like a coconut trunk
and the fronds look too toy-ish. It works for low and medium but high and ultra should step up the realism. Also let's
make royal palm, and add a trunk bend setting to the trees settings." Then "I don't like the trunk texture of the
coconut palms": his flight-sim assets to use if they cost no more, or their textures; and royal palms the same way.
- **The palms are made in `tools/veg/palms.mjs`** (original geometry), put into `models.bin` without baking spiderbench
  again by `tools/veg/palmpatch.mjs` (`bake.mjs` uses the same module). Each has a near crown for the leaf-card rung
  with every leaflet a two-triangle kite (its midrib point and a rank per vertex), two cheaper crowns (a frond's side
  as one folded blade, from the same frond list) and two stems. Coconut: 26 fronds (the spear, upright young ones,
  arching mature ones with their leaflets hanging in a V and drooping at the tips, two dead brown ones), about 46
  leaflets a side, three bunches of nuts, the fibrous boot; 6,660 triangles near, 284 / 72 cheaper, stems 1,504 / 84.
  Royal palm (`royal`, species 7, model 6): a column swelling in its middle, a crownshaft, 16 fronds arching hard, the
  leaflets in two ranks (one up, one down); 4,068 near, 432 / 76, stems 1,312 / 126.
- **Shading** (`src/render/vegetation.ts`): `palmFrondMaterial` (near crowns: continuous level of detail as the leaf
  cards', leaflets shrunk onto their midribs below `Quality.vegPalm` px and the kept ones widened to a pixel, so a far
  palm keeps its density and does not shimmer; leaflets glossy with a paler midrib, translucent, a few dry tips; the
  parts by kind: rachis, crownshaft, nuts by ripeness, fibre, spear, dead fronds; a shrunk leaflet's vertices stop
  early). `frondMaterial` (the cheaper crowns) keeps its blades as they were and colours the other parts by kind.
  `palmBarkMaterial`: the coconut stem with **evolveduk's bark** (the "Coconut Palm" model's trunk colour and normals,
  CC BY 4.0, once round and a tile every half metre up, as that model lays it), browner towards the crown and dark at
  the foot; the royal palm's stem and crownshaft with **PlantCatalog's textures** ("Realistic HD Royal palm (6/25)",
  CC BY 4.0). Their models themselves were not used: evolveduk's is one two-stemmed clump with alpha-cut fronds (5
  draws, 15 textures; every palm would be the same pair), PlantCatalog's 211k and 244k triangles each. The textures are
  decoded in the vegetation's worker as the others are (`palm` in `VegTexWant`; strips now allowed), loaded only where
  the near crowns are (High, Ultra). Credits in ATTRIBUTION.md.
- **The trunk bend**: 4 of the 5 jitter bits of a plant's third parameter byte (`width | bend << 3 | seed << 7`), 0 to
  15 steps of 4 degrees (`VEG_BEND_STEP`). The trunk becomes an arc over its length (`trunk` in `VEG_MODEL_INFO`: a
  palm's stem, a tree's crown base) and the crown rides on its end, on every rung, in the shadows and on the impostor
  (`vegBend`, `vegBendN` in `VERT_PARS`). A plant's own bend unless set (`vegBendOf`): coconut palms lean (most a
  little, a few far), royal palms stand straight, the other trees as they were. In the editor, Place Plant's bar and a
  plant's Properties have Trunk bend and Facing (`PlantEdit.bend`, `yaw`); picking and the selection box follow the
  bent crown. `N_ARCH` is 7 in the selector (wasm rebuilt).
- `Quality.vegPalm`: High 420 (px from which every leaflet shows), Ultra 320, Low and Medium 0 (no leaf-card rung).
  `Vegetation.setPalmDetail(on)` switches the near crowns against the cheaper ones on one page:
  `node tools/veg/prof.mjs --toggle=palms`. Pictures: `node tools/editor/palmshots.mjs [--q=] [--poses=]` (five palms
  placed on Black Star Square through the editor).
Perf: palm near crowns (detailed against the cheaper crowns on the same rung, interleaved on one page; M3 Pro, the
  preset's viewport, 5 rounds x 240 frames, the first pose agreeing with itself at the end within 0.1 ms):
  High (1920x1080): labadi-eye 7.5 -> 7.8 (+0.3); labadi-low 7.6 -> 7.7 (+0.1); bench 7.9 -> 8.1 / 8.0 -> 8.1 (+0.1
    to +0.2). Before the leaflets were cut to kites and fewer (11,146 triangles a coconut): +0.7 at labadi-eye, +0.5
    at the bench. Triangles at labadi-eye 1.6 -> 2.3 M (the leaflets shrunk away still count; they cost no pixels).
  Ultra (2560x1440): labadi-eye 26.8 -> 27.6 (+0.7 to +0.9); bench no difference.
  Memory: textures 18.7 -> 31.3 MB on High and Ultra (the coconut bark 2 x 1024^2 with mips, 11 MB; the royal strips
    2 MB); models and lists 0.9 -> 1.4 MB. Download after flyable: models.bin 253 -> 549 kB (Medium and up), the
    textures 0.8 MB (High, Ultra). Main thread and workers: nothing new a frame; a chunk's job as before.
  Not measured: other hardware; the bench flight.

## 4 Nov 2026: the trunks right side out

Kobina, with a screenshot of a tree's foot on a lawn: "The trees look awkward at the base. They look concave instead
of a circle/convex/ellipse." Every trunk in `public/veg/models.bin` was inside out. spiderbench's tube code
(`treetrunk.js`: the ring frame `b = t x n`, rings pushed `a0+k, a1+k, a0+k+1`) winds every face towards the tube's
axis, and its `computeVertexNormals` then points the normals there too; `tools/veg/palms.mjs` `stemMesh` had the same
frame and order, with outward normals of its own. The bark is drawn one-sided (`barkMaterial`, `palmBarkMaterial`,
FrontSide), so the near wall was culled and the inside of the far wall showed: a trunk's foot on the ground was the
far half of its ring, an arch rising at the middle, and the bark was lit from the side away from the sun. Checked on
the file (every trunk part, every triangle below 1.5 m wound inwards; crowns and shrubs outward) and on screen at a
park tree on Botanical Gardens Road, Legon (3660.5, 5266.4), before and after, and at a coconut palm (3660.2, 5088.7).

- The fix is in the data; nothing in the renderer changed. `bake.mjs` `trunk()` reverses each triangle and the
  normals of spiderbench's tubes (limbs too), `palms.mjs` winds its stems outward (its bands, the boot and the
  crownshaft, were already), and `tools/veg/trunkpatch.mjs` did the same once to the `models.bin` in the tree:
  18 trunk parts, the header marked `trunksOut` (bake.mjs writes it too; the patch refuses a marked file). palms.mjs as
  edited reproduces all 46 palm sections of the patched file byte for byte, so palmpatch.mjs stays consistent.
- Draws, triangles, vertices and bytes are the same; the trunk covers the same pixels from its other wall.
Perf: trunks right side out (models.bin before, after, before, one page load each; vegetation off/on interleaved
  on the page; uncapped interval, median of 4 rounds x 240 frames; M3 Pro, Chrome (Playwright's own Chromium was not
  installed that day, so `channel: 'chrome'`), 1920x1080, High; Kobina's Brave busy in the background):
  legon-eye: 7.83 / 7.78 -> 7.78 (the pose again at the run's end: 7.77 -> 7.98)
  achimota-eye: 8.98 / 8.95 -> 9.01
  trunk-close (3 m north of the Legon park tree, 1.7 m up, 24 degrees down): 7.75 / 7.64 -> 7.77
  The after run sits inside the two before runs' spread (up to 0.2 ms): no cost. Draws, triangles, bytes unchanged
  (the same meshes reordered); the counts differ between page loads with what had streamed in, not with the file.
  Bench flight: not run (data only, the same triangles; from 150 m a trunk is a few pixels).
  Not measured: other hardware; Low (impostor trunk strips, not these meshes) and Medium, Ultra (same meshes).
