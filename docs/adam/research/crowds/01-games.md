# Crowds research 01: how shipped games do their crowds (Rockstar first)

Web research, 7 Dec 2026. No code was changed. The question: what do AAA games actually do to put many good-looking
people on screen cheaply, over many levels of detail, and what of it carries over to a WebGL2/WebGPU browser game with
Rust in workers?

Companion files in this folder: `02-hair-cloth-skin-crowd-papers.md` (the research papers, hair, cloth, skin,
shadows, and a ruler for how tall a person is on screen at each distance) and `03-engine-gpu-web.md` (Unreal and
Unity internals in depth, GPU-driven skinning, browser limits, pop-free transitions). This file stays on games and
studios; where an engine detail is covered there, it is only pointed to here.

## How to read the marks

- **[Source]**: the studio, its staff, its patent, its slides or its official docs said it.
- **[Press]**: a journalist or analyst (Digital Foundry and the like) reported it; the original was not opened by me,
  or the studio's words come second-hand.
- **[Modder]**: found by the modding community in the game's own files. Real data, but not documented by the studio.
- **[Rumour]**: unsourced or speculative. Listed only so it is not mistaken for fact.
- **[Mine]**: my own inference or arithmetic, not a source.

What this file does not cover well, plainly: the web search budget for this session ran out (200 searches, shared
with the other research agents) before Spider-Man 2, Horizon Forbidden West's hair, The Last of Us Part II, Alan Wake
2, Starfield, Final Fantasy XV/XVI, Ghost of Tsushima, Total War, Kingdom Come: Deliverance II and Black Myth: Wukong
could be searched properly. Section 7 says what little is known for each and marks them "not researched". A follow-up
pass can fill them in.

---

## 0. The short version

The numbers worth keeping, biggest lesson first:

1. **Every shipped crowd is a ladder of tiers with a hard cap per tier, and the tier changes behaviour as well as
   looks.**
   - Assassin's Creed Unity: full NPCs only within 12 m and at most about 40 of them, each costing 0.5 to 5 ms of CPU.
     A "puppet" tier from 12 to 40 m costs under 150 µs each. Beyond 40 m, people cost under 25 µs each, with about
     1,700 to 2,000 triangles, 11 bones and hands that do not move, drawn from 29 prebuilt looks.
   - Hitman 2: 25 people within 7 m, 75 within 15 m and 300 within 22 m, with up to 700 visible out of about 1,800.
     The tiers widen with CPU cores, up to 100/200/500 and 1,400 visible on 8 cores.
   - Unreal's Mass and MetaHuman Crowds use the same shape: a distance and a maximum count per level.
2. **The CPU is what limits the crowd, not the GPU.** Digital Foundry puts GTA VI's 30 fps cap on consoles down to its
   crowd simulation and its strand hair on every pedestrian. A Hitman 2 crowd with more cores animates further out and
   time-slices less. Unreal's animation budget allocator gives all skinned-mesh animation 1.0 ms of game-thread time
   by default and throttles the rest.
3. **Far people are not skeletons.** City Sample draws its far crowd as "custom generated, vertex-animated Static
   Meshes". MetaHuman Crowds (UE 5.8) turns strand hair into cards with no hair physics, and draws far characters as
   instanced skinned meshes that skip the corrective pass. Cyberpunk 2077 swaps a character's many parts and shaders for
   one "proxy" mesh with baked textures at distance. A 2026 test with 6,072 seated spectators went from 28 to 57 fps,
   and from 21,369 to 276 draw calls, by moving from skeletal meshes to vertex-animation textures.
4. **Variety is cheap when it comes from parts and palettes, not from models.**
   - GTA V: 12 clothing slots plus props, each slot a mesh choice, a texture choice and a palette from 0 to 3. Faces
     blend three parents, with 20 face-shape sliders and 13 overlay layers.
   - RDR2: every part is a mesh with its own albedo, normal and material, tinted through three palette channels.
   - GTA V on PC loads only a share of the people models into video memory ("Population Variety"). Nvidia's own
     guide says that costs no frame rate, only memory and fewer repeated faces.
5. **Hair is the dearest single item.**
   - Frostbite measured strand hair on a PS4 at 900p. Long hair, 10,000 strands with 240,000 points, cost 4.7 ms to
     simulate and 4.5 ms to draw. Short hair, 15,000 strands with 75,000 points, cost 0.4 ms and 1.9 ms.
   - Simulating a tenth of the strands and filling in the rest was about 5 times faster.
   - GTA VI is the first big game said to give strand hair to every pedestrian, and it runs at 30 fps. Everyone else
     goes from strands near to cards, or to a merged mesh, further out.
6. **Pops are hidden by blending over frames, never by snapping.**
   - Rockstar's 2023 runtime-retargeting patent blends each animation constraint's weight in or out over several frames
     "instead of snapping", and every constraint carries an animation-LOD range.
   - Unity admitted its tier switches were visible.
   - GTA VI's level-of-detail changes are "barely visible", according to Digital Foundry's review. How Rockstar does
     this is not public.

---

## 1. Rockstar

### 1.1 GTA VI (released on PS5 and Xbox Series on 19 November 2026; no PC version yet)

**What Rockstar has said** [Source, via press]

- **NPCs are now built to the same standard as the main characters.** Valmor Garcia, senior technical art director for
  dynamic art, wrote in Rockstar's developer notes, sent to TechRadar on 21 Nov 2026: "We evolved from monolithic NPCs
  built to visual standards that were lower than the main cast in GTA 5 and Red Dead Redemption 2, to fully
  fleshed-out characters with singular awareness and visual identities". He says NPCs are "visually on par with our
  protagonists, Jason and Lucia". He also says in-house hair, cloth simulation and head-and-body customisation are
  "implemented consistently across the world to benefit all characters equally", and that the tech was built "from the
  ground up" for the engine.
  [TechRadar](https://techradar.com/gaming/everything-from-industrial-to-scruffy-to-decadent-to-dangerous-we-get-to-design-all-of-that-gta-6-devs-share-the-process-of-crafting-every-individual-npc-and-the-world-they-inhabit)
- **One set of animations fits every body.** Mark Tennant, VP of animation, says new methods let differently built NPC
  bodies share key animations, and NPCs were deliberately given a range of sizes and body types.
  [GamesBeat](https://gamesbeat.com/inside-rockstar-games-painstaking-effort-to-make-gta-vi-feel-like-a-living-breathing-world/).
  Rob Nelson, Rockstar North co-studio head, told IGN that a dynamic runtime retargeting system adjusts animations to
  each participant instead of needing a separate set per body type (quoted by
  [80.lv](https://80.lv/articles/behind-the-incredible-new-tech-and-systems-rockstar-built-to-make-gta-6-feel-alive/);
  IGN itself could not be fetched).
- **The crowd is part of the sound.** Alastair MacGregor, VP of audio: crowd conversation fragments carry further
  depending on the wind, and the population's speech is tuned per neighbourhood.
  [GamesBeat](https://gamesbeat.com/inside-rockstar-games-painstaking-effort-to-make-gta-vi-feel-like-a-living-breathing-world/)
- **Animation counts.** Over 600,000 NPC animations, against about 55,000 in GTA V and 300,000 in RDR2. The figure
  comes from an Edge feature as relayed by
  [80.lv](https://80.lv/articles/rockstar-created-about-600-000-animations-for-npcs-in-gta-6), and the comparison from
  [TechRadar](https://techradar.com/gaming/everything-from-industrial-to-scruffy-to-decadent-to-dangerous-we-get-to-design-all-of-that-gta-6-devs-share-the-process-of-crafting-every-individual-npc-and-the-world-they-inhabit).
  Aaron Garbut says the team "art-directed each individual" NPC
  ([PC Gamer](https://www.pcgamer.com/games/grand-theft-auto/thanks-to-a-dedicated-team-art-directing-every-single-npc-gta-6-has-over-10-times-as-many-unique-animations-as-gta-5/),
  headline only fetched). A new Los Angeles team of writers, directors and producers works only on NPCs
  ([gamedev.net](https://gamedev.net/news/rockstar-formed-a-new-la-based-team-to-develop-more-realistic-npcs-for-grand-theft-auto-6-r5402/)).
- **Cloth.** Nelson told The Verge that bed blankets are rigged so two characters can get in, sleep and get out under
  them. Wind moves clothing and hair, per Owen Shepherd, VP of art: light and rendering. Both are as quoted by
  [80.lv](https://80.lv/articles/behind-the-incredible-new-tech-and-systems-rockstar-built-to-make-gta-6-feel-alive/).

**What Digital Foundry found in the released game** [Press]

- **Tech review, 18 Nov 2026** (John Linneman), as summarised by
  [Shazoo](https://shazoo.ru/2026/11/18/194300/digital-foundry-razobrala-gta-6-1440p-30-fps-i-vozmozno-lucsaia-trassirovka-lucei-v-igrax):
  - Physics-based strand hair is used "not only for main characters but for every pedestrian", and reacts to
    movement, wind and water.
  - The crowd and hair simulation load is named as a main reason 60 fps is not possible on current consoles.
  - Level-of-detail transitions at distance are "barely visible", and cars, crowds and street lights stay visible to
    the horizon.
  - Both PS5 models render internally at 2560x1440 and hold 30 fps. The base PS5 dips to about 25 fps in long
    firefights.
  - Global illumination and reflections are ray traced on all platforms. Shadows are ray traced on PS5 Pro, which
    removes cascade seams; the base PS5 uses ordinary shadow maps.
- **"Extended Look" analysis, Aug 2026**
  ([DF article](https://www.digitalfoundry.net/features/gta-6-an-extended-look-analysis-perhaps-the-most-impressive-showcase-weve-ever-seen-in-real-time-rendering),
  not fetchable; summarised by
  [GTA BOOM](https://www.gtaboom.com/gta-6-at-30-fps-may-be-the-price-of-the-most-impressive-game-digital-foundry-has-ever-seen-785a)
  and
  [Vandal](https://vandal.elespanol.com/noticia/2026240028/digital-foundry-analiza-los-graficos-de-gta-6-quiza-lo-mas-impresionante-que-hemos-visto-en-tiempo-real/)):
  - The CPU is the limit. "Hundreds of reactive NPCs and crowd systems" plus body and lifestyle simulation and physics
    cannot be turned down the way graphics settings can.
  - Hair simulation has "secondary motion" for different hair types, and clothing reacts in detail to movement.
  - A PC version at 60 fps would need a recent high-end CPU.
- **Fans' view of the hair.** Hair clumps in the wind and falls over the face when a character turns
  ([Shazoo, 28 Aug 2026](https://shazoo.ru/2026/08/28/189723/igroki-v-vostorge-ot-fiziki-volos-v-gta-6)).
- **A crowd programmer's view.** Berkay Dursun, an AI programmer at IO Interactive who worked three years on
  *007: First Light*'s crowd, wrote that most games, Hitman and Assassin's Creed included, "fake" crowds with looping
  animations and no per-agent AI, whereas GTA VI runs AI and routines for each NPC. Opinion, not data.
  [GTA BOOM](https://www.gtaboom.com/io-interactive-dev-explains-why-gta-6-crowds-are-years-ahead-of-everyone-else-8d8c)

**Patents that may sit under it** [Source: the patents; their use in GTA VI is unconfirmed]

- **US 2025/0095261 A1, "System and method for runtime retargeting"** (Take-Two; inventors include Mark Tennant;
  priority 15 Sep 2023, published 20 Mar 2025). [Google Patents](https://patents.google.com/patent/US20250095261A1/en)
  The parts that matter for crowds:
  - Animators tag clips with **constraints**: position, orientation, aim and limb length. Each has a begin and end
    phase, easing and **an LOD range**. The runtime solver filters or eases out constraints outside the current
    animation LOD, so far characters do less of this work.
  - Constraints are expressed in normalised spaces (bound-local, surface, limb-normalised), so a hand-to-forehead
    contact fits a short, tall or heavy body.
  - "Interaction bounds" (boxes, capsules and so on) are separate from physics bounds. They are **updated lazily**,
    only when a constraint needs them, and grow with body size (a bigger belly gets bigger bounds).
  - Characters whose poses depend on each other are grouped into "interaction islands" and solved together.
  - **Temporal continuity**: when a constraint appears or disappears, its weight is blended over several frames rather
    than snapped. This is the patent's own anti-pop rule.
  - Offline, constraint trajectories are baked and compressed. A C# tool, AnimScript, drives non-rigid bones such as
    kneecaps and biceps; it is costly, so only the bones needed are posed.
- **US 11,620,781, "System and method for virtual character locomotion"** (Tobias Kleanthous, former Rockstar lead
  AI/gameplay programmer). It builds movement from a library of small building blocks rather than one clip per
  situation, so gait can follow weather, tiredness or injury.
  [Kotaku](https://kotaku.com/gta-6-patent-grand-theft-auto-1850972511) notes Kleanthous gave a GDC 2021 talk on
  similar tech in RDR2.
- **US 2020/0338450, "virtual navigation in a gaming environment"** (David Hynd, Rockstar North tech director; Simon
  Parr, AI lead). Covers traffic density set by road type and the nearness of roads, and per-NPC driving traits. The
  coverage notes that conventional systems cap NPC car counts and fade NPCs out as the player nears.
  [VGC](https://www.videogameschronicle.com/news/gta6-npc-improvements-patent/),
  [USPTO report](https://uspto.report/patent/app/20200338450)
- **US 10,685,152 B2** (sparse fluids; priority 2006) is cited by 80.lv as possibly behind sweat and rain on skin.
  Nothing confirms that. [Google Patents](https://patents.google.com/patent/US10685152B2/en)
- No Rockstar patent on crowd rendering, people LOD, hair or cloth turned up in this pass.

**Job listings that show the tech** [Source]

- **Animation R&D Programmer: GPU** (New York; closed, date not shown). It asks for "an interest in hair simulation,
  cloth, soft body, and GPU compute" to develop "hair, character dynamics, surface deformation, and rigging
  technology". It also wants GPGPU (compute shaders, CUDA, OpenCL), procedural secondary motion and dual quaternions.
  [Hitmarker](https://hitmarker.net/jobs/rockstar-games-animation-r-d-programmer-gpu-2505247)
- **Engine Programmer** (Carlsbad). The engine team owns "memory management, streaming game data efficiently,
  population systems, LOD, scene management" and wants experience of "open-world, population, and/or streaming
  systems". This was seen in a search summary of Rockstar's
  [Greenhouse board](https://job-boards.greenhouse.io/rockstargames); the exact posting was not opened.

**What is not public.** No GTA VI pedestrian count, LOD distance, triangle count, strand count per pedestrian,
policy on cloth simulation by distance, animation update rate or CPU cost has been published. Pages on
`rockstar-files.pages.dev` (e.g. "Crowd Densities", "Cloth Simulation in GTA VI") are speculation, not Rockstar
material [Rumour].

**What the evidence implies** [Mine]

- Strand hair on every pedestrian at 30 fps, with barely visible level-of-detail changes, almost certainly means a
  strand LOD: fewer, wider strands and fewer simulated guide strands with distance. Frostbite's own figures below show
  a tenth of the strands simulated is about five times cheaper.
- Rockstar's answer is "same tech for everyone, scaled by LOD", not "a cheaper kind of person far away". That is the
  look Kobina is after.
- But they pay for it with 30 fps on consoles. At 120 fps we cannot copy it at distance.

### 1.2 GTA V (RAGE; consoles 2013, PC 2015)

**Distances at which a person drops a level** [Modder]

`visualsettings.dat` sets `ped.lod.distance.high 25.00`, `ped.lod.distance.medium 50.00` and
`ped.lod.distance.low 80.00`. For people inside a vehicle, `pedincar.lod.distance.high` is `7.00`, or `15.00` on
64-bit PC. These are the values a draw-distance mod lists as the ones it went back to "for stability". The same page
also lists 100/200/320 for its own raised settings.
[A New GTA, gta5-mods](https://www.gta5-mods.com/misc/a-new-gta). People inside cars drop detail at a third of the
distance of people on foot.

**PC settings, explained by Nvidia's official guide** [Source: Nvidia, with Rockstar's PC release]
[Nvidia GTA V guide](https://www.nvidia.com/en-us/geforce/news/grand-theft-auto-v-pc-graphics-and-performance-guide/)

- **Population Density**
  - The fps spread is small in the canned benchmark, but in play it "typically doubles and sometimes triples". 75% is
    the "sweet spot".
  - Civilians are "almost always limited to short and medium range".
  - More people raises the cost of the reflection, shadow and post-effect settings, because every person is drawn in
    those passes too.
  - Distant vehicles are drawn as simple blobs costing a fraction of a frame.
- **Population Variety**
  - It controls how many of the people and vehicle models sit in video memory. Their example: with 100 vehicles and
    50 civilians in the files, 50% Variety loads 50 vehicles and 25 civilians.
  - It has **no frame-rate cost**, because each model has a fixed triangle count: five different models cost the same
    as one model five times.
  - Low Variety means many identical copies on screen. On 2 GB cards it was the first thing to give up.
- **High Detail Streaming While Flying** acts as a level-of-detail setting in the air, worth about 4 fps in the
  benchmark.

**Budgets and LOD inside the engine** [Modder: natives and enum names from
[alloc8or/gta5-nativedb-data](https://github.com/alloc8or/gta5-nativedb-data)]

- **Population budgets**
  - `SET_PED_POPULATION_BUDGET(int)`: "Control how many new (ambient?) peds will spawn", from 0 to 3, with 3 normal.
  - `SET_VEHICLE_POPULATION_BUDGET(int)` does the same for vehicles.
  - `SET_REDUCE_PED_MODEL_BUDGET(bool)` and `SET_REDUCE_VEHICLE_MODEL_BUDGET(bool)` cut the people-model budget, the
    same lever as Population Variety.
- **Draw distance.** `OVERRIDE_LODSCALE_THIS_FRAME(float)` overrides "extended distance scaling".
- **Motion LOD.** Low-detail motion tasks exist: `CTaskMotionPedLowLod` and `CTaskMotionBasicLocomotionLowLod`. Far
  people run a cheaper locomotion graph.
- **Physics LOD and time-slicing.** Flags include `CPED_CONFIG_FLAG_ActivateOnSwitchFromLowPhysicsLod`,
  `CPED_RESET_FLAG_ProcessPhysicsTasksTimeSliced` and `CPED_RESET_FLAG_SpawnedThisFrameByAmbientPopulation`.
- **Shadow under each person.** `SET_PED_AO_BLOB_RENDERING(bool)`: "Enable/disable ped shadow (ambient occlusion)".
  Each person gets a cheap ambient-occlusion blob under them.
- **Clothing physics.** `SET_PED_CLOTH_PACKAGE_INDEX`, `SET_PED_CLOTH_PIN_FRAMES` and `SET_PED_CLOTH_PRONE`, plus a
  config flag `ForcePoseCharacterCloth`.
- **Pool limit.** A modding tool reports the ped pool cannot pass 340 "due to technical limitations (stack size of
  GTA 5 main thread)".
  [XtremeTool](https://www.gta5-mods.com/misc/xtremetool-enhanced)

**How variety is built** [Modder; these are the engine's own scripting calls]

- **Clothing slots.** 12 component slots, 0 to 11: head, mask/beard, hair, torso/arms, legs, bags, shoes,
  accessories, undershirt, armour, decals and tops. There are also prop slots (hats, glasses, ears, watches,
  bracelets).
  [FiveM ped components](https://xgamingserver.com/tools/fivem/ped-components)
- **What each slot holds.** `SET_PED_COMPONENT_VARIATION(ped, componentId, drawableId, textureId, paletteId)`, with
  `paletteId` from 0 to 3. A slot is a mesh (drawable), one of its textures, and one of up to four palettes. This is
  the "drawables, texture variations, palettes" scheme.
  [nativedb](https://github.com/alloc8or/gta5-nativedb-data),
  [FiveM collections](https://docs.fivem.net/docs/scripting-manual/using-new-game-features/collection-based-natives/)
- **Faces** (online freemode bodies).
  - `SET_PED_HEAD_BLEND_DATA` mixes up to three parent heads, with separate shape and skin mixes.
  - 20 face features, each from -1.0 to 1.0.
  - 13 head overlays (blemishes, facial hair, makeup and so on), each with an opacity and a colour.
  - Hair takes a tint and a highlight tint (`SET_PED_HAIR_TINT(ped, colorID, highlightColorID)`).
  - The head blend has four palette colours.
  [alt:V appearance](https://docs.altv.mp/gta/articles/ped/appearance.html), [nativedb](https://github.com/alloc8or/gta5-nativedb-data)
- **Cloth.** Clothing with physics ships as `.yld` cloth dictionaries next to the mesh (`.ydd`) and texture (`.ytd`)
  files of a component. Many of them need a bigger `ClothStore` pool.
  [gta5-mods coat with physics](https://www.gta5-mods.com/player/mp-male-coat-with-physic),
  [YMTEditor](https://github.com/grzybeek/YMTEditor)

**Where people come from.** `popcycle.dat` schedules the population per zone and time of day
([FiveM data files](https://docs.fivem.net/docs/game-references/data-files/)). Scenario points in `.ymt` files spawn
people "naturally ... time and weather based" (a modder's description:
[More scenarios in Blaine County](https://www.gta5-mods.com/maps/more-scenarios-in-blaine-county)). The format of
`popcycle.dat` is not documented anywhere I could reach.

### 1.3 Red Dead Redemption 2 (2018)

**The MetaPed system** [Modder; RedM/FiveM community documentation]
[CFX forum overview](https://forum.cfx.re/t/ped-modification-and-metadata-overview-outfits-assets-expressions-shop-items-overlays-etc/5124046)

- **Parts.** Every outfit part ("component") is built from four separate asset types: a mesh, an albedo, a normal map
  and a material (roughness, metalness and so on). Tags match them up, so one mesh can be worn with many textures, and
  one texture set can be reused.
- **Tint palettes.**
  - Palettes are named `metaped_tint_*` (`generic`, `makeup`, `horse` and so on) and stored in a texture dictionary.
  - Each part has **three tint channels**, `tint0`, `tint1` and `tint2`, read from the albedo's green, red and blue
    channels. Each picks a row of the palette with a value from 0 to 254; 255 turns the channel off.
  - So one texture becomes many coloured garments, decided per instance.
- **Overlays.** Skin overlays (dirt, makeup, scars and so on) are layers with an albedo, normal and material. The
  limit is 32 textures, about 16 layers, each with an opacity, a palette and a variant picked from a 4x4 sheet grid.
- **Expressions.** Body and face shape blends are set by ID and value; the examples run from -0.5 to 1.0. They also
  drive cloth, such as how a dress flows.
- **Shop items.** These add wearable states that swap meshes when another category changes (a chemise state that
  stops a chest showing through a dress). Clipping is fixed by swapping meshes, not by simulation.
- Even parts of the skin are components
  ([RDR2 Outfit Changer notes](https://rdr2mods.com/files/file/12-rdr-2-outfit-changer)).

**Not found:** RDR2's people LOD distances, hair rendering (cards or otherwise), cloth policy by distance and people
counts. RDR2 had 300,000 animations
([TechRadar](https://techradar.com/gaming/everything-from-industrial-to-scruffy-to-decadent-to-dangerous-we-get-to-design-all-of-that-gta-6-devs-share-the-process-of-crafting-every-individual-npc-and-the-world-they-inhabit)).
Rockstar's own GTA VI note concedes that its NPCs were built to "lower" standards than the main cast.

---

## 2. IO Interactive: Hitman (Glacier 2)

**Hitman: Absolution (GDC 2012, Kasper Fauerby)** [Source]

- 1,200-character crowds at 30 fps on PS3 and Xbox 360.
  [GDC Vault](https://gdcvault.com/play/1015315/Crowds-in-Hitman)
- Per the 2019 slides: 1,200 per zone, 500 at most on screen, and AI limited per zone.

**Hitman 2 (GDC 2019, IOI's James Vango-Brown with Intel's Leigh Davies)** [Source: the slides]
[SlideShare](https://www.slideshare.net/slideshow/create-a-scalable-and-destructible-world-in-hitman-2/139752590),
[PDF](https://www.intel.com/content/dam/develop/external/us/en/documents/06-create-a-scalable-and-destructible-world-in-hitman2-807276.pdf)

- About 1,700 characters per level by default, 700 at most on screen. Their AI keeps running off screen.

| | Default (4 cores) | 6 cores | 8 cores |
|---|---|---|---|
| Total crowd | 1,797 | 2,923 | 2,923 |
| Most visible | 700 | 1,000 | 1,400 |
| LOD 1: distance, count | 7 m, 25 | 10 m, 50 | 15 m, 100 |
| LOD 2: distance, count | 15 m, 75 | 20 m, 120 | 25 m, 200 |
| LOD 3: distance, count | 22 m, 300 | 25 m, 400 | 30 m, 500 |
| Pool of full NPCs to "possess" crowd agents | 30 | 60 | 90 |

- **Threading and update rates.**
  - AI simulation runs every frame through a job system.
  - **Animation is asynchronous and time-sliced over several frames.**
  - With 8 cores, characters "animate further into the scene", animations are higher quality and time-slicing is
    reduced.
- **Possession.** A crowd agent is upgraded to a full NPC when needed (to talk to 47, or for scripted acts such as
  phoning, smoking, a bench, holding hands or waving a flag). A small pool of invisible NPCs is kept ready near the
  player, and a bigger pool allows more unique animations.
- **The lesson** [Mine]: the tier is set by distance **and** a count. The nearest 25 get the best treatment; the
  26th person at 5 m does not.

Hitman 3 (2021) runs on the same Glacier generation. I found no separate crowd talk for it (not researched further).

---

## 3. Ubisoft

### 3.1 Assassin's Creed Unity (GDC 2015, "Massive Crowd on Assassin's Creed Unity: AI Recycling", Francois Cournoyer)

[GDC Vault](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s). Numbers below are from the Japanese
write-up of the talk in
[Game Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html) [Source, as reported].

| Tier | Distance | Triangles | Bones | CPU per person | What it does |
|---|---|---|---|---|---|
| Autonomous | under 12 m | up to 20,000 | up to 300 | 0.5 to 5 ms | full AI, all features; capped at about 40 |
| Puppet | 12 to 40 m | "enough to look real" (no figure) | not given | under 150 µs | autonomous but few features |
| Low-res | over 40 m | about 1,700 to 2,000 | 11 | under 25 µs | not autonomous, basic reactions only |

- **Low-res people.**
  - There are **29 prebuilt looks**, against unlimited combinations up close.
  - The whole low-res crowd is budgeted at **300,000 triangles**.
  - They use a custom fast animation system that scales and simplifies clips, and **hands do not move**.
  - They have no Havok physics. Movement queries go through a 2D spatial grid, and collisions only push them aside.
  - They walk only on predefined navmesh paths.
- **"Shepherds"** are bulk NPCs that hold the AI data and lead the nearby crowd. Spawn points, density and shepherd
  behaviour are scripted in the level tool.
- **Cost.** Average CPU per person is about 1/100 of the old system. The previous engine handled at most 100 NPCs, 20
  of them able to talk, and about 4 citizen-class NPCs near the player.
- **Switching.** Tiers switch at points placed in the level tool, and the write-up says the change is visible as a
  person crosses one. No hiding technique is described.
- **Scale claims.** Up to about 12,000 characters on screen
  ([Game Informer](https://gameinformer.com/b/features/archive/2014/08/25/watch-the-largest-crowd-assembled-in-assassins-creed-unity.aspx));
  "crowds of 30,000" in a GameSpot headline
  ([GameSpot](https://www.gamespot.com/articles/assassins-creed-unity-can-support-crowds-of-30-000/1100-6421542/),
  page not fetchable) [Press].
- A separate talk covers marshalling crowds of hundreds for systemic events
  ([GDC Vault](https://www.gdcvault.com/play/1022211/Postmortem-Developing-Systemic-Crowd-Events)).

### 3.2 Assassin's Creed Origins, Odyssey, Valhalla, Mirage, Shadows

- Origins' GDC 2018 talk is about turning scripted NPC missions into goal-driven ones (behaviour, not rendering).
  [Game Developer](https://gamedeveloper.com/design/video-refactoring-i-assassin-s-creed-origins-i-npc-mission-system)
- Shadows' GDC 2025 rendering talk exists ([80.lv](https://80.lv/articles/gdc-2025-talk-rendering-assassin-s-creed-shadows));
  I did not find crowd content in it.
- **No crowd LOD numbers found for any of these.** Not researched further.

### 3.3 Watch Dogs: Legion, "Census" (GDC 2021, Christopher Dragert)

[GDC Vault](https://www.gdcvault.com/play/1027018/),
[Game Developer](https://www.gamedeveloper.com/design/how-watch-dogs-legion-s-play-as-anyone-simulation-works),
[4Gamer write-up](https://www.4gamer.net/games/464/G046433/20210726074/),
[Ubisoft News](https://news.ubisoft.com/en-us/article/4po3S9Pwp1YcgBmGPmQxAh/watch-dogs-legion-the-tools-that-built-london)
[Source, as reported]

- **Loading bubble.** People are spawned only inside a fixed radius round the player (radius not given). Outside it
  they are data only, a moving point. Simulated characters off screen move along their paths faster so they can still
  be met.
- **Three tiers of person.**
  1. People spawned on screen with animation.
  2. Fully simulated people (cast in missions, or in contacts).
  3. A larger background store (met in passing, or relatives).

  An active pool of "hundreds of citizens" is kept. An "uprez" promotes a person and their family and friends when
  the player engages with them.
- **Generation.**
  - 19 demographic categories constrain each other through a flood fill: a security job forces adult or middle age.
    Clothing follows from job and age.
  - Profiles are stored as bitfields.
  - The activity-location cache is 34 MB.
  - An early bug made nearly 30% of young people professional footballers; tuning a generator matters.
- **Lesson** [Mine]: who a person is can be decided only when looked at, from a seed, and forgotten when not. Their
  body, clothes and face can follow from the same seed.

---

## 4. Epic: The Matrix Awakens, City Sample and MetaHuman Crowds

(Unreal's Mass, Animation Sharing, the budget allocator and the MetaHuman LOD ladder are covered in depth in `03`.
Here only what the demos and the crowd product do.)

- **The Matrix Awakens (Dec 2021).**
  - Epic's stats page counts 45,073 parked cars, 38,146 of them drivable
    ([Epic](https://www.unrealengine.com/en-US/wakeup),
    [PC Gamer](https://www.pcgamer.com/the-matrix-awakens-contains-38146-driveable-cars-of-which-we-can-drive-zero)).
  - Press round-ups give 35,000 MetaHuman pedestrians and 17,000 simulated traffic vehicles
    ([AOL/Variety](https://www.aol.com/news/inside-matrix-awakens-epic-games-040021751.html)) [Press]. Epic's own page
    could not be fetched to confirm these two.
- **City Sample (official docs).**
  [Epic docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration)
  - "Thousands of unique digital human characters adapted from a subset of MetaHumans and accessories".
  - Close people are fully rigged; **distant ones are "custom generated, vertex-animated Static Meshes"**.
  - Crowd, traffic and parked-car density are sliders. The recommended machine has a 12-core CPU.
  - The docs do **not** mention the Animation Sharing plugin. Listing "animation sharing in City Sample" as known
    may not be right.
- **Mass representation.** Each LOD level can be a high-res actor, a low-res actor, an instanced static mesh moved by
  vertex animation, or nothing. Mass LOD has four levels (High, Medium, Low, Off), **each with a distance and a
  maximum entity count**, and different distances inside and outside the view frustum. Simulation LOD groups entities
  into chunks and can tick them at different rates.
  [Mass overview](https://dev.epicgames.com/documentation/unreal-engine/overview-of-mass-gameplay-in-unreal-engine)
- **MetaHuman Crowds** (UE 5.8, Experimental).
  [Overview](https://dev.epicgames.com/documentation/metahuman/metahuman-crowds-in-unreal-engine),
  [Create crowds](https://dev.epicgames.com/documentation/metahuman/create-metahuman-crowds-in-unreal-engine),
  [5.8 release notes](https://dev.epicgames.com/documentation/metahuman/metahuman-5-8-release-notes-in-unreal-engine)
  [Source]
  - **Hair.** Strand grooms are converted to skinned meshes with card textures: "no strand-level detail and no hair
    physics". The top LODs are stripped, keeping only those needed at crowd distances.
  - **Near.** Full actors run the post-process animation Blueprint, which applies the correctives.
  - **Far.** "Instanced Skinned Mesh" components that skip the post-process Blueprint and its correctives. Distant
    people use "lightweight instanced meshes driven by pre-baked GPU animation".
  - **Very far.** Not drawn at all.
  - **Per-level controls**: the distance to become a full actor, to go instanced, and to stop drawing, plus a maximum
    count per level. The example is 10 full actors near and hundreds instanced.
  - **Animation controls.** Timing is varied for distant people "to avoid visible lockstep", the number blending at
    once is limited, and the blend time is set.
  - **Parts.** A character is put together from a head, a body, grooms (hair, brows, beard, moustache) and clothes
    (top, bottom, shoes), plus parameters for skin tone, hair colour and clothing tint. The example uses 4 heads,
    4 bodies and 6 hairstyles.
  - **Optimisations.**
    - Bone counts are cut automatically.
    - "Scalable normal textures" are used.
    - Face textures take less memory.
    - Cooked rig data skips start-up work.
    - The face rig (RigLogic) can run in half precision (FP16) and be tuned per platform.
  - **Scale and density.** "From tens to thousands of characters". Density is set per platform through a spawn-count
    scale.
- **Unreal's animation budget allocator** (Epic docs; more in `03`).
  [Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine)
  - The default budget is **1.0 ms** of game thread per frame, settable per platform; examples run from 1.0 to 2.5 ms.
  - Less significant meshes are updated at most every 10 frames.
  - At most 4 off-screen meshes are ticked, and 16 are interpolated between updates.

---

## 5. Other games and demos with real numbers

### 5.1 Planet Coaster (Frontier, 2016; GDC-style deep dive by Owen McCarthy)

[Game Developer](https://gamedeveloper.com/audio/game-design-deep-dive-creating-believable-crowds-in-i-planet-coaster-i-) [Source]

- **The target was 10,000 guests at once.** Instead of pathfinding each guest, each goal (ride, shop, bin) has a flow
  field. A shared density and velocity field makes lanes and queues appear.
  - Fields live only on path tiles: 4 m by 4 m segments of 4x4 cells, each with its own heightmap, so a guest's height
    is a lookup.
  - Fields update over several frames into a back buffer and are swapped in. They need no locks and give way to other
    work, so slower machines just update them less often.
- **Groups.** A family is one particle with a radius; its members turn on their own inside it. In a jam, a guest's
  collision radius shrinks the longer it is stuck, so people clip only where it is dense.
- **Animation.**
  - Per-frame bone transforms are stored and **interpolated between the two nearest frames**, with no layered
    blending.
  - Crossfades happen in model space.
  - **Walk cycles are authored with the legs in step** so they can be crossfaded. There are 4 or 5 walk variants, each
    under 2 s, and about 8 minutes of animation per skeleton type.
- **Variety.** Interchangeable body parts with a lot of texture and skin-tone variation.
- **Sound.** The density grid drives a coarse crowd ambience, with fine voices only on guests near the camera: a level
  of detail for sound.

### 5.2 Days Gone (Bend Studio, 2019)

- "Up to 500" freakers in a horde
  ([GamePressure](https://www.gamepressure.com/newsroom/days-gone-zombie-hordes-up-to-500-units/zf9db)) [Press].
- Designers describe "300 Freakers" in one road
  ([PlayStation Blog](https://blog.playstation.com/?p=210452)) [Source].
- It runs on a heavily modified Unreal Engine 4. The GDC 2018 AI talk covers behaviour
  ([GDC](https://gdconf.com/news/study-ai-freak-o-system-sonys-days-gone-gdc-2018)).
- **No rendering, LOD or animation numbers found.**

### 5.3 World War Z (Saber, Swarm Engine, 2019)

- "Up to 500 zombies on the screen at one time"; the Aftermath Horde Mode XL claims over 1,000
  ([Wikipedia](https://www.wikipedia.org/wiki/World_War_Z:_Aftermath),
  [Horde Mode XL release](https://www.gamedeveloper.com/press-release/world-war-z-aftermath-horde-mode-xl-launches-today-on-next-gen-platforms))
  [Press/marketing].
- **No technical breakdown found.**

### 5.4 Cyberpunk 2077 (CD Projekt RED, REDengine 4)

- **Proxy appearances** [Modder].
  [RED modding wiki: proxy appearances](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/files-and-what-they-do/file-formats/appearance-.app-files/proxy-appearances),
  [LOD](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/files-and-what-they-do/level-of-detail-lod)
  - At distance, "instead of all the complex components and the complex shaders, you will see a single mesh with a
    bunch of baked-in textures".
  - Proxies use a plain PBR material with low-resolution textures. Even main characters have one (Johnny Silverhand's
    proxy mesh path is given).
  - Separate cheap **shadow meshes** cast shadows.
  - Modders note that removing proxies makes distant views "very costly".
- **Crowds** come from pools of appearances in `.community` files
  ([wiki](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/files-and-what-they-do/crowds-random-npcs)).
  Crowd density is a setting, on the Graphics tab since 2.0
  ([Nexus mod notes](https://www.nexusmods.com/cyberpunk2077/mods/21129)).
- **No official crowd counts, distances or talk found.** The sequel's job listing asks for "the most realistic and
  reactive crowd system in any game to date"
  ([VGC](https://www.videogameschronicle.com/news/cyberpunk-2077s-sequel-is-aiming-for-the-most-realistic-crowds-in-any-game)).

### 5.5 Marvel's Spider-Man (Insomniac)

- GDC 2019, "Marvel's Spider-Man: A Technical Postmortem" (Elan Ruskin) covers "how the pedestrians, traffic, street
  vignettes, and random crimes grew from humble beginnings" and a city that "fits on a Blu-Ray"
  ([GDC Vault](https://gdcvault.com/play/1026496), members only;
  [80.lv summary](https://80.lv/articles/marvels-spider-man-a-technical-postmortem)).
- **No numbers are public in what I could reach.** Spider-Man 2's Digital Foundry interview (Eurogamer) could not be
  fetched. Not researched further.

### 5.6 The baseline every web crowd still uses: GPU Gems 3, chapter 2 (NVIDIA, 2007)

[NVIDIA](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-2-animated-crowd-rendering) [Source]

- **Bones in a texture.** Bone matrices for every frame of every clip go into one texture, read in the vertex shader;
  each matrix is three texels. Per-instance data (transform, colour, clip offset) goes in a constant buffer indexed by
  instance ID.
- **Numbers.** 9,547 characters at about 34 fps on a GeForce 8800 GTX at 1280x1024, drawn in 160 instanced draws
  against 59,726 plain draws. A constant buffer holds 819 instances, so about 13 draws per 10,000 meshes.
- **Variety.** Characters are split into parts (armour, weapons, heads) that share one skeleton and are combined at
  random; artist control would need tooling. A per-instance colour is blended in through an alpha mask in the colour
  map.
- **LOD.**
  - The CPU sorts instances into LOD groups each frame; the example thresholds are at 20, 60 and 100 character radii.
  - Far LODs skip the normal map and complex lighting.
  - Thresholds pushed too close show artefacts.
  - LOD also cuts geometric aliasing.

### 5.7 A 2026 stadium crowd with vertex animation textures (80.lv, 10 June 2026)

[80.lv](https://80.lv/articles/6-000-agents-on-one-game-thread-novel-high-performance-framework-for-gpu-driven-crowd-systems/)
[Source: the author's own profile; Unreal, RTX 3070, 1080p]

| 6,072 seated spectators | Skeletal meshes | Vertex animation textures + instancing |
|---|---|---|
| fps | 28.37 | 57.31 |
| Game thread | 34.15 ms | 0.66 ms |
| Draw thread | 16.22 ms | 0.74 ms |
| GPU | 32.00 ms | 17.51 ms |
| Draw calls | 21,369 | 276 |

- **The mesh is the same size in both:** about 14,100 triangles.
- **Animation.** Five states (idle, clap, yell, stand, wave) are baked from Houdini with 16-bit positions and the
  normals packed into alpha. Each instance gets a random frame offset, and states are blended in the shader.
- **Colour.** A per-instance hue changes the shirt.
- **Lesson** [Mine]: almost all the gain is CPU and draw calls, not triangles.

### 5.8 Strand hair cost: Frostbite (SIGGRAPH 2019 Advances course, Sebastian Tafuri)

[Slides](https://www.advances.realtimerendering.com/s2019/hair_presentation_final.pdf) [Source]

| Asset | Strands | Points | Physics | Render |
|---|---|---|---|---|
| Long hair | 10,000 | 240,000 | 4.7 ms | 4.5 ms |
| Short hair | 15,000 | 75,000 | 0.4 ms | 1.9 ms |

- Measured on a base PS4 at 900p, without MSAA, with every strand simulated and drawn and the hair covering much of
  the screen.
- **Simulating 1/10 of the strands and interpolating the rest gave about 5 times the speed.** "Some of the
  alternative hair simulation system only simulate about 1% of all hair strands".
- **Drawing.** Strands are drawn as triangle strips widened to at least a pixel. Hair goes into a visibility buffer
  with MSAA, and removing duplicate samples before shading gave about 2 times the speed.
- **Planned next:** automatic LODs by decimation.
- [Frostbite's 2020 follow-up](https://ea.com/frostbite/news/the-future-of-hair-rendering-technology-in-frostbite)
  gives no numbers.
- **Research on the strands-to-cards jump.** Huang, Zhou, Lin, Zhu, Yan and Wu (2024) say switching from strands to
  cards causes "a significant discontinuity in dynamics and appearance". They keep one representation at every LOD
  instead: elliptical "thick hairs", each standing for a cluster of strands, with matching shading. They report up to
  3 times the speed. [arXiv 2405.10565](https://arxiv.org/abs/2405.10565)

---

## 6. Patterns across all of them

1. **Tiers are set by distance plus a count, and each has a budget.** Unity: 40 near. Hitman 2: 25, 75 and 300 per
   ring. Mass and MetaHuman Crowds: a maximum per level. The count cap is what keeps the cost flat when a crowd
   gathers, which matters for our rule that the cost per frame never grows with the city.
2. **The tier cuts behaviour as well as looks.**
   - Unity's far people have no physics, a 2D grid and fixed paths.
   - GTA V has low-detail motion tasks and time-sliced physics.
   - Hitman time-slices animation.
   - Watch Dogs keeps people as data outside the bubble.
3. **Animation gets cheaper in steps**, roughly:
   - full graph near;
   - a cheaper graph or a time-sliced one;
   - shared or pre-baked poses (MetaHuman Crowds' "pre-baked GPU animation", Unreal's Animation Sharing);
   - vertex-animation textures (City Sample, the stadium test);
   - nothing.
   Bones go from 300 to 11 (Unity).
4. **Hair.**
   - Strands near: GTA VI does it on everyone, at 30 fps.
   - Cards further out: MetaHuman Crowds, made automatically from the strand groom.
   - Merged into one baked proxy far away: Cyberpunk.
   - Strand LOD research says to keep one representation if the jump shows.
5. **Cloth.** Simulated near (GTA V `.yld` per garment; RDR2 and GTA VI blankets and dresses), skinned at distance,
   and fixed by mesh swaps where layers clip (RDR2 shop-item states). Nobody publishes a distance policy.
6. **Variety comes from parts, palettes and per-instance tints**: GTA V's palettes 0 to 3, RDR2's three tint
   channels, GPU Gems' alpha-mask colour, the stadium's hue per instance, Planet Coaster's parts and skin tones. Plus a
   **memory** lever: GTA V's Population Variety has no frame cost.
7. **Shadows step down.** Full cascades near; ray-traced shadows on PS5 Pro in GTA VI; blob ambient occlusion under
   each person (GTA V); cheap shadow meshes (Cyberpunk); none far away. More people also multiply the cost of
   reflections and shadows (Nvidia on GTA V).
8. **Pops.** Rockstar's patent blends constraint weights over frames. Planet Coaster crossfades in model space with
   walk cycles in step. Unreal interpolates throttled meshes. Unity's switches were visible. Nobody publishes how GTA
   VI hides its level changes.
9. **The CPU is the wall.** GTA VI is at 30 fps for its simulation. Hitman scales with cores. The stadium test's win
   was 98% game-thread time. For us that argues for Rust in workers and GPU-side animation, as the project rules
   already say.

---

## 7. Not researched, or nothing public found

Kept honest so nobody quotes a gap as a fact.

| Game | Status |
|---|---|
| Marvel's Spider-Man 2 | Not researched. The DF interview could not be fetched; GDC 2019 talk (first game) members-only. |
| Horizon Forbidden West hair | Not researched; no Guerrilla source found on strands-to-cards in the one search made. |
| The Last of Us Part II | Not researched. |
| Alan Wake 2 | Not researched. |
| Starfield crowds | Not researched. |
| Final Fantasy XV / XVI crowds | Not researched (likely in Japanese CEDEC talks). |
| Ghost of Tsushima | Not researched; its known talks are on grass, wind and streaming, not crowds. |
| Total War crowds | Not researched. |
| Kingdom Come: Deliverance II | Not researched. |
| Black Myth: Wukong | Not researched (few human crowds in the game). |
| AC Origins / Odyssey / Valhalla / Mirage rendering | Searched once, nothing on crowd LOD found. |
| RDR2 people LOD, hair tech | Searched, nothing found beyond MetaPed data. |
| GTA V `popcycle.dat` format, vanilla pool sizes | Searched, not found in reachable pages. |

---

## 8. What carries over to our browser game

Marks as in `02`: **[WebGL2]** works in the baseline renderer, **[WebGPU]** needs compute, **[wasm]** is Rust in a
worker, **[pipeline]** is decided offline. Under the Adam rule, every baked form below (cards, proxy meshes,
vertex-animation textures, palettes, impostors) is **made by Adam's tools and taken by the game as is**, never
remade in game code.

| Technique | Who does it | Carries over? | Our form | Notes on cost [Mine unless linked] |
|---|---|---|---|---|
| Tiers by distance **and** a count cap per tier | Hitman 2, AC Unity, Mass, MetaHuman Crowds | Yes, directly | [wasm] sort people by distance (or screen size) once per frame in the sim worker; fill the tiers in order up to each cap, nearest first | Cost is bounded by the caps, not the crowd. Caps belong in `Quality` per preset. |
| Behaviour LOD (no physics, a 2D grid, fixed paths far away; full AI only near) | AC Unity, GTA V low-LOD tasks, Watch Dogs bubble | Yes | [wasm] accra-sim already runs people in Rust; give each tier its own update rate and feature set | Unity's far people cost under 25 µs each on 2014 console CPUs, so wasm can afford thousands. |
| Time-sliced animation (every 2nd to 10th frame for less important people, interpolated) | Hitman 2, Unreal budget allocator (1.0 ms, max 10, 16 interpolated) | Yes | [wasm] pose sampling in the worker on a rota; [WebGL2] interpolate in the vertex shader between two pose rows | Our 120 fps frame makes this more valuable. A 15 Hz pose is still smooth at 20 m if interpolated. |
| Bone count cut by tier (300 near to 11 far) | AC Unity, MetaHuman Crowds' automatic reduction | Yes | [pipeline] Adam exports reduced skeletons per LOD; [WebGL2] fewer bone rows per instance | Far people need only the major joints; fingers, face and twist bones go. |
| Bones or vertices in a texture, instanced | GPU Gems 3, City Sample, stadium test | Yes: the core WebGL2 technique | [WebGL2] `texelFetch` from an RGBA16F/32F texture of poses, one instanced draw per mesh and LOD | Gains are mostly CPU and draw calls (21,369 to 276 draws). Fits our 1,200-draw gate. |
| Vertex-animation textures for the far crowd (looping walk, idle) | City Sample, stadium test | Yes | [pipeline] Adam bakes them; [WebGL2] sample by instance phase; random start offsets avoid lockstep | Memory grows with clips × frames × vertices, so keep far meshes small (hundreds to low thousands of vertices). |
| Pose sharing (one evaluated pose drives many people) | Unreal Animation Sharing, MetaHuman Crowds' pre-baked GPU animation | Yes | [wasm] evaluate N pose "slots" per clip; people index a slot plus an offset | Lets 1,000 mid-distance people cost about 20 pose evaluations. |
| Hair: strands near, fewer and wider strands next, cards after, merged into the body far away | GTA VI (strands for all), MetaHuman Crowds (cards, no physics), Cyberpunk (proxy), Frostbite (1/10 simulated, 5x) | Yes, but GTA VI's "strands for everyone" does not fit 120 fps | [WebGPU] strand simulation for the nearest few; [WebGL2] strands drawn from the same data; [pipeline] Adam makes the card and merged forms | Frostbite's 0.4 ms + 1.9 ms per short-haired head on a PS4 means near-strand people must be single digits. |
| Hair strand LOD without a jump (one representation, thicker clusters) | Huang et al. 2024 | Worth trying before cards | [pipeline] cluster strands into thick ribbons per LOD | Up to 3x speed and no strands-to-cards pop. |
| Cloth: simulated near, skinned further out, mesh swaps for layer clipping | GTA V `.yld`, RDR2 shop-item states, GTA VI blankets | Yes | [wasm] or [WebGPU] cloth for the nearest few; [pipeline] skinned fallbacks and clip-fixing variants from Adam | No studio publishes distances. Ours should be measured and set per preset. |
| One merged "proxy" mesh with baked textures, one material, far away | Cyberpunk 2077 | Yes, high value | [pipeline] Adam bakes body, clothes and hair into one mesh and atlas per variant; [WebGL2] one draw per LOD for everyone | Turns about 10 draws and materials per person into a share of one. |
| Variety from parts, palettes and tint channels (not from more models) | GTA V (palette 0 to 3), RDR2 (3 tint channels on G/R/B), GPU Gems (alpha-mask tint), stadium (hue per instance) | Yes | [pipeline] palettes and tint masks from Adam's Wardrobe; [WebGL2] a per-instance palette row in the instance data | Costs almost nothing per frame. Memory, not frame time, sets how many base meshes stay loaded (GTA V's Variety). |
| A memory budget for loaded body models, separate from crowd density | GTA V Population Variety, `SET_REDUCE_PED_MODEL_BUDGET` | Yes | A `Quality` field for how many base heads, bodies and garments stay resident | No frame cost; it trades memory for fewer clones. |
| Seeded identity, made when looked at and forgotten when not | Watch Dogs: Legion Census | Yes | [wasm] a person is a seed plus state; looks, clothes and schedule are derived from the seed on promotion | Keeps per-person memory to a few bytes, per our "a placement is a few bytes" rule. |
| Flow fields for thousands of walkers | Planet Coaster (10,000 guests) | Partly; our people walk streets, not open plazas | [wasm] per-destination fields on the walk graph, updated over frames into a back buffer | Planet Coaster's fields update over several frames and give way to other work, so they fit a worker. |
| Shadow LOD: full near, blob under feet mid-distance, none far | GTA V AO blob, Cyberpunk shadow meshes | Yes | [WebGL2] blob or capsule decal instanced with the crowd; the shadow pass gets only near tiers | More people multiply the shadow and reflection cost (Nvidia on GTA V). Cap who casts. |
| Blending, not snapping, at every tier change | Rockstar retargeting patent, Planet Coaster, Unreal interpolation | Yes | [WebGL2] dithered crossfade over a few frames; walk cycles authored in step so pose tiers line up | Unity's visible switches are the counter-example. Details are in `03` section 6. |
| Face rig LOD (full rig near, jaw, eyes and blink only, then nothing) | MetaHuman LODs and FP16 face rig | Yes | [pipeline] Adam's face at fewer controls per LOD; [wasm] evaluate only near faces | Faces are invisible below about 80 px tall (see the ruler in `02`). |
| Sound LOD (crowd ambience from density, voices only near) | Planet Coaster, GTA VI wind-carried fragments | Yes | Audio worklet reads a density grid from the sim | Cheap, and it makes a thin far crowd feel full. |

### A first sketch of eight levels from the above [Mine; every number to be measured on the M3 Pro]

Screen heights use the ruler in `02` (1,640 / distance in metres, at 1080p and a 60° field of view). Caps are
borrowed from Hitman 2's default and scaled up for the outer tiers. All of it sits behind `Quality` fields, and all of
the cheaper forms come from Adam.

| Level | About | Hair | Body hair | Cloth | Face | Bones and animation | Shadow | Cap (High) |
|---|---|---|---|---|---|---|---|---|
| 0 | over 400 px (under 4 m) | Adam strands, simulated | strands | simulated | full rig | full skeleton, every frame | casts, full | 4 to 8 |
| 1 | 200 to 400 px | fewer, wider strands; a tenth simulated | texture | simulated at a lower rate or fewer particles | reduced rig | full skeleton, every frame | casts | 12 to 25 |
| 2 | 110 to 200 px | thick strand clusters or cards | texture | skinned (baked from Adam) | jaw, eyes, blink | fingers merged, about 30 Hz | casts | 25 to 75 |
| 3 | 65 to 110 px | cards | none | skinned | eyes and blink only | reduced skeleton, time-sliced (about 15 Hz) | casts in a far cascade only | 75 |
| 4 | 35 to 65 px | baked into the merged proxy | none | baked into the proxy | none | about 11 to 20 bones, shared poses | blob | 300 |
| 5 | 20 to 35 px | proxy | none | proxy | none | vertex-animation texture loop, random phase | blob | 500+ |
| 6 | 10 to 20 px | impostor or a very low proxy | none | none | none | a few loop frames | none | 1,000+ |
| 7 | under 10 px | none | none | none | none | a sprite or a dot, or not drawn | none | shared budget |

Rockstar's direction (same hair, cloth and body tech for every person, scaled by LOD) is the target look. Its price,
30 fps on consoles, is the warning: at 120 fps the outer tiers must be the cheap forms above, and only the nearest few
can be the full Adam person.
