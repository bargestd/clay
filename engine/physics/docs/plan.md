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
      (29 Oct: stumbling on in the walk, D17; staggering from standing with flailing arms, the head looking where it
      goes and a later give-up; not yet: a stagger that goes down stepping, crossover steps that hold a hard sideways
      knock)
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
- [ ] Chassis, ray-cast wheels, tyres, steering, drive, brakes; bicycle, motorcycle, car, truck dummies
- [ ] Crumple zones (plastic prismatic yield), crush shown on the dummy, glass, bumpers and wheels breaking off
- [ ] Occupants (belted or not) and riders (thrown); pedestrians hit (wrap against forward projection)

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
