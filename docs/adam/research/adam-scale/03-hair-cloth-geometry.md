# Adam at scale 03: hair, clothing and dense geometry in AAA games, and what fits a browser

13 Dec 2026. Research only: nothing in the game or in Adam was changed. The question: how do shipped games and
big engines make **hair, clothing and dense character geometry** scale to many people, and what of it fits Adam
(strand-grown hair made into cards, per-body fitted and skinned garments with live cloth near, placed shoes of about
155k triangles each with no levels yet, jewellery, eight levels picked by screen height) in a three.js WebGL2 game that
is moving to WebGPU, with Rust in wasm workers, on an M3 Pro, at 120 fps.

Earlier research this builds on, and does not repeat in full:
`docs/adam/research/crowds/01-games.md` (what shipped games did with crowds),
`02-hair-cloth-skin-crowd-papers.md` (papers on hair, cloth, skin, crowd shadows),
`03-engine-gpu-web.md` (Unreal/Unity crowd systems, GPU skinning, browser limits),
`docs/adam/research/cloth/nedo.md` (NeDO tested against Adam's cloth).

**Marks.** [Primary] = the studio's or vendor's own talk, paper or docs, read for this file. [Secondary] = a write-up
of a talk or a press summary. [Unverified] = I could not read the source itself; treat the number as a lead.
**Where it runs for us:** [WebGL2] every preset, [WebGPU] High/Ultra only, feature-detected, [wasm] Rust in a worker,
[pipeline] decided once offline (Adam's pack builder or `tools/`).

**The ruler** (`.claude/skills/perf-gate/references/budgets.md`): a frame is 7.0 ms at 120 fps, 14.0 at 60.
High: 1,200 draw calls in all passes, 4 M triangles in the main pass, 2 M in the shadow passes, 1.2 GB of GPU memory.
Low: 350 draws, 1 M and 0.3 M triangles, 450 MB. An always-on effect may take 0.1 / 0.25 / 0.5 / 1.0 ms (Low to Ultra).
What Adam costs today (`src/core/quality.ts`, `humanLadder`): L0, Adam's editor person with strands and live
cloth, measured 25 to 47 ms p99 a frame; the street's hair cards 616 to 5,692 triangles a head with alpha to coverage.

---

## 0. The short version

1. **Nobody ships strands on a crowd at 60 fps.** Frostbite's long strand hair cost 4.7 ms physics + 4.5 ms render on
   a PS4 for one head. Indiana Jones fits its *whole* strand hair into about 2 ms for an average shot (1.95 ms base PS5
   at 1800p, 2.39 ms Series S at 1080p), and only by capping 2 M segments a frame and 2,000 a 64x64 tile; without
   levels only 7 heads fit.
   Dragon Age: The Veilguard spends 3 ms at 60 fps on eight strand heads and swaps to cards on Series S and low PC.
   MetaHuman gives Mac and iOS cards only. GTA VI reportedly puts strands on every pedestrian, at 30 fps.
2. **The ladder everyone uses is strands (1 or 2 heroes) → cards → a helmet mesh → the hair in the scalp's colour.**
   MetaHuman's numbers: strands at LOD 0-1 (50k, 25k), cards 30k → 1.5k vertices at LOD 0-4, a helmet of 500, 250,
   100 vertices at LOD 5-7, hair physics only to LOD 2.
3. **Hair cost is pixels and segments, not heads.** Every strand system that scales decimates by screen size (keep a
   random prefix of strands, thicken the rest), shades per vertex not per pixel, and bakes self-shadowing offline.
4. **Alpha:** hashed alpha costs 0.1 to 0.3 ms at 1080p over plain alpha test and stops cards thinning out with
   distance; alpha to coverage needs a multisampled buffer; Apple's GPUs want alpha-tested draws *after* all opaque.
5. **Cloth is simulated near only, in every engine that ships it.** Further out it is skinned, with wrinkles as normal
   maps. The learned shortcuts are cheap: Madden's Swish costs 20 µs CPU + 115 µs + 5 µs GPU a person on a console
   and 3 MB of normal maps a garment; Ubisoft's subspace physics targets tens to hundreds of µs an object.
6. **XPBD costs what PBD costs** (under 2% more a step; 0.97 ms for a 64x64 cloth at 20 iterations on a GTX 1070), and
   many substeps of one iteration beat one step of many iterations.
7. **Merge a person into one draw at distance.** Unreal's own example: 50 people of 3 parts are 150 draws, merged 50.
   Cull the body under the clothes in the pipeline (Mutable, Simplygon). Our High budget is 1,200 draws in *all*
   passes: 60 people x 8 parts x (main + 3 cascades) would be 1,920.
8. **Dense geometry:** shipped near characters sit at 20k to 85k triangles (AC Unity 20k, Killzone SF 40k, Ryse's hero
   85k), far crowd people at 1,700 to 2,000 (AC Unity, 11 bones, 29 prebuilt looks). **One 155k shoe is nearly two of
   Ryse's hero, or four Killzone SF characters**; a pair on 60 people would be 18.6 M triangles, 4.6 times all of
   High's main pass.
9. **Nanite for skinned meshes exists (UE 5.5+) but not for us:** no morph targets, opaque/masked only, and the WebGPU
   port is 98% software-rasterised and lacks 64-bit atomics. meshoptimizer's LODs, meshlets and quantisation do fit.
10. **Far people are baked:** vertex animation textures or impostors, capsule or blob shadows (Unreal's capsule shadows:
    0.29 ms for one person + 0.05 ms each more), shadow casters a level or two below the main pass.

---

## 1. Hair

### 1.1 The forms, from dearest to cheapest

| Form | What it is | Who | Typical size |
|---|---|---|---|
| Strands | every hair a polyline, simulated, drawn as thin strips or software-rasterised lines | Frostbite (FIFA, Veilguard), IJGC, UE grooms, TressFX, HairWorks | 10k-65k strands, 75k-2M points a head |
| Cards | strips of quads textured with a clump of hair, alpha-masked | almost every game; MetaHuman LOD 0-4 | 30k → 1.5k vertices (MetaHuman) |
| Helmet / shell mesh | a closed mesh over the scalp, plain or with a few fins | MetaHuman LOD 5-7, crowd LODs | 500, 250, 100 vertices |
| Shells and fins | concentric translucent layers sampled from a volume texture | short fur, fuzz | few layers |
| Texture only | the hair's colour painted into the scalp | far crowds | 0 extra |

[Primary] [MetaHuman LOD spec](https://dev.epicgames.com/documentation/en-us/metahuman/platform-support-and-lod-specifications-for-metahumans),
[shells and fins, Lengyel et al. 2001](https://hhoppe.com/proj/fur/).

MetaHuman's ladder, in vertices (head and hair only; the body has 4 levels: 30,500, 7,600, 3,350, 1,507):

| LOD | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Head | 24,000 | 12,000 | 6,000 | 2,500 | 1,300 | 560 | 270 | 130 |
| Head joints | 713 | 529 | 397 | 283 | 84 | 70 | 41 | 26 |
| Skin influences | 12 | 12 | 12 | 8 | 8 | 8 | 4 | 4 |
| Hair strands | 50,000 | 25,000 | | | | | | |
| Hair cards (vertices) | 30,000 | 15,000 | 10,000 | 3,000 | 1,500 | | | |
| Hair helmet (vertices) | | | | | | 500 | 250 | 100 |
| Facial hair cards | 15,000 | 7,000 | 3,000 | 1,000 | 500 | | | |

Hair physics runs on LOD 0-2 only; 669 blendshapes at LOD 0; animated wrinkle maps on LOD 0-1; Mac and iOS get cards
only. LODSync pairs levels: at MetaHuman LOD 0 the hair is drawn at its own LOD 1. [Primary, same page]

**For us:** Adam already has eight levels; this table is the nearest published ladder to copy shape from. Strands
belong at L0 only (and not on the street), cards at L1-L3, a helmet at L4-L5, the scalp's colour beyond.

### 1.2 Frostbite strand hair (Tafuri, SIGGRAPH 2019)

[Primary] [Slides](https://www.advances.realtimerendering.com/s2019/hair_presentation_final.pdf).

- **Numbers, base PS4, 900p, no MSAA, every strand simulated and drawn:**

  | Asset | Strands | Points | Physics | Render |
  |---|---|---|---|---|
  | Long hair | 10,000 | 240,000 | 4.7 ms | 4.5 ms |
  | Short hair | 15,000 | 75,000 | 0.4 ms | 1.9 ms |

- Simulating **1/10 of the strands** and interpolating the rest was about **5x** faster.
- Strands are triangle strips widened to at least a pixel. A visibility buffer with MSAA, then screen-space shading;
  **deduplicating samples that hit the same strand gave about 2x**.
- Shading: Marschner with Karis's approximations, the TT lobe's distribution in a 2D lookup table, dual scattering.
  Shadows and multiple scattering from **4 deep opacity map layers**. Automatic LOD was named future work.

**For us:** one head at these numbers would take most of a 7 ms frame on an M3 Pro. Simulating a tenth of the strands
(guides) and interpolating is the cheap win, and is [wasm] for the guides or [WebGPU] for all.

### 1.3 Indiana Jones and the Great Circle (MachineGames, SIGGRAPH 2025)

[Primary] [Slides with notes](https://www.advances.realtimerendering.com/s2025/content/Strand%20Hair%20in%20IJGC%20-%20Final%20Slides%20(Post-Conference).pdf).
The most complete published account of strands for *every* character at 60 fps.

- **Target and budget:** 60 fps on Series S/X, PS5 and ray-tracing PCs; about **2 ms** for the worst case. No card
  fallback (two corpses use cards; animal fur is partly cards).
- **Cost by pass, ms, an average shot, async compute off:**

  | Pass | Series S 1080p | Series X 1800p | PS5 1800p | PS5 Pro 2160p |
  |---|---|---|---|---|
  | Simulation | 0.49 | 0.36 | 0.36 | 0.29 |
  | Skinning | 0.17 | 0.14 | 0.14 | 0.14 |
  | Culling | 0.10 | 0.09 | 0.08 | 0.07 |
  | Rasterisation | 0.61 | 0.55 | 0.55 | 0.45 |
  | Shading | 0.62 | 0.40 | 0.39 | 0.26 |
  | Composition | 0.40 | 0.40 | 0.42 | 0.43 |
  | **Total** | **2.39** | **1.94** | **1.95** | **1.64** |

  Async compute hides about 0.5 ms (Series S is over budget without it). Their first simple software rasteriser,
  with two hair models on screen and per-pixel lighting, cost 8.4 ms (cull + raster) plus 2.6 ms (shade + compose) on
  Series X: the 5x came from the tricks below.
- **Level of detail:** strands are stored in **random order**, a level keeps a **prefix** and **thickens** the rest
  (after Taillandier 2020). Caps: **65k strands** a model on PC High/Series X/PS5, **32k** on PC Low/Series S/Steam
  Deck; **2,000 segments per 64x64 tile** and **2 million segments a frame**. Far models skip every other vertex,
  which helps shading but not rasterisation. **Without levels only 7 hair models fit a frame; with them, everyone.**
- **Simulation:** PBD on every strand; collisions against prebaked head SDFs (0.25 MB each). Roots are skinned to the
  parent mesh's triangles: 80 bytes a strand (for 5 mesh LODs).
- **Rasterisation:** a conservative software rasteriser in async compute writes a visibility buffer with atomics:
  3 depth-ordered front fragments plus a layer of additive coverage. The payload was cut from 64 to **32 bits: a 22-bit
  segment id and 10 bits of depth normalised inside the model's bounds** (enough to sort, not a depth buffer). A tiled
  atlas of 64x64 tiles (2 M pixels, 32 MB) is allocated per model from its visible bounds. Wave intrinsics batch the
  atomics. Counting sort of segments under 100 µs.
- **Shading per vertex**, Marschner without glints plus multiple scattering. **Self-shadowing baked offline by ray
  tracing into L1 spherical harmonics** per vertex. They rejected deep opacity maps (memory; rasterising twice per
  light) and stochastic volume tracing (about 6 ms on Series S).
- **Hair shadow on skin:** a 48^3 density volume, raymarched 6 steps a light. **Hair shadow on the world:** a sculpted
  proxy mesh, for the player only.
- **Composition:** one camera-facing quad per hair model, sorted back to front with other blended geometry.
- **Memory:** 131 MB fixed (69 MB simulation, 62 MB render); 10 to 30 MB per LOD 0 asset; no streaming.

**For us:** this is the template for strands on [WebGPU], and the 32-bit payload matters: WGSL only has 32-bit atomics,
and IJGC proves 32 bits is enough. Wave intrinsics are WebGPU subgroups, shipped in Chrome 134 and not in Safari or
Firefox ([Chrome blog](https://developer.chrome.com/blog/new-in-webgpu-134)), so the atomics would not be batched there.
Rough scaling (mine, unmeasured): an M3 Pro has roughly a third of a PS5's memory bandwidth (about 150 against
448 GB/s) and well under its compute, so expect 2 to 3 times PS5 times. That is 4 to 5 ms for IJGC's worst case:
**strands are an Ultra close-up for one or two people, never the street.** The parts that are cheap anywhere: per-vertex
shading, baked SH self-shadowing ([pipeline], computed in Rust), strand-prefix LOD with thickening, a sculpted proxy
for hair shadows.

### 1.4 Dragon Age: The Veilguard (BioWare on Frostbite, 2024)

[Primary] [EA tech blog](https://www.ea.com/technology/news/strand-hair-dragon-age-the-veilguard).

- About **50,000 strands** a character; over 100 styles; strands up to 255 points.
- Render budget on consoles with **eight hair assets on screen: 3 ms at 60 fps, 6.5 ms at 30**. Simulation about
  **2 ms** of GPU, spikes near 5 ms on loads and teleports, and does not scale with resolution.
- Memory: 128 MB fixed for eight assets, plus 300 to 600 MB with quality and resolution (about 400 MB on PS5/Series X).
- A compute software rasteriser composited into the frame; hair split into opaque and transparent at an alpha cutoff;
  a transparent-hair depth texture and a stencil mask order it against other transparent objects.
- **Simulation off for off-screen or distant hair**, which then casts no visible shadow. **Shadows use decimated
  strands.** Hair renders at its own resolution between a floor and a ceiling. **Series S and low PC settings swap
  strands for cards**, mainly for memory.

**For us:** the memory line is the warning for a 1.2 GB High budget: strands for more than a couple of heads do not fit.

### 1.5 Unreal grooms: levels, cards, meshes

[Primary] [Groom LOD](https://dev.epicgames.com/documentation/unreal-engine/setting-up-level-of-detail-for-grooms-in-unreal-engine),
[cards and meshes](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-cards-and-meshes-for-grooms-in-unreal-engine),
[Hair Card Generator](https://dev.epicgames.com/documentation/unreal-engine/hair-card-generator-for-grooms-in-unreal-engine).

- Up to **8 levels per hair group**, each strands, cards or a mesh. Strands and cards keep skinning, RBF (fitting to a
  new head) and simulation; meshes keep RBF only. Per level: curve decimation, vertex decimation, an angular
  threshold, a screen size, a **thickness scale**, simulation on or off.
- **Auto** mode trims curves continuously by screen size with a bias; Manual picks per level.
- Cards and meshes share one texture list: depth, coverage, tangent, attributes (root UV, coordinate along the strand,
  seed), auxiliary; colour and roughness are generated from the groom.
- **Hair Card Generator** (experimental): Num Clumps (each clump 3 cards), Num Flyaways, Num Textures, Num Triangles,
  Max Vertical Segments, **Reduce Cards from Previous LOD** so lower levels keep the textures and do not pop.
- UE's strands use deep opacity maps plus a runtime voxelisation for shadows and transmission
  ([debugging grooms](https://dev.epicgames.com/documentation/unreal-engine/debugging-grooms-in-unreal-engine)).

**For us:** "lower levels reuse the higher level's card textures" is the rule to copy, so a level switch changes
triangles, not the picture.

### 1.6 TressFX and HairWorks

- **TressFX 5** (AMD, GDC 2022): continuous LOD; ShortCut transparency with **K = 3** nearest layers, the rest shaded
  once; deep shadows read 20 layers of the per-pixel linked list.
  [Primary] [Deck](https://gpuopen.com/download/UE4_TressFX_5_0.pdf), [code](https://github.com/GPUOpen-Effects/TressFX).
  No LOD timings published.
- **Earlier TressFX:** about 19,000 strands and 0.22 M vertices simulated in under 1 ms on high-end GPUs (GPU Pro 5)
  [Unverified, search snippet only]. Tomb Raider (2013) could afford it on one character; about 15 quads a strand
  and an average of 8 layers in the linked list [Secondary].
- **HairWorks:** about **3 to 5 ms a character** at medium distance; far levels thin the density, widen the strands
  and cut control points.
  [Primary] [Performance guide](https://archive.docs.nvidia.com/gameworks/content/artisttools/hairworks/HairWorks_artistsPerformanceGuide.html).

**For us:** per-pixel linked lists need unbounded per-pixel memory and atomics: [WebGPU] only, and not worth it for a
crowd. ShortCut's "K nearest layers, rest approximated" is the idea worth keeping for hair close up.

### 1.7 Strand LOD research (2023 to 2026)

- **Huang et al., EGSR 2025:** clusters of strands become elliptical "thick hairs" with a matching scattering model;
  level picked by projected width (2 px) with the previous frame's choice. RTX 3090: far hair **0.4 ms against 5.3**
  (about 13x), near unchanged; 78% more memory.
  [Primary] [Project](https://kuiwuchn.github.io/hairlod.html), [arXiv](https://arxiv.org/abs/2405.10565).
- **Lipp, Jarabo, Wimmer, Bode, I3D 2026:** software-rasterised one-pixel lines with filtered LOD; 127k strands, RTX
  5080 1080p: 3.35 ms close, 0.36 ms far, against 13.6 and 9.7 ms for a mesh-shader method without LOD. Needs 64-bit
  atomic min with a fallback. [Primary] [arXiv](https://arxiv.org/abs/2607.04230).
- **Bhokare and Yuksel, SIGGRAPH 2023 Real-Time Live:** hair meshes rendered as strands on the fly, "hundreds of
  characters" [Secondary].

**For us:** the 2-pixel-width rule and "pick with last frame's answer" are [wasm]-cheap and hold for cards too.

### 1.8 Cards from strands, automatically

- **Unreal's Hair Card Generator** (above): clumps, textures and levels from the groom.
- **"Auto Hair Card Extraction" / DiffHairCard (ACM TOG 2025):** fits cards to strands with differentiable rendering;
  with the same 351 cards and 20 textures it beats both Unreal's generator and MetaHuman's hand-made cards, and shares
  textures across levels. [Primary] [arXiv](https://arxiv.org/html/2505.18805v2).

**For us:** Adam already grows strands and makes cards; the levels below should be cut from the same cards (fewer
triangles per card, then fewer cards, same atlas) in [pipeline], then a helmet baked from them.

### 1.9 Transparency: test, hash, coverage, blend

| Method | Cost | Sorting | Look at distance | Notes |
|---|---|---|---|---|
| Alpha test | cheapest | none | thins out, vanishes in coarse mips | breaks early-Z / HSR on tile GPUs |
| Hashed alpha (Wyman & McGuire 2017) | +0.1 to 0.3 ms at 1080p, GTX 1080 | none | holds coverage | noisy without TAA |
| Coverage-preserving alpha mips (Castaño) | offline | none | holds coverage | fixes thinning for any method |
| Alpha to coverage | needs MSAA | none | smooth edges | plain A2C dithers in a fixed pattern; hashed A2C does not |
| Two-pass (opaque core, then blended edges) | 2 to 3 geometry passes | partial | best | Scheuermann 2004, CDPR (Wronski 2014) |
| Linked lists / OIT | per-pixel memory | none | best | TressFX; [WebGPU] |

- **Hashed alpha** [Primary] [paper](https://research.nvidia.com/sites/default/files/pubs/2017-02_Hashed-Alpha-Testing/Wyman2017Hashed.pdf):
  the threshold comes from a hash of object-space position, so it is stable on skinned meshes. Bearded man (7.6k
  triangles): plain test 0.14 ms, hashed 0.16 ms, stochastic 0.58 ms. Without temporal averaging the hash is visible.
- **Coverage-preserving mips** [Primary] [Castaño](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/).
- **Alpha to coverage explained** [Secondary, credible] [Ben Golus](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f).
- **three.js** has both `alphaHash` and `alphaToCoverage` on every material
  ([docs](https://threejs.org/docs/pages/Material.html)).
- **Two passes:** Scheuermann (ATI, 2004) draws an opaque depth prepass, then shades at equal depth, then blends back
  and front faces ([sketch](https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Scheuermann_Practical-Real-Time-Hair-Rendering-and-Shading.pdf));
  CDPR's hybrid costs three geometry passes ([Wronski](https://bartwronski.com/2014/07/20/hair-rendering-tricks/)).
- **Apple's tile GPUs** [Primary] [WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632/),
  [Metal TBDR guide](https://developer.apple.com/documentation/metal/tailor-your-apps-for-apple-gpus-and-tile-based-deferred-rendering):
  hidden-surface removal works only while fragments are opaque. Draw **opaque first, then anything that discards or
  writes depth from the shader (alpha test), then blended**. Apple's MSAA stores extra samples only on edge pixels,
  so 4x MSAA is cheaper there than on desktop GPUs.

**For us:** the street hair (`src/hair/street.ts`) and Adam's cards (`src/human/hair/draw.ts`) use alpha to coverage
in one pass, but every preset's post chain is FXAA (`Quality.aa`). Alpha to coverage only grades coverage in a
multisampled buffer; on a single-sample one it falls back to a hard threshold, which is implementation-defined.
**Check which buffer the hair draws into.** If it has no samples, hashed alpha with coverage-preserving mips is the
cheaper fix than MSAA (4x MSAA cost about 5 ms more a frame than FXAA at 1080p on 8 Oct, per `Quality.aa`). Draw all
cards after all opaque bodies and garments.

### 1.10 Shading cost: Marschner against Kajiya-Kay

- **Kajiya-Kay:** one anisotropic lobe, cheap. Scheuermann's version adds a second shifted lobe; Unity HDRP calls it
  "Approximate", moderate cost, cards only, and recommends strands for main characters and cards for the rest
  ([HDRP hair](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/master-stack-hair.html)).
- **Marschner** (R, TT, TRT lobes): Karis's 2016 version uses a Gaussian longitudinal term, a fixed constant in place
  of a costly per-lobe term, and leans on shadows for scattering; he noted "most everyone in games is still using
  Kajiya-Kay" ([Primary] [Karis, PBS 2016](https://blog.selfshadow.com/publications/s2016-shading-course/karis/s2016_pbs_epic_hair.pdf)).
  Frostbite puts the TT distribution in a 2D lookup; IJGC shades per vertex.

**For us:** the street hair already uses Kobina's Marschner lobes with one atlas fetch a pixel. Lookup tables in place
of arithmetic suit Apple GPUs (see `apple-gpu-shader-costs` in memory: texture reads are cheaper than hash maths).
Far levels drop to one lobe, then to no specular at all on the helmet.

### 1.11 Hair in shadows

| Technique | Who | Cost | For us |
|---|---|---|---|
| Deep opacity maps (4 layers) | Frostbite 2019, UE | an extra raster per light | [WebGL2] possible, too dear per person |
| Baked SH self-shadow per vertex | IJGC | 0 at run time | [pipeline], all levels with cards |
| Density volume raymarch (48^3, 6 steps) | IJGC, hair on skin | small, per hero | Ultra hero only |
| Sculpted proxy mesh as caster | IJGC, player only | one small mesh | every level: the helmet is the caster |
| Decimated strands in shadow pass | Veilguard | fewer segments | cards: a lower card level casts |
| No simulation when off-screen / far | Veilguard | saves sim | the cloth/hair workers skip them |

**For us:** hair cards should not cast their own shadows past L1; the helmet (or the head's capsule) casts instead.

### 1.12 GTA VI and RDR2

- **GTA VI:** Digital Foundry's November 2026 review, as summarised by others, says physics-based strand hair is on
  every pedestrian and that crowd and hair simulation is a main reason for the 30 fps cap; LOD changes are barely
  visible ([Shazoo summary](https://shazoo.ru/2026/11/18/194300/digital-foundry-razobrala-gta-6-1440p-30-fps-i-vozmozno-lucsaia-trassirovka-lucei-v-igrax)).
  [Secondary; nothing from Rockstar, no numbers.]
- **RDR2:** a frame study shows hair data in the G-buffer's alpha, consistent with cards, but nothing confirms the
  method ([imgeself](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2)). [Unverified]

**For us:** the one game said to put strands on a crowd pays for it with half our frame rate floor.

### 1.13 A hair ladder for Adam, from the sources (a proposal, not measured)

| Adam level | Hair | Alpha | Shadow | Physics |
|---|---|---|---|---|
| L0 (editor, 1-2 people, Ultra) | strands, prefix LOD + thickening, per-vertex shading | blended / two-pass | proxy caster + baked SH | guides in [wasm], rest interpolated |
| L1 | cards, full set | hashed (or A2C with MSAA), after opaque | card level 3 casts | cards follow the head (springs at most) |
| L2-L3 | cards, fewer triangles per card, same atlas | hashed | helmet casts | none |
| L4-L5 | helmet mesh, colour/roughness baked from the cards | opaque | with the body | none |
| L6+ | scalp colour only | opaque | none / blob | none |

---

## 2. Clothing

### 2.1 Simulate near only; skin everywhere else

- **Havok Cloth for UE 5.5:** cloth meshes of different detail switched by camera distance, with smooth transitions
  to and from plain skinned cloth. [Primary] [Havok blog](https://www.havok.com/blog/how-havok-evolved-unreal-5-5/).
- **Unreal Chaos Cloth:** per-LOD cloth settings; the simulation interface asks `ShouldSimulateLOD`, and the usual way
  to stop cloth at distance is a lower mesh LOD with no cloth
  ([Intel](https://www.intel.com/content/www/us/en/developer/articles/technical/unreal-engine-blueprint-cpu-optimizations-for-cloth-simulations.html));
  a multi-resolution config node exists in the Dataflow graph
  ([SimulationMultiResConfig](https://dev.epicgames.com/documentation/unreal-engine/node-reference/Dataflow/SimulationMultiResConfig)).
  Epic staff say instanced skinned meshes (the crowd path) do not support cloth [Secondary, forum].
- **NvCloth:** cost rises with solver frequency; 240 Hz is 4 iterations a frame at 60 fps.
  [Primary] [User guide](https://docs.nvidia.com/gameworks/content/gameworkslibrary/physx/nvCloth/UserGuide/Index.html).
- **Ubisoft (Vaisse, GDC 2015):** moving cloth from C++ to compute shaders on Xbox One/PS4 was more than 10x faster;
  on Xbox 360, 34 dancers took about 5 ms of CPU [Secondary, from slide summaries]
  ([GDC Vault](https://www.gdcvault.com/play/1022350/Ubisoft-Cloth-Simulation-Performance-Postmortem)).
- **AC Unity's far people** have no physics at all (`crowds/01-games.md` 3.1).

**For us:** Adam's L0 cloth (25 to 47 ms p99) is the editor's; in the street, live cloth at L0 only, at most the
nearest one or two people, in [wasm] workers, with everything else skinned.

### 2.2 XPBD and small steps: what a solver step costs

- **XPBD** (Macklin, Müller, Chentanez, MIG 2016) makes stiffness independent of iteration count and time step, for
  one extra number per constraint. Hanging cloth of a **64x64 grid, 24k distance constraints**, GPU Jacobi solver on a
  GTX 1070, ms per step:

  | Iterations | 20 | 40 | 80 | 160 |
  |---|---|---|---|---|
  | PBD | 0.95 | 1.75 | 3.25 | 5.61 |
  | XPBD | 0.97 | 1.78 | 3.34 | 5.65 |

  [Primary] [Paper](https://matthias-research.github.io/pages/publications/XPBD.pdf).
- **"Small Steps in Physics Simulation"** (Macklin et al., SCA 2019): n substeps of one iteration converge better than
  one step of n iterations, at about the same cost
  ([EG library](https://diglib.eg.org/handle/10.1145/3309486-3340247), not fetched: 403). [Primary title, content
  from the abstract]

**For us:** cost is linear in particles x constraints x iterations. A garment's simulated layer of a few thousand
particles, 8 substeps of 1 iteration, is the shape to budget; a coarse simulated layer driving the fine skinned
garment (Frostbite's 1/10 rule for hair) is the multiplier that matters most.

### 2.3 Learned cloth: Swish (EA SEED, Madden NFL 21)

[Primary] [Talk paper](https://media.contentapi.ea.com/content/dam/ea/seed/presentations/seed-swish-cloth-simulation-madden-nfl.pdf),
[SEED page](https://www.ea.com/seed/news/swish-neural-network-cloth-sim-in-madden-nfl-21).

- **What:** a stateless regressor from pose to cloth shape. Input: 32 numbers (spine joints as 6D rotations); a small
  network (5 hidden layers of 32, SELU) outputs 20 to 30 PCA weights; the mesh is rebuilt from PCA vectors, and the
  normal map is picked from a database by the same code.
- **Data:** about 700 poses thinned from 10 minutes of play; Marvelous Designer simulations of 6 to 48 hours per model;
  training 5 minutes. **One model per garment and body combination.**
- **Normal maps:** 128 textures of 360x360, vector-quantised in 4x4 blocks: **3 MB a garment** (5x smaller than BC5).
  Nearest neighbour, no blending; a short temporal filter hides the pops.
- **Cost per person on a console:** network **20 µs** CPU, mesh deform **115 µs** GPU, normal map **5 µs** GPU.
- **Limits:** no dynamics (nothing swings), shrinking the network below that size lost quality.

**For us:** the network is [wasm]-cheap (20 µs x 60 people is 1.2 ms of a worker). The PCA rebuild is a dot product
of 20-30 weights per vertex: in a [WebGL2] vertex shader it is that many fetches a vertex, with no dispatch, so the
115 µs (a compute dispatch on a console) is not the number to expect; measure it. The catch is "one model per garment
per body": Adam fits garments to each body, so this needs the body shapes binned, or the model conditioned on shape.

### 2.4 Subspace neural physics and Unreal's ML Deformer

- **Holden et al., SCA 2019 (Ubisoft La Forge):** the network steps the cloth inside a small PCA subspace; **300 to
  5,000x** faster than the solver, for budgets of tens to hundreds of µs an object; has dynamics, unlike Swish.
  [Primary] [Paper](https://cim.mcgill.ca/~derek/files/publication-files/Deep-Cloth-paper.pdf),
  [Ubisoft](https://www.ubisoft.com/en-us/studio/laforge/news/1Dp7nj7RdnpgPAbftcRu7V/a-datadriven-physics-simulation-based-on-machine-learning).
- **Unreal ML Deformer:** Neural Morph model runs on the CPU and outputs morph target weights (local and global
  modes); a Nearest Neighbor model aimed at clothing (experimental); 64 to 256 morph targets a character where the GPU
  is the limit; at least 3,000 training frames, 7,500 for good results. A setting caps how many mesh LODs use it.
  [Primary] [Framework docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/ml-deformer-framework-in-unreal-engine).

**For us:** both reduce to "a few weights a person from a small network in a worker, a basis in a texture, a sum in
the vertex shader" — the same plumbing as Adam's skinning snapshot. A candidate for L1-L2 dresses and loose tops.
(NeDO, a newer learned solver, was tested on Adam on 7-8 Dec and rejected at 40-55x Adam's cost:
`docs/adam/research/cloth/nedo.md`.)

### 2.5 Wrinkles as normal maps

- **Oat, SIGGRAPH 2007 (ATI Ruby):** wrinkle normal maps blended over a base by masks and animator weights.
  [Primary] [Notes](https://www.advances.realtimerendering.com/s2007/Oat%20-%20Wrinkles%20-%20Course%20notes%20(SIGGRAPH%202007).pdf).
- **Jimenez et al.:** maps stored as partial derivatives so combining them is a sum.
  [Primary] [Paper](https://graphics.unizar.es/papers/JimenezWrinkles_low.pdf).
- **Unity's The Blacksmith:** the top 4 blendshapes' wrinkle weights per pixel from a screen-space pre-pass.
  [Primary] [Unity blog](https://unity.com/blog/technology/wrinkle-maps-in-the-blacksmith).
- **Joint-driven regions** (US patent 8,115,774): normal-map regions weighted by joint angles. [Primary, patent]
- **Müller and Chentanez, SCA 2010:** a fine wrinkle mesh driven by coarse simulated cloth.
  [Primary] [Paper](https://matthias-research.github.io/pages/publications/wrinkleMeshes.pdf).
- Batman: Arkham Knight's cloth stretch/compress maps by joint: forum claim only. [Unverified]

**For us:** per garment, two or three maps (compressed at the elbow, behind the knee, across the waist) weighted by
joint angles already in the skinning snapshot: a few fetches a pixel at L1-L2, [WebGL2]; off from L3.

### 2.6 One mesh per person: hide what is covered, merge what is left

- **Mutable** (Unreal's runtime character builder): "Remove unseen mesh parts" / Clip Mesh With Mesh removes the body
  under clothes, and merges sections and textures to cut draws
  ([tutorial](https://forums.unrealengine.com/t/tutorial-mutable-remove-unseen-mesh-parts/2135684); users report
  bugs). [Primary docs via the earlier file, tutorial Secondary]
- **Simplygon** `CullOccludedGeometry` removes triangles not visible from outside; its character tools add quad
  reduction, bone reduction, material merging and vertex-colour casting (no numbers published).
  [Primary] [VisibilitySettings](https://documentation.simplygon.com/SimplygonSDK_9.1.326.0/api/reference/processingandmaterialcasting/settingsobject/visibilitysettings.html),
  [Microsoft article](https://developer.microsoft.com/en-us/games/articles/2025/09/four-fundamental-simplygon-tools-for-automated-character-optimization/).
- **Unreal's modular characters** [Primary] [docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/working-with-modular-characters-in-unreal-engine):
  Leader Pose shares one pose but keeps every part's draw; Copy Pose is the most expensive; **Skeletal Mesh Merge
  turns 50 people of 3 parts from 150 draws into 50**, but loses morph targets and wants one material with an atlas.

**For us:** in [pipeline], per outfit per level: cut the body triangles that every garment covers (the cut differs by
level, since a far garment is thicker), then from L2 down merge body + garments + shoes into one mesh with one atlas
slice. Draw arithmetic on High: 60 near people x 8 parts x 4 passes (main + 3 cascades) = 1,920 draws, over the whole
budget of 1,200; merged and instanced per outfit, it is tens.

### 2.7 Cloth level transitions

Havok blends simulated cloth into skinned cloth over a short time (above). The general method, [inference]: when a
person crosses out of L0, keep simulating for a fraction of a second while the vertex shader lerps from the simulated
positions to the skinned ones, then stop; crossing in, start from the skinned pose. Swish's temporal filter on normal
maps is the same idea for shading.

---

## 3. Dense geometry

### 3.1 What shipped games spend on a person

| Game | Near | Far | Source |
|---|---|---|---|
| AC Unity | up to 20,000 triangles, up to 300 bones, about 40 people | 1,700-2,000 triangles, 11 bones, 29 prebuilt looks; whole far crowd 300k triangles | [Secondary] `crowds/01-games.md` 3.1, [GDC Vault](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s) |
| Hitman 2 | 25 people within 7 m at LOD 1 (up to 100 on 8 cores) | up to 700 visible of about 1,800 | [Primary slides] `crowds/01-games.md` |
| Killzone Shadow Fall | about 40,000 (Killzone 3: 10,000) | | [Secondary] [Guerrilla](https://www.guerrilla-games.com/read/killzone-shadow-fall-demo-postmortem) |
| Ryse (hero Marius) | 85,000 (150k at E3), 260 face joints, 230 correctives | | [Secondary, press] |
| MetaHuman | head 24k + body 30.5k vertices at LOD 0 | head 130 vertices at LOD 7 | [Primary] (1.1) |
| GTA V | not published; ped LOD distances 25 / 50 / 80 m | blob-shadow native for peds | [Modder] `crowds/01-games.md` |

**For us:** a near person at 20k to 40k triangles all in (body, clothes, hair cards, shoes) is the AAA norm. **The
155k-triangle shoe is the single biggest problem in Adam**: a pair is 310k, fifteen AC Unity near people. Sixty people
in shoes alone would be 18.6 M triangles against High's 4 M, and six pairs would fill the whole 2 M shadow pass.

### 3.2 Making the levels: meshoptimizer, Simplygon, Godot

- **meshoptimizer** [Primary] [README](https://github.com/zeux/meshoptimizer):
  - `meshopt_simplify` with `target_error` relative to the mesh's extent (1e-2 is 1%); flags LockBorder, Sparse,
    Prune, Regularize, ErrorAbsolute; `meshopt_simplifyScale` converts the error to world units.
  - `meshopt_simplifyWithAttributes` weighs normals (about 1) and UVs (10 to 100) so seams and shading hold;
    `SimplifyPermissive` with per-vertex `Protect` keeps chosen vertices; `meshopt_simplifySloppy` for far levels
    where topology does not matter.
  - Post-passes: vertex cache order (ACMR typically 0.5 to 1.5), `optimizeOverdraw` (threshold 1.05),
    `optimizeVertexFetch`. Codecs: vertices 2-4x smaller, indices 1 to 1.2 bytes a triangle, decode 3-10 GB/s.
  - Skinned meshes are simplified like any other, with the joint weights carried as attributes or protected
    (discussion #973 in the repo).
- **Godot** uses meshoptimizer for automatic LOD; switches when the error is under **1 pixel** by default
  ("perceptually lossless"), with a LOD bias; warns it can break some skinned meshes.
  [Primary] [Godot docs](https://docs.godotengine.org/en/stable/tutorials/3d/mesh_lod.html).
- **Simplygon** (above): reduction plus bone reduction and material merging for characters.

**For us:** [pipeline], in Rust or the existing Node tools (meshoptimizer has a JS/wasm build). Shoes first: a ladder
of perhaps 8k / 2k / 500 / merged into the body, by screen error, with UVs weighted so the sole and laces keep their
texture (the counts are my guess: to be set by error and checked by eye). Garments next. Bone reduction to 4
influences from L2 (MetaHuman's rule).

### 3.3 Picking a level: screen size and hysteresis

- **Unreal:** per-LOD screen size (share of screen height), per platform overrides.
  [Primary] [docs](https://dev.epicgames.com/documentation/unreal-engine/optimizing-lod-screen-size-per-platform-in-unreal-engine).
- **three.js `LOD.addLevel(object, distance, hysteresis)`:** hysteresis is a fraction of the distance, default 0.
  [Primary] [docs](https://threejs.org/docs/pages/LOD.html).
- **Huang et al.** pick hair levels by 2-pixel projected width using the previous frame's choice (1.7).

**For us:** Adam already picks by screen height and lands one switch a frame (`humanLadder`, `switchThere`). Add a
hysteresis band (10 to 20% of the threshold, [inference]) so walkers on a line do not flip.

### 3.4 Nanite, clusters, meshlets, visibility buffers

- **Nanite for skeletal meshes (UE 5.5+):** one draw call a mesh, no geometry LODs (animation LODs instead), **no
  morph targets**, opaque and masked only, DX12 SM6; grooms and cloth not supported.
  [Primary] [Nanite docs](https://dev.epicgames.com/documentation/unreal-engine/nanite-virtualized-geometry-in-unreal-engine).
  Nanite's 128-triangle clusters and software rasteriser for small triangles
  ([Karis 2021](https://advances.realtimerendering.com/s2021/Karis_Nanite_SIGGRAPH_Advances_2021_final.pdf), over
  10 MB, not read) [Secondary].
- **nanite-webgpu:** a WebGPU port; a 1.7-billion-triangle scene, about **98% of triangles software-rasterised**;
  WebGPU's lack of 64-bit atomics forces workarounds; no streaming.
  [Primary] [GitHub](https://github.com/Scthe/nanite-webgpu).
- **Visibility buffer:** Burns and Hunt 2013 ([JCGT](https://jcgt.org/published/0002/02/04/paper.pdf)).
  **Cluster culling** (cone, small-primitive, depth): Wihlidal GDC 2016
  ([slides](https://pt.slideshare.net/gwihlidal/optimizing-the-graphics-pipeline-with-compute-gdc-2016)).
- **Meshlets:** meshoptimizer builds them; NVIDIA's 64 vertices / 126 triangles, AMD 64/64 or 128/128,
  meshoptimizer suggests 64/96; `cone_weight` 0.25 for backface cone culling. [Primary, README]
- **WebGPU state:** subgroups in Chrome 134 only; bindless still a proposal
  ([gpuweb 2026 activity](https://www.w3.org/groups/wg/gpu/activity/2026/)).

**For us:** Nanite's case is millions of static triangles; Adam's is dozens of skinned, morphing, alpha-tested people.
Cluster culling of a skinned person is worth it only at L0-L1, in [WebGPU] compute after skinning. Classic discrete
LODs from meshoptimizer are the baseline on every preset.

### 3.5 Vertex size and fetch

meshoptimizer's quantisation (positions to 16-bit, normals to 8-bit octahedral, UVs to 16-bit) halves vertex bytes
with no visible loss [Primary, README]. MetaHuman cuts skin influences 12 → 8 → 4 by level (1.1). The GPU Gems 3
skinned-instancing chapter drew about 10,000 characters at 30 fps by reading bones from a texture with one draw per
mesh ([Primary] [chapter](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html)).

**For us:** 4 influences in 8-bit weights and indices from L2, quantised positions; [pipeline].

### 3.6 Far people: baked animation and impostors

- **Vertex animation textures:** Unreal's AnimToTexture from the City Sample bakes clips into textures for far crowds;
  8-bit is fine far, 16-bit near ([community tutorial](https://forums.unrealengine.com/t/community-tutorial-animtotexture-plugin-how-to-use-it-to-make-vertex-animation-textures-for-crowds/746648)).
  MetaHuman Crowds (UE 5.8) draws far people as instanced meshes driven by baked GPU animation, hair as card meshes
  with no physics (`crowds/01-games.md`). A 2026 stadium test: 6,072 spectators, 28 → 57 fps, 21,369 → 276 draws.
- **Octahedral impostors:** a sphere of views in one atlas, blending the 3 nearest; static objects only
  ([Brucks 2018](https://www.shaderbits.com/blog/octahedral-impostors)). Animated impostors multiply memory by views x
  frames; polypostors and per-joint impostors are the research answers (`crowds/02` 1.4).
- **March of the Froblins (AMD, 2008):** three tiers, tessellation level chosen per frame against a budget, up to
  1.6 M triangles a froblin at the top ([Primary] [GPUOpen](https://gpuopen.com/?p=5237)).
- **What people notice:** a 2025 study on crowd LOD perception
  ([arXiv 2510.20558](https://arxiv.org/abs/2510.20558)).

**For us:** L5-L6 as one merged mesh per outfit with baked clips in a texture, instanced: [WebGL2]. Impostors only if
L6 people still cost too much after that; measure first.

### 3.7 Shadows for people

| Technique | Who | Numbers | For us |
|---|---|---|---|
| Lower LOD in the shadow pass | Veilguard (decimated strands), UE cvars for static meshes | no skeletal cvar found | caster one or two levels below the main pass |
| Capsule shadows | Unreal | 0.29 ms one person + 0.05 ms each more (10 capsules, Radeon 7870, 1080p) | a fragment-shader version is [WebGL2]; 60 people would be ~3.2 ms at that rate |
| Analytic spheres / ellipsoids | The Last of Us (Iwanicki 2013) | soft shadows and AO | as above |
| Blob shadow | GTA V's `SET_PED_AO_BLOB_RENDERING` | one instanced draw | L4 and beyond |
| Separate shadow mesh | Cyberpunk proxies | | the merged far mesh casts |

Sources: [capsule shadows](https://dev.epicgames.com/documentation/en-us/unreal-engine/capsule-shadows-overview-in-unreal-engine),
[Iwanicki](https://discmaster.textfiles.com/file/16678/SIGGRAPH%202013%20-%20Disc%201.iso/content/talks/20-284.pdf),
Cyberpunk and GTA V in `crowds/01-games.md`.

---

## 4. Materials and textures at scale

### 4.1 Variety from palettes, not textures

- **GTA V:** `SET_PED_COMPONENT_VARIATION(ped, component, drawable, texture, palette)`: 12 components, a palette
  0-3 per drawable ([Primary docs of the modding API] [FiveM](https://docs.fivem.net/natives/?_0x262B14F48D29DE80)).
- **RDR2 MetaPed:** three tint channels a part (from the albedo's R, G, B), each picking a palette row 0-254
  (`crowds/01-games.md` 1.3) [Modder].
- **Left 4 Dead 2:** over 24,000 infected variations from a few models by tint, texture and wound pieces (2 active
  wounds of 54) ([Primary] [Vlachos GDC 2010](https://es.slideshare.net/alexvlachos/gdc-2010-left4dead2-wounds));
  the gradient-map tint details are [Unverified].

**For us:** Adam's colours per person already ride in instance data; keep the textures per outfit and the colours per
person, never a texture per person.

### 4.2 Texture arrays, atlases, bindless, virtual textures

- **Atlases per level:** Unreal's merge wants one material and an atlas (2.6). MetaHuman's hair cards share textures
  down the ladder (1.5).
- **Bindless:** not in WebGPU yet (proposal; a sampler-binding feature is moving towards shipping in Chrome). Texture
  arrays are the substitute: one array per kind (fabric colour, normal, roughness), a layer index per instance.
- **Virtual texturing (Unreal SVT):** at least two fetches per sample (page table, then pool), page tables and pools
  in GPU memory, and a view that needs more tiles than the pool holds renders wrongly
  ([Primary] [Unreal SVT](https://dev.epicgames.com/documentation/unreal-engine/streaming-virtual-texturing-in-unreal-engine)).

**For us:** texture arrays per kind with a layer a fabric is already how `humanCloth` works; virtual texturing is not
worth it for people. Lower mip bias for far people ([WebGL2] `texture()` bias) is an idea to measure.

### 4.3 Material levels: skin and the rest

| Level | Skin | Hair | Cloth |
|---|---|---|---|
| Hero close-up | separable SSS: 0.39 ms PS4 1080p for a portrait (Jimenez 2015) | Marschner, all lobes | fabric scan + wrinkle maps |
| Near | pre-integrated (Penner 2011): one lookup by curvature and N·L, no extra pass | two lobes | fabric scan |
| Mid | plain lit, colour and roughness | one lobe | colour + tint |
| Far | colour only, mip-biased | helmet, no specular | colour + tint, merged atlas |

Sources: [separable SSS report](https://www.activision.com/cdn/research/Separable_Subsurface_Scattering_Expanded_Technical_Report_NEW.pdf),
[Penner slides](https://www.slideshare.net/slideshow/penner-preintegrated-skin-rendering-siggraph-2011-advances-in-realtime-rendering-course/13966747).
GTA V ran subsurface scattering on the player and NPCs and left characters out of the environment cubemap
([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)) [Secondary, credible].

**Permutations:** Unreal's Quality Switch node is for scalability presets, not for distance LOD, and each branch adds
shader permutations ([Primary] [API](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/UMaterialExpressionQualitySwitch));
distance levels get their own material slots [inference]. **For us:** one program per material level, compiled at
load (`src/render/warm.ts`), never a new program when a person changes level. Adam's own materials decide the
look at each level (CLAUDE.md, Adam rule); the game only picks which one.

---

## 5. Transitions

- **Dithered crossfade:** Unreal's "Dithered LOD Transition" material flag; Unity's LOD crossfade (`LOD_FADE_CROSSFADE`,
  over a set time or a band of distance). Both draw the two levels with complementary screen-door masks.
  [Primary] [Unreal material properties](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-material-properties),
  [Unity LOD transitions](https://docs.unity3d.com/Manual/lod/lod-transitions-lod-group.html).
- **GTA V:** a fading object is drawn on a checkerboard ((x + y) mod 2), flagged in the G-buffer, and a post pass
  rebuilds the missing pixels from at most two neighbours at a fixed cost
  ([Courrèges part 1](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)) [Secondary, credible].
- **With TAA,** a dither whose pattern changes every frame averages into a smooth fade; **without TAA it shows**.
- **Hair:** strand prefixes and shared card atlases make the switch continuous (1.3, 1.5).
- **Cloth:** blend simulated to skinned positions over a short time (2.7).

**For us:** every preset runs FXAA, so a plain screen-door fade will be seen as a pattern. Options, [inference]:
(a) fade over a short time with a fixed blue-noise mask, a fraction of a second, one person a frame (Adam already
switches one person a frame); (b) GTA V's checkerboard plus a cheap rebuild pass; (c) no fade where the two levels
share textures and silhouettes (cards to fewer cards), which is the cheapest of all. Test (c) first, since it costs
nothing.

---

## 6. What this suggests for Adam, level by level (a proposal from the sources; nothing here is measured)

| | L0 | L1 | L2 | L3 | L4 | L5 | L6 |
|---|---|---|---|---|---|---|---|
| Who | 1-2 people, Ultra/High | near street | | | | | far crowd |
| Hair | strands, prefix LOD | cards, full | cards, fewer tris | cards, fewest | helmet | helmet, small | scalp colour |
| Cloth | live, [wasm] | skinned + Swish-style or wrinkle maps | skinned + wrinkle maps | skinned | merged | merged | merged |
| Shoes | full (after a cut) | ~8k | ~2k | ~500 | merged | merged | merged |
| Mesh | parts | parts | merged person, 4 influences | merged | merged | merged + baked clips | baked clips |
| Shadow | proxy + own | own (1 level down) | 1-2 levels down | capsule/blob | blob | blob | none |
| Skin | Adam's best | pre-integrated-class | plain | plain | colour | colour | colour |

The counts for shoes are placeholders to be set by screen error; the order of work the sources point to is
(1) shoe and garment levels and hidden-body culling in [pipeline], (2) merging a person into one draw from L2,
(3) shadow casters a level down and blob shadows far, (4) hashed or properly multisampled hair alpha, (5) learned or
wrinkle-map cloth for L1, (6) strands only last and only on Ultra. Each step goes through `perf-gate` before it lands.
Under the Adam rule (CLAUDE.md), every level's mesh, cards, helmet, cloth model and material is made in Adam and taken from there; the game adds only the picking, instancing, streaming and `Quality` caps.

---

## Gaps

- **GTA V pedestrian triangle counts** and **AC Unity / Hitman triangle counts per level** (beyond AC Unity's near
  20k and far 1,700-2,000) were not found in a primary source.
- **GTA VI strand hair:** only press summaries of Digital Foundry; no Rockstar talk, no counts or costs.
  **RDR2 hair:** not confirmed as cards.
- **TressFX LOD timings** were not published; the GPU Pro 5 simulation figure is from a search snippet.
- **Nanite 2021 deck, Swish slides, Hitman 2 Intel PDF, Killzone postmortem PDF** were over WebFetch's 10 MB limit or
  refused; their numbers here come from shorter papers or secondary write-ups, as marked. "Small Steps" (SCA 2019)
  returned 403; only its abstract's claim is used.
- **Chaos Cloth cost per character** and a **skeletal-mesh shadow LOD setting** in Unreal were not found.
- **L4D2's gradient-map tinting** details, and **Batman: Arkham Knight's cloth wrinkle maps**, unverified.
- **Nothing in this file was measured on the M3 Pro.** Every "for us" cost is an estimate from console or desktop
  numbers (an M3 Pro has roughly a third of a PS5's memory bandwidth); each one needs a before/after through
  `perf-measure` before it is relied on.
- **To check in the code, not researched here:** whether the buffer Adam's and the street's hair cards draw into is
  multisampled, since both use alpha to coverage while every preset's post chain is FXAA.
