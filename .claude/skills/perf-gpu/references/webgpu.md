# WebGPU, where necessary

WebGL2 is the baseline and runs every preset. WebGPU is added beside it when a job needs something WebGL2 does not
have. The working example is gpuocean in `src/render/gpuocean` (the host is `host.ts`; its worklog is
`docs/worklog/water-session.md`).

Contents: when it is necessary, the second device, pipelines and bind groups, buffers, compute, WGSL pitfalls,
measuring, failure.

## When it is necessary

| Need | WebGL2 | WebGPU |
|---|---|---|
| Simulate many agents or particles on the GPU | awkward (transform feedback, float textures) | compute shaders over storage buffers |
| Cull and select LOD on the GPU for very many instances | no | compute pass writing an indirect draw buffer |
| FFT, large convolutions, spectral water | fragment-shader ping-pong | compute |
| Read and write the same data structure across passes | textures only | storage buffers and textures |
| One of Kobina's WebGPU projects | cannot run it | runs as written |

If none of these apply, the feature is GLSL in the main renderer. A second device costs memory for its own targets,
a composite into the WebGL frame, and a second set of failure modes. "Newer" is not a reason.

Do not port the main renderer to three's WebGPU backend piecemeal: the post chain, N8AO and the shadow set-up are
WebGL-only (`docs/ARCHITECTURE.md` §8.9). That is a project decision, not a side effect of a feature.

## The second device

- **Own device, own canvas or texture, shared nothing.** WebGL and WebGPU cannot share buffers or textures. The
  WebGPU side renders to an offscreen canvas (gpuocean uses `rgba16float`); the WebGL side reads it as a texture in
  a pass of the post chain and composites by depth.
- **The interface is small**: camera matrices, sun, a few colours and scalars in; one colour frame (and, if it must
  be occluded, its depth) out. The WebGPU side never needs the city's geometry; the city's depth decides visibility
  at the composite, or a coarse proxy (the terrain's heightmap) does it inside.
- **The composite is a full-screen pass** over the pixels the effect covers. Scissor it to them and disable the pass
  when the effect has nothing on screen (`gpuSea.pass.enabled = gpuSea.ocean.visible`).
- **Its frame can be smaller than the screen** (`oceanScale`) and upsampled with a linear filter.
- **One frame of latency is acceptable** for slow, soft things; anything that must line up exactly with city edges
  is composited with the current frame's depth.
- **It does not render when it contributes nothing.** The check is cheap and on the CPU (rays through a grid of
  screen points against the heightmap, for the water), never a read-back.

## Pipelines and bind groups

- **Create every pipeline at load, asynchronously**: `createRenderPipelineAsync` and `createComputePipelineAsync`.
  The synchronous calls compile on first use and stall that frame.
- **Group bindings by how often they change**: group 0 per frame (camera, time), group 1 per material or pass,
  group 2 per object. Rebind only the group that changed.
- **Bind groups are created once** and reused. Creating one per draw per frame is the WebGPU version of allocating
  in the loop.
- **Keep the pipeline count small**: variants by constants baked at load, differences at run time through uniforms.
- **Sort draws by pipeline, then bind group**, as with programs and materials in WebGL.

## Buffers

- Uniforms for the frame go in one buffer, written once a frame with a single `queue.writeBuffer`. Many small
  writes each cost a copy.
- Per-object data lives in one large storage or uniform buffer indexed by instance, not a buffer per object.
- Size buffers to the preset's caps at start. Recreating a buffer invalidates every bind group that holds it.
- Vertex formats can be small: `snorm16x4`, `unorm8x4`, `uint16x2`. The same quantisation rules as WebGL apply.
- Compressed textures are optional features (`texture-compression-bc`, `-etc2`, `-astc`): request what the adapter
  offers and transcode KTX2 to it, exactly as the WebGL side chooses its target format.

## Compute

Where WebGPU pays for itself.

- **Simulation**: state in storage buffers, one compute pass per step, double-buffered (read A, write B, swap).
  Workgroup sizes of 64 (1D) or 8 x 8 (2D) are safe defaults. The render pass reads the same buffer as instance
  data: nothing returns to the CPU.
- **Culling and LOD**: a compute pass tests each instance's bounds against the frustum and distance and appends
  survivors to a compacted buffer with an atomic counter; the draw is `drawIndirect` with the count written by the
  GPU. The CPU never sees the list. Multi-draw indirect is an optional feature: detect it, and otherwise issue one
  indirect draw per archetype.
- **Keep results on the GPU.** `mapAsync` read-backs arrive frames later and cost a copy; use them for statistics
  and debugging, never to steer the current frame.
- **A compute pass that has nothing to do is skipped on the CPU side**, like any other pass.
- The Rust side still owns anything gameplay reads (collision, traffic rules): the GPU simulates what is only
  looked at.

## WGSL pitfalls met here

- **Derivatives and implicit-LOD samples must be in uniform control flow.** A `textureSample` or `dpdx` after a
  `return` or inside an `if` that not every fragment takes does not compile. Take derivatives first, at the top of
  the function, then branch; or use `textureSampleLevel` / `textureSampleGrad` inside branches.
- **Early exit still matters.** After taking the derivatives, leave at once for fragments that are not the effect's
  (land under the water grid). That halved the inland water.
- **Push hidden vertices behind the far plane** in the vertex shader (land-only and very deep vertices) so their
  triangles are clipped before any fragment runs.
- **Level of detail belongs in the shader too**: do not sample layers beyond the distance where they fade out.
- Struct layout follows WGSL alignment rules (a `vec3f` aligns to 16 bytes). Lay out the matching `Float32Array` by
  those offsets, or values land in the wrong fields silently.

## Measuring

- The frame interval of the game, uncapped, with the feature on and off, interleaved: `tools/waterprof.mjs` is the
  pattern, and it launches Chromium with `--enable-unsafe-webgpu --enable-features=WebGPU`. The stock bench browser
  does not have those flags, so it runs without any WebGPU feature: a WebGPU feature needs its own profiler, or the
  flags added to the tool it uses.
- Check in the page which path actually ran (`__accra.gpuSea`, `seaNote`) before reading a number; a run that
  silently fell back measures the wrong thing.
- `timestamp-query` gives per-pass GPU times where the browser allows it. Treat it as a hint and confirm with frame
  intervals, as with WebGL timer queries on this machine.
- Two devices compete for the same GPU. Measure the whole frame, not the WebGPU side alone.

## Failure

- **No WebGPU**: `navigator.gpu` is missing or `requestAdapter()` returns null. The plain version stays and the HUD
  says why. There is no silent substitute.
- **Missing feature or limit**: check `adapter.features` and `adapter.limits` against what the pipeline needs
  before creating the device; fail to the plain version with a reason.
- **Device lost** (`device.lost` resolves): drop every resource, show the plain version, and start again after a
  pause, a bounded number of times (`startGpuSea` allows four).
- **Validation errors** arrive asynchronously. In development, wrap set-up in `pushErrorScope` / `popErrorScope` so
  a broken pipeline is reported where it was created.
