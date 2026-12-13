# Crowds research 03: how big engines draw many people, and what a browser can do

7 Dec 2026. Web research only; no code was read or changed for this. Scope: the engine-level and GPU-level tricks
that AAA engines use to put many skinned, clothed, haired people on screen, and how much of each works in our setup
(three.js on WebGL2 as the baseline, WebGPU on its own device for what WebGL2 cannot do, Rust in wasm workers,
an M3 Pro as the dev machine, 120 fps on 120 Hz screens and 60 fps as the floor).

A note on Adam: everything below is about the **wrapper the game puts round a person** (instancing, skinning
from the simulation's snapshot, levels of detail, streaming, update rates, the `Quality` fields). The people, their
levels of detail, hair, clothes and materials still come from Adam, per CLAUDE.md. Where an engine below bakes
or simplifies a character (cards for hair, merged meshes, baked animation), the equivalent for us is a step in Adam's pack, not something rebuilt in the game.

How sure each part is: every claim has its link. Where I only had a search-engine summary of a page (the page was
too large to fetch, or gated), the line says "per the search summary" or "reported". Several primary slide decks
(Doom Eternal SIGGRAPH 2020, Remedy REAC 2024, Saber GDC 2019, Hitman 2 GDC 2019, March of the Froblins) were over
the fetch size limit, so only their abstracts and secondary write-ups were read. The shared web-search budget ran out
near the end, so a few things (Mass LOD default distances, URO default thresholds, Decima and Snowdrop crowd talks)
were not found and are marked as gaps.

---

## 0. The short version

1. **Every engine splits a crowd into a few near "real" people and many far "cheap" people.** Assassin's Creed Unity:
   40 real AIs, 120 high-resolution models, 10,000 crowd NPCs on screen
   ([GDC Vault](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s)). Unreal's Mass: four LOD levels
   (High, Medium, Low, Off), each with a distance and a **maximum count**, each mapped to a full actor, a cheap actor,
   an instanced mesh or nothing ([Mass overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)).
   An Epic engineer told a studio testing 50 MetaHumans (100+ skeletal components) that skeletal meshes were "really
   designed" for far fewer on screen ([forum](https://forums.unrealengine.com/t/metahuman-skin-cache-retains-lod0-entries-for-every-npc-regardless-of-camera-distance/2728166)).
2. **Far people are instanced and animated from a texture**, either per-vertex (VAT) or per-bone. A UE test of 6,072
   spectators went from 28 fps to 57 fps, 21,369 draw calls to 276, and 34 ms of game thread to 0.66 ms by swapping
   skeletal meshes for VAT plus instanced static meshes ([80.lv](https://80.lv/articles/6-000-agents-on-one-game-thread-novel-high-performance-framework-for-gpu-driven-crowd-systems/)).
3. **Near people are skinned once per frame and the result is reused by every pass** (depth, main, shadows,
   velocity): Unreal's GPU Skin Cache, Doom Eternal, Frostbite's "pre-skinning", Unity's Entities Graphics. In a
   browser that needs WebGPU compute (or a WebGL2 workaround, see 5.1).
4. **Animation work is budgeted, not per-character**: Unreal's Animation Budget Allocator spends a fixed 1.0 ms of
   game thread by default and lowers tick rates of the least significant meshes to stay in it
   ([docs](https://dev.epicgames.com/documentation/unreal-engine/animation-budget-allocator-in-unreal-engine?lang=en-US));
   Hitman time-slices crowd animation over several frames, less so near the camera
   ([Intel/IOI GDC 2019](https://www.intel.com/content/dam/develop/external/us/en/documents/06-create-a-scalable-and-destructible-world-in-hitman2-807276.pdf)).
5. **In the browser**: WebGL2 has instancing, data textures, multi-draw (in Chrome and Safari) and transform feedback,
   but no compute and no indirect draws. WebGPU (Chrome since 113, Safari since 26) adds compute, indirect draws,
   storage buffers readable from vertex shaders, f16 and timestamp queries, but **multi-draw-indirect is still behind
   a Chrome flag** and **subgroups are missing in Safari**. Nothing on the web exposes mesh shaders or bindless.
6. **On Apple GPUs (tile-based), the crossfade trick costs more than on a desktop card**: any `discard` turns a draw
   into "feedback" fragments that weaken hidden-surface removal, and Apple asks for opaque first, then
   discard/depth-writing draws, then translucent ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)).

---

## 1. Unreal Engine 5

### 1.1 Mass Entity, MassCrowd and the City Sample

- **What Mass LOD gives**: four levels, High, Medium, Low and Off, each with configurable distances and a **maximum
  entity count**, plus a significance value from 0.0 (High) to 3.0 (Off). The same LOD drives representation,
  simulation and replication ([Mass overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)).
- **Representation per level**: a high-resolution actor, a low-resolution actor, an Instanced Static Mesh (ISM) or
  nothing. The page calls the ISM "the cheapest way of representing the Actor", movable and animated by vertex
  animation (marked experimental). It uses **different distances inside and outside the camera frustum**, groups
  entities into chunks by distance, frustum and visibility, and **pools and recycles actors** when entities move
  between levels ([same page](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)).
- **Simulation LOD** groups same-LOD entities into chunks and supports variable-frequency updates (lower tick rate at
  lower LOD) ([same page](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)).
- **City Sample**: crowds run on MassEntity and a StateTree; spawn points lie along a ZoneGraph; the closest crowd
  characters are "fully rigged and animated MetaHuman characters", more distant ones are "custom generated,
  vertex-animated Static Meshes generated from the MetaHumans"; the city holds "thousands of unique digital human
  characters"; hundreds are visible in drone mode
  ([City Sample docs](https://dev.epicgames.com/documentation/unreal-engine/city-sample-project-unreal-engine-demonstration)).
  The vertex-animated meshes were baked with the AnimToTexture plugin
  ([forum](https://forums.unrealengine.com/t/how-to-use-citysample-bp-animtotexture/540208)).
  A reply in a 2026 thread puts City Sample's full skeletal actors at **about 8** on screen
  ([forum](https://forums.unrealengine.com/t/metahuman-skin-cache-retains-lod0-entries-for-every-npc-regardless-of-camera-distance/2728166)).
  Default distances and counts per Mass LOD level were not found (search budget ran out).
- **MetaHuman Crowds (experimental)**: a "Crowd Collection Pipeline" builds optimized versions of your MetaHumans.
  Strand grooms are **converted to skeletal meshes with card textures** (no strand detail, no hair physics), the
  highest-detail LODs are **stripped**, and distant characters use the **Instanced Skinned Mesh Component**, which does
  not run the post-process Anim Blueprint, so correctives are not applied far away
  ([MetaHuman crowds](https://dev.epicgames.com/documentation/metahuman/metahuman-crowds-in-unreal-engine?lang=en-US)).
- **Where Epic is going (UE 5.8)**: Epic staff recommend Mass + Instanced Skinned Mesh (ISKM) +
  `AnimSequenceTransformProvider` for crowds, call the Animation Sharing plugin "much slower", and describe a 5.8
  MetaHuman crowd demo that moves people from "dehydrated" Mass entities (ISKM) to "hydrated" actors (skeletal mesh +
  Anim Blueprint) **with synchronized playback so the mesh does not jump at the switch**. ISKM inherits from Skinned
  Mesh Component, so no Anim Blueprints ([forum](https://forums.unrealengine.com/t/animbank-and-instanced-skinned-mesh-component/2734825)).
  A 5.8 user reports an animation-track pool that grows with every spawn/kill wave
  ([forum](https://forums.unrealengine.com/t/mass-crowds-using-skinnedmeshinstance-leak-gpu-memory-every-wave-of-spawned-and-killed-entities-permanently-grows-the-animation-track-pool-5-8/2742508)).
- **Cost of full MetaHumans**: 50 MetaHumans held about 137 MB of skin cache (about 2.7 MB each) with LOD0 entries
  resident; forcing LOD3 cut it to about 31 MB (0.6 MB each). Staff said stale editor data inflated the dump, and that
  100+ skeletal components is beyond the intended scale
  ([forum](https://forums.unrealengine.com/t/metahuman-skin-cache-retains-lod0-entries-for-every-npc-regardless-of-camera-distance/2728166)).

**For us**: the "hydrated near / dehydrated far, with a cap per level and synchronized playback at the switch" shape
is the one to copy. Our Rust sim already owns entities; the LOD level and its cap belong in the sim worker.

### 1.2 Animation Sharing plugin

- One animation evaluation per **state** (Idle, Run, ...) drives many characters through Leader Pose; the docs say going
  from 100 to 1000 characters adds "only a minimal increase" because cost is per state, not per character
  ([docs](https://dev.epicgames.com/documentation/unreal-engine/animation-sharing-plugin-in-unreal-engine?lang=en-US)).
- Knobs: *Num Randomized Instances* (several copies of a state with different start offsets, so the crowd is not in
  step), *Maximum Number Of Concurrent Instances* per state (per platform), *Maximum Number Concurrent Blends*
  (overflow transitions snap), a Tick Significance Value tied to the Significance Manager, additive "on demand"
  states ([same page](https://dev.epicgames.com/documentation/unreal-engine/animation-sharing-plugin-in-unreal-engine?lang=en-US)).
- No benchmark numbers are published; Epic staff now call it "much slower" than ISKM
  ([forum](https://forums.unrealengine.com/t/animbank-and-instanced-skinned-mesh-component/2734825)).

### 1.3 Animation Budget Allocator (numbers)

A fixed game-thread budget for skeletal mesh ticks; the least significant meshes tick less often, get interpolated, or
skip extra work ([docs](https://dev.epicgames.com/documentation/unreal-engine/animation-budget-allocator-in-unreal-engine?lang=en-US)):

| Console variable | Default | Meaning |
|---|---|---|
| `a.Budget.BudgetMs` | 1.0 | ms of game thread for all skeletal mesh work; the docs' scalability example uses 1.0 / 1.5 / 2.0 / 2.5 for view-distance levels 0 to 3 |
| `a.Budget.MaxTickRate` | 10 | slowest allowed: tick every 10th frame |
| `a.Budget.InterpolationMaxRate` | 6 | tick rate used while interpolating |
| `a.Budget.InterpolationTickMultiplier` | 0.75 | cost of an interpolated tick relative to a full one |
| `a.Budget.MaxInterpolatedComponents` | 16 | interpolated components before throttling |
| `a.Budget.MaxTickedOffsreen` | 4 | off-screen components still ticked, most significant first |
| `a.Budget.InitialEstimatedWorkUnitTime` | 0.08 ms | assumed cost of one tick before it is measured |
| `a.Budget.BudgetFactorBeforeReduceWork` | 1.5 | pressure at which "reduced work" (skip extra parts) starts |
| `a.Budget.StateChangeThrottleInFrames` | 30 | frames between throttle changes, to stop flicker between rates |

The significance formula is not documented (there is an "Auto Calculate Significance" option and a C++
`SetComponentSignificance`).

### 1.4 Significance Manager

A framework only: you register objects with a significance function (object + view transform in, float out; highest
wins across views) and a post-significance callback where you change tick rate, LOD or effects yourself
([docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/significance-manager-in-unreal-engine)). The plugin
also has an `FOrderedBudget` helper for handing the best LODs to the N closest characters
([API index](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/SignificanceManager)).

### 1.5 Update Rate Optimisation (URO) and visibility-based ticking

- `bEnableUpdateRateOptimizations` lets a mesh skip animation updates and evaluations based on visibility and screen
  size ([4.26 API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Components/USkinnedMeshComponent/bEnableUpdateRat-/index.html));
  `a.URO.ForceAnimRate 10` forces evaluation every 10th frame, and there are `a.URO.Enable`, `a.URO.DisableInterpolation`,
  `a.URO.Draw` ([console variables](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-variables-reference)).
- `AnimUpdateRateParams` has `BaseNonRenderedUpdateRate`, `MaxEvalRateForInterpolation`, an LOD-to-frame-skip map;
  a forum example sets 6 and 4 ([forum](https://forums.unrealengine.com/t/how-to-use-animupdateratetick/381159)).
  The engine's default thresholds were not found.
- Known side effects: URO can speed up apparent movement, break root motion and motion-matching rotation
  ([forum](https://forums.unrealengine.com/t/update-rate-optimization-break-the-rotation-of-motion-matching/2577470)).
- `VisibilityBasedAnimTickOption`: *AlwaysTickPose* (tick always, refresh bones only when rendered),
  *OnlyTickPoseWhenRendered*, *OnlyTickMontagesWhenNotRendered*
  ([Python API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/VisibilityBasedAnimTickOption)).

**For us**: animation rate by significance, interpolation between skipped updates, and "no pose for what is not
seen" are all CPU-side decisions for the sim worker. (Our own caution, not from a source: a person off screen whose
shadow is on screen is still seen.)

### 1.6 Skeletal mesh LOD settings

- **Screen size** is the projected diameter of the bounding sphere as a fraction of the screen's larger dimension
  (0.5 = half the screen) ([skeletal mesh LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-lods-in-unreal-engine);
  [ScreenSize](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Engine/FSkeletalMeshLODInfo/ScreenSize/index.html)).
  The formula is in section 6.
- **Bones to remove** per LOD: a hand-picked list of bones stripped at that LOD; *Bones to Prioritize* protects bones
  from over-aggressive reduction ([skeletal mesh LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-lods-in-unreal-engine)).
- **LOD hysteresis**: "used to avoid 'flickering' when on LOD boundary", applied only when going from complex to simple
  ([API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Engine/FSkeletalMeshLODInfo/LODHysteresis/index.html)).
- **Influences**: fixed 4 or 8 bone influences per vertex by platform; an "unlimited" path up to a practical 12
  (threshold 8 recommended). 8-bit bone indices allow 256 bones per section; a section is split into **chunks, one draw
  call each**, when it has too many bones ([rendering paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
- **LOD sync (MetaHuman)**: the face and hair have up to 8 LODs, the body 4; "for every two above-neck LOD changes,
  one below-neck LOD change occurs". Components are *Drive* (body, face) or *Passive* (torso, legs, feet, hair follow)
  ([controlling LODs](https://dev.epicgames.com/documentation/en-us/metahuman/controlling-metahuman-levels-of-detail-lods-in-unreal-engine);
  [LODSync](https://dev.epicgames.com/documentation/en-us/metahuman/lodsync-component-for-unreal-engine)).
  Hair's default mapping uses hair LODs 1, 3, 5, 7 for sync LODs 0 to 3
  ([LODSync](https://dev.epicgames.com/documentation/en-us/metahuman/lodsync-component-for-unreal-engine)).

### 1.7 GPU Skin Cache (compute skinning, shared by passes)

- Skinning runs in a **compute shader**; results go to vertex buffers read by a pass-through vertex factory
  ([rendering paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
  The point is that the vertices are not re-skinned for the depth, base, shadow and velocity passes of the same frame
  ([forum](https://forums.unrealengine.com/t/what-is-the-purpose-of-the-gpu-skin-cache/370993);
  [blog](https://masonstevenson-dev.github.io/posts/2024-03-12-SkinCache)).
- Each world has a memory cap, `r.SkinCache.SceneMemoryLimitInMB`, default 128 MB
  ([cvar wiki](https://indxzero.github.io/ue544cvarwiki/articles/r.skincache.scenememorylimitinmb)); filled first come
  first served, and a mesh that does not fit **falls back to vertex-shader skinning**
  ([rendering paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
- It also hosts **recompute tangents** (a triangle pass and a vertex pass, with seams at chunk borders) and is required
  for ray tracing and strand hair ([same page](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).
- An anecdote: with 50 multi-part characters, `GPUSkinCache_UpdateSkinningBatches` took 4 times longer for the merged
  mesh than for Leader Pose ([forum](https://forums.unrealengine.com/t/performance-of-set-leader-pose-component-node/2727611)).

### 1.8 Nanite for skeletal meshes (UE 5.5 onward)

- Supported: a skeletal mesh API, **one draw call per mesh**, virtual shadow maps, **instancing with animation banks**;
  "No geometry LODs. Nanite Skeletal Mesh uses animation LODs." Only opaque and masked materials; morph targets not
  supported; WPO limited ([Nanite docs](https://dev.epicgames.com/documentation/unreal-engine/nanite-virtualized-geometry-in-unreal-engine?lang=en-US)).
- Status in 2026: morph targets, grooms, cloth and translucency were unsupported as of 5.5; experimental Nanite
  translucency exists in 5.8; Epic says "good progress by Q1'27" on the rest; a user reports the mesh never picks an LOD
  other than 0, so bone-reduction LODs cannot be driven by distance
  ([forum](https://forums.unrealengine.com/t/status-of-skinned-meshes-and-metahuman-and-nanite-support/2835575)).
- No published cost numbers; anecdotes go both ways (90 to 40 fps with Nanite parts on sockets, or no loss)
  ([forum](https://forums.unrealengine.com/t/nanite-hard-surface-skelmesh-performance/1146735)); silhouettes can go
  too low-poly from some angles ([forum](https://forums.unrealengine.com/t/nanite-on-skeletal-mesh-shows-extremely-low-poly-from-certain-angles-in-ue-5-5/2573728/2)).
- **For us**: Nanite needs mesh shading or a software rasteriser in compute plus 64-bit atomics; there is no web
  equivalent today. What transfers is the idea of **clusters with their own bounds, culled on the GPU**, see 4.2.

### 1.9 Vertex animation and AnimToTexture (City Sample's far crowd)

- AnimToTexture converts animation frames into a texture that stores **either vertex data or bone data**
  ([API](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/AnimToTextureEditor/UAnimToTextureBPLibrary?lang=en-US));
  it ships as an experimental engine plugin and has broken between versions (5.4, 5.5)
  ([forum](https://forums.unrealengine.com/t/anim-to-texture-in-5-4/1980839)).
- Epic's older Vertex Animation Tool: **8 bytes per vertex per frame** for offsets plus **4 bytes per vertex per frame**
  for normals, at most 8192 vertices in one 2D texture, positions as 16-bit floats
  ([docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/vertex-animation-tool-in-unreal-engine)).
- Measured: 6,072 spectators, RTX 3070, 1080p ([80.lv](https://80.lv/articles/6-000-agents-on-one-game-thread-novel-high-performance-framework-for-gpu-driven-crowd-systems/)):

| | Skeletal meshes | VAT + hierarchical instanced static mesh |
|---|---|---|
| FPS | 28.4 | 57.3 |
| Game thread | 34.15 ms | 0.66 ms |
| Draw thread | 16.22 ms | 0.74 ms |
| GPU | 32.0 ms | 17.5 ms |
| Draw calls | 21,369 | 276 |

The mesh was about 14,000 triangles in both cases; the win is almost all CPU and draw calls.

### 1.10 MetaHuman LOD specification (the reference ladder)

Epic gives these as a guide, not exact targets
([LOD specification](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)).
The page lists **vertices, not triangles**; triangle counts per LOD are not published there.

Head:

| LOD | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Vertices | 24,000 | 12,000 | 6,000 | 2,500 | 1,300 | 560 | 270 | 130 |
| Joints | 713 | 529 | 397 | 283 | 84 | 70 | 41 | 26 |
| Skin influences per vertex | 12 | 12 | 12 | 8 | 8 | 8 | 4 | 4 |
| Animated (wrinkle) maps | yes | yes | no | no | no | no | no | no |
| Blendshapes | 669 at LOD0 only | | | | | | | |

Body (4 LODs): 30,500 / 7,600 / 3,350 / 1,507 vertices; correctives at LOD0 and 1; 8, 8, 8, 4 influences.

Hair: strands 50,000 (LOD0) and 25,000 (LOD1); cards 30,000 / 15,000 / 10,000 / 3,000 / 1,500 vertices (LOD0 to 4);
**mesh hair** 500 / 250 / 100 vertices (LOD5 to 7); facial hair strands 10,000 / 5,000, cards 15,000 / 7,000 / 3,000 /
1,000 / 500; hair physics only at LOD0 to 2.

Platforms: Mac gets **cards only**, best LOD 0; iOS/Android cards only, **best LOD 3**, 2048 textures
([same page](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans)).

**For us**: this is a credible shape for our 8 levels: joints fall from hundreds to 26, influences from 12 to 4, hair
goes strands, then cards, then a small mesh, physics stops at the third level, and the body steps once for every two
head steps. Our counts must come from Adam's own pack.

### 1.11 Merging the parts of a character

Epic's own comparison of the three modular-character methods
([docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/working-with-modular-characters-in-unreal-engine)):

| | Leader Pose | Copy Pose From Mesh | Skeletal Mesh Merge |
|---|---|---|---|
| Setup cost | min | medium | high |
| Game thread | min | high | medium |
| Render thread | high | high | low |

Example from the 4.27 docs: 3 parts × 50 characters is 150 draw calls; merged, 50
([4.27 docs](https://docs.unrealengine.com/4.27/AnimatingObjects/SkeletalMeshAnimation/WorkingwithModularCharacters)).
Merging only cuts draw calls if materials and textures are merged too, and merging at run time hitches, so it is done
at load or customisation time ([forum](https://forums.unrealengine.com/t/how-to-merge-skeletal-meshes/575983/6)).

---

## 2. Unity

- **Unity's Animation Instancing** (2018): SkinnedMeshRenderer cannot be instanced because skinning was on the CPU;
  baking animations into an "Animation Texture" and skinning on the GPU let them spawn **"five or six times as many
  characters"** ([Unity blog](https://blog.unity.com/engine-platform/animation-instancing-for-skinnedmeshrenderer)).
- **Community bakers**: 10,000 animated characters in 22 draw calls with a baked "animation map" and GPU instancing
  ([unitycoder](https://github.com/unitycoder/Render-Crowd-Of-Animated-Characters)).
- **VAT memory runs away; bone baking does not**: 5,000 vertices × 100 frames is a 6 MB texture in 32-bit RGB; with
  many animations × many characters the cost "starts to get extreme"; moving to baked bones shared by every character on
  the same skeleton took them from 1,000 character draw calls to 20 and RAM from 20 GB to 500 MB
  ([Zugalu case study](https://unity.com/resources/zugalu-entertainment-thrive-heavy-lies-the-crown)).
- **Entities Graphics (DOTS) skinning**: compute-shader deformation by default; vertex-shader linear blend skinning is
  "not encouraged", dense 4 bones only, no blend shapes, no motion vectors; **no frustum or occlusion culling of the
  deformation work**, and render bounds do not follow the pose
  ([docs 1.3](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.3/manual/mesh_deformations.html)).
  Batch setup has overhead that can make it slower than GameObjects when little is batched
  ([performance](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.2/manual/entities-graphics-performance.html)).
- **Latios Kinemation** (community DOTS animation): skinning through storage buffers (slow on some Mali/PowerVR, fine on
  Adreno), **vertex-accurate frustum culling** from a bake of which vertices each bone moves, dual-quaternion skinning,
  blend shapes, ACL-compressed clips, LOD crossfade; "culling optimization alone can double framerates" on some projects
  ([docs](https://github.com/Dreaming381/Latios-Framework-Documentation/blob/main/Kinemation%20Animation%20and%20Rendering/README.md)).
- **LOD crossfade (URP/HDRP)**: Fade Mode *Cross Fade* sets the `LOD_FADE_CROSSFADE` keyword and a blend factor in
  `unity_LODFade`; either a *Fade Transition Width* per LOD (for example 40% of the LOD's range) or *Animate
  Cross-fading* with one duration (`LODGroup.crossFadeAnimationDuration`), which is more noticeable when nothing moves.
  SpeedTree assets morph vertices instead ([Unity manual](https://docs.unity.com/en-us/engine/current/manual/analysis/graphics-performance-profiling/lod/lod-group/lod-transitions-lod-group)).
  URP offers Bayer or blue-noise dither patterns
  ([API](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.0/api/UnityEngine.Rendering.Universal.LODCrossFadeDitheringType.html)).
  The keyword doubles the variants of each shader that supports it
  ([community write-up](https://scrapbox.io/unishader/LOD_Crossfade_%E5%AF%BE%E5%BF%9C_Shader)). Unity does not publish
  the runtime cost.
- **LOD bias**: `QualitySettings.lodBias` scales every LOD Group's thresholds, minimum 0.1
  ([API](https://docs.unity3d.com/ScriptReference/QualitySettings-lodBias.html)).

---

## 3. Other engines' public talks

- **Anvil (Assassin's Creed Unity)**: 40 real AIs and 120 high-resolution models, 10,000 crowd NPCs on screen; a pool
  that swaps low-res NPCs for high-res ones "without the player noticing"; a simple brain for the thousands
  ([GDC 2015](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s)). The same generation's GPU-driven
  pipeline (Haar and Aaltonen, SIGGRAPH 2015) culls on the GPU in **two passes** against last frame's depth, because
  disocclusion otherwise loses objects ([HPG 2016 paper citing it](https://diglib.eg.org/bitstream/handle/10.2312/hpg20161189/023-031.pdf)).
- **Glacier (Hitman)**: Absolution: 1,200 characters per zone, 500 on screen, 30 fps on PS3/360
  ([GDC 2012](https://gdcvault.com/play/1015315/Crowds-in-Hitman)). Hitman 2: 1,700 per level, 700 on screen; AI every
  frame, **animation asynchronous and time-sliced over several frames**, with less slicing near the camera
  ([Intel/IOI GDC 2019](https://www.intel.com/content/dam/develop/external/us/en/documents/06-create-a-scalable-and-destructible-world-in-hitman2-807276.pdf),
  per the search summary; the deck was too large to fetch).
- **id Tech (Doom Eternal)**: skinning runs in a **compute pass before any drawing**, writing skinned vertices to a
  buffer that the vertex shaders read as a static mesh, so there are fewer shader permutations and no repeated skinning
  per pass; dynamic geometry writes motion vectors in the depth pre-pass
  ([Simon Coenen's frame study](https://simoncoenen.com/blog/programming/graphics/DoomEternalStudy)). The SIGGRAPH 2020
  deck also covers geometry caches and **bone-matrix quantisation** to cut the position stream's data rate
  ([deck](https://advances.realtimerendering.com/s2020/RenderingDoomEternal.pdf), per the search summary).
- **Frostbite**: Wihlidal's "Optimizing the Graphics Pipeline with Compute" lists **pre-skinning reused between
  passes and frames**, plus cluster and per-triangle culling in compute
  ([GDC 2016](https://gdcvault.com/play/1023109/Optimizing-the-Graphics-Pipeline-With);
  [slides](https://www.slideshare.net/gwihlidal/optimizing-the-graphics-pipeline-with-compute-gdc-2016)).
- **Northlight (Alan Wake 2)**: GPU-driven rendering with mesh shaders, meshlets culled, occlusion culling "down to a
  single-pixel precision" with everything as an occluder ([Remedy](https://remedygames.com/article/how-northlight-makes-alan-wake-2-shine));
  a new skinning system that runs entirely on the GPU, used at large scale for vegetation
  ([GDC 2024](https://gdcvault.com/play/1034310/Large-Scale-GPU-Based-Skinning)); they rewrote "the whole geometry
  rendering pipeline, starting from material definition to culling and rasterizing triangles"
  ([interview](https://wccftech.com/alan-wake-2-dev-talks-integration-of-mesh-shaders-dlss-3-5-explains-work-graphs-importance-in-future-games/)).
- **RE Engine (Capcom)**: bindless to cut CPU load; refitting ray-tracing structures for skinned meshes adds GPU cost
  ([RE:2023](https://docswell.com/s/CAPCOM_RandD/524Y6M-RE2023)); moved from multi-draw-indirect with GPU occlusion
  culling to a meshlet pipeline ([REAC 2025](https://enginearchitecture.org/downloads/REAC_2025_Capcom.pdf)).
- **Saber Swarm engine (World War Z)**: separate paths for close-up/mid-range zombies and a "far-plane swarm"
  ([GDC 2019 talk](https://gdcvault.com/play/1025817/Advanced-Graphics-Techniques-Tutorial-High)); 500 to over 1,000
  zombies on screen depending on the report ([Wccftech](https://wccftech.com/next-gen-consoles-run-the-swarm-engine-amazingly-could-render-a-lot-more-than-wwzs-1k-zombies/));
  a 2025 Saber talk contrasts the swarm's cheap throughput with the CPU cost of frequent instance-data updates
  ([REAC 2025](https://enginearchitecture.org/downloads/REAC_2025_Saber.pdf), per the search summary).
- **Activision (Call of Duty)**: forward+ mixed with visibility-buffer rendering, all tied to variable-rate shading
  ([abstract](https://research.activision.com/publications/2021/09/geometry-rendering-pipeline-architecture)).
- **Asobo (A Plague Tale)**: Requiem shows up to 300,000 rats, 60 times the first game
  ([GamesRadar](https://gamesradar.com/a-plague-tale-requiem-will-have-300000-rats-sixty-times-more-than-the-first-game));
  in Innocence, a frame study found 4 rat LODs and instancing only at the last one
  ([80.lv](https://80.lv/articles/dissecting-a-plague-tale-innocence/)).
- **AMD "March of the Froblins" (2008)**: the whole crowd simulated, animated and rendered on the GPU, with LOD sorted on
  the GPU via stream-out into tessellated, conventional and simplified groups
  ([slides](https://drivers.amd.com/misc/siggraph_asia_08/GPUTesselationForDetailedAnimatedCrowds_SLIDES.pdf)).
- **NVIDIA GPU Gems 3, "Animated Crowd Rendering"**: about 10,000 characters at 30 fps on a GeForce 8800 GTX; 9,547 at
  34 fps in 160 instanced draws instead of 59,726; each bone matrix in **3 texels** with translation in `w`; CPU picks LOD
  per instance at 20, 60 and 100 character radii; up to 4 weights; variety from instanced sub-meshes (heads, armour);
  the sample was fill-bound ([chapter](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html)).
- **Decima and Snowdrop**: no public talk on GPU skinning or crowd LOD was found in this pass.

---

## 4. GPU-driven rendering for skinned meshes: the techniques

### 4.1 Skin once per frame, share with every pass

Done by Unreal (Skin Cache), Doom Eternal, Frostbite and Unity Entities Graphics (sources in 1.7, 2, 3). Why it
matters more for us: on a tile-based GPU every render pass runs its vertex stage over all its geometry and writes the
binned result to memory (Apple: the vertex stage "transforms and bins your geometry into screen-aligned, tiled vertex
buffers" [WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)), so skinning in the vertex shader is
paid again in the depth pass, each shadow cascade and the main pass.

Rough arithmetic (mine, from the MetaHuman table): one LOD0 person is about 30,500 body + 24,000 head vertices, about
55,000. Skinned position, normal and tangent at 32 bytes per vertex is about 1.7 MB per character per frame, and twice
that if last frame's positions are kept for motion vectors. That matches the order of Unreal's measured 2.7 MB per
MetaHuman (1.1). Ten near people at LOD0 are about 17 to 35 MB of skinned buffers; skinning them in each of three
passes is about 1.6 million vertex skinnings a frame, against about 0.55 million if skinned once.

### 4.2 Culling skinned meshes and clusters

- The bound has to follow the pose. three.js computes a SkinnedMesh's bounding sphere **once, lazily, by a full CPU
  skinning pass**, and never again unless the app calls it
  ([SkinnedMesh.js](https://github.com/mrdoob/three.js/blob/dev/src/objects/SkinnedMesh.js)); Unity's Entities Graphics
  render bounds do not follow deformation ([docs](https://docs.unity3d.com/Packages/com.unity.entities.graphics@1.3/manual/mesh_deformations.html)).
  Kinemation bakes which vertices each bone moves to get vertex-accurate bounds from the bone transforms
  ([docs](https://github.com/Dreaming381/Latios-Framework-Documentation/blob/main/Kinemation%20Animation%20and%20Rendering/README.md)).
  A cheap, exact-enough method for us: per bone, a box of the vertices it moves (baked once in the pack); per frame,
  the union of transformed bone boxes, computed in Rust with the pose.
- **Cluster (meshlet) culling** of skinned meshes is what Nanite skeletal, Alan Wake 2 and RE Engine's meshlet path do
  (sections 1.8 and 3). On the web it needs WebGPU compute to cull clusters and write the surviving index ranges or
  instance lists for an indirect draw.

### 4.3 Two-phase Hi-Z occlusion culling

Test each object against last frame's depth pyramid, draw what passes, rebuild the pyramid, then retest only what
failed and draw what is now visible; it needs two indirect draws plus the culling and copy steps
([blog](https://hannomalie.github.io/posts/2017-11-25-culling-part-1.html); origin in Haar and Aaltonen 2015 per
[HPG 2016](https://diglib.eg.org/bitstream/handle/10.2312/hpg20161189/023-031.pdf)). It needs GPU-written draw counts:
WebGPU only (WebGL2 would have to read results back to the CPU, which our rule 6 forbids in the frame loop).

### 4.4 Visibility buffer

Activision mixes forward+ for "deformable geometry and complex vertex formats" with a visibility buffer for dense simple
meshes (from the [abstract](https://research.activision.com/publications/2021/09/geometry-rendering-pipeline-architecture);
the exact split is from an unverified summary). For crowds the value is that skinned geometry is rasterised once to IDs
and shaded once per pixel. Not practical in WebGL2 (no way to fetch skinned vertices by triangle ID without a
skinned-vertex buffer); possible in WebGPU after compute skinning.

### 4.5 Indirect draws and multi-draw indirect

WebGPU has `drawIndirect` and `drawIndexedIndirect` in core. Multi-draw-indirect is Chrome-only, experimental, behind
`chrome://flags/#enable-unsafe-webgpu`, requested as `chromium-experimental-multi-draw-indirect`
([Chrome 131](https://developer.chrome.com/blog/new-in-webgpu-131)), seen on 0.03% of surveyed browsers
([web3dsurvey](https://web3dsurvey.com/webgpu/features/chromium-experimental-multi-draw-indirect/platform/Chromium%20OS)),
and still not shipped as of the Chrome 151-152 notes
([Chrome 151-152](https://developer.chrome.com/blog/new-in-webgpu-151-152)). So in practice: **one indirect draw per
(mesh, LOD, material) bucket**, with a compute pass writing that bucket's `instanceCount` and a compacted instance list.
Bindless is not in WebGPU; texture arrays stand in.

### 4.6 Bone matrices: where they live

| Store | Size limits | Notes |
|---|---|---|
| Uniform block (WebGL2) | 16,384 bytes on about 95% of Macs and 98% of Safari reports ([web3dsurvey](https://web3dsurvey.com/webgl2/parameters/MAX_UNIFORM_BLOCK_SIZE)) | 256 4×4 or 341 3×4 matrices per block: fine for one LOD7 head, not for a crowd, and not for a MetaHuman LOD0 face (713 joints) |
| Plain uniforms (WebGL2) | `MAX_VERTEX_UNIFORM_VECTORS` about 1024 on Mac/Safari ([web3dsurvey](https://web3dsurvey.com/webgl2/parameters/MAX_VERTEX_UNIFORM_VECTORS)) | same order as above |
| Float data texture (WebGL2) | `MAX_TEXTURE_SIZE` ≥ 16,384 on 92% of Macs, 99% of Safari ([web3dsurvey](https://web3dsurvey.com/webgl2/parameters/MAX_TEXTURE_SIZE)) | three.js today: one square RGBA32F texture per skeleton, **4 texels per matrix**, side rounded up to a multiple of 4 ([Skeleton.js](https://github.com/mrdoob/three.js/blob/dev/src/objects/Skeleton.js)). GPU Gems 3 uses **3 texels** (3×4, translation in `w`) ([chapter](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html)). A crowd puts all skeletons in one texture with a per-instance offset |
| Storage buffer (WebGPU) | 128 MiB per binding, 8 per stage by default ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits)) | readable from vertex shaders, but only as read-only storage ([WebGPU spec, bind group layout rules](https://www.w3.org/TR/webgpu/#dom-gpudevice-createbindgrouplayout)); storage-buffer vertex pulling can be slower than vertex buffers on older devices ([webgpufundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-storage-buffers.html)) |

### 4.7 Dual quaternions

A unit dual quaternion is 8 floats against 12 for a 3×4 matrix. Dual-quaternion skinning cost "7 more vertex shader
instructions" than linear blending in Kavan's implementation, and 29 more to support scale and shear
([Kavan et al.](https://users.cs.utah.edu/~ladislav/dq/)). It removes the collapsing "candy wrapper" at twisting joints.
Whether Adam's rig wants it is Adam's call; the transport saving (8 vs 12 floats per bone) is ours.

### 4.8 Animation data formats

- Raw: 10 floats per bone per sample (rotation 4, translation 3, scale 3). Across CMU, Paragon and Fortnite, only
  **7.7 to 18.8% of sub-tracks are actually animated**; the rest are constant or default. Average clip has about 44,
  125 and 188 tracks; median compressed clip 10 to 16 KB
  ([ACL, animation data in numbers](https://nfrechette.github.io/2020/08/09/animation_data_numbers)).
- ACL compresses about 20:1 against about 9 to 11:1 for UE4's codec on Paragon
  ([Paragon results](https://nfrechette.github.io/2017/12/05/acl_paragon)), with faster decompression
  ([Fortnite results](https://nfrechette.github.io/2019/01/25/compressing_fortnite_animations)). ACL is C++; whether to
  port its ideas or use a Rust crate is a question for the sim worker.
- Quantised rotations: "smallest three" stores the index of the largest component in 2 bits and the other three in
  [-0.707, 0.707] at 9 bits each, **29 bits per rotation** instead of 128
  ([Gaffer on Games](https://gafferongames.com/post/snapshot_compression/)). 10 bits each fits in 32 bits.
- Half floats (my arithmetic): a half has a 10-bit mantissa, so in the range 1 to 2 m the step is about 1 mm and from 2
  to 4 m about 2 mm. Bone translations stored relative to the character's root are fine in half for middle and far
  LODs and borderline at LOD0; rotations in half are about 0.1% error, a millimetre at a 1 m lever. Babylon's baker has
  a half-float option for exactly this ([d.ts](https://app.unpkg.com/@babylonjs/core@9.18.0/files/BakedVertexAnimation/vertexAnimationBaker.d.ts)).
- VAT vs bone textures: VAT is per vertex per frame (8 + 4 bytes in Epic's tool), bones are per bone per frame and
  shared across every mesh on the skeleton (1.9 and 2). With 8 LODs of different vertex counts and clothing variants,
  **bone textures win**: one baked clip serves every LOD, garment and body.

### 4.9 Interpolating baked clips

GPU Gems 3 bakes per-frame matrices and does not interpolate
([chapter](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html)). Options: fetch two frames with
`texelFetch` and blend in the shader (works everywhere); or rely on hardware linear filtering of float textures, which
needs `OES_texture_float_linear`, present on 89% of Mac reports but only 62% of Safari reports
([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/OES_texture_float_linear)) and blends matrices linearly (shrinks
rotations). Storing quaternions and normalising after the blend (nlerp) is the cheap, correct form.

### 4.10 Sharing animation between instances

- Unreal: per-state leader poses (1.2); UE 5.8: animation banks read by instanced skinned meshes (1.1).
- three.js thread: 300 characters at 25 bones = 7,500 Object3Ds of hierarchy updates; sharing one skeleton per
  (animation, time) reached **1,000 animated meshes at 60 fps** on an old laptop; throttling every 4 frames looked fine,
  every 12 looked choppy; an instanced demo with animation LOD reached 2,000 at 144 fps, then became GPU-bound
  ([three.js forum](https://discourse.threejs.org/t/optimization-of-large-amounts-100-1000-of-skinned-meshes-cpu-bottlenecks/58196)).
- Unity: baked bones shared by every character on the skeleton (Zugalu, section 2).

---

## 5. Browser reality

### 5.1 WebGL2

- **No compute and no indirect draws.** The WebGL 2.0 Compute draft is marked obsolete; the working group stopped
  extending WebGL to focus on WebGPU ([Khronos](https://registry.khronos.org/webgl/specs/latest/2.0-compute/)).
- **Instancing is core** in WebGL2 (`drawArraysInstanced`, `vertexAttribDivisor`); `ANGLE_instanced_arrays` is the
  WebGL1 extension for the same thing.
- **`WEBGL_multi_draw`**: Chrome 99.9%, Safari 99.99%, Firefox 5% ([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/WEBGL_multi_draw)).
  three.js' BatchedMesh uses it with a slower fallback ([docs](https://threejs.org/docs/pages/BatchedMesh.html)); the
  instanced multi-draw calls are reported not to work on Firefox
  ([forum](https://discourse.threejs.org/t/why-did-the-performance-worsen-significantly-when-i-used-multidrawinstances-in-batchedmesh/78581)).
- **Transform feedback** can do "skin once, draw many" in WebGL2: skin into a buffer with rasteriser discard, then draw
  depth, shadow and main from it as a static mesh. On Apple, ANGLE's Metal backend **emulates** transform feedback by
  writing to storage buffers from the vertex shader ([ANGLE commit](https://chromium.googlesource.com/angle/angle/+/1618174f833943eb9c90733990eb4adc7e46dfd4)).
  No published skinning measurements were found; this must be measured on the M3 before it is relied on. Another
  WebGL2 route (not from a source; a known GPGPU pattern) is skinning into a float render target, one texel per vertex,
  read back by `texelFetch` in later passes.
- **Limits that matter on Apple** (web3dsurvey): uniform block 16 KB, about 1024 vertex uniform vectors, 16,384 textures
  (tables in 4.6). MDN's "safe everywhere" minimums are lower (for example 4 vertex texture units, 4096 texture size)
  ([MDN best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)).
- **`EXT_disjoint_timer_query_webgl2`**: Mac 61%, Safari 1.1% ([web3dsurvey](https://web3dsurvey.com/webgl2/extensions/EXT_disjoint_timer_query_webgl2)).
  GPU timing of crowd passes in WebGL2 works in Chrome on the Mac, not in Safari.
- Blocking calls (`getError`, `get*Parameter`, `readPixels` to CPU) flush and round-trip to the GPU process; use fences
  for async readback ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)).

### 5.2 WebGPU as shipped (Chrome and Safari, 2025-2026)

- **Where**: Chrome (since 113), Safari 26 on macOS Tahoe, iOS/iPadOS/visionOS 26, Firefox on some platforms
  ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers);
  [WebKit, Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). `navigator.gpu` in Safari needs
  macOS Tahoe or later ([WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=299237), per the search summary).
- **Compute**: yes, everywhere WebGPU ships.
- **Indirect draws**: `drawIndirect` and `drawIndexedIndirect` yes; **multi-draw-indirect no** (Chrome flag only, 4.5).
- **Timestamp queries**: 98.9% overall, Safari 94.6% ([web3dsurvey](https://web3dsurvey.com/webgpu/features/timestamp-query));
  Chrome quantises to 100 µs ([Chrome 120](https://developer.chrome.com/blog/new-in-webgpu-120)) and has them inside
  passes since 121 ([Chrome 151-152 list](https://developer.chrome.com/blog/new-in-webgpu-151-152)).
- **f16 in shaders**: 94% overall, Safari 99.98% ([web3dsurvey](https://web3dsurvey.com/webgpu/features/shader-f16));
  Chrome since 120 ([Chrome 120](https://developer.chrome.com/blog/new-in-webgpu-120)). Half-precision bone math and
  skinned outputs are available on the M3 in both browsers.
- **Subgroups**: Chrome since 134 ([Chrome 134](https://developer.chrome.com/blog/new-in-webgpu-134)); 68% overall,
  **Safari 3.5%** ([web3dsurvey](https://web3dsurvey.com/webgpu/features/subgroups);
  [caniuse](https://caniuse.com/wf-webgpu-subgroups)). Any culling or compaction kernel needs a non-subgroup path.
- **Storage buffers in vertex shaders**: yes, read-only, 8 per stage by default; 128 MiB per binding
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits)).
- **Other recent Chrome additions useful here**: transient attachments (146; tile memory only on TBDR), immediates
  (push-constant-like data, 149-150), primitive index in WGSL (142), compatibility mode on OpenGL ES 3.1 (146)
  ([Chrome 151-152 list](https://developer.chrome.com/blog/new-in-webgpu-151-152)).
- **Not on the web**: mesh shaders (the M3 has them in hardware, [Apple](https://www.apple.com/newsroom/2023/10/apple-unveils-m3-m3-pro-and-m3-max-the-most-advanced-chips-for-a-personal-computer/)),
  bindless, 64-bit atomics for a Nanite-style software rasteriser.

### 5.3 Workers, OffscreenCanvas, shared memory, wasm

- **OffscreenCanvas WebGL in workers**: Safari 17 on Sonoma / iOS 17 and later; Ventura lacks it, and WebGL in a
  *nested* worker failed on Safari 17 ([WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=183720);
  [nested-worker bug](https://bugs.webkit.org/show_bug.cgi?id=266825)). Feature-detect inside the worker.
- **SharedArrayBuffer and Atomics** need cross-origin isolation: COOP `same-origin` and COEP `require-corp` or
  `credentialless`; check `self.crossOriginIsolated`
  ([web.dev COOP/COEP](https://web.dev/articles/coop-coep);
  [guide](https://web.dev/articles/cross-origin-isolation-guide)). This is what lets the sim worker write poses straight
  into memory the render thread uploads from, with no copy and no `postMessage` per frame.
- **wasm SIMD (128-bit)**: Chrome 91, Firefox 89, Safari 16.4; Baseline widely available
  ([Emscripten](https://emscripten.org/docs/porting/simd.html);
  [web-features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-simd)). **Relaxed SIMD**: Chrome
  and Firefox yes, **Safari no** ([caniuse](https://caniuse.com/wf-wasm-simd-relaxed)). Pose blending, local-to-model
  matrix chains and bound unions are 4-wide float work that fits plain SIMD.

### 5.4 Apple Silicon specifics

- **TBDR**: the GPU bins all of a pass's geometry into tiles, keeps the tile in on-chip memory, and writes only the
  result ([Apple](https://developer.apple.com/documentation/metal/tailor-your-apps-for-apple-gpus-and-tile-based-deferred-rendering)).
- **Hidden-surface removal** shades only visible pixels when fragments are opaque. Alpha blending and alpha testing make
  fragments non-opaque; fragments from shaders with `discard` or that write depth are "feedback" fragments; Apple's
  order is **opaque, then feedback, then translucent**, and order within opaque does not matter. With HSR at its best, a
  depth pre-pass gains nothing and costs a second geometry pass ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)).
- **Vertex cost**: the vertex stage bins every pass's geometry into tiled vertex buffers in memory; often its cost is
  "almost entirely hidden" by the previous pass's fragment work, unless dependencies create bubbles
  ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)). Heavy vertex skinning repeated per pass eats
  that overlap.
- **Bandwidth**: load and store actions "consume the majority of your app's system bandwidth"; use clear loads, avoid
  storing what is not read later, keep MSAA and depth memoryless where possible ([same talk](https://developer.apple.com/videos/play/wwdc2020/10632)).
- **Other tile GPUs agree**: on Mali, `discard` and alpha-to-coverage force late Z and switch off forward pixel kill
  ([Arm](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus));
  PowerVR says "do not use discard" ([Imagination](https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html)).
- **M3**: Dynamic Caching (registers and local memory allocated as used), hardware mesh shading and ray tracing
  ([Apple newsroom](https://www.apple.com/newsroom/2023/10/apple-unveils-m3-m3-pro-and-m3-max-the-most-advanced-chips-for-a-personal-computer/);
  [tech talk](https://developer.apple.com/videos/play/tech-talks/111375/)). Dynamic Caching makes register-heavy
  skinning shaders less punishing for occupancy than on older Apple GPUs.
- **Safari vs Chrome**: Safari's WebGL runs on Metal through ANGLE since Safari 15
  ([WebKit](https://webkit.org/blog/11989/new-webkit-features-in-safari-15/)). Chrome's WebGL also uses ANGLE; one
  Chromium engineer's 2023 measurement was about 105 fps on ANGLE/Metal against 120 on ANGLE/OpenGL, with time lost in a
  back-pressure fence ([WebKit bug 255987](https://bugs.webkit.org/show_bug.cgi?id=255987), per the search summary), and
  a game developer reported ANGLE Metal much slower on Apple Silicon
  ([ANGLE group](https://groups.google.com/g/angleproject/c/fzOgBCPtpnU)). For WebGPU, Chrome uses Dawn
  ([Dawn](https://dawn.googlesource.com/dawn)) and Safari its own WebKit implementation. Check `chrome://gpu` for the
  backend in use before comparing numbers.

### 5.5 Large crowds in browsers, with numbers

| Example | What | Numbers |
|---|---|---|
| three.js forum, "One draw call, massive crowd" | merged simple figure, one InstancedMesh, LOD in the vertex shader, updates spread over frames | up to 100,000 people, under 2 ms GPU and about 0.1 ms CPU on the author's machine ([forum](https://discourse.threejs.org/t/one-draw-call-massive-crowd-performance-engineering-in-three-js/89928)) |
| InstancedMesh2 (`@three.ez/instanced-mesh`) | per-instance skinning, LOD and shadow LOD, BVH frustum culling | demo of 3,000 skinned instances; 20,000 reported ([repo](https://github.com/agargaro/instanced-mesh); [Reddit](https://www.reddit.com/r/threejs/comments/1hw39vs/20k_skinned_instances_using_instancedmesh2_library/)) |
| three.js skinned meshes, shared skeletons | 1,000 at 60 fps; instanced + animation LOD 2,000 at 144 fps | ([forum](https://discourse.threejs.org/t/optimization-of-large-amounts-100-1000-of-skinned-meshes-cpu-bottlenecks/58196)) |
| luma.gl GPU-animated crowd | shared GPU model, one instanced draw per source primitive | 100 characters in 19 instanced draws instead of 1,900; 100 is a demo cap ([docs](https://luma.gl/docs/api-reference/gltf/gltf-animated-crowd), per the search summary; the page returned 404 when fetched) |
| Babylon.js baked vertex animation | VAT read by the vertex shader, per-instance animation parameters | no published large benchmark; half-float option ([docs](https://doc.babylonjs.com/features/featuresDeepDive/animation/baked_texture_animations)) |
| WebGPU compute-skinned crowd | | **no published benchmark found** |

None of these has hair, simulated clothing or face rigs. Everything with fidelity close to ours is in native engines.

---

## 6. Pop-free transitions

### 6.1 Screen-size LOD selection

Unreal's `ComputeBoundsScreenSize`: take the larger of half the projection matrix's two diagonal scale terms, multiply
by the bounding-sphere radius, divide by distance (at least 1), and double it, giving the sphere's projected diameter
as a fraction of the screen ([API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ComputeBoundsScreenSize);
[forum copy of the body](https://forums.unrealengine.com/t/screen-size-of-a-mesh/41211/12)). At run time the squared
radius is compared to avoid a square root ([API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ComputeBoundsScreenRadiusSquared)).
In plain terms: `screenSize ≈ cot(fov/2) · radius / distance`, compared against each LOD's threshold. It is
independent of resolution, so a preset's render scale does not move LODs unless we want it to.

### 6.2 Hysteresis

Unreal applies its `LODHysteresis` only when going to a simpler LOD
([API](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Engine/Engine/FSkeletalMeshLODInfo/LODHysteresis/index.html)).
A third-party guide cites 0.02 (2% of the screen) as enough to stop oscillation
([bugnet](https://bugnet.io/blog/fix-unreal-skeletal-mesh-lod-popping-artifacts)). The Animation Budget Allocator adds
hysteresis in time: rates may change only every 30 frames (1.3). For a person walking toward the camera, a band in
screen size plus a minimum time between switches keeps one person from switching back and forth.

### 6.3 LOD bias per preset

- Unreal's scalability files set `r.SkeletalMeshLODBias` 2, 1, 0, 0 and `r.ViewDistanceScale` 0.4, 0.6, 0.8, 1.0 for
  levels 0 to 3 in one version ([gist](https://gist.github.com/AltimorTASDK/2c59a9f2a69ede0c3ea2c17da0d4830b); see the
  [official reference](https://dev.epicgames.com/documentation/en-us/unreal-engine/scalability-reference-for-unreal-engine));
  the animation budget scales 1.0 to 2.5 ms over the same levels (1.3).
- MetaHuman caps the best LOD per platform (mobile starts at LOD3, Mac uses hair cards only) (1.10).
- Unity: one global `lodBias` multiplier, minimum 0.1 (section 2).

### 6.4 Dithered crossfades and temporal dither with TAA

- **Method** (Cesium for Unreal): both LODs are drawn during the fade; each discards pixels where a screen-space noise
  value is below a ramping threshold; the incoming one **inverts the dither** so the two cover each pixel exactly once;
  with TAA the noise changes each frame and accumulates into something like translucency; default fade 0.5 s
  ([Cesium](https://cesium.com/blog/2022/10/20/smoother-lod-transitions-in-cesium-for-unreal/)).
- **Cost on a desktop GPU**: no overdraw, sorting or extra lighting compared with translucency, but **both LODs are
  drawn for the whole fade**, and many fades at once spike draw calls and uniform updates
  ([Cesium](https://cesium.com/blog/2022/10/20/smoother-lod-transitions-in-cesium-for-unreal/)). Unreal users report
  frame-rate drops from extra overdraw in fade regions ([forum](https://forums.unrealengine.com/t/dithered-lod-transition-on-grass-drops-frame-rate/404938/3)).
- **Cost on tile GPUs (our M3)**: masking "is far more expensive on current mobile GPUs" because their overdraw
  removal cannot know visibility until the pixel shader runs
  ([Unreal forum](https://forums.unrealengine.com/t/why-is-dithering-between-lod-transitions-is-so-performance-costly-on-mobile/69077));
  on Apple, a shader with `discard` produces feedback fragments that must be drawn after all opaques for HSR to keep
  working ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)); on Mali, one incompatible draw can
  turn off the fragment pre-pass for the rest of the tile
  ([Arm](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/immortalis-g925-the-fragment-prepass)).
- **What this means for us** (my conclusions from the above):
  1. Only people *in a fade* use the dithering pipeline. Everyone else stays on an opaque pipeline with no `discard`
     compiled in, so HSR keeps working for them. This means two pipeline variants per material, compiled at load.
  2. Fading people are drawn after all opaque people, in their own bucket.
  3. Fades are short (Cesium uses 0.5 s; at 120 fps that is 60 frames of double drawing) and capped in number per
     frame, like Unreal's cap on concurrent blends (1.2). Overflow switches wait a frame or two.
  4. Our TAA (if the preset has it) hides the dither; on presets without TAA a blue-noise pattern fixed to screen
     space reads better than Bayer (Unity offers both, section 2).
  5. Shadows: switch the shadow LOD with no fade, at a moment the main view is fading; shadow pop at distance is
     rarely seen. (Suggestion, not from a source.)
  6. A fade-free alternative for some steps is a morph between LODs (Unity's SpeedTree mode does this) which stays
     opaque; it needs matching vertex correspondences, so it would be an Adam pack feature.
- **Animation pops are a separate problem**: rate changes need interpolation between updates (URO and the budget
  allocator both interpolate), and hydrate/dehydrate switches need the same clip time on both sides (Epic's 5.8 crowd
  demo synchronises playback, 1.1). Every 4 frames was acceptable and every 12 choppy in the three.js test (4.10).

---

## 7. What fits where

### What we can do in WebGL2 (every preset)

- **Instanced far people from bone textures**: one draw per (mesh, LOD, material) with per-instance data (skeleton
  offset, clip, time, tint), bones baked per clip into one RGBA32F texture (3 texels per bone, `texelFetch`, two frames
  blended in the shader, quaternion or 3×4 form). Shared by every LOD and garment on the same skeleton.
- **Near people skinned in the vertex shader** from a per-frame bone texture written by the sim (one upload of all live
  skeletons per frame via `texSubImage2D`), capped to a handful at LOD0 and LOD1.
- **Fewer passes over skinned geometry**: lower LODs or no shadows for crowds in shadow passes; per-pass LOD bias.
  Optionally, transform-feedback "skin once" for the nearest few, only if a measurement on the M3 in both browsers shows
  it beats re-skinning.
- **Multi-draw** (`WEBGL_multi_draw`) to cut draw-call overhead in Chrome and Safari, with a fallback for Firefox.
- **Crossfades** with a separate dithering pipeline only for people mid-fade, drawn after the opaque ones; hysteresis
  in screen size and time.
- **LOD from screen size** with a per-preset bias and a per-level count cap.
- **GPU timing** with `EXT_disjoint_timer_query_webgl2` in Chrome on the Mac only (not Safari).

### What needs WebGPU (High/Ultra, feature-detected, plain version kept)

- **Compute skinning once per frame**, shared by depth, every shadow cascade, the main pass and motion vectors (the
  Skin Cache / Doom Eternal pattern), with f16 outputs where precision allows.
- **GPU culling and compaction**: frustum and two-phase Hi-Z occlusion per person and per cluster, writing compacted
  instance lists and `instanceCount` for one `drawIndirect` per bucket (no multi-draw-indirect on the web yet).
- **Skinned clusters** (meshlet bounds updated from bone boxes), and a visibility-buffer pass for crowds if the GPU
  budget ever needs it.
- **Storage-buffer bone palettes** (128 MiB bindings) for the many-joint face rig at LOD0 to LOD2 (hundreds of joints
  exceed WebGL2's 16 KB uniform blocks; textures would also work).
- **Hair strands** at the nearest level (strand simulation and rendering are compute work); cards and meshes below
  that stay WebGL2.
- **Timestamp queries** for per-pass crowd cost in both Chrome and Safari.
- Not available even on WebGPU: mesh shaders, bindless, multi-draw-indirect (Chrome flag only), subgroups in Safari.

### What belongs in wasm workers (Rust, every preset)

- **The crowd's LOD and representation decisions**: significance, screen size, level caps, hysteresis, which people
  are "hydrated", and the synchronised clip time at each switch (the Mass LOD and Significance Manager jobs).
- **Animation sampling and blending** for near people, with an update rate per level and a fixed ms budget, in the
  spirit of the Animation Budget Allocator (1.0 ms default, rates down to every 10th frame, interpolation in between).
- **Shared poses**: one evaluation per (clip, time bucket) reused by every far person in that bucket, with a few
  random offsets per state so the crowd is not in step.
- **Local-to-model matrix chains** for all live skeletons with wasm SIMD, written into a SharedArrayBuffer the render
  thread uploads as one texture (or one storage buffer) per frame: no allocation, no copies, no readback.
- **Per-person bounds** from per-bone boxes for culling, and the frustum cull itself on WebGL2 presets.
- **Clip decompression** (ACL-style constant/default track stripping and quantised rotations) at load or per chunk.
- **Cloth and hair simulation for the nearest people** if it runs on the CPU (each a fixed cap per preset).

### Numbers to plan with

| Thing | Number | Source |
|---|---|---|
| Real people near vs crowd on screen | 40 AI / 120 hi-res / 10,000 crowd (AC Unity); ~8 full actors (City Sample) | 3, 1.1 |
| Animation CPU budget | 1.0 ms default, 1.0 to 2.5 ms by preset | 1.3 |
| Slowest animation rate | every 10th frame; every 4th looked fine, every 12th choppy | 1.3, 4.10 |
| Skinned buffer per LOD0 MetaHuman | ~2.7 MB (UE skin cache) | 1.1 |
| Head LOD ladder | 24,000 → 130 vertices, 713 → 26 joints, 12 → 4 influences | 1.10 |
| Hair ladder | strands (LOD0-1) → cards (LOD0-4) → mesh (LOD5-7); physics to LOD2 | 1.10 |
| VAT memory | 12 bytes per vertex per frame | 1.9 |
| Animated share of tracks | 7.7 to 18.8% | 4.8 |
| Rotation compression | 29 to 32 bits | 4.8 |
| WebGL2 uniform block on Mac | 16 KB | 4.6 |
| WebGPU storage binding | 128 MiB, 8 per stage | 4.6 |
| Crossfade length | 0.5 s (Cesium) | 6.4 |
| VAT vs skeletal, 6,072 people | 28 → 57 fps; 21,369 → 276 draws | 1.9 |

Gaps left for a follow-up: Mass LOD default distances and counts; URO default thresholds; Decima and Snowdrop crowd
material; the full Hitman 2, Doom Eternal, Saber and Froblins decks (too large to fetch); any measured cost of
transform-feedback skinning on ANGLE Metal; any WebGPU compute-skinned crowd benchmark.
