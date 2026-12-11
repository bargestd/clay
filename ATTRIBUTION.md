# Attribution and licences

The in-game credits (the status bar's credits drop-up, `src/editor/ui/Credits.tsx`, with the short form always on its
button) carry the same list from the manifest's `attribution`. Keep both up to date.

## Data shipped in `public/data`

The map packs are a **derivative database of OpenStreetMap** that the game uses publicly, so they are offered under the
**Open Database License (ODbL) 1.0**, as the OSM licence requires. Sources pinned in `pipeline/sources.lock.json`.

| Source | Use | Licence and credit |
|---|---|---|
| OpenStreetMap, Geofabrik Ghana extract (2026-10-06) | Building footprints and tags, roads, waterways, rail, aeroways, land use, places, landmarks | © OpenStreetMap contributors, ODbL 1.0 |
| Google Open Buildings v3 polygons | Footprint gap-fill where OSM has none (confidence ≥ 0.75) | CC BY 4.0, Google Open Buildings |
| Google Open Buildings 2.5D Temporal (2023) | Building heights | CC BY 4.0 (dual-licensed with ODbL; CC BY chosen) |
| Copernicus DEM GLO-30 | Terrain: bare earth (building and tree removal), hydro and runway flattening, 31.25 m detail and 62.5 m ring to 40 km (M3) | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved |
| ESA WorldCover 10 m 2021 v200 | Land cover: ground classes, sea mask, tree mask for the bare earth | CC BY 4.0, © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| Copernicus Sentinel-2 L2A via Element 84 Earth Search (24 clearest dry-season scenes, tiles 30NYM and 30NZM; 40 m ring composite over the 40 km ring) | Road-surface classifier (paved vs laterite) from a 10 m median composite (M4); ground colour at 10 m over the city and 40 m over the ring, ground-class refinement (M3) | Contains modified Copernicus Sentinel data 2023-2025 |

## The University of Ghana Sports Stadium (`public/data/v1/landmarks/ug-stadium.glb`)

Converted by `blender/landmarks/ug_stadium.py` from the 3D map of the BHIM Festival 2026 (https://bhimfestival.com/map,
its file `assets/stadium.glb`), taken on 30 Oct 2026 on Kobina's instruction; no licence is published with it. Its
geometry is re-materialled, its textures turned into geometry, its seats replaced by an instanced seat; its props, trees,
roads and signs left out.

## The roofs' water tanks (`public/textures/tanks.bin`, `tank_albedo.ktx2`, `tank_orm.ktx2`, `tank_normal.ktx2`)

"Overhead Water tank" by Pixel_Monster (https://sketchfab.com/ar.jethin), CC BY 4.0
(http://creativecommons.org/licenses/by/4.0/), https://sketchfab.com/3d-models/overhead-water-tank-1745c92e50b441c6bf6588e11cdba538,
from Kobina's copy (`overhead_water_tank.glb`). `tools/houses/tanks.py` splits its two tanks (black, white) and stands each on
its foot; its geometry, normals, UVs and three textures are kept as they are (the textures re-encoded to KTX2). The new
black tank the game also draws is its black tank's geometry and normal map in a plain glossy black
(`src/render/roofTanks.ts`).

## Textures shipped in `public/textures` (M4, M3)

Road surface (M4) and ground (M3) texture arrays, built by `pipeline/accra_pipeline/textures.py` from ambientCG and
Poly Haven scans (rough laterite recoloured; 25 Oct 2026: the earth and gravel layers from Poly Haven, with their
displacement maps for the relief close up):

| Layer | Source | Licence |
|---|---|---|
| asphalt, asphalt_worn, asphalt_light (3 Dec 2026) | Poly Haven tarred_gravel (Dimitrios Savva), asphalt_02 (Rob Tuytel), asphalt_04 (Jenelle van Heerden, Sergej Majboroda) | CC0 1.0 |
| concrete, concrete_old, concrete_clean (3 Dec 2026; concrete_old 5 Dec) | Poly Haven brushed_concrete (Dario Barresi, Dimitrios Savva); ambientCG Concrete044D, Concrete034 | CC0 1.0 |
| pavers | ambientCG PavingStones128 | CC0 1.0 |
| laterite, gravel, laterite_rough (3 Dec 2026) | Poly Haven red_laterite_soil_stones (Amal Kumar), gravel_road (Amal Kumar), brown_mud_dry (Rob Tuytel) | CC0 1.0 |
| ballast (railways, 30 Oct 2026) | Poly Haven gravel_stones (Amal Kumar) | CC0 1.0 |
| ground: laterite, earth, mud (3 Dec 2026) | Poly Haven red_laterite_soil_stones, rocky_trail_02 (Amal Kumar), brown_mud_rocks_01 (Rob Tuytel) | CC0 1.0 |
| ground: grass, leaves, sparse (3 Dec 2026) | ambientCG Grass004; Poly Haven dry_decay_leaves (Amal Kumar), brown_mud_leaves_01 (Rob Tuytel) | CC0 1.0 |
| ground: sand, rock, concrete (3 Dec 2026) | Poly Haven dense_sand (Dimitrios Savva); ambientCG Rock062; Poly Haven dirty_concrete (Rob Tuytel) | CC0 1.0 |
| ground: sand_wet, shingle, concrete_stained (3 Dec 2026) | Poly Haven damp_beach_sand (Dimitrios Savva), coast_sand_03, concrete_floor_damaged_01 (Rob Tuytel) | CC0 1.0 |

CC0 needs no credit; ambientCG and Poly Haven are credited anyway.

The props kit (the editor's Accra asset library, `src/render/kit`): `public/textures/props_*.ktx2`, built by
`pipeline/accra_pipeline/props_textures.py`.

| Layers | Source | Licence |
|---|---|---|
| steel_paint, steel_rusty, galvanised, sheet_painted, rust | ambientCG PaintedMetal004, PaintedMetal006, CorrugatedSteel005, CorrugatedSteel007A, Metal041B | CC0 1.0 |
| timber, wood_painted, plastic, fabric, rubber | ambientCG Planks023A, PaintedWood007A, Plastic010, Fabric030, Rubber004 | CC0 1.0 |
| concrete, steel, plywood | ambientCG Concrete034, Metal032, Wood089 | CC0 1.0 |
| signs0..10 (shop boards, billboards, church and school signs, canoe paintings) | this project; invented names, no real brand | ours |
| the signs' lettering | Anton, Bebas Neue, Archivo Black, Alfa Slab One, Caveat Brush, Kalam, Bangers (SIL OFL 1.1); Permanent Marker (Apache 2.0), from github.com/google/fonts | rendered into the images; the fonts themselves are not shipped |

## The sea (`src/render/gpuocean/vendor`, `public/water`)

gpuocean, Kobina's WebGPU ocean (`~/WebstormProjects/gpuocean`, commit `67f28af`): its renderer and shaders, and its
three photographic foam plates (`public/water/foam_*.jpg`). **The plates' source and licence are not recorded here
yet** (they came with gpuocean): to be filled in before the game is published.

## Vegetation (`public/veg`, `src/render/vegetation.ts`)

**Not cleared for publishing.** The plant models (`public/veg/models.bin`) are the geometry that spiderbench's own tree
code generates, read back by `tools/veg/bake.mjs`; the five textures beside it (`leaves_col.png`, `leaves_nrm.png`,
`bark_col.webp`, `bark_nrm.webp`, `roofplants.webp`) are copied from it; and the leaf, crown and bark shaders in
`src/render/vegetation.ts` follow its GLSL. spiderbench (`github.com/xikhar/spiderbench`, commit `4361e15`) is
"Copyright (c) 2026 Shikhar. All rights reserved" under a source-available, view-only licence that allows running it
locally for personal evaluation and forbids redistributing any part of it or using it "in any product, service, game
or other distributed work" without the copyright holder's prior written permission. Until Kobina has that permission
in writing (or is the rights holder), these files stay out of any published build. Vegetation is on by default
in the game since 12 Oct 2026 (Kobina's word, for his own use of it); that does not clear the files for publishing.
The system does not depend on them beyond the model file's format (five models, their parts) and the textures, which
original work can replace.

The coconut palm and the royal palm (the sixth and seventh models in `models.bin`, their stems, fronds and shaders)
are original work, made in `tools/veg/palms.mjs`, except their stems' textures on High and Ultra, which are taken
unchanged out of two Sketchfab models under CC BY 4.0 (by `tools/veg/palmpatch.mjs`, from Kobina's flight-sim copies):

| File | Source | Licence |
|---|---|---|
| `palm_bark_col.webp`, `palm_bark_nrm.webp` (the coconut palm's stem) | "Coconut Palm" by evolveduk, sketchfab.com/3d-models/coconut-palm-26e787f2ff2e4c0fb004c3b0210805a3: its trunk material's colour and normal images | CC BY 4.0 |
| `royal_trunk_col.png`, `royal_trunk_nrm.png`, `royal_shaft_col.png`, `royal_shaft_nrm.png` (the royal palm's stem and crownshaft) | "Realistic HD Royal palm (6/25)" by PlantCatalog, sketchfab.com/3d-models/realistic-hd-royal-palm-625-25b2f3ae818a4f2383f628613fbf8069: its trunk and crownshaft materials' colour and normal images | CC BY 4.0 |

The rest of the palms is original work; so is the grass shader in `src/render/terrain.ts`. Placement (`public/data/v1/veg`) is derived from OpenStreetMap, ESA WorldCover and Sentinel-2, credited above.

## Our trees (`wasm/accra-trees`, `public/veg/trees.bin`, `twigs_*.png`, `tbark_*.webp`, the plant playground `tools/veg/plants*`, 11 Dec 2026)

The tree generator in `wasm/accra-trees` is original work in Rust. `src/ez.rs` ("Eden Tree") ports the options, the
random number generator and the method of [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT;
its licence is kept as `tools/veg/plants/presets/LICENSE-ez-tree`, beside the EZ-Tree presets copied there). Trees
baked into `public/veg/trees.bin`, their twig atlas and their barks are painted by our own code (`paint.rs`).

The plant playground reads texture scans and models from Kobina's drive (`/Volumes/Arx 1T/trees`), not shipped:

| Used | Source | Licence |
|---|---|---|
| bark and leaf scans (`textures/polyhaven/*`) | Poly Haven (polyhaven.com) | CC0 1.0 |
| barks and leaves (`textures/ez-tree/*`) | EZ-Tree's own textures (ambientCG scans and EZ-Tree's leaves) | CC0 1.0 / MIT |
| the mango twig card (`textures/twigs/mango_*.png`, by `tools/veg/twigs.py`) | "Mango Tree" by stealth86 on Sketchfab (`mango_tree.glb`): its leaf image, keyed and composed into a twig | CC BY 4.0 |

When a twig made from the Mango Tree's leaves ships in the game, it ships with this credit.

## Street people from Sketchfab (`public/data/v1/npc`)

Four of the street's people variants (Quality.peopleOwn) are made by `tools/npc/people/lowpoly.py` out of two models
Kobina downloaded (copies in `public/data/v1/npc/src`): their bodies, heads, eyes, brows, lips, hair, clothes and shoes
as they are, re-posed onto the game's rig (arms down) and scaled; clothes, hairstyles and faces added or changed
there; colours per person by the game. Credited in the game's credits (`src/editor/ui/Credits.tsx`) too.

| Model | Source | Licence |
|---|---|---|
| "Low Poly Male" by Loves_Art | sketchfab.com/3d-models/low-poly-male-7d601a034c1c45e68151bddf386e48b3 | CC BY 4.0 |
| "Low Poly Female" by Donte_Loves_Art | sketchfab.com/3d-models/low-poly-female-07eeb124d210402bbc061e543d0b97a1 | CC BY 4.0 |

## Street vehicles from Sketchfab (`public/data/v1/npc`, `public/data/v1/cars`)

Kobina's low-poly picks (28 Oct 2026, `tools/models/lowpoly`): each vehicle cut out of its pack, its textures turned
into flat colours, scaled to the real vehicle's length and packed for the traffic. Those under CC BY 4.0:

| Vehicles | Model | Source | Licence |
|---|---|---|---|
| Pickup; fire engine, rubbish truck, flatbed tow truck | "Generic passenger car pack" and "Generic civil service vehicles pack" by Comrade1280 | sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5, sketchfab.com/3d-models/generic-civil-service-vehicles-pack-8ff2a13f30914932a70c7950cfa58465 | CC BY 4.0 |
| Mercedes-Benz Sprinter ambulance, panel van, police van, minibus, police minibus | "Low Poly Vehicle Mini Pack 7" by Vladek | sketchfab.com/3d-models/low-poly-vehicle-mini-pack-7-c8fce59e51874a4182dc20a66cbc6c74 | CC BY 4.0 |
| Ural-4320 army truck | "Ural Truck Diorama Low Poly" by thcyrax | sketchfab.com/3d-models/ural-truck-diorama-low-poly-0f5af026e75248aaa7010990edbf677b | CC BY 4.0 |

The BMW 4 Series and the Aston Martin DB11 come from Vladek's "Low Poly Vehicle Mini Pack 6" (Sketchfab Standard
licence: no credit required). The sedans, SUVs and hatchbacks (the C63, GT86, M3 E46, Cayenne, G63, Urus, Escalade,
Range Rover Sport, Focus RS, Mini JCW, Golf GTI) were saved from Sketchfab's viewer and came with no licence; Kobina
chose to use them as they are (28 Oct 2026, a personal project).

The police vehicles and the motorbikes (7 Nov 2026, `tools/models/lowpoly/picks.json`, `tools/npc/police.py`): the police
saloon from "ARCADE Update - UVP 8.4" and the armoured car, the police motorbike, the standard motorbike, the scooter and
the delivery motorbike from "ARCADE Ultimate Pack (September 2021 update)", both saved from Sketchfab's viewer by Kobina
with no licence (used as the captured packs above are); the police pickup is Comrade1280's pickup (CC BY 4.0, above).
The Ghana Police Service crest on them is Kobina's picture of it (`tools/npc/police/crest.png`); the riders on the
motorbikes are the okada's own rider (`blender/npc/riders.py`).

Not used: FABDEM (CC BY-NC-SA, would need Kobina's approval). Google Maps imagery is used for looking only; nothing from
it is stored, traced or used as texture.

## Sounds from Freesound (`public/data/v1/sound`)

The engines, impacts, horns and the street's voices (src/sound/mixer.ts, wasm/accra-audio) are cut from these
recordings by `tools/sound/bank.py` (trimmed, looped, levelled, resampled to 32 kHz, packed into `bank.mp3`), from
Freesound's public previews (`tools/sound/fetch.mjs`, list in `tools/sound/sources.json`). The CC BY ones are credited
in the game's credits (`src/editor/ui/Credits.tsx`) too; the CC0 ones need no credit and are listed for the record.

| Freesound # | Recording | Page | Licence |
|---|---|---|---|
| 86232 | "Car_Door-open-close.aif" by nmscher | freesound.org/people/nmscher/sounds/86232/ | CC0 1.0 |
| 104183 | "punch.wav" by Ekokubza123 | freesound.org/people/Ekokubza123/sounds/104183/ | CC0 1.0 |
| 106113 | "bushhit.wav" by j1987 | freesound.org/people/j1987/sounds/106113/ | CC0 1.0 |
| 118513 | "Punch_02.wav" by thefsoundman | freesound.org/people/thefsoundman/sounds/118513/ | CC0 1.0 |
| 141240 | "Renault 19 underhood acceleration" by lovretta | freesound.org/people/lovretta/sounds/141240/ | CC0 1.0 |
| 144113 | "Man hit by car" by avakas | freesound.org/people/avakas/sounds/144113/ | CC BY 4.0 |
| 151624 | "Clank Car Crash Collision" by qubodup | freesound.org/people/qubodup/sounds/151624/ | CC0 1.0 |
| 178615 | "The Rustle of a Bush" by Montacue | freesound.org/people/Montacue/sounds/178615/ | CC0 1.0 |
| 182474 | "car horn.wav" by keweldog | freesound.org/people/keweldog/sounds/182474/ | CC0 1.0 |
| 208695 | "car door close.wav" by monotraum | freesound.org/people/monotraum/sounds/208695/ | CC0 1.0 |
| 234041 | "angry: what" by AmeAngelofSin | freesound.org/people/AmeAngelofSin/sounds/234041/ | CC BY 4.0 |
| 237375 | "Car Crash" by squareal | freesound.org/people/squareal/sounds/237375/ | CC0 1.0 |
| 244238 | "Glass Smash.wav" by chewiesmissus | freesound.org/people/chewiesmissus/sounds/244238/ | CC0 1.0 |
| 332056 | "Fast Collision" by qubodup | freesound.org/people/qubodup/sounds/332056/ | CC0 1.0 |
| 332383 | "idle_mitsubishi_canter_lorry_truck_in_traffic_jam.wav" by gladkiy | freesound.org/people/gladkiy/sounds/332383/ | CC0 1.0 |
| 336000 | "Metal Pole Hit" by Ev-Dawg | freesound.org/people/Ev-Dawg/sounds/336000/ | CC0 1.0 |
| 406490 | "hit - metallic - basketball hoop pipe 01.wav" by Anthousai | freesound.org/people/Anthousai/sounds/406490/ | CC0 1.0 |
| 417994 | "Body fall.wav" by DylanTheFish | freesound.org/people/DylanTheFish/sounds/417994/ | CC0 1.0 |
| 427972 | "male grunt.wav" by lipalearning | freesound.org/people/lipalearning/sounds/427972/ | CC0 1.0 |
| 434878 | "Car Honking" by MicktheMicGuy | freesound.org/people/MicktheMicGuy/sounds/434878/ | CC0 1.0 |
| 437946 | "G12-14-Feet Scuffle.wav" by craigsmith | freesound.org/people/craigsmith/sounds/437946/ | CC0 1.0 |
| 437983 | "G13-01-Car Starter.wav" by craigsmith | freesound.org/people/craigsmith/sounds/437983/ | CC0 1.0 |
| 440773 | "smashing glass.wav" by mgamabile | freesound.org/people/mgamabile/sounds/440773/ | CC0 1.0 |
| 453995 | "engine idle van diesel exhaust CBC microwave truck side4 nearby.flac" by kyles | freesound.org/people/kyles/sounds/453995/ | CC0 1.0 |
| 454420 | "bus coach ext pull up brake air release idle.wav" by kyles | freesound.org/people/kyles/sounds/454420/ | CC0 1.0 |
| 504626 | "BODY FALL - V HVY - DIRT" by leonelmail | freesound.org/people/leonelmail/sounds/504626/ | CC0 1.0 |
| 504865 | "air_brakes_loud_fade_out.wav" by rabbydaw | freesound.org/people/rabbydaw/sounds/504865/ | CC0 1.0 |
| 505176 | "Nigeria Soccer Yelling" by mkoop028 | freesound.org/people/mkoop028/sounds/505176/ | CC0 1.0 |
| 505177 | "Nigeria Soccer Yelling 2" by mkoop028 | freesound.org/people/mkoop028/sounds/505177/ | CC0 1.0 |
| 505180 | "Nigeria Street Yelling" by mkoop028 | freesound.org/people/mkoop028/sounds/505180/ | CC0 1.0 |
| 505183 | "Nigeria Soccer Yelling 3" by mkoop028 | freesound.org/people/mkoop028/sounds/505183/ | CC0 1.0 |
| 505519 | "Minibus SFX - start, idle drive, stop, engine off" by Aldergrove_Studios | freesound.org/people/Aldergrove_Studios/sounds/505519/ | CC BY 4.0 |
| 510227 | "Suzuki_Gixxer_150cc Engine_Close_Idle_Turn On_Off_acceleration.wav" by Singular_Estudio | freesound.org/people/Singular_Estudio/sounds/510227/ | CC0 1.0 |
| 527737 | "Angry frustrated and disappointed - Male - Various Sounds.wav" by khenshom | freesound.org/people/khenshom/sounds/527737/ | CC0 1.0 |
| 536777 | "Smash.ogg" by egomassive | freesound.org/people/egomassive/sounds/536777/ | CC0 1.0 |
| 537989 | "Argument.wav" by Ambientsoundapp | freesound.org/people/Ambientsoundapp/sounds/537989/ | CC0 1.0 |
| 562189 | "snd_box_smash.wav" by gristi | freesound.org/people/gristi/sounds/562189/ | CC0 1.0 |
| 574325 | "Jerry Honda 125 slow follow &amp; ride off.wav" by 3bagbrew | freesound.org/people/3bagbrew/sounds/574325/ | CC0 1.0 |
| 592388 | "Car Crash (with Glass)" by magnuswaker | freesound.org/people/magnuswaker/sounds/592388/ | CC0 1.0 |
| 622829 | "Cold start of old diesel car" by Mullumbimby | freesound.org/people/Mullumbimby/sounds/622829/ | CC0 1.0 |
| 874840 | "Hyundai Elantra Sport Idle Exhaust Loop Medium" by loganzsound | freesound.org/people/loganzsound/sounds/874840/ | CC0 1.0 |

## Software in the shipped game

| Package | Licence |
|---|---|
| three 0.186.1 | MIT |
| earcut 3.2.4 | ISC |
| three-pinata, commit 26c746f (Dan Greenheck; `src/destruct/vendor/three-pinata`, its slicer and triangulators) | MIT |
| Basis Universal transcoder (`public/basis/`, copied from three 0.186.1 `examples/jsm/libs/basis`) | Apache-2.0 |
| accra-gen (our Rust/wasm kernels) using wasm-bindgen 0.2.129 (MIT OR Apache-2.0) and the `earcut` crate 0.4 (MIT OR Apache-2.0) | n/a (project code) |

## Concrete library (`public/textures/conc_*.ktx2`, `public/textures/conc/*.jpg`, 10 Dec 2026)

Cut out of four Sketchfab models Kobina downloaded, by `pipeline/accra_pipeline/concrete.py` (crops of their colour,
normal, roughness and occlusion images, made tileable, recoloured to one mean, packed in arrays). Drawn on bridges on
High and Ultra (`Quality.concrete`).

| Layers | Source | Licence |
|---|---|---|
| fence, algae and mould, rust | "Concrete fence" by BlackMike, sketchfab.com/3d-models/concrete-fence-1ca049b5951542f094ef409f74534ae3 | CC BY 4.0 |
| formwork, cracks | "Game-Ready Extra Low Poly Tileable road tunnel V" by Amirchyk, sketchfab.com/3d-models/f1d0dddc260d4dd08287f5da33ea0b2e | CC BY 4.0 |
| precast, panel, runs and leaching, spalls with rebar | "[FIXED] New York, Highway Interstate 95" by 99.Miles, sketchfab.com/3d-models/f668f36f01d44a6cae4b6bfa2f9b3021 | Sketchfab Free Standard (use in derivative works allowed; the images may not be redistributed on their own) |
| barrier | "Road Traffic Control Equipment" by pizzaandgames, sketchfab.com/3d-models/8c0167f9985445d4ac36cae61abd04f6 | **to confirm**: Sketchfab shows no licence for it publicly; Kobina to say how it was obtained before this ships |
| moss | ambientCG Moss003 | CC0 1.0 |

## Tooling (not shipped)

Vite (MIT), TypeScript (Apache-2.0), Playwright (Apache-2.0), wrangler (MIT OR Apache-2.0, via npx), Rust toolchain,
binaryen (Apache-2.0). Pipeline: pyosmium (BSD-2-Clause), shapely (BSD-3-Clause), pyproj (MIT), numpy, scipy, rasterio
(BSD-3-Clause), GDAL (MIT), DuckDB (MIT), pystac-client (Apache-2.0), s2sphere (MIT), zstandard (BSD-3-Clause),
brotli (MIT), uv (MIT OR Apache-2.0), Pillow (MIT-CMU, ground and textures stages), basisu 2.50 encoder (Apache-2.0,
built from source).

## Reference only

- `reference/accra-3d.html`: the previous single-file viewer (data packing by the accra-flood-grid project).
- `reference/accra-buildings/`: the earlier Python pipeline.
- [spiderbench](https://github.com/xikhar/spiderbench) (view-only licence): approach studied; no code, shaders or assets used.
