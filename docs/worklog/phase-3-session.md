# Phase 3 session (20 Nov 2026)

Adam, Phase 3 of `docs/adam/PLAN.md` (skeleton and skinning). It began on Kobina's "fix and continue"
after Phase 2 and ran under the standing instruction to chain phases. Clay was read only and never built, run or
benchmarked. No dependency was added. The sandbox's Vite and Playwright come from Clay's `node_modules`, read, as in
Phase 0. Proof at the end.

## Built

- **The rig's data** (`tools/human/rig.py`, ADR-0008):
  - MakeHuman's 163-bone CC0 skeleton, sorted parents first;
  - each joint's move per pack target, taken exactly from the helper geometry (`rig-joints.htgt`);
  - MakeHuman's CC0 weights, whole (`rig-weights.bin`);
  - VRM 1.0, Mixamo and street names for every bone (`rig.json`).
- **The rig in the core** (`wasm/accra-human/src/rig.rs`):
  - joints for any DNA;
  - the fold onto the street's 18 + 30 bones (fold, then cut to 4: ADR-0004);
  - the turn into the street rig's rest, by the body's own joints.

  The worker loads the rig with the pack. A `bake` with `pose: 'street'` comes back in that rest, with its 48 joints.
- **The clips beside today's person** (`apps/sandbox/rig.html`, `rig.ts`, `npm run shots:rig`):
  - Clay's people viewer draws today's person, unchanged and imported;
  - the Adam body is skinned with Clay's formula from the same clip texture, on its own joints (`ownMatrices`);
  - the head's 6 % clip scale is taken out;
  - turn clips take the viewer's heading.
- **The full rig posed** (`wasm/accra-human/src/pose.rs`, ADR-0003 amendment):
  - twist and swing shared out over the 163 bones;
  - 34 corrective keys read by swing readers, each shape made per body from dual quaternions less linear blending
    (shoulder and hip keys at half);
  - four ways to skin a pose: the street's own (18 bones, 4 influences), the full rig, the full rig with
    correctives, dual quaternions.

  The worker's `pose` request carries it, and the sandbox's skin picker switches between them.
- **Range of motion** (`examples/rom_sheet.rs`, `tools/human/rom_sheet.py`): ages 1, 8, 15, 30 and 80, three builds
  each, through eight hard poses, plus one body four ways, close up where each pose strains.

## Numbers

| Check | Result |
|---|---|
| `cargo test --locked` | 48 passed (20 unit, 5 API, 8 bake, 1 fuzz, 5 measure, 5 pose, 4 rig) |
| Skeleton | 163 bones, 139 weighted; 326 joints, 236 on helpers only; 55 VRM names, 52 Mixamo |
| Pack targets rebuilt from source | 1,156; the body part against the pack: worst 0.016 mm |
| Joint deltas | 88,169 moves; 720,404 B (58 KB gzipped); quantised to 16 µm |
| Vertex regressor (fallback only), 236 held-out targets | median 0 mm, p99 3.95 mm, **worst 127.8 mm** |
| Influences | up to 9, mean 3.0. Cut to 4 directly: worst 30 % of a vertex's weight lost; folded onto the street first: 0.9 % |
| Weights file | 174,008 B (100 KB gzipped); the pack 21.6 MB gzipped in all (bound 25 MB) |
| Sandbox | 39 clips; page ready in 177 to 200 ms with both bodies baked; man 1.758 m, woman 1.628 m |
| Making a body's full rig (34 corrective shapes, 11,674 vertex moves) | 9.6 ms native; 13 to 17 ms in the worker |
| A pose with correctives (14,517 render vertices, normals included) | 0.82 ms native; **1.05 ms in the worker** (mean of 156) |
| wasm | 325.7 KB (250.3 after Phase 2) |

Pictures, in `docs/adam/phase-3/`:

- `rig.png`: the skeleton on bodies across age and build;
- `clips-{male,female}-{front,side,back}.jpg`: the acceptance sheets, on the street's 18 bones;
- `clips-{male,female}-{front,side}-corrected.jpg`: the same clips on the full rig with correctives;
- `rom.png`, `rom-compare.png`: range of motion;
- `rig-page.png`: the live page.

## Open

- **The top of the shoulder creases at arms forward 90°** under every method, dual quaternions included. The cause
  is the weights, not the blending. A sculpted corrective is the fix.
- **The corrective shapes are derived, not sculpted.** At half strength the shoulder and groin still swell a little
  at 150° and at a 120° knee raise. Posed scans or sculpts replace them.
- **The clips' head scale.** The sandbox divides it out. At Phase 12 either Adam's skeleton rows carry head
  scale 1, or the scale moves into the old people's own rows. That is Kobina's call when Clay is touched.
- **The squat in the ROM floats**: its hips are not lowered. It is a joint-range test, not a clip.
- **Shapes without helpers** (sculpts, scans: Phases 4b and 5) fall back to the regressor and its error. When they
  arrive, the joint error is measured per shape.

## Mistakes and fixes on the way

- **The vertex regressor came first.** Its held-out worst was 65.8 mm at the hips, where a baby target moves the hip
  joint 611 mm. A joint is a mean of vertices, so its move per target is exact. The exact deltas replaced the
  regressor at runtime.
- **The skeleton file is not in parent order** ("breast.L before its parent"). Bones are now sorted parents first.
- **The rig sheet's "side" view drew the front.** The picture helper calls that view "left".
- **walkTurn180 didn't turn the Adam body.** Turn clips turn the viewer's heading, not a bone, so the body
  now takes `yawNow`.
- **The first sandbox lighting washed the body out.** The environment, exposure and colour were lowered to sit next
  to today's person.
- **The desktop preview needs a launch file** this workspace doesn't have. The shots run in headless Playwright
  (`rig_shots.mjs`).
- **Correctives at full dual-quaternion strength ballooned** the shoulder blade at 150° and the groin at a high knee.
  Shoulder and hip keys now keep half.
- **A reader leaked 1.8 % into a neighbouring key.** Once projected off the twist axis, the shoulder's side and back
  axes were not square, and the new test caught it. Each bone's key axes are now square to each other.
- **ROM close-ups framed the wrong place.** The squat was cropped, the high knee showed the hand, and the twist was
  seen end-on. Each pose now names its own joint and view.
- **The shell's working directory once drifted into Clay's folder** between commands. Nothing was written there (see
  the proof). Every command now starts with an explicit `cd` into Adam.

## Clay untouched

- `node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`: **IDENTICAL**. That covers the status
  list, the diff's SHA-256 (`9e54c758…`), the untracked contents' SHA-256 (`51f3cd1f…`) and 52 ignored entries.
- HEAD is `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`.
- `find $CLAY_ROOT -newer clay-start-marker`, with `.git` and `node_modules` included, lists nothing.

## Commits

- `c6cbfb5` the rig: MakeHuman's skeleton for any body, the fold to the street's bones, the street rest;
- `802d9bf` the 39 clips on an Adam body in the sandbox, beside today's person;
- `5fe1f22` the full rig posed: twist bones, pose-space correctives, range of motion at five ages and three builds;
- this worklog, ADR-0008, the ADR-0003 amendment, the PLAN ticks and the folder layout.
