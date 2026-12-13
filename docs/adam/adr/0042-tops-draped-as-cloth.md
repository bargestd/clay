# ADR-0042: A top is draped as cloth, with a stiffness; the hip hem 12 % longer

Status: accepted, 25 Nov 2026, after Kobina's notes on the tops in Adam. It replaces ADR-0036's first decision ("a
top hangs by its cut, not by physics") for the bodice block. The cut's hang (`HANG`, `HANG_SIDE`) stays: it is the
pattern the cloth falls from.

Reversible: the solver's numbers are named in `cloth.ts` (`CLOTH`, `BEND_SOFT`, `BEND_STIFF`), the pins and the torso's
ease in `make.ts` (`CARRY_GAP`, `CARRY_UP`, `TORSO_LIFT`), and the hem in `make.ts` (`HIP_HEM`). `drapeOf` returning no `cloth` for the bodice gives
back the tops as they were before.

## Context

Kobina, 25 Nov:

- "pls let the tops relax on the wearer. I've told you so many time but you don't";
- "by relax i mean obey gravity and flow around drape the wearer";
- "why does it have to be pre shaped instead of physics based?";
- "it always looks stupidly stiff";
- "also the default hem height (length) is too small make it 12% higher";
- "can you add a stiffness control to the garment and outfit settings?".

The tops were made by their cut alone (ADR-0036). A straight cut hangs from the chest, but it is still a shape drawn
round the body: it holds a cylinder below the chest, and the sleeves stand off the arms.

ADR-0036 had tried XPBD on tops and given up: it creased under the chest and caved 2.7 cm in at the sternum. Those
failures came from the solver, not from physics:

- its bending pulled each hinge's unsigned angle, which bends either way;
- it pinned too little, so the yoke fell and the torso buckled under the bust;
- it kept the cloth off the body at the whole clearance;
- it was solved in one order, so it came out lopsided.

## Decision

1. **A top is draped as cloth from its cut** (`cloth.ts` `drapeCloth`, called by `mesh.ts` `finish` when `drapeOf`
   gives `cloth`, for every bodice).
   - **The solver:** XPBD in small steps, 40 frames of 1/60 s at 8 steps each (`CLOTH`).
     - Each vertex weighs a third of its triangles' area times 0.18 kg/m².
     - Stretch is hard (2 passes).
     - Bending is each hinge's *signed* dihedral angle, pulled toward flat (Bridson, Marino and Fedkiw 2003). Its
       stiffness comes from the cloth's bending length c: B = c³ρg (Peirce's cantilever), and each hinge's
       k = B·3|e|²/A. A strip held flat droops within 10° of the 41.5° it should at twice c, at 8 and 16 mm spacing.
   - **Holding the cloth to its length:** geodesic tethers out from the pins, and a strain limit (1 %) walked out from
     them in the order of their distance. The moves they make are added to the previous position too, so they add no
     speed.
   - **Each point stays within 4 cm of where the cut put it.** Left free, a long sleeve crept 17 cm up the forearm
     into a bunch at the elbow.
   - **Contact with the body:** its tangent planes, taken once a frame from the push-out's own query
     (`body.deepestAll`), with friction (static 0.8, kinetic 0.5).
   - **Coming to rest:** the speed is capped at 1.5 m/s. The damping rises from 0.02 to 0.1 over the run's last half,
     so the cloth stops where its forces balance.
   - **Clearance:** a sleeve is held the garment's thickness nearer than its clearance (`clear − thick`), and
     `finish`'s push-out then takes it to the clearance. At the full clearance the sleeve, its stretch hard, was pushed
     out round the arm wider than it was cut, and slid down the arm into rings of creases.
   - **The front and back** fall 4 mm further out than the sleeves (`TORSO_LIFT`, the solver's `lift`): 1.5 mm past the
     clearance.
     - Fallen as near as the sleeves, they were moved out by the push-out one point at a time. On the muscular man
       that pulled single triangles past the strain gate: the men's hoodie 0.66 % of its area, the zip jacket 0.79 %.
       The men's beach shirt was 2.11 % inside the heavy man in the squat.
     - Lifted 2.5 mm (to the clearance), the zip jacket still strained 0.69 %. Lifted 4 mm, all three pass.
     - A stiffer cloth is worse here: the hoodie at stiffness 0.8 strains 1.39 %.
     - The lift deepens the shelf under the bust on the shaped cuts (Follow-ups).
   - **Symmetry:** when the cut is its own mirror (`mirrorOf`), the cloth is evened across x = 0 after every step.
     Solved in one order, a tee's back buckled into a diagonal fold over the seat on one side. Evened only at the end,
     that fold became a dent at the small of the back.
2. **What carries a top** (`make.ts` `carried`): every point that is pinned in place.
   - The yokes' top rows: the neckline and the shoulder seams.
   - The whole neck opening. Pinned only in part, a one-strap tank's back crumpled on the diagonal.
   - The yoke cloth that lies on skin facing up: within 4 mm of the clearance (`CARRY_GAP`), on a normal over 0.5 up
     (`CARRY_UP`). That is the tops of the shoulders. Below them, everything falls.
3. **Stiffness** (`stiffness`, 0 to 1, a bodice parameter; default 0.3).
   - It maps to the bending length c = 0.8 cm × 7.5^stiffness (`bendingLength`): 0 is 0.8 cm, a georgette; 0.3 is
     1.5 cm, a jersey; 0.5 is 2.2 cm, a shirting; 1 is 6 cm, a coating.
   - The recipes carry their fabric's stiffness (table below). They were tried on the adult references, front, sides,
     back and both three-quarters. Under 0.2 a fitted top folds into rings at the waist at our spacings; the
     one-shoulder blouse and the satin tank are set just over it. At 0.75 a jacket goes boxy and creases where the
     yoke's pins end; 0.55 hangs.
   - Make shows it in Drape and motion (`MakePanel.tsx`, `DRAPE_HINTS`).
   - The Outfit settings give each worn Bespoke top a Cloth section, with its own Stiffness and an "As made" button
     (`WardrobePanel.tsx` `clothItems`).
     - The value is stored on the outfit's item (`OutfitItem.stiffness`).
     - The wardrobe's driver makes that top again on the wearer, at that stiffness, once the slider has rested
       (`SLIDER_PAUSE`). This is the importer worker's `make`, as for a line's garment worn off its cut (ADR-0035).
     - It is the editor's alone: the game wears the packed garment.

   | Recipe | Fabric | Stiffness | c |
   | --- | --- | --- | --- |
   | women-blouse-oneshoulder | crepe georgette | 0.18 | 1.1 cm |
   | women-tank-thin | crepe satin | 0.22 | 1.2 cm |
   | the tees, the tanks, the vest | jersey | 0.3 (the default) | 1.5 cm |
   | men-beach-shirt | printed rayon | 0.35 | 1.6 cm |
   | the polos | waffle piqué | 0.4 | 1.8 cm |
   | women-blouse | terlenka | 0.45 | 2.0 cm |
   | the shirts, women-blouse-long, women-blouse-crop, the hoodies, unisex-jacket-zip | poplin, linen, fleece, scuba | 0.5 | 2.2 cm |
   | men-jacket-zip, women-jacket-zip | caban | 0.55 | 2.4 cm |

4. **The hip hem is 12 % longer.** Kobina said the default length was too short. A hip-length top's hem was at the
   middle of the waist and the crotch; it is now 1.12 times as far below the neck's base as that (`HIP_HEM`,
   `bodiceHemY`). It is still no lower than the longest hem allows above the crotch (`LONGEST_HEM`). A dress's or a
   onesie's bodice is joined at the waist, so it is unchanged.
5. **The zip's foot** (`parts.ts`) is placed at the highest point of the hem under the zip's width, not at the hem's
   point nearest the midline. A draped hem is not level, and the women's zip jacket threw "no cloth seen from the front".

## Consequences

- Every top is to be packed again. Each pack makes its levels from the draped surface, so the street's tops hang too.
  At this ADR the pack is held: Kobina tests first ("We can pack later").
  - Seven adult tops fail §14 and keep their old packed files: the men's V-neck tee, the unisex tee, V-neck, polo,
    vest and zip jacket, and the women's zip jacket.
  - The rest are packed draped.
  - The numbers are in the session's worklog (step 15).
- **A top takes longer to make.** These times are for the editor level on the adult reference, in Node:
  - the unisex tee 0.55 s, the thin tank 0.37 s, the men's hoodie 1.17 s, the jackets about 1.2 s;
  - in Adam, the unisex tee's editor level took 385–420 ms, and it was worn in 0.58 s after the first make.
- **Check 3's P3.4 fails for the tops.** It holds a Make remake to the slider's 300 ms. The men's hoodie was at 290 ms
  before the cloth. The gate stands; this is a known failure (Follow-ups).
- **Fewer steps is not the answer.** At 20 × 8 instead of 40 × 8, the tee moves 4 mm at p95 and 1.4 cm at most; at
  16 × 4 it moves 1.7 and 2.2 cm. The cloth has not come to rest at those counts.
- The game pays nothing at run time: the drape is in the packed garment.
- The skirts and dresses keep ADR-0036's rest drape in Rust (`drape.rs`).

## Follow-ups

- **The seven tops past §14's gates**, before they are packed. What is known:
  - **On the 80-year-old woman**, the unisex shaped cuts' strain is under her bust (the fit carries the cloth into
    her fold) and at the back hem over the cleft. The longer hem now crosses the cleft's top, and hangs past the torso
    region into the thighs' at the sides; a top binds neither.
  - **The fitter's midline band** (`bind.rs`) would bind cloth bridging the cleft to both sides. A top's template
    would need it, or its category the thighs. Both are in `registry.json`, compiled into the wasm, so this needs a
    wasm build.
  - **The sleeves held at the full clearance** pass the men's V-neck and the unisex zip jacket. Their look is not
    checked yet.
  - **The front and back 9 mm off the body** pass three tops on the 80-year-old woman, but fail the pose gate on
    three others.
- **The solver in Rust**, beside `drape.rs`. The crate and its wasm hold another session's uncommitted work, so the wasm
  can't be built from here now. It would be 2–3 times faster, which is still over the 300 ms for a hoodie.
- **The Make section's remake within the slider's pause.** Two ways:
  - wear the cut at once and the drape when it lands;
  - drape a coarser grid and carry its moves to every level. This is also one drape for every level, so the levels'
    folds agree.
- **The skirts and dresses on this solver**, in place of `drape.rs`'s unsigned bend.
- **What the cut still shows:**
  - the shelf under the bust on the shaped cuts (the women's, and the unisex hoodie and zip jacket): the cut's ring
    under the bust follows the body in under it, and the cloth steps in to meet it. The torso's lift deepens it. The
    cut's ring there wants to be no smaller than the bust above it;
  - a ridge at the armhole's seam in the three-quarter views;
  - the thin tank's straps standing off the shoulder in the three-quarter views.
- **The game wears the packed garment.** An outfit's stiffness is the editor's alone until the runtime can make a
  garment.
