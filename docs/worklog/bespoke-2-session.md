# Bespoke Phase 2 session (23 Nov 2026)

Phase 2 (P2.1–P2.4) is about Bespoke's junctions: the shoulder and the crotch. The vest (a sleeveless bodice) and the
shorts are made with them, and the tee and trousers are remade. The matrix now includes the arms raised to 150° and
170°, squatting and sitting.

The vest met the done-when by its cut while the body's correctives were carried onto it as they were, but those
flapped its armhole at arms up. The shorts didn't: no rest shape gets them there. So a made garment now has
correctives of its own (ADR-0030). They are fitted at tool time by pushing the cloth out of the body over the keys'
poses and a hip-and-knee grid, packed flagged in the level's corrective list, and read by the runtime's Fitter. The
body's correctives, carried onto a made garment, are faded to the garment's own rule where its weights part from the
body's (the vest's armhole flapped 3 cm with them at arms up).

Looking at the vest's shoulder close up found the cloth folded back on itself in its back yoke, and measuring that on
every garment found the same in Phase 1's tee, under the arm (Phase 1's check didn't measure it). The check now does,
and nothing is folded. The street was repacked with the remade tee and benched. No dependency was added. Clay was only
read.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/junction.ts` | P2.1, P2.2 | The junctions' room. A sleeveless armhole's cut (4.5 cm below the armpit, 7 cm deep; 2 cm wider of the arm's root; its top 30 % in from the shoulder's tip toward the neck, 45 % deep), its loop's placement (`placeArmhole`: the strap laid on the skin over the shoulder, the rest moved out of the skin, the moves smoothed along the loop, in rounds), its foot rounded (`roundFoot`), its outline's corners rounded by arc length (`roundCorners`), and the gusset under the arm at rest (`underarmGusset`: the cloth 8 mm further off at the opening, fading over 7 cm). The room in motion is ADR-0030's |
| `src/human/wardrobe/bespoke/make.ts` | P2.1, P2.3 | The bodice takes the sleeveless armhole from `junction.ts`. Every armhole's loop is cleared of the skin before the yoke and the sleeve are hung from it (a sleeve's moved out level where the skin faces down). A yoke's and a sleeve cap's rows are laid on the skin with their moves smoothed along the row (`YOKE_SMOOTH`) |
| `src/human/wardrobe/bespoke/mesh.ts` | P2.1 | The cloth unfolded when the sheet is finished: where two triangles on an edge face apart past `UNFOLD` (150°), their corners are moved toward their neighbours' middle and out of the skin, a few rounds. `FOLD` (160°), the checks' measure of a fold |
| `wasm/accra-human/src/wardrobe/mod.rs` | ADR-0030 | `own_push`: the garment pushed out of the body in a pose, the move spread (over 4 cm, or three times the move when that is more), carried back to the street rest and shared among the keys the pose drives. `set_own_correctives` and `own_corrective_*`; the carried and own shapes kept apart and summed at `repose`; the own shapes packed flagged in a level's correctives. `wardrobe_key_turns`: each body key's pose. `set_correctives(4)`: the body's correctives carried across, faded to the garment's own by the body's rule where its weights part from the body's |
| `wasm/accra-human/src/wardrobe/skin/correctives.rs` | ADR-0030 | `merged` and `add`: sparse shapes summed key by key. `faded` and `FADE_FROM`/`FADE_TO` (5 mm, 2 cm): the carried shape or the rule's by how far the weights part |
| `wasm/accra-human/src/wardrobe/format.rs` | ADR-0030 | `OWN_CORRECTIVE`, the flag on a level corrective's id |
| `wasm/accra-human/src/pose.rs` | ADR-0030 | `inv3`, a 3 × 3 inverse (a vertex's blended turn undone). `Poser::parting`: how far two sets of weights put a vertex apart at each key's pose. `shapes_of` and `parting` skip a vertex none of whose bones the key moves (the same shapes, 18 → 7–13 ms a garment's repose) |
| `wasm/accra-human/src/wardrobe/skin/tests.rs` | ADR-0030 | `own_correctives_merge`, `carried_correctives_fade_where_the_weights_part` |
| `src/wasm/human/*` | ADR-0030 | The wasm rebuilt (`npm run wasm`) |
| `src/human/wardrobe/import/pipeline.ts` | ADR-0030 | `ownCorrectives` on a made garment's editor and close levels, on its reference: the keys' poses and the legs' grid, `OWN_CORRECTIVES`. A made garment's correctives made the faded way (`CORRECTIVES_MADE`, 4) before its own are fitted |
| `src/human/wardrobe/runtime/fitter.ts` | ADR-0030 | A packed garment's flagged correctives read when it is prepared, mapped to its cloth vertices, and given to the garment. A garment with a recipe has its correctives made the faded way |
| `src/human/wardrobe/format/types.ts` | ADR-0030 | The flag documented on `GarmentLod.correctives` |
| `docs/adam/adr/0030-garment-own-correctives.md` | ADR-0030 | The decision, what was measured before it, and what it costs |
| `tools/human/bespoke/recipes/unisex-{vest,shorts}.json` | P2.3 | The vest (scoop neck, no sleeve, hip hem, regular ease, shaped cut) and the shorts (knee length, straight leg, regular ease, mid rise), on the child, teen and adult |
| `tools/human/bespoke/look.mjs` | P2.4 | `PHASE=phase-2`: the vest and shorts' fixtures and partners; the posed rows (a top's arms raised to 150° and 170°, a bottom squatting and sitting, from the front, side and back, with the correctives; the body on the front tile and the pose on the side's, as a tile holds 13 characters) |
| `tools/human/bespoke/lib.mjs` | P2.1 | `MESH` (the check reads `FOLD`) |
| `tools/human/bespoke/checks/2.mjs` | all | The phase's check |
| `ATTRIBUTION.md` | P2.3 | The six new garments, CC0, ours |

## The check (`docs/adam/bespoke/phase-2/check.json`)

`node tools/human/bespoke/checks/2.mjs`: **24 of 24.** Six recipes on three bands, 18 garments.

- **P2.3, made and levelled:** all 18 through `compute` with their own levels. The editor levels are within budget:
  the vest 5,296–10,224 of 12,000, the shorts 6,720–9,760 of 10,000. The close and near levels are within the street's
  targets, 18 of 18 each. Near: the vest 456 against 469–549, the shorts 816–912 against 870–972.
- **P2.4, the done-when, every body of every band:**

  | Category | Poses | Rows | The worst |
  | --- | --- | --- | --- |
  | the vest (`top.sleeveless`) | arms up 150°, 170° | 13 | **0.96 %** (the elderly man) and **0.35 %** (the thin woman) |
  | the shorts (`bottom.shorts`) | squat, sitting | 13 | **1.87 %** and **1.33 %** (the heavy man) |
  | the trousers (`bottom.trousers`) | squat, sitting | 26 | 1.10 % (tight, the heavy woman) and 1.02 % (tight, the muscular woman) |

  The work order's "today" was 2.12–2.24 % for the vests and up to 3.94 % for the bottoms.
- **P2.4, the matrix against the fixtures (Phase K's rows), every row of every garment:**

  | Recipe | Child | Teen | Adult |
  | --- | --- | --- | --- |
  | vest | 1 of 1 (fixture 1) | 2 of 2 (1) | 10 of 10 (8) |
  | shorts | 1 of 1 (0) | 2 of 2 (1) | 10 of 10 (3) |
  | tee, crew | 1 of 1 (1) | 2 of 2 (2) | 10 of 10 (10) |
  | tee, V | 1 of 1 (1) | 2 of 2 (2) | 10 of 10 (10) |
  | trousers, loose | 1 of 1 (1) | 2 of 2 (1) | 10 of 10 (5) |
  | trousers, tight | 1 of 1 (1) | 2 of 2 (1) | 10 of 10 (5) |

  **78 of 78 rows whole under §14's gates, none worse.** The worst: at rest 0.00 %; over the poses 1.87 % (the shorts,
  the heavy man squatting); strain past 0.5 on 0.47 % of the area (the shorts, the heavy woman). The shorts' 1.87 % is
  the phase's thinnest margin.
- **ADR-0030:** every garment's own correctives fitted (10–34 keys, 644–4,470 vertices), packed flagged, and read
  back by the runtime's Fitter the same key by key, 18 of 18. Made again without them on the same bodies (the carried
  correctives faded as with them): the adult shorts' worst 2.93 % → **1.87 %**, whole 3 → 10 of 10; the adult vest's
  3.74 % → **0.96 %**, whole 2 → 10 of 10.
- **P2.1, P2.2, the mesh:** 18 of 18 closed and manifold; 63 of 63 openings simple loops of the outer surface. No corner
  past 45° but the V's point: the vest's armholes 35.5–39.8° at the sharpest, the shorts' legs 30.2–43.6°. **No edge
  of the outer surface folded past 160°** on any garment; the sharpest is 152.2°, the child's underarm seam (below).
- **P2.3, packed:** 18 of 18 read back the same by both sides, with `recipe.json` beside each.

## Found on the way

- **The strap's fin.** Grown with the hull, the vest's armhole top stood 3–5 cm above the shoulder. The shoulder seam,
  laid on the skin, rose to it as a fin at the strap's outer corner. The top is now 30 % of the way in from the
  shoulder's tip, and the loop's upper part is laid on the skin, blended in from 55 % of its height.
- **The foot.** Left open, the armhole's foot (a V for a sleeve to be sewn into) turned 70° under the arm. It is now
  rounded onto a parabola of radius 2 cm: about 36°. A Laplacian on its neighbours didn't move it.
- **A corner behind the armpit.** The teen's armhole turned 51–53° where the V's side met the hull. Cutting corners by
  the outline's own points (Chaikin's) rounded it over only those few millimetres. The outline is now rounded by arc
  length, over at least a sample and a half: the child's turned 48° at 1.3 cm and is now 39.8°.
- **The cloth folded back on itself** (two faces within 20° of lying on each other). Close up, the vest's back yoke
  showed dark creases. Measured on every garment:

  | Where | Edges past 150° before (the cloth and its inside) | Cause | Fix |
  | --- | --- | --- | --- |
  | the vest's back yoke beside the strap | teen 10, adult 24 (161–180°) | The yoke's top row turns a right angle at the neck's side. Laid on the skin less its row's own way, which is askew there, the point slid 10 mm out over the trapezius, past its neighbour | Each row's moves smoothed along the row before they are made |
  | the tee's underarm, behind the armpit (Phase 1's) | child 6, teen 8, adult 12 (151–177°) | The armhole's loop started 7–16 mm inside the body there. The finish pushed it out 23–26 mm, point by point, and the sleeve cap folded back over the back panel | Every armhole's loop cleared of the skin, as the vest's was, its moves smoothed and repeated (8 rounds) |
  | the child's V at its point | 8 (167–172°) | The two sides' faces squeezed together at the point | The unfold pass when the sheet is finished |

  Two clearings were tried and dropped. Out along the skin, the child's first points behind the foot fell to the torso's
  last ring and its yoke twisted there. Out sideways across the armhole's plane, the loop went into the arm (36 edges on
  the adult). A sleeve's armhole now moves out level where the skin faces down.

  What's left is the child's underarm seam at 150–152°. The sleeve's underside meets the torso's side there at about the
  angle the arm hangs off the body. It was looked at: it's the cloth's shape, and the measure of a fold is 160°.
- **The shorts' squat.** No rest shape did it; the own correctives did (ADR-0030, with what was measured before it).
- **A rest gusset at the crotch** (the cloth 1 cm further off at the fork): 1.64 % against 1.62 % without it. Dropped:
  P2.2's gusset is the own correctives.
- **The vest's armhole flapped about 3 cm at arms up** (seen on the posed sheets, inside the gate's numbers). The
  body's correctives were carried onto the vest through the cage, at each vertex's cage point, while the vest's skin
  weights are masked to the torso near the armhole and the body's there are the arm's: the shape the body needs to
  undo the arm's sweep, put on cloth that never swept, pushed it out. Mode 2 (each vertex's nearest skin point) was
  no better. A garment's correctives now have a mode 4: the carried shape where the garment's weights and the body's
  raw weights put a vertex within 5 mm of each other at the key's pose, the rule's own shape for the garment's weights
  (DQ − LBS) past 2 cm, smoothstep between. Made garments take it (the packer and the Fitter); imports and fixtures
  keep mode 1, and their vests flap more (Open). With it the vest's arms-up worst went 0.55 → 1.94 % until the own
  correctives were fitted again: they had been fitted over the flap.
- **Spikes after that refit.** `own_push` spread each move over a fixed 4 cm; a 3 cm move under the arm left a cliff
  at the reach. The reach now grows to three times the move when that is more: the vest 1.94 → 0.96 %.
- **The fade's cost at the runtime.** A garment's repose with mode 4 took 18 ms (the rule's shapes and the parting, on
  every vertex at every key). Skipping the vertices none of whose bones the key moves gives the same shapes in 7–13 ms
  (mode 1: about 2 ms). It is paid when a garment is fitted or its body changes in the editor, not in the frame; the
  street's people are dressed at pack time.
- **Tooling:** a wait with `pgrep -f` on a pattern in its own command line matched its own shell and never ended. A
  `( … ) &` inside a backgrounded command reported done at once and left its work running.

## The look (`docs/adam/bespoke/phase-2/look/<recipe>.png`)

`node tools/human/bespoke/look.mjs` with `PHASE=phase-2`: six sheets, each garment on every body of its band at rest
(front, side, back, and the middle and far levels), then posed: a top with the arms raised to 150° and 170°, a bottom
squatting and sitting, from the front, side and back with the correctives. Each sheet was looked at whole, then the
posed rows and the joins cropped and enlarged (the armholes, the yokes, the crotch, the seat, the hems).

- **At rest, every band:** whole, no skin through and nothing folded. The bust's bridge on the women reads as a soft
  crease under the bust, as in Phase 1.
- **The vest, arms up:** no flap. On the teens and adults the armhole's foot stands about 1 cm off the side at 150°,
  two small wings: the own correctives pushing the rim out of the lat, where without them it sits hidden inside it.
  A small crumple at the foot, and a spot of skin by the strap's front at the neck on some bodies.
- **The tee, arms up:** the muscular man shows skin through near the armpit (the own correctives are fitted on the
  reference only; with mode 1 it was worse). The rest whole.
- **The shorts and trousers, squatting:** a small grey poke at the crotch between the thighs on the heavy man and
  woman (the base layer; within the gate). Sitting: whole.
- **The child's shorts and trousers, the seat:** a band of saw-tooth creases of 30–43° across the seat, 4–7 cm above
  the crotch, 2–6 cm off the midline. It is Phase 1's trouser block's rings there, not the seat's dip (smoothing the
  dip didn't move it).
- **The heavy man's shorts at rest:** a small pucker at the front of the crotch and a dent at the hip's side.
- **The middle and far levels:** boxy, the shoulders squared; the far adult shorts show grey slivers at the front.
- **Against the fixtures:** the fixture vest's flaps at arms up are larger (mode 1).

## The street (`docs/adam/wardrobe/phase-j/street.json`)

`node tools/human/wardrobe/street_pack.mjs` with the remade garments: 34 dressed variants, none over budget, the
middle and far levels painted on all 34 as before. **The same draws:** no level changed mode. **Near triangles: 205
fewer in all.** The pack is 5.9 KB smaller (10,019 → 10,013 KB).

| Variants | Near triangles, Phase 1 → now | Why |
| --- | --- | --- |
| the teens' 4 in the tee (teen girl, teen boy) | 62–93 fewer each (teen boy tee-and-shorts 6,336 → 6,243) | the teen tee's near level, 848 → 784 |
| the children's 4 in the tee (girl, boy) | 25–26 more each (girl top-and-trousers 5,963 → 5,989; boy tee-and-shorts 6,125 → 6,150) | the tee's underarm, cleared of the skin, hides 25–26 fewer of the body's triangles; its near level is the same 640 |
| 6 of the adults' variants with the trousers | 1–2 more each | the trousers' inside taken out by 1–2 fewer |
| the rest (19) | the same | |

The most at the near level is still 6,988 (an adult; the budget 7,000). The minors' four sheets
(`phase-j/street-{girl,boy,teen-girl,teen-boy}.png`) were drawn again and looked at, the near columns enlarged: the tee
whole on each, no skin through it, nothing folded at the underarm at that distance; the middle and far levels as
before.

```
Perf: the street's tee remade (Bespoke P2: the armholes cleared, the yokes' rows smoothed, the cloth unfolded)
Scales with: the dressed variants at the near level (34; one draw a variant a level, as before); the crowd's people by preset, as before
Dressed crowd, Phase 1 -> now, the GPU's time a frame (crowd_bench.mjs --dressed, 3 rounds x 180 frames, Apple M3 Pro, headless Chromium, uncapped):
  high 160 x 90: 1.156 -> 1.158 ms        ultra 160 x 90: 1.096 -> 1.052 ms   (vertex-bound: the triangles' view)
  high 1280 x 720: 0.933 -> 1.005 ms      ultra 1280 x 720: 0.810 -> 1.010 ms (this run's spread 0.73 and 0.69 ms)
  low 0.757 -> 0.736 ms, medium 0.906 -> 0.906 ms (1280 x 720; neither draws the near garments' change)
Draws: the same at every preset (12, 19, 24, 23). Dressed triangles: high 463,603 -> 463,578, ultra 606,835 -> 606,893, low and medium the same
Main thread, worker: unchanged (the clothes are made at pack time). Download: the street pack 10,019 -> 10,013 KB
Bench flight: not run. The change is the street pack's data and the crowd page draws it; the crowd bench is its measure, as in Phases J, K and 1
Not measured: phones and the Low and Medium hardware; the two runs were not alternated (Phase 1's after against this run)
```

The fade (mode 4) changed nothing in the street: repacked with it, `street.json` came out byte for byte the same
(the street's people are dressed at the rest pose, where every corrective is zero). The bench above stands.

The triangles changed by under 0.01 % at High and Ultra. The vertex-bound views are level (within 0.05 ms). The
1280 × 720 views moved by less than this run's own spread (`docs/perf/2026-11-23-bespoke2-crowd-dressed.json`).

## Open

- **P2.1 and P2.2 as the work order words them.** The yokes are Phase 1's Coons patches laid on the skin (their moves
  now smoothed along the rows), not cut from the body's own surface. The gusset under the arm is the vest's lift at
  rest plus the own correctives in motion; the crotch's is the own correctives alone (a rest gusset measured neutral).
  `junction.ts` holds the armhole's pieces; the patches stay in `make.ts`.
- **ADR-0030** was decided in the phase to meet its done-when and is recorded for Kobina's review.
- The own correctives are fitted on the band's reference only. The heavy man squatting in the shorts is the worst row
  after (1.87 %, the phase's thinnest margin), and the muscular man's tee shows skin near the armpit with the arms up.
- The vest's foot keeps a point of about 36° (the parabola's), under the arm, and stands about 1 cm off the side at
  arms up on the teens and adults.
- The child's shorts' and trousers' seat creases (Phase 1's trouser block); the crotch's small poke squatting on the
  heavy bodies; the heavy man's front pucker at rest.
- **Imports and fixtures keep mode 1** and flap at the armhole more than the made vest. Moving them to mode 4 is for
  Phase K's matrix, which is theirs.
- The middle and far levels are boxy (Phase 1's levels; the street's own levels are painted).
- Mode 4 costs 7–13 ms a garment's repose in the editor against about 2 ms (not in the frame; the street's people are
  dressed at pack time).
- `phase-1/look/` shows the tees as Phase 1 made them, before the fold fixes; `phase-2/look/` has them now.
