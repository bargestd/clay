# ADR-0043: Live cloth in the editor: every worn garment hangs, swings and blows the same way

Status: accepted, 25 Nov 2026, after Kobina's note on the Bespoke garments. It changes the Wardrobe's W8 ("no cloth
simulation in v1") and I7 ("nothing per frame beyond skinning") **for the editor only**: Adam simulates what the
character wears while the window shows it. The game is unchanged. Its garments keep their weights and correctives, and
the manifest's `simulation` field stays `none` (`bespoke/live-cloth.md` keeps what live cloth in the game would take).

Reversible: the Physics switch ("Cloth physics", in the Garment tab's Physics since the amendment below) turns it off, and the garments are drawn as fitted and skinned,
as before. The solver's numbers are named in `runtime/live.ts` (`LIVE`).

## Context

Kobina, 25 Nov:

> you've disgracefully have not been able to do simple draping, gravity, wrinkling, and wind physics on the garments you
> made recipes for. except for winkling, I expect you to create physics that work on all clothing the same way (hanging
> on the shoulders obeying wind) [...] this site has nice drape and wind physics, learn from it https://aatishb.com/drape/

The site's cloth has five parts:

- Verlet particles;
- distance constraints;
- pins;
- wind pushed along each triangle's normal;
- collision that projects points out of the obstacle, with friction.

Until now a garment moved only by its skinning (ADR-0032) and its tool-time correctives (ADR-0034). ADR-0042's drape
happens once, when a top is made.

## Decision

1. **One cloth for every garment** (`runtime/live.ts`, pure TypeScript), the site's way on a body:
   - **Particles and gravity.** The particles are the garment's welded cloth. Each weighs a third of its triangles' area
     times the fabric's areal density.
   - **Support.** The cloth is pinned where the body carries it: the support opening's band where it sits on the skin
     (a top's or a dress's neck, a bottom's waist), and cloth resting on skin that faces up (the shoulders). Nothing a
     garment is named or cut for.
   - **Stretch and bending.** Stretch is held per edge. Bending is XPBD on the signed dihedral angle, from the fabric's
     bending length (the stiffness, ADR-0042).
   - **Tethers.** Tethers to the carried points, and an envelope round the skinned garment.
   - **Struts** (`LIVE.strutAt`, 1 Dec 2026; Kobina: the shirts "hang long"). Three stretch passes a substep carry a
     pull only a few centimetres. A shirt hung about 3.5 % long below the belly, and its hem was 1–2 cm low in still
     air. The tethers didn't hold it: they are as long as the way along the cloth, which curves over the chest.
     - Each point near the skin (within `loose` as fitted) is held no farther than fitted from the points 4 and 12 cm
       back along its way to what carries it. In a pose, the limit is the skinned garment's length where that is longer.
     - Struts are left out where the cloth between turns more than 45°, so they never hold a fold or a curve from
       opening. With struts across them, a hood folded on the back and a maxi where the knee meets it shook.
     - Measured on the 28 captured garments, in still air at rest (the hem's lowest tenth after 4 s):
       - the police shirt's hem drop went from 8.2 to 2.2 mm, and the women's police shirts' from 12–15 to 3–4 mm;
       - the plain shirts went from 8–10 to 2.5 mm, the jeans from 11–18 to 3.5–5 mm, and the hoodies from 16–20 to
         8–10 mm.
     - Frames moving over 1 mm after 2 s, held at rest, arms and stride, fell from 600 to 332. The police shirts'
       and the field trousers' stride trembling (84–113 frames) is gone. The unisex hoodie in the arms pose went from 51
       to 113 frames, and the police GD shirt's stride from 14 to 59.
     - Each frame costs 3–8 % more.
   - **The support band's own nearest** (2 Dec 2026). The band was pinned within `bandNear` of the garment's nearest
     cloth to the skin. A waist over a tucked shirt lies off the skin all round: on the man 1 of the field trousers' 1,257
     points was held (3 on Adam), the waist slid, and one hem came down 22.6 mm (the other 4.9). It is now measured
     from the band's own nearest where that is farther out. 50 points are held all round and both hems drop 2.0 mm
     (Adam 1.9 and 2.0). Of the 28 captured garments, 25 are unchanged and the three hoodies' hems drop 1.2–2.9 mm
     less.
   - **Socks** (`LiveSpec.worn`, 2 Dec 2026). A sock's points (a material named sock) are carried by the leg, and the
     cloth within `onto` of them is held: the cuff holds the hem. Riding on the hem as a pocket does, the field trousers'
     sock swung out of the boot with it in a stride. The slack then blouses over the cuff when the knee bends. Held in a
     stride and at rest, the outfit settles on the man, the woman and Adam.
   - **Pieces that lie on another ride on it.** A pocket, a fly or a yoke rides on the cloth under it when half its
     points are within 1.5 cm of a larger piece's surface (its triangles, not its points). Measured to points, the men's
     jeans' back pockets (3 mm over a seat whose points are 4 cm apart) were simulated on their own and stood 7.7 cm
     off the seat in still air. Across the 74 packed garments this changes only the artist's classic jeans (a patch at
     the back waist) and zip-up hoodie (part of the hood and a drawstring).
   - **Air.** Each triangle feels the air's pressure along its normal and a little drag along it. The wind gusts and
     wanders. The wind is the hair's (its switch and speed), so hair and clothes blow together.
   - Shoes, hats, glasses and the base layer are not simulated.
2. **The body is met as it moves.** These rules are each from a failure measured in the walk clip:
   - **Moving planes.** Each point's plane on the skin moves from where the last step left the body to where this pose
     has it, substep by substep (`BodyCollider.was`). With the planes set at the frame's end, a stride's shin was
     2.5 cm "behind" the jeans and passed through them.
   - **Carried with the skin.** Snug cloth is carried a share of the skinned garment's move with no speed from it
     (`follow` 0.85 at the skin, none 8 cm off it). All of it is carried where a slow frame jumped the limb, measured
     per 60th of a second (`jumpFrom`, `jumpTo`). Friction is against the skin's own move.
   - **Stretch where the skinned garment stretches.** An edge may stretch where the skinned garment stretches it, up to
     35 % where the cloth is snug (`give`). A stride stretches a jeans' seat 15 %, but the skinned maxi tears between
     the legs.
   - **Body regions.** The hands meet no cloth. The arms meet only a sleeve's (the contract's regions, from the stage).
     A hand dragged a blouse's hem; an elbow flung a waist 10 cm in a frame.
   - **Inner layers.** A garment under another is kept under it (its ceiling): a blouse poked through a skirt.
   - **Outer layers.** A point over another garment keeps 2 mm off it (`over`, `gap`), all of it, what rides on its
     cloth too. What is under a point is looked for down its skin normal to the skin, 2 cm a step, not only within 2 cm
     of the point (27 Nov). A teen's tee hung 2.5 cm off the jeans' fly as fitted, out of that reach, and the cloth
     sank onto the fly and through its button and tab. Its triangles are kept off it too, not only its points: a point
     comes in no nearer than the least room there is at it and at the middles of its triangles and edges, as made
     (27 Nov). A teen's sweatshirt, its cloth coarse beside its rib bands (5 cm triangles over the shoulder), sank to
     2 mm over the tee at its points, and the flat triangles between them came 5 mm through the tee's rounder
     shoulder. The garment under it is kept under those middles as well as under the points.
3. **In workers, stepped with the page** (`runtime/liveWorker.ts`, `wardrobe/live.ts`):
   - **Workers.** Up to four workers, each making the whole outfit and stepping its share of the garments.
   - **Poses.** The driver sends each pose's body and skinned garments.
   - **Steps.** The window's loop asks for a step when the last one is back. A slow frame (up to a 20th of a second) is
     stepped in parts, each a share of the move to the pose.
   - **Sleep.** The cloth sleeps when nothing has moved for half a second in still air. With the wind off or at 0 it
     sleeps 2.5 s after the last pose or change, whatever still trembles (`LIVE.sleepAfter`), and the same pose sent
     again doesn't wake it (`LIVE.samePose`). Asleep, nothing is stepped: the window's loop asks for no step until a
     pose, the wind or a setting wakes it. Kobina, 29 Nov: the clothes "waver" with the wind off, and "NOTHING should
     run when it's not needed".
   - **The solver's arguments.** Held in a pose, three of the solver's rules fought each other and kept the cloth from
     ever resting:
     - *A crease.* The police trousers' crotch was thrown 4.7 mm between the two inner thighs five times a second. A
       point between two skins turned more than 60° apart (`LIVE.facing` 0.5, was 0: only skins facing each other)
       keeps its plane.
     - *Stretch against bending.* The stretch passes went forward, back, forward, begun the other way each substep, so
       the two orders met the bending halfway in two places and the cloth went from one to the other: a maxi's hem 2 to
       4 mm a frame. They go the same way every substep.
     - *Speed carried on.* Settled, the cloth kept 2 % of its speed a second, so what one rule pushed and another pushed
       back carried on round: the police trousers' ankle went round 1 mm a frame, four frames a round. Settled for good
       (`settleAfter` + `settleOver`), no speed is kept.
     - *Tested* (`tools/human/wardrobe/live_still.mjs`, captured by `live_capture.mjs`): the 115 adult garments,
       each held at rest, arms out and mid-stride, 6 s with no wind and the hard stop off. Before, 22 of the 345 never
       slept and the last slept at 4.55 s. Now all of them sleep by their own tests, the last at 2.88 s. Stepped on
       past its sleep (the editor doesn't), a point in 14 of them still moves 1 to 3.6 mm: a skirt's hem pulled taut
       over the back calf mid-stride (its stretch drawing it 2 cm into the leg each pass, the body putting it back), or
       a point moved once to a nearer skin vertex. A walk (`--walk`, 14 garments) is no worse: its jitter and the
       points inside the skin as before, and held after it every garment sleeps (before, four never did). In the
       editor, asleep, no step is asked for; the wind on at 0 leaves it asleep.
   - **Another outfit's pose.** A pose asked for before the outfit was fitted anew comes back with the garments before;
     its guides, not the outfit's lengths, are dropped (`LiveCloth.pose`).
4. **The body is drawn with its cloth** (`stage.ts` `holdPoses`, `release`):
   - **The lag.** A pose's cloth is ready two or three frames after the pose: its garments are posed in the wardrobe's
     worker, then stepped in the cloth's. The body drawn at once ran ahead of its clothes: a walk's chest and hips
     showed through the tee and the jeans a frame in two.
   - **The hold.** While the live cloth draws, the stage holds each pose and draws it when the cloth's frame for it is
     in. The garments it doesn't simulate (shoes) are drawn with it.
   - **The limits.** A pose held longer than 250 ms is drawn anyway. More than eight held: the oldest is drawn.
5. **The Outfit's Physics section** (Wardrobe panel; moved to the Garment tab's own Physics and the status bar by the
   amendment below):
   - Cloth physics (on at first), Wind and Wind speed;
   - Drape again (the cloth back as fitted, to fall again);
   - a line with the state, the points simulated and a worker's time a 60th of a second.

## Consequences

**The walk clip, headless.** Measured by `walk.mjs` in the session's scratchpad, after a second's settling:

- **How it's measured.** An edge "opens" by its length past the larger of its rest length and the skinned garment's
  (that one capped at 1.35 times the rest). "Through" is how far the body is inside the cloth, the arms and hands left
  out.
- **At 60 frames a second:**
  - tee and jeans: 2.8 cm and 2.9–4.2 cm;
  - blouse and A-line skirt: 4.0 cm and 3.4 cm;
  - hoodie and jeans: 2.3 cm and 4.0 cm;
  - the maxi dress: 3.3 cm open, 1.8 cm through, over 6 s.
- **At 30 frames a second** (the browser pane when hidden):
  - tee and jeans: 2.9 cm and 3.3 cm open, 2.0 cm and 1.7 cm through;
  - the maxi: 8.3 cm open at the hem's sides, 2.5 cm through at the shin.

**In Adam.** Measured on the 30-year-old woman walking, with the pane hidden at about 28 frames a second:

- **The tee and jeans.**
  - Edges open 2.5 cm at most on the tee and 4.8 cm on the jeans; the seams hold to 0.1 cm.
  - The body is inside by 2.1 cm at most on the tee (3 points, under the arm) and 2.7 cm on the jeans (8 points, the
    foot at the hem).
  - A worker takes 7 ms per 60th of a second.
- **The views.**
  - Tee and jeans: front, side and back clean.
  - Blouse and A-line skirt: the skirt swings out from the forward knee and trails behind.
  - The maxi hangs to the floor and its hem flows round the feet.

**What it costs and changes.**

- **Latency.** While the cloth draws, the body is two or three frames behind its pose. At a clip's start the body stands
  still for those frames.
- **The game pays nothing.** None of this is in the runtime's frame loop.

## Amended 26 Nov 2026: the Physics tab, the cloth's weight and wrinkles, the wind in the status bar, pins by hand

Kobina's: "where does the wind speed come from. what about cloth stiffness and weight and wrinkle (even when there's
no wind) settings"; "make a new c tab in the garment d tab for these settings so they're not repeated"; "add a wind
toggle (and its current speed value ...) to the status bar"; "I see that you placed pins for the draping. I should be
able to do same. add tools and settings for that to the new tab".

1. **The Garment tab's Physics** (`WardrobePanel.tsx` `PhysicsView`, `garmentTab.ts` `chosen`), beside the Outfit
   settings, the Fit and the Garment. It holds every worn garment's cloth once, so the Outfit settings and Make no
   longer repeat it (the Outfit's Physics section and a worn top's Stiffness went; Make's Stiffness moved here). Each
   worn garment has:
   - **Stiffness**, 0 to 1 (the bending length, as ADR-0042's), every garment's now, not only a Bespoke top's.
   - **Weight**, 40 to 800 g/m² (`WEIGHT_RANGE`). Each fabric has its own (`fabrics.ts` `clothOfFabric`: a group's,
     an entry's own over it), and an item's own weight over that.
   - **Wrinkles**, 0 to 2.
   - **As made**, back to the fabric's.

   The item keeps `stiffness`, `weight` and `wrinkles` (`contract.ts` `OutfitItem`); the garment in hand keeps them in
   `useMadeCloth`, for the session. A change of stiffness or weight re-weights the cloth where it hangs
   (`LiveOutfit.tune`: the masses by the old weight over the new, the bending by B = c³ρg), with no remake.
2. **Wrinkles without wind** (`wrinkles.ts`, `view.ts`). They are the cloth's squeeze, drawn in its shading, not more
   triangles:
   - **The squeeze.** Each frame, each vertex's squeeze is measured from its triangles' deformation against the fit:
     the least principal stretch and its direction on the cloth.
   - **The ridges.** The shader draws ridges across that direction: four sets 45° apart, broken by noise. Their
     spacing comes from the stiffness, and their depth from the squeeze, with a little everywhere.
   - **The folds.** A made garment's folds at the joints (`detail.ts` `foldScale`) follow the same setting.
3. **The wind in the status bar** (`WindControl.tsx`): a Wind check box (Kobina: "add a checkbox to the wind
   toggle") and its speed in m/s, looking like a field. A click
   opens a drop-up with a slider from 1 to 8 m/s, the Beaufort name, and Reset. It is still the hair's wind
   (`useHairLook`), and the Hair's Look tab no longer repeats it.
4. **Pins by hand** (`pins.ts`; `runtime/live.ts` `LiveSpec.carry`, `pins`, `unpins`; `contract.ts` `GarmentPin`):
   - **The pin tool.** The Pins group sets Off, Pin or Unpin, the pin's size (1 to 15 cm) and Show pins. The pins
     show as dots: light blue where the rules carry the cloth, orange where it is pinned by hand.
   - **Pinning.** With Pin, a click on a garment pins its cloth there. It is carried with the body as the rules' points
     are, and the cloth is made again to fall from it.
   - **Unpinning.** With Unpin, a click takes away the hand pins it touches. Elsewhere it frees the cloth the rules
     carry there (a pin marked `off`).
   - **How a pin is kept.** A pin is stored by its UVs and a radius, so it stays put through a refit or on another
     body. It takes every point within its radius on the garment as fitted, which catches both panels at a seam.
   - **The rules.** Each garment has two switches: "At its neckline" (or waistband), which carries the opening's band,
     and "Where it rests on the body", which carries cloth lying on skin that faces up. With nothing carrying it, a
     garment is held at a few points of its top.
   - **Where it's kept.** A change of pins or rules makes the cloth again (a `pinKey` in the driver). The outfit item
     keeps `pins` and `carry`. The garment in hand keeps them in `useMadeCloth`, and Make's Save keeps them with it
     (5).
5. **Saved with the garment** (Kobina: "Yes, save them"). Make's Save keeps the garment in hand's cloth in its recipe
   (`recipe.ts` `Recipe.cloth`, `RecipeCloth`):
   - **What is kept.** Its weight, its wrinkles, the rules turned off and its pins. Its stiffness is kept too, unless
     it is a top's, which is its params' `stiffness`, since it shapes the drape.
   - **Checked.** `validateRecipe` holds every value to the Physics tab's ranges. The fit and the packing don't read
     it.
   - **Listed.** The manifest keeps the whole recipe. The library's index keeps `recipe.cloth` beside the block and
     the params (`library_files.mjs` `index`, `library.ts` `libraryOf`).
   - **Worn.** A garment worn from the Outfit starts from it, over its fabric's. A fabric picked in the outfit is that
     fabric's stiffness and weight again. The item's own settings are kept over it:
     - only where they differ from it;
     - pins as `[]` when the saved ones are taken away;
     - rules as both switches when one is turned back on.

     As made (the stiffness, weight and wrinkles) and As saved (the rules and pins) return to it.
   - **Opened again.** A saved recipe opened in Make puts its cloth back in hand.
6. **Undo** (Kobina: "I can't seem to undo/redo", and "I can't set brush size"):
   - **A drag is one step.** A slider or scrub field opens an undo step as its drag starts. The worn garments'
     Stiffness, Weight and Wrinkles, and the Outfit's Weave size, now write into that step (`model.ts` `commit`'s
     `step`, `keep`'s). Before, each move of the drag was a step of its own, so an undo took back a sliver.
   - **The garment in Make undoes** (Kobina: "Yes, do it", for its shape too). Clay's undo puts back the editor's rows,
     and Make's garment lived only in its own stores: its recipe (`useMake`) and its cloth (`useMadeCloth`). Both are now
     kept in the humans row too, as its `making`, which Save leaves out (`model.ts` `META`, `making.ts`). An undo or a
     redo puts the garment in hand back as it was then: its shape and its cloth are remade together, or it is taken off
     if nothing was in hand.
     - **One step each:** starting a garment ("Make: …"), each select, toggle and button, each pick in a fabric picker,
       each click of the pin tool, and Take it off.
     - **One step per drag:** a slider's drag, a handle's drag in the picture (opened by its first move,
       `editHandles`), and a colour picker's drag (its changes coalesced while it keeps changing).
     - Each step is named for what it changed (for example, "Shirt, short sleeve: hem length").
     - A step from before a Save keeps the saved id and name.
   - **The pin's size is the tool's.** Its field makes no undo step, as Clay's brushes' sizes don't. While pinning, [
     makes the pin smaller and ] larger (a fifth and a quarter, on the half centimetre), and the ring follows at once
     (`pins.ts` `pinSizeStep`).

## Also fixed, 26 Nov 2026: a shirt's collar crumpled in still air

The collar session's report: with Physics on, a Spread, Cutaway or Club collar's stand and the leaves' front edges
crumpled into shards within two seconds. With Physics off they were clean.

- **The cause.** The stand is its own piece, sewn to the neckline. Only the band rule held it: points within 2.5 cm of
  the neck opening and near the skin, 60 of its 828. Under the chin, its front is off the skin, so it was free cloth.
  It sagged 23 mm in still air. The leaves and the placket ride on it, so they moved 31 mm and crumpled.
- **The fix** (`runtime/live.ts`, `LIVE.collar`). A piece other than the largest that meets the support opening
  (within 8 mm) and lies all within 7 cm of it is an interfaced band: a collar's stand, or a waistband made apart. It
  is carried whole, like the band, under the same "At its neckline" or waistband switch.
  - It is found by distance, not by its stitches: the support's nearest other piece was the placket, which rides.
- **What it changes.**
  - On the long shirt with a Spread collar, its riders move 0.6 mm at most.
  - The long and short shirts made in Make have 147 more points carried: their stands. Nothing else moves
    differently.
  - These come out the same to the number in still air, made in Make: the polo, jeans, chino shorts, denim skirt,
    hoodie and tee.
  - So do the packed library outfits: polo and jeans, short shirt and chinos, hoodie and denim skirt, blouse and
    loose trousers, the knee dress, tee and zip jacket.
- **Looked at in Adam.** Spread front, side and back; Cutaway, Club and Point in the wind; Spread through the walk.

## Follow-ups

- **Garments saved before 26 Nov** have no `cloth`. They start from their fabric's until saved again from Make.

- **The maxi on a slow page.** At 30 frames a second, the knee and shin come through the front by up to 2.5 cm on some
  frames, and the hem's sides open to 8 cm. At 60 it is 1.8 cm and 3.3 cm. Searching the skin from elsewhere was tried
  and did not help.
- **The jeans' hems** bunch on the feet mid-stride.
- **The arms pass through a tee's sides** by up to 2 cm: the arms meet only sleeves, so a hand can't drag a hem.
- **Live cloth in the game**, if wanted, is `bespoke/live-cloth.md`'s plan, with its own perf gate.
