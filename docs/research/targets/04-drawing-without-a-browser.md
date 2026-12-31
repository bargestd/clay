# Routes from the browser renderer to native, evidence to 31 Dec 2026

**Short answer**
- **Mac and Windows soon, same picture:** a Chromium shell (A). It does not reach consoles.
- **One renderer for web, desktop and later consoles:** Rust on wgpu, behind a small interface of our own (C shaped like D), so a private console backend can be slotted in.
- **No open WebGPU library publicly supports PS5 or Xbox**, so each console needs a private backend or a partner.
- **Every route to a modern API makes you port the shaders.** three.js's own WebGPU path does too.

"Inference" marks my reasoning. Some pages were read through a summarising fetch tool, so check quotes before publishing them.

## A. Page in a shell

**Shipped games**
- CrossCode's PC build uses [an old NW.js, because newer ones ran its canvas work worse](https://steamcommunity.com/app/368340/discussions/0/1696043806556566481/) (forum thread).
- Vampire Survivors [began on Phaser and moved to Unity in version 1.6](https://en.wikipedia.org/wiki/Vampire_Survivors). The stated reasons were [cross-platform support and speed](https://www.gamingonlinux.com/2023/07/vampire-survivors-switching-to-new-game-engine-on-august-17/).
- Both are 2D. A large streamed 3D city shipped this way: unverified.

**Limits**
- Steam overlay on Windows needs [`--in-process-gpu` and `--disable-direct-composition`](https://jake.software/enabling-the-steam-overlay-in-an-electron-app).
- On desktop Linux it [failed in every Electron 45 setup tested, but works in gamescope](https://github.com/ValveSoftware/steam-for-linux/issues/14079) (22 Dec 2026).
- The macOS overlay bug was [closed as not planned](https://github.com/electron/electron/issues/42656).
- Tauri on Mac uses WKWebView, which [paces near 60 fps on 120 Hz screens](https://github.com/wailsapp/wails/issues/6056). The workaround is a [private setting; its author says macOS 26 removed the cap](https://crates.io/crates/tauri-plugin-macos-fps), while the first report still sees it on macOS 27. This is a direct risk to 120 fps, so prefer Chromium.
- Size: one vendor measured Electron at [445 MB installed](https://github.com/meshy-dev/ThreeRT).
- Xbox's WebView2 [still has no WebGPU](https://github.com/MicrosoftEdge/WebView2Feedback/issues/4150) (last comment 22 Dec 2026).
- Frame-time overhead against a browser, CEF specifics and controller faults: unverified.

## B. Keep the JavaScript, replace the browser

**Projects**
- **Babylon Native:** [public preview, source only; no audio, particles or KTX/DDS loaders](https://github.com/BabylonJS/BabylonNative). It has UWP builds and an [experimental Dawn backend on Windows](https://github.com/BabylonJS/BabylonNative/blob/master/BUILDING.md).
- **Deno:** [desktop windows with WebGPU from v2.9, behind an unstable flag](https://docs.deno.com/runtime/desktop/webgpu/).
- **node-webgpu:** [Dawn as a Node plugin](https://github.com/dawn-gpu/node-webgpu).
- **ThreeRT:** the closest match. It runs [three.js r188's WebGPURenderer and TSL unchanged on JavaScriptCore and wgpu, 9.9 MB installed](https://github.com/meshy-dev/ThreeRT). It is a research project. Its console tier (PS3, Vita, 3DS) replaces the renderer and drops ShaderMaterial, TSL and shadows.
- **ANGLE:** could carry today's WebGL2 code. It offers [ES 3.0 on D3D11, Metal and Vulkan](https://github.com/google/angle). It lists no D3D12 and no consoles.

**State of three.js WebGPURenderer**
- The manual calls it [still experimental](https://threejs.org/manual/pages/webgpurenderer). ShaderMaterial, RawShaderMaterial, `onBeforeCompile` and EffectComposer are unsupported and must be ported to node materials and TSL. It can fall back to WebGL2.
- The manual says WebGLRenderer is maintained, but no larger features are planned.
- Speed is mixed:
  - 20,000 separate cubes: [about 60 fps on WebGL, about 15 on WebGPU](https://github.com/mrdoob/three.js/issues/30560) (M1 Pro, 2025). The issue is still open.
  - 10,000 separate objects: [12.1 ms on WebGL2, 58.5 ms on WebGPU](https://driftengine.dev/blog/webgpu-engines-measured). One million instances: about 1 ms on both. (A rival engine's test, r187, Dec 2026.)
  - three.js's own comparison scene: [435 fps WebGPU, 316 classic WebGL, 173 WebGPU's WebGL2 fallback](https://browsergaming.com/guides/webgpu-vs-webgl-performance/) (M4 Air).
- Inference: an instanced city suits it better than one of many separate objects. The WebGL2 fallback could cost speed on browsers without WebGPU.

**JavaScript without a JIT**
- V8 says consoles [forbid writable executable memory](https://v8.dev/blog/jitless). Without a JIT it was about 40% slower on Speedometer 2.0 and 80% on Web Tooling, with WebAssembly unsupported (2019).
- V8 has since gained [a wasm interpreter, DrumBrake](https://github.com/v8/v8/blob/main/docs/wasm/architecture.md).
- Engines that run with no JIT: QuickJS, Hermes, V8 `--jitless`, and [JavaScriptCore with its JIT off](https://gist.github.com/Huxpro/f16b0a51e06e463a7d31d452b3da90e8).
- Against one baseline, lower being faster: [V8 jitless 0.54, QuickJS-ng 0.93, Hermes 1.12](https://github.com/swc-project/sje/pull/99) (Dec 2026).
- An old table gives [QuickJS 942, Hermes 968, V8 jitless 1,916](https://github.com/quickjs-zh/QuickJS/blob/master/bench.md). A search summary put V8 with its JIT at about 33,640; I did not open that source.
- CrossCode's publisher had to [turn the JavaScript into C++ ahead of time, and threw away about a year's work on a first attempt](https://www.radicalfishgames.com/?p=6946). It reportedly [reached 60 fps on Switch](https://www.siliconera.com/crosscode-interview-radical-fish-games-on-console-ports-and-whats-next/) (search excerpt; the page refused my fetch).

## C. One Rust renderer on wgpu

**Maturity**
- Version 31.0.1 came out on [4 Dec 2026](https://github.com/gfx-rs/wgpu/blob/trunk/CHANGELOG.md). Majors landed in Dec 2025, then March, July and December 2026, so expect upgrade work.
- [Vulkan, Metal, DX12 and browser WebGPU are first class; WebGL2 is best effort](https://github.com/gfx-rs/wgpu).

**Features**
- Mesh shaders: the changelog says [v30 added full support, including WGSL, and completed DX12](https://github.com/gfx-rs/wgpu/blob/trunk/CHANGELOG.md). The [feature docs](https://docs.rs/wgpu/latest/wgpu/struct.FeaturesWGPU.html) still say naga supports them only on Vulkan. Test before relying on them.
- Ray tracing pipelines are [experimental in v31](https://github.com/gfx-rs/wgpu/blob/trunk/CHANGELOG.md).
- Bindless arrays exist, and v30 added storage-buffer arrays on Metal (same changelog). Ray queries and counted multi-draw are [native only](https://docs.rs/wgpu/latest/wgpu/struct.FeaturesWGPU.html).
- Gains from recording commands on several threads: unverified.

**WebGL2 backend**
- The guaranteed limits are [no compute, no storage buffers, 16 textures per stage, 11 uniform buffers of 16 KiB, 4 colour targets](https://docs.rs/wgpu/latest/wgpu/struct.Limits.html#method.downlevel_webgl2_defaults). An adapter may offer more.
- Inference: a renderer that must also run there is designed to roughly today's WebGL2 feature set, with extras on top.

**Speed**
- A map renderer's native backends [beat its wgpu backend by 34–44%](https://github.com/sargunv/orbis/issues/195). The author blames mostly how wgpu was used, and advises staying on wgpu.
- Dawn beat wgpu-native by [about 1.5× on Vulkan and up to 3.3× on D3D12](https://github.com/unoplatform/uno/issues/26564) in draw-heavy UI scenes on an old Intel laptop. Measure D3D12 early.
- A maintainer expected [5–10% overhead in a real app](https://github.com/gfx-rs/wgpu/discussions/2080) (2021).

**Bevy**
- Its web WebGPU support is [still called experimental, and one build cannot serve both WebGPU and WebGL2](https://github.com/bevyengine/bevy/blob/main/examples/README.md).
- Its README lists a small example at 6.1 MB after wasm-opt. A small page measured [4.3 MB with Brotli, against 164 KB for three.js](https://driftengine.dev/blog/webgpu-engines-measured). A wgpu-only renderer should be smaller; by how much is unverified.
- In that test Bevy beat three.js on 10,000 separate objects but was far slower on instances (100,000: 24 ms against 0.35 ms, both on WebGPU).
- Tiny Glade reportedly [used only Bevy's ECS, with its own Vulkan renderer](https://redlib.ssps.io/r/rust/comments/1jjvxzw/tiny_glade_made_with_rust_and_bevy_is_a_bafta) (forum comments).

## D. Own thin graphics layer

- Unreal calls its RHI [a thin layer above the platform's graphics API](https://dev.epicgames.com/documentation/en-us/unreal-engine/graphics-programming-overview-for-unreal-engine).
- SDL3's GPU API is a ready-made one: [D3D12 on Windows, Xbox One and Series X|S through the GDK; Vulkan on Switch; Metal; and WebGPU](https://wiki.libsdl.org/SDL3/CategoryGPU). It allows recording on several threads. Mesh shaders and ray tracing are not planned soon. PS5 is not named, though its header has [a shader format for "NDA'd platforms"](https://github.com/libsdl-org/SDL/blob/main/include/SDL3/SDL_gpu.h).
- **bgpu** is the hybrid of C and D: [a wgpu-shaped API with private PlayStation, Xbox and Switch backends "in development"](https://github.com/Bloom-Engine/bgpu). It is alpha with 6 stars: a pattern to copy, not a dependency.
- Inference: this gives the most control and the most work. WebGL2 becomes one more backend to write.

## E. Shaders

| Tool | Takes our GLSL ES 300? | Gives |
|---|---|---|
| naga | No: [Vulkan GLSL 440+ only](https://wgpu.rs/doc/naga/front/glsl/index.html); [`sampler2D` uniforms unsupported, issue open](https://github.com/gfx-rs/wgpu/issues/4342) | WGSL, MSL, HLSL, SPIR-V, GLSL |
| glslang + SPIRV-Cross | After edits: [ES needs 310+ for SPIR-V](https://github.com/google/shaderc/issues/1125) | [GLSL, MSL, HLSL](https://github.com/KhronosGroup/SPIRV-Cross) |
| ANGLE translator | [Yes, it is what browsers use](https://github.com/google/angle) | HLSL, GLSL, ESSL |
| Slang | Partly: [most GLSL intrinsics through a compatibility module](https://github.com/shader-slang/slang) | SPIR-V, HLSL; Metal and WGSL "experimental" |
| DXC | No, HLSL input | DXIL, SPIR-V (unverified here) |

- Proof that existing WebGL shaders can be converted: Babylon Native [turns them into HLSL and MSL at run time through glslang and SPIRV-Cross](https://github.com/BabylonJS/BabylonNative/blob/master/Documentation/ShaderTranspilation.md). Babylon.js [converts GLSL to WGSL in the browser](https://doc.babylonjs.com/setup/support/webGPU/webGPUWGSL), at a cost in start-up time and download.
- **Slang in production:** [Valve shipped its SPIR-V in Counter-Strike 2 and Dota 2](https://www.khronos.org/news/press/khronos-group-launches-slang-initiative-hosting-open-source-compiler-contributed-by-nvidia). That proves its HLSL-to-SPIR-V path, not WGSL.
- **Consoles:** Unity says consoles [use their own compilers](https://docs.unity3d.com/6000.7/Documentation/Manual/shader-compilation.html), and older manuals name [PSSL on PS4 and Microsoft's HLSL compiler on Xbox One](https://docs.unity3d.com/2019.2/Documentation/Manual/SL-ShadingLanguage.html). Inference: the source must be able to come out as HLSL-like text. naga, Slang and SPIRV-Cross can all do that.
- **Recommendation (inference):** WGSL as the source. The water already uses it, browsers take it directly, and naga writes the rest, including GLSL for WebGL2. Convert GLSL offline once, with three.js's chunks expanded, then clean up by hand. wgpu's [passthrough shaders](https://docs.rs/wgpu/latest/wgpu/struct.FeaturesWGPU.html) allow hand-written platform versions where needed.

## F. wgpu or Dawn on consoles

- Dawn's support page: [Xbox "Not supported, contributions welcome"; UWP best effort](https://github.com/google/dawn/blob/main/docs/support.md). PlayStation is not mentioned.
- wgpu's [platform table](https://github.com/gfx-rs/wgpu) lists no consoles. Maintainers lack the capacity to merge more backends but [call out-of-tree ones an intended use](https://github.com/gfx-rs/wgpu/discussions/5008).
- Bevy's founder said in 2021 that console backends [must be access-restricted under developer contracts](https://news.ycombinator.com/item?id=28231524).
- Running examples are homebrew only: [Dawn over Mesa's Vulkan driver on PS5](https://github.com/griches/PS5_Dusklight). This is not a licensed route.
- Licensed game shipped on a console with either library: none found.

## Running the Rust without a browser

- **Compile the same crates natively.** This is the clear choice (inference): no sandbox, full SIMD and threads. Keep the JS bindings in a thin outer layer.
- wasm costs speed: SPEC ran [1.5× slower in Firefox and 1.9× in Chrome than native](https://www.usenix.org/system/files/atc19-jangda.pdf) (2019). A crypto suite ran [2.3× slower at the median, with wasm2c level with the fastest runtime](https://00f.net/2023/01/04/webassembly-benchmark-2023/) (2023).
- wasm2c suits third-party modules with no source. Wasmtime's no-JIT interpreter is [slower than native by design](https://docs.wasmtime.dev/examples-pulley.html), [about 10× by one report](https://wasmcloud.com/community/2026-05-13-community-meeting/).
- Rust's public target list has [Vita, PS3 and UWP, but no PS4, PS5 or Xbox GDK entry](https://github.com/rust-lang/rust/blob/main/src/doc/rustc/src/platform-support.md). Ask Sony and Microsoft early.

## Comparison (ratings are my judgement)

| Route | Effort | Picture kept the same | Speed | Reaches consoles | Risk |
|---|---|---|---|---|---|
| A. Chromium shell | Low | Yes, same code | About the browser's | No | Low on Windows; Mac and Linux overlay |
| B1. JS + ANGLE | Medium | Very close | WebGL-bound; no D3D12 | No | Medium: browser features to rebuild |
| B2. JS + WebGPURenderer | High: all shaders to TSL | After a full port | Good instanced, poor with many objects | Unlikely: no JIT, no backend | High |
| C. Rust + wgpu | Very high | Yes, one renderer; WebGL2 sets the floor | Good; D3D12 to be proved | With a private backend | Medium-high |
| D. Own layer | Highest | Yes, if shaders have one source | Best possible | Yes, the usual way | High for a small team |

**Suggested order**
1. Ship A for desktop.
2. Move shaders to one WGSL source and separate the crates from their JS bindings. Both are useful whichever route wins.
3. Build one heavy city view in wgpu. Compare picture and frame time on Metal, D3D12, browser WebGPU and WebGL2 before committing.
4. Keep wgpu behind our own interface, and talk to console vendors before step 3 ends.

## Not established

- Whether 120 fps holds in Electron, or in any route, for a scene like this one. No comparable public test found.
- What Sony or Microsoft accept for Rust, WGSL-derived shaders or embedded JS engines; the rules are under NDA.
- Any licensed console release using wgpu or Dawn, or the real state of bgpu's private backends.
- Multithreaded recording gains in wgpu, and whether browser workers can share one GPU device.
- The size of a wgpu-only wasm renderer.
- An automatic path from `onBeforeCompile` GLSL to TSL or WGSL; none found.
- Controller problems specific to shells.
