# ADR-0036: Clothes hang from the body: the cut's hang, the rest drape, the rise and the waist

Status: accepted, 25 Nov 2026, after Kobina tested Bespoke's garments in Adam. It changes how a top falls below the
chest (P2), where a bottom's waist sits (P3, P5), and the shape a skirt and a dress are made in (P5).

Decision 1 (a top hangs by its cut) is replaced by ADR-0042: a top is draped as cloth from that cut.

Reversible: every number is a named constant in `make.ts` (`HANG`, `HANG_SIDE`, `RISE`, `WAIST_SNUG`, `WAIST_TILT`,
`SKIRT_WAIST`). The drape is a recipe parameter (`drape`, 0 to 1; 0 is the shape as made before this ADR).

## Context

Kobina's notes on the garments (24 Nov):

- "they don't hang on the shoulder; just surround the body": a straight tee followed the waist in, as if shrink-wrapped
  below the bust and the shoulder blades;
- "most of the clothing start at a higher waist and don't fit the waist (go around it)": the trousers' waist sat at
  the natural waist or above it and stood 1.4 cm off it all round, a hoop;
- "draping: cloth physics preview or settings?", and a skirt that hung like a lampshade, a cone with no folds.

## Decision

1. **A top hangs by its cut, not by physics.**
   - A straight cut's front and back fall from what stands out above them (`HANG` 0.75, from 0.5), and so do its
     sides (`HANG_SIDE` 0.6, new). Below the chest the tee is near a cylinder.
   - A boxy cut hangs fully (1 and 1), and a shaped cut follows the body (0).
   - We tried XPBD from the neckline and shoulders first. Even with geodesic tethers, a one-sided strain limit and
     several stretch passes, it creased under the chest and caved the cloth 2.7 cm in at the sternum. A cut gives the
     same silhouette with no such failure.
2. **A hang has a rest drape** (`drape`, 0 to 1, default 1, on the skirt and dress blocks).
   - After the push-out, `finish` lets the made surface fall from its pins (a skirt's waistband, a dress's bodice),
     under gravity onto the body, for `DRAPE_FRAMES` 48 frames.
   - This is our own XPBD (`drape.rs`, run through `BespokeGrid.drape` in the crate):
     - the tethers are geodesic from the pins;
     - the strain limit is one-sided, at 1 %;
     - the stretch passes are 4;
     - and a bend target is pulled toward lying flat by `drape` on the level edges only, so the cloth folds in columns
       and a tube doesn't collapse.
   - The cloth is kept off the body at its height over the body, no less than 1.2 cm.
   - The push-out then holds it at the clearance.
   - A tight dress isn't draped: its cloth rides the thighs, as in ADR-0034.
   - The drape runs in Rust only. The JS push-out still answers the same as Rust to the bit, because no top or trouser
     is draped.
3. **A bottom sits lower and on the body.**
   - The rise is over the natural waist: low −0.09 m, mid −0.055 m, high −0.01 m (was −0.05, −0.02, +0.015).
   - The ease is taken out over the last `WAIST_SNUG` 4.5 cm under the waist, so the band sits on the body.
   - The waist is lower in front than behind (`WAIST_TILT`: low 3 cm, mid 2 cm, high 0.8 cm).
   - A skirt's band is 3.5 cm under the natural waist (was 2 cm).
   - A new `waistHeight` parameter (−4 to +4 cm, an adult's) moves a trouser's or a skirt's waist from its rise.

## Consequences

- Every packed top, bottom, skirt and dress changes shape. They are packed again, and checks 3 to 7 run again on them.
- A skirt in the Make section takes about 0.67 s to make, and a dress about 0.79 s, with the drape.
- The street's levels are made from the same draped surface. The street costs nothing more at run time.
- Live cloth is still what `live-cloth.md` describes: written down, not built.

## Amended 25 Nov 2026 (step 10): the drape made as its cut is

Check 5 (Phase 5's skirts and dresses) was run again after the drape, and the drape had broken four of its checks:

- **The hem came down** 0.4 cm (the straight skirt) to 1.2 cm (the flared skirt, its columns laid nearer upright),
  past the 1 cm a length is held to.
- **The hang was no longer its own mirror.** The solver's order left 6–47 % of a hang's vertices more than 2 mm off
  their mirrors (up to 1 cm), so its own correctives (ADR-0034) were fitted each side apart.
- **The straight skirt's hem grew** past its hips' girth (1.04–1.06 against 1.02): the hem had come down past its
  back vent's foot, so the vent's sides were counted in it.
- **The mini's front had a point at its hem** (47.6°, past the 45° a hem may turn). Its front hangs from the belly
  and falls back onto the thighs either side, and the curve between them was too tight at the midline.

After the drape, `finish` (`mesh.ts`) now:

1. smooths the drape's move over the cloth, not the cut: Taubin's, `DRAPE_SMOOTH` 12 rounds. A move a few vertices
   wide is taken out and a flute's stays: a hem's loop is 1–1.4 % shorter, and its rise and fall round the legs
   the same (the flared skirt's 2.1 cm either way);
2. makes a cut that is its own mirror (all but 2 % of its vertices within 1 mm of a mirror) its own mirror again,
   each pair at the mean of the two. A side slit or a single strap is not one, and keeps each side's own;
3. draws the cloth under the hip line up by its height over the hem, so the hem's mean is where it was cut
   (`drapeOf(r, body)` gives the hem's height and the hip line), and the hip line stays.

On the editor level, every symmetric hang is mirrored again (no vertex past 1.3 mm), every hem is within 0.1 cm of
its length, the straight skirt's hem is its cut's again (108.1 cm against 108.7 below the vent's foot), and the
mini's front turns 42–44° at the spacings it is made at. Check 5's numbers are in the session's worklog.

A hang with no flare, cut straight down from the hips (the straight skirt), is no longer rest-draped (`drapeOf`):
the drape had nothing to shape there, and let fall from the seat its hem stood out past the hips, the teen's straight
skirt 1.034 of their girth against 1.020 as cut (Phase 5 holds a tight hang to 1.02). So the `drape` parameter applies
only while `flare` is over 0, a parameter's `when` taking a number's condition (`{ "above": 0 }`) beside a list of
values (ADR-0038): the Make section hides the drape on a straight skirt or a dress with no flare, and the parameters
check makes it on a flare a tenth over 0.
