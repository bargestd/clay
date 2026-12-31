---
name: perf-gpu
description: >-
  Keeping the GPU side of Accra Flight inside its frame: GLSL shaders, three.js materials, draw calls, render passes
  and post-processing, shadows, reflections, textures and vertex formats on WebGL2, and WebGPU (WGSL, compute, a
  second device) where WebGL2 cannot do the job. Load it before writing or changing a shader, material, effect, pass,
  render target, texture, light, shadow setting, sky, water or particle system, anything under src/render or src/sky,
  or anything that adds draw calls, triangles or shaded pixels, and when a frame is GPU-bound.
---

# The GPU side

The renderer is three.js r186 on WebGL2 with a pmndrs post chain (`src/render/lighting`). That is the baseline every
preset runs on. WebGPU is used beside it, on its own device, for what WebGL2 cannot do; today that is gpuocean
(`src/render/gpuocean`), composited into the post chain.

Measured on this game, most of a frame is **pixels**: the terrain's 1 to 1.2 ms is all fragment work, a depth-only
draw of it costs nothing, the sky and water are full-screen marches, and the last lit bench (8 Oct 2026) peaked at
493 draw calls. So the
first question for anything new on the GPU is how many pixels it shades, how many times, and how much each costs.
Draw calls and triangles come second. Confirm which it is for the case in hand (`perf-measure`) before optimising the
wrong one.

## Count before writing

| Resolution | Pixels | Shaded per second at 120 fps, per full-screen pass |
|---|---|---|
| 1280 x 720 | 0.9 M | 111 M |
| 1920 x 1080 | 2.1 M | 249 M |
| 2560 x 1440 | 3.7 M | 442 M |
| 3840 x 2160 | 8.3 M | 995 M |

For a new effect, write down: which pixels (all, the sky's, the water's, within a radius), at what resolution scale,
how many texture samples and loop steps each, and in how many passes. Then cut each factor:

- **Fewer pixels.** Scissor, stencil or depth-reject everything the effect cannot touch. The sky scissors to the
  rows that hold sky and draws nothing when none do; water draws nothing with no water in view; AO stops above 600 m.
- **Lower resolution** for anything soft: the sky marches at 0.75, AO at half, the ocean at 0.5 to 1. Upsample with
  depth so the city's edges stay sharp.
- **Fewer samples per pixel.** Fade detail out by distance and stop fetching it: a layer with zero weight is not
  sampled. Leave the shader at its first line where the pixel is not the effect's (land under the water grid did all
  the work and then had zero coverage: half the inland water's cost).
- **Spread over frames.** March a subset of pixels each frame and reproject (the sky's NxN temporal blocks), update
  far shadow cascades and probes every few frames. The city does not move.
- **Fewer passes.** Each full-screen pass at 1080p costs a fill and a target's worth of bandwidth before it computes
  anything. Fold a new effect into an existing pass (pmndrs merges effects into one `EffectPass`) instead of adding
  one. Removing a single copy pass saved the sky 0.46 ms.

## Draw calls and state

Well under the budget at the last lit bench (493 of 1,200 on High, shadows included), and each new layer must keep
it so.

- **One draw per archetype, not per object.** `InstancedMesh` for repeated models (`props.ts`, `signalHeads.ts`),
  geometry merged per 500 m chunk for unique static things (buildings, roads). Never a mesh per lamp, tree, window
  or particle.
- **Merge by chunk, not by city.** A chunk-sized mesh still frustum-culls and streams. One mesh for everything would
  draw the whole city always.
- **One material, many looks.** Variation rides in per-instance or per-vertex attributes and texture-array layers,
  not in material copies. A new `Material` instance means another program lookup and state change per draw; a new
  shader variant means a compile.
- **Shared programs.** Every `onBeforeCompile` material sets `customProgramCacheKey`, as all of them here do, or
  three cannot tell two materials share a program.
- **Opaque first, front to back; alpha-tested next; blended last.** three sorts opaque objects by depth already.
  Keep `discard` out of the big opaque draws: it stops the GPU rejecting hidden pixels before shading them.
- **Each shadow cascade and each probe face is another pass over the geometry.** Cast shadows only from what shows
  in the shadow (LOD1 shells; small casters only in the nearest two cascades, as built). A triangle in four cascades
  is drawn five times.
- **Static transforms**: `matrixAutoUpdate = false` and bounds supplied by the worker with the mesh, so the main
  thread never walks vertices to compute a bounding sphere.

More on three.js and WebGL2, buffers, targets and the post chain:
[references/three-webgl.md](references/three-webgl.md).

## Shaders

Rules that have paid here; the detail and the GLSL idioms are in [references/glsl.md](references/glsl.md).

- **Compute at the lowest rate that looks right**: constant, then uniform, then per instance, then per vertex, then
  per pixel. Fog factors, light directions, wear axes and most masks interpolate fine from the vertices.
- **Every loop has a fixed last step**: `for (int i = 0; i < 32; i++) { if (done) break; ... }`. Never a `while`, a bound worked out in the
  shader (`i < n`, `i < int(uCount)`), a start worked out, or `&& more` in the condition. Chrome on a Mac guards such a loop against never
  ending, and with the guard the whole shader is slow for every pixel, whether or not the loop runs: the lamps' two loops cost Medium 2.6 of
  its 5.6 ms by day, no lamp lit (30 Dec 2026). `tools/core/corecheck.mjs` fails on one; `tools/core/shaders.mjs` finds those of code from
  outside, and the programs that do not build (the game itself does not say).
- **Sample textures instead of computing noise.** A fetch from a small noise texture replaces dozens of
  instructions of hashing; the sky's march moved to 3D noise textures for this.
- **Texture sampling is not free**: anisotropic filtering at 16x against 4x cost 0.7 ms a frame at street level for
  no visible gain. Use mipmapped, GPU-compressed arrays (KTX2), and the fewest fetches that carry the look.
- **Band-limit procedural detail.** Lines, mullions, cracks and markings drawn in the shader fade by `fwidth` before
  they alias, which also means they cost nothing where they cannot be seen.
- **No shader compiled in flight.** Every material and every variant is compiled at load (`renderer.compileAsync`,
  as `main.ts` does). Options are uniforms, or a small fixed set of `#define` variants chosen by preset, never
  generated per object. The bench records `programs`: it must be flat after the start.
- **Precision and range.** World positions go to the shader relative to a moving origin (as the road shader does),
  so `highp` is not spent on 40 km coordinates and mobile `mediump` paths stay usable.
- **Night lights are not lights.** Street lamps, windows and vehicles are emissive texture, instanced sprites and
  screen-space pools. A real light per lamp is a loop per pixel; the city has tens of thousands.

## Textures, buffers and memory

- **GPU-compressed textures** (KTX2: ETC1S where size matters, UASTC where quality does), in arrays so one material
  covers every surface class. Always mipmapped. Sizes chosen by how many pixels the surface ever covers on screen.
- **Small vertex formats**: positions relative to the chunk, octahedral normals in two bytes, colours and masks as
  bytes, 16-bit indices under 65,536 vertices. Less to generate, transfer, upload and fetch. The Rust side is in
  `perf-rust-wasm` (`references/bit-tricks.md`).
- **Upload under the budget** (`uploadMB`, `maxNewMeshesPerFrame`), never a large texture or mesh in one frame. New
  content uploads hidden and fades in.
- **Allocate once.** Render targets are created at load and resized only when the size really changes; buffers are
  sized to the preset's caps and updated by range (`addUpdateRange`), not replaced.
- **Every allocation is registered** with `memory.add`. Render targets add up fast: a 1080p half-float RGBA target
  is 16 MB, and a chain holds several.
- **No read-backs in the frame loop.** `readPixels` and `readRenderTargetPixelsAsync` both stall this driver however
  small the read. A read on a click (the picker's one pixel of depth) or once per look (the sky's table) is fine;
  anything the CPU needs every frame, it computes itself.

## WebGPU, where necessary

Use it when the job needs what WebGL2 lacks: compute shaders (simulation of many agents, GPU culling, FFT), storage
buffers, indirect draws, or when it is one of Kobina's WebGPU projects, which is run as it is and not ported. Do not
move something to WebGPU because it is newer; a second device has its own cost.

- It runs on **its own device next to the WebGL renderer** and hands over a frame, as gpuocean does. Its inputs are
  the camera and a few numbers; its output is a texture composited by depth.
- **Feature-detect, and keep the plain version.** Browsers without WebGPU keep what Low and Medium show, and the HUD
  says why (`seaNote`). Never fall back silently to a lookalike: that is how a broken port ended up on screen.
- **Device loss is normal** (sleep, GPU process restart): detect it and rebuild, as `startGpuSea` does.
- **It draws nothing when it contributes nothing**, and culls its own geometry: gpuocean first drew all 263k grid
  vertices twice every frame; regrouped into blocks, only those in view are drawn.

Pipelines, bind groups, buffers, compute, WGSL pitfalls and the composite:
[references/webgpu.md](references/webgpu.md).

## Shadows, reflections, post

- **Shadows**: cascades in one atlas, as built; resolution, distance, cascade count and prop casting are the knobs
  (`shadowRes`, `shadowFar`, `shadowCascades`, `shadowProps`). The nearest cascade and one far one are
  drawn again every frame, even with nothing moving (`sunShadow.ts`); with no sun, none are. Keeping what stands still, and leaving
  out casters whose shadow nobody sees, are parts 3b and 3c of `docs/core/README.md`, not built yet. Before adding a caster
  type, count its triangles times the cascades it lands in; anything that moves forces redraws the static city
  does not need, so moving casters get their own cheap path.
- **Reflections**: one low-resolution probe per 400 m cell, rendered once and reused, feeds all glass. Screen-space
  reflections are Ultra only. Anything new that reflects uses the probe; it does not render the scene again.
- **Ambient occlusion**: half resolution on Medium and High, off from the air. Contact shadow that never changes
  (under eaves, in window reveals) belongs in vertex colour from the generator, for nothing.
- **Anti-aliasing**: FXAA won the A/B in this chain: 10.8 ms a frame against 16.1 for MSAA (which has to resolve
  depth for the AO) and 17.1 for SMAA. Do not switch it without redoing that measurement.
- **Tone mapping, grade, bloom** share one pass. A new colour effect goes into that shader.
- **The order of passes is fixed by correctness** (AO before haze, for one). Read `src/render/lighting` before
  inserting anything.

## Before calling it done

- Cost at the worst pose and at the pose where it should be free, on each preset it runs on (`perf-measure`).
- Draw calls, triangles (all passes), program count and GPU memory before and after.
- `programs` flat through a bench flight.
- Screenshots on and off at the same poses; the lower presets still read as the same place.
- The `Quality` field documented with what it costs.
