# Accra Flight: plan

Status: **approved** (7 Oct 2026). Done: M0, M4, M3 (awaiting your review). In progress: M5 (first checkpoint in PROGRESS.md). **8 Oct: M5's target raised by you:** on High and Ultra, buildings are faithful to the real ones (Spider-Man / GTA level), authored street by street (Airport City, landmarks, the Octagon to the University of Ghana, the N1, then the rest); see M5 below and the amended BRIEF. Progress and numbers: [PROGRESS.md](PROGRESS.md). The design is in [ARCHITECTURE.md](ARCHITECTURE.md); this document covers what gets built, in what order, what could go wrong, and what I need from you.

## 0. What the planning pass found

- **Machine and tools.**
  - **Hardware:** Apple M3 Pro (14-core GPU, 18 GB RAM), 56 GB free disk. Its GPU is roughly 2× an M1's, so budgets are scaled (ARCHITECTURE §10).
  - **Installed:** Node 26.5, npm 11, Rust 1.95 + cargo, GDAL 3.7, Docker, gh (logged in as `archx3`).
  - **Blender 5.2.2 LTS is installed** at `/Applications/Blender.app`, but not on PATH. The scripts will call it by full path.
  - **Missing:** a modern Python (only the system 3.9), uv, emscripten, wasm-bindgen, a KTX2 encoder and Playwright browsers. See §7.
- **Libraries.**
  - three is at r186. `postprocessing` 6.39.5 supports up to < 0.187, so r186 is the pin.
  - The takram atmosphere and clouds packages are MIT, React is optional, and they have vanilla and WebGPU entry points. They work in a local frame through `worldToECEFMatrix`.
  - N8AO 2.0.1 works with this stack.
- **Data, all without keys or paid services.**
  - Geofabrik Ghana: 116 MB, downloaded and checksummed.
  - Copernicus DEM and WorldCover: public on AWS, about 70 MB in total.
  - Open Buildings v3 polygons: one 1.46 GB tile (`0fd`).
  - **Open Buildings 2.5D heights: in a public bucket, so no Earth Engine account is needed.** The tiles are cloud-optimised, so we read only the height bands at 1–2 m.
  - Sentinel-2 L2A: 99 low-cloud scenes via the public Earth Search catalogue.
- **OSM inside the full-detail box.**

  | Feature | In the box |
  |---|---|
  | Building outlines | 259.7k ways + 16.8k relations |
  | `building:levels` | 29.7k |
  | `height` | **58** |
  | `roof:shape` | 7.6k |
  | `building=yes` | 230k |
  | Roads | 6,600 km (residential 4,300) |
  | Residential roads **without** `surface` | **87%** |
  | Mapped walls | 337 (45.6 km) |
  | Street lamps | 99 |
  | Traffic signals | 152 |
  | Bus stops | 2,442 |
  | Tree points | 6,644 |
  | Stadiums | 8 |
  | Fuel stations | 365 (351 of them are points only) |

  Context-based typology, height rasters, inferred surfaces, generated walls and rule-placed furniture will therefore carry most of the realism.
- **Landmarks are mostly in OSM, but some are mis-tagged** (World Trade Centre as `hut`, the Octagon as `shed`). The National Theatre's name is only on a point (node/107538150); its footprint is matched in M0. IDs are below and go into `landmarks.md` in M0.
- **The old viewer's georeferencing is fine.** Its footprints match OSM to a 0.42 m median, checked at the start of M0. My planning-pass claim of a 200–400 m offset was wrong: some of its *place labels* sit on different OSM features than the landmark outlines. We still rebuild with a proper projection.
- **No free robust straight-skeleton library exists.**
  - The robust ones are GPL: CGAL wasm builds and the Rust crates. Pure-JS ones are fragile.
  - So we write our own in Rust, with fallbacks (ARCHITECTURE §7.5, §11).
- **Weija reservoir (bookmark 14) lies outside the full-detail box**: the box ends at 0.32°W, and the reservoir is at about 0.33–0.37°W. See decision 1.

## 1. Decisions I need from you

My recommendation is listed first in each.

1. **Weija.** Extend full detail west to 0.40°W. That adds about 66k OSM buildings (~20% more data) and gives bookmark 14 a credible low pass. The alternative is horizon-ring detail only.
2. **Deploy host.**
   - **Cloudflare Pages:** fast, range requests, no file-size issues. You run `wrangler login` once; it needs your Cloudflare account.
   - **GitHub Pages:** I can set it up with your logged-in `gh`, but on a free plan the repo must be public, and that's publishing.
3. **Tool installs** (§7): uv + Python 3.12 venv, the Rust wasm target + wasm-bindgen + binaryen, a KTX2 encoder, Playwright Chromium. Everything is local to the project except the Homebrew tools.
4. **Audio** isn't in the brief, and spiderbench has it. I'd add an engine, wind and stall horn in M1 and city ambience in M10, from CC0 or procedural sources. It's small. Say no and it stays out.
5. **Generated data out of git.** `public/data` is rebuilt by `npm run data` and checksummed in the manifest. The alternative is Git LFS. Raw caches stay out of git either way.
6. **Validation hardware.** Do you have an M1 or Iris Xe laptop, and which phone? I'll scale budgets on the M3 Pro, but real numbers from target hardware at M1, M2, M5 and M10 keep us honest.
7. **Code licence** (not urgent). The shipped data must be ODbL. For the code I'll assume all rights reserved until you choose.

## 2. How every milestone runs

1. **Reference pass** for the milestone's subject at the relevant bookmarks. Google Maps for looking only, plus Wikimedia Commons and Mapillary. Notes with place and link go into `docs/reference-notes.md`.
2. **Build in small steps.** After each meaningful change, check in the preview browser from the plane's point of view. A feature isn't done until I've seen it work on screen.
3. **A/B prototypes** where the milestone lists one: two quick implementations, compared on frame rate and screenshots, with the choice recorded in PROGRESS.md.
4. **Close-out:**
   - clean build, no console errors;
   - `npm run shots -- <M>`: 14 bookmarks × (600 m overview + 60–120 m low pass) into `docs/screens/<M>/`;
   - `npm run bench` on High and Low into `docs/perf/`;
   - update `PROGRESS.md` (changes, perf table against the previous milestone, screenshots, known issues) and `ATTRIBUTION.md`;
   - commit, then show you the screenshots and wait for go.
5. **Regressions:** any performance regression against the previous milestone is flagged to you, with its cause, before moving on.
6. **Tests:** no speculative test suites. I'll add targeted checks only for things I change that are hard to see, such as the roof fallback rate, the surface classifier's accuracy and the no-identical-neighbours check. Visual checks are the truth.

## 3. Camera bookmarks

The harness shoots each at a 600 m overview and a 60–120 m low pass. Coordinates come from OSM. Refinements in M0 are noted.

| # | Bookmark | lat, lon | OSM reference |
|---|---|---|---|
| 1 | Black Star Square and Independence Arch | 5.5472, −0.1927 | square way/11529315, arch way/169866122, gate way/169866126 |
| 2 | Jamestown lighthouse and beach canoes | 5.5331, −0.2121 | lighthouse way/316143859; fishing harbour way/1326313818 |
| 3 | Makola / Accra Central | 5.5481, −0.2069 | marketplace node/7514623108 |
| 4 | Osu Oxford Street | 5.5605, −0.1826 | ways 448570477, 11523881; Oxford Street Mall way/259080346 |
| 5 | Kwame Nkrumah Interchange | 5.5696, −0.2154 | node/1133566054 |
| 6 | Accra Sports Stadium | 5.5513, −0.1923 | way/11526929 |
| 7 | Airport City towers | 5.6023, −0.1773 | One Airport Square way/374926578, Atlantic Tower way/400795306 |
| 8 | Kotoka runway | 5.6032, −0.1681 | runway 03/21 way/5029826 + way/1132420083: 3,400 × 60 m, 022°/202° true, 62 m elevation |
| 9 | Achimota Forest | 5.6270, −0.2190 | forest way/146922927, way/13975296 |
| 10 | Korle Lagoon | 5.5367, −0.2202 | relation/11993757 |
| 11 | Labadi Beach | ≈5.5610, −0.1390 | Labadi Beach Hotel way/11949352 (beach polygon to confirm in M0) |
| 12 | University of Ghana, Legon | 5.6521, −0.1870 | Balme Library relation/7304886 |
| 13 | Tetteh Quarshie Interchange | 5.6233, −0.1755 | node/493773904 |
| 14 | Weija reservoir | ≈5.585, −0.345 | water polygon to confirm in M0; dam ≈5.565, −0.336 |

**Benchmark path:** Makola → Kwame Nkrumah Circle → Ring Road Central and East → Liberation Road → Airport City, at 150 m above ground and 70 m/s. About 10 km, 145 s.

## 4. Milestones

Each milestone also meets the brief's definition of done (§2 step 4). Relative size: S, M, L or XL.

**Order (changed at your request, 7 Oct, after M0):** M0 → **M4 Roads → M5 Buildings → M7 Water** → M2 Light and
atmosphere → M3 Terrain and ground → M6 Landmarks → M8 Vegetation → M9 Traffic and pedestrians → M10 Polish →
**M1 Flight last**. After M4 (8 Oct) you asked for M3 next, then M5: real terrain heights were what the interchanges and
overpasses needed. Road, building and water materials are physically based so they hold up when M2's lighting lands;
the sky and environment-light pieces that water needs are pulled forward into M7. Milestone numbers below are kept as
labels. M4 also pulled two small pieces forward because street level looked wrong without them: close-range ground
detail on the painted terrain (M3 replaces it) and street lighting at night as albedo-weighted illuminance (M2 and M8
replace it).

### M0 Foundation (L)

The current viewer, rebuilt from the original sources on the new architecture, plus the tooling every later milestone depends on.

1. **Project:**
   - Vite 8 + TypeScript strict + pinned three r186 and libraries (ARCHITECTURE §12).
   - `.claude/launch.json` running `npm run dev`.
   - Scripts: `dev`, `build`, `preview`, `typecheck`, `data`, `wasm`, `shots`, `bench`, `deploy`.
2. **Pipeline v1** (Python via uv):
   - Fetch and lock OSM, Open Buildings v3 (stream-filtered), the 2.5D height bands (range reads), and the DEM.
   - Stages: OSM areas; building cleanup and gap-fill; heights with calibration against level tags; roads, water, areas and places as vectors; terrain v0 (30 m with a first bump cleanup); packing.
   - Output `docs/data-report.md`, which includes the heights-by-source counts.
   - WorldCover, Sentinel-2 and the horizon ring are fetched and locked here but processed in M3.
3. **Runtime port:**
   - geo frame, manifest and pack loader;
   - worker pool and job protocol;
   - streaming manager with distance and velocity prefetch;
   - GPU upload budget;
   - buildings generated in workers: today's extrusion, window shader and small-house hip roofs, now with OSM ids and seeds;
   - terrain from the new heightmap;
   - the painted ground texture rebuilt in a worker (OffscreenCanvas) as a stand-in until M3/M4;
   - sea, labels, free camera, fly-to (as a menu) and night mode.
4. **Parity:**
   - same or better time to first frame and fps than `reference/accra-3d.html` at the same views;
   - **baseline screenshots of the old viewer** at the bookmarks, for before/after comparison.
5. **A/B prototypes:**
   - pack compression (gzip, zstd-wasm, meshopt);
   - TypeScript vs Rust→wasm extrusion kernel (this also sets up the wasm toolchain);
   - merged geometry vs BatchedMesh.
6. **Measurement:**
   - perf overlay with fps, 1% low, draw calls, triangles, GPU memory estimate, chunks and worker queue, plus GPU pass timers;
   - Playwright screenshot harness with a GPU-enabled Chromium;
   - benchmark flight (camera on rails until the aircraft exists).
7. **Deploy:** `npm run deploy` (Cloudflare Pages) is written but **deferred at your request (7 Oct): everything stays offline for now**.
8. **Docs:** `PROGRESS.md`, `ATTRIBUTION.md`, `reference-notes.md` (started), `landmarks.md` (all 11 with OSM ids, status "extruded").
9. **Orbital mouse navigation** (added at your request, 7 Oct; was planned for M1): orbit, pan, zoom-to-cursor, look, double-click fly-to and touch gestures, alongside the keyboard flying.

**Accept when:** the M0 screenshots and old-viewer baselines are committed; the data report shows height sources; parity or better against the old viewer; benchmark within budget on High and Low. (The phone check via a deployed URL waits until you want to deploy.)

### M1 Flight (L)

**Reference pass:**
- Kotoka runway, taxiways, apron and Terminal 3;
- generic high-wing four-seat light aircraft: proportions and panel layout;
- the approach view of Airport City.

**Build:**
1. **Aircraft** (`blender/aircraft.py`):
   - generic, unbranded high-wing four-seater with PBR materials (painted aluminium, plastic, glass, rubber);
   - animated propeller, ailerons, elevator, rudder, flaps and nosewheel;
   - navigation, strobe, beacon and landing lights;
   - a simple cockpit with live gauges;
   - LODs; exported as meshopt glTF + KTX2.
2. **Flight model:** easy and sim modes, ground handling and ground effect (ARCHITECTURE §7.8).
3. **Start and respawn:**
   - take off from the real runway geometry (default runway 21, threshold at the north end, into the usual SW sea breeze);
   - air-start at any bookmark;
   - crash effect and respawn.
4. **Cameras:** chase, cockpit (separate near pass), cinematic flyby and **walk mode**. (The orbit/free debug camera already exists from M0.)
5. **Controls:** keyboard and mouse, gamepad, touch. All three tested: Playwright touch emulation, a gamepad in the preview, and your phone.
6. **Collision:** terrain, per-chunk building BVH, water.
7. **HUD:** airspeed and vertical speed, altitude above sea level and above ground, heading tape, throttle, minimap, area name, landmark callouts. The menu takes over teleport, settings and a credits stub.
8. **Streaming at speed:** prefetch along the velocity vector, with no frames over 33 ms at top speed.
9. **Audio:** if you approve decision 4.

**A/B:** depth precision (reversed-Z vs logarithmic) together with the cockpit near pass.

**Accept when:**
- take off from Kotoka, fly the benchmark path by hand, crash and respawn, and land again;
- all three control schemes shown from the plane's point of view;
- benchmark numbers.

### M2 Light and atmosphere baseline (L)

Done early because it changes how everything else should look.

**Reference pass:** Accra sky and light at dawn, noon, golden hour and night; harmattan haze; rainy-season storm cells; the city at night from the air (Wikimedia Commons).

**Build:**
1. HDR post chain.
2. **takram sky and aerial perspective** in the local frame: real sun, moon and stars for Accra, a time-of-day slider and presets (dawn, noon, golden hour, night, rain, harmattan haze), and a colour grade per preset.
3. Three's CSM with a far cascade for aerial views.
4. AO, bloom, tone mapping and AA.
5. **Clouds:** tropical cumulus plus storm cells, cloud shadows on the ground, fly-through.
6. Rain: wet materials and streaks. Harmattan haze.
7. **Quality presets** Low, Medium, High and Ultra, with URL overrides and shader warm-up.
8. Night baseline: lit windows, placeholder streetlight pools, aircraft lights.
9. The lighting upgrade for the authored buildings (later task 1 below) lands here at the latest.

**A/B:**
- sky: takram vs custom;
- clouds: takram vs layered impostors;
- AO: N8AO vs GTAO;
- AA: SMAA vs TAA;
- CSM cascade layouts.

**Accept when:**
- bookmark screenshots, plus a strip of all six presets at bookmarks 1, 7 and 11;
- GPU time per pass against budget;
- **Low at 30 fps or better on your phone**.

### M3 Terrain and ground (L)

**Reference pass:**
- terrain shape: the Akuapem ridge seen from Accra, Weija, the coastal bluffs at Jamestown and Osu, Legon hill, Achimota;
- ground materials (laterite, dusty bare ground, compound yards);
- land-cover masses.

**Build:**
1. Full-resolution DEM with the bare-earth cleanup, plus hydro and runway flattening.
2. **Horizon ring to 40 km:** terrain, land cover, water and the built-up carpet.
3. Sentinel-2 composite.
4. WorldCover + OSM material classes.
5. Terrain renderer with bicubic upsampling and procedural micro-detail.
6. **Splatting** of laterite, dusty bare ground, grass and scrub, sand, wetland, rock, and compacted earth or concrete in compounds, tinted by Sentinel colour, with CC0 detail textures.
7. Debug-only exaggeration slider, plus an optional Earth-curvature setting for the horizon.

**A/B:**
- clipmap vs chunked terrain;
- splatting approach;
- macro colour as KTX2 vs WebP.

**Accept when:** the Akuapem ridge and Weija read on the horizon; no visible building or tree bumps; lagoons and the runway are flat; M2 vs M3 screenshots side by side.

### M4 Roads (XL)

**Reference pass:** Ring Road, Oxford Street, the Kwame Nkrumah and Tetteh Quarshie interchanges, residential laterite streets, U-drains and slab crossings, kerb paint, streetlight types, trotro stops, billboards, kiosks and umbrellas.

**Build:**
1. **Road meshes** from centrelines, with widths from lanes, width and class: junction polygons, roundabouts, ramps, and layered bridges and flyovers (decks, piers, barriers).
2. **Surfaces** from the `surface` tag or the Sentinel-trained classifier plus rules:
   - asphalt: fresh, worn, patched or potholed;
   - concrete;
   - paving stones;
   - gravel;
   - laterite with ruts and puddles.
3. **Markings:** centre, lane and edge lines, zebras, stop lines, arrows, faded variants.
4. **Edges:** painted kerbs, sidewalks, **open U-drains with slab crossings at gates**.
5. **Furniture**, from OSM positions where mapped, otherwise by rule:
   - lit streetlights;
   - traffic lights at signal nodes;
   - signs;
   - trotro stops and shelters;
   - billboards;
   - kiosks and umbrellas;
   - speed bumps;
   - median palms (placeholder until M8);
   - guardrails.
6. **Railways** with ballast and sleepers.

**A/B:** road surfaces as mesh UVs vs projected decals.

**Accept when:** the road hierarchy reads at 600 m; bookmarks 5 and 13 show correct layered interchanges; the surface classifier's accuracy is reported; benchmark within budget.

### M5 Buildings (XL, raised 8 Oct)

M5 now has two tracks. **Track A** is the procedural city (what was planned): it is the look on Low and Medium and the
fallback for every building nobody has authored yet. **Track B** (added 8 Oct at your request) is the faithful city on
High and Ultra: real buildings recreated as themselves, street by street, to the standard of Marvel's Spider-Man's
Manhattan or GTA V/VI at their highest settings.

**Reference pass:** compound houses, unfinished upper floors with rebar, kiosks and containers, warehouses, churches, mosques, schools, hospitals, hotels and towers; facade colours and materials; burglar bars, AC units, water tanks; roofs from above. For Track B, **every authored building** is looked at (Street View from two or more sides, the oblique satellite, Commons photos), and the notes go into `docs/hero/<street>/notes.md` with the links.

**Track A: procedural (Low, Medium, and the unauthored city)**
1. **Typology** (ARCHITECTURE §5.4).
2. **Roofs:**
   - own straight skeleton (wasm) for hipped and gabled roofs on any footprint;
   - new, painted and rusted corrugated sheet;
   - flat concrete with parapets;
   - rooftop clutter;
   - `roof:shape` and `roof:colour` respected.
3. **Facades:**
   - LOD0 geometry: reveals, balconies, burglar bars, AC units, shutters, awnings and shop signs;
   - LOD1 shader: trim sheets with rain-streak and laterite-dust weathering.
4. **Compound walls and gates** on plots.
5. **LOD2** with the dithered crossfade.
6. **Variety:** no identical neighbours.
7. **Final heights**, with counts by source.

**Track B: faithful authored buildings (High and Ultra)** (ARCHITECTURE §7.5.1)
1. **Authoring system:** a typed spec per building, keyed by its OSM (or Open Buildings) id: floors and storey heights
   counted from reference, tiers and setbacks, podium, curved runs, a facade system per side (curtain wall, punched
   windows, concrete frame, ribbon windows, cladding, fins, balconies), roof plant, crown and parapet, ground floor
   (lobby glazing, canopies, columns, shopfronts), colours and materials. Custom parts for buildings no system covers.
   Blender Python models (glTF) for the landmarks that need free-form modelling.
2. **Generator** in the workers: spec + footprint → real geometry close up (mullions, frames, reveals, slab edges,
   spandrels, fins, rails, canopies, plant) and a lighter shell farther out that keeps the same massing and rhythm;
   swapped with the dithered crossfade.
3. **Materials:** physically based; glass with reflections, Fresnel and **interior mapping** (rooms, ceiling lights,
   blinds; lit at night); concrete, render, aluminium cladding, stone and metal with CC0 detail textures and weathering.
4. **Streets, in this order** (each one closes with screenshots next to its reference links before the next starts):
   1. **Airport City, up to the Tetteh Quarshie Interchange** (Liberation Road to the Airport Bypass, Opeibea to the
      Marriott, then north along Liberation Road to Tetteh Quarshie and the buildings around the interchange; scope
      extended 8 Oct at your request): One Airport Square, Atlantic Tower, Stanbic Heights, Marina Mall, Ibis Styles,
      Telecel HQ, the Marriott, the Liberation Road frontage north of the airport roundabout, the Accra Mall corner,
      and every other building in that area.
   2. **The important landmarks** (the hand-built list from the brief, previously M6): Independence Arch and Black Star
      Square, the Mausoleum, the National Theatre, Jamestown Lighthouse, Osu Castle, the Sports Stadium, Kotoka T3,
      the World Trade Centre and Balme Library.
   3. **The Octagon to the University of Ghana:** from the Octagon (Barnes Road, Accra Central, way/663861439) to
      Legon, every building that fronts the route. Likely Independence Avenue and Liberation Road north through Ridge,
      the Airport and Tetteh Quarshie, then the N4 to the university; I confirm the route with you before starting it.
   4. **The N1:** the George W. Bush Highway (Mallam to Achimota) and the motorway sections, every building that fronts it.
   5. **Other places**, in an order you choose (likely Oxford Street, Ring Road, Makola and the CBD, Cantonments, East Legon).
5. **Quality presets:** authored buildings on High and Ultra (`hero` quality field, `?hero=0|1` to override); Low and
   Medium keep Track A.

**A/B:**
- TypeScript vs wasm for roofs and facades;
- LOD2 merged blocks vs impostors;
- LOD0 facades as geometry vs parallax (for Track B: geometry close up, the shell's shader farther out);
- glass: interior mapping vs a flat tinted pane, for cost and look.

**Accept when:**
- roof fallback rate under 0.5%;
- the neighbour-variety check passes;
- type distribution reported;
- LOD0 within budget in the densest bookmark (Makola);
- **Track B, per street:** every building in the street's inventory is authored (or listed with the reason it is not),
  and each authored building has a screenshot from the street and from the air next to its reference links in
  `docs/hero/<street>/`; you sign off each street before the next.
- **Track B, performance:** High at 60 fps at 1080p on this machine's class of GPU in Airport City at street level and
  on the benchmark flight; no frame over 33 ms.

### M6 Landmarks (XL)

**Reference pass:** per landmark, using photos with their licence and link recorded.

**Build:**
1. **Generators** that work for every matching OSM feature:
   - stadium bowls from `leisure=stadium` (tiers, roof canopy, floodlight masts, marked pitch);
   - sports pitches;
   - market sheds;
   - fuel stations, including the 351 point-only ones: canopy oriented to the road, plus pumps;
   - bridges and interchanges finished;
   - airport markings (runway, taxiways, apron);
   - the harbour (Jamestown fishing harbour and breakwaters).
2. **Hand-built Blender models:**
   - Independence Arch and Black Star Gate/Square
   - Kwame Nkrumah Mausoleum
   - National Theatre
   - Jamestown Lighthouse
   - Osu Castle
   - Accra Sports Stadium
   - Kotoka Terminal 3
   - World Trade Centre Accra
   - the Octagon
   - a few Airport City towers
   - Balme Library

   Each replaces its OSM footprint, and status is tracked in `landmarks.md`.

**Accept when:** each landmark sits next to its reference photo (link) in PROGRESS.md; bookmarks 1, 2, 6, 7, 8 and 12 read clearly at 600 m and on the low pass.

*8 Oct: the hand-built landmark buildings moved into M5 Track B (the second street, after Airport City), at your request. M6 keeps the generators (stadium bowls, pitches, markets, fuel stations, bridges, airport markings, the harbour); the Sports Stadium's bowl generator is shared.*

### M7 Water (M)

**Reference pass:** surf at Labadi and Jamestown, Korle Lagoon, Weija, the Odaw channel, canoes at Chorkor and Jamestown.

**Build:**
1. **Ocean:** waves with distance detail, colour by depth (GEBCO plus coast distance), shore break and foam from the coast-distance field, reflections (SSR on Ultra), wet-sand band.
2. **Lagoons and wetlands:** Korle, Sakumono (ring), the Densu delta.
3. **Flowing water** in the Odaw channel and drains.
4. **Weija** as a lake.
5. **Boats:** painted fishing canoes at Jamestown and Chorkor, boats in the harbour.

**A/B:** Gerstner vs FFT.

### M8 Vegetation (M)

**Reference pass:** neem, mango, flamboyant and coconut palms; Achimota canopy; Legon campus; scrub; harmattan vs rainy-season colour.

**Build:**
1. Blender tree scripts with LODs and impostors.
2. **Placement** from WorldCover, OSM land use, the 6.6k `natural=tree` points and tree rows, plus rules: palms along the coast and road medians, dense Achimota canopy, Legon campus greenery, scrub and grass on open land.
3. Wind animation.
4. Harmattan-dry and rainy-green option.

**A/B:** billboards vs octahedral impostors.

### M9 Traffic and pedestrians (L)

**Reference pass:** trotros, taxis with yellow corner panels, motorbikes, trucks; street life at markets, beaches and the stadium.

**Build:**
1. Lane-graph simulation in a worker: junction rules, density by road class and time of day.
2. Simulation near the camera only; far roads get flowing lights.
3. **Blender vehicles**, unbranded: taxi, trotro, car, SUV, pickup, truck, motorbike. With LODs and night lights.
4. **Pedestrians:** within 300 m, placed on sidewalks, markets, beaches and around stadiums.

**A/B:** VAT vs skinned instancing for pedestrians.

### M10 Polish (M)

1. Weather transitions between presets.
2. Final preset tuning.
3. **Mobile pass:** touch UX, memory, thermal throttling.
4. Complete credits screen.
5. Final deploy and benchmark.

### Later tasks (individual; added 8 Oct 2026 at your request)

Each is its own task with its own close-out (screenshots, numbers, your review); none blocks the authored streets.

1. **Lighting upgrade for the authored buildings.** Part of M2 when M2 runs, or pulled forward on your word: sun
   shadows (CSM) on facades, roofs and streets; ambient occlusion in reveals, soffits and arcades; tone mapping and a
   colour grade; reflections of the city in the glass (reflection probes per district; SSR on Ultra); night lighting
   of lobbies, signs and car parks. Accept when the Airport City reference views are shot again next to the M5 ones.
2. **Signage on buildings.** Business and brand names, logos and sign boxes on authored buildings (CBG, Stanbic,
   Société Générale, the Marriott, Marina Mall, shopfronts), lit at night; generic sign boards for the procedural
   city. Off until you decide which names may appear (BRIEF §2).
3. **Roads upgrade: car parks.** Surface car parks with bays, markings, kerbs, shade structures and parked cars (M9
   assets when they exist), from OSM `amenity=parking` and the forecourts of authored buildings; raised car-park decks
   (Marina Mall's front deck over the bypass), multi-storey car parks as authored buildings; entrances and barriers.

### After M10 (backlog)

The helicopter, as "later" in the brief, with the same flight framework and its own model. Anything you add along the way goes here.

## 5. Reference passes

| Milestone | Subject | Bookmarks |
|---|---|---|
| M1 | aircraft and airport | 7, 8 |
| M2 | light and sky | 1, 7, 11 + Commons photos |
| M3 | terrain and ground | 9, 10, 12, 14, ridge views |
| M4 | roads | 3, 4, 5, 13 + residential streets |
| M5 | buildings | 2, 3, 4, 7, 12 + Nima, Dansoman, East Legon; Track B: every authored building, street by street |
| M6 | landmarks | 1, 2, 6, 7, 8, 12 + castle, theatre, mausoleum |
| M7 | water | 2, 10, 11, 14 |
| M8 | vegetation | 9, 11, 12 + medians |
| M9 | traffic and people | 3, 4, 5, 6, 13 |

## 6. Risk register

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| 1 | **Roof generation on ~0.5 M messy footprints**, with no robust non-GPL skeleton library | High / High | Clean footprints in the pipeline. Own Rust skeleton with exact predicates. Fallback chain: skeleton, then OBB hip or gable, then flat with parapet. A city-wide validation tool with a failure gallery. Target fallback under 0.5%. |
| 2 | **Streaming hitches at speed** (uploads, shader compiles, GC) | Med / High | Per-frame upload budget, pooled buffers, compile everything at load, worker-only allocation. Benchmark gate: 0 frames over 33 ms. |
| 3 | **GPU cost of atmosphere + clouds + AO + CSM** on M1-class and phones | High / High | M2 A/B per effect, GPU timers per pass, half-res and temporal upscaling, cheap Low tier. Budget per pass (ARCHITECTURE §10). |
| 4 | **Sparse and mis-tagged OSM** (heights, surfaces, types) | Certain / Med | Calibrated 2.5D heights, Sentinel-trained surface classifier, context typology, override table. Every inference reported with counts. |
| 5 | **Bare-earth cleanup of the DEM**: building and tree bumps, wrong water levels | Med / Med | Mask, inpaint and morphological filter; hydro and runway flattening; low-pass and cross-section QA. FABDEM only with your OK. |
| 6 | **Depth precision**, 0.1 m to 80 km | Med / Med | Reversed-Z vs logarithmic A/B, cockpit near pass, checked against N8AO, takram and CSM. |
| 7 | **Blender asset volume**: aircraft, 7 vehicles, pedestrians, 11 landmarks, props, trees, canoes | High / Med | A shared Blender script library (materials, bevels, UVs, LODs, export). Silhouette pass first, with your review, before detailing. Reference packs per asset. |
| 8 | **Mobile limits**: iOS memory per tab, thermal, touch UX | Med / High | Low preset enforced by the memory tracker, KTX2 everywhere, phone checks at M0, M1, M2, M5 and M10. |
| 9 | **Library coupling**: takram is pre-1.0 and ECEF-centric; `postprocessing` caps three below r187 | Med / Med | Exact pins, wrapped behind `src/render/`, fallbacks kept. |
| 10 | **Licence contamination**: GPL geometry libraries, NC assets, Google imagery | Low / High | Licence check before any dependency or asset. `ATTRIBUTION.md` kept current. No Google imagery in the repo. |
| 11 | **Dev hardware isn't target hardware** (M3 Pro ≈ 2× M1) | Certain / Med | GPU-ms budgets with a 2.2× factor; your hardware at key milestones. |
| 12 | **Headless GPU rendering for the harness** on macOS | Med / Low | Chromium with Metal ANGLE, headed if needed. Proven in M0. |
| 13 | **Repo size** | Low / Low | JPEG q85 at 1600×900 (~7 MB per milestone); generated data out of git. |
| 14 | **Scope**: eleven milestones, several XL | Certain / High | Strict per-milestone definition of done, visible progress, nothing dropped or shrunk without asking. Any deferral is proposed explicitly. |
| 15 | **Authoring volume for faithful buildings** (hundreds per street, thousands city-wide) | Certain / High | Street by street in your order; an inventory per street; a spec system with good defaults so a plain building is a few lines; shared parts; the procedural city covers the rest until it is authored. |
| 16 | **Reference limits**: Google imagery is look-only, Street View is patchy or old in places, no 3D mesh of Accra | Certain / Med | Model from looking (floor counts, rhythm, colours), never tracing; footprints from OSM and Open Buildings; Commons photos with licences recorded; buildings with poor coverage are listed with what is guessed. |
| 17 | **Faithful buildings without M2 lighting look flat** (no shadows, AO or screen-space reflections yet) | High / High | Glass uses the environment map and interior mapping now; propose pulling M2's sun shadows, AO and tone mapping forward once the first street is authored; you decide the order. |
| 18 | **Brands and trademarks** on real buildings (logos, bank names on crowns) | Med / Med | Off by default; signage boxes and lettering only where you say so. |
| 19 | **GPU cost of real facade geometry** across whole districts | Med / High | Detail only within the hero LOD0 radius, a light shell beyond, merged per chunk, measured per street; High targets a desktop-class GPU (amended brief). |

## 7. Tooling to install once you approve

- `brew install uv`, then a Python 3.12 venv in `pipeline/.venv` with osmium, shapely 2, pyproj, numpy, scipy, rasterio, scikit-image, pystac-client, s2sphere and requests.
- `rustup target add wasm32-unknown-unknown`, `cargo install wasm-bindgen-cli` (pinned to the crate's wasm-bindgen version), `brew install binaryen` (wasm-opt).
- A KTX2 encoder: KTX-Software `toktx`, or a wasm Basis encoder if Homebrew lacks it.
- `npx playwright install chromium`.
- `wrangler` as a dev dependency, if you pick Cloudflare.
- Blender: already installed; scripts call `/Applications/Blender.app/Contents/MacOS/Blender -b --python …` (override with `BLENDER=`).
