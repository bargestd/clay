# Trees 03: impostors, the LOD ladder and the far forest

Research, 11 Dec 2026. No game code changed. Today's ladder (`src/core/quality.ts` `veg*`, `src/render/vegetation.ts`):
leaf cards (480 to 1,400 triangles, alpha-tested) above `vegCardPx` (110 High, 80 Ultra), solid crown (240 to 400, then
60 to 100 triangles) above `vegCrownPx` (14/10/8), then a 2-triangle stand-in shaded as an ellipsoid down to `vegMinPx`
(3/2.5/2/1.5), out to `vegRadius` (1.2/1.8/2.6/3.6 km). Seven models (street, park, elm, small, conifer, coconut palm,
royal palm), sixteen tones, palms bent in 16 steps (`src/veg/species.ts`). Where a source is a forum or a mod, it is
said; where nothing was found, that is said too.

## 1. GTA V and RDR2

Rockstar has published nothing on its trees; what is known comes from people who read the game's files.

- **Three representations, all in the map's LOD hierarchy.** A `.ymap`'s entities form the LOD tree, lowest detail at
  the root (SLOD), the engine stepping down to finer children by each entity's LOD distance; the finest level, ORPHANHD,
  streams separately ([CodeWalker readme, via Scribd](https://www.scribd.com/document/507624536/Readme)). Distant trees
  are not per-tree objects: modders report GTA V's tree LODs are "clusters of low poly trees" baked into the area's LOD
  meshes, which is why custom forests show the old LOD trees unless `v_trees.rpf` is blanked
  ([Project Forest](https://www.gta5-mods.com/maps/project-wood), [Million Trees](https://www.gta5-mods.com/maps/million-trees)).
- **The far billboards are points expanded in the vertex shader.** A renderer that draws GTA V's map with the game's
  own tree shaders found the map mostly uses `trees_lod` and `trees_lod2`; every `trees_lod2` billboard stores its four
  corners at one point and the game's vertex program (`VS_PropFoliageDeferredLod2`) spreads them into a quad. The far
  atlas (`slod2_veg_02`) loses its alpha in small mips, so a plain alpha test draws squares. Cut-outs are "sub-sampled
  alpha": coverage ramps from alpha 0.1 to 0.75 through a 3x3 ordered dither, the PC default with MSAA off and always on
  console. In the shadow pass the billboards are spread across the sun's view, not turned to the camera; separate
  `trees_shadow_proxy` meshes cast for the full trees (render mask 0xE2) ([HikariHopper PR 297](https://github.com/Hancapo/HikariHopper/pull/297)).
- **Distances.** No published `lodDist` values were found. The PC menu scales them (Extended Distance Scaling), and
  modders tune `visualsettings.dat` ([GTAVillage](https://gtavillage.com/gta-5/tutorials/9301-vegetation-mods-guide-better-trees-and-plants-in-gta-5-2026));
  better SLOD1 models let one mod *shorten* the LOD distance without visible pop
  ([GTA V Remastered Enhanced](https://www.gta5-mods.com/maps/gta-v-remastered-enhanced)): a good far form buys range.
- **RDR2.** Only settings-level evidence: "Tree Quality" mostly changes very far draw distance, about 5% cost low to
  ultra (forum, [ResetEra](https://www.resetera.com/threads/red-dead-redemption-ii-pc-performance-thread.151303/page-30)),
  and Digital Foundry rates its lower setting "quite comparable" ([NeoGAF repost](https://www.neogaf.com/threads/red-dead-redemption-2-all-settings-explained-by-df.1510327/)).

So "how GTA does it" is: per-tree models near, then **one camera-facing quad per tree generated from a single point,
dither-cut, standard-lit, inside the area's LOD mesh**, then **clusters of trees in SLOD meshes** far off. Not
octahedral impostors.

## 2. Impostor formats elsewhere

- **Octahedral impostors (Brucks, Epic, 2018).** Views on a full or upper-hemisphere octahedron, unfolded into a square
  grid; at run time the view direction picks a triangle of three frames and blends them by barycentric weight; a depth
  map gives parallax ([shaderbits](https://shaderbits.com/blog/octahedral-impostors); method restated in
  [Arycama 2024](https://arycama.github.io/2024/10/05/Imposters.html)). Epic's baker: types Full Sphere, Upper
  Hemisphere, Traditional Billboards (9 views on 8 cards, 72 triangles); the impostor card is **8 triangles, 9
  vertices**; capture at 2x the frame size for supersampling; maps BaseColor + Normal minimum, scalars packed (opacity,
  depth, roughness...); parallax off / single sample / iterative; on mobile it falls back to **one frame, no blend**.
  **Fortnite uses Upper Hemisphere impostors for all its trees (without Nanite) at FramesXY 12 (144 frames) on a 2048
  texture** (about 170 px a frame) ([Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/impostor-baker-plugin-in-unreal-engine)).
  Impostors have fewer vertices than billboards but a dearer pixel (three frames).
- **Hemi-octahedral** spends every frame on the upper half: about 2x the resolution per view for the same atlas
  ([Pixyz docs](https://docs.unity3d.com/Packages/com.unity.pixyz.plugin4unity@2.0/manual/create-impostors.html);
  [Amplify Impostors](https://amplify.pt/_AI) offers spherical, octahedron, hemi-octahedron).
- **Artefacts and fixes** ([Arycama](https://arycama.github.io/2024/10/05/Imposters.html)): pop between views → 3-frame
  blend; jumbled UVs → pick frames from the instance centre, not per vertex; distortion → divide in the fragment shader;
  bleed between frames at small mips → a texture array instead of an atlas (a 12x12 grid in 2048 also lands on odd
  pixel offsets); overdraw → a convex hull, not a quad. Writing depth lets the impostor cast and receive shadows and SSAO.
- **SpeedTree.** Leaves reduce by rank ("fewer, larger leaf instances", a share shrinking while the rest grow, in the
  vertex shader), branches morph to a lower LOD position; then a ring of vertical billboards chosen by azimuth plus an
  **overhead billboard** cross-faded by camera pitch, which also casts the better shadow when the sun is high; the 3D →
  billboard hand-over is alpha-to-coverage, and **billboards carry no baked light** ([SpeedTree SDK](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail)).
  Unity bakes SpeedTree's ring as 8 images ([BillboardAsset](https://docs.unity.com/en-us/engine/current/script-reference/unityengine/billboardasset)).
- **Microsoft Flight Simulator.** The SDK says vegetation is "rendered using octahedral impostors", one material per
  species from albedo and normal/roughness/metal **texture arrays**, each variation an `<Imposter frames="8" ...>`
  (forum quote of the SDK, [FSDeveloper](https://www.fsdeveloper.com/forum/threads/cross-plane-shading.455131/);
  [Species Definitions](https://docs.flightsimulator.com/html/Content_Configuration/Environment/Vegetation/Species_Definitions.htm)).
  Placement is per-tile vegetation markers (terrain LoD 13 and 15) and a tree mask computed offline by ML (GDC 2022
  talk via [forum](https://forums.flightsimulator.com/t/interesting-technical-asobo-presentation-at-the-2022-game-developers-conference/519422));
  Asobo claims about 2 trillion trees planted procedurally ([Engadget](https://www.engadget.com/flight-sim-interview-ces-2021-ai-photogrammetry-bing-224546632.html)).
  Players report trees appearing in rings and straight lines at the impostor ranges ([forum](https://forums.flightsimulator.com/t/lod-problems-trees-fix-revisited/296923/92)):
  hard ring distances show from the air.
- **Horizon Zero Dawn.** Far trees are static 2D images ([Kotaku](https://kotaku.com/1794391124)); all vegetation is
  placed procedurally on the GPU ([van Muijden, GDC 2017](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf));
  cascades 0-1 shadow vegetation normally and the distant cascade uses a **height field** (Sanders, GDC 2018, via
  [summary](https://videohighlight.com/v/wavnKZNSYqU)).
- **Forest as a terrain shader (Bruneton and Neyret 2012).** Near trees as z-fields (low-resolution views with height),
  the far forest as a "location, view and light dependent shader mapped onto the terrain" that accounts for sub-pixel
  trees, with a seamless hand-over, "without popping nor aliasing" ([EG digital library](https://diglib.eg.org/handle/10.1111/v31i2pp373-382)).
  Boulanger's thesis does the same for grass with lit volume slices ([UCF](https://stars.library.ucf.edu/etd/3508);
  [CG&A 2009](https://dblp.dagstuhl.de/rec/journals/cga/BoulangerPB09.html)).
- **Cesium / 3D Tiles.** Trees as `EXT_mesh_gpu_instancing` glTF: 100,000 instances are cheap where 100,000 tiles are
  slow ([Cesium forum](https://community.cesium.com/t/discussion-optimal-and-most-efficient-representation-of-large-forest-areas/24269/2)).
  How Google's photorealistic tiles treat trees (baked into the mesh) was not found documented.
- **three.js precedent.** agargaro's library: 200k trees, mesh → simplified mesh (15-100 units) → hemi-octahedral
  impostor (2048, 16x16), BVH culling; a 5-vertex hull over the sprite saved about **30% of pixels**
  ([three.js forum](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735)). A 12x12 hemi-oct atlas
  pair was about 9 MB against 1.6 MB for a 5x5 azimuth/elevation grid ([Cinevva](https://app.cinevva.com/blog/2026-05-04-open-world-browser-part-19-imposters)).
  A measured 1,600-tree test cut triangles 1.03 M → 96 k with no change in frame time on an RTX 5070 Ti
  ([digitalgarden](https://digitalgarden.si/blog/threejs-webgpu-vegetation-lod/)): triangles are not where the cost is.

## 3. Cheap impostors on a tile-based GPU

- **Why it hurts.** Apple's hidden-surface removal is pixel-perfect before shading, but only for opaque draws; Apple
  says to draw opaque first, then alpha-test/discard/depth-feedback ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)).
  Discard, shader-written coverage and alpha-to-coverage all force late Z (Arm: [Mali HSR](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus);
  PowerVR: [do not use discard](https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html)).
  Writing `gl_FragDepth` has the same effect for every fragment, so **parallax yes, depth write no** on Low/Medium.
- **Alpha-to-coverage needs a multisampled target.** The game's chain uses FXAA (MSAA measured 16.1 ms against 10.8,
  `budgets.md`), so A2C is not available; the equivalent is GTA's dithered sub-sampled alpha above (which is what the
  game's dithered cross-fades already are).
- **Fewer cut-out pixels.** (a) A tight polygon: Epic's card is 8 triangles; a hull saved ~30% pixels in three.js. Use
  it only where the impostor is big (above ~25 px tall): at a few pixels, thin triangles waste 2x2 quads and triple the
  triangle count for nothing. (b) Proposal, to measure: split each frame into an **opaque core** (a polygon inside
  alpha = 1, drawn without discard so HSR works) and a cut-out rim. Dense broadleaf crowns (mango, neem, almond) have
  large solid cores; palms have none.
- **Order.** Draw near rungs first, impostors after, chunks front to back: early Z still rejects fragments behind what
  is already written, even for a discarding draw.
- **Transitions.** A spatial dither band draws both forms for every tree inside it. Unity's default is an animated
  cross-fade of fixed duration; SpeedTree morphs mesh LODs and dithers only to the billboard
  ([Unity LODGroup](https://docs.unity3d.com/6000.1/Documentation/Manual/class-LODGroup.html)). With an impostor lit
  like the mesh, a narrow band (10% of the threshold) plus hysteresis (switch down at 0.9x, up at 1.1x) halves the
  doubled trees; the fade state can live in the vegetation worker's selector.
- **Lighting that matches.** Bake albedo without light (tone applied at run time from the existing `uVegPal`), normal,
  and depth/thickness; light with the same function the crown uses. SpeedTree and the Cinevva bake both light
  billboards at run time; a 3-frame blend of normals is renormalised. That is what makes the swap invisible under a
  moving sun; the current ellipsoid stand-in cannot match a real crown's silhouette or self-shadow.
- **Shadows.** Within `vegShadowR` (140/200 m) the crown mesh casts. If impostors ever cast (far cascades), draw the card
  facing the sun with the frame for the sun's direction, as GTA spreads billboards along the sun and SpeedTree uses its
  overhead billboard. At Accra's 5.6° N the sun is high most of the day, so the hemi-octahedron's top frames are the
  right silhouette.
- **Into the far forest.** Thin by rank as size falls (SpeedTree's leaf rule applied to whole trees): below ~3 px keep
  a share and scale the survivors by 1/sqrt(share) so coverage holds, then hand over to a canopy layer in the terrain
  shader (Bruneton's shader-map): per 2 km pack, a small texture (8 m texels) of cover fraction, mean tone and mean
  height, baked in the pipeline from the placements; the terrain darkens and tints by cover, lights it as a rough
  canopy, and the impostors fade out as the layer fades in by the same world-fixed mask the game's `fade.ts` uses, so
  no ring shows (the MSFS complaint).

## 4. Ladders and Nanite

- **Triangle counts.** An asset vendor's tree ladder: LOD0 8-20 k, LOD1 2-6 k, LOD2 0.5-1.5 k, LOD3 100-500, then a
  2-triangle impostor ([FoliMesh](https://folimesh.com/tree-lod)); MSFS asks for vertices at least halved each LOD
  ([SDK](https://docs.flightsimulator.com/msfs2024/html/3_Models_And_Textures/Modeling/Landscape/LODs.htm)). Ours is
  already lean: 480-1,400, 240-400, 60-100.
- **Continuous LOD** by rank (our `vegClod`, `vegSides`) is SpeedTree's own method; keep it.
- **Nanite Foliage (UE 5.7, experimental).** Assemblies: up to 65 k part instances per mesh, the demo's largest tree
  3.5 GB → 29 MB on disk, 36 → 2.7 MB streamed; voxels: clusters switch to bricks of 4x4x4 voxels (≤128 a cluster) when
  that has lower error, near pixel-sized, so trees keep volume "without resorting to billboards or LODs"; skinned wind,
  100,000 bones in ~0.1 ms, animation off below 1/10 of the screen ([Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-foliage)).
  The Witcher 4 demo ran it at 60 fps on PS5 ([PC Gamer](https://www.pcgamer.com/hardware/the-witcher-4s-leafy-glory-is-all-down-to-epics-nanite-foliage-and-largely-so-is-the-fact-it-can-run-ray-traced-at-60-fps-on-a-lowly-ps5)).
  None of it ports to WebGL2 (it needs compute culling and software raster). What ports: stop wind below a size; share
  parts by instancing; a far form that keeps volume (our depth-and-normal impostor, then the canopy layer).

## 5. Instancing in WebGL2

- WebGL2 has instanced draws but "no compute shaders or indirect draws, so the CPU has to decide what to draw"; every
  separate draw is validated again each frame ([Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/large-scene-rendering)).
- **Transform feedback** exists ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGLTransformFeedback)), but
  the classic GPU-culling path compacts with a geometry shader ([RasterGrid](https://www.rastergrid.com/?p=243)) which
  WebGL2 lacks, and the count needs a query or readback. Not worth it below a few hundred thousand instances.
- **Cheaper:** cull by chunk on the CPU (worker), draw each pack's static instance buffer whole, and let the vertex
  shader collapse instances out of range or under `vegMinPx` to a degenerate point. 100 k impostors x 4-6 vertices is
  well under a million vertex invocations.
- **One draw for all species:** all species' frames in one `TEXTURE_2D_ARRAY` (layer = species x bend class x frame),
  the species in the instance's existing bytes; one program, one draw per pack in view (about 10-20) or one if packs
  are merged into a ring buffer rewritten when the pack set changes, not per frame.
- **`WEBGL_multi_draw` on ANGLE Metal:** an M1 Max frame went to hundreds of ms above ~110 multi-draws because of the
  provoking-vertex emulation; `WEBGL_provoking_vertex` (first vertex) is the fix ([ANGLE issue 8566](https://groups.google.com/g/angleproject-review/c/9vgdh_Vv5Kg)).
  Not needed here.

## 6. Numbers for Accra

Plant density from the packs (6 bytes a plant, 50-250 kB a 2 km pack): about 2,000-10,000 plants a km². Within
1.2 / 1.8 / 2.6 / 3.6 km that is 9-45 k / 20-100 k / 42-210 k / 80-410 k, a quarter to a third in view. A 10 m tree is
2.6 px tall at 3.6 km at 1080p (60° vertical view), so today's radius already ends at the pixel floor: **range beyond
that has to come from the canopy layer, not more trees**.

Memory for one slice (albedo+alpha, normal+depth; mips +33%), compressed at 8 bits a pixel through the existing
KTX2/Basis path (`src/render/ktx2.ts`; UASTC for the normal map) or uncompressed RGBA8:

| Frames x px | Texels | Compressed pair (MiB) | RGBA8 pair (MiB) |
|---|---|---|---|
| 8x8 x 64 | 512² | 0.7 | 2.7 |
| 8x8 x 128 | 1024² | 2.7 | 10.7 |
| 12x12 x 128 | 1536² | 6.0 | 24 |
| 12x12 x 170 | 2048² | 10.7 | 43 |

Slices: 7 models plus 2 extra bend classes for the coconut palm = 9.

## Recommendation

Format: **hemi-octahedral impostors** (the view is never under a tree), baked from the same models and tones the
nearer rungs draw, in **texture arrays** (no bleed, one draw for all species), maps: unlit albedo + alpha, normal + depth
(parallax only, no depth write), lit at run time by the crown's own lighting; 3-frame blend; quad when small, tight
8-gon above ~25 px. Then rank thinning with coverage kept, then a pipeline-baked canopy layer in the terrain shader to the
fog limit, faded on a world-fixed mask.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Rungs | impostor only (as now) | crown > 60 px, impostor below | cards > 110 px, crown 110-50 (test removing it), impostor below | cards > 80, impostor below |
| Frames, frame px | 8x8, 64, **1 frame** (Epic's mobile path) | 8x8, 128, 3-frame | 12x12, 128, 3-frame + 1-sample parallax | 12x12, 170, 3-frame + parallax |
| Atlas memory (9 slices, compressed) | 6 MB (budget 10) | 24 MB (25) | 54 MB (50: drop the palm bends or go 8x8 at 160) | 96 MB (100) |
| Per-tree to | 1.2 km | 2.4 km | 3.6 km | 4.5 km |
| Canopy layer to | 6 km | 10 km | fog | fog |
| Impostors in view (est.) | 1-8 k | 7-45 k | 20-135 k | 30-210 k |
| Draws | 1 per pack in view (≤20), 1 merged | same | same | same |

Expected gains, unmeasured: the ellipsoid becomes a picture of the tree; on High the 60-100-triangle far crown rung (up
to 600 at once) goes, and possibly the 240-400 one; draws fall to one program. The cost moves to impostor pixels at eye
level (3 texture pairs a pixel). Gate each preset per `perf-gate`: A/B the impostor against today's stand-in at the
street pose, the 150 m oblique and the 600 m flight, and look-check the hand-over from every side before it is called done.
