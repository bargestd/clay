# Adam at scale: handover, 14 Dec 2026 (paused by Kobina)

Kobina paused all Adam work on 14 Dec 2026, about 15:30 UTC, to hand it to another Claude account. This file is the
master log. Each session's own detail is in its worklog section (`docs/worklog/adam-scale-session.md`; the sessions
were each asked to write a handover there before stopping). Nothing is pushed. Branch `main`, shared checkout: several
sessions' uncommitted work sits in the working copy, so **commit only your own files and hunks**.

## The goal

Kobina: "Adam shoul 10x, 50x or even 100x". Adam (src/human, apps/sandbox, tools/human, wasm/accra-*) is the single
source of truth for people (CLAUDE.md). Standing rules: CLAUDE.md (perf gate, 120 fps at 120 Hz on every preset,
everything that can be Rust/wasm is Rust/wasm, look-check before "done", Adam is the source of people) and the user's
memory index.

## How the work was run

- **One coordinator session** ran a single measurement queue and relayed results; **four side sessions** built:
  - adam-rig-pool: the rig in workers, level switching, the ladder (items 1, 2, the L0/L1 toggle).
  - adam-open-items: clothes at the levels, Kobina's remesher, the clothes tearing (items 3, 4).
  - adam-webgpu: jewellery and hair (items 5, 6, the rings).
  - adam-simd: the crowd's loops in Rust/SIMD; then people walking through people.
- **Side sessions never measure.** They write a job script; the coordinator runs one at a time on a quiet machine
  (Kobina, 14 Dec: "handle the queue yourself", "start the measurements one after the other").
- The queue's tools are copied into the repo at `tools/human/queue/` (README.md, runner.sh, adamcommit.sh). The live
  copies were in a scratch folder (`/private/tmp/claude-501/s/377065659050/scratchpad/measure/`, with pending/,
  running/, done/, held/, dropped/), which a reboot clears. runner.sh runs ONE job: takes the browser lock, waits up to
  15 min for the 1-minute load under 6, logs to done/<name>.log, kills its leftovers. The paths inside the scripts
  point at the old scratch folders: rewrite them for the new machine/session.
- Commits: `adamcommit.sh <msgfile> <paths>`; messages end with the Co-Authored-By line. **Type-check the staged tree,
  not the working copy**, before a partial commit (97104cf broke HEAD: `git apply --unidiff-zero` puts pure insertions
  at the wrong line; fixed in 01b92ac).
- Builds at `nice -n 19`, cargo `-j 4`; wait while the browser lock exists. Node: `/opt/homebrew/bin/node
  --no-turbo-fast-api-calls`. Test pages muted (sounds 0).

## Kobina's findings and where each stands

| # | His words (short) | State |
|---|---|---|
| 1 | "the distances for switching seem too short" | **Committed 26c8ef2**, his call "make the best decision": Ultra lines x1.5 (`Quality.humanLineScale`), caps 2/8/24/220/1900 kept; High caps 1/8/20/160/1300 (from 1/6/16), lines x1; Medium/Low unchanged. 20 m measured (60 people): High 7.72 -> 7.81 ms p50 (a tie), Ultra 7.50 -> 10.09 p50, p99 15.64 (1 ms under its 16.7 gate). **Edge and 45 m not measured** (crash, below): ladderab2 is held. Earlier test: High 1/8/20 took the edge p99 34.6 -> 54.1 ms; Kobina must be told the edge number either way. Rig-pool suggested Ultra x1.25 if the margin stays thin |
| 2 | switching stops the movement and glides | Done (5406700, bea96f8): switch p50 1.32 s -> 59 ms |
| 3 | clothes balloony at lower levels; use his remesher | Done (97104cf, 01b92ac): street levels remade by his remesher; middle distance -0.9 ms (-12%) in three runs, near/far no change, fit unchanged |
| 4 | footwear good at L3 | Kept |
| 5 | rings, jewellery, chains | Done: chains drape (e57e56b), rings at the finger's base hugging it (62bcd08, 752ec07, no GPU cost), fitting window. **Open:** rings sink into the palm crease in a closed fist (signet worst) |
| 6 | hair through clothes and body | Done (e57e56b, 231ed7c): 12 mm gap, hair turns with the shoulders at close |
| new | one person toggles L0/L1 standing still | Committed in 26c8ef2: a holder keeps its level unless a challenger is twice as tall for 4 s (`CAP = { keep: 2, takeS: 4, below: 2 }`), the pick in Rust (accra-ladder, 2.5-2.9x faster, bit for bit; `?ladder=ts`, `?captake=0` for A/B). Recorded before: L0 changed hands 40-50 times a minute. **The page check (ladderlook2) is held, not run** |
| new | garments tear at L1 (his pictures: red polka skirt, green maxi dress) — "my biggest gripe" | **Built, not yet judged in the page. Top priority.** Cause (open-items): `wasm/accra-human/src/wardrobe/skin/hang.rs` (ADR-0032) weights the lap to both thighs; linear skinning lifts cloth from below the crotch through the cloth above (walk 15-47 folded triangles a frame, run/cower 195-313); the garments own correctives double it; the maxi dress back hem folds where calves swing back. Committed: e3bae33 (hold off the legs, `?leghold=0`), 989c03f (untangle after skinning at L0/L1, `wasm skin::untangle`, `?untangle=0`), census in 50d29ae. tearlook (1372 shots, 49 garments at L1) ran and is not judged; tearkob (his two women at his framing), tearring, untanglecost and tearL2 (street levels folds, counted not fixed) are held. His pictures: `/private/tmp/claude-501/s/377065659050/scratchpad/kobina/14dec-tears/` (may be gone after a reboot) |
| new | people walk through other people | Committed fcdecd6 (CrowdWalk: Rust in accra-crowd + TS twin, `?walk=rust|ts|old`): offline 0 pair-frames under 0.6 m at 19/40/60 people (was 2,916-122,299). Crashed in the browser ("memory access out of bounds"): two callers made two wasm instances; **fixed 5b0dcbb** (`initOnce` in tools/build-wasm.mjs), proved in Node only. **Browser smoke (walksmoke) held, not run.** Other crates' glue gets initOnce only when rebuilt. The game's own walkers (wasm/accra-sim) also pass through each other (soft push only): not changed |

Passed over by Kobina (do not re-ask unless he raises them): person 22's hair twists go flat at L2 -> L3; closing the
playground; long-frames/far-crowd session offer. Still to ask him, never done unasked: the face texture in half floats;
hair alpha-to-coverage; jewellery not drawn at L3 when under a pixel.

## The queue at the pause

Held (copies in `tools/human/queue/held/`), to run in this order once the scratch paths inside are rewritten:
1. `adam-simd-walksmoke` — browser proof of 5b0dcbb (errors must be 0, one wasm fetch a page).
2. `adam-rig-pool-ladderab2` — edge and 45 m, old vs new High/Ultra, `&walk=old`.
3. `adam-rig-pool-ladderlook2` — the toggle in the page (her level changes must be 0), `&walk=old`.
4. `adam-open-items-tearkob`, `-tearring`, `-untanglecost`, `-tearL2` — the tears fix in the page, its cost, the street levels' folds.
5. `adam-simd-walklook`, `adam-simd-walktime` — CrowdWalk's look and main-thread cost.
Dropped: tearab, holdcost (the fix is changing), the first ladderlook (replaced). `adam-open-items-tearlook` finished at the pause: done/20261214T150004-adam-open-items-tearlook.log, 1372 shots, not yet judged.

Sessions handovers: simd 160298c, rig-pool c99d50e, webgpu 21cfa11, open-items 281d904 (all in docs/worklog/adam-scale-session.md).

## Uncommitted, not to be lost

- The coordinator's: `src/human/farBatch.ts` (+ its part of wasm/accra-crowd) and `src/human/pictures.ts`, both off,
  untested in a page. The working copy's `spawn.ts` (another session's uncommitted change) calls farBatch's
  `loadCrowd()`, which is what raced CrowdWalk.
- Open-items: its worklog section "Skirts and dresses held off the legs at L0 and L1" and the tears work in progress.
- Others' hunks in `tools/build-wasm.mjs`, `apps/sandbox/street-life.ts`, `src/human/spawn.ts`, wardrobe files. Check
  each session's handover section.
- `docs/adam/perf-comparison.md` and the artifact "Adam's crowd: what each change did to the speed" (slug
  f2f72c55-a746-4dcb-b29a-ec5ceb8e8e3f) do not yet have today's results: the 8b clearance (+0.62/+0.10 ms a fit), the
  switch fix, the ladder prices, the remesh (middle -0.9 ms), jewellery/hair (drape free on the GPU, close hair turn
  ~0.3 ms), the ring grow (free), the Rust ladder pick, CrowdWalk.

## At the end of the work

The perf-gate report, a status to Kobina in plain words (ms against 16.7 and 8.3, biggest first), the TypeScript left
in what was touched, and farBatch/pictures still uncommitted and off.
