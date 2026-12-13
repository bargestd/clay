# Phase 2 session (20 Nov 2026)

Adam, Phase 2 of `docs/adam/PLAN.md` (core maths: `wasm/accra-human`, `src/human/`), on Kobina's "Start
Phase 2" under the Phase 0 approval ("approved. make the best choices"). Clay was read only and never built, run or
benchmarked; no dependency was added (the JSON reader is hand-written). Proof at the end.

## Built

- **HumanDNA** (`schema.rs`, `dna.rs`, `json.rs`):
  - one schema table drives the validator, the canonical form, the binary form and the TypeScript types
    (`src/human/dna.gen.ts`; `cargo test` fails if the file drifts);
  - the validator repairs and reports (clamps, defaults, unknown fields dropped) and refuses only text that isn't a
    DNA (too long, not JSON, not an object, another `schemaVersion`); canonical numbers are rounded to 1e-5 of
    their range;
  - the binary form "HDNA": u16 quantisation, LEB128 lengths, front-coded control names;
  - `src/human/migrate.ts`: the migration chain (version 1 is the first); `tools/human/check_dna.mjs`, 6 checks.
- **The pack and the macros** (`htgt.rs`, `pack.rs`, `morph.rs`): 13,380 vertices, 1,156 targets, 203 controls,
  16 presets. A macro target's weight is the product of its factors' weights (sex, age, muscle, weight, height,
  proportions, cup, firmness).
- **Age, stature, identity** (`calibrate_age.py`, ADR-0007): child anchors by heads-tall, adult anchors fixed, a
  uniform scale to the median stature for age and sex, height as a z-score, identity stored once and scaled with the
  body and the head.
- **The affected set** (ADR-0001): every target whose weight a parameter moves, with the rate, by a central
  difference of the weights. Exact for a control; a slope for a macro.
- **The render bake** (`bake.rs`): (vertex, UV) render vertices, area-weighted normals per base vertex (seams agree),
  Lengyel tangents with glTF's handedness, fixed-order sums, no fused multiply-add, nothing allocated per bake.
- **Measurements** (`measures.py`, `measure.rs`): 11 pins; girths are rings of edge crossings measured as the convex
  hull's perimeter, lengths are paths through vertex centroids. Measured on a bake, or from weights alone (the
  measured vertices only) for the solver; both agree to 1e-3 cm.
- **The measurement solve** (`solve.rs`): Levenberg–Marquardt over a fixed table of controls per pin, a weak pull
  toward the start as a tie-breaker, and box limits.
- **The plausibility space** (`space.rs`): PCA by cyclic Jacobi with a sign convention, Mahalanobis distance with a
  variance floor, a radial pull. `FaceSpace` is fitted to the 16 placeholder presets: the machinery, not a model of
  faces (Phase 4b brings the samples).
- **The worker** (`api.rs`, `src/human/worker.ts`, `protocol.ts`, `pack.ts`): one `Human` per worker, made from the
  pack's files; DNA in (JSON or binary), report out (repairs, unknown names, both statures, the face's distance);
  bakes read through views and copied out, transferred; measure, solve (the DNA's own `measurementsLocked`), affected
  sets by name. Clay's worker pattern (`grass.worker.ts`): `init()` once, requests in order. Typecheck clean.

## Numbers

| Check | Result |
|---|---|
| `cargo test --locked` | 35 passed (17 unit, 4 API, 8 bake, 1 fuzz, 5 measure) |
| 10,000-DNA validator fuzz | 214 refused (wrong version or not an object); every output a fixed point; JSON and binary round trips exact; damage never panics; largest canonical JSON 4,488 B, binary 2,987 B |
| DNA size, typical | 1,472 B JSON, 261 B binary (targets 4 KB / 1 KB; binary was 527 B before the follow-up) |
| DNA size, heavy (every face region blended, 56 controls, 16 sculpt points, 8 garments) | 5,741 B JSON, **996 B binary** (were 6,115 and 1,947: see the follow-up) |
| Stature at the age anchors | worst 0.341 % from the median |
| Identity across age | correlation 1.0000 after head-size normalisation |
| Render bake | 14,517 render vertices (1,137 seam copies), 26,756 triangles; tangent·normal ≤ 3.8e-7; hash `b10a3f9f` |
| Determinism | hash `39245988` the same across runs and threads; the binary form bakes within 2.0e-6 m |
| Worker bake, 10,000 DNAs (Node worker thread, V8; M3 Pro) | **p50 1.90 ms**, p95 2.20, p99 2.55 (budget 50 ms); round trip p50 1.92 ms; native 1.65 ms |
| wasm vs native | **10,000 of 10,000 hashes identical** |
| Worker load | 115–152 ms (fetch, 32 MB of targets into wasm, topology); the first bake 4.6–5.6 ms |
| wasm size | 234.8 KB |
| Solve, six pins | converged in 2 iterations, 19 evaluations, 0.3 ms; worst 0.02 % |
| Solve, unreachable (waist 200 cm) | ends at 78.3 cm and says so (60.9 % off) |
| Face space | rank 15 of 98; a preset d 3.46; unusual past 5.32; an unseen control at 1: d 7.2, pulled back to 5.32 |

Measured bodies (cm):

| Body | Height | Chest | Waist | Hips | Inseam | Arm | Shoulders | Neck | Head | Hand | Foot |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Female, 30 | 162.8 | 84.0 | 67.8 | 95.5 | 76.0 | 49.6 | 34.4 | 30.7 | 52.6 | 17.2 | 21.6 |
| Male, 30 | 175.8 | 92.8 | 80.1 | 94.6 | 85.8 | 57.8 | 36.7 | 39.3 | 57.1 | 20.5 | 26.2 |
| Child, 8 | 126.9 | 66.1 | 58.5 | 72.2 | 56.2 | 40.0 | 27.4 | 31.7 | 53.9 | 14.2 | 18.0 |

Pictures: `docs/adam/phase-2/ages.png` (the age line-up), `bake.png` (the Rust bake across age, build and
height, two identities' heads across age, the measurement rings on real bakes), `measures.png` (the definitions).

## Open

- **The heavy DNA's JSON is over 4 KB** (5.7 KB); its binary is now under 1 KB (see the follow-up).
- **The stature medians are approximate** CDC/NHANES values, to be replaced by a cited growth table.
- **MakeHuman's average build is slim**: chest 84 / 93 cm at 30. Girth calibration belongs to the body space
  (Phase 4b).
- **The face space is fitted to 16 random placeholder presets.** Its numbers show the machinery works, nothing more.

## Follow-up: the DNA's size (after the report, on "fix and continue")

- **Canonical numbers keep 3 digits of their range** (0.001 on a control, 0.1 years, 0.1 cm, 0.01 mm of sculpt), down
  from 5. The step is now always more than twice the binary form's u16 error, so JSON → binary → JSON gives back
  the very same DNA, and the binary form bakes the very same body (the fuzz test and the bench check both, exactly).
- **The binary form names controls from a dictionary** (`src/names.txt`, 108 names: the pack's body controls and
  the macro pseudo-controls). A key is the step from the previous key's place, one byte for most. The list is
  append-only, its first 108 names frozen by hash; `examples/dna_names.rs` appends new ones, and a test fails when
  the pack has a body control the list lacks.
- **Id strings share a table**: a repeat costs a byte, a new one is front-coded against the id before it, and the
  table starts with "default" and the schema's group paths (what `pins` holds). Other systems' extra fields (a
  garment's `fit`) go through the same table.
- Sizes: typical 1,472 B JSON / **261 B binary** (was 527); heavy 5,741 B / **996 B** (were 6,115 / 1,947). The
  heavy profile's JSON can't reach 4 KB in the shape PROMPT.md §3 sets: by part it is body 2.2 KB (56 control names),
  face 1.8 KB (24 preset entries, 16 sculpt points), wardrobe 0.4 KB. A typical character plus all 56 body controls
  still fits in 4 KB of JSON; the schema allows 128 controls a record, so no encoding can hold every valid DNA to it.
- wasm 250.3 KB (was 234.8); the bench's 10,000 hashes still match the native bake; worker p50 1.9 ms.

## Mistakes and fixes on the way

- The fuzz test found the same control name in `proportions` and `regionalShape`; the two records are now kept apart.
- The binary round-trip bound ignored the canonical rounding, and `unquant` could step past a range's top; both fixed.
- The menton landmark first landed on the lips (vertex 780); the band is now 21–25 cm below the crown (vertex 991).
- Measurements, each found by looking at the pictures:
  - the neck ring sat at the neck's base (41.8 cm); it is now mid-neck;
  - the arm was a straight line across hm08's bent elbow (43.6 cm); it now runs through the elbow;
  - the waist search is bounded from the navel up;
  - the chest ring ran under the female bust (71 cm on a 163 cm woman); it now runs through the female bust apex.
- The solver's pull toward the start (0.01) was strong enough to trade against the pins, so they stalled at 0.14 %.
  It is now 1e-4, a tie-breaker only: the pins converge to 0.02 %.
- The face space's fixed variance floor (1e-3) called an ordinary regional blend unusual (d 12 against 5.6). It is now
  the samples' mean variance.
- The report's stature was the one asked for, not the one baked; body and face controls move the crown and sole
  afterwards (173.9 cm baked against 174.8 asked in one test). The report now gives both.

## Clay untouched

- `node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`: IDENTICAL. That covers the status list,
  the diff's SHA-256 (`9e54c758…`), the untracked contents' SHA-256 (`51f3cd1f…`) and 52 ignored entries.
- HEAD is `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`.
- `find $CLAY_ROOT -newer clay-start-marker`, with `.git` and `node_modules` included, lists nothing.

## Commits

- `60188fc` the HumanDNA schema, validator, binary form, generated types and migrations;
- `f1472f6` the bake's maths: pack loading, multilinear macros, age anchors, stature, identity across age;
- `160a005` the render bake: positions, normals and tangents, deterministic;
- `8883c38` measurements, the measurement solver and the plausibility space;
- `f849c99` the worker bake: wasm API, protocol, pack loader, timed and checked against native;
- `4171576` the chest ring through the female bust apex;
- this worklog, ADR-0007 and the PLAN ticks.
