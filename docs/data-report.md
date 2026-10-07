# Data report

Generated 2026-10-07 by `npm run data` (pipeline stage `pack`). Data version 3.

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

## Bytes (gzip)

| File | Size |
|---|---|
| Building packs (153 × 2 km) | 13.58 MB (median 92 KB, max 261 KB) |
| Overview vectors | 1.17 MB |
| Terrain + land cover | 2.31 MB |
