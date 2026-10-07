# Progress

## M0 Foundation (7 Oct 2026) — awaiting your review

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

M1 Flight: the aircraft (Blender), flight model, chase / cockpit / flyby / walk cameras, controls on keyboard, gamepad
and touch, collision, HUD and the Kotoka runway start.
