# Phase 5 session (20 Nov 2026)

Adam, Phase 5 of `docs/adam/PLAN.md` (the face). It followed Phase 4 under the standing instruction to
chain phases.
- Clay was read only and never built, run or benchmarked.
- No dependency was added.
- Phase 4b (the face library) was not touched: GNM's identity space stands in for it, as the PLAN says.
- The migration of Clay's 16 faces is a proposal only, waiting for Kobina.
- Proof at the end.

## Built

- **The face's data** (`tools/human/face.py`, ADR-0009):
  - landmarks on both heads, GNM's identity carried onto hm08 (113 controls), 58 asymmetry controls;
  - the old face names kept as aliases;
  - the parts fitted as MakeHuman fits its proxies, through 581 helper slots that follow every pack target: the
    eyes, base teeth, tongue and four lash sets (CC0);
  - each body vertex's face region, for Face blend.
- **The core** (`wasm/accra-human`):
  - the parts in the bake (groups after the body's) and in the rig (their references' weights);
  - the sculpt solve into the identity space, Δc = Jᵀ(JJᵀ + Σ)⁻¹d (0.5 mm on the landmarks set, 2 mm on the others);
  - the presets' asymmetry scaled by `face.asymmetry`;
  - the identity guard: d_min from 32 synthetic sources until the library;
  - `landmark_positions` (as baked, and without the sculpt), and `faceScale` in the report.
- **The worker and the stage:**
  - the topology carries the groups, the parts and the regions; a rest bake carries the landmarks;
  - the stage draws each part with its own material: the eyes and teeth physical and textured, the tongue textured,
    the lashes alpha-tested;
  - one lash set shows; the teeth hide under half a year;
  - a section view clips the skin and the parts at x = 0;
  - a tool hook: a Head tool takes the press before the camera does.
- **Head mode** (`head.ts`, `HeadPanel.tsx`; `ui-spec.md` §1):
  - **Face blend:** three slots over the picture; a region highlighted under the pointer; a drag toward a slot blends
    the region toward that preset.
  - **Transform:** 13 features moved, scaled (⇧) or turned (Alt).
  - **Sculpt:** the 45 landmarks as dots, dragged in the view's plane.
  - **Teeth & Eyelashes:** the section view, the lash cards, the teeth's shade.
  - **Symmetry (X), Asymmetry, and the Identity group** in the panel.
  - A drag shows its DNA as it goes (a bake, the latest wins) and keeps it on release: one undo step.
- **Presets as kinds** in Clay's `CompactTabbedView`: People now; Hair and Clothing to come (Phase 8).
- **Kobina's icons:** the reset glyph on every parameter row (`chm.reset`), and the hair glyph on the Hair tab and
  tool (`chm.hair`).
- **The checks:**
  - `tools/human/head_shots.mjs`: the tools driven with the mouse; checks and shots;
  - `examples/identity_check.rs`: identity safety;
  - `tools/human/faces_migration.mjs` (with `faces_sheet.py`): the 16 faces' proposal.

## Numbers

- **The pack:** 1,269 targets and 394 controls (280 face: 109 shape, 58 asymmetry, 113 identity).
- **The parts:** 6,158 vertices and 10,100 triangles (the eyes' cornea shell left out).
- **The bake:** 3–5 ms in the worker with the parts.
- **The sculpt** (the core's test): the nose tip asked 4 mm forward and the chin 3 mm down and 1 mm forward; at the
  face's scale (×0.928) they moved within 0.44 mm of that.
- **In the window, with the mouse** (`head_shots.mjs`, 6 of 6 checks):
  - the nose tip asked 4 mm forward moved 3.76 mm, 0.016 mm sideways, 0.24 mm short at worst;
  - a mouth corner's twin moved mirrored (x −2.81 mm to its +2.81 mm);
  - undo took the drag back;
  - an eye scaled up wrote all eight eye landmarks, the corners apart;
  - the nose dragged 45 % of the way to slot 1 took 75 % of its preset;
  - the section view and the lash cards (03, then none) worked;
  - no errors on the page.
- **Identity safety** (`identity_check.rs`):
  - 1,000 made faces (preset and region blends, sculpts of up to 8 landmarks at ±6 mm, any age and sex): the nearest
    source was 9.3 at the least (median 11.1), so none was pushed;
  - 96 faces placed on each source, and 0.5 and 1.5 off it: every one was pushed out to 2.0, d_min.
  - With synthetic N(0, 1) sources in 113 dimensions, every plausible face is about √113 ≈ 10.6 from them. So this
    checks the path end to end; it is the library's real sources (Phase 4b) that the guard will bite on.
- **The 16 faces' proposal:** every face baked; the sculpt landed within 0.38–1.06 mm; none was pushed.

## Decisions

- **The lashes are a stand-in.** Kobina, mid-phase: Clay's new high-fidelity hair system has presets and
  high-quality eyelashes, and hair (Phase 8) is to use it, with a baby's hair added.
  - The four MakeHuman lash cards stand in until then, picked by `eyelashes.cards`.
  - `eyelashes.slot` keeps its meaning (the hair library's key).
  - Phase 8 draws the lashes, brows and beards with the hair system (its `LashParams`: length, lower, curl, density).
- **The cornea shell is left out.** MakeHuman draws it see-through (alpha 0 in its texture). Kept as a jpg it was a
  black lid over each eye, so `face.py` drops its 980 triangles. Phase 6 brings a refracting cornea.
- **A sculpt offset is measured from the unsculpted face:** offset = (where the dot is dropped − where it would be
  with no sculpt) / the face's scale. A dot that the identity prior held short is picked up where it shows.
- **A drag works from where the landmarks were at the press,** not from each bake during it.
- **Symmetry is a rule on the result:** a pair is averaged mirrored, and a midline landmark keeps its x. The same rule
  serves Sculpt and Transform, and a feature with a mirror (an eye) and one without (the mouth).
- **Head's Blend is "Face blend"** in the toolbox: Body has a Blend too (off until the body presets).
- **Each Head drag is one undo step,** named for what it did ("Sculpt nose-tip", "Scale eye-l", "Blend the nose").
- **The region labels were smoothed** (4 passes of a majority filter). It changed little: the nose region reaches
  onto the cheeks because the nose's own controls move them, not by noise.

## Open

- **The 16 faces:** the proposal waits for Kobina (`docs/adam/phase-5/faces-migration/README.md`, three choices;
  recommended: the same offsets on distinct identities).
- **The iris colour** is in the DNA (`eyes.irisColor`); drawing it waits for Phase 6. MakeHuman's brown eye texture
  reads reddish meanwhile.
- **Teeth alignment** waits for a second teeth set. Mixed dentition waits for Phase 7.
- **The regions** follow which controls move what. A finer split (the nose's sides from the cheeks) would need
  controls of their own.
- **Face blend's slot positions** are fixed over the picture (top left, top right, bottom). They could follow the
  head's silhouette.

## Mistakes and fixes on the way

- **The eyes rendered black:** the cornea shell's alpha was lost to the jpg. It is now left out.
- **The parts all drew in skin, all four lash sets at once,** in the editor and the sandbox. Each group now has its
  own material and only one lash set shows.
- **The section view cut only the skin:** an eyeball and lashes stood out past the cut. Now the parts are cut too.
- **The top bar overflowed** with the tool's hint. The hint is in the status bar only.
- **A background preview tab stops drawing.** The user was working in the preview's own tab, so the checks moved to a
  headless page (`head_shots.mjs`) instead of taking that tab over.

## Clay untouched

Nothing of this session was written to Clay. Clay changed under its owner while the session ran; that is recorded
here, not undone.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged; the uncommitted diff's hash unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by untracked files,
  Clay's own work:
  - the four CompactTabbedView files recorded at Phase 4;
  - `docs/worklog/compact-tabs-session.md`, Clay's worklog for them, written at 04:57:01 and headed with Kobina's
    request.
- **Files in Clay newer than the Phase 4 proof (04:49:24):** only `CompactTabbedView.tsx` (04:54),
  `compactTabbedView.css` (04:55) and that worklog (04:57), with their folders.
- **`npm run check-clay`:** ok (typecheck clean against Clay as it is now; no overrides).
