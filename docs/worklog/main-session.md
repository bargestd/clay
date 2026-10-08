# Work log: main session (planning, M0, M4, M3)

This session's running log: where it is and what is left, updated as work goes, so nothing depends on the
conversation's memory. The M5 buildings milestone runs in a separate session ("M5 buildings task") in the same folder.

## Now

8 Oct 2026, 08:45 UTC. M3 and its loose ends are committed (`a97a78d`, `f7eb904`, and the commit after it with the
carpet, tools and this log). Nothing of mine is left uncommitted; waiting on you (below).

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
- [ ] Who carries M5: the separate session, or this one.
- [ ] Open questions in PROGRESS.md: validation hardware, code licence, the road "shimmer" meaning.

## Done

- [x] M3 committed: `a97a78d` (terrain, ground, GPU terrain, splatting, roads re-draped, A/Bs, docs, screenshots).
- [x] Checked that M3 loads cleanly on the packs the M5 session regenerated (Makola, Legon, Weija; no errors).
- [x] PROGRESS.md checklist and key stats, with token use: `f7eb904`.

## Notes for picking this up again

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
