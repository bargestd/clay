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
