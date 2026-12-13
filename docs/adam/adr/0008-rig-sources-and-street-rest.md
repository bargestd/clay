# ADR-0008: The rig's sources, joints and street rest

Status: accepted (Phase 3, under the "make the best choices" approval). 20 Nov 2026. Reversible: the rig is data
(`rig.json`, `rig-joints.htgt`, `rig-weights.bin`, made by `tools/human/rig.py`), and the DNA does not change.

## Context

- PLAN.md Phase 3 asked for a joint regressor and first-pass skin weights from Blender's bone heat, run headless.
- MakeHuman's repository (CC0, already a Phase 1 source) ships a 163-bone default skeleton (`default.mhskel`) and
  hand-made weights for the hm08 mesh (`default_weights.mhw`).
- In that skeleton a joint is the mean of a list of vertices. 236 of the 326 joints sit on the helper cubes, which are
  stripped from the runtime body (vertices 13,380 and up). The source targets move the helpers too.
- The clips (ADR-0004) are authored on the street rig's rest: arms hanging, palms in, every rest turn the identity.
  MakeHuman's rest is an A-pose.

## Decision

- **Joints are exact, not regressed.** A joint is a mean of vertices, and a body is the base plus weighted target
  deltas, so a joint is J0 + Σ w·ΔJ, exactly.
  - `rig.py` rebuilds each pack target from source, helpers included, the way the importer does. It checks the body
    part against the pack (worst 0.016 mm).
  - It stores each target's joint deltas as one HTGT bundle over the 326 joints (720 KB, 58 KB gzipped,
    quantised to 16 µm).
  - The worker applies the bake's own floor and stature scale to them.
- **The vertex regressor is a tooling fallback only** (`.cache/human/joint-regressor.npz`: ridge on the 200 nearest
  vertices, weights summing to 1, the base exact). On 236 held-out targets it is good in the median (0 mm) and at
  p99 (3.95 mm), but its worst is 127.8 mm: a baby target moves the hip joint 611 mm. It is kept for sculpted or
  scanned shapes that have no helpers (Phase 4b, Phase 5). Every packed target uses the exact deltas.
- **The weights are MakeHuman's own, not bone heat.** They are hand-weighted for this topology. Every Adam body
  has the same topology, so one weight table serves every DNA.
  - 139 bones are weighted, with up to 9 influences a vertex (mean 3.0).
  - They are stored whole (`rig-weights.bin`, HWGT: u8 bone and u16 weight, heaviest first, each vertex summing to
    65,535; 174 KB, 100 KB gzipped).
  - The build never runs Blender. Bone heat stays the way to weight new bones (sockets, garments) if any are added.
- **The skeleton** is the 163 bones, sorted parents first (the file's order is not), with each bone's VRM 1.0 name
  (55 of them) and Mixamo name (52).
- **The fold** follows ADR-0004: full weights summed onto the 18 + 30 street bones, sorted heaviest first (ties to
  the lower index), cut to 4, renormalised.
  - Folding first matters. Cutting the full rig to 4 directly drops up to 30 % of a vertex's weight. Folded first, the
    worst drop is 0.9 %.
  - MakeHuman's skeleton has no glute helper, so ADR-0004's 0.7 hips + 0.3 thigh row has nothing to apply to.
- **The street rest.** Each body is turned into the street rig's rest by its own joints (`rig.rs street_rest`):
  - upper arms, forearms, thighs and shins take the shortest turn onto the rig's direction toward their child joint;
  - the feet stay level;
  - every other bone follows its parent's turn.

  The body is reposed by the folded weights and set back on the floor. Its 48 street joints ship with the bake.
- **Clips play on the body's own joints.** The sandbox, and later the editor, move each clip frame onto the body's
  joints with Clay's `ownMatrices`, the main character's method. Packing for the street (Phase 10) keeps ADR-0004's
  skeleton row in the clip texture.
- **The clips' head scale is taken out.** Clay's clips draw the head bone about 6 % larger, for the old people.
  Adam's head is sized by age (ADR-0007), so the sandbox divides that scale out of the head's matrix.

## Consequences

- A body's joints cost one sparse sum per bake. Joint and mesh can't drift apart for any packed target.
- New shapes without helpers fall back to the regressor and its error. When Phase 4b or 5 adds them, the joint error
  is measured per shape.
- The street weights are a fold of hand-made weights, so today's people and Adam deform alike on the street's
  program.
- The head scale is an open integration point. At Phase 12, Adam's skeleton rows carry head scale 1, or the
  scale moves into the old people's own rows. That is Kobina's call when Clay is touched.
- 166 KB gzipped joins the pack (21.6 MB gzipped in all, under the 25 MB bound).
