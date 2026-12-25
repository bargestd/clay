# Accra Flight: architecture

Status: **draft for approval** (planning phase, 7 Oct 2026). Numbers marked *est.* are estimates. M0 replaces them with measurements.

Companion documents: [PLAN.md](PLAN.md) (milestones, risks, questions), `PROGRESS.md` (from M0), `reference-notes.md`, `landmarks.md`.

---

## 1. Principles

1. **Aerial first.** Spend budget in this order: silhouettes and roof variety, road hierarchy, terrain shape, water and vegetation masses, atmosphere and light. Street-level detail is LOD0, near the camera only.
2. **Ship semantics, generate geometry.** The pipeline ships compact, typed feature data: footprints with tags, classes, graphs and rasters. Web Workers turn it into meshes at runtime.
3. **Semantics offline, geometry at runtime.**
   - Offline (pipeline): anything that needs city-wide context or robust computational geometry. That covers building typology, heights, plots and compound walls, junction polygons and road-surface inference. GEOS is robust there and time is free.
   - Runtime (workers): anything bulky or LOD-dependent. That covers meshes, roofs, facades, props and vegetation scatter.
4. **Deterministic.**
   - Every random choice draws from a stream seeded by the feature's stable key plus a purpose salt. The key is OSM `type/id`, or the Open Buildings plus code.
   - Python, TypeScript and Rust share the same hash, so a building looks identical across sessions, LODs and machines.
   - A `GEN_VERSION` stamp invalidates caches when generators change.
5. **Nothing heavy on the main thread.** The main thread handles input, simulation, streaming decisions, budgeted GPU uploads, rendering and the HUD. Everything else runs in workers with transferable buffers.
6. **Measure, don't assume.** At every milestone we run:
   - a performance overlay;
   - GPU timers per pass;
   - a fixed benchmark flight;
   - the bookmark screenshot harness.

   Technique choices that matter get A/B prototypes (§12).
7. **WebGL2 now, WebGPU-ready seams** (§8.9).

## 2. What we keep from the current viewer

Port study of `reference/accra-3d.html`:

| Aspect | Current viewer | Keep / change |
|---|---|---|
| Streaming | 500 m chunks (1,619 non-empty), sorted by distance, built in a 6–9 ms main-thread slice per frame | **Keep** the 500 m chunks and distance-first ordering. Move generation into workers. Add frustum- and velocity-aware priority. |
| Compact data | 491,187 footprints, 2.37 M vertices (4.8 per building) as int16 deltas in decimetres. 12.1 MB raw, 6.7 MB gzip, base64 in the HTML (9 MB). | **Keep** delta-encoded footprints with runtime extrusion. Add OSM id, tags and type per building. Ship as streamed binary packs, not inline base64. |
| Extrusion | ~11 µs per building in JS. Walls with UV = (metres along wall, metres above ground); earcut roofs. | **Keep** the metre-space facade UVs as the base for LOD1 shader facades and LOD0 layout. |
| Heights | u8 whole metres. Only 21,001 tagged; the rest guessed from area. | Replace with OSM, then the Open Buildings 2.5D raster, then a type-based guess (§5.3). |
| Ground | One 4096² canvas (≈5.4 m/px) with roads, drains and lagoons painted on | Replace with real road meshes (M4) and splatted land-cover materials (M3). |
| Terrain | 512² grid at 43 m, smoothed | Replace with the 30 m DEM, cleaned of building and tree bumps, plus a 40 km horizon ring (M3). |
| Georeferencing | Affine lat/lon fit. Footprints match OSM (median 0.42 m, 89% within 2 m; checked in M0). Some place labels sit on different OSM features than the landmark outlines (Jamestown Lighthouse label 380 m from the lighthouse way). | Rebuild with a proper projection (§4). Labels come from the same features as the geometry. |

## 3. Repository layout

```
BRIEF.md  ATTRIBUTION.md  README.md  package.json  vite.config.ts  tsconfig.json
.claude/launch.json            preview config (npm run dev)
index.html
src/
  main.ts                      boot, loading screen, quality detection
  core/                        loop, clock, config, quality presets, URL params, events
  geo/                         frame (geodetic <-> local), chunk/pack grid, bookmarks
  stream/                      streaming manager, pack cache, GPU upload scheduler, memory tracker
  workers/                     worker pool, job protocol, worker entry points
  gen/                         deterministic generators (TS): buildings, roofs, roads, walls, scatter
  wasm/                        TS bindings for the Rust kernels (crate lives in wasm/)
  render/                      renderer, materials, post chain, CSM, sky/clouds, terrain, water,
                               vegetation, night lights, LOD crossfade, GPU profiler
  flight/                      flight model, aircraft controller, collision, crash/respawn
  camera/                      chase, cockpit, flyby, orbit/free (debug), walk
  input/                       action map; keyboard/mouse, gamepad, touch
  ui/                          HUD, minimap, menus (teleport, settings, credits), perf overlay
  sim/                         traffic and pedestrians (M9)
  debug/                       benchmark flight, harness hooks, dev menu
wasm/accra-gen/                Rust crate -> wasm (skeleton/roofs, extrusion, polygon ops, road meshing)
pipeline/                      Python (uv) + Node scripts; cache/ is git-ignored; output -> public/data/
blender/                       headless Blender scripts -> public/models/*.glb
public/models/ public/textures/  shipped assets (KTX2, meshopt glTF)
tools/                         Playwright screenshot harness, benchmark runner, deploy script
docs/                          ARCHITECTURE, PLAN, PROGRESS, reference-notes, landmarks,
                               screens/<milestone>/, perf/, data-report.md
reference/                     accra-3d.html, accra-buildings/ (read-only)
```

## 4. World frame

- **Projection:** transverse Mercator centred on the city: `+proj=tmerc +lat_0=5.61 +lon_0=-0.22 +k=1 +ellps=WGS84`. Within the 40 km ring the scale error is under 2×10⁻⁵ (≤ 0.8 m at the ring edge). It's computed once in the pipeline (pyproj). The runtime only needs the inverse for HUD lat/lon and the sun.
- **Axes:** the pipeline uses (E, N, U) metres. Three.js uses X = E, Y = up, Z = −N, the same convention as the reference pipeline.
- **Heights:** metres above the EGM2008 geoid, which is the Copernicus DEM's datum and close enough to mean sea level. The sea is at y = 0.
- **Extents:**
  - Full detail is 5.52–5.70°N by 0.32–0.12°W: about 22.2 × 19.9 km, or 45 × 40 = 1,800 chunks.
  - With the proposed Weija extension to 0.40°W (PLAN §1): 31.0 × 19.9 km, or 62 × 40 chunks.
  - With the east (15 Oct 2026): the detailed city is two rectangles (`frame.py REGION`), the first city and the east
    from Nungua to Prampram and north to Afienya (0.13°W–0.12°E, the coast to 5.83°N). The grids cover their bounding
    box, 58 × 34 km (116 × 68 chunks, 29 × 17 packs; 337 packs hold data), whose south-west corner is the first city's,
    so its chunk and pack indices did not change. The box's north-west corner (beyond Madina and Adenta) holds no
    buildings or roads: it stays ring country. See `docs/worklog/east-session.md`.
  - The horizon ring is ±40 km around the origin (5.25–5.97°N, 0.58°W–0.14°E). It takes in the Akuapem ridge at Aburi, Weija, Kasoa, Tema and Sakumono.
- **Grids:** 500 m **chunks** are the unit of generation and LOD. 2 km **packs** (4 × 4 chunks) are the unit of download.
- **Precision:** coordinates stay within ±40 km, so float32 resolves about 4 mm. Geometry is stored chunk-local with per-mesh matrices. If cockpit views at the ring edge show jitter, we add camera-relative rendering.
- **Time:** Ghana is UTC+0 with no DST. Sun and moon directions come from takram's `getSunDirectionECEF` and `getMoonDirectionECEF` (astronomy-engine), rotated into local ENU with the `worldToECEFMatrix` built from Accra's east-north-up frame.

## 5. Offline pipeline (`pipeline/`)

The pipeline is reproducible, cached and deterministic. `npm run data` runs `uv run python -m pipeline <stage>…` (Python 3.12, uv-managed). Every source is pinned in `pipeline/sources.lock.json`: URL, date or version, size and checksum.

### 5.1 Sources and how we fetch them (all checked during planning: no keys, no paid services)

| Dataset | Access | Size for our area | Licence |
|---|---|---|---|
| OSM Ghana extract (Geofabrik) | `ghana-261006.osm.pbf`, already in `pipeline/cache/osm/` (MD5 verified) | 116 MB | ODbL |
| Google Open Buildings v3 polygons | S2 level-4 tile `0fd` (covers the box and most of the ring), `storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_4_gzip/0fd_buildings.csv.gz`; stream-filtered to the ring | 1.46 GB download, cached | CC BY 4.0 |
| Open Buildings 2.5D Temporal (2023) | Public GCS `open-buildings-temporal-data/v1`, manifest `0f_EPSG_32630_2023_06_30.json`. 6 tiles cover the box (8 with Weija), each 12.5 km at 0.5 m, 3 bands, tiled DEFLATE with overviews. We **range-read only the height and presence bands at the 1–2 m overview** (`/vsicurl`). | ~0.3–1 GB read (*est.*); full tiles are 1.55 GB each | CC BY 4.0 (dual ODbL; we choose CC BY) |
| Copernicus DEM GLO-30 | AWS open data COGs `Copernicus_DSM_COG_10_N05_00_W001_00_DEM`, `…N05_00_E000_00…` | 29.6 + 11.0 MB | Copernicus DEM licence (free, attribution) |
| ESA WorldCover 10 m 2021 v200 | AWS `esa-worldcover/v200/2021/map/…N03W003_Map.tif`, `…N03E000…` | 24.5 + 5.4 MB | CC BY 4.0 |
| Sentinel-2 L2A | Element84 Earth Search STAC (`sentinel-2-l2a`), public COGs, windowed reads. MGRS tiles 30NZM and 30NYM. 99 scenes with < 15% cloud since Nov 2023, mostly Dec–Feb. | ~0.5–1 GB read (*est.*) | Copernicus Sentinel data: credit "contains modified Copernicus Sentinel data" |
| GEBCO grid (M7, ocean depth colour) | Download | ~10 MB crop | Public domain, attribution |

Not used: FABDEM (CC BY-NC-SA, needs your approval) and Mapillary imagery (reference only). Google Maps is for looking only and nothing from it enters the repo.

### 5.2 Stages

1. **fetch:** download or range-read the sources into `pipeline/cache/` and write the lock file.
2. **osm:**
   - Read the ring bbox with pyosmium and assemble multipolygons.
   - Normalise tags (units, `;` lists, colours) and assign stable keys.
3. **buildings:**
   - Clean footprints: `make_valid`, deduplicate, drop slivers under 6 m², simplify at 0.1 m without breaking right angles, square corners within ±7°.
   - Open Buildings gap-fill: confidence ≥ 0.70 (tuned in M0), no intersection with an OSM footprint, area ≥ 8 m².
   - `building:part` outlines replace the parent's mass.
   - Exclude landmarks that get hand-built models.
   - Resolve heights (§5.3) and typology (§5.4).
4. **plots and walls:**
   - Polygonize the road network into city blocks.
   - In residential blocks, a Voronoi partition of footprint boundaries gives plot polygons.
   - Place walls on plot edges, with a gate on the edge facing the nearest road.
   - Mapped `barrier=wall` (45.6 km in the box) and `barrier=gate` win.
   - Output: wall polylines with gate positions, plus plot polygons for compound ground.
5. **roads:**
   - Build the road graph and detect junctions.
   - Default lanes and widths by class.
   - Generate junction polygons, roundabouts (`junction=roundabout`), ramps, and bridge decks by layer (`bridge`/`layer`).
   - Infer surfaces (§5.5), sidewalks and drain sides.
   - Place furniture from OSM nodes plus rules.
   - Build a directed lane graph for traffic.
6. **water and land cover:**
   - Build the coastline land/sea polygon, plus water bodies (lagoons, reservoir, rivers, drains) with types.
   - Reproject WorldCover to the local grid and overlay OSM `landuse`/`natural`/`leisure`. Output: a material class raster plus a distance-to-coast field.
7. **terrain:**
   - Mosaic the DEM and resample to the local grid.
   - Convert the surface model to bare earth:
     1. Mask buildings (dilated 5 m), WorldCover trees and water.
     2. Inpaint the masked cells (Laplacian).
     3. Run a progressive morphological filter, then smooth gently.
   - Hydro-flatten: the sea at 0 m with a beach slope, and lagoons and the reservoir at their shoreline level.
   - Flatten the Kotoka runway along its OSM geometry (aerodrome elevation 62 m).
   - Output: 30 m full-detail and 90 m ring heightmaps.
   - Coast field (added in the M3 completion pass): 15.6 m, signed distance to a smooth waterline and to the coastal
     bluffs' mid-height line, with the bluffs' top and toe heights. The runtime reshapes the ground near the sea from it
     (a smooth beach, steep bluff faces) in the same height function the GPU and the CPU samplers share, since neither
     a smooth waterline nor a 10 m bank fits a 31 m grid.
8. **sentinel:**
   - Query the STAC catalogue for dry-season scenes. Mask each scene with SCL (cloud, shadow and cirrus out).
   - Take the per-pixel median of B04/B03/B02 (+B08) and colour-balance to sRGB with dark-object subtraction for harmattan haze.
   - Output: 10 m macro colour for the box, 40 m for the ring.
9. **ring carpet:** from the 2.5D rasters, build built-up coverage and mean height at 40 m for the horizon ring, so the edge of the detail area isn't a cliff.
10. **pack:**
    - Write the chunk sections into 2 km packs (§6.1), plus the manifest, rasters, places, landmarks and bookmarks.
    - Write `docs/data-report.md`: counts, heights by source, surfaces by source, bytes per layer.

### 5.3 Heights (reported per source, as the brief asks)

The first available source wins:

1. **OSM.** `height`/`building:height` (58 in the box), or `building:levels` (29,713) × storey height by type, plus `roof:levels` and `min_height`.
2. **Open Buildings 2.5D (2023).** A high percentile (p75) of `building_height` inside the footprint, eroded by 1 m, where `building_presence ≥ 0.5`. The raster's effective resolution is about 4 m and its MAE is 1.5 m, evaluated only outside Africa and capped at 100 m. So we **calibrate it against the 29.7k OSM buildings with level tags**: fit a linear correction and report the residual MAE.
3. **Type and area guess.** A deterministic draw from per-type storey ranges, as in the reference pipeline's `TYPE_RULES`.

Landmarks and known towers get explicit overrides in `pipeline/overrides.yaml`.

### 5.4 Building typology (feeds M5)

Each building gets a type code from a rule cascade:

- OSM tags: `building`, `amenity`, `shop`, `religion`, `building:material`.
- Footprint shape: area, rectangularity, compactness, aspect, vertex count, courtyard detection.
- Context: the containing `landuse`, nearest road class and distance, building density within 50 m, and named districts such as Airport City, Ridge and Cantonments for towers.

Types (built in M5, `typology.py`, 25 codes): compound house, bungalow, villa, 2–4-storey block, mixed-use with shops, unfinished-upper-floor, kiosk/container, hut, shed, warehouse/industrial, church, mosque, school, hospital, hotel, glass tower, mid-rise, retail, civic, market, fuel canopy, carport, construction, stadium, transport.

Besides the type, the stage writes a district profile (informal, commercial, planned, estate, industrial, sparse: from built coverage within ~100 m, mean footprint and land use), the outer-ring edge that faces the nearest street, the edges shared with a neighbour (party walls), and a wall and a roof colour index from a greedy colouring of the graph of buildings within 3 m, so no two neighbours share both (checked and reported). Guessed heights are refined from the known heights around them.

OSM shows why context matters. 230k of the 260k building ways are `building=yes`, and landmarks are mis-tagged (World Trade Centre `hut`, the Octagon `shed`).

### 5.5 Road surfaces (feeds M4)

87% of residential ways in the box have no `surface` tag. Majors are mostly tagged asphalt.

We sample the Sentinel-2 composite along each untagged centreline (median R, G, B and NIR, brightness, a redness ratio, and contrast against the 30 m neighbourhood). A small classifier (logistic regression) is **trained on the OSM-tagged roads**: about 4.4k paved and 1.2k unpaved among residential, service, unclassified and tertiary ways.

- Accuracy is reported on held-out tagged roads.
- Where the signal is weak, rules decide: class, neighbourhood density, distance to an arterial.
- Paved roads then get a deterministic condition: fresh, worn, patched or potholed.

## 6. Data formats (`public/data/v1/`)

### 6.1 Packs (2 km × 2 km, binary)

- **Header:** `ACRP` magic, version, `GEN_VERSION`, pack coordinates, and a section table per chunk and layer.
- **Encoding:**
  - Columnar layout.
  - Coordinates are zigzag-varint deltas in 2 cm units from the chunk origin.
  - Attributes are packed u8/u16 columns.
  - Keys are delta-coded OSM ids (or OB plus codes) and hashed into seeds at runtime.
  - Each pack has its own string table.
- **Compression:** decided in M0 by measurement. Candidates: gzip via native `DecompressionStream`, zstd in wasm, or the meshopt codec plus gzip.
- **Layers per chunk:**
  - **BLDG:** rings (with holes), type, roof shape and colour, material, levels, height and min-height (dm), flags for footprint and height source, part and landmark. M5 adds optional columns: typology code, flags (shopfront, courtyard, corner), street-facing edge, nearest-street distance, district profile, wall and roof colour indices, party-wall mask (u16).
  - **PLOT/WALL:** plot polygons, wall polylines, gates.
  - **ROAD:** centrelines with class, surface and condition, lanes, width, layer, and flags (oneway, bridge, tunnel, lit, sidewalk L/R, drain L/R). Also junction polygons, plus global node ids so the graph connects across chunks.
  - **AREA:** water, land use, leisure and `natural` polygons, clipped.
  - **POI:** typed points (signals, crossings, lamps, bus stops, trees, fuel, worship, signs) with orientation.
- **Manifest:** frame, extents, pack index (bytes, hashes), source lock and attribution strings.

### 6.2 Rasters

- Heightmaps: u16 in 2 cm steps from −50 m (covers up to 1,260 m), delta-coded per row as lo/hi byte planes, gzip
  (2.1 MB for the 31.25 m detail and the 62.5 m ring; M3). Whole grids rather than 512² tiles: they fit in GPU memory.
- Material class: R8 at 10 m, class in the low nibble and building coverage in the high one (M3).
- Macro colour: KTX2 (ETC1S), transcoded to BC7, ASTC or ETC2 per device; half-resolution variants for Low (M3).
- Ring carpet: R8 coverage and R8 height.

### 6.3 Models and textures

- **Models:** glTF 2.0 with `EXT_meshopt_compression` and `KHR_texture_basisu`, built by `blender/` scripts and post-processed with gltf-transform.
- **Textures:** KTX2 array textures: ground detail, road surfaces, facade trim sheets, weathering masks, water normals. Sources are CC0 (ambientCG, Poly Haven, Kenney, Quaternius) plus Blender bakes.

### 6.4 Data sizes (*est.*, validated in M0 and reported in `data-report.md`)

| Data | Basis | Raw | Shipped |
|---|---|---|---|
| Buildings, box (≈490k: 277k OSM + ≈214k Open Buildings) | 4.8–5.3 vertices each; ~9 B attributes | 11–13 MB | 5–7 MB |
| + Weija extension (+66k OSM, plus OB gap-fill) | | +3 MB | +1.5 MB |
| Plots and walls (generated) | | 6–10 MB | 3–5 MB |
| Roads: 6,600 km, 255k nodes, 41k ways, junction polygons, lane graph | | 4–6 MB | 2–3 MB |
| Areas and POIs (water 613, land use ~950, trees 6.6k, bus stops 2.4k…) | | 2–3 MB | 1–1.5 MB |
| Terrain: 30 m box + 90 m ring | 0.6 M + 0.8 M samples | 2.8 MB | ~1.5 MB |
| Land cover: 10 m box + 40 m ring | | 8.4 MB | ~1.5 MB |
| Sentinel macro colour: 10 m box + 40 m ring | | 25 MB RGB | 4–6 MB KTX2 |
| Ring carpet (40 m) | | 8 MB | 1–2 MB |
| Models: aircraft, 5 vehicles, pedestrians (VAT), 11 landmarks, props, trees, canoes | | | 15–25 MB |
| Textures: ground, roads, facades, water, clouds | | | 15–25 MB |
| JS + wasm | | | ~1 MB gzip |
| **Total deployed** | | | **~55–80 MB** |
| **Initial download to "flyable"** | JS, aircraft, terrain base, packs around the start, low mips first | | **≤ 10 MB High, ≤ 6 MB Low** |

## 7. Runtime

### 7.1 Threads

```mermaid
flowchart LR
  subgraph MT [Main thread]
    IN[input] --> SIM[flight sim 120 Hz] --> CAM[cameras]
    CAM --> STR[streaming manager 4 Hz]
    STR --> UP[GPU upload scheduler<br/>byte budget per frame]
    UP --> R[render + post] --> HUD[HUD and overlay]
  end
  subgraph WK [Worker pool, 2 to 6 workers]
    F[fetch + decompress packs] --> P[parse sections]
    P --> G[generate chunk geometry per LOD<br/>TS or Rust/wasm kernels]
    G --> B[collision BVH per chunk]
  end
  STR -->|jobs with priority and cancel| F
  G -->|transferable buffers| UP
  B -->|serialized BVH| SIM
  CACHE[(Cache Storage<br/>packs)] <--> F
```

- **Worker pool:** `clamp(hardwareConcurrency − 2, 2, 6)` module workers, each with its own wasm instance. No SharedArrayBuffer: that needs COOP/COEP headers, which GitHub Pages can't set.
- **Job protocol:** typed messages, results as transferable `ArrayBuffer`s.
  - Job key: `(chunk, lod, layer, GEN_VERSION)`.
  - Priority: distance, in-frustum, and time-to-arrival along the velocity vector.
  - Stale jobs are cancelled.
  - Results are geometry blobs: quantised interleaved vertices, indices, draw ranges and instance buffers.

### 7.2 Streaming

- The desired set per LOD ring is recomputed at 4 Hz from the camera position **and a prefetch cone along the velocity vector**. The look-ahead is about 8 s, so ~800 m at 100 m/s, widened by turn rate.
- Eviction uses hysteresis.
- Decompressed packs sit in an LRU cache, and raw packs persist in Cache Storage. Meshes are cheaper to regenerate than to store.
- At the brief's top-speed case (100 m/s), LOD0 needs about 100–600 new buildings per second and LOD1 about 500–3,000. At the targets in §7.5 that's under 0.5 worker-seconds per second.

### 7.3 GPU uploads and memory

- **Upload budget:** a per-frame byte cap (`Quality.uploadMB`: High 3 MB, Low 1 MB) and a cap on new geometries per
  frame. Every chunk layer stages its result (12 Oct 2026): its meshes are built when the result arrives, their vertex
  buffers go to the GPU a few a frame within the cap (one buffer at least, so no single buffer should be larger than
  the cap), and the meshes are shown when all of it is there. A chunk's size therefore sets how many frames it takes
  to appear, never how long a frame is. Index buffers go up with the first draw and are counted in that frame.
- **Allocation:** preallocated or pooled buffers, either BatchedMesh or merged geometry, chosen by A/B in M0. This avoids allocation churn.
- **Fade-in:** new content uploads hidden and fades in.
- **Shader warm-up:** all materials compile at load (`compileAsync` plus warm-up), so streaming never triggers a compile.
- **Memory tracker:** wraps every geometry and texture allocation to give the GPU memory estimate shown in the overlay.

### 7.4 LOD

| LOD | Range (High) | Buildings | Other layers |
|---|---|---|---|
| LOD0 | ≤ 400 m | Full detail: window reveals, balconies, burglar bars, AC units, shutters, rooftop clutter, compound walls with gates | Road furniture, kerbs, drains, props, full-mesh trees, pedestrians |
| Authored LOD0 (High, Ultra) | ≤ 800 m / 1.2 km | Authored buildings (§7.5.1): real mullions, frames, reveals, slab edges, fins, rails, plant; glass with interior mapping | |
| Authored shell | to the building radius | Same massing and runs as flat planes, rhythm in the shader; never a generic box | |
| LOD1 | ≤ 2 km | Shader facades (trim sheets and weathering), real roofs, merged per chunk | Road meshes and markings, impostor trees, traffic |
| LOD2 | beyond | Merged blocks or impostors (A/B in M5) | Terrain and land cover, far traffic as flowing lights |
| Ring | 20–40 km | Built-up carpet (coverage and height) | Low-res terrain, land cover, water |

- Transitions use a **screen-door dithered crossfade** over ~0.5 s, resolved by TAA, with hysteresis. At cruise altitude the LOD1/LOD2 boundary is beyond the fog's half-distance, so nothing visibly pops.
- Radii scale per quality preset (§8.8) and adaptively with density: dense chunks such as Jamestown or Nima shrink the LOD0 radius.

### 7.5 Generators

**Buildings** (worker, wasm kernels where they win):

1. Footprint prep: orientation, dominant axes, edge classes such as street-facing.
2. Roof:
   - A straight skeleton gives hipped roofs. Gabled roofs project the skeleton's ridge ends onto the shorter end edges. Pyramidal, skillion and dome are separate builders.
   - Flat roofs get parapets.
   - The tagged `roof:shape` and `roof:colour` always win.
3. Walls with storey and bay layout.
4. LOD0 facade instances and rooftop clutter (bulkheads, water tanks on stands, dishes, AC units, solar panels) as instanced props.
5. Materials and variety:
   - Colour is picked from palettes keyed by type, with a **neighbour-aware rule**: no two adjacent buildings share wall colour and roof variant.
   - Weathering masks: rain streaks under windows, laterite dust near the ground.

Targets: LOD1 under 40 µs per building in wasm; LOD0 under 0.8 ms per building.

**Roof kernel as built (M5).** `wasm/accra-gen/src/skeleton.rs` is a weighted straight skeleton: every wavefront edge has a speed, and speed 0 is a vertical wall, which is how gables come out of the same machinery as hips. Topology changes are handled ring by ring: after an event the affected ring is advanced to the event time, coincident vertices are merged, zero-width spikes cancelled and parallel neighbours of different speed resolved, so the simultaneous events of rectangles, squares and symmetric plans need no special cases. `roof.rs` turns faces into meshes (eaves, capped hips, flat tops, courtyards, parapets, mono-pitch) and `lib.rs` exposes it as `BuildingMesher`. Validated on all 913,895 shipped footprints (`docs/perf/2026-10-08-M5-roofcheck.txt`): 1 raw skeleton failure, 0 flat fallbacks.

**Roof robustness** (all permissively licensed straight-skeleton libraries we found are fragile, and the robust ones are GPL; see §11):

- Our own skeleton in Rust: wavefront propagation with exact predicates and epsilon-merged events.
- Per-building fallback chain: skeleton, then OBB-based hip or gable, then flat roof with parapet.
- A validation tool runs every footprint in the city and reports the fallback rate. Target: under 0.5%.

**Other generators** follow the same pattern: deterministic, seeded and LOD-aware. They cover roads, walls, stadium bowls and other landmark generators, and vegetation scatter.

#### 7.5.1 Authored buildings (M5 Track B, High and Ultra; added 8 Oct 2026)

The brief now asks for buildings faithful to the real ones on High and Ultra (Spider-Man / GTA level), street by
street. Procedural rules cannot get a specific building right, so those buildings are **authored**: one typed spec per
building, written by looking at reference, turned into geometry by a generator in the workers.

- **Where things live.** Specs: `src/hero/areas/<street>.ts` (TypeScript, so a typo fails the typecheck), each area
  with its local-metre bounds; `src/hero/index.ts` lists the areas and imports them lazily in the workers. Generator:
  `src/gen/hero/`. Materials: `src/render/heroMaterial.ts`. Per street, `docs/hero/<street>/` holds the inventory
  (`tools/hero/inventory.py`: every shipped building in the area with tags, height source and look-only links), the
  reference notes with links, and the status and screenshots of each building.
- **Matching.** A spec's `id` is the pack's building id: `w<osm way>`, `r<relation>`, `p<building:part>`, or
  `ob<Open Buildings key>` where OSM has no footprint. The footprint always comes from the pack (OSM or Open Buildings);
  specs only transform it (insets, cantilevers, rounded or chamfered corners, tiers). Nothing is traced from imagery.
- **Spec.** Floors and storey heights (counted from reference; they override the height raster), tiers (floor range,
  inset or outset, own facade), a facade system per side (selected by compass direction, run index or "front"): curtain
  wall (module, mullion size and colour, glass tint, spandrel bands, fins), punched windows (module, window size, sill,
  reveal, frame, surround, wall material), concrete frame with recessed infill, ribbon windows, solid cladding panels,
  balconies and railings, sunshades; ground floor (lobby glazing, columns, canopy, shopfronts); roof (parapet, plant
  rooms and screens, crown, mast, helipad); extras (canopies, signs without brands, external stairs). A `custom` hook
  names a hand-written part generator for features no system covers; free-form landmarks are Blender Python glTF
  models placed by id.
- **Runs, not edges.** The footprint's outer ring is split into runs at corners sharper than about 25°; along a run
  the facade module is laid out by arc length and the run is resampled at the module's mullion points, so curved
  facades come out faceted at the real panel size (as built), not at the OSM vertex spacing.
- **Geometry.** LOD0 (within `heroLod0Radius`, about 800 m on High, 1.2 km on Ultra): real mullions and transoms, glass
  set back behind them, punched windows with reveals, frames and sills, slab edges, fins, balcony slabs and rails,
  parapets, plant rooms, canopies. Shell (out to the building streaming radius): the same tiers and runs as flat
  planes with the module and floor rhythm drawn by the shader. Both are merged per chunk in two draws (opaque and
  glass); the chunk swaps shell for detail with the dithered crossfade. The silhouette is identical at both levels,
  so nothing faithful is lost at distance.
- **Format and streaming (12 Oct 2026).** Every face of an authored building is flat with one colour and surface, so
  a face is one 72-byte record (four corners about the chunk's centre, the uv at two of them, colour, surface values)
  drawn as an instance of a unit quad; the vertex shader picks the corner and derives the normal
  (`src/gen/hero/out.ts`, `src/render/heroMaterial.ts`, `Quality.heroPack`). Four vertices and six indices took 152
  bytes. The small parts (mullions, frames, sills, rails) are a layer of their own (`hdetail`), built and held only
  for the chunks within about `heroDetailR` of the camera, where they can be seen; the opaque surfaces and the glass
  come with the building job as before.
- **Integration.** The building job of a chunk returns the procedural mesh with the authored buildings left out, plus
  the authored meshes, so no building is ever missing or doubled. Authored buildings are excluded from LOD2 blocks,
  compound-wall generation keeps clear of them, and the rooftop clutter skips them (their roofs are authored).
- **Materials.** Glass: environment reflection with Fresnel, tint, slight per-pane variation, and interior mapping
  (a room box per pane: floor, ceiling with light panels, side and back walls, blinds at random heights, some rooms
  dark; lit rooms at night). Opaque: physically based with per-vertex roughness and metalness, CC0 detail textures for
  concrete, render and cladding, edge wear and rain streaks below slab edges and sills.
- **Presets.** `Quality.hero` is on for High and Ultra, off for Low and Medium (`?hero=0|1` overrides); Track A covers
  every building without a spec and everything on Low and Medium.
- **Pitched roofs and the kernel** (added 9 Oct). A spec with `procedural` hands the building to the Track A kernel
  with authored roof shape, pitch, colours and height (villas, courtyard ranges: its straight skeleton handles any plan,
  courtyards included). With `procedural.roofOnly` the kernel draws only the roof and the spec's skin draws the walls
  under it (authored facades under hip roofs on L, T and U plans); `roof.hip` is a lighter hip over the outline's
  oriented rectangle for plain rectangular blocks. The authored walls follow the outer ring only, so courtyard buildings
  stay fully procedural.

### 7.6 WASM

- **Crate:** `wasm/accra-gen` in Rust 1.95 (installed), built with `wasm32-unknown-unknown`, `+simd128` and wasm-bindgen. It's loaded once per worker.
- **Kernels:**
  - straight skeleton and roof meshing;
  - extrusion and facade layout;
  - polygon offset and clip (`i_overlay`, MIT/Apache-2.0);
  - road ribbon and junction meshing.
- Every kernel has a TS reference version, used for the A/B speed test and as a fallback.
- C++ via Emscripten is possible, but emsdk isn't installed and Rust's tooling is already here.

### 7.7 Collision

- **Terrain:** analytic bicubic sample of the same heightmap the GPU uses, plus the same coast model.
- **Buildings:** a per-chunk `three-mesh-bvh` BVH over LOD1 collision meshes. It's built in the worker and serialized across.
- **Water:** a plane per water body.
- **Aircraft:** a small set of capsules (fuselage, wings, tail), swept along each physics step. A crash triggers the crash effect, then respawn.
- The same BVHs serve camera collision, walk mode and landmark-callout occlusion.

### 7.8 Flight, cameras, input, HUD

- **Flight model:**
  - 6-DOF rigid body at a fixed 120 Hz with render interpolation.
  - Lift curve CL(α) with post-stall drop and hysteresis; drag CD₀ + k·CL² plus flap and gear increments.
  - Side force from sideslip, control and damping derivatives scaled by dynamic pressure.
  - Propeller thrust from power and advance ratio, with a static-thrust cap.
  - Ground effect (McCormick induced-drag factor).
  - Gear: spring-damper contacts with tyre friction, brakes and nosewheel steering.
  - Tuned to a generic C172-class aircraft.
  - **Easy mode:** auto-level, alpha limiter (no stall), auto-coordination. **Sim mode:** raw.
- **Cameras:**
  - chase: critically damped spring with speed-dependent distance and FOV;
  - cockpit: rendered in its own near-plane pass;
  - cinematic flyby;
  - orbit/free camera (M0): orbit around the GPU-picked point under the cursor, grab-pan, zoom-to-cursor, look, double-click fly-to, touch pinch/twist/tilt, plus keyboard flying with altitude-scaled speed;
  - **walk mode:** on foot, 1.6 m eye height, building collision.
- **Input:** an action map (pitch, roll, yaw, throttle, flaps, brakes, camera, look, menu) fed by three providers:
  - keyboard and mouse;
  - gamepad (Gamepad API, standard mapping, dead zones and curves);
  - touch: virtual stick, throttle slider and buttons.
- **HUD:** DOM plus Canvas2D overlay at 30 Hz.
  - Airspeed and vertical speed; altitude above sea level and above ground; heading tape; throttle.
  - Minimap from road and water vectors, cached as raster tiles.
  - Current area name, from place polygons and nodes.
  - Landmark callouts, with occlusion test and cooldown.
  - A menu with teleport (bookmarks and landmark search, replacing the fly-to dropdown), settings and credits.

## 8. Rendering

### 8.1 Renderer and depth

- `WebGLRenderer` on WebGL2, with half-float HDR targets and sRGB output. Tone mapping happens in the post chain.
- **Depth precision** has to cover 0.1 m (cockpit) to 80 km (horizon).
  - Plan: reversed-Z via `EXT_clip_control` where supported, logarithmic depth elsewhere, and the cockpit in a separate near pass.
  - It has to work with N8AO, takram's aerial perspective and CSM. The M1–M2 prototype decides.

### 8.2 Materials

- A small set of **uber-materials**: terrain, facade, roof, road, water, vegetation, props, vehicles/characters, and emissive/night.
- They extend Three's PBR chunks (`onBeforeCompile` or a `ShaderMaterial` assembled from chunks) and take quality `defines`.
- Material layers live in texture arrays. Variation is per instance or per vertex.
- All material code sits in `src/render/materials/`, the one place to port to TSL later.

### 8.3 Lighting and shadows

- takram `SunDirectionalLight` (sun radiance from the transmittance LUT) plus `SkyLightProbe` (SH sky irradiance), so forward PBR and shadows work. This is takram's "light-source" mode.
- **Three's CSM** (`three/addons/csm/CSM.js`):
  - 3–4 cascades, plus an optional half-resolution far cascade out to about 3 km, so aerial views keep street-canyon shadows.
  - Cascade layout is tuned by altitude.
  - Shadow casters are LOD1 proxies; small LOD0 details don't cast.
- **Cloud shadows:** takram's Beer shadow map, or a projected coverage map on Low.
- *As built (lighting task, 8 Oct 2026, `src/render/lighting/`, on High and Ultra):* three r186's `SunLight` instead of the
  CSM addon (one light, cascades in one depth atlas, read by the built-in chunks, so no per-material setup), extended
  to N cascades with height-driven splits, per-cascade offsets and staggered far-cascade updates (the city is static).
  Small casters only in the two nearest cascades. Reflection probes per 400 m cell for the authored glass; night light
  pools as screen-space light volumes.

### 8.4 Sky, atmosphere, clouds and time of day

- **Sky:** takram `SkyMaterial` (Bruneton precomputed scattering, LUTs generated at runtime by `PrecomputedTexturesGenerator`) plus `StarsMaterial`. Sun and moon follow the real time for Accra.
- **Aerial perspective:** `AerialPerspectiveEffect`.
- **Clouds:** `CloudsEffect` with tropical cumulus, plus storm cells for rain. You can fly through them, and they cast shadows. On Low they fall back to layered impostor clouds.
  - The takram packages are MIT, React is an optional peer, and there are vanilla and WebGPU entry points.
  - Their own measurements show a mobile device at only 36–53 fps even on the Low preset, so phones get the fallback.
  - Their default noise textures are fetched from GitHub. We audit their licences and self-host them, or generate them with the procedural generators the library ships.
- **Presets:**

  | Preset | Setting |
  |---|---|
  | dawn | 06:00 |
  | noon | 12:30 |
  | golden hour | 17:30 |
  | night | 21:00 |
  | rain | overcast, storm cells, wet surfaces, rain streaks |
  | harmattan | high aerosol turbidity, warm dust tint, 2–5 km visibility, muted sun |

  A time-of-day slider and a date picker sit on top. Each preset carries its own colour grade.

### 8.5 Post-processing chain (pmndrs `postprocessing` 6.39)

RenderPass (MRT colour, normal, velocity) → **AO** (N8AO or GTAO) → **Clouds + AerialPerspective** → SSR (Ultra) → **Bloom** → tone mapping (AgX/ACES, chosen on screenshots) + LUT grade → **SMAA or TAA** → optional camera motion blur (High/Ultra) → output.

- pmndrs has no TAA. If TAA wins the A/B, we write it: jittered projection, velocity buffer, YCoCg neighbourhood clamp, history rejection on camera cuts. Spiderbench shows the same approach (studied, not copied).
- The pass order is validated in M2. AO has to apply before the aerial perspective.
- *As built (lighting task, 8 Oct 2026):* RenderPass (half float, stencil cleared each frame for the drains) → night
  light pools → SSR (Ultra) → N8AO → grade (exposure, white balance, ACES, look; bloom at night) → FXAA. FXAA won the
  AA A/B in this chain (MSAA's depth resolve for the AO costs ~3 ms through ANGLE/Metal, SMAA ~6 ms more); TAA stays an
  M2 A/B. AO runs only below ~600 m above the ground.

### 8.6 Night

- **Windows:** seeded per-building occupancy and colour temperature in the facade shader.
- **Streetlights:** instanced emissive heads, plus **projected light pools** (additive decals) on roads instead of hundreds of real lights.
- **Vehicles:** headlight and tail sprites plus road pools.
- **Air:** city glow in the aerial-perspective haze; bloom.
- **Aircraft:** navigation, strobe and landing lights (M1).

### 8.7 Water, vegetation, traffic

- **Water (M7):**
  - Ocean waves: Gerstner or FFT, decided by A/B, with distance LOD.
  - Colour by depth (GEBCO plus a distance-to-coast proxy). Shore break and foam from the coast distance field. Wet-sand band.
  - Reflections from the environment, plus SSR on Ultra.
  - Lagoon, wetland, channel (flow along the waterway direction) and reservoir variants.
- **Vegetation (M8):** instanced species meshes near, billboards or octahedral impostors far (A/B), vertex wind, and harmattan/rainy tint.
- **Traffic (M9):** simulated in a worker near the camera, instanced vehicles with LODs, and shader-animated light flows on far major roads.
- **People:** Adam (`adam/`, Adam) is the single source of truth for every human character and every part
  of one (Kobina, 6 Dec 2026: "clay human is the single source of truth for all things game human characters. Point
  blank!"). The game draws them from Adam's packs with Adam's own code imported as it is, adding only its
  skinning from the simulation's snapshot, instancing, levels, streaming and `Quality` fields round it; nothing of a
  person's look or behaviour is re-implemented in the game. The rule in full: `CLAUDE.md`, "Adam is the single
  source of truth for people".

### 8.8 Quality presets (starting values, tuned by benchmark data)

| | Low (phone) | Medium (iGPU) | High (default) | Ultra (dGPU) |
|---|---|---|---|---|
| Render scale | 0.65–0.75, DPR ≤ 2 | 0.85 | 1.0 | 1.0 |
| LOD0 / LOD1 radius | 150 m / 0.8 km | 250 m / 1.5 km | 400 m / 2 km | 600 m / 3 km |
| Far view | 10 km + fog | 20 km | 40 km | 40 km |
| Shadows | 1 × 1024 | CSM 2 × 2048 | CSM 3 × 2048 + far | CSM 4 × 4096 + far |
| AO | off (baked vertex AO) | half-res, few samples | half-res | full-res |
| AA | SMAA low | SMAA | TAA or SMAA (A/B) | TAA |
| Clouds | layered impostors | takram Low + temporal upscale | takram High | takram Ultra + light shafts |
| SSR / SSGI | off | off | off | on |
| Vegetation / traffic / pedestrians | 0.4 / 150 / 100 | 0.7 / 300 / 300 | 1.0 / 600 / 600 | 1.0 / 1000 / 1000 |
| Workers | 2 | 3 | 4 | 6 |

Any single field can be overridden from the URL (`?q=high&qset=ao:0,shadowRes:1024`) for GPU ablation tests. Spiderbench uses the same idea.

### 8.9 WebGPU path

The three.js WebGPU renderer needs TSL node materials. pmndrs `postprocessing`, N8AO and Three's CSM are WebGL-only today, so we don't target WebGPU yet. To keep the door open:

- data and generation are renderer-agnostic buffers;
- GLSL is confined to `render/materials` and `render/post`;
- takram ships a `webgpu` entry point;
- Three has `CSMShadowNode`.

A later port replaces those two folders.

## 9. Tooling

- **Performance overlay:**
  - fps and 1% low (mean of the slowest 1% of frame times over 10 s), plus a frame-time graph;
  - draw calls and triangles summed over all passes, shadows included;
  - estimated GPU memory from the tracker; JS heap;
  - chunks loaded per LOD, worker queue depth and job latency, upload bytes per frame;
  - GPU ms per pass via `EXT_disjoint_timer_query_webgl2` where the browser exposes it.
- **Benchmark flight:** `?bench=cbd-ring-airport&q=high`.
  - Fixed spline: Makola/CBD → Kwame Nkrumah Circle → Ring Road Central/East → Liberation Road → Airport City.
  - 150 m above ground at 70 m/s, about 10 km and 145 s.
  - Logs avg/p50/p99 frame time, 1% low, frames over 33 ms, draw calls, triangles, memory and streaming stats to `docs/perf/<date>-<milestone>-<preset>.json`, plus a summary row in PROGRESS.md.
- **Screenshot harness** (`npm run shots -- M0`):
  - Playwright Chromium with GPU (Metal ANGLE; headed if headless can't use the GPU).
  - For each bookmark in `src/geo/bookmarks.json`: an overview at 600 m and a low pass at 60–120 m.
  - Waits for `window.__accra.idle()`: queues empty, fades done, TAA settled.
  - Writes 1600×900 JPEGs at q85 (~250 KB each, ~7 MB per milestone) to `docs/screens/<milestone>/`.
  - Each milestone is shot at a fixed time of day, plus extra presets from M2.
- **Visual checks while building:** the Claude Code preview browser (`.claude/launch.json` → `npm run dev`), from the aircraft's point of view.
- **Deploy:** `npm run deploy` runs the build, copies `public/data`, and publishes to Cloudflare Pages (`wrangler pages deploy`) or GitHub Pages (`gh-pages`), depending on your choice (PLAN §1). Nothing needs special headers.

## 10. Performance budgets

> **Amended 11 Oct 2026 (Kobina):** the target is now **120 fps on 120 Hz screens and 60 fps on 60 Hz screens, at
> every preset**; 60 fps is the floor. The frame-time targets and benchmark gates below are replaced by the ones in
> `.claude/skills/perf-gate/references/budgets.md` (the numbers themselves: `.claude/skills/perf-gate/budgets.json`,
> checked by `node .claude/skills/perf-gate/scripts/gate.mjs`). The scene budgets below still hold, except that the
> main-thread and upload budgets halve at 120 fps. Every change to the game goes through the `perf-gate` skill
> (`CLAUDE.md`).

**Targets** (from the brief):

- 60 fps at 1080p on **Medium** on an M1 / Iris Xe-class laptop; on **High** on a desktop-class GPU (Apple M-series Pro or
  Max, mid-range discrete), since High now carries the faithful authored buildings (brief amended 8 Oct 2026).
- 30 fps on **Low** on a mid-range phone.
- Flyable within 10 s on broadband.
- **No frame over 33 ms while streaming at top speed.**

My machine is an **M3 Pro (14-core GPU), roughly 2× an M1's GPU**. So budgets are set in GPU milliseconds with a 2.2× factor (≤ 6.5 ms here ≈ ≤ 14 ms on M1). Validation on a real M1/Iris Xe and a phone happens at milestone ends.

**GPU frame budget, High, 1080p, M1-class (*est.*, refined by the M2 prototypes):**

| Pass | ms |
|---|---|
| Shadows (CSM) | 2.5 |
| Opaque scene | 5.0 |
| AO | 1.5 |
| Clouds | 2.5 |
| Sky + aerial perspective | 1.0 |
| Bloom | 0.6 |
| AA | 0.5 |
| Tone map + grade + UI | 0.4 |
| **Total** | **14.0** |

**Scene budgets:**

| Budget | High | Low |
|---|---|---|
| Draw calls, all passes | ≤ 1,200 | ≤ 350 |
| Triangles, main pass | ≤ 4 M | ≤ 1 M |
| Triangles, shadow passes | ≤ 2 M | ≤ 0.3 M |
| GPU memory | ≤ 1.2 GB | ≤ 450 MB (iOS Safari tab limits) |
| JS heap | ≤ 500 MB | ≤ 250 MB |
| CPU main thread | ≤ 8 ms (render submission ≤ 6) | ≤ 16 ms |
| Upload per frame | ≤ 4 MB | ≤ 1 MB |
| Worker job size | ≤ 50 ms per job | ≤ 50 ms per job |
| Initial download to flyable | ≤ 10 MB | ≤ 6 MB |
| Time to flyable (25 Mbit/s, 40 ms RTT; measured by the harness with throttling) | ≤ 10 s | ≤ 10 s |

Benchmark gates every milestone:

- **On this machine:** High GPU frame time ≤ 6.5 ms (≈ 14 ms on M1) and main-thread CPU ≤ 8 ms.
- **On target hardware, when available:** High ≥ 60 fps average with 1% low ≥ 45; Low ≥ 30 fps on the phone.
- **Everywhere:** **0 frames over 33 ms after the first 2 s**.

Any regression against the previous milestone is reported to you before moving on.

## 11. Licensing and attribution

- **OSM (ODbL).** Our packs are a *derivative database* that we use publicly, so **the shipped `public/data` must be offered under ODbL**. The code can use any licence you choose.
- **Credits** carried by `ATTRIBUTION.md` and the in-game credits screen:
  - © OpenStreetMap contributors;
  - Google Open Buildings v3 and 2.5D Temporal (CC BY 4.0);
  - Copernicus DEM GLO-30 (© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA);
  - ESA WorldCover 2021 (CC BY 4.0);
  - "contains modified Copernicus Sentinel data 2023–2026";
  - GEBCO;
  - CC0 asset libraries (credited even though they don't require it);
  - npm dependencies (MIT, Zlib, ISC).
- **No GPL code ships.** CGAL's Straight_skeleton_2 (used by the `straight-skeleton` npm v3 and `@matthewjacobson/str8` wasm builds) and the Rust `straight-skeleton` and `surfer2` crates are GPL. StrandedKitty's pure-TS v1 (MIT) is a usable reference.
- **No spiderbench code, shaders or assets** (view-only licence). We study its approach only.
  (Not kept to: some of it is in the game, listed under "spiderbench" in `ATTRIBUTION.md`, and has to go or be allowed in
  writing before the game is published. Found on 25 Dec 2026.)
- **No Google imagery** in the repo, traced or used as textures. Reference notes hold links and observations only.

## 12. Decisions

**Decided by this plan:**

- Vite 8 + TypeScript (strict) + three r186, with exact pins: `three@0.186.1`, `postprocessing@6.39.5` (supports three < 0.187), `n8ao@2.0.1`, `@takram/three-atmosphere@0.19.1`, `@takram/three-clouds@0.7.6`, `three-mesh-bvh@0.9.15`, `meshoptimizer@1.3.0`.
- TypeScript 7 for type checking, falling back to 5.9 if tooling objects.
- Coordinate frame, chunk and pack grid, worker architecture, deterministic seeding.
- Offline semantics / runtime geometry split.
- Rust for wasm kernels. Own straight skeleton.

**Decided by prototype (A/B: frame rate and screenshots, then recorded in PROGRESS.md):**

| Choice | Options | When |
|---|---|---|
| Pack compression | gzip `DecompressionStream` / zstd-wasm / meshopt codec + gzip | M0 |
| Generation kernels | TypeScript / Rust→wasm (SIMD) | M0 (extrusion), M5 (roofs, facades) |
| Chunk geometry container | merged BufferGeometry / BatchedMesh (multi-draw) | M0 |
| Depth precision | reversed-Z / logarithmic | M1–M2 |
| Sky | takram atmosphere / custom analytic sky | M2 |
| Clouds | takram volumetric / layered + impostor cumulus | M2 |
| AO | N8AO / GTAO | M2 |
| AA | SMAA / custom TAA | M2 |
| Terrain | geometry clipmap / chunked meshes | M3: CDLOD (chunked quadtree, GPU heights); same cost, smoother with altitude |
| Ground detail | texture-array splatting / per-chunk baked splat atlases | M3: texture-array splatting, four-cell blend near, dominant class far |
| Road surfaces | mesh UV + arrays / projected decals | M4 |
| LOD2 | merged blocks / impostors | M5 |
| Facade LOD0 | real geometry / parallax | M5 |
| Ocean | Gerstner / FFT | M7 |
| Tree far LOD | billboards / octahedral impostors | M8 |
| Crowds | VAT / skinned instancing | M9 |
