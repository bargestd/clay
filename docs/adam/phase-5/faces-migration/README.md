# Clay's 16 faces on Adam: a proposal

**Status: a proposal for Kobina. Nothing is kept, migrated or retired without his word** (PROMPT.md §18; ADR-0009).
Made by `node tools/human/faces_migration.mjs` (20 Nov 2026). It reads Clay's `src/npc/faces.ts` as text and changes
nothing in Clay.

- [sheet.png](sheet.png): the 16 pictured, four by four.
- [proposal.json](proposal.json): each face's Clay numbers, the Adam DNA proposed for it, what maps and what waits.

## What there is

Clay's world edits hold no faces of their own (`settings.faces` is empty in `data/`), so the 16 are `FACE_DEFAULTS`.
Slots 0–7 are men's and 8–15 women's. Every one has its head **as made**: the shape, nose, chin and mouth settings are
all at their defaults. So within each sex the 16 differ only in:
- the eyes: width, height, lift and tone;
- the brows: thickness, lift and arch;
- the lips: width, fullness and tint;
- a man's beard, a woman's eyeliner and lashes.

## How each maps

| Clay | Adam | When |
|---|---|---|
| `eyeW`, `eyeH` | Each eye's corners and lids moved about its centre (Sculpt offsets, 8 landmarks) | Now |
| `eyeLift` (mm) | The eye's four landmarks raised | Now |
| `browLift`, `browArch` (mm) | The brow's three landmarks raised; the middle one more for the arch | Now |
| `lipW`, `lipH` | The mouth's corners out; each lip away from the stomion | Now |
| `eyeTone` | `eyes.irisColor`, dark brown to hazel (drawn from Phase 6) | Now |
| `lashes` (a woman's) | `eyelashes.cards`: the fullest card set (04), else 01 | Now |
| `browThick` | The brows in Clay's hair system | Phase 8 |
| `beard` (Full, Goatee, Short) | Clay's hair system's beards and its presets | Phase 8 |
| `lipTint` | Skin and makeup: the lips | Phase 7 |
| `liner` | Makeup: eyeliner | Phase 7 |

Each face starts from the mean face of its sex (no preset), with the default body.
- **How close.** The sculpt lands within 0.38–1.06 mm of the asked landmarks (the identity prior holds the rest of
  the face).
- **Identity.** No face came near a source identity; the guard did not push any.
- **Faces 00 and 08** are Clay's unedited heads. Each maps to the plain mean face of its sex.

## What it shows

Taken faithfully, the eight faces of a sex look nearly alike on Adam. Their differences are a few millimetres
of eye, brow and lip. Most of Clay's own variety between them is in what waits: the beards, the brows' thickness, the
lip tint and the liner.

## For Kobina to choose

1. **As proposed:** the 16 as the sheet shows them, the waiting fields added in Phases 7 and 8. Faithful, but within
   a sex they are near twins.
2. **Recommended:** the same offsets, each laid on a face of its own. Until the face library (Phase 4b) that is one of
   the 16 placeholder presets; afterwards, a library identity. The proposal's offsets carry over unchanged: they are
   relative to whatever face is under them.
3. **Retire them:** Clay's people take Adam faces from the face library when it comes. The 16 numbers stay in
   Clay's history.

Whichever is picked, Clay's game keeps its own 16 until Phase 12 (the integration). Nothing in Clay changes before then.
