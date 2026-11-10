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

## 9 Nov 2026 (seventh round): grass patches picked and set one by one; grass where there was only paint

Kobina: "now that we have a working grass system, let's work on making grass patches (areas) selectable and
customisable individually / independently. also check other places where grass is supposed to be that have just
coloring or painting. one such place is the bottom of the achimota forest." Then, seeing the first cut: "a lot of these
disjoint patches should be merged, cos there's no space between them."

### Patches (pipeline stage `grasspatches`, editor-only data)

`pipeline/accra_pipeline/grasspatches.py` (in run.py after `ground`): the 10 m ground classes as patches, each a stretch
of one kind of ground that touches itself (8-connected, bits a cell apart joined by a closing): grass (classes 2 and 4
together), forest floor (3), wetland (6). Cut only by roads: `ways-edit.json`'s ways at their width, a cell wherever
they touch, but not the tracks (class 14) and not unpaved roads under 5 m (Achimota Forest has ~30 dirt service roads
3.6 m wide: with them cutting, its floor was 6 ha pieces; without, one 441 ha patch). Nothing split for size. Bits under
12 cells join the nearest patch of their kind within 40 m. Every cell of those classes is in one patch.
Output `public/data/v1/ground/grass_patches.bin` (gzipped; header, kinds, boxes, areas, run starts, runs of (row, first,
past the last)): 82,740 patches, 862,816 runs, 3.77 MB gzipped (6.6 MB raw), 10 s. Sizes: 79,057 under 1 ha, 5,078
1-10 ha, 467 10-100 ha, 61 over 100 ha (the largest 92 km² of rural grass). The game never reads it; the editor reads it
when it opens (`src/editor/grassPatches.ts`: a 64-cell bucket grid of the boxes, a binary search of a row's runs).
First cut (roads.pkl's every surface, buildings cutting too): 152k patches, mostly scraps between houses, 8 MB of runs;
then without buildings and with scraps merged: 74k; then Kobina's rule above (no splitting, only real roads).

### Editor (`src/editor/modules/grass.tsx`, `panels/grass.tsx`)

- A click on grass picks its patch: a row under Grass ("Forest floor 441 ha", "Grass 28 ha"; id `grass:<build tag>-<n>`)
  made as the click lands (`materialise`), outlined on the ground (its cells' outer edges, a FatLine, 64k segments at
  most). A patch row with its cells under the pointer is found first, so a saved one wins over a rebuilt stage's.
  Ctrl/⌘ adds to the selection (the editor's rule); a change in the pane goes to every patch picked.
- A patch follows All grass until one of its settings changes (then `rec` is its own; the pane says which, and "Follow
  All grass" puts it back). Its pane: All grass's settings less Reach and Far fullness (the levels of detail, the same
  for all the grass) and less "Grows on" (All grass's alone). Object group: ground, area, blades in view.
- Saved in world.json `grassPatches` (new `GrassPatchRec`: id, name, kind, runs as base64 u16, box, area, rec or null,
  hidden) when it has its own settings, is hidden, or was renamed. Its cells go with it, so a rebuilt stage never
  loses an edit (the kerbs' renumbering trap).
- Checked in the pane (my tab): pick, outline, the pane's two states, undo/redo (back to following, the game's patch
  list empties), a second patch picked with Ctrl and a change reaching both (each keeps its own height), the eye,
  Save into memory and read back (`patchesIn`): the same runs and boxes. Not saved to a file. The pane's scrub fields
  were not dragged by hand (the change went through the same `setData` path).

### The game (`src/render/grass.ts`, `grassPlants.ts`, `src/grass/settings.ts`)

- `setPatches(list)`: a slot each (up to 255), a table of their settings (`PATCH_TEX_W` 8 float texels a row, row 0
  All grass's: density, height, bumpiness, new growth, wind, dryness, cover, the varieties' shares, each plant kind's
  density, flowers). Pass 4 of a field (only while some patch has settings of its own): which patch each texel is in,
  by the cell the ground pass took most of its grass from (the same jittered borders), from a 192-cell window of the
  class grid filled on the CPU from the patches' runs. The blades read their slot and, in a patch, its row; the
  rings are made and drawn for the most any patch asks (`bound`); the worker places plants for the most any patch
  asks of each kind and the plant shader keeps as many as its patch asks.
- World.json's patches go to the game at load (`main.ts`: `patchesIn`).

### Grass where there was only paint

- **Forest floor** (Achimota Forest and every wood: 1.85 M cells): the leaf-litter class had no blades. New All grass
  setting "Grows on": how much of each kind of ground grows blades and plants: grass 100%, sparse 40% (as before),
  forest floor 35%, wetland 0% (marsh and the mangroves' mud share the class; left to Kobina). The field's ground pass
  and the patches' pass weigh the classes by it (`uGrows`); the worker's culling marks the classes that grow any.
- **Made ground's grass on the hand-built sites** (`turf` finish 13: the cuttings' banks, Kempinski's planters): the
  worker counted it as grass but the field took it for a hard surface. Now wild grass grows from its surface, as on
  the roads' grass, and grass surfaces count as ground up to 10 m over the terrain (the Achimota Overhead's banks are
  up to 6.7 m over it; anything else still only to 2.2 m).
- **Ground painted in the editor**: the worker's map of where grass is took the classes at load only, so grass painted
  where there was none grew no blades, and the fields were not drawn again from the painted classes. Now the painted
  classes go to the grass half a second after a stroke settles (`paint.tsx` `toGrass`), and at load when there is
  paint. Not exercised by a brush stroke in the pane.
- Not done: the UG Stadium's pitch is a textured mesh (`render` finish) with no blades; giving it the lawn finish in
  `blender/landmarks/ug_stadium.py` would grow mown blades there (its markings would sit under them).

### The ground under trees drawn apart (the reshape)

The forest floor first cost about what standing in any grass field does, over the 0.5 ms a feature may take: vertex
work goes with the area of tiles over grass, not with how sparse it is. Each ring part is two draws: tiles in the open
and tiles under trees only (the forest floor class; first built as "thin ground", the sparse class too, which measured
no saving: see below). Rust: `full` bits (open ground) beside the any-grass bits, `grass_at` 0/1/2, six lists a ring
(info 8 floats a ring), and tiles under trees past `cam[7]` (the reach under trees) not listed; a test for it. Draws: up
to 42 a frame where they were 21 (a part with no tiles is not drawn).

### Cost (High, 1920x1080 at pixel ratio 1, M3 Pro, the Browser pane's Chromium; synchronous renders into the post
buffer and a 1-px read; Firefox was playing video on the same GPU and the page got 2 frames a second, so single-pass
A/Bs swung by 1 ms: every number below is the grass's draws drawn 8 more times a frame, interleaved, divided by 9,
with the grass's update driven by hand between switches)

```
Perf: grass patches with their own settings; grass on the forest floor and made ground; thin ground's draws
Scales with: the blades (as before: the reach, the density cap); patches: 255 at most, a table of 32 KB, a window of
  37 KB, the slot pass N² a field redraw while any has settings of its own
Achimota Forest, eye level (1400, 2400, 1.7 m, facing east):
  before: no blades (the layer on/off -0.09 / +0.05 ms, noise)
  after: the forest floor's grass and plants 0.57 ms a pass (all six-part draws: 0.85 without the thin split)
Kotoka, eye level (5700, -700, 1.6 m, heading 250): one blade pass 1.20 / 1.25 ms before, 1.25 / 1.24 after (no patches)
  slots read with patches elsewhere: +0.03 / +0.05 ms a pass
  a 28 ha patch with its own settings under the camera (the same values): +0.03 / +0.06 ms a pass
Slot pass per field redraw (only with patches): near 0.07 ms, far 0.10 ms; the window's fill 0.001 ms
Draws: up to 42 a frame (21 before); +2 programs (the slot pass, compiled when the first patch gets settings)
GPU memory: +69 kB always (the table 32 kB, the window 37 kB); +0.45 MB with patches (the slot targets: 352² + 576² bytes on High)
Download: none for the game (grass_patches.bin is the editor's: 3.8 MB from the dev server when the editor opens)
Per preset: low / medium no blades (nothing); high, ultra as above
Bench flight: not run (Playwright is out)
Not measured: the made ground's banks on/off (the change is in the field's shader: no live switch), Ultra, other
  hardware, a page at full frame rate
```

The forest floor at 0.57 ms is a little over the 0.5 ms a feature may take; it is the same work as standing in a grass
field (it replaces nothing, it is new ground), and the woods are where it applies. Cheaper, not measured: the thin
share's tussock allowance 1.4 -> 1.0 (share 0.36), or the forest floor's own lower density in its patch. Kobina's to
trade.

### Open

- Not committed (not asked).
- The brush-stroke path for painted grass not run in the pane.
- The pane's notes speak of "the N patches picked"; Clay's Properties shows the first picked one's values.

### Made cheaper (same day, Kobina: "Make it cheaper")

Where the forest floor's 0.6 ms went (Achimota, eye level, the grass's draws drawn 8 more times): rings 0-8 m 0.34,
8-32 m 0.08, 32-128 m 0.08, past 128 m 0.05, new growth 0.08, plants 0.02 ms. Drawn again into a 1-pixel scissor (its
vertices, next to no pixels): vertices 0.38 ms, pixels 0.23 (nearly all the tall blades within 8 m). Tried first, no gain
(0.61-0.62 ms after, against 0.57-0.64 before), taken out: rejecting a blade right after the field fetch when even
1.8 x its ground's grass could not keep it. The candidates were not the cost; the blades that stand were.

What stays:
- **The ground under trees reaches 32 m** (`UNDER_TREES_REACH`, `GrassBlades.underReach` for the profilers): its parts
  thin from 16 m to none at 32 m, and the worker lists none past it. The trunks and leaves hide its grass further off,
  from the ground and from the air. Frames with and without it side by side at the forest pose: the same but for a few
  tufts far off between trunks (a pixel diff is dominated by the wind's movement).
- **Its share from the season** (`thinShare(grows, dryness)`: (0.45 + 0.45 x lush) x 1.4 x the forest floor's weight:
  0.38 at the game's dryness 0.4, was 0.50).
- **The sparse class back with the open ground** (as before this round): the share on it measured no saving.

```
Perf: the forest floor's grass (Grows on: forest floor 35%), made cheaper
Blade indices its draws submit a frame (Achimota pose, deterministic): before ~644 k (share 0.50, no reach), after 332 k
  (the reach: 486 k -> 332 k; the share: 440 k -> 332 k at the same reach)
Frame, its grass and plants on/off a pass (the draws 8 more times, divided by 9; Kobina was playing in the pane's front
  tab, so the GPU was shared and runs swung): before 0.57, 0.64, 0.61, 0.62 ms; after 0.48 (no trees yet), 0.40, 0.56,
  0.32, 0.64, 0.51 ms (median about 0.5)
In-session A/B, the reach under trees off against 32 m: +0.26 ms
Kotoka (open grass), one blade pass: 1.19 / 1.19 ms (1.20 / 1.25 before this round): unchanged
Not measured cleanly: the forest floor's frame cost on a quiet machine; the remaining 0.23 ms is pixels of the tall
  blades within 8 m (All grass's height 1.2 x and its tall varieties)
```

### Cut further (same day, Kobina: "Cut further")

- "Grows on" forest floor 35% -> 30% by default (`defaultGrass`); its share follows (0.38 -> 0.33).
- No new growth under trees (a few centimetres tall, lost in the leaf litter): the new growth ring's parts under trees
  are not drawn (`GrassBlades.youngUnderTrees`, false; a field so the profilers can switch it). The pane's hint says so.

```
Perf: the forest floor's grass, cut further
Blade indices its draws submit a frame (Achimota pose): 332 k -> 227 k (first build ~644 k)
Frame, its grass and plants a pass, three states interleaved in one session (off / as it was / now; the draws 8 more
  times, divided by 9; Kobina's tab in front drawing, so absolute values swing): as it was 0.76, now 0.34 ms; two more
  runs of now against off: 0.71, 0.38 ms
Picture: the same view before and after side by side: a little sparser in the middle distance, the tufts, patches,
  plants and the tall grass near the camera as they were
Not measured cleanly: the absolute cost on a quiet machine (the pane's front tab was drawing the game throughout)
```

## 9 Nov 2026 (eighth round): patches as areas with nodes and the gizmo; Road grass

Kobina: "when I select a grass patch, the path that shows is weird and doesn't allow for editing nodes. also I can't
apply transformations." Then: "I can't edit median grass settings too."

### Patches are areas now

The outline was every outer edge of the patch's 10 m cells, drawn over everything: a staircase, and from the ground a
line across the view at the horizon. A patch is now an area as the editor's others are (vegetation areas, hedges):
- Picked, its outline is traced from the stage's cells (`src/editor/grassPatches.ts patchRing`: the boundary's edges
  anticlockwise round the cells, linked into loops, the largest outer loop kept, Douglas-Peucker by its size: 4 m for a
  hectare, sqrt(area)/100 for larger, at most 300 nodes). Achimota Forest's floor: 106 nodes.
- Its points are kept about its place (`data.local`), so the gizmo moves, turns and scales it (`gizmo`: translate,
  rotate, scale, planar; `preview` sends the outline to the game while it drags). Its path and nodes are the outline
  tools' (`addOutlineOwner`, `handlePress`, `handleDouble`): drag, double-click on the line for a node, on a node to take
  it out, Ctrl/Cmd box.
- Inside its outline its settings are the grass's. New: its own **ground cover** ("Grass everywhere inside", a %):
  grass grows inside whatever the ground (not on roads, paving, floors, buildings): for a patch moved or drawn out over
  bare ground. Without it, inside the outline grass grows where the ground classes say.
- Saved (world.json `grassPatches`) as its outline in local metres when it has settings or a cover of its own, is
  hidden, renamed, or reshaped (nodes, or moved, turned or scaled from where it was picked). The stage's cells are
  still what a click on an unpicked patch reads.

The game (`src/render/grass.ts`): pass 0 (before the ground pass) draws the patches' outlines, triangulated, flat over
each field into its slot target (one mesh, a slot a vertex); the ground pass reads it for a patch's own cover (table
texel 1.w); the blades read their slot a metre and a quarter off their root at random (no straight seam where an
outline crosses grass); patches with a cover of their own go to the worker as grass (their triangles, so its culling
draws tiles there). Gone: the CPU window of cells and the jittered-cell slot pass.

### Road grass

`grass:road` under Grass: the roads' grass (planted medians and islands, the drawn roads' verges, and the cuttings'
made-ground grass banks, as one), following All grass until changed, then its own (world.json `grassRoad`). A click on
it picks it before the road it is on (specificity BODY + 1): `GrassBlades.groundAt(x, z)` reads one texel of the field
on the click (road grass, lawn, grass, none; null when the camera is above the blades' reach). Its row in the table is
`ROAD_ROW` (255; patches 1..254): the blades take it where their field says road grass, the plants too.

### Checked (Browser pane, my own tab, Kobina's tabs untouched)

- Achimota Forest's floor picked: "Forest Floor 446 Ha", a path of 106 nodes round the forest; a node dragged (the path
  follows, Save lights); moved 300 m, turned 20 degrees, scaled 0.8 as the gizmo writes it: the outline goes with it.
- Its own cover 85% and its own settings over bare earth it was moved onto: tall grass there, none on a compound's
  paved floor; the cover off: that grass gone, the ground's own sparse grass left.
- A planted median on Liberation Road clicked: Road grass picked (not the road); its own settings (mown, carpet grass):
  the median changes from tall wild grass to a mown strip (shots in the scratchpad, not in git).
- Not saved to a file. The gizmo's handles themselves not dragged (the same write path as the hedges').

```
Perf: patches as outlines, Road grass
Kotoka, one blade pass (the draws 8 more times, divided): no patches 1.14 / 1.12 / 1.06 ms, Road grass with its own
  settings 1.08 / 1.04 ms (1.19-1.25 before this round): no change measured
Pass 0: one draw of the patches' triangles a field redraw (the old slot pass was a full-field quad with four class
  fetches a texel); the ground pass two fetches a texel while any patch has settings of its own
Not measured: a field redraw's time with patches (the machine was shared with the pane's front tab)
```

## 10 Nov 2026 (ninth round): a patch's outline is its grass

Kobina: "when I edit the shape path, the grass there doesn't change. also for median grass the shape no longer
shows." Then: "I'm not asking for a patch that follows All grass ... do you understand what I want?"

What he wants, said back to him: every grass area is its own object; click it and its outline shows; that outline
is where its grass is: drag its nodes, move, turn or scale it and the grass goes with it (none left where it no
longer is); its settings are its own and change nothing else; the same for a median.

### What changed

- **No "follows All grass".** A patch picked gets its own settings (a copy of All grass's; a median's of Road grass's)
  and a **Fullness** (as picked: how much of its ground grew grass, `patchFill`). Picking changes nothing on screen.
- **From its first edit** (a setting, its fullness, a node, the gizmo, its eye: `data.edited`, or its place no longer
  its outline's middle as picked) the patch goes to the game with its outline now and as picked:
  - pass 0 draws the outline as picked first as the erase row (`ERASE_ROW` 254: none, a lawn's and road grass's too,
    in the field pass), then its outline now in its own slot; the ground pass makes every texel in it as full as its
    fullness (whatever the class); the slot read is a metre and a half off by a noise (`SLOT_GLSL`), so its edge is
    ragged, not ruled;
  - the ground under it follows too: `GroundPaint.overlay` (src/render/groundPaint.ts) lays the patches' cells over
    the painted ground (`patchCells`, src/grass/settings.ts: cells where it was picked whose ground grew grass become
    bare earth; cells in its outline now its kind's grass, by its fullness; water never). So the ground's grass colour
    and texture (seen from the editor's heights, the grass is mostly the ground's colour) and the blades all go
    where the outline goes. At load, a world with patches makes the painted ground (as one with paint does).
- **Outlines smoothed**: the cells' steps cut (edge midpoints, twice) before simplifying (3 m and up): slopes, not
  10 m stairs.
- **Medians**: the outline traced from the road's grass triangles is the loop round the point clicked (pieces of
  grass that touch at a corner were traced into one component, and the largest loop was another median 400 m off).
- Tried and taken out: a mask texture for the terrain's grass colour: the terrain's fragment shader already uses its
  16 texture units (the 17th failed to link: the ground drew black); the painted ground carries it instead.

### Checked (Browser pane, my own tab)

- Kotoka "Grass 8.9 ha" picked: outline along the grass in slopes, nothing changed on screen. Its east node dragged
  in: the wedge cut off is bare earth (no green, no blades), the rest grass. Moved 60 m west, 40 m south: its grass
  where it is now, the strip it left bare.
- Liberation Road's median clicked: "Median 2,885 m²", its outline on the median. A node dragged: its blades follow;
  **the median's green strip does not**: it is the road's surface, painted by the road's material (layer 11), not
  the ground; changing it is a road edit.
- Not saved to a file. No console errors.

### Open

- A median's painted grass strip follows its outline only if the road's material reads the patches (not built).
- The ground follows at 10 m (the ground classes' cells, jittered as the terrain jitters them); the blades at the
  outline itself.
- Not measured this round: the frame's work with no patch edited is last round's (the passes only read the slots
  while a patch is edited); a field redraw with patches.
- Memory: a world with patches makes the painted ground at load, as a world with paint does: one more byte a cell
  over the classes (19.7 MB on the GPU, the same on the CPU). This world has visible paint already, so it costs
  nothing more here; a world with patches and no paint pays it.

### The median's green strip follows its outline (same day, Kobina: "Yes, do it")

- **The medians' mask** (`turfMask`, `TURF_MASK_GLSL` in src/render/grassGlsl.ts): the medians edited (patches of kind 4)
  drawn by grass.ts over their rectangle into an RG8 1024² target: their outlines as picked as 0, their outlines now
  as 1 (0 if hidden or empty). The roads' material (roadMaterial.ts) reads it on its surfaces (not kerbs, panels,
  paving, pitching, tactile paving or ballast): a median's grass where its outline is now, on any of those surfaces
  (with the surface's vertex tint dropped: a lane's vertex colour turned it magenta), the laterite's bare earth where
  it was. The grass field's road stand-ins read it too (blades where its outline is, none where it was). The roads'
  program had 11 of 16 texture units (counted in the page); it now has 12.
- **Median outlines traced from a grid**: the road meshes meet in T-junctions, so their triangles' outer edges made
  spurs across the strip; now the median's triangles are laid on a 25 cm grid and its edge traced as the ground's
  patches are (`patchRing` with its own tolerance and the loop round the click). Liberation Road's: 22 nodes, 37 ms.
- Checked (my own tab, scripted, frames saved): the median moved 8 m west: green over the inner lane, bare earth
  where it was. The road itself (lanes, markings, kerbs, traffic) is as it was: the median's grass moved, not the road.
- Not done: the cuttings' grass banks (kind 5, the sites' made ground) do not follow their outlines (the sites'
  material would read the mask the same way: it has 7 of 16 units). The mask is one rectangle round all the medians
  edited: far-apart medians make its texels coarser (1024 across the rectangle).
- Not measured: the roads' cost with a median edited (one fetch a road pixel inside the rectangle; with none edited
  one uniform compare).

### Committed (10 Nov 2026, Kobina: "commit")

0871471: the seventh round on (patches from the grasspatches stage, picked with their outlines, nodes and the gizmo, a
patch's outline as its grass with the ground following through the painted ground, medians traced from the road's
grass with their green strip following, Grows on and the forest floor, made ground's grass, painted grass to the worker,
ground under trees drawn apart, Road grass), this session's hunks only, staged in a private index and checked in a
scratch worktree (tsc clean; on its own server every program linked, a patch reshaped and a median moved). Left in the
tree: the two `keepShown` lines in src/editor/modules/grass.tsx (src/editor/shown.ts is the editor session's, not
committed: they go in with it), the cuttings' `uGrX` in grass.ts, other sessions' hunks in main.ts and worldEdits.ts,
and this session's `.claude/launch.json` entry (its paths are this machine's scratchpad).
