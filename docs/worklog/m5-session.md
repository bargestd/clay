# Work log and handover: M5 Buildings

**Keep this file current.** Whoever works on M5 appends to the log (§9), ticks §5 and updates §1 as things land. It is written so
that a new session or account can continue without the history of the one that started M5.

Last updated: 8 Oct 2026, ~08:40 BST. State: **first checkpoint done, nothing committed, behind `?m5=1`.**
HEAD when this was written: `f7eb904` (M3 committed by the other session). All M5 work is uncommitted in the working tree (§8).

---

## Now

8 Oct 2026, ~14:30 BST. Committed Airport City as `0924200`. Since then (uncommitted):
street 2, the landmarks: nine hand-built models in game on High and Ultra (Black Star Square with the gate, the arch
stand and the grandstands; National Theatre; Nkrumah Mausoleum; Jamestown Lighthouse; Osu Castle; Accra Sports
Stadium; Kotoka Terminal 3; World Trade Centre; Balme Library). Blender scripts on OSM outlines, a registry, a runtime
loader. Notes `docs/hero/landmarks/notes.md`, sheet `docs/screens/hero-landmarks-v1-sheet.jpg`.
Next: Kobina's review of the landmarks; the stadium terrain fix (below); then street 3 once the route is confirmed.

## Waiting on you

- [ ] The Octagon to Legon route (PLAN M5 Track B, street 3), to confirm before that street starts.
- [ ] Roof palette direction (rust and galvanised grey in dense areas, painted colours and tile on estates).
- [ ] Commit the landmarks (uncommitted since `0924200`).
- [ ] Yes or no to the stadium terrain fix: `flatten_stadiums` in `pipeline/accra_pipeline/terrain.py` (pitches inside
      stadiums flat at the pitch level; 6 stadiums, 108 cells of 31.25 m). The terrain session reviewed it and will run
      `run terrain` and `pack terrain` (shared data) on your yes.

Decided 8 Oct: lighting, signage and car parks are later individual tasks (PLAN §4 "Later tasks"); Airport City extends
north along Liberation Road to the Tetteh Quarshie Interchange.

---

## 0. Read this first

- **What M5 is:** [PLAN.md](../PLAN.md) §4 "M5 Buildings", [BRIEF.md](../../BRIEF.md) §2 "Buildings", [ARCHITECTURE.md](../ARCHITECTURE.md) §5.4 (typology),
  §7.4 (LOD), §7.5 (generators and the roof kernel). The acceptance criteria are at the end of the PLAN entry; they are repeated in §5.
- **Rules of the project** (from the brief): look at the result in a real browser after every meaningful change; prototype A/Bs
  where listed and record the numbers; no needless tests; ask before dropping or shrinking a feature; milestone close-out = clean
  build, screenshots of every bookmark, benchmark on High and Low, PROGRESS.md and ATTRIBUTION.md updated, commit, show the user.
- **User:** Kobina, an experienced three.js engineer and 3D artist. They steer with feedback and reference images.
- **Open questions to the user** (asked 8 Oct, unanswered so far; defaults I am proceeding with are in brackets):
  1. Roof palette direction: rust and galvanised grey in dense areas, painted colours and tile on estates [keep, they said nothing].
  2. Commit work in progress? [no: nothing is committed until they ask or the milestone closes].
  3. Order of the remaining work [compound walls and gates, then LOD0 detail and rooftop clutter, then LOD2].
- **Another Claude session works in the same checkout** (the M3 terrain session, listed as "BRIEF.md planning"). Rules in §8.

Quick orientation (all from the repo root):

```bash
git status --short                      # the uncommitted M5 files are listed in §8
npx tsc --noEmit -p tsconfig.json       # typecheck
(cd wasm/accra-gen && cargo test --lib --release)   # 16 tests: skeleton, fuzz, roof builder
node tools/m5shots.mjs --out=check --poses=makola-air,east-legon    # real-GPU screenshots with M5 on (§2)
```

---

## 1. Current state

| Plan item | State | Where |
|---|---|---|
| Reference pass | **Done** (17 Google Maps views, looking only, plus Commons category pages) | [reference-notes.md](../reference-notes.md) "## M5 Buildings" |
| 1. Typology | **Done**: 25 types, 6 district profiles, street context, party walls | `pipeline/accra_pipeline/typology.py`, `src/gen/typology.ts` |
| 2. Roofs: own straight skeleton in wasm | **Done**: weighted skeleton, hips, gables (zero-speed ends), capped hips, courtyards, eaves, flat roofs with parapets, mono-pitch, fallback chain | `wasm/accra-gen/src/{skeleton,roof,lib}.rs`, `src/gen/buildingsM5.ts` |
| Roof materials | **Done** first version: corrugated sheet (sheets, ribs, seams, rust), clay tile, flat concrete with staining | `src/render/materials.ts` |
| 3. Facades, LOD1 shader | **First version done**: per wall segment bays, framed windows with reveals, sills, bars, louvres, doors, shopfronts with shutters and sign boards, arched windows on worship buildings, curtain-wall towers, unfinished top floors, dado, dust, rain streaks | `src/render/materials.ts` `FACADE_GLSL` |
| 3. LOD0 facade geometry and rooftop clutter | **Not started** | §5.2 |
| 4. Compound walls and gates | **First version done**: plots stage, wall packs, wall and gate meshes; needs a close-up gate pass, wire and a bench | `pipeline/accra_pipeline/plots.py`, `src/gen/walls.ts`, `pack.py write_walls` |
| 5. LOD2 with dithered crossfade | **Not started** | §5.3 |
| 6. Variety | **Done and checked**: 0 of 533,267 adjacent pairs share both a wall and a roof colour index | `typology.py` `neighbour_palettes` |
| 7. Final heights | **Done** (refine guesses from known neighbours; counts in the data report) | `typology.py` |
| A/Bs (TS vs wasm roofs, LOD2 blocks vs impostors, LOD0 facades geometry vs parallax) | **Not run** | §5.4 |
| Close-out (shots at 14 bookmarks, bench High and Low, docs, commit, review) | **Not started** | §5.7 |

Measured so far: §4. Known issues: §7.

---

## 2. How to run, view and verify

**See it** (any dev server on this tree): `npm run dev`, then open `/?m5=1&bm=makola&view=low` (also `view=overview`; any bookmark id from
`public/data/v1/bookmarks.json`). Without `?m5=1` you get the M3/M4 look. The flag is `m5Enabled()` in `src/core/flags.ts`; the page forwards
it to the generation workers in their init message (`src/workers/pool.ts`). Flip the default to on when the user accepts M5.

**Screenshots** (real GPU Chromium via Playwright; starts and stops its own vite on :5175, does not touch :4173 or `dist/`):

```bash
node tools/m5shots.mjs --out=NAME --poses=nima-air,makola-kojo      # named poses from tools/m5poses.json -> docs/screens/NAME/
node tools/m5shots.mjs --out=NAME --bm=makola:low,legon:overview    # bookmarks
node tools/m5shots.mjs --out=NAME-before --m5=0 --poses=...         # flag off = the M4/M3 look, for before/after
# options: --base=URL (use a running server) --q=high|low --size=1600x900 --night --qset=a:b --wait=ms --stats
```

Poses (lat/lon to local metres) are generated by `tools/m5/make_poses.py` into `tools/m5poses.json`. The in-app Browser pane **pauses animation
frames when it is hidden**, so page scripts that wait for `window.__accra.ready` time out there; use the Playwright tool instead.

**Pipeline** (Python via uv; from `pipeline/`):

```bash
uv run python -m accra_pipeline.run typology pack     # typology ~35 s, then pack ~45 s (rewrites public/data/v1 and docs/data-report.md)
uv run python ../tools/export_footprints.py           # cache/stage/footprints.fp (88 MB, git-ignored) for the Rust validators
uv run python ../tools/m5/district_types.py           # type and district mix around each pose
```

`pack` deletes and rewrites every pack and regenerates the tracked `docs/data-report.md`; tell the other session before running it.

**Rust kernel** (from `wasm/accra-gen/`):

```bash
cargo test --lib --release                                    # 16 tests incl. a 4,000-shape fuzz of the skeleton
cargo run --release --example skelcheck -- ../../pipeline/cache/stage/footprints.fp     # raw skeleton over every footprint
cargo run --release --example roofcheck -- ../../pipeline/cache/stage/footprints.fp [fallbacks.txt]   # whole shell, all styles
npm run wasm                                                  # (repo root) rebuild src/wasm/pkg/*, which is tracked in git
```

**Checks before saying done:** `npx tsc --noEmit -p tsconfig.json`, `npm run build`, no console errors in the shots output.

---

## 3. Reference: data, formats, parameters

### Pipeline order and files

`overview` → **`typology`** → … → `pack`. `typology.py` reads `cache/stage/{buildings_h,osm,overview}.pkl` and writes
`cache/stage/buildings_t.pkl` (atomically); `pack.py` uses `buildings_t.pkl` when it exists, else `buildings_h.pkl`. Registered in
`pipeline/accra_pipeline/run.py`. Everything is deterministic (`hash_arr(key, salt)` is lowbias32, the same function as `src/core/hash.ts`).

### Building pack columns added in M5 (all optional; `src/data/pack.ts` decodes them when present)

| Section | Type | Meaning |
|---|---|---|
| `b_typ` | u8 | type code, table below |
| `b_fl` | u8 | flag bits: 1 shopfront, 2 courtyard, 4 corner (unused), 8 landmark (unused) |
| `b_front` | u8 | index of the outer-ring edge facing the nearest street (255 = none); numbered on the quantised ring exactly as stored |
| `b_pal` | u8 | wall colour index (low nibble, 0 to 15), roof colour index (high nibble, 0 to 11); neighbours within 3 m never share both |
| `b_rdd` | u8 | distance footprint to street, 0.5 m units (255 = 120 m or more). Not used by the runtime yet |
| `b_ctx` | u8 | district profile |
| `b_party` | u16 | bit k set: outer-ring edge k (k < 16) lies within 30 cm of another building (terraces, shared walls) |

Types (`TYP` in `src/gen/typology.ts`, `typology.py`): 0 unknown, 1 compound, 2 bungalow, 3 villa, 4 block, 5 mixed, 6 unfinished, 7 kiosk, 8 hut,
9 shed, 10 warehouse, 11 church, 12 mosque, 13 school, 14 hospital, 15 hotel, 16 tower, 17 midrise, 18 retail, 19 civic, 20 market, 21 fuel,
22 carport, 23 construction, 24 stadium, 25 transport. District profiles (`CTX`): 0 informal, 1 commercial, 2 planned, 3 estate, 4 industrial, 5 sparse.

Typology rules in short (thresholds in `typology.py`): OSM tags decide first (`tag_type`); then land use areas (education, hospital, stadium, market,
military, industrial); then height and footprint (tower: 26 m+ and 220 m²+; midrise 17 m+ near arterials or commercial land; large boxes;
tiny things: kiosk only beside a street in a shopfront context, else hut in informal areas, else shed); mid-height buildings become mixed
(near a street, probability by district), unfinished (2 to 4 storeys, probability 0.24 informal, 0.18 planned, 0.12 sparse, 0.05 else), villa
(low-density areas), block, or compound; one-storey buildings become compound (courtyard, rows, dense areas) or bungalow (detached,
squarish, low coverage). District: coverage within about 100 m (10 m raster, 21-cell box blur), mean footprint, land use.

### Runtime attribute formats (per vertex, `ChunkMesh` in `src/gen/buildings.ts`)

position f32x3, uv f32x2, colour u8x3 (normalised, linear), `aStyle` u8x4 = [surface class, type, floors, seed], `aWall` u8x4 = [wall segment length in
0.25 m units, edge class (0 side, 1 front, 2 party), segment hash, 0]. Surface classes (`CLS`): 0 wall plaster, 1 bare block, 2 glass, 3 metal,
4 gable wall, 5 parapet, 6 sheet roof, 7 tile roof, 8 flat concrete roof, 9 underside (soffit). Wall uv = (metres along this segment from 0,
metres above the ground datum = terrain at the building centroid). Roof uv = (metres along the eave, metres up the slope); flat roofs use world metres.

### wasm API (`BuildingMesher`, `wasm/accra-gen/src/lib.rs`; layout produced by `src/gen/buildingsM5.ts`)

`add(rings:u8[], ring_len:u16[], verts:i32[], params:f32[12 per building], bytes:u8[12 per building], ox, oy, quant)` for one chunk's slice of the pack
arrays (quantised, relative to the chunk centre). `params`: 0 style (0 flat, 1 hip, 2 gable, 3 mono-pitch), 1 pitch (rise/run), 2 overhang m, 3 max
rise m (0 none; capped hips get a flat top), 4 yBase, 5 yEave (wall top), 6 yGround (uv datum), 7 parapet height m, 8 unused, 9 front edge, 10 party
mask, 11 spare. `bytes`: 0-2 wall rgb, 3-5 roof rgb, 6 wall class, 7 roof class, 8 type, 9 floors, 10 seed, 11 spare. Getters: `positions, uvs, colors,
styles, walls, indices, vertex_count, index_count, counts` (counts = skeleton, without eaves, hip instead of gable, flat fallback, mono-pitch, skipped).
Fallback chain per building: requested style with eaves, then without eaves, then hip, then flat with parapet. Heights: pitched eave = data height
minus 0.8 m (the height calibration targets levels x storey + 0.8 m), flat deck = height minus 0.25 m plus the parapet.

### Shader (`createBuildingMaterial` in `src/render/materials.ts`)

`defines.M5` is set when the flag is on; the old M0 window shader is kept in the `#else` branch. Roof classes (6 to 8) get sheet, tile or concrete shading;
all other classes go through `facade()`. Fine detail fades with `lod = smoothstep(0.06, 0.45, metres per pixel)`. `fwidth` must stay outside branches.

---

## 4. Measured results so far

Roof kernel on every shipped footprint (913,895; `docs/perf/2026-10-08-M5-roofcheck.txt`): raw skeleton 1 failure; hips 913,385 skeleton + 510 without eaves, 0 flat;
gables 912,252 + 1,643 without eaves, 0 flat; 3.2 µs per building natively (walls and roof), slowest footprint 9.5 ms; 0 bad indices, 0 non-finite values.
Typology and variety: [data-report.md](../data-report.md) "## Building types (M5)". Rendering (High, same poses, flag off vs on): chunk generation 1.4 to 1.7 ms →
2.6 to 3.0 ms, triangles +20 to 27%, GPU memory +45 to 70 MB; building packs 13.58 → 16.59 MB gzip (+22%). **The benchmark flight and the 14-bookmark
set have not been run for M5 in their final form.** Baselines for the comparison are the M3 numbers in [PROGRESS.md](../PROGRESS.md).

Preliminary benchmark (8 Oct, work in progress build `dist-m5` on :4175, same build with `?m5=1` and without, `docs/perf/2026-10-08-M5wip*.json`, no building detail yet):

| Preset | | flyable (25 Mbit/s) | fps avg | p50 ms | p99 ms | worst ms | frames > 33 ms | draws | tris (M) | GPU timer ms |
|---|---|---|---|---|---|---|---|---|---|---|
| High | M5 on | 6.28 s* | 194 | 4.7 | 10.1 | 21 | 0 | 159 | 1.81 | 8.05 |
| High | M5 off | 2.93 s | 247 | 4.0 | 7.1 | 35.5 | 1 | 154 | 1.40 | 6.23 |
| Low | M5 on | 2.40 s | 545 | 2.3 | 3.9 | 21.1 | 0 | 42 | 0.66 | 1.83 |
| Low | M5 off | 2.44 s | 480 | 2.4 | 5.6 | 20.3 | 0 | 42 | 0.48 | 1.99 |

\* The 6.28 s was not reproduced by the throttled `--flyable` probe in `tools/m5shots.mjs` (25 Mbit/s, 40 ms RTT, cache off): M5 on 2.84 s, off 2.49 s, M5 on with `uploadMB:12,maxNewMeshesPerFrame:24` 2.48 s.
So the real cost is about +0.35 s on High and it is the per-frame upload budget (larger meshes), not the download (6.06 MB both). Decide at close-out whether `Streaming.pump()` should raise the upload budget until the view is flyable; re-run the bench to confirm the 6.28 s was variance.

---

## 5. What is left, in the order I am doing it

### 5.1 Compound walls and gates (pipeline plots stage + runtime)

Goal: plausible walls along plot edges in residential areas, a gate on the street frontage, mapped `barrier=wall/fence/gate` winning (544 mapped lines are in
`overview.pkl["lines"]["barrier"]`, gate nodes in `osm.pkl["points"]`).
Plan: new stage `pipeline/accra_pipeline/plots.py` after `typology`. (1) street area from the road centrelines; blocks by `polygonize`; (2) in blocks with
walled types in `planned`, `estate` or `sparse` districts, plots from a Voronoi partition of the building boundaries (samples every 3 m), clipped to the block
shrunk by the street setback and to 14 m around the building; (3) wall segments along the plot edges on the street frontage and (only when both neighbours
are walled) between plots; skip where the building front already sits on the street line; (4) one gate per plot on the frontage nearest the building's front
edge, width 3 to 3.6 m (vehicle) or about 1.2 m (pedestrian), colour by hash; (5) mapped walls replace generated ones within 1.5 m. Informal-dense areas get
no walls (maybe sheet fences along some frontages). Output: wall polylines with kind, height class, material and gate records, shipped as a new pack kind
(`w_i_j.bin`, listed in the manifest like the road packs `r_i_j.bin`, fetched only near the camera).
Runtime: `src/gen/walls.ts` in the workers, a new layer kind (`protocol.ts` `LayerKind`, `streaming.ts` layer spec, `layers.ts`) with a radius like the road
detail (about 450 m minus 2 x height above ground). Wall: extruded box 1.8 to 2.4 m, 0.2 m thick, pilasters every 3 to 4 m on panel walls, terrain draped,
materials: white panel, cement render, bare block, sheet; gates as metal leafs (black, maroon, blue). Optional wire above. Triangle budget: about 6 to 8
per 3 m of wall, keep under 350k in the LOD0 radius. Report wall km by source (mapped vs generated) in the data report.
Acceptance: walls and gates visible at the low passes in Osu, East Legon, Legon and Madina; mapped walls respected; counts reported.

### 5.2 LOD0 facade geometry and rooftop clutter

New layer kind `bdetail` (building detail inside `lod0Radius`, shrinking with height): (a) merged mesh per chunk: window frames, reveals and sills as thin boxes, burglar-bar
grilles on ground-floor windows, balconies with lattice rails on mixed fronts (Kojo Thompson Road is the reference), roller shutters, awnings, sign boards,
AC units under windows, soffits and fascia; (b) instanced props through `src/render/props.ts` (`Props.set(key, Float32Array)`, stride 6: type, x, y, z, heading,
variant; use a key range that does not clash with the road detail's chunk keys): black water tanks on stands, stair bulkheads, dishes, AC condensers,
solar panels and water heaters, rebar columns on `unfinished` roofs, antennas. Placement per building is seeded and type driven. Keep the shader windows underneath;
the geometry sits on top. Budget: under 0.8 ms generation per building, LOD0 within budget at Makola (bookmark 3) on High.

### 5.3 LOD2 with the dithered crossfade

Today buildings stream to `min(max(minLoadRadius + agl x 2.2, minLoadRadius), maxLoadRadius)` (High 2.3 to 6 km) as full LOD1 meshes (about 50 vertices each). Plan: LOD1 out
to about 2 km on High (`quality.ts`, shared with the M3 session, keep hunks small), a coarse layer beyond. Candidates for the A/B: (a) merged blocks computed offline per chunk
(group by height bin and roof class, `buffer(+1.2).buffer(-1.2)`, simplify 1.5 m, one extrusion per block, shipped as a section or file); (b) impostors; a cheap first version is
"simplified boxes" built at runtime from the same data (no soffits or detail, about 8 vertices each). Crossfade: per-mesh fade value set from `onBeforeRender`, screen-door discard
with interleaved gradient noise (the building material already has such a fade at the streaming edge, `uFadeR`), hysteresis so nothing flickers; both levels visible during the overlap.
Acceptance (from the brief): no popping visible from cruise altitude.

### 5.4 A/Bs required by the plan (record numbers in PROGRESS.md)

1. TypeScript vs wasm for roofs and facades: needs a TS twin of the skeleton and roof builder (about 600 lines); measure µs per building in a worker the way the M0 `genbench` does (`window.__accra.genbench`).
2. LOD2 merged blocks vs impostors (§5.3). 3. LOD0 facades as geometry vs parallax (§5.2).

### 5.5 Data size

Building packs grew 22% from the new columns. `b_rdd` is unused (drop it or use it for shopfront decisions), `b_fl` is mostly derivable from the type and the ring count, `b_ctx` could
share a byte with `b_fl`. Target: building packs at most about 15 MB gzip, flyable download still under 10 MB High and 6 MB Low (`tools/bench.mjs` measures it).

### 5.6 Polish backlog (do after the above, in this order of visibility)

Sign boards with lettering and per-shop colours; church steeple or cross and a mosque dome and minaret generator (types 11 and 12); tower podium and crown; school verandahs and hospital deep eaves;
fuel canopies; ridge caps and roof clutter on sheet roofs; palette review with the user (the greys read pale under the M0 lighting; M2 will change the light); night look of lit windows on the
new walls; burglar-bar aliasing at mid distance; soffit quads are in the roof mesh only for pitched roofs.

### 5.7 Close-out checklist (PLAN §2 step 4, plus the M5 acceptance)

- [ ] roof fallback under 0.5% (already met: report the numbers in the final PROGRESS entry), neighbour-variety check passes (met), type distribution reported (met)
- [ ] LOD0 within budget at Makola on High; no frame over 33 ms in the benchmark flight on High and Low; compare with the M3 numbers and flag any regression with its cause
- [ ] `npm run build` clean, no console errors
- [ ] `npm run shots -- M5` (14 bookmarks, overview and low, into `docs/screens/M5/`): the harness builds `dist/` and serves `vite preview` on :4173, so tell the other session first, and add `&m5=1` to the URL in `tools/shots.mjs` (or flip the default flag). Delete the WIP folders `docs/screens/m5-wip*` or keep the before/after sheet
- [ ] `npm run bench -- M5` into `docs/perf/`
- [ ] PROGRESS.md final entry (changes, perf table against M3, screenshots, A/B results, known issues); ATTRIBUTION.md (nothing new so far: palettes are original, references are links only); the M5 checklist block near the top of PROGRESS.md; landmarks.md unaffected
- [x] default on: **on High and Ultra since 10 Oct 2026, on Kobina's word** (done by the Water session at his request). The flag is now a quality field, `Quality.m5` (`src/core/quality.ts`; `?m5=0|1` overrides at any quality); `src/core/flags.ts` and `m5Enabled()` are gone, `createBuildingMaterial` and the gen pool's init take it from `q`. Low and Medium keep the M0 shells and the legacy shader path, so that path stays
- [ ] commit by path (§8), then show the user the screenshots and wait for their go

---

## 6. Decisions

| Date | Decision | By |
|---|---|---|
| 8 Oct | Work in the same checkout as the M3 session (not a worktree) | user |
| 8 Oct | M5 behind `?m5=1`; pack format changes additive only (optional sections) so either side keeps working | me |
| 8 Oct | Facade trim and weathering are procedural in the shader, not a texture atlas (no download, per-wall layout, no tiling) | me |
| 8 Oct | Roof skeleton: ring-based event handling with cleaning, weights per edge (0 = vertical wall) instead of a special gable construction | me |
| 8 Oct | Walls are one quad per wall segment with its own vertices so the shader gets length, class and hash | me |
| 8 Oct | Typology and street context are offline; palettes and looks are runtime content (`typology.ts`), so tuning never needs a data rebuild | me |

---

## 7. Known issues and gotchas

- One footprint defeats the raw skeleton (key 9937514, 24 vertices); 510 hips and 1,643 gables lose their eaves; the slowest footprint takes 9.5 ms in one job.
- Heights are loose: guessed heights are 29.5% of buildings (type guess), refined from neighbours for 67,966.
- Shop sign boards are plain; burglar bars alias a little at mid distance; no balconies, AC units, tanks, dishes, walls or gates yet; towers have no crown or podium.
- The M0 lighting is flat, so sheet greys and whites look pale and some walls over-bright; M2 owns that.
- GPU memory and triangles rise (§4) and LOD2 does not exist yet, so a high cruise loads far more than needed.
- `src/wasm/pkg/*` is tracked: rebuild with `npm run wasm` after any Rust change and keep those files in the commit. The M0 `Extruder` API is kept (the genbench worker uses it). The crate is `["cdylib", "rlib"]` so native tests and examples build.
- Editing worker modules while another session's page is open makes vite reload that page; avoid long runs of edits to imported files while the other session is running its harness.
- GLSL: `patch` is reserved; define `hash12` before functions that use it; derivatives (`fwidth`) outside non-uniform branches.
- Building bases use `TerrainSampler.heightAt` (bicubic since M3); do not use removed APIs (`meshHeightAt`, `TerrainData.meshStride`).
- `tools/export_footprints.py` must be rerun after any change to footprints or typology if the Rust validators are to see them.

---

## 8. Coordination and git

- **The other session** is the M3 terrain session (listed as "BRIEF.md planning"). It committed M3 as `a97a78d` and `f7eb904`, owns `src/render/terrain.ts`, `terrainMaps.ts`, `world.worker.ts`, the ground pipeline,
  and usually has a vite dev server on :5173. Message it (SendMessage, address from ListAgents) before: running `pack` or any stage that rewrites `public/data`, running `npm run shots`/`bench`
  (they use :4173 and `dist/`), or editing `quality.ts`, `main.ts`, `protocol.ts` beyond a tiny hunk. It asked for notice and has been cooperative.
- **Never** `git add -A`, `git stash`, `git reset` or `git checkout` over files you did not write. Stage by path.
- Uncommitted M5 files at the time of writing: modified `.claude/launch.json` (entry `accra-m5`, port 5175; remove if unwanted), `docs/{ARCHITECTURE,PLAN,PROGRESS,data-report,reference-notes}.md`,
  `pipeline/accra_pipeline/{pack,run}.py`, `src/data/pack.ts`, `src/gen/{buildings,palettes}.ts`, `src/render/materials.ts`, `src/stream/layers.ts`, `src/wasm/pkg/*`,
  `src/workers/{gen.worker,pool,protocol}.ts`, `wasm/accra-gen/{Cargo.toml,src/lib.rs}`; new `pipeline/accra_pipeline/typology.py`, `src/core/flags.ts`, `src/gen/{buildingsM5,typology}.ts`,
  `tools/{export_footprints.py,m5poses.json,m5shots.mjs}`, `tools/m5/`, `wasm/accra-gen/{src/roof.rs,src/skeleton.rs,examples/}`, `docs/M5-handover.md`, `docs/perf/2026-10-08-M5-roofcheck.txt`,
  `docs/screens/M5-wip-before-after.jpg`, `docs/screens/m5-wip/`, `docs/screens/m5-wip-before/`. Do not commit until the user asks (or the milestone closes); then commit these paths only.
- Memory: `~/.claude/projects/-Users-kobina-WebstormProjects-accra-above-1-files/memory/m5-buildings-in-progress.md` holds a short version of §0 and §8.

---

## 9. Log (newest last; append as you go)

**8 Oct 2026**

- ~03:00 Started. Found another session busy in the same checkout (M3 terrain, uncommitted work, dev server on :5173, pack stage running). Asked the user how to coexist; they chose the same checkout.
- 03:30-08:00 Read the plan, architecture, pipeline and runtime. Reference pass (17 views). Wrote the weighted straight skeleton and roof/wall builder in Rust (`skeleton.rs`, `roof.rs`), unit tests and a 4,000-shape fuzz;
  validated on all 913,895 footprints (1 raw failure, 0 flat fallbacks); fixed the cases that failed (parallel edges of different speed overtaking each other, near-event caps, per-edge fragment lists for speed).
- Wired it into the app behind `?m5=1`: wasm `BuildingMesher`, `buildingsM5.ts`, roof shading, attributes. Built `typology.py` (25 types, district profiles, street context, party walls, neighbour-aware palettes, refined heights),
  added optional pack columns, recalibrated the district rules against Nima, Makola, East Legon, Airport Residential.
- Wrote the facade shader (bays per wall segment, openings, shopfronts, towers, unfinished floors, weathering) and the per-segment wall attributes. Made a before/after sheet; updated PROGRESS, PLAN, ARCHITECTURE, data report; production build clean.
- 08:30 Messaged the user with the checkpoint; the other session confirmed M3 still loads on the regenerated packs. Wrote this handover at the user's request ("log where you are and what's left, update as you go").
- Next: §5.1 compound walls and gates.
- 08:00-09:15 Compound walls and gates (§5.1): `plots.py` (oriented plot per building in the frame of the nearest street, half-plane clips by neighbour bisectors and the street edge, compounds merged under 2.2 m, walls minus facades and earlier walls, gates, OSM mapped walls win),
  ran city-wide in 132 s: 386,791 walled buildings, 234,892 compounds, 607,246 generated wall lines (20,325 km), 171,751 gates, plus 544 mapped lines (71.6 km) and 549 mapped gates. `pack.py write_walls` writes one `w_i_j.bin` per 2 km tile (152 files, 9.5 MB gzip in total, 16 to 80 KB each, fetched only near the camera).
  Runtime: `decodeWalls` in `pack.ts`, `buildWallMesh` in `src/gen/walls.ts` (boxes along the polylines draped on the terrain, pilasters every 4 m on panel walls, gate leaf between two posts), layer kind `walls` through protocol, worker, streaming and `wallLayer`; walls use the building material with the new surface class `fence` (10).
  Checked at Osu, East Legon, Kaneshie and from the air (`docs/screens/m5-wip/`); debug map tool `tools/m5/plots_debug.py`.
- 09:15-09:50 LOD0 building detail (§5.2, v1 as instanced props): `src/gen/buildingDetail.ts` places, per building and seeded: water tanks, stair bulkheads, roof AC condensers, solar heaters and panels, dishes (flat roofs only), rebar stumps at the corners of `unfinished` roofs, and on the street-facing wall
  shop awnings and sign boards (mixed), door canopies and wall AC units (houses), wall AC units (mid-rise). `src/render/props.ts` got eleven models (PROP ids 20 to 30, BPROP in the worker). New layer kind `bdetail` (protocol, streaming file = building pack, worker route returning the props as a RoadDetail, `buildingDetailLayer`), added in `main.ts` with the wall layer when `?m5=1`.
  Refactored the per-building planning into `planBuilding()` in `buildingsM5.ts` so the shell and the detail agree on heights and roofs. Written, not yet compiled or looked at when this was logged.
- Tooling: `tools/lib.mjs` now takes `PREVIEW_PORT` and `OUT_DIR` (default 4173 and dist), `bench.mjs` and `shots.mjs` take `--m5`; `dist-*/` is git-ignored. Preliminary benchmark (M5 on, then the same build with the flag off) runs on :4175 into `dist-m5`.
- LOD2 decision (§5.3): merged blocks computed offline per chunk, `lod2.py` -> one section per tile (height bin, buffer-close +1.2 m / -1.2 m, simplify 1 m, representative type, district and roof colour index of the largest member), a cheap runtime mesh (flat-roofed prisms, vertex colours, no facade shader), crossfade by complementary screen-door dither with per-mesh uniforms set in `onBeforeRender`. The A/B against impostors is still owed.

**8 Oct 2026, new session ("Buildings task quality and scope")**

- ~11:20 Read the log, brief, plan and progress; typecheck clean; shot Airport City as it is (`docs/screens/hero-before/`): generic boxes.
- Kobina raised the target (faithful buildings on High and Ultra, street by street). Amended BRIEF (quality target, buildings, LOD, presets
  and targets: High becomes a desktop-class preset, the M1 60 fps target moves to Medium), PLAN (M5 Track A procedural, Track B authored,
  streets in order, risks 15 to 19), ARCHITECTURE §7.5.1 (authored buildings), the LOD table and the targets.
- `tools/hero/inventory.py`: every building in a box or along a road ref, with tags, height source and look-only links ->
  `docs/hero/<name>/inventory.{json,md}`. Airport City (wide box): 282 buildings of 9 m or more; most heights come from the raster, so floors are counted from reference.
- 11:45-15:30 Authored buildings, first working version (`?m5=1`, High/Ultra, `?hero=0|1`):
  - spec types `src/hero/types.ts` (curtain, punched, ribbon, frame, solid, diagrid, mosaic skins; tiers; parts anchored to a side or a rect,
    with their own storey ladder; balconies; arcades with arches; canopies; roof parapet, plant, crown, canopy, mast, antennas);
    registry `src/hero/index.ts` (areas load lazily in the workers); Airport City specs `src/hero/areas/airportCity.ts` (24 buildings).
  - generator `src/gen/hero/` (outline runs and arc-length resampling, insets, rounded corners; facade systems as real geometry; three
    streams: structure, small detail that fades out beyond `heroDetailR` (450 m High, 800 m Ultra), glass); the wasm kernel skips authored
    buildings (style < 0); the building detail layer skips them; Open Buildings footprints match `ob@x,y` by area centroid within 3 m.
  - materials `src/render/heroMaterial.ts`: opaque PBR with finish detail from a tileable noise texture, weathering; glass with tinted
    reflectance, a darker city reflection below the horizon, interior mapping (rooms, ceiling panels, desks, blinds, lit rooms), mullion
    lines drawn at range.
  - tools: `tools/hero/inventory.py` (now with OSM point names inside each footprint), `map.py` (labelled footprint map),
    `look.py` (Street View viewpoints aimed at a building), `make_poses.py` -> `tools/hero/poses.json` (`m5shots.mjs --posefile=`),
    `tools/profile.mjs --extra= --pose=`.
  - reference pass: notes `docs/hero/airport-city/notes.md` (Street View 2024 on the main roads, 2016 inside, Commons photos).
  - cost (1080p, M3 Pro, uncapped): street 4.4 -> 4.9 ms, from 250 m 6.3 -> 6.0 ms (noise), after splitting the detail stream and moving
    noise to a texture (first version cost +1.7 ms). Screens: `docs/screens/hero-v1/`, `hero-v2/`, sheet `docs/screens/hero-airport-city-v1-sheet.jpg`.
- 16:30-19:00 Later tasks recorded (PLAN §4 "Later tasks": lighting upgrade, signage, roads upgrade with car parks). Stanbic Heights rebuilt
  from two close views and the satellite (curved balcony bay under a slatted steel sail on a mast, sign blade, ledges, taupe east box and blue
  slot, set-back glass top floor; the annex on a stone terrace). New generator features: floor ledges, raised terraces, part balconies, sail
  canopies, blades, tier shifts (leaning slabs), tower cranes, skip specs for duplicate footprints. Corridor inventory (718 buildings, 45 of 15 m+)
  with `inventory.py --road --clip --circle`; reference pass on Liberation Rd (Aug/Sept 2024); 40 buildings authored. Cost at the interchange:
  street 4.3 -> 4.8 ms, 300 m up 6.3 -> 6.5-6.8 ms (1080p, uncapped).
- 19:00-21:00 Commit 42f55c6. The Signature (Commons photo + satellite; new `cut` tiers with planted terraces). Villagio rework (white ends, green
  mosaic, overhang). New: `procedural` spec overrides (roof, pitch, material, colours, height through the wasm kernel), `open` skin (canopies),
  `ribbed` metal finish, rooftop `solar` arrays, labelled zoom maps (`map.py --clip --out`). Second pass of the core: 70 more buildings.
- 8 Oct, after 0924200: Landmarks, street 2: Blender 5.2 headless pipeline (`blender/lib/accra.py`, `blender/landmarks/*.py`, sites from
  `tools/hero/landmark_sites.py`, registry `tools/hero/landmark_registry.py` -> `src/hero/landmarks.gen.ts`, loader
  `src/render/landmarks.ts`; material names carry the look; `drape_*` objects follow the terrain; double-sided hero materials).
  Nine models; replaced footprints include imagery false positives inside `clear` areas (event tents on the parade ground, the
  mausoleum pools, parked aircraft on T3's aprons). New: registry `ground` (where a model's ground level is sampled, for the
  stadium's pitch) and `nowalls` (world rectangles where generated compound walls are left out, `buildWallMesh(..., cut)`;
  Balme's forecourt). Stadium terrain: the DTM's stand embankments bury the east lower tier; fix proposed to the terrain session
  (`flatten_stadiums`), which reviewed it (crash on Tema outside the grid, a no-op blend band, level too high: all fixed), waiting
  on Kobina. T3's departures road is drawn about 1 m up by the roads layer (no crossing to lift it): roads upgrade task.
- 8 Oct, after 427d1ae (landmarks committed; stadium terrain fix approved, handed to the terrain session): Independence Arch and
  the Black Star Square stands rebuilt from closer photos (three ribs on sloping legs, closed land side, open VIP level, lower
  stand on piers, star tripod; stands with flared-column arcades, flag-striped fascias, ribbed roofs, sectioned tiers). Loader:
  `ground-<group>-*` objects stand on the lowest ground under their group. Shots `docs/screens/lm-v2/`.
- 8 Oct: Kobina: the arch is good, the stands were not (no V-fork pillars; sent a side and back photo). Stands rebuilt on that
  photo: butterfly roof on a valley beam with flared-head columns, V-fork frames at both ends with the coat of arms and the
  stripes, ochre back box on posts and fins, raked tiers open underneath. Shots `docs/screens/lm-v3/`.
- 8 Oct: committed the arch and stands (6a44342), The Octagon (f002069). Street 3 started (route: Independence Avenue from the
  Octagon to 37, Liberation Rd done, J.J. Rawlings Ave (N4) to the University of Ghana gate, Legon Road to Balme). Inventory and
  map `docs/hero/independence-ave/` (696 buildings). Hand-built in Blender (sites tool now takes explicit anchors): CalBank head
  office, Ecobank head office, Standard Chartered head office, Accra Ghana Temple (7365345). Specs `src/hero/areas/independenceAve.ts`:
  Accra City Hotel, Ministry of Roads and Highways, GCB head office, ADB House, the sand slab west of the National Theatre, AMA
  (33cda1c). Kobina asked that every built building be searchable: `tools/hero/name_index.py` -> `src/hero/names.gen.ts`, the
  "Building" group in Fly-to (`src/ui/menu.ts`); rerun after adding specs or models. Next: the Ridge cluster (MTN, GNAT Heights,
  the tower by Ecobank, the North Ridge blocks, College of Physicians and Surgeons, CalBank's car park), then 37.
- 8 Oct evening: CalBank's Nsaa drawn open with filled side squares (Kobina's close-up). Kanda (Ako Adjei) interchange fixed in the
  road solver (whole roundabout lifted as one flat deck; deck-over-deck clearance), then regenerated terrain (the approved stadium
  fix, run here since the terrain session had not), roads and pack (d317574); messaged the terrain and lighting sessions before.
  More Ridge specs (Republic Bank, Castle Rd curved block, courtyard block, 57 Independence Ave, insurance block, LDS chapel).
- 8 Oct night: Kanda to 37 (estate flats, Adinkra Heights, 37 Military Hospital, Christ the King Parish hand-built), then the N4 to
  Legon (Gulf House, the East Legon blocks seen on Street View) and the University of Ghana core (216 buildings in the Legon style
  via the procedural kernel, 59 named; no generated compound walls on campus). Notes docs/hero/n4-legon/notes.md.
- 8 Oct late: street 4, the N1 (4df3b54, c9254ba, 29b8f9f, then this one): inventory `docs/hero/n1/` (8,143 buildings).
  Dzorwulu (SEED tower, Tullow, Deloitte, Nestle and the tower behind it, the curved glass office by the Petroleum
  Commission and the crane beside it), Achimota (20 N1; the green faceted building hand-built, `n1_green.py`),
  Akweteyman (Assemblies of God Liberty Centre, Akro-Gate Towers) and Kwashieman (the market block, the yellow-trimmed
  block). Many of the tallest footprints are frames or building sites in 2024 (`frame()` helper) or stale; west of
  Kwashieman the highway's Street View is May 2016, so it waits. Notes `docs/hero/n1/notes.md`, sheet
  `docs/screens/hero-n1-sheet.jpg`. Next: street 5, other places (Legon's Great Hall, the halls and the main gate
  first).
- 8 Oct night: the N1 finished, Kwashieman to Mallam (Kobina: "finish n1"). The eastbound carriageway has Aug/Sept 2024
  Street View all the way (only the westbound one is 2016): 30 more footprints, among them Famous Hotel, Hotel De
  Kofcee, Kata Hostel, Been-To Complex, Victory Bible Church International and the Mallam L block; two- and
  three-storey pitched-roof blocks through the procedural kernel (`pitched()` in n1.ts). Shots `docs/screens/n1-v2/`,
  sheet `docs/screens/hero-n1-west-sheet.jpg`. The lighting upgrade is now on by default on High (b374f3c): shots from
  here on are lit; `light=0` for like-for-like with older ones. Next: street 5.
- 8 Oct night: street 5 started with Legon Hill (ec5fcef): the Great Hall and its clock tower hand-built
  (`great_hall.py`), the rest of the hill in the Legon style via the procedural kernel (area `legon-hill`), notes
  `docs/hero/legon-hill/notes.md`. Checked the two other roundabouts the Kanda fix lifted whole: Dimples Roundabout on
  the N1 at Abelemkpe and the University junction on the N4 (Okponglo). Both come out as one flat deck over the road
  below, with the slip roads ramping up to it (`docs/screens/rb-check/`). The stadium's east lower tier still loses
  its bottom row or two to terrain at the north-east end (`lm-ss-in`): left as it is. Next on campus (references
  needed; no Street View on the campus roads): the University of Ghana Medical Centre, the four new halls (Sey,
  Kwapong, Nelson Aka, Limann), Jubilee Hall, ISH 1 and 2, the Central Cafeteria, JQB, then Mensah Sarbah and the main
  gate; then Oxford Street, Ring Road, Makola and the CBD.
- 9 Oct: the University of Ghana, beyond the core: UGMC (stone-panel blocks), the four 2010s halls and Jubilee Hall
  (procedural courtyard rings), the UG Stadium hand-built (`ug_stadium.py`), ISH 1 and 2, and 218 buildings of the old
  campus in the Legon style (`ugCampus.ts`). New in the generator: `procedural.roofOnly` (the kernel's roof over
  authored walls, for L/T/U plans) and `roof.hip` (a hip over a rectangle). Note: one Commons API call (credits for the
  UGMC photos) went out with Kobina's email in the User-Agent header by mistake; later calls use a plain one.
- 9 Oct: Oxford Street (Osu): inventory (766 buildings), Number One Oxford Street hand-built, 14 Oxford Street (the
  folded aqua glass tower, from its own outline), Oxford Street Mall with the frame going up behind, 37 Oxford Street,
  Urbano Hotel and the Hemingway block, the Danquah Circle block, Piccadilly Casino, Mark Cofie House. Notes
  `docs/hero/oxford-st/notes.md`, sheet `docs/screens/hero-oxford-st-sheet.jpg`. Next: Ring Road, Makola and the CBD.
- 9 Oct: Ring Road (inventory, Societe Generale) and the city's other landmarks: the Ghana National Mosque and Jubilee
  House hand-built (`national_mosque.py`, `jubilee_house.py`; OSM's "Flagstaff House" points sit about 400 m off, the
  building is relation/7892588); the Ministries district (Job 600, AICC, Kempinski, `ministries.ts`); street 3's unnamed
  slab is the Movenpick Ambassador Hotel (rewritten); central Accra (Bank of Ghana, Holy Trinity Cathedral, `cbd.ts`).
  Sheet `docs/screens/hero-city-landmarks-sheet.jpg`. Next: Makola and the CBD, Cantonments, East Legon.
- 9 Oct: Jubilee House rebuilt with its compound from four photos Kobina sent: four corner towers (not two) whose
  outer faces sweep out to a ridge at each corner, maroon slots, the glazed front slot, the mint podium and canopy, the
  wings on grass berms, the forecourt and lawns, the ring road and roundabouts, the front wall, the gate and the two
  gatehouses. The landmark registry takes `drop` now (footprints a model draws itself). Draped ground polygons are cut
  into triangles of at most 8 m, or big ones cut through the terrain and hide each other. Shots
  `docs/screens/lm-v5/`.
- 9 Oct: the CBD buildings still missing, from web photos (Commons; one Daily Graphic photo, looked at only) and Street
  View: GCB Bank Makola and High Street, Akosa Plaza, the new block by the post office, r7809204, the Hall of Trade
  Unions, the Treasury Road block, the EPA (low confidence), and fifteen Accra Technical University blocks
  (`cbd.ts`). The inventory's p775642523 and p389939159 are parts of the World Trade Center and the Octagon, already
  hand-built. Commons rate-limits its API after a few calls; `index.php?action=raw` and `Special:FilePath` still
  answer. Shots `docs/screens/cbd-v2/`. Next: Cantonments, East Legon.
- 9 Oct: Cantonments: inventory (12,879 buildings; the file lists the 1,344 of 7 m and more), area `cantonments` (`cantonments.ts`): Ghana Free Zones Authority,
  the curved glass office on Rangoon Lane, the Dade Street office, The Bank Hospital, Vanguard Heights, the Second
  Cantonments Close block, two frames, the US Embassy and USAID, El-Wak Stadium's stands. Notes
  `docs/hero/cantonments/notes.md`, shots `docs/screens/cant-v1/`. East Legon inventory done (24,986; the file lists
  the 3,841 of 7 m and more, `--min-h=7`, to keep the files small). Next: East Legon.
- 9 Oct: East Legon: area `east-legon` (`eastLegon.ts`): The Gallery's four towers, Oasis Park Residences, the block
  beside Clifton Place, Mensvic Grand Hotel, Despite Automobile Museum, A&C Mall, the Spintex Road furniture box.
  Notes `docs/hero/east-legon/notes.md`, shots `docs/screens/el-v1/`. Street 5's last places done for now; what is
  left (no view or no reference) is listed in each area's notes.
- 9 Oct afternoon: the next places, chosen in this order: Kwame Nkrumah Circle, Adabraka, Asylum Down and North Ridge
  (area `circle`), then La and Labadi, then Airport Residential and Roman Ridge. Circle: GCB Towers, Trust Towers,
  Wesley Towers, Holy Spirit Cathedral, the mast tower, two Open Buildings heights corrected (86 m and 71 m blocks that
  are 4 and 7 storeys). SU Tower hand-built (`su_tower.py`) after Kobina pointed out its slanted corner frames: the
  spec kernel cannot draw slanted facets, so it is a landmark. Next: The Bank Square (new BoG head office).
- 9 Oct: The Bank Square (the new Bank of Ghana head office, Adjaye Associates) hand-built (`bank_square.py`): the
  Tower and the Urban Block in the precast grid with lantern crowns, the east block, the pavilions, the solar canopy,
  the site wall; the registry clears the works-era sheds on the site. Next: La and Labadi, then Airport Residential
  and Roman Ridge.
- 9 Oct: La and Labadi (area `la-labadi`): La-Palm Royal Beach Hotel and Labadi Beach Hotel through the kernel's hip
  roofs, La Beach Towers as frames, the Artists Alliance Gallery. Note: `procedural.roofOnly` over an irregular outline
  drew only roof edges (the gallery); `roof.hip` covers the bounding box, so it overhangs irregular plans.
- 9 Oct: Airport Residential and Roman Ridge (area `airport-residential`): IRIS Boutique Apartments, The Lennox, the
  Mankata Avenue blocks, Astoria Palms, Meridian 2, Tower Cascades, the Yooyi Loop frame; the Open Buildings heights
  run high here (8 storeys read 51 m). PROGRESS: street 5 ticked, "the next places" added.
- 9 Oct: Ridge Hospital (Greater Accra Regional Hospital) at Kobina's request, in `circle.ts`: the plank-mosaic block
  (mosaic cells widened to 6 m to get its long staggered windows: a mosaic window fills at most one cell), the blue
  glass top floor, the colonnade. The circle area's bounds now reach x 2500.
- 9 Oct: Osu and Labone (area `osu-labone`): the Ringway tower, the four pink towers, the Odweni Lane block, the tower
  on stilts, the South Link block. Job 600's stair towers had been detected twice by Open Buildings (72 and 77 m pale
  towers beside it): skipped in `ministries.ts`. Next: Korle Bu, Kaneshie, Achimota.
- 9 Oct: Korle Bu (area `korle-bu`): the Teaching Hospital's administration block and pavilion, five ward blocks, the
  Bukom Boxing Arena's patterned drum (Commons references).
- 9 Oct: Kaneshie (area `kaneshie`): the Kaneshie Market Complex in its pre-branding cream.
- 9 Oct: Achimota School (area `achimota`): all 58 OSM buildings in its style (white, dark grey tile hip roofs through
  the kernel), the halls and houses in Fly-to; the clock tower waits. PROGRESS "next places" updated.
- 9 Oct: Kaneshie Market Complex hand-built (`kaneshie_market.py`) after Kobina pointed out its missing exterior and
  colour: yellow frames, white block screens, the teal fascia, the cresting parapet and the barrel vaults behind it.
  The yellow is drawn on Kobina's word (the brand-colour rule gives way to what the building is known by); logos and
  slogans still out.
- 9 Oct: Kaneshie Market reworked from Kobina's notes: the roof one row of parallel vaults (the first version ran vaults
  in from every side, crossing and doubling the roof); the wavy band on the highway front only, following the roof; the
  screen blocks modelled from his close-up (slot round a tongue, U and arch rows whose tongues join, dots at those
  joints), as real openings. Gotcha: the glTF export keeps one vertex per face corner for flat-shaded faces; welding
  (`bmesh.ops.remove_doubles`) and `done(smooth=True)` on coplanar facade geometry halved the file (5.1 to 2.6 MB), and
  splitting it below 65,535 vertices per object keeps 16-bit indices.
- 9 Oct: GPU instancing for landmark parts that repeat. `accra.py`: `template_mesh()`, `instances()` (linked
  duplicates under an Empty) and `export(..., gpu_instances=True)` write EXT_mesh_gpu_instancing. `landmarks.ts` turns
  each instanced node into one THREE.InstancedMesh at the anchor (named `landmark_<id>_inst`, so the lighting's caster
  prefix still applies); `heroMaterial.ts` routes the haze position, normal and facade uv through `instanceMatrix`
  under USE_INSTANCING (the non-instanced path is unchanged). Kaneshie Market: 4,614 blocks as two shapes, GLB 2.8 to
  0.6 MB; the vaults lowered to clear the band by 0.2 m. Instancing saves file size and GPU memory, not drawn triangles.
- 9 Oct: Kaneshie Market's parapet reshaped from Kobina's note and the panorama: a separate band in front of the
  pilasters (which run up behind it), its bottom arches and its top the mirror image (peaks over the pilasters,
  scallops over the bays), the vault ends with dark rims showing in the dips just over the peaks.
- 9 Oct: Accra Academy hand-built as a campus (Kobina: "very important, attention to detail"): `accra_academy.py` and
  the clock tower `accra_academy_tower.py` (the tower is in neither OSM nor Open Buildings: placed from the satellite at
  the hall's west corner). New: the site tool exports points and roads (`"grounds": True`); the registry takes
  `"clear"` without outlines (a campus) and an `extent` for a model with no footprint; the loader stands instances under
  a `perch_*` Empty on their building's ground group or on the terrain. Hip roofs on L/T/U plans as the union of hips
  over maximal rectangles. 2.7 MB with 10k instances.
- 9 Oct: Kaneshie: the Open Buildings "building" south of the market was the Kaneshie Second footbridge lying across
  Dr. Busia High Street; skipped (Kobina), the roads' footbridge shows (`docs/screens/kn-v1/kn-footbridge.jpg`).
- 9 Oct: the Supreme Court of Ghana and the Law Courts Complex hand-built (Kobina), both with their grounds and fences:
  `supreme_court.py` (563 KB, 2.2k instances: columns, balusters, windows, AC units, fence parts, trees) and
  `law_courts.py` (600 KB, 4.2k instances). Notes and references: `docs/hero/courts/notes.md`. Gotchas:
  - a Builder that is never `.done()` exports nothing, and no error says so (the Law Courts' curtain walls went missing);
  - `ground-<group>` takes one alphanumeric token, so `ground-sccourt-walls` and `ground-scnorth-roofs`, not
    `ground-sc-court`;
  - the generated compound walls round an old footprint show as a red-brown band unless the registry's `nowalls`
    covers them.
- 9 Oct: the next places' "Left" items begin (Kobina: "continue with the original list"; the list itself is done).
  First, Achimota School's administration block hand-built with its clock tower (`achimota_admin.py`, 140 KB), placed
  on way/146922939 with the entrance where the satellite has it, not on OSM's path. The registry takes out the
  generated walls round the old plot.
- 9 Oct: Kaneshie Market's stair bays from the Commons photos: the corners' bays on the front and the sides solid
  yellow with one small barred window, closed below (Left list).
- 9 Oct: Accra Academy's Left items: the Science Resource Centre's breeze-block stair tower and dome; the Dining Hall
  as an L under two gables, with its lean-to and steps. New in the loader: a ground group named `mid*` stands on the
  mean of its five ground samples instead of the lowest. All the campus buildings use it, with walls 4 m deep, because
  the slope buried uphill sides by up to 9 m (the Dining Hall's wing).
- 9 Oct: Accra Academy refined from Kobina's photos: the arched main gateway (pylons with lattice lanterns, the great
  arch, gatehouses, black gate), the palm avenue, the hall's broad front steps, and the clock tower rebuilt to the photo.
  The tower is now part of the campus model on the hall's ground; it used to be a separate model on its own lower
  ground, below the hall's platform. Gotcha: a lattice drawn at a box's face plane is hidden by the box; put it a few
  centimetres in front.
- 9 Oct: the K. G. Konuah Hall's front from Kobina's marked-up aerial: two steps to the long landing L2 (run out between
  the two blocks), a flight to L1 and a flight to the drop-off; two-level steps behind the hall to the higher ground.
  The tan landings and the white steps are drawn as slabs in the hall's own axes.
- 9 Oct: Holy Spirit Cathedral hand-built with its bell tower (`holy_spirit.py`, 490 KB). The tower stands in the notch
  at the north-east corner of OSM's plan (Street View on Barnes Avenue). The registry drops an Open Buildings ghost at
  the south transept; the spec in `circle.ts` is gone.
- 9 Oct: La-Palm Royal Beach Hotel's gate hand-built (`la_palm_gate.py`, 250 KB): towers, wing walls, lattice fence,
  flags, island (Commons photos). The flags are a drape object so each hangs at its pole's ground.
- 9 Oct: Kaneshie's "Oil Dome" identified (Royalhouse Chapel's auditorium). With no photograph it is a spec: a maroon
  hip roof over plain cream walls (`roofOnly` with a solid skin, so no office windows).
- 9 Oct: Korle Bu: University of Ghana Medical School as a spec (frame of grey slabs and fins, pink render). The
  Urology Centre stays procedural: there is no usable reference.
- 9 Oct: Achimota Mall in a new area `achimota-mall` (module written before its import in `index.ts`). Its 8 m storey
  is drawn as a 4.4 m glazed ground storey under the canopy plus the wall above, so the glass doesn't run full height.
- 9 Oct: Premium Place and Advantage Place (Ridge) as specs from Street View; both are drawn at twelve storeys, not
  the height data's 57 to 60 m. Kaneshie First Light: no office blocks to author.
- 9 Oct: Heritage Tower (UBA) and Africa Trade House identified behind the WTC and given specs at 16 and 15 storeys
  (the height data had 88 m for both).
- 9 Oct: Osu's two unclear blocks: Access Bank (a white frame drawn as a part one storey 10.8 m tall, with a frame
  skin round a curtain infill) and the slim grey tower with its red stripe (a part 0.9 m wide anchored to the south
  face).
- 9 Oct: Airport Residential's 72 m cluster, from Agostinho Neto Road: an unfinished frame of twelve storeys and its
  core, an ochre tower of fourteen with a crane, a four-storey block.
- 9 Oct: East Legon's three "towers" identified: an office block on Boundary Road (9 storeys), the 5-storey block on
  Garden Road, and an unfinished 10-storey frame on Spintex Road (detected twice).
- 9 Oct: East Legon: 80 Spintex Road (the GCB branch) and Radford University College as specs. Gotcha: an anchored
  part needs a straight run, so `round` on the outline can leave it with nowhere to go.
- 9 Oct: La: Zenith University College as a spec; La General Hospital left procedural (no picture of the new building).
- 9 Oct: Cantonments' residential Left items: The Bank Hospital Annex, the Second Cantonments Close flats,
  15 Abokobi Road and its neighbour, the unfinished block on Fifth Circular Road.
- 9 Oct: the "Left" lists are worked through. What remains in them:
  - no reference: Burma Camp and the MoD, Ghana International School, Accra STEM Academy, the Regimanuel Gray block, the
    Korle Bu Urology Centre, La General Hospital's new building;
  - procedural by choice: the market streets, the small blocks round ATU, the rest of Adabraka and Asylum Down,
    Korle-Gonno, the Achimota Hospital site;
  - unverified: Accra Academy's veranda sides.
- 10 Oct: Accra STEM Academy hand-built from Kobina's photos (`stem_academy.py`, 387 KB, 880 instances): classroom
  wings, slanted-frame end blocks, the corner block's orange "A", the laboratory block. Gotchas:
  - a recess cannot be cut into a prism: glazing "behind" a portal has to sit in front of the wall plane, or the body has
    to be built from an inset outline (the laboratory block's galleries);
  - on a sloping site a building's most-seen front decides its level: `mid*` ground group plus a lift, with walls deep
    enough for the low side (here 4.5 m).
- 10 Oct: The Koomson's, Tabora (`koomsons.py`; 521 KB and 152 KB): a compound missing from both OSM and Open
  Buildings, so it is drawn at every quality. New for it:
  - registry `low: True` writes `low` (a `<id>-low.glb`) into the entry; `Landmarks` takes `lowOnly`, and `main.ts`
    builds it on Low and Medium too, where only models with a low file load (with hero materials made for the purpose);
  - instances under an Empty named `perchT_*` always stand on the terrain, even inside a ground group's box (tiles on a
    draped wall beside the house);
  - one script builds both models: `build(low=False)`, `build(low=True)`, with `A._mats.clear()` after `A.reset()`.
  Gotchas:
  - where things stand cannot be read off one Street View position: the mast looked as if it stood against the house,
    and bearings from three positions put it 5 m away in the yard. Work it out from two or three views;
  - Street View positions on different streets can be several metres off against each other; fix a position from what
    it sees (a corner dead ahead) before using it;
  - Kobina knows the place: ask nothing, but take what he says over the imagery (the single-storey house ran the other
    way from what the satellite seemed to show under the trees).
- 12 Oct: the NPA office (Dzorwulu junction) and MultiChoice Ghana (Abelemkpe), both on the N1, hand-built from
  Kobina's pictures (`npa_office.py`, `multichoice.py`; notes `docs/hero/n1/npa-multichoice.md`). Since the
  performance gate (11 Oct):
  - `tools/poseprof.mjs`: frame time at named poses from a pose file, uncapped, interleaved rounds, with a reference
    pose revisited each round. For a before and after of a model: swap `src/hero/landmarks.gen.ts` (and any spec file)
    to the old version, run, swap back, run again. Add `--extra=light=0` to read draw calls and triangles: with the
    lighting on they change from frame to frame as the shadow cascades take turns.
  - Landmark memory is now registered (`memory.add('landmarks', ...)` in `src/render/landmarks.ts`); it was not
    counted before. About 2 MB with these two loaded.
  - Parts repeated tens of times go into the model's meshes, not into instances: an instanced shape is a draw call,
    and each draw is repeated in the shadow passes. MultiChoice went from 9 draws to 2, the NPA from 5 to 2. Instances
    are for parts in the hundreds and up (Kaneshie's screen blocks, a wall's tiles).
  - Registry: Open Buildings footprints are replaced with `drop` (their `ob@x,y` ids) and an `extent`; `replaces`
    takes OSM ids only and silently matches nothing otherwise ("replaces 0 shipped footprints").
  - A face is `Face(p0, p1)` with the outside on the right of travel: walk a building's outline anticlockwise.
  Perf: the report is in the notes file. No frame-time increase at eight poses on High; Low and Medium do not load
  these models. Not done: the bench flight (neither site is on its route, and the tree held other sessions' unfinished
  work); the hitch when a model arrives, which is parsed and converted on the main thread like every landmark.

- 12 Oct, later: **landmark models stream through the workers** (commit `25aa9df`; Kobina's task under the
  performance gate). The loader in `src/render/landmarks.ts` fetched each GLB with three's `GLTFLoader` and, in the
  promise callback on the main thread, cloned, converted, merged and added everything in one frame, outside the
  streamer. Measured first, then changed, then measured again. All numbers: this M3 Pro, Chromium, 1920 x 1080, High
  unless said, 300 m above ground, with `tools/hero/arriveprof.mjs` (below).
  - **Before.** Accra Academy: longest frame when it arrives 100 ms (median of 5; 60 to 131) against 28 ms before it;
    on the main thread one task of 91 ms outside the frame loop (64 to 100), then a frame callback of 61 ms against
    30. Jubilee House: 29 ms (26 to 33) against 17; one task of 28 ms (19 to 35). By part, from a CPU profile:
    GLTFLoader 16 ms, the conversion in landmarks.ts 40 ms, uploads 9 ms, garbage collection 18 ms (Academy); 3, 20,
    4 and 3 to 23 ms (Jubilee House). Twenty models arriving together over the CBD (28 MB): one frame of 1,050 ms.
    The machine was busy that hour (other sessions on the GPU; its ordinary frame 17 to 30 ms).
  - **What changed.**
    - `src/gen/landmark.ts`: a generation worker reads the GLB itself (no GLTFLoader, no three objects) and returns
      the merged opaque and glass meshes, each instanced shape with its matrices, and the bounding spheres, in
      transferred buffers. `drape_*`, `ground-<group>-*`, `mid*` groups, `perch_*` and `perchT_*` behave as they did:
      the arithmetic follows three's step for step, and `node tools/hero/landmark_parity.mjs --base=<dev server>`
      compares the worker's output with the old loader's (kept in `tools/hero/parity/reference.ts`) for every file,
      value for value: 42 of 42 the same. Screenshots of five models, old against new, differ by no more than two
      runs of the old loader do. It is TypeScript, not Rust: the per-vertex cost that matters is the terrain sample
      for draped parts, and the terrain sampler is TypeScript (a Rust copy would be a third one to keep in step with
      the shader); the job is 2 to 31 ms a model, inside the 50 ms a job may take.
    - The models are a layer of the streamer (`landmarkLayer`, memory kind `landmarks` as before), on their own
      sites instead of the cell grid (`LayerSpec.sites`), within the building radius. So they now take the
      streamer's rules: prefetch along the velocity, priority by distance and view, jobs cancelled when the camera
      leaves, eviction at 1.25 radii + 60 m (it was 1.2 radii), `idle()` waits for them, and they are **held until
      the city is flyable**, like roads and kerbs (they used to download beside the building packs during loading).
    - `LayerSpec.stage`: a result names its vertex buffers, and the streamer puts them on the GPU a few a frame
      within `Quality.uploadMB` through an undrawn mesh (three uploads a geometry's attributes before it looks at
      the material), then shows the model whole. Jubilee House's 6.47 MB go as 1.89, 1.89 and 2.68 MB over three
      frames; Accra Academy's 4.81 MB as 2.47 and 2.34.
    - One landmark job a worker at most (`src/workers/pool.ts`): a job holds its place while its file downloads,
      and twenty of them took every place and starved the chunk jobs until I capped it.
    - `Quality.stageRateMB` (12 on every preset; 0 = off): staged uploads a second, 8 MB at once first. See the
      burst below for why, and for how little is proven about it.
    - The landmark programs are drawn once while the city loads (`warm` in `src/render/landmarks.ts`: a triangle of
      no area with each material, plain and instanced, in the parts' vertex layout, in every pass, then removed).
  - **After, one model** (old loader and new path in one build through a temporary URL switch, old, new, old, new;
    4 rounds and 2 traced each; a quieter hour, ordinary frame 9 to 11 ms):

    | | old | new | old | new |
    |---|---|---|---|---|
    | Accra Academy, longest frame on arrival (median; worst round) | 41.1 (47.9) | 25.8 (26.8) | 43.4 (44.9) | 24.5 (26.7) |
    | its longest main-thread task outside the frame loop | 43.2 | 0.4 | 38.7 | 0.8 |
    | Jubilee House, longest frame on arrival | 35.6 (39.6) | 18.9 (19.4) | 24.4 (40.1) | 19.6 (20.0) |
    | its longest main-thread task outside the frame loop | 27.6 | 1.1 | 20.7 | 0.7 |
    | longest frame callback in the 1.2 s before the file is released | 19 to 26 | 20 to 23 | 19 to 20 | 18 to 20 |

    The block is gone. What is left is not over the gate because of the models: these poses have frames of 18 to
    23 ms at rest (last row). Jubilee House now arrives inside that; Accra Academy's arrival is about 5 ms above
    it. A trace of that frame shows 0.4 ms of `bufferData` and 0.1 ms of attach on the main thread, and the rest
    waiting in whatever GL call came next: the GPU side. I did not find what it is; it comes with models that have
    instanced parts (Kaneshie Market and the Supreme Court show it, Black Star Square does not, and Accra Academy
    without its instanced meshes does not), the old loader had it too, and it is there even when the instanced
    meshes draw no instances.
  - **After, the first model of a session.** Low, fresh page, the first landmark to come in (cut-ako-adjei-low,
    0.4 MB): 1,330 ms with the old loader, 690 to 1,070 ms with the new path before the warm-up, 16.9 ms with it
    (ordinary frame 4 to 5 ms). Medium: 14.3 ms. The freeze was the program's first use (`getProgramInfoLog`
    under three's `onFirstUse`). Two things learnt on the way: `renderer.compileAsync` does not pay for it on this
    backend (ANGLE on Metal compiles at the first draw), and `renderer.compile` works a program out for whatever
    render target is current, so called outside the post chain it makes 'srgb' programs the game never uses on High
    (the warm-up block in `main.ts` makes about ten of those).
  - **After, twenty models at once** (the camera jumps to the CBD with their files held back, then all released):
    not fixed, and the first before-number flattered the problem. Chromium passes vertex data to its GPU process
    through a 16 MB buffer; when a page sends 16 MB faster than that process takes it, one `bufferData` call waits.
    Uncapped, as the bench runs, the page is about half a second of frames ahead of that process, so the wait is
    about half a second; with the frame rate capped it is a few frames.

    | 28 MB of models, how sent | uncapped | frame rate capped |
    |---|---|---|
    | old loader: all in one frame | 532 and 587 ms (medians of 3) | 87 ms (70 to 97) |
    | staged, 3 MB a frame | 542 ms (534 to 545), on the frame where the total passes 16 MB | 46, 49 and 172 ms |
    | staged, 1 MB a frame | 453 and 855 ms, at the same 16 MB | |
    | staged, about 14 MB a second (0.25 MB a frame) | none (longest 42 and 47 ms) | |
    | staged, 3 MB a frame and 12 MB a second (`stageRateMB`) | 488 ms (447 to 570) | 58, 74 and 100 ms |

    The last row was taken with four sessions on the GPU (ordinary frame 33 to 37 ms uncapped) and with the
    chunk-upload session's unfinished changes in the tree, so it does not show that the limit fails, only that it
    is unproven where it matters. The clean evidence for a limit a second is the fourth row. Ordinary frames with
    the rate capped were 24 to 34 ms in these runs, with their own longest at 35 to 48 ms.
  - **Tools.** `node tools/hero/arriveprof.mjs --base=http://localhost:5181/ --ids=<id>[,<id>]`: holds the model's
    file back on the network, lets everything else settle, releases it and records frame intervals. `--trace=N`
    adds the main thread's tasks from a Chromium trace; `--why=N` the functions inside the three longest frames
    (`--gpu` the GPU process's long events); `--budget=N --frames=M` each frame's length with the MB the streamer
    sent in it; `--burst=x,y` every model in range at once; `--vsync` caps the frame rate; `--q=low`. Dev server:
    `accra-landmarks` in `.claude/launch.json` (:5181, hot reload off).
  - **After adding or re-exporting a model** run the parity check. The reader in `src/gen/landmark.ts` takes what
    Blender's exporter writes today and stops with an error on anything else (node matrices, strips and fans,
    interleaved or sparse accessors, more than one buffer, compression).
  - **Not done, found on the way.** (1) The periodic frames of 18 to 25 ms at rest on High: a trace shows the GPU
    process in `IOSurfaceImageBacking::WaitForCommandsToBeScheduled` for 13 to 15 ms about four times a second.
    (2) The frame loop's `bufferSubData` under `projectObject` every frame (instance buffers sent again each frame)
    goes through the same 16 MB buffer. (3) The bench's two 500 ms frames are single building chunks of 15.7 and
    19.2 MB at Airport City; the session "Big chunk uploads per-frame budget" took that on the same day and has put
    the chunk layers through `stage`.
  - **Bench flight: run, not usable for frame times.** HEAD before (`119a226`) and this commit, each built and flown
    in its own clean worktree so no other session's uncommitted work was in either. Four other sessions were
    measuring at the same time (load average 28 to 44): High flew at a median of 40.7 ms before and 25.0 ms after
    with worst frames of 2.6 and 2.1 s, which says nothing about either. I did not keep those files in `docs/perf`
    (`gate.mjs` reads the newest file there). What does not depend on the load: **download before flyable on High
    13.82 MB before, 8.29 MB after** (gate 10 MB; the models' files no longer come before the city is flyable); on
    Low 5.15 and 5.14 MB. Time to flyable, both under that load: High 19.1 s then 15.4 s, Low 6.8 s then 6.2 s.
    Peaks over the flight: 650 then 656 draw calls, 7.02 then 7.24 M triangles, 411 then 412 MB of GPU memory;
    69 programs against 63 (the warm-up makes each landmark variant at load, whether or not the flight meets it).
    To do on a quiet machine: `OUT_DIR=dist-perf PREVIEW_PORT=4190 npm run bench -- landmarks --presets=high,low`,
    and the arrival A/B again on the final code (the table above was taken before the one-job-a-worker cap, the
    limit a second and the warm-up went in; after them I could only check that the models arrive, that the 42
    files still match, and the first arrival on Low and Medium).

  ```
  Perf: landmark models through the worker pool and the upload budget
  Scales with: models within the building radius (38 in the registry; 20 at most in range, over the CBD at 300 m);
    a model's vertices (56,420 triangles at most); bytes uploaded a frame (Quality.uploadMB: 1 / 2 / 3 / 4)
    and a second (Quality.stageRateMB: 12 on every preset)
  Longest frame when a model arrives, old loader -> new path (uncapped interval, medians of 4 rounds, two runs of
  each interleaved in one build, M3 Pro, 1920 x 1080, High, ordinary frame 9 to 11 ms, frames at rest to 18-23 ms):
    Accra Academy: 41.1 and 43.4 -> 25.8 and 24.5 ms
    Jubilee House: 35.6 and 24.4 -> 18.9 and 19.6 ms
    first model of a session, Low (ordinary frame 4 to 5 ms): 1,330 -> 16.9 ms; Medium: 14.3 ms after
    twenty models at once (28 MB): 532 and 587 -> 542 ms uncapped; 87 -> 46, 49 and 172 ms with the rate capped
      (before the limit a second; with it, on a busy machine, 488 ms uncapped and 58, 74 and 100 ms capped)
  Draws / triangles / GPU MB / heap MB: the same meshes, value for value (42 of 42 files); a model's GPU bytes the
    same (Jubilee House 6.47 MB, Accra Academy 4.81); heap not measured
  Main thread: longest task outside the frame loop 21 to 43 ms -> 0.4 to 1.1 ms a model; in the frame 0.4 ms of
    bufferData and 0.1 ms of attach   Worker: 2 to 31 ms a job (Accra Academy 31, Jubilee House 17; 8.5 ms the
    mean of 13)   Download: before flyable 13.82 -> 8.29 MB on High; main bundle 1,146 -> 1,079 kB (GLTFLoader
    gone), each generation worker's script 140 -> 152 kB
  Per preset: low and medium: the four models with a low file, same path, uploadMB 1 and 2; high and ultra: all
    models, uploadMB 3 and 4. Costs nothing while no model is arriving (the upload mesh is hidden, the layer's
    part of the 4 Hz pass walks 38 sites)
  Bench flight: run on High and Low before and after, under a load average of 28 to 44: not usable (p50 40.7 and
    25.0 ms on High); gate not judged
  Not measured: the final code's single-model arrival on a quiet machine; the limit a second on a quiet machine;
    Ultra; any other hardware or browser; what the GPU does in the frame a model with instanced parts appears
  ```
- 12 Oct, later still: **the compound walls laid out again** (Kobina: "check the fence walls. in a number of places the
  walls are not correct. sometime they even enter the road").
  - What was wrong, measured on the old `walls.pkl` with the new `tools/walls/wallcheck.py` (generated walls: 606,515
    lines, 20,273 km): 1,471 km in 159,776 lines stood **in a roadside drain channel** (a quarter of all lines: the
    drains are drawn just outside the sidewalk or the carriageway and `plots.py` never looked at them, so the front
    wall was planted in the channel); 139.8 km in 16,785 lines **on a road surface, sidewalk or shoulder** (a plot was
    clipped by one half-plane at the nearest point of each street polygon, which is no clip at all round a corner of
    the same polygon, and none when the footprint touches the polygon); 698 km in 63,981 lines ran within 1.5 m of
    another wall for over 4 m (two neighbours each with their own wall on the same boundary); 2,490 lines crossed
    another wall. Plots were also rectangles in the frame of the nearest street point, cut by a half-plane per
    neighbour: at corners and beside skewed neighbours they came out as triangles and trapezia.
  - `pipeline/accra_pipeline/plots.py` is rewritten (its docstring is the description). In short: the land is divided
    among the buildings by a Voronoi diagram of their footprints (scipy; points every 1.5 m along each footprint;
    cells per compound), so plots cannot overlap; a plot is a rectangle in its main building's own axes inside its
    cell (yards by type, less where the cell ends nearer), running to the street if the building stands within 14 m of
    it; from it goes every road surface, sidewalk, shoulder, drain channel, bridge, cutting, water area, river and
    storm drain, railway and airport pavement, with 0.5 m to spare; two plots that face each other under 2.5 m apart
    share one wall (the edge of the one with the lower key; the other's side moves out to it); wall ends are carried
    on to the facade or wall they stop at; mapped walls are cut where they cross a road.
  - After (generated: 548,432 lines, 18,382 km, 205,779 gates): **0 km on a road, in a drain or on any barrier**, 27
    lines crossing another, 116.5 km in 14,813 lines within 1.5 m of another wall. 17,398 compounds still get no
    wall because no street is mapped within 30 m of them (as before), 181 have no cell, 2,040 are clipped away.
  - `src/gen/walls.ts`: a segment over 8 m long was always cut into 8 m pieces so the wall follows the ground. It now
    stays one piece where the ground under it is a straight line within 5 cm (checked at the same 8 m points). The
    new walls have more gates (205,779 against 171,470: more plots reach their street) and so cost 4 to 10% more
    geometry than the old ones with the old mesher; with this they cost 6 to 20% less than before.
  - Published without a full `pack`: `tools/walls/packwalls.py STAGING --publish` writes the 152 `w_*.bin` and the wall
    sizes in the manifest, each file swapped whole. `cache/stage/walls.pkl` is the new walls, so a full `pack` writes
    the same files; `docs/data-report.md` gets the new table and text at the next full `pack`. The old packs are in
    my scratchpad (`wallpacks-before`). The graphics and overpass sessions were told first.
  - Tools: `tools/walls/wallcheck.py` (the audit above), `tools/walls/wallmap.py OUT x,y[,radius[,name]]` (plan
    drawings: roads, buildings, walls, the parts on a road in red, gates), `tools/walls/poses.json` (m5shots and
    poseprof), `PLOTS_BBOX=` (a test box into `walls_debug.pkl`), `PLOTS_OUT=` (a whole run beside `walls.pkl`).
    `tools/poseprof.mjs` now prints the wall layer's memory at each pose. Shots: `docs/screens/walls-before`,
    `walls-after`.
  - Gotchas. **GEOS loses thin parts when it shrinks a shape with mitred joins** (`buffer(-d, join_style="mitre")`):
    a 1.5 m sidewalk strip vanished from the barrier and 41 m of wall stood on it. Shrink with round joins, grow
    back mitred, intersect with the original (`opened`). `Polygon(array)` one at a time costs 160 microseconds in
    this numpy (`issubdtype`): build many with `shapely.polygons(shapely.linearrings(xy, indices=))`. A `plots` run
    takes 9 minutes now (150 s before), most of it the diagram of 914,000 footprints. `wallBytes` in the manifest
    is not read by the game.
  - Left as it is: plots where buildings stand irregularly are bounded by the cells' lines and are not rectangles;
    the 116 km of near-double walls are mostly tapers between two plots at an angle to each other; 0.58 km of
    OSM-mapped wall stands in a drain as mapped (mapped walls are only cut at road polygons); gates are not lined up
    with the slab crossings `roads.py` puts over open drains.

  ```
  Perf: compound walls laid out again (data), and wall segments on straight ground drawn as one piece (worker)
  Scales with: wall lines and gates in the chunks within the wall radius (lod0Radius - 2 x height: 450 m on High,
    600 m on Ultra); nothing per frame
  Frame, before -> after (uncapped interval, median of 3 x 240 frames, M3 Pro, 1920 x 1080, High, lighting on):
    w-dzorwulu-air: 7.0 -> 6.8 ms
    w-tabora-air: 6.6 -> 6.3
    w-kaneshie-eye: 6.4 -> 6.2
    w-lane-air: 6.5 -> 6.4
    w-airport-air: 8.0 -> 7.6
    (reference pose within 0.2 ms through the after run; one round of the before run was 3.5 ms off: read as no
    increase)
  Wall layer geometry in range, MB, before -> new walls with the old mesher -> after:
    4.50 -> 4.45 -> 3.65, 6.97 -> 7.24 -> 5.55, 6.03 -> 6.57 -> 5.14, 4.65 -> 5.13 -> 4.06, 4.89 -> 5.21 -> 4.60
  Draws (main pass, lighting off): 93 -> 94, 122 -> 122, 209 -> 207, 98 -> 98, 141 -> 141; scene triangles within the
    2% the traffic moves them by between runs
  Main thread: no code changed   Worker: fewer vertices a wall chunk, time not measured
  Download: wall packs 9.47 -> 10.07 MB in 152 files, fetched near the camera, none before flyable
  Per preset: low and medium draw no walls (0); high and ultra as above
  Bench flight: not run (Kobina was flying in Firefox and two sessions had just been woken; the change is data and a
    worker loop that now emits less)
  Not measured: worker time a wall chunk, Ultra, heap, other hardware
  ```

- 15 Oct: **walls in the east checked, and the last ones at a road's edge set back.** The east session's data (bf8a676,
  1.43 M buildings) was laid out with the new plots.py. `wallcheck` over the whole of it: no generated wall in a drain,
  on a barrier or in a building, and one on a road: 2.2 m along the edge of a dead end near Tema (27451, 5646), 0.07 m
  from it. Five generated lines stood under 0.1 m from a barrier (5.5 m of wall), 59 under 0.2 m (34 m).
  - Cause: `plot_of` only took the barriers that intersect the plot's search rectangle, so a road just outside it
    set nothing back, and a plot that grew out to that edge (or a neighbour's land that did, through `shared`) ended
    at the road. Now `dwithin SETBACK + 1.0` (the closing's reach). `PLOTS_BBOX` takes several boxes, `;`-separated.
  - After (full run, 1,619 s, written as walls_fix.pkl first): none on a road, none under 0.1 m, 45 lines under 0.2 m
    that add up to 0.2 m (corners); 845,640 lines against 845,651, 322,916 gates against 322,917. Wall packs 15.65 MB
    -> 15.65 MB (121 bytes less), 199 of 323 files changed. The editor's wall edits are keyed by index in the chunk:
    public/edits/world.json held none.
  - The stage time (1,619 s here, 1,161 s in the east session's run, 554 s for the first city) is mostly the
    diagram and the plots; with 9 workers on a loaded machine.
  - Perf: data only, the same walls within 0.5 m, the same counts; no game code changed; download unchanged
    (15.65 MB of wall packs, fetched near the camera, none before flyable).

- 15 Oct, evening: **the sea bed deeper offshore, and rough** (Kobina: "since the ocean now supports depth and
  sculpting. I want you to make the seabed area deeper as you go further away offshore. add a bit of roughness to make
  it look natural").
  - Before: hydro's shelf, 1:50 from 0.3 m at the shore, stopped at a flat 12 m floor about 600 m out: the rest of
    the sea (370,873 of 407,129 detail sea texels, 611,220 of 655,437 in the ring) was one plate at -12 m.
  - terrain.py `seabed()` (run() calls it after the ring join; `python -m accra_pipeline.terrain seabed` lays it on
    an existing terrain.npz and can be run again on its own output): out to the 12 m line nothing changes (the beach,
    the coast field, gpuocean's depth-as-distance in wave_common.wgsl accraSea, the plain sea's shore swell, which
    reads depths under 7 m). Beyond it the slope eases from 1:50 to 2.2 m a km over 300 m: about 23 m 3 km out, 34 m
    at 8 km, 56 m at 18 km, -112 m at the ring's far corner; the shape of the shelf off Accra, not from a chart. On it,
    value noise of 3 km, 1.2 km, 500, 220 and 130 m (1.4 to 0.15 m; the ring takes the layers of 250 m and more) with
    wandering coordinates, coming in from 600 to 1500 m out. Kept in 0.1 m steps (0.5 m in the ring).
  - That costs download: a sloping bed in 2 cm steps is rounding noise the predictor cannot guess (+238 KB smooth,
    +455 KB rough, +265 KB rough in 0.1 / 0.5 m steps), and Low had 0.25 MB left under its 6 MB gate. Paid for in the
    same change: inside the detail box the ring is the detail's 2 x 2 means, and nothing reads it there except gpuocean's
    "sea in view" test (scenes.ts sea(), the sign) and the cross-fade over the box's last 600 m. pack.py now writes it
    flat 16 texels (1 km) in from the box's edge (meta grids.h_ring.inner: cells, detailAt, and `keep`: the 245 texels
    where run() had held coastal ring sea at -0.3 m, as i, j, u16), and the world worker makes it again before
    TerrainData leaves it (terrainMaps.ts ringFromDetail): -389 KB. The rebuilt ring is within one step (2 cm) of the
    pipeline's everywhere. terrain.bin gets its own T_OFFSET = -200 m (it was -50: the bed goes below); the packs keep
    H_OFFSET. The east session (which made the gradient predictor) checked and agreed.
  - Up close the bed's heightmap (31 m texels) cannot hold roughness that shows: from 20 m above the bed, banks of a
    few metres over hundreds of metres do not change the light. So the terrain shader draws the rest into the bed's
    normal (Quality.bedRelief: 1 High and Ultra, 0 Low and Medium, where the bed is never drawn with gpuocean): sand
    ripples 1.1 m apart across the swell from the south-west, bent around low mounds 8 m across (0.6 m), strongest in
    the hollows, gone below 40 m and faded by a pixel's length on the bed before they alias. A first version with six
    noise lookups cost +0.8 ms with the screen full of near bed (6.70 -> 7.50 ms, paired, six rounds); it now takes
    the bed's existing mottling noise with its gradient (`gnoised`, the same four hashes) and two cosines.
  - Checked: the whole detail box, Tema harbour (the basin inside the breakwaters is under 600 m from land: as it was)
    and Prampram (docs/screens/seabed/depth-*.jpg); in the game under the water and with it hidden
    (docs/screens/seabed/cmp-*.jpg). Published: terrain.bin and the manifest's bytes.terrain only; terrain.npz's dtm
    and ring under the sea. The old ones are in the session's scratchpad (terrain-before/).
  - Tool: `OUT_DIR=dist-m5 PREVIEW_PORT=4192 node tools/seabedprof.mjs [--live] [--no-build] [--rounds=]`: a static
    build (other sessions' edits reload every dev-server page), WebGPU, page loads of old data / new data / new data
    without relief, or --live: the relief switched on one page (__accra.setTerrain bedRelief).

  ```
  Perf: the sea bed deeper offshore with banks (data), its ripples and mounds (terrain shader, Quality.bedRelief)
  Scales with: pixels of sea bed drawn, which is only under the water, with the water hidden or at its thin edge;
    nothing per frame above the water (the bed is culled there)
  Frame, before -> after (uncapped interval, median of 3 x 240 frames, M3 Pro, Chromium, 1920 x 1080, High, gpuocean;
    page load a variant, interleaved; reference pose 7.5 / 7.5 / 7.4 ms through the run):
    city reference: 7.5 -> 7.5 ms
    under the water off Tema, 3 m over the bed, looking down (the worst case): 7.0 -> 7.1
    under the water, looking level: 7.5 -> 7.4
    the sea from 90 m: 5.8 -> 5.9
  The relief alone, on against off on one page (6 pairs each, reference 7.50 before and after): 6.70 / 6.70 (worst
    case), 7.50 / 7.50, 6.10 / 6.20, city 7.50 / 7.50
  Draws / triangles under the water: 30 / 312k -> 25 / 243k (the deeper bed); from 90 m 17 / 4.6k -> 17 / 5.0k
  Main thread: nothing   Worker: terrain decode 193 -> 185 ms at load (the ring rebuilt: within noise)
  Download: terrain.bin 3,000,009 -> 2,865,647 bytes (-134 KB), before flyable on every preset
  Per preset: low and medium: the bed data only (their sea is the plane, which reads depths under 7 m), relief 0;
    high and ultra: as above
  Bench flight: not run (data and a branch drawn only under the water; the bench flies at 150 m)
  Not measured: Ultra, other hardware; frames at 4K (the ripples' fade assumes 1080p's pixel: at 4K they fade earlier)
  ```

- 15-16 Oct: **the sea bed lowered, and the water's shapes editable** (Kobina: "lower the ground"; "when I'm lowering
  the ground ... I see the sea ... on land zones"; "make the water body sheet editable ... same for inland water ...
  check flight sim"; "let's do same [depth] for the inland water").
  - Sea bed (6b7bc3a): the 1:50 shelf now stops at 4 m down (~185 m out), then a bank (slope ~0.35, varying) to
    ~40-80 m within 1 km, ~100 m at 3 km. A shallow 1:50 slope reads flat from the air whatever its depth; a bank
    near the shore is what reads as lower ground.
  - The sea's extent (086cc68, fix 4cdb8d4): src/gen/seaOutline.ts, src/render/water/seaExtent.ts. The sea may only
    be inside an outline (default traced from the ring heightmap's sea, grown 125 m inland, 304 points; the editor's
    Water bodies > Sea row reshapes it; world.json `sea`). Outside it the bed textures are land (both oceans), the
    sculpted bed is land (place worker), and the terrain draws its ground (mask on the ring grid in the vertex cull,
    per-node flags). Low's flat plane is not masked (a discard would cost its early depth test).
  - City water (91c1377): the 291 OSM bodies are rows under Water bodies > City water (outlines: data water.json,
    pipeline waterbodies.py, also written by pack). Reshaped, a body is made as a drawn lake is, plus a dry layer
    (paint with the DRY bit: the only paint allowed over the pipeline's water) for what it no longer covers. gpuocean's
    inland water is made again from the painted classes after a change, and at load (it used the unpainted classes:
    drawn lakes had no gpuocean water on High).
  - Inland depth (5b344cc): terrain.py inland_depth (reservoir 9 m ... salt pond 0.4 m, 1:7 from the bank); the water
    worker gives each connected stretch its body's level (a body's stretch stays inland water however deep its bed);
    the place worker finds a floating thing's level by a walk through the water; Low/Medium get a flat surface per body
    (src/render/water/inlandSurface.ts, one mesh). terrain.bin 2,957,679 bytes (3,000,009 before any of this).
  - Flight sim's water outlines (src/sculptor/modules/water/waterOutline.ts, waterEditing.ts) are rings of nodes with
    move/insert-at-projection/delete; the editor here already had the same in src/editor/draw.ts (handlePress,
    handleDouble), which the Sea and City water use.
  - Layers (Kobina, 16 Oct: the root Inland water row "should be the water bodies group ... remove that layer"; "toggle
    the individual water bodies"; "remove the sea layer in the water bodies group"): the Inland water row is gone. The
    Water bodies group is now that row (world.tsx inlandModule, a settings row that is a view group:
    SettingsSpec.group): its eye shows or hides all the inland water, its Properties are gpuocean's inland looks
    (settings key `g:water`, taken from `inland`). A body's eye, and City water's, hide that body's water only (a view
    while editing, not saved; play shows all): on High its cells are left out of the classes gpuocean's inland water is
    made from (water.tsx dryCells), on Low and Medium the flat surface is made again without it (host.inlandWater) and
    the terrain draws the beds (setWaterOwned) while any water is hidden. The bed and paint rows keep their own eyes.
    The sea's outline is the Sea row's child, Outline.
  - Outline nodes (Kobina, 16 Oct: no path drawn, a picked node not shown; Ctrl/Cmd-click and box select, delete,
    double-click to add, a context menu): src/editor/draw.ts, for every outline whose owner gives `set` (water, the
    sea, planted areas, settlements, fishing beaches; walls keep theirs). The outline is a line along the ground; picked
    nodes are larger and orange; a press picks and drags (all the picked ones with it), Ctrl/Cmd-click adds or takes
    out, a Ctrl/Cmd-drag off the nodes draws a box; Delete/Backspace removes the picked ones (an area keeps 3), Esc lets
    go; a double-click on the line adds a node (a few pixels' reach, 8 m at least); the menu ("Outline") on a node or
    the line: delete, add here, pick, select all, clear. Checked with the mouse (scratch nodecheck.mjs): pick, Cmd-pick,
    box 8 nodes, Delete 33 -> 25, double-click 25 -> 26, both menus, two picked dragged by the same offset.

- 18 Oct: **Number One Oxford Street rebuilt, Sandbox Beach Club built** (Kobina: "the number one oxford street building
  looks ok but not like the original, rebuild it from the attached images 1-2 (not the night light streaks along its
  outlines). then build the sandbox beach resort"). Notes: `docs/hero/oxford-st/notes.md`, `docs/hero/la-labadi/sandbox.md`.
  - Number One Oxford: the old model was 16 storeys staggered all round; the real one is 12 storeys over an 11 m base,
    plain long faces and stacked boxes on the short faces only. Heights from slab angles at known distances; the plan
    fitted to silhouette bearings in five panoramas (`cx, cy` and the 100.2 deg frame in the script). Way of working
    worth keeping: render the Blender model with the Street View camera (scratch `render_views.py`, Workbench, the
    panorama's vertical fov) and lay it on the capture; the first overlay showed the OSM outline 2 to 4 m too big.
  - New: the landmark worker reads finish `glassy` (`src/gen/landmark.ts` ROUGH, and `tools/hero/parity/reference.ts`):
    glazing drawn opaque and glossy, for curtained glass that reads pale by day. Before this a `glassy` material threw
    in the worker ("undefined is not iterable") and the model never arrived.
  - Sandbox: a new site (`landmark_sites.py`), registry entry with ten Open Buildings pieces dropped and its own walls.
    The game's coast is a flat beach at the anchor's level and a bluff to the road (measured with `pick` from above),
    so the levels are set on it. Vegetation pack 13,1 placed again (`uv run python -m accra_pipeline.vegetation 13,1`,
    19 s; the others byte for byte the same): 27 pipeline palms out of the club's box, its own two in.
  - A/B on one build without touching shared files: `public/data/v1ab` of symlinks to v1 with the old models and pack,
    then `?data=v1ab` against `?data=v1` (scratch `ab.mjs` runs poseprof alternately on a vite of its own). Removed after.
  - Parity: number-one-oxford the same value for value; sandbox-beach-club differs only in finish 13 (turf, its hedge),
    which the reference loader predates (as Jubilee House, the Supreme Court and cut-tq).

  ```
  Perf: Number One Oxford Street rebuilt; Sandbox Beach Club added (landmark models, High and Ultra only)
  Scales with: nothing per frame beyond two meshes a model while in the building radius; triangles drawn in the main
    pass and the shadow cascades
  Frame, before -> after (uncapped interval, median of 3-5 rounds x 240 frames, M3 Pro, Chromium, 1920 x 1080, High;
    ?data=v1ab vs ?data=v1, alternated twice or three times; load average 6 to 9 from other sessions):
    lighting off, quiet run (reference 6.3 / 6.3 / 6.3 -> 6.4 / 6.3 / 6.1):
      Oxford from 120 m:        7.5 / 7.3 / 7.4 -> 7.4 / 7.4 / 7.3 ms
      Oxford street, Ring Road: 4.8 / 4.7 / 4.6 -> 4.7 / 4.6 / 4.6 ms
    lighting on (reference 8.7 / 8.8 -> 8.8 / 9.0):
      Oxford street:            8.4 / 8.4 -> 8.3 / 8.8 (one round of 10.2 in a run whose reference swung 0.9 ms)
      Oxford, NE corner:        8.1 / 8.2 -> 8.1 / 8.3
      Oxford from 120 m:        8.3 / 8.4 -> 8.3 / 8.7
      Sandbox from the beach:   9.6 / 9.7 -> 9.0 / 9.0
      Sandbox over terraces:    7.8 / 7.8 -> 6.9 / 7.0
      Sandbox from the sea:    11.2 / 11.1 -> 10.9 / 11.0
  Draws / triangles (lighting off): Oxford +-3 draws, -0.03 to +0.03 M tris; Sandbox +2 to +8 draws, -0.15 to -0.19 M
    tris (27 leaflet palms out, the model's 5.6 k in)
  Models: Oxford 5.3 k -> 10.1 k tris, 288 -> 547 KB; Sandbox 5.6 k tris, 326 KB. Landmark GPU memory +1.17 MB
  Main thread: no change at any pose. Arrival (arriveprof, 5 rounds): Oxford longest frame 17.0 ms median (old model
    20.2), Sandbox 14.9 ms (an empty model 17.1); no frame over 33 ms
  Per preset: low and medium: not loaded (no low version); high and ultra: as above
  Bench flight: not run (neither site is on its route)
  Not measured: Ultra; other hardware
  ```

- 19 Oct: **Number One Oxford Street's cantilevers redone** after Kobina marked his picture storey by storey (arrows 1
  to 13): every storey above the first cantilevers, alternately east-west (odd storeys, ~5 m covered trays) and
  north-south (even storeys, covered trays the length of the long faces, 7.5 m deep on his word after a 5 m and a
  15 m try). The 18 Oct versions (trays at the ends only, then every odd storey out on all four sides) were wrong.
  - Checked by laying the game's own screenshot on his photo: its camera solved from three vanishing points
    (RANSAC on edge pixels) and seven building corners, 13 px rms (scratch `cal/vp.py`, `cal/pnp2.py`,
    `render_cam.py`, `gameonphoto.py`; m5shots takes the solved camera as a pose). The photo is cropped and edited,
    so an overlay is good to a few tens of centimetres, not better.
  - Model 7,644 triangles, 418 KB. Frame time not measured again since the 18 Oct report.

- 19 Oct, later: **clear glass for the landmark models** (Kobina: "fix the glazing. make them transparent with a tiny
  green tint like all transparent glass"). Number One Oxford Street's balustrades, glass box and windows.
  - New look `cg_<rrggbb>_<opacity%>` (`A.clear` in blender/lib/accra.py). The worker (`src/gen/landmark.ts`) puts it
    in a third part, `clear`, in the opaque part's layout; `src/render/landmarks.ts` draws it as one more mesh,
    `landmarkclear_<id>`, with `landmarkClear` (heroMaterial.ts): blended premultiplied after the opaque scene, no
    depth write, the target's alpha left alone (the reflections pass reads its marks there), not a shadow caster
    (the name is not in the lighting's CASTERS), the probe copied from the landmark glass at the streamer's 4 Hz.
    `forceSinglePass`: three otherwise draws a two-sided blended material twice a frame and marks it changed each
    time, so its program is looked up again every frame (and the warm-up, which waits for the materials' versions to
    settle, never ended). Instanced parts may not be clear (drawn as opaque glossy). The editor finds the new mesh
    with its model (src/editor/modules/landmarks.tsx); the parity reference mirrors the part: number-one-oxford same.
  - Windows: clear glass, sheer curtains 0.2 m behind (one flat panel a side; pleats were 4,900 triangles), the
    glass shader's room 0.4 m behind. 8,842 triangles (7,644 before), 481 KB.

  ```
  Perf: clear glass (landmark models; Number One Oxford Street's balustrades, glass box, windows with curtains)
  Scales with: the pixels of clear glass on screen (one blended layer over what is behind it), one draw per model
    that has any; nothing in the shadow passes
  Frame, before -> after (uncapped interval, median of 4 x 240 frames, M3 Pro, Chromium, 1920 x 1080, High, lighting
    on; static build, ?data= old model vs new, alternated twice; the machine at load 7 to 14 from other sessions, so
    every frame is ~18 ms against ~7 on a quiet machine and the reference pose drifted 0.8 ms between runs):
    reference (no model):     19.0 / 19.0 -> 19.0 / 19.8
    from the gate, looking up: 17.6 / 18.1 -> 17.5 / 18.5
    his picture 1's spot:      17.5 / 17.7 -> 17.4 / 18.3
    Ring Road:                 18.2 / 18.0 -> 18.0 / 18.9
    Danquah Circle:            18.1 / 17.8 -> 17.6 / 18.6
    from 120 m:                18.2 / 18.2 -> 17.8 / 18.5
    No change outside the drift (run 1 after <= before; run 2 after = before + the reference's own +0.8).
  Arrival (arriveprof, 5 rounds x 3 runs): longest frame 33-35 ms against 23-25 for the old model (the same model
    without the clear part: 28.8): a regression of ~10 ms on arrival, half the clear part, half the curtains and
    rooms; GPU waits in the trace (uniform and useProgram calls waiting 15-20 ms), no compile.
  Landmark GPU memory +0.14 MB. Low/Medium do not load the model.
  Bench flight: not run (the site is not on its route). Not measured: a quiet machine; Ultra.
  ```

- 21 Oct: **four of the city's landmarks hand-built** (Kobina: "let's build more of the city's iconic buildings, the
  Accra mall parliament house, job 600 building, and National cathedral even though it's not finished. you can check
  it's intended site from google. images attached"). Notes per site in `docs/hero/landmarks/`: `national-cathedral.md`,
  `job-600.md`, `parliament-house.md`, `accra-mall.md`. Five models (scripts in `blender/landmarks/`), five sites
  (`landmark_sites.py`), five registry entries, poses `ncg-*`, `job600-*`, `parl-*`, `banq-front`, `mall-*`.
  - **National Cathedral** (as designed, Adjaye 2018; the works stopped at the piling): from Kobina's eight pictures
    (renders, the 2018 model, the site plan, the landscape aerial). The site plan scaled by the two cross streets it
    shows (Gamel Abdul Nasser Ave to Haile Selassie St, 292 m in OSM): roof 151 x 80 m in 13 bands, centred on the
    piling. Catenary bands stepping up to the middle, clerestories, staggered cells, porches with timber fin screens,
    13 dark panels on an arched base, the plinth and colonnade, plazas with oval pools, amphitheatre steps, the bell
    tower, gardens (drape) and 123 plants handed to the vegetation (pack 11,2 placed again: `uv run python -m
    accra_pipeline.vegetation 11,2`, 11 s, index unchanged but its totals). The registry clears all 27 footprints in
    OSM's construction area and its generated walls. 12,334 triangles, 675 KB.
  - **Job 600**: was a spec (ministries.ts, now a pointer). Re-read from the square-on Commons photo (bays 3.556 m,
    storeys 3.40 m, windows 2.43 x 1.32) and a helper's reference pass: a 12.4 m podium, 9 storeys in a hashed
    pixel-mosaic rainscreen, the dark band, the set-back twelfth storey, end towers with ring drums, the central tower
    with bracketed fins and the stool-seat canopy, the terracotta back tower, slot windows at the back, the end walls'
    Adinkra murals, the mast. Open Buildings' copy of the left tower 15 m in front (67 m) dropped. 8,310 triangles.
  - **Parliament House**: the chamber (way 25413931's square, one of the 1965 twin halls) and its annex, the Office of
    the Speaker on the forecourt (way 584458750; the white colonnaded building people photograph as Parliament), the
    forecourt with the clock tower, fountains and stars. **State Banquet Hall**: the twin across the drive (way
    881616803), the same `pavilion()` builder imported from parliament_house.py. 2,638 and 904 triangles.
  - **Accra Mall**: was a spec (airportNorth.ts #59, now a pointer; it had the 2008-2015 mustard and three towers).
    Two barrels (Shoprite E-W, the NE block NW-SE), the 16.5 m cinema box, 6 m arcades with clerestory ridges, the
    open court, A1's strip with its dark boxes, two identical towers (base box, slate piers, column pairs, louvres,
    sign panel without logo, roof plate on struts). The game's terrain falls 9 m across the site, so the model is
    `drape_` (its roofs cut to <= 12 m triangles): it follows the ground instead of floating on its S side. A terrain
    pad would let it stand level (terrain stage, not done). 9,020 triangles, 547 KB.
  - Tools for this (scratchpad): `esri.py` (georeferenced Esri mosaic with OSM outlines and a 50 m grid),
    `satsnap.mjs` (Google satellite captures), `preview.py` (run a landmark script and render Workbench views from
    u/v/z eyes in a frame), `sheet.py` (reference | render pairs), `make_v1ab.sh` (an A/B data folder of symlinks with
    the named models emptied and the old vegetation files).
  - Parity: job-600, parliament-house, banquet-hall, accra-mall the same value for value; national-cathedral differs
    only in its lawn (finish 14), which the reference loader predates (as sandbox-beach-club).

  ```
  Perf: National Cathedral, Job 600, Parliament House, State Banquet Hall, Accra Mall (landmark models, High and Ultra)
  Scales with: nothing per frame beyond two meshes (walls, glass) a model while in the building radius; triangles in
    the main pass and the shadow cascades
  Frame, before -> after (uncapped interval, median of 3 rounds x 240 frames, run twice each, A B A B; M3 Pro,
    Chromium, 1920 x 1080, High, lighting on; ?data=v1ab (the five models empty, the old vegetation) vs v1 on one
    private vite, HMR off; load average 3 to 7 from other sessions; reference k-gate 6.7/6.6 -> 6.6/6.6, drift <= 0.2):
    ncg-air-se:  7.9 / 8.0 -> 7.7 / 7.6
    ncg-castle:  7.3 / 7.3 -> 7.5 / 7.6
    ncg-dusk:    7.2 / 7.3 -> 7.3 / 7.2
    job600-gate: 7.0 / 7.2 -> 7.3 / 7.3
    parl-air:    8.8 / 8.8 -> 8.7 / 8.8
    parl-kofi:   7.3 / 7.3 -> 7.3 / 7.3
    mall-t1:     6.9 / 6.8 -> 6.7 / 6.7
    mall-nne:    8.3 / 8.2 -> 8.2 / 8.4
    No pose moved by more than 0.3 ms either way (below the run-to-run variation).
  Draws / triangles: vary more between runs than between A and B (traffic and plants); the models add 2 draws each
  Landmark GPU memory: +2.8 MB at State House (all four there), +1.0 MB at the mall
  Main thread: no change. Worker: 0.1 to 1.9 ms a model, 6.3 ms the mall (the drape samples the terrain per vertex)
  Per preset: low and medium: not loaded (no low version); high and ultra: as above
  Bench flight: not run (none of the sites is on its route)
  Not measured: Ultra; other hardware; the old specs' own cost (the A side has empty models, not the specs)
  ```

- 22 Oct: **Kobina's corrections, Kotoka rebuilt, eight more landmarks** (Kobina: "the national cathedral is awesome,
  except for 2 issues ... parliament house is awfully incomplete ... attachment 6 to the last one are images of Kotoka
  ... rebuild what we have ... then identify other iconic building and build them. Also ... the kingdom / assembly halls
  of Jehovah's witnesses"; then "use the hedges we have in system"; then the stair counts and the balustrades).
  - National Cathedral: the plaza coping stopped at the top steps (it ran past them, "a protruding long thing"); the
    porches' soffit and the end walls' fins are the new finish **`wood`**: the props kit's timber scan (layer 5 of the
    kit's texture arrays, the canoes' insides) tinted to the colour, its grain in relief on the landmarks
    (src/render/heroMaterial.ts, both opaque variants; `kitTex` exported from src/render/kit/material.ts; the landmark
    layer asks for the kit's means; worker FIN 15 and parity reference). No new program: the branch is in the existing
    hero shaders.
  - Parliament House rebuilt on his photos and counts: the hall's floor on its basement storey (26 risers of 0.16 m),
    the stair as 3, 8, 5, 5, 5 steps from the bottom, three top flights between planters that step down with them, pipe
    balustrades in red, gold and green bands, the roof as a wedge (its underside sloping up from over the clerestory),
    the glazed front end to end with the crest panel; the Speaker's yard (plaza, stars, pylon, fountains, front lawns to
    the game's drives, eleven flags a side, urns). The Banquet Hall shares the pavilion builder.
  - **Landmarks now hand hedges and flags to the game's own systems** (his word): `A.write_hedges` ->
    blender/sites/<id>-hedges.json -> registry `hedges` in landmarks.gen.ts -> src/render/lines.ts `linesFor` adds them
    to the editor's on High/Ultra (HedgeLine `lift` for a model's raised bank: src/gen/hedges.ts); flags through
    `A.write_flags` (the flag asset). The registry also takes `grounds` boxes (a model's forecourt inside its bounds, so
    the vegetation plants nothing there).
  - Kotoka T3 rebuilt by a helper from his 15 pictures and a reference pass (curved processor roof with skylights, lower
    white halls, the teal mosaic, both curb canopies, square blue link towers, the walkways): 14,238 triangles (16,633
    before). **Open, roads:** the game's departures viaduct (ways 626883873/75/72) stands 0 to 3.4 m over the forecourt
    and is 3.6 m wide; the real one is 20 m wide at +7.5 m. The model's curb and fascia are at the real height and meet
    the road in plan, so a 3 to 6.5 m drop shows until the road is lifted.
  - Eight new models, built by helpers to one brief (scratchpad builder_brief.md) and registered here: Perez Dome
    (4,750 tris), James Fort (1,760), Ussher Fort (3,502), National Museum (4,761), Action Chapel Prayer Cathedral
    (6,162), the Qodesh (7,295; site radius 170 m for the range's south end), and two Kingdom Halls of Jehovah's
    Witnesses, Lapaz (2,757) and Okaiman (4,549, in its 2026 cream). Notes per site in docs/hero/landmarks/. Vegetation
    packs placed again: 7,5 8,4 9,3 10,0 10,1 10,2 10,4 11,2 13,5.
  - Parity: all the same as the old loader but for finishes 12 to 14 (pitch, turf, lawn), which it predates.
- 22 Oct (later): **Kotoka's departures viaduct and entrance rebuilt** (Kobina, six pictures of the curb, about 2024:
  "rebuild the kotoka viaduct and the departure entrance. they don't look like the original at all ... rebuild the
  viaduct (that looks like an over pass in blender to make it look good)"; his description of the two-roofed shed, the
  concrete strip a curb up from the road, the floor drain, the two curved link roofs).
  - **The road, in the roads stage**: `pipeline/accra_pipeline/viaducts.py` (new) lays the three bridge ways as a
    viaduct by hand: OSM's line and ids, a level deck 6.35 m over the anchor's ground (0.15 m under the departures
    floor) from 140 m along the route to 350 m, ramps with rounded ends (the loop 7.4%, steep enough to pass 4.9 m over
    the arrivals road way/765383572 at 116 m along; the north ramp 3.4%), 9.5 m wide, 14.6 m with four lanes along the
    frontage (a stretch edit), asphalt. Hooks in roads.py: the lines and stretch edits after `road_edits()`, `mark` after
    `cuts.place`, `laid_heights` (traffic.py rides it: 64.66 m on the frontage), bare decks (kind 2) in the output,
    `write_sites` -> `blender/sites/kotoka-t3-viaduct.json`. Cable spans across a viaduct are dropped (one ran through
    the north ramp's parapets). Runs: roads (grade.bin unchanged, `0 under it`), pack to staging + rsync (the first run
    changed 234 road packs and 16 prop packs: Kobina's saved edits since 17 Oct baked with it; later runs one road pack
    each), traffic. Old packs in the scratchpad (packs-before).
  - **The model** (`kotoka_t3.py`, the curb section rewritten): the deck lofted along the site file (parapets on edge
    beams, a shallow box, single rectangular piers every ~12 m, walls to the ground under 2.6 m, abutments; along the
    frontage a flat slab, a footway behind the outer parapet, a deep blank fascia, the violet columns and a white row);
    sections thinned where straight and level (3 cm). The curb: road edge, curb, concrete strip with bollards, the
    drain's grating, the tiled floor. The shed: a tapered grey post per 9.25 m bending out into the large roof's beam
    (to the road's middle, X-braced purlins, translucent panels), a raking strut at its foot, the curved hood over the
    bend rolling down over the tiles. Two link canopies (s 160 and 219, from Google's satellite) with cream translucent
    roofs on round-shouldered dark frames; blue cladding at those doors.
  - Registry: dropped ob@5134.4,-919.7 and a plot wall under the deck (nowalls [-110, -35, -90, -15]).
  - **Gotcha: wind landmark faces outward.** Long flat faces striped in wavy bands in the game; with
    `--qset=shadowCascades:0` they were clean: shadow acne, because the runtime draws both sides but the shadows' normal
    offset follows the winding, and my lofts' tops were wound downward. `oriented()` in kotoka_t3.py winds each face
    toward a given side. The concrete finish's board marks also read as stripes on long flat faces: the deck is `render`.
  - 22,570 triangles (14,238 before), 1,226 KB (803 KB), still three draws. Shots: scratchpad kt3/game_via1, game_via3
    (the same views as the Workbench previews kt3/pv1, from poses_via.json).
- 22 Oct (later): **seven more landmarks** (Kobina: "stop the measurements and build out other buildings ... we can
  measure later"), by helpers to `scratchpad/builder_brief.md` + `builder_brief2.md` (each gathers its own references),
  registered here; four replaced specs (removed from ministries.ts, cbd.ts, independenceAve.ts, laLabadi.ts):
  - Kempinski Hotel Gold Coast City + The Galleria (`kempinski`, 4,243 tris; way 601291991 is the Galleria mall);
    Holy Trinity Cathedral (`holy-trinity`, 5,672; red tile roofs since 2017, the free-standing tower and shrine);
    Movenpick Ambassador Hotel (`movenpick`, 16,457: ~660 punched windows, the balcony drum and bronze crown); Kotoka
    Terminals 1 and 2 (`kotoka-t1t2`, 13,355; T2 domestic since Oct 2018, T1 let to McDan; airside face cream, open
    question for Kobina: 2009 photos show it red-brown); the Accra International Conference Centre (`aicc`, 4,320: a
    ziggurat on a raised terrace, two lantern towers, four stepped rear towers, 14-riser stair); La-Palm Royal Beach
    Hotel (`la-palm`, 15,847: main building on a 60-degree grid, 16 hex chalets, lagoon pool, village; a sea wall and
    level terrace where the game's coast is an 8 m bluff); ICGC Christ Temple (`icgc-christ-temple`, 7,269; site
    radius 220 m for the Body Temple across the courts). Docs per site in docs/hero/landmarks/.
  - Sites added to tools/hero/landmark_sites.py; names re-indexed (Holy Trinity keeps its plain name in the registry).
- 22 Oct (later): **Accra Mall reworked** (Kobina, 15 pictures: "not seated on the correct ground shape and the
  entrances+gates and car parks are not that good"): level blocks (W -1.95, M -0.85, N +1.0, Shoprite -4.6, B +1.4,
  cinema +1.5 over the datum 43.294, from the steps in his pictures), herringbone forecourts, bollard arcs, curved stone
  planters, Jet's curved stair, the louvred entrance, paved car parks with islands, palm planters, 41 camera poles,
  fence and gates. 23,967 triangles drawn (16.6k unique; poles, planters, bollards, fence posts instanced), 998 KB.
  Registry: drop ob@5158.6,1483.2, nowalls, grounds; poses mall-entrance1/-terrace/-louvred/-air-nw.
- **Grounds graded by hand** (new: `pipeline/accra_pipeline/grounds.py`, hooked in roads.py after earthworks): a
  landmark's `blender/sites/<id>-ground.json` (boundary, feather, level pads, spot heights over a datum) becomes a
  grade.bin patch placed FIRST in the list (the runtime takes the first patch holding a point; Tetteh Quarshie's
  1 km patch covers the mall) that carries over what the patches under it add. Pads under ~20 m do not hold their
  level on the 7.8 m mesh; the smaller of overlapping pads holds. `"paves": true` keeps the roads stage's own parking
  and square surfaces out of the boundary (the model paves it). Used by accra-mall (+1.9 / -3.0 m) and kempinski
  (+4.6 / -5.0 m; hotel pad 17.0, Galleria 16.4). grade.bin 41.7 -> 44.6 kB. The Kempinski's north wing's NE corner
  stays ~1.9 m in the bank (a neighbour's hut stops the boundary). The mall's east yard climbs 15-20% to the service
  road where the heightmap has the hillside 3-4 m above it: if the real yard is flat, the heightmap is wrong there.
- Runs: roads (`0 under it`; 6 grading patches), pack to staging + rsync (4 road packs, 1 prop pack, manifest),
  grade.bin copied live (old one in the scratchpad), vegetation 9,1 9,2 10,1 11,1 12,4 12,5 14,2 (old packs in
  scratchpad vegbak2). Shots: scratchpad final_game/, *_game/grid.jpg.
- **Not measured** (Kobina deferred it): the batch adds 4.2k to 24k triangles per site, each three draws (the mall
  ten: 7 instanced archetypes). The earlier interleaved A/B (before Kotoka's viaduct and the first eight sites, Legon
  untouched) read +0.3 to +0.7 ms at most poses on High but mixed models with replanted vegetation: unresolved.
