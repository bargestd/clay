# Game session: physics, animation, graphs, driving

Started 25 Oct 2026 on Kobina's request: "start with a physics engine then a character animation engine just like
natural motion's euphoria, then let's build a blue print system, including everything it needs to work (the
node-graph shape/types should be easy for AI to generate). then let's use it to build the ability to take a car/motor
bike and drive it around the city (we'll build the flying later). If I missed something fill it in. plan these well
(check list style) then let's execute them. Remember: to keep things off the main thread; our perf requirements; if
wasm allows for multiprocessing, let's take advantage of it." Then, mid-plan: "take your recommended decisions, when
you finish give me a report so I can request for changes".

The plan, with the decisions taken and why: `docs/game/plan.md`.

## What there is

| Part | Where | Notes |
|---|---|---|
| Physics crate | `wasm/accra-phys` (Rust, Rapier 0.36.1) -> `src/wasm/phys` | 2.06 MB wasm, 0.75 MB gzip; loaded only when the game starts |
| Game worker | `src/workers/game.worker.ts` | 120 Hz fixed step, catch-up capped at 4 steps; asks for collision chunks |
| Shared memory | `src/game/shared.ts` | input block, three snapshot slots, control block; message fallback |
| Page glue | `src/game/game.ts`, `src/game/input.ts` | `?game=1`; G stops / starts; draws from snapshots |
| Collision builder | `src/gen/collide.ts`, `gen.worker.ts` job kind `collide` | three parts a chunk (ground + buildings + walls; decks; sidewalks, kerbs, furniture) |
| Vehicle model | `wasm/accra-phys/src/vehicle.rs` | ray wheels, Pacejka-form lateral grip, friction circle, gearbox, anti-roll, okada lean |
| Chase camera | `wasm/accra-phys/src/camera.rs` | swings behind, look-round settles back after 2 s, kept out of walls by a cast |
| Native test drive | `wasm/accra-phys/examples/drive.rs` | `cargo run --release --example drive` |
| Dev server | `accra-game` (:5199, `tools/vite.game.config.ts`, HMR off) | |
| Isolation | `vite.config.ts` (dev, preview) and `public/_headers` | COOP same-origin, COEP require-corp; nothing the game loads is cross-origin |
| Characters | `wasm/accra-phys/src/{anim,character,ragdoll}.rs` | clips into local rotations, FK per skeleton, leg IK planting; kinematic controller; 14-body active ragdoll (force-based muscles), Balance / Fall / Limp, get up |
| Drawing | `src/game/draw.ts` | the street-life kit's models and material (`LifeKit`), own record texture, live bone texture; debris with its renderer's model |
| Graphs | `src/game/graph/{types,nodes,compile,runtime,schema}.ts`, `src/game/graphs/*.graph.json` -> `generated/` | `npm run graphs` (`--check`, `--schema` writes `docs/game/graph.schema.json` and `docs/game/nodes.md`); guide `docs/game/graphs.md` |
| Graphs window | `src/editor/ui/GraphEditor.tsx`, `graphEditor.css` | React Flow 12.12 in the car editor's style; saves through `tools/vite.graphs.ts` (`/__graphs`) |
| Breakables | `lib.rs` knock_loose, `props.rs` (loose bodies, crown), `src/game/broken.ts` | the renderers that skip what is down: props, street lights, signs, signal poles and heads; `src/game/cables.ts` drops the wires |
| Damage | `wasm/accra-phys/src/damage.rs` | built new (Kobina: not crash-sim's) |
| Spawns on roads | `statics.rs` road_near, `src/gen/roads.ts` carriageways, node `world.road` | the kerb-side lane of the nearest carriageway (vehicles keep right), or its edge on foot |

Keys while playing (`src/game/input.ts`): W A S D (or arrows) walk or drive, Space jump / handbrake, Shift sprint, F
in or out of the nearest vehicle, E horn, H lights, C camera, R reset, Q road rage (pad X), mouse (click for pointer
lock) and wheel look round and zoom; dev: B drops a box and a ball where the camera looks, 1 a car and 2 an okada on the road nearest where
the camera looks with you at the wheel, 3 you on foot there, X a shove.

## Measurements

25 Oct 2026, M3 Pro, Chromium (the Browser pane), High, `?game=1&phys=drop`, the machine shared with other sessions.

- Collision jobs, in the generation workers, after the city had loaded and the camera jumped 1.6 km (so the drawing's
  jobs ran beside them): ground + buildings + walls 15 to 27 ms, decks 17 to 23 ms, sidewalks + kerbs + furniture 9 to
  14 ms a part on average, longest 36 to 48 ms (the job budget is 50). One part of a road mesh took 60 ms before the
  roads were split into two parts.
- Into the world, in the game worker: the drivable meshes' inner edges are welded so wheels do not catch on them
  (about a microsecond a triangle): a 23,500-triangle part took 22 ms in one go. Cut into pieces of 1,500 triangles
  and put in a few a tick under a 1.5 ms budget: 0.4 to 0.8 ms a piece on average, 2.8 to 3.7 ms the longest.
- Heightfield at the terrain mesh's own 7.8125 m vertices, split along the same diagonal as src/render/terrain.ts:
  4,225 samples a chunk (was 63,504 at 2 m), and the ground collides where it is drawn.
- Step: 0.009 to 0.017 ms with no bodies, 0.06 ms with six loose bodies, 0.07 ms with a car (worker, moving average).
- Native (`examples/drive.rs`): one car, a step 2 us. Sedan settles with its ground point at 0.000 m; 0-60 km/h 4.7 s,
  0-100 8.8 s, 186 km/h after 30 s; braking from 100 km/h 40.2 m in 3.0 s; holding S after stopping reverses, capped at
  25 km/h; 0.84 to 0.91 g in steady corners at 54 to 60 km/h, 2 degrees of roll; climbs a 15 cm kerb at 20 km/h; the
  handbrake at 50 km/h turns it 85 degrees, sliding 57 degrees to its heading. Okada: upright at rest and when stopped,
  leans 43 degrees while turning 41 degrees a second at 58 to 68 km/h.
- Page: cross-origin isolated (`crossOriginIsolated` true), the worker ready 467 ms after the game started.

Later on 25 Oct (native, `cargo run --release --example <name>` in `wasm/accra-phys`):

- `person`: walk 1.32, jog 2.78, run 5.04 m/s; shoves of 30, 60, 100 N s stood, 160 fell and got up (Balance 0 s,
  GettingUp 1.6 s, Animated 2.7 s), 31 us a step while down; a car at 30 km/h knocks a person Limp.
- `idlecheck`: every spiderbench standing clip slides its feet 7 to 28 cm (the clips, not the FK: FK matches the bake
  exactly), hence the leg IK planting; standing still the planted foot moves 0.000 m.
- `crash`: a car into a wall at 50 km/h: one dent event, the front pushed in up to 0.36 to 0.38 m, the back 0.
- `breakaway`: a street light stands at 12 km/h and comes loose at 40 (the car carries on at 40). Fallen, it turned
  113 to 215 degrees a second for 12 s and more before the fix (rolling about its length on the heightfield, pushed by
  the heightfield's inner edges), and 0 from the second second after (inner edges fixed, the arm in its shape).
- `drive`: parked on a 4% camber with nothing pressed it moves 0.019 m in 10 s (it crept 0.18 m sideways before the
  hold); off the throttle from 100 km/h it is down to 50 after 354 m and 17.3 s in gear (it coasted as if in neutral
  before); the stopped okada no longer rolls on at 4.6 km/h. Acceleration, braking and cornering unchanged.

In the page (the pane, M3 Pro, High, the machine loaded: Kobina's Brave and another game tab):

- The trees' step in the collision job: 0.0 to 0.4 ms a chunk for 3 to 65 trees (Makola); the jobs themselves ran 60 to
  300 ms on average this afternoon for all three parts alike, the unchanged parts too (load, not the trees: the same
  parts ran 15 to 27 ms this morning).
- Put into the world: 0.3 to 1.8 ms a piece on average; one run showed a 306 ms piece while driving, not reproduced
  since (worst 2.3 to 12.8 ms in later runs), being watched (temporary logging of pieces over 15 ms in the worker).
- A car into a signal mast at 40 km/h: the mast came loose (one loose body), the High renderer drew 15 poles instead
  of 16, the car carried on at 30 km/h with its front dented.

Game on against off (`node tools/gameprof.mjs --rounds=3`: headless Chromium, uncapped, 1920 x 1080, High, page loads
on / off in turns at the same street pose, Makola, 2.2 m up, heading -160, pitch -21; 240 frames each; the machine
shared with Kobina driving the game in the pane, so the GPU was busy):

| Round | Off: p50 / p99 / max | On: p50 / p99 / max | Game's update (main thread) | Worker step | Collision jobs (avg, max) |
|---|---|---|---|---|---|
| 0 | 18.08 / 31.70 / 34.07 | 14.92 / 21.86 / 23.27 | 0.04 ms | 0.118 ms | 43 + 42 + 31 ms, 168 |
| 1 | 19.75 / 29.77 / 31.86 | 16.33 / 26.67 / 34.43 | 0.04 ms | 0.147 ms | 54 + 54 + 39 ms, 304 |
| 2 | 19.97 / 31.17 / 33.32 | 18.30 / 28.26 / 30.38 | 0.04 ms | 0.126 ms | 39 + 58 + 33 ms, 101 |

- The off rounds disagree by 1.9 ms (the skill's limit is 0.3), and the on rounds came out faster than off: the
  frame-interval difference is under the noise of a busy machine, so the frame cost of the game is *not measured* by
  this run. The main thread was the limit (its frame 15.6 to 19.1 ms against intervals of 14.9 to 20.0).
- Measured directly and solid under load: the game's update on the main thread 0.04 ms a frame standing, 0.06 ms
  driving (budget 0.2 on High); a worker step 0.12 to 0.15 ms (budget 1 ms).
- Driving 8 s at up to 93 km/h: p50 16.4 to 18.1, p99 28.7 to 31.9, max 32.4 to 35.7 ms (the camera moving, streaming).
  The longest gap between snapshots 32 and 36 ms in two runs, **330 ms once** (round 0; the worker stalled; put-into-
  the-world max 8.5 ms, so not insertion). Not found yet: `?gamelog` now logs a tick over 20 ms by its parts (steps,
  chunks wanted, arrived, put in, dents) and any wait over 50 ms between ticks.
- Collision jobs averaged 31 to 58 ms with a longest of 101 to 304 ms: over the 50 ms job budget under this load (15
  to 27 ms, longest 48, this morning). To measure on a quiet machine; if they stay over, split part 0 again.

Not measured yet: the frame cost on a quiet machine, the bench drive, Low and Medium, phones.

### 25 Oct, later: Kobina's list (collisions passed on, bus stops, trees, road rage) and the camera drop-up

- People and cars through people and cars: passed to the traffic session (local_cc841675: the player on foot against
  the sim's people and cars, the sim's own avoidance), not done here.
- Bus shelters (633 in the city) were not in the collision: now one compound shape (back, ends, seat, roof:
  `props.rs` shelter). Native (`breakaway`): a car at 20 km/h stops against one; at 45 it tears it down (500 kg), the car
  on at 41 km/h, the shelter tumbling and still within 3 s. Its paint rule moved to `src/render/kit/shelterPaint.ts`
  so the collision (in the generation workers, without three.js's kit) knows it.
- Trees: a car's jolt against a trunk shakes the tree (an event to the page, four at once in the shaders' uniforms);
  a thin one (under 0.6 m across) snaps and falls, drawn by the vegetation's own materials from the plant's packed
  numbers carried in its collision record (`PRIM_REC` 14: look, scale, height); the standing one left out by a list of
  32 places in the shaders (impostors and shadows too). Native: a 0.3 m trunk breaks at 40 km/h and lies on its side
  within 2 s; a 0.7 m one stops the car. In the page: hit at 48 km/h, the tree fell and lay with its crown and shadow;
  at 17 km/h the tree swayed (strength 0.31) and stood.
  - The first fallen trees landed on their heads: a pole's launch (with the car's speed, top lagging) flipped a tree
    over the car; then, tipped forwards, its crown struck first and it went on over it. Now a tree tips about its foot,
    its turn damped as branches drag (2.5), and cars' bodies pass it (their wheels ride over the trunk).
- What the trees' shader work costs (`node tools/vegfxprof.mjs --rounds=4`: headless, uncapped, 1920 x 1080, High,
  among trees at Korle Lagoon, 6 m up; nothing struck or down against the worst case, 32 trees down inside the view's
  box and four kept swaying, in turns in one page; the machine shared with Kobina's pane): p50 14.26 -> 14.17 ms, p99
  23.51 -> 23.45 ms. No difference to see: the plain rounds alone spread 0.8 ms, so its cost is under that. With
  nothing struck or down the loops do not start (two uniform tests a vertex).
- The editor's status bar has a camera drop-up (before the speaker): the game's camera or the editor's; the editor's
  flies free with the game running on and its keys off (`GameMode.setView`, `EditorHost.gameCamera`).
- The start graph spawned nobody when the camera looked at nothing near (a level view restored by the editor): it now
  puts the player at the road nearest the camera itself (node `camera.position`).
- The Graphs window's new-graph button used `prompt()`, which the app's browser does not have: a name field in the list
  now, checked as it is typed.

### Road rage, begun (Kobina: "download the road-rage clips from Mixamo in my Chrome ... then bake them")

- The clips are the game's alone, in a pack of their own (`public/data/v1/npc/rage.bin`/`.json`, half floats, the
  rig's 18 x 12 a frame): the game draws its people from live bones and its worker reads the rig's columns only
  (`anim.rs` takes the other skeletons' joints from the people pack's first frame), so they stay out of people.bin and
  the street's clip texture (2,015 of WebGL2's 2,048 rows).
- `tools/npc/rage_bake.mjs`: nine clips (five from the waist up, three whole, one seated driver), baked by
  mixamo_bake.mjs's `bakeClip` as one-offs (their wander taken out); `--stand-in` bakes them all from a walk on disk:
  819 frames, 346 kB, the path working end to end.
- `wasm/accra-phys/src/gesture.rs` (new, not yet declared in lib.rs: the traffic session holds lib.rs): a gesture
  played over a person's own pose from the waist up or whole, faded in and out, once or round for as long as asked,
  the person turned to face what it is aimed at (4 rad/s); a near-miss test (a vehicle passing a person's side within
  a metre or two at speed). Checked to compile in a copy of the crate.
- Downloaded 25 Oct from mixamo.com in Kobina's Chrome (signed in there; Claude in Chrome connects to Google Chrome,
  not Brave), FBX binary, without skin, 30 frames a second, no keyframe reduction, on the character Mixamo had
  (Ch01: its bones are `mixamorig12:`, so mixamo_bake.mjs now takes any number after the prefix; switching to Remy
  would have discarded Kobina's). Chrome held every download after the first until Kobina allowed mixamo.com to
  download multiple files.
- The pack: `node tools/npc/rage_bake.mjs` -> rage.bin 426 kB (1,010 frames) + rage.json. Contact sheets (gait_sheet
  on a copy as gait.*) look right: the fist raised and shaken, the shove a two-handed lunge, the jump back a crouch and
  leap, the driver waving an arm in his seat.

| Clip | Mixamo | Frames | How |
|---|---|---|---|
| rageArms | Angry Gesture | 67 | waist up |
| rageFist | Shake Fist | 74 | waist up |
| rageYell | Yelling | 236 | waist up |
| ragePoint | Angry Point | 74 | waist up |
| rageArgue | Standing Arguing (its first 10 s) | 301 | waist up |
| shove | Male Action Pose, Pushing With Both Hands (a pose, held 0.8 s) | 2 | whole |
| shoved | Shove Reaction, Standing Reaction To Shove | 91 | whole |
| startle | Dodging Back, Jumping Backwards Dodge (carries 2.12 m) | 81 | whole |
| seatRage | Sitting Angry, Sitting Highly Aggravated | 84 | seated |

- A one-off clip (kind `once`) used to be turned to face the way it travelled, as a start or a stop is: a gesture
  that goes nowhere was turned any way at all (rageFist's 1 mm of travel), and the jump back was turned round to jump
  "forward". It now keeps the way it faced at its start (`mixamo_bake.mjs`; the people pack has no `once` clips, so it
  is unchanged), and records where it carries the body at nine points (`path`, the startle's only).

Wired in once the traffic session handed the shared files back:

| Part | Where |
|---|---|
| Gestures | `wasm/accra-phys/src/gesture.rs` (Gesture, Move: whole / seated / a held pose / a path; near_miss), `character.rs` (play, queue, perform over the walk, carry through the controller, plant eased off under a whole one, `sit`, `shift`), `anim.rs` (`moves`, `local_of`) |
| Watch and exports | `wasm/accra-phys/src/rage.rs` (EV_NEARMISS 9, EV_BUMP 10; set_rage, set_seat_pose, char_gesture, char_gesturing, person_near; seat_people, rage_watch) |
| Street people | `traffic.rs` (`adopt_person` split out of the knock; `take_person_standing`; `street_walker`, `street_car`; not handed back while gesturing) |
| Seats | `MODEL_REC` 8 -> 12: the cabin's seat (`vehicles.json` models[].cabin.seat) and whether there is one |
| Worker | `game.worker.ts`: rage.json/bin (optional) after the people's clips, each frame widened to the people's row; the seat pose from `vehicles.json` driver.poses.rig; events 9 and 10 |
| Graphs | `nodes.ts`: event.nearMiss, event.personBumped, personUp's `by`, person.gesture, person.gesturing, person.isPlayer, person.near, the action `rage`; `runtime.ts` Ctx; `src/game/graphs/road.rage.graph.json` |
| Page | `input.ts` Q (pad X); `draw.ts` the player's car's stand-in driver not drawn while the player is drawn seated (record state 3) |

Also fixed on the way: the floating origin moved every body when it recentred but not the people's own positions
(`Character.pos`, the drawn root): walking more than a kilometre would have snapped the player 256 m back. They move
with it now (`Character::shift`).

Native (`cargo run --release --example rage`, the real clips put together as the worker does):
- startle aimed at a point ahead: 2.70 s, carried 2.12 m (2.11 straight back, away from it), facing it (-2 degrees),
  feet on the ground; 8.4 us a step for that person.
- rageFist while walking: 2.80 m in 2 s, as without it; the right hand up to 1.65 m (0.89 walking).
- shove: 1.31 s in all, the pose whole for 0.81 s.
- at the wheel: the hips on the seat point (0.000 m), the head 0.55 m over them and 0.15 behind (the drivers'
  recline); pitched 10 degrees nose up, the head 0.24 behind (the car's pitch is in the body).
- through the game: the player's car at 30 km/h passing someone of the game's 0.9 m off its side: a near miss; passing
  someone of the street's 1.2 m off: taken (slot 2), startled at once, handed back 4.2 s later (2.7 s of jump, 1.5 s
  standing) at (41.5, -3.25): they stood at (40, -2), 1.25 m further from the car's line; the player at the wheel
  written as a person in the seat (hips at 0.55 m); the player walking into someone: a bump at 0.85 s, 2.9 m/s.
- `handover` now shows the player walking into a street person taking them (the bump: to argue); before, only a
  sprint did. The other examples (crash, breakaway, person) are as they were.
- the seated rage (its clip was taken in a chair) raised a hand through the car's roof in the page: at the wheel a
  hand over the head's joint is swung down about its shoulder to it (`sit`): rage example, the hands up to 0.56 m over
  the hips, never over the head's joint.
- a cut (the record jumped: the page does not blend across it) was cleared at the top of the next step, so with two
  steps a frame it was lost half the time; getting in and out of a car, now drawn both ways, would have smeared a frame
  between outside and the seat. It stays until the snapshot has it (`write` clears it).
- worst case (8 people, 7 arguing), a step and a snapshot: 0.046 / 0.058 ms; none arguing 0.047 / 0.051 ms.
- wasm 2,061 kB (2,060 before).

In the page (`node tools/ragecheck.mjs [--shots=dir]`, headless Chromium, High, Kwame Nkrumah Interchange; five runs):
- Q on foot, nobody in front: the hands move over 0.20 to 0.93 m (by which of the four `rageAny` picks; a yell moves
  them least), against 0.02 to 0.03 m standing.
- Q beside a street person (street walkers step aside from the player, so the check waits for one within 1.3 m ahead):
  taken at once (0.0 to 0.1 s) and shoved; walked into while they rage: bumped, and they shove the player back (the
  player's hands sway 0.89 m as they stagger). Side view: she turns to him and pushes with both hands, he leans back.
- At the wheel: the player drawn in the seat as themselves, the stand-in not drawn (the other cars' drivers still
  are); from beside the driver's door: reclined, hands on the wheel, in the cabin's shade through the glass; Q: the
  horn, and an arm up under the roof.
- Driven at 31 to 37 km/h past street people about 1.5 m off: 3 near misses in 11 to 12 s on three runs out of four
  (0.42 to 1.46 m off; one run's car came down where few people walk), each person taken; one by a street car (-1) at
  37 km/h on a person the game had.

Perf (`node tools/gameprof.mjs --rounds=3 "--b=&qset=gameRage:0"`, twice; road rage on against off, one build,
interleaved; M3 Pro, Chromium headless, 1920 x 1080, High, the Makola pose standing then 8 s of driving; machine load
8 to 13 throughout, the page's own main thread at 12 to 23 ms a frame, so the frame numbers say only "no difference"):

| | off | on |
|---|---|---|
| Frame p50, round by round (run 1) | 13.18, 13.74, 21.76 | 13.13, 20.41, 21.95 (round 1: the load drifted, the page's main thread 3 ms slower) |
| Frame p50, round by round (run 2) | 24.24, 22.52, 24.38 | 23.40, 23.05, 24.21 |
| Game worker, a step | 0.179 to 0.340 ms | 0.136 to 0.334 ms |
| Game's update, main thread | 0.05 standing, 0.08 to 0.10 driving | 0.05, 0.09 to 0.11 |
| Download | - | rage.bin 426 kB + rage.json, fetched by the game worker when the game starts |

The longest gap between snapshots while driving was 273 to 317 ms on the first page of each run whichever arm it was
(`--bfirst`, new: road rage off first, 273 ms; on, second, 51 ms), 33 to 63 ms on every later page: a first use in a
fresh browser, not road rage (the 306 ms seen on 25 Oct before it existed is likely the same). Not found yet.

Not measured: a quiet machine; Low and Medium (road rage is the same on every preset; the player's seated draws are
the people's two in place of the stand-in's two); phones.

## The street and the player (25 Oct 2026, a session of its own)

The open P4/P5 items "Traffic", "Cars" and P2's "people hit from the street-life crowd". `Quality.gameTraffic` (1 on
every preset; 0: the two workers ignore each other). Page check: `node tools/gametraffic.mjs [--bm=] [--shots=dir]`;
native: `cargo run --release --example handover` (wasm/accra-phys) and `cargo run --release --example gamecheck --
/tmp/traffic.raw` (wasm/accra-sim).

| Part | Where |
|---|---|
| The channel | `src/game/link.ts`: made by `GameMode.link()` once both workers run; a MessageChannel and a 7 kB shared block (two seqlocked blocks: obstacles game -> street each tick, the near list street -> game each street step); commands as messages; without isolation both blocks as messages, the game answering each near list |
| Street side | `wasm/accra-sim/src/game.rs` (obstacles, `game_ahead` for vehicles, `game_reach` for walkers, the near list, take and give), hooks in `veh.rs` (the hold, the lane change round, a horn), `ped.rs` (`PF_GAME` held people, `vehicle_reach`), `out.rs` (held people not drawn), `lib.rs` (the near list after the steps) |
| Physics side | `wasm/accra-phys/src/traffic.rs` (the pools, `take_car`, `take_person`, the tending), hooks in `lib.rs` (step, contacts, snapshot), `world.rs` (`G_TRAFFIC`), `character.rs` (the controller stops at street cars; the record's head is 20 floats), `ragdoll.rs` (meets street cars), `vehicle.rs` (`driverless`) |
| Page | `draw.ts` (a taken car's paint and taxi flag, a taken person's look from the record, people matched by slot), `life.ts` (`link`, `hideAt`), `game.ts`, `main.ts` (the field) |

Numbers (native):
- `handover`: 40 km/h into a street car standing across the road: taken; the player's car 40.2 -> 17.1 km/h (against
  the kinematic box alone it would have stopped as at a wall), the struck car off sideways at 27 km/h, four dent events,
  at rest 1.2 s later 4.6 m on. At 5 km/h: not taken, the player's car stopped touching it. A person at 30 km/h:
  taken and down at once, getting up 1.6 s later, handed back 2.6 s after that where they stood. On foot: a standing
  street car stops the player (4.73 against its side at 5.0, the capsule's radius 0.3); one driven into them at 6 m/s
  knocks them down (vehicle -1).
- A car with nobody at the wheel had brake and handbrake held, which is S held: once stopped it went into reverse
  and drove off backwards (12.3 m in 5 s on the flat). `Vehicle::driverless` now keeps it in gear and holds it:
  0.001 m in 5 s. The player's own driving is unchanged (`drive`: braking 100 km/h 39.1 m, S reverses at 25 km/h).
- `gamecheck` (the real lane graph, 700 vehicles, 429 people): a stopped "player's car" 40 m ahead of a vehicle at
  6.6 m/s: it stops 2.95 m behind it, and drives on when it is taken away; behind the player driving 6 m/s in its lane
  it follows 8.6 m back or more, never overlapping, held as for a car all 160 steps. A person taken is gone from the
  near list while held and back after. A step: 0.321 ms with no obstacles, 0.344 ms with sixteen (median of 400).

In the page (`tools/gametraffic.mjs`, headless Chromium, High, Kwame Nkrumah Interchange, three runs): no street car
in the player's lane ever inside the player's car standing there; a queue formed behind it (least gap 8.3 m, the cars
standing within 12 m); reversing into the one behind at 25 km/h took it (dented, its paint, at rest 6 s later), the
player's car down to 4 to 5 km/h; driving at a person at 20 km/h took them: down, getting up, up, handed back 4.3 s
after. Driving forward at a moving car ahead (the autopilot): taken at 38 km/h, the player's car at 7 km/h after.

Perf (`node tools/gameprof.mjs --rounds=3 "--b=&qset=gameTraffic:0"`: the game on both, the link off against on, one
build, interleaved; M3 Pro, Chromium headless, 1920 x 1080, High, Makola street pose; machine load 7 to 8.5):

| | link off | link on |
|---|---|---|
| Frame p50 / p99 (median of rounds) | 14.14 / 26.16 ms | 14.41 / 26.26 ms (under the rounds' own spread of 1 ms) |
| Game's update, main thread | 0.04 standing, 0.05 driving | 0.04, 0.05 |
| Game worker, a step | 0.101 to 0.120 ms | 0.161 to 0.164 ms (budget 1 ms) |
| Street-life worker, a step (20 a second) | 0.651 to 0.806 (median 0.728) | 0.752 to 0.860 (median 0.829) |
| Colliders | 1921 | 1977 (the pools: 32 boxes and 24 sensors, made once) |

Against this morning's game-on numbers (`gameprof --rounds=3` before and after, another build in between: the other
work of the day too): the game's update 0.04 / 0.06 to 0.07 -> 0.04 / 0.05 ms; the worker's step 0.111 to 0.175 ->
0.161 to 0.210 ms. Download: the street's wasm 300,198 -> 320,155 bytes (124.8 kB gzip). While something is taken: a
vehicle's two draws (body, windows) and its dented copy of its model, a person's one or two; a message and one upload
of the street's texture when it is taken.

Second round (Kobina: "do the not done items and add drifting with (holding the reverse key + left or right turn) and
tyre screech marks burning rubber smoke", "what about grass wear and tear"; and, through the game session, "humans
walking through humans and cars", "cars passing through cars and humans"):

- On a road of one lane each way the street's vehicles go round a stopped car of the game's over the middle when
  nobody comes, at a crawl past it (`wasm/accra-sim game.rs game_round`); gamecheck: past it after 7.3 s, never
  overlapping it. Where nobody can pass they wait.
- A taken car's driver stays at the wheel, and the player is drawn at the wheel of their own car (`draw.ts driverOf`,
  the street's drivers through `LifeKit.driver`: on the presets that draw drivers, `Quality.lifeDriver`).
- Leaning on a standing street car with the throttle for 0.6 s takes it (`traffic_push`); a nudge alone still stops
  against it. handover: taken 3.4 s into a 5 km/h push.
- F beside a street car that has (nearly) stopped takes it for the player (`street_car_near` from `nearest_vehicle`):
  handover: in it and driving.
- The dented copies of the models are registered with `memory.add` ('game').
- The player on foot is stopped by street people (a second, solid capsule in each walker's pool body that only the
  character controller meets, `G_PEDS`), and sprinting into one (over 3.6 m/s) knocks them (they stagger, or fall):
  handover: walking, stopped 0.56 m short of their middle; sprinting, taken and down at 1.1 s.
- In the street: `crowd.rs` (people keep out of each other's way and out of vehicles' bodies; vehicles hold for anyone
  in their path); numbers in the street-life worklog's section of today.
- Drifting (`vehicle.rs`): S with the wheel turned above 25 km/h. drift example: from 60 km/h, S and full left for 2 s:
  the slide grows to 64 degrees and comes back (it spun round, 150 degrees and more, before the slide's hold); 1 s
  then let go: 50 degrees, grip back; S alone still brakes (0 degrees); the wheel alone at the limit 9 degrees.
  Cars nobody drives keep their brakes on without going into reverse (`driverless`).
- Tyres (`src/game/tyres.ts`): each tyre's skid (0 .. 1) and whether it stands on soft ground (`surface.rs`: the
  carriageways a chunk brings drawn into a 2 m grid; the heightfield off them is soft) come in the vehicle's record
  (`V.tyres`). Marks: rubber on roads, worn tracks on soft ground, one instanced draw multiplied onto the ground,
  `Quality.tyreMarks` 512 / 1024 / 2048 / 4096 segments; smoke on roads and dust on soft ground, one instanced draw,
  `Quality.tyreSmoke` 24 / 48 / 96 / 160 puffs; the player's screech (WebAudio, the master sound switch). In the page
  (gametraffic phase 4): a drift from 45 km/h, 103 mark segments and smoke drawn.
- Grass (`src/render/grassWear.ts`, `grass.ts`): the blades over a worn track are shorter, laid over and darker (High
  and Ultra, where there are blades); a 64 m wear map round the camera, stamped per worn segment, laid again every 16 m.

Pictures checked from above (the editor's camera over the car, headless Chromium, High): the drift's rubber marks curve
across the Circle's asphalt to where the car stopped; at Legon the circles driven on the dry field are worn tracks. The
tyres A/B (`node tools/gametraffic.mjs --uncapped [--extra=&qset=tyreSmoke:0,tyreMarks:0]`, on, off, on, off; 1280 x
720, High, the drift at the Circle with its smoke on screen, frames over the 1.6 s drift): p50 12.32 / 12.55 ms with
them against 12.31 / 12.80 without, longest 18.2 / 16.7 against 18.1 / 22.4: no difference to measure at that size
on a loaded machine (load 7 to 8.5). Not measured: 1080p and larger (more of the smoke's pixels), Low and Medium.

Still not done: a child taken is a ragdoll of the rig's size (drawn at the child's height): the ragdoll would need
scaling through `ragdoll.rs` and `character.rs` (sizes, masses, muscles, the fall's heights), the game session's tuned
code. The street car's driver vanishes when the player takes the car with F (nobody gets out). Tyre smoke is lit only
by night or day (no shadows, no street lights).

## People thrown into the sky, and the cars' pace (25 Oct 2026, a session of its own)

Kobina: "When I hit an NPC even with a tiny touch while driving they fly vertically upwards very fast", and
"Acceleration increases too fast and deceleration also same". Native only (`wasm/accra-phys`), no browser: Kobina was
measuring GPU frame times at the same time.

**Thrown upwards.** `examples/knock.rs` (new): the player's sedan held at 2, 5, 10 and 20 km/h into a street person
standing or walking towards it at 1.3 m/s, head-on and glancing (1.15 m off the centre line), braked 0.25 s after the
touch; the bones read from the snapshot as the page draws them. Every take threw them up at 138 to 142 m/s (the hips
120 m/s) to 172 to 175 m, whatever the speed: a car creeping at 2 km/h into someone walking did it as much as one at 20.
The cause was not the blow (an impulse of the car's velocity x 30 N s at the chest, 15% of it up) nor the car's box:
`traffic.rs adopt_person` makes the person (`Character::new`, its `pose` and `prev` the default, every bone at the
origin), steps them once and knocks them, and `Ragdoll::new` gives each body the pose's change over a step, `(pose -
prev) / DT`: each bone's height in 1/120 s, 110 m/s at the hips and 190 at the head. Fixed in `character.rs knock`: with
no pose before this one (`prev`'s hips still at the origin) the limbs move with the body. After, the same runs: the
fastest bone up 0.6 to 8 m/s (an arm), the hips 0.2 to 2.4 m/s, the hips no higher than 0.93 to 1.22 m (they stand at
0.94), the lowest bone at most 0.37 m off the ground (walking into the car at 5 to 10 km/h: they fold over the front),
thrown 1.2 to 2.5 m at 10 km/h and 3.0 to 4.2 m at 20. The game's own people (stepped many times) never had it: `person`
is as it was.

Seen on the way, not changed: a street person standing still is not taken by a car slower than `KNOCK_V` (1.5 m/s,
5.4 km/h) and the car drives through them (their sensor's touch starts once); single bones of the walking pose jump 13
to 26 m/s in one step (walk into stop: the feet's planting), which a knock at that moment hands to that limb.

**The pace.** `examples/pace.rs` (new): from rest at full throttle, off the throttle at 50 km/h in gear, the full brake
from 50, a 0.2 s tap of S at 50, for every role. W and S are 0 or 1 at once from the keys (`src/game/input.ts`; the pad's
triggers are analog), and nothing in the physics depends on the frame rate: the worker steps at 120 Hz on its own clock,
each tick's steps take the same input. The causes (`vehicle.rs`): the cars had a 2.5-litre's torque (the sedan 240 N m,
the 4x4 360, the pickup 420), the okada was geared so tall (final drive 3.3 with a 9,500 rpm engine) that first gear went
to 100 km/h, the keys put full throttle and full brake on at once, the brakes asked for 1.1 g and the engine held a
released car back with a quarter of its torque. Changed: torque by role (sedan 165, hatch 130, 4x4 250, pickup 300,
trotro 260; the truck and bus as they were), the okada 15 N m through a final drive of 9 (a 125's overall gearing),
pedals that follow the keys (`THROTTLE_ON` 3, `THROTTLE_OFF` 6, `BRAKE_ON` 4, `BRAKE_OFF` 8 a second; cars nobody
drives keep theirs where asked), `BRAKE_G` 0.8, engine braking 0.05 to 0.15 of the torque (was 0.08 to 0.25).

| | 0-30 | 0-50 | 0-100 | top (40 s) | coast at 50 | brake from 50 | tap of S |
|---|---|---|---|---|---|---|---|
| sedan before | 2.2 s | 3.9 s | 8.8 s | 200 km/h | 0.90 m/s2 | 9.7 m, 9.5 m/s2 | 6.4 km/h |
| sedan after | 2.4 | 4.2 | 11.3 | 170 | 0.50 | 13.4 m, 7.3 | 3.3 |
| hatch | 2.0 -> 2.2 | 3.7 -> 4.1 | 8.6 -> 11.4 | 193 -> 166 | 0.91 -> 0.48 | 10.0 -> 13.7 m | |
| 4x4 | 1.5 -> 2.4 | 2.5 -> 3.9 | 7.9 -> 11.7 | 199 -> 168 | 1.43 -> 0.73 | 9.8 -> 13.6 m | |
| pickup | 1.3 -> 2.1 | 2.6 -> 3.7 | 7.7 -> 11.1 | 191 -> 165 | 0.97 -> 0.57 | 9.6 -> 13.2 m | |
| trotro | 1.7 -> 2.3 | 3.7 -> 4.8 | 12.8 -> 17.1 | 154 -> 137 | 0.90 -> 0.56 | 9.7 -> 13.3 m | |
| okada | 2.1 -> 2.8 | 3.3 -> 5.3 | 7.0 -> 34 | 158 -> 101 | 1.19 -> 0.77 | 12.7 -> 16.1 m | 4.3 -> 3.1 |

Against a road car (0-50 in 4 to 5 s, 0-100 in 11 to 13, coasting 0.3 to 0.6 m/s2, a hard stop 7 to 8 m/s2) and a 125 cc
okada (0-50 in about 5 s). The truck and bus are quicker off the line now (0-30 10.1 -> 2.4 s, 12.6 -> 2.8): with the
whole torque at once they barely moved for the first seconds. `drive`: braking from 100 km/h 39.1 -> 50.6 m (3.6 s, 7.7
m/s2); off the throttle 100 to 50 in 28.2 s (17.3); reverse, cornering (0.83 to 0.91 g), the kerb, the handbrake turn and
the okada's lean as before. `drift`: the slides 63 and 51 degrees (64, 50), keeping a little more speed. `handover`,
`crash`, `breakaway`, `person`, `rage`: the same outcomes.

Seen, not changed: the okada braked hard while leaned in a turn spins round (it did before too, faster).

Cost: a step and snapshot with the sedan driving 1.93 to 1.95 -> 1.91 to 1.96 us (native, medians of 9 rounds of 1,200
steps, the two builds interleaved three times, load 4.7); two clamps a vehicle a step and one test a knock, nothing
allocated. The same on every preset (gameplay). wasm 2,110,681 -> 2,110,921 bytes (776 kB gzip).

Not checked: in the page (how it feels to drive; a person run into on a real street). Kobina's taste: how quick the cars
should be (GTA's are quicker than real ones), the brakes (0.8 g against the 1.1 g before, 100 to 0 in 51 m against 39),
how slowly the pedals follow the keys (0.33 s to full throttle, 0.25 s to full brake).

## A slow car through people, bones that jump, the okada's spin (25 Oct 2026, a session of its own)

The three left over from the section above, native first (`wasm/accra-phys`), each with a before and an after from the
same examples run against a copy of the crate as it was. Nothing committed.

**A slow car drove through someone standing.** A street person is a sensor; the take was decided once, when the touch
began, and only above `KNOCK_V` (1.5 m/s). Now (`traffic.rs`): a game vehicle moving at more than `NUDGE_V` (0.3 m/s,
about 1 km/h) into their sensor takes them too, knocked as before but as gently as it came, and their body is then a
ragdoll the car pushes; a touch slower than that (a car standing, someone walking into it) is remembered on the pooled
person and checked each step after the contacts (`traffic_watch`: Rapier's `intersection_pair`, nothing while no touch
is open) until the car moves off into them or they part. `examples/knock.rs`, the slow touches (the sedan braked 0.25 s
after the touch, except where said):

| | before | after: taken at | car on after | hips lowest | pushed | car's nose to their hips |
|---|---|---|---|---|---|---|
| 2 km/h head-on | driven through | 1.9 km/h | 0.17 m | 0.84 m (stood it out) | 0.40 m | 0.25 m short |
| 2 km/h glancing | driven through | 1.9 | 0.16 | 0.87 | 0.31 | 0.08 short |
| parked touching them, pulls away at 2 | driven through | 1.0 | 0.14 | 0.83 | 0.47 | 0.18 short |
| 2 km/h, never braked | driven through | 1.9 | 1.44 | 0.11 (down) | 1.16 | at them (they lie at the bumper) |
| parked, they walk into it at 1.3 m/s | not taken | not taken | | | | |

5 km/h standing, head-on and glancing: driven through before; taken at 4.9 km/h after, thrown 1.21 and 0.60 m, no bone
up faster than 2.4 m/s. 10 and 20 km/h as before (thrown 1.96 -> 2.02 m and 4.46 -> 4.43 m head-on). The 2 km/h
"not taken" of the section above was partly the example's: the person stood 19 m ahead and a car at 2 km/h never got
there in the 16 s it ran; they now stand 6 m plus 0.6 m per km/h ahead. The game's own people (someone taken and up
again, road rage) keep the old rule, under 1.5 m/s a game vehicle passes through them: the arguing person stands at the
car's window, and nudging them as it pulls away is a change of the rage's to decide, not made here.

**Single bones jumped.** `examples/person.rs` now traces every bone as drawn (root, turned, plus the pose), step by step,
through standing, walking, a stop, a turn, a jog, a slow walk and a sprint, and prints the fastest against the body. The
clips are clean (their own fastest, across their loops' seams too: walk 2.6, jog 3.3, run 4.7, fast run 6.8 m/s). Three
causes, all in `character.rs` and `anim.rs`:
- every blend followed the body's speed, which eases at 7 to 9 a second: a start or a stop turned a gait blend (or idle
  to walk) over in 3 to 4 steps, and the feet's planting took hold or let go as fast. Now the clips are blended for a
  pace that follows the speed by at most the width of the blend it is in each `FADE` (0.15 s); the phase still runs at
  the speed of the ground, a cut starts the pace at the speed. From a sprint to standing the pose is at most 0.6 s behind;
- Rapier's character controller lets the capsule ride 2 to 3 cm low while it walks and lifts it back in one step when it
  stops (a kerb: up in one step too), and the whole body hopped with it: the root it is drawn about now follows the
  capsule's height over `ROOT_T` (0.05 s);
- the idle stands with its legs all but straight, where the two-bone IK's knee moves fastest with the reach: that 2.6 cm
  moved the knee 6.6 cm in a step. The last `IK_SOFT` (3 cm) of a leg's reach is now approached ever more slowly
  (`x / (1 + x)`, a division; stretched to its length the ankle stops 1.5 cm short).

| fastest bone against the body, m/s (skeleton 0; skeleton 2 the same within 0.5) | before | after |
|---|---|---|
| standing | 1.0 (shin) | 0.1 |
| a turn while walking | 6.5 (foot) | 3.2 |
| standing into a jog | 12.0 (foot) | 5.4 |
| jog to standing | 8.2 (shin) | 3.7 |
| slow walk to standing | 10.3 (shin) | 0.8 |
| standing into a sprint | 10.8 (foot) | 7.2 (the fast run's own hand) |
| sprint to standing | 15.5 (hand; 19.5 m/s over the ground) | 4.8 |

**The okada spun round.** `examples/drive.rs` `okada_brake`: up to 40 or 60 km/h, a steady turn with the key held 3 s,
then S with the wheel held or let go; and S going straight with a nudge as the brakes come on (0.5 rad/s about up: a
kerb, a pothole). Held, it never spun; let go, it spun every time, and the nudge spun it too. Two causes: braked in a
lean, the braking's pull, low and to the side of the bike's weight, turns it out of the corner, and the lean controller
leant into whatever turn it was making, so it fed that turn; and hard braking takes the rear's load, and with it the
grip that keeps the tail behind (a car has its slip curve for that; the bike's real answer, its front wheel trailing the
steering axis, is not in the model). `vehicle.rs`: the lean follows the turn only as far as the bars ask for it, never
the other way; and, while the front wheel is down, the turn about up past what the bars and speed give (v tan(steer) /
wheelbase) by more than `YAW_BAND` (0.1 rad/s) is taken out, half a step, within what the tyres could turn it by.

| | before: slide, turn rate, heading / path | after |
|---|---|---|
| 40 km/h, full lock, held | 10 deg, 75 deg/s, -72 / -57 deg, 6.7 m | the same |
| 40, full lock, let go | 146 deg, 255 deg/s, +101 / -24 | 5 deg, 72 (the turn it was in), -2 / +0, 7.7 m |
| 40, half lock, let go | 180, 329, +21 / -60, 12.5 m | 3, 43, +3 / +4, 11.1 m |
| 60, full lock, let go | 143, 218, +108 / -20 | 6, 79, -3 / +0, 6.8 m |
| 60, half lock, let go | 180, 341, +343 / -34, 16.8 m | 2, 46, +9 / +9, 18.3 m |
| 50, straight, nudged | 56, 162, +125 / +60, 11.9 m | 1, 18, +10 / +10, 16.1 m |

The other way round the same, mirrored; every held turn exactly as before; the lean in steady turns as before (35.6 deg
at 55 km/h; 42.5 -> 42.6 deg and 50.6 -> 50.8 deg/s at 48). Cars untouched.

Every other example, before against after: `breakaway`, `crash`, `ctrl`, `drift`, `idlecheck`, `pace`, `stand` print the
same; `rage` only its timings; `handover`'s person knocked at 30 km/h gets up at 8.58 s (8.48) and is handed back facing
1.86 rad (0.00): a ragdoll's landing, which a knee a millimetre different when it was knocked sends elsewhere.

Cost (`cargo run --release --example knock -- cost`: a step and a snapshot with the player's okada at 30 km/h between two
rows of street people, sixteen, touching nobody, and eight of the game's standing; medians of 9 rounds of 1,200 steps,
the two builds interleaved five times, load 5 to 8.7): 7.10 to 7.37 us (median 7.12) -> 7.25 to 7.47 (7.29), +0.17 us,
+2.4%, about a tenth of a percent of the worker's step in the page. Per step: the pace's band (four compares and a
division a person), the root's ease, a division a planted leg, the bike's yaw clamp, an i32 test a pooled person;
nothing allocated, no new crossing. wasm 2,110,921 -> 2,112,777 bytes (gzip 776,372 -> 777,534). Gameplay, the same on
every preset: no `Quality` field.

In the page (`node tools/gametraffic.mjs --url=http://127.0.0.1:5173/ --bm=makola`, headless Chromium, High, after the
rebuild): the person driven at up to 20 km/h taken 3.0 s in, down, getting up, up, handed back 10.5 s after, their body
at most 0.20 m over the ground; the game's step 0.121 to 0.131 ms; the lane, the drift and the soft ground as before.
Its crash phase found no street car to hit in 20 s at Makola (it reversed into nothing); this change does not touch cars.

Not checked: the slow touch and the okada in the page (the tool drives neither); how the pose's lag feels at the keys
(0.15 s a blend); the page's step before this change at the same pose (only the native A/B above).

## The physics, again (25 Oct 2026, late: Kobina's nine points)

Kobina: "great job with the rage (although after bumping into the NPCs and they starting a rage with me they still act
like they're attacking me when I leave their presence). the game physics however, barely works" — driving keeps
accelerating off the throttle and S brakes too gently; knocked people "fall like a tree and get up like a tree"
("build me natural motion's euphoria"); hill climbing with the hands; jumping and crawling; kerbs always an obstacle;
a car into a bike; lamps and glass that dent instead of shattering; grass that takes no tracks. Mixamo's get-ups, jumps
and crawls downloaded on his go-ahead (in his Chrome, which held each download until he allowed it).

| Point | Cause found | Now |
|---|---|---|
| Rage after leaving | a gesture aimed at a place, played out its 4 to 10 s | aimed at someone, it follows them and fades out once they are 5 m off (`rage.rs` rage_follow); test: ends 1.7 s after the player starts walking off, 5.6 m apart |
| Off the throttle | engine braking a fifteenth of peak torque: 0.5 m/s2 at 50 km/h | 0.85 + 0.6 x revs m/s2 of drag through the driven wheels, faded with the pedal and below 2.5 m/s: 1.28 to 1.56 m/s2 at 50 (pace.rs, every role); in the page from 60 km/h 1.33 m/s2 |
| S | a quarter of a second to full pedal, 0.8 g; and S with the wheel turned over 25 km/h was a drift keeping a seventh of the brakes | an eighth of a second, 0.95 g: 50 km/h to a stop in 10.6 m (13.4), the page 11.8 m in 1.6 s; a drift keeps a third and starts over 36 km/h |
| Euphoria | the car's hit was an impulse at the chest with the balance behaviour holding the legs stiff, against a box the car's height: a plank pushed over; getting up turned the lying pose to standing about the hips | the car a hull with a bonnet and a cabin of the glass's slopes; the strike gives the legs the car's speed and the trunk a fifth of it; Struck (legs gone, arms to the car), Fall (knees bent, arms out), Ground (curled, stirring 0.7 to 3 s by the hit), Limp; up by Mixamo's get-up from the back or front, aligned head to head and hips to hips, at 1.3 times its speed |
| Kerbs | Rapier's autostep with a capsule: 20 cm held a walk 2.6 s, 25 cm for good, any kerb met at 30 degrees never | its own step-up: stopped against the way it means to go, room above and ahead, a level top past the edge: up, and held at that height (no snap) until over it; all 30 cases (10 to 30 cm, square and at 30 degrees, walking, jogging, sprinting) up in 0.23 to 0.67 s (climb.rs) |
| Slopes | the controller's own climbing: 35 degrees at 0.34 m/s | the step along the ground's slope (a ray a step for its normal), slower uphill (x 1 - 1.2 tan); past 27 degrees on all fours, the hands within 11 to 14 cm of a 35 or 45 degree slope |
| Jump | not built (Space did nothing on foot) | 3.7 m/s up: 0.68 m, 0.72 s in the air (page 0.67 m, 0.81 s); Mixamo's clip from its feet leaving, falling past it, a landing clip past 6.5 m/s down; onto a 0.6 m wall from a run |
| Crawl | none | Ctrl: on hands and knees at 0.5 m/s (page 1.5 m in 3 s, hands on the ground, hips 0.39 m) |
| Car into okada | the rider is the bike's model: shoved with it | a hard hit throws a person of the game's (a man's variant) from the seat with the bike's speed, struck by the car; the bike, ridden by nobody, goes over; drawn without the model's rider (parts 16 to 19 out of its index); test at 40 and 20 km/h: thrown 8 and 1 m on, the bike over |
| Lamps, glass | dented with the body | pieces by part, side and 0.6 m along; broken whole past 1.2 cm (lamps) or 2 cm (glass); a broken lens shades as closed glass with no atlas place (a converted car's lamp otherwise keeps its texture); broken glass out of the body's and panes' index; 40 shards a break; windscreen never; crash.rs: the struck head lamp and the nearest side window piece |
| Grass | a chunk with no roads had no surface grid, and no grid answered hard | a chunk's grid is made with its heightfield, all soft until its roads mark them; on open grass by the runway 1,599 of 1,924 wheel-frames soft, 560 worn-track segments |

The clips (`tools/npc/moves_bake.mjs`, `public/data/v1/npc/moves.bin` 217 kB + moves.json, 515 frames; the game
worker's only, on every preset):

| Clip | Mixamo | Kept |
|---|---|---|
| getUpBack | Getting Up (Getting Up From Back), Injury Level 0 | frames 62..182 (it lies still 2 s first) |
| getUpFront | Getting Up (Getting Up From Stomach) | 38..178 |
| jump | Standing Jump (Jumping And Landing In Place) | 0..66, feet off at 17, down at 36 |
| runJump | Standing Jump Running (Jumping While Running) | all 33, off at 21, still up at its end |
| falling | Falling Idle (Mid-Air Falling Idle) | a loop |
| landing | Falling To Landing | 9.. (from the feet touching) |
| crawl | Crawling (On Hands And Knees), Emotion 50, Body Style 50 | a loop, 0.70 m a cycle |
| scramble | Running Crawl (Running On All Fours) | a loop, 1.37 m a cycle |

Also downloaded and not used: Getting Up From Being Knocked Down (2.7 s, quick, starts propped on an arm) and Standing
From A Lying Prone, in tools/npc/mixamo/fbx as getUpKnocked and getUpProne.

Perf: the physics of all this
Scales with: the game's people (8) and vehicles (16), as before; shards capped by `Quality.gameShards`
Worker step (`knock -- cost`, a step and a snapshot with 8 people standing, 16 street people and the okada, medians of
  9 x 1,200, interleaved five times against a copy without the new per-step work): 7.97 us with, 8.01 without
Page (gameprof, High, makola, two rounds, load 5 to 11): game on p50 13.22 / off 13.91 ms; game update 0.06 ms a frame,
  0.13 to 0.16 driving; worker step 0.29 to 0.35 ms
Shards: one draw while any lies (a minute after a break), none otherwise; 48 B a shard (low 128, medium 256, high 512,
  ultra 1,024). Broken lamps: a car's own copy of its parts and atlas places (6 B a vertex) once one breaks
Download: moves.bin 217 kB (every preset); wasm 2,061 -> 2,131 kB
Not measured: Low and Medium in the page, other hardware

Checks: `cargo run --release --example climb` (kerbs, slopes, jumps, crawl), `person` (cars at 20/30/50 into someone
standing: the behaviour's modes), `knock`, `crash` (lamps and glass), `handover` (okadas), `pace`, `rage`; in the page
`node tools/physcheck.mjs [--only=drive,foot,knock,crash,grass] [--bm=kotoka-runway for drive, foot, grass] --shots=dir`.

## The physics playground (26 Oct 2026)

Kobina: "let's build playgrounds for testing the human to human rage and crash impacts. with toggle values setters and
slider to control every physics variable that matters", then, seeing it as a window over the game: "this play ground
shouldn't open in game/editor, it should be it's own page".

- `/playground.html` (dev only: the build's one input is index.html), `src/playground/main.tsx`: three.js, an orbit
  camera, the test ground (`arena.ts`), `GameMode` with a pool of its own answering the worker's collision jobs with
  the ground's chunks (a flat heightfield per 500 m, the kerbs and ramps as kind-0 meshes in the middle chunk, the
  road's centre line for the tyres' soft ground), street life's kit only (`kitOnly`: models and materials, its warm-up
  ended at once, no simulation), the panel (`Panel.tsx`) beside the view.
- `wasm/accra-phys/src/tune.rs`: the table (one macro: id, group, key, label, unit, default, range, step, spawn or
  switch, doc), the values in static atomics initialised at build time with the defaults (native examples read them
  too), `tune_info` (JSON once), `set_tune` (clamped), `get_tune`, `tune_reset`. Every constant the physics' feel hangs
  on now reads it: vehicle.rs (pedals, brakes, engine braking, grip, rolling, drag, steering, springs live, mass at
  spawn, drift), character.rs (paces, step-up, steepest slope, hands on slopes, crawl, jump, hard landing, stagger,
  get-ups), ragdoll.rs (strike shares and lift, struck and fall muscles and times, down times, limp tone, muscles,
  balance assist, friction, damping, mass), rage.rs and gesture.rs (near miss, bump, let go, turn, fade), damage.rs
  (dent depth, width, crumple, breaking), lib.rs and traffic.rs (knocked from, dent from, street car taken from),
  world.rs (gravity).
- `playground.rs`: `pg_launch` (an autopilot holds a test car's speed and way until its first contact over 2 m/s),
  `pg_wall`, `pg_clear`, `char_stroll`, `vehicle_rider` (and a game okada's rider thrown on a hard hit, as a street
  one's), `pg_bump`, `char_fall`, `char_info` (the body's mode, hips, speed, gesture, by whom).
- `src/workers/playground.ts`: the scenes, placed where the camera looks (or 8 m ahead of the player: the game's camera
  looks at the player, and a scene there ran into them); the clock's scale, hold and steps; a status ten times a second
  while watched (people, vehicles, a log of the physics' events). `src/game/playground.ts` the page's end; GameMode's
  snapshot clock runs at the same scale (smooth slow motion) and re-asks what was asked before the worker was ready.

Checks (`node tools/pgcheck.mjs --shots=dir`, headless, the game's dev server): 79 tunables in six groups; three people
round the player argue; a bump while they argue, a shove back; a car at 45 km/h passing 0.65 m off is a near miss; a car
at 35 km/h into someone's side: struck, falling, down 1.7 s, limp, up by the clip; crossing at 25 km/h; an okada at 20
struck at 45: its rider thrown, the bike over; a T-bone at 50 km/h jolts 7.5 m/s; a wall at 50, 13 to 15 m/s; a 250 N s
shove stood out; a limp drop from 4 m: falling, down, limp, up; "down at least" set to 6 s first kept them down only
3.2 s (against 2.3 by default): "down at most" (3 s) capped it, so the least now wins over the most (6.2 s); the clock: 2.02 s
of game time in 2 s, 0.52 at a quarter, 0 held, 0.100 for a step of 12.

Perf: the game, every preset
Worker step (`knock -- cost`, interleaved five times against a copy of the crate from before the tunables, load 3.9 to
  4.4): 7.79 us -> 8.08 us, +0.29 us (+3.7%: a load per tunable used, where a constant folded), about 0.1% of the page
  worker's step
Main thread: nothing new a frame (the snapshot clock: a multiply)
Download, wasm: 2,131 -> 2,154 kB (the table and its JSON)
The playground page: dev only, not shipped; not measured

## Seams and signs (29 Oct 2026, a session of its own)

Kobina: "while driving, when I cross one city block to the other, the transition is not seamless but one where there's
a funny transition-looking thing that happens and I usually end up on a position I don't expect and crash in to
things. Let's fix it. then let's fix crashing into shop signages (road signs + directional signs, sign and
billboards), etc".

### The seam: the physics' origin moving

The physics keeps a floating origin (world.rs `recentre`) that jumps by whole 256 m steps once the player is 1,024 m
from it, so about every kilometre of driving. Every body and collider moved with it; the chase camera's place did not
(camera.rs `pos`, physics coordinates). The snapshot carries the new origin, so the drawn camera was suddenly the shift
away (870 m driving, 1,024 m on foot) and its spring flew it back over the city in about a quarter of a second, looking
at the car from wherever it was. That was the "funny transition", and steering blind through it, the crashes. Second:
the world's casts read the broad phase's tree, which only a step brings up to date, and the shift came before the
wheels' casts, so for that step the wheels found nothing under them.

- The camera moves with the world (`Camera::shift`), and so do what the camera follows this step, the eye and the
  wheels' contact points.
- The shift is now made just before `ph.step()`, after every cast the step makes before it, and keeps each kinematic
  body's move for the step (`set_translation` puts the next place there too: a person or a street car stood still a
  step). Telling the broad phase collider by collider at the shift (`set_aabb`) fixed the casts too, but took the step
  from 1.2 to 1.7 ms to 6.6 to 14.5 ms with 14,000 colliders; the step's own bulk update costs nothing extra.
- Native (`cargo run --release --example origin`: seven flat chunks with 14,000 boxes, a car east at 100 km/h for
  3 km, then someone running east across 1,024 m), before -> after: the camera's move beyond the player's in the step
  of a shift 870.4 m -> 0.000 driving, 1,024 m -> 0.000 on foot; steps with a wheel off the ground 3 -> 0; the step of
  a shift 1.15 to 1.29 -> 1.22 to 1.76 ms; a step on average 0.0088 -> 0.0092 ms.
- Page (`node tools/origincheck.mjs --moves=2`: High, headless, the Tema Motorway at 100 km/h from 600 m past its
  second point, the street's cars out of the physics, `qset=gameTraffic:0`, as a slow lorry stopped the first run),
  before -> after: the camera 897.2 m -> 0.034 and 0.004 m beyond the car in the frame of a shift, its wheels 0000 ->
  1111, that frame 20.4 -> 16.5 and 13.9 ms.
- Also found in reading, not seen happen: a collision part waiting in the worker's queue was not held yet, so a
  change of the wanted set in that tick asked for it again; the second copy arrived `fresh` and took out the part's
  buildings, decks and kerbs until its pieces went in again, under whoever was on them. Arrivals now go in before the
  want, and a part already held is not replaced.

### Signs

Measured first (`cargo run --release --example signs`: a sedan held on a line into each kind at 30, 60 and 90 km/h,
square and 0.75 m off its centre line; the car's speed and turn 1.5 s on):

- A road sign (25 kg, gives at 7 km/h) clipped on a corner at 60 km/h turned the car 169 degrees and sent it on
  backwards at 25 km/h; at 90, 125 degrees; square at 90 it tipped the car 12 degrees. Every piece of furniture that
  gives way did the same in its measure: the bus shelter at 45 km/h (`breakaway`) sent the car 80 m off sideways. The
  step meets the furniture as a wall; `knock_loose` then gave the car back its speed less what it shared, but kept the
  turn the wall gave it about the corner that struck.
- Billboards never gave (`knock_loose` had no case for 12 and 13). The medium one was one 0.25 m pole at its middle,
  where it is drawn on two legs 4 m apart under a board from 3.2 m up: a car between the legs stopped dead against a
  pole that is not there, and the legs let cars through.
- The junction signs (`src/render/signs/roadside.ts`: direction boards on two posts, overhead boards on a cantilever
  mast, speed limits, 359 in the city) and the editor's signs were not in the collision at all: cars went through them.

What changed:

- `knock_loose` keeps the car's turn from before the step plus the share of the wall's turn that matches the speed the
  furniture actually took (`Vehicle::ang_before`). Corner hit on a road sign: 60 km/h 169 -> 1.4 degrees, 51.6 km/h on
  (52.5 with nothing there); 90 km/h 125 -> 2.8 degrees, tipped 7.7 -> 1.4. The shelter at 45: the car on straight at
  37 km/h.
- A medium billboard is its two legs and board as one shape (props.rs `billboard`, statics.rs `PRIM_BILLBOARD`): under
  it between the legs the car drives on; a leg at 30 km/h stops it; at 60 it comes down whole (600 kg, from 9 m/s) and
  the car goes on at 29 km/h. The large one keeps its single steel mast, now as drawn (0.35 m, 8.2 m), and stops a car.
- The signs' renderer's own signs are in the collision where they are drawn (High and Ultra, as `Quality.roadSigns`
  draws them, the way the trees follow what the preset draws): `RoadSigns.solid()` and `version` -> GameMode -> the
  worker's `signs` message -> part 3 of each chunk beside the signal poles (`signsInto`), tagged `ROADSIGN` (41) with
  the shape and design + 1 in the variant. A direction board is its posts and plate (`PRIM_BOARD`: a car fits under it
  between the posts; a post gives at 11 km/h, 90 kg, about 4 km/h off the car); an overhead board's mast is a 0.17 m
  capsule to 7.5 m (gives at 36 km/h, 450 kg, its arm and board in its fall: props.rs crown); a plate on a post as the
  city's. Knocked down, the renderer leaves it out where it stood (its own lists now check `broken` too) and the game
  draws it fallen with its shape's near geometry (`debrisMesh`, type 41); a heavy clang for a mast.
- Page (`node tools/signcheck.mjs`): a car at 40 km/h into the nearest two-row board to (3000, -6500), at (2417.2,
  -6502.2): `propBroken 41 5` where it stood, the car on at 36 km/h, the board lying on the grass on its face with its
  posts up, nothing left standing.
- Shop signs: the shopfront sign boards (`buildingDetail` BPROP.sign) are on the walls at 2.55 to 3.15 m, inside the
  building's collision; nothing to change there. The kit's billboards and signboards on two posts (`accra/billboard`,
  `accra/signpost`) are placed assets; none are placed in world.json today and placed assets have no collision yet.

Perf: seams and signs
Scales with: nothing per frame. An origin move: once a kilometre of travel, every collider held (3,400 to 4,800 in
  the page on the motorway). The signs: once per chunk part 3 built, the renderer's own signs (359; High and Ultra only)
Worker step (native, one car, 14,000 colliders): 0.0088 -> 0.0092 ms on average; the step of an origin move 1.15 to
  1.29 -> 1.22 to 1.76 ms
Page frame at an origin move (one run each, High, headless, 1280 x 720, M3 Pro, load 4.5 to 9.6): 20.4 -> 16.5, 13.9 ms:
  inside the noise of a shared machine, not a measured saving
Part 3's sign pass (node, 359 signs, 20 in the chunk): 1.5 us median, 16 us p99
Main thread: one version compared a frame (GameMode.update); signs.ts's sorting asks `broken` for its own lists only
  while something is down
Draws / triangles / GPU MB: unchanged (a fallen sign rides the debris path)
Download, wasm: 2,154 -> 2,157 kB
Bench flight: not run (nothing drawn changed; the game is not in it)
Not measured: Low and Medium in the page, phones

## Gotchas

- Rapier 0.36 is glam-based (`Vec3`, `Quat`, `Pose3`), its step takes a `SoftBodySet`, its event handler must be
  `Sync` (the events sit behind uncontended `Mutex`es), and `RigidBodyBuilder::position` is now `pose`.
- Rapier reads empty collision groups as "touches nothing" (Clay found it: flight-sim packages/physics/README.md);
  every collider here gets its groups explicitly.
- A heightfield's rows run along +z (south here) and are stored column by column.
- The page's harness: `__accra.game` (`note`, `snapshot`, `press(bits)`, `stats`).
- A heightfield needs `HeightFieldFlags::FIX_INTERNAL_EDGES` as a ground mesh needs its own: without it a body lying
  across the triangle edges is pushed on by them for ever (a fallen pole rolled on the flat and never slept).
- A thin capsule alone has almost no inertia about its length: hit by a car it spins at 100 rad/s. Loose furniture
  carries its top (`props.rs` crown) and no loose body turns faster than 12 rad/s.
- The street program's steering is positive to the left; the physics' to the right (`draw.ts` negates it).
- The editor stops some key events on their way: the game hears key releases in the capture phase, or a key it never
  saw released drives on by itself.
- Testing in the pane: a hidden pane gets no frames, so nothing reaches the worker (snapshots a second or two old).
  The editor restores its own view on reload (`sessionStorage['accra.editorResume']`, written at unload): to start
  somewhere, stop the game, `__accra.look(x, y, agl, heading, pitch)`, then reload.
- Spawning: a vehicle kind (sedan, moto ...) resolves to a converted model of that kind, as on High and Ultra the built
  ones are not loaded to draw (a spawned built sedan was invisible).
- Kinematic against kinematic makes no contact and no sensor event in Rapier by default: the player's own sensor gets
  `KINEMATIC_KINEMATIC` (traffic.rs `traffic_place`) to feel the street's cars; the street people's sensors do not, so
  the street's cars never knock the street's people.
- A contact with a kinematic body has stopped the dynamic one as a wall would before the contacts are read: a taken
  car's blow is worked out again from the velocity before the step (`vel_before`) and the two masses, the player's
  car's velocity put back first.
- The street's keys are a seed's low 24 bits (f32 holds them exactly); a parked car's slot is 1 << 23 plus its spot.
- A strip laid on the ground as a quad from one point to the next faces up or down by the way it was laid: the tyre
  marks were culled on half their headings (and so on the first tries all of them looked missing). Both faces now.
- A mark laid at the physics' wheel contact is under what is drawn: a road is laid 5 cm over the ground the wheels
  meet, and the terrain's mesh is finer than the collision's heightfield. Marks take the page's own ground height
  (`terrain.heightAt`) on soft ground, and no less than it plus the road's 5 cm on a road.
- With S held a car nobody drives went into reverse and drove off backwards (its brakes were S held); and in a drift
  the forward speed falls with the slide's angle: the drift and the reverse use the speed along the ground and the
  drift's own state, not the forward speed alone.
- The near list's cars are placed at the street's interpolated place for the step's end, the page's alpha: the
  colliders lead what is drawn by at most the message's latency (a few ms).
- A person made and stepped once has no pose before the one they have (`prev` is every bone at the origin): a ragdoll
  made from them then took each bone's height over 1/120 s as its speed and went 170 m up (`character.rs knock`).
- A sensor's touch is an event once, when it begins: whatever is decided then is all there is unless the pair is
  watched (`traffic.rs traffic_watch`, `intersection_pair`). A car standing in someone's sensor and then moving off
  never started a second touch.
- A blend weight worked out from the body's speed changes as fast as the speed does (7 to 9 a second here): a pose
  turned over in three steps. Blend for a pace that is rate-limited (`character.rs FADE`), not for the speed itself.
- Rapier's character controller rides the capsule 2 to 3 cm low while it moves and lifts it back in one step when it
  stops, and climbs a kerb in one step: what is drawn follows its height eased (`ROOT_T`), or the body hops.
- A test of something slow can run out of time before it starts: at 2 km/h a car 19 m away needs 30 s to arrive.
- Rapier's character controller only snaps to the ground when the step's motion does not go up: lifted onto a kerb
  with nothing more, the next step's snap pulled it back down the face (the person was not yet over the top). Hold it
  up (`perch`) until it is.
- "Stopped" against a kerb met at an angle is judged against the way the person means to go: the eased velocity soon
  runs along the kerb and looks unhindered.
- A converted car's lamp takes its look from its atlas texture or its material's row whatever its part says: to draw
  one broken, its atlas place goes too.
- A check that drives straight on from where a car is spawned hits the first bend: drive on a long straight
  (`--bm=kotoka-runway`) or steer along something.
- Street life's materials hide every vehicle and driver until its first snapshot ends their warm-up (`lifeWarm`): with
  no street simulation (the playground), end it when the kit is made, or the game's cars are invisible.
- The editor's controls take their tokens and type from a `.clay` root (vendor/sculptor/styles.css), and their switches
  and group titles from src/editor/editor.css: a page of its own needs both and the class.
- Messages to the game worker before its `ready` reach nobody: ask again on `ready` (GamePlayground.ready).
- The floating origin (world.rs `recentre`) moves bodies and colliders but nothing kept in physics coordinates outside
  them: the camera's place, what it follows, the wheels' contact points, the people's own places (`Character::shift`).
  Anything new that keeps a physics point across steps moves in the `if let Some(d) = self.ph.recentre(..)` block.
- The world's casts read the broad phase's tree, which only a step updates: a collider moved, put in or taken out
  between steps is not where the casts look until the next step. `BroadPhaseBvh::set_aabb` updates one at once, at
  about half a microsecond a collider.
- `RigidBody::set_translation` sets the next position too: on a kinematic body it undoes the move set for the step.
- A test drive in the page on a long straight: the Tema Motorway from names.json (`tools/origincheck.mjs`), started with
  `#@lat,lon,agl,heading,pitch` (latitude and longitude, not the city's metres); `?bm=` poses have no long straights,
  and the street's cars stop a scripted drive (`qset=gameTraffic:0`).
