# Adam: plan

**Status:** Phase 0 approved by Kobina on 20 Nov 2026 ("approved, make the best choices"). One checklist per phase,
each with its inputs, outputs and acceptance. **∥** marks phases that can run in separate sessions at the same time.
Every session keeps a worklog in `docs/worklog/` and commits only its own files. **Nothing writes to Clay before
Phase 12.**

## Decided at Phase 0 approval

| Question | Decision |
|---|---|
| Editor window (ADR-0005) | **Sibling window "Adam"** in the model editor's frame (`mdl-v2`; amended 20 Nov at Kobina's word). Its frame pieces proposed to Clay at Phase 12 |
| Asset sources | **MakeHuman system assets (CC0)**, **MakeHuman's repository data folders (CC0: base mesh, targets, rigs)** and **GNM Head v3 (Apache-2.0)** downloaded in Phase 1. **ICT-FaceKit Light (MIT, 417 MB)** waits for Phase 6 |
| Head topology | **hm08's own head** (ADR-0006, measured in Phase 1: the GNM hybrid body is 52.3k triangles, over 50k). GNM stays the identity prior, carried by a wrap |
| Python packages | none added to Clay. numpy, scipy and Pillow only; Blender for glTF |
| Sandbox saves | an overlay of `settings.humans` over Clay's live `world.json` (Phase 4) |
| Hair | measured against the live pack, whichever LOD Clay ships |
| Bench | Adam's work only. Clay is never built, run or benchmarked here |
| Face library | **plan only.** Every purchase, enquiry, booking and the lawyer review still needs Kobina's explicit go-ahead |

## Phase 1. Asset tooling (`tools/human/`) ∥ Phase 2

- **Inputs:** the downloaded sources in `.cache/sources/` (git-ignored).
- **Checklist:**
  - [x] Sources: downloaded into their own folders, with checksums and licences recorded in
    `tools/human/sources.json`.
  - [x] MakeHuman importer:
    - hm08 `base.obj` → the runtime body (helpers stripped, vertices 0–13,379), UVs, face groups;
    - helpers kept in a tooling-only file.
  - [x] `.target` reader → sparse targets (index, delta).
  - [x] **Sparse quantised format** (`HTGT`):
    - u16 index + i16×3 delta with a per-target scale;
    - region-grouped bundles;
    - error bound ≤ 0.05 mm.
  - [x] Macro set packed:
    - universal sex × age × muscle × weight;
    - height, proportions;
    - "race" frozen at ⅓ into the neutral, never exported as a target.
  - [x] Regional targets packed by region (arms, cheek, ears, hands, nose and the rest), from the data folders of
    MakeHuman's repository (CC0): the system pack turned out to hold no base mesh or targets.
  - [x] Licence manifest: `ATTRIBUTION.md` + `licences.py`, which fails when a packed file has no line.
  - [x] Head topology comparison, hm08 against GNM: vertex density in eyelids, lips and nostrils; triangles; a picture
    (`compare_heads.py`, ADR-0006).
- **Outputs:** `public/data/v1/npc/human/` (base, bundles, manifest), and `docs/adam/phase-1/` pictures and
  numbers.
- **Acceptance:**
  - every check script writes a picture and numbers;
  - the round-trip error is within the bound;
  - the library is ≤ 25 MB compressed;
  - the licence check passes;
  - Clay is untouched.

## Phase 2. Core maths (`wasm/accra-human`, `src/human/`) ∥ Phase 1

- **Inputs:** Phase 1's format (stub data until it lands).
- **Checklist:**
  - [x] the `HumanDNA` schema in Rust, generated TS types with a check that fails on drift, migrations, and a fuzz
    validator;
  - [x] the `HTGT` reader;
  - [x] multilinear macros with age anchors (0, 1, 2–3, 6, 11, 15, 25, 50, 90 years) and an adult calibration
    (asset evaluation §1);
  - [x] identity separate from age;
  - [x] the plausibility space (PCA, Mahalanobis);
  - [x] the measurement solver;
  - [x] the worker bake (positions, normals, tangents), deterministic;
  - [x] the "affected set" per control (ADR-0001).
- **Acceptance:**
  - `cargo test`: maths, quantisation, determinism hash, 10,000-DNA fuzz;
  - the bake is ≤ 50 ms p50 in the worker.
- **Done** (20 Nov 2026, `docs/worklog/phase-2-session.md`): `cargo test --locked` 35 passed; the worker bake p50
  1.9 ms over 10,000 DNAs, every hash identical to the native bake (`docs/adam/phase-2/bake-bench.json`).

## Phase 3. Skeleton and skinning

- **Inputs:** Phases 1 and 2.
- **Checklist:**
  - [x] the full rig with VRM, Mixamo and 18-bone maps (ADR-0004);
  - [x] the joint regressor: joints exact from MakeHuman's helpers instead, with the regressor kept as a tooling
    fallback (ADR-0008);
  - [x] skin weights: MakeHuman's own CC0 weights, whole, instead of Blender bone heat (ADR-0008);
  - [x] twist bones and correctives (ADR-0003 and its amendment).
- **Acceptance:** the 39 clips play on an Adam body on the 18 bones in the sandbox, shot from the front, side and
  back next to today's person.
- **Done** (20 Nov 2026, `docs/worklog/phase-3-session.md`):
  - the 39 clips on a man and a woman beside today's person, front, side and back (`docs/adam/phase-3/clips-*.jpg`,
    `apps/sandbox/rig.html`);
  - range of motion at ages 1, 8, 15, 30 and 80, three builds (`rom.png`, `rom-compare.png`);
  - `cargo test --locked` 48 passed.

## Phase 4. Editor MVP ∥ Phase 4b, from Phase 2's stubbed API

- **Checklist:**
  - [x] the sibling window (`ui-spec.md`);
  - [x] Presets, Body Parameters, Measurements;
  - [x] the viewport toolbar, framing and lighting (`HumanStage`);
  - [x] undo, pins, `paramField`;
  - [x] the morph-texture preview (ADR-0001, as amended: the live set is the path's slopes);
  - [x] Save to `settings.humans` through the overlay.
- **Acceptance:**
  - slider to pixel ≤ 1 frame;
  - a save lands in `data/edits`;
  - Clay is untouched;
  - editor shots.
- **Done** (20 Nov 2026, `docs/worklog/phase-4-session.md`, `npm run shots:editor`):
  - a drag of Weight drawn in the next frame at every move that changed it (53 of 53; event to draw p95 22 ms);
  - Ctrl+S wrote `data/edits/world.overlay.json` with `settings.humans` alone (2 characters, 2,009 B), and the
    served world edits carried them over Clay's own settings;
  - undo and redo through Clay's history; a pinned waist solved to 0.0 %;
  - Clay's state identical to the start, HEAD unchanged, no file newer than the start;
  - the shots in `docs/adam/phase-4/`.

## Phase 4b. Face reference library ∥ Phases 1–4 (only on Kobina's go-ahead per step)

- **Checklist:**
  - [ ] licence enquiries;
  - [ ] lawyer-reviewed release;
  - [ ] pilot of 20;
  - [ ] per-cell sourcing;
  - [ ] private store;
  - [ ] registration (≤ 1 mm);
  - [ ] turnarounds;
  - [ ] face space;
  - [ ] d_min;
  - [ ] presets of 3 or more identities;
  - [ ] refine;
  - [ ] perceptual panel.
- **Reporting:** coverage gaps go to Kobina as soon as they're known.
- **Until then:** GNM's identity space stands in.

## Phase 5. Face (GNM's identity space until Phase 4b)

- **Checklist:**
  - [x] the face's parts: eyes, teeth, tongue and four lash sets, fitted, skinned and in the bake;
  - [x] the face space: GNM's identity on hm08, the sculpt solve, asymmetry, the old names as aliases (ADR-0009);
  - [x] Head mode: Face blend, Transform, Sculpt, Teeth & Eyelashes; symmetry;
  - [x] the identity guard: d_min from every source, synthetic sources until Phase 4b;
  - [ ] migrate the 16 saved faces: **proposed, waiting for Kobina** (`phase-5/faces-migration/`).
- **Acceptance:** shots; identity-safety check.
- **Done** (20 Nov 2026, `docs/worklog/phase-5-session.md`):
  - `tools/human/head_shots.mjs`: the four tools driven with the mouse, 6 of 6 checks. The nose tip was asked 4 mm
    forward and moved 3.76 mm, 0.24 mm short at worst. A mouth corner moved its twin mirrored. Undo took a drag
    back. An eye scaled wrote both eyes. The nose dragged toward a slot took 75 % of its preset. The section view
    and the lash cards worked. The page showed no errors. Shots in `docs/adam/phase-5/`.
  - `examples/identity_check.rs`: 1,000 made faces, none nearer than 9.3 to a source. 96 faces placed on or near a
    source, each pushed out to 2.0 (d_min).
  - Clay's HEAD unchanged, `check-clay` ok, nothing of this session in Clay.

## Phases 6–11

| Phase | Builds | Depends on | Acceptance |
|---|---|---|---|
| 6. Expressions ✓ | ARKit 52 + visemes (ICT-FaceKit Light, Visemes 02), FACS correctives, transfer, wrinkle maps, idle life, street channels | 3 | golden shots; each street channel measured. **Done** (ADR-0010, `docs/worklog/phase-6-session.md`): the shots (`phase-6/shots-*.png`), the street channels inside the GPU timer's spread; the seal check's residuals open (blink + look out/down from the side) |
| 7. Materials (∥ 5–6) ✓ | melanin/hemoglobin skin, detail, marks, makeup, eyes, teeth | 2 | look-check; fetches in the cost note. **Done** (ADR-0011 with the cost note, `docs/worklog/phase-7-session.md`): nine look-check sheets (`phase-7/look-*.png`); Skin mode (K) and Eyes mode (Y); scars, vitiligo and milk teeth open |
| 8. Hair, body hair, contract ✓ | Clay's high-fidelity hair system and its presets on any head (Kobina, 20 Nov 2026), a baby's hair added, its strand lashes, brows and beards; body hair, `contract.ts`, sockets, shoes | 3 | hair fits any head in shots; hands over to the Wardrobe. **Done** (ADR-0012, `docs/worklog/phase-8-session.md`): eight look-check sheets (`phase-8/look-*.png`: his 16 slots and 14 more styles each on its own head, children, from behind, beards, brows and lashes, body hair, the base layer under 18, the LOD handshake); Hair mode (G) and Body hair mode (B); the contract (`contract.json`/`.bin`, self-checked) and the base layer for the Wardrobe; body hair's draw cost and the street's card path open for Phase 10 |
| 9. Rig and posing ✓ | IK, FK/IK, joint limits by age, retargeting, Pose and Animations extended | 3 | ROM shots at ages 1–80. **Done** (ADR-0013, `docs/worklog/phase-9-session.md`): `phase-9/rom.png` (ages 1, 4, 10, 18, 30, 50, 80, six poses each with every joint at its age's limits), `ik.png` (a held box, a step and a slope, the look, a reach the limits stop), `retarget.png` (the adult's walk on a child of 4: 200 mm of slide unscaled, 3.5 by the legs, none locked); Rig (R), Pose (J) and Anim (A) modes; the runtime API `HumanRig` (0.13–0.43 ms a frame, `rig-bench.json`); 8 influences at the editor level everywhere (measured) |
| 10. Levels and performance (partial) | level topologies, archetypes, identity row (ADR-0002), `Quality` fields, profiler lines | 3, 7 | **sandbox before/after at every preset, `npm run gate`**. **Built, the acceptance open** (ADR-0014, `docs/worklog/phase-10-session.md`): close, near, middle, far (23,675, 6,720, 1,560, 430 triangles; the bake with every level p50 2.72 ms; `phase-10/levels.png`, `level-look.png`); ten archetype variants and the identity row's basis, k = 4 by measurement (`identity-k.png`, `identity-faces.png`); `humanVariants`, `identityRowK`; the profiler's lines; Adam's crowd at every preset (`crowd.png`, `docs/perf/2026-11-20-crowd.json`: k = 4 at most +0.07 ms); the base layer in the minors' street meshes at no triangle more. Open: the before/after in Clay's street, which needs an override of Clay's people files (asked) |
| 11. Population | distributions, `dress()` tables, `HUMAN_GEN_VERSION`, contact sheets, minimum distance, close bakes | 10 | 1,000-DNA sheets; gate |

## Phase 12. Integration into Clay (only on Kobina's go-ahead)

- Move the folders into Clay.
- Apply each override as one reviewed diff.
- Merge `ATTRIBUTION.md`.
- `.human.json` files and export.
- Clay's own bench and gate, and the look-check in Clay's game.
