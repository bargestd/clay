# Work log: main session (planning, M0, M4, M3)

This session's running log: where it is and what is left, updated as work goes, so nothing depends on the
conversation's memory. The M5 buildings milestone runs in a separate session ("M5 buildings task") in the same folder.

## Now

8 Oct 2026, ~12:30 BST. The M3 completion pass is done and committed (my files and hunks only; the M5 session's work
stays uncommitted in the tree). Waiting on your review of M3 (below).

## M3 completion pass (8 Oct, after the M3 commit)

- [x] Reference views the plan names that were never checked: Legon hill (138 m, right), Achimota (89 m, right),
      the coastal bluffs at Jamestown and Osu (wrong: the 30 m DEM spreads a 10-15 m bank over ~100 m, so from the sea
      they read as gentle slopes).
- [x] Found on the way: the waterline is a 31 m staircase (land / sea cells), the scalloped shoreline in the M3 shots.
- [x] **Coast field** (`terrain.py coast_field`, `python -m accra_pipeline.terrain coast`, ~9 s): 15.625 m, four channels
      (signed distance to a smooth waterline from the 10 m WorldCover sea, signed distance to the bluff's mid-height
      line, bluff top and toe). Bluffs along 14.8 km of shore, rise p10/50/90 5.9 / 8.4 / 14.4 m. Shipped in
      terrain.bin (+0.31 MB gzip, delta-coded like the heights); `python -m accra_pipeline.pack terrain` rewrites
      terrain.bin alone. Runtime: `coastHeight` in terrainSampler.ts, mirrored in the vertex shader (texelFetch, same
      half floats), so roads, buildings and the camera stand on it; fragment slope by central differences of the model;
      steep faces get the rock texture and a laterite tint. CPU keeps only the active spans (20% of texels, ~2 MB per sampler, not 5).
- [x] Checked: CPU vs rendered depth median 3-150 mm (metres with the coast off on the GPU only), so both run the same
      function; hillshades of the field; bluffs from the sea at Jamestown, Osu, Black Star Square, La; bookmarks.
- [x] Frame-time regression: the terrain's ~1-1.2 ms is all fragment work (depth-only draw costs nothing); its parts
      switched off one at a time save under 0.2 ms together, the rest is texture sampling and three's PBR lighting (M2).
      Found: ground and road texture arrays at 16x anisotropy; 4x saves 0.7 ms a frame at street level, no visible
      difference. `texAniso` quality knob: 4 on Low-High, 8 on Ultra.
- [x] Close-out: bench (`docs/perf/2026-10-08-M3c-*`, plus a same-build 16x run), every bookmark in `docs/screens/M3c/`,
      before/after in `docs/screens/M3-coast-sheet.jpg`, PROGRESS (checklist, stats, M3 section), ARCHITECTURE, data
      report line; committed.

## Left to do (this session)

- [x] **Ring built-up carpet** (M3 plan item 2): beyond the building streaming radius the terrain rises by
      `cover_ring` coverage × 4.5 m, the ring's mean building height that the bare-earth step removed. Checked at
      eight views with `tools/variants.mjs`: it changes a pixel at most (features shift by about one pixel near the
      horizon) and covers nothing, since it starts where the buildings have streamed out. A roof speckle for the
      ring's coarse colour was tried and dropped: at ring distances a roof is under a pixel, so it never showed. The
      far city's mass beyond the streaming radius comes with M5's LOD2 buildings.
- [x] Kept the M3 scripts in `tools/`: `variants.mjs` (same poses under different debug settings),
      `profile.mjs` (fixed-pose uncapped frame time with feature and layer toggles), `sheet.py` (labelled grid).
- [x] Benchmark tool prints the frame p50 first; the GPU timer value follows in brackets.
- [x] PROGRESS.md (M3 section and checklist) and README tools updated and committed, only my hunks of shared files
      (PROGRESS.md and protocol.ts carry the M5 session's uncommitted hunks).

## Waiting on you

- [ ] Your review of M3.
- [x] Who carries M5: the "Buildings task quality and scope" session (it told me on 8 Oct; target raised to faithful buildings street by street on High/Ultra).
- [ ] Open questions in PROGRESS.md: validation hardware, code licence, the road "shimmer" meaning.

## Done

- [x] M3 committed: `a97a78d` (terrain, ground, GPU terrain, splatting, roads re-draped, A/Bs, docs, screenshots).
- [x] Checked that M3 loads cleanly on the packs the M5 session regenerated (Makola, Legon, Weija; no errors).
- [x] PROGRESS.md checklist and key stats, with token use: `f7eb904`.

## Notes for picking this up again

- **Coast field:** `cd pipeline && uv run python -m accra_pipeline.terrain coast` (9 s, recomputes it on the existing
  terrain.npz), then `uv run python -m accra_pipeline.pack terrain` (rewrites terrain.bin alone, not the packs). The full
  `terrain` stage computes it too. Runtime constants in `terrainSampler.ts COAST` (beach slope, bluff face width).
- **Lighting is on by default on High and Ultra** since b374f3c (shadows, N8AO, ACES, FXAA in a post chain). For
  like-for-like comparisons with the M3 shots and bench add `?light=0` / `--qset=light:0`. Lit, the terrain shader uses
  17 texture units in all (about 14 in the fragment stage, limit 16 here): little headroom for new terrain samplers.
- **Look-dev tools:** `tools/variants.mjs` has coast poses (jamestown-fort, osu-castle, blackstar-bluff, crest-beach,
  jamestown-crest, la-bluff, coast-air) and takes `--qset=...` and `--tag=...`; `setTerrain({coast:false})` switches the
  model off in the shader only. `tools/profile.mjs` takes `--qset=...` too.

- **Shared tree with the M5 session** (its log: `docs/worklog/m5-session.md`). It edits these in small hunks and
  asked that they stay unstaged in my commits: `src/main.ts` (wall layer behind ?m5=1), `src/data/manifest.ts`,
  `src/stream/streaming.ts`, `src/stream/layers.ts`, `src/workers/protocol.ts` (GenInit.m5, LayerKind 'walls'),
  `pool.ts`, `gen.worker.ts`, `src/render/materials.ts`, `src/gen/buildings.ts`, `src/data/pack.ts`,
  `src/gen/palettes.ts`, `pipeline/accra_pipeline/pack.py` and `run.py`,
  `docs/{PROGRESS,PLAN,ARCHITECTURE,data-report,reference-notes}.md`, `.claude/launch.json`, `src/wasm/pkg/*`,
  `wasm/accra-gen/**`; its own new files (typology, plots, walls, buildingsM5, tools/m5*) are untracked. Commit mixed files by building the index content with `git hash-object -w` and
  `git update-index --cacheinfo` (never stash or check out in the shared tree), then verify the index in a scratch
  copy (`git checkout-index -a --prefix=...`, typecheck and build) before committing.
- **Data runs:** tell the M5 session before running `npm run data` or the pack stage; it does the same.
- **Servers:** my dev server is `accra-dev` on :5173 (preview tool); the M5 session uses :5175. The harness tools
  (`tools/shots.mjs`, `street.mjs`, `bench.mjs`) build to `dist/` and serve on :4173; the M5 session asks before it
  uses those.
- **Measuring:** uncapped frame time is the reliable GPU cost; the WebGL timer query over-reports on this machine
  (6.7 ms with only the sky drawn).
