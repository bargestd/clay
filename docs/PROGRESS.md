# Progress

## M4 Roads (7 Oct 2026) — awaiting your review

### Your feedback on the checkpoint, and what changed

| You saw | Cause | Fix |
|---|---|---|
| Terrain looks flat everywhere | The heights were right (Kotoka runway 60 m vs 62 m real, UG Balme Library 94 m, Makola 10 m, Madina 65 m; the city rises ~190 m from the coast, median slope 2.3%), but linear fog hid everything past ~6 km, so no ridge ever showed, and the flat painted ground carried no shading | Ground surfaces (terrain, roads, sea) get their own long-range aerial haze, so the Weija hills, the Legon ridge and the Akuapem range read on the horizon; a hillshade relief cue in the ground textures (shading only, 2.5x exaggerated; the geometry is untouched); buildings dither out at the streaming edge instead of fogging into pale ghosts |
| Interchanges and overpasses disconnected (UG main entrance) | OSM tags only the 40 m bridge spans; the ramps are ordinary roads, so decks ended mid-air next to ground-level roads | **Elevation solver** in the pipeline: every road node gets a height above ground. Bridge decks need their clearance where they cross a road (5.5 m, plus 6 m per extra layer), a railway (6.5 m) or water (2.5 m); the profile falls away along all connected roads at a design grade (5% majors, 7% links, 6% minor, 10% paths). Roads passing under a bridge are pinned to the ground for 100 m either side. Ways near bridges are densified to 12 m so ramps end where the grade says. Elevated parts render as bridge spans (slab, piers) or approaches on retaining walls, with lane markings; parapets drop out where ramps merge |
| Road textures: shimmer and real textures | | A 4x detail layer up close (about 1 mm a texel at your feet), patchy hairline fatigue cracking on worn asphalt, aggregate glints that catch the sun as you move, and heat shimmer: hot asphalt mirrors the sky in wavering patches at a grazing angle 25 m–1 km ahead (daytime). Fine noise, normal maps and roughness calm down with distance so nothing flickers |
| A searchable Fly-to | | Combobox: type to filter bookmarks, landmarks, areas and neighbourhoods (accent-insensitive, ranked exact > prefix > word > contains); arrows and Enter; `/` focuses it from anywhere; typing never moves the camera |

Along the way: time-to-flyable on High swung between 2.6 and 10 s. Profiling the ground painter showed a synchronous
canvas readback of the road mask waiting 3.6–7.1 s behind the renderer's GPU work; the mask is now handed over as a
bitmap at half resolution (same memory), and the ground paints in 0.2 s every time.

### What M4 delivers

- **Road pipeline** (`pipeline/accra_pipeline/roads.py`, 60 s): 51,476 OSM road ways become per-chunk surfaces
  (union of carriageway buffers per material with a precedence order, so junctions and roundabouts are clean shared
  areas), raised sidewalks, kerbs, drains, laterite shoulders, markings, elevated decks, railways and furniture. The
  heavy overlays run per 500 m chunk on 9 processes (a city-wide version was still running after 14 minutes).
- **Surface classifier:** a logistic regression on a 10 m Sentinel-2 dry-season median composite (24 clearest scenes,
  12.9 clear observations per pixel, no gaps; `sentinel.py`) labels the 40,616 roads without a `surface` tag. Trained
  on 6,300 tagged residential and tertiary roads, threshold chosen on out-of-fold probabilities for balanced accuracy:
  **5-fold CV accuracy 0.77, paved recall 0.74, unpaved recall 0.84** (at the default 0.5 threshold unpaved recall was
  only 0.50). 62% of ways come out laterite, which matches the suburbs.
- **Street cross-sections** from the reference pass: kerbs (a fifth painted black-and-yellow or black-and-white),
  grey paver or concrete sidewalks, open U-drains (cut into the terrain with the stencil buffer), slab-covered drains with
  grate slots and broken slabs, earth ditches, slab crossings at likely compound gates (61,325), laterite shoulders.
- **Markings and wear:** centre, lane and edge lines, stop lines, zebras, lane arrows at signals, wheel ruts and puddles
  on laterite, dust on asphalt edges, patches, potholes, oil stains, cracking, gully grates and manhole covers, with
  per-line paint wear.
- **Elevated roads:** 541 bridge ways and their approaches as 2,270 elevated parts (9,629 nodes above ground). Checked
  at Kwame Nkrumah Circle, Tetteh Quarshie and the UG main entrance (a raised roundabout over the J.J. Rawlings Avenue
  trunk, with ramps on retaining walls).
- **Furniture (226,000, plus 129,000 cable spans):** streetlights (single, double on medians, solar), utility poles
  with sagging cables, traffic lights (mast arms on majors), stop / give-way / name signs, trotro stops and shelters,
  billboards, container and small kiosks, umbrella stalls, speed bumps, median palms, guardrails and median barriers.
  Procedural low-poly models, one instanced draw per model (~20 draws).
- **Runtime:** three streamed layers on the worker pool: buildings, road base (2.4 km on High) and LOD0 street detail
  (450 m, shrinking with height). Roads are draped exactly on the rendered terrain triangles (polygons split on the
  terrain grid). Road packs are separate files fetched after the city is flyable.
- **Materials:** KTX2 texture arrays (9 CC0 ambientCG scans: albedo, normal, AO/roughness) on world-space UVs with a
  floating origin (crisp 20 km out), anti-tiling, close-range detail, cracks, glints, heat shimmer; procedural decals;
  street lighting at night lights surfaces through their albedo.
- **Street level:** the camera goes down to eye level (1.7 m) with an adaptive near plane; area labels fade out below
  ~110 m; cables fade with distance; close-range ground detail on the painted terrain (stop-gap until M3).

### Performance (uncapped, M3 Pro, same flight as M0)

| | High | Low | Budget |
|---|---|---|---|
| fps average / 1% low | 302 / 142 (M0: 436 / 187) | 658 / 232 | |
| p50 / p99 / worst frame | 3.0 / 5.8 / 26.6 ms | 1.4 / 3.4 / 22.3 ms | |
| Frames over 33 ms | **0** | **0** | 0 |
| GPU per frame | 4.55 ms (M0 2.5) | 1.58 ms | ≤ 6.5 ms here (≈ 14 ms M1) |
| Draw calls / triangles (max) | 154 / 1.48 M | 42 / 0.83 M | ≤ 1,200 / ≤ 4 M |
| GPU memory (max) | 283 MB | 89 MB | ≤ 1.2 GB / ≤ 450 MB |
| Flyable at 25 Mbit/s | **2.6 s**, 5.1 MB | **2.3 s**, 4.6 MB | ≤ 10 s, ≤ 10 / 6 MB |

At street level on High: 104–177 draws, 0.9–1.5 M triangles. Road base chunks generate in ~5 ms, detail chunks in
~4 ms (workers). Building packs are 13.6 MB; road packs 9.4 MB on top.

### A/B results

| Choice | Result | Decision |
|---|---|---|
| Road albedo: UASTC vs ETC1S | download 9.7 vs 4.4 MB (all three arrays), GPU 16.5 vs 10.5 MB; UASTC a touch crisper in the aggregate at eye level ([crops](screens/M4-ab/)) | **ETC1S** on Low–High, UASTC on Ultra (`?qset=roadTex:uastc`) |
| Roads in the building packs vs separate road packs held until flyable | High flyable 3.5 s / 5.9 MB vs 2.6 s / 5.1 MB; Low 2.7 s / 5.3 MB vs 2.3 s / 4.6 MB | **Separate packs** |
| Paved roads painted in the ground colour vs a mask faded out where road meshes are | painted roads bled 5 m dark halos around every mesh road | **Mask** |
| Road mask as an R8 readback vs a bitmap | readback stalled 3.6–7.1 s on High; bitmap 0.2 s total ground time | **Bitmap at half resolution** |
| Classifier threshold 0.5 vs balanced | balanced accuracy 0.70 vs 0.79 | **Balanced (0.75)** |
| City-wide vs per-chunk overlays | > 14 min (stopped) vs 12 s | **Per chunk** |
| Ordered vs interleaved-gradient dither for the building fade | ordered showed diagonal hatching at the edge | **Interleaved gradient noise** |

Not A/B tested, decided by construction: road surfaces use world-space projected UVs because the unioned junction
polygons have no per-road parameterisation (per-way UV strips would overlap at every junction); markings use mesh UVs.
Draping splits polygons on the terrain grid rather than subdividing, which is exact and cheaper on flat ground.

### Screenshots

Street level, drone and relief views (incl. the UG main entrance overpass from above and from the trunk road, Weija and
the western ridge, Legon hill from the airport): [docs/screens/M4-street/](screens/M4-street/), night:
[M4-street-night](screens/M4-street-night/). Bookmarks: [docs/screens/M4/](screens/M4/); M0 vs M4 side by side:
[M4-contact-sheet.jpg](screens/M4-contact-sheet.jpg).

### Known issues

- The terrain mesh is 62.5 m on High (31 m on Ultra); M3's terrain LOD brings the full 31 m DEM near the camera, and
  splatting replaces the painted ground. Underpasses (`layer=-1`) are drawn at ground level, not in a cutting.
- Elevated decks follow the terrain plus their clearance, so a long viaduct over a valley dips with it.
- Night street lighting is the painted glow used as illuminance; M2 and M8 bring real lights.
- Slab crossings at gates are placed where a building is within 3 m of an open drain (OSM has few gates).
- The building fade at the streaming edge is a screen-door dither; M2's TAA will smooth it.

## M0 Foundation (7 Oct 2026) — reviewed

### What changed

- **Data pipeline rebuilt from the original sources** (`pipeline/`, `npm run data`, Python 3.12 via uv). All sources are
  pinned in `pipeline/sources.lock.json`; no API keys or paid services.
  - OSM Geofabrik extract (116 MB), Open Buildings v3 tile `0fd` (1.46 GB, filtered with DuckDB in 9 s), Open Buildings
    2.5D heights (8 cloud-optimised tiles: only the height and presence bands at the 2 m overview, read in parallel in
    2.5 min instead of downloading ~12 GB), Copernicus DEM, WorldCover, and a frozen list of 301 dry-season Sentinel-2
    scenes for M3.
  - Stages: OSM extraction, footprint cleanup, `building:part` handling, Open Buildings gap-fill, heights with
    calibration, bare-earth terrain v0, overview vectors, places, bookmarks, landmarks, packs, `docs/data-report.md`.
- **Runtime ported to the new architecture** (Vite 8, TypeScript 7 strict, three r186):
  - 2 km gzip packs streamed by distance + frustum + a velocity prefetch point, generated into 500 m chunk meshes by a
    pool of workers (pack affinity, cancellation), uploaded under a per-frame byte budget.
  - A world worker decodes terrain, builds the terrain meshes and paints the stand-in ground texture
    (OffscreenCanvas). Roads now take their colour from the OSM `surface` tag.
  - Buildings: courtyards kept, terrain-following bases, tagged `roof:shape`/`roof:colour`/`building:colour` respected,
    hipped, gabled and pyramidal metal roofs on near-rectangular houses, container colours for kiosks, no windows on
    sheds and warehouses. Same window shader, labels, fly-to menu and night mode as the old viewer.
- **Orbital mouse navigation** (your request): orbit around the exact point under the cursor (1-pixel GPU depth pick, so
  roofs work too), right-drag or Shift-drag grab-pan, zoom towards the cursor (wheel and trackpad pinch), Alt- or
  middle-drag look, double-click fly-to, touch pinch / twist / tilt. Keyboard flying stays (WASD, E/Q, Shift), now with
  speed that scales with height and `+`/`−` to adjust it.
- **Measurement:** perf overlay (`P` or `?perf=1`): fps and 1% low, frame-time graph, draw calls, triangles, GPU memory
  estimate, chunk and worker queues, upload bytes, GPU time (timer queries work in Chrome on macOS).
- **Harness:** `npm run shots -- M0 [--baseline]` (Playwright with the real GPU: the default headless shell uses
  SwiftShader, the new headless mode with Metal ANGLE doesn't) and `npm run bench -- M0` (benchmark flight + time to
  flyable on throttled broadband).
- **Deploy:** `npm run deploy` (Cloudflare Pages) is written but deferred at your request; everything is offline.

### Data

| | |
|---|---|
| Buildings shipped | **913,895** (OSM 347,925 + 284 parts, Open Buildings 582,080) in 153 packs, 13.6 MB gzip |
| Heights by source | OSM height 68 · OSM levels 29,988 (3.3%) · Open Buildings 2.5D 614,583 (67.2%) · type guess 269,256 (29.5%) |
| Overview vectors | 50,742 roads, 2,470 waterways, 3,265 areas, 992 places: 1.17 MB |
| Terrain + land cover | 2.31 MB |

The 2.5D raster reads high on one-storey buildings (median 4.6 m against ~3.8 m) and low on taller ones (16.8 m against
~18.8 m at six storeys), so it is calibrated with a monotonic map through the per-storey medians of the 19,904 OSM
buildings that carry `building:levels`. A straight-line fit would have squashed a 20 m tower to 11.6 m. Full numbers in
[data-report.md](data-report.md).

### Performance

Benchmark flight CBD → Kwame Nkrumah Avenue → Ring Road Central → Independence Avenue → Liberation Road → Airport City,
150 m above ground at 70 m/s (9.1 km, 130 s), on this M3 Pro, **uncapped** (vsync off): at a capped 60 fps the Apple GPU
clocks down and timer readings inflate 2–4×, so capped GPU numbers don't measure cost. Raw results in `docs/perf/`.

| | High (1920×1080, MSAA) | Low (412×915 phone viewport, DPR 1.5) | Budget |
|---|---|---|---|
| fps average / 1% low | 436 / 187 | 757 / 262 | 60 High, 30 Low on target hardware |
| p50 / p99 / worst frame | 2.4 / 4.3 / 28.6 ms | 2.0 / 2.8 / 16.4 ms | |
| Frames over 33 ms (after 2 s) | **0** | **0** | 0 |
| GPU per frame | 2.5 ms (≈ 5.4 ms on an M1) | 1.2 ms | ≤ 14 ms on an M1 (High, all passes) |
| Draw calls / triangles (max) | 49 / 1.06 M | 22 / 0.77 M | ≤ 1,200 / ≤ 4 M |
| GPU memory (max, estimate) | 215 MB | 68 MB | ≤ 1.2 GB / ≤ 450 MB |
| Flyable, 25 Mbit/s cold cache | **2.5 s**, 5.0 MB | **2.3 s**, 4.6 MB | ≤ 10 s |
| Building generation (workers) | 3.0 µs per building | 2.8 µs | old viewer: 11 µs on the main thread |

How the long frames were removed: the first runs had a few 33–57 ms frames on Low that lined up with neither uploads nor
streaming passes; they came from garbage in per-frame stats code (a walk over all 2,448 chunks every frame). Running
counters fixed it.

### A/B results

| Choice | Result | Decision |
|---|---|---|
| Pack compression | On a 120k-building sample: gzip -9 1.73 MB, zstd -19 1.68 MB, brotli -11 1.66 MB | **gzip**: 3–4% larger, decodes natively in workers (`DecompressionStream`) |
| Pack encoding | City-wide: 2 cm + raw keys 16.9 MB; 5 cm + delta OSM ids, no Open Buildings keys 13.2 MB; 10 cm 12.4 MB; varint 14.6 MB | **5 cm, delta-coded OSM ids**; Open Buildings seeds come from the quantised location |
| Extrusion kernel, TypeScript vs Rust/wasm (SIMD), same algorithm, 112,485 buildings, identical output | TS 0.36 µs/building, wasm 0.19 (0.22 with the copy back) | **TS for M0** (both are tiny); **wasm for M5's roof and facade kernels**, where the 1.6–1.9× matters. Toolchain proven (`npm run wasm`, 57 KB module) |
| Merged mesh per chunk vs BatchedMesh | Mesh per chunk peaks at 49 draw calls on High over the whole flight | **Mesh per chunk**; BatchedMesh not needed until M5's LOD0 props |
| Terrain mesh density (High, vsync-capped run) | Full 31 m mesh: 1.5 M of 2.6 M triangles on screen; half density saved ~2 ms GPU | **Half density (62.5 m) on High** for now; M3 brings a proper terrain LOD |
| MSAA (High, vsync-capped run) | ~1 ms GPU | Kept for M0; M2 replaces it with SMAA or TAA |

### Screenshots

Every bookmark at a 600 m overview and a 60–120 m low pass, High preset, 1600×900:
[docs/screens/M0/](screens/M0/). The old viewer at the same camera poses: [docs/screens/baseline/](screens/baseline/).
Side by side: [M0-contact-sheet.jpg](screens/M0-contact-sheet.jpg) (`tools/contact_sheet.py`).

Parity with the old viewer (`tools/parity.mjs`, same poses, uncapped, 1600×900; raw numbers in
`docs/perf/2026-10-07-M0-parity.json`):

| | New app | Old viewer |
|---|---|---|
| Flyable from a cold cache at 25 Mbit/s | **2.4 s**, 5.0 MB | 3.4 s, 9.1 MB |
| Uncapped fps at the 26 comparable poses (Weija is outside the old data) | faster at 24 (1.3–1.9×); level at Legon overview (297 vs 300) and Black Star Square overview (404 vs 445) | |
| Buildings drawn at those poses | 1.5–4× more (full OSM + Open Buildings gap-fill) | |

### Known issues

- The ground is still the painted stand-in texture (5.2 m/px): blurry on low passes, roads flat on the ground. M3 and M4.
- Untagged residential roads are painted as asphalt; the Sentinel-trained surface classifier comes in M4.
- 29.5% of building heights are guesses (no OSM tag and no usable 2.5D pixels, mostly small Open Buildings footprints).
- Open Buildings confidence threshold 0.75 still needs a visual check on peripheral neighbourhoods (M5).
- Stadiums are extruded ovals and landmarks are plain extrusions (M6). The sea has a hard sun highlight and inland water
  sits at DEM level (M7).
- Bare-earth terrain is v0 (volume correction clamped to the local minimum, tree inpainting); M3 does the full filter,
  hydro-flattening and the runway.
- Building generation in the real generator averages ~3 µs per building against 0.36 µs for the warmed-up A/B kernel;
  most of the gap is cold JIT in fresh workers plus colours and roofs. Not a bottleneck (2–3 ms per chunk).
- My planning-pass claim that the old viewer was mis-georeferenced was wrong (its footprints match OSM to 0.42 m); the
  plan and architecture are corrected.

### Next

(Reordered at your request: roads, buildings and water first, flight last. See PLAN.md §4.)
