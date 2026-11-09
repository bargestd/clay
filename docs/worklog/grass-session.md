# Grass session

## 9 Nov 2026: the grass lit as blades, not a glossy surface (Quality.grassCanopy)

Kobina: "the grass material used all over the game has no normal map or height maps, or anything that gives it a 3d
appearance. so much so that it only looks like grass when looking at it directly from above, in other views it shows a
glossy surface. let's fix it"

### Why it looked glossy

Every grass surface (the terrain's grass shader, the roads' grass, the hand-built sites' lawns, the blades) is a three
MeshStandardMaterial: a rough dielectric plane, F0 0.04, roughness 0.82 to 0.94. A rough plane still throws the sun back
strongly at low angles (the Fresnel term goes to 1 and the GGX lobe is wide). Computed with three r186's own BRDF on the
grass's albedo (about 0.09): looking towards a sun 30 degrees up from 5 degrees above the ground, the sun's reflection
is 2.7 times the grass's diffuse light (18 times with the sun 12 degrees up; 0.2 to 0.8 times with the sun behind). The
sky's reflection (the environment map, about 0.018 of the sky's radiance at roughness 0.94) laid a pale blue-white film
over it at every angle, and over the dark green that film is 20 to 30% of what you see. So from low down the grass was a
beige-white sheet. The ground scan (ambientCG Grass004) does have a normal map, but it tiles every 2.6 m and is gone
with distance; nothing gave the field relief beyond a few tens of metres.

### What changed

`src/render/grassGlsl.ts` `GRASS_CANOPY_GLSL` and `grassCanopyLight()`, used by all four grass materials. Where a pixel
is grass (`grsCanopy`, set by each material before its lights):

- **No sheen.** The mirror-like reflection (sun and sky, F0 and F90) is cut to a sixth (halved when it has rained:
  `uWet`, the blades laid flat and wet).
- **The sun by the direction it is seen from.** three's Lambert term for the sun is multiplied by the RPV model of
  vegetation (Rahman, Pinty, Verstraete 1993: k 0.9, theta -0.12, hot spot 0.4) over the same seen from straight above,
  so the view from above is as it was. With the sun 40 degrees up, seen from 15 degrees: 1.3 times with the sun behind
  (the hot spot round the eye's shadow up to 1.5), 0.7 towards the sun. Clamped 0.5..1.8. The vertical is the blades'
  axis whatever the slope.
- **Denser from low down.** The share of the ground that is grass grows towards the horizon (the gaps between blades
  close up): `1 - (1 - c)^(mv^-0.35)`.
- **Level 2: tufts and hollows**, about 1 and 3 m across (quintic gradient noise, its gradients from the hash, no
  trig; each size turned to its own angle so nothing lines up with roads or the screen): their slope bends the normal,
  the hollows are darker, less so from low down where the tufts in front hide them. Faded out from 12 to 4 pixels a
  tuft. Versions: gradient noise with sin/cos and three sizes, 0.35 ms at the worst pose; value noise, two sizes,
  0.17 ms but blocky from above; this one, 0.23 ms and clean.

Files: `grassGlsl.ts` (the GLSL and the lighting patch), `terrain.ts` (`grassCanopy` option, `GRASS_CANOPY` define,
the grass section), `roadMaterial.ts` (road layer 11, GRASS_MAIN; new `canopy` argument), `heroMaterial.ts` (finishes
13 and 14 on level faces; new `canopy` argument; lawn tufts at 0.35 of a field's height), `grass.ts` (the blades: no
sheen and the same sun shaping, so the near field matches the ground beyond it), `quality.ts` (`grassCanopy`),
`main.ts` (passes it on). The patch of three's `RE_Direct_Physical` throws at load if three's chunk changes.

Per preset: Low 1, Medium 1, High 2, Ultra 2. `?qset=grassCanopy:0` is the old look.

### Cost

Measured in the Browser pane (Playwright is out, Kobina 6 Nov). The pane's frame intervals are capped, and when the
Claude window is behind another one the page drops to about 1 frame a second, so frame intervals were useless. Instead,
in one synchronous call: render the scene K = 4 times into the post chain's buffer, then clear a 4 x 4 target and read
one pixel back (the queue is in order, so the read waits for all of it), and divide by K. To lift the grass above the
noise, the terrain's four meshes draw themselves 16 more times for the main camera (`onAfterRender` ->
`renderBufferDirect`; equal depth passes, so every terrain pixel is shaded 17 times), and the define is switched live
on the terrain's two materials (both programs cached after the first use), interleaved 0/1/2 in alternating orders,
12 rounds, five runs; the difference is divided by 17.

The in-page part (javascript_tool, after `__accra.idle()` at the pose; on Low and Medium use `__accra.editor.host`'s
renderer, scene and camera and render to the screen, synced with a 1-pixel `gl.readPixels`):

```js
const L = __accra.lighting, R = L.o.renderer, scene = L.o.scene, cam = L.o.camera, inBuf = L.post.composer.inputBuffer;
const meshes = []; scene.traverse(o => { if (o.isMesh && /^terrain/.test(o.name) && 'GRASS_CANOPY' in (o.material.defines ?? {})) meshes.push(o); });
const amp = { N: 0 };
for (const m of meshes) m.onAfterRender = function (r, s, c, g, mat, grp) { if (c === cam) for (let i = 0; i < amp.N; i++) r.renderBufferDirect(c, s, g, mat, this, grp); };
const mats = [...new Set(meshes.map(m => m.material))], setC = (v) => mats.forEach(m => { m.defines.GRASS_CANOPY = v; m.needsUpdate = true; });
const syncRT = new inBuf.constructor(4, 4), px = new Uint8Array(16);
const sync = () => { R.setRenderTarget(syncRT); R.clear(); R.readRenderTargetPixels(syncRT, 0, 0, 1, 1, px); };
const time = (v, K) => { setC(v); R.setRenderTarget(inBuf); R.render(scene, cam); sync();          // (the program first)
  const t0 = performance.now(); R.setRenderTarget(inBuf); for (let i = 0; i < K; i++) R.render(scene, cam); sync();
  R.setRenderTarget(null); return (performance.now() - t0) / K; };
// amp.N = 16; then time(0, 4), time(1, 4), time(2, 4) in alternating orders, 12 rounds; (median v - median 0) / 17
```

```
Perf: grass canopy (Quality.grassCanopy)
Scales with: grass pixels on screen (no cap needed: arithmetic only, no fetch); worst case standing in a field
Frame, terrain cost per draw, worst pose (Kotoka's grass 5700,-700, 5 m up, facing the sun, grass ~60% of the screen),
  M3 Pro, the Browser pane (Chromium), 1920x1080 at pixel ratio 1, High, median of 5 runs:
  level 1: +0.05 ms  (median of 10 runs: 0.05, 0.125, -0.042, 0.064, 0.055, 0.041, 0.029, -0.016, 0.045, 0.074)
  level 2: +0.23 ms  (final tufts, 5 runs: 0.227, 0.225, 0.271, 0.217, 0.255)
  Low (1280x720 at pixel ratio 1.5 = 1920x1080 drawn): level 1 +0.035 ms (0.026..0.049)
  Blades at eye level (1.6 m, same spot): one extra pass of all blade draws 0.625 ms old, 0.629 ms new (+0.004, noise)
Draws / triangles / GPU MB: unchanged (no mesh, texture or target added); High at the eye-level pose 307 draws,
  1.87 M triangles. Programs: the same materials, their variant swapped (140 at that pose)
Main thread: none (a define read at material creation)   Worker: none   Download: none
Per preset: low 1 (+0.035 ms of its 0.1 ceiling), medium 1 (~+0.05, of 0.25), high 2 (+0.23, of 0.5), ultra 2 (+0.23, of 1.0)
Bench flight: not run (Playwright tools are out); no uncapped frame interval measured
Not measured: phones, M1 / Iris Xe class (Low and Medium's hardware), other browsers; Medium itself (its terrain is
  Low's grass level, so taken as Low's number); the roads' grass and lawns separately (same code per pixel, small areas)
```

### Pictures

Before / after at six poses (1280x720, High): toward the sun the old grass was a pale beige sheet, the new is green
with the blades showing; with the sun behind, a natural green (the first tuning, k 0.8 / theta -0.2 / hot 0.6, was
lime and was toned down); from straight above, unchanged in its patches but a little greener (the sky's white film is
gone) and with the tufts' mottling. Value noise showed a square lattice from above (smoothstep), and blocks even with
quintic easing and turned octaves; gradient noise does not.

Look-dev tools: `accra-grass` in `.claude/launch.json` (:5235, HMR off), whose config
(`tools/vite.grass.config.ts`) saves `POST /__shot/<name>.jpg` bodies (a canvas data URL) into `$SHOT_DIR` (set in the
launch entry to this session's scratchpad), because the pane can reach only the page's own origin. In the page:
`toDataURL` in a rAF after the game's frame (the buffer is still there), then `fetch('/__shot/x.jpg', {method: 'POST',
body})`. The game's sound is off in that origin's storage (`accra.sound`, Kobina asked mid-session).

### Open

- Not committed (not asked). `terrain.ts`, `grass.ts`, `heroMaterial.ts`, `quality.ts`, `main.ts` carry other
  sessions' uncommitted hunks: commit only this session's.
- Medium could take level 2 for +0.23 ms here (92% of its 0.25 ms ceiling, on slower hardware): left at 1.
- Back-lit blades glowing (translucency) is only in the blades' own shader near the camera; the far field has none.

## 9 Nov 2026 (later): grass controls, varieties, new growth, plants and flowers, the Grass entity

Kobina: denser blades; control in Properties of distance tiers and density; bumpy heights (settable); new growth as an
option with its density; grass varieties; shrubs and flowers in grassy places as an option; its own thread; a Grass
group entity with one "All grass" entity, grass picked by clicking it on the canvas.

### What was built (committed c92b98a)

- **Settings** (`src/grass/settings.ts`): GrassRec in world.json `grass` (none saved while it is the defaults): distance
  tiers (out to, blades a m²; up to 5), height, bumpiness, new growth (on, density), six varieties' shares (carpet,
  couch, guinea, spear, goosegrass, elephant grass), plants (on, a m², flowers on, eight kinds' shares), wind, season
  (null: the game's ?season). `tiersFor` caps them by the preset: Quality.grassBlades is now the most blades a m² any
  tier may have (High 1200, Ultra 1600), grassBladeR the furthest reach (28 / 32; the default last tier stretches to
  it). grassNear and grassClose are gone (the tiers replace them). New Quality.grassPlants: the plants' reach (High
  30, Ultra 40, else 0).
- **Its own thread**: `src/workers/grass.worker.ts` (client `src/grass/client.ts`) makes the blade tiles
  (`src/grass/blades.ts`) whenever the tiers change and the plant models (`src/grass/plants.ts`) once. Where blades and
  plants stand is still decided on the GPU each frame; nothing about the grass is on any CPU between frames.
- **Blades** (`src/render/grass.ts`): one ring a tier, its tile the power of two holding ~250 blades at its density
  (small tiles keep the square close round the tier), squares snapped to their own tiles, the ring within dropped blade
  by blade (`uGHole` is now a square in metres). Nine-vertex blades (four pairs and a tip: a leaf, or a seed stalk with
  its head) in the tier that begins within 2 m, triangles beyond. The shader: density from the tier uniforms (blended
  into the next over the last tenth of a tier, the last fading over its outer quarter), the variety by ~5 m patches
  (turned, edges jittered per blade) dealt by the shares (lawns: carpet or couch, mown), heights spread by bumpiness
  and lifted on the ground's tufts (`grassTuftHeight`, the same noise as the terrain's relief, `GRASS_TUFT_GLSL`),
  tussock grasses gathered on them, seed heads per variety (spear grass plumes more in the dry season), wind from
  uGrass.w (also scales the ground's and road grass's gusts). New growth: its own ring within 5 m, triangles, 2.5-9 cm,
  fresh light green. `set(rec)` updates uniforms at once and re-makes rings (worker) only when the tier plan changes.
- **Plants and flowers** (`src/render/grassPlants.ts`): eight kinds (coat buttons, sensitive plant, lantana, Siam weed,
  blue snakeweed, wireweed, morning glory, a young palm), vertex-coloured geometry (no textures, no discard), two models
  each (near within ~10 m, far to the reach, shrinking away). Per kind and model one instanced draw over cells round the
  camera; the vertex shader drops a cell unless the dice, the kind's patches (~a third of the ground), the blades'
  field (grass, not road or floor) and the distance band all agree. Flower colours per plant from the kind's palette;
  flowers off drops every flower vertex (petals, eyes, throats).
- **Editor**: `src/editor/modules/grass.tsx` (kind `grass`, added at the vendor seam `core/types.ts`): the Grass group
  (`g:grass`) with All grass (`grass:all`); a click on ground of the grass or sparse class picks All grass, below any
  body standing on it (BODY - 6); its eye hides blades and plants. Pane `src/editor/panels/grass.tsx`: Grass (count of
  blades and plants round the camera, height, bumpiness, wind, season), Distance tiers (per tier out to / blades a m²,
  the preset's cap shown where it bites, Add a tier / Remove the last / Defaults), New growth, Varieties, Plants and
  flowers (density a 100 m², flowers, kinds), Back to the defaults. Checked in the pane: the rows in Entities, the
  pane, a click on grass selects All grass.

### Cost (High, 1080p, Kotoka 5700,-700 at 1.6 m facing the sun, the Browser pane; synchronous renders, see above)

```
Perf: grass blades + plants (Quality.grassBlades / grassBladeR / grassPlants; the Grass settings)
Scales with: the tiers (blades a m² x the rings' squares), the plants' reach; only within the reach of the ground
One extra pass of all blade draws: old blades 0.625 ms -> first build 1.97 ms -> reshaped 0.82 ms
One extra pass of all plant draws: first build 0.83 ms -> reshaped 0.32 ms
Whole layer on vs off (blades + plants, the scene drawn into the post buffer): first build +3.15 ms -> reshaped +1.52 ms
Candidate blade vertices a frame: old ~1.2 M, first build ~2.5 M, reshaped 0.88 M
Draws: +16 for the plants (8 kinds x near/far), the blades 20 (5 rings x 4 quarters; were 16)
Per preset: Low / Medium none; High caps 1200 a m² / 28 m / plants 30 m; Ultra 1600 / 32 m / 40 m
Not measured: the old layer's whole on/off (only its per-pass), Ultra, other hardware; the bench flight
```

The reshaping, after the first build cost 3.15 ms: tiles sized for ~250 blades (squares hug the tiers), nine-vertex
blades only within 2 m, new growth as triangles in its own small ring, plants' reach 40 -> 30 m on High and a fuller
cell (0.85), a lighter lantana. Defaults now: 900 / 240 / 55 / 14 blades a m² to 2.2 / 7 / 14 / 28 m (the old profile
was ~768 within 2-3 m, ~100 at 4 m, ~25 at 8 m, ~6 at 16 m), new growth 160, plants 0.12 a m².

Look fixes found in the pane: `patch` is a reserved word in GLSL ES 3.0 (the plant shader failed: renamed); the plant
leaves were painted dark and went near black in linear (G() now x2.1); wireweed's leaves were too small to see (made
larger); spear-grass plumes were broad paper-white diamonds (narrower, greyer).

### Open

- The whole layer costs ~1.5 ms at eye level in a dense field on High, over the 0.5 ms a feature ceiling (the old blades
  alone were ~0.6): Kobina's to trade. Cheaper settings in the pane (fewer blades in the far tiers, no plants) or a
  lower cap on High.
- One grass entity for now; drawn grass areas overriding the settings inside an outline would follow the Sea life
  pattern (addDrawTool + ring + a per-area texture or uniform list).
- Not committed. Other sessions' hunks share terrain.ts, grass.ts, heroMaterial.ts, quality.ts, main.ts, worldEdits.ts,
  host.ts, modules/index.ts, panels/index.ts, vendor core/types.ts.

## 9 Nov 2026 (third round): culling in wasm, no tiers, grass seen from higher up

Kobina: "at very high densities it seems quite expensive. Are we culling aggressively? ... are we doing this in wasm?",
then "let's do all these, plus any other thing that can bring costs down further. also I don't like the tiered
densities idea. sadly even for close distances no blades show, unless very close to the ground".

Found first (in the pane, no camera moved): with quarter-ring culling ~619 k of 883 k candidate blade vertices were
processed at eye level where only ~219 k were in tiles in view (2.8x); from 6.5 m up only 7% of tiles were in view; in
the city the ground within 32 m was grass on 0% of cells (Makola, Oxford Street, Airport City, Legon; 12% at Kwame
Nkrumah), so nearly all blade work there found nothing. Blades are vertex-bound (86% of a pass's cost stays at a
quarter of the pixels).

### What changed

- **No tiers.** GrassRec has `density` (blades a m², the same within reach), `reach` (m) and `cover` (layers of blades
  that may cover the ground as seen: a blade stands up over many pixels, ~50 at 8 m, so far off or seen low a few hide
  the ground). Density at a blade: min(density, cover / (1.5 x 0.25 m x height) x sin / (d3 x px)), d3 the eye's 3D
  distance, sin the camera's height over it. Quality: grassBlades (most a m²: High 1200, Ultra 1600), grassBladeR (reach:
  High 60, Ultra 80), grassCover (High 4, Ultra 6). Defaults 700 a m², 60 m, 4. Blades show while the camera is within
  0.9 of the reach of the ground (54 m on High).
- **Rings** double in distance (0-2, 2-4, 4-8, ... to the reach): 7-vertex blades within 2 m, triangles to 8 m, tufts
  of three on one foot beyond (5 vertices). Each made for the most it may need (sin 1); each tile's triangles listed by
  the blades' shares, so a ring thins by drawing the first part (setDrawRange) for the camera's height every frame,
  with nothing made again. Tile sizes ~400 candidates (16-bit indices bound).
- **Culling in Rust/wasm** (`wasm/accra-grass`, built by `npm run wasm grass`, 35 KB, in the grass worker): the tiles
  each ring draws a frame (instanced `aTile` lists): in a frustum padded 14 degrees (the list is a frame old), within the
  reach, not inside the ring within, over grass (the pipeline classes widened a cell; lawns and road grass found by the
  worker in copies of the landmark and road meshes' positions and marks, counted in 2 m cells and taken back when a mesh
  leaves). The plants are placed there too (exact lists: dice, the kind's patches, grass under, view; near and far),
  drawn as instance lists.
- **Noise texture** (src/grass/noise.ts, 256x256, tiling every 64 m, made in the worker): the varieties' warp and the
  tufts' heights looked up instead of hashed per vertex. The gusts stay computed (they match the ground's).
- Variety patches warped and dithered (no hard-edged grid shapes).
- Found and fixed on the way: a ring's tiles were cut at its nominal distance while the ring round it left out its whole
  square, so the band between was bare (a V-shaped light band in the views); density from the horizontal distance
  made the ground under a raised camera "near" (3 ms from 25 m up); draw ranges counted indices three times.

### Cost (High, 1080p, Browser pane, synchronous renders; one extra pass of the blade or plant draws, and the whole
layer drawn or not)

```
                       blades    plants    whole layer
Kotoka, eye level      0.72 ms   0.03 ms   1.00 ms   (first plant/tier build: 1.97 / 0.83 / 3.15; tiers reshaped: 0.82 / 0.32 / 1.52)
Kotoka, 8 m up         1.21      0.03      1.56
Kotoka, 25 m up        1.04      0.01      1.31
Makola (city)          0.006     0         ~0 (within noise)
```
The tiers build drew blades only to 28 m and almost none seen from above a few metres; this one draws them to 60 m and
from up to 54 m. The quarter-resolution check: 1.10 of 1.28 ms stays (vertex-bound).

### Rings split by distance (same day, Kobina: "Yes, do it")

Each ring is three draws over its one tile geometry and material: its tiles sorted by the worker (wasm `cull`) into
the inner half of its band (from `from`), the outer half (from from x sqrt 2) and the corners past its own distance
(from `to`), each thinned (setDrawRange) for its own nearest distance from the eye. Draws: up to 21 (7 rings x 3; parts
with no tiles are not drawn).

```
                       blades          whole layer
Kotoka, eye level      0.72 -> 0.56    1.00 -> 0.74 ms
Kotoka, 8 m up         1.21 -> 1.00    1.56 -> 1.41
Kotoka, 25 m up        1.04 -> 0.87    1.31 -> 1.14
Makola (city)          0               ~0
Kobina's own settings that afternoon (2500 a m², 173 m, cover 10.5, height 2.25: High caps them to 1200, 60 m,
4): eye 0.52 / 1.08, 8 m 0.65 / 1.12
```

### Open
- WebGPU compute culling with indirect draws (per blade, with occlusion) not started: its own project.
- The grass mask takes the ground classes when they load; the editor's painted ground is not sent again.

## 9 Nov 2026 (fourth round): reach 350 m by default, 800 at most; grass seen from higher up

Kobina: "if reach is how far into the distance I can see grass, then make the max value 800, and set the default value
to 350 ... when the camera is higher up, not much grass detail shows but you should see grass to a farther distance".

What stopped it: High capped the reach at 60 m; the field (the ground and what lies on it, half-metre texels with every
road and paving mesh stood in at four samples a texel) reached ~86 m; far off a blade is under a pixel.

- Reach: default 350 m, slider to 800 (settings.ts grassOf clamps 2..800); Quality.grassBladeR High 350, Ultra 800.
  Blades are drawn while the camera is within 0.9 of the reach of the ground.
- **Two fields** (GrassField in grass.ts): the near one as before (±86 m, 0.5 m texels, 4 samples), kept up only while
  the camera is under NEAR_AGL (50 m) over the ground; the far one to the reach + 80 m (High ±430 m at 576 texels,
  1.5 m; Ultra ±880 m at 768, 2.3 m; 2 samples a texel; its look-down camera 250 m up seeing 500 m), drawn again after
  64 m of travel. Each blade reads the near field where it is kept up and holds the root, else the far one. Plants
  read the near field and are hidden above 50 m.
- **Far blades grow** to stand MIN_PX (4) pixels tall, by at most FAR_GROW (5) times, width with them: far off a blade
  stands for a tuft. The density cap divides by the growth (each covers more), on the GPU and in the rings' plans.
- Rings to the reach (9 to 350 m, plus the new growth), tiles to 16 m; in wasm a large tile asks a coarse 16 m count
  map of the lawns' and roads' grass instead of its 2 m cells.

Cost (High, 1080p, Browser pane, synchronous renders, defaults: 700 a m², reach 350, cover 4):

```
                 blades    whole layer   (reach 60, the round before)
eye level        0.71 ms   0.99 ms       0.74
8 m up           1.36      1.91          1.41
25 m up          1.73      2.20          1.14
60 m up          1.56      2.03          (no blades drawn)
120 m up         1.14      1.38          (no blades drawn)
Makola (city)    0         0
cover 2 instead: 8 m 1.12, 25 m 1.35, 60 m 1.16 (about 40% less; sparser far grass: scratchpad cover-ab.jpg)
Field redraws: 0.05-0.13 ms main thread, 0.7-1.1 ms GPU each (near after ~21 m of travel, far after 64 m); one first
draw took 16.8 ms (first use)
GPU memory: far field +13 MB on High (576² half floats x2, 1152² RG8 + 24-bit depth), +24 MB on Ultra
```

Open: the whole layer is ~2 ms seen from 8-60 m over a full field on High (four times the 0.5 ms a feature ceiling):
Kobina's to trade (Fullness far off, Reach); the far field's 1 ms GPU redraw every 64 m of travel could be spread over
frames if it shows as a hitch.

Kobina, after the 60 m side by side: "Make it 2". The default cover (Fullness far off) is 2 (settings.ts defaultGrass);
the presets' caps stay (High 4, Ultra 6). Cost with it, measured above: 8 m 1.12, 25 m 1.35, 60 m 1.16 ms.

## 9 Nov 2026 (fifth round): Kobina's scrub slider in the panes; the grass pane cleaned up

Kobina: "I have made a new slider component in /Users/kobina/WebstormProjects/scrubby-slider customise it for our use
in the dock tabs and options bars use it first in the grass properties dock panel. also clean up the grass properties
dock panel, it has noise".

### What was built (committed c92b98a)

- **The slider, copied with cp** into `src/editor/vendor/scrubby-slider/` (`scrubby-slider.tsx`, `scrubby-slider.css`,
  and the CSS again as `ScrubbySlider.css`, the name the component imports; checked with cmp). Two edits, marked
  `ACCRA`: the two `useRef<number>()` timers take `undefined` (React 19's types refuse no argument). Noted in
  `src/editor/vendor/README.md`.
- **`src/editor/ui/ScrubField.tsx`**: the editor's field around it. One undo step a gesture, as HistorySlider's (the
  first change of a drag, label drag or typed value pushes the step, the slider's `onCommit` ends it); the description
  as its tooltip; `variant` 'dock' (label inline at the left, 42% of the row) or 'bar' (label inset, 160 px wide, for a
  tool's options bar: built, not yet used by any bar).
- **`src/editor/ui/scrub.css`**: its `--scrubby-*` variables set from Clay's tokens (sunken field, accent fill and
  handle, muted label and unit), the typing state on the panel's background instead of white, and a unit's leading
  space kept (`white-space: pre`: " m" apart, "%" and "×" tight).
- **Panes as config**: a slider item with `scrub: true` (and `suffix`, `precision`) is drawn as a ScrubField
  (`items.ts`, `Panel.tsx`); every other pane is unchanged.
- **Grass pane** (`src/editor/panels/grass.tsx`), the noise taken out: every number a scrub field with its unit
  (/m², m, layers, ×, %, /100 m²); the three "This preset" rows gone, the preset's cap now in the field's tooltip;
  the per-section Defaults button and the untitled section with "Back to the defaults" replaced by one "Reset to
  defaults" at the foot; the "Round the camera" count moved to the Object group (shut, last); sections Blades (density,
  reach, far fullness, height, bumpiness), New growth, Wind and season (Season's slider is "Dryness", in %), Varieties
  (shut), Plants and flowers, Plant kinds (shut). Shares and bumpiness show in % (stored 0..1 as before).

### Checked (Browser pane, :5235, High)

- The pane opens on All grass with Kobina's saved values (2600 /m², 350 m, 5 layers, 1.2×, 55%, new growth 890).
- Dragging Reach: one undo step "Grass reach"; undo back to 350 m. Typing `0.5*3` into Height: 1.5, one step; a drag
  of the same field after typing: a second step (the typed commit closed the first). Both undone; the editor's Save
  is lit though the values are back where they were.
- tsc clean.

### Cost

Editor UI only (the shipped build has no editor): no per-frame work, a pane re-render a change as with Clay's slider.
Not measured.

### Open

- The options bars still use Clay's sliders; the 'bar' look is built and not yet seen in a bar.
- Not committed (not asked).

### The scrub slider in the other panes and the options bars (same day)

Kobina, asked whether to move every pane and options bar to it: "Not all about 40% of them when the range not large".

- **The rule** (`fitsScrub` in `src/editor/ui/ScrubField.tsx`): a slider is drawn as the scrub field when its range
  holds at most 60 steps ((max - min) / step <= 60), so a drag across a pane's field (about 144 px) moves at least
  about 2.4 px a step. Counted over the editor's 232 sliders (206 pane items, 26 options-bar sliders; 186 with a range
  fixed in the source): 73 of the 186 fit (39%); the next steps up are 68 (41%) and the large cluster at 100 steps
  (0..1 by 0.01, 0..100 by 1) and over, which stay Clay's. Ranges known only at run time (drain size by kind, water
  levels, power line heights, the wall's piers, zoom speed) are decided by the same rule when drawn.
- **Where it is applied**: two marked seams in Clay rather than 200 call sites. `vendor/sculptor/ui/controls.tsx`
  `Slider` (every pane's slider goes through it: HistorySlider, the Look panel, Bridges' rotation, Clay's Sound panel)
  draws a ScrubField with its onEditStart / onEditEnd as the gesture's start and end (`history: false`: the undo stays
  the caller's); `ToolOptions.tsx` `MiniSlider` (the options bars, `selection.tsx`'s too) draws the bar look for a
  straight range (not the sculpt radius's curved track), with no undo of its own as before. A pane item with
  `scrub: true` takes it whatever its range (the grass pane).
- **Options bars switched**: road and bridge Width, tunnel Width and Height, wall Width, paint road Spacing and
  Smoothing, the sculpt brush's Smoothness (Radius, Strength, Feather stay sliders).
- A long label in a pane wraps to two lines (scrub.css) rather than being cut short.

Checked (Browser pane, :5235): Planted Area's pane: size classes and the ten species shares as scrub fields, Plants a
hectare (10..1200) still Clay's slider, long labels on two lines; a drag of Street tree is one undo step "Planting
mix", undone to 0.30. Sea: all 0..2 by 0.01, unchanged. Drop, hedge, power line, structure, weather: the small ones
switched. Sculpt bar: Smoothness a scrub field beside Radius / Strength / Feather sliders; a drag sets it, no undo step
(as before); put back to 0.5. tsc clean. Not opened: the Vehicles / People / Humans windows and the Look panel (same
`Slider` path as the vegetation pane).

Then the grass pane on the rule too (Kobina: "Yes, follow the rule"): the `scrub` override on a slider item is gone;
Panel.tsx applies `fitsScrub` to every slider item, the item's `suffix` after the number on a scrub field and in
brackets after the label on Clay's slider. Grass: Density (/m²), Reach (m), New growth Density (/m²) and Plants
Density (/100 m²) are Clay's sliders; Far fullness, Height, Bumpiness, Wind, Dryness, the varieties' and plant kinds'
shares scrub fields. Checked in the pane after a reload; tsc clean.

## 9 Nov 2026 (sixth round): grass out of cars and from under what stands on the ground

Kobina: "why does the grass grow through thing. like when a car passes or is parked over grass, tall grass is shows
up in the car's cabin and on top of it, even on the sides. it's similar with other objects too. why? how do we fix
it." Then: "Yes, build both".

### Why

Where blades grow is the field (`src/render/grass.ts`), drawn every 20 m or so from what lies on the ground: roads,
kerbs, drains, the sites' floors, drawn roads, and only surfaces from 3 m below to 2.2 m above the ground. Nothing
else was in it. The street's vehicles are on the GPU only (the snapshot texture), so the field could not hold them;
the game's move every frame. Guinea grass stands to 1.25 m and elephant grass to 2.8 m (times the height setting and
up to about 2.4 times on a tuft), and a car's floor is about 0.3 m up: the blades stood inside the shell, seen through
the glass and out of the roof and sides. Furniture, walls, gates, hedges, placed assets and buildings were not in the
field either; a wall's top and a kiosk's roof are above 2.2 m.

### What was built (committed c92b98a)

- **Cars press the grass** (`Quality.grassPress`, `src/render/grassPress.ts`): each frame while the blades are drawn,
  a one-byte map round the camera (a quarter-metre texel; 64 m half side on High, 128 on Ultra) of how much each spot
  is pressed: 1 under a vehicle's box (its model's half length and width, rounded corners), falling to 0 at 0.75 m.
  One draw of a box a street vehicle record (placed and turned as its soft shadow is, from the same two snapshots and
  the same blend: it cannot lag the car), one of the game's vehicles (`GameDraw.pressBoxes`, `GameMode.pressBoxes`:
  their body matrices, the model's x axis its length), kept by their greatest (MAX blending, no depth). A vehicle more
  than 1.6 m above or below the grass's ground there (a bridge, a deck) presses nothing. Blades (`#ifdef
  GRASS_PRESS`): none where pressed over 0.96; beside a vehicle lower (to half), laid away from it (two more fetches
  for the way), out of the wind. Plants: none where pressed over 0.1.
- **What stands on the ground holds the grass out** (`Quality.grassStand`): the field's meshes are of three kinds.
  Lie (as before, window -3..2.2 m; now also `surfpatch` and `structures`), stand (window -3..4.5 m: `props`,
  `walls_`, `gates`, `hedges_`, `placed_assets`, `detail_shelters`; an instanced model taller than 6 m is left out:
  a pole, a mast, a billboard, a palm), build (any height: `chunk_`). Left out on purpose: street lights, road signs,
  signal heads (poles: nothing seen from above, 0.15 ms a field), shop gates (on shop fronts), wall spikes (on walls),
  trees, people. The groups of a layer are watched for meshes added later (placed assets, structures, gates). An
  instanced mesh's instances are drawn as they are when the field is drawn (count and matrices; not culled: its
  instances spread), and a change in place (count or matrices' version, looked at every 16 frames) redraws the fields
  that hold its kind. The far field holds lie and build only. What stands and the buildings go into the field on the
  frame after the rest, with its third pass (`finishField`): no frame pays for both halves; the blades read the field
  as it was until it is whole. What stands at the start and the buildings wait for their first draw (a chunk behind
  the camera has its index buffer put up by its first draw, which the field is not to be).
- Fixed on the way: an instanced stand-in was culled by its model's sphere at the mesh's origin (never drawn away
  from the world's middle); the field's programs were compiled for the screen (sRGB out) and again at their first draw
  into their targets, and a mesh with normals is a program of its own in three (`HAS_NORMAL`), compiled at its first
  field draw in flight (the landmarks' parts did that before this round): now warmed with and without normals, for
  their targets.

### Checked (Browser pane, :5235, High, my own tab; Kobina's tab and its unsaved edit untouched)

- A test box in Kotoka's field (the game's boxes swapped for one at 5698,-695 in the page): the tall grass in it gone,
  the blades at its edge lower and laid away; off, as before.
- The street's boxes against the records (the map read back once, Labadi 8841,-5114): a parked car's box centred to
  0.01 m, 7.0 m² for 7.0 wanted, its long axis at 61° for the record's 63°; moving cars 0.4-0.5 m off this snapshot's
  place (drawn between two snapshots, as their shadows are).
- The field's what-lies-on-the-ground map at Legon (3488,5104), roads only against everything: the buildings'
  footprints, the plots' walls (thin lines), the kiosks (small squares), nothing else.
- Not seen: a real street car parked on grass (none found: the parked cars sit on paving or sand), the game's own car
  in grass (the axis from the code: the vehicle program draws the game's record turned by none, the street's turned
  by yaw - 90°, so a model's length is its x axis).

### Cost

```
Perf: vehicles press the grass (Quality.grassPress), objects hold it out (Quality.grassStand)
Scales with: the press map: its texels (512² High, 1024² Ultra), the vehicle records (the street's cap + the game's
  16); the blades within the map one fetch each (three beside a vehicle). The field: the meshes over it, drawn when it
  is drawn (every ~21 m near, ~64 m far), nothing a frame
Frame (M3 Pro, the Browser pane's Chromium, 1920x1080 at pixel ratio 1, High; synchronous renders into the post
  buffer and a 1-px read, the blade draws drawn 9 times a frame, the press define swapped live, 6 rounds interleaved):
  the blades, Kotoka eye level: +0.06 ms a blade pass (five runs: -0.02, 0.03, 0.06, 0.07, 0.11; one pass 1.18 ms)
  the press map's draw: 0.041 ms a frame (20 back to back, 11 vehicles), main thread 0.005 ms
Field redraw (synchronous, 8 rounds interleaved, a 1-px read's quarter taken off), before (roads only) -> whole ->
  split (first frame / second frame):
  Makola near: 0.44 -> 0.45 -> 0.32 / 0.12 ms
  Legon near:  0.33 -> 0.39 -> 0.17 / ~0.34 ms;  far: 0.32 -> 0.35 -> 0.26 / ~0.13 ms
  (with the poles still in, Makola's whole was +0.3 to +0.8 ms: why they are out)
  In flight over three places after the fixes: no field frame over 1.6 ms
First field after load: 26.5 / 26.6 ms, 41 with grassStand:0 (single loads; 28-30 before this round)
Draws: +1 a frame (+1 with game vehicles); the field draws 25-60 stand-ins where it drew 9-22
Programs: +2 (the press map's street and game draws, compiled ahead for its target); the blades' and plants' with
  GRASS_PRESS in place of the plain ones; the field's four variants warmed (two were compiled in flight before)
GPU memory: +256 kB High, +1 MB Ultra (registered, 'grass')
Per preset: low / medium 0, 0 (no blades); high 64 m, 2; ultra 128 m, 2
Bench flight: not run (Playwright is out); frame intervals not measured (the pane)
Not measured: Ultra's 1024² map, other hardware, the densest traffic in the map (the box count only adds
  vertices), a game vehicle's box on screen
```

### Open

- The game's own car in tall grass, looked at in the game.
- A building with glass at street level in a grass cell still holds its blades out by its roof only (fine); the M5
  authored buildings drawn by packed faces (`hero_`) cannot be stood in for by a plain material and are not in the
  field.
- People and dogs walk through tall grass as before (left so: grass round a walker's legs is right).

### Committed (9 Nov 2026, Kobina: "Yes, commit")

c92b98a: every round of this session (canopy, settings and varieties, plants, the Grass entity, the wasm culling,
reach and the far field, the scrub slider, the press map and objects held out), this session's hunks only. Staged in a
private index (`GIT_INDEX_FILE`) as HEAD plus the hunks picked from `git diff -U0` (a quality preset's two lines: the
second only; terrain's defines without the cuttings' `CUT_DROP`; grass.ts without the cuttings' `uGrX`), checked in a
scratch worktree (tsc clean; the page on its own server: grass drawn, every program linked), then the shared index
reset for those paths. Left in the tree: other sessions' hunks in the same files, and this session's
`.claude/launch.json` entry (`accra-grass`: its scratch path is this machine's).
