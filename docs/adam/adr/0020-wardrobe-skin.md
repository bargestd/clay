# ADR-0020: The Wardrobe's skin: weights from the body, the repose, the correctives, and penetration in a pose

Status: accepted (Wardrobe Phase D), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible: the transfer is one module
(`wardrobe/skin/`) behind `WardrobeGarment`, and nothing in HGLD v1 (ADR-0018) changes with any choice below.

## Context

- **§7.6** gives the transfer's three stages (a confident copy, inpainting, constraints), **§7.7** the corrective
  transfer, **§9** the categories' bone masks. **§14** gates penetration at 0.5 % at rest and 2 % over the range of
  motion, and weights at a sum of 1 ± 1e-5 with ≤ 4 influences. **I5:** 8 influences at the editor only if measured.
- **The body** (the Adam): MakeHuman's full rig of 163 bones at the editor and close levels (ADR-0003), cut to
  8 influences at the editor (ADR-0013); the street's 18 bones at 4 influences. Every full bone has a street bone
  among 48 (the 18, then 30 fingers that fold onto their hands).
- **The body's correctives** (pose.rs): 34 keys (shoulder forward and side at 90° and 150°, shoulder back, elbow at
  90° and 145°, wrist, hip forward at 90° and 130°, hip side, glute, knee at 90° and 140°, the neck four ways). Each is
  dual quaternions' shape less linear blending's at the key, carried back to the street rest. The shoulders' and
  hips' are kept at half strength, since dual quaternions balloon at a ball joint.
- **A garment is fitted in the bind pose** (arms out, Phase C) and worn in the street rest (arms down) and its poses.

## Decision

### The transfer (D1–D3)

- **Stage 1** copies the body's full-rig weights at each vertex's closest skin point, searched over its own region and
  the regions linked to it (the fit's rule, so a trouser leg never copies the other leg). It is confident within
  `dMax` (5 cm) when the normals agree within 35°, either way round (a sleeve's inner wall faces the arm).
- **Stage 2** solves each bone's Dirichlet problem over the garment's cotangent Laplacian, the confident vertices
  held, by conjugate gradient (one factorisation, a right-hand side a bone), then clamps to [0, 1]. A part no confident
  vertex touches keeps its own copy.
- **Stage 3** masks by §9's zones (a sleeve takes its own arm, and the chest and spine only within 6 cm of the shoulder
  tip; a trouser leg its own leg and the pelvis). A vertex the masks empty takes its neighbours' weights. Each rigid
  group takes one row of weights: a detail within 3 cm of its centroid (a button, a rivet, a buckle) the mean of its
  vertices', so it moves with the cloth around it; a larger group (a shoe, a hat) its dominant bone whole (amended 29
  Nov 2026, below). Then 2 Jacobi passes, masked again.
- **The levels:** the editor's heaviest 8 and close's heaviest 4 on the full rig, and the street's 18 at 4, folded the
  way the body's own street skin is (each full bone's weight summed onto its street bone, a finger's onto its hand).

### The repose: the body's own weights, unmasked

The garment is fitted in the bind pose and carried into the street rest by the body's map (`street_from_rest`). The
weights for that are **stage 1's copy before the masks**, rigid groups whole, folded to the 48 street bones at 4.
The street rest is the body's shape, not a pose of it, so the cloth should move exactly as the skin under it. Measured
on the vest, reposing by the masked street weights left 55 vertices inside their own region's skin; the unmasked copy
left 0.

### The correctives: §7.7 as written

Each body corrective reaches the garment through its binding's cage anchors (Δg = Σ w_k (α Δ(A) + β Δ(B) + γ Δ(C))),
stored sparsely (under 0.1 mm dropped), driven by the body's own key weights. Two other ways were built and measured
in the check (`set_correctives`), and both lose:

| Correctives (editor level, 720 poses) | Worst | Cells over 2 % |
| --- | --- | --- |
| §7.7, the cage anchors (chosen) | 3.77 % (shorts, heavy man, squat) | 17 |
| The body's shape at each vertex's closest skin point | 5.38 % (shorts, heavy man, squat) | 29 |
| The garment's own dual quaternions less linear blending | 7.39 % (vest, average man, arms up) | 41 |
| None | 15.66 % (shorts, teen girl, squat) | 118 |

The closest skin point follows the skin's fine detail; that helps a raised arm's vest a little and costs the squat more.
The garment's own shapes are worst: a vest has no arm weights, so a raised arm's shape never reaches its armhole.

### Penetration in a pose: told apart from the body touching itself

In a pose the body meets itself: a hanging arm against the side, a thigh folded onto the belly, a forearm on the upper
arm. Under linear blending the skins even pass into each other, and cloth between them is inside one or the other
whatever its weights. `skin::contact::classify` reads each vertex:

- **The sign** is that of the skin of its own region and the linked ones together. A region's skin alone is an open
  patch: behind its border, under a hanging arm, it reads inside.
- Inside its own region's skin: **penetration**.
- Inside a linked region's skin: **contact** where its own region's skin under it lies within 2ε of that region's skin
  (the two meet there); else **penetration**.
- **Buried:** when its stage-1 skin point, carried into the pose, is itself inside the body (1 mm out from it is
  inside), the cloth over it can't be outside: **contact**.
- Inside an unlinked region's skin: **contact** (Phase C's rule).

A test of the room along the skin's normal above the cloth was tried instead of the 2ε rule. It read 0.8 % at the
street rest where this reads 0.3 %, and it was dropped.

## Measured and dropped

- **A push-out in the street rest.** Phase C's push-out, run again on the body in the street rest, brought 2 cells
  under the gate, made the elbows worse (still within it), and cost 10.3 ms a garment (8 of it the push-out, and the
  body's surface rebuilt twice per garment). §13.1 allows 8 ms for the whole fit, so it is left out. A push to half of ε
  was no cheaper.
- **A push-out at each corrective key.** The cloth was cleared at each key's pose and the push carried back into the
  key's shape. It cost 35–70 ms a garment and didn't help. At the hip keys the cloth left inside is wedged between the
  lifted thigh and the belly, and Phase C's guard undoes a push that leaves it deeper in the other skin.
- **The corrective shapes at full strength** (the garment's own): worse at every hip and shoulder pose.

## Consequences

- **The gates.** The street rest passes on 10 bodies × 8 garments (worst 0.31 %, gate 0.5 %). At the editor level, 703
  of 720 poses pass the 2 % gate. **17 don't**, all at the deepest bends:

  | Pose | Garments over 2 % |
  | --- | --- |
  | The squat (hips 110°, knees 130°) | shorts on 6 bodies (2.54–3.77 %), trousers on 3 (2.45–2.69 %); never on the adult women |
  | Arms up 150° | the vest on 5 bodies (2.00–2.23 %) |
  | High knee 120° | shorts on 3 men (2.05–2.15 %) |

  The cloth there sits where the body folds onto itself under linear blending: the front of the hip crease, and the
  vest's armhole under a raised arm. The check fails those two gates, and that is reported, not hidden.
- **What would close it**, in order of likely cost:
  1. Stronger hip and shoulder correctives on the body itself (pose.rs's half strength), so the skin stops passing
     into itself at the crease.
  2. A pose-space clearance that moves cloth along the crease rather than out of one skin.
  3. An authored crease shape per bottom.
- **The other levels.** Close (4 influences, the correctives): 12 of 720 over, worst 3.23 %, all squats and the vest
  at arms up. The street (18 bones, no correctives, Clay's own skinning): 40 of 720 over, worst 5.53 % (the vest at
  arms up). The street has no correctives by design (ADR-0003), and its people are seen from afar.
- **Close against the editor:** the cut to 4 moves a garment up to 37.5 mm (a three-quarter top on the heavy man, arms
  up), as the body's own cut moves its skin about 30 mm there (ADR-0013). Close garments stay at 4, matching the body.
- **Time:** the transfer 9 ms median per garment, 17 ms the most (once per import, on the reference body), the repose 1.4 ms, a
  pose 0.04 ms median (§13.1: 8 ms), the body's `prepare_pose` 12–13 ms.

## Amendment, 29 Nov 2026: a button takes the cloth's blend

Each rigid group took its dominant bone whole. The Ghana police shirts' epaulette buttons, at the top of the shoulder,
took the upper arm, while the epaulettes they are sewn to took the cloth's blend of the chest, shoulder and arm. With
the arms lowered from the bind pose to the editor's standing pose, each button slid 2 cm along its epaulette (15 mm
from the model's place at the 90th percentile; 1 to 2 mm at rest). A rigid group no more than `RIGID_DETAIL` (3 cm)
from its centroid now takes the mean of its vertices' weights, the same row on each vertex. It moves as one linear
blend, as the cloth around it does, and the rigid restore (C5) keeps its shape. The epaulette buttons are now 1.8 mm
from the model's place (90 %: 2.8). Larger groups (a shoe worn as one shell, a hat's brim) keep the dominant bone: a
blend of the foot and the shin would bend a shoe off the foot. A pack made before keeps its weights until it is packed
again.
