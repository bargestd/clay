# Adam at scale, research 04: WebGPU on the web at the end of 2026, and drawing many skinned people with it

Web research, 13 Dec 2026. No game code was changed. The question: the game draws with three.js 0.186.1 on WebGL2
(Chromium, ANGLE on Metal, Apple M3 Pro, 120 fps target). Adam has to draw 60+ detailed skinned people (163 bones,
8 influences, corrective and face blendshapes, garments, hair cards) and hundreds of cheaper ones. Should any of that
move to WebGPU, how, and what does WebGL2 alone allow?

This file goes deeper than `docs/adam/research/crowds/03-engine-gpu-web.md` (7 Dec), sections 4.5 to 5.5, which
already cover the basics. Where the two differ, this one is newer.

How to read the marks:
- **[Spec]** W3C, gpuweb or Khronos text. **[Vendor]** Chrome, WebKit, Mozilla, Apple or Dawn, in their own words or
  code. **[Bench]** a published, reproducible benchmark. **[Forum]** a developer's report on a forum or issue tracker.
- **[Mine]** my own arithmetic or inference. **[Unverified]** a claim I could not confirm at a primary source.
- Benchmark numbers below come from one machine (Apple M1 Pro, macOS 26.6) unless stated. Ours is an M3 Pro, so treat
  them as ratios, not as budgets.

---

## 0. The short version

1. **Reach.** WebGPU returns a working adapter on 82.5% of web3dsurvey's reports: macOS 91.4%, Windows 87.3%, iOS
   86.6%, Android 75.6%, Linux 15.0%; by browser Chrome 82.6%, Safari 81.9%, Firefox 65.5%
   ([web3dsurvey](https://web3dsurvey.com/webgpu)). Safari 26 has it only on macOS Tahoe and iOS/iPadOS/visionOS 26
   ([WebKit bug 299237](https://bugs.webkit.org/show_bug.cgi?id=299237)). WebGL2 stays the baseline for everyone else.
2. **WebGPU is not cheaper per draw call by itself.** In a 12,000-draw shadow scene on Chrome, PlayCanvas spent 10.2 ms
   of CPU on WebGL2 and 21.3 ms on WebGPU. three.js's WebGLRenderer spent 11.1 ms, and its WebGPURenderer 51.8 ms
   ([benchmark data](https://github.com/mvaligursky/webgpu-webgl-benchmarks)). WebGPU wins once draws are instanced
   (50,000 instanced meshes: 1.1-2.3 ms CPU against 3.9-6.7 ms on WebGL2, Chrome), bundled, or GPU-driven.
3. **three.js WebGPURenderer is still marked "experimental"** in its own manual. Its maintainers say some scenes run
   faster on WebGLRenderer ([manual](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html)).
   It cannot run `ShaderMaterial` or `onBeforeCompile`. The game has 121 `onBeforeCompile` hooks in 62 files and 83
   `ShaderMaterial`s in 51 files (grep of `src/`, 13 Dec). Moving everything to it is a port of every shader.
4. **Skin once, read many is the main structural win of WebGPU for people.** A compute pass writes skinned vertices
   into a buffer made with `STORAGE | VERTEX`. Depth, every shadow cascade, colour and motion vectors then read it as
   a plain vertex buffer. One native wgpu engine measured 300 characters going from 15.4 ms (CPU skinning) to 2.6 ms
   per frame. Its key lesson was to submit once per frame, not once per mesh
   ([BSEngine #1884](https://github.com/blas1n/BSEngine/pull/1884)). No browser benchmark of a compute-skinned crowd at
   our fidelity exists.
5. **Multi-draw-indirect is still not on the web.** The gpuweb PR is open (last touched 16 Apr 2026). In Chrome it
   sits behind the unsafe flag, and it shows up on 0.15% of reports, 0% on macOS
   ([PR 2315](https://github.com/gpuweb/gpuweb/pull/2315);
   [web3dsurvey](https://web3dsurvey.com/webgpu/features/chromium-experimental-multi-draw-indirect)). Plan on one
   `drawIndexedIndirect` per (mesh, LOD, material) bucket. `indirect-first-instance` is on 99.98% of reports.
6. **On Apple, Safari has f16 (100%) but no subgroups (2.7%).** Chrome on the Mac has both. Subgroup size control
   cannot work on Metal ([shader-f16](https://web3dsurvey.com/webgpu/features/shader-f16);
   [subgroups](https://web3dsurvey.com/webgpu/features/subgroups);
   [proposal](https://github.com/gpuweb/gpuweb/blob/main/proposals/subgroup-size-control.md)). Every compute kernel
   needs a path without subgroups.
7. **WebGL and WebGPU cannot share a texture or a depth buffer.** The only bridges are a copy of a whole canvas
   (`copyExternalImageToTexture`, or `texImage2D` of a WebGPU canvas). The direct-import proposal has been open since
   2021 ([gpuweb #1670](https://github.com/gpuweb/gpuweb/issues/1670)). In Safari that copy went through the CPU until
   a fix landed on 9 Sep 2026 ([WebKit bug 294602](https://bugs.webkit.org/show_bug.cgi?id=294602)). Our own gpuocean
   already uses this bridge: open sea costs about +1.5 ms at 1080p with the upload included (water session notes).
8. **Safari renders at 60 fps by default on 120 Hz screens**, WebGL and WebGPU alike, unless the user turns off a
   hidden feature flag ([MacRumors, Mar 2026](https://www.macrumors.com/how-to/enable-smoother-120hz-browsing-in-safari/)).
   Our 120 fps target is a Chromium target on Macs.
9. **WebGL2 can already skin once and reuse.** Transform feedback with rasterizer discard runs on ANGLE Metal as a
   single vertex pass that writes buffers
   ([ANGLE commit](https://chromium.googlesource.com/angle/angle/+/1618174f833943eb9c90733990eb4adc7e46dfd4)). The
   same works by rendering into a float texture (`EXT_color_buffer_float` on 99.97%). `WEBGL_multi_draw` is on Chrome
   99.95% and Safari 99.99%, and `KHR_parallel_shader_compile` on Safari 96.9% and Chrome 77.1%. Neither has been
   measured for skinning on the M3.

---

## 1. Support: who has WebGPU, at what level, and what to fall back to

### 1.1 Where it ships (status as of the gpuweb wiki, edited 2 Oct 2026)

| Browser | Windows | macOS | Linux | ChromeOS | Android | iOS/iPadOS |
|---|---|---|---|---|---|---|
| Chrome / Edge | 113 (ARM64 behind a flag) | 113 | 144 Intel Gen12+; 147 NVIDIA on Wayland (driver 535.183.01+); others flag | 113 | 121 on Android 12+ ARM/Qualcomm; 139 Imagination on Android 16+ | uses WebKit |
| Safari | n/a | 26 (Tahoe only) | n/a | n/a | n/a | 26 |
| Firefox | 141 | 145 on Apple Silicon + macOS 26; 147 on all macOS on Apple Silicon; Intel Macs Nightly | Nightly; "expects to ship in 2026" | n/a | behind a flag | n/a |

Sources: [gpuweb Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) [Vendor],
[Chrome 121](https://developer.chrome.com/blog/new-in-webgpu-121) (Android),
[Chrome 144](https://developer.chrome.com/blog/new-in-webgpu-144) (Linux, Intel Gen12+, AMD and NVIDIA "tentative"),
[WebKit, Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/),
[Mozilla intent to ship on macOS](https://groups.google.com/a/mozilla.org/g/dev-platform/c/4m_SnGAGkEU).

- Safari 26 on macOS Sequoia has no `navigator.gpu`. A WebKit engineer: it "requires macOS Tahoe, iOS 26, visionOS
  26 or later" ([WebKit bug 299237](https://bugs.webkit.org/show_bug.cgi?id=299237)) [Vendor].
- Safari 26.1 fixed WebGPU video textures in three.js. Safari 26.2 brought WebGPU to WebXR on visionOS
  ([26.1](https://webkit.org/blog/17541/webkit-features-for-safari-26-1/); [26.2](https://webkit.org/?p=17640)). The
  WWDC26 "What's new in WebKit for Safari 27" session announced no WebGPU features
  ([session 204](https://developer.apple.com/videos/play/wwdc2026/204/)).
- Chrome and Edge on iOS use WebKit, so on iOS they get Safari's WebGPU [Mine, from App Store engine rules; not
  checked for EU alternative engines].
- Chrome's twice-monthly notes run to 155-156: WGSL `buffer_view` and `swizzle_assignment` (153-154, 15 Sep 2026),
  `fragment_depth`, unaligned compressed textures and f16 on Linux NVIDIA (155-156)
  ([news index](https://developer.chrome.com/docs/web-platform/webgpu/news);
  [153-154](https://developer.chrome.com/blog/new-in-webgpu-153-154)).

### 1.2 What fraction of users

- web3dsurvey counts the share of reports where `requestAdapter()` returned a working adapter: **82.5% overall**, and
  0.06% of those are fallback (software) adapters ([web3dsurvey](https://web3dsurvey.com/webgpu)). The survey runs on
  3D and developer sites, so it leans towards newer hardware [Mine].
- For the players we care about (Macs, Chromium): **macOS 91.35%**. The rest are mostly Safari on Sequoia or older and
  Firefox on Intel Macs [Mine, from 1.1].

### 1.3 Feature levels: "core" and "compatibility"

- `requestAdapter({ featureLevel: "compatibility" })` asks for a restricted subset that also runs on OpenGL ES 3.1
  and, later, D3D11. "core" is the default ([Chrome 133](https://developer.chrome.com/blog/new-in-webgpu-133)). Chrome
  146 shipped compatibility mode on OpenGL ES 3.1, Android first
  ([Chrome 146](https://developer.chrome.com/blog/new-in-webgpu-146)) [Vendor].
- Compatibility limits that matter for skinning: **storage buffers in the vertex stage default to 0**, storage buffers
  in the fragment stage default to 4, 128 invocations per workgroup (core 256), 4096 maximum 2D texture size (core
  8192), and 4 colour attachments (core 8)
  ([proposal](https://github.com/gpuweb/gpuweb/blob/main/proposals/compatibility-mode.md)) [Spec]. A vertex shader
  that reads skinned data from a storage buffer does not run in compatibility mode. One that reads a compute-written
  buffer bound as a vertex buffer does.
- **three.js asks for `featureLevel: 'compatibility'`** and then requests every feature the adapter has. On a Mac that
  includes `core-features-and-limits`, so the device comes up as core. If it does not, three.js turns MSAA off
  ([WebGPUBackend.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgpu/WebGPUBackend.js)) [Vendor].
- **Spec status:** W3C Candidate Recommendation Draft dated 16 Nov 2026. Optional features now include
  `subgroups`, `subgroup-size-control`, `primitive-index`, `texture-component-swizzle`, `atomic-vec2u-min-max` and
  `indirect-first-instance`. **No multi-draw-indirect.** `maxImmediateSize` defaults to 64 bytes
  ([W3C TR](https://www.w3.org/TR/webgpu/)) [Spec].

### 1.4 Fallbacks

- Treat `requestAdapter()` returning `null`, or `requestDevice()` rejecting, as "use WebGL2". Handle `device.lost` by
  recreating everything. To give a canvas that already has a WebGPU context to WebGL2, replace the `<canvas>`
  element ([Chrome large-scene guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering))
  [Vendor].
- three.js WebGPURenderer falls back to its own WebGL2 backend automatically, and `forceWebGL: true` forces it
  ([manual](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html)). That backend was the
  slowest of all paths in the benchmark below (77 ms CPU in the 12,000-draw shadow scene, against 11 ms for
  WebGLRenderer) ([benchmark](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench].
- `finish()` and `submit()` do not throw: an invalid submit is dropped silently. Wrap them in an error scope
  ([Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering)).
  Also cross-check draw counts: a shader can fail without a GPU error and leave a cheap, empty frame
  ([benchmark method](https://github.com/mvaligursky/webgpu-webgl-benchmarks)). This matches our own trap, "a shader
  that fails to compile makes the frame cheaper".

**For us:** WebGPU can only be a High/Ultra extra for Chromium on Macs. WebGL2 stays the full path, which matches
rule 1 in CLAUDE.md. Safari players get 60 fps (0.8) whatever we do.

---

## 2. Compute skinning in WGSL

### 2.1 The pattern: skin once into a buffer, read it in every pass

- A compute shader reads rest vertices, joint indices and weights, and this frame's palette. It writes skinned
  position, normal and tangent into a buffer created with `GPUBufferUsage.STORAGE | VERTEX`. The main pass,
  cascade-shadow pass and point-shadow pass then bind that buffer as an ordinary vertex buffer and never know skinning
  happened ([BSEngine #1884](https://github.com/blas1n/BSEngine/pull/1884), native wgpu, merged 24 Sep 2026)
  [Forum]. The Vulkan tutorial teaches the same rule, "Skin Once, Use Everywhere"
  ([docs.vulkan.org](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Skeletal_Compute_Skinning/04_shared_vertex_buffer.html))
  [Vendor]. This is also Unreal's GPU Skin Cache (crowds/03 §1.7).
- Reading the output as a vertex buffer, not as `var<storage>` in the vertex shader, works in compatibility mode
  (1.3). It also avoids storage-buffer vertex pulling, which webgpufundamentals warns can be slower on some devices
  ([storage buffers lesson](https://webgpufundamentals.org/webgpu/lessons/webgpu-storage-buffers.html)).
- Keeping last frame's output (ping-pong two buffers) gives motion vectors for TAA for free. Wicked Engine moved its
  skinning to compute for this reason ([Wicked Engine, 2017](https://wickedengine.net/2017/09/skinning-in-compute-shader),
  per the search summary; the page returned 404 when fetched) [Unverified].
- **Submit once per frame.** BSEngine's first compute version cut only a third of the cost, because "each
  `queue.submit` costs tens of microseconds" and 300 characters meant 300 submits. Recording every dispatch into one
  encoder gave the 6× win ([#1884](https://github.com/blas1n/BSEngine/pull/1884)) [Forum]. Apple says the same for
  Metal under WebGPU: "If possible, use a single command buffer per update loop"
  ([WWDC25 session 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor].

### 2.2 What three.js does today (dev branch, Dec 2026)

- **Normal skinning happens in the vertex shader of every pass, with 4 influences** (`skinIndex` uvec4, `skinWeight`
  vec4). Bone matrices sit in a uniform buffer when `bones × 64 B ≤ maxUniformBufferBindingSize`, otherwise in a float
  bone texture read with 4 loads per matrix
  ([Skinning.js](https://github.com/mrdoob/three.js/blob/dev/src/nodes/accessors/Skinning.js);
  [WebGPUCapabilities.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgpu/utils/WebGPUCapabilities.js))
  [Vendor]. 163 bones × 64 B = 10.4 KB, which fits the 64 KiB default uniform binding [Mine].
- `computeSkinning(skinnedMesh)` is a TSL helper for compute passes, for positions only, used by
  `webgpu_skinning_points` ([Skinning.js](https://github.com/mrdoob/three.js/blob/dev/src/nodes/accessors/Skinning.js)).
- A new official example (committed 2 Nov 2026, after r187) skins 30 instances in one compute dispatch. Each instance
  has its own palette in one `StorageBufferAttribute`, and the vertex stage pulls the result by `vertexIndex` from
  storage, so it needs core
  ([webgpu_skinning_instancing_individual.html](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_skinning_instancing_individual.html))
  [Vendor]. In the benchmark (§3.1) three.js had no instanced skinning with a per-instance animation time; its older
  example shares one pose across all instances.
- **Morph targets are dense.** There is one `DataArrayTexture` layer per target, RGBA32F, covering every vertex of the
  mesh, with the width hard-coded to 4096 (`// @TODO`). The vertex shader loops over the targets
  ([Morph.js](https://github.com/mrdoob/three.js/blob/dev/src/nodes/accessors/Morph.js)) [Vendor].
- Eight influences or dual quaternions mean custom TSL. One developer porting dual-quaternion skinning to TSL found
  `skinIndex`/`skinWeight` hard to reach
  ([forum](https://discourse.threejs.org/t/having-a-hard-time-figuring-out-tsl-for-webgpu-support-dqs-implementation/84845))
  [Forum].

### 2.3 Limits that bound a skinning or blendshape kernel

| Limit | Spec default | What Macs report | Note |
|---|---|---|---|
| `maxStorageBufferBindingSize` | 128 MiB | macOS: 100% ≥ 512 MiB, 62% ≥ 2 GiB; Safari: 82% ≥ 819 MiB | ask for it in `requiredLimits`, or the default applies ([web3dsurvey](https://web3dsurvey.com/webgpu/limits/maxStorageBufferBindingSize)) |
| `maxBufferSize` | 256 MiB | n/a | ([Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering)) |
| `maxStorageBuffersPerShaderStage` | 8 | Safari 98% ≥ 16; macOS (mostly Chrome) 95% ≥ 10, 28% ≥ 16 | Dawn raised its tier to 16 in Chrome 146 ([146](https://developer.chrome.com/blog/new-in-webgpu-146); [web3dsurvey](https://web3dsurvey.com/webgpu/limits/maxStorageBuffersPerShaderStage)) |
| `maxStorageBuffersInVertexStage` | 8 (core), 0 (compat) | n/a | ([W3C TR](https://www.w3.org/TR/webgpu/); [compat](https://github.com/gpuweb/gpuweb/blob/main/proposals/compatibility-mode.md)) |
| `maxComputeWorkgroupStorageSize` | 16 KiB | 32 KiB on 99% of macOS and Safari reports | ([web3dsurvey](https://web3dsurvey.com/webgpu/limits/maxComputeWorkgroupStorageSize)) |
| `maxComputeInvocationsPerWorkgroup` | 256 | macOS 99% ≥ 512; iOS 100% ≥ 1024 | ([web3dsurvey](https://web3dsurvey.com/webgpu/limits/maxComputeInvocationsPerWorkgroup)) |
| `maxUniformBufferBindingSize` | 64 KiB | macOS: only 34% above 64 KiB; Safari: 100% ≥ 256 MiB | Chrome on the Mac keeps 64 KiB ([web3dsurvey](https://web3dsurvey.com/webgpu/limits/maxUniformBufferBindingSize)) |
| `maxImmediateSize` | 64 B | n/a | immediates in Chrome 149-150 ([W3C TR](https://www.w3.org/TR/webgpu/); [149-150](https://developer.chrome.com/blog/new-in-webgpu-149-150)) |

- Safari rejected a three.js shader whose private (function-scope) memory went over 8 KB, and nothing rendered
  ([benchmark findings](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench]. A skinning or blendshape
  kernel must not keep large local arrays.

### 2.4 Workgroup size and Apple GPUs

- Portable default: `@workgroup_size(64)`, dispatched in two dimensions past about 4.19 M items
  ([Chrome data-parallel guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/data-parallel-computation))
  [Vendor].
- Apple GPUs run SIMD groups of 32 threads [Unverified: widely stated. Apple's own guide only says "Don't assume the
  size", query `threadExecutionWidth`
  ([porting guide](https://developer.apple.com/documentation/apple-silicon/porting-your-metal-code-to-apple-silicon))].
  So 64 or 128 (multiples of 32) are the sizes to try on the M3 [Mine].
- **Subgroup size control cannot be implemented on Metal**; the proposal's native-API table lists Metal as "Not
  Supported" ([proposal](https://github.com/gpuweb/gpuweb/blob/main/proposals/subgroup-size-control.md)). Chrome
  shipped it for other platforms in 151-152
  ([151-152](https://developer.chrome.com/blog/new-in-webgpu-151-152)) [Spec].
- Bone palette in workgroup memory [Mine]: 163 bones × 48 B (3×4 floats) = 7.8 KB. That fits the 16 KiB default, so
  one workgroup per person-mesh can load its palette once and then skin its vertices. Whether this beats plain cached
  loads on the M3 needs measuring. Wicked Engine wrote about the same LDS idea ("Thoughts on Skinning and LDS", 2018),
  but the page did not load [Unverified].
- The M3 family's Dynamic Caching means "maximum register usage no longer dictates how many SIMDgroups can be run"
  (Apple tech talk, as quoted in search results;
  [talk](https://developer.apple.com/videos/play/tech-talks/111375/)) [Vendor, not re-read].

### 2.5 Blendshapes (corrective and face) in compute

- **Run only the active targets.** The Vulkan tutorial applies morph deltas in a compute pass before skinning, passes
  only the indices and weights of non-zero targets, and stores sparse deltas, as in glTF sparse accessors
  ([intro](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Morph_Targets_Facial_Animation/01_introduction.html);
  [conclusion](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Morph_Targets_Facial_Animation/04_conclusion.html))
  [Vendor]. Normals need their own deltas, or lighting on morphed areas goes wrong (same source).
- **Gather, not scatter** [Mine]. WGSL atomics exist only for `i32`/`u32` ([W3C WGSL](https://www.w3.org/TR/WGSL/)),
  so many targets cannot add float deltas into one vertex without fixed-point atomics. One way round it is a per-vertex
  list (CSR) of (target, delta) pairs: each thread sums its own vertex's non-zero targets times the weights. There is
  no contention, and the output feeds straight into the skinning kernel, or into the same kernel.
- **Store deltas in f16** (`shader-f16`: Safari 100%, macOS 99.77%;
  [web3dsurvey](https://web3dsurvey.com/webgpu/features/shader-f16)). Apple's advice is to keep data in f16 even if
  it is unpacked to f32 at once, "you'll still get a lot of memory benefit"
  ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor].
- What three.js's dense path costs [Mine]: 52 face targets × 10k face vertices × 16 B (positions only, RGBA32F) =
  8.3 MB of texture, read by the vertex shader of every pass that draws the face. Sparse f16 with 10% coverage is
  about 0.5 MB, read once per frame.

### 2.6 Numbers from real demos (none match our fidelity)

| Where | What | Numbers |
|---|---|---|
| BSEngine (native wgpu, not a browser) | compute skinning into `STORAGE\|VERTEX`, reused by main and shadow passes; ≤ 4 influences | CPU frame cost 100 chars: 4.16 → 0.81 ms; 300 chars: 15.4 → 2.6 ms; per character 0.042-0.051 → 0.008 ms. GPU time, GPU model and vertex count not given ([#1884](https://github.com/blas1n/BSEngine/pull/1884)) [Forum] |
| three.js, PlayCanvas, Babylon, Chrome 151, M1 Pro | 500 Khronos Fox, vertex skinning, about 464 draws | CPU 10.1 ms (WebGLRenderer) vs 12.4 ms (WebGPURenderer); GPU about 2.1 vs 2.0 ms. Babylon's baked vertex animation: 0.1 ms CPU ([data](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench] |
| same | 50 BrainStem (59 draws each, 2,941 draws) | CPU: WebGLRenderer 27.7 ms, WebGPURenderer 17.9 ms, PlayCanvas WebGL2 4.2 ms, PlayCanvas WebGPU 6.5 ms. Safari: 15.9 / 19.9 / 4.8 / 5.6 ms (same source) [Bench] |
| Pooya Eimandar, Rust/WebGPU in a browser | meshlets, vertex-stage skinning (4 matrices), one shared 46-joint palette (8 KB/frame), indirect draws, two-pass HZB | 8,857 animated instances at 53 fps; "one capture, not a benchmark", adapter unknown, no timestamps ([pooya.ai](https://pooya.ai/webgpu/nanite/)) [Forum] |
| Unity WebGPU backend (2023) | compute skinning of robots | "on the CPU ... would run at single-digit FPS"; no numbers ([Unity blog](https://unity.com/blog/engine-platform/web-runtime-updates-enhance-browser-experience)) [Vendor] |

Plain reading: in every browser engine measured, skinned crowds are limited by CPU-side animation and per-mesh work,
not by where the skinning maths runs. Babylon's 0.1 ms comes from skipping the per-character CPU path entirely.

### 2.7 What skin-once would cost Adam [Mine]

- Per vertex in [Mine, a layout to start from]: position f32×3 (12 B), packed normal+tangent (8 B), 8 joint indices
  as u16 (16 B), 8 weights as unorm8 (8 B) = 44 B. Out: position f32×3 + packed normal/tangent (20 B), plus last
  frame's 12 B if motion vectors are kept = 32 B.
- 60 people × 30k skinned vertices (body and garments; the real Adam LOD0 count is for the other files) = 1.8 M
  vertices: about 79 MB read and 58 MB written, about 137 MB per frame. At the M3 Pro's reported 150 GB/s
  ([Wikipedia, citing MacRumors; Apple's newsroom gives no figure](https://en.wikipedia.org/wiki/Apple_M3)) that is
  about 0.9 ms of pure bandwidth, or about 16 GB/s at 120 fps. That is before blendshapes, and before the passes read
  the result back.
- Vertex skinning instead pays the 44 B input plus 8 palette gathers per vertex in each pass. With a depth pre-pass,
  two shadow cascades and colour, that is 4×. Apple's TBDR bins every pass's geometry, so the repeat is not hidden
  (crowds/03 §5.4). Skin-once wins from the second pass on.
- Palettes: 163 bones × 48 B × 60 = 470 KB per frame through `writeBuffer`. Chrome 144 made `writeBuffer` up to 2×
  faster ([144](https://developer.chrome.com/blog/new-in-webgpu-144)). Toji's advice: `writeBuffer` is "a safe
  fallback" and right for wasm heaps ([toji.dev](https://toji.dev/webgpu-best-practices/buffer-uploads)).

**For us:** if WebGPU is used for Adam, compute skin-once is the part that pays: one dispatch list, one submit, with
output bound as vertex buffers so compatibility rules are not tripped. The 8-influence and blendshape maths belong to
Adam (CLAUDE.md, people rule 1). The game side only feeds it palettes from the sim snapshot.

---

## 3. Draw submission: bundles, indirect, multi-draw, culling, instancing

### 3.1 CPU cost per draw, WebGPU against WebGL2 (measured)

One reproducible benchmark (three.js r186, PlayCanvas 2.22.2, Babylon 9.26.0; Chrome 151, Firefox 150, Safari 26.6; M1
Pro; 1080p, 4× MSAA; median of repeats; report generated 14 Sep 2026)
([repo](https://github.com/mvaligursky/webgpu-webgl-benchmarks);
[report](https://endel.github.io/webgpu-webgl-benchmarks/)) [Bench]. CPU ms per frame. µs per draw [Mine] = CPU ms ÷
draws, scene-graph work included:

| Scene (Chrome) | three WebGLRenderer | three WebGPURenderer | PlayCanvas WebGL2 | PlayCanvas WebGPU |
|---|---|---|---|---|
| 5,000 separate animated meshes | 7.3 ms (1.5 µs) | 29.4 ms (5.9 µs) | 7.5 ms (1.5 µs) | 11.9 ms (2.4 µs) |
| 50,000 animated meshes, instanced (8-9 draws) | 4.0 ms | 2.3 ms | 6.2 ms | 1.1 ms |
| 4-cascade sun + 4 spot shadows, about 12,040 draws | 11.1 ms (0.9 µs) | 51.8 ms (4.3 µs) | 10.2 ms (0.8 µs) | 21.3 ms (1.8 µs) |
| 500k instances, per-frame matrix upload | 1.7 ms | 1.3 ms | 1.9 ms | 4.9 ms |

- In Safari, the shadow scene: WebGLRenderer 11.7 ms, WebGPURenderer 57.4 ms, PlayCanvas 10.4 (WebGL2) and 21.1
  (WebGPU). Instanced 5,000: WebGLRenderer 1.2 ms, WebGPURenderer 2.2 ms (same data) [Bench].
- The authors' conclusion: "WebGPU isn't automatically faster ... WebGPU wins on instanced paths."
- Below the engine: one JavaScript-to-Blink call on a pass encoder costs about 0.3 ms per 10k draws (30 ns) since a
  Chrome 114 optimisation ([Chrome 114](https://developer.chrome.com/blog/new-in-webgpu-114)) [Vendor]. The µs per
  draw above are therefore mostly engine bookkeeping (bind groups, uniform writes, state hashing), not the API call.
- Forum reports agree. 4,000 meshes on r183 (Chrome 148, RTX 4090 laptop): WebGLRenderer 4.5 ms against
  WebGPURenderer 9.7 ms, and a first frame of 32 against 167 ms
  ([forum, May 2026](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)).
  An ID pass over 10,000 meshes: 2,100 vs 131 ms
  ([three.js #33821](https://github.com/mrdoob/three.js/issues/33821)) [Forum].
- Chrome allocates a new command encoder, pass encoder and command buffer object each frame, so it collects garbage
  ("MajorGC pauses ... hundreds of milliseconds" reported) even when an app pools everything else
  ([forum, Oct 2026](https://discourse.threejs.org/t/the-dawn-of-inadequacy/95624)) [Forum, unmeasured by us].

### 3.2 Render bundles

- A bundle is "a partial, reusable render pass". Validation and encoding happen once, and later executions skip JS
  marshalling, the wire protocol and validation. It saves CPU only, never GPU. Resources (buffers, textures, bone
  data) can change between executions; the commands cannot. Bundles may hold `drawIndirect` and
  `drawIndexedIndirect` ([toji.dev](https://toji.dev/webgpu-best-practices/render-bundles)) [Vendor].
- Apple: "render bundles map to Metal's indirect command buffers", and their validation "happens once, when the bundle
  is created" ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor].
- Only measured gain found: three.js PR #28347, 8,000 meshes, 23.7 → 15.9 ms per frame (32%), by its author
  ([PR](https://github.com/mrdoob/three.js/pull/28347)) [Forum]. three.js exposes this as `BundleGroup`. Babylon's
  "snapshot rendering" is WebGPU-only and records a whole frame
  ([Babylon docs](https://doc.babylonjs.com/setup/support/webGPU/webGPUOptimization/webGPUSnapshotRendering)).
- Toji's caveat that matters for people: GPU culling works best with many instances per object. "Singleton complex
  objects, such as a detailed skinned character, may be better in their own bundle with CPU-side visibility checks"
  ([toji.dev](https://toji.dev/webgpu-best-practices/render-bundles)).

### 3.3 Indirect draws

- `drawIndirect` and `drawIndexedIndirect` are core. A non-zero `firstInstance` needs `indirect-first-instance`, which
  is on 99.98% of reports, Safari 100% ([web3dsurvey](https://web3dsurvey.com/webgpu/features/indirect-first-instance)).
- **Validation cost.** Dawn inserts a compute pass before every render pass that uses `drawIndexedIndirect`. It
  checks and copies the arguments into a scratch buffer
  ([Dawn source](https://dawn.googlesource.com/dawn/+/refs/heads/main/src/dawn/native/IndirectDrawValidationEncoder.cpp);
  [Mozilla bug 1786566](https://bugzilla.mozilla.org/show_bug.cgi?id=1786566)) [Vendor]. Apple: "updating buffers with
  index and indirect usage modes can be especially expensive since validation needs to be performed prior to using the
  buffer again" ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)). Neither cost has been put in
  numbers [Unverified].
- three.js supports indirect draws on a geometry (`renderObject.getIndirect()` →
  `drawIndexedIndirect`). **Its BatchedMesh on WebGPU loops one `drawIndexed` per sub-draw**; on WebGL2 it is one
  `WEBGL_multi_draw` call ([WebGPUBackend.js](https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgpu/WebGPUBackend.js))
  [Vendor].

### 3.4 Multi-draw-indirect

- Chrome 131 added `multiDrawIndirect(buffer, offset, maxDrawCount)` and `multiDrawIndexedIndirect` as the
  non-standard feature `chromium-experimental-multi-draw-indirect`, behind `chrome://flags/#enable-unsafe-webgpu`
  ([Chrome 131](https://developer.chrome.com/blog/new-in-webgpu-131)) [Vendor].
- The standard PR #2315 is **open**, last updated 16 Apr 2026
  ([PR](https://github.com/gpuweb/gpuweb/pull/2315), checked through the GitHub API on 13 Dec). There is no proposal file
  for it in `gpuweb/proposals` ([folder](https://github.com/gpuweb/gpuweb/tree/main/proposals)). A Nov 2025 question
  about a timeline got no visible answer ([webgl-dev-list](https://groups.google.com/g/webgl-dev-list/c/7Y1oZGaLYTw)).
- It is seen on 0.15% of reports, 0% on macOS
  ([web3dsurvey](https://web3dsurvey.com/webgpu/features/chromium-experimental-multi-draw-indirect)).

### 3.5 GPU-driven culling with compute

- Recipe: a compute shader tests each instance against six planes, appends the visible indices with `atomicAdd`, and
  writes `instanceCount` for a `drawIndexedIndirect` recorded once in a bundle. Reset the count each frame. Use
  workgroups of 64. "Core WebGPU has no multi-draw-indirect call. Use one indirect draw per mesh"
  ([Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering)) [Vendor].
- Two-pass Hi-Z occlusion has been done on WebGPU by VTK
  ([VTK 9.4](https://docs.vtk.org/en/latest/release_details/9.4/webgpu-occlusion-culler.html)) and in Pooya Eimandar's
  renderer (11-level HZB at 720p, 13 compute and 4 render passes a frame) ([pooya.ai](https://pooya.ai/webgpu/nanite/))
  [Vendor/Forum].
- A culled-to-zero indirect draw still costs its binding work ([toji.dev](https://toji.dev/webgpu-best-practices/render-bundles)).

### 3.6 Instancing and bind groups

- Instancing is the same idea in both APIs: "an instanced draw is one call in both APIs, and the GPU does the same
  work" ([Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering)).
  The benchmark still shows mostly lower CPU for instanced WebGPU on Chrome, not on Safari (3.1).
- Bind groups are Metal argument buffers: "creating a bind group also creates a new MTLBuffer". Pack objects into one
  buffer and use dynamic offsets: "instead of creating 10 bind groups, each with a 64-byte buffer ... one 640-byte
  buffer" ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor].
- Immediates (`setImmediates`, `var<immediate>`, 64 B default) are the push-constant equivalent for per-draw data
  ([Chrome 149-150](https://developer.chrome.com/blog/new-in-webgpu-149-150);
  [intent to ship](https://groups.google.com/a/chromium.org/g/blink-dev/c/8LdEcW1CkNo)). Safari support:
  [Unverified].
- Measured on an M1, one large uniform buffer with offsets cut JavaScript time by 40%, and mapped staging buffers
  doubled the objects drawn at 75 fps (9,000 → 18,000)
  ([webgpufundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-optimization.html)) [Forum].

**For us:** WebGPU only lowers CPU per frame if we never draw people one mesh at a time. The plan has to be buckets
(mesh × LOD × material), each one instanced or indirect and recorded once in a bundle, with GPU culling only for the
hundreds of cheap people. The 60 near people suit one bundle each with CPU visibility, as Toji says.

---

## 4. three.js WebGPURenderer and TSL in 2026

### 4.1 Maturity

- Releases: r185 (1 Jul 2026), r186 (24 Sep), r187 (30 Oct); the game is on 0.186.1
  ([releases](https://github.com/mrdoob/three.js/releases); [r187 notes](https://github.com/mrdoob/three.js/releases/tag/r187)).
- The manual, verbatim on status: "The renderer itself is still in an experimental state although its maturity level
  has been greatly improved in the last years. Still, depending on your application and scene setup, you will
  encounter missing features or a better performance with `WebGLRenderer`." WebGLRenderer is "still maintained", but
  "no plans to add larger new features"
  ([manual](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html)) [Vendor].
- Not supported: `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile`, `EffectComposer`. These must become node
  materials, TSL and the node post stack (same source).
- Safari-specific: `compileAsync` "never resolves there for scenes with many meshes"; WebKit's 8 KB private-memory cap
  rejected a 32-light shader ([benchmark findings](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench].

### 4.2 Speed against WebGLRenderer

- Many separate meshes and many draws: WebGLRenderer 2 to 5× cheaper on the CPU (3.1). Skinned characters with many
  parts (BrainStem): WebGPURenderer cheaper (17.9 against 27.7 ms in Chrome), but dearer in Safari (19.9 against 15.9
  ms). Simple skinned (Fox): about the same. Instanced: WebGPURenderer cheaper on Chrome, dearer on Safari
  ([data](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench].
- GPU times in the same shadow scene, Chrome: WebGLRenderer 6.5 ms, WebGPURenderer 21.0 ms, PlayCanvas 6.5 (WebGL2)
  and 8.0 (WebGPU). With bloom and ACES on top: WebGPURenderer 51.5 ms, PlayCanvas 7.1 (WebGL2) and 20.0 (WebGPU)
  ([data](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench]. The WebGPU figures come from a timestamp
  probe on every pass (the smaller of span and sum), the WebGL2 ones from a separate WebGL probe, so the cross-API GPU
  gap is indicative only [Mine, from the repo's "What is measured"].
- r187 work aimed at these costs: fewer bind-group re-creations, no cache-key allocations in `_update()`, per-camera
  occlusion query results, BatchedMesh shadow fixes ([r187](https://github.com/mrdoob/three.js/releases/tag/r187)).

### 4.3 What it offers for people

- Storage buffers (`storage()`, `instancedArray`, `attributeArray`, `StorageBufferAttribute`), `renderer.compute()`
  and `computeAsync()`, indirect geometry, `BundleGroup`, a timestamp query pool, and `computeSkinning`
  ([source](https://github.com/mrdoob/three.js/tree/dev/src/nodes); 2.2) [Vendor].
- Missing for Adam: 8 influences, sparse morphs, per-instance poses for skinned instancing (only the new example's
  hand-written path), and multi-draw on WebGPU (BatchedMesh loops; 3.3).

### 4.4 A second device for one system, or move everything

| Option | What it costs | What it buys |
|---|---|---|
| A. Whole game on WebGPURenderer | Port 121 `onBeforeCompile` hooks and 83 `ShaderMaterial`s to TSL [Mine, from grep]; 2-5× CPU per draw for separate meshes today; Safari compile hangs; the WebGL2 fallback backend is slower than WebGLRenderer | one device, shared depth, compute everywhere |
| B. Game on WebGL2, people on their own WebGPU device (the gpuocean pattern) | per-frame canvas copy into WebGL; depth must cross in both directions (city occludes people, people occlude city); two copies of shared textures (environment, shadows); a fallback path kept | compute skin-once, sparse morphs and GPU culling for people only |
| C. WebGL2 only | no compute: skin-once through transform feedback or a float target (7); CPU culling | one renderer, every browser |

- B has a precedent in this repo. `src/render/gpuocean/host.ts` draws the sea on its own device into an
  `OffscreenCanvas`, then hands the canvas to three.js as a `THREE.Texture` and composites it by depth into the HDR
  scene before haze and grade (file header, 13 Dec). Measured: open sea +1.5 ms at 1080p, upload included (water
  session notes).
- Option B is hard for people, unlike the sea, because they are opaque geometry inside the city [Mine]. The WebGPU
  side needs the city's depth to be occluded; that means a canvas copy of a depth image from WebGL, as there is no
  other bridge (5.1). The WebGL side then needs the people's colour, depth and motion vectors for TAA, shadows
  received from the city's shadow map, and their own shadows cast into the city's map. Each crossing is a full-canvas
  copy and a frame of sync risk. An ocean has one surface and one depth test; a crowd has all of these.

**For us:** today the numbers favour C for the baseline and do not justify A. B is only worth it for a single heavy,
self-contained job whose output is one texture, not for opaque people mixed into the scene. If WebGPU people are
wanted, the cleaner long-term road is A once WebGPURenderer's per-draw CPU cost is fixed. Re-measure on each three.js
release with the benchmark above.

---

## 5. WebGL2 and WebGPU on one page; WebGPU in workers

### 5.1 No shared resources, only copies

- A WebGL context and a WebGPU device share nothing. WebGPU can import a WebGL (or 2D) canvas by copy,
  `queue.copyExternalImageToTexture({ source: canvas }, ...)`
  ([MDN](https://developer.mozilla.org/docs/Web/API/GPUQueue/copyExternalImageToTexture)). WebGL can take a WebGPU
  canvas or `OffscreenCanvas` through `texImage2D`, which is what gpuocean does.
- Importing a canvas without a copy (as a `GPUExternalTexture`) has been open since 2021 and was "punted to
  post-MVP"; the working group said WebGL interop "can use copy" ([gpuweb #1670](https://github.com/gpuweb/gpuweb/issues/1670))
  [Spec].
- Copy cost: in Safari, `copyExternalImageToTexture` from a 2D canvas read the IOSurface "back to the Web content
  process", about 3 to 5 fps in the reporter's test on an M1 Pro. Chrome Canary was also slow at first. A fix that
  keeps the copy in the GPU process was committed on 9 Sep 2026 (320765@main); its proof of concept reached 60 fps
  ([WebKit bug 294602](https://bugs.webkit.org/show_bug.cgi?id=294602)) [Vendor]. Which Safari release carries it:
  [Unverified]. In Chrome, the cost of `texImage2D` from a WebGPU canvas has not been published [Unverified]; our
  gpuocean measurement (4.4) is the best number we have.
- Stacking two canvases and letting the browser compositor blend them avoids the copy. But depth cannot be shared,
  so the overlay can never be hidden by city geometry. People would draw through walls [Mine].

### 5.2 Workers and OffscreenCanvas

- `OffscreenCanvas.getContext('webgpu')`: Chrome partial support 113-143 and full from 144; Safari 26 and later
  (macOS and iOS); Firefox partial from 141
  ([caniuse](https://caniuse.com/mdn-api_offscreencanvas_getcontext_webgpu_context)). `transferControlToOffscreen()`
  lets a worker own the canvas, so encoding leaves the main thread. The game already does this for the minimap and
  big map (`src/ui/minimap.ts:67`, `src/ui/bigMap.ts:90`).
- Firefox: dedicated and shared worker contexts for WebGPU are fixed (bug 1938659); the meta bug is still open
  ([bug 1818042](https://bugzilla.mozilla.org/show_bug.cgi?id=1818042)).
- Chrome 145: experimental `GPUBuffer.mapSync()` in workers only, behind `--enable-features=WebGPUMapSyncOnWorkers`
  ([Chrome 145](https://developer.chrome.com/blog/new-in-webgpu-145)) [Vendor]. Not for production.
- A `GPUDevice` cannot be passed to another worker; it "could not be cloned" in 2020, with cloning planned then
  ([public-gpu](https://lists.w3.org/Archives/Public/public-gpu/2020Apr/0016.html)). Status in late 2026:
  [Unverified]. So one worker owns the people device: palettes from the sim (SharedArrayBuffer) → `writeBuffer` →
  compute → render into its canvas.

**For us:** a people-on-WebGPU path would sit well with "main thread is for WebGL only": its own worker, its own
device, poses read straight from the sim's shared memory. The compositing problem in 4.4 is what stops it, not
threading.

---

## 6. Timestamps, subgroups, f16; Apple GPU specifics

### 6.1 Timestamp queries

- `timestamp-query`: 98.98% of reports, Safari 94.36%, macOS 96.66%
  ([web3dsurvey](https://web3dsurvey.com/webgpu/features/timestamp-query)). Writes go at pass start and end
  (`timestampWrites`). Inside-pass timestamps are still a proposal
  ([proposals](https://github.com/gpuweb/gpuweb/tree/main/proposals)).
- Chrome rounds them to 100 µs. `chrome://flags/#enable-webgpu-developer-features` turns that off for development
  ([Chrome 121](https://developer.chrome.com/blog/new-in-webgpu-121);
  [developer features](https://developer.chrome.com/docs/web-platform/webgpu/developer-features)) [Vendor]. GPUs "can
  occasionally reset the counter", so negative deltas happen (Chrome 121).
- Firefox 150 loses the device when passes carry `timestampWrites`
  ([benchmark caveats](https://github.com/mvaligursky/webgpu-webgl-benchmarks)) [Bench].
- The benchmark's probe takes min(span, sum of passes), because on tile GPUs passes overlap, so the sum double-counts
  (same source). Worth copying for any timing of ours.

### 6.2 Subgroups

- Chrome since 134; `subgroup_id` and `num_subgroups` in 144; `subgroup_uniformity` in 145; size control in 151-152
  ([134](https://developer.chrome.com/blog/new-in-webgpu-134); [144](https://developer.chrome.com/blog/new-in-webgpu-144);
  [151-152](https://developer.chrome.com/blog/new-in-webgpu-151-152)).
- Support: 69.5% overall; Chrome 84.2%, **Safari 2.74%, iOS 4.68%**, Firefox 0.1%
  ([web3dsurvey](https://web3dsurvey.com/webgpu/features/subgroups)). WebKit took no position on subgroup uniformity,
  and its signal on size control was positive (per the Chromium intent-to-ship thread, quoted in search results)
  [Unverified].

### 6.3 f16

- `shader-f16`: 93.76% overall, Safari 100%, macOS 99.77%
  ([web3dsurvey](https://web3dsurvey.com/webgpu/features/shader-f16)). Apple: "supported on all Apple devices",
  and it helps memory and speed; values max out "just over 65,000"
  ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor]. Half floats suit deltas, normals and
  tangents. Positions far from the character's root must stay f32 or be root-relative (crowds/03 §4.8).

### 6.4 Apple GPUs (TBDR) under WebGPU

- From Apple's WebGPU session ([WWDC25 236](https://developer.apple.com/videos/play/wwdc2025/236/)) [Vendor]:
  - "Most calls are one-to-one mapping with Metal framework calls."
  - Keep to one command buffer per frame; "command buffer boundaries require synchronization between high-speed
    on-chip memory and unified on-device memory."
  - Use few passes; they "still consume substantial memory bandwidth".
  - Bind groups are argument buffers.
  - Render bundles are indirect command buffers.
  - Updating index or indirect buffers forces re-validation.
  - Prefer read-only access to resources.
- **Transient (memoryless) attachments:** `GPUTextureUsage.TRANSIENT_ATTACHMENT` shipped in Chrome 146 and is merged
  in the spec ([146](https://developer.chrome.com/blog/new-in-webgpu-146);
  [proposal](https://github.com/gpuweb/gpuweb/blob/main/proposals/transient-attachments.md)). Dawn creates such textures
  as `MTLStorageModeMemoryless` on Apple GPUs (Apple2 family and up)
  ([TextureMTL.mm](https://github.com/google/dawn/blob/main/src/dawn/native/metal/TextureMTL.mm)) [Vendor]. Since
  149-150 they cannot be resolve targets and must have empty `viewFormats`
  ([149-150](https://developer.chrome.com/blog/new-in-webgpu-149-150)). Use them for MSAA colour and depth that are
  not read after the pass. Safari support: [Unverified].
- **Hidden-surface removal:** opaque first, then alpha-tested (feedback), then translucent. With HSR at its best, a
  depth pre-pass gains nothing ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632), via
  crowds/03 §5.4). Hair cards with `discard` are "feedback" fragments; draw them after opaque bodies.
- **Avoid readbacks:** `mapAsync` only, never awaited in the frame. Chrome's `mapSync` is worker-only and experimental
  (5.2). Our rule 6 already forbids reading back in the frame loop.
- Dawn now requires macOS 13 or later ([153-154](https://developer.chrome.com/blog/new-in-webgpu-153-154)).

### 6.5 Frame rate caps

- Safari caps rendering near 60 fps on ProMotion screens by default. A hidden feature flag ("Prefer Page Rendering
  Updates near 60fps") has to be turned off for 120
  ([MacRumors, 20 Mar 2026](https://www.macrumors.com/how-to/enable-smoother-120hz-browsing-in-safari/);
  [WebKit bug 272226](https://bugs.webkit.org/show_bug.cgi?id=272226)) [Press/Vendor]. The benchmark also found Safari
  capped and uncappable [Bench].

**For us:** f16, timestamps and transient attachments are usable on the M3 under Chrome. Subgroups are Chrome-only.
For timing, use the 100 µs-rounded timestamps only with the developer flag, and trust interleaved frame times as the
water session found.

---

## 7. If WebGPU is not chosen: WebGL2 tricks for many skinned people

### 7.1 Multi-draw and instancing

- `WEBGL_multi_draw`: Chrome 99.95%, Safari 99.99%, Firefox 1.23%; macOS 95.08%
  ([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/WEBGL_multi_draw)). One call issues many ranges, and the
  shader gets `gl_DrawID` to fetch per-draw data. It has instanced forms. three.js BatchedMesh uses it on WebGL
  ([docs](https://threejs.org/docs/pages/BatchedMesh.html)).
- Base vertex and base instance (`WEBGL_draw_instanced_base_vertex_base_instance`) are on 0.18% of reports
  ([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/WEBGL_draw_instanced_base_vertex_base_instance)). So
  multi-draw ranges must index one shared vertex buffer, and per-instance data comes from `gl_DrawID` or
  `gl_InstanceID` plus an offset uniform [Mine].
- Instancing is core in WebGL2 (`drawElementsInstanced`, `vertexAttribDivisor`); `ANGLE_instanced_arrays` is only
  WebGL1's version (crowds/03 §5.1).

### 7.2 Bone palettes in textures, read with `texelFetch`

- three.js WebGLRenderer stores 4 texels per matrix in a square RGBA32F texture per skeleton
  ([Skeleton.js](https://github.com/mrdoob/three.js/blob/dev/src/objects/Skeleton.js)). GPU Gems 3 used 3 texels
  (3×4) ([chapter 2](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html)).
- For a crowd, keep one atlas for everyone with a per-instance row offset [Mine]: 163 bones × 3 texels = 489 texels a
  person; 60 near people = 29,340 texels (a 256 × 128 texture = 32,768). That is 470 KB per frame through
  `texSubImage2D`, one call. Hundreds of far people on a shared baked-clip texture cost nothing per frame (crowds/03
  §4.8-4.10).
- UBOs: 16 KB per block on about 95% of Macs ([web3dsurvey](https://web3dsurvey.com/webgl2/parameters/MAX_UNIFORM_BLOCK_SIZE)).
  At 48 B a bone, 163 bones (7.8 KB) fit, so one person per block. A texture atlas avoids rebinding per person.

### 7.3 Skin once in WebGL2

- **Transform feedback.** ANGLE's Metal backend emulates it by writing storage buffers from the vertex function. With
  `RASTERIZER_DISCARD` on, "only first pass ... will be executed", against a 1×1 dummy attachment. With discard off,
  the vertex shader runs twice
  ([ANGLE commit](https://chromium.googlesource.com/angle/angle/+/1618174f833943eb9c90733990eb4adc7e46dfd4)) [Vendor].
  So: skin with discard on into a buffer, then draw depth, shadows and colour from that buffer as static geometry. A
  recent fix rounds the vertex count down for incomplete primitives to stop out-of-bounds writes (per the search
  summary) [Unverified]. No published measurement of skinning this way on ANGLE Metal.
- **Float render target.** Draw one point per vertex into RGBA32F (`EXT_color_buffer_float`: 99.97%, Safari 100%;
  [web3dsurvey](https://web3dsurvey.com/webgl2/extensions/EXT_color_buffer_float)). Later passes `texelFetch` by
  `gl_VertexID` [Mine; a known GPGPU pattern, crowds/03 §5.1]. Two targets hold position and packed normal/tangent.
- Either way the shadow cascades and depth pass stop re-skinning; that is the 4× in 2.7.

### 7.4 State, compile and stalls

- Sort by program, then material, then mesh. Avoid `getError`, `get*Parameter` and `readPixels` in the frame, since
  they round-trip to the GPU process. Use fences for async readback
  ([MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)).
- `KHR_parallel_shader_compile`: Safari 96.92%, Chrome 77.1%, macOS 93.45%, Firefox 0.93%
  ([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/KHR_parallel_shader_compile)). Poll `COMPLETION_STATUS_KHR`
  so that people's programs (8 levels × materials) compile off the frame. This pairs with `src/render/warm.ts` (our
  first-use trap).

**For us:** the WebGL2 path already has skin-once (transform feedback with discard, or a float target), multi-draw,
atlas palettes and parallel compile. None has been measured for Adam on the M3. The first measurement to make is
transform-feedback skin-once against vertex skinning with depth, two cascades and colour.

---

## 8. What the evidence says for Adam [Mine]

1. Keep the people on WebGL2 for every preset now. Measure skin-once by transform feedback or a float target against
   per-pass vertex skinning, and palettes in one atlas. Use `WEBGL_multi_draw` with `gl_DrawID` for the cheap ones.
2. Do not run people on a second WebGPU device. They are opaque, shadowed, TAA'd geometry inside the city, and the
   only bridge is whole-canvas copies with no shared depth (4.4, 5.1).
3. Revisit WebGPU when three things are true: three.js WebGPURenderer's per-draw CPU is at or below WebGLRenderer's
   on the benchmark (3.1), multi-draw-indirect is standard, and Safari renders at 120 Hz by default. Until then a
   move to WebGPU raises Adam's CPU cost per frame on our own renderer.
4. Whatever path is chosen, the data layout should already fit compute: 8 influences packed as u16 indices and unorm8
   weights, sparse f16 blendshape deltas as per-vertex lists, palettes as 3×4 rows in one buffer. Then a later WebGPU
   kernel reads the same pack that Adam writes.

---

## Gaps

- **No browser benchmark of compute skinning at our fidelity** (163 bones, 8 influences, blendshapes, garments). The
  only compute-skinning numbers are from a native wgpu engine (BSEngine), CPU-side only, with the GPU not named.
- **Benchmark machine is an M1 Pro, not our M3 Pro**, and one person's harness (2,200 runs). Not repeated by us.
  Babylon snapshot rendering and three.js `BundleGroup` were not in its scenes, so render bundle gains rest on one
  PR's self-reported 32%.
- **Cost of `texImage2D` from a WebGPU canvas into WebGL in Chrome**, and of `copyExternalImageToTexture` from a WebGL
  canvas, not published. Which Safari release carries WebKit's 9 Sep 2026 copy fix is unknown.
- **Dawn's indirect-draw validation pass and WebKit's index/indirect re-validation** are not quantified.
- **Transform feedback skinning on ANGLE Metal** has no measurement anywhere. The rasterizer-discard single-pass
  behaviour comes from a 2020 commit and may have changed.
- **Safari's support for transient attachments, immediates and inside-pass timestamps**, and whether Safari rounds
  timestamps, not found.
- **Apple SIMD width of 32 and Apple9 threadgroup limits** not read from Apple's feature tables (the PDF could not be
  parsed here); WebGPU's reported 32 KiB workgroup storage is from web3dsurvey.
- **Whether a `GPUDevice` can be shared between workers in late 2026**: only 2020 statements found.
- **Chrome's per-frame encoder garbage** (the forum's "hundreds of milliseconds" GC pauses) is one developer's profile,
  not reproduced.
- **web3dsurvey's sample** leans to 3D and developer sites; no source for the share of real game players with WebGPU.
- **Firefox details** (WebGPU on Linux and Android in 2026, worker contexts by default) were not confirmed in release
  notes; the gpuweb wiki was the only source.
- Wicked Engine's two skinning posts returned 404; their claims are taken from search summaries.
