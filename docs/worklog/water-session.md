# Work log: the sea (gpuocean in the game)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Water" (Claude Desktop), 10 Oct 2026, on Kobina's word: make the water bodies look better, using his
gpuocean project for the ocean on High and Ultra.
State: **committed on Kobina's word, 10 Oct 2026** (`git log -- src/render/gpuocean`); he has seen the shots, a
review of the look in flight is still his to give. Inland water (lagoons, Weija, rivers) is untouched: still the
terrain shader's interim teal.

## Now

On High and Ultra the sea is gpuocean itself: Kobina's WebGPU / WGSL renderer running on its own device next to the
WebGL city, with the game's camera, sun, sky colours and coast, composited into the post chain's HDR scene by depth.
Where the browser has no WebGPU (or `?light=0`) a GLSL ocean stands in; Low and Medium keep the plane.

- Before and after: `docs/screens/water/before-after.jpg`, `views.jpg` (`node tools/watershots.mjs --plane`).
- Cost, 1080p, uncapped, against the plane (`node tools/waterprof.mjs --extra=sky=0`; the machine was shared with
  other sessions' runs, so read these as ±1.5 ms): **High about +2 to +4 ms a frame with sea in view, Ultra about +4.5
  to +7.5 ms, +0 with none in view.** Before the savings below: High +4 to +7.5, Ultra +14 to +15, and +13 with no sea
  in view at all.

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
- `host.ts` (`GpuOcean`): gpuocean's `main.js` frame loop refitted. Device and an offscreen `rgba16float` canvas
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
  within 450 m of it; elsewhere the open-sea grid runs on to the land and the water ends where the ground comes up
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

## What cuts the cost

- **Nothing rendered with no sea in view** (`seaInView`: rays through a grid of screen points, the ring heightmap asked
  along each).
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
- `node tools/waterprof.mjs [--q=ultra] [--qset=oceanScale:0.5] [--extra=sky=0]`: plane against ocean, interleaved.
- `window.__accra.setTerrain({ ocean: false })`: the plane back, for an A/B in one page. `gpuSea.pass.debug = 1 | 2`:
  the ocean frame alone, its coverage. `water.debug = 1..4` on the GLSL ocean.

## Gotchas

- The Browser pane pauses `requestAnimationFrame` while hidden (`ready` never resolves): use the tools.
- WGSL: an early `return` or a `textureSample` inside non-uniform control flow does not compile; `discard` does not
  stop the shader running (it only drops the write). Hence `textureSampleLevel` and vertices behind the far plane.
- A culled vertex takes every triangle that touches it: `accraInland` asks that the land reach 2.2 cells out in four
  directions, or the far coast grows teeth.
- TypeScript's DOM lib has WebGPU's interfaces but not `GPUTextureUsage` / `GPUBufferUsage` (`webgpu-flags.d.ts`).
- `texImage2D` from a WebGPU `rgba16float` canvas into WebGL `RGBA16F` keeps HDR values, premultiplied as they are with
  `premultiplyAlpha` on.
- The game's clear water shows the heightmap's sea bed: a pale shoal and a flat polygon off Jamestown are in the data
  (the harbour basin, flattened by the pipeline's hydro step).

## Not done

- Inland water: lagoons, the reservoir and rivers are still the terrain shader's interim shading.
- Cloud reflections (see above); a film on more than one stretch of shore at a time; the ring's coast has no coast
  field, so no beach film there.
- The camera cannot go under the surface (`freecam.groundAt` and the frame loop now take the sea as ground), so
  gpuocean's submerged view is unreachable.
- `ATTRIBUTION.md`: the three foam plates' source is not recorded (they came with gpuocean).
- The vendored files are edited, unlike `src/sky/vendor`. Moving the seams upstream into gpuocean (a pluggable coast,
  an output mode, the culling) would let this be a plain copy again.
