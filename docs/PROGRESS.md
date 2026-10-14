# Progress

Last updated 8 Oct 2026, after the M3 completion pass. The order you set: M0 → M4 Roads → M3 Terrain and ground → M5 Buildings →
M7 Water → M2 Light and atmosphere → M6 Landmarks → M8 Vegetation → M9 Traffic and pedestrians → M10 Polish →
M1 Flight last. Details for each milestone follow the checklist and stats, newest first.

## Checklist

### Milestones

- [x] Plan and architecture, approved 7 Oct
- [x] **M0 Foundation**, reviewed
- [x] **M4 Roads**, reviewed (8 Oct: on to M3, then M5)
- [x] **M3 Terrain and ground**, done 8 Oct, completion pass the same day (coast, texture filtering), awaiting your review
- [ ] **M5 Buildings**: in progress, behind `?m5=1`; 8 Oct target raised: faithful authored buildings on High and Ultra, street by street (Track B)
- [ ] M7 Water
- [ ] M2 Light and atmosphere
- [ ] M6 Landmarks
- [ ] M8 Vegetation
- [ ] M9 Traffic and pedestrians
- [ ] M10 Polish
- [ ] M1 Flight (last, at your request)

### M0 Foundation

- [x] Project: Vite 8, TypeScript strict, three r186, npm scripts, preview launch config
- [x] Pipeline v1: OSM, Open Buildings v3 polygons and 2.5D heights, Copernicus DEM, packing, data report with height sources
- [x] Runtime: local frame, manifest and pack loader, worker pool, streaming with velocity prefetch, GPU upload budget,
      buildings generated in workers, sea, labels, free camera, fly-to, night mode
- [x] Parity with the old viewer (faster first frame and fps) and its baseline screenshots
- [x] A/Bs: pack compression, TypeScript vs Rust/wasm extrusion, merged geometry vs BatchedMesh
- [x] Measurement: perf overlay, GPU timers, Playwright screenshot harness, benchmark flight
- [x] Docs: PROGRESS, ATTRIBUTION, reference notes, landmarks list
- [x] Orbital mouse navigation (your request)
- [ ] Deploy to Cloudflare Pages: written, deferred at your request (offline for now)

### M4 Roads

- [x] Road meshes: junction polygons, roundabouts, ramps, bridges and flyovers with decks, piers and parapets
- [x] Elevation solver so interchanges connect (UG main entrance, Kwame Nkrumah, Tetteh Quarshie)
- [x] Surfaces from `surface` tags and a Sentinel-2 classifier (5-fold CV accuracy 0.77)
- [x] Markings, lane arrows, paint wear, patches, potholes, ruts, dust, puddles
- [x] Kerbs, sidewalks, open U-drains with slab crossings at gates, ditches, laterite shoulders
- [x] Furniture (226k items) and overhead cables (129k spans)
- [x] Railways with ballast and sleepers
- [x] Road texture arrays (CC0 scans), close-range detail, cracks, glints and heat shimmer
- [x] Fly-to combobox that filters as you type (your request)
- [x] A/Bs: UASTC vs ETC1S, separate road packs, mask vs painted roads, classifier threshold

### M3 Terrain and ground

- [x] Bare-earth DEM (no building or tree bumps), hydro flattening, runway and airfield flattening
- [x] Horizon ring to 40 km: terrain, ground colour, water, and the built-up carpet (8 Oct, after the M3 commit)
- [x] Sentinel-2 composites: 10 m over the city, 40 m over the ring
- [x] Ground classes from WorldCover, OSM areas and waterways, refined by Sentinel-2
- [x] GPU terrain (CDLOD) with bicubic heights shared by roads, buildings and the camera; morphing, no cracks
- [x] Splatting with nine CC0 ground textures, tinted by the Sentinel colour; interim water
- [x] Debug relief exaggeration and Earth curvature
- [x] Roads re-draped on the new terrain (adaptive, 1.1 M instead of 2.9 M triangles)
- [x] A/Bs: clipmap vs CDLOD, splatting approach, KTX2 vs WebP
- [x] Acceptance: Akuapem ridge and Weija on the horizon, no bumps, lagoons and runway flat, M4 vs M3 side by side
- [x] Completion pass (8 Oct): the coastal bluffs at Jamestown, Osu and La and a smooth waterline (coast field);
      ground and road textures at 4x anisotropic filtering (0.7 ms a frame less at street level)
- [ ] Your review

### M5 Buildings (separate session; its state as it reports it, uncommitted)

- [x] Reference pass
- [x] Typology: 25 types, 6 district profiles
- [x] Roofs from our own straight skeleton in wasm: 1 raw failure in 913,895 footprints, 0 fall back to flat
- [x] Roof materials: corrugated sheet, clay tile, flat concrete
- [ ] Facades: first version of the LOD1 shader done; LOD0 geometry and rooftop clutter not started
- [x] Compound walls and gates: first version (386,791 walled buildings, 20,325 km of generated wall, 171,751 gates; needs a close-up gate pass and a bench)
- [ ] LOD2 with the dithered crossfade
- [x] Variety: 0 of 533,267 neighbouring pairs share both colours
- [x] Final heights refined from known neighbours (67,966 buildings)
- [ ] A/Bs: TypeScript vs wasm roofs, LOD2 blocks vs impostors, LOD0 geometry vs parallax
- [ ] Benchmark, screenshots, commit, your review
- **Track B, faithful authored buildings (High and Ultra, added 8 Oct at your request):**
- [x] Brief, plan and architecture amended (BRIEF "Quality target", PLAN M5 Track B, ARCHITECTURE §7.5.1)
- [x] Authoring system: typed specs per building (`src/hero/`), generator with real facade geometry (`src/gen/hero/`),
      glass with reflections and interior mapping, detail that fades with distance; tools for inventories, maps,
      Street View viewpoints and matching camera poses (`tools/hero/`)
- [ ] Street 1, Airport City up to the Tetteh Quarshie Interchange (scope extended 8 Oct): 175 buildings done,
      149 authored and 26 drawn by the procedural kernel with authored roofs, colours and heights; the core district
      (136) and Liberation Road to the interchange with The Signature and the reworked Villagio Vista (39). Notes in
      `docs/hero/airport-city/notes.md` and `docs/hero/airport-north/notes.md`. Left: Terminal 3 (landmarks), small
      houses under 8 m, second looks at the low-confidence ones, your sign-off
- [ ] Street 2, the landmarks: 9 hand-built models in game on High and Ultra (Black Star Square with the gate, arch and
      stands; National Theatre; Nkrumah Mausoleum; Jamestown Lighthouse; Osu Castle; Accra Sports Stadium; Kotoka
      Terminal 3; World Trade Centre; Balme Library), Blender scripts on OSM outlines. Notes `docs/hero/landmarks/notes.md`,
      sheet `docs/screens/hero-landmarks-v1-sheet.jpg`. Left: the terrain fix under the stadium pitch (your yes, then
      the terrain session runs it), your review. The Octagon and the Airport City towers come with their streets
- [ ] Street 3, the Octagon to the University of Ghana (Independence Avenue, Liberation Rd, J.J. Rawlings Ave, Legon Road):
      The Octagon (landmark); CalBank, Ecobank and Standard Chartered head offices and the Accra Ghana Temple hand-built;
      the south end of Independence Avenue as specs (Accra City Hotel, Ministry of Roads and Highways, GCB, ADB House),
      Ridge, Kanda to 37 (Christ the King Parish hand-built), the N4 to Legon and the University of Ghana core (216
      buildings in the Legon style); the Kanda interchange's three tiers fixed in the road solver. Every named building
      is searchable in Fly-to ("Building"). Notes `docs/hero/independence-ave/notes.md`, `docs/hero/n4-legon/notes.md`
- [x] Street 4, the N1 (George Walker Bush Highway, Tetteh Quarshie to Mallam): 50 footprints authored and the green
      faceted building at Achimota hand-built; the SEED tower, Tullow, Deloitte, Nestle, 20 N1, Assemblies of God
      Liberty Centre, Akro-Gate Towers, Famous Hotel, Kata Hostel, Been-To Complex, Victory Bible Church, the Mallam L
      block; the bare frames as frames. West of Kwashieman from the eastbound carriageway's 2024 Street View (the
      westbound one is 2016). Notes `docs/hero/n1/notes.md`, sheets `docs/screens/hero-n1-sheet.jpg`,
      `docs/screens/hero-n1-west-sheet.jpg`
- [x] Street 5, other places: Legon Hill (the Great Hall hand-built, Commonwealth Hall), the University of Ghana beyond
      the core (UG Stadium hand-built, UGMC, the 2010s halls, ISH 1 and 2, 218 old-campus buildings), Oxford Street
      (Number One Oxford Street hand-built), the city's other landmarks (the Ghana National Mosque and Jubilee House
      hand-built, Jubilee House rebuilt with its compound from your photos; Job 600, the Conference Centre, Kempinski,
      Movenpick; Bank of Ghana, Holy Trinity), Ring Road, Makola and the CBD (with the buildings still missing, from web
      photos), Cantonments, East Legon. Notes in `docs/hero/<place>/notes.md`
- [ ] The next places (in progress; order chosen 9 Oct): Kwame Nkrumah Circle, Adabraka, Asylum Down and North Ridge
      (SU Tower and The Bank Square, the new Bank of Ghana head office, hand-built; Ridge Hospital), La and Labadi,
      Airport Residential and Roman Ridge, Osu and Labone, Korle Bu and Bukom, Kaneshie (the market hand-built),
      Achimota School; then, on your word, Accra Academy (the whole campus hand-built), the Supreme Court and the Law
      Courts Complex (hand-built). All visited, and the items each place's notes left for later ("Left") worked through on 9 Oct: what remains has no
      usable reference (no Street View, no photograph) or is low enough for the procedural look. Notes in
      `docs/hero/<place>/notes.md`

### Later tasks (individual, added 8 Oct; PLAN §4 "Later tasks")

- [x] Lighting upgrade for the authored buildings (pulled forward 8 Oct on your word; accepted, on by default on High and Ultra):
  - [x] Sun shadows: three r186 SunLight with 3 cascades on High, 4 on Ultra (one atlas), staggered far cascades
  - [x] Ambient occlusion (N8AO, half resolution on High, fades out above 250-600 m)
  - [x] Tone mapping (ACES chosen over AgX on screenshots) and a day and a night grade; bloom at night; FXAA
  - [x] City reflections in the glass: a reflection probe per 400 m cell; screen-space reflections on Ultra
  - [x] Night lighting of lobbies and shopfronts (screen-space light pools); signs and car parks wait for their tasks
  - [x] Your review of the Airport City reference views (`docs/screens/light-v1-sheet.jpg`, `light-v1-night-sheet.jpg`)
- [ ] Signage on buildings: names, logos, sign boxes, lit at night (which names may appear: your call)
- [ ] Roads upgrade: car parks (surface car parks with bays and markings, raised decks, multi-storey, entrances)

### Still to come (from the plan)

- [ ] **M7 Water:** ocean waves, depth colour, shore break and foam; lagoons and wetlands; the Odaw and drains flowing;
      Weija as a lake; canoes at Jamestown and Chorkor; A/B Gerstner vs FFT
- [ ] **M2 Light and atmosphere:** HDR chain, physical sky and aerial perspective with time of day and presets,
      cascaded shadows, AO, bloom, AA, clouds with shadows, rain and harmattan haze, quality presets, night baseline
- [ ] **M6 Landmarks:** generators for every matching OSM feature, hand-built models of the 11 landmarks
- [ ] **M8 Vegetation:** trees with LODs and impostors, placement from land cover and OSM, wind, dry or green season
  - 12 Oct 2026, built, and on by default on every preset on Kobina's word (`?veg=0` off): 2.05 M trees, shrubs
    and coconut palms placed by the pipeline from the dry-season NDVI, WorldCover, OSM and the hand-built sites' own
    plant lists; six models; a ladder by height on screen (leaf cards, two solid crowns, a 2-triangle impostor) with
    caps per preset, continuous detail inside a canopy, wind, tones by weight, a season; a grass shader in the
    terrain. Every plant is held and chosen in its own worker; the main thread's part is WebGL. Measured: nothing
    from the air; +2.1 to +2.3 ms on High and +7.7 to +8.6 on Ultra at eye level among dense trees. Open: that cost,
    Kobina's review of the look, the licence of the spiderbench-derived models (`ATTRIBUTION.md`), ground cover.
    `docs/worklog/vegetation-session.md`.
  - 14 Oct 2026, grass blades on High and Ultra (`Quality.grassBlades`, `src/render/grass.ts`): as dense as the grass
    shader is green, never through roads, paving or kerbs, placed and culled on the GPU from a 0.5 m field round the
    camera; the Supreme Court's and Jubilee House's lawns are a `lawn` finish with the grass's own look. Measured:
    +0.1 to +0.2 ms on High at eye level in grass, +1.4 on Ultra in open grass, nothing from the air; 0.01 ms a frame
    on the main thread.
- [ ] **M9 Traffic and pedestrians:** lane-graph simulation, far flowing lights, seven vehicle types, pedestrians
- [ ] **M10 Polish:** weather transitions, preset tuning, mobile pass, credits, final deploy and benchmark
- [ ] **M1 Flight:** aircraft, flight model, take-off from Kotoka and respawn, cameras including walk mode, keyboard,
      gamepad and touch, collision, HUD, streaming at speed, audio

### Open questions for you

- [ ] Validation hardware: an M1 or Iris Xe laptop, and which phone? Budgets are scaled on the M3 Pro until then
- [ ] Code licence (the shipped data is ODbL; the code is all rights reserved until you choose)
- [ ] Road "shimmer": I built sun glints on the aggregate and a heat mirage; confirm that is what you meant

## Key stats

### Performance (benchmark flight, uncapped, M3 Pro)

High is 1920 × 1080; Low is a phone viewport. Each milestone's numbers are from its close-out run.

| | M0 | M4 | M3 | M3 final | Budget |
|---|---|---|---|---|---|
| High: fps average / 1% low | 436 / 187 | 302 / 142 | 193 / 90 | 249 / 129 | |
| High: p50 / p99 frame | 2.4 / 4.3 ms | 3.1 / 5.8 ms | 4.6 / 9.9 ms | 4.0 / 6.4 ms | GPU ≤ 6.5 ms here (≈ 14 ms on an M1) |
| Low: fps average / 1% low | 757 / 262 | 658 / 232 | 371 / 138 | 592 / 257 | Low ≥ 30 fps on a phone (M2) |
| Frames over 33 ms (High, Low) | 0, 0 | 0, 0 | 0, 0 | 0, 0 | 0 |
| Draw calls / triangles, High (max) | 49 / 1.06 M | 154 / 1.48 M | 154 / 1.41 M | 154 / 1.40 M | ≤ 1,200 / ≤ 4 M |
| GPU memory, High / Low (max) | 215 / 68 MB | 286 / 90 MB | 180 / 102 MB | 185 / 106 MB | ≤ 1.2 GB / ≤ 450 MB |
| First load at 25 Mbit/s, High | 2.5 s, 5.0 MB | 2.6 s, 5.1 MB | 3.0 s, 5.7 MB | 3.3 s, 6.4 MB | ≤ 10 s, ≤ 10 MB |
| First load at 25 Mbit/s, Low | 2.3 s, 4.6 MB | 2.3 s, 4.6 MB | 2.2 s, 4.3 MB | 2.3 s, 4.9 MB | ≤ 10 s, ≤ 6 MB |

M3's drop in frame rate is flagged in its section below: the terrain and the denser roads, every frame still in budget.
"M3 final" is after the completion pass, on the same flight; read it with care (M3 section, "Completion pass"): most of
the gain over the M3 close-out is run-to-run variation and the M5 session's working tree, not this pass, and 0.3 MB of
the larger first load is the coast field (the rest is M5's building columns).

### The city in data

| | |
|---|---|
| Buildings | 913,895 shipped: 347,925 OSM footprints, 582,080 Open Buildings v3 gap-fill, 284 OSM building parts |
| Roads | 51,476 OSM ways (~6,600 km); 541 bridge ways, 2,270 elevated parts; 61,325 drain crossings at gates |
| Street furniture | 222,553 items and 127,043 cable spans |
| Terrain | 31.25 m detail from −12 to 174 m; 62.5 m ring to 40 km, up to 489 m on the Akuapem ridge; a 15.6 m coast field (smooth waterline, bluffs along 14.8 km of shore) |
| Water | 259 water bodies flattened; 502 rivers, canals and streams in the ground classes |
| Ground | 10 classes at 10 m; Sentinel-2 colour at 10 m over the city and 40 m over the ring |
| Download for the whole city | building packs 13.6 MB, road packs 10.2 MB, terrain 2.4 MB, ground classes 2.6 MB, ground colour 2.6 MB (High), night-light vectors 1.2 MB, textures 9.6 MB |
| Code committed | TypeScript 6,655 lines, Python pipeline 4,123, Rust 331, tools 445; 7 commits, 185 screenshots |

### Tokens used (to 8 Oct 2026, 07:20 UTC)

Summed from the session transcripts, one record per API request. "Processed" counts everything each request sends
and receives: fresh input, cache writes, cache reads and output. Cache reads dominate (542 M): every request re-reads
the conversation so far.

| Work | Model | API requests | Output tokens | Tokens processed |
|---|---|---|---|---|
| Planning (brief, plan, architecture) | Opus 5.5 | 86 | 0.31 M | 17.0 M |
| M0 Foundation | Opus 5.5 | 260 | 0.70 M | 148.2 M |
| M4 Roads | Opus 5.5 | 266 | 0.56 M | 149.2 M |
| M3 Terrain and ground | Opus 5.5 | 295 | 0.46 M | 154.8 M |
| After M3 (wrap-up, this update) | Opus 5.5 | 24 | 0.02 M | 16.8 M |
| M5 Buildings so far (separate session) | Sonnet 5.5 | 141 | 0.39 M | 64.6 M |
| **Total** | | **1,072** | **2.44 M** | **550.5 M** |

Plan usage when this was written: 45% of the current 5-hour window and **94% of the weekly limit** (it resets on
11 Oct). This session's context window is 71% full.

## Lighting upgrade for the authored buildings (8 Oct 2026) — accepted, on by default on High and Ultra

PLAN §4 later task 1, pulled forward on your word; M2's sky, clouds, time of day and TAA are not part of it. Work log:
[worklog/lighting-session.md](worklog/lighting-session.md). Everything is in `src/render/lighting/`; it is on by default on
High and Ultra (you accepted it 8 Oct) and loads only there; `?light=0|1` overrides on any preset (the knobs are at the
end of `Quality`).

**What changed**
- **Sun shadows** from three r186's `SunLight` (one light, cascades in one depth atlas, read by the built-in shader
  chunks, so every material in the scene receives them unchanged), extended to N cascades: splits from the nearest
  possible roof to 1.2 km (High) growing with height, sphere-fitted and texel-snapped, depth and normal offsets per
  cascade texel. The city does not move, so only the nearest cascade re-renders every frame and the far ones take turns
  (their tiles alone are cleared). Small casters (facade detail, walls, props) only in the two nearest cascades.
- **Light balance:** the M0 fill (sky environment plus hemisphere) was twice the sun, right without shadows; with them
  a shadow took a third of the light away. Now sun x3.5, hemisphere x0.5, exposure 0.62, so a shadow keeps about a fifth.
- **Post chain** (pmndrs postprocessing 6.39.5 + N8AO 2.0.1, as pinned in ARCHITECTURE §12): half-float scene with the
  drains' stencil → night light pools → SSR (Ultra) → N8AO → grade (exposure, white balance, ACES, saturation, contrast;
  bloom at night) → FXAA.
- **Reflections:** a cube capture of the city at a probe point per 400 m cell (one face a frame, sky first, then the
  city to 3 km), prefiltered and given to the authored glass as its environment; the glass shader's stand-in for the
  city below the horizon steps aside (`HERO_PROBE`, added by the M5 session). Ultra adds screen-space reflections on the
  glass (the glass marks itself in the scene buffer's alpha).
- **Night:** warm spill from always-lit lobbies and shopfronts (ground-floor authored glass) onto pavements and
  soffits, as screen-space light volumes (no forward lights); more sky fill so the masses read; bloom.

**A/B results (1080p, M3 Pro, uncapped frame time, interleaved rounds)**

| Choice | Result |
|---|---|
| AA in the chain | FXAA 10.8 ms, SMAA 17.1, MSAA x4 16.1 (resolving the MSAA depth for the AO costs ~3 ms through ANGLE/Metal) → FXAA |
| Tone mapping | ACES vs AgX on three views: AgX washed out the shaded streets → ACES, saturation 0.92 |
| AO quality | N8AO Performance / Low / Medium / full resolution all within noise: its cost is fixed passes, not samples → Medium, half res |
| Shadow updates | staggered far cascades: no visible difference in motion, a third fewer shadow draws |

**Benchmark flight, High, authored buildings on** (`docs/perf/2026-10-08-LIGHT*-high*.json`)

| | fps avg | p50 ms | p99 ms | frames > 33 ms | draws max | tris max (M) |
|---|---|---|---|---|---|---|
| light off | 150 | 6.0 | 12.6 | 3 | 182 | 1.94 |
| light on | 95 | 10.9 | 20.0 | 3 | 493 | 5.58 |

Lighting costs ~5 ms a frame at 1080p on this machine (shadows ~2.6, AO ~2.6, the rest the chain); 60 fps holds on
High on a desktop-class GPU, as the amended brief targets. The worst frame (~650 ms) is in both runs, so it predates
the lighting. The shadow passes are over the 2 M triangle budget: shadow proxies for the far cascade are the next step
if needed.

**Screenshots:** `docs/screens/light-v1-sheet.jpg` (Airport City reference views, M5 look vs lit) and
`light-v1-night-sheet.jpg`; singles in `light-v1/`, `light-v1-night/`, A/Bs in `light-grade/`, `light-ssr/`.

**Known issues**
- The M0 sun is fixed (azimuth 215°, 38° up): it sits right behind the `ac-air` pose, so that view shows few shadows.
  Real sun positions and time of day come with M2.
- Car-park and sign lighting wait for those tasks (no car-park geometry or sign parts yet); the light-pool pass takes
  their sources when they exist.
- SSR shows some stepping noise on large panes (Ultra only); the probe reflections are not parallax-corrected.

## M5 Buildings (8 Oct 2026) — in progress, first checkpoint

**Handover, current state, what is left and a running log: [worklog/m5-session.md](worklog/m5-session.md).** Switched on with `?m5=1` while it is being built (the data stays compatible either way, so the M3 view is untouched). Before and
after at five views: [M5-wip-before-after.jpg](screens/M5-wip-before-after.jpg); working shots in [screens/m5-wip/](screens/m5-wip/).

### Done so far

| Plan item | State |
|---|---|
| Reference pass | Done: 17 Google Maps views (satellite and Street View, looking only) plus Commons categories, in [reference-notes.md](reference-notes.md) |
| 1. Typology | **Done** (`pipeline/accra_pipeline/typology.py`, 25 types, 6 district profiles): see the table in [data-report.md](data-report.md) |
| 2. Roofs: own straight skeleton in wasm | **Done**: weighted skeleton (hips, gables as zero-speed ends, height-capped hips, courtyards), eaves, flat roofs with parapets, mono-pitch, fallback chain. Rust crate `wasm/accra-gen` |
| Roof materials | Corrugated sheet (sheets, ribs, seams, rust), clay tile, flat concrete with staining; `roof:shape` and `roof:colour` respected. New / painted / rusted come from the district palettes and the rust patches |
| 3. Facades, LOD1 shader | **First version**: bays laid out per wall segment, framed windows with reveals, sills, burglar bars, louvres, doors, shopfronts with shutters and sign boards, arched windows on places of worship, curtain-wall towers, open frames on unfinished top floors, dado, laterite dust, rain streaks |
| 6. Variety | **Done**, checked: 0 of 533,267 adjacent building pairs share both a wall and a roof colour index |
| 7. Final heights | Guessed heights refined from the known heights around them (67,966 buildings); full source counts in the data report |
| 3. LOD0 facade geometry, rooftop clutter (tanks, bulkheads, dishes, AC units, solar, rebar) | Not started |
| 4. Compound walls and gates | **First version**: `plots.py`, wall packs, wall and gate meshes; see the data report |
| 5. LOD2 and the dithered crossfade | Not started |
| A/Bs | Not run yet: TS vs wasm roofs, LOD2 merged blocks vs impostors, LOD0 facades as geometry vs parallax |

### What was measured

Roof kernel on **every shipped footprint** (913,895, quantised exactly as the packs store them; `docs/perf/2026-10-08-M5-roofcheck.txt`,
tools `wasm/accra-gen/examples/{skelcheck,roofcheck}.rs`):

| | Result |
|---|---|
| Raw straight skeleton | **1 failure in 913,895** (a 24-vertex footprint); 75% of footprints are 4-vertex rectangles with none |
| Hip roofs | 913,385 from the skeleton, 510 without eaves, **0 fall back to a flat roof** (target: under 0.5%) |
| Gable roofs | 912,252 from the skeleton, 1,643 without eaves, 0 flat |
| Speed (native, walls and roof) | 3.2 µs per building on average; slowest footprint 9.5 ms (a 43-vertex compound with two courtyards) |
| Output checks | 0 bad indices, 0 non-finite positions |
| Skeleton fuzzing | 4,000 random skyline (integer and real-valued), star-shaped, weighted and capped shapes: 0 failures |

Streaming and rendering on this machine (High preset, same poses, flag off vs on): chunk generation 1.4–1.7 ms → 2.6–3.0 ms,
triangles +20–27% (0.76 → 0.96 M at Nima, 1.12 → 1.35 M at Makola), GPU memory +45–70 MB. Building packs 13.58 → 16.59 MB gzip because of
the new per-building columns (type, district, front edge, colours, party walls); the flyable download will grow by about a fifth,
and I will trim columns before close-out. The full benchmark flight and the screenshot set at all 14 bookmarks run at close-out.

### How it is built

- **Offline**: `typology.py` reads the footprints, the OSM tags, roads and land use. It writes, per building: type, district profile,
  the outer-ring edge that faces the nearest street, the edges shared with a neighbour (party walls), a neighbour-aware wall and roof
  colour index, and refined heights. They ship as optional pack sections (`b_typ`, `b_fl`, `b_front`, `b_pal`, `b_rdd`, `b_ctx`,
  `b_party`), so packs and runtime of either age still work together.
- **Runtime**: `src/gen/typology.ts` holds what each type looks like (roof odds, pitch, finish, parapets, palettes); `src/gen/buildingsM5.ts`
  decides per building and calls the wasm `BuildingMesher`, which returns positions, uvs, colours, a 4-byte style
  (surface class, type, floors, seed) and a 4-byte wall attribute (segment length, edge class, hash).
- **Shader**: `src/render/materials.ts` reads those attributes; fine detail fades with the footprint of a pixel.

### Decisions and observations

- **Trim sheets**: the facade trim and weathering are procedural in the shader instead of a texture atlas. It costs no download, every
  building gets its own bay layout, and nothing tiles visibly; the A/B listed in the plan was not needed for this part.
- **Heights**: the roof sits on top of the data height minus 0.8 m for pitched roofs (the calibration targets "levels x storey +
  0.8 m"), so the ridge is a little above the old flat-topped box.
- The roof palettes are district-aware (rust and galvanised grey in dense areas, painted colours and tile on estates) and still need an
  art pass with you; the sheet greys read pale under the M0 lighting.

### Known issues so far

- No walls, gates, balconies, awnings, tanks or other props yet; soffits are in the roof mesh only for pitched roofs.
- Buildings are still one merged mesh per chunk out to the streaming radius (no LOD2), so a high cruise loads many more triangles than needed.
- Shop signs are plain coloured boards; towers have no crown or podium.
- The M3 working copy and M5 share the tree: `?m5=1` is required to see any of this until it is accepted.

## M3 Terrain and ground (8 Oct 2026) — awaiting your review

### What M3 delivers

- **Terrain pipeline** (`terrain.py`, 60 s): bare earth from the Copernicus DEM. Building volume comes off (Open Buildings
  heights × coverage), tree canopy is inpainted (WorldCover), and a progressive morphological filter removes what is
  left, so no building or tree bumps remain. Hydro flattening: the sea slopes away below 0 m, 259 inland water bodies sit
  at their shore level (Weija reservoir 14.04 m, Korle Lagoon 1.59 m) with banks raised just above, rivers never run
  uphill. The airfield is flattened by fitted profiles: runway 03/21 2,989 m from 56.3 m at +0.21% (fit RMS 0.9 m), two
  short runways, 12 taxiways and 6 aprons. Heights: detail −12 to 174 m at 31.25 m; a **62.5 m ring to 40 km** (−17 to 489 m: the
  Akuapem ridge, the Weija hills) joins it without a seam.
- **Ground** (`ground.py`, 40 s): ten classes at 10 m (laterite, compacted earth, grass, leaf litter, sparse scrub, sand,
  mud, rock, concrete, water) from WorldCover, OSM areas and waterways (502 rivers, canals and streams), refined by
  Sentinel-2 (dry grass vs green, red laterite vs grey earth; beach sand within 70 m of the sea). **Ground colour** from
  the Sentinel-2 dry-season composite: the city as photographed (used beyond the road radius, so the unloaded city
  still reads as a city), the same with roofs and road surfaces inpainted from the ground beside them (under the road and
  building meshes, no halos), and a 40 m ring. Nine more CC0 ambientCG scans as KTX2 texture arrays.
- **GPU terrain** (`src/render/terrain.ts`): one 20 × 20-quad patch drawn instanced (2 draws). Heights come from the
  heightmaps in the vertex shader with the same Catmull-Rom bicubic as the CPU sampler, so roads, buildings and the
  camera stand on exactly what is drawn. CDLOD quadtree by 3D distance with morphing (7.8 m near the camera, coarser
  with distance; no cracks found in a magenta-sky check at six views, either mode). Per-pixel normals from slope maps
  carry the full 31 m relief at any mesh LOD (1.5× relief boost in the shading only).
- **Ground shading:** Sentinel-2 colour, graded warm until M2's lighting (the M0 sky's blue ambient turned the dusty
  grey-brown mauve); up close the class textures, the four nearest 10 m cells height-blended within 150 m and the
  dominant class to 500 m, modulating that colour rather than replacing it, so every plot keeps its real colour.
  Lagoons, the reservoir and rivers are dark and glossy until M7 brings water. Street lighting at night as before.
- **Roads on the new terrain:** split along the terrain LODs' grid lines coarsest first, only until each piece lies
  within 1 cm of the surface (merged into convex pieces first), lines only where their chord leaves it; a small lift
  with distance where the terrain mesh is coarser than the roads. The bridge decks were re-solved on the new heights.
- **Loading:** the first view needs the terrain (2.1 MB), the city colour (1.2 MB on High, 0.3 MB on Low) and the 80 m
  ring colour (0.2 MB). The roof-free ground colour, the ground classes (2.6 MB), the ground textures (5.2 MB) and the
  night light (overview, 1.2 MB) load once the city is flyable.
- **Built-up carpet** (finished 8 Oct, after the M3 commit): beyond the building streaming radius the terrain rises by
  the ring's building coverage × 4.5 m, the mean building volume the bare-earth step removed. At those ranges that is
  a pixel at most; a roof texture for the ring's 40 m colour was tried and dropped because a roof there is under a
  pixel. The far city's real mass comes with M5's LOD2 buildings.
- **Debug:** `?debug` panel with relief exaggeration (×1–6, terrain only), Earth curvature and the LOD mode;
  `?curve=1` turns curvature on from the start (terrain and sea drop by d²/2R: 125 m at 40 km).

### Completion pass (8 Oct, after the M3 commit)

You asked to complete the terrain work. Everything in the plan was ticked, so I went back over what M3 had left open:
the reference views the plan names but the acceptance never checked, and the frame-rate regression.

**Reference views.** Legon hill (138 m) and Achimota (89 m) are right. **The coastal bluffs at Jamestown and Osu were
not:** the coast between Korle Gonno and La stands on a 10–17 m terrace that ends in a short, steep bank (beach, then a
bare bank about 40 m wide in plan with gullies, then the plateau, at Osu Castle and Ussher Town on the satellite
layer), but the 30 m DEM spreads that drop over ~100 m, so from the sea it read as a gentle slope. On the way I found the
waterline itself was a 31 m staircase (land and sea cells), the scalloped shoreline in the M3 shots at Labadi.

**The coast field.** A 31.25 m heightmap can hold neither, so a small field carries them instead and the ground is
reshaped from it at any resolution:

- **Pipeline** (`terrain.py coast_field`, 9 s; `python -m accra_pipeline.terrain coast` recomputes it alone, then
  `python -m accra_pipeline.pack terrain` rewrites only terrain.bin): on a 3.9 m analysis grid, the signed distance to a
  smooth waterline (the 10 m WorldCover sea, the same edge the ground classes and Sentinel colour show, smoothed), and
  the bluffs: the mid-height line between the ground 50–80 m inland of a first guess and the beach in front of it, kept
  where the ground rises 4 m or more within ~200 m of the water and the line faces the sea (it fades out where it turns
  up a valley side), a few metres of irregularity along it. Out at 15.6 m: waterline distance, distance to the bluff
  line, top and toe heights. Bluffs along 14.8 km of shore; rise p10 / p50 / p90 5.9 / 8.4 / 14.4 m. +0.31 MB in
  terrain.bin (delta-coded like the heights; float16 would have been 0.45 MB).
- **Runtime** (`coastHeight` in `terrainSampler.ts`, mirrored in the terrain vertex shader on the same half floats):
  within 45 m of the waterline the ground follows a 1:16 beach, so the waterline is smooth; at a bluff the plateau
  holds its height to the edge, a face 1.4 × its height wide (~35° on average) drops to the toe, and the beach in front
  is cut to the toe height. Roads, buildings and the camera stand on it like on the rest of the terrain. The fragment
  shader takes the slope from the model (central differences), so the faces shade at full sharpness at any mesh LOD;
  steep faces get the rock texture and a weathered laterite tint. The CPU keeps only the texels where the model acts
  (20% of them, ~2 MB per sampler rather than 5).
- **Checks:** heights picked from the rendered depth against the CPU sampler: median 3–150 mm with the model on (metres
  when it is switched off on the GPU only), so both run the same function. Two million random points: the CPU's sparse
  grid, the full field and both shader paths give identical heights. Korle Lagoon and the other inland water are
  untouched. Cost: +22 ms of decoding in the world worker before buildings start, +8 ms on the main thread, +5 MB GPU
  memory; no measurable frame cost.

Before and after at six views: [M3-coast-sheet.jpg](screens/M3-coast-sheet.jpg) (in "before" the model is switched off
in the shader only, so buildings stand where it puts them); single shots in [M3-coast](screens/M3-coast/); every
bookmark again in [M3c](screens/M3c/).

**Frame time.** Profiling at the three fixed poses, uncapped: the terrain costs ~1–1.2 ms a frame on High and all of it
is fragment work (drawn with a depth-only shader, it costs nothing measurable). Switching off its parts one at a time
(street light, class border noise, the class merge loops, the ring textures inside the city, the coast) saved under
0.2 ms together; the rest is texture sampling and three's standard PBR lighting, which M2 replaces. One real saving:
the ground and road texture arrays used the GPU's maximum anisotropic filtering (16×). At street level, 1080p, 4× takes
the frame from 3.6 to 2.8 ms with no visible difference (the detail fades with distance anyway; crops compared at 16×,
8× and 4×). `texAniso` is now 4 on Low–High and 8 on Ultra (`?qset=texAniso:0` for the maximum).

The benchmark flight cannot see it: it is mostly aerial, and the same build with 16× and 4× gives 254 and 249 fps on
High, 593 and 592 on Low. Its numbers did rise since the M3 close-out (High 193 → 249 fps, p99 9.9 → 6.4 ms; Low 371 →
592), but the M5 session's flag-off run this morning already measured 247 fps on High with M3's code, so that is run
conditions and M5's working tree rather than this pass. JSON: `docs/perf/2026-10-08-M3c-*.json`.

### Acceptance checks

| Check | Result |
|---|---|
| Akuapem ridge and Weija on the horizon | The ridge reads as a green hill line behind Ashongman–Adenta from the city at 60 m (it rises only ~0.5° above the horizon, as in reality); unmistakable from the air. Weija's hills and reservoir from the west ridge view. Haze e-folding 40 km (was 26) |
| No building or tree bumps | None seen in 21 street/drone/horizon views and 28 bookmark shots |
| Lagoons and the runway flat | Picked points on Weija reservoir: 13.73–13.74 m everywhere; runway profile fitted, ±0.9 m RMS from the DEM |
| M4 vs M3 side by side | [M3-contact-sheet.jpg](screens/M3-contact-sheet.jpg), street sets in [M3-street](screens/M3-street/) vs [M4-street](screens/M4-street/) |
| Coastal bluffs at Jamestown and Osu (reference pass) | Added in the completion pass: banks of 6–15 m with a beach below from Korle Gonno to La, [M3-coast-sheet.jpg](screens/M3-coast-sheet.jpg) |

### Performance (uncapped, M3 Pro, same flight as M0 and M4)

| | High | Low | Budget |
|---|---|---|---|
| fps average / 1% low | 193 / 90 (M4: 302 / 142) | 371 / 138 (M4: 658 / 232) | |
| p50 / p99 / worst frame | 4.6 / 9.9 / 28.8 ms (M4: 3.1 / 5.8 / 26.6) | 2.8 / 6.5 / 14.4 ms (M4: 2.1 / 3.4 / 22.3) | |
| Frames over 33 ms | **0** | **0** | 0 |
| Frame time while GPU-bound (p50) | 4.6 ms | 2.8 ms | ≤ 6.5 ms here (≈ 14 ms M1) |
| Draw calls / triangles (max) | 154 / 1.41 M (M4: 154 / 1.48 M) | 42 / 0.49 M (M4: 42 / 0.83 M) | ≤ 1,200 / ≤ 4 M |
| GPU memory (max) | **180 MB** (M4: 286) | 102 MB (M4: 90) | ≤ 1.2 GB / ≤ 450 MB |
| Flyable at 25 Mbit/s | 2.97 s, 5.7 MB (M4: 2.6 s, 5.1 MB) | **2.20 s, 4.3 MB** (M4: 2.3 s, 4.6 MB) | ≤ 10 s, ≤ 10 / 6 MB |

**Regression, flagged:** average frame rate is down a third on High and 44% on Low, though every frame stays inside the
budget. Profiling at fixed poses (uncapped, toggling one thing at a time) puts the cost in two places:

- **The terrain, about 1–1.5 ms a frame on High at 1080p** (0.3 ms on Low): the surface is evaluated in the vertex
  shader (16 height fetches a vertex, 32 where LODs morph) and shaded per pixel from Sentinel colour, slopes and the
  ground classes; the close-range texture splat is about a third of it. M4 drew a static mesh with one painted texture.
- **The roads, about 0.5 ms:** draped on a 7.8 m terrain instead of a 62.5 m one they carry about twice the triangles
  (1.1 M at street level), even after adaptive splitting brought the first version's 2.9 M down.

Two things cut the cost on the way: textures only out to 500 m on High (beyond ~0.3 m a pixel their detail is gone; at
600 m up the 1.2 km version cost 0.9 ms for nothing visible), and proper CDLOD quarter patches (my first version drew
all four children of a split node, over-tessellating every LOD band). Building generation is unchanged (3.1 µs a
building).

**The GPU timer is not trustworthy on this machine** (`npm run bench` now prints the frame p50 first). With nothing drawn but the sky it reports 6.7 ms while frames take
0.2 ms, and M4's 4.55 ms "GPU per frame" was already above its own 3.3 ms average frame. ANGLE's Metal timer seems to
follow clock state and frame pacing rather than work. The table therefore gives the frame time while GPU-bound; the
raw timer value stays in the JSON (`gpuMsAvg`, 8.0 ms High, 2.7 ms Low) for comparison only.

Early runs on this milestone showed clusters of 50–160 ms GPU frames (2–11 per flight, in both LOD modes). The
benchmark now records the shader program count, terrain node count and position with every long frame; on the final
build none occurred in either preset, and the program count stayed flat (no compiles mid-flight). I'm keeping an eye on
it.

### A/B results

| Choice | Result | Decision |
|---|---|---|
| Terrain LOD: clipmap vs CDLOD | Benchmark flight on the first build: clipmap 245 fps / CDLOD 177 on High, 428 / 458 on Low. That CDLOD drew all four children of every split node; with proper quarter patches, at three fixed poses, they cost the same (4.6 vs 4.8, 4.1 vs 4.1, 4.6 vs 4.5 ms; 170–190 k triangles each) | **CDLOD**: same cost, and its LOD follows 3D distance, so climbing morphs detail away smoothly where the clipmap drops whole levels at altitude thresholds. `?qset=terrain:clipmap` keeps the other |
| Splatting: four 10 m cells height-blended vs dominant class only | first build, flight on High: 177 vs 193 fps; at fixed poses the dominant class saves ~0.1 ms within 500 m. The blend softens class borders and lets grass blades or pebbles cross them, which shows within ~150 m | **Hybrid**: the blend within 150 m, the dominant class to 500 m (dithered switch, no ring) |
| Macro colour: KTX2 vs WebP | download 1.84 vs 1.58 MB (city + ring, full resolution), first load 3.21 vs 2.83 s on High (no Basis transcoder before the city appears), **GPU memory 182 vs 257 MB** (3200 × 2000 RGBA8 with mipmaps is 34 MB a texture, ETC2 4.3 MB) | **KTX2**: the transcoder is needed for the road and ground textures anyway, and 75 MB of GPU memory matters on Low |
| Splat distance 1200 vs 500 m (High) | frame at 600 m up 5.4 vs 4.5 ms; bench pose 4.9 vs 4.5 ms; no visible difference | **500 m** (Low 300, Medium 400, Ultra 800) |
| CDLOD range 128 vs 192 grid steps | 1.43 vs 1.61 M triangles max, fps within noise | **128** on Low–High, 192 on Ultra |
| Road draping: fixed 7.8 m grid vs adaptive | 2.9 M vs 1.1 M road triangles at a street pose (62.5 m grid as in M4: 0.5 M, but roads would float or sink up to a metre on the new terrain) | **Adaptive** (1 cm surfaces, 6 mm lines) |
| Ground colour grade | raw Sentinel colour rendered mauve-grey under the M0 sky; a blue-under-green guard at 0.9 / 0.75 / 0.65 of green, plus saturation 1.2 and a warm balance | **0.65 guard**, until M2's physical lighting re-tunes it |
| Haze e-folding 26 / 40 / 55 km | the Akuapem ridge barely shows at 26 km; at 40 km it reads without flattening the mid-distance | **40 km** |

### Screenshots

Bookmarks: [docs/screens/M3/](screens/M3/); M4 vs M3 side by side: [M3-contact-sheet.jpg](screens/M3-contact-sheet.jpg).
Street level, drone and horizon views at the same poses as M4: [M3-street](screens/M3-street/) (compare
[M4-street](screens/M4-street/)), night: [M3-street-night](screens/M3-street-night/).

### Known issues

- The ground colour is Sentinel-2 at 10 m: from 100–300 m up the ground between buildings is soft, and the city
  colour carries roof colours a few metres around buildings beyond the road radius. Up close the textures carry it.
- Water inside the detail area (lagoons, the reservoir, rivers) is a dark glossy ground until M7 brings water surfaces;
  outside it, inland water is only its photographed colour.
- The colour grade (saturation, warmth, blue guard) compensates the M0 sky's blue ambient; M2 should replace it.
- Relief exaggeration is debug-only and moves the terrain alone: buildings, roads and the camera keep true heights.
- The Odaw and other narrow rivers are 10 m pixels wide in the classes, so they read as thin dark lines from the air.
- Roads at 1–2.4 km are lifted up to 1 m above the terrain so coarser terrain LODs never cover them (under a pixel).
- Bluffs are one smooth face each (a few metres of irregularity along the line); no gullies, boulders or rock
  platforms at the toe yet. The 7.8 m terrain mesh cannot follow the crest exactly: between vertices it can sit up to
  ~1–2 m below the true surface there (roads follow the mesh; buildings sink 0.6 m, which hides most of it).
- Buildings whose footprint straddles a bluff stand on foundations down to its toe.

## M4 Roads (7 Oct 2026) — reviewed (8 Oct: on to M3, then M5)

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
