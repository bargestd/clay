# ADR-0002: The identity row's k

Status: accepted (k settled by measurement in Phase 10). 20 Nov 2026.

## Context

- §11.2: street people are variant meshes, varied per person in the shader. Adam adds an **identity row**: a
  person's first k body and face PCA coefficients, applied at the near and middle levels through k delta textures per
  variant. The far level ignores it.
- What a vertex reads today (00-recon §2.2):
  - near: 6 record texels + 4 bones × 3 texels × 2 frames ≈ **30 fetches**;
  - middle: 6 + 2 × 3 × 2 ≈ **18**;
  - far: 6 + 3 = **9**.
- People are instanced from the snapshot by `gl_InstanceID`, so a per-person row is fetched **per vertex**, not per
  instance.
- The row's cost per vertex is ⌈k/4⌉ coefficient texels plus k basis texels (one RGBA16F delta per basis vector):

| k | Fetches added (near) | Share of near today | Basis memory (8 variants, near + middle ≈ 8.6k vertices) |
|---|---|---|---|
| 4 | 1 + 4 = 5 | +17% | 2.2 MB |
| 8 | 2 + 8 = 10 | +33% | 4.4 MB |
| 12 | 3 + 12 = 15 | +50% | 6.6 MB |

- What k buys depends on distance:
  - **near** (13–20 m out to 46–70 m), the face reads;
  - **middle** (out to 46–70 m), only the silhouette reads: height is already `scale`, girth is already `build`.

## Decision

- **Start at k = 4: 2 body + 2 face coefficients**, one RGBA32F texel per person.
- The row lives in a per-person float texture written **only when a person is dressed** (the face rows' rule), not in
  the 6-texel record. That way `layout.ts` doesn't change.
- **Near** applies all 4. **Middle** applies the 2 body coefficients only (2 + 1 fetches).
- The body components are chosen after `scale` and `build` are taken out of the body space, so the row adds what they
  can't (shoulder/hip ratio, belly, limb proportions).
- Phase 10 benchmarks k ∈ {0, 4, 8} at every preset at the densest pose (sandbox, before/after, `npm run gate`).
  Ship the largest k that stays inside the gate's regression rule (p50 +3% and +0.2 ms) **and** that shots show is
  needed: contact sheets of a crowd at near distance, looking for repeated faces.

## Consequences

- A person's identity on the street is the variant (archetype) + the row + `scale` / `build` + the face row + hair.
  Unique faces are only at close range (unique bakes, `lifeClose`).
- The row's PCA basis is per variant, so the archetype clustering (Phase 10) and the face space (Phase 4b) must
  share one parameterisation.
- With 4 face components, faces vary near the archetype's own face. The face rows (N library faces, §11.2) carry the
  rest.

## Measured (Phase 10, ADR-0014)

- The basis: per variant, the members' residuals after the variant, `scale` and `build`, body and face apart (the
  head bone's weight), made jointly orthonormal in the order `body1, body2, face1, face2, body3, body4, face3, face4`
  (`tools/human/archetypes.py`), so k = 4 is the 2 + 2 above and the middle level's 2 are the body's.
- What k buys, held-out members, near level, p95: body 13.56 → 7.78 → 5.31 mm and head 10.46 → 4.23 → 3.20 mm at
  k = 0, 4, 8 (`phase-10/identity-k.json`). At 13 m (high's near edge, 62°, 1080 lines) k = 4 leaves 0.54 px on the
  body and 0.29 px on the head; k = 8 would take off 0.17 and 0.07 px more.
- What it costs (`tools/human/crowd_bench.mjs`, `docs/perf/2026-11-20-crowd.json`): at every preset, at Clay's people
  caps and the densest pose, k = 4 adds −0.38 to +0.07 ms of the people's GPU time a frame over three runs (the
  bench's own spread is 0.02–0.44 ms); k = 8 up to +0.16 ms. The basis at k = 4 is 1.27 MB for high's and ultra's 8
  variants (2.39 MB at k = 8), 0.17 MB at medium (no near level: the middle's 2).
- Shipped: `identityRowK` 0, 4, 4, 4 (low to ultra). Low has no near level and is where a fetch costs most; its middle
  people (within 12 m) keep the variant, `scale` and `build`.
- The contact sheet of a crowd at near distance, looking for repeated faces, waits for the before/after in Clay's
  street (ADR-0014, open): the crowd bench draws bodies without textures, where faces do not read.
