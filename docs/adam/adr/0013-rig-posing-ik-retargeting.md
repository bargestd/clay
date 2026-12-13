# ADR-0013: Rig and posing: IK on Clay's pose, limits by age, retargeting, the posed editor

Status: accepted (Phase 9, under the "make the best choices" approval and the standing instruction to chain phases).
20 Nov 2026. Reversible: the solvers are TypeScript over Clay's `PoseData` (`src/human/rig/*`), the worker's posed
skin is `wasm/accra-human/src/pose.rs`, and the editor's three modes are `src/editor/human/pose.ts` and
`PosePanel.tsx` on the window's own stage. No DNA field changes; named poses are kept in the humans row (`poses`) and
written into Clay's `characterRig` row in its own format. Clay is read, never written.

## Context

- PROMPT.md §5.4: two-bone IK for arms and legs with poles, foot IK with ground alignment, hand IK for props, a spine
  solver, head and eye look-at with saccades and blink coupling; FK/IK switching per limb with matching; joint limits
  per age band; extend the People window's Pose mode (fingers, twist, face joints, FK/IK, limits by age), never a
  second one; retargeting across proportions (root motion by leg-length ratio, foot contacts kept: "animations
  authored on an adult must work on a child"); "IK runs where its loop is", the main character's and the editor's
  in TypeScript if it is a handful of chains, "but measure it"; the runtime API `human.pose.setIK`,
  `human.pose.lookAt`, `human.anim.play`, `human.face.setExpression`, `human.face.playViseme`.
- PROMPT.md §5.1: at most 4 influences a vertex at the close level and below; 8 at the editor level "only around the
  face and shoulders, if measurably needed".
- Clay's pose is `PoseData` (`src/editor/rig/skeleton.ts`): controls, each bone's own turns (degrees, applied
  Rz·Ry·Rx), and the hips' move; its 18 street bones and 30 finger bones (`src/npc/pose.ts`, `posePerson`). Its clips
  are `people.json` + `people.bin` (39 clips, 30 fps, 18 bones a frame).

## Decision

### The solvers work on Clay's pose, in TypeScript (`src/human/rig/ik.ts`, `full.ts`)

- Every solver reads and writes `PoseData` through Clay's own `poseMatrices`, `jointOf` and `setBoneWorld`, so a solved
  pose is an ordinary pose: the sliders read it, the clips blend with it, it is saved as Clay saves one, and the
  worker skins it like any other (`streetMatrices`: Clay's `posePerson` with the fingers, the hips' move added).
- **Two-bone IK** (`solveLimb`): the middle joint by the law of cosines in the plane of the pole, each bone's whole
  turn built as Clay's `posePerson` builds a hinge (`frame(bone, hinge)·frame(rest bone, X)ᵀ`: an elbow bends about
  −X, a knee about +X), the end's world turn kept or set (a prop's grip). Without a pole the limb keeps the way it
  bends now; near straight, or bent past straight the wrong way (a street rest's knee sits a little back), it bends
  its own way (the side across the top bone's hinge). Then the limits (below) and, if they hold the end short, up to
  eight sweeps of coordinate descent (the middle bone, then the top, each clamped) to the nearest reach within them.
- **FK/IK switching with matching** (`goalOf`): switching a limb to IK puts its goal where its end is and its pole a
  limb's length out from the middle joint, along the way it bends; switching back writes the solved turns as the
  bones' own. Nothing moves either way (0.00 mm). A pole only 20 cm out sat behind the knee once the foot was moved
  35 cm forward, and the solve turned the thigh 169° round to bend the knee toward it.
- **Foot IK with ground** (`plantFoot`): the ankle over a ground point by its rest height along the ground's normal,
  the sole turned onto the normal with the foot's heading kept. **Hand IK for props** (`handTo`): the wrist to the
  grip, the hand turned to the grip's turn. **The spine** (`solveSpine`): CCD over the spine and chest, a third of a
  step a pass, each clamped (constrained CCD, as §5.4 allows).
- **The look** (`look.ts`): the gaze moves in saccades on the main sequence (21 + 2.2 ms a degree), pursuit up to
  30°/s below 1.5° of error; the eyes take a turn up to 17° and the head follows, critically damped (0.33 s), while
  the eyes counter it (VOR: eyes = gaze − head); the eyes' reach is 30° aside, 25° up and 30° down; a saccade of
  more than 25° brings a blink with it (its chance rising to 1 at 33°); `eyesOnly` keeps the head still.
- **Timings** (`tools/human/rig_bench.mjs`, the window's page in the GPU browser, a man of 30, 900 frames at 60 Hz;
  `phase-9/rig-bench.json`), ms a frame, mean and 95th percentile:

  | Case | Step | p95 | IK | IK p95 |
  |---|---|---|---|---|
  | the runtime: walk | 0.127 | 0.175 | 0.015 | 0.020 |
  | walk + look | 0.135 | 0.180 | 0.016 | 0.020 |
  | walk + look + a hand on IK | 0.396 | 0.745 | 0.283 | 0.630 |
  | idle + two hands + two feet on IK | 0.431 | 0.480 | 0.262 | 0.285 |
  | idle + a hand past its reach (the limits hold it) | 0.749 | 0.850 | 0.581 | 0.670 |
  | the editor: four limbs on IK, the limits on | 0.782 | 1.145 | | |

  A free limb solve is 0.075 ms; the limits and the descent are the rest (it stops when within 2 mm or when a sweep
  gains under half a millimetre). Under a millisecond a frame for the main character's handful of chains, which is
  what §5.4 lets run in TypeScript; crowds keep Clay's clips as they are.

### Joint limits by age and sex (`src/human/rig/limits.ts`)

- Each street bone's range about X, Y and Z (degrees, from its rest), the left's mirrored for the right (Y and Z the
  other way). Measured where there are measurements: Soucie et al. 2011 (hip, knee, ankle, shoulder, elbow, forearm,
  by age band and sex, healthy people 2–69), Waugh et al. 1983 for a newborn's hips, knees and ankles (no full
  extension: −28° at birth, −10° at nine months, −3° at two), the AAOS's normal values for the rest (the wrist, the
  trunk, the neck); their change with age an estimate in the measured joints' direction (a child's 6 % more, 30's as
  given, 80's 12 % less, the neck's 20 %, the trunk's 30 %). The trunk's range is parted between the spine and chest,
  the neck's between the neck (0.35) and the head (Clay's head controls share it so).
- Men at 1, 4, 10, 18, 30, 50, 80: shoulder X [−178, 64] → [−160, 53]; hip X [−131, −9] → [−124, 10]; knee X [5, 148]
  → [0, 128]; ankle X [−45, 45] → [−11, 45]; neck Y ±30 → ±22; spine X [−13, 42] → [−9, 28].
- **The shoulders and hips are ball joints, clamped by swing and twist** (`clampBall`), not by three angles: an arm
  far round has a second set of Euler angles that a box of ranges cuts to pieces (an arm reaching across the body
  read (−137°, −7°, −154°), which the box put back to −30° out and sent the hand 60 cm up). The bone's direction from
  straight down (the anatomical zero) swings by X (forward and back) then Z (out and in), it twists about itself by
  Y, each is clamped, and of the swing's two readings (over the top or not, each a whole turn round where that is
  nearer the range: an arm straight up is 180° out, not −180°) the one nearer the limits is taken. A slider reads the
  same turn back. The other joints are clamped by angles, from whichever of a turn's two angle sets is nearer.
- The limits are on by default in Pose and Anim and can be turned off there; the Rig mode lists each bone's ranges at
  the character's age with the measured values they come from, and sweeps a joint end to end.

### Retargeting (`src/human/rig/clips.ts`, `retarget.ts`)

- The clips are read as the game reads them (`people.json`, the clip rows of `people.bin` by a range request, never
  written): each frame's 18 matrices, made pure turns again (the old people's head is drawn 6 % large), blended
  between frames, read back as a pose on the rig (`poseOf`).
- **By the legs**: the hips' move and the ground speed are scaled by the leg-length ratio (the body's hip to knee to
  ankle plus the ankle's height, both sides' mean, over the rig's); the bones' turns are the clip's, within the age's
  limits.
- **The feet locked**: contacts are found per clip and foot (the ankle within 3 cm of its lowest and its ground speed
  under the larger of 0.15 m/s and a third of the clip's; gaps of a frame closed; at least 3 frames); through a
  contact the leg is solved so the ankle stays where it landed, blended in and out over a ramp of a quarter of the
  contact (at most 2 frames).
- **The slide** (a planted ankle's largest move over the ground through its contact, two cycles at 120 Hz, mm):

  | Clip, body | Legs | Speed | Unscaled | By the legs | Locked |
  |---|---|---|---|---|---|
  | walk, man of 30 | 1.03× | 1.42 m/s | 13.9 | 12.3 | 0 |
  | walk, child of 4 | 0.53× | 0.72 m/s | 199.9 | 3.1 | 0 |
  | walk, woman of 80 | 0.91× | | 48.0 | 12.6 | 0 |
  | run, child of 4 | | | 90.5 | 15.6 | 0 |
  | sprint, child of 4 | | | 105.5 | 2.9 | 0 |
  | walkOld, child of 4 | | | 145.6 | 4.6 | 0 |

  So the adult's walk works on a child: scaled by its legs it slides 3 mm instead of 20 cm, and locked not at all.
  A frame costs 0.19–0.7 ms (held ankles cached a contact).

### The pose extended: fingers, twist, extras, the face's joints (`full.ts`)

- The fingers are Clay's 30 finger bones and its curl and spread controls. Twist is each limb bone's own Y. The full
  rig's bones beyond the street's (toes, the palm's metacarpals) are **extras**: `toesCurl`, `bigToe`, `palmCup`, sent
  to the worker as quaternions on those bones (`pose_extra`). The face's joints (jaw open, aside, forward; the tongue;
  the gaze) are the face's ARKit weights (`jawOpen`, `jawLeft`/`Right`, `jawForward`, `tongueOut`, `eyeLook*`), mixed
  into the expression the window shows: a pose carries its face.

### The editor's posed body

- **The worker poses the full rig** (Phase 3's 163 bones from the street's turns, its twist bones and correctives) and
  skins it, with the base layer under 18 shaped over the posed body as at rest (PROMPT §2: it is never off). A pose is
  1.5 ms in the worker in the bench (1.7 at p95; 3.6–4.3 ms seen in the editor's own page); the skeleton request
  ('rig': the street rest, its map from the rest, the bones) 16–21 ms once a body.
- **Influences: 8 a vertex everywhere at the editor level, 4 at the close level and below.** §5.1 allows 8 around the
  face and shoulders if measurably needed. Measured over the range-of-motion poses (`examples/influences.rs`): cut to
  4, the upper chest and neck move up to 30 mm, the shoulders 27 mm and the hips 13 mm; cut to 8, 0.46 mm at worst.
  The hips need it as much as the shoulders, so the editor keeps 8 everywhere rather than drawing a line through the
  trunk. The game's levels keep 4 (the street's own skin).
- **Expressions on a posed head**: the expression shader weighs its shapes in the head's rest. A posed vertex is taken
  back by the head's map (the street head's matrix after the rest-to-street map, `street_from_rest`), the expression
  weighed there, and its move turned back with the head: the jaw opens and the gaze follows on a turned head with
  nothing torn at the neck.
- **Hair**: fitted to the posed head when a pose lands; during a drag it is carried with the head's map from the last
  fit ('follow'), and refitted on release. Body hair is hidden while posed (its strands are bound to the rest).
- **Saved poses** go into the humans row and, in `writePoses`' own format, into Clay's `characterRig` row's `poses`, so
  the game's rig sees them; one undo step.

### The runtime API (`src/human/rig/controller.ts`)

- `HumanRig` a character: `pose.set(p)` (a held pose under the clips), `pose.setIK(limb, target, { weight, pole })`,
  `pose.lookAt(worldPos, { eyesOnly })`, `anim.play(clip, { layer, blendIn, loop, speed, footLock })`, `anim.stop`,
  `face.setExpression(w)`, `face.playViseme(sequence)`, and `update(dt)` → the pose, its 48 street matrices, the root's
  travel and the face's weights. Layers blend by slerping each bone's whole turn; a clip replacing one cross-fades.

## Consequences

- One pose format from the sliders to the clips to the game: no conversion and nothing to keep in step.
- The editor's IK is cheap enough to run on every drag; the worker's skin (4 ms) is the posed body's cost.
- A limb solved under its limits may stop short of its goal: the descent finds the nearest reach within them, and
  the Pose mode shows it as it is (an 80-year-old's arm does not reach as high as a 30-year-old's).
- The swing is measured from straight down while the sliders' angles are from the street rest: at a range's end the
  two differ by the rest's tilt (about a degree at the hip), so a slider at its end can be nudged back a little.

## Open

- A spine solver driven from the editor (it is in the runtime's API and the solver; the Pose mode poses the trunk by
  its sliders).
- The runtime API on the main character in Clay's game (Phase 12, on Kobina's go-ahead).
- Body hair posed with the body (it is hidden while posed).
