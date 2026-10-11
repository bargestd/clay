# Work log: the water (gpuocean in the game)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Water" (Claude Desktop), 10 Oct 2026, on Kobina's word: make the water bodies look better, using his
gpuocean project for the ocean on High and Ultra.
State: **committed on Kobina's word, 10 Oct 2026**, in two commits (`git log -- src/render/gpuocean`): the sea
(`9d97d84`), then, on his word again ("push the perf a bit more ... then now do the lagoons, Weija and the rivers"), a
second round of savings and the inland water. He has seen the before and after sheets; a review of the look in flight
is still his to give.

## Now

On High and Ultra the sea is gpuocean itself: Kobina's WebGPU / WGSL renderer running on its own device next to the
WebGL city, with the game's camera, sun, sky colours and coast, composited into the post chain's HDR scene by depth.
Where the browser has no WebGPU (or `?light=0`) the plane stays and the page says why; the GLSL ocean is only there by
request (`?qset=ocean:1`). Low and Medium keep the plane.

The inland water (Korle Lagoon and the Odaw, Weija reservoir, the Densu and its delta, the salt ponds, every pond and
stream the ground classes call water) is gpuocean too: a second instance on the same device, wearing his river, lake
and lagoon presets, laid on the terrain's own water pixels by the terrain shader.

- Before and after: `docs/screens/water/before-after.jpg`, `views.jpg`, `inland-before-after.jpg`
  (`node tools/watershots.mjs --plane`).
- Cost at 1080p, uncapped, ms a frame against what was there before (the plane, and inland the terrain's painted
  water), `node tools/waterprof.mjs`, 10 Oct 2026 with the machine fairly quiet (±0.3):

  | view | High | Ultra |
  |---|---|---|
  | standing on the beach (the swash film runs) | +2.6 | +2.6 |
  | 25 m over open sea | +1.5 | +1.4 |
  | the coast from 120 m and from 350 m | +0.5 | 0 |
  | the coast from 1500 m (sea and lagoons) | +1.5 | |
  | Korle Lagoon and the sea from 250 m | +1.3 | +0.6 |
  | 12 m over Korle Lagoon | +2.7 | +3.9 |
  | the Odaw channel from 120 m | -0.6 | |
  | Weija from 900 m | +0.3 | +0.5 |
  | 6 m over Weija | +1.4 | +1.5 |
  | no water in view | 0 | 0 |

  At the commit the sea alone was +2 to +4 on High and +4.5 to +7.5 on Ultra; before any saving, High +4 to +7.5,
  Ultra +14 to +15, and +13 with no sea in view at all.
- **A profiler bug to know about**: until this round `waterprof` put a variant's values back *after* switching to the
  plane, so any run with a variant that set `on` measured "plane" with the ocean still drawing. Numbers from such runs
  (ocean about equal to the plane) were wrong; nothing in this file or in a commit message came from one.

## 11 Oct 2026: a page showing the GLSL port instead of gpuocean

Kobina, looking at the roads session's page on :5177: "what I'm seeing for the water is not what we got from gpu-ocean
but the broken rebuild you made before. why? FIX IT NOW!" The code and data were intact (both dev servers gave gpuocean
in a headless WebGPU browser and in the app's own pane, every time I loaded them), so his page had fallen back at its
own start; which of the triggers it was could not be reproduced. The mechanism was mine: any failure to start gpuocean
(no adapter, an error while creating it, `light` off) silently put the GLSL ocean in its place, the port he had already
turned down, and a lost WebGPU device left the plane for the rest of the page's life. Changed in `main.ts`
(`startGpuSea`) and committed the same day on his word:

- **The GLSL ocean is never a stand-in.** It exists only for `?qset=ocean:1`. Where gpuocean cannot run the sea stays
  the plane and the HUD says why under the position readout (`__accra.seaNote`).
- A start that fails is tried again (three times, 1.5 to 4.5 s apart); a lost device brings a fresh one
  (`GpuSea.dispose`, then a new start, up to four times a minute).
- Tested on :5177 with WebGPU removed, with the first two starts made to fail, and with the device destroyed while
  running: plane and note; gpuocean on the third try; gpuocean and the inland water back within a few seconds.
- The dev servers have HMR off: **a page already open keeps the code it loaded until it is reloaded by hand.**

## How it came to this

1. Kobina asked to copy gpuocean in if a plain copy would work. It cannot: gpuocean is raw WebGPU with WGSL shaders, the
   game is three.js on WebGL2, and the two cannot share a context, a framebuffer or a depth buffer.
2. First attempt: a GLSL port of gpuocean's wave model as a `MeshStandardMaterial` (`src/render/water`). Kobina: "the
   quality of the gpu ocean and what you've done do not match. can't we use the WebGPU/WGSL and our game city code
   together?" **He wants his renderer's own picture, not an approximation of it.** The port stays as the fallback.
3. So: the real thing, side by side (`src/render/gpuocean`). Then, on his word, everything that cuts its cost, and the
   waves easing out towards the horizon instead of stopping at a line.

## How it is built

- `src/render/gpuocean/vendor/`: gpuocean's own modules and shaders (commit `67f28af`), **edited** at marked seams.
  Its README lists every edit and how to diff against the original. Read it before touching anything there.
- `index.ts`: `createGpuSea` (the device, the sea's instance and its pass) and `GpuSea.addInland` (the inland
  instance, once the ground classes are in). `scenes.ts`: what each instance renders over.
- `host.ts` (`GpuOcean`): gpuocean's `main.js` frame loop refitted, one instance per water. Device and an offscreen `rgba16float` canvas
  (premultiplied alpha); per frame the wave fields, foam buffers, swash chain, the sea floor into the refraction
  target, the surface grid and the shore ribbon. No sky pass, land, island or boulders of gpuocean's own.
  - **Floating origin**: gpuocean's world was a few hundred metres; at Accra's 40 km, 32-bit floats are too coarse for
    its ripples. The local frame's origin follows the camera in whole kilometres (a whole number of foam texels and
    foam-plate tiles); the layers' uv scrolls absorb it, so the waves do not jump.
  - **Camera**: three's projection (GL clip space) converted to WebGPU's, times the view, times the origin shift, in
    doubles.
  - **Night**: the game's night is a look on the same sun; gpuocean's is a sun below the horizon, so the sun's
    direction is flipped and its moon takes over.
- `accraCoast.ts`: gpuocean's shore (the ribbon mesh and the swash chain's columns) runs along a table of its one
  authored coastline. Here the table is a 1.6 km window on Accra's waterline: the zero contour of the terrain's coast
  field, traced both ways from the point nearest the camera and slid along as the camera moves, so arclengths (and the
  film's state) carry over. The film and ribbon are only drawn within 140 m of that point, and only while the camera is
  within 200 m of it; elsewhere the open-sea grid runs on to the land and the water ends where the ground comes up
  through sea level.
- `composite.ts` (`OceanCompositePass`, after the AO, before the grade): per pixel, ocean over scene by the frame's
  alpha unless the scene's surface comes before the ray's crossing of sea level (raised to the swash's reach near the
  camera, so the film shows on the beach). Then the game's haze. `gain` 1.6 maps gpuocean's radiance to the scene's.
- Coast and sea bed for the shaders: `water.worker.ts` turns the heightmaps and the coast field's distance channel into
  half-float textures (`wave_common.wgsl accraSea`). The beach above water is 1:16.7 in both, which is what the swash
  chain needs (`chain.js SLOPE`).
- The sea reflects the game's sky (the dome's colours, which the volumetric sky keeps up to date), not gpuocean's own
  Preetham sky: its horizon would not match the one above it (it showed as a pink band). **No clouds in the
  reflection**: gpuocean's deck is off (`cloudCover: 0`), it would not be the deck overhead and it is most of the
  shader's cost. To see gpuocean's own sky and deck in the water: `gpuSea.ocean.ownSky = true` and
  `gpuSea.ocean.params.cloudCover = 0.45`.
- Parameters: gpuocean's panel defaults, except `waveDir` (the swell comes from the south-west), `wavelength` 22,
  `amplitude` 0.3, `layers` 8 (its camera sat over a cove; this one flies) and the clouds. `window.__accra.gpuSea
  .ocean.params` is live.

## Inland water

- **Where it is**: the ground classes (10 m, class 9), minus what is the sea's (ground below sea level) and the open
  beach. `water.worker.ts inland()` makes, off the main thread (0.7 s): the distance to the banks, a pyramid of "any
  water in this texel", the level of the nearest water (the terrain's height there: the pipeline flattened it under
  each body) and a 160 m grid of which look the water has. `scenes.ts inlandScene` hands them to the host as a
  `WaterScene`; the sea is the other one (`seaScene`), and `host.ts` no longer knows which it draws.
- **How it gets into the picture** (`terrain.ts setWater`): the two renderers share no depth buffer and a lagoon lies
  among banks, bridges and boats at any height, so there is no level to composite by as for the sea. The terrain is
  what knows where its water is: where it paints water it now paints the wet ground under it and lays the inland
  frame's pixel on top (one texture tap, before its haze). The water has the terrain's own edge, and anything drawn
  over the terrain covers it like anything else. gpuocean's water reaches 12 m beyond the class cells so that it is
  there to be cut. Only the main camera's render takes the frame (the reflection probes keep the painted water).
  First tried as a marker in the scene's alpha plus a full-screen pass: 0.5 ms dearer, and in the way of the glass's
  own alpha marker.
- **The looks** (`inland.ts`, `vendor/presets.js`): his `river`, `lake` and `lagoon` presets over the panel defaults,
  sky entries left out. One instance wears one look at a time: the one most of the water in view has (rays through the
  screen, near water counting more), with hysteresis; colour and clarity blend over about a second, the parameters
  that set the wave pattern's scale switch at once. **One departure**: his lagoon is a clear tropical one over white
  sand; Accra's are silted, so the lagoon look keeps its preset's waves and takes the river preset's water. Which
  water is what: a named body of 5 ha or more speaks for its own extent (Weija a lake, the Pambros salt ponds a
  lagoon, Korle a lagoon although OSM tags it a river); then the largest named body on connected water; then shape
  (long and narrow is a river). The bed under inland water is mud, not gpuocean's sand (`accra.bedColor`).
- **Sheltered sea** (`water.worker.ts sheltered()`, `wave_common.wgsl accraCalm`): the Densu delta is below sea level
  in the heightmap, so it is the sea instance's, and was open sea with swell, whitecaps and white sand shoals. Water
  the open sea only reaches through a gap under 250 m is now marked sheltered: a seventh of the waves, no breaking,
  the river preset's turbidity, mud under it. The delta's seaward pocket at the detail domain's south edge is still
  open sea in the data.
- **Beach puddles**: cells the land cover calls water on the open beach are surf; the terrain no longer paints them
  (all qualities).
- **Night**: gpuocean's full moon lights the water like a dim day and the game's night is far darker, so at night the
  frames go in at 0.4 of the day's gain (`GpuSea.nightGain`); the reflected sky is unaffected.
- Not there: shadows of the city on the water (the frame replaces the terrain's lit colour), the swash film (inland
  the water ends at the terrain's edge), two looks in one view.

## What cuts the cost

- **Nothing rendered with no water in view** (`scenes.ts sweep`: rays through a grid of screen points, the ring
  heightmap or the look grid asked along each), and not for water only on the far horizon either (sea beyond 30 km,
  inland water beyond 20 km).
- **The sea bed is not drawn** under a drawn sea (`terrain.ts setSeaCull`): nodes wholly below -1 m are left out and
  deeper vertices go behind the far plane. It was shaded and then covered: 0.6 to 1.6 ms.
- **Land fragments leave the surface shader at its first line.** The grid runs over land wherever a cell holds some
  water; those fragments computed everything and then had zero coverage. (WGSL allows no derivative after such a
  return, so `fs` takes its derivatives first.) About half of the inland water's cost, and some of the sea's.
- **The swash film only within 200 m** of the shore (it was 450): from 150 m up the picture is the same without it
  (`watershots` `shore150`, `shore300`), and it is the dearest thing here, 1 ms of CPU for the chain and up to
  another of GPU for the ribbon. The chain also no longer simulates gpuocean's island (96 of 256 columns).
- **Inland**: vertices by the water pyramid, blocks by the look grid, no foam simulation (nothing breaks on water
  that calm), the frame at 0.8 of the sea's size.
- **Frustum culling**: the grid's index buffer regrouped into 16 x 16 blocks, only those in view drawn (the surface and
  the floor share them). gpuocean drew all 263k vertices twice.
- **Inland and deep**: vertices with only land around them, and floor vertices deeper than 45 m, go behind the far
  plane in the vertex shader.
- **Distance LOD in the shader**: layers, ripples, foam plates, caustics and the sea bed are not fetched where their
  weight is already zero. Same picture.
- **The floor** at half the frame's size (0.75 on Ultra), not at all above 260 m; **the swash chain** (CPU) rests when
  no film is drawn; **no MSAA** on the ocean frame (the game's FXAA comes after the composite); ocean frame at 0.75 of
  the drawing buffer on High (`?qset=oceanScale:…`).
- **Backface culling does nothing here**: the surface is a heightfield, every triangle faces up. Left off (a folded
  crest would open a hole).
- "Nanite-style": the grid already is a continuous level of detail (cells grow 12% a ring from 0.4 m to hundreds of
  metres); what was missing was culling it and a level of detail in the shading.

## The far sea

gpuocean filtered every wave layer by one isotropic pixel footprint, so all of them went out at the same distance: the
waves and whitecaps ended in a line, and beyond it the sea was a flat mirror. Now the footprint is per layer along its
travel direction (a pixel at a grazing angle is long along the view and narrow across it), what is filtered out is kept
as roughness (wider glitter, mean Fresnel), and the whitecaps thin out into their mean. Near the camera these reduce to
gpuocean's own expressions.

## Tools

- Dev server: preview `accra-water` (:5178, `tools/vite.water.config.ts`, HMR off, own dep cache).
- `node tools/watershots.mjs [--plane] [--night] [--q=ultra] [--qset=ocean:1] [--poses=…]` → `test-results/water/`.
  Launches Chromium with WebGPU; **the stock harness browser has none, and there the page falls back to the GLSL
  ocean** (the tool prints which sea it got).
  `--eval='…'` runs in the page first (e.g. `__accra.gpuSea.inland.looks.pin = "lake"`). `--qset=ocean:1` is the way
  to get the GLSL fallback: this Chromium has WebGPU even without the flags.
- `node tools/waterprof.mjs [--q=ultra] [--poses=…] [--variants='{"seaOnly":{"inland.on":false}}']`: plane against
  ocean, interleaved; a variant is a set of assignments on `__accra.gpuSea` by path (`ocean.scale`, `ocean.skip.floor`,
  `ocean.params.layers`, `on` for no sea at all). It is the only timing to trust here: GPU timer queries on this Mac
  return nonsense, and `cpuMs` in an uncapped run is mostly the GPU's back-pressure.
- `window.__accra.setTerrain({ ocean: false })`: the plane and the painted water back, for an A/B in one page.
  `gpuSea.pass.debug = 1 | 2`: the ocean frame alone, its coverage. `gpuSea.inland`: `.on`, `.looks.look`,
  `.looks.pin`, `.looks.table`, `.scene.looks` (the votes), `.ocean.params`. `water.debug = 1..4` on the GLSL ocean.

## Gotchas

- The Browser pane pauses `requestAnimationFrame` while hidden (`ready` never resolves): use the tools.
- WGSL: a `textureSample` or a derivative after a `return` that not every fragment makes does not compile; `discard`
  does not stop the shader running (it only drops the write). Hence `textureSampleLevel`, derivatives taken at the top
  of `fs`, and vertices behind the far plane.
- A river is narrower than a far grid cell: culling vertices by point samples of "is there water here" drops it.
  Hence the pyramid (`accraInland`). And a vertex's level must be the nearest water's, not the ground's under the
  vertex: on a hill beside a river the surface would be lifted off the river.
- The terrain's fragment shader is at 14 of WebGL's 16 texture units with the water frame.
- The ground classes' water and the pipeline's hydrology disagree in places: connected water is not one kind (Weija,
  the Densu and the salt ponds are one stretch), the Densu delta is "sea", and the detail domain's south edge cuts
  through it.
- A culled vertex takes every triangle that touches it: `accraInland` asks that the land reach 2.2 cells out in four
  directions, or the far coast grows teeth.
- TypeScript's DOM lib has WebGPU's interfaces but not `GPUTextureUsage` / `GPUBufferUsage` (`webgpu-flags.d.ts`).
- `texImage2D` from a WebGPU `rgba16float` canvas into WebGL `RGBA16F` keeps HDR values, premultiplied as they are with
  `premultiplyAlpha` on.
- The game's clear water shows the heightmap's sea bed: a pale shoal and a flat polygon off Jamestown are in the data
  (the harbour basin, flattened by the pipeline's hydro step).

## Not done

- Inland water on Low and Medium, and without WebGPU, is still the terrain shader's interim shading.
- Cloud reflections (see above); a film on more than one stretch of shore at a time; the ring's coast has no coast
  field, so no beach film there.
- The camera cannot go under the surface (`freecam.groundAt` and the frame loop now take the sea as ground), so
  gpuocean's submerged view is unreachable.
- `ATTRIBUTION.md`: the three foam plates' source is not recorded (they came with gpuocean).
- The vendored files are edited, unlike `src/sky/vendor`. Moving the seams upstream into gpuocean (a pluggable coast,
  an output mode, the culling) would let this be a plain copy again.
