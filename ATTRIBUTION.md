# Attribution and licences

The credits people see come from two lists: the map data's lines in the manifest's `attribution` (`pipeline/accra_pipeline/pack.py`), and
everything else from outside in `src/credits/models.json`. `node tools/credits.mjs` (part of
`npm run build`) writes them into `public/credits.html`, which the game shows in its pause menu's Credits panel (`src/game/screens/credits.screen.json`).
Clay's own Copyright window (Debug) has the engine's licence and libraries only (`src/credits/engine.json`). **A model, texture, clip or recording brought in from outside gets a row here and a row in that list, in the same
change; where the author or licence cannot be told, "unknown"** (Kobina, 25 Dec 2026).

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

## The air conditioners' outdoor units (`public/textures/acunits.bin`, `acunits_*.ktx2`, `acmid.bin`, `acmid_*.ktx2`, `acfar_albedo.ktx2`)

"Air Conditioner" by Rusty-exe (https://sketchfab.com/dustyrusty), CC BY 4.0
(http://creativecommons.org/licenses/by/4.0/), https://sketchfab.com/3d-models/air-conditioner-16e2f31ca42844c793f64a3ed61e8e60,
and "Industrial Air Conditioner" by HusarL (https://sketchfab.com/HusarL), CC BY 4.0
(http://creativecommons.org/licenses/by/4.0/), https://sketchfab.com/3d-models/industrial-air-conditioner-82797367c2b94fb1981e556577a3c898,
both from Kobina's copies (`air_conditioner.glb`, `industrial_air_conditioner.glb`). Changes: `tools/houses/acunits.py`
turns each to the game's axes and size and finds its fans (the game turns them); `tools/houses/actex.py` re-encodes the
textures to KTX2, with the maker's logo painted out of the split unit's front; `tools/houses/acmid.py` makes lighter
versions with Kobina's remesher (decimated, unwrapped, the textures baked onto them); `tools/houses/acfar.py` renders
pictures of each side for a 12-triangle box. The game ages all of them in its shader (`src/render/acUnits.ts`).

## The satellite dishes (`public/textures/dishes.bin`, `dishes_*.ktx2`, `dishmid.bin`, `dishmid_*.ktx2`, 15 Dec 2026)

"DSTV Dish" by davidtsoenyane (https://sketchfab.com/davidtsoenyane), Sketchfab Standard licence
(https://sketchfab.com/licenses), https://sketchfab.com/3d-models/dstv-dish-49a647ecb32446cb92102ac789a3fd69 (the white
dish); "DSTV DISH" by Majorwillsstudio (https://sketchfab.com/Majorwillsstudio), CC BY 4.0
(http://creativecommons.org/licenses/by/4.0/), https://sketchfab.com/3d-models/dstv-dish-f510d08edd4c41acae920b283d2e6e6e
(the blue dish); "Black Satellite Dish 3D Model" by CGAxis (cgaxis.com, its free models' licence; **to confirm** that
it allows use in a game) (the mesh dish); all from Kobina's copies. The mesh dish's paint: ambientCG PaintedMetal006,
CC0 1.0. Changes: `tools/aerials/dishes.py` turns each to the game's axes and size, splits the head from its bracket
(the game turns it), lengthens the white dish's bracket arm, decimates the blue one and the mesh dish, and adds a post
and far forms; `tools/aerials/dishtex.py` paints the makers' brand logos out and puts the city's own (Asstv, Kobina's
art, `public/brand/asstv*.png`) on, paints the mesh dish black over the scan, and re-encodes the textures to KTX2;
`tools/aerials/dishmid.py` makes lighter versions with Kobina's remesher. The game ages them in its shader
(`src/render/aerials.ts`).

## The waste bins (`public/textures/bins.bin`, `bins_*.ktx2`, `binmid_*.ktx2`, `binfar_albedo.ktx2`, 14-15 Dec 2026)

"Wheelie Bin - Game Asset" by BLENDERBROCPT, CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/),
https://sketchfab.com/3d-models/wheelie-bin-game-asset-390046444cab4de0b668fe702269b5c1, from Kobina's copy
(`wheelie_bin_game_asset.glb`): the city's one plastic bin (15 Dec 2026), painted per bin. The skip is
`Dumpster Container - Game ready scan.zip` from his copies, whose files state no licence: **to confirm with Kobina**, and
its source and licence to be added here. (Two more models were used on 14 Dec and are no longer shipped: "Trash Bin DRV"
by romullus, CC BY-SA 4.0, and `Prop_Trash_Bin.zip`.) Changes to both: `tools/houses/bins.py` turns each to the game's
axes and size; `tools/houses/bintex.py` paints the makers' logos out and marks the paintable part in the colour map's
alpha (the game paints each bin its own colour); the wheelie is reduced and both given a lighter level with Kobina's
remesher (`tools/houses/binremesh`, the textures baked onto them), and `tools/houses/binfar.py` renders pictures of each
side for a far box. The oil drum, the refuse, the litter, the flies and roaches, their pictures (invented brands) and the
flies' buzz are made in code (`tools/houses/binproc.py`, `refusetex.py`, `refuse.py`, `tools/sound/flies.py`, 17 Dec 2026).
The game ages all of them in its shader (`src/render/wasteBins.ts`) and prints on them (`public/textures/bins_print.bin`,
`tools/houses/binprint.py`) the Chale City logo (Kobina's, `public/brand/chale-city*.png`) and the ZoomRat wordmark.

## ZoomRat's wordmark (`public/brand/zoomrat*.svg`, `zoomrat*.png`, 15 Dec 2026)

The city's waste company's name set in Poppins Bold by the Indian Type Foundry (SIL Open Font License 1.1,
https://openfontlicense.org), its letters taken as outlines by `tools/brand/zoomrat.py`. The OFL lets a font's glyphs be
used in artwork made with it; the font itself is not shipped.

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
| ground, the beach's sand kinds: trodden, loose, damp, packed, wash (22 Dec 2026; only in `ground_normal_sand.ktx2`, built by `pipeline/accra_pipeline/sands.py`, off until switched on) | ambientCG Ground080; Poly Haven sand_03 (Charlotte Baglioni), damp_beach_sand_02, dense_sand, damp_beach_sand (Dimitrios Savva) | CC0 1.0 |
| stones_pitch, stones_riprap (10 Dec 2026; stone faces cut out of the scans, only in `roads_normal_stones.ktx2`) | Poly Haven rock_wall_13, rock_wall_12, grey_stone_path (Amal Kumar); ambientCG PavingStones055, Rocks023 | CC0 1.0 |

CC0 needs no credit; ambientCG and Poly Haven are credited anyway.

The beach bars and the thatch (Kobina, 22 Dec 2026): `public/textures/bar*`, laid by `pipeline/accra_pipeline/bartex.py`
from the scans `barscans.py` fetches, and `public/textures/thatch_*.ktx2`, laid by `pipeline/accra_pipeline/thatch.py`.
None of the scans is shipped as it is.

| Used | Source | Licence |
|---|---|---|
| planks, old and peeling boards, table tops, container sides (`worn_planks`, `raw_plank_wall`, `weathered_peeling_timber`, `container_side`, `wood_table_worn`) | Poly Haven (Dimitrios Savva; `wood_table_worn` with Rico Cilliers) | CC0 1.0 |
| bamboo walls, rusted painted metal (`bamboo_wall_02`, `bamboo_wall_03`, `rusty_painted_metal`) | Poly Haven (Amal Kumar) | CC0 1.0 |
| teak (`teak_veneer`), old planks (`old_planks_02`) | Poly Haven (Jenelle van Heerden; Rob Tuytel) | CC0 1.0 |
| canes, wicker, rope, net, terrazzo, marble, flaked paint (Bamboo001C, Wicker010A, Wicker007B, Rope001, Net002A, Terrazzo009, Terrazzo016, Marble016, Marble012, PaintedWood008B, PaintedWood009B) | ambientCG | CC0 1.0 |
| the thatch and the hotel's straw parasols: golden reed (`reed_roof_04`), old grey reed (`riet_01`) | Poly Haven (Rob Tuytel) | CC0 1.0 |
| the bars' signs, name boards, posters, chalk menus, murals, tiles, cloths, screens and the rice bags' print | drawn for this project by `barart.py`, `barpaint.py` and `bartv.py`; the city's own invented brands, no real one | ours |
| their lettering | Anton, Bebas Neue, Archivo Black, Alfa Slab One, Caveat Brush, Kalam, Bangers, Plus Jakarta Sans, Space Grotesk, Playfair Display, Noto Serif Display (SIL OFL 1.1); Permanent Marker (Apache 2.0), from github.com/google/fonts | rendered into the images; the fonts themselves are not shipped |

The props kit (the editor's Accra asset library, `src/render/kit`): `public/textures/props_*.ktx2`, built by
`pipeline/accra_pipeline/props_textures.py`.

| Layers | Source | Licence |
|---|---|---|
| steel_paint, steel_rusty, galvanised, sheet_painted, rust | ambientCG PaintedMetal004, PaintedMetal006, CorrugatedSteel005, CorrugatedSteel007A, Metal041B | CC0 1.0 |
| timber, wood_painted, plastic, fabric, rubber | ambientCG Planks023A, PaintedWood007A, Plastic010, Fabric030, Rubber004 | CC0 1.0 |
| concrete, steel, plywood | ambientCG Concrete034, Metal032, Wood089 | CC0 1.0 |
| signs0..10 (shop boards, billboards, church and school signs, canoe paintings) | this project; invented names, no real brand | ours |
| the signs' lettering | Anton, Bebas Neue, Archivo Black, Alfa Slab One, Caveat Brush, Kalam, Bangers (SIL OFL 1.1); Permanent Marker (Apache 2.0), from github.com/google/fonts | rendered into the images; the fonts themselves are not shipped |

Advert stands (`src/render/ads`, `public/ads`), built by `tools/ads/stands.py` and `tools/ads/pack.py`. The posters
and billboards are Chale City's own (invented brands, no real company); the maker's plate on the monopole's texture
is painted out.

The bus shelters' own posters (`public/textures/shelterads_*.ktx2`, laid out by `tools/ads/shelterposters.mjs`):
invented brands and events; the photographs in them were generated for this project (Seedream 4.5, through
ElevenLabs, 16 Dec 2026), with no real person, brand or place. The lettering is Plus Jakarta Sans, Space Grotesk,
Playfair Display and Noto Serif Display (SIL OFL 1.1, from github.com/google/fonts), rendered into the images; the
fonts themselves are not shipped.

| Model | Author | Licence | Used for |
|---|---|---|---|
| "Metal Billboard Advertising Single Sided [Free]", sketchfab.com/3d-models/metal-billboard-advertising-single-sided-free-33c164cf9e4346d1b48eb0c49cb2643f | Jotrain Models | CC BY 4.0 | the monopole: head, pole, beam |
| "Billboard (.psd layered texture maps included)", sketchfab.com/3d-models/billboard-psd-layered-texture-maps-included-20d1a51fbfa94373900e29de74a0f9ee | TampaJoey | CC BY 4.0 | the two-faced lattice board |
| "Street billboard", sketchfab.com/3d-models/street-billboard-2e0e7e7046044f70b6283547d7f243a9 | Huub Ritfeld | CC BY 4.0 | the median lightbox |
| Standing chalk signboard (Sketchfab) | Saandy | **unknown**: used with attribution (Kobina, 16 Dec 2026); no licence or link recorded | the A-frame |

## The sea (`src/render/gpuocean/vendor`, `public/water`)

gpuocean, Kobina's WebGPU ocean (`~/WebstormProjects/gpuocean`, commit `67f28af`): its renderer and shaders, and its
three photographic foam plates (`public/water/foam_*.jpg`). **The plates' author, source and licence are
unknown** (they came with gpuocean): to be filled in before the game is published.

The foam plates in `public/water/own`, which other projects' seas and their exported games use, are ours: drawn by `tools/water/foam_plates.py`, from no picture.

The way the wash's foam is laid in two sheets by turns (`src/render/gpuocean/froth.wgsl`, `ocean.wgsl`) is after `foamLayer` of the
"Strand" scene of [anywater](https://github.com/apekshik/anywater) (MIT; its own notices name Ultra Water by Humpalumps and a hash by
Dave Hoskins). None of its pictures or sounds are used.

| Model | Author | Licence | Used for |
|---|---|---|---|
| Jet ski ("Jet Ski", from Kobina's drive) | unknown | **unknown**: no licence came with it; to be cleared before the game is published | the jet skis: remeshed to 10,000 (the ridden one), 5,499, 2,399 and 362 triangles, the paint and hire number our own |
| ["Fishing Ship game-ready asset"](https://sketchfab.com/3d-models/fishing-ship-game-ready-asset-f791868a8b5f4996a49a3c8cd99336f6) (Sketchfab) | [Dominik Biały](https://sketchfab.com/crazyyuan) | CC BY 4.0 | the fishing boat: outside 6,199 and inside 3,499 triangles near by, 3,516 and 696 for all of her farther off; the maker's names and number taken out, ours put on, her wood the game's timber |
| ["Fishing Rod, Rigged and Animated"](https://sketchfab.com/3d-models/fishing-rod-rigged-and-animated-78991bf44cf54acb8660bef317d72c7a) (Sketchfab) | [Ergin ERYILDIR](https://sketchfab.com/ergin3d.com) | CC BY 4.0 | the fishing rod: remeshed to 1,340 and 437 triangles, its reel 2,596, 592 and 251; the rig and animation left out |
| Outboard motor ("Pamaha 5HP", from Kobina's drive) | unknown | **unknown**: no licence came with it; to be cleared before the game is published | the canoes' motor: remeshed to 899, 480 and 161 triangles, resized |

## Vegetation (`public/veg`, `src/render/vegetation.ts`)

spiderbench's trees are out of the game and the playground since 11 Dec 2026 (Kobina: "time to remove spiderbench
trees from playground and game"): its plant models (`models.bin`), its barks (`bark_col.webp`, `bark_nrm.webp`) and the
tools that read them back (`tools/veg/bake.mjs`, `palms.mjs`, `palmpatch.mjs`, `trunkpatch.mjs`) are deleted, and
every tree is Eden Tree's (the next section). **Still from spiderbench, not cleared for publishing**: the hedges' leaf
atlas (`leaves_col.png`, `leaves_nrm.png`, `src/render/hedgeLeaves.ts`, whose leaf shader follows its GLSL) and
`roofplants.webp` (no code reads it since; the file still ships). **What else of it is in the game** is in its own section, "spiderbench". The trees' shaders in `src/render/vegetation.ts` were rewritten round Eden Tree's models on 11 Dec
2026; what is left of the old ones (the wind's sway and bend, the far crown's ellipsoid) followed spiderbench's GLSL
and is to be checked before publishing. spiderbench (`github.com/xikhar/spiderbench`, commit `4361e15`) is
"Copyright (c) 2026 Shikhar. All rights reserved" under a source-available, view-only licence that allows running it
locally for personal evaluation and forbids redistributing any part of it or using it "in any product, service, game
or other distributed work" without the copyright holder's prior written permission. Until Kobina has that permission
in writing (or is the rights holder), those files stay out of any published build.

The coconut palm and the royal palm are generated by our own code (`wasm/accra-trees` palm.rs: their shapes, the
crown's foot, the fronds' strips, the roots). Since 12 Dec 2026 they wear pictures taken from three downloaded models
(Kobina: "use the textures, bole and fronds from the models and apply them to the old coconut and royal palm models"),
by `tools/veg/kits/palmkit.py` into the kits `tools/veg/kits/coconut` and `tools/veg/kits/royal`, and from there into
`public/veg/eden_twigs_*.webp` (atlas blocks 25 to 28), `eden_bark_*.webp` (layers 8 and 9) and the impostors:

| Shipped in the game | Source | Licence |
|---|---|---|
| the coconut's frond (and the same dried for its dead fronds), its crown's leaf bases, its leaf stalk, the ripe nut's skin and its ringed bark | "Coconut Palm" by evolveduk, sketchfab.com/3d-models/coconut-palm-26e787f2ff2e4c0fb004c3b0210805a3 (its textures) | CC BY 4.0 |
| the coconut's green nuts' skin | "kelapa ijo (green coconut)" by RWA, sketchfab.com/3d-models/kelapa-ijo-green-coconut-30eeeda617d84e939af46ecac2c63175 (a crop of its texture, darkened) | CC BY 4.0 |
| the royal palm's fronds (one of its fronds' leaflets laid flat, in four ranks), its crownshaft, its leaf stalk and its bark | "Realistic HD Royal palm (19/25)" by PlantCatalog, sketchfab.com/3d-models/realistic-hd-royal-palm-1925-32fe72a053974a718298290e4cb2f1a6 (its geometry and textures) | CC BY 4.0 |
| the royal palm's yellowing and dead fronds | "Realistic HD Royal palm (11/25)" by PlantCatalog, sketchfab.com/3d-models/realistic-hd-royal-palm-1125-68551045900d44e7a38590d142380fb8 | CC BY 4.0 |
| the coconut's second bark, on about half the trees | "Coconut Palm Pack" (a zip of Kobina's), author unknown | **unknown**: no licence file (used at Kobina's word, 12 Dec 2026) |

These are credited in the game's credits (`src/credits/models.json`). The models themselves are not in git
(`models/`, and Kobina's other project for the coconut ones). The painted stems the palms wore on 11 Dec 2026 and the
two Sketchfab stem textures before them (`palm_bark_*.webp`, `royal_*.png`) are gone. Placement (`public/data/v1/veg`) is derived from OpenStreetMap, ESA WorldCover and Sentinel-2, credited
above; the grass shader in `src/render/terrain.ts` is original work.

## Our trees (`wasm/accra-trees`, `public/veg/eden.bin`, `eden_twigs_*.webp`, `eden_bark_*.webp`, `timp_*.webp`, the plant playground `tools/veg/plants*`, 11 Dec 2026)

The tree generator in `wasm/accra-trees` is original work in Rust. `src/ez.rs` ("Eden Tree") ports the options, the
random number generator and the method of [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT;
its licence is kept as `tools/veg/plants/presets/LICENSE-ez-tree`, beside the EZ-Tree presets copied there). Every tree
in the game is Eden Tree's since 11 Dec 2026 (Kobina: "all eden trees as well as the ones from ez tree"), baked by
`tools/veg/treebake.mjs` into `public/veg/eden.bin`: Accra's kinds, the coloured-leaf trees and EZ-Tree's presets (ash,
aspen, oak, pine, three bushes), each at its sizes; the palms are our own (above). Their twig atlas
(`eden_twigs_col/nrm.webp`) is cut from the playground's twig cards (`tools/veg/gametwigs.py`), their barks
(`eden_bark_*.webp`) are the scans below, and their far impostors (`timp_*.webp`, `tools/veg/impbake.mjs`) are
pictures of them drawn by the game, so all of these ship in the game:

| Shipped in the game | Source | Licence |
|---|---|---|
| barks: neem, Indian almond, ceiba, flamboyant, mango and others | Poly Haven tree_bark_03, bark_brown_02, japanese_sycamore, bark_platanus, jolcham_oak_bark_01 | CC0 1.0 |
| barks: rain tree, EZ-Tree's presets | EZ-Tree's Bark001, Bark002, Bark003 (ambientCG scans) | CC0 1.0 |
| leaves: neem (leaflets from), almond, flamboyant and rain tree, ceiba | Poly Haven pachira_aquatica_01, island_tree_02, jacaranda_tree, pachira_aquatica_01 (their leaf sheets and branch scans) | CC0 1.0 |
| leaves: ash, aspen, oak, pine, the bushes | EZ-Tree's own leaf textures | MIT / CC0 1.0 |
| leaves: mango | "Mango Tree" by stealth86, sketchfab.com/3d-models/mango-tree-4b186052228d43d8b3fbb63213677de8: its leaf image (credited in the game's credits) | CC BY 4.0 |
| leaves: the coloured-leaf trees (red, pink, white, orange, purple, yellow, red maple, copper, bougainvillea, green and yellow), the orange tree; flower heads on the flowering twigs | Kobina's gathered pictures, listed in the table below with their sources | **not cleared** (below): in the game since 11 Dec 2026 with every Eden tree, on Kobina's word |

The plant playground reads texture scans and models from Kobina's drive (`/Volumes/Arx 1T/trees`), not shipped:

| Used | Source | Licence |
|---|---|---|
| bark and leaf scans (`textures/polyhaven/*`) | Poly Haven (polyhaven.com) | CC0 1.0 |
| barks and leaves (`textures/ez-tree/*`) | EZ-Tree's own textures (ambientCG scans and EZ-Tree's leaves) | CC0 1.0 / MIT |
| the mango twig card (`textures/twigs/mango_*.png`, by `tools/veg/twigs.py`) | "Mango Tree" by stealth86 on Sketchfab (`mango_tree.glb`): its leaf image, keyed and composed into a twig | CC BY 4.0 |
| coloured twig cards `red_compound`, `orange_branch`, `bougainvillea` (`textures/twigs/*`, by `tools/veg/twigs.py` FILES, 11 Dec 2026) | pictures Kobina gathered from the web into `/Volumes/Arx 1T/colored-leaves`, copied into `tools/veg/leaves` (git-ignored) on 11 Dec 2026 (`3922 copy.png`, `e0886d48-….jpg`, `f06ef540-….jpg`); where each came from is not recorded | **not cleared**: unknown source and licence. `bougainvillea`'s bracts ship in the game since 11 Dec 2026 (Kobina's go-ahead): cut from it as the flower heads on the rain tree's flowering twig (`tools/veg/gametwigs.py` flowering, `public/veg/twigs_col.webp`), coloured by the shader; the other two are playground only. Also playground only (the coloured-leaf trees, `accra_colour_*`): `red_maple`, cut from the Pngtree `—Pngtree—vibrant red maple branch_20957811.png` (no watermark found; Pngtree's licence not bought or recorded), and `yellow_leaves`, `orange_branch` turned yellow by `tools/veg/twigs.py` RECOLOUR. Also playground only: `white_variegated` (the white tree's leaves), from Vecteezy's "Close-up view of a branch with variegated leaves displaying striking patterns of white and green" (vecteezy.com, author not recorded), and `yellow_variegated` (the yellow tree's leaves), from Dreamstime image 467549372, "Branch showcasing variegated leaves featuring mix green yellow colors" (dreamstime.com, author not recorded): the sites' watermarked previews, the marks taken off by Kobina (11 Dec 2026), kept as `tools/veg/leaves/*_mark-removed-by-kobina.*`; credit as above, licence not cleared. Left out: the Freepik/Magnific yellow autumn branch (watermarked), the purple `d612120c….webp` (a painting) and the red rowan `tree-yellow-orange-red-fall-leaves-…_1219609-1022.avif` (named a watercolour illustration, 626 px) |
| flowering twig cards `hibiscus`, `apple_blossom`, `orchid_yellow`, `blue_blossom`, `red_leaves` (`textures/twigs/*`, `tools/veg/twigs.py` FILES, 11 Dec 2026) | Kobina's flower shots at the root of `/Volumes/Arx 1T`, read from their copies in `tools/veg/leaves` (git-ignored) since 11 Dec 2026: Freepik-numbered `branch-red-hibiscus-…_720013-31051.avif`, `red-leaves-branch-…_660230-76203.avif`, `premium-quality-image-branch-yellow-orchid-…_1235831-337482.jpg`; Pngtree `pngtree-white-flowers-a-branch-of-apple-branch-…_10092132.png`; an Adobe Stock preview `360_F_2237071831_….jpg` | **not cleared**: stock sites' pictures, licence not bought or recorded. Their flower heads ship in the game since 11 Dec 2026 on the flowering twigs (hibiscus: flamboyant; blue blossom: neem, mango; apple blossom: Indian almond; orchid: ceiba), coloured by the shader; `red_leaves` is playground only, and so are `pink_leaves`, `purple_leaves` and `white_leaves`, which are `red_leaves` recoloured (`tools/veg/twigs.py` RECOLOUR) for the coloured-leaf trees. Left out: the Vecteezy orange blossom (watermarked), the jacaranda and the pomegranate (stock watermarks), the Pngtree flamboyant flower (painted) |
| orange twig cards `orange_leaves`, `orange_fruit`, `orange_fruit_hidden` (`textures/twigs/*`, `tools/veg/twigs.py` FILES, 11 Dec 2026) | pictures Kobina pasted in the session, kept as `/Volumes/Arx 1T/colored-leaves/orange_*.png`, now `tools/veg/leaves/orange_*.png` (git-ignored); source not given | **not cleared** until Kobina names the source. `orange_leaves` ships in the game since 11 Dec 2026 as the orange tree's twigs (Eden preset `accra_orange_*`); the fruit cards are playground only (the game draws its own fruit) |
| flower and leaf sheets gathered 11 Dec 2026, not used yet: Poly Haven `flower_gazania`, `flower_ursinia`, `flower_empodium`, `flower_stinkkruid`, `didelta_spinosa`, `celandine_01`, `leipoldtia_schultzei`, `periwinkle_plant`, `shrub_sorrel_01` (`textures/polyhaven/*`); ambientCG `LeafSet027`, `028`, `021`, `008`, `007` (`textures/ambientcg/*`) | Poly Haven (polyhaven.com); ambientCG (ambientcg.com) | CC0 1.0 |

The mango twig ships in the game since 11 Dec 2026, with this credit in `src/editor/ui/Credits.tsx`.

The flowering generic trees that wore spiderbench's barks (11 Dec 2026) are gone with the rest of its trees; Eden
Tree's coloured-leaf trees stand in a flowering tone instead (`src/veg/eden.gen.ts` VEG_TREE_POOLS). Where the table
above says "playground only" of a coloured-leaf tree's twig, that held until 11 Dec 2026, night: every Eden tree is in
the game since.

## Street people from Sketchfab (`public/data/v1/npc`)

**Since Adam's people walk the streets (Dec 2026), these are the drivers, the main character's skin weights and the
fallback when Adam's packs cannot be used.** Four people variants (Quality.peopleOwn) are made by `tools/npc/people/lowpoly.py` out of two models
Kobina downloaded (copies in `public/data/v1/npc/src`): their bodies, heads, eyes, brows, lips, hair, clothes and shoes
as they are, re-posed onto the game's rig (arms down) and scaled; clothes, hairstyles and faces added or changed
there; colours per person by the game. Credited in the game's credits (`src/credits/models.json`) too.

| Model | Source | Licence |
|---|---|---|
| "Low Poly Male" by Loves_Art | sketchfab.com/3d-models/low-poly-male-7d601a034c1c45e68151bddf386e48b3 | CC BY 4.0 |
| "Low Poly Female" by Donte_Loves_Art | sketchfab.com/3d-models/low-poly-female-07eeb124d210402bbc061e543d0b97a1 | CC BY 4.0 |

## The main character (`public/data/v1/npc/hero*.bin`, `hero.json`)

Made by `tools/npc/hero` from models Kobina added to `models/clothing` and `models/Men package` (Oct and Nov 2026). None came
with a readme or a licence, and none is on a page we know: **unknown** for now, at his word (25 Dec 2026: "if you can't tell source
just say unknown for now as placeholder").

| Part | Source | Author | Licence |
|---|---|---|---|
| body, skin, eyes, brows, lashes, teeth | "Men package" | unknown | **unknown** |
| trousers | "cargo pants" | unknown | **unknown** |
| shirts | "Men Color Block Fashion Tee", "Men Tie-Dye T-Shirt", "Men V-Neck Chest Printed Long Sleeve Tee" | unknown | **unknown** |
| shoes | "Airmax - Nike Low Poly - Pack of 10" | unknown | **unknown**; a brand's shoe: de-brand before release |
| hat | "Bucket Hat" | unknown | **unknown** |

## Motion capture (`public/data/v1/npc`)

All of it is in one store of shared parts (`clips.bin` the street's, `clips.game.bin` the player's, `clips.kit.bin` the crouching, jumping and climbing; `tools/npc/clips.py`, 25 Dec 2026).

| Source | Licence | What it gives |
|---|---|---|
| codepawl/parkour-mocap-glb (huggingface.co/datasets/codepawl/parkour-mocap-glb; from hhtools_parkour_mocap) | Apache-2.0 | vaults, the climb up, flips |
| The 100STYLE Dataset - Ian Mason (ianxmason.github.io/100style, zenodo.org/record/8127870) | CC BY 4.0; changed: retargeted to our rig, cut, the trunk's bend altered | old people's shuffle and stand, walking with a stick |
| CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu). "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | free to use, the data itself not resold | crouched walks, the elderly man's walk, jumps, the dive and roll |
| Microsoft Rocketbox (github.com/microsoft/Microsoft-Rocketbox) | MIT | squatting; at the beach bars, sitting, drinking and dancing (22 Dec 2026, `tools/npc/mocap/bake.mjs --set=bar`) |
| Mixamo, Adobe (mixamo.com; the project's own downloads) | Mixamo's terms: free inside a game, **the files themselves may not be passed on** (kept out of git and of `public/` as downloaded) | the street's walks, runs, starts, stops, turns, starting back and cowering, sitting on chairs and on the ground, calls and typing on a phone (`clips.bin`); getting up, jumps, ladders, walls, getting in and out of cars, road rage, swimming, holding the side of a boat, climbing out of the water and aboard, paddling, driving a boat, fishing, fists, kicks, guards, dodges, being hit, the bat's and the baton's strokes, the handgun and the rifle (`clips.game.bin`); the ragdoll page's clips (`engine/clips.bin`). Which file is which clip: `docs/worklog/moves-share-session.md` |
| spiderbench | see its section | standing, talking, phoning, waving; the walk with a load |

## In the player's hands (`public/textures/held.*`)

| Thing | Model | Source | Licence |
|---|---|---|---|
| The handgun, the rifle and its magazine, the bat, the baton (25 Dec 2026, `tools/models/heldpack.mjs`; scaled to metres, made lighter with Kobina's remesher, the baton without its side handle) | "Weapons Pack Lowpoly Pro" by 00amza | sketchfab.com/3d-models/weapons-pack-lowpoly-pro-094a428a5dc54bb1a7a06eabae6b7f87 | CC BY 4.0 |

The phone is our own (`src/game/held.ts`).

## Street vehicles from Sketchfab (`public/data/v1/npc`, `public/data/v1/cars`)

Kobina's low-poly picks (28 Oct 2026, `tools/models/lowpoly`): each vehicle cut out of its pack, its textures turned
into flat colours, scaled to the real vehicle's length and packed for the traffic. Those under CC BY 4.0:

| Vehicles | Model | Source | Licence |
|---|---|---|---|
| Pickup; fire engine, rubbish truck, flatbed tow truck | "Generic passenger car pack" and "Generic civil service vehicles pack" by Comrade1280 | sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5, sketchfab.com/3d-models/generic-civil-service-vehicles-pack-8ff2a13f30914932a70c7950cfa58465 | CC BY 4.0 |
| Mercedes-Benz Sprinter ambulance, panel van, police van, minibus, police minibus | "Low Poly Vehicle Mini Pack 7" by Vladek | sketchfab.com/3d-models/low-poly-vehicle-mini-pack-7-c8fce59e51874a4182dc20a66cbc6c74 | CC BY 4.0 |
| Ural-4320 army truck | "Ural Truck Diorama Low Poly" by thcyrax | sketchfab.com/3d-models/ural-truck-diorama-low-poly-0f5af026e75248aaa7010990edbf677b | CC BY 4.0 |
| The beaches' quad bikes (22 Dec 2026, `tools/npc/quad.py`; recoloured, scaled to 2.08 m, wheels and bars split off, three levels made with Kobina's remesher) | "Quad Bike 3d" by Tech developers | sketchfab.com/3d-models/quad-bike-3d-aa9d465112c8419a832f204e0d97fa52 | CC BY 4.0 |
| The Mercedes-Benz G-Class | "Mercedes Benz G-class W263" by Lexyc16 | sketchfab.com/3d-models/mercedes-benz-g-class-w263-1a2a52b16cad4e618af347461817895c | CC BY 4.0 |
| The Tesla Cybertruck | "Tesla Cybertruck" by Lexyc16 | sketchfab.com/3d-models/tesla-cybertruck-f12e67159f75486bb21213e573520612 | CC BY 4.0 |
| The city bike and the BMX (`tools/npc/bikes.py`) | "Low Poly Bicycles" by EdwinRC | sketchfab.com/3d-models/low-poly-bicycles-c256e970e2874ad0ac04dcef730863af | CC BY 4.0 |
| The road bike (`tools/npc/bikes.py`) | "Low Poly Cyclist - Remastered (Incl. Rig)", author unknown | unknown (Kobina's download, 31 Oct 2026) | **unknown** |
| The motorbike riders' full-face helmet (`blender/npc/helmet.py`) | `helmet.obj`, author unknown | unknown | **unknown** |

The BMW 4 Series and the Aston Martin DB11 come from Vladek's "Low Poly Vehicle Mini Pack 6"
(sketchfab.com/3d-models/low-poly-vehicle-mini-pack-6-3f343b730f964c9e8fc74a56001b99dc, Sketchfab Standard
licence: no credit required). The sedans, SUVs and hatchbacks (the C63, GT86, M3 E46, Cayenne, G63, Urus, Escalade,
Range Rover Sport, Focus RS, Mini JCW, Golf GTI: "LOW POLY 22 SEDAN PACK", "LOW POLY 9 SUV PACK", "LOW POLY HATCHBACK PACK",
authors **unknown**) were saved from Sketchfab's viewer and came with no licence; Kobina
chose to use them as they are (28 Oct 2026, a personal project).

The police vehicles and the motorbikes (7 Nov 2026, `tools/models/lowpoly/picks.json`, `tools/npc/police.py`): the police
saloon from "ARCADE Update - UVP 8.4" and the armoured car, the police motorbike, the standard motorbike, the scooter and
the delivery motorbike from "ARCADE Ultimate Pack (September 2021 update)", both saved from Sketchfab's viewer by Kobina
with no licence (used as the captured packs above are); the police pickup is Comrade1280's pickup (CC BY 4.0, above).
The Ghana Police Service crest on them is Kobina's picture of it (`tools/npc/police/crest.png`); the riders on the
motorbikes are the okada's own rider (`blender/npc/riders.py`).

Six cars nothing draws still lie in `public/data/v1/cars` and would ship: `toyota-yaris` ("Toyota Yaris" by preladoldong, CC BY 4.0,
sketchfab.com/3d-models/toyota-yaris-e7cc6122d47a42f0b39771bd38da9f9e), `hyundai-ix35-tucson` ("Hyundai ix35 (Tucson)" by Savelliy 07,
CC BY 4.0, sketchfab.com/3d-models/hyundai-ix35-tucson-e239ad27c5854f4189fe467ffb1ec303), and from 3D Warehouse (its General Model License, to be
checked) `mercedes-sprinter-dhl`, `2022-honda-civic`, `honda-cr-v-touring-hybrid`, `honda-crv-2013`. **To take out before publishing.**

Not used: FABDEM (CC BY-NC-SA, would need Kobina's approval). Google Maps imagery is used for looking only; nothing from
it is stored, traced or used as texture.

## Sounds from Freesound (`public/data/v1/sound`)

The engines, impacts, horns, the street's voices, the fishing reel, its line, the splashes and the train (src/sound/mixer.ts, wasm/accra-audio) are cut from these
recordings by `tools/sound/bank.py` (trimmed, looped, levelled, resampled to 32 kHz, packed into `bank.mp3`), from
Freesound's public previews (`tools/sound/fetch.mjs`, list in `tools/sound/sources.json`). The CC BY ones are credited
in the game's credits (`src/credits/models.json`) too; the CC0 ones need no credit and are listed for the record.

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
| 250516 | "train arriving at the station" by launemax | freesound.org/people/launemax/sounds/250516/ | CC0 1.0 |
| 316689 | "Train Diesel Double Horn from Class 142 with Reverb" by AMBIOSIS | freesound.org/people/AMBIOSIS/sounds/316689/ | CC BY 4.0 |
| 332056 | "Fast Collision" by qubodup | freesound.org/people/qubodup/sounds/332056/ | CC0 1.0 |
| 332383 | "idle_mitsubishi_canter_lorry_truck_in_traffic_jam.wav" by gladkiy | freesound.org/people/gladkiy/sounds/332383/ | CC0 1.0 |
| 336000 | "Metal Pole Hit" by Ev-Dawg | freesound.org/people/Ev-Dawg/sounds/336000/ | CC0 1.0 |
| 337668 | "String tightens and whips.wav" by romeoplank | freesound.org/people/romeoplank/sounds/337668/ | CC0 1.0 |
| 346572 | "Train Door Beep, B.wav" by InspectorJ | freesound.org/people/InspectorJ/sounds/346572/ | CC BY 4.0 |
| 371313 | "Fishing Rod Swish Swoosh.wav" by Mrthenoronha | freesound.org/people/Mrthenoronha/sounds/371313/ | CC0 1.0 |
| 376198 | "Splashes1v.wav" by AlanCat | freesound.org/people/AlanCat/sounds/376198/ | CC0 1.0 |
| 406490 | "hit - metallic - basketball hoop pipe 01.wav" by Anthousai | freesound.org/people/Anthousai/sounds/406490/ | CC0 1.0 |
| 417994 | "Body fall.wav" by DylanTheFish | freesound.org/people/DylanTheFish/sounds/417994/ | CC0 1.0 |
| 427972 | "male grunt.wav" by lipalearning | freesound.org/people/lipalearning/sounds/427972/ | CC0 1.0 |
| 434878 | "Car Honking" by MicktheMicGuy | freesound.org/people/MicktheMicGuy/sounds/434878/ | CC0 1.0 |
| 437946 | "G12-14-Feet Scuffle.wav" by craigsmith | freesound.org/people/craigsmith/sounds/437946/ | CC0 1.0 |
| 437983 | "G13-01-Car Starter.wav" by craigsmith | freesound.org/people/craigsmith/sounds/437983/ | CC0 1.0 |
| 438770 | "G48-02-Interior of Moving Train.wav" by craigsmith | freesound.org/people/craigsmith/sounds/438770/ | CC0 1.0 |
| 440773 | "smashing glass.wav" by mgamabile | freesound.org/people/mgamabile/sounds/440773/ | CC0 1.0 |
| 447910 | "Plop!" by Breviceps | freesound.org/people/Breviceps/sounds/447910/ | CC0 1.0 |
| 450830 | "fish slap ground or snow writhing wet.wav" by kyles | freesound.org/people/kyles/sounds/450830/ | CC0 1.0 |
| 453995 | "engine idle van diesel exhaust CBC microwave truck side4 nearby.flac" by kyles | freesound.org/people/kyles/sounds/453995/ | CC0 1.0 |
| 454420 | "bus coach ext pull up brake air release idle.wav" by kyles | freesound.org/people/kyles/sounds/454420/ | CC0 1.0 |
| 464701 | "reeling.wav" by BranndyBottle | freesound.org/people/BranndyBottle/sounds/464701/ | CC0 1.0 |
| 468861 | "6_Caña_de_pescar.wav" by ChristianAnd | freesound.org/people/ChristianAnd/sounds/468861/ | CC0 1.0 |
| 504626 | "BODY FALL - V HVY - DIRT" by leonelmail | freesound.org/people/leonelmail/sounds/504626/ | CC0 1.0 |
| 504865 | "air_brakes_loud_fade_out.wav" by rabbydaw | freesound.org/people/rabbydaw/sounds/504865/ | CC0 1.0 |
| 505176 | "Nigeria Soccer Yelling" by mkoop028 | freesound.org/people/mkoop028/sounds/505176/ | CC0 1.0 |
| 505177 | "Nigeria Soccer Yelling 2" by mkoop028 | freesound.org/people/mkoop028/sounds/505177/ | CC0 1.0 |
| 505180 | "Nigeria Street Yelling" by mkoop028 | freesound.org/people/mkoop028/sounds/505180/ | CC0 1.0 |
| 505183 | "Nigeria Soccer Yelling 3" by mkoop028 | freesound.org/people/mkoop028/sounds/505183/ | CC0 1.0 |
| 505519 | "Minibus SFX - start, idle drive, stop, engine off" by Aldergrove_Studios | freesound.org/people/Aldergrove_Studios/sounds/505519/ | CC BY 4.0 |
| 507087 | "Einarrson Medium Pull_2.wav" by paulprit | freesound.org/people/paulprit/sounds/507087/ | CC0 1.0 |
| 507092 | "Fish Jumping Splash 1.wav" by paulprit | freesound.org/people/paulprit/sounds/507092/ | CC0 1.0 |
| 507093 | "Fish Splashing Release 2.wav" by paulprit | freesound.org/people/paulprit/sounds/507093/ | CC0 1.0 |
| 507095 | "Fly Fishing Reel Running_4.wav" by paulprit | freesound.org/people/paulprit/sounds/507095/ | CC0 1.0 |
| 510227 | "Suzuki_Gixxer_150cc Engine_Close_Idle_Turn On_Off_acceleration.wav" by Singular_Estudio | freesound.org/people/Singular_Estudio/sounds/510227/ | CC0 1.0 |
| 510932 | "Paris Metro doors closing" by wlabarron | freesound.org/people/wlabarron/sounds/510932/ | CC0 1.0 |
| 519006 | "Dunking in Water" by Sheyvan | freesound.org/people/Sheyvan/sounds/519006/ | CC0 1.0 |
| 524524 | "Water Splash in Lake 05.wav" by vero.marengere | freesound.org/people/vero.marengere/sounds/524524/ | CC0 1.0 |
| 527737 | "Angry frustrated and disappointed - Male - Various Sounds.wav" by khenshom | freesound.org/people/khenshom/sounds/527737/ | CC0 1.0 |
| 536777 | "Smash.ogg" by egomassive | freesound.org/people/egomassive/sounds/536777/ | CC0 1.0 |
| 537084 | "Guitar string snap or breaks - various sounds" by khenshom | freesound.org/people/khenshom/sounds/537084/ | CC0 1.0 |
| 537989 | "Argument.wav" by Ambientsoundapp | freesound.org/people/Ambientsoundapp/sounds/537989/ | CC0 1.0 |
| 545823 | "Water Splosh" by benj500 | freesound.org/people/benj500/sounds/545823/ | CC0 1.0 |
| 562189 | "snd_box_smash.wav" by gristi | freesound.org/people/gristi/sounds/562189/ | CC0 1.0 |
| 574325 | "Jerry Honda 125 slow follow &amp; ride off.wav" by 3bagbrew | freesound.org/people/3bagbrew/sounds/574325/ | CC0 1.0 |
| 592388 | "Car Crash (with Glass)" by magnuswaker | freesound.org/people/magnuswaker/sounds/592388/ | CC0 1.0 |
| 622829 | "Cold start of old diesel car" by Mullumbimby | freesound.org/people/Mullumbimby/sounds/622829/ | CC0 1.0 |
| 720609 | "The sound of train wheels _1" by Rok_e | freesound.org/people/Rok_e/sounds/720609/ | CC BY 4.0 |
| 792932 | "Slow Single Water Drop Splash" by qubodup | freesound.org/people/qubodup/sounds/792932/ | CC0 1.0 |
| 874840 | "Hyundai Elantra Sport Idle Exhaust Loop Medium" by loganzsound | freesound.org/people/loganzsound/sounds/874840/ | CC0 1.0 |

## Adam's people (`public/data/v1/npc/human`, `garments`, `fabrics`, `shoes`, `jewellery`, `uniforms`)

Adam's own list, merged here when its folders became Clay's (Phase 12, 7 Dec 2026). Every packed file names its
sources in `public/data/v1/npc/human/human.json`; `node tools/py.mjs tools/human/licences.py` fails when a file or a
source has no line here. Downloads, their URLs and SHA-256 are in `tools/human/sources.json`. The Wardrobe's importer
adds a garment's line under Garments (`tools/human/wardrobe/library_files.mjs`).

## Body base mesh and morph targets (`public/data/v1/npc/human/`)

The universal body topology and its macro and regional morph targets are converted by `tools/human/import_makehuman.py`
from MakeHuman's system assets: the hm08 base mesh with its helper geometry removed (helpers kept in tooling only),
targets re-quantised into Adam's sparse format, the "race" macro targets averaged into the neutral and never
shipped on their own. No MakeHuman or MPFB code is used.

| Source id | Source | Licence and credit |
|---|---|---|
| `makehuman-repo` | MakeHuman's official repository, github.com/makehumancommunity/makehuman: only `makehuman/data/3dobjs/base.obj`, `makehuman/data/targets/**/*.target` and `makehuman/data/rigs/*`, at the commit in `tools/human/sources.json` (20 Nov 2026) | CC0 1.0 (relicensed 2020, "regardless of how you obtained them"). Credit (not required): MakeHuman Community |

## The face's parts (`face.json`, `face-parts.bin`, `face-parts.htgt`, `face-*.jpg|png`)

The eyes (high-poly), the base teeth, the tongue and the four eyelash sets, with their textures downscaled, from
MakeHuman's system assets pack, fitted to the body by `tools/human/face.py` the way MakeHuman fits its proxies. Their
skin weights are MakeHuman's own (`makehuman-repo`, `rigs/default_weights.mhw`).

| Source id | Source | Licence and credit |
|---|---|---|
| `makehuman-system-assets` | MakeHuman's system assets pack, files2.makehumancommunity.org/asset_packs/makehuman_system_assets (`makehuman_system_assets_cc0.zip`, downloaded 20 Nov 2026; checksums in `tools/human/sources.json`): `eyes/high-poly`, `eyes/materials/brown_eye.png`, `teeth/teeth_base`, `tongue/tongue01`, `eyelashes/eyelashes01`–`04` | CC0 1.0 (released 2020; © Data Collection AB, Joel Palmius, Jonas Hauquier before the release). Credit (not required): MakeHuman Community |

## Identity prior: GNM's head components (`targets/gnm.htgt`, `rig-joints.htgt`, `face-parts.htgt`)

The face's identity space until the face reference library exists (Phase 4b): the first 113 of GNM's 170 head identity
components, carried onto hm08 by `tools/human/carry_gnm.py` (ADR-0009). Also used by `tools/human/compare_heads.py`,
which chose the head topology (ADR-0006). The pack carries GNM's licence and a notice of the changes in
`LICENSE-GNM.txt`, written by `tools/human/import_makehuman.py` beside the bundle.

| Source id | Source | Licence and credit |
|---|---|---|
| `gnm-head-v3` | GNM Head v3, Google (`gnm_head.npz`, huggingface.co/google/gnm-v3, github.com/google/GNM, downloaded 20 Nov 2026) | Apache License 2.0, © Google LLC. The shipped derivative carries the licence text and a notice of changes (`LICENSE-GNM.txt`); the game's credits name it at integration |

## Expressions (`expressions.htgt`, `expressions.json`, `LICENSE-ICT.txt`)

The ARKit 52 expression shapes, wrapped once from ICT-FaceKit Light's face onto hm08's head by
`tools/human/expressions.py` (ADR-0010): ICT's shape moves carried through a fitted correspondence and filled along
hm08's surface; no ICT mesh, texture or code is shipped. ICT's licence ships beside them (`LICENSE-ICT.txt`). tongueOut, the look angles and "breathe" are authored here;
"nostrilFlare" is from MakeHuman's expression units (`makehuman-repo`, CC0).

| Source id | Source | Licence and credit |
|---|---|---|
| `ict-facekit-light` | ICT-FaceKit Light, USC Institute for Creative Technologies, github.com/ICT-VGL/ICT-FaceKit (`FaceXModel`: the generic neutral mesh and its blendshapes, at the commit in `tools/human/sources.json`, downloaded 20 Nov 2026) | MIT License, Copyright (c) 2020 USC Institute for Creative Technologies. The licence asks that its notice go with copies or substantial portions; the game's credits carry it at integration. Credit: ICT-FaceKit Light, USC Institute for Creative Technologies, MIT License |

## The lips' line detail (Todor Nikolov's Free Lips Alpha Pack)

The lips' vertical furrows and the vermilion border's transition, baked from the pack's lips05 alphas (the main
upper and lower alphas, left, middle and right, and the three transition alphas) into the face's skin maps in hm08's
UV layout by a tool in `tools/human/`. The pack itself (`lips_lite.zip`, its alphas, base model, photos and guides) is
not shipped. Credit in the game's credits at integration.

| Source id | Source | Licence and credit |
|---|---|---|
| `lips-lite-todor-nikolov` | Free Lips Alpha Pack ("lips_lite"), Todor Nikolov, toshicg.gumroad.com (post: artstation.com/artwork/3owgVD), the free version of gum.co/zbrush_lips_alphas; `lips_lite.zip`, checksum in `tools/human/sources.json`, obtained free from the author by Kobina (21 Nov 2026) | No licence terms stated in the pack; used with Kobina's approval. Credit: Todor Nikolov (todornikolov.com, @toshicg), Free Lips Alpha Pack |

## Wrinkle maps (`wrinkles-a.png`, `wrinkles-b.png`, `wrinkles.json`)

Adam's own: drawn by `tools/human/wrinkles.py` from hm08's landmarks on its rest head, in its UV layout. The
only source of the wrinkles is the base mesh and its UVs (`makehuman-repo` above, CC0 1.0). No scan, photograph or
third-party map.

The atlas's fourth tile is the muscle definition's relief, carried from a sculpted man onto hm08 by
`tools/human/definition.py` (ADR-0044). The sculpt itself is not shipped. The veins in it are drawn. Credit in the
game's credits at integration.

| Source id | Source | Licence and credit |
|---|---|---|
| `muscular-man-aaronjolson` | Practice Muscular Man Anatomy Study, AaronJOlson, sketchfab.com/3d-models/practice-muscular-man-anatomy-study-90a65453592b40b6b3e90f0685e5ba7d; the GLB, checksum in `tools/human/sources.json`, downloaded by Kobina (2 Dec 2026) | CC BY 4.0 (stated inside the GLB). Credit: "Practice Muscular Man Anatomy Study" by AaronJOlson (sketchfab.com/aaolson817), CC BY 4.0; changed: its relief alone, carried onto another body |

## First-party (`Adam`, `clay-hair`)

| Source id | Source | Licence and credit |
|---|---|---|
| `Adam` | This project's own procedural output, made by its tools from no third-party data (the skin's zones, face mask, detail tiles and subsurface table: `tools/human/skin.py`) | First-party (Kobina) |
| `clay-hair` | Kobina's hair project as Clay vendors it (`src/hair/vendor`): its reference cranium and its mesh code, read from the linked Clay checkout, never copied into it (the hair's head, `hair/*`: `tools/human/hair_head.mjs`, with hm08 from `makehuman-repo`) | First-party (Kobina) |

## Derived files: the body contract, the street's levels, the crowd's variants

`contract.*` (`tools/human/contract.mjs`), `levels.*` (`tools/human/levels.py`), `archetypes.json` and `identity.bin`
(`tools/human/archetypes.mjs`) are computed from the files above: the base mesh, its rig and targets (`makehuman-repo`),
the face's parts (`makehuman-system-assets`) and GNM's head components through the face presets (`gnm-head-v3`). No other
data goes into them.

## Fabrics (`public/data/v1/npc/fabrics/`)

Bespoke's fabric library (P3.3, `tools/human/bespoke/fabric.mjs`): each a Poly Haven texture from
`docs/adam/wardrobe/sources/fabrics.json` (a source Kobina approved on 21 Nov 2026), its colour and normal maps
resized to 512 px and its roughness to 256, drawn at the tile's real size. `fabric_pattern_05.colour` keeps the
photograph's colours; the rest are greyed to a mean of 0.8 for the garment's tint.

| Fabric | Source | Authors | Licence |
|---|---|---|---|
| `bi_stretch` | polyhaven.com/a/bi_stretch | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `book_pattern` | polyhaven.com/a/book_pattern | Rob Tuytel | CC0 1.0 |
| `cotton_jersey` | polyhaven.com/a/cotton_jersey | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `crepe_georgette` | polyhaven.com/a/crepe_georgette | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `crepe_satin` | polyhaven.com/a/crepe_satin | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `denim_fabric_03` | polyhaven.com/a/denim_fabric_03 | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `denim_fabric_04` | polyhaven.com/a/denim_fabric_04 | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `denim_fabric_05` | polyhaven.com/a/denim_fabric_05 | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `fabric_pattern_05.colour` | polyhaven.com/a/fabric_pattern_05 | Rob Tuytel | CC0 1.0 |
| `jersey_melange` | polyhaven.com/a/jersey_melange | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `jogging_melange` | polyhaven.com/a/jogging_melange | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `poly_wool_herringbone` | polyhaven.com/a/poly_wool_herringbone | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `rough_linen` | polyhaven.com/a/rough_linen | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `scuba_suede` | polyhaven.com/a/scuba_suede | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `stretch_poplin` | polyhaven.com/a/stretch_poplin | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `terlenka` | polyhaven.com/a/terlenka | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `velour_velvet` | polyhaven.com/a/velour_velvet | Rico Cilliers (processing), colormass (photography) | CC0 1.0 |
| `hivis_tricot`, `reflective_tape` | made here (`tools/human/bespoke/made.mjs`, 11 Dec 2026) | Adam (generated) | ours, free |

The railway hi-vis vests (`garments/bespoke/adult/railway-hivis-vest*`) are Bespoke recipes. Their colours, roughness
and tape layout were measured on Kobina's model "High visibilty vest 1" by Issa
(https://sketchfab.com/3d-models/high-visibilty-vest-1-5a75d007bcb64ad29a326669d67a30dc, CC BY 4.0). None of its
mesh or textures is shipped. Credited all the same.

The lettering on the Ghana Railway uniform's back (`public/data/v1/npc/uniforms/ghana-railway/back.png`, made by
`tools/human/wardrobe/uniforms/lettering.py`) is set in Archivo Black (SIL OFL 1.1, from github.com/google/fonts). It is
rendered into the image; the font itself is not shipped.

### Binary Cloth (not free, not CC0)

Added at Kobina's own risk on 27 Nov 2026 ("Add them anyway"). Each is a paid Fab.com listing by Binary Cloth with no
licence stated, saved from Fab's 3D viewer to Kobina's drive (`clothing/Fabric`), not bought and downloaded.
`tools/human/bespoke/binarycloth.mjs` cuts each into a tile at its real size, and `fabric.mjs` makes the library
entries. Every one is marked `cc0: false` with its `licence` in `fabrics.json` and the library's `index.json`, so a
list that keeps to free fabrics can leave them out. They are not packed into any garment, and should not be until
their licence is settled. `BCWPLA2775` is also a Sanrio character print (Hello Kitty).

| Fabric | Name | Source | Author | Licence |
|---|---|---|---|---|
| `BCKFLE00662`, `BCKFLE00662.colour` | Striped fleece | Fab.com: FLEECE Seamless Fabric Texture_BCKFLE00662 | Binary Cloth | None stated: not free, not CC0 |
| `BCKFLE03059` | Fleece, smooth | Fab.com: FLEECE Seamless Fabric Texture_BCKFLE03059 | Binary Cloth | None stated: not free, not CC0 |
| `BCKFLE03065`, `BCKFLE03065.colour` | Fleece, shadow stripe | Fab.com: FLEECE Seamless Fabric Texture_BCKFLE03065 | Binary Cloth | None stated: not free, not CC0 |
| `BCKINT03526`, `BCKINT03526.colour` | Interlock, pinstripe | Fab.com: INTERLOCK Seamless Fabric Texture_BCKINT03526 | Binary Cloth | None stated: not free, not CC0 |
| `BCKJAC00856`, `BCKJAC00856.colour` | Jacquard, wave stripe | Fab.com: JACQUARD Seamless Fabric Texture_BCKJAC00856 | Binary Cloth | None stated: not free, not CC0 |
| `BCKJAC03245`, `BCKJAC03245.colour` | Jacquard, raised | Fab.com: JACQUARD Seamless Fabric Texture_BCKJAC03245 | Binary Cloth | None stated: not free, not CC0 |
| `BCKJER00451`, `BCKJER00451.colour` | Jersey, striped | Fab.com: JERSEY Seamless Fabric Texture_BCKJER00451 | Binary Cloth | None stated: not free, not CC0 |
| `BCKJER00854`, `BCKJER00854.colour` | Jersey, banded | Fab.com: JERSEY Seamless Fabric Texture_BCKJER00854 | Binary Cloth | None stated: not free, not CC0 |
| `BCKJER02861`, `BCKJER02861.colour` | Floral jersey | Fab.com: JERSEY Seamless Fabric Texture_BCKJER02861 | Binary Cloth | None stated: not free, not CC0 |
| `BCKRIB00428` | Rib, heathered | Fab.com: RIB Seamless Fabric Texture_BCKRIB00428 | Binary Cloth | None stated: not free, not CC0 |
| `BCWPLA03794`, `BCWPLA03794.colour` | Floral print | Fab.com: PLAIN Seamless Fabric Texture_BCWPLA03794 | Binary Cloth | None stated: not free, not CC0 |
| `BCWPLA03795`, `BCWPLA03795.colour` | Bouquet print | Fab.com: PLAIN Seamless Fabric Texture_BCWPLA03795 | Binary Cloth | None stated: not free, not CC0 |
| `BCWPLA2775`, `BCWPLA2775.colour` | Hello Kitty print | Fab.com: PLAIN Seamless Fabric Texture_BCWPLA2775 | Binary Cloth | None stated: not free, not CC0 |
| `BCWPLA2781`, `BCWPLA2781.colour` | Leopard print | Fab.com: PLAIN Seamless Fabric Texture_BCWPLA2781 | Binary Cloth | None stated: not free, not CC0 |
| `BCWPOP02812`, `BCWPOP02812.colour` | Leaf print poplin | Fab.com: POPLIN Seamless Fabric Texture_BCWPOP02812 | Binary Cloth | None stated: not free, not CC0 |

## Placed shoes (`public/data/v1/npc/shoes/`)

The shoe models on Kobina's drive (`clothing/Shoes`), imported unchanged by `tools/human/wardrobe/shoes/import.mjs` (turned, scaled to metres and placed on the feet: their shapes and textures as made). The OBJ rips were bought (catalogue.md); the GLBs are CC-BY-4.0, credited here. Brand shoes lose their branding before release.

| Shoe | Source | Author | Licence |
|---|---|---|---|
| `shoes/airmax` (Air-sole trainers, 10 looks) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `shoes/high-heels` (High heels) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/mary-janes` (Mary Janes) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/cebo` (Czech Cebo shoes) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/pandan-crocs` (Pandan clogs) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `shoes/leather-shoes` (Leather shoes) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/slides` (Slide sandals) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/spiky-sandals` (Spiky sandals) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/striped-shoe` (Striped shoes) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/canvas-high-tops` (Canvas high-tops) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `shoes/flip-flops` (Flip-flops) | Kobina's drive | the seller | as bought (Kobina's drive) |
| `shoes/clogs` (Clogs) | [Sketchfab (Kobina's drive)](https://sketchfab.com/3d-models/croc-2ff0466113604708b9da162583cfc9ac) | Faceroblox | CC-BY-4.0 |
| `shoes/suede-sneaker` (Suede sneaker (scan)) | ["Puma Shoe Purple 3D Scan", Sketchfab (Kobina's drive)](https://sketchfab.com/3d-models/puma-shoe-purple-3d-scan-a6d4580e699c4fa1a5967dff3cd4609f) | grafi | CC-BY-4.0; de-brand before release |
| `shoes/sneakers` (Sneakers) | ["Sneaker Shoe", Sketchfab (Kobina's drive)](https://sketchfab.com/3d-models/sneaker-shoe-f36574e864da4b5cb5b285ff4c63fde5) | Nelesh_surve | CC-BY-4.0 |
| `shoes/skate-shoes` (Skate shoes) | ["VANS", Sketchfab (Kobina's drive)](https://sketchfab.com/3d-models/vans-313d09bb6e114e2191ef31a7966c5a24) | PlatonDebik | CC-BY-4.0; de-brand before release |
| `shoes/police-combat-boots` (Combat boots (police)) | [Sketchfab, via the Ghana police uniform (Blender)](https://sketchfab.com/3d-models/militarytactical-boots-913105af2174494382d501991a2c2c7a) | Neslihan Çakmak (@neslihancakmak) | CC-BY-4.0 |
| `shoes/police-derby-shoes` (Derby shoes (police)) | [Sketchfab, via the Ghana police uniform (Blender)](https://sketchfab.com/3d-models/leather-shoes-da863f86820e44d0b6813a4a6344ad7c) | nguyenthiutminh0402 (@nguyenthiutminh0402) | CC-BY-4.0 |

## Jewellery (`public/data/v1/npc/jewellery/`)

The jewellery on Kobina's drive (`clothing/Accesories`), cut out of its packs by `tools/human/wardrobe/jewellery/import.mjs` (each piece's triangles out of the pack's models, turned and scaled into its place on the body, the heaviest made lighter: their shapes and the packs' maps as made). The models were bought (catalogue.md).

| Pieces | Source | Author | Licence |
|---|---|---|---|
| `jewellery/slim-band`, `jewellery/rope-band`, `jewellery/wave-band`, `jewellery/round-signet`, `jewellery/beaded-band`, `jewellery/lattice-band`, `jewellery/open-wave` | Delicate rings for woman - classic pack (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/court-band`, `jewellery/fine-band`, `jewellery/flat-band`, `jewellery/bubble-band`, `jewellery/ridged-band` | Pack of rings - Jewellery - by smakologg (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/crown-cocktail`, `jewellery/square-cocktail`, `jewellery/round-cocktail`, `jewellery/emerald-cut` | Rings Pack (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/cushion-solitaire`, `jewellery/pave-band`, `jewellery/tennis-bracelet`, `jewellery/cushion-studs` | Cushion Diamond Jewelry Pack (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/disc-drops`, `jewellery/butterfly-hoops`, `jewellery/butterfly-drops`, `jewellery/wave-drops`, `jewellery/hoops` | Earrings Pack - Low Poly Fashion Accessories (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/bead-ring`, `jewellery/horseshoe`, `jewellery/barbell`, `jewellery/j-curve`, `jewellery/gem-stud` | Piercings (Kobina's drive) | the seller | as bought (Kobina's drive) |
| `jewellery/cable-chain`, `jewellery/paperclip-chain`, `jewellery/curb-chain`, `jewellery/rope-chain`, `jewellery/snake-chain`, `jewellery/herringbone`, `jewellery/box-chain`, `jewellery/twist-chain`, `jewellery/long-link-chain`, `jewellery/flat-link-chain`, `jewellery/fine-curb`, `jewellery/cuban-link` | Rappers Chains Jewelry Cuban Link - low poly pack (Kobina's drive) | the seller | as bought (Kobina's drive) |

## Garments (`public/data/v1/npc/garments/`)

Each garment packed by the Wardrobe's importer (`tools/human/wardrobe/import.mjs`), its licence as given at import
(PROMPT I8: the importer refuses a garment without one).

| Garment | Source | Author | Licence |
|---|---|---|---|
| `fixture/adult/vest` (Vest (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/tee` (Tee (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/three-quarter` (Three-quarter (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/shirt` (Shirt (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/shorts` (Shorts (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/trousers` (Trousers (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/cap` (Cap (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/glasses` (Glasses (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/shoes` (Shoes (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/jumper` (Jumper (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/adult/jacket` (Jacket (adult)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/vest` (Vest (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/tee` (Tee (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/three-quarter` (Three-quarter (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/shirt` (Shirt (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/shorts` (Shorts (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/trousers` (Trousers (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/cap` (Cap (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/glasses` (Glasses (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/shoes` (Shoes (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/jumper` (Jumper (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/infant/jacket` (Jacket (infant)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/vest` (Vest (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/tee` (Tee (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/three-quarter` (Three-quarter (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/shirt` (Shirt (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/shorts` (Shorts (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/trousers` (Trousers (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/cap` (Cap (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/glasses` (Glasses (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/shoes` (Shoes (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/jumper` (Jumper (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/child/jacket` (Jacket (child)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/vest` (Vest (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/tee` (Tee (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/three-quarter` (Three-quarter (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/shirt` (Shirt (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/shorts` (Shorts (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/trousers` (Trousers (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/cap` (Cap (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/glasses` (Glasses (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/shoes` (Shoes (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/jumper` (Jumper (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `fixture/teen/jacket` (Jacket (teen)) | procedural (tools/human/wardrobe/test_garments.mjs) | Adam | CC0-1.0 |
| `artist/bucket-hat` (Bucket Hat) | Clay models/ | the seller (catalogue.md) | as bought (Clay's models/, catalogue.md) |
| `artist/hats-pack-4-model-4` (Hats Pack 4: model_4) | Clay models/ | the seller (catalogue.md) | as bought (Clay's models/, catalogue.md) |
| `artist/airmax-model-0` (Airmax: model_0) | Clay models/ | the seller (catalogue.md) | as bought (Clay's models/, catalogue.md) |
| `artist/high-heel-shoes` (High Heel Shoes) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/mh-fishing-hat` (MH fishing hat) | MakeHuman community assets | mindfront | CC-BY-4.0 |
| `artist/mh-sagerfrog-glasses` (MH Sagerfrog glasses) | MakeHuman community assets | spamrakuen | CC0-1.0 |
| `artist/mh-oxford` (MH oxford) | MakeHuman community assets | mindfront | CC-BY-4.0 |
| `artist/mh-sneakers` (MH sneakers) | MakeHuman community assets | culturalibre | CC-BY-4.0 |
| `artist/cap-5` (Cap 5) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/sunglasses-pack-0` (sunglasses pack: 0) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `bespoke/child/unisex-tee-crew` (Tee, crew neck (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-tee-crew` (Tee, crew neck (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-tee-crew` (Tee, crew neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-tee-v` (Tee, V neck (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-tee-v` (Tee, V neck (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-tee-v` (Tee, V neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-trousers-loose` (Trousers, loose (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-trousers-loose` (Trousers, loose (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-trousers-loose` (Trousers, loose (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-trousers-tight` (Trousers, tight (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-trousers-tight` (Trousers, tight (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-trousers-tight` (Trousers, tight (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-shorts` (Shorts (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-shorts` (Shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-shorts` (Shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-vest` (Vest (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-vest` (Vest (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-vest` (Vest (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shorts-threequarter` (Three-quarter shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-beach-shirt` (Beach shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shorts-baggy` (Baggy shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-trousers-tight` (Trousers, tight (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-beach-shirt` (Beach shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-long` (Shirt, long sleeve (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shirt-long` (Shirt, long sleeve (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-short` (Shirt, short sleeve (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shirt-short` (Shirt, short sleeve (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shorts-baggy` (Baggy shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shorts-beach` (Beach shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shorts-beach` (Beach shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shorts-chino` (Chino shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shorts-chino` (Chino shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shorts-jersey` (Jersey shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shorts-jersey` (Jersey shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shorts-threequarter` (Three-quarter shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-tank` (Tank top (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tank` (Tank top (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-tee-crew` (Tee, crew neck (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tee-crew` (Tee, crew neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-tee-v` (Tee, V neck (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tee-v` (Tee, V neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-trousers-loose` (Trousers, loose (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-trousers-loose` (Trousers, loose (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-trousers-tight` (Trousers, tight (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-brief` (Briefs (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-bra` (Bra (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-bikini-top` (Bikini top (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-bikini-bottom` (Bikini bottom (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-tee` (T-shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tee` (T-shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-blouse-long` (Long-sleeved blouse (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-blouse-long` (Long-sleeved blouse (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-blouse` (Blouse (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-blouse` (Blouse (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-trousers-tight` (Skinny trousers (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-trousers-tight` (Skinny trousers (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-trousers-loose` (Wide-leg trousers (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-trousers-loose` (Wide-leg trousers (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-tank` (Tank top (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank` (Tank top (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank-thin` (Strappy top (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-blouse-crop` (Cropped blouse (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-shorts-booty` (Booty shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-blouse-oneshoulder` (One-shoulder blouse (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank-one` (One-shoulder tank (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-maxi-slit` (Maxi skirt with a side slit (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-bodycon` (Fitted dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-bodycon` (Fitted dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-knee` (Knee-length dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-maxi` (Maxi dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-mini` (Mini dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-maxi-slit` (Maxi skirt with a side slit (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-knee` (Knee-length dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-midi` (Midi skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-maxi` (Maxi dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-straight` (Straight skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-aline` (A-line skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-midi` (Midi skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-straight` (Straight skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-aline` (A-line skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-mini` (Mini skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/infant/toddler-onesie-short` (Bodysuit, short sleeve (infant)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-maxi` (Maxi skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/infant/toddler-onesie-long` (Bodysuit, long sleeve (infant)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/infant/toddler-romper-short` (Romper, short sleeve (infant)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/infant/toddler-sleepsuit` (Sleepsuit (infant)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-oneshoulder` (One-shoulder dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-maxi` (Maxi skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-polo` (Polo shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-polo` (Polo shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-polo` (Polo shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-polo` (Polo shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-polo` (Polo shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-jeans` (Jeans (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-jeans` (Jeans (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-jeans` (Jeans (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-jeans` (Jeans (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-jeans` (Jeans (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-jeans` (Jeans (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-jeans` (Jeans (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-hoodie` (Hoodie (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-hoodie` (Hoodie (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-hoodie` (Hoodie (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-hoodie` (Hoodie (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-hoodie` (Hoodie (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-hoodie` (Hoodie (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-jacket-zip` (Zip jacket (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-jacket-zip` (Zip jacket (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-jacket-zip` (Zip jacket (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-jacket-zip` (Zip jacket (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-sheath` (Sheath dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-polo` (Polo shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-hoodie` (Hoodie (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-jacket-zip` (Zip jacket (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-jacket-zip` (Zip jacket (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-jacket-zip` (Zip jacket (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-corduroy` (Corduroy midi skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-midi` (Midi dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-corduroy` (Corduroy midi skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-sheath` (Sheath dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-denim` (Denim skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-denim` (Denim skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-midi` (Midi dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-flared` (Flared skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-flared` (Flared skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-sun` (Sundress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-sun` (Sundress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-polo` (Polo shirt (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-sweatshirt` (Sweatshirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-sweatshirt` (Sweatshirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-sweatshirt` (Sweatshirt (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-sweatshirt` (Sweatshirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-sweatshirt` (Sweatshirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-sweatshirt` (Sweatshirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-sweatshirt` (Sweatshirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-trousers-cargo` (Cargo trousers (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-trousers-cord` (Corduroy trousers (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-jacket-fleece` (Fleece jacket (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-joggers` (Joggers (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-shorts-denim` (Denim shorts (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-jacket-fleece` (Fleece jacket (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-joggers` (Joggers (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-trousers-cargo` (Cargo trousers (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-trousers-cord` (Corduroy trousers (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-jacket-fleece` (Fleece jacket (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-joggers` (Joggers (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-shorts-denim` (Denim shorts (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-polo-long` (Long-sleeved polo (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shirt-denim` (Denim shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shirt-linen` (Linen shirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-tee-long` (Long-sleeved tee (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-blouse-satin` (Satin blouse (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-sweatshirt-crop` (Cropped sweatshirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/child/unisex-tee-long` (Long-sleeved tee (child)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-polo-long` (Long-sleeved polo (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-denim` (Denim shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-linen` (Linen shirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/unisex-tee-long` (Long-sleeved tee (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-blouse-satin` (Satin blouse (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-sweatshirt-crop` (Cropped sweatshirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-highwaist` (High-waisted A-line skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-velvet` (Velvet midi skirt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-empire` (Empire-waist sundress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-highwaist` (High-waisted A-line skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-skirt-velvet` (Velvet midi skirt (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-empire` (Empire-waist sundress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-dropwaist` (Drop-waist dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-dropwaist` (Drop-waist dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-cinched` (Cinched satin midi dress (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-cinched` (Cinched satin midi dress (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-bodycon-white` (Bodycon mini skirt, white (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tee-yoke-teal` (Tee, teal yoke (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-sweatshirt-jacquard` (Sweatshirt, teal jacquard (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Jacquard knit, geometric (sketchfab:sf_jacquard_teal): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/men-sweatshirt-jacquard` (Sweatshirt, teal jacquard (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Jacquard knit, geometric (sketchfab:sf_jacquard_teal): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/men-sweatshirt-mint` (Sweatshirt, mint (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-sweatshirt-mint` (Sweatshirt, mint (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-retro` (Retro shirt, watercolour stripe (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Watercolour stripe (sketchfab:sf_watercolour_stripe): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/men-shirt-retro` (Retro shirt, watercolour stripe (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Watercolour stripe (sketchfab:sf_watercolour_stripe): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/men-tee-yoke-orange` (Tee, orange yoke (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tee-yoke-orange` (Tee, orange yoke (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-tank-sporty-aqua` (Sporty tank, aqua panels (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-tank-brush` (Tank top, brushstroke print (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Brushstroke print (sketchfab:sf_brush_print): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/women-dress-bodycon-full` (Bodycon dress, full length (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-dress-bodycon-hip` (Bodycon dress, hip length (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-dress-bodycon-knee` (Bodycon dress, knee length (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-jacket-bomber` (Bomber jacket (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-jacket-bomber` (Bomber jacket (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-polo-diagonal` (Polo shirt, diagonal blocks (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-polo-diagonal` (Polo shirt, diagonal blocks (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-tank-sporty` (Sporty tank, mesh (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-tank-sporty` (Sporty tank, mesh (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-bodycon-leather` (Bodycon mini skirt, leather (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Leather, smooth (sketchfab:sf_leather_red): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/women-dress-bodycon-full` (Bodycon dress, full length (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-sweatshirt-bands-green` (Sweatshirt, green and mint bands (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-sweatshirt-bands-green` (Sweatshirt, green and mint bands (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-shirt-check` (Shirt, check dobby (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Check dobby (sketchfab:sf_check_dobby): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/women-dress-bodycon-knee` (Bodycon dress, knee length (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-shirt-check` (Shirt, check dobby (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Check dobby (sketchfab:sf_check_dobby): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/men-sweatshirt-bands-red` (Sweatshirt, red, white and navy (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/women-tank-sporty-pink` (Sporty tank, pink panels (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/men-sweatshirt-bands-red` (Sweatshirt, red, white and navy (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/teen/men-tee-tiedye` (Tee, tie-dye (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Tie-dye (sketchfab:sf_tie_dye): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/men-beach-shirt-ginkgo` (Beach shirt, ginkgo print (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Ginkgo leaf print (sketchfab:sf_ginkgo_print): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/men-tee-tiedye` (Tee, tie-dye (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Tie-dye (sketchfab:sf_tie_dye): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/men-beach-shirt-ginkgo` (Beach shirt, ginkgo print (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Ginkgo leaf print (sketchfab:sf_ginkgo_print): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/women-tank-yoga` (Yoga tank, thin straps (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-skirt-polka` (Mini skirt, polka dot (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Polka dot (sketchfab:sf_polka_dot): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/teen/men-tee-yoke-teal` (Tee, teal yoke (teen)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank-brush` (Tank top, brushstroke print (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 (its shape); its fabric NOT free: Brushstroke print (sketchfab:sf_brush_print): None stated: a Sketchfab model's textures (not Kobina's), saved from Sketchfab's viewer to Kobina's drive (clothing/Apparel). Not free, not CC0. Added, and the replicas made from them packed, at Kobina's own risk (27 Nov 2026). |
| `bespoke/adult/women-tank-sporty-aqua` (Sporty tank, aqua panels (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank-sporty-pink` (Sporty tank, pink panels (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/women-tank-yoga` (Yoga tank, thin straps (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-field` (Police trousers, field (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-office` (Police trousers, office (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd` (Police shirt, GD (field) (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-office-out` (Police shirt, GD (office), worn out (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-buttoned` (Police shirt, buttoned (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-concealed` (Police shirt, concealed (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-office` (Police shirt, GD (office) (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-buttoned-out` (Police shirt, buttoned, worn out (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-concealed-out` (Police shirt, concealed, worn out (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-out` (Police shirt, GD (field), worn out (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-field-plain` (Police trousers, field, no belt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-office-plain` (Police trousers, office, no belt (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `uniform/ghana-police/beret` (Police beret) | Ghana police uniform (Blender, made for Adam) | Adam | CC0-1.0 |
| `artist/mh-sagerfrog-glasses-02` (MH Sagerfrog glasses 02) | MakeHuman community assets | spamrakuen | CC0-1.0 |
| `artist/mh-sagerfrog-glasses-04` (MH Sagerfrog glasses 04) | MakeHuman community assets | spamrakuen | CC0-1.0 |
| `artist/mh-tbm-frames` (MH TBM frames) | MakeHuman community assets | spamrakuen | CC0-1.0 |
| `artist/mh-round-leopard-glasses` (MH round leopard glasses) | MakeHuman community assets | MargaretToigo | CC0-1.0 |
| `artist/mh-opticals` (MH opticals) | MakeHuman community assets | kwnet_at | CC0-1.0 |
| `artist/mh-library-glasses` (MH library glasses) | MakeHuman community assets | frankyaye | CC0-1.0 |
| `artist/mh-3d-glasses` (MH 3D glasses) | MakeHuman community assets | EWS | CC0-1.0 |
| `artist/mh-ladies-sunglasses` (MH ladies sunglasses) | MakeHuman community assets | Elvaerwyn | CC-BY-4.0 |
| `artist/mh-covid-goggles` (MH covid goggles) | MakeHuman community assets | Elvaerwyn | CC-BY-4.0 |
| `artist/mh-sport-sunglasses` (MH sport sunglasses) | MakeHuman community assets | punkduck | CC-BY-4.0 |
| `artist/mh-modern-glasses` (MH modern glasses) | MakeHuman community assets | punkduck | CC-BY-4.0 |
| `artist/sunglasses-pack-black` (sunglasses pack: black) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/sunglasses-pack-blue` (sunglasses pack: blue) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/mh-sagerfrog-glasses-03` (MH Sagerfrog glasses 03) | MakeHuman community assets | spamrakuen | CC0-1.0 |
| `artist/sunglasses-pack-green-round` (sunglasses pack: green round) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/sunglasses-pack-pink-round` (sunglasses pack: pink round) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `artist/sunglasses-pack-gold-aviator` (sunglasses pack: gold aviator) | Kobina's drive | the seller | as bought (Kobina's drive); de-brand before release |
| `bespoke/adult/unisex-undershirt-crew` (Undershirt, round neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/unisex-undershirt-v` (Undershirt, V neck (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-office-out-women` (Police shirt, GD (office), worn out, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-office-women` (Police shirt, GD (office), women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-out-women` (Police shirt, GD (field), worn out, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-concealed-women` (Police shirt, concealed, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-office-plain-women` (Police trousers, office, no belt, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-concealed-out-women` (Police shirt, concealed, worn out, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-buttoned-out-women` (Police shirt, buttoned, worn out, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-field-women` (Police trousers, field, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-office-women` (Police trousers, office, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-buttoned-women` (Police shirt, buttoned, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-shirt-gd-women` (Police shirt, GD (field), women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/police-trousers-field-plain-women` (Police trousers, field, no belt, women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/railway-hivis-vest` (Hi-vis vest (railway) (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |
| `bespoke/adult/railway-hivis-vest-women` (Hi-vis vest (railway), women's (adult)) | Bespoke (src/human/wardrobe/bespoke) | Adam | CC0-1.0 |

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

## Markets and selling points (`public/textures/trade.bin`, `trade_*.ktx2`, `shops_*.ktx2`, 19 Dec 2026)

Stands, goods, kiosks and the shops' insides: shapes remeshed and pictures cut, cleaned of brands and baked again by
`tools/trade`. What is not listed is our own.

| Used for | Source | Licence |
|---|---|---|
| the umbrella (every stand's, and on its own) | "New York Hot Dog Cart" by Outlier Spa, sketchfab.com/3d-models/new-york-hot-dog-cart-d363905ab6db442789acf06e031e2b21 | CC BY 4.0 |
| the juice dispenser | "Espresso Machine + Juice Dispenser (Low Poly)" by Renend Studio, sketchfab.com/3d-models/c10abc296e324c64821ccb497c807aac | CC BY 4.0 |
| the bank's cash machines | "ATM cabinet - Free 3D Model" by Horrd, sketchfab.com/3d-models/88fc0ef89ba94e888e2a76e2b0093c77; remeshed, its unseen parts taken off, its screen our own | CC BY 4.0 |
| the bank's office chairs | "Office Chair" by Tyler P Halterman, sketchfab.com/3d-models/87a8de3461bf44848f3629fa8a8dcd68; remeshed | CC BY 4.0 |
| the bank's water cooler | "Game Ready Water Cooler & Brochure Stand" by Renend Studio, sketchfab.com/3d-models/a04da2d567774f4fb2908ed092bf5a59; the cooler alone, remeshed | CC BY 4.0 |
| the shape of its bottles | "20L Blue Water Dispenser Bottle" by adityarr, sketchfab.com/3d-models/a1cc3c46925d460899f07207e9f142b7; remeshed | CC BY 4.0 |
| four fired pots sold in the mall | "ceramic-26-terracotta-jug", "ceramic-37-brown-beaker", "ceramic-38-violet-vase", "ceramic-45-green-beaker", maker unknown (the files name their licence only); remeshed | CC0 1.0 |
| the popcorn machine | "Popcorn Machine" by Georgiy_Liahov, sketchfab.com/3d-models/popcorn-machine-e6069f4abfb14c7abb2937d0744a70ce | CC BY 4.0 |
| the popcorn cart's wheel and popcorn colours | "Vintage Popcorn Cart" by Nikki_Maru (NK690), sketchfab.com/3d-models/fe965e332307450e8f998227f3d15643 | CC BY 4.0 |
| plantain chips, the skins of most fruit, the crates' and tables' timber | "Market Stock" by Francesco Coldesina, sketchfab.com/3d-models/market-stock-d3959e2a0b6448c6b339cc0545af3d9b | CC BY 4.0 |
| tins, jars, bottles and packets in the shops | "Food pack" by Pasha, sketchfab.com/3d-models/food-pack-195c0c0d23e14e4693c640b16734714c | CC BY 4.0 |
| shoes in the shops | "Croc" by Faceroblox, "Sneakers" by Nelesh_surve, "Suede sneaker" by grafi, "Leather shoes" by nguyenthiutminh0402 (Adam's shoes, listed above) | CC BY 4.0 |
| the grain of the skins of onions, green peppers, melons, pineapple and roots | "FREE, Fruits and Vegetables Pack (CS2)" by 6lucius, sketchfab.com/3d-models/free-fruits-and-vegetables-pack-cs2-6706dd502e214389adc3245a3b019258 | marked CC BY 4.0, **to clear or replace**: by its name it comes from Counter-Strike 2, so the uploader may not have had the right to give it |
| corn, charcoal and embers; the fan's weave; scratches on the aluminium | Kobina's "Roasted Corn 001" and "Straw Sun Hat" zips | **unknown**: no author or licence in the zips; Kobina to say where they came from before this ships |
| metal, wood, sacking, plastic, concrete, roofing, tyre | ambientCG Metal032, Wood089, Rubber004, CorrugatedSteel005, PaintedMetal004, PaintedMetal006, Metal041B, PaintedWood007A, Planks023A, Fabric030, Plastic010, Concrete034 | CC0 1.0 |
| concrete, husks, yam, cassava, charcoal, poles; the snack case's boards | Poly Haven raw_plank_wall, dirty_concrete, palm_tree_bark, bark_willow_02, bark_platanus, chinese_cedar_bark, jolcham_oak_bark_01 | CC0 1.0 |
| every smoked and fried fish (browned or smoked by us, `tools/trade/kitfish.py`; before 25 Dec 2026 a scan with no licence) | the "Fish Kit": mackerel and sardinella (under Fish, below) | CC0 1.0 |
| roasted plantain's flesh (its grain, recoloured) | Poly Haven teak_veneer | CC0 1.0 |
| the mint in the mixed drinks (half a leaf of it, its green changed) | Poly Haven potted_plant_02 | CC0 1.0 |
| bofrot and nkate cake; slides, flip-flops, heels and leather shoes | Kobina's own pictures and models | his |

## Telecom masts (`public/textures/mast*.bin`, `mast*.ktx2`, 19 Dec 2026)

Reduced and repacked from the "Antennas Collection" in Kobina's folder of models and references (68 OBJ files and their
2048 px maps), by `tools/masts/mastmesh` and `tools/masts/tex.py`. The compounds (slab, fence, cabinets) are ours.

| Source | Licence |
|---|---|
| "Antennas Collection" by M3D (Sketchfab), sketchfab.com/3d-models/b06c79711c4d49aca5c53aec157ef873; author given by Kobina, 19 Dec 2026 | **to confirm**: the Sketchfab page is a preview with no download or licence; M3D sells it on Fab (fab.com/listings/4dd6a4a6-c384-42ec-9597-17d731864939), and the licence is the one it was bought under there |

Which map goes with which part was inferred (the folder has no .mtl). Sites: OpenStreetMap's `man_made=mast`/`tower`
objects (ODbL, as the rest of the map).

## Animals (`public/data/v1/animals`, 22 Dec 2026)

All CC BY 4.0 (creativecommons.org/licenses/by/4.0), from Sketchfab (page: sketchfab.com/3d-models/ and the id), the
files through Objaverse (huggingface.co/datasets/allenai/objaverse). Changed by us: scaled, rigged on our own skeletons,
remeshed to four levels with Kobina's remesher, their pictures baked again. The licence on each page was read on 22 Dec 2026.

| Model | Author | Id | Used for |
|---|---|---|---|
| "HORSE [DRAFT HORSE]" | BlueMesh | 725065392aad4b04b7a172f8cd965497 | horse_bay: every horse but the chestnut, its coats turned from the bay's own picture |
| "Horse" | MAXDESIGN-3D | 6d0f9c1ce82f41048a282b6c47a50684 | chestnut horse |
| "Dog animated" | MAXDESIGN-3D | 21b7336c58a442578ab88fc47233ef11 | village dog |
| "calf(fbx)" | shikimika | 7376659c08a24ffebf7d92523d6d499d | calf; its coat ours |
| "Shih Tzu Model" | GerardoA400 | 55d9e450ac9a4248831cdaf9dc2a6b5a | poodle: reshaped to a poodle's build in a puppy cut, its curls and coat ours |
| "Lowpoly Dogs for background props" | TrentPierce | 876367539de44a1daa0ef13bda77c76d | German shepherd, Rottweiler, Labrador, boxer; the photographs' backgrounds cleaned off the coats |
| "Jack Russell" | FainoDS (doinspire) | 45f1bbf15b67488fba6bea6822d8a7c3 | Jack Russell |
| "Bulldog Puppy" | FainoDS (doinspire) | 7081c9c27df244bf84774361888f58a2 | bulldog |
| "3d modelling my cat: Fripouille" | guillaume bolis | 0ab14bf98e754f8d90fe1bf1c84ca66c | brown and white cat |
| "THE CAT'S BODY" | ippolitagalloeft | 04ae93d572904be8b7d53a6ccb71c433 | ginger tabby cat |
| "Cow" | Josué Boisvert | 99d333e3b4e4470a8d7d38436489c001 | red and white cow |
| "Cow Skin" | GSCreations | f79f2bc987f94c9ead02a36844e7c48b | black cow; the white cow is it with its coat turned |
| "cow" | rocket95 | dfa314a5b6bb4ec6b3fdbdc2ab59cbad | black and white cow |
| "Goat" | hendrikReyneke | 2624ac2ce2364930ba2d5f70eb7aa1ea | brown goat; the black goat is it with its coat turned |
| "Chickens" | 69.ash.lucas.69 | 0b9e0fa4f17e4ebcbddbe7ff44cad963 | cock, brown hen, white hen, chick |
| "Pigeon" | FourthGreen | 5884a0f5200c44ceaa7d0399bea577f9 | white dove, standing and flying |
| "pigeon - 3dModel - Free" | velvel | e3ee02557a7d43a59ac030f5292aa2d3 | grey pigeon, standing |
| "Pigeon" | hendrikReyneke | 8cdbd8890ed84c228191cbe6241b420d | grey pigeon, flying |

Saddle leather and the saddle cloth's weave: `brown_leather` and `hessian_230`, and the wool under the poodle's curls: `curly_teddy_natural`, by Poly Haven (polyhaven.com), CC0.
Riders and handlers are Adam's people (above). The motion is ours (`wasm/accra-animals`), no clips.
Origins not proved: the four dogs of 876367 look made from photographs by an image-to-3D tool; "Cow Skin", "cow" and
"Chickens" say nothing of where they come from.

## Fish (`public/fish`, `src/render/seaLife/vendor/fishKitSwim.ts`, 25 Dec 2026)

"Fish Kit" (cda-social.github.io/aquarium/models-gallery.html), from Kobina's drive (`fish-kit.zip`): author **unknown** (its files name none), licence CC0 1.0 (its `LICENSE.txt`: "The models, images,
code and scripts in this kit are dedicated to the public domain"). Twenty-six of its 157 kinds are used, each as the nearest look-alike of a fish of Ghana's
waters, not as that species' own model (the table is in `docs/worklog/fish-session.md`). Changed by us: brought down to four levels with Kobina's remesher, their pictures
baked again into one array; the mackerel and the sardinella also fried and smoked for the market stalls. How they swim is the kit's own shader code, copied as it is. The silver catfish, the mudfish,
the great white, the hammerhead and the blue marlin, which the kit has not, are our own, made the way its maker makes his (`tools/fish/own`: a body and fins built in
Blender round one side-on picture). Those five side-on pictures were made with Google's Gemini (image generation) for this, from no one photograph.

## spiderbench

[spiderbench](https://github.com/xikhar/spiderbench) (commit `4361e15`), "Copyright (c) 2026 Shikhar. All rights reserved", a view-only licence that
forbids using any part of it in a product or game without written permission. **Not cleared: these must be replaced, or the permission had in
writing, before the game is published.** In the game today (gone over on 25 Dec 2026):

| What | Where |
|---|---|
| the lorry and the bus; lamp lenses and grilles in `vehicles_atlas.webp` | `tools/npc/pack_models.py` |
| the dog people walk, the phone people hold | `tools/npc/pack_models.py`, `src/npc/life.ts` |
| the street people's rig; their standing, talking, listening, phoning and waving; the walk with a load (from its gait) | `tools/npc/pack_models.py`, `tools/npc/gait_bake.mjs` |
| the GLSL that makes a person heavier or lighter | `src/npc/bodyShape.ts` |
| the hedges' leaves, what is left of the old trees' shader, `roofplants.webp` (unused) | "Vegetation" above |

## Tooling (not shipped)

Vite (MIT), TypeScript (Apache-2.0), Playwright (Apache-2.0), wrangler (MIT OR Apache-2.0, via npx), Rust toolchain,
binaryen (Apache-2.0). Pipeline: pyosmium (BSD-2-Clause), shapely (BSD-3-Clause), pyproj (MIT), numpy, scipy, rasterio
(BSD-3-Clause), GDAL (MIT), DuckDB (MIT), pystac-client (Apache-2.0), s2sphere (MIT), zstandard (BSD-3-Clause),
brotli (MIT), uv (MIT OR Apache-2.0), Pillow (MIT-CMU, ground and textures stages), basisu 2.50 encoder (Apache-2.0,
built from source).

## Reference only

- `reference/accra-3d.html`: the previous single-file viewer (data packing by the accra-flood-grid project).
- `reference/accra-buildings/`: the earlier Python pipeline.
- [spiderbench](https://github.com/xikhar/spiderbench) (view-only licence): what of it is in the game is in its own section above.

## Sounds of Chale City Mall (`public/data/v1/sound/mall.mp3`, 29 Dec 2026)

What is heard inside the mall (src/mall/sound.ts) is cut from these recordings by `tools/mall/sounds.py` (trimmed, looped, levelled, packed into
one file; which stretch of which: `tools/mall/sounds/cuts.py`), from Freesound's public previews (`tools/sound/fetch.mjs tools/mall/sounds/sources.json`).
The CC BY ones are in the game's credits too.

| Freesound # | Recording | Page | Licence |
|---|---|---|---|
| 80082 | "Deep Frying.wav" by Benboncan | freesound.org/people/Benboncan/sounds/80082/ | CC BY 4.0 |
| 107362 | "Supermarket.wav" by chimerical | freesound.org/people/chimerical/sounds/107362/ | CC0 1.0 |
| 118181 | "Chair Falling.wav" by bmcken | freesound.org/people/bmcken/sounds/118181/ | CC BY 3.0 |
| 128618 | "plastic bucket drop.wav" by N.A.N.I. | freesound.org/people/N.A.N.I./sounds/128618/ | CC0 1.0 |
| 130520 | "Machine Hum 1.wav" by duckduckpony | freesound.org/people/duckduckpony/sounds/130520/ | CC BY 4.0 |
| 133841 | "shoppingcarts.WAV" by cgrote | freesound.org/people/cgrote/sounds/133841/ | CC BY 4.0 |
| 163593 | "Cash Register Print'n'Rip B2" by unfa | freesound.org/people/unfa/sounds/163593/ | CC0 1.0 |
| 185888 | "barcode-reader.wav" by Eirikr | freesound.org/people/Eirikr/sounds/185888/ | CC0 1.0 |
| 202667 | "Automatic Garage Roller Door Closing.wav" by freesoundjon01 | freesound.org/people/freesoundjon01/sounds/202667/ | CC0 1.0 |
| 217173 | "Metal Till Cash Drawer Slide In And Out.wav" by lolamadeus | freesound.org/people/lolamadeus/sounds/217173/ | CC0 1.0 |
| 234918 | "ambient low hum (aircon)" by TimBahrij | freesound.org/people/TimBahrij/sounds/234918/ | CC0 1.0 |
| 345019 | "ambience - people busy shopping mall.WAV" by soundtracvkradio | freesound.org/people/soundtracvkradio/sounds/345019/ | CC0 1.0 |
| 346169 | "Cardboard Box Drop.wav" by VSokorelos | freesound.org/people/VSokorelos/sounds/346169/ | CC0 1.0 |
| 347217 | "Signaali, äänimerkki, ding-dong / Signal, ding-dong, before an announcement or a call at the airport, turn at a service counter" by YleArkisto | freesound.org/people/YleArkisto/sounds/347217/ | CC BY 4.0 |
| 365918 | "Ambience, Food Court, A.wav" by InspectorJ | freesound.org/people/InspectorJ/sounds/365918/ | CC BY 4.0 |
| 376935 | "ATM.wav" by BeeProductive | freesound.org/people/BeeProductive/sounds/376935/ | CC0 1.0 |
| 402459 | "Door Close Heavy Metal Glass Slow Creak Seal Theatre" by LampEight | freesound.org/people/LampEight/sounds/402459/ | CC0 1.0 |
| 419466 | "10 - automatic door.wav" by 14G_Panska_Vagnerova_Adela | freesound.org/people/14G_Panska_Vagnerova_Adela/sounds/419466/ | CC0 1.0 |
| 426849 | "Steel, hollow pipe on concrete, Indoor, 8 impacts.wav" by Bibow | freesound.org/people/Bibow/sounds/426849/ | CC0 1.0 |
| 453553 | "shopping cart metal rattle push ext.flac" by kyles | freesound.org/people/kyles/sounds/453553/ | CC0 1.0 |
| 476800 | "elevator door and ding" by jamie7001 | freesound.org/people/jamie7001/sounds/476800/ | CC0 1.0 |
| 490951 | "Footsteps_Walk.wav" by Nox_Sound | freesound.org/people/Nox_Sound/sounds/490951/ | CC0 1.0 |
| 491044 | "Chair scraping on tiles" by DelonOW | freesound.org/people/DelonOW/sounds/491044/ | CC BY 4.0 |
| 524999 | "ceramic cup shatters on tile floor" by geraldfiebig | freesound.org/people/geraldfiebig/sounds/524999/ | CC0 1.0 |
| 525285 | "Sliding Clothes on Rail 2" by _MC5_ | freesound.org/people/_MC5_/sounds/525285/ | CC BY 4.0 |
| 543685 | "Footsteps_Wood_Walk_Mono.wav" by Nox_Sound | freesound.org/people/Nox_Sound/sounds/543685/ | CC0 1.0 |
| 557377 | "Electric shutters opening - close up" by khenshom | freesound.org/people/khenshom/sounds/557377/ | CC0 1.0 |
| 732573 | "Footsteps Carpet" by LewisEmmott5 | freesound.org/people/LewisEmmott5/sounds/732573/ | CC0 1.0 |
| 736559 | "Opening Glass Door" by Kraftaggregat | freesound.org/people/Kraftaggregat/sounds/736559/ | CC0 1.0 |
| 859910 | "Bouncing Basketball" by DigPro120 | freesound.org/people/DigPro120/sounds/859910/ | CC0 1.0 |

## The editor's font (`src/editor/frame/fonts/`, 26 Dec 2026)

Inter, by The Inter Project Authors (https://github.com/rsms/inter), SIL Open Font License 1.1 (`OFL.txt` beside it), taken
from the npm package `@fontsource-variable/inter` 6.0.0: the latin and extended latin files. Only the editor loads it; the
game players get does not have it.

## The box scripts are written in (`src/editor/code/`, 31 Dec 2026)

web-haptics 0.0.6, by Lochie Axon (https://github.com/lochie/web-haptics), MIT: the buzz of a phone or a tablet where a slider or a snap is felt
(`src/platform/haptics.ts`). A Mac's trackpad is asked by our own code (`apps/desktop/haptics`).

CodeMirror 6 and Lezer, by Marijn Haverbeke and others (https://codemirror.net), MIT; TypeScript's language server, by Microsoft
(https://github.com/microsoft/TypeScript), Apache License 2.0, run beside the editor. The desktop app carries their licences.

Colour schemes, written again as Clay's own files with their colours: Dracula, by Dracula Theme (https://github.com/dracula, MIT);
One Dark, by GitHub (https://github.com/atom/atom, MIT); Solarized Light, by Ethan Schoonover (https://github.com/altercation/solarized,
MIT); GitHub Light, by GitHub (https://github.com/primer/github-vscode-theme, MIT). Cobalt is from Kobina's own WebStorm setting; the
licence of the scheme it began as is not known.

The icons of script files (`src/editor/code/icons/`, 2 Jan 2027): Atom Material Icons, by Elior Boukhobza (https://github.com/AtomMaterialUI/a-file-icon-idea),
MIT; its licence is in that folder. In one colour they are the same drawings, filled with the editor's own.

## The trees and plants of projects that are not the city (`public/veg/own`, 31 Dec 2026)

The atlases above with everything taken out that is not cleared for passing on (`tools/veg/ownpack.py`): the coloured leaves, the orange tree's, the flower heads, the coconut's second bark,
the bananas' and plantains'. What is left is CC BY 4.0, MIT or CC0, each named in `public/veg/own/CREDITS.md`, which goes out with every exported game that has the pack.

## The cars of projects that are not the city (`public/cars/own`, 1 Jan 2027)

Six vehicles built here from nothing (`tools/npc/cars.py`, `blender/npc/accra_vehicles.py`), with number plates drawn by `tools/cars/ownpack.py`. Nothing from outside is in them.

## The station's gates, bananas, ferns, bird of paradise (30 Dec 2026)

From Kobina's drive. The first four are CC BY 4.0 (creativecommons.org/licenses/by/4.0), as each file says itself.

| Model | Author | Page | Used for |
|---|---|---|---|
| "KreatiViz 3D Access Control Gates / Barriers" | kreativiz | sketchfab.com/3d-models/kreativiz-3d-access-control-gates-barriers-1a1ab21dd97446b5b858bbce41967396 | the station gates: one cabinet of it, remeshed to 360 triangles, our materials and screens |
| "bird of paradise plant ( Potted Indoor Plant )" | ouadierifi | sketchfab.com/3d-models/bird-of-paradise-plant-potted-indoor-plant-63355803f8ec4f4e84ebae2fb7d7265a | bird of paradise: its leaf's picture, on plants of our own making |
| "3D Fern - 01" | Grand Dog Studio | sketchfab.com/3d-models/3d-fern-01-165f3870237f488885faf406d9deddc0 | ferns: its frond's picture, on plants of our own making |
| "fern grass 02" | Digital screen official | sketchfab.com/3d-models/fern-grass-02-93d1f6a261e24b8394d0ea41cf985ef9 | ferns: its frond's picture, on plants of our own making |
| "Vending Machine" | Emanuel Silva | sketchfab.com/3d-models/vending-machine-4bfb493631f84f8a9adc00bb69831000 | CC BY 4.0: the station's vending machine, its cabinet alone, 8,563 -> 1,039 triangles, repainted; its goods (a picture of real brands) and lettering left out |
| "Free 3d Model Square bathroom faucet" | Deltahedra | sketchfab.com/3d-models/free-3d-model-square-bathroom-faucet-a5c372a83f4f448e829fd2e4487ad75b | CC BY 4.0: the station's taps, 600 and 160 triangles |
| "Ticket Machine (Mid-Poly)"; a Ravak wall-hung toilet with its seat, plate and paper holder; wall basin 500-780-01-2; a Tradewashrooms urinal; FunderMax cubicle locks | Sketchfab (maker's name not in the files) | sketchfab.com | free download, credited to Sketchfab on Kobina's word, 30 Dec 2026; the page and licence are not recorded: the station's ticket machine and toilets, remeshed, our own words and colours |
| "Public toilet accessories set 151" | Sketchfab (maker's name not in the files) | sketchfab.com | free download, credited to Sketchfab on Kobina's word, 30 Dec 2026; the page and licence are not recorded: the station's soap and towel dispensers, pedal bins, and the hand dryer made from the towel dispenser; remeshed |
| "Banana Tree Asset 03", "Banana plantation" | Sketchfab (maker's name not in the files) | sketchfab.com | free download, credited to Sketchfab on Kobina's word, 30 Dec 2026; the page and licence are not recorded: `public/veg/shrub_*.webp`, the bananas' and plantains' leaves, stem and bunch |
| "Airplane CRJ-900 Cityjet" | artoud | sketchfab.com/3d-models/none-02c4fa44604243c2bb48db64506a39af | CC BY 4.0: `public/models/planes/`, the regional jet's shell, 13,687 -> 3,400, 1,899 and 1,000 triangles, the airline's paint taken off; the page was found by the file's name and its 8,254 triangles (earliest of several copies, 5 Dec 2022) |
| "Aircraft Boarding truck" | Sousinho | sketchfab.com/3d-models/aircraft-boarding-truck-8d8070c635b74e03a5128f92136e9675 | Sketchfab Store, royalty free (the page matched by name and by count: 29.7k there, 29,644 in Kobina's file; its licence text to be read on the page before a release): `public/models/airport/truck.*`, not in git, 29,644 -> 2,399 triangles |
| "Airplane Jet lowpoly" | 00amza | sketchfab.com/3d-models/airplane-jet-lowpoly-a61327c5981042ad81b1ec4aadb25578 | CC BY 4.0: `public/models/planes/` (not in git), the four-engined jet's shell, 5,931 -> 3,999 and 2,999 triangles, its airline taken off, windows and doors redrawn; its wheels and fans are ours |
| "Check-in desk - Free 3D Model" | Horrd | sketchfab.com/3d-models/check-in-desk-free-3d-model-c1d3845764334f50ad013fe109ab6eed | CC BY 4.0: `public/models/airport/` (not in git), the check-in desks, 37,688 -> 4,500 and 3,038 triangles, its picture made into plain colours, its front ours |
| "Baggage carousel bend - Free 3D Model" | Horrd | sketchfab.com/3d-models/baggage-carousel-bend-free-3d-model-1719b8b1a2704f1bb11a2c70f47d6c88 | CC BY 4.0: `public/models/airport/` (not in git), the arrivals hall's baggage belts: its bend, one plate, a foot and a bolt, remeshed and recoloured; the straight sides drawn out from its own section |
| "Monstera Deliciosa Potted Mid-Century plant" | Giora (ChubbyPanda) | sketchfab.com/3d-models/monstera-deliciosa-potted-mid-century-plant-1ab9bf841df04c07b1819be596327629 | CC BY 4.0: `public/models/airport/` (not in git), the potted monstera in the airport, 9,310 -> 2,759 and 1,506 triangles, its three pictures laid in one |

## The instruments' font (`public/fonts/Instruments.woff2`, 1 Jan 2027)

Plus Jakarta Sans, by The Plus Jakarta Sans Project Authors (https://github.com/tokotype/PlusJakartaSans), SIL Open Font License 1.1: its licence is beside
it (`public/fonts/Instruments-OFL.txt`). Only the letters, figures and signs the speed meter and the vehicles' screens use; nothing of it is changed.

## Sounds of the jets (`public/data/v1/sound/jets.mp3`, 1 Jan 2027)

What is heard of the jets (src/airport/jetSounds.ts) is cut from these recordings by `tools/mall/sounds.py` (trimmed, looped, levelled, packed into one file; which stretch of which:
`tools/airport/sounds/cuts.py`), from Freesound's public previews (`tools/sound/fetch.mjs tools/airport/sounds/sources.json`).

| Id | Recording | Page | Licence |
|---|---|---|---|
| 437922 | "Constant Jet Noise - Interior" by craigsmith | freesound.org/people/craigsmith/sounds/437922/ | CC0 1.0 |
| 152540 | "two_jet_engines" by minian89 | freesound.org/people/minian89/sounds/152540/ | CC0 1.0 |
| 491407 | "Jet engine startup" by SamsterBirdies | freesound.org/people/SamsterBirdies/sounds/491407/ | CC0 1.0 |
| 416891 | "Airplane_takeoff_interior" by Apheo | freesound.org/people/Apheo/sounds/416891/ | CC0 1.0 |
| 796060 | "737 touchdown - interior" by SoundsLikeYukon | freesound.org/people/SoundsLikeYukon/sounds/796060/ | CC0 1.0 |
| 787789 | "A350 extend landing gear" by Marschal | freesound.org/people/Marschal/sounds/787789/ | CC0 1.0 |
| 787790 | "A350 landing flaps adjusted" by Marschal | freesound.org/people/Marschal/sounds/787790/ | CC0 1.0 |
| 670297 | "Airplane, Seatbelt Sign Beep" by Kinoton | freesound.org/people/Kinoton/sounds/670297/ | CC0 1.0 |
| 237375 | "Car Crash" by squareal | freesound.org/people/squareal/sounds/237375/ | CC0 1.0 |
