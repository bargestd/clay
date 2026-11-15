# Physics engine session

The engine's physics as a sub-module of its own (`engine/physics`), for this game and the next: general impact
physics, Euphoria-like creatures (muscles under a nervous system, mocap for the common moves), vehicle crashes, flat
dummies on a plain floor, then graph nodes. Plan and decisions: `engine/physics/docs/plan.md`; research and sources:
`engine/physics/docs/research.md`. Nothing committed (shared checkout).

## 26 Oct 2026

Kobina: "split the physics playground into ragdoll, car crash, general impact physics ... generic enough to be used
any other games ... flat, not material texture dummies ... for the human animations, we want to use a mix of mo cap
animations for common movements but let's create AI based reaction movement just like euphoria"; then "look for the
oxford research papers too. and note that we need a nervous system to drive behaviours and reactions".

- Research written up (`docs/research.md`): NaturalMotion's line from Oxford (Reil and Husbands' evolved neural
  walkers), endorphin and Euphoria's structure (behaviours writing limb targets, force-limited PD effectors at 120 Hz,
  reference-space scaling), GTA V's NM messages, the control literature, nervous-system latencies, body data.
- The crate (Rapier 0.36.1, wasm-bindgen), the worker at 120 Hz with a shared-memory snapshot, the client, instanced
  dummies, the impact page (11 scenes, one at a time, textbook read-outs). Impact step costs: materials 57-99 us,
  cradle 255 us, explosion with 91 bodies 292 us.
- The creature: a 17-part human (de Leva), quadrupeds, senses, a nervous system (about 60 parameters), balance by
  capture point, behaviours, muscles. It would not stand.

## 27 Oct 2026

### The playgrounds, one subject a page

Kobina: "I actually want a playground to tune the current game physics like you did before as well as what you're
doing now. just that I want to test things in isolation; so maybe I chose what I want to test and tune then I see
things related to that only not everything mixed up. add different pages. all these pages are for dev only".

- `/playground.html` is now a hub (`src/playground/hub.ts`, `hub.css`) of every playground page: the game's physics
  and the engine's.
- The game's physics, one subject a page (`src/playground/subjects.ts`): `/playground/drive.html` (Driving),
  `foot.html` (On foot), `ragdoll.html` (Knocked down), `crash.html` (Crashes and damage), `rage.html` (Road rage). Each
  has only its scenes, its read-out, its events and the tune.rs numbers that act on it, grouped its own way (22, 13, 27,
  11 and 10 of the 79), on a test ground with only its parts (kerbs and ramps on the driving and on-foot pages).
  Changed numbers are kept in the browser per page; copy and paste as JSON stay.
- Driving starts at the wheel; the worker times 0 to 100 km/h, top speed and every run down to a stop (distance, time,
  g). On foot starts facing the 10 cm kerb and says where on the course the player is. The scene pages park the player
  150 m off, so nothing runs into them and they are out of view.
- Worker scenes added (`src/workers/playground.ts`): player (on foot at a point), drive (a car at a point or where the
  player stands, the player at its wheel), leave. The scene stands where the camera looks at any distance now (it had to
  be within 60 m of the player).
- `wasm/accra-phys` camera: `Camera::cut`, called from `player_spawn`: a respawn puts the camera behind the player at
  once (it used to swing round over seconds).
- The engine's pages get a link back to the hub when they name it (`<meta name="playground-home">`).
- Check: `node tools/pgcheck.mjs --base=http://localhost:5201 [--only=...] [--shots=dir]`, headless (the Browser pane
  stops a page's frame loop while hidden). All five pass:
  - Driving: 0 to 100 in 10.99 s; a stop from 105 km/h in 44.1 m, 3.06 s, 0.97 g (veh.brakeG 0.95); brakeG 0.45 gives
    0.56 g.
  - On foot: up the 10 cm kerb, up the 15 degree ramp, stopped by the 55 degree one.
  - Knocked down: shove, drop and a car at 35 km/h each go struck, falling, down, limp, getting up. rag.groundMin 6 s
    keeps them down 6 s.
  - Crashes: a T-bone at 50 km/h jolts 7.5 m/s, a wall at 50 km/h 15.1 m/s, and the okada's rider is thrown.
  - Road rage: three people argue, a bump is logged, near misses at 44 km/h.
  - The clock: a quarter speed gives 0.50 s in 2 s; held gives 0; a step of 12 gives 0.100 s.

Perf: the pages are dev only (the shipped build is index.html alone). In the game worker, the playground's per-tick
work (the drive timer, the pending get-in) runs only while a page watches; `Camera::cut` runs on a respawn only. No
frame cost in the game. Not measured: nothing to measure in the shipped game.

### Why the creature could not stand

- A Rapier joint motor row was solved in a group of its own, before the joint's lock rows, so it never became
  orthogonal to them: it felt only the limb's inertia about the limb's own centre. `examples/vsign.rs`: a 1 kg ball on
  a 0.5 m arm asked for 1 rad/s reached 0.72 after 9 steps, 0.98 after 29 (a lag of about 7.5 steps). Joint limits
  were not affected (they come after the locks).
- Rapier's multibody (exact joints) would have done it, but costs 0.65 ms a step for one limp human natively: out.
- Fix: Rapier vendored into `engine/physics/vendor/rapier3d` with the motor rows moved after the locks
  (`vendor/VENDORED.md`). vsign: all of the speed at once.
- With motors that work, the "ground-anchored ankle" workaround (a torque on the shin alone) launched the statue off the
  ground: removed; every joint is a capped velocity servo now, standing ankles capped by what the foot's load can hold.
- A deep chain still converged too slowly: the trunk's weight reaches the ground through four joints and four solver
  passes a step carried only part of it (the glued statue folded; 64 passes held it; one foot glued showed the same, so
  not the loop through the legs). Fix: gravity's load given straight as torques at each joint (the feed-forward: each
  joint's known load, a standing leg's share from the hips down), the servo only correcting.
- Result: the human stands on its own, balance on, at Rapier's default solver (`examples/push.rs quick`: 3 s up, peak
  tilt 10.5 deg). First time.

### Its cost

`examples/cost.rs` (n humans, native, Rapier's stage timers with `--features profile`):

| | a creature a step |
|---|---|
| as found (8 statues) | 88 us |
| angular limit rows only near a joint's ends | 78 us |
| + the arms not touching their own body while standing | 53 us (8 balancing humans, all up) |
| 3 extra solver passes on the creature's island | +40 to 60 us (not used) |

Rapier's constraint solving is nearly all of it (the creature's own senses, nerves and muscles: about 5 us). A standing
person's arms against their sides were 25 contact points against the feet's 10: now quiet (`UD_QUIET`) while it
stands, back the moment it falls. The budget is 60 us a creature in the wasm worker; wasm runs slower than native, so
this is not yet inside it there (not measured in wasm yet).

### Not working yet

- Pushes: it stands 20 N s from the front or behind, but falls from 40 N s (side pushes from 20). It used to give up
  in 0.1 s because the give-up lean was the chest's (a blow whips the chest); now it is the whole body's lean over its
  feet, and it steps (4 to 6 steps) but still falls. The trace shows why: the hip strategy folds the trunk to near
  horizontal (chest lean up to 97 deg), and the swinging foot never leaves the ground (support never changes during a
  "step"). Next: limit the hip strategy, unload and lift the swing leg.
- The engine's ragdoll page (to tune all this by eye), vehicles and the crash page, mocap, graph nodes.

### Checks

- `cargo run --release --offline --example vsign` (motor speed), `arm [up] [chain] [free]` (a servo holding a limb),
  `trace secs= hold|glue|glue1|hang seg joints motor push= xpgs= back`, `push [quick] [xpgs=] [back]`, `cost n= [free]
  [xpgs=] [nolimits] [nohands] [pairs] [counters]`, `impact` (bounce table unchanged by the patch).
- `node engine/physics/tools/build.mjs` (wasm, 1968 KB), `node engine/physics/tools/shots.mjs --page=impact`.

### The ragdoll page (27 Oct, later)

Kobina: "Build the engine's ragdoll page first so I can watch and tune the standing and pushes myself, then fix push
recovery."

- `engine/physics/playground/ragdoll.html` (`ragdoll.ts`), linked from the hub: scenes Standing, Pushes (part, side,
  strength, upwards share; Enter pushes; Battery runs every strength from every side at 4x and tables the outcomes),
  Falls (a drop height, moving forward), Hit (a ball of a mass and speed at a height), Animals (dog, goat, cow). Each
  shows only the nervous-system groups that act on it; tuned numbers are kept in the browser for every creature made
  after; Physics: extra solver passes for the creature, no gravity torques (a check); the balance drawn on the floor
  (support polygon, centre of mass, capture point, step target), a joints table, a mode log.
- The crate's wasm API gained the creature calls (`creature_human`, `_animal`, `_params`, `_set`, `_get`, `_parts`,
  `_report`, `_joints`, `_push`, `_velocity`, `_lift`, `_solver`, `_no_ff`); `src/protocol.ts` (CR offsets, MODES,
  NerveDef) and `src/client.ts` mirror them.

### What made the human fall in the page, and was wrong underneath

- The floor was a box 800 m wide. With the foot first in the contact pair (the world cleared and remade, as the page
  does), box-against-box clipping on that face gave a contact 9 cm deep out of nowhere: 300 N s into the foot, the body
  4 m in the air. Now `P_PLANE`, a half-space: exact and steady in either order. (Found by stepping the wasm in node,
  where it matched native exactly, then natively with the ground made after the human.)
- The support polygon's corners flickered (feet side by side make a rectangle whose inner corners lie on its edges),
  and its centre was their average: it jumped 3 cm a step. The hull now drops points within 1e-6 of collinear; the
  centre is the area centroid.
- A standing ankle's gravity torque landed half on the 1 kg foot, kicking it ~30 rad/s a step for the floor to undo:
  the feet chattered. Now on the shin alone (the ground's share, within what the foot's load holds).
- A foot taking weight as the body sways counted as a blow (pain, slack muscles): a foot pushed up by what it stands on
  is a hit only from 3 m/s.
- "Support" was any contact Rapier kept active, which includes a foot lifted a few millimetres: the balance counted a
  swinging foot as down (in the polygon, ending steps). Support is now load (3% of the weight), held 60 ms through the
  flicker of a shove or a landing; touch is a point within 5 mm or pushing. Each foot's load is a sense (`foot_load`).
- The impact filter's pair table is four-way now (it was direct-mapped).

### Push recovery, so far

- Muscles follow their target's own speed (fed forward), so a swing or a reach does not lag a time constant behind.
- A step counts only when the foot has lifted; the hip strategy is smaller (at most about 20 deg), short and off while
  stepping; the swing leg is as stiff as a standing one; step targets are within the leg's reach of where the hip will
  be (with the hips dipping 7 cm while a foot swings); Hill's curve uses twice the servo's speed limit as the muscle's
  fastest (a swinging hip had 44% of its strength at a fifth of its speed).
- Give-up tests: the whole body's lean over its feet (`senses.lean`), not the chest's; the capture-point test only with
  a polygon; why it gave up is recorded (`balance.why`).
- A stay-upright assist (Euphoria's stayUpright "cheat" torques), `bal.assist` 120 N m and `bal.assist_rate` 7 rad/s:
  a capped world-frame spring on the pelvis and chest while it stands, sized by the upper body's inertia; 0 is the
  muscles alone.
- `examples/push.rs` battery now: standing peak lean 0.8 deg; forward pushes stood to 40 N s at the default solver, to
  60 N s with 6 extra passes; backward and side pushes still fall after 4 to 11 steps (the steps land but do not catch
  the body). The page's default push (60 N s from behind) recovers in 4 steps.
- The root limit stays the solver: a muscle row cannot answer a fast load within Rapier's few passes (the trunk's brake,
  a swing hip under way). 15 extra passes for the creature's island nearly fix it, at about 13 us a pass natively.

Perf: one standing human 50 us a step natively, 60 us in wasm (node, warmed; 148 us before V8 tiers it up); 8 humans
53 us each natively. The browser's own figure could not be trusted today (load average 19, macOS indexing and PDF
services); not measured there. The assist costs nothing measurable. Pages dev only.

### Stepping reworked (27 Oct, evening)

Kobina: "Next, rework the stepping controller (foot placement and swing control in the world frame) so backward and
sideways pushes are caught."

Traced step by step (`examples/trace.rs ... steps`: each step's start and landing, aim against where it came down),
then judged on a battery that pushes each case three ways (straight and 10 deg either side) and counts recoveries.

- Where a foot steps (`balance.rs` `aim`): the capture point when the foot comes down, from the linear inverted
  pendulum (it runs from the stance foot's centre of pressure as e^(w0 t)), 3 cm past it; a closing step beside the
  stance foot when the capture point stays over it; within the leg's reach of where its hip will be.
- Sideways: a slow drift side-steps with the foot on the falling side; fast onto a loaded foot, the other crosses over,
  a foot's length in front of the stance foot, forward first and across after; never two crossovers running (the other
  foot uncrosses). The legs are one self-collision class, so a crossover can swing one past the other (touching thighs
  stopped it short).
- The swing: the foot snaps up in the first fifth of the swing (a sine's slow start left a loaded foot on the ground),
  stays up while far from its target, and a step lands only near its target or late in its swing (a touch early and
  short is lifted on); urgency speeds a step 1.3x at most; the next step of a stagger goes at once (no postural delay).
- A step that would set its foot where it already is goes to the other foot (a shuffle in place before).
- The commanded hip dip while stepping is gone (pulled down faster than gravity, both feet let go mid-step).
- The swinging hip's reaction is moved off the pelvis onto the standing thigh (SIMBICON's stance-hip rule as a
  feed-forward, `muscle.rs` `carry_swing`); within noise on the battery, kept as the principled form.
- Simulation level (`body.react_passes`, 6): extra solver passes on the creature's island while it reacts, none once it
  has stood steady half a second.

Battery (native, three pushes a case): stood 35 of 72; every push of 20 and 40 N s from every side (24 of 24); 60 N s
11 of 12; from 80 N s (about 1.07 m/s) it staggers 2 to 10 steps and falls. The page's Battery (headless, Chromium):
20 to 60 N s stood from all four sides, 80 up fall after 6 to 10 steps.

Perf: standing steady 52 to 53 us a human natively (8 humans; no extra passes); through a recovery 85 to 111 us a step
averaged over 5 s, about 130 us while stepping (6 extra passes). Not yet measured in wasm for the reacting case.
Open: harder shoves (the first step under 80 N s: the trailing foot carries the body on its toes while the stance foot
unloads), the 2 m drop (lands, then falls), the animals (fall and rise in a loop).


### Falls, the 2 m drop, getting up, the animals (27 Oct, night)

Kobina: "Push recovery is good enough for now. Move on: falls and the 2 m drop, getting up, and the animals that keep
falling."

**The 2 m drop.** It landed, then sat back off its heels and fell. Now: in the air the legs reach (IK) for points under
the centre of mass; touching down feet first, upright and slower than 8 m/s (`LAND_MAX`, about a 3.3 m drop) it goes
straight to Stand with a landing crouch (`balance.land`: the hips let down about 8 cm a metre a second past a step
down, easing off over 0.35 s, the trunk leaning forward into it); a foot's landing is not a blow below 9 m/s
(`sim.rs FOOT_LAND_DV`); a standing ankle's cap uses the load the foot carries now (a landing loads it two or three
times over); muscle held stretched gives up to 1.6 times its isometric force; the landing's sway is damped (at most a
quarter of the weight, with the stay-upright assist). Drops of 1, 2, 2.5 and 3 m land and stand (2 m staggers a few
steps), 4 m (8.9 m/s) falls.

**Falls.** A shove of 120 to 200 N s: forward, the hands reach the ground first; back, the trunk; 200 N s forward
knocks it out (head). It lies `ground.stay` x (1 + the worst blow in m/s / 4), at most 4 x (5 to 6.5 s at the default
2 s; it was 6 s + 2 s a m/s, 22 s for an 8 m/s knock), writhing fading over that, then gets up. The worst blow is
forgotten once it gets up.

**Getting up.** Mixamo's get-ups (the game's FBX, `tools/npc/mixamo/fbx`) baked for the engine's 17-part human by
`engine/physics/tools/clip_bake.mjs` into `public/data/v1/engine/clips.bin` + `.json` (out of git, as Mixamo's terms
ask; 455 frames, 128 kB): a frame is the parts touching the ground, the pelvis's place and turn, each other part's turn
against its parent, retargeted in world space as the game's bake does (arms turned from hanging to Mixamo's T first).
`creature/clip.rs` holds them, one of each in the `Sim`; the page loads them (`clip_add`, `clip_frames`).
`nerves/getup.rs`: face up the get-up from the back, face down from the front; the clip is laid where the body lies
(turned about the vertical to match its pelvis, moved onto it); 0.4 s settling from how it lies into the clip's first
pose, the clip through the muscles (`getup.stiffness`), then 0.6 s finishing into the standing pose with the hips over
the middle of the feet (Mixamo's clips end in a boxer's guard, and balance taking that over cold lost tall and weak
bodies). A capped helper (Euphoria's cheat forces) at the pelvis and chest follows the clip's path: a spring and damper
(`getup.rate`, a share of the mass each), capped at `getup.assist` x the weight, and a turning spring sized by the
body's inertia, capped at `getup.torque`. It carries no weight of its own by default (`getup.lift` 0: carrying weight
used up its cap and it steered worse). It gives up if the pelvis is 30 cm off the clip for half a second. On average it
gives 20 to 37 % of the weight. Checked lying on its back, front and side for eight builds (1.0 m 16 kg to 1.95 m 95
kg, 110 kg, a 50 kg woman, strength 0.6): 24 of 24 up and standing at 30 s.

**Standing for minutes**, found because a 50 kg woman got up and fell 12 s later: with no extra solver passes, 4 of 8
builds fell within 40 s of standing still. Three causes, three fixes:
- The body turned slowly over its planted feet: the heading balance holds followed the pelvis. On both feet it now
  follows the feet's own heading.
- Loaded feet crept along the ground, 4 cm a second under 550 N: Rapier's friction, within its few passes, does not
  hold against the legs' rigid servo rows. Planted feet hold now (`body.grip`, `Creature::grip_feet`): a joint of two
  rows along the ground to what the foot stands on, let go when it steps, lifts or the body does anything but stand,
  or when holding would take more push than the pair's friction under its load (a real slip; it holds again 0.15 s
  later). A foot under the support share that still touches the ground stays planted (it was reached in under the hip).
- The servos converge less with no extra passes. One pass kept while steady (`body.steady_passes`, 1).
With all three, 8 of 8 builds stand two minutes, 0 to 4 steps each. Tried and dropped: an integral trim on the hips'
shift, a virtual push on the centre of mass as joint torques (Coros), the hips' goal lowered to the planted feet's
reach, the planted foot's own heading in the leg's IK: each made it worse.

**The animals.** They stood in the native check but sank and looped (fall, "get up" by holding the standing pose while
lying on its side, fall). Causes, and fixes:
- The muscles' weight feed-forward was for two legs: an animal's legs held its weight on their servos alone. Standing
  shares now cover four limbs (`plan.support_limb`, `MotorPlan::stance` four wide; `animal::stance_shares`: the hind and
  fore pairs by where the centre of mass lies between hips and shoulders).
- The flat-foot centre-of-pressure cap was on the paws: 2 N m at the hock and wrist. A biped's flat feet only now; a
  planted paw's feed-forward still goes on the leg above it.
- The arms' reactions (brace, flinch, reach for a wound) lifted the fore paws it stands on: off for quadrupeds.
- Strength scaled by mass^(2/3) (cross-section) left a cow with 40 % of the dog's strength for its size: now mass x
  length (the load times its lever), as strong as the dog for its build.
- A real scramble (`GetUp::begin_four`, `step_four`): onto its belly with the legs tucked (0.7 s), then up into the
  standing pose (0.8 s), the same capped helper turning it upright and lifting it along.
- Sunk below `bal.give_up_height` or tipped past 0.6 rad for 0.8 s, it is down (a shove that folded a wrist left a
  goat kneeling for good, counted as standing).
- Steadiness for four legs (all paws down, not sunk, barely moving), so their extra passes come off; planted paws hold.
Dog, goat and cow stand two minutes at 95 to 97 % of their height; shoved up to 2 m/s they stay up; harder, or rolled
onto their backs, they fall and are up again 1.5 s after the stay.

**The page.** A "Getting up" scene (lies on its back, front or side; Enter lays it down again; `creature_lay`), the
clips loaded at start (a note says how to bake them if missing), the helper's force in the read-out (`CR.help`), the
Animals scene's text and number groups. Checked in the pane: back, front and side get up; all three animals shoved at
350 N s go down and come back up; no console errors.

Perf (native, M3 Pro, 8 creatures, median of 3 to 5 runs):
  human standing steady: 52 -> 64 us a step (1 pass kept while steady; 0 restores 52 us with the drift above)
  human getting up: 90 to 99 us (3 passes, `getup.passes`; 125 us at the 6 reacting passes)
  human reacting: 85 to 111 us (unchanged)
  dog standing: 115 -> 74 us; cow 115 -> 79 us (never counted steady before)
  wasm 1968 -> 2066 KB (all of today's creature work); clips 128 kB, dev only, out of git
  Not measured: any of these in wasm in the browser (the reacting and getting-up cases); a standing human, dog or cow
  is over the 60 us budget a creature by 4 to 19 us.

Open: after a get-up from the side the feet can end 27 cm apart, and standing holds a wide or staggered stance poorly
(a voluntary tidy-up step would fix it); quadruped stepping (they absorb or fall, never step); a person's strength is
scaled by mass^(2/3) with no lever term either; the standing human's convergence without extra passes.

**Decision (Kobina, 27 Oct):** "Set body.steady_passes to 0 by default (52 us) and accept the slow drift when standing
still for minutes." Done. Measured after (8 a run, 20 s, load average 6 to 9, so every figure high; interleaved runs):
the 52 us was measured before planted feet held, and does not hold with them. At 0 a standing person drifts to the edge
of its feet, counts as busy and gets the 6 reacting passes until it re-centres: 7 to 54 % of the time per person, 1.67
passes on average against 1.48 at 1, so about the same cost (72 to 79 us against 69 to 75 under that load). A dog is
dearer at 0 (91 us, 3.2 passes, against 73 us at 1), a cow cheaper (71 against 79 us). One pass while standing quietly
off-centre (an experiment, removed) made animals cheap (dog 0.8 passes, cow 0.4) but people dearer (2.2: they drifted
further and stepped). At the default 0: 3 of 8 builds standing still fall in 64 to 85 s (50 kg woman, 1.95 m, 110 kg),
get-ups 24 of 24, animals stand two minutes and scramble up, push battery 35 of 72 (36 at 1). Told to Kobina.


### The whole-body solve (27 Oct, late; written up 29 Oct)

Kobina chose "faster solver first" (plan D13). Rapier's sweeps carry a muscle's push one joint a sweep, so catching a
shove needed 6 substeps of 7 sweeps, about 105 us a human against the 60 us budget. Now a creature's joints are one
articulation in the vendored Rapier (`vendor/rapier3d/src/dynamics/solver/articulation.rs`, `VENDORED.md` change 5):
each pass finds every part's velocity at once by Featherstone's articulated-body method in impulse form, each
joint's anchors and locked axes held exactly, each muscle turning at its target speed unless that needs more than
its strength, when it is let go at its cap (an active set, 3 rounds at most). Contacts, limits and the planted feet's
grip stay Rapier's rows between whole-body passes. Also:
- A capped muscle's impulse is bounded over the whole substep, not each pass (`acc`/`gave`): before, extra passes made
  a capped muscle 2 to 3 times too strong (`examples/art.rs`, "the same, three passes a substep": 19.9 deg at one pass
  and at three).
- A creature's parts skip Rapier's stabilisation passes (`VENDORED.md` change 6): the whole-body solve holds them.
- New levels: `body.fall_passes` 0 and `body.fall_rounds` 1 while falling or lying (a limp body's weak muscles flip
  most passes; three rounds settled only a third anyway), `getup.passes` 0 (was 3), `body.react_passes` 2
  (was 6), `body.moving_passes` 2, `body.steady_passes` 0.

`examples/art.rs`, known answers (whole against rows): two boxes held by motors and pushed move as one body (relative
spin 0, anchor gap 0); a chain of five twisted at one end is held in one step (rows: 0.147 rad/s of give left); a
capped motor bends 19.9 deg at one and at three passes.

`examples/suite.rs short`, native, M3 Pro, load average 7 to 8 (29 Oct), whole body against rows at today's settings:

| | whole body | rows |
|---|---|---|
| standing 30 s | 8 of 8 | 4 of 8 |
| pushes 20 to 80 N s | 16 of 16 | 8 of 16 |
| drops 1 / 2 / 3 m | stood / stood / fell | stood / fell / fell |
| shoved over, up again | 4 of 4 | 1 of 4 |
| get-ups | 12 of 12 | 6 of 12 |
| animals knocked over, up again | 3 of 3 | 1 of 3 |
| person standing / reacting / down / getting up (us, mean) | 22.8 / 30.9 / 26.2 / 27.9 | 31.9 / 47.3 / 36.1 / 37.4 |
| animal standing / reacting or down / getting up | 21.3 / 28.6 / 31.0 | 31.1 / 44.8 / 39.1 |

(Rows at these settings is not the old rows: its extra passes were taken off when the whole-body solve came in, so
it only shows the solve carries what the passes used to.) Wasm in Node (27 Oct, fastest of 5 runs): every state's
mean under 60 us; 95th percentiles over it: a dog falling 72 us, a person catching itself 62 us.

### Why the page said 300 to 500 us a step (29 Oct)

The ragdoll page's read-out said 200 to 380 us a step for one standing human, Node 31 to 41 us. The same wasm in Node
(`scratchpad gapcost.mjs`: one standing human, after 3000 warming steps):

| How the steps run | mean | p50 | p95 |
|---|---|---|---|
| back to back | 41 us | 40 | 48 |
| 8 ms apart, the thread asleep between (as the worker's clock) | 254 to 305 us | 254 to 295 | 458 to 478 |
| 8 ms apart, the thread spinning between | 36 to 52 us | 32 to 33 | 49 to 116 |
| 8 ms apart, spinning and sweeping 32 MB between (every cache cold) | 40 us | 34 | 67 |

Not the caches: the core. While the worker sleeps between steps macOS lets its core clock down, or moves the thread
to an efficiency core, and a step of 35 us of work takes 250 to 300 us of wall time. That is the OS saving energy on
a light thread, and nothing in the frame pays for it (the physics has its own worker and 8.3 ms a step), but the
read-out was not a cost. The worker's figure is now labelled wall time ("step N us wall"), and the ragdoll page has
**Measure the work**: the worker keeps its core busy 30 ms, then times 240 steps back to back (the world moves on 2 s).
`client.measure(steps)`, `__pg.measure()` for the checks.

The page, headless Chromium (29 Oct, three Measures a scene, mean/p50/p95 us):
- Standing (one human): wall 282 us; work 42/40/50, 36/30/40, 30/30/35.
- Getting up (one human): wall 380 us; work 55/50/75, 33/30/45, 31/30/35.
- Animals (dog, goat, cow): wall 384 us; work 132/130/160, 110/110/130, 109/105/125 (36 to 44 us an animal).
Every case is inside 60 us a creature. Any cost quoted from a page is to be taken with Measure, never the live line.

Perf: the page's Measure (playground only, nothing in the step)
Scales with: nothing per step; on demand, the steps asked for (240)
Worker: unchanged per step; a Measure holds the worker about 40 ms (30 ms wake, 240 x ~35 us)
Main thread: unchanged. Not measured: the game, which does not host this crate yet.

## 29 Oct 2026

### Walking by motion capture, knocked and walking on (plan S5, D14)

Kobina: "continue the work on the physics upgrades and the Euphoria clone". Next in the plan was S5: people moving by
motion capture who react when something happens to them and go back to it after.

**What it is.** `crate/src/creature/nerves/moving.rs`, a new mode of the nervous system (`Mode::Move`, 6). Mixamo's
Standard Walk (`walkRoot.fbx`), baked as a loop (`tools/clip_bake.mjs`: one cycle without the file's closing frame,
turned to travel along +z; 35 frames, 1.71 m a cycle, 1.47 m/s; the Medium Run too, 17 frames, 4.38 m/s), plays
through the muscles. The pelvis and chest are pinned (the get-up's capped spring and damper, now `getup::pins`,
shared) to where the clip has them along a track that goes the way the body is sent and turns towards it at
`move.turn`. The clip's own sway rides on the track. The legs whose feet the clip has down carry the weight. It sets
off and stops where the feet pass each other (the pose nearest standing). Knocked further off its path than
`move.give` (12 cm), or tipped past 0.6 rad, the pins let go and balance has the body as it is, moving (a stagger from
the first step); standing steady `move.resume` (0.8 s) later it walks on from where it stands, the way it is sent.
Reactions (look, flinch, brace, a hand to a wound) lie over the walk. API: `creature_move(id, use, heading)`,
`creature_stop(id)`, `clip_loop(clip, tx, tz)`; the report carries the pins' force, how far off its path, how far up
to speed and whether it is asked to move (CR.off, go, wants). New numbers, group Moving: `move.stiffness` 14,
`move.pin` 0.5 x weight, `move.rate` 12, `move.torque` 300, `move.give` 0.12, `move.resume` 0.8, `move.turn` 1.5,
`move.twist` 0.5, `move.lean` 0, `move.ramp` 0.6, `move.passes` 0, `move.rounds` 3.

**What it took to make a body of springs walk on a clip** (`examples/walk.rs`, each found by tracing contacts, pins
and headings a step at a time):
- The legs did the opposite of the clip (the body loaded the clip's swinging foot). Laying the clip on this body by
  its joints (`walk fk`): its rigid foot, heel to toe in one piece where Mixamo's bends at the toes, pushed a toe 9 cm
  into the ground at push-off, and the swinging toe scraped 2 to 3 cm under it, propping the body up on the wrong
  foot. Each foot is now turned about its ankle, no more than it must be, so heel and toe stay over the ground.
- Then it walked a second or two at a time: a swinging leg on springs trails its target, and the clip's clearance
  (a centimetre or two, as people walk) left none. A swinging ankle is lifted up to 4 cm by IK over its swing (a sine
  timed from the clip's own contacts; the thigh and shin turned the least way that does it). With that it walked
  30 s, 41.8 m. Stiffer joints (20, 25) and more solver passes had not helped.
- Turns let go. Three causes: the pins' turning damper pulled towards no spin, so it fought every turn (the pins now
  have a target spin: the clip's a frame ahead plus the track's turning); a planted foot held the clip's
  straight-ahead twist against the turning body (a planted foot now keeps the way it landed, its hip twisting under
  the turn up to `move.twist`, and a swinging foot comes round); and leaning into turns, laid on the clip, threw long
  turns off their path whichever way it pivoted (about the ground it pulled the pelvis in over feet still on the old
  line; about the pelvis, half turns still let go), so `move.lean` is 0 for now.
- Corners after a minute let go (the body lagged its pin 7 to 10 cm, scuffing): `move.rate` 8 -> 12.
- Stopping: it slows to a crawl, then to rest exactly where the feet pass (from the speed it has and the slowing's
  length, latched), then the joints go to standing with the pins easing to rest where they are (pulled over the
  middle of the feet it lurched backwards). It stands with a settling step or two.

**Checks** (`cargo run --release --offline --example walk -- secs=60 quiet [route=square|back] [build]`; native, M3 Pro):
60 s walking, no let-go, no fall: straight (85.8 m), round a 6 m square, there and back over 8 m (180 deg turns), for
the 1.75 m 75 kg man, a 1.2 m 25 kg child, a 1.0 m 16 kg toddler, a 50 kg woman, strength 0.6, 1.95 m 95 kg, 110 kg.
Quarter and near-half turns at 1.5 rad/s both ways; 2.5 rad/s lets go.

Shoves at the chest while walking (`walk battery`), what became of it:

| N s | behind | front | left | right |
|---|---|---|---|---|
| 20 | walks on | walks on | walks on | walks on |
| 40 | walks on | walks on | walks on | walks on |
| 60 | walks on | 2 steps, walks on at 2.7 s | walks on | walks on |
| 80 | walks on | 3 steps, on at 3.5 s | 5 steps, on at 2.9 s | 6 steps, on at 3.2 s |
| 120 | walks on | 1 step, on at 1.6 s | falls, up, on at 11.5 s | falls, up, on at 13.0 s |
| 160 | 2 steps, on at 2.5 s | 8 steps, on at 3.2 s | falls, up, on at 13.5 s | falls, up, on at 14.1 s |
| 200 | falls, not walking by 16 s | falls, up, on at 12.3 s | falls, up, on at 14.6 s | falls, up, on at 13.5 s |

The rest of the creature is as it was (`suite short`: 8/8 stand, 16/16 pushes, drops 1 and 2 m stand, 4/4 shoved over
get up, 12/12 get-ups, animals stand and get up; `art`: known answers unchanged).

The page: Walking scene on the ragdoll page (route square, there and back or straight on; shove at a part from a side
relative to its heading, Enter; the camera follows; read-out of the pins' force and how far off its path). Headless
Chromium: 40 s round the square, a 60 N s shove from the right walked through. In the pane: the same, no console
errors on the current build.

**Cost.** Natively, interleaved runs: walking 36.5 to 38.9 us a step (standing 23 to 24 in `suite`). Wasm in Node
(`scratchpad wasmwalk.mjs`, fastest of five runs, load average 20): walking 45.1 us mean, p50 44.8, p95 53.4; standing
34.8 / 33.3 / 45.0. Inside 60 us a creature. Tried and dropped: one round of the whole-body solve's active set while
walking (`move.rounds` 1): a fifth cheaper (29 to 31 us natively), but the child, toddler and 50 kg woman let go in
turns; 2 let go twice.

Perf: walking by motion capture (engine playground only; the game does not host this crate yet)
Scales with: active creatures walking (each one's step); nothing per frame on the page beyond the existing report read
Worker: walking 45 us mean / 53 p95 a creature in wasm (Node, load 20), standing 35 / 45 under the same load
Main thread: unchanged (the page sends a heading at most once a report)
Download: clips.bin 128 -> 143 kB (dev data, out of git); wasm 2156 -> 2146 KB
Per preset: n/a until the game hosts it (gameplay is the same on every preset)
Not measured: the kinematic tier (not built), several walkers at once, the page's Measure (load average 8 to 20 made
it noise: 126 to 312 us mean)

Open: the kinematic tier for crowds (parts following the clip as kinematic bodies, handed to Move on a hit), running
(lets go every few seconds), Mixamo's start and stop clips, a lean from where the feet land, quadrupeds on clips, the
let-go seen once just after a get-up walked on.

### The kinematic tier (29 Oct, later; plan D15)

Kobina: "Kinematic tier next". The cheap tier for crowds: people walking on a clip whose parts follow it exactly, made
physical the moment something is about to act on them, and back once they walk calmly again.

**What it is** (`crate/src/creature/mod.rs`, `nerves/moving.rs`): a creature its host allows it (`creature_tier`),
in Mode::Move under way at full speed, its pelvis within 5 cm of its path, not hit for 2 s, calm for 1 s and nothing
near, goes kinematic: each part becomes a kinematic body set each step to where the clip lays it (`Mover::glide`: the
clip on by a step, the track turned towards the heading, the feet laid; `place_all`: every part by its joints in one
pass), the offsets it had from the clip easing out over 0.25 s. No senses, nerves or muscles run; the senses' parts,
centre of mass and velocity are kept from the placing. Its joints are switched off and its parts' colliders too, with
one sensor capsule round the whole body (`proxy`, on the pelvis) standing in, so a ray (a shot, a pick) still finds
it. Each step one box query of the broad phase (`near`, `QueryFilter::only_dynamic`) looks for anything dynamic whose
gap to the body is under 15 cm or closing within 0.2 s; one found, or a push, grab, impulse, kick or blast on it
(`Sim::wake_item`, `wake_near`), or a lay, lift or velocity set, wakes it first: its parts turn dynamic with the
clip's speeds, joints and colliders on, and it walks on in Mode::Move, its pins taking whatever comes. Two kinematic
walkers pass through each other: keeping people apart is the host's steering. Also `creature_route` (back and forth
between two points; `Want::steer`), `creatures_summary`, CR.kin in the report.

**Found on the way:**
- Kinematic, the body never moved: the whole-body solve (D13) built trees from kinematic parts too (they have solver
  slots) and wrote its velocities over theirs. The vendored builder now takes only joints between two dynamic bodies
  (`VENDORED.md`, `examples/kin.rs`).
- A kinematic walker cost 13 us natively, 12 of it Rapier's: it assembled and solved the 16 joints between kinematic
  parts and kept 17 moving colliders in the broad phase. With joints and colliders off and the capsule in: 3.9 us
  alone, 2.7 us each in a crowd of 16.
- Woken by a push, it took none of it: a collider switched off weighs nothing, and the push came before Rapier's next
  step put the mass back. Each part's mass is now kept as additional mass while kinematic and given back as it wakes.
- The capsule on a dog (switched off, weightless) changed its get-up after a knock: the suite's dog stayed down,
  every run. Only bipeds move on clips, so only they have one; the people's results were the same to the digit with
  or without it. Not understood.

**Checks** (native, M3 Pro, load average 5 to 20 through these):
- `walk tier route=square|back`, 60 s, six builds (1.75 m, 1.2 m child, 1.0 m toddler, 50 kg woman, 1.95 m 95 kg):
  57 of 59 s walking kinematic, no let-go, no fall.
- `walk battery tier`: the same ladder as simulated (walks through 20 to 40 N s, staggers at 60 to 80, falls, gets up
  and walks on at 120+ sideways).
- A ball thrown at it (`walk ball=kg@m/s@t`), its speed 0.8 s after, kinematic against simulated: 20 kg at 6 m/s 1.25
  against 1.33 m/s; 5 kg at 12 m/s 3.78 against 3.97 m/s (off a wall it would come back at about 4.8 and 9.6). It
  wakes before the ball touches and takes the blow on its muscles.
- `crowd n=16 balls=2 secs=40` (a 20 kg ball every 2 s across 16 lanes 3 m apart): kinematic 87 % of the time,
  7.4 us a person, 5 falls; all simulated 33.6 us a person, 3 falls.
- `suite short`, `art`, the walk battery without the tier: unchanged.
- The page (Crowd scene, headless and in the pane): 16 and 40 people kinematic while calm; balls wake who they reach,
  they react and go kinematic again (in the pane 15 of 16, then 16 of 16 six seconds on).

**Cost.**

| | kinematic | simulated |
|---|---|---|
| one walker, wasm in Node (fastest of 5, load 15) | 4.6 us mean, p95 4.8 | 46.1 us, p95 52.8 |
| crowd natively (`crowd`), a person | 2.7 to 5.4 us (16 to 100 people) | 32 to 37 us |
| the page, 16 people calm, whole world a step (Measure) | 60 us | 680 us |
| the page, 40 people calm | 206 us mean, 160 p50 | 1777 us |

Natively, 100 kinematic walkers: 536 us a step, 170 of it the creatures' own (gliding and placing) and 366 Rapier's
(updating 1700 kinematic bodies and their islands). A walker parked (its bodies asleep, its snapshot written from the
clip) would take Rapier out of it: not built.

Perf: the kinematic tier (engine playground; the game does not host this crate yet)
Scales with: walkers (each a clip laid, 17 parts placed, one box query a step); kinematic ones collide with nothing
but dynamic bodies near them
Worker: a kinematic walker 4.6 us a step in wasm against 46 simulated; 40 calm people 0.21 ms a step against 1.78
Main thread: unchanged (the page reads one summary a tenth of a second)
Download: wasm 2146 -> 2161 KB
Not measured: the game's preset caps on walkers (no Quality field until the game hosts the crate), a kinematic person
standing (only walking glides)

Open: parked walkers drawn from the clip (no Rapier bodies moving), kinematic standing and idle clips, kinematic
walkers avoiding each other (steering), why the capsule changed the dog.

### The playgrounds' home, and staggers (29 Oct, night)

Kobina: "make me a playground home page that has a link to all playground. and a link back to home from each.
launch the playground for me to play with and I'll give you feedback. while I'm playing in the grounds, continue with
what is needed to get us to euphoria. also note that want to have this as a separate open source library for people
to use".

**Home.** `/playground.html` (src/playground/hub.ts) is the home of every playground: the engine's pages first, each
scene a link of its own (`ragdoll.html#walking`; `engine/physics/playground/pages.ts` lists them, `sceneFromHash` and
`hashScene` keep the address on the scene chosen, so a reload or a shared link opens it), then the game's five. Every
page links back: the engine's "← All playgrounds" (the page's `playground-home` meta, else the engine's own home),
the game's "← Home". The engine has a home of its own for when it is a library, `engine/physics/playground/index.html`
(home.ts, home.css, the panel kit's tokens, light and dark). Open source: plan D16 (what moving it out takes; Mixamo
clips cannot go with it).

**What was wrong with staggers.** Seen as film strips (`examples/walk.rs film=path` writes every part's joint and
centre of mass 24 times a second; `node engine/physics/tools/film.mjs frames.jsonl` draws them as stick figures from
behind and from the left in a headless Chromium; the Browser pane could not be used while Kobina played in it):
- knocked off its walk, the walker let go to standing balance, which stopped it dead: it stood with its arms out and
  shuffled, nothing like a stumble;
- shoved hard from the side, the body tipped over like a plank, feet together, knees folding into a squat; the steps
  landed short because the ground met the falling foot early (touched at 0.72 of the swing). At 120 N s it goes
  sideways at 1.6 m/s and up to 2.5 m/s as it falls: a fall, not a stagger anyone catches.

**Stumbling on in the walk** (`nerves/moving.rs`, `stagger.walk`, `stagger.catch`; plan D17). Knocked further off its
path than move.give, it no longer lets go: the walk keeps going, the track is drawn to the body (TRACK_FOLLOW 0.08 s)
instead of the pins pulling it back, the pins' pull along the ground eases off by 80 % (they still hold it up and
upright), each swinging foot is carried towards where the knock is taking the body (its pelvis's gap to its pin plus
its speed against the pin's over the pendulum's rate, the capture point's lead; at most 38 cm, reached as it lands;
lay_feet takes a carry beside the lift), a planted foot's carry eases out over 0.3 s so its leg, going back to the
clip's pose over it, brings the body back (SIMBICON's foot placement, on a clip). Arms flail and the head looks where
it goes (`behave::stagger`, the spinal oscillators). Caught (its speed against the clip, eased over a step, under
0.2 m/s for 0.35 s; latched until a new knock doubles it) the pins come back over 0.25 s. It lets go to balance as
before when tipped past 0.6 rad, carried off faster than 1.5 m/s, or not caught in 2.5 s.

Found on the way:
- Whole-body speed against the pelvis pin's speed swings by +-0.3 m/s over a stride (arms and legs), so "caught" was
  never true and every stumble timed out: the pelvis's own speed, eased over a step.
- Easing the pins whole let the trunk sink and tip while the feet caught it (tilt 0.16 -> 0.55 rad over 0.9 s, then
  let go and fell): only their pull along the ground eases now.

**Staggering from standing** (`balance.rs`, `stagger.*`). Once staggering (two steps, or knocked off a walk) with its
capture point well outside its feet, an urgency 0..1: the arms flail and the head looks where it goes; it gives up at
a lean of 0.95 rather than 0.8 and never only for how far out the capture point is (its steps chase it); it turns
towards where it goes at 1 rad/s with a capped helping torque about the vertical (the stay-upright assist's cap).
Tried and turned off by default, each measured on the standing push battery (47 of 72 stood with all of it off):
turning at 3 rad/s 41, leaning into it 43 (0.15 rad s/m) and 45 (0.05), quicker steps 41 (0.85). Kept as sliders.

**Checks** (native, M3 Pro, load average 10 to 18):
- `walk staggers` (new: 60 to 200 N s from four sides, each at five points of the walk's cycle; what became of it, the
  steps, how long on its feet). Hard shoves (120 N s and over) fell 47 of 60 before, 35 of 60 now, on their feet
  1.53 -> 2.34 s on average. 100 N s from the side: 8 of 10 fell before, none now (they stumble on, 1.6 to 1.7 s, or
  stagger in balance and walk on). 160 and 200 N s sideways still fall within 0.3 to 0.45 s, as a body knocked
  sideways at 2 m/s would.
- `walk battery`: 20 to 80 N s from every side and 120 from behind and in front now walk on in the walk (stumbling);
  falls from 120 sideways up, as before.
- `push` (standing battery): 47 of 72, as before. `suite short`: 8/8 stand, 16/16 pushes (80 N s now stands on all
  four sides), drops 1 and 2 m stand, 4/4 shoved over get up, 12/12 get-ups, animals stand and get up. `art`, `kin`:
  unchanged. 60 s walks, square and there and back, five builds: no let-go, no fall.
- `crowd n=16 balls=2 secs=40`: 0 falls (5 before), kinematic 91 % of the time (87).
- The page (headless, `scratchpad stumblepage.mjs`): Walking, kinematic, shoved 90 N s from the side: wakes, stumbles
  on 1.4 s ("stumbling on" in the read-out, CR.stumble), walks on, kinematic again at 2.5 s; the Staggering sliders
  on the Pushes, Walking, Crowd and Hit scenes; no console errors.

**Cost** (wasm in Node, `scratchpad wasmwalk.mjs --dir=`, fastest of five runs, the committed build against the new,
interleaved, second of two rounds; load 13): walking 46.6 -> 46.7 us, standing 34.3 -> 34.0, kinematic 4.6 -> 4.8,
walking shoved every 2.5 s 43.1 -> 44.6 (p95 58.9 -> 54.4). Within the noise; under 60.

Perf: stumbling on in the walk, staggering (engine playground only; the game does not host this crate yet)
Scales with: creatures stumbling (a few vector operations each a step); nothing per frame on the page
Worker: unchanged within noise (above); stumbling 44.6 us a step in wasm
Main thread: unchanged (one more float in the report)
Download: wasm 2161 -> 2172 KB
Per preset: n/a until the game hosts it (gameplay is the same on every preset)
Not measured: several people stumbling at once in the page; the look judged by Kobina

Open: a stagger that stays on its feet longer when knocked hard sideways (crossover steps that land; the body tips
over its stance foot in 0.3 s), staggering while running, the stumble's lean (from where the feet land rather than
laid on), a stumble that turns into a fall with steps (Euphoria's staggerFall going down).

## 30 Oct 2026

### The jitter Kobina saw (30 Oct, early)

Kobina, playing: shots and pushes look good, but "characters get a bit jiggly or jittery sometimes". Then: do the list
in order (jitter, uneven ground, running, car hits, grabbing, harder staggers, awareness, animals, tuning, into the
game), with awareness of surroundings added ("when someone throws something at them, they react").

Measured two ways. The page (`tools/judder.mjs`, new: headless, a walker's drawn pelvis and the following camera every
frame) and the bodies themselves (`examples/shake.rs`, new: each body's origin and centre of mass less a 13-step
Savitzky-Golay smoothing, per state, with the band spectrum of a part, a joint's servo step by step, and the peaks).
Five causes, four fixed:

1. **The drawing.** The page drew between the two newest snapshots by when each *arrived*. The worker's 4 ms timer
   brings one, two or three steps a frame, so bodies hopped: a 1.47 m/s walker moved 60 % further than its mean in one
   frame in 20 (J, frame-to-frame change of speed over speed, 0.26 to 0.37), and shook up to 13 to 14 mm against the
   camera. Now the client keeps four snapshots with their world times (`client.between(t)`), and the stage draws on a
   clock of its own, two steps behind the newest, run on the frames' time and eased towards that lag (`stage.ts`
   DRAW_LAG). First try eased before moving on, against the last frame's time, and ate the lag whole at 60 fps (found
   with the clock read-out: drawn time 0.2 ms behind the newest, a third of frames from one snapshot). After: no frame
   without a pair, drawn 14 to 18 ms behind, rate 1.00 +- 0.02; J 0.03 (kinematic walker; even drawing of this walk is
   about 0.02), no 60 % frames.
2. **The camera follow (Walking scene).** It panned by the creature report's centre of mass, which comes on its own
   clock a step or two ahead of the drawing. Now it follows the pelvis as drawn this frame, eased over a quarter second
   (`dummies.drawnAt`, `ragdoll.ts follow`). Against the camera, before -> after: kinematic walker max 13-14 -> 3.2
   mm, simulated walker 13 -> 5.7 mm.
3. **The kinematic walker's feet flipped.** At push off the clip points the rigid foot nearly straight down (heel 21 cm
   up, toe 4.5 cm under the floor), and the stepped sole correction (3 rounds of up to 0.6 rad on the lever's slope)
   found the toe under the ankle, where either way raises it, and flipped the foot 1.5 rad between steps: the foot's
   centre jumped 11 cm for 50 ms once a stride on each foot. Now each sole point's height is solved as the sine of the
   turn it is (`sole_wave`, `turn_to`): a low toe bends up, a low heel points, so the answer moves with the clip; an
   ankle too low for both holds heel and toe level. Also: a swinging foot's 1.2 cm clearance came in all at once with
   the clip's contacts (a centimetre at the toe in a step), now over the first few steps of the swing (CLEAR_IN); and a
   near-straight leg's knee, bent towards the clip's knee, had almost nothing to bend by and wobbled 6 mm a step
   sideways, now bent towards the clip's knee plus 5 % of the thigh the way the thigh faces (KNEE_FORWARD). Kinematic
   walker, worst part a step: p95 25.8 -> 4.1 mm, max 55 -> 8.9 (the rest is a swinging foot's real landing).
   Simulated walker: p95 6.9 -> 4.5, max 13.3 -> 8.9.
   The milder forms matter: the clearance over a sixth of the swing and the knee by the thigh alone each took 4 to 6
   more of 60 hard walking shoves to the ground (scuffing, a different swing). Over three builds (180 hard shoves):
   committed 115 fell (on feet 2.09 s), the sole solve alone 109 (2.23), all three as kept 117 (2.04): level with the
   committed within the test's spread.
4. **A whole-body tremor at 11.6 Hz** standing still: hands 1.6 mm, upper arms 1.3, thighs and shins 0.65, trunk 0.15;
   getting up the feet 4.3 mm at 10-20 Hz; lying the hands 2.3 mm at 15-20 Hz. Not the arms (any stiffness), not the
   limit rows, the foot's load cap or the target's speed (already off for people): the servo rows not converging with
   no extra solver passes. The planted ankle asks -0.7 rad/s all the time and gets +-0.1 using 2 of its 24 N m, the
   hip's torque swings +-25 N m at 11.6 Hz. One pass removes it: standing still worst part median 0.95 -> 0.00 mm, max
   2.1 -> 0.03; getting up (`getup.passes` 1) feet 4.3 -> 0.6 mm, max 31 -> 4.5; lying (`body.fall_passes` 1) hands 2.3
   -> 0.6, p95 8.0 -> 2.1, max 48 -> 11. Native cost (one person, fastest of three interleaved): standing 21.6 -> 25.1
   us, lying 26.0 -> 33.5, getting up 29.5 -> 32.6. **Not changed**: `body.steady_passes` 0 is Kobina's decision of
   27 Oct (made for cost, before this tremor was known); the three are his to trade, asked in the reply. Cheaper ways
   measured: leg stiffness 10 (tremor 0.25 mm, but 40 of 72 standing pushes held against 47), knees bent 0.3 rad
   (0.11 mm, a crouch).
5. Left: going kinematic, a part keeps its place but takes the clip's speed at once (a swinging foot 25 -> 33 mm a
   step, a 10 mm kink in the shake); the balance overlay comes from the report, a step or two ahead of the drawn body.

Also: the playground home's Impacts card lacked Newton's cradle (`pages.ts`).

**Checks** (native, M3 Pro, load 5 to 10): `suite short` 8/8 stand, 16/16 pushes, drops 1 and 2 m stand, 4/4 shoved
over get up, 12/12 get-ups, animals stand and get up; `push` 47 of 72; `walk battery` 20-80 N s walk on, 120 sideways
and up fall as before; `walk staggers` above; 60 s walks, five builds, square and there and back: no let-go, no fall;
`crowd n=16 balls=2 secs=40` 0 falls, kinematic 87 %; `art`, `kin` unchanged. The page headless (`scratchpad
allscenes.mjs`): every scene of both pages built and acted, no console errors.

**Cost.** Wasm in Node (`scratchpad wasmwalk.mjs --dir=`, fastest of five runs, committed build against the new, two
interleaved rounds, load 6): walking 43.4 -> 41.2 to 42.0 us, kinematic 4.5 -> 4.4, standing 32.0 -> 32.0, stumbling
42.7 -> 43.5 to 44.2 (within the noise). Page: per frame a loop over four kept snapshots and three stores an item drawn;
memory two more snapshot buffers (256 KB each at 8192 items).

Perf: the jitter fixes (engine playground only; the game does not host this crate yet)
Scales with: drawn items (three floats each a frame); walkers laid (one sine solve a foot a step, cheaper than the
three rounds it replaced)
Worker: unchanged within noise (above). Main thread: not measured, a loop of four and three stores an item
Memory: page +512 KB (two snapshot buffers). Download: wasm 2172 -> 2173 KB
Per preset: n/a until the game hosts it
Not measured: the page at 120 Hz (headless runs at 60); several hundred items drawn

### Uneven ground (30 Oct; plan D18)

Below the hips everything took one height: the ground under the centre of mass (balance), and the ground where the walk
started (the walk, set once in `Mover::begin`). Now:

- **Senses** (`senses.rs feel_ground`, `feel_under`, `probed`): a ray under each sole (from 60 cm over the ankle) and at
  up to four places the nerves ask about (`Nerves::ask`), each felt again only once it has moved 1 cm, so a body
  standing still casts none. A miss is never kept: the world's first step has no ray queries yet, and a foot kept the
  ground 60 m down (the first try's flat standing drifted 13 cm for it). The kinematic tier feels too, from where it
  places the parts.
- **Balance**: the hips from the lower supporting sole's ground (a foot on a kerb bends its leg, the other does not
  reach); each planted sole along its slope (at most 0.45 rad); a step lands at the ground felt at its target and
  lifts over the highest of the ground it left, where it lands, and a third and two thirds along.
- **Walking** (`moving.rs feel`): a planted foot on the ground felt under it; a swinging one from the ground it left to
  the ground where the clip sets it down (its swing's end on the track; one cycle's travel from where it lifted put a
  walk's first step, half a stride, two stairs up), lifted over a bump half way (ground standing above the line between
  them: counting the ends lifted a foot 15 cm too high up a ramp); each sole along the plane of its ground; the hips'
  ground follows the ground under the body but never more than 4 cm over the lower planted foot (set by that foot alone
  it jumped a stride's rise up a ramp as the foot behind lifted); the clip waits at 0.3 of its speed while a foot it has
  set down is still 4 cm over its ground and touching nothing (stepping down, the leg on the kerb lifted while it still
  carried the body and folded to 86 degrees).
- `body.feel_ground` (1; 0 as before), people and animals set down on the ground under them (`api.rs stand_on`, the
  world's queries brought up to date first: a person set down on the page's stairs stood inside the landing), the
  ragdoll page's **Ground** scene (slopes 10 and 20, a kerb, stairs up and down, a ledge, a ramp; standing or walking;
  shove), `examples/ground.rs`.

Tried and dropped (each measured on the 66 walks below): weight support by real contact rather than the clip's (24
through, 9 fell), slowing uphill by the slope (worse), the clip slowing for a body behind its pin (30 through, 12
fell), the landing reckoned from where the body is rather than the track (27, 8), stronger pins up a slope (`move.pin`
1: none through, none fell).

**Checks** (`examples/ground.rs`, one build, `body.feel_ground` 0 against 1; walks: three builds from two starts each):

| standing 10 s | off | on |
|---|---|---|
| slope 10 facing up | 14 steps, lean 9.4 deg | 0 steps, 7.5 |
| slope 10 across | 3 steps, 10.8 | 10 steps, 9.1 |
| slope 10 facing down | 10 steps, 13.7 | 0 steps, 6.0 |
| slope 20 facing up | 8 steps, 11.6 | 2 steps, 11.0 |
| slope 20 across | 6 steps, 9.7 | 2 steps, 4.2 |
| a foot dropped off a 15 or 30 cm kerb | falls | falls |

Shoved 60 N s from four sides on a 10 degree slope (up and across): 2 of 8 fell, now none. In front of a kerb (60, 80):
none fell either way. Set down with one foot dangling over a kerb's edge: 2 of 4 fell, now 3 (the test sets both feet
at the kerb's height; not a fair stance).

| walking, 6 walks each | off: through / let go, on / fell | on |
|---|---|---|
| flat | 6 / 0 / 0 | 6 / 0 / 0 |
| kerb up 15 cm | 0 / 1 / 5 | 3 / 3 / 0 |
| kerb down 15 cm | 5 / 1 / 0 | 3 / 3 / 0 |
| ramp up 10 deg | 0 / 3 / 3 | 0 / 5 / 1 |
| ramp down 10 deg | 3 / 3 / 0 | 6 / 0 / 0 |
| on a 10 deg slope, up | 1 / 4 / 1 | 0 / 5 / 1 |
| on a 10 deg slope, down | 6 / 0 / 0 | 6 / 0 / 0 |
| stairs up 17/28 x5 | 0 / 0 / 6 | 0 / 1 / 5 |
| stairs down 17/28 x5 | 5 / 1 / 0 | 5 / 1 / 0 |
| ledge 30 cm | 4 / 2 / 0 | 2 / 3 / 1 |
| ledge 60 cm | 1 / 5 / 0 | 3 / 3 / 0 |
| all 66 | 31 through, 15 fell | 34 through, 8 fell |

Open: up a slope the flat walk clip lags its pins 4 to 8 cm and sinks 10 cm below them (legs on the flat walk's angles
do not push the body up); up stairs its 70 cm stride lands two or three treads up. Wants an uphill lean and push, and
Mixamo's stair clips (not in tools/npc/mixamo/fbx). Standing with a foot dropped off a kerb still falls.

On the flat nothing changed: `suite short` all pass, `push` 47 of 72, `walk battery` as before, `walk staggers` over
three builds 117 of 180 (as after the jitter fixes), 60 s walks five builds both routes no let-go, `crowd` 0 falls
(kinematic 89 %), `art` and `kin` unchanged. The page headless (`scratchpad groundpage.mjs`, `allscenes.mjs`): every
ground standing and walking as natively, every scene of both pages, no console errors.

**Cost** (wasm in Node, fastest of five runs, the jitter build against this one, two interleaved rounds, load 5):
walking 41.0 / 40.7 -> 41.6 / 41.1 us, standing 31.5 -> 31.5 (still: no rays), kinematic 4.3 -> 4.6 (its feet move
every step: two to five rays), stumbling 40.1 / 40.0 -> 41.6 / 41.3. Wasm 2173 -> 2187 KB.

Perf: uneven ground (engine playground only; the game does not host this crate yet)
Scales with: creatures moving (up to seven rays each a step, none while still); scenery near their feet (Rapier's BVH)
Worker: walking +0.5 us, kinematic +0.3 us (7 %), standing 0, stumbling +1.4 (wasm, above)
Main thread: none. Download: wasm +14 KB
Per preset: n/a until the game hosts it (`body.feel_ground` 0 turns it off for a crowd that never leaves the flat)
Not measured: a crowd on uneven ground; scenery of thousands of colliders near the rays

### The tremor: one solver pass more, where it shakes (30 Oct; plan D19)

Kobina: "Yes, all three" (`body.steady_passes`, `getup.passes`, `body.fall_passes` from 0 to 1). Measured again first:
the pass for falling also runs while a body falls, flies or lies out cold, where it costs 10 us a step falling and 16 out
cold and steadies nothing (out cold p95 11.4 -> 15.2 mm, eight falls). The tremor lying is while it lies awake and
moving (`Mode::Ground`), so that got the pass, as `body.lie_passes` (1); `body.fall_passes` stays 0 for falling, flying
and out cold. Told Kobina in the reply.

`shake` gained `turn=rad` (the shove turned about the vertical), so one case gives several falls: lying and getting up
are each one chaotic fall otherwise, and a single fall said the lying pass did nothing (p95 7.3 -> 7.7 mm).

| shake, worst part a step (mm) | none: median / p95 / most | one pass |
|---|---|---|
| standing still (one run) | 0.95 / 1.88 / 2.12 | 0.00 / 0.01 / 0.03 |
| lying awake, eight falls | 0.45 / 5.58 / 30.6 | 0.42 / 4.29 / 15.9 |
| getting up, eight falls | 1.80 / 4.58 / 14.1 | 1.02 / 3.02 / 6.0 |

Native cost (shake, fastest of three interleaved for standing; mean of eight falls for the others, load 3 to 7):
standing still 21.6 -> 25.0 us, lying awake 30.2 -> 32.8, getting up 28.7 -> 33.4.

Checks: `suite short` all pass (8/8 stand 30 s, 16/16 pushes, drops 1 and 2 m, 4/4 shoved over get up, 12/12 get-ups,
animals); `push` 46 of 72 (47 with `body.steady_passes` 0 on the same build: one shove, the battery's spread); `crowd
n=16 balls=2 secs=40` 0 falls, kinematic 89 %; `getup` up at 5.7 s. The page headless (`allscenes.mjs`): every scene of
both pages, no console errors.

**Cost** (wasm in Node, `wasmwalk.mjs`, fastest of five runs, the uneven-ground build against this one, two interleaved
rounds, load 7): standing 31.6 / 31.6 -> 34.7 / 35.1 us, walking 41.4 / 41.8 -> 41.7 / 42.1 (unchanged), kinematic 4.6
-> 4.6, stumbling 41.5 / 42.0 -> 47.5 / 48.0 (its shoves put it down: lying and getting up now take the pass).

Perf: one extra solver pass standing still, lying awake and getting up (engine playground only; the game does not host
this crate yet)
Scales with: simulated people in those states (a crowd's calm people are kinematic and pay nothing)
Worker: standing still +3.3 us a person a step (wasm), lying awake +2.6, getting up +4.7 (native)
Main thread: none. Download: none (wasm 2187 KB)
Per preset: n/a until the game hosts it; the three numbers are params, so a preset can set them
Not measured: a crowd of simulated people standing still at once

### Running, and knocks while running (30 Oct; plan D20)

Item 3 of Kobina's list. The run (Mixamo's Medium Run, baked 29 Oct, 17 frames, 4.38 m/s) was on the page's API but
never shown: from standing it fell in under a second; with a slower start it ran 3 to 5 s and let go.

What was wrong, in the order found (`walk run dbg dbgs dbgm=from@to`, the last new: the legs' muscles each step):
- **It tipped by its own lean.** Let go at 0.6 rad from upright, but the run leans 20 to 28 degrees of its own. Now
  measured from the clip's chest.
- **It was never "caught".** A run's pelvis surges against its pin far more than a walk's within a stride, so after any
  stumble its speed against the clip stayed over 0.2 m/s and it let go after 2.5 s. Caught now under 0.12 of the clip's
  speed when that is more (0.53 m/s running); and on a fast clip falling behind it along its way is not counted (a
  knocked runner whose pins ease slows to 3.6 m/s against 4.4; caught, the pins bring it back).
- **The legs gave way under the landings.** At strength 2.5 it ran 20 s; at 1 its hips sank 10 to 18 cm under the pins.
  Tried and dropped: a stance leg carrying the body while the clip has it in the air (no change once the pins held);
  the stance legs' feed-forward set to what the clip's motion asks (up to 2.5 g, and closed-loop on the pin's height):
  it threw the body 20 cm over its pins, and closed-loop was no steadier than without. What works: stronger pins on a
  faster clip, `move.pin` x its speed over 1.5 m/s (`PIN_PACE`; a walk keeps 0.5). Four bodies (25 to 95 kg), 30 s,
  pins against weight: 0.5 none ran 11 s, 1.0 two of four, 1.25 and over all four.
- **The pins then hid every knock**: 120 N s from the side took it 12 cm off and it ran on as if nothing happened (the
  pins at 90 to 146 % of its weight all the time). Pins capped at a walk's along the ground made three of eight runs let
  go. So on a fast clip a knock is felt as a blow: the centre of mass's speed along the ground jumping 0.6 m/s in a step
  (`KNOCK_DV`, 45 N s on 75 kg), whatever the pins hold; then the stumble eases them along the ground as for a walk.
- **A calm runner stumbled every second or two**, three causes: the wait for a foot stepping down (uneven ground, D18)
  also waited on the flat when a run's foot landed late, and the body flew 14 cm past its slowed pins (now only to ground
  4 cm lower than it lifted from); Mixamo's run carries the left toe 6.5 cm up through its stance against the right's 4,
  over the bake's 6, so it was down 2 frames of 6 and that leg jolted the body 0.5 m/s at every left toe-off
  (`clip_bake.mjs`: a loop's toe is also down within 4 cm of its own lowest; walk and get-ups bake identically); and a
  run strays 12 to 20 cm from its pins within a stride, so the give, and the kinematic tier's calm, grow with the root
  of its speed over a walk's (`Mover::stray`, 1.71: give 21 cm, calm 8.5 cm). Left alone, the four bodies now stumble 0
  to 1 times a minute.
- **Corners**: at a walk's 1.5 rad/s a run leans 34 degrees; it now turns no faster than a walk's turn pulls it round
  (0.5 rad/s at 4.4 m/s). Round a 30 m square (`walk route=big`), four bodies, 60 s: no let-go.

Knocked while running (`walk staggers run`, three builds, 75 kg / 50 kg woman / 1.95 m 95 kg): every shove from 60 N s
stumbles on for about 2 s and runs on; 200 N s falls 2 of 5 from behind, 4 of 5 from the sides; hard shoves (120 and
over) 12, 35 and 1 of 60 fell. `walk battery run`: 20 to 160 N s run on, 200 falls from behind and the sides, from the
front it stops, stands and runs on. A kinematic runner shoved wakes, stumbles 0.46 m sideways for 120 N s from its
left, runs on, and is kinematic again within 3 s; left alone 26 to 27.5 s of 30 kinematic.

Walking unchanged (the two changes that touch it switched old and new in one build): `walk staggers` three builds 36 /
57 / 19 against 36 / 57 / 20; `walk battery` within a step or two; `ground` walks 35 through, 9 fell against 38, 11 (a
coin toss each); 60 s walks five builds, both routes, no let-go; `suite short` all pass; `push` 46 of 72; `crowd` 0
falls, kinematic 87 %. Page: Walking gains Gait (walk, run); running, its routes are four times the size. Headless
(`scratchpad walkpage.mjs --gait=1`): runs, goes kinematic at 2 s, shoved 120 N s at 8 s stumbles on, kinematic again
at 11 s, round a 24 m square; no console errors.

Open: a run let go falls from standing balance (feet together at 4 m/s, then forward), not a running fall; walk to run
without stopping (the switch jumps 1.5 to 4.4 m/s); a jog between them (jog.fbx, runSlow.fbx are on disk); the run is
crouched in Mixamo's clip (pelvis 7 cm under a walk's).

**Cost** (wasm in Node, `wasmwalk.mjs` with running, run kin and run hit added, fastest of five runs, this morning's
passes build against this one, two interleaved rounds, load 8): walking 42.6 / 43.1 -> 42.6 / 42.7 us, kinematic 4.7
-> 4.7, standing 35.7 / 35.6 -> 35.5 / 35.5, stumbling 48.7 / 48.6 -> 48.5 / 48.5; running 52.2 / 52.0 (the morning's
runner fell in 2 s: its 45 us was mostly lying), a runner in the kinematic tier 12.9 mean, 4.8 p50 (dynamic for its
first 2 s), a runner shoved every 2.5 s 51.5. Wasm 2187 -> 2189 KB. clips.bin unchanged in size.

Perf: running, and knocks while running (engine playground only; the game does not host this crate yet)
Scales with: simulated runners (52 us a step each in wasm, as a walker under a shove); calm runners glide at 4.8 us
Worker: walking, standing, kinematic, stumbling unchanged; a runner 52 us simulated, 4.8 kinematic
Main thread: none. Download: wasm +2 KB
Per preset: n/a until the game hosts it
Not measured: a crowd of runners; runners on uneven ground

### The running fall: a runner let go dives (30 Oct; plan D21)

Kobina: fix the running fall, then on to car hits. A runner let go (tipped, carried off too fast, not caught) went into
standing balance at 4 m/s: its legs went straight and together under a trunk pitching forward, stay-upright held the
trunk a quarter second, and it went down stiff as a plank (`walk run shove=200@4 side=behind film=`).

Tried first, and dropped: the legs running on under the falling body for a step or two (the clip's timing, quicker as
the body outran it; each swinging foot carried towards the capture point, at most 0.6 m from under its hip; a planted
foot held where it came down; each leg reaching from the hip as the body had it). From behind at 200 N s it took a
step and dived onto its hands, which looked right; but a planted foot with the body going 4 to 7 m/s over it is a pole,
and from the side it vaulted the body onto its head (spin 10 rad/s, 0.8 s standing on its head). With the feet set
nearer, the planted leg soft or weak, the end measured at the pelvis: no better. Falling at once with the standing
fall's legs (hips bent, knees bent, a catch on the knees) swung the legs over the head (0.11 s a fall on average).

Now (`nerves/mod.rs`, `behave::dive`): let go faster than 2.5 m/s along the ground on a run, it falls at once; the
arms reach for the ground (catch fall, or the hands to the head when tumbling) and the legs and back dive: hips 0.2 rad
back of straight, knees bent 0.9, the back arched 0.2, the head up. The run's own speed no longer counts towards
covering the head (`fall.protect`, 6 m/s, is now over the run's pace). Falling backwards, the dive is left to catch
fall's turn.

`walk runfalls` (new: hard shoves at the chest while running, 160 to 300 N s from four sides at points of the stride,
each fall watched from the moment it lets go: the steps before anything but a foot touches, what touches first, the
head's speed when it first touches, whether it covers its head, how long its legs are over its head, how long it goes
straight-legged and tipped) at `phases=16`, 144 falls, the old fall against the dive:

| | old | dive |
|---|---|---|
| hands first | 96 | 105 |
| head first | 24 | 18 |
| head touched (falls, mean, most) | 132, 3.5, 12.3 m/s | 113, 3.0, 9.4 m/s |
| straight-legged and tipped | 0.06 s | 0 |
| legs over the head (mean, most) | 0.02, 0.52 s | 0.07, 0.87 s |

The legs over the head are a tumble over its hands at 250 to 300 N s from behind (thrown to 8 m/s), where the old
fall landed on its face (head first 11 of 16 at 300 N s; the dive 3). At 200 N s and under the two fall alike, the dive
without the plank. Single falls are chaotic: the same 48 falls twice gave legs over the head 0.04 and 0.09 s, so the
table is three times that. Less knee bend (0.5, 0.3) or more hip (0.4): no better. `walk trips` (new: running into a
bar 8 to 20 cm high across its way, at six points of a stride): it runs over every one (it feels the bar on its way
and lifts the foot over it), so a trip is not yet a way to fall.

Walking untouched (`walk staggers` 36 of 60 as before); `walk staggers run` 12 of 60 as before. Page: every scene
headless, no console errors; Walking, run, 250 N s from behind: move, fall, ground, no standing between.

**Cost** (wasm in Node, `wasmwalk.mjs` run fall: running, 250 N s from behind every 5 s, only its falling steps timed;
the running build against this one, two interleaved rounds, load 11): falling 52.9 / 51.6 -> 59.1 / 54.6 us, walking
48.4 / 46.7 -> 48.0 / 48.4, standing 41.5 / 39.2 -> 42.7 / 39.2, running 58.7 / 59.1 -> 60.2 / 60.8. The dive is ten
joint targets a step; the fall itself goes another way (onto its hands), and the machine was loaded. Wasm 2189 ->
2191 KB.

Perf: the running fall (engine playground only)
Scales with: falling runners (a second or so each); nothing else changes
Worker: a falling runner 52 -> 55 to 59 us a step (load 11: within the spread); walking, standing, running unchanged
Main thread: none. Download: wasm +2 KB
Not measured: the page at 120 Hz with several runners falling at once

### Car hits: the engine's first vehicles, and a person struck (30 Oct; plan D22, D23)

Item 4 of Kobina's list ("being struck, rolling over the bonnet, riders thrown from motorbikes and bicycles; needs the
engine's own dummy vehicles first"). Done: the vehicles and a person struck. Not yet: riders.

**Vehicles** (`crate/src/vehicle.rs`; `Sim::add_vehicle`, `vehicles`; wasm `vehicle_add`, `vehicle_drive`,
`vehicle_report`, `vehicle_remove`). A chassis of the engine's primitives on Rapier's ray-cast vehicle controller (four
rays, a spring and damper each at 20 per kilogram, about 1.4 Hz, a fifth of critical; tyres' grip 0.9); its mass,
centre of mass and inertia set rather than taken from its shapes; it holds a speed (front-wheel drive), brakes, steers;
its driver brakes hard a set time after it strikes someone (`Vehicle::strike`, from the step's impacts in sim.rs); the
wheels are virtual items placed where the rays put them after the step, rolled by the distance gone. The rays see only
fixed ground (a body in the road is pushed by the chassis, not driven over). CCD on the chassis. Two kinds:
- a saloon, 4.6 m, 1300 kg: bumper 0.25 to 0.55 m up, bonnet edge 0.76 m, bonnet rising to 0.95 m at the windscreen's
  foot (a wrap-around distance of 1.9 m; at first 2.14 m, and no head ever reached the glass), windscreen raked 27
  degrees to the roof at 1.42 m;
- a van, 5.0 m, 2200 kg: a flat front 1.1 m up, a short bonnet, a steep windscreen to 2.2 m.

Braking: Rapier's controller follows Bullet's, which weighs the impulse along a tyre's way at half against its grip,
so a tyre brakes at twice its grip: braked to that a saloon stopped from 40 km/h at 1.8 g, and the person struck slid
off a car that had already stopped (thrown 6.7 m at 40 km/h). The brakes are capped at 0.85 g (`BRAKE_G`): 40 km/h
stops in 7.3 m (`carhit brakes`).

**A person struck** (`crate/examples/carhit.rs`: standing side-on, facing or back to the car, walking or running
across it, each at three places across its front; 20 to 50 km/h; the driver brakes as it strikes; what touched first,
where the head came down on the car and the wrap-around distance there, the head's speed against the car, how far the
body was thrown, its legs over its head, the head on the ground). Two changes to the nervous system came out of it:
- **Overwhelmed** (D23, `nerve.overwhelm`, `State::overwhelmed_ago`): falling, the body held its pose at 80 % of its
  strength until its reaction delay, so through the strike it went over the bonnet stiff as a mannequin, heads meeting
  the car at 0.65 to 0.8 of its speed. Now a blow from something moving (a hit's `fixed` marks the ground) that changes
  a part's speed by 3 m/s and the whole body's by 0.4 m/s makes it fall at once (walking or running, its pins let go)
  with its muscles at resting tone until the reaction delay after the last such blow (layer 4096). A runner's toe
  striking the ground made runners fall before the car came until the ground was left out; a light ball at a hand
  would have floored someone until the whole body's share was asked for.
- **Knocked out** (`body.out_tone`, 0.02; `body.tone` stays 0.06 for lying awake): at 0.06 a body knocked out on the
  bonnet held its legs straight up, standing on its head, for 0.4 s; at 0.02 they come over within a frame or two.

`carhit` (saloon; slack after the blow against held; and the references: Collins' throw formula, v = 12.5 x root of
the distance; heads striking at about the car's speed):

| km/h | head on the car (of 15) | wrap-around (m) | head against the car (m/s) | thrown (m) | reference throw (m) |
|---|---|---|---|---|---|
| 20 | 13 (held 6) | 1.6 | 4.8 (held 4.7) | 3.0 (2.6) | 2.6 |
| 30 | 14 (13) | 1.7 | 7.7 (5.6) | 5.8 (5.6) | 5.8 |
| 40 | 14 (14), 9 on the glass | 1.8 | 9.9 (7.9) | 10.1 (9.1) | 10.2 |
| 50 | 14 (14), 8 on the glass | 1.8 | 12.0 (9.9) | 14.4 (13.6) | 16 |

The van: head on its glass in 6, 12, 12, 14 of 15; thrown 3.9, 7.2, 13.1, 17.7 m. Legs over the head on the saloon 0.1
to 0.3 s a strike at 30 to 50 km/h: the wrap (in crash tests the legs swing up as the head strikes) and the body lying
head first down the sloping bonnet. Filmed (`film.mjs`, now drawing the car's outline): at 40 km/h side-on, the shins
taken, the body folded over the bonnet by 0.12 s, the legs up as the head lands, lying along the bonnet by 0.5 s,
sliding off its front as it brakes, on the ground at 1.3 s 10 m on. Facing the car, it ends head down in the corner of
bonnet and windscreen for 0.4 s before falling off.

Kinematic walkers and runners wake before the car reaches them (30, 50, 70 km/h struck as simulated ones are; the
test's own timing had to come from the pelvis, as a kinematic walker's senses keep no speed). Page: the ragdoll page's
Car scene (vehicle, speed, when the driver brakes, standing or walking or running across, the way it faces, where
across the front; Enter drives; a Car read-out: its speed, when and how fast it struck, how far the person went). Every
scene headless, no console errors. Unchanged: `walk staggers` 36 of 60, `walk run runfalls` (48 falls as before),
`suite short` every outcome, `crowd secs=40 balls=2` 0 falls, kinematic 87 %; knocked-down shake no worse.

**Cost** (wasm in Node, `wasmwalk.mjs` with car and car hit added, fastest of five, this morning's running build against
this one, two interleaved rounds, load 6): walking 43.4 / 43.1 -> 41.7 / 42.0 us, kinematic 4.7 / 4.6 -> 4.4 / 4.5,
standing 36.6 / 36.2 -> 34.8 / 34.8, stumbling 49.2 / 49.3 -> 47.9 / 47.7, running 52.6 / 53.0 -> 51.8 / 51.2, a
runner falling 48.1 / 47.5 -> 52.6 / 52.1 (the dive). A saloon driving by a standing person 44.0 / 43.9 against
standing 34.3 / 34.5: 9.6 us a step a car (the plan's budget 25). A person struck at 40 km/h, the 3 s after: 70.2 /
69.9 us a step, p95 108, person and car. Wasm 2189 -> 2213 KB (the controller and vehicle.rs 22, the dive 2).

Perf: vehicles and car hits (engine playground only; the game does not host this crate yet)
Scales with: vehicles (9.6 us a step each driving); people struck (70 us a step for the 3 s after, person and car)
Worker: walking, standing, running, stumbling, kinematic unchanged (within the spread); a falling runner +4.6 us
Main thread: none; the page draws a car's 13 boxes and 4 wheels as instanced dummies (no new draw calls)
Download: wasm +24 KB
Not measured: many vehicles at once; the page at 120 Hz

Open: riders thrown from bicycles and motorbikes (the vehicles and a rider held by breakable joints); trucks; seeing a
car coming and jumping or turning (item 7, awareness); a body run over (the wheels' rays see only fixed ground).


### Riders: bicycles and motorbikes, and riders thrown (30 Oct; plan D24, D25)

Kobina: "fix then running fall and the move on to the next item", then "Riders next" (item 4's last part).

**The bikes** (`vehicle.rs`): a city bicycle (15 kg, wheels 1.05 m apart, saddle 0.94 m, bars 1.03 m: a frame of
tubes) and a 125 cc commuter motorbike, Accra's okada (120 kg, 1.28 m, seat 0.8 m, the tank's back rising from the
seat, bars 1.04 m, a headlamp). Rapier's ray-cast controller on two rays in line; the wheels are solid pieces of the
chassis that meet anything but the ground while it runs. Each kind says where its rider sits (`saddle`: the hips over
the saddle, the grips, the pedals' axle and cranks or the pegs, the trunk's lean). Ridden, its rider steers it for the
heading it holds (a turn of at most 0.4 g of sideways pull at its speed) and it is held towards the lean that turn
wants; a blow that changes its speed by 3 m/s in a step wrecks it (down: no more rays, its wheels meet the ground).

**What did not work, and why riding has two tiers.** A rider simulated the whole time on holds to the bike:
- held up by a torque on the bike alone, the 15 kg frame swung under its 75 kg rider and the seat's hold pulled 8 cm
  sideways: off in 0.2 s. Held up as one body (a sideways force in every part, as rolls a rigid body): steady;
- the tyres: Rapier works a tyre's sideways grip out for the chassis alone, so a bicycle's 15 kg frame slid out from
  under its rider's sway; sized for both (`side_friction_stiffness`), it held;
- pedalling: each stroke's push on a pedal 11 cm off the middle twisted the light frame a quarter of a radian a
  second either way; steering for its heading against that, and leaning for the turn it made, rocked it over within
  seconds. Leaning for the turn its rider meant threw it out of turns it did not make;
- the rider's pelvis, held at 40 km/h, was stopped short every step by its own continuous-collision sweep, 7.7 cm
  behind its hold (a standing person moved at the same speed is not: only a body joined to the bike).
So (D25): while nothing is near, the rider **sits still**: kinematic, every part placed each step where the riding
pose (`nerves/riding.rs`: four limbs reached to the grips and the pedals or pegs, the trunk leaning, the head up)
puts it on the bike as the bike will stand after the step, its weight part of the bike's chassis; the pedals go round
(about 70 a minute at 18 km/h, at most 76) and the legs with them. Anything dynamic about to reach it (the walker's
`near`, its own bike aside), the bike jolted by 0.4 m/s in a step, or its host waking it, and it is **simulated**: its
parts go on at the speeds they were placed with, held to the bike at five points by springs only as strong as a rider
holds on (the seat 1500 N an axis and the pelvis's turn, each hand 450 N, each foot 400 N), its weight hung on the
bike; it coasts (no pedalling), the two held up together. It lets go when a hold is pulled 8 cm, a blow overwhelms it
(D23) or the bike goes over; calm for a second on its holds, it sits still again. Its parts and its own bike never
touch while it rides.

**Riding** (`examples/ride.rs`; native, M3 Pro): sitting still, a cyclist at 5 to 30 km/h and a motorcyclist at 20
to 80 km/h for 10 s ride straight, lean 0.0 degrees, the rider's speed against the bike 0.000 m/s (the trunk's and
hands' rms); braked hard from 18 km/h (bicycle) and 50 km/h (motorbike), they stop upright. Turns: 90 degrees at 18
km/h on the bicycle leaning 30 (the turn wants 31), at 40 km/h on the motorbike leaning 28; a U-turn at 25 km/h.
Simulated on its holds and braked at 0.85 g from 50 km/h, the holds pulled at most 1.3 cm.

**Crashes** (`ride battery`; each at three places, mean; the pedestrians' reference throws are Collins's as for car
hits, which accident reconstruction also uses for cyclists struck side-on (Fanta et al. 2010: Searle's formula
slightly under the real speed for cyclists)):

| saloon at | cyclist (15 km/h) struck, thrown | motorcyclist (25 km/h) struck, thrown | pedestrian reference |
|---|---|---|---|
| 20 km/h | 3.6 m | 2.5 m | 2.6 m |
| 30 km/h | 6.6 m | 4.0 m | 5.8 m |
| 40 km/h | 7.4 m | 7.4 m | 10.2 m |
| 50 km/h | 12.0 m | 11.9 m | 16 m |

Ridden into a parked saloon's side (the back door, the front door, the front wing): into a door the rider is stopped
by the car's side, the head on the roof's edge (2.2 to 5.3 m/s on a bicycle at 15 to 25 km/h, 2.4 to 10.7 m/s on the
motorbike at 20 to 60 km/h; knocked out from about 40 km/h); into the front wing it goes over the bonnet, thrown 4.9 to
10.6 m at 40 to 60 km/h. No closed formula exists for a rider into a car's side to check these against (reconstructions
use Searle's throw band and simulation); in crash tests the roof's edge is where riders' heads commonly strike, but
whether a rider should go over the roof of a saloon at 50 to 60 km/h is not checked.

Found on the way:
- a saloon striking a motorbike at 40 km/h rolled onto its roof: the struck bike, still on its rays, was pushed down
  through the road and the car rode up over it; and both having full continuous collision, which never sweeps two such
  bodies against each other, the bike's thin tubes sank 11 cm into the car's body in a step. Wrecked bikes meet the
  ground, and bikes do not sweep (the car's sweep stops at them): the most any car tilts in the battery is 6 degrees;
- (D22's) a vehicle added standing still to a world that had already stepped went NaN on its first step and Rapier
  switched it off for good (the wheels' braking friction divides by the chassis's effective mass, which Rapier works
  out in a body's first step: 0 x infinity at rest). Its wheels now push from its second step. Moving cars (the Car
  scene's) only clamped, which is why it was not seen.

Unchanged: `carhit` saloon and van summaries identical, `walk staggers` 36 of 60, `walk run runfalls` 48 falls,
`suite short` every outcome, `crowd secs=40 balls=2` 0 falls and kinematic 87 %. Page: the ragdoll page's Riding scene
(bicycle or motorbike, its speed, struck from the side, into a parked saloon or ridden on turning every 4 s; Enter sets
off; a Bike read-out: its speed and lean, the rider sitting still, simulated or off, how far it went); headless, no
console errors; the film tool draws the bike's outline.

```
Perf: riders on bicycles and motorbikes (engine playground only; the game does not host this crate yet)
Scales with: riders (sitting still, about 14 us a step with their bike); riders near anything or crashing (simulated,
  about 50 us a step each while it lasts)
Worker (wasm in Node, wasmwalk.mjs, fastest of five, two interleaved rounds, load 8 to 13):
  walking 44.8 / 42.8 us (the build before running falls and cars: 46.2 / 43.7), standing 35.7 / 35.8 (38.1 / 36.2),
  running 55.9 / 53.3 (53.6 / 53.5), stumbling 52.5 / 48.9 (51.1 / 49.9), kinematic 4.7 / 4.5 (5.0 / 4.8): within the spread
  a saloon by a standing person 48.6 / 48.5, a person struck 76.4 / 73.3 (this morning's car-hits build, at load 6:
  44.0 / 43.9 and 70.2 / 69.9; that build was not kept, so not side by side)
  a cyclist sitting still with its bicycle 14.2 / 13.4, a motorcyclist 15.0 / 14.1; two cyclists 6 m apart 33.4 / 31.6,
  1 m apart (each wakes the other: both simulated) 105.9 / 100.1; a motorbike into a parked saloon at 40 km/h, the 3 s
  from the crash, 86.7 / 81.7
Main thread: none (a bike's 11 to 13 primitives drawn as the page's instanced dummies)
Download: wasm 2213 -> 2248 KB (+35)
Not measured: many riders at once; the page at 120 Hz; the car scenes against the car-hits build side by side
```

Open: whether the car scenes' 3 to 5 us a step more than this morning is the change or the load; a passenger behind
the rider (okadas carry one); trucks; a body run over; riders seeing a car coming and braking or swerving (item 7);
riders going over a saloon's roof (unchecked).

## 31 Oct 2026

### Holding on: hands to walls, grabbing, teetering (31 Oct; plan D26, D27)

Kobina: "Grabbing next" (item 5: grabbing, hands to walls, teetering).

**What it does.**
- **Feeling for holds** (`senses.rs reach_around`): only while the body falls, is in the air, staggers harder than
  0.5 or has its capture point 20 cm past its feet, or teeters: one shape query round the shoulders and a point
  projection on each thing found, for each arm the nearest wall or hold within 0.75 m of its shoulder, over 0.5 m off
  the ground, ahead the way it goes or out to that arm's side, a thing to hold preferred. A hold is anything a hand can
  close round (a ball, capsule or cylinder 6 cm thick or less, a box that thin one way, or a box's edge: a ledge, a
  wall's top, a car roof's edge); anything else is a wall. Dynamic things under 40 kg are not held; creatures are not.
- **Hands to walls** (`behave::reach_hold`): the arms go for the wall straight, as far as they reach, so on it the arm
  takes the body's weight along its bones (reached for with the elbow bent, the arms folded under a 150 N s shove and
  the head met the wall); with a hand on it a quarter of a second, its feet down and the capture point past its feet,
  it pushes itself off, the arm square to the wall, the legs straightening.
- **Grabbing** (the creature's `grip_hands`): a hand that reaches a hold, or touches anything within 20 cm of it,
  closes on it where it is nearest the palm: a spring capped at the grip (`hold.grip` 450 N each way, by strength and
  size), so a falling body is slowed only as hard as a hand holds; pulled 10 cm off, it lets go. A held hand's point
  joins the support polygon (`Senses::lean_on`): its balance settles while it holds instead of stepping against the
  arm. It lets go once it has stood steady `hold.for` (1 s), or 1.5 s after its capture point is back over its feet;
  falling with a hand held and its feet under it, it stands again from a lean of up to 0.5 rad.
- **Teetering** (`balance.rs`, `behave::teeter`): standing, the ground is felt 20 cm past the feet the way the
  capture point runs; 0.4 m lower (`teeter.drop`) is an edge, kept for 0.3 s. No step goes over an edge: it holds on
  with its ankles and hips while both arms circle together, and goes over only when it cannot.

**What did not work.**
- the hold point is the nearest to the shoulder, which moves as the body does: a hand reaching for a post was seldom
  within 6 cm of it, and closed on it in none of 16 shoves; closing on what it touches near the hold, 8;
- reaching for anything at every step a shove needed: a gentle sideways shove at a rail set the arm reaching, the
  reach upset the balance its one step would have settled, and it fell in 3 of 16 where without holding on none did.
  Reaching only past what steps can catch: none fell, as without;
- holding on, the balance did not count the hand: it staggered against the arm for 6 s, let go and grabbed again.

**Checks** (`examples/reach.rs battery`; native, M3 Pro; on against `hold.on` and `teeter.on` 0):

| shoved towards | shoves | a hand on it first | a hand held on | fell | head on it over 1.5 m/s |
|---|---|---|---|---|---|
| a wall 0.5 to 1.1 m ahead or to its left, 60 to 200 N s | 24 | 13 (8 off) | - | 1 (1) | 12 at 3.5 m/s (10 at 3.9) |
| a rail 1 m up, 0.4 or 0.6 m away | 16 | 5 (3) | 7 | 0 (0) | 0 (0) |
| a post 8 cm thick, 0.4 or 0.6 m away | 16 | 3 (0) | 4 | 2 (1) | 5 at 4.0 m/s (4 at 4.7) |

| at a 2 m ledge, toes 3 to 20 cm from its edge | 30 to 90 N s | 120 and 150 N s |
|---|---|---|
| teetering on | stood (teetered from 60) | over the edge after teetering 0.3 to 0.9 s |
| off | stepped off from 60 N s (12 of 15 over) | over |

A wall shoved at hard and close is still met by the head: arms that reach it in time cannot stop 75 kg at 2 m/s (an
elbow holds about 50 N m; stopping it within the arm's 0.3 m wants 500 N, 125 N m). Filmed (`reach wall ns=150
d=0.8 film=`): the arms up straight by 0.17 s, the hands on the wall, the body leaning on them, pushed off by 0.7 s,
standing.

Unchanged with both off: the saloon battery (one 20 km/h detail moved, from a hand on a bonnet no longer counting as
on the ground). With them on, a struck person reaches for the car's edges: thrown 9.5 m at 40 km/h (10.1) and 14.3 at
50 (14.4), the head down on the ground slower (3.6 and 5.0 m/s against 4.0 and 5.7). Riders: cyclists struck 3.2 /
6.3 / 7.4 / 12.0 m (3.6 / 6.6 / 7.4 / 12.0), motorcyclists 2.5 / 4.1 / 7.1 / 11.2 (2.5 / 4.0 / 7.4 / 11.9). `walk
staggers` 36 of 60, `walk run runfalls` 48 falls as before, `suite short` every outcome, `crowd secs=40 balls=2` 0
falls and kinematic 87 %, `ground` 35 of 66 through and 8 fell (9 with both off). Page: the ragdoll page's Holding on
scene (a wall, a rail, a post or a ledge; how far; the shove; ahead or to its left; the ledge's height; Enter shoves;
the Holding on group of numbers); headless, every scene of both pages with no console errors.

```
Perf: holding on (walls, rails, posts, edges) and teetering (engine playground only; the game does not host this crate yet)
Scales with: people falling, staggering hard or teetering (one shape query each a step while it lasts); hands holding
  (a joint each)
Worker (wasm in Node, engine/physics/tools/holdcost.mjs, one build, on against off through the numbers, fastest of five, load 2 to 4):
  standing 35.2 against 35.1 us, walking 43.1 against 43.2: nothing (the senses look only while it falls or staggers)
  shoved at a wall, the 3 s after: 54.7 against 51.0 (+3.7: the arms on the wall, more contacts)
  shoved at a rail: 49.4 against 49.6; teetering at a ledge: 45.0 against 48.8 (it stays up rather than falling off)
Main thread: none
Download: wasm 2248 -> 2267 KB (+19)
Not measured: many people at once by holds; the page at 120 Hz
```

Open: grabbing another person (Euphoria's grabs people; creatures are not held yet), a hand to a wall while walking
(stumbling into one), stepping back from an edge once steady again, the arms' windmill tuned against a recording.
