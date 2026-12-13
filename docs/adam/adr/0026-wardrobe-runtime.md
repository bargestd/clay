# ADR-0026: The Wardrobe at runtime: a cached fit, skinned garments, the hide's records, the outfit's rules, the shoes' stance, the street dressed at pack time, and the hero's clothes

Status: accepted (Wardrobe Phase J), 22 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible in parts:

- the runtime is `src/human/wardrobe/runtime/` (the fitter, the worker, and the new `outfit.ts`, `heel.ts`,
  `dressed.ts`, `streetPalette.ts`, `hero.ts`);
- the street's pack is `tools/human/wardrobe/street_pack.mjs` (`public/data/v1/npc/human/dressed/`, git-ignored);
- the crowd's switch is `HumanQuality.humanWardrobe` (`src/human/quality.ts`), used by `apps/sandbox/crowd-bench.ts`;
- the wasm gains read-only accessors (`street_rest`, `corrective_ids`, `corrective_deltas`, `corrective_count`),
  `put_on` (J1's cache) and `hide_tuned` (the street's hide);
- the rig gains `setHeel` (`src/human/rig/controller.ts`) and the editor's poses stand in the shoes
  (`src/editor/human/pose.ts`);
- the hair's runtime takes the worn hat (`src/human/hair/runtime.ts setHat`).

Clay is not touched. The PROMPT names overrides of Clay files for this phase (`tools/npc/pack_models.py`,
`src/npc/assets.ts`, `src/npc/materials.ts`, `src/npc/hero.ts`, `wasm/accra-sim/src/ped.rs`). They replace Clay's
people and hero, which the PROMPT retires "in Clay only at integration (Adam Phase 12)", and Phase 12 waits for
Kobina's go-ahead. So the runtime here is complete and checked against Clay's own data. Writing those overrides is
integration's first step (below).

## Context

- **PROMPT §13 Phase J**, J1–J7: the worker's `fitOutfit` and its cache; skinned garments with the body's correctives;
  the hide hookup; the outfit API with partial re-fits and the minors' rules; the heel solver; the street packed per
  variant and outfit kind behind a `Quality` switch; the main character's clothes through the wardrobe with his ring
  edits kept.
- **Clay's rules (CLAUDE.md)**: performance first, the perf-gate, no extra draws on the street, the look-check from
  every side.
- **Kobina's answers**: prints at 1 in 40 men and 1 in 40 women, on the street path only (W15); no default African wear
  (casual, then formal, then traditional); hats "hide inside, keep below" (G5); Q4, always fit; Q7, tuck per garment;
  Q8, every character's Outfit keeps its rings.

## Decision

### J1: the fit and its cache

- **The fitter keeps each layer's fit by a key**: the body's DNA, the garment and the garments under it, and the tuck.
  The rings are applied after the fit and are not in the key.
- **A change re-fits the layer changed and those above it.** The layers below are put back on the stack from the cache
  (`WardrobeGarment.put_on`: the heights, the field and the lines, without fitting).
- **Measured** (Node, one thread, medians):
  - one garment at the editor level: 4.56 ms (§13.1: ≤ 8 ms);
  - an outfit of six: 24.91 ms (≤ 40 ms);
  - the near level: 1.12 ms a garment (≤ 1.5 ms);
  - the same outfit again: 0.79 ms, nothing fitted;
  - a re-fit from the cache is the same as a fresh fit, to 0 mm.

### J2: skinned garments

- **`Fitter.skinned(level)`** returns each garment as a skinned mesh in the street rest:
  - level 0, the editor: the full rig, 8 influences;
  - level 1, close people: the full rig, 4 influences;
  - level 2, the street: the street rig's 18 bones, 4 influences.
- **The correctives** of levels 0 and 1 are sparse morph targets: the cage's correctives carried to the cloth on this
  body (`corrective_ids` and `corrective_deltas`). Their weights are the body's own keys' weights, mirrored.
- **Checked**: posed by the body's bones and its keys' weights, they are the worker's pose to 0 mm (arms up, squat,
  stride: 4 to 10 keys active). The weights sum to 1 within 1.7e-7.

### J3: the hide

- **`Fitter.hide`** makes F1's rays from the garments as fitted on this body, rings and all, rather than reading each
  garment's mask as made on its reference.
- **`wardrobe_hide_records`**: a bit a garment for each base vertex, so what shows when one garment comes off is a bit
  test.
- **The heavy body**: 3268 triangles hidden. The packaged masks hide 3557, 2908 of them in both: the masks made on the
  references both miss skin and hide too much on a body unlike them.
- **The street's hide** (`hide_tuned`, `STREET_HIDE`) is tuned for people seen from metres off:
  - the cloth is met 2 cm farther than the template's hide distance;
  - the slit takes views within 45° of the skin's normal, where the editor's takes 80°;
  - inside a shoe, every foot vertex is covered (`footInShoe`).
  Skin left under cloth shows through on a walking crowd that has no correctives.

### J4: the outfit

- **`outfit.ts`** gives `wear(id, { tint, tucked })`, `remove(id)` and `list()`, under the outfit's rules (A3):
  - under 18 the base layer is always worn and can't be removed (W12);
  - a garment made for another age band is refused (W11);
  - a stacking slot holds one top and one bottom, and an attaching slot holds one garment;
  - wearing a garment where another is takes the other off.
- **A refused change** leaves the outfit as it was and says why.
- **`fit()`** goes through the fitter's cache, so a hat put on fits only the hat.

### J5: the shoes' stance

- **`Fitter.stance()`** measures the stance from the shoes as fitted, standing in the street rest:
  - G3's rocker over each shoe gives the foot's pitch;
  - the lift is what stands the balls' contacts on the floor the barefoot body stood on.
- **The shoes' street rest is bent at the balls** (`break_ball`) for that pitch, so the toes stay on the floor.
- **The toes bend back with the shoes** (`heel.ts` `heelToes`): on the full rig, each `toeN-1` is turned up by the
  foot's pitch, added to the Pose mode's own toe turns about the same axis. The editor's pose sends it with its extra
  turns, and the checks pose with it. Unbent, the bent shoes were 2.3 % into the toes in every pose. The street rig has
  no toe bones; there the foot is hidden inside the shoe (`footInShoe`).
- **The rig's `setHeel`, `heel.ts` `withHeel`**: each foot is turned by its pitch after the pose's own turn of it, and
  the hips are raised by the lift. The legs keep their shape. The editor's poses stand in the shoes worn.
- **A shoe made as one shell** (no sole piece) is anchored whole: the registry's footwear `anchored` gains `shell`.
- **Measured pitches and lifts**:

  | Shoe | Pitch | Lift |
  |---|---|---|
  | High heels | 27.9° | 66 mm |
  | Sneakers | 3.3° | 33 mm |
  | Air Max | −0.4° | 18 mm |

  Every adult shoe's lowest point is within 0.5 mm of the floor.
- **Each street variant records its shoes' stance** for the clip (J6). ped.rs applies it at integration.

### J6: the street

- **Made at pack time**: for each archetype variant (10) and each of Clay's outfit kinds the library can dress, 34 in
  all, one mesh a level and one draw, as the people program draws a variant (`street_pack.mjs`).
- **Near is "mesh"**:
  - the garments' near level is fitted on the variant and merged into the body's level mesh;
  - the body's triangles the outfit covers are removed (the street's hide: a triangle goes when its three corners are
    covered);
  - over §11.1's budget, garments are cut down by the reducer, the heaviest first;
  - a garment the reducer can't cut to its share is painted instead;
  - a hat is the last thing dropped.
- **Middle and far are "paint"**:
  - the body's own level mesh, each vertex taking the class of the outermost garment over it and pushed out to that
    garment's surface (within 6 cm);
  - no triangle is added, and the silhouette and the soles are kept;
  - the garments' own middle and far levels (40–200 triangles) can't cover a body.
- **Every variant is within the budgets**: near 5216–6980 triangles (7k), middle 1560 (1.6k), far 430 (450).
- **The vertices are ordered for the vertex cache** (Forsyth): ACMR 0.56–0.79, down from 1.2–1.5.
- **A vertex's colour class**: skin, the base layer's knit, then the tint slots' classes. Its identity row is carried
  from the body triangle under it (barycentrics), so the cloth moves with the skin.
- **A person's colours** come from Clay's own palettes by outfit kind (`streetPalette.ts`):
  - a print only on a print outfit, Clay's `print: true` kinds (ADR-0015: a print is a traditional garment's own,
    never put on a casual or formal one). `kindShares` gives the print kinds 1 in 40 of each sex and the rest Clay's
    shares. None is packed yet, so no one on the street wears a print. (Corrected in Phase K: Phase J first put the
    print flag on any top, 1 in 40, casual and formal included. The K4 review found it.)
  - the kind's hat on 1 in 3 (an optional part, collapsed in the shader);
  - a suit's jacket in its trousers' cloth.
- **The colours are four per-instance attributes and a skin uniform, not a palette texture.**
  - Two attributes carry the print and the hat as flags in their fourth channel.
  - The texture cost a fetch a vertex.
  - The varyings were cut from 7 extra floats to 5.
- **The bench** (`crowd_bench.mjs --dressed`, `docs/perf/2026-11-22-crowd-dressed.json`):
  - the same draws at every preset, and the same or fewer triangles (high 490,940 → 464,444);
  - the GPU time added is within the noise everywhere but ultra at 160×90 (+0.35 ms, noise 0.22).
- **Decision: `humanWardrobe: true` on every preset.** The sandbox shows the old and the new side by side by the switch.
  Clay's built and Sketchfab clothes retire at integration, after the gate passes there.

### J7: the hero

- **His outfit is an Outfit of the library's garments** (`hero.ts`): the cargo pants, the Air Max, the bucket hat, and
  the three shirts he wears in Clay (`settings.hero.shirt` chooses).
- **His ring edits (`settings.hero`) are carried onto the wardrobe's rings by what each ring is**:

  | His ring | Wardrobe ring |
  |---|---|
  | the pants' waist and feet | waist, ankles |
  | the tee's neck and waist | neck, hem |
  | the tee's sleeve ends | sleeve or cuff |
  | the hat's bottom | rim |
  | the shoes' openings | collars |

  - The numbers are the same nine or ten.
  - His rings with no wardrobe ring at their place are listed, not carried: the pants' hip, thigh, knee and shin; the
    tee's chest and belly; the hat's top; the shoes' front and middle. The wardrobe rings a garment only at its
    openings and as a whole.
- **Fitted on his body, the carried edits move each garment by more than 3 mm, with no refit.**
- **The plain tee on a hanger is left out, as Clay leaves it out.** It was made lying flat, so it imports as a sheet.

### The hair under a hat (G5, wired)

- **`Fitter.hatVolume()`** gives the worn hat's inside on this body: the crown's triangles (the brim left out), its rim
  loop, and the body's landmarks. It goes through `wardrobe_hat_volume`.
- **The worker posts it with every fit.** The editor's driver gives it to the hair (`setHat`), and the hair's fit
  applies "hide inside, keep below" (`hat.ts hatOverHair`):
  - a strand rooted over the rim plane is hidden;
  - a card point pressed under the rim is moved onto the hat's inside;
  - a hidden card point is pulled in to the crown's inside.
- **Seen in the editor**: with the rule on, an afro shows curls under the brim. Without it, curls come through it.

### The importer's fixes this phase

- **A bottom's seat.** The cargo pants rode 137 mm up with the waistband over the ribs. Their legs are near-cylinders
  round the body's, so the ICP couldn't read their height. A bottom's height is now set before the ICP:
  - trousers by their hems, 1 cm under the ankles;
  - any bottom's top no higher than the waist;
  - never through the floor.
  The ICP then moves it only across. Re-imported: the cargo pants lowered 191 mm, the cargo shorts 43 mm, the woven
  pant 76 mm. Each was seen front, side and back.
- **The girth is tried both before and after the ICP, and the nearer kept.** Phase I measured it only before. Its
  fixes were never run against Phase H's check, which then showed a regression: Phase H's tee, turned 20° and moved
  7 cm, was widened 24 % because it read as narrow on the side it had moved from, and ended 33 mm off.
  - Measured after the ICP alone, the slim cargo pants were turned a leg across the other.
  - So where the girth before the ICP widens, both orders run. The one whose cloth ends nearer the regions is kept
    (the median distance): the tee 10 mm against 46 mm, the cargo pants 25 mm against 44 mm.
  - Each is widened about its own band's middle.
  The tee is back to 2.18 mm, and the cargo pants were looked at again from front, side and back.
- **A hat's rim is its largest loop.** The Bucket Hat's aglets (4 cm round) had been named its rim. Loops under a
  quarter of the largest's girth are now dropped.
- **A hat sized by its opening.** Some hats' walls never wrap the head at the hat line: the Bucket Hat's crown is 6 cm
  deep, so at any scale the hat line cuts its brim. For these the opening is used instead, as Clay's hero pack places
  the same hat (`dress.py hat`):
  - the opening is made as wide and as deep as the head's largest section over the 5 cm above the hat line, plus the
    clearance and 1 cm of ease;
  - it is centred on the head (the ICP had centred the hat and its cord, the opening 4 cm behind the head's middle);
  - the crown is deepened, up to 1.6 times, to bring the opening down to the hat line.
  Without the ease, the elderly woman's crown strained past 0.5 over 1.09 % of it. Seen front, side and back:
  - the Bucket Hat sits down to the brow;
  - the Hats Pack cap and Cap 5 are sized by their walls, as before.
- **Hats sized by their walls** search the depth's scale apart from the width's (`hatAspect`, 0.8–1.4), as `dress.py`
  does.

### After the fit: the seats and the waist (1 Dec 2026)

Kobina: garments "look good in recipe form but when packed and applied in the outfit tab or uniform tab they go out of
shape". The fit moves each point to this body by itself. On a body unlike the one a garment was made on, three things it
should keep as made came apart. Three passes now run after `fit_under`, in `Fitter.fitOne`: the waist's line, the
seats, then the waist's stiff band (`cloth.ts`: `level`, `seat`, `stiffen`).

- **The seats.** The man's police shirt on Adam at sex 0.5 was pushed out of a body bigger than the man's. Its
  pockets, zip teeth and placket were already outside, so they were not pushed, and the shirt came up through them.
  - Each thin piece (`SEAT.thin`, 6 mm) lying on the cloth (`SEAT.share` of its points within `SEAT.near`) is put back
    over the cloth: its nearest point and its offset in that triangle's axes, as made.
  - A cargo pocket standing 13 mm off a leg keeps the fit's place.
- **The waist's line** (`WAIST`). The police field trousers on Adam at sex 0.5 had their waist and belt 1.5 cm
  higher at the hips than at the front and back. As made, the line is smooth and tilted.
  - The line is put back through its front and back as fitted. The tilt is the body's, fitted with weight cos² round
    the waist, because the sides are where bodies differ.
  - The sides go at their heights as made from there. The band under the line keeps its depths as made (the category's
    waistband and 3 cm), fading out over 8 cm below.
  - Each point slides up or down the fitted cloth, taking its radius at that angle and height (the main part's
    triangles sampled every 8 mm, in 10° by 1 cm cells; at 4 mm the result was the same and the pass
    took 1.3 ms more), so it stays outside what it was fitted over.
  - Another piece's point near the main part moves as the main's triangle under it moves. A rigid group moves by its
    points' mean.
  - Measured on the 44 adult bottoms and the 2 fixtures at sex 0, 0.5 and 1: the sides over the front and back went
    from up to 33 mm to 0–4 mm. The fixtures, 9 mm as made, keep 8–9 mm. No point near the waist ends under the skin.
    - Twice that check failed, and both were fixed. The top edge has no cloth above it: a man's trousers slid down a
      woman's hips kept their radius and went 3–7 mm into her. A woman's raised on a man's sides took the top row's
      radius and went into him. Where a point starts, the radius now comes from the cells that have some cloth. Where it
      lands, all four cells must have it.
- **The waist's stiff band.** The belt is the triangles of a material named for it. After the line, the belt was still
  37 mm deep at the back and 55 at the hips (made 45–47), and crumpled twice as much as made.
  - Its move from as made is smoothed over it (24 passes) and is never inward of where it was put. So it bridges the
    facets of the cloth under it rather than copying them.
  - What lies over it (its loops' tops, its buckle) is carried with it: wholly within 6 mm, fading out by 12 mm.
  - On Adam in the app, the belt is 44–47 mm deep and level. Its crumple as worn is p90 6° (made 5°, before 10°).
    These were measured before the radius fixes above. It was seen again after them, front, side and back.
- **What it costs.** It adds new crossings of the cloth with itself, against the fit alone: 17,726 → 20,803 over the
  set. The most are on the belted police trousers (field at sex 0.5: 529 → 621), where the belt is smoothed and its
  loops' feet are not. They don't show from front, side or back.
  - Time, in Node on one thread: 1.1–2.0 ms more per bottom. A bottom's fit is now 2.8–4.8 ms (§13.1: ≤ 8 ms).

## Consequences

- The runtime the game needs is here and checked, but nothing in Clay uses it yet. Integration (Adam Phase 12,
  on Kobina's go-ahead):
  - overrides `src/npc/assets.ts` and `src/npc/materials.ts` to load `dressed/` and the instance colours;
  - overrides `src/npc/hero.ts` to dress the hero through `hero.ts` and the fitter;
  - overrides `tools/npc/pack_models.py` to run `street_pack.mjs` in Clay's pack;
  - overrides `wasm/accra-sim/src/ped.rs` to apply the variants' stances in the clip, as it does kerb heights;
  - runs Clay's own bench and gate.
- **G4's `O_GLASSES`**, the procedural glasses in Clay's people program, is replaced at integration too: the runtime
  places imported eyewear (G4), but the part it replaces is in Clay.
- **Known faults, for Phase K**:
  - The hero's garments, and most of the library's bottoms and shoes, fail the QA on the extreme bodies (strain,
    penetration). The adult average passes.
  - Cap 5's visor isn't seen from the side.
  - The QA failures from Phase H stand. Neither H6 (every adult fixture passes or warns) nor H8 (every artist garment
    passes) holds: their extreme bodies are Phase K's matrix.
- **Phase H's and Phase I's checks are re-run with every later phase**, so a fix in one phase can't silently undo
  another's.
