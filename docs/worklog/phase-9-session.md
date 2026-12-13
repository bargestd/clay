# Phase 9 session (20 Nov 2026)

Adam, Phase 9 of `docs/adam/PLAN.md` (rig and posing: IK, FK/IK, joint limits by age, retargeting, the
Pose and Animations modes extended). It followed Phase 8 under the standing instruction to chain phases.
- Clay was read only and never built, run or benchmarked. Its pose (`@clay/editor/rig/skeleton`, `@clay/npc/pose`)
  and its clips (`people.json`, `people.bin`, read by a range request) are used as they are.
- No dependency was added.
- The 16 faces' migration still waits for Kobina.
- Proof at the end. The decisions are in ADR-0013.

## Built

- **The solvers** on Clay's `PoseData` (`src/human/rig/ik.ts`): two-bone IK with poles, the ankle planted on a
  ground's normal, the hand to a grip, a constrained CCD spine; FK/IK matching (`goalOf`); quaternion helpers;
  `streetMatrices` (Clay's `posePerson` with the fingers and the hips' move).
- **Joint limits by age and sex** (`limits.ts`): measured ranges (Soucie 2011, Waugh 1983, the AAOS) with their change
  by age; the shoulders and hips clamped by swing and twist (`clampBall`), the rest by angles.
- **The look** (`look.ts`): saccades on the main sequence, pursuit, the head following and the eyes countering it,
  blinks with big saccades, eyes only.
- **The full pose** (`full.ts`): the extras (toes, big toe, the palm's cup) as quaternions on the full rig's bones, the
  face's joints (jaw, tongue, gaze) as ARKit weights, `solvePose`.
- **The clips and retargeting** (`clips.ts`, `retarget.ts`): Clay's 39 clips read as the game reads them; the hips'
  move and the ground speed by the leg-length ratio; contacts found per clip and foot; the feet locked through them;
  the slide measured three ways.
- **The runtime API** (`controller.ts`): `HumanRig` with `pose.set`, `pose.setIK`, `pose.lookAt`, `anim.play` (layers,
  blend in, cross-fades), `anim.stop`, `face.setExpression`, `face.playViseme`, `update(dt)`.
- **The worker** (`pose.rs`, `api.rs`, `worker.ts`): poses with the fingers (48 matrices) and the extras, cut to 8
  influences; a 'rig' request with the street rest, its map from the rest (`street_from_rest`) and the bones' names.
  New test: the rest-to-street map carries the head onto the street rest (9 pose tests).
- **The editor's three modes** (`src/editor/human/pose.ts`, `PosePanel.tsx`), keys R, J and A:
  - Rig: the skeleton, the skin's options, each bone's limits at the age with their sources, a joint swept;
  - Pose: sliders within the limits, FK or IK per limb (with weight and "On the ground"), the goal and pole dragged in
    the view, body controls, twist, fingers, toes and palm, the face's joints, the look, mirror and copy side, named
    poses (the humans row and Clay's `characterRig` row);
  - Anim: the clips on this body, play, time, speed, by the legs, feet locked, the slides, the look.
- **The posed stage** (`stage.ts`): the worker's posed body, expressions weighed in the head's rest and turned with it,
  the hair fitted on landing and carried with the head during a drag, body hair hidden while posed, the base layer
  shaped over the posed body under 18.
- **The help sheet** has Rig, Pose and Animations.
- **The shots** (`tools/human/pose_shots.mjs`) and **the bench** (`tools/human/rig_bench.mjs`).

## The acceptance: ROM shots at ages 1-80

- `phase-9/rom.png`: ages 1, 4, 10, 18, 30, 50, 80 (both sexes across them), each at six poses with every joint at its
  age's limits. The ranges shrink with age as they should: the shoulder's flexion from 178° to 160°, the abduction from
  191° (held at 180) to 160°, the hip's extension from −9° (a one-year-old's hips do not straighten) to 10°, the
  knee's flexion from 150° to 128°, the trunk's, the neck's and the ankle's likewise. Under 18 the base layer is on in
  every pose.
- `phase-9/ik.png`: a man of 30 and a girl of 6: both hands on a held box, a foot on a step and the other on a 15°
  slope (the sole on it), the head and eyes on the camera, a reach past the arm (the limits stop it 143 and 64 mm
  short).
- `phase-9/retarget.png`: the adult's walk on a man of 30, a child of 4 (walk and run) and a woman of 80 (the old
  walk), four times a cycle, by the legs, the feet locked. The child's walk slides 199.6 mm unscaled, 3.5 by the legs,
  0.0 locked.
- `phase-9/rig-bench.json`: the runtime's step 0.13 ms walking with the look, 0.40 with a hand on IK, 0.43 with four
  chains; the editor's whole solve 0.78 ms; the worker's posed skin 1.5 ms.

## Decisions

- IK in TypeScript on Clay's own pose format (ADR-0013); measured, under a millisecond a frame.
- 8 influences everywhere at the editor level: the hips need it as much as the shoulders (cut to 4: chest and neck
  30 mm, shoulders 27, hips 13; cut to 8: 0.46 mm). PROMPT §5.1 asks it only around the face and shoulders: a
  deviation, recorded in ADR-0013. The game's levels keep 4.
- The swing is measured from straight down (the anatomical zero), not from the street rest.

## Mistakes and fixes on the way

- **The limits broke IK.** Clamping each of a ball joint's three angles cut a reaching arm's turn to pieces: an arm
  across the body read (−137°, −7°, −154°), the clamp set the last to −30° and the hand went 60 cm up. Now swing and
  twist (`clampBall`), and a short descent within the limits when they hold a limb short.
- **Abduction to 180° sat on the wrap**: the swing read −180°, the box sent the arm back 61°. Each angle is now read a
  whole turn round where that is nearer its range.
- **The matching pole was 20 cm out**: a foot moved 35 cm forward put it behind the knee, and the solve turned the thigh
  169° round. It is a limb's length out now, and a near-straight limb (or a street knee a little past straight) bends
  its own way, found from the top bone's hinge.
- **The descent ran its eight sweeps** when the limits held a hand short: it stops once a sweep gains under half a
  millimetre (a hand past its reach 0.58 ms instead of over 2).
- **The framing measured the first body**: while posed, a new bake kept the old body's bounds, so after a baby the
  next adult was framed at the knees. The rest is measured while posed.
- **The disk filled** during the shots (ENOSPC, 402 MB free on the Mac): my own scratch pictures and cargo's
  incremental cache were cleared (about 250 MB). Nothing else was touched.
- Smaller: escaped backticks in comments; the feet's bone indices in `full.ts`; the blink's timing; clips with a
  stride taken for loops; short run contacts left unmeasured (the blend ramp now scales with the contact).

## Open

- A spine goal dragged in the Pose mode (the solver is there; the trunk is posed by its sliders).
- Body hair posed with the body (hidden while posed).
- The runtime API on Clay's main character (Phase 12, on Kobina's go-ahead).
- Carried: the body hair's draw cost and the cards' street path (Phase 10); an underarm region; the base layer's hem;
  scars, vitiligo, milk teeth; the seal's residuals and GPU normals; a baby's cheek fold; the 16 faces' migration.

## Clay untouched

Nothing of this phase was written to Clay; its pose code and clips were read.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by the untracked files
  recorded at Phase 4 and 5 (Clay's CompactTabbedView work and its worklog). The diff's SHA-256 (`9e54c758…`) and the
  untracked contents' (`b76ef5fb…`) are clay-pin.json's.
- **`npm run check-clay`:** ok; no change in Clay since 06:13:41; no overrides; the typecheck clean.
