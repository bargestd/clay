# Data report

Generated 2026-10-08 by `npm run data` (pipeline stage `pack`). Data version 3.

Encoding (M0 A/B on a 120k-building sample, gzip -9 city-wide estimate): 2 cm + raw keys 16.9 MB; 5 cm + delta OSM ids, no Open Buildings keys 13.2 MB (chosen); 10 cm 12.4 MB; varint coordinates 14.6 MB. zstd -19 and brotli -11 were only 3-4% smaller than gzip -9, which decodes natively (DecompressionStream), so packs ship gzip.

## Buildings

| Source | Count |
|---|---|
| OSM footprints (ways + multipolygons) | 347,925 |
| OSM `building:part` outlines | 284 |
| Open Buildings v3 gap-fill (confidence ≥ 0.75, ≤ 20% overlap with OSM) | 582,080 |
| Dropped: OSM outlines replaced by parts | 96 |
| Dropped: degenerate after 2 cm quantisation | 0 |
| **Shipped** | **913,895** (4,472,635 vertices) |

## Heights by source

| Source | Buildings | Share |
|---|---|---|
| osm_height | 68 | 0.0% |
| osm_levels | 29,988 | 3.3% |
| open_buildings_2_5d | 614,583 | 67.2% |
| type_guess | 269,256 | 29.5% |

Open Buildings 2.5D calibration against 19,904 OSM buildings with `building:levels`: piecewise-linear through the per-level medians (raster knots [2.5, 4.61, 6.18, 8.18, 10.29, 13.08, 16.75] → heights [3.0, 3.8, 6.8, 9.8, 12.8, 15.8, 18.8]), MAE 1.26 m raw / 1.25 m calibrated.

| Levels | Pairs | Raster median (m) | Target (m) |
|---|---|---|---|
| 1 | 16,957 | 4.61 | 3.8 |
| 2 | 2,095 | 6.18 | 6.8 |
| 3 | 515 | 8.18 | 9.8 |
| 4 | 194 | 10.29 | 12.8 |
| 5 | 65 | 13.08 | 15.8 |
| 6 | 41 | 16.75 | 18.8 |

## Overview layer

Roads 50,742 (287,059 vertices), waterways 2,470, railways 48, aeroways 28, walls/fences 544, coastline 45, areas 3,265, places 992.

## Terrain and ground

Bare-earth heights (Copernicus DEM GLO-30, buildings and trees removed): detail -12.0 to 173.5 m at 31.25 m; ring -16.5 to 489.4 m at 62.5 m to 40 km.

Water flattened: 259 bodies (213 pond, 31 water, 11 river, 2 lake, 1 reservoir, 1 salt_pond); named levels: Densu River 2.69 m, Weija Reservoir 14.04 m, Pambros Salt Ponds 1.00 m, Korle Lagoon 1.59 m.

Coast field at 15.625 m: a smooth waterline from the 10 m WorldCover sea, and coastal bluffs along 14.8 km of shore (rise p10 / p50 / p90 5.9 / 8.4 / 14.4 m).

Airfield: 3 runways, 12 taxiways and 6 aprons flattened by fitted profiles; the main runway 2,989 m from 56.3 m at +0.21% (fit RMS 0.92 m).

Ground classes at 10 m (WorldCover, OSM areas and waterways, Sentinel-2 refinement):

| Class | Share |
|---|---|
| earth | 56.3% |
| grass | 17.0% |
| water | 12.3% |
| leaves | 5.7% |
| laterite | 4.1% |
| concrete | 1.8% |
| sparse | 1.6% |
| mud | 0.9% |
| sand | 0.2% |

Ground colour: Sentinel-2 dry-season composite, a uniform haze offset of 0.0305 then gains 2.10, 2.16, 2.40 (red, green, blue), so the median land colour is the dry-season grey-brown.

## Bytes (gzip)

| File | Size |
|---|---|
| Building packs (153 × 2 km) | 13.58 MB (median 92 KB, max 261 KB) |
| Road packs (loaded once the city is flyable) | 10.16 MB |
| Overview vectors (night lights, after flyable) | 1.17 MB |
| Terrain heights (31.25 m detail, 62.5 m ring) | 2.13 MB |
| Ground classes (10 m, after flyable) | 2.58 MB |
| Ground colour, KTX2 (half resolution) | city 1.24 MB (0.33 MB), ground without roofs and roads 1.19 MB (0.32 MB), ring 0.60 MB (0.17 MB) |
| Ground colour, WebP (M3 A/B only) | 1.12 MB, 0.88 MB, 0.46 MB |
