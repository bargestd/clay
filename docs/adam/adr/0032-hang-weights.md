# ADR-0032: A hang's weights: the pelvis at the waist, both thighs below the hips, nothing below the knee

Status: accepted (Bespoke phase 5, P5.2), 24 Nov 2026. Decided in the phase as the work order asks ("the hang weight
rule, in its own ADR"); recorded here for Kobina's review.

Reversible: the rule runs only for a category the registry marks `hang` (`bottom.skirt`, `dress`), in the transfer
(`skin/hang.rs`, called from `transfer_skin`). Take the flag off and a skirt is weighted as any garment is, by the
body's weights under it, to the bit.

## Context

- **A hang stands off the legs.** A skirt or a dress's skirt hangs from a support ring at the waist. Below the hips it
  is the hull of both legs grown by the flare (P5.1): 3 to 30 cm off the skin at its hem.
- **The body's weights under it are wrong for it.** The transfer (ADR-0022's) gives each cloth vertex the weights of
  the skin nearest it. Below the hips that is one thigh or the other, so the hem's front and back middle went with
  whichever leg was nearer, and in a stride the hem parted between the legs and followed each into its own tube. Below
  the knee it is a shin, and a bent knee pulled the hem through the other leg. The garment-blocks decision (ADR-0028,
  D6) names the rule: the pelvis at the waist, a blend to both thighs by each point's side of the midline below the
  hips, a slit's panels on their own leg, and no weight below the knee.
- **What a linear skin does with a share.** Linear blend skinning puts a vertex with a share t of a turned bone on the
  chord between its unturned and turned places, not on the arc. Sitting or squatting, the thighs turn 90–110°; the
  chord of the lap's cloth with half a share runs through the raised thigh. A hang's front had to be all thigh or all
  pelvis, with a short blend.

## Decision

Each vertex of a hang (its rest position p on the reference, the landmarks hip.L/R, knee.L/R and crotch) is weighted:

1. **Its share of the rule** u = smoothstep over BAND (12 % of the hip-to-knee drop) each way of the hip line: above
   it the body's own weights (the waistband, the support ring), below it the rule. Between them the two are blended,
   (1 − u) of the body's and u of the rule's.
2. **The thighs' share of the rule**, by depth and drop (down = the way from the hip line to the knee, 0 to 1):
   - at the front, all of it FRONT_REACH (35 %) of the way down, smoothly: thigh = smoothstep(down / 0.35);
   - at the back, the square root of the way down: a seat's cloth by the groin goes partly with a raised thigh;
   - front and back told by the depth from the hips' (smoothly over FRONT_DEPTH, 10 cm);
   - all of it below the knee: **no weight below the knee**, so a shin never pulls the hem.
   The rest of it is the pelvis's (`root`).
3. **Between the thighs, by the side of the midline:** the left thigh's share is smoothstep((x + h) / 2h), x across
   from the crotch and h half the hips' width; the right's is the rest. A stride's stretch is spread round the front and
   the back, not left at the middle.
4. **A slit's panels on their own leg:** under a front or back slit's top, the blend gives way to a step (all of the
   leg on the vertex's side) over SLIT_FADE (10 % of the drop) under the top, on the slit's half of the ring (over 6 cm
   of depth). A side slit's panels are already each on one leg.

The rule's vertices have three bones (the root and both upper legs) below the band and are cut to four influences as
any garment's are. The same shares pin the drape (ADR-0034): what is above the hip line rides the body.

## Consequences

- **What it holds, as measured in Phase 5's check** (`checks/5.mjs`): on every skirt and dress, on the women's bodies,
  through the game's clips and the strides, both legs pass through the hem's loop once each and the same way round (the
  hem never splits between the legs, and no shin passes through it), and no vertex below the knee carries a shin's or
  a foot's weight. The numbers are in Phase 5's worklog.
- **What it costs:** a stiff hang. With all of the thighs below the knee and none of the shins, the hem goes where the
  thighs take it: a narrow hem stretches in a long stride, and a long hem stands off a bent knee. The drape (ADR-0034)
  then gives the hang its fall in the leg poses, as correctives.
- **The front profile's reason:** with a smooth (square-root) share at the front too, the A-line skirt's lap went
  inside the thighs sitting and squatting (the chord); with the front all thigh by a third of the way down, the lap
  rides the thighs.
- **Nothing per frame:** the weights are made at tool time and packed as any garment's.
- **Open:** a dress's hem by the ankle on a long stride: the thighs' turn carries it, and the back hem lifts with the
  back thigh. The game's clips stay within it (the worklog has the numbers).
