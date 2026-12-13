# ADR-0040: More ready-made garments; a top's layer; the zip, the hood, the hem band and the rib cuff

Status: accepted, 25 Nov 2026, after Kobina's note #10 on Bespoke's garments: "you didn't make some to add to the
outfits list". His answer was "Both": his own saves (ADR-0039) and more of ours, naming jeans, a polo (a child's
too), a hoodie, a zip jacket, dresses and skirts.

Reversible: the garments are recipes. The layer is one parameter of the bodice block. The parts are cases of
`parts.ts`, made only where a recipe names them.

## Context

- The Outfit list had no jeans, polo, hoodie or jacket.
- The street dressed a child's "polo" in the library's long shirt.
- A hoodie and a jacket are worn over a tee. Every top was cut as the inner layer, and went into the inner slot.
- No part made a hood, a zip, a rib hem band or a rib cuff, or a hoodie's kangaroo pocket.
  - The skirt and the dress blocks listed a `zip` part, but nothing made it.

## Decision

1. **A top's layer.** The bodice block has `layer`: `inner` (a tee, a shirt), `mid` (a hoodie, a jumper) or `outer`
   (a jacket).
   - It is the garment's slot (`ImportOptions.layer`, in the packer and in the editor's Make section), so a hoodie is
     worn over a tee and a jacket over both.
   - A mid or an outer top is made further off the body: 4 mm more for mid, 8 mm for outer (make.ts `LAYER_CLEAR`,
     an adult's, graded by stature). The sleeves get the same room. This is the room it is cut with. The stack's fit
     (`fit_over`) still lays it over what is worn under it.
   - Its tint class is the street's OUTER, as the importer gives any mid or outer top.
2. **The parts** (`parts.ts`):
   - **`zip`**, with `length` `full` or `half`:
     - on a top: the tape and teeth down the front, from the neckline to the hem (a half zip 20 cm down the chest);
     - on a skirt: down the back from the waist, 18 cm;
     - on a dress: down the back from the neckline, 42 cm.
     Its pull is a rigid tab (`zip.pull`; the categories list `zip` as a rigid kind).
   - **`hood`**, a hood down, made as a men's collar is:
     - a stand round the neck from the neckline;
     - the folded body from the stand's top, rolled out and down the back;
     - deep at the back (26 cm), its sides folded back behind the neck, fanned out as it falls, and domed off the
       cloth where its two layers lie.
     Each of those came from a look at it:
     - marched straight out from the neckline, it lay over both shoulders to their tips, like a sailor's collar;
     - leaned back hard, it came to a point like an elf's hood;
     - the neck's back half is 12 cm across, a hood about twice that, so it fans out.
   - **`hemBand`**: a rib band 6 cm up from the hem.
   - **`cuffs`**, with `style` `shirt` (buttoned, as before) or `rib` (7 cm, no button).
   - Amended 27 Nov, a tee's rib **`neckBand`** (Kobina: it "does not look like a t-shirt elastic neck band (that
     shows corrugations)", and "there is a stitch line below the neck band all round, you didn't do it"):
     - Its knit is drawn, not modelled. The band's strip and its fold are marked in the detail atlas (look.ts
       `KNIT_RIB`, past the fold regions' codes in A). The editor's shader draws 1.2 mm ribs across them: each ridge
       rounded, the groove between in shade, faded to their mean where a ridge is under a few pixels. It adds no
       triangles and no texture: a rib fabric's maps would be megabytes on the GPU and a second material for the
       band, where this is a few sums a pixel on the band alone.
     - Its topstitch is a single row 2.5 mm under the band, on the body. It was drawn, but out of reach: the row lay
       19.5 mm from the neckline, at the 20 mm the stitches' distances were measured to, so it came out in pieces.
       Its distances now reach past it (`ROW_SPAN` either side, on its own finer scale). Its stitches are counted
       along the row itself, not at the nearest point of the neckline, which stood still round the neckline's
       corners. Their phase is stored three stitches long, since one 1.8 mm stitch is a texel and a half. The row runs
       straight to the shoulder seams, not round the neckline's ends. A sleeve's hem row (`sleeveHem`) is drawn the
       same way.
     - Then the hoodies' and the zip jackets' rib cuffs and hem bands the same (Kobina: "Yes, do them"): a 2×2 rib's
       coarser 2 mm ribs, along the arm on a cuff and its fold, up and down on a hem band. `KNIT_RIB` has four codes
       (234 + 6 k: the tee's strip and fold, 1.2 mm; a band and a cuff's fold, 2 mm), each with the axis it counts
       along; `RIB_SURFACES` names the parts' surfaces that are knit (`rib`, `ribFold`, `ribBand`, `hemBand`,
       `ribBandFold`). On every recipe and band the rib codes cover no fold region's texels. A rib cuff keeps the
       rows at its edge.
     - A shirt's cuff has no roll round its tip (Kobina: "there is a round ring you put at the tip of the long sleeve
       shirt cuff. please remove it and leave the [t]ip as is. it's needless"): the roll from the sleeve's inside to
       the cuff's face, made on 26 Nov for both kinds when the hoodie's cuff and its sleeve showed two rims, stays on
       the rib cuff alone, where it is the band's fold. Without the roll the sleeve's end showed 3 mm inside the cuff's
       tip, an inner cuff (Kobina: "remove the inner cuff. if it's the sleeve extending to that area, then cut it short
       so it doesn't reach there"): the sleeve under a shirt cuff is taken up into its top half (`CUFF.sleeveIn`, a
       share of the cuff's height), each vertex onto the sleeve's own surface at its new height, its inside with its
       outside, once every part is made on it. Its end is seen only half way up inside the cuff, and the tip is one
       rim. Not to the cuff's top seam as a real sleeve: the live cloth carries a piece on the cloth under it when half
       its points lie within 1.5 cm of that cloth (live.ts's `onto` and `onShare`). With the sleeve 12 mm into the cuff,
       the cuff lay on nothing, and with physics on it slid down over the hand and crumpled; half way, it stays put at
       rest and in the T pose.
   - **`pocket`**, with `style` `chest` (as before) or `kangaroo`:
     - one pouch across the belly, its foot 1.2 cm over the hem band, the hands' mouths slanting in to its narrower
       top;
     - no wider than 82 % of the hem's width (at the box's width, which is the sleeves', a ray at its edge passed the
       side).
   - **`drawstring`** on a top: a hood's two cords from the neckline's front, hanging 20 cm (from under the hood's
     front fold when it has one).
   - Each is in the Make section's Parts, with its setting.
   - The parameters check makes each one, and each setting: **111 of 111**.
3. **A mandarin and a polo collar stand 1 cm off the neck**, no longer 4 and 6 mm. Each is a closed ring round the
   neck, and fails strain on the band's other necks when it hugs its own:
   - the zip jackets at 4 mm: 0.55 % of the area past 0.5 on the teen girl, 0.65 % on the thin woman, 0.63 % on the
     child;
   - the child's polo at 6 mm: 0.85 %.

   At 1 cm each passes. No recipe used the mandarin before; the polo is new in step 5 (ADR-0037).
4. **The jeans' pockets are placed from the side seam.**
   - The scoop's top is 9 cm in from the side under the waistband, and the coin pocket sits between it and the side.
   - Until now they were placed from the midline. On the women's high-rise slim jeans the coin pocket stood off the
     waist, which is narrower there.
   - Amended 27 Nov (Kobina: four rows of stitching where a pair of jeans has two, the scoop's ends the wrong shape,
     the coin pocket over the scoop):
     - The scoop is a J, |x/a|^2.8 + |y/b|^2.8 = 1 (`SCOOP_ROUND`; the quarter ellipse ran across on the slant and cut
       the coin pocket's corner). It falls straight from the band's foot, found by marching down the cloth as the band
       is, and turns late into the side seam. The seam is the cloth's own, where its UVs part, not the body's quarter
       turn.
     - Its ends are cut along what they meet: the top along the band's foot, the foot down the side seam.
     - Its turned edge is 1.4 cm wide and stitched at its mouth alone. A part surface's `edge` (parts.ts, mesh.ts) names
       the one edge look.ts sews; the far side lies under the front panel. (Replaced later on 27 Nov by the cut below.)
     - The coin pocket is the largest that fits inside the J with 5 mm to spare, at most the trade's 5.5 × 6 cm. Its
       outer edge is 1.2 cm or more off the seam, and it is laid round the body (by the seam, a front view's x hardly
       moves).
     - A denim seam's felled rows are one 3 mm off it on each side, two in all. Each panel drew rows at 3 and 9.5 mm,
       four across the seat's middle and down each leg's side.
     - The back pocket's grid has its outline for its border (Kobina: "the back pockets are broken"). Its rows were
       level and evenly down from the top; none fell on the corners where the sides meet the V, so the outline cut
       each corner where a row happened to fall, and its foot ended in a row 1.2 mm across, slivers shading dark. Now
       each column runs from the top to its own foot on the V: the sides are the first and last columns, the V is the
       last row, and an even count of columns puts one on the tip.
     - A part's sewn edges sit on the cloth (Kobina: the coin pocket "is floating not sitting on top of the garment",
       "similar for the other pockets"). Every soft part lay PART_GAP (0.8 mm) over the cloth, so a dark slit showed
       under each pocket's edge; the coin pocket was lifted three plies (to clear the scoop's strip it once lay over)
       and stood 7 mm off the hip; the fly 1.5 plies, a 2 mm slit round it. Now `seat` (parts.ts) puts the sewn sides
       of a part's outline at SEAT, the underside 0.25 mm over the cloth (kept out of it: under it, worn, a strip once
       tore). Seated: every pocket's outline (the scoop's and the slant's strip, the coin pocket at one ply, the back
       pockets, the welts, the cargo's bellows, the chest pocket), a flap's top, the kangaroo pouch's top and foot (its
       mouths free), the fly with its edge rolled down from 2.5 mm in, the waistband's and the elastic's foot, and the
       belt loops' feet. Measured on the men's and the women's jeans: every part's underside 0.25 mm or more over the
       cloth, none in it.
     - A waistband's columns are up to 0.8 of its height apart where it lies flat. A column is kept wherever leaving
       it out would let the band's chord stray more than `BAND_SAG` (0.25 mm) from the cloth under it, and always
       round the fly's lap. With the columns evenly spaced, the hip's turn from the front to the side came up 0.9 mm
       through the band, and its foot and the foot's stitching broke there. Measured on every pair of jeans, the chinos
       and the cargo shorts: no cloth through the band.
     - Every front pocket's mouth (a slant, a jeans scoop, a side seam's) is cut into the front panel, not a strip laid
       on it (Kobina: "your approach of creating the slash pockets by putting a strip of cloth on the front cloths is
       wrong. proper ones are made by cutting them out of the front cloth and stitching to seal the edge of the cut and
       putting a piece of cloth below (behind) the main front cloth to cover the leg"). The cloth past the mouth is the
       facing behind it. The level's cloth is 3–4 cm a step at the hip, too coarse for an edge of its own, so the cut
       is drawn: parts.ts gives the level `cuts` (mesh.ts `Built`), each mouth's points on the cloth with one 5 mm
       across onto the front panel beside each; look.ts lays each on the cloth's own surface and draws it as `CUT`,
       its distance signed with the front panel's side the plus (rows codes 10 and 11, `cut`). The editor's shader
       turns the front panel's edge down onto the facing over 1.2 mm (a quarter round, its normal along the
       distance's gradient on the UVs), draws the crease where it meets the facing sharp, and R gives the facing's
       shadow under the edge. Its stitching is on the front panel alone: a row 6 mm in on chinos, the jeans' twin rows
       at 2 and 8.4 mm as before. The strips, their 464 triangles a pair of trousers, and `PART_SIZE.mouth` are gone;
       the jeans' rivets sit on the cloth; a slant's top starts under the band's foot and its foot ends on the side
       seam, as the scoop's. The street draws no maps, so there the mouth is not drawn.
5. **The garments**, as recipes in `tools/human/bespoke/recipes/` (18 more, 67 in all):

   | Garments | The men's | The women's | The unisex (child, teen, adult) |
   | --- | --- | --- | --- |
   | Jeans | straight, regular | slim, fitted, high rise, stretch | straight, regular |
   | Polo shirt | ✓ | ✓ | ✓ |
   | Hoodie (mid) | ✓ | ✓ | ✓ |
   | Zip jacket (outer) | ✓ | ✓ | ✓ |

   Every pair of jeans has the jeans pockets, back pockets, the fly and its flap, the waistband and belt loops. Each
   polo has the polo collar and a two-button placket. Each hoodie has the hood, the kangaroo pocket, rib cuffs and a
   hem band. Each zip jacket has a mandarin collar, the zip, rib cuffs and a hem band.

   - **No cords on a child's hood.** The unisex hoodie has none, as children's wear has none at the neck (EN 14682).
     The men's and the women's have them.
   - **The unisex tops are cut `shaped`**, as the unisex tee is. Cut straight, the polo was strained past the gate on
     the child (0.83 % of the area past 0.5) and on the 80-year-old woman (1.02 %), and the hoodie on her (0.96 %).
   - **The women's skirts:** flared (gingham), denim with a back slit, and a corduroy midi. Each has a back zip.
   - **The women's dresses:**
     - a midi (knee, 15 cm longer, V neck) and a sheath (fitted, back slit), each with a back zip;
     - a sundress (thin straps, flared, gingham).
   - **The fabrics** come from the free sets built from Kobina's drive: denim, waffle piqué for the polos, knitted
     fleece, caban wool, scuba, gingham, corduroy and quatrefoil jacquard. None is a print by default (D10).
6. **The street** wears them (`street_pack.mjs` KINDS):
   - **jeans:** the tee-and-jeans man and boy, and the top-and-jeans woman;
   - **polo:** the men's and the unisex polo; the boy now wears the unisex polo, no longer the library's long shirt;
   - **skirts:** the denim and the flared, beside the knee-length ones;
   - **dresses:** the sundress and the sheath.

   The midi lengths stay out of the street, as before (Phase 5: the game's walk has no correctives to hold their
   hems). The street has no mid or outer layer, so no hoodie or jacket.
7. **The wide-leg trousers are mid rise**, no longer high. On older-woman-1 the tucked blouse and the trousers sat at
   a high waist (Phase 7's look). That is Kobina's #14 again.

## Consequences

- A save (ADR-0039) of a hoodie or a jacket goes into the Mid or the Outer slot, by its layer.
- A mid or an outer top worn alone stands 4 or 8 mm further off than a tee. That is the room a top worn over another
  has.
- The hood, the hem band and the parts are made on the editor and close levels. The street's levels are painted, as
  every part's are.

## Amended 25 Nov 2026 (step 10): the checks again

- **A layered top's underarm is bridged.** A mid or an outer top is made 4 or 8 mm further off the body, and that
  room let its sleeve's underside fold onto the torso at the armhole's foot (the fold's angle is about 180° less the
  arm's angle off the body). The unfolding (`mesh.ts` `UNFOLD`, six rounds) moves only a fold's own corners. It left
  the men's teen zip jacket at 162°, the child's hoodie at 164° and the child's zip jacket at 168°, past `FOLD`
  (160°). On a top with room (`FinishOptions.bridge`), `finish` now bridges any fold the unfolding leaves past 155°:
  - the cloth two rings round the fold is relaxed (`BRIDGE`, eight Laplacian steps of half a step each);
  - any of it the relaxation sank into the skin is put back out on it.

  Only the layered tops get this. `finish` runs on every level of every garment, and the others' coarse levels were
  not measured for it. Tried and dropped:
  - more rounds of the unfolding;
  - pulling the fold to its outside neighbours (165°);
  - the outer layer's room at 6.5 mm (the child's jacket still folded);
  - the first ring lowered by the layer's room;
  - the cap rows' moves without their part along the meridian.
- **The hood is domed 2 cm, fanned 0.8 and rolled 1 cm** (was 3.5 cm, 0.7 and 1.2 cm), its fold still 3 cm down at
  the throat. A hood's strain swings from body to body, and sits where it is pulled over the neck (the throat's sides,
  the back of the neck). Check 3's matrix tries the 80-year-old man, whom the packer's QA doesn't, and as made before
  the men's hoodie was 0.51 % of its area past 0.5 on him. Tried:
  - the fold at 2 cm: the men's hoodie 0.54 % on the muscular man, the unisex 0.53 %; at 2.5 cm the unisex 0.73 % on
    the thin woman;
  - the stand's hug, its height at the front: no better or worse; more roll, more lean: worse;
  - less dome alone: the men's and the women's well under the gate, the unisex 0.53 % on the muscular man.

  As now, no adult hoodie is past 0.39 % on any body tried (the women's on the thin woman; the unisex 0.38 % on the
  muscular man; the men's 0.30 % on the 80-year-old man). All seven hoodies pass, re-packed with the bridge.
- **The tuck-in blouse is cut to the hip**, no longer to the waist. With the wide-leg trousers at mid rise (point 7)
  its hem stopped 5.5 cm over their top, and older-woman-1 showed a band of skin between them, front and back.
- **The long blouse is cut to the hip** too, no longer 5 cm past the waist. Its hem met the mid rise's top with no
  overlap: the teen's base layer showed as a white line at the waist, and the adult's skin as a dark one.
- **The sundress has wide straps.** With thin straps, its adult level, made at the coarser spacing its budget needs
  (1.15), turned its armhole 46.3° at the strap's front, past the 45° an opening may turn. Wide straps turn it 40.1°
  at most. Kobina named dresses, not the strap.
- **What the street wears** (point 6), as packed now. Each slot turns by a person's place in their band and sex, so a
  list's later entries go to fewer people, and point 6 named more than the street wears:
  - the jeans on man-2 and older-woman-1 (the boy and the woman wear the tight trousers);
  - the polos on man-1, man-2, the teen boy and the boy;
  - both blouses, the flared skirt (older-woman-2) and the sundress (older-woman-1).

  The denim skirt is off the street: a knee length, it is 2.42 % inside the heavy woman in the game's fast run (check
  5), past 2 %. The tight dresses, the bodycon and the sheath, are listed last, where no variant reaches them: their
  hang strides past the strain gate in the game's walks (check 5). Older-woman-1 wore the bodycon before.
