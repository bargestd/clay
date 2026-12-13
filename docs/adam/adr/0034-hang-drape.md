# ADR-0034: A hang's drape at tool time, kept as its own correctives

Status: accepted (Bespoke phase 5, P5.3), 24 Nov 2026. Decided in the phase as the work order asks ("the XPBD drape
… in its own ADR"); recorded here for Kobina's review.

Reversible: the drape runs only for a garment whose category the registry marks `hang` (`bottom.skirt`, `dress`), at
tool time, in `ownCorrectives` (`src/human/wardrobe/import/pipeline.ts`). What it leaves is ADR-0030's own correctives,
flagged in the level's corrective list. A hang packed without them, or a runtime that ignores the flag, poses by its
weights alone (ADR-0032). Nothing is simulated in the game: W8 and I7 stand (P5.4, `docs/adam/bespoke/live-cloth.md`).

## Context

- **A hang skinned into a pose stands where its weights put it.** ADR-0032 weights a hang's cloth below the hips to
  both thighs by its side of the midline and gives the knee and the shin nothing. Squatting, the lap's front turns up
  with the thighs into a flap over the knees; striding, the panels stand where the thighs' blend puts them, and in a
  deep stride the cloth's middle front is inside the forward thigh. Linear skinning can't drape: a cloth that should
  fall from a raised knee has no bone to fall by.
- **P5.3 names the fix:** an XPBD drape of our own in the crate, with small steps, distance and bending constraints,
  tethers to the support ring, collision through the kernel's signed distance, each point's max distance from its
  skinned place taken from the block's ease. It runs at tool time over sampled hip and knee poses, and the
  differences are fitted as correctives keyed by the thigh angles, mirrored like the body's.
- **ADR-0030 gave a made garment its own correctives**, one shape a body key (the full rig's pose-space keys, tent
  activations, additive across the joints), added to the body's carried across. The runtime applies them on the full
  rig (the editor and the close characters, `Fitter.pose(M, 2)`); the street's rig (J6) has none.
- **The done-when** (`docs/adam/bespoke/PROMPT.md` P5): every length passes the matrix and the game's walk, run,
  stop and turn clips; the hem never splits between the legs or passes through a shin; a full-length hem clears the
  floor in flat shoes and in 8 cm heels; a tight dress strides without failing the strain gate.

## Decision

### 1. The drape (`wasm/accra-human/src/wardrobe/drape.rs`)

An XPBD solver (Macklin et al. 2019, "Small steps in physics simulation": SUBSTEPS 8 a frame of 1/60 s, one pass of
the constraints each), on the hang's cloth from the skinned cloth, under gravity, against the posed body:

1. **stretch:** every edge at its rest length, hard;
2. **bending:** the far corners of each pair of triangles at their rest distance, soft (BEND_COMPLIANCE 2e-5);
3. **the two layers:** each vertex tied to the other layer's within LAYER (4 mm) at rest;
4. **tethers** (Kim et al. 2012): each free vertex no further from its nearest pinned one than at rest;
5. **the skinned place:** each free vertex within its `max` of where the skinning put it, `max` = MAX_PER_HEIGHT (3) ×
   its height over the body at rest (what the block's ease and flare stood it off by), at least MAX_MIN (3 cm);
6. **the body:** each free vertex CLEAR (4 mm) off the plane of its nearest skin point, found once a frame within
   REACH (6 cm), last, so the cloth ends outside; its speed held to a third of REACH a frame, so no point passes
   through a thigh between two looks.

The support (the vertices ADR-0032's rule leaves on the body's weights: a skirt's waistband, a dress's bodice) is
pinned where the skinning puts it.

- **Friction:** cloth on skin keeps its tangential move against the push out of the body while that move is within
  MU_STATIC (0.8) of the push, and loses MU_KINETIC (0.5) of the push from it past that. Without it the lap's cloth
  slid off the thighs in a sitting pose and the hem stood on the floor.
- **Riding:** between frames the cloth is carried by its skinned place's move: in full within RIDE (3 cm) of it, not
  at all past twice that, and in full wherever it touches the body. Cloth that has fallen from its place (a hem
  hanging from a raised knee) isn't carried through the leg with it; cloth on a thigh moves with the thigh.

### 2. Where it runs: a sweep to each pose

Each sampled pose that turns a leg is reached from the rest in OWN_DRAPE.steps (15) steps, each bone's turn a share of
its angle, OWN_DRAPE.frames (2) frames solved at each step and OWN_DRAPE.settle (30) more at the pose. A drape from the
skinned cloth in one go starts from cloth already inside the thighs and pushes it out the wrong side; the sweep lets the
cloth be carried and pushed as the leg rises.

The poses: ADR-0030's (each body key's alone; both legs together over hip 45°, 90°, 110°, 130° and knee 0°, 90°,
140°), a hang's knees between the keys too (45°, 115°), its strides (one thigh 20°, 35°, 55° forward, the other back by
half with its knee bent by 0.6 of it), each leg kicked back (the thigh 10° back, the knee at 45°, 60°, 90° and 120°)
and a running stride (one thigh 60° forward with its knee at 90°, the other kicked back at 120°), each way round.

The kicks at 45° and 60° are a walk's trailing leg. The knee's key is at 90°, and a tent puts half its shape at 45°,
but the foot is already 0.7 of its 90° way back there (the shin turns on a circle): fitted from 90° and 120° alone,
the key's shape left the back panel in front of a walking foot (the full-length skirt's foot through its back in a
third of the walk's frames), and the push can't see cloth the leg has passed right through.

It runs on the band's fullest figure (the heavy woman), the garment refitted there (ADR-0033): her thighs are where a
hang is most often inside, and a drape made there clears the thinner figures, which the reference's thighs do not.

**A tight cut isn't draped** (`hangDrapeOf`, `ImportOptions.hangDrape`: a dress whose fit is `tight`). Its cloth rides
the thighs, with nothing to fall: the drape only folded its lap where a thigh rose, and those folds, fitted to the keys
and met halfway in a walk, crumpled the front into a bow of strained cloth (the bodycon's hang 8–20 % past §14's
strain in the walks' frames with the drape, 0.3–3 % with no correctives). Its own correctives are the push's alone, as
trousers' are.

### 3. The fit: least squares over the keys, smoothed

Each draped pose's cloth less its skinned cloth (carried back to the street rest by each vertex's blended turn) is one
equation of the keys' shapes: Σₖ aₖ δₖ = d, aₖ the pose's activations. The shapes are solved by ridge least squares
over every pose (OWN_DRAPE.ridge 0.05), vertex by vertex. Then each key's shape is smoothed over OWN_DRAPE.smooth (5 cm)
of the cloth by Jacobi passes, half its own and half its neighbours' mean, the support held at zero: a key's share of
several poses' folds is crumpled cloth at every pose between them.

### 4. What the fit leaves inside: ADR-0030's push

The keys can't hold every pose's drape, and a clip's frames are not the sampled poses. ADR-0030's push then clears
what is left inside, on the figures (the heavy woman, then the muscular one) and then on the reference, with:

- **the game's own frames:** a hang's push runs over the sampled poses and the frames of Clay's people clips (12
  moments of each, `MOTION` in `tools/human/wardrobe/import_ctx.mjs`, kept where a leg or the hips move, rounded to
  5° and deduplicated), so the correctives cover what the game plays. At 6 moments the heavy woman's fast run was
  2.2–2.3 % inside between them; at 12, 1.4 %;
- **a wider reach:** a hang's move is spread over OWN_CORRECTIVES.hangReach (10 cm, against the default's 4): its
  cloth stands off the legs, and a move over 4 cm stood as a dent;
- **the hem lifted over a limb** (`own_push`'s `lift`): cloth within LIFT_BAND (6 cm) of the hem, inside where the
  skin faces down or across (its normal's y under 0.5), is lifted straight up by the least of 4 mm steps that clears it,
  up to OWN_CORRECTIVES.hangLift (8 cm) and four times the push it would take; a lift is spread over the reach alone. A
  calf raised behind in a sprint stood through the back hem; out along the calf's normal is back through it. Lifts
  spread three times wider, or anywhere on the cloth, summed over the poses into cloth thrown up to the waist;
- **on each figure:** the push runs on the heavy and the muscular woman (each refitted there) and then on the
  reference, so what one body's thighs need is in the shapes the others wear;
- **the smoothing again:** the pushed shapes are smoothed over OWN_CORRECTIVES.hangSmooth's radius (10 cm,
  `own_smooth`: Jacobi passes, the support held, moves under 0.5 mm dropped) and pushed once more on every figure,
  `rounds` (2) times: each push is a bump of its own pose, and summed into one key they read as crumpled paper.
  Smoothed on the reference alone, the heavy woman's clearance was lost (her fast run 2.6–3 %).

### 5. Mirrored like the body's

A hang whose cloth is its own mirror (each vertex's mirror at the street rest within 2 mm of a vertex, for all but 2 %)
has each left key's shape and its right twin's made one another's mirror, each vertex taking the larger move of its
own and its mirror's (`mirrorOwn`): a push is never halved. A side slit and a single strap aren't mirrors, and keep
each side's own.

### 6. The figures, and the full length's hem

The drape and the push run on the band's figures (`FIGURES` in `tools/human/wardrobe/import_ctx.mjs`): the adult's
heavy and muscular women from the QA's bodies, and for the teen a heavy and a muscular 14-year-old baked from their DNA.
The teen's matrix holds its reference alone, and draped on her own thighs a full length's back panel stood in front of
her trailing foot in most walks. A full length's hem stands HANG_FULL (5 cm, an adult's, scaled) over the ankle: at 3 cm
a jog's landing (its hips dropped, the hem's correctives under them) put the heavy woman's hem 0.9 cm into the floor.

## Consequences

Measured by Phase 5's check (`docs/adam/bespoke/phase-5/check.json`, 24 Nov 2026; the worklog
`docs/worklog/bespoke-5-session.md` has the rows):

- **The cost, at tool time only:** 48 sampled poses, 2,784 frames, 11–17 s of drape a garment; the push over 4,404
  poses (the sampled ones and the clips' frames, on every figure) 53–112 s; a garment made, draped, fitted, pushed and
  packed in 256–646 s on this machine (M3 Pro, one thread). Nothing runs in the game: 32–34 keys of own correctives a
  hang, flagged, applied by the full rig as ADR-0030's.
- **What holds:** §14's gates on all 63 matrix rows (no fixture; every row whole: rest 0.00 %, poses 1.40 % at worst,
  strain 0.32 %). The knee and shorter lengths in the game's walk, run, stop and turn clips on every woman of their
  band: the worst frame 0.15–1.80 % inside, the hem round both legs in every frame.
- **What does not:**
  - **the full lengths in motion:** their worst frames are within 2 % but for the adult maxi skirt and dress (2.07 %,
    walking backwards), and the midi's 2.35 %; the hem is not round both legs in 2,263 of the clips' frames (the
    trailing foot through the back panel, or the panel between the legs): the maxi skirt 288 teen and 1,267 adult
    frames, the maxi dress 177 and 164, the slit maxi 155 and 189, the midi 4 and 19. The correctives are keyed by the
    thigh angles alone and blend linearly between the keys; a walk's trailing shin swings through where the panel
    hangs, and no shape fitted at the sampled poses follows it there;
  - **the floor:** the slit maxi's hem is 1 mm into the floor in one frame of the heavy woman's run in flat shoes
    (`run@0.56`); in 8 cm heels every full length clears it by 3.9 cm and more;
  - **the tight dress's strain:** not draped (§2), it rides the thighs, and §14's reader puts the hang past 0.5 on up to
    50 % of its area in the walks' frames, and the whole dress on 2.0–2.6 % in a 20° stride. The cloth's own stretch
    against its rest agrees: a narrow hang skinned to two thighs is stretched between them, and no corrective of a
    linear skin takes that back;
  - **the look in the deep poses:** sitting (hips and knees at 90°) the lap of every hang is crumpled, a full length's
    back panel lies on the floor behind the chair as a flat sheet, and the mini dress and the one-shoulder stand a
    flap off the hip; a calf kicked up behind leaves the hem jagged.
- **The fix these point to** is cloth that moves with the frame, not with the keys: live cloth for the near
  characters (P5.4, `docs/adam/bespoke/live-cloth.md`, which needs W8 and I7 changed by its own ADR), or
  correctives keyed by the shin too. Neither is built.
- **Reversible:** a hang packed without its own correctives poses by ADR-0032's weights alone, and the drape changes
  nothing else; the street's rig (J6) carries no correctives and draws a hang by its weights.
