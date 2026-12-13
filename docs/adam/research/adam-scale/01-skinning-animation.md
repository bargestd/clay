# Adam at scale 01: skinning and animation, how AAA engines do it for many people

Web research, 13 Dec 2026. No code was changed. The question: Adam (formerly Adam) poses **and** skins
every person on the CPU in its own wasm worker and uploads the whole skinned mesh each pose; 19 people make the M3 Pro
struggle. We want 60 and more near-ish people and hundreds far, at 120 fps. What do shipped engines do for skinning,
correctives, morphs, animation update rate, compression and IK when the count goes up, and what does each mean for a
WebGL2 / WebGPU game with Rust in workers on Apple Silicon?

Companion: `docs/adam/research/crowds/03-engine-gpu-web.md` (7 Dec) already covers Mass, Skin Cache, Nanite
skeletal, VAT, browser limits and pop-free LOD switches. This file goes deeper on the skinning and animation maths and
the numbers, and points there instead of repeating it. Rule that applies to every "for us" line: the skinning maths,
correctives, morphs, rig, clips and levels are **Adam's**; any change to them is made in Adam and taken from there,
never re-done in the game (CLAUDE.md, "Adam is the single source of truth for people").

How to read the marks:

- **[Docs]** official engine or API documentation. **[Talk]** a talk, paper or slides by the studio or authors.
- **[Blog]** an engine programmer's own write-up. **[Forum]** an engine forum post (staff are named as such).
- **[Summary]** seen only in a search-engine summary of the page; the page itself was not opened or did not load.
- **[Mine]** my own arithmetic or inference, not a source.

---

## 0. The short version

1. **Nobody skins on the CPU at scale.** Unreal, Unity (Entities), id Tech, Frostbite and Godot-class engines skin on the
   GPU; the CPU only produces the bone palette. Unreal's default path is vertex-shader skinning with **4 or 8 fixed
   influences**, the optional path is a compute "Skin Cache" that skins **once per frame** and lets depth, base, shadow
   and velocity passes read the result ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine),
   [Forum, Epic staff](https://forums.unrealengine.com/t/what-is-the-purpose-of-the-gpu-skin-cache/370993)).
2. **For us the upload shrinks by the vertex count.** A 163-bone palette as 3×4 floats is 7,824 bytes a person; a skinned
   mesh is about 24 bytes a vertex. At 10,000 vertices that is 240 KB against 7.8 KB, about 30 times less a person
   **[Mine]**. 60 people's palettes are 469 KB a pose.
3. **Skin once, reuse in every pass, works even in WebGL2**: Unity's WebGL build has a transform-feedback skinning path
   for exactly this ([Docs](https://docs.unity.cn/cn/tuanjiemanual/1.3/Manual/GpuSkinning.html)); on Apple, ANGLE's
   Metal backend emulates transform feedback by writing storage buffers, in **one** pass when rasterisation is off
   ([ANGLE commit](https://git.kmx.io/kc3-lang/angle/_commit/6136cbcbd6e5b87713f950900d128e460753b520), [Summary]).
4. **Correctives and morphs are LOD0-only, sparse, and only the active ones run.** MetaHuman: body correctives on LOD0 by
   default (LOD0-1 in the spec), face blendshapes (669) on LOD0 only, facial animation to LOD 2; Epic says neck correctives
   make "minimal" visual difference for "a significant hit" ([Docs](https://dev.epicgames.com/documentation/en-us/metahuman/the-metahuman-component-for-unreal-engine),
   [LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)).
   Unity issues one compute dispatch per mesh per **active** blendshape, about **0.008 ms each** on an RTX 4090, 40 bytes
   per moved vertex ([Docs](https://docs.unity3d.com/ScriptReference/MeshDeformation.GPU.html) [Summary],
   [measurements](https://gist.github.com/d4rkc0d3r/f77c1e96d4aeefd0d1eaf13fb096a2de)).
5. **Animation is budgeted, not per person.** Unreal's Budget Allocator holds animation to **1.0 ms** by default, ticks
   lesser meshes every N frames (max rate 10), interpolates up to 16 of them, and ticks at most 4 off-screen
   ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine)).
   Epic recommends **15 Hz or lower** for most characters at distance ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-optimization-in-unreal-engine)).
6. **The far crowd is a different, much cheaper character.** Assassin's Creed Unity: within 12 m up to 300 bones,
   20,000 polygons, 0.5 to 5 ms of CPU each, at most 40 of them; 12 to 40 m under 150 µs; beyond 40 m **11 bones**,
   about 2,000 polygons, **under 25 µs** each ([Game Watch on GDC 2015](https://game.watch.impress.co.jp/docs/news/20150307_691715.html)).
7. **Far people sample baked animation on the GPU.** NVIDIA's crowd sample put every bone matrix of every frame in one
   texture and drew 9,547 characters at 34 fps in 160 instanced draws in 2008
   ([GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering));
   Epic's 5.8 recommendation for crowds is instanced skinned meshes fed by GPU-formatted animation, and it calls pose
   sharing between skeletal meshes "much slower" ([Forum, Epic staff](https://forums.unrealengine.com/t/animbank-and-instanced-skinned-mesh-component/2734825)).
8. **Animation data: ACL.** 21:1 on CMU, 26:1 on Paragon, 35.6:1 on Fortnite against UE4's 17.5:1, decompressing 1.2 to
   2.3 times faster; a 71-bone pose decompresses in **2.0 µs** cold on an iPad Pro (A10X); the default codec in Unreal
   since 5.3; builds for WebAssembly with SIMD, and `acl-js` already wraps it
   ([ACL](https://github.com/nfrechette/acl), [Fortnite](https://nfrechette.github.io/2019/01/25/compressing_fortnite_animations),
   [acl-js](https://github.com/nfrechette/acl-js)).
9. **IK at scale is analytic two-bone, near only.** Unreal gates every skeletal-control node by a per-node LOD
   threshold; FABRIK is about 10 times faster than CCD but still iterative (15 iterations average on a 10-joint chain)
   ([Docs](https://dev.epicgames.com/documentation/unreal-engine/animation-blueprint-skeletal-controls-in-unreal-engine) [Summary],
   [FABRIK paper](https://perso.liris.cnrs.fr/alexandre.meyer/teaching/master_charanim/M2_3_video_IK_Procedurale/FABRIK.pdf)).

---

## 1. GPU skinning

### 1.1 Where the bone palette lives

What it is: the per-frame array of bone matrices (or dual quaternions) the vertex or compute shader reads.

| Store | Limit | Who | Numbers |
|---|---|---|---|
| Uniform block (WebGL2) | 16,384 bytes on most Macs; Safari reports exactly 16,384 ([web3dsurvey](https://web3dsurvey.com/webgl2/parameters/MAX_UNIFORM_BLOCK_SIZE)) | Unreal caps bones per section at **75** on mobile ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)), the uniform-sized path | 163 bones × 48 B (3×4) = 7,824 B fits; as 4×4 = 10,432 B fits **[Mine]** |
| Float texture (WebGL2) | `MAX_TEXTURE_SIZE` ≥ 16,384 on most Macs (see crowds/03 §4.6) | three.js: one RGBA32F texture per skeleton, **4 texels per bone**, read with `texelFetch` ([skinning_pars_vertex](https://github.com/mrdoob/three.js/blob/dev/src/renderers/shaders/ShaderChunk/skinning_pars_vertex.glsl.js)); GPU Gems 3: **3 texels per bone**, translation in `w` ([GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering)) | All people's palettes in one texture with a per-instance offset: 60 × 163 × 3 texels = 29,340 texels = 470 KB RGBA32F **[Mine]** |
| Storage buffer (WebGPU) | 128 MiB per binding by default; uniform bindings 64 KiB ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits)) | Unity Entities Graphics, Unreal Skin Cache, Vulkan tutorial | Read-only in vertex stage; read-write in compute |

- Unreal keeps **8-bit bone indices** (up to 256 bones per section) and a **16-bit** option above that; the default cap
  is 65,536 bones per section, 75 on mobile ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
- **For us:** 163 bones fit one UBO per person for vertex-shader skinning in WebGL2, and one shared float texture (or
  WebGPU storage buffer) for instanced draws. The palette is produced by Adam's Rust pose code in the worker and copied
  once into the texture: one `texSubImage2D` a frame for everyone, not a mesh upload per person.

### 1.2 Vertex-shader skinning vs skin once (compute, skin cache, transform feedback)

What it is: vertex-shader skinning re-skins the mesh in every pass that draws it (depth pre-pass, each shadow cascade,
main, velocity). "Skin once" runs a separate pass that writes skinned vertices to a buffer; every later pass draws that
buffer as a static mesh.

- **Unreal** ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)):
  three paths. `GPUSkinVertexFactory` skins in the vertex shader with 4 or 8 fixed influences ("suitable for low-end
  hardware"). The **Skin Cache** skins in a compute shader and caches results in vertex buffers read by a pass-through
  vertex factory; capped per world by `r.SkinCache.SceneMemoryLimitInMB`, default **128 MB**
  ([cvar wiki](https://indxzero.github.io/ue544cvarwiki/articles/r.skincache.scenememorylimitinmb)); a mesh that does not
  fit falls back to vertex-shader skinning; required for hardware ray tracing and strand hair. **Deformer Graph**
  (beta) replaces both with user-built compute. An Epic answer: with the cache, "the vertices don't need to be
  transformed over and over in the same frame", the "biggest gains are when combined with Morph Targets on compute",
  and memory cost is why it was not used in their own games at the time
  ([Forum, Epic staff](https://forums.unrealengine.com/t/what-is-the-purpose-of-the-gpu-skin-cache/370993)).
- **id Tech (Doom Eternal), Frostbite, Unity Entities Graphics**: skin in compute before drawing; sources and detail in
  crowds/03 §3 and §4.1. Unity Entities Graphics: compute deformation is the default; its vertex-shader skinning is
  discouraged, and "only supports dense 4 bones per vertex and is not compatible with blend shapes or motion vectors"
  ([Docs](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.0/manual/mesh_deformations.html)); its
  compute path takes **up to 255 sparse influences** and sparse blendshapes
  ([Docs, Hybrid Renderer 0.11](https://docs.unity3d.com/Packages/com.unity.rendering.hybrid@0.11/manual/mesh_deformations.html)).
- **Vulkan's official tutorial** calls it "skin once, and everyone gets the same, correct, animated mesh": the compute
  output is also the ray-tracing BLAS input; physics uses bone proxies on the CPU and never reads the mesh back
  ([Docs](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Skeletal_Compute_Skinning/04_shared_vertex_buffer.html)).
- **Wicked Engine** (Turánszki): moved from stream-out to compute skinning; writing last frame's positions in the same
  pass makes the velocity buffer trivial; loading the bone array into groupshared memory once per group, 256 bones is
  about 12 KB ([2017](https://wickedengine.net/2017/09/skinning-in-compute-shader),
  [2018](https://wickedengine.net/2018/02/thoughts-on-skinning-and-lds), [Summary]: both pages 404 when fetched).
- **When vertex-shader skinning wins**: a single pass, where writing a buffer nothing else reads is pure cost. A Unity
  forum answer found pre-computing skin matrices in compute and finishing in the vertex shader fastest whatever the
  shadow-map count ([Forum](https://discussions.unity.com/t/compute-shader-vs-normal-shader-vertex-position-which-is-better-for-vertex-animation/885953) [Summary]).
- **WebGL2 has no compute, but has transform feedback.** Unity's Tuanjie (Unity China) WebGL docs list four modes:
  CPU skinning (the WebGL default, re-uploaded every frame), compute (not available on WebGL), **Transform Feedback**
  (WebGL 2 required: a vertex shader writes skinned local-space vertices to a `GL_TRANSFORM_FEEDBACK_BUFFER` that later
  draws read) and vertex-shader skinning. The TF path is capped at **64 bones** per animation (falls back to CPU above)
  and can be a **slowdown with many characters of few vertices** ([Docs](https://docs.unity.cn/cn/tuanjiemanual/1.3/Manual/GpuSkinning.html)).
- **ANGLE on Metal** (what Chrome and Safari run WebGL2 on, on a Mac) emulates transform feedback by writing storage
  buffers. With rasterisation on, it runs the vertex shader **twice** (once to write, once to draw); with
  `RASTERIZER_DISCARD` only the first pass runs, against an empty 1×1 attachment
  ([commit](https://git.kmx.io/kc3-lang/angle/_commit/6136cbcbd6e5b87713f950900d128e460753b520) [Summary]).
- **For us:** WebGL2 baseline: a skin pass per near person (or per batch of people) with `RASTERIZER_DISCARD` into one
  shared buffer, then depth, shadows and main draw from it; vertex-shader skinning for mid people that appear in one or
  two passes; WebGPU (High/Ultra, feature-detected) does the same pass in compute with the palette in a storage buffer.
  Measure the ANGLE path before trusting it: the 64-bone cap Unity hit and the "many small characters" slowdown are
  warnings, and the cost is per draw, so batch many people per transform-feedback draw.

Arithmetic for the choice **[Mine]**: a near person seen in a depth pre-pass, two shadow cascades and the main pass is
skinned 4 times a frame in the vertex shader. Skin-once reads per vertex about 12 B position + 8 B packed
normal/tangent + 16 B influences and writes about 20 B; 60 people at 15,000 vertices are about 50 MB a frame, 6 GB/s at
120 fps, 4% of the M3 Pro's **150 GB/s** ([AnandTech](https://www.anandtech.com/show/21116/apple-announces-m3-soc-family-m3-m3-pro-and-m3-max-make-their-marks)).
On a tile-based GPU every pass also re-bins its geometry (crowds/03 §4.1), which is another reason to keep skinned
vertex work out of the shadow passes.

### 1.3 Linear blend, dual quaternion, centres of rotation

What it is: linear blend skinning (LBS) averages matrices, which collapses volume at twisting and bending joints ("candy
wrapper"); dual-quaternion skinning (DQS) blends rigid transforms and keeps volume but bulges and can flip; optimised
centres of rotation (CoR) blend rotations about a per-vertex centre baked offline.

- **DQS** (Kavan et al.): "slightly slower than
  linear blend skinning (in our implementation: 7 more vertex shader instructions)"; scale and shear "via two-phase
  skinning - extra 29 vertex shader instructions"; its own limit is "flipping artifacts (skin always goes the shorter way
  round)" ([authors' page](https://users.cs.utah.edu/~ladislav/dq/)). 8 floats a bone instead of 12 (crowds/03 §4.7).
  The 2008 paper: "relatively minor impact on run-time performance"
  ([paper page](https://users.cs.utah.edu/~ladislav/kavan08geometric/kavan08geometric.html)).
- **CoR** (Le and Hodgins, Disney Research, SIGGRAPH 2016): per-vertex centre of rotation precomputed from rest pose and
  weights; reduces LBS collapse and DQS bulging, keeps "real-time performance and backwards compatibility"
  ([paper](https://la.disneyresearch.com/wp-content/uploads/Real-time-Skeletal-Skinning-with-Optimized-Centers-of-Rotation-Paper.pdf),
  [Summary]: PDF too large to open; its timing table was not read). Costs one extra float3 per vertex **[Mine]**.
- **What AAA engines ship** (my reading of the two docs here): LBS plus correctives. Unreal's documented paths are linear with 4/8/12 influences
  ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine));
  MetaHuman's body uses skin influences plus correctives on LOD0-1 ([LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)).
  Unity Entities Graphics documents only linear blending ([Docs](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.0/manual/mesh_deformations.html)).
- **For us:** Adam's correctives are, by design, the difference between LBS and DQS at key joint angles. DQS in the
  shader costs about 7 instructions a vertex and could stand in for those correctives at middle levels where the
  corrective data is dropped anyway; whether that is acceptable is Adam's decision, made and checked in Adam's own
  playground, not a game-side substitute.

### 1.4 How many influences: 4, 8, 12

- **Unreal**: fixed mode uses **4 or 8** per vertex depending on platform; "unused slots get zero weights but still take
  part in the calculation". Unlimited mode stores an offset and count per vertex into a separate buffer, practical cap
  **12**; Epic recommends an Unlimited Bone Influences Threshold of **8**, so 0 to 8 use the fixed path and 9 to 12 the
  unlimited one; per-LOD maximum influences can be set ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
- **MetaHuman by LOD** ([LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)):
  head 12, 12, 12, 8, 8, 8, 4, 4 influences for LOD0 to LOD7; body 8, 8, 8, 4 for LOD0 to LOD3.
- **Unity**: `QualitySettings.skinWeights` is One, Two, Four or Unlimited (later Auto); above four bones GPU skinning
  needs compute, otherwise vertices go to the CPU; "higher bone counts may cost performance, especially above four"
  ([2019.3](https://docs.unity3d.com/2019.3/Documentation/ScriptReference/QualitySettings-skinWeights.html),
  [2021.1](https://docs.unity3d.com/2021.1/Documentation/ScriptReference/QualitySettings-skinWeights.html)).
- **three.js**: the stock chunk reads one `vec4` of indices and one of weights, so 4 influences
  ([skinning_vertex](https://github.com/mrdoob/three.js/blob/dev/src/renderers/shaders/ShaderChunk/skinning_vertex.glsl.js)).
- **Cost**: no engine publishes a per-influence number. In a vertex shader each influence is a palette fetch (3 texels
  for 3×4) and 12 multiply-adds on position, plus the normal and tangent **[Mine]**, so 8 influences is roughly twice the
  fetches of 4. Sorting weights descending and skipping zero weights (GPU Gems 3's shader branches on the weight and
  fetches only bones with a non-zero one) recovers most of it where many vertices use fewer than 8.
- **For us:** follow MetaHuman's ladder: 8 near, 4 from the level where a person is under about 100 px tall, 2 or 1 at
  the far levels. The reduction (renormalising the dropped weights) is done per level in Adam's pack tools, so each level
  carries only the influences it uses.

### 1.5 Packing indices and weights

- **glTF**: `JOINTS_n` is `VEC4` of unsigned byte or unsigned short; `WEIGHTS_n` is `VEC4` of float, unsigned byte
  normalised or unsigned short normalised; more than 4 influences use `JOINTS_1`/`WEIGHTS_1`
  ([spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#skinned-mesh-attributes)).
- **Unreal**: 8-bit bone index by default, 16-bit as a project option; `bUseHighPrecisionSkinWeights` "uses 16-bit
  precision for rendering skin weights, instead of 8-bit" ([Python API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkeletalMeshBuildSettings));
  runtime skin-weight profiles pack bone id and weight into one word ([API](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FRuntimeSkinWeightProfileData)).
- **For us [Mine]**: 163 bones fit u8 indices. 8 influences as u8 indices + unorm8 weights = **16 B a vertex**; as
  u16 + unorm16 = 32 B. Unorm8 steps weights by 1/255 (0.4%); Unreal offers 16-bit because 8-bit can show at the
  finest level, so: unorm16 weights at the nearest levels, unorm8 from the middle ones. Both are plain WebGL2 vertex
  formats (`UNSIGNED_BYTE`/`UNSIGNED_SHORT` with `normalized`), no shader decode needed.

### 1.6 Previous-frame skinning for motion vectors

Temporal anti-aliasing and motion blur need last frame's skinned position. Vertex-shader skinning keeps last frame's
palette and skins twice; compute skinning writes both positions in one pass (Wicked Engine, 1.2). Unity's
vertex-shader path has no motion vectors at all ([Docs](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.0/manual/mesh_deformations.html)).
**For us:** keep last frame's palette beside this frame's in the same texture (double the 7.8 KB); the skin-once
buffer keeps last frame's positions only if a pass needs velocity.

### 1.7 Instanced skinning and animation sampled on the GPU

- **GPU Gems 3** (Dudash, NVIDIA): every bone matrix "for each frame for each animation linearly into a texture",
  4 texels a bone with 3 read; per-instance `animationData` holds the clip and frame offsets, so each instance plays its
  own clip and frame; texture width a power of two to replace divides with bit operations; 5 float4 of per-instance
  data, 819 instances per draw; 9,547 characters at 34 fps, 160 draws instead of 59,726, on a GeForce 8800 GTX at
  1280×1024, fill-bound ([chapter](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering)).
- **Unity Animation Instancing** (Unity Technologies): skin matrices baked into **RGBAHalf** textures; a 1024×1024 texture
  holds up to **174 animations for a 50-bone character at 30 keyframes**; 800 characters raised draw calls only to about
  50 ([blog](https://blog.unity.com/engine-platform/animation-instancing-for-skinnedmeshrenderer) [Summary]: the page
  redirected to a 404; [GitHub](https://github.com/Unity-Technologies/Animation-Instancing) lists root motion,
  attachments, LOD and culling).
- **Unreal 5.8**: Instanced Skinned Mesh Component (ISKM) plus `AnimSequenceTransformProvider`, "a different way to
  generate GPU-formatted animation data, similar to AnimBank"; no Anim Blueprints on ISKM; Epic's planned crowd demo
  moves people from "dehydrated" Mass entities on ISKM to full actors with skeletal meshes near the camera, keeping
  playback in sync ([Forum, Epic staff](https://forums.unrealengine.com/t/animbank-and-instanced-skinned-mesh-component/2734825)).
- **Remedy (Alan Wake 2)**: a GPU skinning pipeline for vegetation; almost **300,000 bones** processed every frame in
  one area, target a million ([GDC 2024](https://gdcvault.com/play/1034310/Large-Scale-GPU-Based-Skinning),
  [REAC 2024](https://enginearchitecture.org/downloads/REAC_2024_Remedy.pdf), [Summary]).
- **For us:** for the far levels, a clip is baked once by Adam's tools into a bone texture (per bone per frame, shared by
  every body, garment and level on the skeleton, crowds/03 §4.8); each instance carries clip, time and blend; the vertex
  shader samples two frames and nlerps. No CPU work per far person but its 16 to 32 bytes of instance data.

---

## 2. Corrective shapes and blendshapes on the GPU

### 2.1 Sparse storage

What it is: a morph target stores a delta only for the vertices it moves; the runtime adds `weight × delta` before
skinning.

- **glTF** allows morph-target accessors to be sparse, "often the case when encoding morph targets"
  ([spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#morph-targets)).
- **Unity**: GPU blendshape buffers cost about **40 bytes per moved vertex**; all of a mesh's blendshapes stay in VRAM
  whether used or not; compute work scales with the vertices a shape moves
  ([measurements](https://gist.github.com/d4rkc0d3r/f77c1e96d4aeefd0d1eaf13fb096a2de)). Unity 6 exposes the buffer in
  per-shape and per-vertex layouts ([Docs](https://docs.unity.com/en-us/engine/6000.5/script-reference/unityengine/mesh/getblendshapebuffer) [Summary]).
- **Unreal**: GPU morphs are the default (`r.MorphTarget.Mode` 1) but **iOS device profiles set 0, the CPU method**
  ([cvar wiki](https://indxzero.github.io/ue544cvarwiki/articles/r.morphtarget.mode)). Cooked UE5 assets keep morphs as
  **bit-packed quantised deltas in batches**, with per-morph min/max and `PositionPrecision`/`TangentZPrecision`
  ([reverse-engineering notes](https://github.com/r6e/paksmith/issues/577), unverified by Epic); Epic's API has a
  `CompressMorphTargets` that turns engine morphs into "GPU based morph buffers" with an error tolerance
  ([API](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/MLDeformerFrameworkEditor/FMLDeformerMorphModelEditorModel?lang=en-US) [Summary]).
  The ACL plugin's **Morph Target Position Precision** defaults to **0.01 cm**
  ([Docs](https://dev.epicgames.com/documentation/unreal-engine/animation-compression-library-in-unreal-engine)).
- **For us [Mine]**: store each corrective as (vertex index u16 or u32, delta as 3 × snorm16 scaled per shape) = 10 to
  12 bytes a moved vertex, a quarter of Unity's 40; only on the levels that use it (2.3).

### 2.2 Only active morphs are evaluated

- **Unity** creates "one dispatch call for each mesh and active blendshape"; the batched mode merges them but uses
  dynamic branching ([MeshDeformation.GPU](https://docs.unity3d.com/ScriptReference/MeshDeformation.GPU.html),
  [GPUBatched](https://docs.unity3d.com/ScriptReference/MeshDeformation.GPUBatched.html), [Summary]); its roadmap calls
  serial per-shape dispatches "low GPU parallelization" ([roadmap](https://activation.unity3d.com/roadmap/1969-batched-compute-skinning) [Summary]).
- **Measured** on an RTX 4090 (Unity 2021.3): 1 active shape 0.005 ms, 10 active 0.080 ms of blendshape compute, about
  **0.008 ms per active shape**; in Unity 2019 a 0.36 ms copy to a temporary buffer dominated
  ([gist](https://gist.github.com/d4rkc0d3r/f77c1e96d4aeefd0d1eaf13fb096a2de), one person's numbers on one GPU).
- **Unreal** keeps an active morph list; zero weights are removed from it (`SetMorphTarget`'s `bRemoveZeroWeight`)
  ([API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Components/USkeletalMeshComponent/SetMorphTarget/index.html)).
- **For us:** the Rust pose code already knows which readers are non-zero; it sends a short list (shape id, weight) per
  person, and the skin pass loops only over those. On Apple GPUs a per-shape dispatch is too many passes; one pass per
  batch of people with the active list in a uniform or texture is the WebGL2 form.

### 2.3 Pose-space correctives and RBF pose drivers, and when they turn off

What it is: a corrective shape whose weight is driven by a joint's rotation (pose-space deformation). Unreal's Pose
Driver node drives correctives from a bone's orientation or translation with radial basis function interpolation
([Docs](https://docs.unrealengine.com/4.27/AnimatingObjects/SkeletalMeshAnimation/AnimPose/PoseDriverNode/)); since 5.6
Epic points to its Pose Editor and UERBFSolvers ([MetaHuman RBF](https://dev.epicgames.com/documentation/metahuman/authoring-rbf-in-maya?lang=en-US) [Summary]).

- **MetaHuman defaults** ([component docs](https://dev.epicgames.com/documentation/en-us/metahuman/the-metahuman-component-for-unreal-engine)):
  "body correctives are only applied at LOD 0"; neck correctives (pose drivers) have their own max LOD, and "the visual
  difference is minimal while the performance takes a significant hit"; disabling the neck settings has "the biggest
  impact on performance"; Facial Animation LOD Threshold defaults to **LOD 2**; Rig Logic has its own max LOD.
- **MetaHuman spec**: body correctives on LOD0 and LOD1 only; face blendshapes **669 at LOD0, none below**; animated
  (wrinkle) maps LOD0-1; face joints 713, 529, 397, 283, 84, 70, 41, 26 for LOD0 to LOD7
  ([LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)).
  "Vertex displacement is also used exclusively in LOD 0"; lower LODs drop joints "by exclusion" from one joint set
  ([DNA docs](https://dev.epicgames.com/documentation/metahuman/metahuman-dna-rig-definition-and-rig-operation)).
- **RigLogic** (the MetaHuman face solver): "pruning of extraneous joint deformations, zero-cost reduction of joint
  configurations in LODs, and smart storage and application of corrective expressions"; at least 30 fps
  ([Epic](https://www.metahuman.com/learning/the-tech-behind-metahuman-creator-face-rigs) [Summary]); the open-source
  OpenRigLogic has an AVX path and half-float evaluation ([GitHub](https://github.com/EpicGames/openriglogic) [Summary]).
  No per-face microsecond figure was found.
- **ML Deformer** (UE 5.1+): learned correctives from a high-quality rig; the Neural Morph Model is the
  "high-performance, low-memory" option ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/ml-deformer-framework-in-unreal-engine));
  a practitioner advises staying under about 500 morph targets, preferably 250, and 1 or 2 hidden layers
  ([Forum](https://forums.unrealengine.com/t/experimenting-with-daz-characters-and-the-ml-deformer/732897/2) [Summary]).
- **For us:** Adam's correctives should follow MetaHuman's pattern: on at the nearest one or two levels, weighted by the
  joint readers in Rust (a handful of piecewise-linear lookups a person, cheap), applied on the GPU; off from the middle
  levels, where 2.3's evidence says they are not seen. Where they are dropped, DQS (1.3) is the candidate replacement,
  decided in Adam.

### 2.4 How many morphs games run

| Case | Count | Source |
|---|---|---|
| MetaHuman face, LOD0 | 669 blendshapes (none below LOD0) | [LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans) |
| ARKit face tracking | 52 coefficients (eyes 14, jaw 4, mouth 23, brows 5, cheeks 3, nose 2, tongue 1) | [Apple](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation), count from memory: the page body did not load |
| Epic's "A Boy and His Kite" | 692 of 811 animation curves per sequence drive morph targets | [ACL morph post](https://nfrechette.github.io/2020/05/04/morph_target_compresion) |
| ML Deformer guidance | below 500, preferably 250 | [Forum](https://forums.unrealengine.com/t/experimenting-with-daz-characters-and-the-ml-deformer/732897/2) [Summary] |

Hundreds exist per hero face; only the few non-zero at a moment cost compute (2.2). For street people the face set
should be ARKit-sized (52) or smaller, and only at the levels where a face is a few dozen pixels tall **[Mine]**.
Recorded weight curves compress well: ACL sets each curve's precision from its shape's displacement (a 0.1 cm delta
needs 0.1, a 45 cm one 0.00022) and took "A Boy and His Kite" from 3,620.66 KB to 381.10 KB, 9.5 times smaller
([Frechette](https://nfrechette.github.io/2020/05/04/morph_target_compresion)); street faces need only a few
procedural weights.

---

## 3. Animation LOD and update rate

### 3.1 Unreal's Animation Budget Allocator

What it is: a fixed game-thread budget for all skeletal animation; when over, the least significant meshes tick less
often and may interpolate between ticks ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine)).

| cvar | Default | Meaning |
|---|---|---|
| `a.Budget.BudgetMs` | 1.0 | ms of animation work per frame (scalability examples: 1.0, 1.5, 2.0, 2.5 ms per quality level) |
| `a.Budget.MaxTickRate` | 10 | the slowest rate: a mesh ticks at least every 10 frames |
| `a.Budget.MaxTickedOffsreen` | 4 | off-screen meshes allowed to tick, most significant first |
| `a.Budget.MaxInterpolatedComponents` | 16 | meshes that interpolate between ticks |
| `a.Budget.InterpolationMaxRate` | 6 | interpolate only up to a tick rate of 6 |
| `a.Budget.InterpolationTickMultiplier` | 0.75 | cost weight of an interpolated tick |
| `a.Budget.InterpolationFalloffAggression` | 0.4 | how fast interpolation is withdrawn under load |

**For us:** the same in Rust: a per-frame budget (a Quality field per preset), a significance per person (screen height,
distance, visibility), a tick period per person chosen to fit, and a cap on how many may interpolate. Cost stays
constant whatever the crowd size, as CLAUDE.md rule 2 asks.

### 3.2 Update Rate Optimisation (URO)

- Per-mesh frame skipping from LOD: `LODToFrameSkipMap` maps an LOD to frames skipped ("a value of 20 means the animation
  updates and evaluates every 21st frame"); `MaxEvalRateForInterpolation` sets where interpolation stops
  ([API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Engine/FAnimUpdateRateParameters/LODToFrameSkipMap/index.html));
  enabled by `bEnableUpdateRateOptimizations` and `a.URO.Enable` ([API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Components/USkinnedMeshComponent/bEnableUpdateRat-/index.html)).
  A forum example uses skips of 0, 3, 5 for LOD0-2 and 6 when not rendered ([Forum](https://forums.unrealengine.com/t/how-to-use-animupdateratetick/381159) [Summary]).
- Epic's current advice: rates of **15 Hz or lower** at appropriate distances for most characters, and the Budget
  Allocator in preference to URO ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-optimization-in-unreal-engine)).
- Interpolation costs main-thread time too: the same page lists URO interpolation and curve blending for material and
  morph-target curves among the main-thread costs.
- **For us:** at 120 fps a 15 Hz pose is every 8th frame. Interpolating the palette on the GPU (nlerp of two palettes in
  the shader, or two bone-texture frames) makes skipped frames nearly free, instead of interpolating in TypeScript.

### 3.3 Not animating what is not seen

- Unreal `EVisibilityBasedAnimTickOption`: `AlwaysTickPose` (tick, refresh bones only when rendered),
  `OnlyTickPoseWhenRendered`, `OnlyTickMontagesWhenNotRendered` (off-screen only montages advance, the graph is not
  updated), `OnlyTickMontagesAndRefreshBonesWhenPlayingMontages`
  ([API](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/EVisibilityBasedAnimTickOption) [Summary]).
- Unity `AnimatorCullingMode`: `AlwaysAnimate`, `CullUpdateTransforms` ("Retarget, IK and write of Transforms are
  disabled when renderers are not visible"), `CullCompletely` ([Docs](https://docs.unity.com/en-us/engine/current/script-reference/unityengine/animatorcullingmode)).
- **For us:** off-screen people advance their clip clocks only (two floats); no pose, no palette. Shadows of off-screen
  people are the exception to decide per preset (a person behind the camera can cast into view).

### 3.4 Bone LOD

- **Unreal**: per-LOD "Bones to Remove" strips bones at that LOD; "Bones to Prioritize" protects geometry around chosen
  bones during reduction ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-lods-in-unreal-engine)).
- **MetaHuman face** joints fall from 713 to 26 over 8 LODs (2.3); LOD4 "has all volume joints, and only volume joints",
  LOD2 is "the lowest resolution LOD that contains all eyelid joints" ([LOD docs](https://dev.epicgames.com/documentation/en-us/metahuman/controlling-metahuman-levels-of-detail-lods-in-unreal-engine) [Summary]).
- **Assassin's Creed Unity** far crowd ("low res bulk", beyond 40 m): **11 animated bones**, hands that do not move,
  a custom fast animation system that simplifies normal clips ([Game Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html)).
- **For us:** Adam's 163 bones per level: drop face and fingers first (the face only where it is a few pixels; the 30 or
  so finger bones from the middle levels), twists next, and an 11 to 25 bone body for the far levels, as AC Unity did.
  Each level's skeleton is a subset chosen in Adam's tools; the pose code evaluates only that subset's tracks
  (ACL decompresses per track, 4.4).

### 3.5 Shared poses and time slicing

- **Animation Sharing plugin** (Unreal): evaluates per-state "buckets" and copies the result to every mesh in the
  bucket through the Leader Pose system; random start offsets for variety; transition blends limited by scalability;
  "the difference between 100 characters and 1000 characters results in a minimum increase in performance cost"
  ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-sharing-plugin-in-unreal-engine)).
  Epic staff in 2026: "much slower than the ISKM approach" ([Forum](https://forums.unrealengine.com/t/animbank-and-instanced-skinned-mesh-component/2734825)).
- **Leader Pose Component** saves game-thread time but "does not reduce the render cost of the character on the Render
  Thread" ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/working-with-modular-characters-in-unreal-engine) [Summary]).
- **Assassin's Creed Unity**, three tiers by distance ([Game Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html);
  [GDC Vault](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s)):

  | Tier | Distance | Bones | Polygons | CPU per NPC |
  |---|---|---|---|---|
  | Autonomous bulk | within 12 m | up to 300 | up to 20,000 | 500 µs to 5 ms (at most 40 of them) |
  | Puppet bulk | 12 to 40 m | not stated | "realistic" | under 150 µs |
  | Low res bulk | beyond 40 m | 11 | about 2,000 | under 25 µs |

  Average CPU cost per NPC fell to a hundredth of the previous engine's, which capped at about 100 NPCs.
- **Hitman**: Absolution's crowds of 1,200 at 30 fps on PS3/360 ([GDC Vault](https://gdcvault.com/play/1015315/Crowds-in-Hitman));
  Hitman 2: AI every frame, **animation asynchronous and time-sliced over several frames**, less slicing near the camera
  ([Intel/IOI deck](https://www.intel.com/content/dam/develop/external/us/en/documents/06-create-a-scalable-and-destructible-world-in-hitman2-807276.pdf) [Summary]: deck over 10 MB, not opened).
- **For us:** two tools. Time slicing: each worker poses N people a frame round-robin, so a person at 30 Hz costs a
  quarter of one at 120 Hz. Sharing: for the far levels, people in the same state play the same baked clip at their own
  phase (1.7), which is sharing without a leader mesh.

### 3.6 Baked animation textures (VAT and bone textures)

- **VAT** (per vertex per frame, read in the vertex shader): Houdini/SideFX's crowd workflow
  ([SideFX](https://www.sidefx.com/learn/talks/vertex-animation-textures-for-crowds/)); Unreal City Sample's distant
  pedestrians are "vertex-animated Static Meshes generated from the MetaHumans", the closest "fully rigged and
  animated MetaHuman characters" ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)),
  35,000 simulated pedestrians in the city ([Summary](https://80.lv/articles/city-sample-from-the-matrix-demo-released-for-ue5)).
  A developer: a character over 25,000 vertices only leaves room for a few frames
  ([Forum](https://forums.unrealengine.com/t/vertex-animation-toolset-crowd-rendering/132246/21) [Summary]).
  A UE test of 6,072 spectators went from 28 to 57 fps and 34 ms to 0.66 ms of game thread with VAT (crowds/03 §0).
- **Bone textures** (per bone per frame): GPU Gems 3, Unity Animation Instancing, UE AnimBank (1.7).
- **For us [Mine]**: one Adam clip at 30 samples a second, 2 s long, 163 bones × 3 texels = 29,340 texels, 470 KB in
  RGBA32F or 235 KB in RGBA16F; with a 25-bone far skeleton, 36 KB. A per-vertex VAT of a 2,500-vertex far body for the
  same clip is 150,000 texels for positions alone, and one is needed per body, garment and level. Bone textures win
  for Adam's many bodies and garments on one skeleton; VAT only for something with no skeleton (cloth flapping, hair
  cards) at the far levels.

### 3.7 How low a rate people notice

Peripheral people tolerate much lower animation rates: "foveated animations" skip bone transforms and blending for
characters away from the gaze "without any impact to the user experience if using the appropriate level of foveation"
(I3D 2025; [project](https://vcg.leeds.ac.uk/projects/1205/), thresholds not read). A 2005 crowd paper used 4 fps at its
lowest LOD ([EPFL](https://infoscience.epfl.ch/record/99010/files/Heras_and_al_VSMM_05.pdf?version=1) [Summary]). A
three.js crowd test found throttling every 4 frames fine and every 12 choppy (crowds/03 §4.10).

---

## 4. Animation data compression

### 4.1 ACL (Animation Compression Library, Nicholas Frechette)

- MIT, header-only C++11; Windows, Linux, macOS ARM64, iOS, Android, and **WebAssembly via Emscripten with and without
  SIMD** ([README](https://github.com/nfrechette/acl)). `acl-js` is ACL compiled to wasm with a JS API (compress tracks,
  `Decoder.decompressTracks` into a Float32Array; wasm objects disposed by hand) ([GitHub](https://github.com/nfrechette/acl-js)).
- **Ratios** (v2.2.0): CMU 1,429.38 MB to 66.58 MB, **21.47:1**, max error 0.0100 cm
  ([CMU](https://github.com/nfrechette/acl/blob/develop/docs/cmu_performance.md)); Paragon 4,276.11 MB to 166.10 MB,
  **25.74:1**, 99th percentile error 0.0091 cm ([Paragon](https://github.com/nfrechette/acl/blob/develop/docs/paragon_performance.md)).
- **Fortnite** (8,304 clips, 17 GB raw, 17.5 hours): ACL 498.21 MB (35.55:1) against UE4's 1,011.84 MB (17.50:1);
  compressed 1.83 times faster; 99th percentile error 0.0309 cm against 2.1856 cm; decompression faster on desktop
  (about 38% average), Samsung S8 (about 56%) and Xbox One (about 13%)
  ([post](https://nfrechette.github.io/2019/01/25/compressing_fortnite_animations)).
- **Unreal**: default codec since UE 5.3, "over 30%" smaller than UE 5.2's defaults, "up to 46%" with ACL 2.1
  ([post](https://nfrechette.github.io/2023/09/17/acl_in_ue)). Epic's docs: default virtual vertex distance **3 cm**,
  0.01 cm error threshold "appropriate for cinematographic quality", a "safe" distance for hands, eyes, IK and socket
  bones; **ACL Database** streams or strips the least important keyframes across all clips by quality tier
  ([Docs](https://dev.epicgames.com/documentation/unreal-engine/animation-compression-library-in-unreal-engine)).
- **Decompression time**, `decompress_pose`, cold cache, iPad Pro 10.5" (A10X, 2.39 GHz), forward playback
  ([doc](https://github.com/nfrechette/acl/blob/develop/docs/decompression_performance.md); bone counts from the
  [2018 baseline](https://nfrechette.github.io/2018/05/11/acl_decompression_baseline)):

  | Clip | Bones | Time per pose |
  |---|---|---|
  | 104_30 (CMU) | 44 | 0.670 µs |
  | Trooper_1 (Matinee fight) | 71 | 2.049 µs |
  | Trooper_Main | 541 | 22.123 µs |

  Backward and random playback cost the same; `decompress_bone` (one bone at a time) is "much slower than it needs to
  be" because it skips over the others; the 541-bone pose touches about 40 KB (650 cache lines).

### 4.2 Quantisation

- **Smallest three**: drop the largest quaternion component, store its index in 2 bits and the other three in
  [-0.707, 0.707] at 9 bits each, **29 bits** instead of 128 ([Gaffer on Games](https://gafferongames.com/post/snapshot_compression/)).
- **Riot (League of Legends)**: quaternions in **48 bits** (ratio 0.375), precision 0.000043; curve fitting saves another
  25 to 70% but was too slow to do at load, so all data was preprocessed; "joint pinning" against error building up
  along chains ([Riot](https://www.riotgames.com/en/news/compressing-skeletal-animation-data) [Summary];
  [tech blog](https://technology.riotgames.com/node/15) timed out).
- **ACL variable bit rate**: per-clip and per-segment range reduction, then each track picks one of 16 bit rates (0,
  3 to 16, 23 bits per component) by lowering it while the error stays under the threshold; a whole keyframe fits in
  "a handful of cache lines (2-5)" ([post](https://nfrechette.github.io/2017/03/12/anim_compression_advanced_quantization)).
  The error is measured on virtual vertices at a distance from each bone, not on the raw numbers (the 3 cm above).
- Only 7.7 to 18.8% of sub-tracks in real data are animated; the rest are constant or default (crowds/03 §4.8).

### 4.3 Keyframe reduction vs uniform sampling

- Unreal's older codecs remove keys: "Remove Linear Keys", "Removes Every Second Key", "Removes Trivial Keys",
  per-track compression with thresholds; curves as "Compress Rich Curves", "Uniform Indexable" or "Uniformly
  Sampled" ([Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-compression-codec-reference-in-unreal-engine)).
- ACL keeps **uniform sampling**: a sample time maps to its keys by arithmetic, so seeking is constant time and
  playback direction does not matter (4.1); key-reduced curves are often smaller but slower to evaluate, because each
  read must find its keys ([morph post](https://nfrechette.github.io/2020/05/04/morph_target_compresion)).

### 4.4 How decompression scales

**[Mine]** from 4.1: cost is linear in the tracks decompressed, about 15 to 41 ns a bone on the A10X cold (the bigger
pose is the slower per bone, from cache misses). An Adam pose of 163 bones is about **4 to 7 µs** natively on that 2017
chip; an M3 Pro core is faster, wasm with SIMD somewhat slower than native (no number found). A two-clip blend doubles
the decompression and adds the blend. 60 near people at 120 Hz with two clips each: about 60 × 2 × 6 µs = 0.7 ms a frame
of one worker; at 30 Hz with time slicing, about 0.2 ms. Middle people with a 60-bone skeleton cost about a third of that
again. Far people cost nothing on the CPU (baked, 1.7).

**For us:** ACL in wasm (from `acl-js` or a Rust binding to the C++), or ACL's scheme reimplemented in Rust, decompressing
per person only the tracks of that person's level skeleton. Which one is Adam's call; the clips are Adam's.

---

## 5. IK and solvers cheaply at scale

### 5.1 Analytic two-bone IK for feet (and hands)

- **ozz-animation's foot IK sample** (an open-source C++ runtime that also builds for WebAssembly): raycast down from
  each ankle, compute the ankle target from floor point and slope, lower the pelvis so the lowest ankle reaches its
  target, then **two-bone IK** per hip-knee-ankle with the pole from the animated knee, then **aim IK** to lay the foot
  on the floor normal ([sample](https://guillaumeblanc.github.io/ozz-animation/samples/foot_ik)); its IK jobs take
  model-space matrices and return correction quaternions; two-bone IK softens near full extension
  ([docs](https://guillaumeblanc.github.io/ozz-animation/documentation/ik/)); wasm support since 0.5.0
  ([features](https://guillaumeblanc.github.io/ozz-animation/documentation/features/)). No timings are published.
- **Unreal**: Two Bone IK and Leg IK nodes; every skeletal-control node has an **LOD Threshold**, the highest LOD it
  runs at (a threshold of 2 runs through LOD 2 and stops at LOD 3), documented as a way to cut the cost of the
  animation system
  ([Docs](https://dev.epicgames.com/documentation/unreal-engine/animation-blueprint-skeletal-controls-in-unreal-engine),
  [Python API](https://docs.unrealengine.com/4.27/en-US/PythonAPI/class/AnimNode_TwoBoneIK.html), [Summary]).
- **Ubisoft** argued for foot IK that preserves the animation's own motion rather than reacting to the ground
  ([GDC 2016](https://gdcvault.com/play/1023009/Fitting-the-World-A-Biomechanical), slides not read).
- **Cost [Mine]**: analytic two-bone IK is a law-of-cosines solve: a few square roots, an `acos` or two and a couple of
  quaternion products, constant time, well under a microsecond per leg in native code. The dearer parts are the ground
  queries (2 raycasts a person) and recomputing model-space transforms below the hips.

### 5.2 Iterative solvers (FABRIK, CCD)

- FABRIK (Aristidou and Lasenby, 2011) on a 10-joint chain, MATLAB on a 2.2 GHz Pentium Dual, unoptimised, 20 runs:
  reachable target **15.46 iterations, 13.2 ms, 0.86 ms per iteration**; unreachable 67 iterations, 62 ms; "approximately
  10 times faster than" CCD, which needed 26 iterations and 123 ms; Jacobian methods 700 to 1,350 iterations
  ([paper](https://perso.liris.cnrs.fr/alexandre.meyer/teaching/master_charanim/M2_3_video_IK_Procedurale/FABRIK.pdf),
  doi:10.1016/j.gmod.2011.05.003). The absolute times are MATLAB's; the ratios are what carry over.
- **For us:** FABRIK or CCD only for long chains on the main character (spine look-at, reaching); never per crowd member.

### 5.3 Gating IK by level

- **For us:** foot IK on the nearest one or two levels only (where a foot is big enough to be seen floating or sinking),
  using the game's ground-height lookup (Rust already keeps ground heights, `GroundMemo` in the street-paths work) instead
  of raycasts; middle levels snap the root to the ground and accept the clip's feet; far levels nothing. Hand IK
  (holding things) only where the hand is visible. All in the pose worker, after decompression, before the palette.

---

## 6. Numbers in one place

| What | Number | Source |
|---|---|---|
| Unreal animation budget default | 1.0 ms a frame; ticks every ≤10 frames; 16 interpolated; 4 off-screen | [Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine) |
| Unreal advice for distant characters | 15 Hz or lower | [Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-optimization-in-unreal-engine) |
| Unreal Skin Cache memory | 128 MB per world by default | [cvar wiki](https://indxzero.github.io/ue544cvarwiki/articles/r.skincache.scenememorylimitinmb) |
| MetaHuman skin cache | about 2.7 MB per character at LOD0 (50 held 137 MB) | crowds/03 §1.1 |
| MetaHuman body vertices LOD0-3 | 30,500 / 7,600 / 3,350 / 1,507 | [LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans) |
| MetaHuman head vertices LOD0-7 | 24,000 / 12,000 / 6,000 / 2,500 / 1,300 / 560 / 270 / 130 | same |
| MetaHuman face joints LOD0-7 | 713 / 529 / 397 / 283 / 84 / 70 / 41 / 26 | same |
| MetaHuman influences | head 12,12,12,8,8,8,4,4; body 8,8,8,4 | same |
| AC Unity per-NPC CPU | <25 µs far (11 bones), <150 µs mid, 0.5-5 ms near (≤40) | [Game Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html) |
| Hitman Absolution | 1,200 crowd at 30 fps (PS3/360) | [GDC Vault](https://gdcvault.com/play/1015315/Crowds-in-Hitman) |
| GPU Gems 3 crowd | 9,547 characters, 34 fps, 160 draws, 8800 GTX | [chapter](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering) |
| Remedy GPU bones | ~300,000 a frame (vegetation) | [GDC 2024](https://gdcvault.com/play/1034310/Large-Scale-GPU-Based-Skinning) [Summary] |
| Unity active blendshape | ~0.008 ms each (RTX 4090); 40 B per moved vertex | [gist](https://gist.github.com/d4rkc0d3r/f77c1e96d4aeefd0d1eaf13fb096a2de) |
| DQS over LBS | +7 vertex shader instructions | [Kavan](https://users.cs.utah.edu/~ladislav/dq/) |
| ACL pose decompression | 0.67 µs (44 bones), 2.05 µs (71), 22.1 µs (541), A10X cold | [ACL](https://github.com/nfrechette/acl/blob/develop/docs/decompression_performance.md) |
| ACL ratio | 21.5:1 CMU, 25.7:1 Paragon, 35.6:1 Fortnite | 4.1 |
| Quaternion packing | 29 bits (smallest three, 9 bits), 48 bits (Riot) | 4.2 |
| FABRIK vs CCD | ~10× faster; 15 vs 26 iterations (10 joints) | [paper](https://perso.liris.cnrs.fr/alexandre.meyer/teaching/master_charanim/M2_3_video_IK_Procedurale/FABRIK.pdf) |
| M3 Pro memory bandwidth | 150 GB/s | [AnandTech](https://www.anandtech.com/show/21116/apple-announces-m3-soc-family-m3-m3-pro-and-m3-max-make-their-marks) |
| Adam palette | 7,824 B a person (163 × 3×4 f32); 469 KB for 60 | [Mine] |
| Adam influences | 16 B a vertex (8 × u8 + 8 × unorm8) | [Mine] |
| Adam pose decompression | ~4-7 µs per 163-bone pose (scaled from A10X) | [Mine] |

---

## 7. What this adds up to for Adam (a shape, not a plan)

**[Mine]**, each item a change to be made in Adam and measured by the perf-gate rules before anything lands:

1. **Split pose from skin.** The worker produces poses (ACL-style decompression, blend, IK near only, corrective reader
   weights) and writes palettes into one shared buffer; the GPU skins. The per-person mesh upload goes away.
2. **Skin on the GPU, once per frame for near people.** WebGL2: transform feedback with rasteriser discard into one
   buffer, reused by depth, shadow and main passes (measure ANGLE/Metal first); vertex-shader skinning for middle
   people; WebGPU compute on High/Ultra with the plain version kept.
3. **Influences, correctives and face by level**, MetaHuman-style: 8 influences and correctives on the nearest levels
   only, 4 then 2 below; face weights only where a face is visible; DQS as the possible stand-in where correctives drop
   (Adam's decision).
4. **A budget, not a rate.** Significance per person, a millisecond budget per preset (a Quality field), tick periods of
   1 to 8 frames, GPU-side palette interpolation, off-screen people advance only their clocks.
5. **Smaller skeletons by level** (163, then without face and fingers, then 11 to 25 bones far), each a subset chosen in
   Adam's tools so the pose code decompresses fewer tracks.
6. **Far people from baked bone textures** sampled in the vertex shader, instanced, no CPU per person: the path the
   game's older street people already use (`Quality.people`, "Skinned on the GPU from baked clips"), fed from Adam's
   clips and bodies instead.

---

## 8. Gaps

- **No published per-influence or per-vertex skinning cost** from any engine (4 vs 8 vs 12); Unreal and Unity say only
  "may cost performance". Has to be measured here: Adam's mesh, 4 vs 8 influences, vertex shader vs transform feedback,
  on the M3 Pro through ANGLE/Metal.
- **ANGLE/Metal transform feedback cost** is unmeasured anywhere I found; the two-pass emulation detail comes from a
  commit message seen in a search summary, and current ANGLE may differ.
- **Frostbite and Doom Eternal** skin-once claims are carried from crowds/03 (slides and a frame study), not re-read here.
- **RigLogic, Pose Driver, ML Deformer** runtime costs: no microsecond figures found; the RigLogic white paper PDF was not
  located.
- **Hitman** time slicing and on-screen counts come from a search summary of an Intel/IOI deck too large to open; the 2012
  talk itself is members-only.
- **AC Unity** tier numbers come from a Japanese press write-up of the talk (Game Watch), not the slides.
- **Unity Animation Instancing** figures (RGBAHalf, 174 animations, 800 characters about 50 draws) come from a search
  summary; the blog page now 404s.
- **Centres-of-rotation skinning** timings were not read (PDF too large); no engine adoption was confirmed.
- **ACL in wasm**: supported and wrapped by `acl-js`, but no wasm decompression timings were found; the 4-7 µs per Adam
  pose is scaled from native A10X numbers.
- **FABRIK** absolute times are unoptimised MATLAB from 2011; only the ratios are useful.
- **Perception thresholds** for reduced update rates (I3D 2025 foveated animation) were not read; only the abstract.
- **UE5 morph compression** layout is from community reverse-engineering (paksmith), not Epic.
- **ARKit's 52** blendshape count is from memory; Apple's page body did not load.
- Not researched: Decima, Snowdrop, RAGE (GTA V pedestrians), Insomniac and Naughty Dog crowd animation, Euphoria-style
  physics at scale (covered for Adam's physics elsewhere), motion matching cost at scale.
