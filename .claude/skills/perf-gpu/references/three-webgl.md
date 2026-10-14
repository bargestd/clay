# three.js and WebGL2: draws, buffers, targets, passes

three r186, WebGL2, pmndrs `postprocessing` 6.39, N8AO. What the renderer does with the scene it is given, and how to
give it one it can draw fast.

Contents: what a draw call costs, instancing and batching, materials and programs, buffers, culling, render targets
and passes, shadows, loading and compile, the frame loop, context loss.

## What a draw call costs

On the CPU, three walks the visible objects each frame; for each it sorts, binds a program if it changed, uploads
the uniforms that changed, binds buffers, and issues the draw. That is `cpuMs.render` in `__accra.stats()`. On the
GPU, a state change between draws breaks batching in the driver. So the cost is per *object*, more than per
triangle, and it is paid again in every pass that draws the object (each shadow cascade, each probe face).

The scene graph should therefore be flat and small: tens to a few hundred objects, each a chunk-sized merged mesh or
an instanced archetype, not a tree of thousands of nodes.

## Instancing and batching

| Case | Use |
|---|---|
| The same geometry many times (props, signal heads, lamps, trees, vehicles) | `InstancedMesh`: one per archetype per LOD, per-instance attributes for variation |
| Many different static geometries with one material (buildings, roads, walls of a chunk) | merged into one `BufferGeometry` per chunk and layer in the worker |
| Many different geometries with one material that appear and disappear individually | `BatchedMesh` (one buffer, multi-draw): consider it when per-object visibility matters and merging per chunk cannot give it |
| A full-screen or procedural effect | one triangle or quad, everything in the shader |

- Instance buffers are sized once to the preset's cap; `mesh.count` says how many are live. Changing instances
  rewrites a range (`addUpdateRange`, then `needsUpdate`), never the attribute object.
- An `InstancedMesh` culls as one object. Split a city-wide archetype into one instanced mesh per region (or let
  the Rust side write only the instances in view, see `perf-rust-wasm`), or its far instances are drawn always.
- Set the bounding sphere yourself from the placement data. Three computes it by walking every instance matrix on
  the main thread the first time it is needed.
- Per-instance variation goes in attributes (a packed `uint` or a few bytes): tint, texture-array layer, phase,
  flags. The signal heads carry their cycle timing per instance and the shader picks the lit lamp; nothing updates
  per frame on the CPU.
- A merged chunk carries per-vertex data the shader needs (class, colour, wall segment) so one material draws every
  building in it.

## Materials and programs

- One material instance per look, shared by every mesh with that look. `material.clone()` per object defeats the
  renderer's sorting by program and uploads uniforms again for each.
- `onBeforeCompile` materials set `customProgramCacheKey` (all of this project's do). Without it three either
  compiles duplicates or wrongly shares programs.
- Uniforms shared across materials are one object referenced by all (`shared.uFadeR`, the road uniforms), so one
  write per frame updates every user.
- Things every material needs per frame (camera origin, sun, time, fog) are few and uploaded once per program per
  frame by three. Keep per-material uniform lists short; large uniform arrays are re-uploaded whole.
- Texture units are limited (16 guaranteed in fragment shaders). Arrays and atlases keep a material inside that.
- Count programs: `renderer.info.programs.length`. A new feature adds a known, small number at load and none later.

## Buffers

- Geometry arrives from workers as transferred typed arrays and is wrapped, not copied, into `BufferAttribute`s.
  After upload the CPU copy can be dropped for geometry that will not be read again (`attribute.onUpload(...)`),
  which halves its memory.
- Static geometry: default usage. Buffers rewritten most frames: `setUsage(THREE.DynamicDrawUsage)` before first
  use.
- Update by range. `addUpdateRange(start, count)` for each changed span, `needsUpdate = true` once. Do not flag a
  whole 100,000-element attribute to change ten.
- Interleave attributes that are always read together and rewritten together; keep a frequently rewritten attribute
  (instance transforms) apart from static ones so a rewrite does not re-upload the rest.
- Use the smallest types the shader's precision allows (`perf-rust-wasm`, `references/bit-tricks.md`): normalised
  `Int16` and `Uint8` attributes are a third to a quarter of the bytes of floats.
- Never create a geometry, attribute or texture inside the frame loop. Pool what comes and goes with streaming.

## Culling

- Frustum culling is per object and needs a correct bounding sphere. Geometry displaced in the vertex shader (the
  terrain, wind, waves) needs a bound that covers the displacement, or it pops at the screen edge.
- Chunks are the unit: 500 m square, culled by frustum, by distance (the streaming radius) and by layer rules (road
  detail only below `roadMaxAgl` and within `lod0Radius`).
- Small things stop being drawn before they stop being loaded: a prop that covers under a pixel or two is skipped
  by distance in the instance loop, well inside the streaming radius.
- Shadow passes cull against each cascade's own frustum, and small casters are kept out of the far cascades.
- Occlusion culling is not built. At street level most of the loaded city is hidden behind the nearest buildings,
  so it is the candidate if street-level draws become the limit; see `perf-world` for the approach, and measure
  first, since three does not make it cheap.
- `frustumCulled = false` is for things that are always in view by construction (the sky dome, the sea plane that
  follows the camera), not a fix for a wrong bound.

## Render targets and passes

- A render target costs its memory (width x height x bytes per pixel, times samples, plus depth) and, each frame it
  is written, that much bandwidth. Half-float RGBA at 1080p is 16 MB.
- Create targets at load, size them from the drawing buffer times the effect's scale, and resize only when that
  product changes. A lazily needed target (the sky library's bloom pyramid) is created on first use, not up front.
- Give each target only what it needs: no depth buffer on a blur target, 8-bit where the range allows, half
  resolution for soft effects.
- pmndrs merges every `Effect` in one `EffectPass` into a single full-screen shader. A new screen effect is an
  `Effect` added to an existing pass, not a new `Pass`, unless it needs the previous result as a texture.
- The composer turns `autoClear` off and does not clear stencil by itself: the chain here clears stencil explicitly
  each frame (the drain masks piled up otherwise). Anything that uses the stencil must account for that.
- MSAA on the scene buffer costs a resolve, and a second for depth if a later pass reads depth. That was 3 ms here.
- Passes that depend on altitude or time switch themselves off: AO above 600 m, bloom by day, the sky with no sky
  in view. A disabled pass must cost nothing, including its target clears.

## Shadows

- One sun light, N cascades in one atlas (`sunShadow.ts`). The nearest cascade is redrawn every frame, the farther
  ones in turn, because the city is static.
- Everything that moves and casts (vehicles, the aircraft) would force far cascades to redraw. Keep moving casters
  to the nearest cascade, or give them blob or capsule shadows.
- Casters are simplified: LOD1 shells cast, LOD0 trim does not; props cast only on presets with `shadowProps`.
- Shadow-pass triangles have their own budget (2 M on High). `renderer.info.render.triangles` sums all passes.

## Loading and compile

- Compile everything before flying: `renderer.compileAsync(scene, camera)` with one object per material variant in
  the scene, including the depth and shadow variants, as `main.ts` does behind the loading screen. With
  `KHR_parallel_shader_compile` this does not block the main thread.
- Upload textures before they are first drawn (`renderer.initTexture`), or their first frame pays the upload.
- KTX2 textures transcode in a worker and upload compressed; image textures decode with `createImageBitmap` off
  the main thread (the night light does). Never decode a large image on the main thread.
- Only what is needed to fly is on the path to flyable. Road textures, ground textures, names, the night light and
  signals load after `ready`.
- Rarely used code (editing tools, debug panels) should be a dynamic `import()` on first use, so it is not
  downloaded or parsed for players who never open it. The toolbox is imported up front today.

## The frame loop

`renderer.setAnimationLoop` in `main.ts`. What belongs in it:

- Nothing that allocates: scratch vectors are module-level (`tmpV`, `seaSun`).
- Work at its own rate: streaming decisions at 4 Hz, the HUD at 2 Hz, labels every second frame, the overlay only
  when visible. A new system states its rate; "every frame" is the exception.
- DOM writes batched and rare. Reading layout (`offsetWidth`, `getBoundingClientRect`) in the loop forces a reflow.
- No `console.log` in the loop.
- `dt` is clamped, so a long frame or a returning tab does not teleport the simulation.

## Context loss

The GPU process can restart. `webglcontextlost` must be handled (prevent the default, stop the loop) and
`webglcontextrestored` must rebuild GPU state; `main.ts` did neither when this was written, so a lost context is a
dead page until reload. Anything that keeps GPU resources outside three (a second device, raw
textures) owns its own recovery, as gpuocean does for its device.
