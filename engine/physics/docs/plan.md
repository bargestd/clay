# engine/physics: plan

Kobina, 26 Oct 2026: split the physics playground into ragdoll, car crash and general impact physics; generic enough
for any game (the engine is for other games too); no roads or grass, flat untextured dummies (humans, animals,
bicycle, motorcycle, car, truck); then graph nodes; human animation as a mix of motion capture for common movements
and AI reactions like NaturalMotion's Euphoria: a skeleton, virtual muscles, and a **nervous system** that drives
behaviours and reactions; research everything (the Oxford papers, sites, videos); a whole sub-module that works very
well, for any real-world-like game.

Research: [research.md](research.md). Worklog: `docs/worklog/physics-engine-session.md`. Ticked items are built and
checked; each stage ends with a measured report (`perf-gate`).

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **A sub-module of the engine, `engine/physics`**: a Rust crate (`crate/`, Rapier 0.36.1 as the game uses), TypeScript (`src/`: worker, client, dummy renderer, UI kit, graph nodes) and three playground pages (`playground/`). It imports nothing from Accra's `src/`; a game imports it, never the other way | Any game can take the folder. Same Rapier as `wasm/accra-phys`, so the game can host this crate in its own worker later |
| D2 | **Impulse joints, not multibody** | Rapier's multibody ball joints integrate angular velocity into their coordinates, so their limits and motors drift after combined swing and twist, and a two-axis multibody joint panics (`todo!()`); impulse joints measure angles from the true relative rotation. Joints are warm-started; creature bodies get extra solver iterations |
| D3 | **Muscles are force-capped implicit springs** (Rapier force-based joint motors), re-set every step: stiffness given as a natural frequency (Euphoria's scale; damping 1 = critical), turned into N m/rad by the inertia the joint moves (its limb, or the whole body above a planted foot), capped at 30 Hz; the torque cap is the joint's strength (per direction) x activation x force-velocity; plus explicit **gravity opposition** torques | Stiff and stable at 120 Hz (endorphin and NeuroMotion do the same); one stiffness means the same on a hand and a thigh, a child and a dog |
| D4 | **A nervous system in layers, with real delays**: senses (vestibular, proprioception, touch, vision, pain) pass through afferent delay lines; the **spinal** layer runs reflexes (stretch, withdrawal, startle, protective extension, righting) and CPGs (half-centre oscillators); the **brainstem** runs posture and balance (ankle, hip, stepping); the **brain** picks behaviours (pre-conditions and utility, with hysteresis), predicts (impacts, landing) and holds goals; a **state** (consciousness, arousal, pain, fatigue, health, strength) modulates them; motor commands reach muscles after an efferent delay and activation dynamics | Kobina's requirement, and what makes reactions read as alive: nothing reacts in 0 ms, reflexes come before decisions, a knocked-out body has reflexes but no will |
| D5 | **Behaviours are abilities that write limb targets** (joint rotations or end-effector targets solved by limb IK) with stiffness, damping and a weight; each limb's final target is a priority-weighted blend. Behaviours are written in a **reference space** (mass, length, time factors) | NaturalMotion's own structure (their patent); one behaviour serves a child, an adult and a giant |
| D6 | **Three drive modes per creature**: *kinematic* (follows the animation exactly; cheapest; pushes things), *powered* (dynamic; muscles track the animation and world-space pins hold it to it, weaker pins = more give), *active* (dynamic; the nervous system drives it). Motion capture drives the first two and is a reference for the third. Getting up is powered tracking of a get-up clip chosen and aligned from the lying pose, pins ramping in | GTA and endorphin switch between keyed and simulated; PuppetMaster's pinning gives the soft middle ground (a bump without a fall) |
| D7 | **The AI is the nervous system**; its parameters (gains, thresholds, timings) are tuned per body plan by an evolutionary optimiser (CMA-ES) over scenario batteries run natively in Rust, the way Reil evolved his controllers; a learned policy can later plug in at the same motor interface | Engineered behaviours work on day one and are explainable; evolution makes them robust; nothing blocks a neural policy later |
| D8 | **Vehicles**: chassis with ray-cast wheels and a tyre model; **crumple zones** are bodies on prismatic joints whose motor holds with Campbell's yield force F = w (A + B x) and keeps the crush (plastic), so the cabin feels a real crash pulse; glass, bumpers and wheels are breakable joints; occupants and riders are creatures held by breakable joints (belt, seat, hands, pegs) | A rigid crash stops the car in one step (hundreds of g); a yielding zone spreads it over 0.1 s, as a real crush does, and the people inside feel it |
| D9 | **Two-wheelers** keep up by a lean controller (steer into the fall, counter-steer for turns) faded by speed; they fall when it lets go; the rider is thrown when the joints holding them break | How a game makes bikes rideable; ejection then comes from physics, not a script |
| D10 | **One worker per world at a fixed 120 Hz**; snapshots through `SharedArrayBuffer` (transferred buffers when not isolated); commands are messages applied at the next step; events and telemetry at 15 Hz | The main thread draws (Kobina's rule); constant crossings per frame |
| D11 | **Dummies are instanced primitives**: one draw per primitive kind (box, sphere, cylinder), flat colours, no textures; a vehicle's crush deforms its dummy through a lattice in the vertex shader | Kobina asked for flat untextured dummies; constant draws whatever the count |
| D13 | **A creature's joints are solved as one body** (27 Oct, Kobina chose "faster solver first"): its tree of impulse joints is flagged as an articulation, and inside Rapier's solver each pass finds every part's velocity at once by Featherstone's articulated-body method in impulse form, each joint turning at its muscles' target speed unless that needs more than their strength, when it is let go at its cap (an active set, a few rounds at most); the joints' anchors and locked axes are held by the same solve, with a position correction. Contacts, limits, a planted foot's grip and anything outside the tree stay Rapier's rows, between whole-body passes. The flagged joints give Rapier no lock or muscle rows. | Rapier's sweeps carry a muscle's push one joint a sweep, so catching a shove needed 6 substeps of 7 sweeps (about 105 us a human against 60); the whole-body solve costs about one sweep and is exact, as endorphin's Featherstone solver was |
| D14 | **Moving by motion capture is a mode of the nervous system** (29 Oct, S5): a loop (Mixamo's walk) plays through the muscles, and the pelvis and chest are pinned to where the clip has them along a track that turns the way the body is sent (the get-up's capped pins, with a target speed and spin); the legs whose feet the clip has down carry the weight. The clip is laid for a body of springs: a swinging ankle lifted up to 4 cm by IK, each rigid foot turned so neither heel nor toe goes below the ground, a planted foot keeping the way it landed through a turn (the hip twists). Knocked further off its path than `move.give`, the pins let go and balance has the body as it is, moving; standing steady `move.resume`, it walks on. Sets off and stops where the feet pass | Euphoria's own split (animation until something happens, then behaviours) without a switch: the pins are the "powered" mode's world-space pins (D6) cut down to two capped ones, so a small knock is a sway and a big one a stagger or a fall, from one number |
| D15 | **The kinematic tier** (29 Oct, S5): a creature its host allows it (`creature_tier`), walking calmly on a clip for a second, has its parts follow the clip exactly as kinematic bodies, its joints off and its colliders off with one sensor capsule round the body standing in for them (rays still find it); its mass kept as additional mass meanwhile. Anything dynamic coming near (gap under 15 cm, or closing within 0.2 s; one box query of the broad phase a step) wakes it before contact, as do a push, a grab or a blast on it, and it walks on in Mode::Move with the clip's speeds, its pins taking the blow | Euphoria in GTA runs on animated peds that turn physical when something happens; here the same body is both, at about a tenth of the cost while nothing happens (4.6 against 46 us in wasm), and a hit lands on muscles, not on a wall |
| D16 | **An open-source library of its own** (Kobina, 29 Oct: "want to have this as a separate open source library for people to use"). It already stands apart (D1: nothing imported from the game); what moving it out takes: a repository and a name, a licence (ours is Kobina's to choose; Rapier is Apache-2.0 and the vendored patch keeps its notice and the marked changes), the playground pages on a Vite config of their own (they run on the game's today) with their own home (`playground/index.html`, done 29 Oct), a README and API notes, the crate publishable (`license`, `publish`). Motion clips do not go with it: the bake tool and the clip format do, and each user bakes their own (Mixamo's files are Adobe's and are not ours to hand on), until it has clips of its own | Others can use it; the game then takes it as a dependency like anyone else |
| D17 | **Knocked while walking, it stumbles on in its walk** (29 Oct): the walk keeps going, its track drawn to the body instead of the pins pulling it back, the pins' pull along the ground eased (they still hold it up and upright), each swinging foot carried towards the body's capture point so it lands under where the knock is taking it, and the planted leg, going back to the clip's pose over its foot, brings the body back (SIMBICON's foot placement on a clip); the arms flail. Caught, the pins come back. Only what that cannot hold (tipped, too fast, not caught in 2.5 s) goes to standing balance | Handing every knock to standing balance stopped a walker dead and it stood shuffling with its arms out; Euphoria's walkers stagger on. 100 N s from the side: 8 of 10 fell before, none now |
| D18 | **It feels the ground under each foot and where a foot will come down** (30 Oct): the senses cast a ray under each sole and at up to four places the nerves ask about (a step's target and what lies on its way; a walking foot's landing and half way), each again only once it has moved a centimetre. Standing, the hips are set from the lower supporting foot and each sole lies along its slope; stepping, the foot lands at the ground's height there and lifts over what lies between; walking, each foot is laid on its own floor (a swinging one from the ground it left to where the clip sets it down, over a bump half way), the hips' ground follows the ground under the body but never more than 4 cm over the lower planted foot, and the clip waits for a foot stepping down. `body.feel_ground` (1) turns it off: the ground under the centre of mass everywhere, as before | Everything below the hips took one height, the ground under the centre of mass, and the walk the ground where it started: slopes took 8 to 14 steps standing, a foot dropped off a kerb fell, and walking up a kerb or down stairs fell or let go. Up a slope or stairs the flat walk clip still lets go (D18 open) |
| D19 | **One extra solver pass where the muscles would otherwise tremble** (30 Oct, Kobina): standing steady or lying still (`body.steady_passes` 1), lying awake and moving (`body.lie_passes` 1), getting up (`getup.passes` 1). Falling, flying and out cold keep none (`body.fall_passes` 0) | With no extra pass the velocity servos never converge and the whole body trembles at 11.6 Hz (1.6 mm at the hands standing, 4 mm at the feet getting up). Costs about 3 to 5 us a person a step in those states; falling and out cold it cost 10 and 16 us and steadied nothing |
| D20 | **A run is held up by stronger pins and knocked by its blows** (30 Oct): on a clip faster than a walk the pins hold with `move.pin` x its speed over 1.5 m/s (1.46 x the weight for Mixamo's Medium Run at 4.38 m/s); a jump of 0.6 m/s in a step in the centre of mass's speed along the ground is a knock whatever the pins hold; the give, the calm before the kinematic tier and "caught" grow with its speed; it turns no faster than a walk's turn pulls it round; falling behind its clip is not counted against it stumbling. The bake counts a loop's toe down within 4 cm of its own lowest | A run on a walk's pins sank under its landings and let go within 2 to 15 s; the legs' feed-forward of what the clip's motion asks (2.5 g) threw it over its pins instead. Pins that carry a run hid any knock (120 N s from the side moved it 12 cm), so the knock is felt as a blow. The run's left toe floats 6.5 cm in Mixamo's mocap and was down 2 frames of its 6: that leg jolted the body every stride |
| D21 | **A runner let go dives** (30 Oct): let go faster than 2.5 m/s along the ground on a run, it falls at once (not into standing balance), arms out for the ground as any fall, the hips straight with the trunk, the knees bent so the shins come up behind, the back arched a little (`behave::dive`); the run's own speed is no reason to cover the head (`fall.protect` is counted over it) | Standing balance's steps catch no one at 4 m/s: its legs went straight and together and trailed the trunk, and it went down stiff as a plank. Legs kept running under the falling body (each foot towards the capture point, planted ones held) vaulted it over the planted foot onto its hands or head; bent at the hips, as a standing fall's catch on the knees has it, the legs swung over the head. Over 144 hard shoves (`walk runfalls phases=16`): hands first 105 against 96, head first 18 against 24, hardest head hit 9.4 against 12.3 m/s, straight-legged 0 against 0.06 s; legs over the head 0.07 against 0.02 s, a tumble over the hands at 250 to 300 N s from behind where the old fall landed on its face |
| D22 | **The first vehicles are rigid, on ray-cast wheels** (30 Oct, for car hits): a chassis of the engine's primitives (bumper, bonnet, windscreen, roof, each with its own material) on Rapier's ray-cast vehicle controller (a spring and damper along each wheel's ray, the tyre's grip limited by its load), its mass and inertia set, not from its shapes; it holds a speed, brakes at up to 0.85 g, steers; its driver brakes a set time after it strikes someone; the wheels are virtual items placed after each step. A saloon (Euro NCAP's typical family car: bonnet edge 0.76 m, windscreen foot at a wrap-around distance of 1.9 m) and a van (flat front 1.1 m up). The rays see only fixed ground | A person struck wraps over a saloon or is thrown ahead of a van by the shape of its front, which primitives give; crumple zones (D8) matter car against car, not against a person. Rapier's controller follows Bullet's, whose tyres hold twice their grip along their way: braked to that, a car stopped from 40 km/h at 1.8 g, so the brakes are capped instead |
| D23 | **A blow no muscle can answer leaves the body slack until it can react** (30 Oct): hit by something moving (not the ground) that changes a part's speed by `nerve.overwhelm` (3 m/s) and the whole body's by 0.4 m/s, it falls at once (walking or running, its pins let go) and its muscles are at their resting tone until the reaction delay after the last such blow; then it covers its head or reaches for the ground. Knocked out, the tone is `body.out_tone` (0.02) | Held at 80 % of its strength through a car's strike, the body went over the bonnet stiff as a mannequin: heads met the car at 0.65 to 0.8 of its speed and the person stood on its head on the bonnet; slack, 0.86 to 0.92 (crash reconstructions: about 1). A runner's toe striking the ground, the hands catching a fall or a light ball at a hand are no such blow |
| D24 | **Two-wheelers ride on two rays, held up while ridden** (30 Oct, for riders): a bicycle and a motorbike on the ray-cast controller with two wheels in line, the wheels solid pieces that meet anything but the ground while it runs; ridden, held towards the lean of the turn it makes (eased over 0.25 s) and steered by its rider for the heading it holds (at most 0.4 g of sideways pull), its springs and tyres sized for its rider's weight; a blow that changes its speed by 3 m/s in a step wrecks it (no rays, the wheels meet the ground). Two-wheelers do not sweep continuously | Real riders balance by steering; a capped hold stands in for it as Euphoria's helpers do. Leaning for the turn its rider meant threw it out of turns it did not make. Running on its rays a struck motorbike was pushed through the road and the saloon rode over it and rolled; two sweeping bodies never sweep against each other, so the bike's tubes sank into the car |
| D25 | **A rider sits still until anything may touch it** (30 Oct): a rider is kinematic on its bike (placed each step in the riding pose on the bike as it will stand, its weight part of the bike's chassis), and simulated, held at five force-capped holds (seat, grips, pedals or pegs), from the moment anything dynamic may reach it, the bike is jolted, or its host wakes it; it lets go when a hold is pulled 8 cm, a blow overwhelms it or the bike goes over, and sits still again after a calm second | Simulated the whole time, a pedalling rider twisted a 15 kg bicycle off its line within seconds (each stroke's push 11 cm off the middle), and Rapier's tyres hold the frame, not its rider. Sitting still the rider does not move against the bike at all and costs 14 us a step with its bike (a person standing: 36); simulated only while it matters, it is thrown as a pedestrian is struck (cyclist and motorcyclist within 0 to 30 % under the pedestrian reference) |
| D26 | **Holding on: the senses feel for holds only when the body needs one** (31 Oct): falling, in the air, staggering past what steps can catch (urgency 0.5, or the capture point 20 cm past the feet) or teetering, one shape query round the shoulders finds each arm's nearest wall or hold (a thing a hand closes round, or a box's edge) within reach the way it goes; the arms go for a wall straight (it takes the weight along the bones) and push off it once on it; a hand closes on what it touches near a hold, a spring capped at the grip (450 N), let go pulled 10 cm off; a held hand's point is part of the support polygon, and it lets go once steady | Euphoria's hands-to-wall and grab, with the GTA brace's car grab falling out of it. Reaching at every step a shove needed upset balances one step would have settled; reached for with bent elbows, arms folded; the nearest point to the shoulder moves with it, so hands closed on what they touch; holding without counting the hand, the balance stepped against the arm for seconds |
| D27 | **No step goes over an edge** (31 Oct): standing, the ground is felt 20 cm past the feet the way the capture point runs; 0.4 m lower is an edge, and a step that would go over it is not taken: the body holds on with ankles and hips while the arms windmill, and goes over only when it cannot | Euphoria's teeter. Stepping wherever balance said took a person shoved at 60 N s off a 2 m ledge; holding on, it stands to 90 N s and goes over from 120 |
| D12 | **Graph nodes ship with the module** (a node pack in the game graphs' format) and compile to calls on a `PhysicsCtx`; the playground runs scenario graphs; the game gets them once its worker hosts this crate | Generic: any game with the graph compiler can use them |

## Layers

```
 world (Rapier)  ──contacts, bodies──►  senses ──afferent delay──►  spinal  ──┐
                                                                    brainstem ├─► motor commands ─efferent delay─► muscles ─► joint motors
                                                                    brain ────┘     (per limb: target, stiffness,    (activation, strength,
                                                                      ▲              damping, weight)                 force-velocity, gravity)
                                       state (conscious, arousal, pain, fatigue, health, strength) modulates all
```

## Layout

```
engine/physics/
  README.md              what it is, how a game uses it
  docs/                  plan.md (this), research.md, behaviours.md, api.md
  crate/                 Rust: world, bodies, materials, creature (body plans, muscles, nervous system, behaviours),
                         vehicle, api (wasm-bindgen); examples/ (native checks, the optimiser)
  src/                   TypeScript: worker.ts, client.ts, protocol.ts, dummies.ts, ui/, graph/
  playground/            index.html (the engine's own home: every page and scene), ragdoll.html, impact.html,
                         crash.html (planned); pages.ts lists them for any game's home too
  tools/                 clip_bake.mjs (Mixamo clips for the humanoid), build.mjs (the crate to wasm)
```

## Budgets (perf-gate)

| What | Budget |
|---|---|
| Physics step, 120 Hz, in its worker | <= 1 ms typical scene, <= 3 ms worst (several crashing vehicles and creatures) on the M3 Pro |
| One active creature (bodies, joints, nervous system) | <= 60 us a step; kinematic creatures cost nothing in the solver |
| One vehicle (chassis, wheels, crumple zones) | <= 25 us a step |
| Main thread | drawing only: one snapshot read and a few instance-buffer writes a frame; no allocation |
| Draw calls (playground) | one per primitive kind, plus the ground and the vehicle shells |
| Allocation in the step | none after spawn |

Gameplay is the same on every preset: the solver, the nervous system and the caps on active creatures do not change
with the preset; only how things are drawn does.

## Stages

### S1. The crate, the world and the pipeline
- [ ] `crate/`: world (fixed 120 Hz, gravity, solver settings), materials table, bodies (box, sphere, capsule,
      cylinder, convex), joints (fixed, hinge, ball, slider, rope) breakable by force and torque, impulses,
      explosions, ray casts, contact and break events, snapshot layout
- [ ] wasm API (wasm-bindgen): commands in, snapshot and events out by pointer; `tools/build.mjs`
- [ ] TypeScript: worker with the fixed clock, slow motion, hold and single steps; client; SAB snapshot
- [ ] Dummy renderer (instanced primitives, flat colours, shadows, plain ground with a metre grid)
- [ ] The impact playground on it: materials and bounce, stacks, dominoes, pendulum and cradle, projectiles,
      explosions, breakable structures, friction ramp, heavy against light; every number a slider

### S2. Creatures: bodies and muscles
- [ ] Body plans as data: humanoid (17 bodies, from height, mass, sex and build by de Leva), quadruped (dog, from the
      German Shepherd study, scaled for goat and cow)
- [ ] Muscles: per-joint strength by direction, activation dynamics, force-velocity, stiffness as frequency, 30 Hz
      cap, gravity opposition; limp, relaxed, tense; native checks (no stretch, no jitter, cost per step)

### S3. The nervous system and balance
- [ ] Senses and delay lines; state (conscious, arousal, pain, fatigue, health, strength)
- [ ] Spinal: stretch reflex, withdrawal, startle, protective extension, righting; half-centre CPGs
- [ ] Brainstem: standing balance (ankle and hip strategies by capture point), stepping (prediction time, step
      height, give-up lean and height, maximum steps), stagger
- [ ] Brain: behaviour selection by pre-conditions and utility with hysteresis; threat and landing prediction
- [ ] Native push battery: recoveries and falls by impulse, direction, height

### S4. Behaviours
- [ ] Brace for impact, catch fall, protect head, high fall (windmill, pedal, orient, land, roll), writhe and injured
      on the ground, roll up, relax and unconscious, head look, flinch, grab, teeter, shot (impact reaction), stagger
      (31 Oct, D26, D27: hands to walls, grabbing rails, posts and edges, teetering at a ledge; not yet grabbing people)
      (29 Oct: stumbling on in the walk, D17; staggering from standing with flailing arms, the head looking where it
      goes and a later give-up; not yet: a stagger that goes down stepping, crossover steps that hold a hard sideways
      knock)
- [ ] Uneven ground (30 Oct, D18): standing on slopes to 20 degrees and shoved there, stepping up a kerb, walking over
      kerbs, down ramps, down stairs and off ledges. Not yet: walking up a slope or stairs (the flat walk clip lags and
      sinks: an uphill lean and push, or stair and uphill clips), a foot dropped off a kerb under it while standing
- [ ] Running (30 Oct, D20, D21): runs from standing, round corners, shoved from any side it stumbles on (60 to 160 N s)
      or falls (200 N s from the side or behind), diving onto its hands, kinematic when calm. Not yet: walk to run and
      back without stopping, a jog between them, sprinting, stumbling steps before a running fall
- [ ] Quadruped: stand, stagger, fall, scramble up, writhe (27 Oct: stand, fall, sunk-is-down and the scramble up done;
      no stepping or stagger yet)

### S5. Motion capture and getting up
- [ ] Clip format and `tools/clip_bake.mjs`; idle, walk, run, get up front and back, falling, landing (27 Oct: the
      format, the bake and the get-ups from the back and the front done: crate/src/creature/clip.rs, nerves/getup.rs,
      played through the muscles with a capped helper rather than pins)
- [ ] Kinematic and powered modes, pins; hand-over to active on impact and back after getting up (29 Oct: powered
      walking done, D14: nerves/moving.rs, Mode::Move, `creature_move`/`creature_stop`, the page's Walking scene,
      examples/walk.rs; it walks a minute round a square or there and back for every build checked, shoves of 20 to
      40 N s it walks through, harder it staggers or falls, gets up and walks on. Not yet: running (lets go every few
      seconds), Mixamo's start and stop clips, leaning into turns, animals.) Kinematic tier done 29 Oct (D15:
      `creature_tier`, `creature_route`, the page's Crowd scene, examples/crowd.rs): 4.6 us a walker in wasm against
      46 simulated; not yet for standing people, nor parked bodies drawn straight from the clip

### S6. Vehicles and crashes
- [ ] Chassis, ray-cast wheels, tyres, steering, drive, brakes; bicycle, motorcycle, car, truck dummies (30 Oct, D22,
      D24: a saloon, a van, a bicycle and a motorbike, rigid; not yet a truck)
- [ ] Crumple zones (plastic prismatic yield), crush shown on the dummy, glass, bumpers and wheels breaking off
- [ ] Occupants (belted or not) and riders (thrown); pedestrians hit (wrap against forward projection) (30 Oct, D22,
      D23: pedestrians hit, standing, walking or running, examples/carhit.rs and the ragdoll page's Car scene; D25:
      riders struck from the side or riding into a car's side, examples/ride.rs and the Riding scene; not yet
      occupants, or a passenger behind a rider)

### S7. The ragdoll and crash playgrounds
- [ ] Ragdoll: humans and animals; push, shoot, throw at, drop, moving floor, slopes, steps, ledge; every
      nervous-system and muscle number a slider; overlays (centre of mass, support, capture point, contacts,
      activation)
- [ ] Crash: wall, offset, car into car at an angle, T-bone, rear-end, pedestrian, motorcycle and bicycle into a car,
      truck; read-outs (impact speed, delta-v, peak g, crush by zone, energy, occupants)

### S8. Evolution (tuning)
- [ ] CMA-ES over the scenario batteries, natively; per-species defaults written back as data

### S9. Graph nodes
- [ ] Node pack and `PhysicsCtx`; scenario graphs in the playground; the catalogue regenerated

### S10. Measure and report
- [ ] Step cost per creature and vehicle, worst scenes, main-thread cost, wasm size; the perf-gate report
