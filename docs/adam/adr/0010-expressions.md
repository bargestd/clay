# ADR-0010: Expressions: the shapes, their carry, the GPU's lists and the seal

Status: accepted (Phase 6, under the "make the best choices" approval and the standing instruction to chain phases).
20 Nov 2026. Reversible: the shapes are pack data made by `tools/human/expressions.py`, the carry and the seal are
core code (`wasm/accra-human/src/expr.rs`), the GPU's side is the stage's shader (`src/editor/human/stage.ts`). No
DNA field changed.

## Context

- PROMPT.md §6 and Phase 6 ask for the ARKit 52 and visemes on every character of any age, FACS correctives for
  common pairs, wrinkle maps, idle life, cheap street channels, and golden shots. §9: the socket, lids and caruncle
  seal against the eyeball at any face shape and expression, with an automated check.
- The head is hm08's own (ADR-0006); every character is a bake of it (morphs, the face space of ADR-0009). Shapes
  made once on hm08 have to land on a baby's face and a man's of 55 alike.
- ICT-FaceKit Light (MIT) has the ARKit 52 on its own head, with eyes, teeth and a mouth socket, and no tongueOut;
  its eyeballs do not turn in its look shapes.
- The GPU blends: a character's expression changes every frame, so a bake per frame is out.

## Decision

### The shapes: ICT's, carried onto hm08 once (`tools/human/expressions.py`)

1. **Align** ICT's neutral to hm08's base by 30 landmark pairs (Multi-PIE 68 and the midline points of
   landmarks.py), Umeyama then a thin-plate warp (4.6 mm median after the similarity, the menton worst).
2. **Fit** ICT's skin onto hm08's with points **labelled by side** round the eyes and mouth: an upper lid never takes
   a lower lid's point, nor a lip the other's, so the lids and lips part as ICT's do.
3. **Correspond and carry:** each hm08 head vertex takes its closest fitted point of its own label; a move is ICT's
   there, turned and scaled by the alignment alone (a per-triangle turn crumpled the lips). 1,989 vertices matched,
   0.13 mm median, 1.03 mm p95.
4. **Inside the mouth**, the lining deeper than the lip line follows its jaw's rigid move (Kabsch over ICT's teeth).
   The lip line is a parabola through the stomion and the two corners, and the lining must face into the mouth (this
   session; the plane through the stomion pinned the corners to the jaw: a smile's corner reached 55 % of ICT's, and
   expressions sagged: Happy read as mild pain). The eye sockets stay; the rest of the head is filled harmonically.
   - **The lips' inner roll** (the mouth fix): the parabola came within 2 of the mouth's rings of the slit by the
     corners, and the harmonic fill between the matched lips and the rigid lining moved the roll's displacements, not
     its shape: in 'oh' its rings stretched 2.5 to 4 times into a flat sheet with a diagonal crease. The lining now
     starts no nearer the slit than 6 rings (`LINING_RING`), the jaw holds it from 8 in (`LINING_FIRM`), and within
     45 mm of the stomion the fill, that band of lining included, is made **as rigid as possible** (ARAP, Sorkine and
     Alexa 2007, cotangent weights; `arap()`), every ICT shape: the roll turns with the lips. (With the jaw holding
     the lining from ring 6, a smile, whose corners rise and draw back 13 mm, folded the roll by the corners over
     itself: ARAP takes up a squeeze by folding. Two more rings that follow the lips spread it; firm at 9 or 10 rings
     was no better.) The edges stretched past 4 times fell from 29 to 2 (mouthClose's, 4.8), the folds the untangle
     had to free from 134 to 41 (the mouth's and jaw's from 104 to 17); in 'oh' the inner rings of the lower lip's
     columns by the corner stretch at most 1.5 times where they stretched up to 3.9, and the sharpest bend down a
     corner column fell from 136° to 79° (77° at rest). A smile at 1 turns 7 triangles round the mouth over (12
     before), and the GPU's sum of normal changes is off at most 22° by the mouth at half a smile (32° before; the
     test's crease bound is 45°). hm08's own roll keeps a 66° bend two rings in by the corners, which 'oh' opens to
     51°: the crease left is the base mesh's, not the fill's.
5. **Untangle:** where a shape turns skin over (a triangle against its rest and its neighbours), the folded
   triangles' vertices and rings round them are freed and filled harmonically, a ring further each round. This
   session: each freed patch then takes **as much of the shape's own move as stays unfolded** (field = fill +
   α·(own − fill), α bisected per patch): a harmonic fill never passes its rim, so it flattened a smile's corner
   (mouthClose's corner fell to 19 % of ICT's). Every mouth and jaw shape's corner now moves as ICT's (`cornerReach`
   in expressions.json: the carried move at hm08's corner against ICT's at its own, ratio 1.00 for all 36).
   - Tried and dropped: counting any triangle turned over by a mouth's corner as a fold, turned with its neighbours
     or not. The commissure is a crease every mouth shape opens: mouthClose's corner fell to 28 %, mouthLeft's to
     63 %.
6. **The parts:** lashes on their lids, the lower teeth and tongue on the lower jaw, the upper on the upper; the
   eyeballs take nothing (a look turns them whole by authored angles, the lids' measured turn the cross-check).
7. **Authored:** tongueOut; idle life's breathe and nostrilFlare (MakeHuman's units, CC0); **lipSeal** (below).
8. **Correctives** (24) for common pairs: the fixed pair less the plain sum, no double stacking, untangled.
9. **Visemes** (15, Meta's set as ARKit weights), **presets** (12, FACS units to ARKit; an ARKit name stands for
   itself) and the **age caps** go in the manifest. 79 shapes, 693 kB.

### The presets: a resting tone, Smile and Happy

hm08's lips rest 1.3 mm apart and the slit's ends sit 0.75 mm below its middle: at no shape the corners read as
dropped. **Neutral is a resting tone**, not zero: AU12 0.18, AU24 0.15. The editor applies it when nothing else is
asked (no preset, viseme or clip): the face at rest is the Neutral preset. **Smile** is closed-lipped (AU6 0.25,
AU12 0.4, AU17 0.2, AU24 0.6); **Happy** shows the teeth (AU6 0.6, AU12 0.9, AU25 0.2).

**The lips' seal** (the mouth fix). The old Neutral (AU24 0.3 and mouthClose 0.1 to shut the lips) shut the slit's
middle only: its smile reopened the ends, and every face showed the teeth through both corners (2.4 to 3.6 mm² seen
from the front, columns 0.85 to 1.1 mm, on the 21 faces of 24 past childhood). ICT's lips rest shut, so its moves assume a shut rest; hm08's
don't. The internal **lipSeal**, always on (the manifest's `always`: `shapeWeights` weighs it 1, whatever is asked),
lifts the lower lip column by column across the slit till its band (the slit's row and two in) rises past the upper
lip's band (one ring out to two in) by 0.25 mm **as seen** from the front and from 20° below and 15° above, at rest
and at Neutral; the lower lip round it follows as rigid as possible (ARAP), and the lifts are corrected till each
column ends at the margin (1.9 mm at most, at ±16 mm). A vertical contact test was tried first: where the upper lip
overhangs, its ray met the upper lip's inside, and a child's or a baby's seal wanted 4 to 10 times the lift.

### The carry onto each character (`expr.rs`)

- A shape's move d becomes s·d, s the face's size against the base's (the RMS spread of its landmarks): a child's
  smile is a child's size. Per-vertex deformation transfer was tried and dropped (the jaw reached 67 mm for 41).
- Parts move by their references' moves as the fit weighs them.
- **The lips' seal per face:** a character's lips rest apart by their own measure, so the carry measures each column
  the same way (`lip_open`, the wrap's `slit_open`) on the character at rest and at Neutral, and scales the seal there
  by the least gain that shuts it by the margin (0 to 4, bisected; linear in x between columns). The median of a
  column and its neighbours smooths that, but never below the column's own least gain that keeps a fifth of the
  margin (`LIP_LEAST`): the median alone left a woman's column 0.18 mm open at Neutral. The two corner columns, whose
  vertices are the upper lip's band's too, meet by the mesh and take the median. On 24 faces (ages 1 to 80, the
  golden faces, 11 placeholder presets) the slit at Neutral is shut from the front, ¾, above and below on all of them
  but a baby's, whose middle, seen from 20° below, keeps a 1.3 mm² sliver where the lifted lower lip turns its back;
  at rest (the editor always shows Neutral or more) a few faces keep at most 0.2 mm² from below or above and the
  baby 2.7. `tests/expr.rs` (`lips_meet_at_rest_and_neutral`) holds every column but the corners shut by a fifth of
  the margin, at rest and at Neutral, on a man, a woman, a child of 7, a baby and a woman of 75.
- **The GPU's lists:** per render vertex, (shape, move, normal change) entries; the vertex shader sums w·move and
  normalises the normal plus Σ w·change.
- **Normal changes are measured sealed** (this session): between the rest as the seal leaves it and the shape at 1
  sealed (the eyeball turned as the shape turns it). The stage's base normals are the sealed rest's (`worker.ts`
  asks `pose_expression` with no weights after the carry). A held vertex's change is kept in the frame that **rolls
  with it round the eyeball** (its direction from the eyeball's centre, the shape at 1 rolled back to rest); the
  shader rolls the sum forward by the direction it finds (`roll` in expr.rs, `chmRoll` in the shader). One shape at
  1 is then exact everywhere, lids included (0.03° worst against the CPU's bake).

### The seal (PROMPT §9)

Shapes are straight lines and an eyeball is round: a lid carried on a straight line dips into it half way through a
blink, a look sinks it in or lifts it off, and one blink shuts eyes of one size. Per character:

- **A table of the eyeball's outer radius by direction** (32 × 36, 4° by 10°, ray-cast on the character's eyeball,
  the front within 32° filled where a cornea would be), turned with the eyeball.
- **Lid contact:** each lid vertex near the eyeball (rest gap g under 3 mm, held fully under 1 mm) is put back at g
  from the surface along the ray from the centre, after the shapes and the looks. **The margin rests on the
  eyeball:** the lining, and the skin that meets it, within 2 mm are put 0.1 mm off it, fully held, at rest too; the
  rest of the lid's skin stands off at least 0.1 mm, and so does the lining's row that meets the skin (a baby's lid
  margin rolls in: made-007's lay 0.3 mm inside the white). Within the cornea's place (28°, fading by 34°) no lid
  lies inside the surface. A lash takes its nearest lid vertex's hold.
- **The blink's reach:** each eyeBlink is scaled column by column across the eye (12 columns) so its upper rim
  comes down past the lower's, judged from the front and from 20° above and below; a column's gain is the median of
  it and its neighbours' (the inner end its own if more: made-004's eye opens 4 mm there, where hm08's blink moves the
  lid 1.1 mm), within 0.5–6, fading back past the ends.
  - **The gain is the upper lid's** (this session): it fades out over 3° either side of the aperture's middle and
    the lower lid keeps its own move. Scaled with the upper, a corner's gain of 3.9 rolled the lower lid over (its
    normals turned 160° at a full blink).
- **Pairs:** a blink's corrective with a look, squint or smile carries the extra gain that shuts the eye at the pair.
- The GPU does the same in the vertex shader (`chmSeal`, the table a float texture).

### The check (`examples/seal_check.rs`, `tools/human/seal_check.mjs`)

The golden faces and `count` made ones, each through 109 expressions (each ARKit eye and brow shape, the blink with
every look and squint, presets, mixes, capped by the age's table), rendered orthographically from five views (front,
own side and across at 30°, above and below at 20°). Measured: the socket seen past the lids (0.4 mm), the caruncle
(1.2 mm), a shut eye open (0.2 mm), a lid poking into the eyeball (0.3 mm), back faces showing (0.2 mm). The report
is `docs/adam/phase-6/seal-check.json`; the worst case of each measure is pictured in `seal-worst.png`.

### Wrinkles, idle life and the street

As committed earlier in the phase: eight wrinkle regions as two RGBA height maps weighed by the expression and age
(the normal bent by Mikkelsen's surface gradient); idle life as a function of time and seed (blinks in 5 s slots,
micro-saccades, breathing by age); the street's blink and talk as three dense channels timed by the seed alone,
inside the GPU timer's spread at 1,024 bodies.

Since 27 Nov 2026 (Kobina: "there isn't a way to increase wrinkles"): twelve regions in three RGBA maps (the under-eyes,
the marionette folds and the cheeks' lines added), packed as tiles of one 2048² atlas, `wrinkles.png`, so they cost
one sampler. Each region has a share of the lines at rest. The skin's `wrinkles` (0 none .. 1 deeply lined) sets the
lines at rest; absent, the age gives them (none to 35, 0.25 at 90). An expression still folds its own lines in, deeper on
a lined face. The groove darkens the albedo a little (0.16 at most, not under makeup). The neck has none: the face's
island stops at the jaw.

## Consequences

- One shape at 1 matches the CPU's exact bake: positions within 0.0005 mm, normals within 0.03°.
- Mixes are sums. Two places where that shows:
  - **The mouth's corner crease** (a vertex one shape turns past 60°): at half a smile, 9 vertices up to 36° off;
    the crease opens early in the shape. The test keeps them apart (fewer than 40, under 45°); elsewhere 25°.
  - **A part blink's lids:** the margin crumples on the eyeball by the corners, which no sum follows. At half shut,
    6 of 828 lid render vertices are more than 45° off; half shut with a look up and in, 12, and 3 past 90°. The
    test holds the lids to 2 % past 45° and 0.5 % past 90°.
  - **The cure for both** is normals made from the moved positions on the GPU (a position pass into a float texture,
    each vertex's ring read back). It goes with Phase 10's levels and performance work; the lists' normal changes
    would then go.
- The lash cards stand in until Phase 8's strand lashes: their normals are not checked (thin cards, 125° off in a
  part blink).

## Known issues

- **Smiles fold the cheek under a baby's eye** (4–6 mm): the shapes' own, outside the seal.
- **The seal check still fails** (PROMPT §9 is not yet met): on the golden faces and 40 made ones, 287 of 10,900
  eye-expressions, 29 of 50 faces. A shut eye seen from its own side or from below shows a sliver of the white at
  the outer corner under a look out or down (up to 0.78 mm, 18 faces); the lids' back faces show at the shut seam
  (up to 0.46 mm, 20 faces); a wide eye with a look shows the socket on one face (0.74 mm). The blink's shut is
  judged from the front, above and below only: the side views see the rims' parallax, and the columns stop 8 % short
  of the corners. Next: judge the shut from the side views too and reach the columns into the corners.

## Alternatives considered

- Recomputing normals on the CPU per frame: a bake per frame, out.
- Per-vertex deformation transfer of the moves (each move turned by its vertex's frame and scaled by its ring): the
  ring ratio spread 0.55–2, neighbours' moves pulled apart.
- Normal changes measured unsealed (the plain shape): a full blink's lids 41° off at p99 (89° worst); a part blink
  with a look 88° at p99.
- A rigid eyeball-centred rotation of the whole lid in place of the seal: the lid's skin would not stand off a
  bulging cornea, nor shut an eye taller than hm08's.
