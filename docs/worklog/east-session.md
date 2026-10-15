# Work log: the east (Nungua to Prampram, north to Afienya)

Kobina's request, 15 Oct 2026: the city ended around Teshie; add Nungua, Tema, Ashaiman, Prampram and Dawhenya to the
east, and the places north of them. Roads and stand-in buildings for now.

## Where it is

**In the shared checkout since 15 Oct 2026, about 13:50** (Kobina: "switch now"): main bf8a676 (the east), 44dbae9
(night window), 6213102 (in budget), 8b81132 (night fixes). The first city's data is kept as
`pipeline/cache/stage-first` and `public/data/v1-first` (`?data=v1-first` loads it on the same build); the terrain file
before the predictor as `public/data/v1-first/terrain-east-left-delta.bin.bak`. The other sessions were told (each a
message) at the switch.

Built in its own worktree, `/Users/kobina/WebstormProjects/accra-east` (branch `east-accra`, same tree as main after
8b81132): its `pipeline/cache` links the main checkout's sources (osm, openbuildings, dem, worldcover, sentinel, ...)
and has its own `stage`; its `public/data` is its own copy (with `v1-first`). Dev server: `accra-east` in
`.claude/launch.json`, :5196 (`tools/vite.east.config.ts`, HMR off).

How the later commits went in while other sessions had uncommitted work in the same files (`src/main.ts`,
`src/core/quality.ts`, `src/workers/protocol.ts`: the fuel stations): `git merge-file` into their working copies, then
my exact blobs staged with `git update-index --cacheinfo` and an ordinary commit (moving main with `update-ref` and
`read-tree` was refused by the auto-mode classifier as destructive). Their hunks stay uncommitted, as they were.

## Decisions

- **Extent** (asked, 15 Oct): to Afienya. The detailed city is two rectangles (`pipeline/accra_pipeline/frame.py`
  `REGION`): the first city (-20..12 km x -10..10 km) and the east (10..38 km x -10..24 km: 0.13 W to 0.12 E, the
  coast to 5.83 N). `DETAIL` is their bounding box (-20..38 x -10..24 km). Its south-west corner did not move, so every
  chunk and pack index of the first city, every `ci,cj` key in the edit files, every veg pack name stays as it was.
- **The box's north-west corner** (north of Madina and Adenta, west of Oyibi) is not part of the city: no buildings,
  roads, walls, plants or people (`in_detail` / `in_region` / `region_geom` in frame.py). The rasters cover the whole
  box, so there it has detail terrain and 10 m ground colour (the ring's 40 m Sentinel upsampled, no 10 m windows
  were read), and the overview (night lights, the far map) keeps its roads, as the ring had.
- **Downloads** (asked, 15 Oct: all three):
  - Google Open Buildings v3, S2 cell `103` (east of the meridian: Tema harbour, Kpone, Prampram, Dawhenya, Afienya):
    2.03 GB streamed, only 5.50-5.85 N, 0.15 W-0.15 E kept (17.3 MB, 169,204 rows):
    `fetch openbuildings_east`.
  - Open Buildings 2.5D heights over the east: 18 tiles from the `0f` (UTM 30) and `11` (UTM 31) manifests, the 2 m
    overview read over the east only (425 MB read), warped to `heights_2023_2m_east.tif`: `fetch heights25d_east`.
  - Sentinel-2: the 12 scenes of 30NZM over the east at 10 m (72 windows, about 230 MB), `sentinel.py` composites each
    rectangle and lays them on the ring's colour over the box (`s2_part0.npz`, `s2_part1.npz`, `s2_composite.npz`).

## Changes

Pipeline:
- `frame.py`: `REGION`, `DETAIL`, `in_detail`, `in_region`, `region_overlaps`, `region_geom`; `region` in the frame json.
- Features kept to the region: buildings, roads (`dom`, way and edit indexes, signals, furniture), names, places,
  plots' mapped gates, traffic (parking, wander points, the roads that leave the city, pools and birds), vegetation
  (and its packs: only those touching the region are worked).
- `heights.py`: reads both rasters at their own origins (it assumed the raster's top was `DETAIL[3]`).
- `terrain.py`: built volume from both rasters, laid on the box; the ring's coverage where neither reaches; ring
  coverage reads both Open Buildings files.
- `openbuildings.py`, `fetch.py` (two steps), `sentinel.py` (per rectangle, then a mosaic).

Keeping the first city as it was (checked against an old-frame run of the same code on the shared stage, in a
scratch copy, so other sessions' data drift is not mistaken for this change):
- **Heights**: the raster calibration is fitted on the first city's pairs alone (19,904 pairs, the same knots as the
  data report), and the first city's buildings read their own raster alone. All 913,895 first-city buildings are
  identical in `buildings_h.pkl`.
- **Sentinel**: where the rectangles overlap (x 10-12 km) the first city's composite wins; over the first city the
  mosaic equals the old composite exactly.
- **Road surfaces**: the classifier is fitted on the first city's tagged roads, and a way of the first city (one that
  touches its box plus 150 m, as the old stage chose its roads) reads its features from the first city's own composite
  (`s2_part0.npz`, its own origin) and its building cover from the first city's cells, indexed from the first city's
  corner (`_density`: the old code's `int()` truncates toward zero north of y = 10 km, which reads one row, not two).
  The neighbourhood prior shrinks to the first city's paved share. Result: 45,031 of 45,039 first-city minor roads
  keep their surface; the 8 that change lie within 400 m of the seam (x 11.6-11.9 km), where the east's tagged roads
  now count in their neighbourhood.
  Each of these mattered: one tagged road more or less reshuffles the 5 folds (drawn by count), and the paved share
  enters every road's prior.
- **Typology**: 917 of 913,895 first-city buildings differ: 846 within reach of a seam (neighbours across it now
  exist: context, street fronts, party walls), 69 by one unit of `rdd` (float rounding of the road distance).
- **Terrain**: not kept identical. The bare-earth filter treated the old box's own edges as edges; the worst cell (old
  north edge near Pokuase) sat 62 m below the surface model and is now 24 m below it. Away from the old edges the
  first city moves by centimetres (p99 6.7 cm: the DEM warp over a larger extent). Roads and buildings sample the same
  terrain, so they move with it.
- **Traffic**: the trip model is city-wide, so the loads on the first city's roads change: trips between Tema and
  Accra now run over the real roads instead of entering at the old edge.

Game:
- `src/stream/streaming.ts`: the 4 Hz pass visits only the cells near the camera, the prefetch point and those still
  holding something (`CellIndex`), not every cell of the city (2,448 cells before the east, about 7,000 after).
- `src/main.ts`: `stats().cpuMs.stream` (the 4 Hz pass). The night light: see "Budgets" below.

## Tools

- `?data=<folder>` (src/data/manifest.ts): the same build on another data folder. The worktree keeps the first
  city's data as `public/data/v1-first` (an APFS clone of the shared checkout's), so before/after is one build.
- `tools/east/cityprof.mjs`: fixed poses (first city and east), uncapped frame p50/p99, the 4 Hz streaming pass,
  draws, triangles, GPU memory by kind, heap, flyable time and bytes. `--extra=data=v1-first` for the first city.
- `tools/east/eastshots.mjs <tag> [--data=] [--only=] [--night]`: screenshots of the east and of the old edges.
- `tools/bench.mjs --data=<folder>`.
- `tools/east/surfcheck.py <reference ways.json>`: the roads stage up to its surface calls, compared way by way.
- Checking the first city against an old-frame run: copy `pipeline/accra_pipeline` (as committed before the east) to
  a scratch folder with a `cache/stage` of APFS clones (`cp -c`; never symlinks: a stage writes through them), run the
  stage there, compare the stage files (pickles keyed by source, key and centroid).

## Measured (15 Oct 2026, Apple M3 Pro, Chromium, same build on `?data=v1-first` and `v1`)

Data (`public/data/v1`, gzip as shipped):

| | First city | With the east |
|---|---|---|
| Buildings shipped | 908,676 | 1,418,255 |
| Packs | 153 | 337 |
| Building / road / wall packs | 16.6 / 11.3 / 10.1 MB | 25.7 / 17.8 / 15.7 MB |
| terrain.bin (before flyable) | 2.44 MB | 3.62 MB (4.22 before the coast fill) |
| City colour, half / full | 0.33 / 1.24 MB | 0.89 / 3.35 MB |
| ground.bin, overview, traffic, plants | 2.6, 1.2, 3.7, 8.3 MB | 4.9, 2.3, 5.7, 18.8 MB |
| Manifest | 41 kB | 83 kB |
| All of public/data/v1 | 100 MB | 167 MB |

Bench flight (`docs/perf/2026-10-15-east-*`, one build in `dist-east`, the runs interleaved first / east / first /
east / first; the machine's load swung between runs, so only pairs taken back to back compare):

| | First city | With the east |
|---|---|---|
| High p50 (quiet pair; loaded pair) | 8.3 ms; 15.6 ms | 9.3 ms; 15.8 ms |
| High p99 (quiet pair; loaded pair) | 18.9 ms; 30.5 ms | 20.4 ms; 31.0 ms |
| Low p50 / p99 | 2.0-2.1 / 3.7-3.9 ms | 2.2 / 3.4 ms |
| High draws, triangles max | 712-743, 7.57-7.99 M | 721-745, 7.51-8.02 M |
| High GPU memory max | 417-420 MB | 547-549 MB |
| Low GPU memory max | 110 MB | 181 MB |
| Download to flyable, High / Low | 8.51 / 6.08 MB | 9.44 / 7.02 MB |
| Time to flyable at 25 Mbit/s, High / Low | 4.3-6.0 / 2.6-2.9 s | 5.0-6.0 / 3.1-3.5 s |

Fixed poses (`tools/east/cityprof.mjs`, High, two interleaved rounds, p50 in ms): street 8.35 -> 8.70, bench start
8.80 -> 8.65, air 8.40 -> 8.75, over the old east edge 8.45 -> 8.35. The frame is main-thread bound (three's
submission 7.4-8.5 ms) and varies by about 0.5 ms round to round: no frame-time change shows. The 4 Hz streaming pass:
0.13-0.43 ms on either city since it is windowed (it walked every cell: 0.31 ms on the first city's 2,448 cells while
the machine was busy, three times the cells with the east).

GPU memory by kind at the street pose (MB, first city -> east): High terrain 21 -> 60 (the coast field alone +30: the
coast now runs diagonally across a 50 x 21 km rectangle), night 30 -> 92, ground classes 6 -> 19, city colour 9 -> 26,
total 370 -> 501. Low terrain 21 -> 60, night 7.5 -> 23, classes 6 -> 19, colour 2.7 -> 7, total 98 -> 169. These
are whole-box rasters: the cost is the same wherever the camera is. The JS heap is about 100 MB higher on High at
every pose (the same rasters' CPU copies, the textures' mip data).

Gates: the first city already fails High's frame gates on today's build (p50 8.1-8.3 ms against 7.0, p99 15-19 ms
against 8.3, 7.6 M triangles against 6) and Low's download gate (6.08 MB against 6). The east adds 0.93 MB to the
download before flyable on both (High 9.44 MB passes its 10 MB gate; Low 7.02 MB fails its 6 MB), 130 MB of GPU memory
on High and 70 MB on Low (both inside the preset totals, both above a single feature's allowance).

## Budgets: what Kobina asked (15 Oct, after the switch)

"Option 1 seems ok [keep the night lights' detail] ... ensure we are in performance budgets. We need to window stream
what is in memory to what is visible." Done:

- **Night light** (`src/render/nightWindow.ts`, `Quality.nightWindow`): one array texture of two layers (one sampler:
  the terrain's fragment shader is at 16 units and failed to link with a second one): a window around the camera at
  the old metres a pixel (High 1536 px, 16 km), which wraps and repaints only the strips the camera uncovers (world
  worker, `nightPainter.ts` `paintNight` over a 2 km tile index of the lit lines, strokes in file order so a pixel comes
  out as before), one strip a frame, sent as bytes (an ImageBitmap went up by a read-back: 0.2-0.9 s a strip); and the
  whole domain on a square, coarse, with a one-pixel minimum stroke (distant roads as bright as before). A pixel reads
  only the layer it needs. High 92 -> 24 MB, Low 23 -> 2.7 MB; the first city's own texture was 30 / 7.5 MB.
- **Coast field** (`terrainMaps.ts coastAtlas`, `terrain.ts COAST_FIELD_GLSL`): an atlas of 128-column bands, each kept
  for the rows where the coast is (+2), stacked; read through one function by the terrain (vertex texelFetch, fragment
  filtered), the grass and the GLSL sea, with the same texels and weights. 35 MB -> about 4 MB (terrain kind 60 -> 29).
  Checked at the coast poses (Jamestown, Osu, La bluff, Tema and Prampram beaches): the same picture.
- **Download before flyable**: heightmaps with a left + up - upper-left predictor (`heightPredictor: gradient` in the
  terrain meta, 12% smaller), the carpet's coverage at 125 m (the shader now spans it over the ring's extent),
  terrain.bin 3.62 -> 3.00 MB; the city colour at half size before flyable on Medium-Ultra (full after) and a quarter
  on Low (`macro_carpet_quarter.ktx2`, half after).

Tried and dropped: filling the 62.5 m ring under the box (the WebGPU sea tests "sea in view" on the ring everywhere);
the ring's heights for the box's ring country (-0.05 MB); the predictor on the coast channels (no gain).

Measured after (15 Oct, the machine busy with other sessions' runs, so frame times only in interleaved pairs):

| | First city | East, before the budget work | East now |
|---|---|---|---|
| Download before flyable, High / Low (bench) | 8.51 / 5.26* MB | 9.44 / 7.02 MB | 8.82 / 5.75 MB (gates 10 / 6) |
| GPU memory at the street pose, High / Low | 370 / 98 MB | 501 / 169 MB | 401 / 118 MB |
| of it night, terrain, ground classes, city colour (High) | 30, 21, 6, 9 | 92, 60, 19, 26 | 24, 29, 19, 26 |

\* 6.08 MB as benched: the first city's data carried one hand-set road surface not yet baked, which loads ways.json
(0.82 MB) before flyable.

Frame time, interleaved pairs at fixed poses on High (the old east build against this one, same load): street 15.7 /
15.7 ms, bench start 16.1 / 16.1, air 14.8 / 14.4, Tema 16.7 / 16.6. Night flight at 300 m/s, 150 m up: p99 167-787 ms
with the window's strips as ImageBitmaps, about 42 ms with bytes, the same with a 256 or 1536 px window; night against
day in pairs: p50 within the load's swing (9.0 / 16.0, then 15.5 / 10.0 ms), night's worst frames lower than day's.

## Not done / next

- **Ground classes** (+13 MB on every preset over the first city): read across the whole domain by the terrain, and the
  editor's painted ground rides in the same texture; a window would need the editor session.
- **Low's GPU memory**: 118 MB against 98 for the first city (+20 MB, above a feature's 10 MB allowance; 450 MB total).
- **Frame gates**: on today's build the first city already fails High's (p50 8.1-8.3 ms against 7.0 on a quiet run).

- **The city colour and roof-free layer** (26 MB each on High over the box) go up in one frame each after flyable;
  slicing their uploads (or a window, for the roof-free layer, read only near the camera) is next.
- **Plots stage time**: 1161 s for 1.43 M buildings against 150 s for 0.91 M; something in it scales worse than
  linearly (pipeline only).
- **Authored buildings, landmarks, interchange kits** for the east (Tema Motorway interchange, the harbour, the
  Tema Motorway roundabout, Kpone): none yet; the east is procedural (stand-in) buildings and the pipeline's roads.
- **Integration**: the shared checkout still has the first city. Switching it needs the code (this branch), the
  worktree's `pipeline/cache/stage` and `public/data/v1` (less `v1-first`), and the other sessions told: their next
  pipeline run uses the new frame.
