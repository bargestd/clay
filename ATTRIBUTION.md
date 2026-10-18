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

## Textures shipped in `public/textures` (M4, M3)

Road surface (M4) and ground (M3) texture arrays, built by `pipeline/accra_pipeline/textures.py` from ambientCG scans
(laterite recoloured):

| Layer | Source | Licence |
|---|---|---|
| asphalt, asphalt_worn, asphalt_light | ambientCG Road012A, Road013A, Asphalt031 | CC0 1.0 |
| concrete, concrete_old, concrete_clean | ambientCG Concrete048, Concrete044D, Concrete034 | CC0 1.0 |
| pavers, laterite, gravel | ambientCG PavingStones128, Ground109, Gravel022 | CC0 1.0 |
| ground: laterite, earth, grass, leaves, sparse | ambientCG Ground109, Ground103, Grass004, ScatteredLeaves009, Ground013 | CC0 1.0 |
| ground: sand, mud, rock, concrete | ambientCG Ground080, Ground051, Rock062, Concrete047A | CC0 1.0 |

CC0 needs no credit; ambientCG is credited anyway in the attribution bar.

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

## Street people from Sketchfab (`public/data/v1/npc`)

Four of the street's people variants (Quality.peopleOwn) are made by `tools/npc/people/lowpoly.py` out of two models
Kobina downloaded (copies in `public/data/v1/npc/src`): their bodies, heads, eyes, brows, lips, hair, clothes and shoes
as they are, re-posed onto the game's rig (arms down) and scaled; clothes, hairstyles and faces added or changed
there; colours per person by the game. Credited in the game's credits (`src/editor/ui/Credits.tsx`) too.

| Model | Source | Licence |
|---|---|---|
| "Low Poly Male" by Loves_Art | sketchfab.com/3d-models/low-poly-male-7d601a034c1c45e68151bddf386e48b3 | CC BY 4.0 |
| "Low Poly Female" by Donte_Loves_Art | sketchfab.com/3d-models/low-poly-female-07eeb124d210402bbc061e543d0b97a1 | CC BY 4.0 |

Not used: FABDEM (CC BY-NC-SA, would need Kobina's approval). Google Maps imagery is used for looking only; nothing from
it is stored, traced or used as texture.

## Software in the shipped game

| Package | Licence |
|---|---|
| three 0.186.1 | MIT |
| earcut 3.2.4 | ISC |
| Basis Universal transcoder (`public/basis/`, copied from three 0.186.1 `examples/jsm/libs/basis`) | Apache-2.0 |
| accra-gen (our Rust/wasm kernels) using wasm-bindgen 0.2.129 (MIT OR Apache-2.0) and the `earcut` crate 0.4 (MIT OR Apache-2.0) | n/a (project code) |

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
