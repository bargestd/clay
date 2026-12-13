# ADR-0005: New modes in the People window, or a sibling window

Status: **accepted: sibling window** (Kobina, 20 Nov 2026: "approved, make the best choices").

## Context

- §13: default to new modes in the People window (`HumansLibrary.tsx`) **if its left list of people can become the
  list of characters**. Otherwise build a sibling window that shares the modes' components.
- What the People window is today (00-recon §4.1):
  - The left list is hard-coded inside `Window`. People are identified by **pack index**, with the main character as
    sentinel −2, and ← → steps by index.
  - `PeopleStage.show(index)` draws pack variants only, at a fixed level.
  - Modes are a literal `Mode` union plus ternaries in a 1,178-line component. Each mode's panel builder is defined
    inside `Window`. There is no mode registry.
  - **`HumansLibrary.tsx`, `peopleModes.tsx`, `src/editor/rig/*` and `Transport` are uncommitted work in progress.**
    Kobina is changing them now (782 → 1,178 lines).

| | New modes in the People window | Sibling window "Adam" |
|---|---|---|
| Clay files overridden | `HumansLibrary.tsx`, `peopleModes.tsx`, `peoplePreview.ts` (all three WIP) | `peoplePreview.ts` only (level and DNA preview), which both options need |
| `check-clay` drift | trips on every change Kobina makes to the People window | trips only when the imported pieces change |
| Rig / Pose / Animations | come for free | reused via the exported pieces (`Transport`, `BoneTree`, `SavedPoses`, `WeightScale`, `poseItems`, `rig/*`). About 400 lines of panel and pointer handling that live inside `Window` are rebuilt, or wait for Clay to export them |
| One place for people | yes | two windows until integration |
| Integration (Phase 12) | 3 large diffs to WIP files | new files plus 1 small refactor proposal |

## Decision (default)

**A sibling window, "Adam"**, in the People window's look (`fmod veh-win ppl-win clay`):
- the same top bar, mode bar, toolbox placement and keys;
- Clay's exported pieces imported;
- opened from the same places (the Assets "Full-body people" cards and the Layers rows) plus its own.

At Phase 12, propose one small refactor to Clay:
- a mode registry in `peopleModes.tsx`;
- `Window`'s mode builders exported.

The two windows can then merge into one People window, which is what §13's default intends, without overriding
WIP files for months.

## What Kobina decides

- **Sibling window** (the default above), or
- **New modes in the People window now**, accepting 3 overrides of WIP files that need rebasing whenever he changes
  them, or
- **Wait** until the People window's modes are committed and exported, then add the modes there.

## Amendment (20 Nov 2026, Kobina)

The sibling window takes **the frame of Clay's model editor** (`ModelEditor.tsx`, `model.css`: `fmod veh-win clay
mdl-win mdl-v2`), not the People window's: "the UI style of Clay's new 3D model creation/editing modal, since this one
has more tools and detail". The sibling decision itself stands.

- The window imports `model.css` and the model editor's frame pieces' classes (top bar, `dock-rail` tabs, columns,
  toolbox, status bar). Its own rail, columns and toolbox are written in Adam with those classes: the model
  editor doesn't export them.
- `check-clay`'s drift check now covers `model.css` and the model editor's markup as well as the shared pieces.
- At Phase 12 the refactor to propose is the model editor's frame exported (its `Rail`, `Column` and `History`), so
  both windows use one copy.

