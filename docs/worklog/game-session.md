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

## Doors, kerbs, head loads and phones (30 Oct 2026)

Kobina: "now let's add car door open get in and close door animations (including it's sounds)", then: people carrying
things "fall with their things stuck on their heads"; people holding phones "hold them awkwardly"; "climbing a curb is
still a jump, instead of a step climb movement, let's fix it and by extension fix add step climbing motions".

### Kerbs: two causes

| Cause | Found by | Now |
|---|---|---|
| The capsule goes up a kerb in one step (the controller's step-up or `step_up`) and the drawn body followed it in 0.05 s (`ROOT_T`), the feet un-IK'd: a hop of 4.4 to 6.6 m/s, the feet hanging up to 29 cm over the road or sunk 16 cm into the kerb | `examples/kerbstep.rs` (walk, jog, sprint; 10 to 30 cm; square and at 30 degrees; up and down) | `character.rs feet`: each foot's ground probed at the ankle and a toe ahead (a swinging foot further, by its swing), eased; a planted foot keeps its ground while it slides < 6 cm (off an edge it fell 15 cm); the hips follow the ground under the foot that carries the weight, over `foot.stepRise` (0.35 m of travel), never higher than a foot can reach down to its ground (`cap`) and no faster than 0.8 + 0.35 x pace m/s; two-bone IK puts each ankle on its own ground. Standing still `plant` keeps the feet as before (handed over by pace) |
| On top of a kerb whose mesh is wound inwards the character controller found no ground: the falling clip, at 0.3 m/s. In the city: 536 triangles turned at Makola, 3,598 at the Kwame Nkrumah interchange (the playground's prisms all) | the playground film (a walker on the 20 cm kerb's pavement in the falling pose; same with the feet off), then `examples/kerbmesh.rs`: inward 2.3 to 3.5 s off the ground and stuck, outward 0 | `statics.rs orient_up`: every ground mesh piece is welded by place, split into pieces joined by edges, and each piece turned so its highest sloping triangle faces up (FIX_INTERNAL_EDGES takes the winding as the outside). Snapshot slot 31 (`S.turned`) counts what was turned |

Kerbstep, worst over all 60 cases, before -> after: the root's fastest climb 6.60 -> 2.62 m/s (a walk 1.29, a jog 1.81,
a sprint 2.62: the cap); rise time 0.07 to 0.08 s -> 0.27 to 0.76 s up; feet over the road where the clip has them down
0.29 -> 0.12 m (30 degree edges; square ones 0.02 to 0.06), sunk 0.16 -> 0.06 m at a jog (0.18 at a 1.4 m/s walk into
a 30 cm kerb: the capsule stalls against its face and the planted foot slides a toe into it for a few frames). Films:
the foot playground (`--kerb=2`): a walker's knee comes up, the foot lands on the kerb, the hips rise over the stride.

Tunables: `foot.ik` (switch), `foot.stepRise` (m), in the foot playground's "Kerbs and steps".

### Head loads

The load was part of the person's model on the head bone (`pack_models.py with_load`, optional part 64): a ragdoll took
it down with the head. Now (`traffic.rs drop_loads`) a taken street person whose look has the load bit, once down,
keeps it while the head is upright (cos 40 degrees) for up to 0.3 s (let go at once, the head had barely begun to move
and the body was swept from under it: 0.8 m/s against the body's 5), then it goes as a loose body (`props.rs
KIND_LOAD`): a box round the model's own load (`draw.ts loadBoxes` -> `set_loads`), 7 kg, the head's velocity tossed up
0.8 m/s, turning damped (a cylinder landed on its rim and rolled 4.4 m down the street), tipped flat if it comes to rest
on its side; cleared after 45 s as furniture is. The person's look loses the bit at once (drawn without it); handed back
to the street, `CMD_GIVE_PERSON`'s 8th float says so and the street clears the bit and `T_LOAD` (no arms up over
nothing: `game_give_person(.., flags)`). Drawn (`draw.ts drawLoads`) with the person's own model under an index of the
load's triangles alone (the GPU runs those few dozen vertices), its head bone's row from the body (record and live row
`CHR_CAP + j`, `LIVE` 8 -> 16), its look kept from when it fell. Check: `examples/headload.rs` (left the head 0.1 s into
the fall, on the ground 0.9 s later, flat; handed back with the flag; nobody's load, none); in the city the playground
scene `knockStreet` (the street person in front of the player knocked over): `loadfilm.mjs` in the session scratchpad.

### Phones

Pictures off the packed models (a scratch skinning of people0.bin + people.bin through `people/preview.py`): the
Sketchfab man's two-handed texting walk had two flat hands palm to palm with the phone edge-on between them; the woman's
phone lay across her open palm like a ruler, its screen out; the standing phone clip showed him the phone's back. Both
texting walks hold it in the right hand (so not a mirrored hand). The rig has no fingers, and the retarget keeps only
turns (a bone's place is its parent's by the skeleton's own offsets), so a grip is the hand's angle and the phone's
place in it (`pack_models.py`): `phone_in_palm` seats the phone in each model's own right palm in the rest pose (along
the fingers, back on the palm, screen out of it; the palm's normal the rig's PALM region's, used as is for the Sketchfab
people, whose relaxed fingers made the hand's thinnest way run across the palm), and `grip_phones` turns each holding
hand about its length until its palm faces the eyes (both hands in the two-handed walk), the forearm taking half,
smoothed round the clip, at most 100 degrees. Staged repack against live: only the phone's vertices (regions 9, 10) and
the three clips' 133 rows differ; installed (live files backed up in the session scratchpad).

### Getting in and out (board.rs)

In: walk to a spot behind the driver's door's back edge (0.42 m) and out from it (0.45 m), clear of its swing; face the
handle; the right hand to it by IK, the latch at 0.22 s, the door open by 0.7 s; then over the sill and into the seat
in 1.15 s: the body from standing to the drivers' seated pose, the hips across first and down after, a duck of up to
0.55 rad under the roof, turned to face forward, all in the vehicle's frame; then seated, the left hand out to the
door's grip, the door pulled to (faster as it goes), the slam, and EV_ENTER (the starter, 0.35 s on). Out: EV_LEAVE (the
engine off) and the brakes at once, the door when it is under 0.8 m/s, the latch, out and up, facing out and back a
little, turned back, the right hand pushes it shut. The door is the model's own front-left hinge (`panels` slot 0 ->
`game.worker.ts doorTable` -> `set_doors`), its opening in the vehicle's record (`V.door`, 31) for the page to draw
(the page's own timer is gone). A direction held while walking to the door gives it up; a knock part way puts them on
their feet. Motorbikes, vehicles with no seat or on their side, and the dev keys and tests (`now`: the graph nodes'
new input, `npm run graphs`) still cut.

Sounds: the bank's door kit has two sets now (`SH_DOOR` param 1 = an opening, `shot.rs`): the slams door.0 .. door.3
(Freesound 208695 and three of 86232's) and the openings dooropen.0 .. 2 (86232's three handle-and-latch moments, -24 dB
against the slams' -15), at the door's handle (EV_DOOR, 11). Not heard: a listening file in the session scratchpad
(doors.m4a, four opening-slam pairs) for Kobina.

Motion: first posed and IK'd from what there is (standing, the drivers' seat pose), while Mixamo's car clips (Kobina
chose those) waited for his Mixamo login. That is now the fallback (`veh.boardClips` off, or the moves pack without
the clips).

### Getting in and out by Mixamo's clips (30 Oct, after Kobina logged in)

Downloaded in Kobina's Chrome (Mixamo, Ch01, FBX binary, without skin, 30 fps, no keyframe reduction) into
tools/npc/mixamo/fbx (out of git): Entering Car, "Entering Into The Driverside Of A Car" (carEnter, 165 frames, 5.5 s)
and Exiting Car, "Exiting Out Of The Driverside Of A Car" (carExit, 175 frames, 5.8 s). Mixamo's driver's side is the
left, as the game's cars have it. Also there and not taken: Driving, Honking Horn, Removing Driver (a passenger pulling
the driver out: for jacking a car).

| Part | How |
|---|---|
| Bake | `mixamo_bake.mjs` kind `fixed`: a one-off whose travel stays in its frames (the hips go 1.77 m from the kerb into the seat); `moves_bake.mjs` carIn, carOut with six marks each, read off contact sheets of the bake (`carsheet.py` in the session scratchpad): in, the door opens 30..50 (the left hand pulls it), the body from the ground into the seat 60..92, the door shut 112..128; out, opened 18..44, onto the ground 46..80, pushed shut 114..132. moves.bin 217 -> 361 kB (855 frames); the eight old clips byte for byte the same |
| Placing | in the vehicle's frame, carried with it: the clip's seated frame (in: its last, out: its first) turned to face forward and its hips put on the seat pose's hip point; between the marks the root's height goes from the ground (one ray as it begins) to the seat's, so a sedan, an Escalade and a Sprinter minibus take the same clip. Placed by the seat alone, the person stood 0.3 m ahead of the handle and the door swung through their legs: on their feet the clip is slid along the car until its left hand at the handle mark is at the model's own handle (sedan: 0.13 m back, 0.26 m in), the slide going as they sit (coming as they get up) |
| Blends | in: from the pose walked up in (after turning to face where the clip starts, at most 0.7 s) over 0.4 s of the clip, and into the drivers' seat pose over its last 0.9 s, so the hand-over to the driver drawn at the wheel does not jump; out: from the seat pose over 0.4 s, and at its end onto the feet where it left them, facing as it faced, its pose blended into the walk's over 0.4 s (character.rs `ease_from`) |
| Door | by the marks (opening smooth, shutting faster as it goes), the latch and the slam at their marks; the left hand on it by IK around them (in: the handle opening, the grip shutting; out: the grip opening, the handle shutting) |
| Speed | `veh.boardRate` 1.25 (in 4.4 s, out 4.7 s); `veh.boardClips` switches to the posed way; both on the drive playground's "Getting in and out" |
| Held | a direction held once the door is shut on the way out ends the clip there (walk off); during the walk to the door it gives it up, as before |
| Knocked part way | still more on their feet than in the seat: down where they are drawn (it used to put them at the posed stand spot); else at the stand spot as before. The playground's `who: -3` is the player (filmed: a shove while ducking in, out through the door opening onto the road, up again) |

Checks: `cargo run --release --example board [-- model ...]` (the game's own set-up from the packs and vehicles.json:
sedan, lp-bmw-m3-e46, lp-cadillac-escalade, lp-sprinter-minibus all in at the wheel in 6.3 to 7.0 s from 4 m away,
latch then slam, out on their feet in 4.68 s, latch then slam); films in the foot playground on :5173 (boardfilm.mjs
with --base, --model, a camera of its own; knockfilm.mjs) for the sedan, the Escalade and the minibus.

Seen then and fixed after (Kobina: "do this task here"): the open door's inside drew as black blocks with a saw-tooth
lower edge on the converted cars: the panels' seal strips one depth all round, and a door taking cabin triangles by their
middle (tools/npc/carpack.py; docs/worklog/lowpoly-cars-session.md, "open doors' insides").

Perf: getting in and out by the clips
Scales with: one boarding at a time (the player); nothing when nobody is getting in or out
A step while it plays (native, `board`, the walk to the door included): 2.38 .. 4.21 us, against 6.54 .. 9.21 us for as
  many standing after (the capsule is out of the world while the clip plays; a clip sampled, two blends, one FK, an IK
  or two)
Worker step (native, `knock -- cost`, 2 runs): 8.02, 8.09 us (7.91 .. 8.10 before: no change)
Download: phys wasm 2,192 -> 2,214 kB; moves.bin 217 -> 361 kB (the game's alone, loaded with it)
Per preset: the same on all four (gameplay)
Not measured: the page (nothing drawn changed: the person and the door are drawn as before), other hardware

Perf: kerb steps (feet on the ground), ground meshes turned up, dropped head loads, the phone held, getting in and out
Scales with: the game's people (8; the feet: three ray casts a foot a step while moving, none standing), ground mesh
  triangles as chunks come in (orient_up), dropped loads (at most 8 drawn, 45 s each), one boarding at a time
Worker step (native, `knock -- cost`, the okada past 16 street people and 8 standing, 3 rounds interleaved with HEAD's
  crate): 7.86 .. 8.31 -> 7.91 .. 8.10 us (no change past the noise)
A person's step (native, `stepcost`, 2 rounds interleaved): standing 2.93 -> 2.96 .. 3.02 us, walking 5.50 -> 5.94,
  jogging 5.51 -> 5.89, jogging over 15 cm kerbs 8.9 .. 9.3 -> 9.65 .. 9.88
A ground mesh piece put in (native, `orientcost`, 1,500 triangles): turning 0.095 ms beside the collider's 0.358 ms,
  at a chunk's coming in only
Page (gameprof, :5173 dev build, High, Makola, 2 rounds, load 6 to 7; game on against off with all of this in, not a
  before/after): p50 off 8.77 -> on 9.04 ms, game update 0.04 ms a frame, worker step 0.165 ms, driving p50 8.88 / 9.10
Draws: + 1 a dropped load while it lies (tens of vertices); the live bone texture 11.5 -> 23 kB uploaded a frame while
  people are drawn
Download: phys wasm 2,157 -> 2,192 kB; the sound bank six clips more (about 5.6 s); people files the same size
Per preset: the same on all four (gameplay; a load's draw is part of the people's)
Bench flight: not run (nothing on the flight changed; the game is not in it)
Not measured: Low and Medium in the page, other hardware, a same-build page A/B of each part

### Up a truck's steps to its door (30 Oct, evening)

Kobina: "if a vehicle's seating area is higher than saloon cars you climb onto the steps available first before
entering, sometime even before opening and entering when it's really high like it is for trailers". Truckers are taught
the same ([Penske](https://www.gopenske.com/three-points-of-contact/), [Waterloo's tip sheet](https://uwaterloo.ca/centre-of-research-expertise-for-the-prevention-of-musculoskeletal-disorders/sites/default/files/uploads/documents/tip_sheet_entering_and_exiting_cabs.pdf)):
three points of contact, face the cab going up and coming down, hands on the grab handles, never jump down.

| Part | How |
|---|---|
| Which | where the driver's door's sill (its outline's foot, panels.json) is over 0.6 m: the fire engine, rubbish truck, tow truck (1.02 to 1.15 m) and the Ural (1.08 m). A G-class's or a Sprinter's half metre is stepped up at once, as the car clip does, and so is every saloon and SUV |
| Steps | `tools/npc/carpack.py steps_under`: the model's own (faces turned up out to its skin under the door, not over a wheel: the Ural's plate at 0.81 m) and plain ones added between, no rise over 0.42 m (all four: two steps); under the door's back part, or just ahead of the front wheel's arch where that is under the door (the three cab-overs: 0.17 to 0.3 m long). Added ones: a 4 cm tread 0.2 m out from the side and a bracket each end up to the sill, dark grey PLASTIC, both sides (72 to 96 triangles a model). vehicles.json `steps` {y, x, z, sill, back}; their doors open 83 degrees, not 66 (STEP_DOOR), clear of the one climbing |
| Clip | Mixamo "Climbing", Ladder Climb One Step At A Time (48 frames as Mixamo trims it; tools/npc/mixamo/fbx/ladderStep.fbx), baked `ladderUp`, kind fixed (moves.bin 361 -> 381 kB, the old clips byte for byte the same). Also downloaded and not used: Standing To Climb Ladder Quickly (a crouch, half turn and leap), Climbing Down To Standing (off a ledge, turning away), Climbing Down A Wall |
| Take | board.rs: a take is stretches. In: the car clip to where the body would go in (its frame 60), the climb (a rung a foot, right first; its rise scaled to the steps': each foot as high over its level as the clip has it over its rung, by leg IK; the hands on rails at the door frame's edges by arm IK), the car clip on from the top step (its place eased out into the seat). Where the handle is over 1.55 m above where one stands (the Ural's, 1.9 m), the walk up, the first step, the door opened from it, the rest, the seat. Stretches cross-fade over 0.35 s |
| Out | the way in played backwards (the in clip's frames, the climb's, the door's marks): out of the seat onto the top step facing the cab, down the steps, the door pushed shut (from the first step on the Ural), on the ground. Latch as the door leaves its shut, slam as it comes back. A direction held ends it once off the steps with the door shut |

Checks: `cargo run --release --example board -- sedan lp-bmw-m3-e46 lp-sprinter-minibus lp-fire-engine lp-ural-4320
lp-rubbish-truck lp-flatbed-tow-truck` (the example now reads `steps`): every one in at the wheel with latch then slam;
the trucks 7.5 to 8.7 s (the sedan 6.3 s, as before), out in 4.5 to 4.7 s on their feet beside the door. Films at 0.4
speed from behind the door (`climbfilm.mjs` in the session scratchpad: boardfilm with `--slow`) for the Ural, the fire
engine and the tow truck: feet on the treads, the door clear of the climber after the 83 degrees.

Not right, and not this change's: the three cab-overs' seats are level with their door's foot (fire engine seat 1.07,
sill 1.15; rubbish truck 1.19 / 1.15; tow truck 1.04 / 1.02), the packer's seat being the window's belt less 0.40 m.
Climbing in, the person sits down to the floor; in traffic their drivers sit low (the tow truck's shows only an arm). The
Ural's agree (seat 1.63, sill 1.08). Either their door outlines are drawn too high (the fire engine's cab goes down to
0.5 m) or their seats too low; Kobina's to say which.

Perf: up a truck's steps
Scales with: one boarding at a time (the player), and only on a model with steps; nothing otherwise
A step while it plays (native, `board`): 2.6 .. 3.1 us on the trucks (a second clip sampled and an FK while the
  stretches cross-fade, four IKs while climbing), against 6.3 .. 7.1 us standing; the sedan's 3.0 .. 4.5 us
Worker step (native, `knock -- cost`, never boards): 8.32, 8.69, 8.53 us at load averages 6 to 10, against 8.02, 8.09
  this afternoon at a lower load; the code it runs is the same (one field more in Moves, a longer door record read
  once), so the gap is the machine's; not an interleaved A/B
Draws: none more; triangles + 72 .. 96 on four truck models' near level (vehicles0g.bin 13.09 -> 13.11 MB)
Download: phys wasm 2,214 -> 2,232 kB; moves.bin 361 -> 381 kB
Per preset: the same on all four (gameplay; the steps are part of the model)
Not measured: the page (getting in is the player's, once in a while), other hardware

## Hands where they go, taking a car from its driver, the rider, the parked car, the engine (31 Oct 2026)

Kobina: "I want car designations like the doors, trunk etc for door handle(s) position, steering wheel position. door
inner handle help to close it ... use the steering position to pose the drivers in cars including me. also I want the
driver hands to be steering (moving around the steering wheel)"; "when you enter a car, the player char goes to sit on
the NPC in the car, who vanishes after. let's make it such that the NPC gets down sometimes and runs or is pulled out
and runs away or is tossed down sometime after their car door is open"; "when I enter a car I took from a driver, the
engine sound should be running ... unless the cars is a stationary parked vehicle"; "when I knock down a motor rider,
they person that falls is different"; "I drove to a location parked, got down and explored around, came back for the car
I brought but it was gone". His clothing note went to its own session (docs/worklog/clothing-session.md).

| What | How | Where |
|---|---|---|
| Where the hands go ("grips") | the packer finds each car's steering wheel (the circle most corners of a piece ahead of the driver's seat lie on, facing back at them: RANSAC, `_rim`) and each door's handle outside (what stands out of the skin below the window's back corner, else a place there) and inside (the door card's inmost face along it); vehicles.json `grips`; the editor's Panel section has a third mode, Hands (G), beside Designate and Outline: choose the wheel or a door's handle and click it on the car (the wheel: the first round piece along the click's ray, past glass and seats), `<id>:i` | tools/npc/carpack.py `grips`, src/editor/carPanels.ts `GripsOverlay`, `fitRim`, vehiclePreview.ts `rimAt`, VehiclesLibrary.tsx `gripItems` |
| The wheel turns with the steering | its rim, spokes and hub marked as the fourth axle's wheel (`WHEEL_TURNS`), turned about its column by the record's steering x 2.6, at most 100 degrees either way; the driver's seat moved across to the wheel's middle (it was 6 to 12 cm inboard) | carpack.py, src/npc/materials.ts, assets.ts `setSteering` |
| The player's hands on it | after sit, both hands by IK to ten and two on the model's rim, turned with the steering | rage.rs `seat_people`, board.rs `rim_hands` |
| The street's drivers | each car's driver posed at its own wheel (its place, tilt and size from grips) at seven turns of it; the shader blends an arm's bones between the two nearest the car's steering (Quality.lifeDriverSteer) | src/npc/driver.ts `poseDriver`, driverPose.ts `turn` |
| Handles in getting in and out | the door's handle and inside grip are the model's marks where it has them (the clip slides so the hand meets the real handle) | board.rs `Door::handle`, `grip` |
| Taking a car from its driver | once the door is open the clip holds while the driver gets out by the clip out, the same person as drawn (a driver variant, the street drivers' look: driver.ts `driverLook`, ported from the GLSL): out and runs 3 in 10, pulled out (quicker, the player's hand on them, the player back from the opening) and runs 4 in 10, pulled out and thrown down (ragdoll, falling at once), gets up and runs 3 in 10; tune `veh.jackHow`; the clip goes on once they are clear of the door (at most 2.5 s) | board.rs `jack_begin`, `jack_step`; traffic.rs `Street::own` |
| Engine | a car of the traffic is taken with its engine running and its driver at the wheel (a parked one empty and off); getting in after a jack starts nothing (EV_ENTER's 1); snapshot flags 32 running, 64 a driver drawn | lib.rs `take_wheel`, sound.ts, draw.ts `driverWoman` |
| The rider | the one thrown off is the drivers' man in the rider's shirt (the bike's paint's hue), trousers and skin (the okada model's parts 18, 16), plain; the helmet comes off as a loose body drawn with the bike's own helmet triangles; once up they walk off | traffic.rs `throw_rider`, props.rs `KIND_HELMET`, draw.ts `ownLook`, `drawHelmets` |
| The parked car | the car the player drove last stays until they have been 500 m from it for 10 minutes (it went at 150 m out of view); any game vehicle nobody drives further than 260 m is held still (its body out of the world: the collision ring under it goes past 450 m) and let go nearer than 240 m once there is ground under it | traffic.rs `MINE_R`, `MINE_T`, `park_far` |

Found: a wheel on 16 of the 33 models (every SUV and car with a modelled interior, the rubbish truck; the G-wagon and the
Cybertruck have the packer's own cabin). Not found on the Sprinters (no interior), the BMW 4, the Aston, the fire engine,
the tow truck and the Ural: they keep the old pose until the wheel is placed in the editor. Handles: placed by the rule
on most (low-poly doors have no modelled handle to find).

Checks:
- `cargo run --release --example board -- [--jack=1|2|3] <models>`: getting in and out on every model as before (6.2 to
  7.5 s in); the hands from the rim after getting in, straight and at full lock: 0 to 7 mm on the cars, the rubbish
  truck's far hand 10 cm short at full lock (its wheel is wide and far). Jacks: out at 4.25 s and 30 m off 4 s after the
  player is in (1), out at 3.79 s and run (2), down at 3.65, up at 7.44 (3); EV_ENTER says running in each.
- `cargo run --release --example parked`: a car held still at 300 m and let go when the player is back, unmoved.
- `node tools/boardfilm.mjs --model=lp-bmw-m3-e46 --driver --how=1|2|3` (frames from the driving playground; its
  `board` scene) and `--page=crash --scene=crashOkada`: the pictures looked at for each (the rider before and after:
  the same green shirt and trousers, the helmet off as a ball of its own).
- The vehicles viewer with its Driver on and Steer swept: the hands follow the wheel; the wheel's spokes turn.

```
Perf: hands on handles and the wheel, the wheel turning, the drivers steering, jacks, the rider, the parked car
Scales with: near vehicles' steering wheels (84 to 440 vertices a model, a rotation each, near level only, where
  Quality.lifeWheels turns wheels); near drivers' arm vertices (three texel fetches more each, while the car steers);
  one jack or thrown rider at a time (a person of the game's: their ragdoll while down)
Frame (uncapped interval, p50 median of 3 x 240 frames, M3 Pro, Chromium, 1920 x 1080, High, jamprof at the busiest
junction 2153,-6064, street life frozen, load 1.6):
  the drivers' poses at their wheels and steering (lifeDriverSteer on -> off, two page loads at the same spot):
    8.62 vs 8.72 ms (no cost seen; page-to-page spread about 0.1)
  the near cars' own cost there (now - none): 8.73 - 8.24 = 0.49 ms (9 cars; 29 Oct's +0.28 was 7 cars at another
    spot: not comparable)
Worker step (native): at the wheel with the hands on the rim 2.46 to 3.83 us against 2.25 to 3.58 without the grips
  (+0.1 to 0.3); a jack's driver or a thrown rider while down: their ragdoll (about 10 us a step, as anyone knocked down)
Load: posing every car's driver at 7 turns, 4.2 ms on the main thread once (9.7 ms the first time, cold)
GPU memory: the drivers' pose texture 55 x 80 -> 55 x 560 RGBA32F (+0.43 MB); the wheel table 4 -> 6 texels a model
Download: vehicles.json 49.6 -> 53.7 kB (grips); the bins unchanged in size (the wheel's mark is in the part byte)
Per preset: Low, Medium: no near level, no drivers: nothing; High, Ultra: all of it (lifeDriverSteer true)
Bench flight: not run.
Not measured: Ultra; a jam where every car steers (the jam is frozen, mostly straight: the arm blend runs only off
  straight); the helmet's draw (one at a time).
```

Open:
- The cab-over trucks' seats at their door's sill (30 Oct): Kobina will check which is wrong.
- Wheels to place by hand in the editor on the ten models above, and handles where the rule is off.
- My scratchpad was wiped when the session restarted (31 Oct morning): the backups named on 30 Oct (vehicle files before
  the steps, moves.bin) are gone; the vehicle files before today's grips are in it again (marks/veh-before).

## Bicycles, and the main character (31 Oct 2026, afternoon)

Kobina: "Let's add bicycle riding ... use the african among them as our main character. so that when game starts random
NPCs won't be spawned but he is our character"; on my first dressed render: "don't put cloths on him ... what I'm see
is disgusting"; then "the skin texture application is broken. drop the texture. and show the hero alone"; then "Put
him in the game like this for now, we'll add skin texture later. remove his penis. let's put some proper clothing on
our man (not NPC clothing) ... Use them [models/clothing]. Reduce the clothing polygons if you can".

Bicycles (tools/npc/bikes.py into the vehicle pack as role 8; vehicle.rs ROLE_BIKE, ride.rs; the shader's bars, head
axis and cranks): live since this afternoon, a bicycle at the kerb ahead of the player at the game's start
(player.spawn.graph.json). Not yet measured for frame time; no Quality field of its own (it is a vehicle the game
spawns, one at a time).

The main character (tools/npc/hero; src/npc/hero.ts; materials.ts heroMaterial; draw.ts draws him in the player's
record; Quality.playerModel):

| Step | How |
|---|---|
| His body (body.py) | the Men package's model_0, less the rip's 41,479 zero-area triangles: 59,165 |
| Standing (stand.py) | his torso was symmetric to 5 mm; his halves share UVs (20 island pairs): his left arm and leg are his right's mirrored vertex for vertex, his own head turned straight (16 degrees), his standing leg turned out 6 degrees; penis and scrotum taken off, the hollow laid smooth (a membrane solve) |
| Joints and weights (rig.py) | the street's Sketchfab man (lp_m_tee, skeleton 2) fitted by ICP (15 s, cached), his weights the template's nearest points facing his way, eased over him |
| Clothes (dress.py) | models/clothing: the tee's own 3k level (the file holds 3k, 12k and 47k ones), cargo pants (4,086), the Air Max pair in colourway 02 (1,328), the bucket hat less its cord (730, decimated by half); each set on him by his neck, waist, feet and head; the tee dressed with his arms raised into its sleeves (39 and 37 degrees) and brought down by its weights; each pushed out of what it goes over; the pants above the tee's hem tucked in and dropped; his skin under them taken away (rays from his skin) |
| Onto skeleton 2 (build.py) | every vertex moved as its bones' joints move onto skeleton 2's (translations only; the ankles moved most, 12 cm back) |
| Pack | hero0.bin (52,159 triangles, 1.17 MB), hero1.bin (13,588, 0.32 MB), hero.webp (2048 x 1024 atlas, 0.24 MB), hero-1k.webp (0.06 MB) |
| Drawing | one mesh of his own over the player's record, its aStart moved to that record; the people's near skinning (skinGlsl, now shared with peopleMaterial) and lighting; the atlas fetched once a pixel; brows and lashes cut where it is clear |

The snapshot carries the player's slot now (layout.rs S_PLAYER 32, shared.ts S.player).

His weights by part (rig.py `part`, `PARTS`): an arm is what stays joined to its hand when a ball round the shoulder
joint is cut out (a leg the same at the hip); each part may hang only from its own bones and the trunk's top, and the
right hand's prop bone (17, a phone's) is folded into the hand. Before, by distance alone, his fingers (hanging against
his hips) took thigh weight and his hip's skin took hand weight: walking, a long dark sliver trailed from his hand.
Posed with the people's clips offline (scratchpad hero/posecheck.py: run, walk, jog), triangles stretched more than
2.5 times went from 339 to 1 to 7 (the pants' crotch seam).

```
Perf: the main character (Quality.playerModel)
Scales with: one person, the player: one draw, 52,421 triangles (2) or 13,654 (1); nothing per frame on the main
  thread beyond the record the street man had (his aStart moved when the player's record moves)
Frame, street man (playerModel:0) -> him (uncapped interval, median of 3 x 240 frames, interleaved pages, M3 Pro,
  headless Chromium 1920 x 1080, tools/gameprof.mjs, the player standing at makola's game start):
  High (2): p50 9.30 -> 9.26 ms, p99 14.98 -> 16.13 (round to round 14.7 to 19.9: noise); the first round overlapped
    a few seconds of the Browser pane's game
  Low (1):  p50 3.04 -> 2.97 ms, p99 6.66 -> 6.58
Draws: +0 (his mesh replaces the street man's body and hair draws: -1)
GPU memory: 1.18 MB of buffers + the atlas 2048 x 1024 RGBA with mips (11.2 MB) on High/Ultra; 0.32 + 2.8 MB on Low/Medium
Download: with the game, once: 1.18 + 0.24 MB (High/Ultra), 0.32 + 0.06 MB (Low/Medium)
Per preset: Low 1, Medium 1, High 2, Ultra 2 (0 draws the street man as before, nothing fetched)
Bench flight: not run (the game is off in the bench).
Not measured: Medium, Ultra; Low on a phone; the game pages are over Low's p99 gate (6.6 ms against 5.0) and High's
  (8.3) with or without him.
```

### His clothes sized by rings (31 Oct, evening)

Kobina: "make the clothing for the hero editable. make when I select the hero in the people editor, show me rings around
his clothing for sizing the clothing in those areas" (trousers: waist, thigh, knee, between knee and foot, foot; tee:
neck, armpit and chest, between that and the waist, waist, two on each sleeve; hat: top and bottom; shoes: front,
middle, the foot's opening), "add a control (or tool + gizmo) for setting the height ... rotation ... general scaling
... positioning around the human". Then the texture.

| Piece | How |
|---|---|
| Rings (tools/npc/hero/rings.py) | each ring's middle, frame (u across, n along the garment, w) and radii from the garment's own cross-section in his rest pose; a cuff from the sleeve's open edge; a right side's frame the left's mirrored, so one set of numbers moves both alike; 25 rings in hero.json `rings` |
| Binding | each garment vertex goes with up to four rings (u8 indices and shares in hero0/1.bin): along its chain by height (a sleeve by its length, a shoe heel to toe), the legs' chains blended across the crotch, the tee's body and sleeves by its arm weight |
| Shader (materials.ts heroMaterial) | a garment's vertex moved by its rings' matrices (heroRingUniform, 32 x 3 vec4) before skinning; the People window's record placed and turned as the street's are; `rest` stands him in his rest pose |
| Edits (src/npc/heroRings.ts) | a ring's nine numbers (height, across, forward; tilt, turn, tilt; size, width, depth) to its matrix; the editor's row Main character's clothes (src/editor/modules/heroClothes.tsx) holds them, Save writes settings.hero, main.ts reads it at start |
| Window (HumansLibrary.tsx, peoplePreview.ts, heroRingsView.ts) | a Main character card; his rings as tubes in his rest pose, a click picks one (a wider invisible tube takes the click); the panel: garment and ring chips, Left and right alike, Show the rings, Stand still, Pick / Move / Turn / Stretch (V M R S) with the editor's gizmo; the nine numbers as sliders; This ring / the garment as made |

Checked in the editor on :5199: picked by click (the knee), sliders and the gizmo's drag move the clothes and the
rings (thighs at 145%, thigh rings 18.4 cm up), one undo step each, the T-shirt's and shoes' rings with the Turn and
Stretch gizmos. Not checked: Save (it writes everyone's world edits: Kobina's call), the game started after a Save.

```
Perf: his clothes' rings
Scales with: his garment vertices (7,800 at level 0, half at level 1): four ring matrices each, in his vertex shader; the
  matrices made on an edit, never a frame; +0.25 MB download (the ring indices and shares, both levels)
Frame, street man -> him with rings (gameprof, High, 3 rounds interleaved, makola's start): p50 10.99 -> 10.88 ms,
  p99 19.16 -> 19.43 (both arms 1.6 ms slower than the afternoon's run: the machine or the shared tree, not this)
Street-life worker step 0.74 -> 0.92 ms in this run (all three rounds; equal in the afternoon's): unexplained, nothing of
  this runs there
Not measured: Low, Medium, Ultra with the rings.
```

### The People window's camera (31 Oct, night)

Kobina: "make the camera (which is an orbit cam) use the orbit icon and have full control. I should be able to fully pan
with right click drag". The picture's cursor is the editor's orbit cursor (gizmo.ts toolCursor; its pan cursor while
panning); a left drag orbits over and under him to 86 degrees either way; a right or middle drag pans across the picture
at the distance looked at (peoplePreview.ts panBy, the place under the pointer staying under it, as the vehicles
window's); the wheel 0.3 to 14 times closer; F (or Home) frames him again. A right click still opens nothing.
Editor only: nothing of it runs in the game. Checked on :5199 with pointer events (a right drag of 120 x 40 px moved the
look 0.39 m and turned nothing; a long left drag reached the top view; F put all back).

### His skin (31 Oct, night)

Kobina: "Yes, the texture". His Men package's own pictures on his own UVs (the mirrored half's are its partner's, as made):
his colour (Albedo.png, grey) tinted in linear light so its painted pixels' mean is the skin swatch he had (96, 66, 50:
x 1.19, 0.55, 0.32), the shine map (SpecularMan.png) in its alpha, both spread 16 pixels into the gutters; the surface
map (NormalMale.png) at 1024. hero-skin.webp 2048 (0.63 MB), hero-skin-1k.webp (0.28), hero-skin-n.webp (0.17). In the
shader: the atlas and the skin fetched outside a branch and one kept; the skin's roughness 0.72 to 0.38 by its shine;
its surface by three's perturbNormal2Arb on the skin's UVs (the green turned round: our rows run down where its v ran
up). He now has his own face, brows, beard shadow and the fade at his temples.

```
Perf: his skin
Scales with: the pixels he covers (two fetches a pixel, a third on his skin at level 2)
Frame, street man -> him (gameprof, High, 3 rounds interleaved): p50 9.14 -> 8.99 ms; p99 13.17 -> 15.63 (rounds 13.0 to
  17.6 both ways: noise, no cost shown)
GPU memory: +22 MB (skin 2048 with mips) + 5.6 MB (surface 1024) on High/Ultra; +5.6 MB (skin 1024) on Low/Medium
Download: +0.80 MB (High/Ultra), +0.28 MB (Low/Medium), once with the game
Not measured: Low, Medium, Ultra with the skin.
```

Open:
- When his arm swings back, its inner skin shows through the tee's side (a dark spot by the armpit).
- His skin under a garment is taken away when he is built: a ring shrunk or moved off him far can open a gap that shows
  through (the rings move cloth, not skin).
- The pants are baggy at the thighs (scaled to his hips with room); the tee's hem a little uneven at the sides.
- Credits for the clothing models and the Men package: their sources and licences are not in the folders (ask Kobina).

### The People window's toolbox, and his garments whole (31 Oct, late)

Kobina: "you made tools but put them in panel groups. move them into a toolbox like for the cars, and use their right
icons and mouse cursors for them", and "I want to be able to scale down an outfit item ... a way to edit the whole thing
as a whole".

- The toolbox is the vehicles window's (`.veh-bars` / `.veh-toolbar` under the picture): Select, Move, Turn, Stretch for
  the main character, then Orbit and Pan for everyone, with gizmo.ts's icons, keys (V M R S, O H) and cursors
  (toolCursor: the tool's own, the camera's while it moves). As in the vehicles window, a left click with a transform
  tool picks a ring and a left drag off the gizmo orbits; the Pan tool pans on a left drag; a right or middle drag pans
  whatever the tool. The chips are gone from the panel.
- Each garment has a Whole (first among its rings; a shoe each side, the pair mirrored as the rings are): heroRings.ts
  makes one per garment about the middle of the box its rings stand in, and its matrix goes after each of the garment's
  rings' (`ringFinal`). A vertex's ring shares add to one, so the whole moves every vertex alike: the shader and the
  uniform are as they were. Its edit is the ring's nine numbers and a length (ten; Size is all three ways at once,
  Width, Length and Depth each). Picked, the garment's rings go orange, the box shows, and the gizmo moves, turns or
  stretches all of it; a ring's gizmo then stands in its whole (heroRingsView `space`), so it sits where the ring is drawn.
- Checked on :5199: Whole on the trousers, Size 80% from the panel; the Stretch tool's up handle dragged in the picture
  (length 0.68, one undo step, the camera still); undo took it back and the game's uniform with it; the gizmo's readback
  equal to the edit for a whole and for a ring inside a scaled whole; Across +2 cm on the shoes' whole moved both 2 cm
  out; every key and cursor the editor's; another person has only Orbit and Pan. All put back as made after (nothing
  saved). Pictures: models/hero-check/whole-trousers-85.jpg, whole-trousers-short-gap.jpg (ignored).
- Then Kobina: "the scale gizmo need the yellow one that scales x, y, z equally up and down". gizmo.ts makeGizmo (the
  main editor's, the vehicles window's and the People window's gizmo) now has a yellow cube in the Stretch gizmo's
  middle, larger than three's small white one, lit up under the pointer as three's handles are. Its drag is the
  editor's own: up or right larger, down or left smaller, every way alike from the sizes at the press, double or half
  every 150 px (three's goes by the distance from the middle: a press on the cube jumped, and a drag across it turned
  the thing inside out). Checked on the trousers' whole: 55 px up gave width, length and depth 1.289 each, 88 px down
  from there 0.855 each, the camera still (models/hero-check/yellow-cube.jpg). Not dragged in the main editor or the
  vehicles window, which have the same gizmo.

```
Perf: his garments whole
Scales with: nothing per frame (5 wholes, made when he loads; 25 ring matrices remade on an edit)
Frame: no change to the frame's code, the shader or the uniform; bench not run (nothing in the frame to measure)
An edit: 50 us (setRingEdits, the People window's rings redrawn with it), on :5199
Per preset: the same everywhere (the clothes' shape is gameplay-free and costs nothing)
```

Open:
- Shortening a garment (Size or Length under 100%, or moving it off him) shows a hole where his skin was taken away
  under it: below the trousers' hem there are no shins (dress.py cuts all of him below the waistband that his feet
  join). Width and Depth slim a garment without it. Keeping his skin a little way in from each hem (ankles, forearms,
  neck) would let a shortened garment show skin; it is a rebuild of his model and a few hundred triangles.

### His skin under his clothes, and the People window as a place to dress him (31 Oct, night)

Kobina: "keep the skin so it shows beneath the clothing when it appears. with appropriate culling", "when show the rings
is off, the gizmos don't show for even the whole. doesn't make sense", "use icons for the" (cut off: read as the
garments), "how do I save. I see no save button", "make this a proper experience for customisation. suggest things if
you have to".

His skin under the clothes (and the pants' top under the tee) is in the model again, not drawn while covered:
- dress.py marks it (`cond`) instead of cutting it; build.py keeps it apart per level (`cidx`, level 1's marks taken
  from the nearest full-level triangle) with its cover (rings.py `cover`): for each hidden vertex up to two garments over
  it (met along its normal, else one it lies inside of within 5 cm, of another part: a sleeve, the tee's body, a leg, a
  shoe), each as the garment's vertex over it, the slack (mm) its plane may come in, and the garment's open edges (hems,
  cuffs, collar, waistband, a shoe's opening) with each edge's inside fixed by where its garment's cloth lies.
- The game (src/npc/hero.ts `cull`), when his clothes change (an edit, or the saved edits at the start): a hidden vertex
  is covered by a garment while it is inside that garment's edges as edited (heroRings.ts `heroRingPlanes`) and inside
  the plane of the cloth vertex over it as moved, its normal taken across the garment (its main ring's n out:
  `across`), so sliding cloth along a limb uncovers nothing by itself, and only skin 8 mm out of the cloth shows (`POKE`:
  nearer it flickers with the cloth). His drawn index is rebuilt: the hidden triangles any of whose corners shows go
  after the always drawn, and each view of him (the game's alias, the window's) draws that many (`model.use`).
- Built and checked against a mirror of the game's test (scratchpad hero/cullsim.py): nothing shows at rest on either
  level (0 of 12,531 and 5,325 hidden vertices; the build counts any it could not keep covered: 0); trousers 70% long
  and 6 cm up: his shins below the hems (362 vertices) and the pants' top come down below the tee's hem (99); the tee's hem 8 cm up: 195 of his belly;
  sleeves' ends 6 cm up: his upper arms (104). In the editor and in the game (heroshots with the edits) his shins and
  arms show where the cloth went, nothing through the cloth elsewhere.
- Wrong turns on the way, each seen in the picture: the skin's own normal for the cloth's plane (sloped skin crossed it
  when the trousers slid up: patches on the knees), the cloth's normal whole (its folds did the same), the sleeve's hem
  for any skin with arm weights (his side by the armpit), each edge's inside taken from the vertex's own side (a shoe's
  plane "covered" his shin), two covers of one sleeve (the armpit's back).

The People window (src/editor/ui/HumansLibrary.tsx), as the vehicles window:
- View and Edit at the top right (Tab) with undo, redo and Save (the editor's saveAll: the world edits, settings.hero);
  shutting it with his clothes changed and not saved asks (Save, Close without saving, Cancel).
- Edit: he stands; the panel is his clothes: the garments as icon tiles (trousers and his bucket hat drawn in lucide's
  manner, lucide's shirt and sport shoe), a dot on a garment or part changed from as made; Whole and the rings as chips;
  the numbers in Place, Turn and Size; As made (this part, the garment, everything). The bar left of the toolbox: what
  is picked, its sides (mirrored, left, right) and the rings' switch: off shows the picked ones, their box and the gizmo
  alone (the gizmo no longer goes with the rings). The ring under the pointer lights up and names itself.
- View: he plays the clips in his clothes as sized; the toolbox has the camera's tools only.
- Fixed on the way: in development the window's first (shut) stage could say "ready" before the second had its people,
  and his model was never asked for (blank picture): only the live stage says ready now, and showHero waits for it.

```
Perf: his skin under his clothes
Scales with: one person; hidden triangles drawn only where an edit uncovers them (none as made); the cull runs on a
  change of his clothes, never a frame (12,531 vertices tested, 21,971 triangles chosen at level 0)
Frame, street man (playerModel:0) -> him (gameprof, 3 rounds interleaved, makola's start, machine load 4 to 6 from other
  sessions; nothing of this change runs a frame, so this is his whole cost as it stands now):
  High (2): p50 9.14 -> 8.85 ms, p99 15.53 -> 15.55 (rounds 12.3 to 17.8 both ways)
  Low (1):  p50 3.31 -> 3.39 ms (rounds 3.03 to 3.69 both ways), p99 6.83 -> 7.39: not his cost but the way it was
    taken (traced below)
A change of his clothes: 1.7 ms in the editor (the rings, the window's ring view and his cull), on :5199
Draws / triangles as made: unchanged (52,421 at level 0; 13,433 at level 1 against 13,654: its body share raised 0.25 ->
  0.3 to keep his visible skin's detail now that the whole body is decimated)
GPU memory / download: hero0.bin 1.42 -> 2.15 MB, hero1.bin 0.38 -> 0.68 MB (the hidden vertices, their triangles and
  covers), once with the game; +0.4 MB of index buffer at level 0
Per preset: Low and Medium level 1, High and Ultra level 2, as before
Not measured: Medium, Ultra; a phone.
```

Traced (Kobina: "Trace it"): the 0.56 ms of p99 on Low was the measurement. gameprof put him first in every round (the
first page pays first uses) and its p99 over 240 frames is one page's third longest frame. tools/heroprof.mjs (new: the
arms in turns with the order reversed every other round, 1,200 frames a page, `&copies=N` draws him N times over):
```
Low, makola's start, 1920 x 1080, 4 rounds, load 2.6 to 3.7      p50     p95     p99     longest
  the street man (playerModel:0)                                 3.77    6.16    7.56    9.43
  him, level 1 (playerModel:1)                                   3.79    6.25    7.71    9.86
  him, level 2 on Low (playerModel:2)                            3.80    6.36    8.28   12.12
second run:
  him, level 1                                                   3.77    6.25    7.73    9.46
  him drawn 9 times over                                         3.90    6.46    8.38   10.17
  the street man                                                 3.77    6.16    8.05    9.80
```
Nine of him over one, every round: a draw of him on Low costs about 0.015 ms at p50, 0.03 at p95 and 0.08 at p99 (the
frames the GPU limits; at p50 the main thread sets the pace). Level 2 would cost Low 0.7 ms of p99, which is why Low
and Medium have level 1. Nothing to fix in him. gameprof now alternates which arm goes first and takes --frames=N; its
rerun on Low (1,200 frames, 4 rounds) had one page at 35 ms a frame (the load went to 12 to 15 from another session) and the rest both ways.

Open:
- Raising a sleeve's hem far bares his armpit: the sleeve's underside is short and goes with the end ring, so it slides
  up past the armpit (honest for the deformation, but it reads as a hole from some angles). Binding the underside more
  to the sleeve's top ring would keep it at the seam.
- Scaling a whole tee in length squeezes the sleeves (they hang at an angle), so his arms come through them.
- The arm-swing spot by the armpit (open before) is unchanged.

### His ankles, his feet on the ground, the hip ring, garments off, cyan rings (1 Nov 2026, small hours)

Kobina, with two pictures of his bare feet (seen once the shoes were sized small): "the lower leg connection to the ankle
is bent in both legs. what did you do to the model?", "the flat base on which the model is to stand is rather slightly
above the base of the foot", "for the trousers, add one more ring between the thigh and waist", "I want to be able to
toggle an outfit item on off (maybe with a checkbox in the icons)", "the non-selected ring gray color is not very
visible may it a shade of blue/cyan".

- What I had done: putting him on skeleton 2 (build.py, 31 Oct) slid each vertex by its bones' joints' moves. His stand
  has his legs 7 to 10 degrees forward of skeleton 2's straight ones (knees 11 cm, ankles 11.5 cm in front of the
  hips), so his thighs stayed, his shins slid 7 cm back and his feet 11.5 cm: sheared at the knees and ankles, hidden
  by the trousers and shoes until the shoes were made small. Now (build.py `onto`) a leg's thigh and shin are turned
  onto skeleton 2's about their joints (the bones are its lengths: the fit made them so), the foot slid to its ankle and
  kept flat (turned with its shin it pointed its toes down and the rise came to 6.2 cm); the rest still slides (the
  head was straightened by hand: turned, it would go 29 degrees off).
- His feet: hip to sole his legs are 4 cm longer than skeleton 2's, so he stood 4.1 cm (shoes) and 3.7 cm (bare) into
  its ground, in the game too. The legs are drawn up 4.3 cm along their length (none at the hip, all from the ankle
  down: 5% of a leg), his shoes' soles 2 mm over the ground, his bare soles 6 mm.
- The trousers' hips ring (rings.py `pants_hip`): round the seat, halfway between the waist's ring and the thighs'
  (0.844 m; his inner thighs meet down to 0.72 m, so no crotch line to go by); in both legs' chains. 26 rings.
- Garments off: the tiles' boxes (HumansLibrary `wear`, one undo step each), the row's `off` ("shoes,hat"), saved with
  his sizes; heroRings.ts `heroOff`; hero.ts leaves a garment off out of his drawn triangles (each mesh's ranges now in
  hero.json `parts`) and its covers count for nothing, so his skin shows under it. Its rings and gizmo go; its sizes stay.
- Rings: the picked orange, the garment's others cyan (#35d6ff), the other garments' blue (#3d7fe0), opacities raised.
- The white bands round his ankles: skin under the trousers' flared hem, below the hem's plane at rest, had lost that
  edge (an edge was kept only where the vertex lay inside it), so a shorter hem never uncovered it. An edge is now kept
  with how far outside it the vertex lies at rest (`cs`, mm: raised, the hem uncovers it at once). With the shoes off and
  the trousers 75% long, nothing between 3 and 25 cm stays hidden.
- Checked: hidden-skin simulation (cullsim) as made 0 shown, the edits before as before; the editor (barefoot from the
  side and behind: the shin straight into the foot, standing on the floor; the hips ring; the colours; a box unticked and
  ticked); the game (heroshots: standing on the road with shoes, and barefoot standing and running). Pictures in
  models/hero-check (feet-behind, ankle-side, rings-cyan-hips, game-barefoot).

```
Perf: his legs, the hips ring, garments off
Frame: nothing new runs a frame (taking a garment off rebuilds his index once, as an edit does); as made he draws 52,421
  triangles (level 0, as before) and 13,539 (level 1; 13,433 before: the turned legs decimate a little differently, +0.8%);
  not measured again
Download: hero0.bin 2.15 -> 2.20 MB, hero1.bin 0.68 -> 0.70 MB (the edges' rest distances)
```

### His arms turned too (1 Nov 2026)

Kobina: "you bent the arms too. fix it". The same slide as the legs had: his upper arms are 5 to 7 degrees off skeleton
2's and his forearms 7 to 10, so sliding each part with its joint kinked him at the elbows and wrists. build.py `onto`
now turns an arm's upper arm and forearm onto skeleton 2's about their joints too, the hand with its forearm (a straight
wrist; a hand has no ground to keep flat to). His arms moved 1 to 2 cm (2.3 at most, at the left hand), his legs and
trunk not at all; his hands are as near his thighs as before (1 mm). The head still slides (straightened by hand: turned
it would go 29 degrees off). Checked in the editor (side: the shoulder, elbow and wrist in one line; walking in View) and
the game (standing, running), with the clothes Kobina saved (trousers off, the hips ring 94% wide, the tee's hem 90%),
left as they were. Nothing hidden shows as made; drawn triangles 52,421 and 13,483; nothing runs a frame.

### His shoes, his trousers, the view gizmo (1 Nov 2026)

Kobina: "the shoes are also completely broken ... replace them with the gray and white ones", "if the foot pokes it I can
adjust it with manual sizing and positioning", "you also completely ruined the trousers ... it's not longer gray plus it
lost a lot of detail" (with Sketchfab's picture of them), "also add the xyz view gizmo".

- The shoes: the pack's 270 OBJs are one shoe pair (one mesh, one UV layout) and ten colourways; rendered in Blender
  straight from the pack (scratchpad hero/shoe_render.py) the red pair was clean, so the pipeline broke them: push()
  moved 296 of their vertices out of his feet one by one and then smoothed them (their soles' stripes zigzagged, their
  collars tore). Now (dress.py) the shoes are put on whole as `shoes` places them (his foot's length) and never pushed,
  in colourway 01 (grey, white, black; 09 looks white on its sheet but its dark ground is the shoe's own colour). His
  foot may come through a little at the sides: he sizes them by their rings, as he asked. (A fit that sized them round
  his foot wanted them 47% wider: dropped.) The low-poly shoe is one closed shell, its opening a shallow pit.
- The trousers: their pictures are not in models/clothing (a viewer's rip, like the shoes and tee: positions and UVs
  only), so they were a flat colour, and the olive was my guess. Now charcoal grey (40, 42, 45 sRGB; 62, 64, 67 read
  mid grey in the light). Their shape: drape pulls everything over 3.5 cm off him 40% in, and push() then smoothed every
  pushed vertex and its neighbours five times (1,160 of 2,770): the flaps, buttons and seams melted. dress.py
  `keep_detail` now puts their own detail back after the fit: the placed mesh's uniform Laplacian kept, held to the
  fitted shape by HOLD 0.08 (a sparse solve, 2,770 vertices): 3.1 mm from the fitted shape (median), 62 mm at most.
  Their fabric (weave, stitching, the ribbed side panels in Sketchfab's picture) is in their pictures: asked for.
- The view gizmo: the main editor's (ViewGizmo) in the People window, View and Edit, over its camera (PeopleStage
  `axesInView`): X their left, Y up, Z their front; a click turns to look along an axis over 0.35 s, a drag orbits, the
  middle frames them again.
- Checked: the editor (the trousers on through the rings only: his saved row, trousers off, untouched; the shoes close
  up; the gizmo's +X to his left side) and the game (heroshots). Nothing hidden shows as made but one body vertex (drawn).
  Pictures: models/hero-check/trousers-shoes-front.jpg, view-gizmo-side.jpg, game-trousers-shoes.jpg.

### His shirts (1 Nov 2026, night)

Kobina: "fix the t shirt too. it's broken especially the sleeves", then "let's refix the hero t shirt. I've added 4 new
shirts to the models/clothing folder. use them and make the changable. previewable using left right chevrons in the
clothing area", and "remove the old T".

- The shirts (dress.py SHIRTS, in the chevrons' order): the colour block tee, the tie-dye tee, the V-neck with long
  sleeves (three zips: a draped garment each, 12.5k to 14.4k triangles, sewn panels whose seams meet to 0.01 mm, 4k
  pictures: colour, occlusion in the R of Image_1_1, normal), cut to 35% (4.4k to 5.1k triangles). The fourth, the
  grey tee on a hanger (CC BY 4.0, feisalkassim; a .glb: dress.py read_glb), is left out: it was made lying flat on
  the hanger, its back panel short of his shoulders and its collar shaped round the hook; fitted as the others its
  collar stood round his neck like a funnel and its sleeves tore. One line in SHIRTS brings it back once reshaped;
  Kobina said leave it out, so it is not being reshaped. The old T-shirt is gone.
- The fit (dress.py `shirt`), and what each step fixed:
  - placed by his length (tee), then `chest`: widened to his shoulders' tops and deepened to his chest under the
    armpits (1.38 to 1.51 times), its middle moved 2 cm forward onto his. Scaled by his length alone the shirts lay 5
    cm inside his chest and 3 cm inside his shoulders, and pushed out of him they tore;
  - his arms raised into the sleeves (as before), let out round his trunk (girth), then `onto_arms`: each sleeve laid
    along his arm, its line (armhole to cuff: the seam with the body's panels to its open edge) turned and moved onto
    his upper arm and forearm, by none at the armhole and all of it from 6 cm down. The shirts were draped on a
    mannequin whose arms bend forward: the long sleeves hung beside his arms, and pushing only moves cloth outwards;
  - draped, pushed out of him (push_spread, his trunk's pokes), brought down, pushed again; after the retarget onto
    skeleton 2, pushed once more (build.py);
  - `weights`: a sleeve (its own panels: a UV island of the cut mesh wholly to one side of him) takes his arm's
    weights, the rest his trunk's, eased twice across the seams. Taken from the nearest skin and eased four times, the
    sleeves had half their weight from his trunk, followed his arms half way when they were turned onto skeleton 2's,
    and his arms came through them.
- Decimation keeps a shirt's seams (decimate.py `k`, a vertex group the collapse may not touch; matched by place at
  float32): cut freely, the colour block's orange yoke edge went jagged.
- In the pack (build.py): every shirt is a mesh of the level ("tee_colorblock" ...; parts carry `garment: "tee"`); the
  rings are defined round each (rings.define(meshes, shirt)), the tee's in the same places, their ids ending in @id
  (hero.json `shirts`: id, part, title, atlas, rings). What his body and the pants' top hide is marked by which garment
  (`by`): the hidden vertices have a record for the pants and shoes and one for each shirt over them (rings.cover
  takes the group and its vertices), so a vertex can appear more than once in `cv`. Each shirt has its own atlas
  (hero-<id>.webp, -1k): only its tee slot differs. hero.json version 4.
- In the game (src/npc/hero.ts, heroRings.ts): the edits' `shirt` picks the shirt (the first where none: the colour
  block); the rings are the worn shirt's (setHeroRings takes the shirts; their tubes in the editor are made again when
  the ids change); every other shirt's part is left out of the index as a garment off is; a hidden vertex shows unless
  a record of it is covered (shows set first, cleared by any cover); the worn shirt's atlas is fetched and put in the
  same texture when the shirt changes (the latest asked for wins).
- The People window: under the garment tiles, ‹ the shirt's name, "1 of 3" › ; a chevron wears the one before or the
  next at once, one undo step ("Main character: the tie-dye tee"); the name picks the shirt for sizing. The tile says
  "Shirt". Each shirt keeps its own sizes. His saved tee sizes (tee_waist, the sleeve ends) were the old T-shirt's and
  now size nothing; they stay in his row until he saves.
- Checked: offline renders of each step (scratchpad hero/steps2.py, shirtobj.py, sheet.sh), the editor (the three in
  turn, undo), the game (heroshots, his saved sizes, each shirt).
- Open: a dark notch at the back of each armpit on the tie-dye and the V-neck (the cloth's inside seen where the sleeve
  meets the body); the hanger tee. The three zips' source and licence are not in them: asked.
- Picture: models/hero-check/shirts-in-game.jpg.

Perf: his shirts
Scales with: one player; the shirts he does not wear are in the buffers but not in the index.
Frame (uncapped interval, median of 4 x 1,200 frames interleaved, M3 Pro, Chromium, 1920 x 1080, Low, Makola, chase
camera): him 4.13 ms p50 / 11.06 p99, the street man in his place 4.62 / 11.53, him nine times over 4.42 / 10.48. The
machine was loaded (load average 7.9; rounds 0-1 near 4.7 ms, rounds 2-3 near 3.5 for every arm), so his cost is under
what this run can resolve: nine of him against one differs by -0.7 to +1.3 ms by round. Not usable as a number.
Draws: unchanged (one). Triangles: about 13,500 for him at level 1 (him9 - him over 8). Programs: none new.
Download: hero0.bin 2.15 -> 2.86 MB (High), hero1.bin 0.68 -> 0.99 MB (Low); an atlas per shirt (0.15 / 0.06 MB), only
the worn one fetched. GPU memory: the buffers grow as the files do; the atlas is the same size.
Per preset: as Quality.playerModel already sets (level 1 on Low and Medium, level 2 on High and Ultra).
Not measured: Medium, High, Ultra; a quiet machine.

## Bikes after a fall, getting off, kerbs by Space only, the street's kerbs, killed and blood (1 Nov 2026)

Kobina: "when I fall, I'm unable to ride, again ... let's ensure we're able to get on a fallen bike"; "when I get off a car
or bike I appear somewhere far from the car or bike"; "the curb jumping still happens sometimes. disable auto jumping and
put jumping behind the space key"; "NPC also jump to curbs"; "some impacts should kill them but they get back up"; "add
blood ooze when vehicle strongly hits NPC or drives on them".

| Fault | Cause found | Now |
|---|---|---|
| Can't ride again after a fall | the bike lay where it fell (`fallen`), and the bike.crash graph's check (every 0.25 s: the player's bike upset) threw the player off it at once; and thrown, the player landed 4.6 to 11 m from it while F looks 2.5 m from a vehicle's end | `ride.rs pick_up`: a bike (bicycle or okada) on its side or tipped past 37 deg is stood up on its heading where it lies as they get on (`vehicle.rs stand`); F finds the vehicle the player was on last from 6 m (`lib.rs LAST_R`), and an okada is walked to as the bicycle is (WALK_MAX 3 -> 5 s, the side by its heading only, not its tilt) |
| Off a bike far from it | getting off something with no door to walk through (a bike, a car with no seat model) put the player down where F was pressed and the bike went on without them (unridden and over 3 m/s it falls and slides): tens of metres at speed. Out of a car with a door the player is with the car (page: 2.1 to 2.3 m from its middle) | `lib.rs exit_vehicle`: moving faster than 0.6 m/s, the brakes on and the player still on it (`leaving`, at most 4 s), then off beside it. Page: off at 32 km/h, stopped 6.6 m on in 1.3 s, the player 0.95 m from the bike, it upright |
| Kerb "jumps" | `foot.step` 0.4 m lifted the player onto anything up to 40 cm without a key, and the controller's own autostep went 35 cm; and off any drop the falling clip played after 0.15 s in the air, a kerb's too | `foot.step` 0.27 m (Accra's kerbs 12 to 25 cm walk up as steps, by the feet's IK as before), the controller's autostep no higher; higher takes Space. The falling clip only after a jump or once falling faster than `foot.fallPose` (3.2 m/s, about half a metre) |
| Street people hop kerbs | `accra-sim ped.rs`: crossing, the kerb's 16 cm came all at once past the kerb line (eased 0.35 a 20 Hz step: 1.1 m/s up); and at corners where a kerbed pavement meets an unkerbed one | `kerb_up`: walked up over 0.45 m across the kerb; and a walker's height changes no faster than 0.4 + 0.1 x pace m/s (more than 1 m off: placed at once) |
| Struck people always got up | nothing could kill | `injury.rs`: struck by a vehicle, killed by odds rising with its speed (`kill.at` 50 km/h one in two, `kill.spread` 7), or run over lying down (a car's footprint over their hips or chest at walking pace and more; `kill.runOver`); killed, the ragdoll lets go (no bracing, no stirring, limp at half tone) and never gets up; out of view past 45 m (or 90 s unseen, or past 150 m) they go and the street is told (`CMD_GIVE_PERSON` flags 2 -> `accra-sim game_give_person` removes them). The player is never killed. EV_KILLED (12) -> graph event `personKilled` (node `event.personKilled`) |
| Blood | none | struck over `kill.bloodAt` (30 km/h), run over or killed: bleeds; once lying still 0.5 s, EV_BLOOD (13) -> `src/game/blood.ts`, a pool spreading out from under them over half a minute (0.2 to 0.7 m radius by how badly), dark with a thin lighter rim, lying two minutes (`Quality.gameBlood`) |

Checks:

- `cargo run --release --example kill` (new): sedan into a standing street person, 8 places each: killed 0/8 at 20 and
  30 km/h, 1/8 at 40, 4/8 at 50 and 60, 8/8 at 70, 6/8 at 80; bled 8/8 from 40 km/h, blood 2.5 to 3.9 s after the blow;
  nobody killed was up 15 s on; struck at 12 km/h and driven on over: killed by the run-over.
- `cargo run --release --example kerbrise -- /tmp/traffic.raw 1417 -6843 150` (accra-sim, new): person-steps faster than
  0.8 m/s up or down, crossing 473 -> 0, walking 313 -> 0; the fastest 1.12 -> 0.74 / 0.72 m/s.
- kerbstep: unchanged to 25 cm (worst peak 2.62 m/s, sunk 0.126 m); 30 cm kerbs are no longer walked up. climb: 30 cm
  "never" (it was a step up), jumps and the 0.6 m wall by a running jump unchanged.
- bike, board, knock examples unchanged. pgcheck foot and ragdoll pass (the ragdoll page's "car into someone at 35 km/h"
  now ends killed: that scene's car rolls on over them; `kill.runOver` off on the page to watch get-ups).
- Page (headless, :5199): scratchpad scripts exitcheck/bikecheck/pgkill (off at speed; thrown at 1.2 s of riding, up in
  3.3 s, F from 4.6 m: walked to it and on in 3.4 s, still on 3 s later; killed body and pool shots).

Perf: kills, run-overs, blood, the bike and kerb fixes
Scales with: the run-over check, people lying down (at most 8) x the game's vehicles (16) and the street's car pool, only
while someone is down; blood, pools at once (Quality.gameBlood: Low 8, Medium 12, High 16, Ultra 24).
Physics step (native, M3 Pro, someone down by the car, kill.runOver on and off in turns, medians of 9 x 1,200): on
10.77 / 12.10 us, off 11.07 / 10.07 us over two runs: within the noise. The okada past 16 street people and 8 standing
(knock -- cost): 12.73 us.
Page frame: not usable. gameprof before (Makola, High, 3 rounds): game on p50 10.28 / off 10.53 ms; after: off 18.52 /
on 19.23 ms with load 3 to 8.5 from other sessions (the off arm runs none of this and doubled too).
Draws: one more only while a pool lies (two minutes after a bleed), its pixels under a body; none otherwise. Programs:
one, warmed by drawing it empty for the first frames. Memory 32 B a pool. Main thread: a few floats a bleed, the clock a
frame. Street-life step: the kerb ramp and the height cap are a few flops a walker.
Not measured: the page frame on a quiet machine, Low and Medium, phones.

## Getting out where it stands, the walk round, the brakes, the marks, the crashes (5 Nov 2026)

Kobina, 5 Nov 2026: getting out "the camera goes to where I entered the vehicle, even if I've driven to a far place",
"the hero sometimes falls from the sky"; F away from the driver's door "he weirdly glides around the vehicle"; "since we
levelled the roads and ground recently, driving anywhere draws tyre screech marks on the even asphalted road, even
though that should only happen on grass or lawns and in some cases like speeding off on dirt roads or screeching or
drifting"; braking "should decelerate to 0m/s in 3secs. make this settable", acceleration "natural"; hitting a car "the
car just start spinning or summersaulting violently, even pressing the brakes while driving causes the car to start
spinning or veering off"; and "I hope all of these things physics variable are defined using our node graph systems".

What was wrong, and what is done:

| | Cause | Now |
|---|---|---|
| Camera and fall on getting out | At the wheel the player's person kept its place (`pos`) where they got in. Getting out un-possesses the car at once, so the camera followed that old place and so did the focus, which streams the collision: 260 m away the car was frozen out of the world and the chunks round it dropped, so the person was put down over nothing | The seated person's place follows where they are drawn (lib.rs step); the camera and the focus stay on the car until they are on their feet (`cam_car`); camera.rs eases the point it looks at across a hand-over (car to person and back, `HAND_T` 0.35 s) instead of jumping |
| Gliding round the car | board.rs walked straight at the clip's start spot: from the far side into the body, sliding along it facing it | `round_box`: the shortest way by one or two corners of the footprint (0.75 m out, the line kept 0.3 m clear, Liang and Barsky's clip), worked out each step in the car's frame; the walk's pace waits on the turn (no stride sideways); `WALK_MAX` 10 s |
| Marks on every road | surface.rs kept a grid per collision *part*: the ground (part 0) and the carriageways (part 1) made two grids for one chunk and the first held answered. The levelled roads brought part 0 in first, so every road read as soft ground and every wheel left a worn track | One grid a chunk (key less its part); a unit test (`cargo test --lib surface`) fails on the old code |
| Marks in every bend | The skid counted 0.6 m/s sideways (a hard turn on the keys is 3 to 6), and the inner front wheel spun under the throttle in a bend (its load gone, the engine's push on top of its cornering) | Only the sideways speed past `veh.skidSlip` (26 degrees) counts, a drift's or a spin's; traction control and ABS hold the push and the brakes (with the engine's braking) inside the grip left after cornering (`veh.traction`, `veh.abs`) |
| Brakes | 0.95 g whatever the speed; the rear wheels over their load braked past their grip | `veh.stopTime` (3 s): every step the deceleration asked is the speed left over the time left, less what already slows it (engine braking, rolling, air); the brakes shared by load (EBD) under ABS; the springs' load along the ground's normal (along the body's up the nose-dip pushed the car forwards: 3 % short, 10 % from 100 km/h) |
| Braking spun the car | S with A or D above 36 km/h was the drift (25 Oct ask): braking into any bend let the tail go | The drift's key is the handbrake (`veh.driftKey` 0; 1 = S as before, 2 either); the handbrake straight is the brakes; S only brakes |
| Gear changes | No push at all for 0.25 s each change: a 50 g/s jolt | The push eased down to `veh.shiftDip` (0.45) and back over the change: 13 g/s |
| Crashes | Rapier's contacts between two hulls (and a kinematic street car as a wall) spun and tipped the car | lib.rs `settle`: of the turn about up a crash into a car or the world gives, `veh.hitSpin` (0.35) is kept, of roll and pitch `veh.hitTip` (0.2), of the lift `veh.hitLift` (0.3); the push along the ground is whole. take_car also puts back the player's turn with its velocity |
| Graphs | The physics' numbers were only the playground's sliders | `physics.set` / `physics.get` nodes over every key of tune.rs (src/game/graph/tunables.ts is written from tune.rs by `npm run graphs`, `--check` catches it stale; the compiler warns of a value out of range); `vehicle.handling.graph.json` sets the car's numbers at the start, a node a number with its doc. Saved, the game runs it from its next load |

Checks (all native unless said):

- `cargo run --release --example handling` (new; `-- set:key=value`, `-- --cost`). Before -> after:
  - a steady turn at 30 km/h, full lock: marks 75.6 -> 0 % of steps; 50 km/h half and full lock 87.1 / 97.9 -> 0 %;
  - S to a stop (to 0.3 m/s, where it goes into reverse) from 30 / 50 / 80 / 100 / 120 km/h: 0.98 / 1.55 / 2.40 / 2.96 /
    3.51 s -> 2.89 / 2.93 / 2.96 / 3.05 / 3.54 s (above about 100 km/h the brakes' 0.95 g cannot make 3 s); hardest skid
    0.15 to 1.00 -> 0; heading turned at most 1.1 degrees;
  - S with the wheel at 0.2, 50 km/h: no drift either way (turned 20 -> 36 degrees, the car following its wheel over the
    longer stop), skid 0.80 -> 0; S at full lock from 60: was the drift (yaw 1.59 rad/s), now braking round its lock
    (yaw 1.00, skid 0); the handbrake straight from 50 / 80: 2.95 / 4.72 s, skid 1.0 -> 2.93 / 2.96 s, skid 0; the
    handbrake at full lock from 50: a 132-degree spin -> a 55-degree drift, skid 1.0 (it marks, as a drift should);
  - pull away 0-50 / 0-100: 4.18 / 11.31 -> 4.06 / 10.64 s; worst jerk 49.9 -> 12.8 g/s; the push through a change 0 ->
    0.12 g;
  - 50 km/h into a parked car head on / its corner / its side / its back corner: fastest yaw 2.03 / 2.00 / 0.82 / 2.28 ->
    0.80 / 0.71 / 0.32 / 0.80 rad/s, heading turned in 2 s 60.3 / 12.5 / 12.7 / 16.9 -> 5.9 / 3.6 / 3.9 / 3.0 degrees,
    pitch 0.66-0.83 -> 0.13-0.16 rad/s; the other car off at 25-26 km/h (27-29 before);
  - into a street car's side at 40 / 60 km/h and its front corner at 60: yaw 3.24 / 6.52 / 6.52 -> 0.98 / 1.52 / 1.52
    rad/s, turned 71 / 180 / 143 -> 5 / 21 / 27 degrees, rose 0.19 / 0.34 / 0.37 -> 0.02 / 0.03 / 0.03 m, tipped 9 / 12 /
    13 -> 1.4 / 3.5 / 3.0 degrees.
- `examples/drift`: the handbrake and the wheel at 60 km/h slides to 64 degrees with the rear tyres marking (skid 1.0);
  S and the wheel: 7 degrees, skid 0, no drift. `examples/board -- sedan --from=x,z`: from six places round the car the
  walk keeps 0.42 to 1.12 m off the body, facing off its way by at most 42 degrees (rounding a corner); `--drive=9`: out
  166 m from where they got in, the camera at most 8.0 m from the car (its chase distance), the focus 0.7 m. In and out
  times unchanged (6.3 to 6.9 s in, 4.68 s out). `examples/handover`, `crash`, `pace` as before. `examples/drive`'s
  okada lines say it "went over" at rest: that test never puts a rider on it (`ridden`), as the committed one does not.
- Page (?game=1, High, the Tema Motorway, headless system Chrome: Playwright's own Chromium is not installed here, so
  scratchpad `carcheck.mjs` launches `channel: 'chrome'`): 700 frames driven at up to 80 km/h with no wheel read as soft
  and no tyre marking; S from 80 km/h to a stop in 2.97 to 2.98 s, no marks; out 222 m from where the car was made, the
  camera at most 7.7 m from the car, the focus 0.1 m; on their feet on the road beside the door. The Browser pane gave
  about 2 frames a second with the app out of view, too few to drive in.

Perf: the exit camera and focus, the walk round, the brakes and marks, the crash settle, the physics nodes
Scales with: the player's car only (the stop law, traction control and ABS: a few multiplies and a square root a wheel a
step); the settle only in a step a vehicle crashes (one per vehicle, a few vector sums); the walk round only while
walking to a door (at most twelve segment clips a step); the camera's carry three vector sums a step; the soft grid one
lookup a wheel as before, one grid a chunk instead of two. Graph nodes: a Map lookup per set, once at the start.
Physics step (native, M3 Pro, load 4.5 to 5.6, the sedan driven, braked and turned, median of the steps' times, five
rounds in turns): new behaviour 2.17 / 2.17 / 2.17 / 2.17 / 2.17 us, with it switched off by its tunables 2.29 / 2.25 /
2.17 / 2.17 / 2.13 us: within the noise. A step getting in or out 2.79 us, 3.08 with the walk round from the far side
(standing 9.25 / 9.50 us).
Page (tools/gameprof.mjs, Makola, High, 1280 x 720, uncapped, 3 rounds, game on and off in turns; headless system
Chrome, `channel: 'chrome'`, as Playwright's own Chromium is not installed): p50 off 23.58 -> on 21.27 ms, p99 36.80 ->
33.71 ms; the game's update 0.07 ms a frame on the main thread; the worker's step 0.22 to 0.25 ms. Both arms are about
twice the 1 Nov numbers at the same pose (10.53 off / 10.28 on, Playwright's Chromium), game off as much as game on: the
browser and the machine (load 3.5 to 5.6, other sessions), not this change, and over the High gate (7.0 / 8.3 ms) for
that reason. Not a before and after: the bench wants Playwright's Chromium back (a download) and a quiet machine.
Draws / triangles / GPU MB: no change (nothing drawn is added; fewer tyre marks drawn on roads). Download: tunables.ts
15.6 kB of source (100 rows) in the worker's bundle, a few kB gzipped.
Per preset: the same everywhere (physics: gameplay does not depend on the preset).
Bench flight: not run (no change to flight or rendering).
Not measured: the page frame with a valid before, Low and Medium, phones.

Then (5 Nov 2026, his answers): "back to s + turn" (the drift's key, after trying the handbrake: `veh.driftKey` 1, the
handbrake not being the key is the brakes) "and also make the brake application 33km/s or 0.33 per 100ms", read as
the brakes coming on a third every 100 ms (`veh.brakeOn` 8 -> 3.3 a second, full in 0.3 s instead of 0.125). Both are
tune.rs's defaults and set by vehicle.handling (a new `brakeOn` node). After: S straight to a stop from 30 / 50 / 80 /
100 / 120 km/h 2.90 / 2.94 / 2.97 / 3.09 / 3.61 s, no skid (the stop law makes up for the slower brakes); S at full
lock from 60 the drift again (yaw 1.61 rad/s, the rear marking); `examples/drift` S and the wheel at 60 slides to 64
degrees, the handbrake and the wheel 7 degrees with no marks. Page: S from 80 km/h 2.98 s, no marks, nothing on soft.

Then: "the only unnatural feeling is that the deceleration happens uniformly within the time frame ... use amount of
time the key is pressed to ramp up the amount of deceleration, so it increases with time". The stop law plans the stop
as a press growing with the time S is held: from `veh.brakeBite` (0.3) of its last at the first touch to all of it at
`veh.stopTime`, a steady rise (`veh.brakeCurve` 1; 2 slow then quick), its size worked out again every step from the
speed left and the press still to come. Before -> after (`examples/handling`, the deceleration over a tenth of a second):
from 50 km/h a flat 0.50 g -> 0.24 / 0.32 / 0.40 / 0.49 / 0.58 / 0.67 g at 0.2 / 0.5 / 1 / 1.5 / 2 / 2.5 s, stopped in
2.95 -> 2.97 s; from 100 km/h a flat 0.94 g -> 0.46 rising to the brakes' 0.96 by 1.5 s, stopped in 3.10 -> 3.42 s (the
rise meets the brakes' limit; 80 km/h 2.97 -> 3.09 s, 120 3.61 -> 3.82 s); a 0.5 s tap of S at 80 km/h takes it to
61.5 -> 66.2 km/h. No skid in any stop. Page: S from 80 km/h 3.05 s, no marks. Step (native, the car driven, medians of
five rounds): 2.21 to 2.38 us against 2.38 to 2.54 with the new behaviour switched off: the noise. Both settings in
vehicle.handling and the drive playground.

Then: "actually make 100km/h should stop at 2.5 now". A stop from 100 km/h in 2.5 s asks 1.13 g on average, and a
press that rises more at its end: past the brakes' 0.95 g and dry asphalt's 1.05. So `veh.stopTime` 2.5 (every speed),
`veh.brakeG` 1.25 (a sports car's; motorbikes and bicycles keep 0.95, `TWO_WHEEL_BRAKE_G`), new `veh.brakeGrip` 1.3 (a
car's tyres under a driver's brakes, not in a drift, hold that much more along: bends and drifts keep 1.05), and the
press starts as much firmer as it must where rising from `veh.brakeBite` would end past what the car can do (from city
speeds it still rises from the light touch); the drift keeps a third of the 0.95 g it was tuned with. After (native,
flat): S to a stop from 30 / 50 / 80 / 100 / 120 km/h 2.45 / 2.47 / 2.51 / 2.54 / 2.83 s, no skid; from 50 km/h 0.29
rising to 0.85 g; from 100 km/h 0.87 rising to 1.24 g; a 0.5 s tap at 80 km/h to 63.9 km/h; the drift as before (S at
full lock from 60 km/h: 12 km/h after 2 s). More headroom (1.4 g, grip x 1.45) changes the 100 km/h stop by 0.02 s: it
is on its plan. Page (the Tema Motorway): S from 100 km/h 2.62 s timed in the page (a frame or two of input and snapshot
delay, and the road's grade, in that), no marks. Crashes as before; a step 2.13 us either way.

Then: "i tested on http://127.0.0.1:5173/ and it takes 6 seconds to come to zero even from 50km/h". Headless pages on
the same server stopped in 2.36 to 2.50 s with the game's clock on the wall's. The cause was the game worker's catch-up:
a tick took at most 4 steps (33 ms of game) and dropped the rest (`MAX_STEPS`, `acc = 0`), so a worker ticked late runs
the game slow. Reproduced with a dev-only `?gamelag=ms` (src/game/game.ts -> init `lag` -> the worker holds its ticks that
far apart): ticks 80 ms apart, the game at 0.40 of real time, 0-50 km/h 10.24 s on the wall (4.07 of game), S from 50
km/h 6.30 s on the wall for 2.50 s of game. Kobina's Brave loads this machine at times (route-streets memory). Now the
worker makes the time up: `MAX_STEPS` 24, nothing dropped below `MAX_BEHIND` 250 ms (a real stall, a hidden tab, is let
go), a tick's steps stop at `STEP_BUDGET` 6 ms and the rest go to the next tick, which comes at once. After: ticks 80 ms
apart 0.99x real time, stop 2.48 to 2.55 s on the wall; 150 ms apart 1.01x, 2.43 s; ticks as they come 1.00x, 2.50 s, as
before. Cost: the same 120 steps a second the game always takes when it keeps up; when behind, the steps it dropped,
at most 6 ms a tick in the worker. Main thread: none. Check: scratchpad clockcheck.mjs (system Chrome; CDP's CPU
throttling refuses workers: "Operation is only supported for pages, not workers").

Then: "it doesn't look like your handling and braking changes are in ... in the test run it was working (in the preview
browser)". The build on disk and what :5173 serves were current (the wasm with veh.stopTime/brakeGrip/hitSpin, the
graphs, the worker fix). The game worker is made once a page (GameMode.boot) and kept through Stop and Play, so a tab
opened before a rebuild plays the old physics until it is reloaded; on :5173 (HMR on) Vite reloads open pages when the
wasm changes, on :5199 (HMR off) nothing does. Now, in dev only: the speed readout ends with when the physics it plays
was built ("0 km/h 1 · physics 5 Nov 22:38", from the wasm's Last-Modified at boot), and Play tells on the screen when
the wasm, the worker or the graphs changed since the worker loaded them (their ETags, fetched with HEAD when the graphs
are known and at each Play). Checked: :5173 shows the readout; :5199 no notice at Play with nothing changed, the notice
after the wasm changed under the page. Cost: dev only, a few HEAD requests a Play.

Then, asked whether slower stops should be quicker: "Yes, scale with speed". `veh.stopTime` is now the stop from 100
km/h (2.5 s); a stop's length is worked out as the brakes go on, in proportion to the speed then (`stop_len`, at least
`STOP_MIN` 0.5 s). After (native): S from 30 / 50 / 80 / 100 / 120 km/h 0.82 / 1.30 / 2.05 / 2.56 / 3.06 s, no skid; a
0.5 s tap at 80 km/h to 57.5 km/h. Page (:5173, physics 5 Nov 22:44): from 50 km/h 1.32 s, from 100 km/h 2.60 s, the
game at 1.00x real time, no marks. The cost of it: every stop now averages 1.13 g, near the brakes' and tyres' 1.23,
so the press has little room to rise (from 50 km/h 0.99 -> 1.24 g); `veh.stopTime` 3.0 gives back a lighter touch
(from 100 km/h 0.52 rising to 1.22 g; 50 km/h in 1.52 s, 30 in 0.93), 3.5 lighter still (0.39 -> 1.01 g; 1.77 s, 1.07).
Told Kobina; his to set in vehicle.handling.

Open: dirt roads are road to the physics (the carriageways carry no surface), so a dirt road marks only by a slide,
not by speeding off; soft ground (grass, earth, sand off the carriageways) marks whatever the tyre does, as before.

## Committed (5 Nov 2026)

Kobina: "commit". Everything this log holds since "Seams and signs" (30 Oct to 5 Nov: doors and kerbs, grips and the
carjack, bicycles, the main character and the People window, bikes after a fall, kills and blood, today's handling)
went in as one commit (`git log --grep 'Game: in and out by the door'`), built as HEAD plus this session's changes
alone, file by file; the working tree still holds everything, merged.

Left out, as other sessions' (uncommitted, theirs to commit):
- The open drains in the collision (Kobina, 4 Nov: "I am supposed to fall in them"; no session on this machine has it
  in its transcript): character.rs `SLIM`, `DIP`, `TRENCH`, `CLAMBER`, `slim`, `trench()`, `step_up`'s `step`
  argument; statics.rs `hf`, `cut`, `PART`, `PART_DETAIL`, `cut()`, `set_cut`, `end(ph)`; lib.rs `chunk_cut`;
  game.worker.ts and shared.ts the `cut` pieces; src/gen/collide.ts; examples/draincut.rs; ped.rs's drains beside the
  walking line, graph.rs. In the working tree they are merged with this session's code in those files.
- In shared files: quality.ts and main.ts the trains; the editor's picking, Merge and Break apart (draw.ts,
  interaction.ts, icons.tsx); the stadium, bridges and launch entries.
- `src/wasm/phys`, `src/wasm/sim` and `src/wasm/audio` in the commit were built from the commit's Rust. The working
  tree's phys and sim (built from everything) still show as changed: that is the drains' and cuttings' part. Audio
  came out the same.

Checked on the commit alone (a scratch worktree, node_modules and public linked): `tsc` clean, `npm run graphs --
--check` up to date, `cargo test --release` in accra-phys and accra-sim pass, the examples build, accra-audio
builds, the three wasm modules build (phys 2286 KB, sim 368, audio 39). `examples/handling` on the commit: S from
30 / 50 / 100 km/h 0.82 / 1.30 / 2.56 s, no skid, as in the working tree.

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
- A ground mesh wound inwards (its faces' outside down) looks fine and drives fine, but the character controller finds
  no ground on it with FIX_INTERNAL_EDGES: the person "falls" for ever at a crawl. statics.rs turns each piece up
  (orient_up); check `S.turned` if walking somewhere feels wrong.
- A test of a character that never goes through `write()` keeps `cut` set for ever, and a cut draws the root at the
  capsule at once: clear `c.cut` after each step (examples/kerbstep.rs) or every step looks like a hop.
- The retarget to the Sketchfab skeletons keeps only turns (a bone sits at its parent by the skeleton's own offset): a
  prop's place in the hand can only come from the rest pose (pack_models.py phone_in_palm), not from a clip.
- The game camera's direction reaches the worker only in the game's view: a playground scene asked in the page's own
  view stands where `cameraForward` last was (north); give it a heading (stroll's `heading`).
- A clip sampled at a phase of 1 (or 0.999 of a short one) blends its last frame towards its first (anim.rs `sample`
  wraps for loops): hold a one-off's last frame at (len - 1) / len (board.rs `sample_at`).
- The playground's `who` counts the scene's people, not the player: `who: 0` makes someone new; `who: -3` is the player.
- Mixamo's file store (S3) answers 503 for a while after several exports in a row: Chrome then shows nothing and the
  download list has no row. Wait, and press Download again; the held ones arrive together later (rename the copies).
- A Mixamo clip that loops and climbs (the ladder) starts its hips 0.5 m lower than it ends: Anim.sample interpolates
  the last frame into the first, so loop it by hand (board.rs ladder_at: the last frame held, the rise carried on).
- A session's scratchpad can be emptied when the session restarts: keep backups that matter beside the data (or say
  where they are as lost), and tools worth keeping in tools/.
- The vehicles editor's pick (`surfaceAt`) is the nearest drawn triangle: glass and the seat stand between the camera
  and the steering wheel; test the ray past them (vehiclePreview.ts `rimAt`).
- A collision chunk comes in parts whose keys differ by 1 << 24: anything kept per chunk is keyed by the chunk (key &
  0xFFFFFF), not by the part, or the part that comes first answers for the chunk (surface.rs).
- A raycast vehicle's spring load goes along the contact's normal: along the body's up, a nose dipped under the brakes
  (or a body rolled in a bend) pushes the car along the ground.
- Playwright 1.63 is installed without its own Chromium on this machine: launch `channel: 'chrome'` (the installed Google
  Chrome) for headless page checks rather than downloading one.
- The game worker must make up time it falls behind, not drop it: dropped time runs the whole game in slow motion
  (a stop that the physics makes in 2.5 s took 6.3 s on the wall at ticks 80 ms apart). `?gamelag=ms` (dev) holds the
  ticks apart to check it; Chrome's CPU throttling cannot reach a worker.
