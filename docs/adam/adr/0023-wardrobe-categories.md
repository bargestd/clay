# ADR-0023: The Wardrobe's categories: openings by landmarks, sides and the waistband, shoes broken at the ball, glasses by the head's frame, the hat's volume

Status: accepted (Wardrobe Phase G), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible: the category rules are one module
(`wardrobe/categories/`). They reach the fit in three places only: the rigid groups' shapes
(`fit::rigid::Shape`), the anchored groups and the ignored regions in the push-out (`fit::resolve`), and the skin's
per-vertex limits (`skin::finish`). A garment with none of these set fits as it did in Phase C.

## Context

- **§9's category table** gives each category its own rule:
  - a sleeveless top's armhole takes only spine and clavicle weights;
  - a bottom's legs take only their own side's weights (told apart by connected piece, or by the midline below the
    crotch);
  - footwear measures its heel and drives the rig (W10);
  - eyewear is rigid and placed by the landmarks (W9);
  - a hat wraps the crown and keeps a rigid brim.
- **§7.10, footwear:** h_heel and s_b, the pitch θ = asin((h_heel − s_b) / L), the root lifted, a toe joint limited by
  `toeStiffness`, and the sole `rigidScaled` along the foot's length.
- **§7.11, eyewear:** a frame from the ear tops and the nose bridge; the front scaled by the ear-top width (clamped to
  `headScale`), 2 mm off the face; the temples hinged and aimed at the ears; head-bone weights; an optional nose follow.
- **§7.12, hats, and §15 Q3 (answered "hide inside, keep below"):** the hair hides inside the crown and is pressed under
  the rim.
- **The drive's shoes are authored on a pitched foot:** the High Heel Shoes at 29°, the Slide Sandals and the Converse
  near 0°. The body's rest foot is flat.

## Decision

### G1–G2: an opening is named by its landmarks

The registry gives each opening a centre (`at`, a mix of landmarks) and a line through it (`axis`, two mixes: the
sleeve's from the armpit to the elbow, the leg's from the hip to the knee, the rim's from the crown to the neck). A loop
is scored by:

- the distance from its ring's centre to the target's centre;
- plus `MISS` (0.25) when the line misses the ring's disc (the crossing found on the loop's own fan of triangles).

Every assignment of the loops to the openings is tried, at most `CANDIDATES` (4) loops an opening, with `UNMATCHED`
(1.0) for an opening left out (`categories::openings::assign`). On the fixtures, shuffled and turned round, it named
100 of 100 openings over 32 garments, in 0.13 ms a garment. Fitted on the targets (a heavy man, a thin woman, a teen, a
6-year-old, an infant), every named loop's line still passes through it: 110 of 110.

`set_openings` hands the names to the skin transfer (the waistband) and later to the importer, Phase H. With no loops
given, `wardrobe_openings` takes the mesh's own boundary loops. The fixtures are closed shells, so they have none, and
their manifests give the loops.

**The vest's armhole:** the registry allows only the hips, spine, chest and neck, so no arm weight reaches the armhole
(0 over 4 bands). With the arms up 150°:

- **On the street:** the armhole moves with the chest exactly (girth 0.00 %, 0.00 mm).
- **In the editor's full rig:** it follows the clavicles and the body's correctives, as the skin under it does
  (58 % girth, 57 mm). Reported, not gated.

### G2: sides and the waistband

**Sides** (`categories::sides`):

- The cloth wholly under the crotch less `BELOW` (1 cm) falls into connected pieces. A piece on one side of the middle
  takes its centroid's side.
- A piece that crosses the middle takes the midline rule vertex by vertex: more than `MIDLINE` (2 cm) off the middle
  is that side, the rest the middle. The fixture's trousers join under the crotch line, so the first version called
  every vertex the middle.
- Above the line, the midline rule.

**Limits:** a sided vertex may take only the bones its side's zones allow. A vertex bound to the other leg's cage is
first moved to its own leg's region. **The waistband** is a band within `width` (4 cm, Dijkstra over the cloth) of its
opening, limited to the waistband's bones (the hips and spine). Both reach `skin::finish` as a per-vertex mask of
street bones.

**Results:**

- 0 of 8900 vertices under the crotch on the wrong side.
- 0 vertices with weight across the legs, on the street level and the full rig's.
- The waist loop over a squat, a sprint and a high knee: within 0.29 mm of the hips' own motion and 0.04 % of its
  girth with the waist named, against 0.4 mm without. The fixture's waist carries little thigh weight even unmasked,
  so the band matters more on a real garment than this shows.

### G3: shoes broken at the ball

**The flat frame:** a shoe is fitted worn over the body's flat rest foot. The first design turned the whole shoe out
about the ball, so the insole was level, and called the forefoot's rise the toe spring. On the 10 cm High Heel that
lifted the forefoot 3 cm over the toes. The fit's push-out then moved the rigid sole 4 cm, and the shoe stood on its
shank, pitched 20° instead of 29°. **Instead, a shoe is broken at the ball as a foot is.** Phase H's alignment
(`tools/human/wardrobe/footwear.mjs`) turns the part behind the ball down about it until the heel seat is level with
it. The forefoot stays flat under the toes as it was made. The turn is blended over `BREAK` (1.5 cm) either side of
the ball.

**The rocker** (`categories::footwear::measure`): θ is the turn about +x at which two contacts stand level, both found
at the pitch rather than fixed:

- the back's lowest point (behind `HEEL_SHARE`, 0.55 of heel to ball), turned with the foot;
- the front's lowest point (in front of `FRONT_SHARE`, 0.85, so a stiletto's shank under the arch is neither), carried
  by the ball without turning.

The search is a bisection over [−`MAX_DORSI` 0.35, `MAX_PITCH` 0.9]. Toes up is allowed: a flat fitted on a foot whose
heel sits higher than the reference's stands on its front. This is §7.10's asin for two points, generalised to a heel
block's edge, a stiletto's tip and a forefoot.

**h_heel and s_b** are measured as §7.10 defines them:

- h_heel: the foot's bottom 0.15 of heel to ball in front of the heel landmark, over the shoe's ground;
- s_b: the foot's bottom under the ball, over the sole's bottom straight under it.

The fixtures now declare those (`test_garments.mjs`); before, they gave the foot's lowest point, 4 mm off at the ball.

**Contacts are the sole's.** The category's `anchored` groups (`sole`, `heel`) are what the shoe stands on, and only
they are measured for the ground. The upper is reported apart.

**Worn:**

- `WardrobeGarment::break_ball` bends the reposed shoe's forefoot back up about the ball by θ, with the same blend.
- `wardrobe_heel_pose` turns each foot by its θ and lifts the hips so that the higher-needing side's front contact
  stands on the floor. The legs keep their shape, so the other side may float by up to 0.5 mm.
- The street has no toe joint: the body's toes are folded onto the foot and go down through the forefoot, under the
  floor (hidden by the hide mask and the ground).
- In the editor's full rig, the toe bones are turned back by −θ (`pose_extra`, wired in Phase I).

**The toe lock** moves `toeStiffness` of each toe bone's weight on the shoe onto its foot. Toe bones are any bone
named "toe" (hm08's `toe1-1.L` …), and the foot is the bone named "foot" with the same street bone. The first version
looked for VRM's `leftToes` and locked nothing.

**The sole** is the rigid shape `Shape::Axis`, scaled along the reference foot's axis by (L_t + e) / (L_r + e), where
e is the sole's ease over the reference foot. A shoe keeps its ease on any foot and doesn't widen. It was within
0.34 mm of L_t + e on every fit.

**The push-out and a shoe:**

- **Anchored groups:** the push-out leaves the sole and heel where the binding puts them. A foot inside them is
  hidden, not the sole pushed off it. The cloth within `HOLD` (2 cm, over the cloth) of an anchored group is spared
  the push, fading in, so the welt stays on the sole.
- **`pushIgnore`** (`toes.L`, `toes.R`): vertices bound to the toes aren't probed, because the street's toes go
  through the forefoot by design. The first version masked the toes out of the skin. That left the foot's skin open at
  the cut, inside could no longer be told from outside, and the infant's flats were thrown 5 cm.

**Results:**

- **The fixtures:** flats and 4 cm and 8 cm heels on 4 bands. h_heel and s_b as made within 2 mm, 24 of 24. Planted
  on all 10 targets, 30 of 30: the contacts within 3 mm of the floor and nothing of the sole under it, on the street
  and in the editor.
- **The drive's High Heel** stands at 31° on the average woman's foot and 26° on the heavy man's, planted within
  0.5 mm. The Slide stands at −4.6° and −2°.
- **The Converse** is aligned but not fitted: it has 65 000 vertices, and Phase H remeshes it to the 8000 budget.

**Open:** the High Heel's vamp is shallower than the reference adult's forefoot. The push-out stretches its upper up
to 4 cm, and its welt hangs up to 10 mm under the floor. Phase H's alignment should fit the shoe's girth to the foot
(the upper's cross-section over the insole), not only its length.

### G4: glasses by the head's frame

**The frame:** x from the right ear top to the left, z forward to the nose bridge, orthogonalised, y = z × x.

**The front** is carried by the frames' difference:

- scaled by the ear-top width ratio, clamped to `headScale`;
- with the bridge anchor at the target's nose bridge plus the authored offset;
- pushed along z until its least clearance is `CLEAR` (2 mm), in three rounds, since the face curves under it.

**Each temple** is a rigid group hinged where the front carries it. Its tip is aimed at the target ear top plus the
authored offset, by the least turn about the hinge, and its length is scaled along the arm.

**The nose follow** is a translation of the front and hinges, with the temples re-aimed. It is per frame and doesn't
push.

**The weights:** glasses are placed, not fitted. They have no cage binding and no transfer, so the worker skins every
vertex to the head bone (the registry's allow, alone). `O_GLASSES` is replaced in Phase J.

**Results** (narrowest, middle and widest adult head; the child and child reference; the adult pair on a 6-year-old
and an infant):

- the tips within 1 mm of the ears, 7 of 7;
- the front 2.0–3.3 mm off the face;
- the temples 2.8–3.3 mm off the head;
- the nose follow exact.

A 6-year-old's ear tops are as wide as the adult reference's (scale 1.002). An infant's are clamped to 0.92.

### G5: the hat

**The brim** is `Shape::Uniform`, scaled by the crown rim's girth as fitted over as authored, clamped to `headScale`.
It is put on by a second fit (`shape_brim`). It is rigid within the gate on every fit.

**The `HatVolume`:**

- the head's centre between the ear tops;
- the first crown crossing along a 16 × 32 latitude-longitude grid;
- the rim plane;
- the rim's distance at each longitude.

**The hair's rule** (`src/human/hair/hat.ts`, pure, a point at a time):

- above the rim plane, hidden;
- within `PRESS` (3 cm) under it, pressed in towards the centre to the rim's distance, fully at the rim and not at all
  at the band's foot;
- lower, as grown.

On points grown off the scalp of 14 fits:

- 12 162 hidden, 7964 pressed, 83 558 free;
- nothing visible above the rim;
- nothing pressed outward or past the rim.

Wiring the rule into the hair's runtime (`runtime.ts`, after `fit.ts` places the cards) is Phase J's.

## Consequences

- **The registry** gains `axis` on every opening, and three new fields:
  - `waistband` on the bottoms;
  - `anchored` and `pushIgnore` on footwear.

  `types.ts` and `format.rs` read them.
- **HGLD's manifest** will carry the named openings, which Phase H fills from `wardrobe_openings`.
- **A shoe's street rest is bent at the balls,** so a shoe's worn rest depends on its pitch. An outfit's heel pose is
  the most-pitched shoe's (one pair at a time).
- **The street can't lay the toes flat in a heel;** they are hidden under the floor. The editor's toe joint does it
  (Phase I).
- **The drive's High Heel needs girth fitting** in the alignment (Phase H) before its upper is clean on a full adult
  foot.
