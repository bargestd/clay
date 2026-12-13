# Crowds research 02: the crowd papers, hair, cloth, skin and shadows

Web research, 7 Dec 2026. No code was changed. The question: how do people in a crowd keep looking real while costing
little, over eight levels of detail that drop more than triangles (hair, cloth, skin, face, animation, shadows)?

How to read the marks:

- **[WebGL2]** works in our baseline renderer (vertex texture fetch, instancing, `texelFetch`, `sampler2DArray`,
  multisample textures, transform feedback; see the [WebGL 2.0 spec](https://registry.khronos.org/webgl/specs/latest/2.0/)).
- **[WebGPU only]** needs compute shaders, storage buffers or atomics
  ([WebGPU](https://www.w3.org/TR/webgpu/), [WGSL](https://www.w3.org/TR/WGSL/)).
- **[CPU/wasm]** belongs in Rust in a worker. **[pipeline]** is decided once, offline, in Adam's tools.

Two things to keep in mind throughout:

- **Adam is the source of every part of a person** (CLAUDE.md, 6 Dec 2026). Every baked thing below (hair cards,
  hair helmets, card textures, impostor sheets, baked cloth, merged LOD meshes) is something Adam's tools would
  make and the game would take in its pack. Nothing here proposes remaking a look in game code.
- **Our frame is small.** High's gate on the M3 Pro is 7.0 ms p50 for the whole frame, with 4 M triangles in the main
  pass, 2 M in shadows and 1,200 draws (`.claude/skills/perf-gate/references/budgets.md`). Most game numbers below
  come from consoles or discrete GPUs at 30 or 60 fps. Read them as ratios, not as budgets.

### A ruler for the rest of this file: how tall is a person on screen?

My own arithmetic, not a source. A person 1.75 m tall, a 60 degree vertical field of view and a 1080-pixel-tall view
are about **1,640 / distance(m)** pixels tall:

| Distance | 2 m | 5 m | 10 m | 20 m | 40 m | 80 m | 160 m | 320 m |
|---|---|---|---|---|---|---|---|---|
| Height on screen | 820 px | 330 px | 165 px | 82 px | 41 px | 20 px | 10 px | 5 px |

Pick levels by **pixels on screen**, not metres, so the same rule holds on Low's phone viewport and Ultra's 1440p.
(Unreal's grooms and MetaHuman LODs also switch by screen size; see section 2.)

---

## 1. Crowd rendering literature

### 1.1 Surveys

- **Beacco, Pelechano and Andújar, "A Survey of Real-Time Crowd Rendering", Computer Graphics Forum 35(8), 2016.**
  It covers three families of levels of detail for animated characters (polygon, point and image-based), how a level
  is picked at runtime, instancing and palette skinning, frustum and occlusion culling for crowds, and the lighting,
  shadows, clothing and variety that drive both cost and realism.
  [EG library](https://diglib.eg.org/handle/10.1111/cgf12774),
  [open preprint](https://upcommons.upc.edu/entities/publication/2f27fc05-a210-4de0-866f-a8c67526851d).
- **Ryder and Day, "Survey of Real-Time Rendering Techniques for Crowds", Computer Graphics Forum, 2005.** The older
  survey of the same ground. [EG library](https://diglib.eg.org/items/8669265e-e265-4492-89ee-af3f4192ed42/full).
- **Toledo et al.**: I did not find this survey in this pass (the search budget ran out). Not checked.

### 1.2 Levels of detail for crowds, and what shipped games did

- **O'Sullivan et al., "Levels of Detail for Crowds and Groups", CGF 21(4), 2002.** Extends ALOHA (Adaptive Level Of
  Detail for Human Animation): levels for geometry, for motion and for behaviour, with a complexity gradient for
  conversation and social behaviour. The idea that a level of detail is more than triangles starts here.
  [EG library](https://diglib.eg.org/handle/10.2312/8718), [PDF](https://www.media.mit.edu/gnl/publications//crowds1.pdf).
- **Assassin's Creed Unity (GDC 2015, Francois Cournoyer, "AI Recycling")**, as reported by
  [GAME Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html)
  ([GDC Vault entry](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s)). Three tiers by distance:

  | Tier | Distance | Look and animation | CPU per NPC |
  |---|---|---|---|
  | Autonomous | under 12 m | up to about 20,000 polygons, 300 bones, full features | 0.5 to 5 ms |
  | Puppet | 12 to 40 m | enough polygons to look real, very few features | under 150 µs |
  | Low-res bulk | over 40 m | about 2,000 polygons, **11 bones**, a custom fast animation system, hands still, no Havok, collisions only push | under 25 µs |

  Low-res bulk had 29 swappable looks. The report gives the average cost per NPC as about 1/100 of the previous engine's.
  The lesson for us: the far tier keeps a body but drops almost every bone and every system.
- **Hitman: Absolution (GDC 2012, Kasper Fauerby):** crowds of 1,200 characters at 30 fps on PS3/Xbox 360.
  [GDC Vault](https://gdcvault.com/play/1015315/Crowds-in-Hitman). The slides were not reachable; no LOD detail.
- **Unreal's City Sample:** close people are full MetaHumans; far ones are "vertex-animated Static Meshes generated from
  the MetaHumans". No switch distances are published.
  [Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration).
- **MetaHuman crowds (experimental):** strand grooms are converted to **card hair with no physics**, the top LODs
  are stripped from crowd meshes, and distant people use an instanced skinned mesh that skips the post-process
  animation graph, so animation correctives do not run on them.
  [Epic docs](https://dev.epicgames.com/documentation/metahuman/metahuman-crowds-in-unreal-engine?lang=en-US).

### 1.3 The MetaHuman eight-level specification (the closest thing to our ladder)

Epic ships people with **eight levels**, LOD 0 to 7, and spells out what each keeps. This is the single most useful
table found. [Platform support and LOD specifications](https://dev.epicgames.com/documentation/metahuman/platform-support-and-lod-specifications-for-metahumans):

| LOD | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Head vertices | 24,000 | 12,000 | 6,000 | 2,500 | 1,300 | 560 | 270 | 130 |
| Head blendshapes | 669 | none | none | none | none | none | none | none |
| Face joints | 713 | 529 | 397 | 283 | 84 | 70 | 41 | 26 |
| Skin influences (head) | 12 | 12 | 12 | 8 | 8 | 8 | 4 | 4 |
| Animated (wrinkle) maps | yes | yes | no | no | no | no | no | no |
| Body vertices | 30,500 | 7,600 | 3,350 | 1,507 | (body has 4 levels) | | | |
| Body correctives | yes | yes | no | no | | | | |
| Hair strands | 50,000 | 25,000 | | | | | | |
| Hair card vertices | 30,000 | 15,000 | 10,000 | 3,000 | 1,500 | | | |
| Hair mesh (helmet) vertices | | | | | | 500 | 250 | 100 |
| Facial hair strands | 10,000 | 5,000 | | | | | | |
| Facial hair card vertices | 15,000 | 7,000 | 3,000 | 1,000 | 500 | | | |
| Hair physics | yes | yes | yes | no | no | no | no | no |

Platform table on the same page: **Mac gets cards only** (no strands, no ray tracing); iOS and Android start at LOD 3
with cards only and 2,048 px textures.

How the levels are tied together ([LOD control docs](https://dev.epicgames.com/documentation/metahuman/controlling-metahuman-levels-of-detail-lods-in-unreal-engine)):
a LODSync component drives all parts from one choice; the face and hair have 8 levels and the body, legs, torso and
feet have 4, so **for every two steps above the neck there is one below it**. Forcing LOD 0 or 1 on a crowd is called
out as a performance trap. Grooms (hair, brows, lashes, beard, moustache and vellus "peach fuzz") each carry their own
LOD list with decimation, a screen size and a geometry type, and a minimum LOD can skip strands entirely.

### 1.4 Impostors for animated people

- **Tecchia, Loscos and Chrysanthou, "Visualizing Crowds in Real-Time", CGF 21(4), 2002** (and "Image-Based Crowd
  Rendering", IEEE CG&A 2002). Each animation frame is a sheet of the character seen from a sampled hemisphere: **32
  positions around, by 8 elevations** (32 x 8 for an 8,440-triangle walker). Because a walk is nearly symmetric,
  **mirroring halves the memory** (16 stored, 16 mirrored). The same impostor gives the **shadow on the ground** by
  looking up the image for the light's direction instead of the eye's, which the authors call negligible in cost.
  Tested at 1,000, 5,000 and 10,000 people on a Pentium III 800 MHz and a GeForce2 GTS.
  [PDF](https://ics-websites.science.uu.nl/docs/vakken/mcrws/papers_new/Tecchia%20et%20al%20-%202002%20-%20Visualizing%20crowds%20in%20real-time.pdf),
  [CG&A draft](https://www.cs.ucy.ac.cy/~yiorgos/publications/crowd_CG&A02_draft.pdf). **[WebGL2]**
- **Dobbyn, Hamill, O'Conor and O'Sullivan, "Geopostors", I3D 2005.** Hybrid: the full mesh near, an impostor far,
  switching when **one impostor texel covers one screen pixel** (beyond that, the impostor looks stretched). Each
  frame's sheet is 1024 x 1024 colour plus a normal map so impostors are lit dynamically: 7 MB raw, **1.5 MB with DXT
  compression**, per frame. Colour variety is done in one pass: **region IDs (skin, top, trousers) in the alpha
  channel**, each tinted by the outfit's colour; textures are greyscaled so the tint keeps detail. Tested with 10,000
  people (9,900 impostors, 100 meshes of about 2,200 triangles) and 5,000 to 30,000 in a city of 100,000 polygons.
  [PDF](https://ics-websites.science.uu.nl/docs/vakken/mcrws/papers_new/Dobbyn%20et%20al%20-%202005%20-%20Geopostors.pdf),
  [TCD record](https://www.tara.tcd.ie/items/2376b715-5122-45f5-8cfe-0438f64f1c7b). **[WebGL2]**
  Worked example with the ruler above: a sheet with the person 128 texels tall reaches 1:1 at about 128 px, so about 13 m.
- **Kavan et al., "Polypostors", I3D 2008.** Each view of the character becomes a few textured 2D polygons whose
  vertices are moved to animate it: about **90 triangles against 3,198** for the mesh, **up to 30 times less memory**
  than image impostors, and in-betweening between frames for free.
  [Project page](https://users.cs.utah.edu/~ladislav/kavan08polypostor/kavan08polypostor.html),
  [PDF](https://dcgi.fel.cvut.cz/home/zara/papers/KavanEtAll-I3D08.pdf). **[WebGL2]**
- **Beacco, Andújar, Pelechano and Spanlang: per-joint impostors (relief 2011, flat 2012).** One impostor per bone
  instead of per character, so any animation or blend works. Bone hierarchies were simplified to **21, 7 and 1
  joints** for the levels. Flat per-joint impostors run **over 5 times faster** than per-joint relief impostors.
  [2013 poster](https://www.cs.upc.edu/~npelechano/poster_extAbstr_EGSR2013.pdf). **[WebGL2]**
  Their 2015 perception poster (indexed abstract; I could not open the PDF) reports people spotted **classic impostors
  at 15.5 m, flat ones at 10.7 m and relief ones at 8.9 m**.
  [EG 2015 poster](https://diglib7.eg.org/bitstream/handle/10.2312/egp.20151031.001-002/001-002.pdf).
- **Octahedral impostors** (views laid out on an octahedron so directions are spread evenly and cheap to address):
  widely used for trees; runtime baking of a full G-buffer (albedo, normal, roughness, depth) into a 1024 x 1024 atlas
  has been shown in three.js. A texture array avoids mip bleeding across atlas cells.
  [three.js forum](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735),
  [Imposter baking notes](https://arycama.github.io/2024/10/05/Imposters.html). For animated people the cost is
  views x frames, which is why the per-joint and polygon variants above exist. **[WebGL2]**
- **Sun and O'Sullivan, "From Far and Near", arXiv 2025 (rev. 2026).** Compared mesh, impostor, NeRF and 3D Gaussian
  versions of a walking person at four levels and five pixel densities. Meshes win near and at high detail;
  impostors are the cheapest and most scalable far; Gaussians become hard to tell from the mesh as distance grows. No
  switch distances or timings given. [arXiv](https://arxiv.org/abs/2510.20558).

### 1.5 Skinning many people on the GPU

- **Dudash, "Animated Crowd Rendering", GPU Gems 3 ch. 2 (2007).** The reference for animation textures: every bone
  matrix of every frame of every clip is packed in one texture, **three texels per bone** (a 3x4 matrix, translation in
  w), read with unfiltered loads in the vertex shader; each instance carries a clip offset and frame offset; four
  weights per vertex; power-of-two width so addressing is shifts and masks. Per-instance data is five vec4s; **819
  instances per draw** because of the constant buffer. Result: **9,547 characters at 34 fps** on an 8800 GTX at
  1280 x 1024, in **160 draws instead of 59,726**; fill-bound at full resolution. LOD groups at **20, 60 and 100
  character radii**; per-instance colour blended through a painted alpha mask; optional per-instance texture from a
  texture array. [NVIDIA](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html). **[WebGL2]** (vertex
  texture fetch and instancing are core WebGL2.)
- **Dual quaternion skinning (Kavan et al. 2007/2008).** Removes the collapsing joints of linear blending at about
  **7 more vertex-shader instructions**; a dual quaternion is 8 numbers against 12 for a 3x4 matrix, so the animation
  texture shrinks a third. [Project page](https://users.cs.utah.edu/~ladislav/dq/),
  [2008 paper](https://users.cs.utah.edu/~ladislav/kavan08geometric/kavan08geometric.html). **[WebGL2]**
- **Vertex animation textures (VAT)** bake positions (and normals) per vertex per frame, so no skeleton at all. A
  2025 Unreal stadium test with **6,072 spectators**: skeletal meshes 34.15 ms game thread, 21,369 draws, 32 ms GPU;
  VAT on instanced static meshes 0.66 ms, **276 draws**, 17.5 ms GPU, at almost the same triangle count (RTX 3070,
  1080p). Variety from a per-instance time offset, hue shift and shirt colour in per-instance data.
  [80.lv](https://80.lv/articles/6-000-agents-on-one-game-thread-novel-high-performance-framework-for-gpu-driven-crowd-systems/).
  Houdini's VAT exporter also bakes **soft bodies and cloth** this way; the stated limits are texture memory on
  low-end hardware and no live interaction.
  [SideFX VAT 3.0](https://www.sidefx.com/docs/houdini/nodes/out/labs--vertex_animation_textures-3.0.html),
  [VAT for crowds talk](https://www.sidefx.com/learn/talks/vertex-animation-textures-for-crowds/). **[WebGL2]**

### 1.6 Animation level of detail

- **Fewer bones far away:** 11 bones for Assassin's Creed Unity's far tier (above); 21, 7 and 1 joints in Beacco's
  impostor levels (above); MetaHuman's face goes from 713 joints to 26 and skin influences from 12 to 4 (table above).
- **Fewer updates far away: Unreal's Animation Budget Allocator.** It caps game-thread animation time (default
  **1.0 ms**, scaled 1.0 / 1.5 / 2.0 / 2.5 ms by quality), throttles the least significant meshes to update every Nth
  frame (**up to every 10th**), interpolates between updates for up to **16** meshes, ticks at most **4** off-screen,
  and has a reduced-work mode that drops costly extras at distance. It favours the closest, most significant people.
  [Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine).
  **[CPU/wasm]** (the choice), **[WebGL2]** (interpolating two poses in the vertex shader).
- **McDonnell, Newell and O'Sullivan, "Smooth Movers", SCA 2007.** Thresholds for how often a pose must update to
  look smooth: slower and lower-intensity motion needs fewer updates; cycle rate, speed, motion complexity and group
  size matter; character type, clothing and scene complexity did not. I could not extract the numeric thresholds.
  [TCD record](https://www.tara.tcd.ie/items/38b035bc-77fc-4747-842e-56b9d0a22a45).

### 1.7 What people notice in a crowd

- **McDonnell et al., "Clone Attack! Perception of Crowd Variety", SIGGRAPH 2008.** Repeated **appearance is far
  easier to spot than repeated motion**; colour variation, random orientation and motion all hide cloned models; a
  motion clone looks the same whichever body performs it. [Abstract](https://research.gold.ac.uk/id/eprint/15203).
  A citing paper summarises that one motion per 25 characters already reads like a fully varied crowd; that figure is
  second-hand. [Shape Shifters, arXiv 2024](https://arxiv.org/abs/2412.16151).
- **McDonnell et al., "Eye-catching Crowds", SIGGRAPH 2009.** Eye tracking: **the head and upper torso take most
  first fixations and most attention**, whatever the orientation, motion, sex, age, size or clothing. Varying **head
  accessories, the top's texture and the face's texture were equally effective**; changing face shape was less so.
  [TCD record](https://www.tara.tcd.ie/items/9ffa2d7e-2a7a-4da5-8082-071b60ca0471).
- **Hamill et al., "Perceptual Evaluation of Impostor Representations for Virtual Humans and Buildings", CGF 2005**
  measured where impostors stop being noticed. [EG library](https://diglib.eg.org/handle/10.2312/CGF.v24i3pp623-633)
  (thresholds not extracted in this pass).
- **McDonnell et al., "Perceptual Evaluation of LOD Clothing for Virtual Humans", SCA 2006.** With physically
  simulated clothing, **image impostors were "startlingly effective" at showing the cloth's deformation**, so baked
  cloth in impostor frames holds up at distance.
  [EG library](https://diglib.eg.org/handle/10.2312/SCA.SCA06.117-126),
  [record](https://research.gold.ac.uk/id/eprint/15209).

### 1.8 Variety cheaply

- Colour by masks: one tint per region from a painted mask or a region ID in alpha, all in one pass
  (GPU Gems 3 ch. 2 above; Geopostors above). **[WebGL2]**
- Per-instance textures from a **texture array** (GPU Gems 3) and per-instance data for colours and time offsets (VAT
  test above). WebGL2 has `TEXTURE_2D_ARRAY` natively. Hardware virtual texturing (sparse residency) is not in WebGL2
  or core WebGPU, so atlases and arrays are the way. **[WebGL2]**
- Spend the variety where eyes go: head, hair, headwear, top (Eye-catching Crowds). Motion can repeat more than
  looks (Clone Attack).

---

## 2. Hair

### 2.1 The ladder the industry uses: strands, then cards, then a helmet

Unreal grooms let each LOD (up to **8 per hair group**) be **strands, cards or a mesh**. Strands and cards keep
skinning and simulation; meshes only follow the head. Strand LODs have their own reduction:
**curve decimation** (drops whole strands, picked at random), **vertex decimation** (fewer points per strand),
an **angular threshold** (largest bend at which a point may be removed), and a **thickness scale** to make the
remaining strands wider to make up for the dropped ones. An **Auto** mode trims curves continuously by screen size with
a bias control. Simulation can be switched off per LOD.
[Groom LOD docs](https://dev.epicgames.com/documentation/unreal-engine/setting-up-level-of-detail-for-grooms-in-unreal-engine),
[cards and meshes](https://dev.epicgames.com/documentation/unreal-engine/setting-up-cards-and-meshes-for-grooms-in-unreal-engine).
The older 4.26 notes say CPU LOD switching is coarse but allows all three types, while GPU LOD is fine-grained for
strands only. [UE 4.26](https://docs.unrealengine.com/4.26/WorkingWithContent/Hair/GroomAssetEditor).

MetaHuman's numbers for this ladder are in section 1.3: strands at LOD 0 to 1 (50k, 25k), cards LOD 0 to 4 (30k down to
1.5k vertices), a helmet mesh LOD 5 to 7 (500, 250, 100 vertices), physics only to LOD 2, **cards only on Mac**.

**Cards from strands, automatically.** Unreal's Hair Card Generator builds cards and atlas textures from the strand
groom; "multi-card clumps" use **three cards per clump** for volume; part of the atlas can be **reserved for higher
LODs**; a lower LOD can **reduce each card's triangles while keeping the card count and textures**, so textures are
shared down the ladder and switching does not pop.
[Hair Card Generator](https://dev.epicgames.com/documentation/unreal-engine/hair-card-generator-for-grooms-in-unreal-engine),
[settings API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/HairCardGeneratorGroupSettings).
A 2025 paper fits cards to strands with differentiable rendering and shares textures across LODs for seamless
transitions. [arXiv 2505.18805](https://arxiv.org/abs/2505.18805). **[pipeline]**

### 2.2 Strand rendering in shipped and studio engines

- **Frostbite, SIGGRAPH 2019 (Tafuri).** On a **base PS4 at 900p, no MSAA, every strand drawn and simulated**:
  long hair (10,000 strands, 240,000 points) **4.7 ms physics, 4.5 ms render**; short hair (15,000 strands, 75,000
  points) **0.4 ms physics, 1.9 ms render**. Strands are triangle strips **widened to at least a pixel** so they do
  not break up. A **visibility buffer with MSAA** then screen-space shading; **deduplicating samples that hit the same
  strand gave about 2x**. Shading is Marschner-based with the distribution in a **2D lookup table** (a Gaussian fitted
  per slice of a 3D table); multiple scattering via dual scattering with **4 deep opacity map layers**, also used for
  shadows. **Simulating 1/10 of the strands and interpolating the rest gave about 5x.**
  [Slides](https://www.advances.realtimerendering.com/s2019/hair_presentation_final.pdf).
  Visibility buffer and dedup: **[WebGPU only]** as built (a WebGL2 version reading a multisample texture is
  conceivable but untested). Width clamp, lookup-table shading, deep opacity maps: **[WebGL2]**.
- **Dragon Age: The Veilguard (BioWare on Frostbite, 2024).** About **50,000 strands per character**; the whole hair
  render budget is **3 ms at 60 fps (6.5 ms at 30) with eight strand-hair assets on screen**; simulation in compute
  about **2 ms**, spikes near 5 ms; **128 MB** fixed plus 300 to 600 MB that scales with settings. A **compute software
  rasterizer** composited into the frame; opaque and transparent hair split at an alpha cutoff. Hair render resolution
  scales with the upscaler. **Simulation is off for off-screen and distant hair** and for hair that casts no visible
  shadow; **"hero" shadows use decimated strands**; on low PC settings and Xbox Series S, **cards replace strands**.
  [EA tech blog](https://www.ea.com/technology/news/strand-hair-dragon-age-the-veilguard). **[WebGPU only]**
- **Unity's strand hair (Enemies demo).** Can **simulate a subset of strands** (for distance or art), blends LODs
  seamlessly while simulating, builds clusters and LOD chains automatically; renders as lines, view-facing strips, or a
  compute high-quality path. Needs compute.
  [Package](https://github.com/congobato/com.unity.demoteam.hair). Strips: **[WebGL2]**; solver: **[WebGPU only]** or
  **[CPU/wasm]** for guides.
- **NVIDIA HairWorks:** about **3 to 5 ms for one character's hair at medium gameplay distance** on a GTX 970-class
  card; half density at twice the width is the authoring trade shown for distance.
  [Authoring considerations](https://developer.nvidia.com/content/hairworks-authoring-considerations).
- **AMD TressFX 4.1** added a LOD system; its parameters are in a developer guide PDF I could not open.
  [GPUOpen](https://gpuopen.com/tressfx-4-1-engine-integration-unreal-4-22-radeon-cauldron/),
  [GitHub](https://github.com/GPUOpen-Effects/TressFX).
- **Unreal's own strands** combine deep opacity maps with runtime voxelization for transmission and shadows; voxel
  page counts and voxel size are the memory levers.
  [Debugging grooms](https://dev.epicgames.com/documentation/unreal-engine/debugging-grooms-in-unreal-engine).

### 2.3 Research on strand LOD (2024 to 2026)

- **Huang et al., "Real-time Level-of-Detail Strand-based Hair Rendering" (arXiv 2024; EG library).** Replaces
  clusters of strands with elliptical **"thick hairs"** and an elliptical scattering model so the look holds at every
  level. The level is chosen by **projected width with a 2-pixel threshold**, using the previous frame's choice.
  RTX 3090 at 1024 x 1024: near (half the screen) **10.3 ms vs 10.2 ms** full; far (0.3% of the screen) **0.4 ms vs
  5.3 ms** (about 13x); about 0.1 ms overhead per frame; **78% more memory**. Their hair-card baseline had three
  levels (600k, 300k, 70k triangles) and **popped because card textures differed between levels**.
  [arXiv](https://arxiv.org/abs/2405.10565),
  [EG library](https://diglib.eg.org/items/eded9336-bf27-4c28-8c22-39557fbb190f/full). **[WebGL2]** if the level is
  picked per cluster on the CPU (256 clusters is trivial in wasm).
- **Lipp, Jarabo, Wimmer and Bode, "High-Performance Real-Time Implicit Strand-Based Hair Rendering via Software
  Rasterization", I3D 2026 / PACMCGIT.** RTX 5080, 1080p, 127k strands. With their filtered LOD: **3.35 ms close,
  0.36 ms far** (groom 1), against **13.6 ms and 9.7 ms** for the mesh-shader method without LOD. LOD drops strands
  per bundle by screen size (**127k down to 21k far**) and corrects depth for the dropped ones; strands are **one-pixel
  lines**, and the authors found **thicker strands gave no benefit far away**. Needs compute, indirect dispatch and
  **64-bit atomic min**, with a buffer fallback.
  [arXiv](https://arxiv.org/abs/2607.04230), [TU Wien](https://www.cg.tuwien.ac.at/research/publications/2026/LIPP-2026-HAIR/).
  **[WebGPU only]**, and WGSL's core atomics are 32-bit, so the fallback path or a packed 32-bit depth-and-id would
  be needed. On an M3 Pro, which has a small fraction of an RTX 5080's compute, expect several times these times.

What the numbers mean for us: a single full-screen strand head costs 2 to 5 ms on consoles and 3 ms on a top desktop
GPU before LOD. Our whole High frame is 7 ms. **Strands can only be an Ultra/High close-up feature for one or two
people at a time, with strand LOD, and cards everywhere else** (as MetaHuman does on Mac).

### 2.4 Cards at distance: transparency that does not vanish or sort

- **Hashed alpha testing (Wyman and McGuire, I3D 2017).** Alpha-tested polygons thin out and vanish as they recede
  because coarser mips pass fewer texels. Comparing alpha to a **hash-chosen threshold fixed to the object** keeps
  distant coverage with no more flicker than normal alpha testing; it extends to alpha-to-coverage and screen-door.
  [NVIDIA Research](https://research.nvidia.com/labs/rtr/publication/wyman2017hashed). **[WebGL2]**
- **Coverage-preserving alpha mipmaps (Castaño).** Rescale alpha in each mip so the share of texels passing the test
  stays the base level's. Fixes thinning entirely; also matters for alpha-to-coverage and blending.
  [Article](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/),
  [Unity's import option](https://docs.unity3d.com/2020.2/Documentation/ScriptReference/TextureImporter-mipMapsPreserveCoverage.html).
  **[pipeline]**
- **Alpha-to-coverage** needs MSAA; with TAA, hashed alpha is the usual choice; sorted blending needs cards sorted
  back to front from every direction (Unity's own warning). [Unity hair](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/master-stack-hair.html),
  [three.js discussion](https://discourse.threejs.org/t/alpha-test-vs-alpha-hash/44493). **[WebGL2]**

### 2.5 Hair shading, from expensive to cheap

1. **Marschner et al. 2003**, the physically based fibre model (three lobes). [Cornell](https://www.cs.cornell.edu/~srm/publications/SG03-hair-abstract.html).
   Made affordable with lookup tables (Frostbite, above). Multiple scattering adds deep opacity maps.
2. **Scheuermann (ATI, 2004):** Kajiya-Kay diffuse plus **two shifted specular highlights** to imitate Marschner's,
   with a scaled diffuse to lift the shadowed side; opaque and transparent parts drawn in separate passes to avoid
   sorting. [SIGGRAPH sketch](https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Scheuermann_Practical-Real-Time-Hair-Rendering-and-Shading.pdf).
3. **Unity HDRP** names the trade: "Approximate" (Kajiya-Kay, **moderate** GPU cost, cards only) versus "Physical"
   (Marschner, **high**), and recommends **strands only for main characters and cards for secondary ones**.
   [Unity hair master stack](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/master-stack-hair.html).
4. Far: no anisotropic specular at all; the helmet takes a plain material whose colour and roughness are baked from
   the cards. (Our inference; MetaHuman's helmet levels imply it.)

All four are **[WebGL2]** except the deep-opacity/visibility-buffer parts noted above.

### 2.6 Short body hair, peach fuzz, fur at distance

- MetaHuman treats **vellus ("peach fuzz")** as a groom of its own with its own LOD list
  ([LOD control](https://dev.epicgames.com/documentation/metahuman/controlling-metahuman-levels-of-detail-lods-in-unreal-engine));
  the page does not say where it drops out.
- **Shells and fins (Lengyel, Praun, Finkelstein and Hoppe, I3D 2001):** short fur as concentric semi-transparent
  shells sampled from a volume texture, plus fins at the silhouette.
  [Project](https://hhoppe.com/proj/fur/). **[WebGL2]**
- Our inference for the ladder: strands for body hair only at LOD 0; shells (few) at LOD 1; from LOD 2 on, a soft
  sheen and colour in the skin's own maps. Body hair is below a pixel wide past a metre or two, so beyond close-up it
  only changes the skin's average colour and sheen.

---

## 3. Clothing

### 3.1 Simulate only near, skin elsewhere, blend between

- **Havok Cloth 2024.1** in Unreal: switches cloth meshes of different detail **automatically by camera distance**
  with **smooth transitions to and from skinned cloth**.
  [Havok blog](https://www.havok.com/blog/havok-2024-1-released/), [Havok Cloth](https://www.havok.com/havok-cloth/).
- **Unreal Chaos Cloth**: the cloth LOD index only updates while the mesh is on screen and starts at 0 on spawn
  ([UE-138443](https://issues.unrealengine.com/issue/UE-138443)); the long-standing workaround for stopping cloth at a
  distance is a lower LOD without cloth ([Intel](https://www.intel.com/content/www/us/en/developer/articles/technical/unreal-engine-blueprint-cpu-optimizations-for-cloth-simulations.html)).
  I did not find official docs for a "simulate only to LOD n" setting.
- **PhysX cloth:** simulation time rises **roughly linearly with solver frequency**, typically **120 to 300 Hz**.
  [PhysX manual](https://docs.nvidia.com/gameworks/content/gameworkslibrary/physx/guide/Manual/Cloth.html),
  [NvCloth guide](https://docs.nvidia.com/gameworks/content/gameworkslibrary/physx/nvCloth/UserGuide/Index.html).
- **Sleeping:** Unity's cloth sleeps when particle speed falls under a threshold.
  [Unity](https://docs.unity3d.com/ru/2019.2/ScriptReference/Cloth-sleepThreshold.html).
- **Simulate a fraction and interpolate** (Frostbite's 1/10 of hair strands, about 5x, section 2.2) applies to cloth
  as a coarse simulation mesh driving a finer render mesh.
- **Assassin's Creed Unity's** far tier had no Havok at all (section 1.2).

All of this is **[CPU/wasm]** (our position-based cloth in a worker) or **[WebGPU only]** if moved to compute. The
skinned fallback and the blend are **[WebGL2]**.

### 3.2 Learned clothing: drape and wrinkles without the solver

- **Santesteban, Otaduy and Casas, "Learning-Based Animation of Clothing for Virtual Try-On", Eurographics 2019**
  (Ubisoft-funded group at URJC/SEDDI): global fit from body shape plus wrinkles from a recurrent network on pose
  dynamics, trained per garment; **about 4 ms per frame, over 1,000x faster** than the simulation it learned.
  [arXiv](https://arxiv.org/abs/1903.07190), [paper](https://dancasas.github.io/docs/santesteban_Eurographics2019.pdf).
- **SNUG (CVPR 2022):** trains with physics losses and no simulated data, about 100x faster to train; per garment.
  A later comparison measured **23.7 ms** with its collision post-process on a V100.
  [arXiv](https://arxiv.org/abs/2204.02219), [GAPS comparison](https://arxiv.org/pdf/2312.01490).
- **HOOD (CVPR 2023):** graph network with hierarchical message passing, works on any garment and body, including
  loose clothing; no timings found. [arXiv](https://arxiv.org/abs/2212.07242).
- **Holden et al., "Subspace Neural Physics", SCA 2019 (Ubisoft La Forge):** cloth simulated **inside a small PCA
  subspace by a network**, **300 to 5,000 times faster** than the solver, designed for budgets of **tens to hundreds of
  microseconds per object per frame**, with a GPU-friendly decompression.
  [Project](https://theorangeduck.com/page/subspace-neural-physics-fast-data-driven-interactive-simulation),
  [Ubisoft](https://www.ubisoft.com/en-us/studio/laforge/news/1Dp7nj7RdnpgPAbftcRu7V/a-datadriven-physics-simulation-based-on-machine-learning).
  The decompression is a dot product of a few coefficients with basis vectors per vertex: **[WebGL2]** in the vertex
  shader (basis in a texture, coefficients per instance). The network step is small: **[CPU/wasm]**.
- **Unreal ML Deformer (Neural Morph Model):** learns from offline simulation; **the network runs on the CPU and outputs
  morph target weights**; regularisation trades quality against GPU memory.
  [Workflow](https://dev.epicgames.com/documentation/en-us/unreal-engine/how-to-use-the-machine-learning-deformer-in-unreal-engine),
  [API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/NeuralMorphModel).

### 3.3 Baking cloth for the crowd

- Cloth baked into **vertex animation textures** per clip (Houdini soft-body VAT, section 1.5): no solver, any number
  of instances, but fixed to the clips baked and not interactive. **[WebGL2]**, **[pipeline]**
- Cloth baked into **impostor frames** reads well at distance (McDonnell 2006, section 1.7). **[WebGL2]**

### 3.4 One draw per person, nothing drawn twice

- **Mutable** (Unreal's runtime character builder) merges body and garments, **removes the hidden parts** under
  clothing for speed and to stop z-fighting, and **merges mesh sections and textures to cut draw calls**; a "clip
  morph" node cuts a mesh at a plane with a falloff.
  [Mutable overview](https://dev.epicgames.com/documentation/unreal-engine/mutable-overview-in-unreal-engine?lang=en-US),
  [Mutable with MetaHumans](https://dev.epicgames.com/documentation/unreal-engine/using-mutable-and-metahumans-in-unreal-engine),
  [clip morph](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CustomizableObjectNodeModifierClipMorph).
  For us: **[pipeline]**, in Adam's pack builder, per outfit per level.

### 3.5 Wrinkles as texture, not geometry

- **Oat, SIGGRAPH 2007:** wrinkle maps are normal maps added on a base, blended by masks and weights; a stretched and
  a compressed map per region. [Course notes](https://www.advances.realtimerendering.com/s2007/Oat%20-%20Wrinkles%20-%20Course%20notes%20(SIGGRAPH%202007).pdf).
- **Jimenez et al.:** partial-derivative normal maps so blending is a plain sum.
  [Paper](https://graphics.unizar.es/papers/JimenezWrinkles_low.pdf).
- **Müller and Chentanez, SCA 2010:** a finer wrinkle mesh driven by coarse simulated cloth, and a survey of
  pre-computed wrinkle normal maps blended by the base's deformation.
  [Paper](https://matthias-research.github.io/pages/publications/wrinkleMeshes.pdf).
- MetaHuman keeps **animated (wrinkle) maps only at LOD 0 and 1** (section 1.3). All **[WebGL2]**.

---

## 4. Skin, eyes and materials at distance

- **Pre-integrated skin (Penner, SIGGRAPH 2011 / GPU Pro 2):** scattering baked into a lookup texture indexed by
  N·L and curvature; no extra pass. Note the published sample integrated over -π/2..π/2; the correct range is -π..π.
  [Slides](https://www.slideshare.net/slideshow/penner-preintegrated-skin-rendering-siggraph-2011-advances-in-realtime-rendering-course/13966747),
  [notes on the bug](https://jonmoore.squarespace.com/blog/2014/4/19/notes-on-skin-shading.html),
  [implementation notes](https://simonstechblog.blogspot.com/2015/02/pre-integrated-skin-shading.html).
  Unreal's "Preintegrated Skin" shading model is described as cheaper and less accurate than "Subsurface Profile".
  [Unreal shading models](https://dev.epicgames.com/documentation/en-us/unreal-engine/shading-models-in-unreal-engine).
  **[WebGL2]**
- **Separable subsurface scattering (Jimenez et al., CGF 2015):** two 1D blurs, seven samples a pixel, **under
  0.5 ms at 1080p** on a Radeon HD 7970 and **0.39 ms on PS4** for portrait shots; regions with no skin are skipped by
  stencil. [Paper](https://graphics.unizar.es/papers/Separable-Subsurface-Scattering.pdf),
  [Activision report](https://www.activision.com/cdn/research/Separable_Subsurface_Scattering_Expanded_Technical_Report_NEW.pdf).
  Its cost follows skin pixels on screen, so it suits the few people close to the camera. **[WebGL2]**
- Whole-character cost reference: Activision's 2013 face demo ran at **180 fps on a GTX 680**.
  [Jimenez blog](https://www.iryoku.com/?p=1595).
- **Drop by level (MetaHuman, section 1.3):** body correctives and animated maps off after LOD 1; blendshapes only at
  LOD 0; skin influences 12, then 8, then 4.
- **Eyes:** Unity HDRP's plain "Eye" uses a low-cost caustic; "Eye Cinematic (with caustic)" is the expensive one.
  [Unity eye master stack](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/master-stack-eye.html).
  Past a few metres an eye is a handful of pixels; a baked iris colour, one specular highlight, then nothing.
  (Our inference.) **[WebGL2]**
- **Textures:** texture arrays for variety (section 1.8). A positive LOD bias on far people's textures saves bandwidth;
  GLSL ES 3.00's `texture()` takes a bias argument in fragment shaders and WebGL2 samplers have MIN/MAX LOD. No source
  measured this for crowds; treat it as an idea to measure. **[WebGL2]**

---

## 5. Shadows for crowds

- **Capsule shadows (Unreal):** soft shadows from the capsules of the physics body; **tiled, half resolution with a
  depth-aware upsample**; on a Radeon 7870 at 1080p with 10 capsules, **0.29 ms for one character and 0.05 ms for
  each additional one**. Unreal requires compute for it and recommends direct capsule shadows as a **cheaper
  scalability option than detailed shadow maps**.
  [Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/capsule-shadows-overview-in-unreal-engine).
  Unreal's version is compute; the same maths in a fragment shader over each person's screen rectangle, with capsules
  in a texture, is **[WebGL2]**.
- **The Last of Us (Iwanicki, SIGGRAPH 2013):** characters approximated by **spheres**, occlusion computed
  analytically, directional shadow as a cone test whose angle sets the penumbra, each occluder's reach capped.
  [SIGGRAPH history](https://history.siggraph.org/learning/lighting-technology-of-the-last-of-us-by-iwanicki). **[WebGL2]**
- **Impostor shadows (Tecchia 2002):** the impostor image for the light's direction laid on the ground; negligible
  cost (section 1.4). **[WebGL2]**
- **Screen-space contact shadows (Bend Studio, Days Gone, first used for sun shadows in 2019):** catch the small
  contact detail shadow maps miss; code and SIGGRAPH 2023 talk published.
  [Bend blog](https://bendstudio.com/blog/inside-bend-screen-space-shadows). Bend's version is a compute pass; a
  per-pixel ray march in a fragment shader is **[WebGL2]**.
- **Shadow LOD:** BioWare draws **decimated strands** into hair shadows and turns off hair simulation that affects no
  visible shadow (section 2.2). Our shadow pass has its own triangle budget (2 M on High), so people in shadow maps
  should use a level or two below their main-pass level, and far people should not cast into shadow maps at all.
- **Blob shadows** (a soft dark quad under each person) are the floor: one instanced draw for all. **[WebGL2]**

---

## 6. WebGL2 or WebGPU at a glance

| Technique | Where it runs |
|---|---|
| Animation textures, instanced skinning, DQ skinning, pose interpolation | WebGL2 |
| Vertex animation textures (bodies and baked cloth) | WebGL2 |
| Impostors (view sheets, octahedral, per-joint flat, polypostors) and their shadows | WebGL2 (bake in pipeline or by render-to-texture) |
| Hair cards, helmets, hashed alpha, coverage-preserving mips | WebGL2 |
| Strands as camera-facing strips with pixel-width clamp and strand decimation | WebGL2 (vertex pulling from textures) |
| Thick-hair cluster LOD (Huang et al.) | WebGL2 with the level picked in wasm |
| Strand visibility buffer and sample dedup (Frostbite) | WebGPU only as built |
| Software-rasterized strands (Dragon Age, Lipp et al.) | WebGPU only; 64-bit atomics not in core WGSL |
| Hair simulation on many strands | WebGPU compute, or wasm for guide strands of the nearest few |
| Cloth: position-based solver | wasm worker (current); WebGPU compute possible |
| Cloth: PCA subspace decompression | WebGL2 vertex shader |
| Cloth: learned network step | wasm (small MLP or GRU per person) |
| Pre-integrated skin, separable SSS, wrinkle maps, texture arrays | WebGL2 |
| Capsule, sphere, blob, impostor shadows; contact shadows | WebGL2 (Unreal's tiled capsule pass is compute) |
| Animation budget, LOD choice, LOD sync | wasm |

---

## 7. The ten techniques most worth adopting for our eight levels

A proposed ladder first, to hang them on. Thresholds are a 1.75 m person's height in pixels at 1080p (scale with
viewport height); distances use the ruler at the top. These are proposals to measure, not settled values.

| Level | Height on screen | About | Hair | Clothes | Face and skin | Animation | Shadow |
|---|---|---|---|---|---|---|---|
| L0 | over 500 px | under 3 m | strands (Ultra/High, nearest 1 to 2 only) else full cards | position-based sim, full rate | full face rig, wrinkle maps, SSS, full eyes, body hair strands | full skeleton, every frame | shadow map + contact |
| L1 | 250 to 500 | 3 to 6.5 m | decimated strands with width compensation, or full cards | sim at reduced rate or subspace, wrinkle maps | reduced face joints, wrinkle maps, pre-integrated skin, shells for body hair | full skeleton | shadow map (one level down) |
| L2 | 120 to 250 | 6.5 to 14 m | cards (about 10k verts) | skinned, baked wrinkle normals | expressions by few joints, no blendshapes, simple eyes | full body, face reduced | shadow map (L4 mesh) or capsules |
| L3 | 60 to 120 | 14 to 27 m | fewer cards (about 3k) | merged body+clothes+shoes, hidden faces removed, one draw | 4 influences, one texture-array layer | every 2nd frame, interpolated | capsules |
| L4 | 30 to 60 | 27 to 55 m | helmet mesh (about 500 verts) | merged | colour masks only | animation texture, about 11 to 20 bones | capsules or blob |
| L5 | 15 to 30 | 55 to 110 m | helmet (about 250) | merged, about 500 triangles total | masks | animation texture or VAT, every 4th frame | blob |
| L6 | 6 to 15 | 110 to 270 m | in the impostor | in the impostor | in the impostor | impostor frames | impostor shadow or blob |
| L7 | under 6 | over 270 m | | | | | none |

L7 is a coloured sprite or point, or nothing.

The ten, in order of value for cost:

1. **One LOD choice per person by screen height, synced across parts** (MetaHuman LODSync: face and hair 8 levels,
   body 4, two steps above the neck for one below), with hysteresis so nobody flickers between levels. Made in wasm
   once per person per frame. Everything else hangs on it. [1.3]
2. **Animation textures and instanced skinning in the vertex shader for everyone past L2**, with fewer bones far
   away (11 bones in AC Unity's far tier) and an animation budget that updates far people every Nth frame and
   interpolates (Unreal's allocator: 1 ms cap, up to every 10th frame). GPU Gems 3 drew 9,547 people in 160 draws
   this way. WebGL2. [1.5, 1.6]
3. **Hair ladder strands, cards, helmet, all baked by Adam** from the same groom with shared card textures so
   levels do not pop (Unreal's card generator; Huang et al.'s popping finding). Strands only on Ultra/High for one or
   two people, with curve decimation plus thickness compensation and a pixel-width clamp; cards for everyone else, as
   MetaHuman does on Mac. Strand heads cost 2 to 5 ms each elsewhere; our frame is 7 ms. [2.1 to 2.3]
4. **Hashed alpha and coverage-preserving mips for every card**, so distant hair keeps its volume without sorting or
   shimmer. WebGL2, cost about one hash per pixel. [2.4]
5. **Cloth simulated only for the nearest few within a fixed budget, blended to skinned beyond**, with a lower solver
   rate and sleeping before the switch (Havok's skinned transitions; PhysX's linear cost in solver Hz; Frostbite's
   simulate-a-fraction). For the middle ring, a **PCA subspace decompressed in the vertex shader** (Holden et al.,
   300 to 5,000x faster) or baked wrinkle normals. [3.1, 3.2, 3.5]
6. **One merged draw per person from L3 on, with skin under clothes removed** (Mutable's approach), built per outfit
   per level in Adam's pack. Cuts draws and overdraw and stops z-fighting. [3.4]
7. **Variety from masks, texture arrays and per-instance data, spent on the head, hair, headwear and top** (Eye-catching
   Crowds; Clone Attack: appearance repeats show far more than motion). Lets a few base bodies and clips go a long way.
   WebGL2. [1.7, 1.8]
8. **Material ladder: wrinkle maps and correctives at L0 to L1 only, pre-integrated skin instead of screen-space
   scattering past L1, plain eyes, 8 then 4 influences** (MetaHuman's table, Penner, Unreal's own shading models).
   Screen-space SSS stays for close skin only (0.4 to 0.5 ms a frame on console). [4]
9. **Impostors for the far ring, switched at one texel per pixel**, with cloth and hair baked into the frames
   (Geopostors' rule; McDonnell 2006 on cloth; Tecchia's mirroring halves memory). Per-joint flat impostors or
   polypostors if memory bites (polypostors: up to 30x less). Keep them beyond the distance at which people spot them
   (15.5 m for classic impostors in Beacco's study). Measure memory: views x frames x clips grows fast. [1.4]
10. **A shadow ladder**: shadow-map casters only near, drawn one or two levels down and with decimated hair; capsule
    or sphere shadows in the middle (Unreal: 0.05 ms per extra character); blob or impostor shadows far; none for L7.
    Keeps people inside the 2 M-triangle shadow budget. [5]

## Gaps and what was not checked

The shared web-search limit was reached near the end of this pass. Not found or not opened: the Toledo et al. survey;
the numeric thresholds in "Smooth Movers" and Hamill 2005; the TressFX 4.x LOD parameters (in a developer guide PDF);
Frostbite's later hair blog posts; any Horizon Forbidden West hair-card pipeline talk; official Chaos Cloth LOD
documentation; Hitman's crowd slides; a measured study of texture LOD bias for crowds. The 15.5 / 10.7 / 8.9 m
impostor detection figures come from the indexed abstract of Beacco et al.'s 2015 poster, not the PDF. The "one motion
per 25 characters" figure is second-hand. Every cost above was measured on other hardware; none was measured on the
M3 Pro, and each needs a before and after in our own benchmark before it is relied on.
