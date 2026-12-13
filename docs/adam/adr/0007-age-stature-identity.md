# ADR-0007: Age, stature and identity

Status: accepted (Phase 2, under the "make the best choices" approval). 20 Nov 2026. Reopen when the body space
(Phase 4b) or a real growth table arrives; the DNA does not change either way.

## Context

- MakeHuman's age macro has four shapes (baby, child, young, old) and no sizes of its own: a 1-year-old and an
  11-year-old differ in proportion, not in a stature anyone checked. PLAN.md asks for anchors at 0, 1, 2–3, 6, 11, 15,
  25, 50 and 90 years, an adult calibration, and identity kept apart from age.
- The DNA holds age, sex, height (0–1), weight, muscle, body fat and named controls; the editor promises "the same
  person at 8 and at 80".

## Decision

- **Age path.** u from −0.5 to 3: 0 baby, 1 child, 2 young, 3 old; the four shapes' weights are piecewise linear in u,
  taken per sex. Below 0 the baby shape extrapolates, for newborns.
- **Child anchors by proportion.** For 0 to 15 years, u is solved so the macro body's heads-tall ratio matches the
  canon for that age (4 heads at birth to 7.3 at 15), on MakeHuman's own scale (its adult ratio over 7.5). Adult
  anchors are fixed: 25 → 2, 50 → 2.25, 90 → 3 (`tools/human/calibrate_age.py`, `calibration.json`, `ages.png`).
- **Stature by scale.** The macro body's crown-to-sole stature S0 is linear in the weights; a uniform scale about the
  floor takes it to the median stature for that age and sex (approximate CDC/NHANES values). Height is a z-score:
  stature × (1 + 0.043 z), z = (height − 0.5) × 6, carried by MakeHuman's height targets, solved linearly.
- **Identity across age.** The DNA stores identity once, age-free. Body controls are scaled by S0 / the base's
  stature and face controls by head height / the base's, so a control moves the same share of the body at every age.
- **Controls after the stature.** Body and face controls act after the macros and the height, as in MakeHuman:
  longer legs make a taller body. The worker's report gives both the stature the bake has and the one asked for, and
  the measurement solve pins the real height.

## Consequences

- Every anchor lands within 0.34 % of its median stature; the 11-year-old solves to u 0.93 (female), next to
  MakeHuman's own child shape at u 1. Identity correlates 1.0000 across age after head-size normalisation.
- The medians are placeholders until a cited growth table is chosen; they sit in one file and change nothing else.
- MakeHuman's "average" build is slim against population medians: at 30 the bake measures a female chest of 84 cm
  and a male of 93 (the waist, hips and lengths look ordinary). Girths are the body space's job (Phase 4b), not age's.
- An age slider's affected set (ADR-0001) is a slope, not exact: the editor re-bakes on release.
