# ADR-0037: Lengths by the centimetre, men's collars, pockets and the fly's flap; every block in Make

Status: accepted, 25 Nov 2026, after Kobina's notes on Bespoke's garments:
- #2: "the shirt collars are best for women, not men";
- #4: "no or wrong side pockets on shorts and trousers";
- #8: "no skirt";
- #12: "no way to adjust sleeve length";
- later: "the trousers and shorts dont' have front zip flaps too".

Reversible: each is data or a recipe's part. The constants are in `make.ts` and `parts.ts` (`COLLARS`, `PART_SIZE`),
and the parameters are in `blocks.json`. A recipe without the new parameters is made as before, except its collar
(below).

## Decision

1. **Lengths are numbers on top of the kinds.**
   - `sleeveLength` (−12 to +15 cm, an adult's) moves a sleeve's end along the arm from its kind's. A short sleeve
     can reach the elbow, and a long one can be cut to three-quarter. It stays between a cap (t 0.22) and the wrist
     (t 1.96).
   - `hemLength` (a top's up to 12 cm, a skirt's or a dress's up to 30 cm) and `legLength` (up to 25 cm) lengthen and
     never shorten. A length can therefore never become a shorter one that D4 makes adult-only.
   - A slit's top stays where its length puts it, so a longer hem lowers the slit and never raises it.
   - A top's hem stops 3 cm over the crotch, where the legs part. A hang's or a leg's hem stops at the full length's.
   - The category is still the kind's: a lengthened short is still shorts.
2. **A men's collar hugs the neck and rolls over** (`COLLARS`).
   - The stand rises from the neckline and leans in to 4 mm off the neck's skin: 2.6 cm high at the front, 3.4 cm at
     the back.
   - The fall starts over the stand's top and rolls out 5 mm down its outside.
   - It runs on past the neckline: 1.2 cm at the back, and along its leading edge to 7.5 cm points spread over the
     chest.
   - The styles:
     - `point`;
     - `buttonDown` (a button under each point);
     - `polo` (a low knit stand, a wider fall, worn with `placket` `length: 'short'` and its two buttons);
     - `mandarin` (the stand alone);
     - `camp`, as before;
     - `blouse`: the old collar, a stand straight up from the neckline and a 1.2 cm fall flat on the yoke. It reads
       as a woman's.
   - A recipe's `shirt` collar is now `point`.
3. **Pockets have a mouth.** The front panel's edge is turned along each mouth: a 1.2 cm strip standing 3–4 mm off the
   cloth, with a rim. The front styles:
   - `slant`: the look's mouth line, from 10 cm off the midline at the band's foot to the side, 17 cm down;
   - `jeans`: a quarter-ellipse scoop from 9 cm off the midline to the side, 8.5 cm down, with a coin pocket on the
     wearer's right;
   - `side`: down the side seam, 16 cm.
   A cargo pocket gets a flap 5 cm deep over its mouth, and a snap. Until now a slant pocket was the look's line
   alone, and the street's levels showed nothing.
4. **The fly has its flap.** A J-shaped slab on the wearer's left:
   - 3.4 cm wide, from under the waistband to 7.5 cm over the crotch;
   - turning to the midline at 3.5 cm over it;
   - standing 3.5 mm off the cloth.
   The look's J-stitch sits 2 mm inside its edge, and its button stays on the waistband.
5. **The Make section makes the skirt, the dress and the onesie** (a band's blocks only: the onesie for a toddler).
   - Each has its parameters (the drape, the slit, the lengths, the waist's height).
   - The pockets are three controls: the front's style, the back's patches and the cargo pockets.
   - The collar's style and the placket's length are selects.
   - Only parts that `parts.ts` makes are offered (`PART_KINDS`).
6. **Under 18 the Make section never offers an adult-only shape** (D4):
   - a select's value whose recipe `adultShape` refuses is left out (a crop hem, a bare back, a single strap);
   - a slider stops at the last value it allows (the slit's height);
   - the recipes to start from are the ones `wearable()` allows.

   Until now the select offered them, and the garment was refused only once worn.

## Consequences

- The men's shirts' collars change shape. They are packed again with everything else at the end of the session.
- The new parts are made only on the editor and close levels, as every part is; the street's levels paint them.
- The pocket strips near a side seam are a little wider than 1.2 cm, because rays from the front meet the cloth
  slantwise there.
