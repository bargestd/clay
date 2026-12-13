# Wardrobe Phase D session (21 Nov 2026)

Phase D, skin weights and correctives (D1–D5), is in `wasm/accra-human/src/wardrobe/skin/`, and ADR-0020 records its
decisions. No dependency was added, and Clay was not touched. The phases run on without a stop (Kobina at 0.8).

## Built

| File | Task | What it does |
| --- | --- | --- |
| `skin/mod.rs` | D1–D3 | the body's weights (rig.json, HWGT v1), stage 1's copy over the linked regions with the double-sided normal test, stage 2's Dirichlet inpainting per bone (cotangent Laplacian, CG), stage 3's masks by §9's zones, the refill, the rigid groups, the smoothing; the cuts to 8 and 4 and the fold to the street's bones; linear blending |
| `skin/correctives.rs` | D4 | §7.7 through the binding's cage anchors, sparse; the comparison through each vertex's closest skin point; a pose's correctives applied by the body's key weights |
| `skin/contact.rs` | D5 | penetration in a pose told apart from the body touching itself |
| `skin/tests.rs` | D5 | 10 tests: the rig's weights read, the copy is the body under it, a far part inpainted, no cross-leg weights, the vest's armhole, the sleeve's shoulder rule, rigid groups and determinism, the street fold, correctives, blending |
| `wardrobe/mod.rs` | | `WardrobeGarment`: `transfer_skin`, the levels' weights, `repose`, `set_correctives`, `pose`, `penetration_at`, `distances_at`; `WardrobeRig`; a street pose from turns; the body posed, morphed and in the street rest |
| `pose.rs` | | each key's skin matrices kept by `make_shapes`; `shapes_of`, the body's corrective rule on another mesh (the comparison) |
| `api.rs` | | `morphed()`, the bake the garments are fitted to |
| `tools/human/wardrobe/checks/d.mjs` | D5 | the weights' checks on 32 garments, 10 bodies × 8 garments × 9 poses × 6 levels, the hems on a sprint, the pictures |

## The check (`docs/adam/wardrobe/phase-d/`): 13 of 15

| | Result |
| --- | --- |
| Weight sums | worst 1.8e-7 off 1 at every level |
| Influences | 8 at the editor, 4 at close and on the street, heaviest first |
| The street's bones | every one among the 18 and allowed by the category |
| Cross-leg weights | none, on 12 bottoms and shoes |
| The vest's armhole | no arm weight on 4 vests |
| Sleeves | on their own arm; chest and spine only within 6 cm of the shoulder tip |
| Rigid groups | 38, each on one bone, whole, at every level |
| Deterministic | the same bytes from a garment bound afresh |
| Stage 2 | converged on every garment, at most 74 CG iterations |
| Stage 1 | copied 76.28–99.83 % of a garment's vertices |
| The street rest (80) | worst 0.31 % inside (gate 0.5 %) |
| **The range of motion, editor level** | **703 of 720 within 2 %. Over: the squat (9), the vest at arms up (5), shorts at high knee (3), at most 3.77 %** |
| The hems on a sprint | at most 0.7 mm further off their line than at rest (gate 3 mm) |
| Time | a pose 0.04 ms median; the repose 1.4 ms; the transfer 9.4 ms median; `prepare_pose` 13 ms a body |

The pictures:

- `rom-1.png` and `rom-2.png`: tee + trousers and shirt + shorts on 6 bodies, the street rest and the 9 poses. Red is
  inside the skin, amber is where the body touches itself.
- `hem-sprint.png`: the four tops' hems on a sprint, from four sides.
- `weights.png`: each garment's dominant street bone.

## What the check caught, in order

1. **The repose left the vest inside the body.** It used the masked street weights, so 55 vertices ended up inside
   their own region's skin in the street rest. The body's own weights under each vertex, unmasked, left 0. The street
   rest is the body's shape, not a pose of it.
2. **False insides under a hanging arm.** The sign against a region's own skin alone read inside behind the patch's
   border. The sign is now taken against the own region and its links together.
3. **Cloth where the body touches itself.**
   - A squat folds the belly onto the thigh, and under linear blending the skins pass into each other.
   - The cloth between them counted as penetration. It now counts as contact where the two regions' skins meet under
     the vertex (within 2ε), or where its own skin point is buried in the body.
   - A test of the room along the skin's normal was tried instead. It read 0.8 % at the street rest and was dropped.
4. **The correctives, compared:**
   - §7.7's cage anchors: 17 of 720 over the gate.
   - Each vertex's closest skin point: 29.
   - The garment's own dual quaternions less linear blending: 41. A vest has no arm weights, so a raised arm's shape
     never reaches its armhole.
   - None: 118.

   §7.7 as written is the default.
5. **Two push-outs, measured and dropped.**
   - Phase C's push-out in the street rest brought 2 cells under the gate and cost 10.3 ms a garment, more than
     §13.1's 8 ms for the whole fit.
   - A push-out at each corrective key cost 35–70 ms and didn't help: the cloth left inside is wedged between the
     lifted thigh and the belly, and Phase C's guard undoes a push that leaves it deeper in the other skin.
6. **The masks are not the cause.** The raw copy at 8 influences fails the squat about as badly. The vest's masks
   cost about 1 % at arms up.

## Open

- **§14's 2 % over the range of motion, at the deepest bends.** 17 of 720 cells fail at the editor level:
  - the squat: shorts and trousers on the men, teens and minors, up to 3.77 %;
  - arms up 150°: the vest, 2.00–2.23 %;
  - high knee: shorts on 3 men, 2.05–2.15 %.

  The likely fix is on the body: its hip and shoulder correctives at full strength, or better, so its skin stops
  passing into itself at the crease (ADR-0020). That is the Adam's pose.rs, outside the Wardrobe's phases.
- **The street level** has no correctives (ADR-0003). It fails 40 of 720 cells, worst the vest at arms up (5.53 %).
- **The tops' layer.** The manifests say `mid` where the registry says inner (Phase E).
