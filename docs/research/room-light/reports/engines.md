# Soft bounced light in rooms: what engines, three.js, Rust and browsers offer

Read 27 Dec 2026. Every claim links to the page or line it was read at. **sum** = my arithmetic. **unverified** = not read at the source. three.js links are pinned to a release tag; other code links point at the main branch on that date.

## The short answer

1. **The leading idea is what the big engines ship**: direct light stays live, only the *bounce* is stored, in a 3D grid of probes read per pixel. Godot says so outright: its probes hold indirect light only, never direct ([using_lightmap_gi.rst L642-648](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_lightmap_gi.rst#L642)).
2. **three.js r186, the version installed here (0.186.1), already has the drawing half for WebGL2**: `LightProbeGridWebGL`, a box of probes in one 3D texture that lit materials read by themselves ([class L59-87](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/lighting/LightProbeGridWebGL.js#L59), [shader](https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderChunk/lightprobes_pars_fragment.glsl.js)). Its own baker renders the scene on the main thread; ours could fill the same texture from a worker.
3. **Yes, tracing can be limited to scenes and to lights.** Engines do it with a box (scene) and with a per-light mode plus a bounce strength (light). See the next section.
4. **The tracing is small enough for one worker**, about half a million rays a lamp (**sum** below). No published Rust, wasm and SIMD figure was found, so it has to be benched here.
5. **No browser has hardware ray tracing.** The WebGPU proposals are drafts from October 2026.

## Can it be limited to scenes or to lights?

| Engine | By place | By light |
|---|---|---|
| Unity | Probe volumes placed in the scene; up to 4 layer masks, e.g. Interior and Exterior, so a room never reads outside probes ([leaks page](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes-troubleshoot-light-leaks.html)) | Mode Realtime / Mixed / Baked; Mixed can be live direct with baked bounce ([light modes](https://docs.unity3d.com/6000.0/Documentation/Manual/LightModes-introduction.html)). Indirect Multiplier per light ([Light](https://docs.unity3d.com/6000.0/Documentation/Manual/class-Light.html)); 0 means no bounce, 1 is physically right ([bounceIntensity](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/Light-bounceIntensity.html)) |
| Unreal | Samples cover the Lightmass Importance Volume; outside it the border values are reused ([Volumetric Lightmaps](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)) | `indirect_lighting_intensity` scales a light's bounce; `affect_global_illumination` is an on/off that applies to ray traced GI ([LightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LightComponent)) |
| Godot | A LightmapGI node bakes its siblings and children ([L84-86](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_lightmap_gi.rst#L84)) | Bake mode Disabled / Static / Dynamic per light; Dynamic, the default, bakes the bounce only ([L265-296](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_lightmap_gi.rst#L265)). `light_indirect_energy` per light, multiplied into the bounce ([lm_compute.glsl L759](https://github.com/godotengine/godot/blob/master/modules/lightmapper_rd/lm_compute.glsl#L759)) |
| Blender | A volume probe is a box; the manual says to line the grid up with the room ([Volume probe](https://docs.blender.org/manual/en/latest/render/eevee/light_probes/volume.html)) | Cycles light groups keep each group's light apart, so colour and strength change later without rendering again ([Passes](https://docs.blender.org/manual/en/latest/render/layers/passes.html)); light linking picks which objects a light touches ([Light Linking](https://docs.blender.org/manual/en/latest/render/lights/light_linking.html)) |
| Bakery (Unity add-on) | Volumes: 3D textures of L1 probes | Per light "Direct And Indirect" or "Indirect Only", the latter with the live light kept ([manual](https://geom.io/bakery/wiki/index.php?title=Manual)) |
| PlayCanvas | Per model: Lightmapped on or off | Per light: Bake, Affect Lightmapped, Affect Dynamic ([runtime lightmaps](https://developer.playcanvas.com/user-manual/graphics/lighting/runtime-lightmaps/)) |

**What to copy:** a room box, a per-light "bounces" switch and a per-light bounce strength (1 = real). Cycles' light groups are the precedent for "bounce per light": light adds up, so one stored grid per lamp (or per switch) can be scaled and tinted live. Godot allows the same in a small way: a lamp with baked bounce may flicker or shift colour and still look right ([L289-292](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_lightmap_gi.rst#L289)).

## Engine details worth knowing

**Unity Adaptive Probe Volumes**
- A brick is 4 x 4 x 4 = 64 probes; default spacing 1, 3, 9 or 27 m, small near geometry; each pixel blends the eight nearest probes ([concept](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes-concept.html)).
- L1 is three texture reads, L2 seven ([ProbeVolume.hlsl L404-420](https://github.com/Unity-Technologies/Graphics/blob/master/Packages/com.unity.render-pipelines.core/Runtime/Lighting/ProbeVolume/ProbeVolume.hlsl#L404)).
- L0 is RGBA16F, the rest RGBA8 or BC7 ([ProbeBrickPool.cs L522-529](https://github.com/Unity-Technologies/Graphics/blob/master/Packages/com.unity.render-pipelines.core/Runtime/Lighting/ProbeVolume/ProbeBrickPool.cs#L522)). Uncompressed that is 16 bytes a probe for L1 and 28 for L2 (**sum**: 8 + 2x4; plus 3x4), before validity data.
- Validity: a probe whose rays hit too many back faces is marked bad. Dilation fills it from good neighbours; Virtual Offset moves its capture point out of the wall ([panel reference](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes-lighting-panel-reference.html)).
- Leaks: push the read point along the normal, or make the wall about as thick as the probe spacing ([leaks page](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes-troubleshoot-light-leaks.html)).
- Lighting Scenarios: several bakes of the same probes (lights on, lights off), switched or blended live, a set number of cells a frame; only the indirect part changes ([scenarios](https://docs.unity3d.com/6000.0/Documentation/Manual/urp/probevolumes-bakedifferentlightingsetups.html)).

**Unreal**
- Volumetric Lightmap: 4x4x4 bricks, denser near geometry, read per pixel, with a memory cap that drops the bricks furthest from geometry first ([page](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)).
- Lumen (live): about 8 ms on current consoles at 1080p for GI and reflections at Epic, aimed at 30 fps indoors. Without hardware rays, walls should be at least 10 cm thick, and a whole room as one mesh is not expected to work ([Lumen details](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)). Far over our frame.
- The Path Tracer needs hardware ray tracing, starts again when the scene changes, and is slower indoors than out; it is for stills and for checking against ([Path Tracer](https://dev.epicgames.com/documentation/en-us/unreal-engine/path-tracer-in-unreal-engine)).

**Godot**
- VoxelGI and SDFGI run only in the Forward+ renderer, not the Compatibility one ([VoxelGI L12](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_voxel_gi.rst#L12), [SDFGI L21](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_sdfgi.rst#L21)).
- The web build can show baked lightmaps but not bake them ([L77-81](https://github.com/godotengine/godot-docs/blob/master/tutorials/3d/global_illumination/using_lightmap_gi.rst#L77)).
- Its probe bake is a short, readable model: random directions over the sphere, trace the indirect light, add into nine L2 numbers ([lm_compute.glsl L1092-1126](https://github.com/godotengine/godot/blob/master/modules/lightmapper_rd/lm_compute.glsl#L1092)).

**Blender Eevee**: the same set again: validity from back faces, dilation, normal and view bias, and capture points moved off surfaces ([Volume probe](https://docs.blender.org/manual/en/latest/render/eevee/light_probes/volume.html)). Three separate engines need these, so we will too.

## three.js, Babylon.js, PlayCanvas

| Piece | WebGL2? | Notes |
|---|---|---|
| `LightProbeGridWebGL` (r186) | **Yes** | L2, seven reads from one atlas; reads half a probe spacing off the surface ([shader L22-49](https://github.com/mrdoob/three.js/blob/r186/src/renderers/shaders/ShaderChunk/lightprobes_pars_fragment.glsl.js#L22)). No validity or wall test in that shader |
| `LightProbeGrid` | No | The WebGPURenderer twin ([L272](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/lighting/LightProbeGrid.js#L272)) |
| `LightProbeGridVoxelBaker` (r188) | No | Traces voxels; **no point or spot lights**, and anything thinner than a voxel becomes a wall ([L314-326](https://github.com/mrdoob/three.js/blob/r188/examples/jsm/lighting/LightProbeGridVoxelBaker.js#L314)) |
| `RayTracedRadiosity`, `LightMapper` (r188) | No | Bakes the bounce of point and spot lights into lightmaps; needs a WebGPU backend and second UVs ([source](https://github.com/mrdoob/three.js/blob/r188/examples/jsm/lighting/RayTracedRadiosity.js)) |
| `SSGINode`, VXGI nodes | No | Node files for the WebGPU build ([SSGINode L1](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/tsl/display/SSGINode.js#L1), [vxgi](https://github.com/mrdoob/three.js/tree/r186/examples/jsm/lighting/vxgi)). Screen space also misses a lamp or floor out of view |
| Progressive lightmap | r186 only | The WebGL one is in r186 ([file](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/misc/ProgressiveLightMap.js)) and gone in r188 ([notes](https://github.com/mrdoob/three.js/releases/tag/r188)) |
| `LightProbeGenerator` | Yes | One probe from a cube map, not a grid; deprecated in r188 ([L4](https://github.com/mrdoob/three.js/blob/r188/examples/jsm/lights/LightProbeGenerator.js)) |
| three-mesh-bvh (MIT) | Yes, on the CPU | JavaScript; claims 500 rays a frame at 60 fps on 80,000 polygons ([README L14](https://github.com/gkjohnson/three-mesh-bvh/blob/master/README.md#L14)), i.e. 30,000 rays a second (**sum**): fine for picking, not proof of bake speed |
| three-gpu-pathtracer (MIT) | No longer | Now needs WebGPU ([README L118](https://github.com/gkjohnson/three-gpu-pathtracer/blob/main/README.md#L118)); the WebGL class has been removed ([changelog L103](https://github.com/gkjohnson/three-gpu-pathtracer/blob/main/CHANGELOG.md?plain=1#L103)) |

**Traps in the r186 grid**
- It picks **one grid per object, by the object's centre**, not per pixel ([WebGLRenderer.js L2346-2370](https://github.com/mrdoob/three.js/blob/r186/src/renderers/WebGLRenderer.js#L2346)). A merged chunk or a big instanced batch would get the wrong room or none. Our own lookup by room box is safer.
- Its texture is 32-bit float with linear filtering ([L521-526](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/lighting/LightProbeGridWebGL.js#L521)), which needs `OES_texture_float_linear`, reported by 91.76% of browsers ([Web3D Survey](https://web3dsurvey.com/webgl2)). r188 uses half float ([L534-538](https://github.com/mrdoob/three.js/blob/r188/examples/jsm/lighting/LightProbeGridWebGL.js#L534)), so ours should too.
- Its baker draws a cube map at every probe ([L394-425](https://github.com/mrdoob/three.js/blob/r186/examples/jsm/lighting/LightProbeGridWebGL.js#L394)); 252 probes are 1,512 scene renders a pass (**sum**). The Sponza demo spreads it at 4 probes a frame ([L289](https://github.com/mrdoob/three.js/blob/r186/examples/webgl_lightprobes_sponza.html#L289)). All of that is main thread and GPU time.

**Babylon.js** has bounce from reflective shadow maps for directional and spot lights, and says itself it cannot compete with fuller methods ([rsmgi.md L26, L101](https://github.com/BabylonJS/Documentation/blob/master/content/features/featuresDeepDive/lights/rsmgi.md?plain=1#L26)). No probe grid turned up in a file name search of its core.
**PlayCanvas** bakes lightmaps at run time on the GPU, but the page describes direct light, soft shadow and ambient occlusion, not bounce, and each object needs its own texture, which rules out batching ([page](https://developer.playcanvas.com/user-manual/graphics/lighting/runtime-lightmaps/)). It gives no timings.

## Rust ray casting for the worker

| Crate | Licence | For wasm |
|---|---|---|
| **obvhs** 0.4 | [MIT or Apache-2.0](https://github.com/DGriffin91/obvhs/blob/main/Cargo.toml) | Fast wide tree has SIMD on x86 only; elsewhere a slower path taking over twice as long ([node.rs L84-105](https://github.com/DGriffin91/obvhs/blob/main/src/cwbvh/node.rs#L84)). Its two-way tree uses `glam` ([bvh2/mod.rs](https://github.com/DGriffin91/obvhs/blob/main/src/bvh2/mod.rs#L11)), which does have wasm SIMD ([glam L65-76](https://github.com/bitshifter/glam-rs/blob/main/README.md?plain=1#L65)), so **start with that one**. Threads are optional |
| **parry3d** | [Apache-2.0](https://github.com/dimforge/parry) | Part of the Rapier family, which `wasm/accra-phys` already uses. Has its own BVH ([folder](https://github.com/dimforge/parry/tree/master/src/partitioning/bvh)) |
| **bvh** (svenstaro) | [MIT](https://github.com/svenstaro/bvh/blob/master/Cargo.toml) | SIMD through `wide`, which supports wasm ([wide](https://github.com/Lokathor/wide/blob/main/README.md?plain=1#L12)); slowest in the chart below. Turn `rayon` off |
| **tinybvh** | [MIT](https://github.com/jbikker/tinybvh/blob/main/README.md?plain=1#L262) | C++; builds to wasm, on scalar code ([L228](https://github.com/jbikker/tinybvh/blob/main/README.md?plain=1#L228)). Rust binding is a beta ([crate](https://crates.io/api/v1/crates/tinybvh-rs)) |

- Average time for primary and occlusion rays, 1080p, eight scenes, Ryzen 7950X, native: Embree 36 ms, obvhs 63 to 125, parry 107 to 115, svenstaro 501 ([chart](https://github.com/DGriffin91/tray_racing/blob/main/results/cpu_traversal_bench.PNG), by the author of obvhs).
- `bvh`'s own bench: 0.73 microseconds median a ray through 10,000 triangles, native, Ryzen 9950X3D ([README, Traverse](https://github.com/svenstaro/bvh#traverse)), about 1.4 million rays a second (**sum**).
- Wasm in general: a C++ toy tracer in 2018 did 5 to 6 million rays a second on one thread without SIMD, against 7.0 native ([Aras Pranckevičius](https://aras-p.info/blog/2018/11/16/Pathtracer-17-WebAssembly/)). A tiny scene, so only the wasm-to-native ratio carries over.

**What one room costs (sum, to be benched):** 8 x 6 x 3 m at 1 m spacing is 9 x 7 x 4 = 252 probes. With 256 directions, 4 hits each and one shadow ray a hit: about 516,000 rays a lamp. At 0.7 to 1.4 million rays a second that is 0.4 to 0.7 s in one worker. Lamps in one room can share the paths and add only shadow rays.

**What it weighs (sum):** 252 probes in L1 as three RGBA16F textures: 6 KB a lamp. In Unity's mix: 4 KB. In three's L2 atlas with padding: 21 KB (half float), 42 KB (r186).

## 3D textures in WebGL2

- Filterable without an extension: RGBA8, RGBA16F, R11F_G11F_B10F, RGB9_E5; RGBA32F is not ([ES 3.0 table](https://registry.khronos.org/OpenGL-Refpages/es3.0/html/glTexStorage3D.xhtml)). WebGL2 carries the packed formats ([spec](https://registry.khronos.org/webgl/specs/latest/2.0/)).
- Guaranteed: 256 texels a side for 3D, **16 texture units in the fragment shader**, 32 in all ([ES 3.0.6 spec, state tables 6.x](https://registry.khronos.org/OpenGL/specs/es/3.0/es_spec_3.0.pdf)).
- The two packed formats have no sign, so they suit L0 or per-axis light, not raw L1 numbers.
- **Units are our tight spot**: the project notes say the terrain shader already uses 16 of 16. One atlas holding all rooms is one unit; three L1 textures are three.

## Browser path tracing and hardware rays

- MuTracer (MIT, WebGPU with a WebGL2 fallback): 1080p, 64 samples, 4.6 million triangles in 12.1 s on an M4 Max in Chrome; tree built in 0.28 s with tinybvh in wasm on 4 workers ([README, Performance](https://github.com/pissang/mutracer#performance)). That is a still picture, not a game frame.
- THREE.js-PathTracing-Renderer (WebGL): Cornell box at 30 to 60 fps, even on phones, by its author's account ([README L18](https://github.com/erichlof/THREE.js-PathTracing-Renderer/blob/gh-pages/README.md?plain=1#L18)). One box with simple shapes.
- three.js light probe demo: [webgl_lightprobes](https://threejs.org/examples/webgl_lightprobes.html). It is the nearest thing to our goal; page found, not run.
- WebGPU hardware rays: the request has been open for years and sits in [Milestone 4](https://github.com/gpuweb/gpuweb/issues/535). Issues for [acceleration structures](https://github.com/gpuweb/gpuweb/issues/11053) and [ray queries](https://github.com/gpuweb/gpuweb/issues/11055) opened 13 Oct 2026; the [ray query text](https://github.com/gpuweb/gpuweb/pull/11056) is a draft, not merged. wgpu has it as experimental and native only ([features.rs L790-801](https://github.com/gfx-rs/wgpu/blob/trunk/wgpu-types/src/features.rs#L790)).

## Denoisers

- **oidn-webgpu** 0.7.1 (was oidn-web): MIT code, Apache-2.0 weights, WebGPU ([README](https://github.com/pissang/oidn-webgpu)). Weights 0.64 MB small, 1.8 MB normal, 7.7 MB large ([folder](https://github.com/pissang/oidn-webgpu/tree/main/weights)).
- **Denoiser** (MIT): WebGPU and ONNX; models 0.6 to 15 MB; 512 x 512 in about 14 ms on an M-series laptop ([README](https://github.com/DennisSmolek/Denoiser)).
- **Neither fits a probe grid.** They clean pictures and lightmaps. A probe already averages its 256 rays into a few numbers; more rays, or a light blur between valid neighbours, is simpler.

## What we could reuse

1. The r186 shader chunk's maths and half-spacing normal offset, cut to L1, read from our own room lookup.
2. Godot's probe loop as the model for the Rust one, with its per-light bounce strength.
3. From Unity and Blender: back-face validity, dilation, moving probes out of walls, an inside/outside mask.
4. obvhs's two-way tree or parry, benched on a real bar and a market before choosing.
5. The names artists know: "Bounce: on/off" and "Bounce strength", 1 = real.
6. three's own baker (WebGL2), in the playground only, as the picture to check ours against.

## What speaks against the leading idea

1. **Tracing at run time may not be needed.** Rooms that never change can be traced in the pipeline and shipped at a few KB a lamp. The worker is needed only for rooms and lamps the player or editor changes. The same Rust can do both.
2. **One grid per lamp multiplies.** Ten lamps are ten grids to add up. Group by switch, and add the grids into one texture when a lamp changes, not per pixel.
3. **Open bars and covered markets are not boxes.** Light leaves through open sides and daylight comes in; the box edge needs a fade, and daylight changes by the hour.
4. **Coarse probes blur and leak.** At 1 m they give soft light on the ceiling, not the dark under a table; thin walls leak unless the read stays inside the room.
5. **The brightest patch of ceiling right by the lamp** may be direct light through or off its shade, not bounce. That belongs to the lamp's own light shape; the grid will not make it.
6. **L1 can go negative or look odd** beside a strong one-sided light; Unreal has a smoothing setting for this ([page](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine)).
7. **A cheaper rival:** one bounce worked out from the room's six faces (average colour, light received) needs no rays. My suggestion, not sourced; worth putting beside the traced one in the playground.

## Could not be read

- **Source 2**: Valve's wiki answered with a bot check; nothing is claimed about it.
- **Bakery light groups**: the manual lists "Render Selected Groups", but its text on groups was not read closely.
- **Rust with wasm SIMD and a tree, in rays per second**: no published figure found.
- **Spread of `MAX_3D_TEXTURE_SIZE` on real devices**: the survey page loads its figures by script; only the guaranteed 256 is given.
- **No demo was run and nothing was timed** on this machine; every speed above is its author's.
