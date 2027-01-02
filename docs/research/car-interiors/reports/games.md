# How games draw car interiors, and what to do here

Researched 30 Dec 2026. Every claim has a link. **‡** = read only as a search extract, because the page would not open.
**◆** = my own arithmetic or reasoning, not a source. **Unverified** = nothing citable found.

## 1. What games do

| Game | What is documented |
|---|---|
| **GTA V** | Whole-car levels, as a modding guide gives them for Rockstar's cars: L0 60,000 to 120,000 triangles, L1 20,000 to 30,000 from 15 m, L2 10,000 to 15,000 from 30 m, L3 5,000 to 10,000 from 60 or 70 m, L4 500 to 1,000 from 120 or 140 m ([LOD guide](https://www.modding-forum.com/guide/1-lod-models/)). L0 loads only when the car is driven or right in front of you ([guide](https://www.modding-forum.com/guide/12-zmodeler-3-and-vehicle-mods/)). At which level the interior goes: unverified. |
| | **Interiors are shared.** `vehicles.meta` chains texture dictionaries parent to child, commonly to link interior sheets to vehicles ([GTAMods](https://gtamods.com/wiki/Vehicles.meta)); one sheet serves taxi and police ([guide](https://www.modding-forum.com/guide/21-shared-textures/)); most dashboard models are shared between vehicles ([list ‡](https://gta.fandom.com/wiki/File:Mixer-GTAV-Dashboard.jpg)). "Interior Trim" and "Dashboard" are paint roles, so one sheet takes many colours ([Sollumz](https://docs.sollumz.org/2.6/~gitbook/pdf)). |
| | **Dials** are 26 numbered types, most played in one "dashboard" UI movie ([GTAMods](https://gtamods.com/wiki/Vehicles.meta)). Dirt has a minimum and maximum per car (same page); whether it reaches the cabin: unverified. |
| **GTA VI** | Out since November 2026; the review read says nothing of cabins ([Digital Trends](https://digitaltrends.com/gaming/gta-6-review)). Coverage of the official footage reports working speedometers, gauges and cabin lighting ([Red Bull ‡](https://www.redbull.com/za-en/gta-6-extended-look-everything-revealed)). Budgets and method: unverified; fan sites give no source. |
| **BeamNG** | The best documented. A full set of interior meshes: up to 20,000 triangles; one 2048² interior sheet (painted at 4096²), seats 512², gauges 1024×512 ([developer blog, 2015](https://beamng.com/game/news/blog/a-look-at-vehicle-workflow-part-2)). "We don't use LODs for vehicles"; density goes to what faces the driver ([modelling guide](https://documentation.beamng.com/modding/vehicle/vehicle-art/modeling/)). |
| | **Traffic uses separate models**: less detailed meshes and materials ([docs](https://documentation.beamng.com/official_content/vehicles/simplifiedtrafficvehicles)), with "simplified interiors for improved GPU performance" ([v0.34](https://www.beamng.com/game/news/patch/beamng-drive-v0-34/)). Counts: unverified. |
| **Forza** | Motorsport 7 drew its nine furthest cars as a one-draw proxy, budget 33 µs a car ([Simplygon](https://simplygon.com/posts/5f1e97cd-b9e9-4746-b669-d6d6e893b662)). Players report shadows inside cars appearing only close up ([forum ‡](https://forums.forza.net/t/replays-shadow-detail-only-pops-onto-cars-interiors-once-they-are-close-to-the-camera/791032)) and dashboards blurry from outside ([forum ‡](https://forums.forza.net/t/photo-mode-car-dashboard-lod-appears-blurry-from-outside-car-1740514/646864)), so a cheaper cabin is probably used from outside ◆. A modder says Horizon 6's traffic cars are separate, lower-poly models ([Nexus ‡](https://www.nexusmods.com/forzahorizon6/mods/1011?tab=description)). Counts: unverified. |
| **Gran Turismo 7** | About a million vertices a car, reported, falling with distance ([80.lv](https://80.lv/articles/one-gran-turismo-7-car-takes-270-days-to-make)). Interior share and levels: unverified. |
| **Cyberpunk 2077** | Dashboards are UI widgets on a 1024² or 2048² canvas, laid on the dash by its UVs ([modding docs](https://github.com/CDPR-Modding-Documentation/Cyberpunk-Modding-Docs/blob/main/modding-guides/vehicles/inkwidgets-on-vehicles.md)); needles are pictures turned between two angles ([guide](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/vehicles/boe6s-guide-new-car-from-a-to-z/boe6s-vehicles-.inkwidget-and-.inkstyle-animated-ui)). Triangles and levels: unverified. |
| **Euro Truck Simulator 2** | The cab seen from inside and from outside are separate models ([SCS wiki](https://modding.scssoft.com/wiki/Documentation/Engine/Units/accessory_interior_data)). Needles are animations driven 0 to 1; screens use the game's UI library ([SCS wiki](https://modding.scssoft.com/wiki/Documentation/Engine/Truck_Interior_Animations_and_IDs)). Counts: unverified. |
| **Watch Dogs, Mafia, The Crew** | Nothing citable found: unverified. |

Two simulators publish what the car games do not. Train Simulator: driver's cab 40,000 triangles, then 20,000;
passenger saloon 20,000, then 5,000
([guidelines](https://www.christrains.com/tscdevdocs/reference-manual/art-guidelines/train-cab-guidelines.html)).
Flight Simulator 2024: 150,000 triangles for a small aircraft's cockpit at its top level
([SDK](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/cockpit-and-cabin-modeling-general-principles/index.md));
that level is for sitting inside, and the second is the first seen from outside
([SDK ‡, page since gone](https://docs.flightsimulator.com/msfs2024/html/3_Models_And_Textures/Modeling/Aircraft/Cockpit/Cockpit_LODs.htm)).

**Doors, boot, bonnet.** BeamNG extrudes the door card from the outer door's edge loop and makes it thick
([blog](https://beamng.com/game/news/blog/a-look-at-vehicle-workflow-part-2)). No game's boot or engine-bay budget was found:
unverified.

**The pattern:** a full interior for the car you sit in, a separate cheap one for traffic, few designs shared by many cars,
real geometry for the forms. No source shows a car game faking a cabin with interior mapping.

## 2. Techniques

All run in WebGL2 as ordinary fragment or vertex work ◆.

| Technique | Cost | Looks like | Breaks |
|---|---|---|---|
| **Interior mapping** (van Dongen, 2008): a ray per pixel against room planes | Cheap: planes are regular, no geometry ([author](https://gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry)); the paper's own figures: unverified | Flat walls | Furniture is painted flat (same source). A car has glass on the far side too, which a closed box cannot show ◆ |
| **Pre-baked atlas** (Forza Horizon 4): up to eight rooms an atlas, three layers, a light texture for night | Fewer draws; parallax fades to one flat picture far off ([Playground Games](https://www.gamedeveloper.com/design/game-tech-deep-dive-a-window-into-playground-games-latest-shader-development)) | Good at speed | Shallow angles; warping mid-room, hidden with stronger Fresnel and dark floors (same source) |
| **Cubemap, then depth** (Spider-Man games ‡, [interview thread](https://www.resetera.com/threads/digital-foundry-inside-marvels-spider-man-2-the-insomniac-games-tech-breakdown.777950/)) | Two-depth version: "similar" to parallax occlusion mapping ([write-up](https://answer.cc/dual-depth-parallax-interior-mapping/)) | Real furniture shapes | Smears behind objects with one depth layer (same source) |
| **Parallax occlusion on cards and dash** | 2006: 1,100 polygons with 8 to 50 samples ran at 255 fps; 1.5 million polygons at 32 fps ([Tatarchuk](https://www.advances.realtimerendering.com/s2006/Tatarchuk-POM.pdf)). Relaxed cones: 15 + 6 steps ([GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)) | Fine relief | Flat outline, worst on an opened door's edge ◆; cone maps cannot use normal mipmaps (GPU Gems 3) |
| **Trim sheet** (Sunset Overdrive) | One fixed layout, so sheets swap with no UV change ([GDC ‡](https://gdcvault.com/play/1022323/The-Ultimate-Trim-Texturing-Techniques)) | Clean edges | Needs matching UV strips |
| **Layered interior material** (BeamNG) | One base plus leather, headliner and carpet layers, each a 256² tiling normal and a colour; stitches as floating strips ([docs](https://documentation.beamng.com/modding/vehicle/vehicle-art/texturing/texture-setup/)) | Sharp grain up close, low memory | The tile must not show |
| **High-to-low normal bake** | One texture read | Rounded seats, vents | Outline stays low-poly ◆ |
| **Baked occlusion and daylight** | Nothing a frame if per vertex ◆ | Biggest gain for the money ◆ | Bake with the **glass left out and the doors open**, or cards go black when opened ([Khronos CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)). Occlusion alone is not enough: outside light must be baked in too ([Flight Simulator SDK](https://docs.flightsimulator.com/html/mergedProjects/How_To_Make_An_Aircraft/Contents/Modelling/Cockpit/Texturing/Ambient_Occlusion.htm)) |
| **Glass** | GTA V draws it after the sky, in a pass of 11 draws in the frame studied ([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)). three.js `transmission` re-renders what is behind ([forum ‡](https://discourse.threejs.org/t/meshtransmissionmaterial-poor-performances-urgent/68566)) | Tint, Fresnel, glint | Windows sort only roughly. Real values to start from: windscreen 75% of light, front side 70%, rear free ([UK rules](https://www.gov.uk/tinted-vehicle-window-rules)) |
| **Gauges as distance fields** | A 64² field made from a 4096² drawing keeps clean edges enlarged ([Valve](https://cdn.akamai.steamstatic.com/apps/valve/2007/SIGGRAPH2007_AlphaTestedMagnification.pdf)) | Sharp dials at any range | Fine corners round off ◆ |
| **Live screen texture** | BeamNG's HTML gauge defaults to 512×256 ([docs](https://docs.beamng.com/modding/vehicle/vehicle_system/controller/gauges/etk_gauges/)) | Anything | An upload or pass each update ◆ |

## 3. Models, demos and tools

Triangle counts and licences are from Sketchfab's API today, or counted from the file.

| Model | Licence | Triangles | Use |
|---|---|---|---|
| [CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) | CC BY 4.0 (logos are trademarks) | 213,347 | Named seats, doors, dash, wheel; best worked example of baking |
| [Concept Car 004](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e), its source; about 15 more by the same author | Author writes CC0; the site's field says "Free Standard" | 406,469 | Form reference |
| [ToyCar](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar) | CC0 | 108,936 | No separate interior part: no use |
| [Corolla E180 with interior](https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8) | CC BY | 84,408 (author: interior about 55,000) | Best fit for saloons |
| [Generic Sedan](https://sketchfab.com/3d-models/generic-sedan-car-58c33766470d46e7b2aed542650494e5), [Generic Small SUV](https://sketchfab.com/3d-models/mmc-generic-small-suv-car-5db696c6ed5d4bdc87905c1040fa072a) | CC BY | 113,191; 166,928 | No brand; "rough interior" |
| [Hiace Kombi, HQ interior](https://sketchfab.com/3d-models/toyota-hiace-kombi-hq-interior-6d9460544918485c8ce36c07747e1bdd) | CC BY, no origin given | 2,064,754 | Trotro reference; ask the author first |
| [Transporter T5 interior scan](https://sketchfab.com/3d-models/volkswagen-transporter-t5-l1h1-interior-scan-d156c44f07a948e9a1edd1232e011a2b) | CC BY | 236,346 | Van proportions |
| [Semi cockpit](https://sketchfab.com/3d-models/good-enough-semi-cockpit-d313e36e6b9441e29b9a3604bd384f91) | CC BY | 42,517 | Lorry cab |
| [Miata engine bay](https://sketchfab.com/3d-models/na-miata-engine-bay-ddf04aebd4b74c42a569a801cafb8917) | CC BY | 17,697 | Engine-bay layout |

**Do not use** the [Polo](https://sketchfab.com/3d-models/2016-volkswagen-polo-bab77902c638427bb85e68b6762a481f),
[Fortuner](https://sketchfab.com/3d-models/2015-toyota-fortuner-663a6ab1ca4248acb3d0468cb23ad52b) or
[Hilux](https://sketchfab.com/3d-models/2022-toyota-hilux-82bd37c5065040098fb0b86e07fcb959) by the same uploader. They are
labelled CC BY, but their pages say they came out of GTA San Andreas mods, and the Polo credits "TURN10". All three also
forbid use as input to generative AI, so not even as a reference picture.

**Demos.** [gegenlenker](https://github.com/DocGerd/gegenlenker/issues/692), a browser truck game on WebGL2 and WebGPU, merged
its cab to one mesh and one material, so one draw. [window-shader](https://github.com/sunsided/window-shader) shows a 16-room
atlas and falls back to WebGL2. three.js's own car example credits its Ferrari's author; I found no licence for it.

**Tools.** [Blender's Cycles bake](https://docs.blender.org/manual/en/4.5/render/cycles/baking.html) (high to low, occlusion,
normals); [ambientCG](https://docs.ambientcg.com/license/) for grain and cloth, CC0;
[KTX guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXDeveloperGuide.md): ETC1S for colour (4 bits a
texel, opaque), UASTC for normals (8 bits).

## 4. Generated pictures as textures

**What Nano Banana 3 gives.** 1K and 2K natively, larger only by upscaling; masks and "change nothing else" edits; references
labelled by role; an invisible SynthID watermark
([Google](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana)). It also
returns camera-space normal maps, with strong benchmark results; its metric depth trails specialist models
([Google](https://aistudio.google.com/learn/visual-perception-with-nano-banana-3)).

| Pitfall | What to do |
|---|---|
| Views disagree. One builder found a lantern's bars in different places front and side ([nano-banana-3d](https://github.com/MateuszJuszczyk/nano-banana-3d)) | Approve one three-quarter master per interior, then make each part from it. Geometry decides what is where; the picture only dresses it ◆ |
| Whole sheets waste resolution. One picture a call gets it all and can be redone alone ([sprite guide](https://ilikekillnerds.com/2026/12/09/nano-banana-3-game-sprites-guide/)) | Never ask for an atlas. One part a picture; a script packs them ◆ |
| Baked shadow and glare fight the game's lights ([three.js workflow](https://evolink.ai/blog/gpt-6-3-threejs-ai-normal-depth-map-workflow)) | Ask for orthographic, albedo only, no shadow, glare or vignette. Then divide out what is left using the part's own baked occlusion and normals, the inputs [Unity's de-lighting tool](https://www.cgchannel.com/2017/07/download-unity-labs-free-texture-de-lighting-tool/) needs |
| Derived maps drift off the base; a dark stain reads as a groove; camera depth is not height (three.js workflow) | Overlay every map on its base. Use pictures for relief under about 5 mm; model anything deeper ◆ |
| Wrong conventions: only albedo is sRGB; DirectX normals flip green (three.js workflow) | Check on a flat test card |
| Invented lettering | Ask for blank dials and buttons; add print and gauges as distance fields ◆ |
| Perspective creeps in | Straighten by four corners, then warp to the template's marks (armrest, handle, vents) ◆ |

**Licences.** Ubisoft's [CHORD](https://github.com/ubisoft/ubisoft-laforge-chord) turns one generated picture into full material
maps, but is research-only and bars commercial use. [Marigold](https://huggingface.co/prs-eth/marigold-iid-appearance-v1-1)
gives albedo, roughness and metal; its weights are under OpenRAIL++, so read the terms first.

## 5. Recommendation

**Real low-poly geometry in every band, dressed by one shared texture array. No ray tricks.** The numbers below are ceilings
to be measured, not measurements ◆.

Why ◆: at a busy junction about 14 cars are at the near level (`quality.ts`). At 2,500 cabin triangles each that is 35,000,
under 1% of High's 4 million. Triangles are not the problem. Draws, pixels and memory are.

| Band | Method | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| **A. Player's car; any car with a panel open** (at most 3) | Full kit: dash, wheel, door cards, seats, roof lining, boot tub, engine bay. Boot and engine drawn only when open | 2,500 tris | 5,000 | 12,000 | 18,000 |
| | Draws added, a car | 1 | 1 | 1 | 1 |
| **B. Within 12 m, shut** | Cabin inside the car's near mesh: rounded seats, shaped dash, cards with armrests | none | none | 2,500 | 3,500 |
| **C. 12 m to 42 or 65 m** | **The same mesh as B.** Only shading drops: colour and baked light, no normal map, no dials | none | none | 2,500 | 3,500 |
| | Draws added, B and C | 0 | 0 | 0 | 0 |
| **D. Beyond** | Closed dark glass, as today | 0 | 0 | 0 | 0 |
| **Texture, all 20** | Colour array, 20 layers | 256² | 512² | 1024² | 1024² |
| | Normal, roughness, occlusion array | none | none | 512² | 1024² |
| | Player's own sheet, loaded on entry | none | none | none | one 2048² pair |
| | GPU memory, with mipmaps (4 to 8 bits a texel) | 1 to 2 MB | 3 to 7 | 20 to 33 | 51 to 64 |
| | Project's allowance per feature | 10 | 25 | 50 | 100 |

Low and Medium draw no near level or cabin today, so only band A applies there.

**Why C keeps B's mesh.** A lighter one would save about 20,000 triangles and cost up to one more draw per model in view. At
42 m a dash is about 31 pixels wide, at 65 m about 20 (1080p, 60° view).

### Twenty interiors, one atlas, one material, no extra draw

1. **One UV template for all 20.** Fixed places for dash, two door cards, seat front and back, bonnet lining, boot and engine
   bay. Any design then fits any car, as with the Ultimate Trim. A second template for bus, lorry and trotro if they need it.
2. **One array layer a design.** All surveyed devices allow 256 layers ([survey](https://web3dsurvey.com/webgl2/parameters/MAX_ARRAY_TEXTURE_LAYERS)).
   The layer comes from the car's record, so two cars of one model can differ.
3. **Colour by mask.** Leather, plastic and insert are tinted per car, as GTA V's paint roles are: 20 designs, many looks.
4. **Sharpness from detail, not sheet size.** About 5 m² of trim on a 1024² layer is near 400 texels a metre; an eye 1 m away
   wants about 935. Grain and weave come from 256² tiling normals through the project's anti-tiling sampler, print from
   distance fields.
5. **Light baked twice.** Per vertex for each car (glass out, doors open), and small occlusion in the sheet. Keep the existing
   sun-through-glass term.
6. **Dials in the dash's own shader**: needle, digits and warning lamps from a few numbers, live for the player's car only. No
   canvas, no render target.
7. **The cabin stays in the body's draw**, using the coordinates near vertices already carry. Put its triangles after the body's,
   so hidden ones are rejected early. **Check first** that the vehicle material has two free texture slots.
8. **A kit fitted by the pipeline**: each design's parts are stretched to each car's cabin box at pack time, none by hand.

### Turned down

| Idea | Why |
|---|---|
| Interior mapping or cubemap behind car glass | Shows no far window, clashes with the driver's real mesh, fails when a door opens; saves triangles we do not lack |
| Parallax occlusion on cards and dash | Up to 50 reads a pixel and a flat edge, exactly where an open door is looked at. An armrest takes a few hundred triangles |
| One generated photo wrapped round a box | Perspective and light are frozen for one viewpoint |
| A 2048² sheet for all 20 | 107 MB a map at 8 bits |
| A sheet for each car model | Cost grows with every car; a design per layer does not |
| `transmission` glass, HTML gauges | An extra scene render; an upload each update |
| CHORD, the three Sketchfab mod exports | Licence |
