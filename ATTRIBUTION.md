# Attribution and licences

The in-game credits (attribution bar now, credits screen from M1) carry the same list. Keep both up to date.

## Data shipped in `public/data`

The map packs are a **derivative database of OpenStreetMap** that the game uses publicly, so they are offered under the
**Open Database License (ODbL) 1.0**, as the OSM licence requires. Sources pinned in `pipeline/sources.lock.json`.

| Source | Use | Licence and credit |
|---|---|---|
| OpenStreetMap, Geofabrik Ghana extract (2026-10-06) | Building footprints and tags, roads, waterways, rail, aeroways, land use, places, landmarks | © OpenStreetMap contributors, ODbL 1.0 |
| Google Open Buildings v3 polygons | Footprint gap-fill where OSM has none (confidence ≥ 0.75) | CC BY 4.0, Google Open Buildings |
| Google Open Buildings 2.5D Temporal (2023) | Building heights | CC BY 4.0 (dual-licensed with ODbL; CC BY chosen) |
| Copernicus DEM GLO-30 | Terrain | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved |
| ESA WorldCover 10 m 2021 v200 | Land cover (ground base, sea mask, tree mask) | CC BY 4.0, © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| Copernicus Sentinel-2 L2A (scene list frozen; pixels used from M3) | Macro ground colour | Contains modified Copernicus Sentinel data 2023-2026 |

Not used: FABDEM (CC BY-NC-SA, would need Kobina's approval). Google Maps imagery is used for looking only; nothing from
it is stored, traced or used as texture.

## Software in the shipped game

| Package | Licence |
|---|---|
| three 0.186.1 | MIT |
| earcut 3.2.4 | ISC |
| accra-gen (our Rust/wasm kernels) using wasm-bindgen 0.2.129 (MIT OR Apache-2.0) and the `earcut` crate 0.4 (MIT OR Apache-2.0) | n/a (project code) |

## Tooling (not shipped)

Vite (MIT), TypeScript (Apache-2.0), Playwright (Apache-2.0), wrangler (MIT OR Apache-2.0, via npx), Rust toolchain,
binaryen (Apache-2.0). Pipeline: pyosmium (BSD-2-Clause), shapely (BSD-3-Clause), pyproj (MIT), numpy, scipy, rasterio
(BSD-3-Clause), GDAL (MIT), DuckDB (MIT), pystac-client (Apache-2.0), s2sphere (MIT), zstandard (BSD-3-Clause),
brotli (MIT), uv (MIT OR Apache-2.0).

## Reference only

- `reference/accra-3d.html`: the previous single-file viewer (data packing by the accra-flood-grid project).
- `reference/accra-buildings/`: the earlier Python pipeline.
- [spiderbench](https://github.com/xikhar/spiderbench) (view-only licence): approach studied; no code, shaders or assets used.
