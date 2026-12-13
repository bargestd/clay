# 00. What Clay already has, for crowds of Adam people

An inventory of the techniques already in this repository (culling, workers, baking, levels, instancing, streaming)
and of the per-frame work Adam's own runtime does today that a crowd should stop doing. Written 7 Dec 2026 by
a research helper reading the code, for the crowd performance work (Kobina, 7 Dec 2026: "check our existing clay
techniques like: 1. culling everything ... 2. not running anything we don't need when we don't need them ...
3. distributing rendering and moving things off main thread ... 4. baking aggressively"). Line numbers are as of
that day.


All paths are under `/Users/kobina/WebstormProjects/accra-above-1-files/`, written in full the first time each file appears.

There are three people paths:
- **(A) The game's street people.** `life.ts` and Clay's people program draw the Adam outfits packed into `public/data/v1/npc/humans/`.
- **(B) Adam's own runtime.** `HumanKit.spawn`, `Human` and `HumanFigure` are used only by `/Users/kobina/WebstormProjects/accra-above-1-files/apps/sandbox/street-life.ts`. The game never imports `spawn.ts`.
- **(C) The GPU prototype.** `/Users/kobina/WebstormProjects/accra-above-1-files/apps/sandbox/crowd-bench.ts`.

"Crowd uses it" below means path (B) unless I say otherwise.

### 1. Culling

- **Per-entity view cone in the sim.** `/Users/kobina/WebstormProjects/accra-above-1-files/wasm/accra-sim/src/lib.rs:71-79` `Cam::sees` always keeps a 30 m sphere and otherwise tests a cone with a slack radius. `/Users/kobina/WebstormProjects/accra-above-1-files/wasm/accra-sim/src/out.rs` applies it per vehicle (:94, r 9 m) and per person (:225, r 2.5 m), at 20 Hz in the worker. A person out of view gets no record. **Crowd: no.**
- **Per-entity distance bands** (out.rs):
  - Vehicles at :85.
  - People at :209: detail 0 → middle 12 m; 1 → middle 30; 2 → near 13 / middle 46; 3 → near 20 / middle 70.
  - Close level within `ped_close` (Quality.lifeClose) at :236.
  - Hair cards within `hair_r` at :244. Dogs and leash at :227-252.
  - Spawning is capped by `people`/`peopleRadius` (`/Users/kobina/WebstormProjects/accra-above-1-files/src/core/quality.ts:702-706`).
  - **Crowd: no.** crowd-bench picks a level once at placement (:266).
- **Three's per-object frustum test.**
  - The body, base layer and wire are `frustumCulled = false` (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/figure.ts:512,521,525`), even though bounds are recomputed every pose (:1537-1538).
  - Garments are culled (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/look/view.ts:364`, sphere at :424). Hair cards are culled after a fit (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/hair/draw.ts:265`).
  - The game's life meshes are deliberately `frustumCulled = false` because the sim already culled (`/Users/kobina/WebstormProjects/accra-above-1-files/src/npc/life.ts:297`); empty groups are hidden (:583).
  - **Crowd: partly.**
- **Occlusion worker.**
  - Files: `/Users/kobina/WebstormProjects/accra-above-1-files/src/render/occlusion.ts`, `/Users/kobina/WebstormProjects/accra-above-1-files/wasm/accra-vis/src/lib.rs:1-19`, `/Users/kobina/WebstormProjects/accra-above-1-files/src/workers/vis.worker.ts`.
  - It rasterises building walls at 512×256 and tests object boxes against a max-depth pyramid, one request in flight. The answer (a byte a box) is applied to the main view only, via `/Users/kobina/WebstormProjects/accra-above-1-files/src/render/mainCull.ts`.
  - It works per object, only for streamed city prefixes (occlusion.ts:18), and skips `frustumCulled = false` meshes and SkinnedMeshes.
  - **Crowd: no.** Neither life meshes, the Human body nor the placed shoes (SkinnedMesh) are ever judged.
- **Per-instance view culling.** `/Users/kobina/WebstormProjects/accra-above-1-files/src/render/viewCull.ts:1-12`: `keeps()` per instance, lists refilled when `version` steps, 30 m always kept, the sun-shadow sweep. Used by props, the street kit and night lights. **Crowd: no.**
- **Shadow-caster culling.**
  - `/Users/kobina/WebstormProjects/accra-above-1-files/src/render/lighting/index.ts:234-245` `chooseCasters`: each caster's sphere swept along the sun, tested against the view (Quality.shadowCull, quality.ts:1061).
  - Street people never enter the shadow map. `lifeShadows` (quality.ts:832) draws far models flattened along the sun, or blob patches (life.ts:376-430).
  - Every Human body, garment, hair card, shoe and jewel casts into the shadow map (figure.ts:500, view.ts:369, draw.ts:475). The sandbox uses a 2048 PCF map (street-life.ts:86-91).
  - **Crowd: no.**

### 2. Workers and threading

- **Clay's pools and workers:**
  - **GenPool** (`/Users/kobina/WebstormProjects/accra-above-1-files/src/workers/pool.ts:10-20`): priority queues, pack affinity, 2 jobs in flight, cancellation.
  - **Sim worker** (`/Users/kobina/WebstormProjects/accra-above-1-files/src/workers/sim.worker.ts:1-12`): one wasm sim, one snapshot copy into a transferred buffer that ping-pongs back (life.ts:556-565, 741-748).
  - **Game worker:** a SharedArrayBuffer with Atomics (`/Users/kobina/WebstormProjects/accra-above-1-files/src/game/shared.ts:7,96,105`, `game.ts:382-436`), and a sim↔game MessageChannel plus SharedArrayBuffer (`link.ts`).
  - **Minimap worker:** an OffscreenCanvas plus a SharedArrayBuffer pose (`/Users/kobina/WebstormProjects/accra-above-1-files/src/ui/minimap.ts:21,67-68`).
  - **Audio:** a worklet reading a SharedArrayBuffer bus (`/Users/kobina/WebstormProjects/accra-above-1-files/src/sound/bus.ts:1-3`).
  - **Render scale:** frameHold waits with `Atomics.waitAsync` (`/Users/kobina/WebstormProjects/accra-above-1-files/src/core/frameHold.ts:181-183`).
  - **Others:** world, vis, grass, veg, place and water workers.
- **Adam's workers, per person:**
  - **Body worker** (spawn.ts:132; `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/worker.ts:53-86` loads the whole pack into its own wasm Human).
  - **Wardrobe worker** (spawn.ts:228; `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/runtime/worker.ts:58-79`: `fetchPack`, two wasm Humans, a WardrobeBody and a WardrobeRig, each person).
  - **Live cloth workers:** up to min(simulated garments, 4, cores−2) (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/runtime/liveCloth.ts:93,149-157,196-197`).
  - **Hair grow worker** (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/hair/runtime.ts:200`).
  - Only the jewellery's chain-rest worker is shared (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/jewellery/placed.ts:139-152`).
  - `HumanKit.load` starts a throwaway worker just to read the topology (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/spawn.ts:103-107`).
- **How Adam's workers talk to the main thread:**
  - Replies are copied out of wasm with `.slice()` and transferred (worker.ts:29-30, 182; wardrobe worker :113).
  - Requests are structured-clone copies. Every frame's pose sends the DNA JSON text plus the street matrices (spawn.ts:344). `LiveCloth.pose` copies the body's positions and normals and every garment guide to every cloth worker (liveCloth.ts:218).
  - There is no SharedArrayBuffer and no OffscreenCanvas in `src/human`, although the sandbox server is cross-origin isolated (`tools/vite.human.config.ts:13`).
  - **Crowd uses Clay's patterns: no.**

### 3. Baking

- **Snapshot texture.**
  - Layout in `/Users/kobina/WebstormProjects/accra-above-1-files/src/npc/layout.ts`: TEX_W 256 (:15), 6 texels a person (:80), STEP 0.05 s (:92).
  - out.rs `write_out` groups the records by variant and level.
  - life.ts:284-289 makes the texture; `onSnap` swaps its data and uploads it once (≤60 kB at 20 Hz) and sets one `aStart` per group.
  - The vertex shader moves each record between its two places by `uAlpha` (`/Users/kobina/WebstormProjects/accra-above-1-files/src/npc/materials.ts:57-69`).
- **How bones get to the GPU.**
  - Baked half-float clip texture `uAnim`: 3 texels a bone a frame, banded past ANIM_BAND rows (`/Users/kobina/WebstormProjects/accra-above-1-files/src/npc/assets.ts:790-802`).
  - Sampled in `skinGlsl` (materials.ts:612-640): each record carries its clip row, frame count, rate and start; the previous pose blends out over 0.25 s; 4, 2 or 1 bones by level.
  - The game's own people use live bone rows (90 texels a person, one upload a frame: `/Users/kobina/WebstormProjects/accra-above-1-files/src/game/draw.ts:6-12`).
- **Animation baking.** `/Users/kobina/WebstormProjects/accra-above-1-files/tools/npc/mixamo_bake.mjs:1-30` turns Mixamo FBX into in-place 18-bone 3×4 rows, with IK-held feet and a measured stride. `/Users/kobina/WebstormProjects/accra-above-1-files/tools/npc/pack_models.py:31-39` and `pack_people` (:1148) write `people.bin` with half-float clips and retarget them to other skeletons (`hold_feet` :1024).
- **The humans pack.** `/Users/kobina/WebstormProjects/accra-above-1-files/tools/npc/people/adam.py` writes `public/data/v1/npc/humans/` (950 files: `.bin` middle and far, `.0.bin` near, `.c.bin` close, face tables). `OutfitWindow` streams them into fixed slots (`/Users/kobina/WebstormProjects/accra-above-1-files/src/npc/outfits.ts:1-11`; assets.ts:606-649 `humanRoom` and `setHumanLevel`, :680 `loadHumans`). **This is path A.**
- **The street pack.** `/Users/kobina/WebstormProjects/accra-above-1-files/tools/human/wardrobe/street_pack.mjs:1-30`:
  - Budgets near 7000, middle 1600, far 450 triangles (:50); bones 4, 2, 1 (:51).
  - Garments are merged into the body mesh at near and painted as colour classes at middle and far. It also writes identity-row barycentrics and the heel stance (format: `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/runtime/dressed.ts`).
  - Read only by crowd-bench (:225-243).
- **Cached at load vs per person.**
  - crowd-bench bakes each variant once to every level (:217-222; worker.ts:97-137 with `levels: true`).
  - `HumanKit` caches only the topology, the library and the clips (spawn.ts:88-116).
  - Each person loads its own skin textures (figure.ts:1228-1250; `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/skin.ts:146-171`): 1024² template, face and even maps; a 512×1024 lips map; two 512² detail maps; a 2048² wrinkle atlas. That is about 32 MB of RGBA8 a person before mips, identical for everyone.
  - Each person's hair loads `base.bin`, the rig, the weights, the head SDF and the atlas, and builds the follicle pool (about 30 ms on the main thread) (`hair/runtime.ts:150-199`).
  - **Crowd: partly.**

### 4. LOD

- **Body and hair levels.**
  - `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/hair/lod.ts:24,37-43`, `BODY_LEVELS` and `HAIR_AT`:
    - editor: strands everywhere.
    - close: cards from LOD 0, face strands, body hair at 0.6 of its terminal hairs.
    - near: street cards from LOD 2; the face is skin paint.
    - middle and far: the scalp map.
  - Body hair is also drawn only within 1.2 m (figure.ts:68, 1977-1992).
- **Garment levels.**
  - `GARMENT_LEVELS` is in `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/wardrobe/format/types.ts:33`. Spawn fits the garments at the body's level (spawn.ts:232).
  - Live cloth only at level ≤1 (spawn.ts:242).
  - Wrinkles off from near (view.ts:494); folds off from middle (:427); LEVEL_PUSH (:110).
- **The game's ped levels** are out.rs:209 (above).
- **Quality fields.**
  - `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/quality.ts:47-52` `CLAY_PEOPLE` says High's middle band is 30 m, but out.rs uses 46 m. It is stale.
  - `HUMAN_QUALITY` (:37-42: humanVariants, identityRowK, face radii, humanWardrobe) is used only by crowd-bench, outside the core Quality.
  - core quality.ts:705-773 holds people, peopleRadius, lifeDetail, humanPeople (8/12/16/16), humanClose (0/0/1/1), humanFaces, humanCloth and lifeClose (0/0/5/7); hairCards is at :827.
- **GPU crowd path.**
  - `/Users/kobina/WebstormProjects/accra-above-1-files/src/human/street.ts:53-125` builds a level mesh with the base layer made into it.
  - crowd-bench draws one instanced draw per variant per level (:309-398) with an identity-row texture, `frustumCulled = false` (:394), and a synthetic walk clip (:53-84) rather than Clay's clips.
  - Measured at Low: 60 people in 12 draws took about 0.8 ms of GPU (`docs/perf/2026-11-24-bespoke7-crowd-dressed.json`).
- **How levels switch.**
  - `figure.setLevel` (figure.ts:1698) swaps in an index-only geometry that shares the editor's attributes (:1273-1307). So a far person still poses and uploads the full editor vertex buffer.
  - `Human.level` is read-only and set once (spawn.ts:120,166,179).
  - Nothing in `src/human` switches levels by distance, and there is no dithered fade between levels.
  - **Crowd: partly.**

### 5. Per-frame main-thread work for each spawned Human

`Human.update` (spawn.ts:327-357):
- **`figure.update`** (figure.ts:1959): the hair spring and wind, wet and dirt sims.
- **`rig.update`** (`/Users/kobina/WebstormProjects/accra-above-1-files/src/human/rig/controller.ts:122-179`):
  - Layer blends allocate quaternions (`blendPose` :185-189); :158 builds an IK object with `Object.fromEntries` every frame; `solvePose` runs every frame.
  - It computes street matrices (:161) that spawn ignores. Spawn then recomputes them with `withHeel` (spawn.ts:341), which allocates a new Float32Array (`rig/ik.ts:308`), 3 Matrix4s in `headMatrix` (`rig/posed.ts:27-31`) and objects in `withHeel` (`wardrobe/runtime/heel.ts:40-50`).
  - Measured at 0.13 ms p50 a walker and 0.35 with hand IK (`docs/adam/phase-9/rig-bench.json`).
- **`faceTick`** (:310-325): with idle life on it builds new weight objects every frame, then `setExpression` compares 96 floats (figure.ts:1808).
- **Body pose message** (:344): posts `dna: this.text` every frame. The worker compares the string, poses the full rig (1.47 ms in the worker) and copies out position, normal and bones.
- **On the reply, `drawPosed`** (figure.ts:1518-1561):
  - Copies the full position and normal arrays (O(V)).
  - Calls `computeBoundingSphere` and `computeBoundingBox` (O(V)).
  - Runs `shapeBaseLayer`, and `farNormals` at the far level (O(T)).
  - Shoes re-place with allocations (`wardrobe/shoes/placed.ts:210-215`); jewellery watchers run.
- **`poseClothes`** (:361-373):
  - Two full-body `.slice()` copies for the cloth.
  - The wardrobe worker poses the body again, then CPU-skins each garment and rebuilds its normals (`wardrobe/runtime/fitter.ts:567-582`).
  - `live.pose` copies everything to every cloth worker.
  - `view.setPosed` → `place()` per garment: copies, a bounding sphere, folds and a wrinkle field (O(V+T) at editor and close; view.ts:419-431, 490-505).
- **`live.tick`** (:353-356): a step message to every cloth worker; each reply runs `placeLive` (O(V) per garment) again.
- **`beforeRender` / `afterRender`** (figure.ts:1977-2002): cheap.
- **In the playground** (street-life.ts:507-542):
  - Every person is updated every frame whether seen or not (:521-526).
  - Walker steering is O(N²) (:245).
  - `new THREE.Vector2()` every frame (:514).
  - Default level `close` (:36), so live cloth runs for everyone.

### 6. Render-side helpers

- **Render scale.** frameHold.ts:1-53 holds the frame rate. **Crowd: no** — the sandbox fixes the pixel ratio (:512-513).
- **Program warm-up.** `/Users/kobina/WebstormProjects/accra-above-1-files/src/render/warm.ts:29-62` draws one of each program while the city loads. Human programs share cache keys (figure.ts:758,773; view.ts:94,102) but are never warmed, so the first spawn compiles them mid-flight. **Crowd: partly.**
- **Instancing.** life.ts `add()` (an InstancedBufferGeometry plus `aStart`), `humanRoom`, crowd-bench. Spawned Humans are not instanced, and each has its own materials (figure.ts:490-502; view.ts:356). **Crowd: no.**
- **Memory registration.** `/Users/kobina/WebstormProjects/accra-above-1-files/src/stream/memory.ts`: life, assets, hero and faces register their bytes; `src/human` registers nothing. **Crowd: no.**
- **Profiling.**
  - Tools: `tools/npc/lifeprof.mjs`, `tools/gameprof.mjs`, `tools/human/crowd_bench.mjs`, `rig_bench.mjs`, `levels_bench.mjs`, `bake_bench.mjs`, `face_bench.mjs`.
  - Lines: `src/human/stats.ts` (CrowdStats, meant for lifeprof).
  - frameprof is a git-ignored look-page script (`docs/worklog/grounds-session.md:370`).
  - Nothing drives or measures street-life; it only has its HUD (:544-564).

### Ten biggest gaps

1. **Workers per person, no pool.** Each person has its own body, wardrobe and hair workers plus up to 4 cloth workers, each loading the pack and wasm. The crowd needs a few batched crowd workers, like `sim.worker` or GenPool.
2. **The body is skinned on the CPU twice a frame.** Once in the body worker and again in the wardrobe worker (`fitter.pose`), with normals rebuilt. Clay skins on the GPU from the clip texture or live bone rows (`skinGlsl`, `game/draw.ts`).
3. **Every frame uploads O(vertices) per person.** The full editor-resolution position and normal arrays, every garment, cloth frames, and bounds, at every level. Clay uploads one snapshot texture of 60 kB or less at 20 Hz.
4. **No culling.** No cone or distance test, the body is never frustum-culled, nothing is occluded, and off-screen people are updated every frame.
5. **No LOD by distance.** The level is fixed at spawn, there is no fade between levels, and street levels still pose the full mesh.
6. **Nothing shared between people.** About 32 MB of identical skin and wrinkle textures, hair atlases, the head SDF, a follicle pool, materials and geometries are made per person. The game draws one material and one draw per variant per level.
7. **Shadows.** Everything goes into the shadow map with no caster culling, against `lifeShadows`' flattened far-model shadows plus `chooseCasters`.
8. **Main-thread allocations and duplicated work.** Street matrices, Matrix4s, pose and face objects, `.slice()` copies, the DNA string posted each frame, forward kinematics computed twice, O(N²) steering.
9. **No shared memory.** Copies go out to every cloth worker; there is no SharedArrayBuffer or transfer into workers even though the sandbox page is isolated.
10. **Outside Clay's quality, memory, warm-up and profiling.** `HUMAN_QUALITY` sits outside core Quality, `CLAY_PEOPLE` is stale (middle 30 m vs 46 m), no memory registration, no `warmPrograms`, no bench for street-life. Spawning is serial and uncached across people of the same variant, where crowd-bench bakes once per variant and adds the identity row.
