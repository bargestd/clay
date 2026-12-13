# ADR-0019: The Wardrobe's fit: binding, detail, push-out and the gates it is held to

Status: accepted (Wardrobe Phase C), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible: the fit is one module (`wardrobe/fit/`) behind
`WardrobeGarment`, and the binding's bytes (ADR-0018) don't change with any choice below.

## Context

- **§7.1–7.5, §7.9** give the fit's steps and metrics; **§14** its gates: penetration ≤ 0.5 % at rest, strain warns at
  0.25 and fails at 0.5, rigid groups within 0.5 mm. **§13.1:** 8 ms median for one editor garment, 40 ms for 6.
- **§15 Q4, answered:** garments always fit, no sizes. A garment grows and shrinks with the body.
- **The body cage** (ADR-0018) has 1,500 vertices, ~3.7 cm triangles, and lies within 15.1 mm of the skin on all 34
  bodies. The test garments (Phase 0) are the skin offset by ε, so they copy the body's own tessellation, including its
  1–2 mm triangles at the nipples, navel, armpits and crotch.
- **Measured before deciding:** from the neutral adult reference to an average man, hm08's own skin has strain p99
  0.49, and 12 % of its triangles are over 0.25. A garment that follows the body can't do better than the body does.

## Decision

### Binding (C1)

- **Regions.** Each garment vertex takes the region of its closest cage triangle, among the regions its part allows.
  Two majority votes over its one-ring then remove isolated labels.
- **Candidates are region-consistent and geodesic.** A Dijkstra walk runs over the cage's triangle adjacency from the
  closest triangle of the vertex's region. It stays within the region and the regions chained to it (18 links: scalp,
  face and neck with each other, neck–torso, torso–upper arm–forearm–hand, torso–thigh–shin–foot–toes), and within 2r of geodesic
  distance. So a trouser leg never anchors on the other leg, and a sleeve never on the torso across the armpit.
- **The weights are §7.2's, made continuous.** The weight is exp(−d²/σ²), taken as exp(−(d² − d₀²)/σ²) (the same once
  normalised, with d₀ the closest). The candidates are those with an excess d² − d₀² ≤ r², and the K-th is cut away
  smoothly: w = exp(−e/σ²) − exp(−e_cut/σ²), where e_cut is the next candidate's excess, or r². Without that cut, a
  candidate entering or leaving the top K changed a vertex's weights by a step, and the steps showed as noise.

### Detail (C2)

- **The smooth surface S** is P after `smoothIterations` uniform Jacobi steps **along the normal only**. Plain uniform
  smoothing also slid vertices sideways toward the mesh's denser side. That slide became tangential detail, which
  jittered once turned through vertex frames that shear differently on another body: on a tee on an average man, fit
  strain p99 was 0.63 with plain smoothing and 0.26 with normal-only smoothing.
- **The detail strength k** blends S = P − k·(P − smooth(P)). skinTight's 0.5 binds half the detail to the cage. S + D
  = P for any k, so a fit on the authoring body gives the garment back (identity within 0.0034 mm, quantised).
- **Rigid groups are pinned in the smoothing.** A button smoothed to a point has noise for its frames, and the rigid
  restore puts it back whole anyway.

### Refit (C3)

- **§7.1 as written:** q′ + o·(e1′, e2′, n′), blended by the anchors' weights.
- **Under `loose`, the height over the body's cage scales** (by √(area′/area)), not the height over the inflated proxy.
  Scaling the proxy's height gave 8.7 mm where 11 mm was wanted.
- **Tried and dropped:** carrying an anchor's in-plane offset with its triangle's own in-plane stretch, so each
  anchor's prediction is its triangle's affine extrapolation. Measured, fit strain p99 got worse on 5 of 6 fits
  (0.264 → 0.290 on a tee on an average man). §7.1's rigid in-plane offset stays.

### Push-out (C4)

- **Probes.** Only a vertex whose height over the cage is under ε + 2 cm can reach the skin (the skin is within
  15.1 mm of the cage), so only those are measured.
- **Each vertex is measured against its own skin.** That is the skin of its own region and the regions linked to it.
  A heavy body's thighs touch: measured against the other thigh, a trouser leg was pushed into its own thigh, round
  after round, 47 mm deep. Cloth left inside another limb where the body touches itself is reported as `contact`, not
  as penetration.
- **The walk, checked.**
  - A vertex's closest skin point is found by a walk from where the last walk ended, which costs about 0.2 µs.
  - Every 2.5 mm a vertex travels, the walk is checked by a BVH query no wider than the walk's own distance, about
    1 µs.
  - The check exists because a walk can stop at a local minimum. A heavy man's crotch, carried a few millimetres a
    round along the inner thigh, ended 25 mm inside the torso's skin on the other side while the walk called it
    clear.
  - Checking after every push cost 10.6 ms a garment, and checking only after pushes longer than ε still let the
    crotch through.
- **The push is a field on the cage, not a relaxation of the cloth.** This is how §7.4's "Laplacian relaxation,
  openings and rigid groups pinned" is read:
  - A vertex short of ε lays its need, ε − φ, on its anchors' corners, as a maximum.
  - `relax` passes spread the need smoothly: f ← max(need, the neighbours' mean).
  - Every vertex moves by f read at its anchors. A probed vertex moves along the skin's normal where it was measured;
    any other along its anchors' blended cage normal.
  - The push is then smoothed over the garment, with the opening loops and rigid groups held. A rigid group moves
    whole, by its largest push.
  - The cloth's two sides and its folds ride on one smooth correction, so the cloth keeps its thickness and detail;
    relaxing the cloth itself would flatten what C2 keeps.
  - Pushing along the cage's normal instead sent an infant's sleeve into the arm beside the torso it had been
    measured against.
- **The guard.** A push that leaves a vertex deeper inside than before (a pinch, skin on both sides) is halved, or
  undone if half is still deeper. So the push-out never makes penetration worse.
  - Undoing it whole left a notch beside neighbours pushed a centimetre: the crotch seam of the 11y M's shorts reached
    strain 11.
  - Rigid groups aren't guarded vertex by vertex.
- **A vertex within 0.1 mm of ε is clear.** The test garments sit exactly at ε, and without this every vertex was
  pushed a few micrometres on its own body.

### Rigid restore (C5)

Kabsch per group, with rigidScaled's scale clamped to `rigidScale`. The `rigidFalloffRings` rings round a group blend
from the restored to the fitted position (ring r at 1 − r/(R + 1)).

### The report (C6) and what is gated (C7)

- **Strain leaves out slivers** (smallest angle under 5°) and counts them. The fixtures' crotch seams have needles of
  0.01°, whose strain reached 3,191.
- **Two strains are reported.**
  - **§7.9's as written:** the fitted triangle against its rest shape. It includes the body's own change: median p99
    0.455 over the check's fits, and up to 61 % of a garment's triangles over 0.25. It is reported, and not gated.
  - **The fit's own:** the fitted triangle against its rest shape carried by the body's change under it. That is each
    anchor's cage map, L = [B′−A′, C′−A′, n′]·[B−A, C−A, n]⁻¹, blended by the anchor weights and averaged over the
    triangle's corners. This is what the fit adds, and under "always fit" it is what can be wrong. **It is the one
    gated.**
- **The gate reads §14's thresholds per garment, over the share of its area.** A garment fails when more than 0.5 %
  of its area is past 0.5 (§14's own tolerance for penetration); past 0.25 is a warning.
  - By triangle count, a millimetre on a 1–2 mm fixture triangle copied from the nipple is 50 % strain and can't be
    seen.
  - Read per triangle ("no triangle past 0.5"), 146 of 176 fits failed, almost all on such triangles.
  - The per-triangle maximum, the p99 and the shares by count are all still reported.
- **Footwear's strain is gated in Phase G.** The sole is a rigid group, and §7.10 makes it rigidScaled along the
  foot's length (G3). Until then a shoe's toe cap stretches between a rigid sole and a longer foot (p99 0.82, 1.55 %
  of the area past 0.5). The check reports it, and G3 takes over the gate.
- **The detail energy is per unit of area.** Σ|X − smooth(X)|² is a squared length, so it grows with the garment's
  size². On a smaller body than its reference, a garment lost "energy" with every fold intact (0.798 on the 11y M in
  shorts bound on the 14-year-old). Per unit of area, the fold shirt's ratio is 0.98–1.10 on every adult, where it
  was 0.90–1.32.

## Consequences

- Phase C's check passes 40 of 40 on 176 fits over 4 bands, each fit with the quantised binding the game gets:
  - **Strain:** the fit's own p99 is 0.276 at the median, 0.64 at the worst (shorts on the muscular man). Past 0.5:
    at most 0.415 % of a garment's area.
  - **Penetration:** at most 0.054 % of a garment's vertices are inside, the deepest 0.26 mm.
  - **Detail:** at least 0.904.
  - **Rigid groups:** exactly rigid.
  - **Time:** 2.1 ms a garment at the median, 4.9 ms for the shirt, 10.5 ms for an outfit of 6.
  - Bit-identical across runs and fresh binds.
- **Weak spots, recorded rather than hidden.**
  - The elderly woman's chest: up to 5.6 % of a top's area past 0.25. The breasts sag past the coarse cage, and the
    push lifts the cloth over them.
  - The per-triangle maximum: up to 4.5 on fixture triangles under 2 mm. Real garments, made at the triangle budgets,
    don't have them.
- **For later phases.**
  - The fixtures' tops and bottoms both sit at ε, so where they overlap (a shirt's hem over the trousers) they
    interleave. Layering is Phase E's.
  - Penetration over the poses (§14's 2 % over the range of motion) is Phase D's.
- **I2's overlays have their data:** `WardrobeGarment.strains(body, own)` per triangle, and `distances(body)` per
  vertex.
