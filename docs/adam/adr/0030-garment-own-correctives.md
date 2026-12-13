# ADR-0030: A made garment's own correctives: the room at its junctions in motion, fitted at tool time

Status: accepted (Bespoke phase 2), 23 Nov 2026. Decided in the phase to meet its done-when; recorded here for
Kobina's review.

Reversible: the own correctives are extra shapes on a garment's editor and close levels, flagged in the level's
corrective list. A garment packed without them, or a runtime that ignores the flag, poses as before. Turning them off
is `OWN_CORRECTIVES.passes = 0` in `src/human/wardrobe/import/pipeline.ts`.

## Context

- **Phase 2's done-when** (`docs/adam/bespoke/PROMPT.md`): vests with the arms raised and bottoms squatting and
  sitting within 2 % on every body, under §14's gates unchanged.
- **The vest met it by its cut** (P2.1): the armhole dropped 4.5 cm under the armpit and 2 cm wider of the arm's root,
  its top 30 % in from the shoulder's tip, and its cloth stood 8 mm further off at the opening, fading over 7 cm. Arms
  up went from 2.9–4.8 % to 1.2–1.7 %. That was with the body's correctives carried across as they were, which flapped
  its armhole at arms up (below); with them faded, the vest needs its own correctives as well (3.74 % without them).
- **The shorts did not.** The muscular man squatting stayed at 2.97 %, 3 of the 10 adults whole (the fixture shorts:
  3). The cloth inside was shallow (7 mm at the median, 17 mm at most), at the front of the hip's fold and the fork,
  and almost all of it inside its own region's skin (the torso's), not the thigh's. The cloth bridges the fold at
  rest, 13 mm off the skin at the median and up to 31 mm. It is bound to the skin in the crease, so when the thigh
  rises, the offset turns with the crease and goes into the belly above it.
- **What was measured and dropped:**
  - Standing the cloth further off at the fold (a rest-shape gusset): at 1 cm and 3 cm, 2.87 % and 3.03 %.
  - The fitted and loose templates: 3.14 % and 2.99 %.
  - Smoothing the weights across the crease: worse with every pass (8.0 % → 10.5 % at the street's level).
  - The other ways of making the correctives (`set_correctives`):
    - the garment's own DQ − LBS at the keys' strength: 4.22 %;
    - the body's shapes through each vertex's closest skin point: 3.24 %;
    - at full strength: 4.18 %.

    The body's correctives through the binding (ADR-0020's default, 2.97 %) were the best of them.
- **P5.3 needs the same thing**: the XPBD drape's differences "fitted as correctives keyed by the thigh angles,
  mirrored like the body's". A garment had no shapes of its own: its correctives are the body's, carried across by
  the binding again on every body (`repose`).

## Decision

### A garment's own correctives, beside the body's carried across

- **The shapes.** `WardrobeGarment` keeps two lists, one shape per body corrective key (Poser::keys):
  - `carried`: the body's shapes through the binding, made again on each body by `repose`, as before;
  - `own`: the garment's own, in the street rest, kept across bodies.

  `repose` sums them (`correctives::merged`), and the sum is what `pose` applies at the keys' weights and what the
  editor's morph targets are (J2).
- **The pack.** A level's corrective list (HGLD v1, unchanged) carries:
  - the reference's summed shapes, under the key's id, as before;
  - the own shapes, under the id with its top bit set (`format::OWN_CORRECTIVE`).

  The runtime's Fitter reads the flagged ones when it prepares a garment, maps them from render vertices to its cloth
  vertices, and gives them to the garment (`set_own_correctives`). Nothing else reads a level's correctives (Clay
  doesn't either: checked).

### Fitted at tool time by pushing the cloth out of the body

`own_push` (Rust, `wardrobe/mod.rs`) works in the pose the body and the rig were last given:

1. It poses the garment as the check does: the full rig, with the correctives.
2. It takes each vertex `contact::classify` calls inside (OWN or LINKED_CLEAR, the check's penetration) and moves it
   along its skin's normal to `margin` (2 mm) over the skin.
3. It spreads each move to the cloth around it, along the cloth's edges, within `reach` (4 cm, or three times the
   move's own length when that is more), fading as (1 − d/reach)². A vertex keeps the largest move that reaches it.
   With the reach fixed, a 2–3 cm move at the vest's armhole foot under a raised arm stood as a spike, and the adult
   vest's worst arms-up row was 1.94 %; grown with the move, 0.96 %.
4. It carries the move back to the street rest by the inverse of the vertex's blended turn.
5. It shares the move among the keys the pose drives: a_k / Σ a² of it to key k. That is the least change that gives
   the whole move at this pose (Σ a_k δ_k = δ).

The pipeline (`ownCorrectives`) runs it on a made garment's editor and close levels, on the band's reference only. It
samples these poses:

- each body key's own pose (the key's bone alone at its angle, as the body's correctives were made:
  `wardrobe_key_turns`);
- both legs together over hips at 45°, 90°, 110° and 130° by knees at 0°, 90° and 140° (the keys' angles and between
  them: a pose between two keys drives both, and the cloth there is neither key's alone).

Each pose is pushed until nothing is inside, at most 4 times, and the poses are gone over twice.

**A rigid part keeps none** (amended 26 Nov, Bespoke Phase 6's bodysuits): `ownCorrectives` drops the moves
`own_push` gave a rigid group's vertices (`clothOnly`; a hang's before its mirror too). A corrective moves each vertex
on its own, which would bend a rigid part. And a rigid part rides one bone whole (`skin::rigid`), so where bones blend
under it the street rest can leave it in the skin, where every key's pose finds it, and every key took the whole push
to clear it. A bodysuit's middle snap, on the crotch seam between the thighs, rode the right thigh, and the street rest
put it 7 mm into the left (the thigh's bone moves a point there about 7 mm in and 10 mm up, the blended skin 8 mm up).
Where one pose drives several keys (the arms raised, both shoulders'), the pushes added up and threw the whole snap
19 mm into the body. As 22-vertex discs the snaps hid this under the gate (the long bodysuit's worst pose 1.54 %); made
as sewn-through buttons of 114 vertices each, it was 3.99 % (the long one, the 2.5-year-old) and 4.63 % (the short
one, the 1-year-old). With the moves dropped they were 0.81 % and 1.07 % (the heavy 1-year-old sprinting), and with the
snaps made as closed press-stud caps of 50 vertices (`parts.ts snapCap`: the button's four hole pits left 32 edges
open, which check 6's closed mesh refused), 0.85 % and 0.71 %. Every other made garment with rigid parts came out the
same to the hundredth with the moves dropped (26 recipes, each of their bands: the shirts, polos, hoodies, zip
jackets, jeans, shorts, trousers, skirts and dresses with buttons, rivets or zips). The snap still sits in the skin at the street rest, which isn't gated: a rigid
part following the blend of the cloth it's sewn to would be the crate's change, for every rigid part.

**A bare armhole's arms, and its thin figure** (amended 28 Nov, the women's tanks). A made garment with an armhole
opening (`bareArmholes`: a tank's, a vest's, a bra's; its category's skin holds no arm bone) also samples both arms
swung forward together at 30° and 60° by elbows at 0°, 90° and 145° (`OWN_CORRECTIVES.arms`). It is pushed out of the
band's arm figures before the reference, as a hang is out of its figures (`ctx.armFigures`, `import_ctx.mjs
ARM_FIGURES`): the adult women's line's thin woman. A hang keeps its own poses and figures.

- **Why the arms.** The cloth keeps none of the arm's turn, and the arm hangs by the side within a centimetre or two
  of the armhole's foot. Swung forward, it passes through the cloth there, and no key covered that swing: the
  shoulder's keys are at 90° and 150°, and the check's elbows pose is 30° forward, the elbows at 140°. The women's
  tank's foot stood 6 mm into the thin woman's arm there (class 2, the arm's skin), its armhole bindings with it.
  The bindings (26 Nov, `parts.ts armBands`, 830 vertices an armhole, 45 % of the tank's vertices along 9 mm of its
  edge) made 0.61 % of the tank inside into 2.92 % (5.76 % the day they came). Sampled at 30° and 60°, 0.00 %; at
  20°, 40° and 60°, the 80-year-old was 1.71 %; with the elbows left straight, 1.84 %.
- **Why the thin woman.** With the arms up the skin before and behind the armpit rises through the cloth near the
  foot (class 1), and it rises further on the thin woman than on the average woman the push is made on: 1-3 mm in,
  2.32 % of the tank against 0.14 %. Pushed out of her as well, 0.94 % (a 4 mm margin instead of 2 mm met it too,
  1.25 %, but stands every garment's cloth further off in every pose).
- **Measured** (the importer's QA, each recipe's bands): the women's tank's worst pose at the adult band 2.92 % →
  0.98 % (the 80-year-old's elbows), the teen's 0.26 %; the one-shoulder tank's 3.05 % → 0.52 %; the strappy top's
  0.99 % → 0.53 %; the men's tank's elbows 1.28 % → 0.00 % (the teen's 0.54 % → 0.00 %), the rest the same; the bra's
  and the bikini top's elbows 0.13-0.17 % → 0.00 %. The vest's elbows came down on every band, and its arms up on the
  men stayed as they were (4.43 % on the average man, 3.49 % on the teen boy: the unisex line has no arm figure, and
  its trouble there is not the swing). No row got worse but the strappy top's squat on the thin woman, 0.44 % → 0.53 %.
  A women's tank takes about 38 s a band against 22 s. The rest shape is unchanged: correctives move the cloth in poses
  only.

### The body's correctives faded where the garment's weights part from the body's

A body corrective is what linear blending loses of the skin's dual-quaternion shape at a key, for the skin's own
weights. A made garment's weights are the body's under it, except where its category masks them: a vest's armhole has
no arm weights in it, and a pair of trousers' sides are held to their own leg. There, the body's offset carried across
is turned by the garment's bones, not the bones it was made for. At the arms up 150° the vest's armhole stood out in a
3 cm flap at its foot (the fixture vest's flaps were larger).

So a made garment's correctives are made a fourth way (`set_correctives(4)`, `correctives::faded`):

- At each key's pose, each vertex is posed by linear blending with its own weights and with the body's under it
  (`Poser::parting`).
- Where the two land within 5 mm of each other, the vertex takes the body's corrective through the binding, as before.
- Where they part by 2 cm or more, it takes its own by the body's rule (the dual quaternions less linear blending with
  its own weights, `Poser::shapes_of`). Between the two, it takes a blend of them (smoothstep).

The packer sets it for a made garment before the own correctives are fitted (`CORRECTIVES_MADE`), and the runtime's
Fitter sets it for any garment with a recipe. Imported garments and the fixtures keep the default (mode 1): the
flaps are theirs too, and moving them over is for the matrix of record (Phase K's) to measure.

### Why this and not more cut

- A gusset in a pattern gives cloth room to move where two tubes meet. A rest shape can only give room at rest.
- The squat's trouble is the offset turning into the belly. More offset at rest made it worse, measured both ways.
- The room has to be in the pose, which is what a corrective is.
- The vest's cut stays: it is the gusset under the arm at rest. The own correctives add the room in motion to every
  made garment.

## Consequences

- **The shorts**: 10 of 10 adults whole, against 3 without them (the fixture: 3). The worst row went 2.93 % → 1.87 %
  (squatting); sitting, 2.11 % → 1.33 %. All with the carried correctives faded.
- **The vest**: 10 of 10, against 2 without them (the fixture: 8). The worst went 3.74 % → 0.96 % (arms up 150°, the
  elderly man); arms up 170°, 1.57 % → 0.35 %. No flap.
- **The check of record** is `tools/human/bespoke/checks/2.mjs` (`docs/adam/bespoke/phase-2/check.json`), which
  also makes the adult vest and shorts without them, on the same bodies.
- **The fit is on the reference only.** The other bodies are the check's, not the fit's: the shapes are kept in the
  street rest and reach a heavier or more muscular body as they are. The worst row after is the heavy man squatting
  in the shorts (1.87 %), and the muscular man's tee shows skin near the armpit with the arms up (the look).
- **The vest's foot stands about 1 cm off the side** at arms up on the teens and adults: the own shapes push the rim
  out of the lat, where it sat hidden inside it.
- **The street is unchanged**: its levels use the street rig with no correctives (J6). The editor and close levels'
  files grow by the own shapes (a few thousand vertices a garment).
- **Fitting time**: about 34 key poses and 12 leg poses, twice, a level. Made with them, a garment takes 9–15 s at
  tool time against 2–8 s without (the adult shorts 12.0 against 2.9 s, the vest 8.7 against 2.4, the tee 10.7
  against 3.2, the trousers 15.4 against 7.9).
- **The fade at the runtime**: a made garment's `repose` takes 7–13 ms against about 2 ms in mode 1 (the rule's shapes
  and the parting at each key, on the vertices the key's bones move). It is paid when a garment is fitted or its body
  changes in the editor, not in the frame; the street's people are dressed at pack time, and the street came out byte
  for byte the same with it.
- **P5.3 builds on this**: the drape's differences become own shapes by the same sharing over the keys a pose drives.
