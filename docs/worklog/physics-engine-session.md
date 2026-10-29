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
