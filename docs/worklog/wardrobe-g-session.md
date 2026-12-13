# Wardrobe Phase G session (21 Nov 2026)

Phase G, the category solvers (G1–G5), is in `wasm/accra-human/src/wardrobe/categories/`. ADR-0023 records its
decisions. No dependency was added, and Clay was not touched. The phases run on without a stop.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `categories/openings.rs` | G1–G2 | the mesh's boundary loops; a loop's ring and the line's crossing on its fan; every assignment of loops to the registry's openings scored by the landmark targets |
| `categories/sides.rs` | G2 | sides by connected piece under the crotch, or by the midline where a piece crosses it; the side and waistband limits as per-vertex bone masks; Dijkstra over the cloth (`distances`) |
| `categories/footwear.rs` | G3 | the rocker's pitch (the back's lowest contact turned with the foot, the front's carried by the ball, toes up allowed); the heel pose (the feet turned, the hips lifted); `break_ball`; the toe lock's bones |
| `categories/eyewear.rs` | G4 | the head's frame from the ear tops and the nose bridge; the front scaled, clamped to `headScale` and pushed 2 mm off; the temples hinged and aimed at the ears; the nose follow |
| `categories/hat.rs` | G5 | the brim's scale from the rim's girth; the `HatVolume` (the crown on a 16 × 32 grid, the rim's plane and distances) |
| `categories/tests.rs` | G1–G5 | 8 tests: each opening's loop walked once; a tee's openings named in any order; the legs sided by piece and the waistband a band; a box shoe's heel measured, broken at the ball and standing level (and the flats at 0°); a sole keeps its ease and its width on a longer foot; a brim scaled and rigid; glasses as authored on their own head and reaching a bigger head's ears; a crown's volume its inner shell |
| `fit/` (`mod.rs`, `resolve.rs`, `bind.rs`, `rigid.rs`) | G3, G5 | `Shape::Axis` and `Shape::Uniform` for rigid groups; the anchored groups left where the binding puts them and the cloth near them faded out of the push (`HOLD`); the `pushIgnore` regions not probed |
| `skin/mod.rs` | G2–G4 | the per-vertex bone limits in `finish`; the toe lock by bone name |
| `format.rs`, `registry.json`, `types.ts` | G1–G3 | each opening's `axis`; `waistband` on the bottoms; `anchored` and `pushIgnore` on footwear |
| `wardrobe/mod.rs` | G1–G5 | `set_openings`, `set_toe_stiffness`, `set_shape`, `set_anchored`, `shape_sole`, `shape_brim`, `break_ball`, `rigidity_at`; `wardrobe_openings`, `wardrobe_opening_measure`, `wardrobe_sides`, `wardrobe_footwear`, `wardrobe_heel_pose`, `wardrobe_hat_volume`; `WardrobeEyewear` |
| `src/human/hair/hat.ts` | G5 | the hair's rule under a hat: hidden above the rim, pressed in within 3 cm under it, free below |
| `tools/human/wardrobe/read.mjs` | G3 | OBJ, GLB and glTF read for the check (Phase H's importer grows from it) |
| `tools/human/wardrobe/footwear.mjs` | G3 | a drive shoe aligned to the reference foot: units, up axis, the pair split, scaled to the foot's length, the heel seat broken down to the ball's level |
| `tools/human/wardrobe/test_garments.mjs` | G3 | the fixture shoes' h_heel and s_b declared where §7.10 measures them |
| `tools/human/wardrobe/checks/g.mjs` | G1–G5 | the check and its pictures |

## The check (`docs/adam/wardrobe/phase-g/`): 27 of 27

| | Result |
| --- | --- |
| G1–G2 openings named, shuffled and turned round | 100 of 100 over 32 garments in 4 bands; 0.10 ms a garment |
| G1–G2 on the fitted targets, each line through its loop | 110 of 110 (heavy man, thin woman, teen boy, 6-year-old, infant) |
| G1–G2 named again on the fitted garments | 110 of 110 |
| G1 the vest's armholes, arm weight | 0 over 4 bands |
| G1 the armholes with the arms up 150 | the street 0.00 %, 0.00 mm; the editor 58.3 %, 57.5 mm (reported) |
| G2 under the crotch on its own side | 0 of 8900 wrong |
| G2 weight across the legs | 0 vertices, street and full rig |
| G2 the waistband on the hips | 0.29 mm the most with the waist named; 0.4 mm without |
| G2 the waistband's girth | 0.04 % the most |
| G3 h_heel and s_b as made | 24 of 24 within 2 mm |
| G3 planted in the street and the editor | 30 of 30 each |
| G3 the sole's length | within 0.34 mm of the foot plus its ease |
| G3 the soles and heels rigid | 0.000 mm |
| G3 the toe lock | 870 vertices the most |
| G3 the drive's uppers under the floor | −9.8 mm the lowest (gated at 1 cm) |
| G3 the drive's heel and slide planted on two adults | 4 of 4 |
| G4 the temple tips at the ears | 7 of 7 within 1 mm |
| G4 the front off the face | 7 of 7, 2.0–3.3 mm |
| G4 the temples off the head | 7 of 7, 2.8–3.3 mm |
| G4 the nose follow | 7 of 7 exact |
| G4 the clamp | the adult pair on the infant 0.92; on the 6-year-old 1.0021 |
| G4 the head bone's alone | allow `["head"]` |
| G5 the brim scaled by the head | 14 of 14 |
| G5 the brim rigid | 0.000 mm |
| G5 the `HatVolume` | on all 14 fits |
| G5 the hair | 12 162 points hidden, 7964 pressed, 83 558 free; 0 above the rim, 0 pressed wrong |

The drive's shoes, fitted on the average woman and the heavy man:

| Shoe | Authored | Fitted pitch | Upper's lowest |
| --- | --- | --- | --- |
| High Heel Shoes (6612 vertices) | 29.2° | 31.0° / 31.2°, 26.1° / 25.9° | −6.0 mm, −9.9 mm |
| Slide Sandals Unisex (2342) | −2.8° | −4.6° / −4.7°, −2.0° / −2.0° | 8.9 mm, 10.9 mm |
| Tennis Convers (65 531) | 1.8° | aligned only: over the 8000-vertex budget, Phase H remeshes it | |

The pictures:

- `openings.png`: the vest, tee, shirt and trousers fitted on each band's first target, each named opening in its colour.
- `sides.png`: the trousers by side on the adult reference, the waistband green; a squat from the side without the band and with it.
- `shoes.png`: the flats, the 4 cm and 8 cm heels, the High Heel and the Slide, pitched and planted, from the side and the front.
- `glasses.png`: seven heads from the front and at 35°.
- `hat.png`: the cap on each fit from three sides, the hair's points pressed (green) and free (brown); the hidden ones aren't drawn.

Earlier checks run again against the new fit:

- A 17 of 17, C 40 of 40, E 8 of 8: as committed.
- D 13 of 15 and F 6 of 7: the same failures as committed, and the same numbers.
- C's shoes now probe fewer vertices, since the toes are `pushIgnore`.

## What the check caught, in order

1. **Every vertex of the trousers was the middle.** The fixture's legs join under the crotch line, so the piece rule
   saw one piece. A piece that crosses the middle now takes the midline rule.
2. **The toe lock locked nothing.** It looked for VRM's `leftToes`, and hm08's toes are `toe1-1.L` and so on. Bones are
   now matched by name: "toe" to the "foot" with the same street bone.
3. **h_heel and s_b were 2–5 mm off** because the fixture declared the foot's lowest point. The fixture now declares
   them where §7.10 measures.
4. **The flats stood 4 mm off.** A flat on a foot whose heel sits higher than the reference's needs its toes up. The
   rocker now searches down to −0.35.
5. **The stiletto stood on its shank at 20°.** The push-out moved the rigid sole 4.4 cm: the shoe was turned level
   about the ball, so its forefoot rose 3 cm into the toes. The fix came in four steps:
   1. The anchored groups.
   2. The toes as `pushIgnore`. A first try masked them out of the skin, and inside could no longer be told from
      outside, so the infant's flats were thrown 5 cm. The second skips the probe.
   3. The ball's break in the alignment.
   4. The ground contacts from the sole alone, and the welt faded out of the push (`HOLD`).

   It now stands at 31°.
6. **Small things:**
   - The glasses had no cage region to bind to. They are placed, not fitted, so the check reads the registry.
   - The adult pair wasn't clamped on the 6-year-old, whose ear tops are as wide as the adult reference's. The clamp
     is tested on the infant.
   - The nose follow failed with the push on. It doesn't push.

## Open

- **The High Heel's upper.** Its vamp is shallower than the average adult's forefoot. The push-out stretches it (the
  crumpled upper in `shoes.png`), and its welt hangs up to 10 mm under the floor. Phase H's alignment should fit the
  last's girth, not only its length.
- **The street's toes in a heel** go down through the forefoot. The hide mask covers them in the game. The check's
  picture draws them, because it doesn't apply the mask. The editor's toe bend (−θ through `pose_extra`) is Phase I's.
- **The vest's armhole in the editor** follows the clavicles and the correctives: 58 % girth with the arms up. It is
  reported, as the skin under it does the same.
- **The waistband's band** shows little on the fixtures (0.29 mm with it, 0.4 mm without). A real garment's waist
  should show more. Phase H's imports will tell.
- **The procedural heel blocks** are vertical prisms, so they tilt when worn (the 8 cm block in `shoes.png`).
- **`O_GLASSES`** is replaced by an imported pair in Phase J. Wiring the `HatVolume` into the hair's runtime is Phase
  J's too.
- **The Converse** needs Phase H's remesh.
- **Not ours:** clippy's older notes, as in Phase F.
