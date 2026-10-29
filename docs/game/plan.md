# Game systems: physics, animation, graphs, driving

Kobina, 25 Oct 2026: "start with a physics engine, then a character animation engine just like NaturalMotion's
Euphoria, then a blueprint system with everything it needs to work (the node-graph shape and types easy for AI to
generate); then use it to build the ability to take a car or motorbike and drive it around the city (flying later).
Keep things off the main thread, keep the perf requirements, use wasm multiprocessing if it allows." The rendering
stays as it is. Worklog: `docs/worklog/game-session.md`.

Ticked items are built and checked; each phase ends with a measured perf report (`perf-gate`).

## Decisions taken (change any of them)

| # | Decision | Why |
|---|---|---|
| D1 | **Physics is Rapier (the Rust crate), compiled into our own wasm crate `wasm/accra-phys`**, not a solver written from scratch and not the rapier.js npm package | A rigid-body solver with joints, CCD, a character controller and multibodies is years of work, and Rapier is the best one in Rust (Apache-2.0). Your Clay engine chose Rapier too (ADR-0008). As a crate, our vehicle model, ragdoll controllers and queries live in the same wasm as the solver: no JS hop per body, no objects allocated per read (Clay's README measured that floor with rapier.js: two objects a body a step) |
| D2 | **One game worker** runs physics, animation and the graphs at a fixed **120 Hz**; the main thread only draws | Your standing rule (main thread is for WebGL). Physics, ragdolls and the graphs that react to them need the same step, so they share a thread and call each other directly |
| D3 | **Parallel by worker, not by wasm threads (for now)**: game worker, collision-builder worker, street-life worker and the main thread each run on their own core and talk worker-to-worker | Wasm threads in a browser need cross-origin isolation *and* a nightly Rust build of `std` with atomics; Rapier's parallel solver splits work by island, and a driven car with what it touches is one to a few islands, so it would gain nothing now. Revisit when a measured step is over budget (crowd ragdolls) |
| D4 | **The page becomes cross-origin isolated** (COOP `same-origin` + COEP `require-corp`, dev server and `public/_headers`); per-frame state crosses through `SharedArrayBuffer` with a `postMessage` fallback when not isolated | No message per frame, the game worker keeps its own clock when the page hitches, timers become precise to 5 µs instead of 100 µs (the perf tools need that), and wasm threads become possible later. Nothing the game loads is cross-origin, so nothing breaks |
| D5 | **Graphs compile to generated TypeScript that runs in the game worker**, no interpreter | Your Clay design (`flight-sim/docs/clay/08-SCRIPTING.md` §8): one debugger, graph cost = code cost, readable diffs. The heavy work (physics, tyres, ragdoll) is Rust; graphs are the glue that calls it |
| D6 | **Graph files are JSON written for people and AI alike**: stable node type ids, named pins, links as `"node.pin -> node.pin"` strings, layout optional, a published JSON Schema and node catalogue, a validator whose errors name the node and say how to fix it | An AI generates a graph from the catalogue alone; the editor lays out any graph that comes without positions |
| D7 | **Collision is its own world, centred on the player, the same on every preset**, built from the packs in its own worker (terrain heightfield, buildings, bridge decks, kerbs, walls, furniture) | Gameplay may not depend on the preset (perf-gate contract), so it cannot be a render-streaming layer whose radius is a preset knob. It reads the same pack files (browser cache), so nothing downloads twice |
| D8 | **The player's people and vehicles are the street-life models**: the 18-bone rig and its 35 clips, the cars and the okada from `public/data/v1/npc` | One of each (perf-world). No new art is needed to drive |
| D9 | **Active ragdoll = powered rigid bodies tracking the animation**, with balance, protective and get-up behaviours (Euphoria's idea), not a canned ragdoll | That is what makes Euphoria read as alive |

## Threads

```
main thread (draw only)        game worker (120 Hz fixed)          collision worker            street-life worker (20 Hz)
  input -> SAB input block  ->   accra-phys: Rapier world      <-  packs -> colliders        <- player pose, horn
  SAB snapshot -> matrices  <-   vehicles, character, ragdolls      (heightfield, trimesh,   -> nearby cars/people
  bone rows -> texSubImage       animation, graphs (generated TS)    primitives) per chunk      (kinematic obstacles)
```

## P0. Foundations

- [x] Cross-origin isolation: COOP/COEP in `vite.config.ts` (dev and preview) and `public/_headers`; checked that the
      game, the editor and the bench tools still load; `crossOriginIsolated` feature-detected
- [x] `src/game/shared.ts`: the shared-memory layout (input block, snapshot triple buffer, event ring), one source
      of offsets mirrored in Rust (`wasm/accra-phys/src/layout.rs`)
- [x] `src/workers/game.worker.ts`: loads `accra-phys`, owns the fixed-step clock (120 Hz, catch-up capped at 4 steps,
      slow motion rather than a spiral when behind), posts nothing per frame when isolated
- [x] `src/game/input.ts`: actions from keyboard and gamepad, written to the input block once a frame (key releases
      heard first, in the capture phase, so a key the page stops on its way is never left held). Touch: not yet
- [x] `src/game/game.ts`: the main-thread glue, off unless `Quality.game` and `?game=1` (later a menu item);
      interpolates between the last two snapshots; no allocation per frame
- [x] `tools/build-wasm.mjs` builds `phys`; `node tools/build-wasm.mjs phys`
- [x] Dev server `accra-game` (:5199, `tools/vite.game.config.ts`, HMR off) so other sessions' edits do not reload it

## P1. Physics core (`wasm/accra-phys`)

- [x] World: Rapier 0.36.1 at 1/120 s, collision groups (ground, building, prop, vehicle, character, ragdoll,
      sensor, debris) with "everything" explicit, joints' own-pair contacts off
- [x] Floating origin: recentred on the player in whole 256 m steps once it is 1 km out, so `f32` stays sub-millimetre
- [x] Collision built in the generation workers that already hold the packs (not a worker of its own: they have the
      terrain and the decoded packs cached), three jobs a chunk (`src/gen/collide.ts`), straight into the game worker:
  - [x] terrain as one heightfield a chunk at the terrain mesh's own 7.8 m vertices and diagonal, from the
        `TerrainSampler` (gradings, coast, the editor's sculpting), its inner edges fixed
  - [x] buildings: footprints extruded from base to top, the editor's edits applied
  - [x] bridge decks, approaches, banks, raised sidewalks and kerbs: the road generators' own triangles that stand
        clear of the ground, so what a wheel meets is what is drawn
  - [x] compound walls and gates (the walls' mesh)
  - [x] street furniture as capsules and boxes, tagged with what they are
  - [x] the traffic signals' poles (a fourth part made in the game worker from the page's pole list) and the trees'
        trunks (from the vegetation packs, the plants the preset draws)
  - [x] the carriageways' centre lines, where spawns are put (the nearest road's kerb-side lane, or its edge on foot)
  - [x] chunks within 300 m of the player and 5 s ahead along its velocity, evicted with 150 m of slack; pieces of
        1,500 triangles put into the world a few a step (1.5 ms budget)
- [ ] Queries: rays (camera, ground, spawns, the camera's look) are in; shape casts, overlaps and general trigger
      volumes are not (people's sensors are the only triggers)
- [x] Events out through a fixed ring: hits with force, point, normal and jolt; down, up, enter, leave, broke, dent
- [ ] Dev debug lines (collider wireframes near the player): only the dropped boxes are drawn
- [x] Native tests (`examples/`): drive, person, stand, ctrl, breakaway, crash, idlecheck
- [x] **Check**: `?game=1&phys=drop` drops boxes and balls that land on terrain, roofs, decks and kerbs

## P2. Animation and active ragdoll

- [x] Clips in Rust: the baked clips read from `people.bin` into local rotations, FK per skeleton (the rig and both
      Sketchfab skeletons), sampling and cross-fades. Additive layers: not yet
- [x] Locomotion on foot: idle, walk, jog, run, sprint by speed; the feet planted by two-bone IK on the ground while
      standing (the street-life idle clips slide their feet 7 to 28 cm, so the clip alone floated). Starts, stops,
      turn-in-place and look-at: not yet
- [x] Character controller: Rapier's kinematic controller (slopes, snapping) and a step-up of its own (P7)
- [x] Ragdoll from the rig: 14 bodies, spherical joints with limits, masses by region
- [x] Active ragdoll: force-based PD muscles tracking the animated pose, strengths by region; Balance (upright assist,
      protective arms), Fall, Limp; get up blending from the lying pose into a clip. A step to catch the balance: not yet
- [x] Live poses drawn by the existing people shader (a live bone texture beside the baked clips, per instance)
- [x] People hit by the player's vehicle *from the street-life crowd*: the street's people within 40 m of the player
      are kinematic sensors in the physics (`traffic.rs`); a game vehicle running into one makes them the game's (a
      person of their variant, skeleton and look, knocked over as the game's own are), held in the street worker
      unseen, and handed back where they stood 1.5 s after getting up. Children ragdoll at the rig's size (drawn at
      their own height)
- [x] **Check**: walk the player; shove them (X) and see them stagger, fall and get up (native and in the page)

## P3. Graphs (the blueprint system)

- [x] Format v1 (`src/game/graph/types.ts`) and its JSON Schema (`docs/game/graph.schema.json`)
- [x] Types: `exec`, `bool`, `float`, `vec3`, `string`, `enum`, `vehicle`, `person`. `int`, `zone`, `entity`: not yet
- [x] Node library (`src/game/graph/nodes.ts`, catalogue `docs/game/nodes.md`): events (start, tick, every, action,
      vehicle hit, prop broken, person down/up, vehicle entered/left, near miss, person bumped), flow (branch, sequence, do once, gate,
      flip-flop, delay), maths, logic, vectors, variables, player, vehicle, person, camera, world (nearest road, night,
      time), HUD, sound, debug print. Zone enter/exit and a bounded loop: not yet
- [x] Compiler (`compile.ts`): validation with node-anchored, fix-it errors; pure subgraphs inlined; delay as timers;
      vec3 in preallocated slots; deterministic, annotated output and a map back to the nodes
- [x] `npm run graphs` (`--check`, `--schema`)
- [x] Runtime host in the game worker (`runtime.ts`): events, variables, timers; a saved graph reloads in the worker
- [x] Editor: the Graphs window (dev only), in the car editor's style: graph list, add-a-node palette, typed pins,
      wires checked as drawn, issues on the node, JSON tab, save compiles. Last value on each wire while playing: not yet
- [x] **Check**: hand-written graphs run (all seven in `src/game/graphs`); a broken graph gives errors that say what to do

## P4. Driving (built with the graphs)

- [x] Vehicle dynamics in Rust (`vehicle.rs`): ray wheels with spring-damper suspension, a Pacejka-form tyre with a
      friction circle, torque curve, automatic gearbox, brakes into reverse, handbrake, engine braking off the
      throttle, a hold when stopped with nothing pressed, speed-sensitive steering, drag, anti-roll; numbers by role
- [x] Motorbike: lean from speed and yaw rate with a balance controller, feet down when slow; thrown on a hard crash
      (the `bike.crash` graph). The rider as an active ragdoll holding the bars: not yet
- [x] Player vehicle drawn with the street-life model and material, wheels turning and steering the right way
- [x] Cameras: chase (spring, speed-based distance) and orbit; kept out of the ground, buildings and walls by a cast,
      past thin poles and trunks. Bonnet camera: not yet
- [x] The editor's camera drop-up (Kobina, 25 Oct: "a camera drop up before the audio toggle in the status bar for
      switching between game camera and world editor camera"): the game's camera follows the player; the editor's
      flies free while the game runs on with its keys off
- [x] Graphs: spawn on foot or in a vehicle on the nearest road (on foot by the camera itself when it looks at nothing
      near), enter and leave, reset, horn, lights, bike crash.
      The HUD's speed and gear are drawn by `game.ts`, not a graph
- [x] Traffic (`Quality.gameTraffic`, `src/game/link.ts`): the game worker and the street-life worker talk to each
      other (a MessageChannel and a shared block, seqlocks; messages without isolation). The game says each tick where
      the player is and what else of its stands in the street (16 obstacles: the player's vehicle or the player on
      foot, its other vehicles, its people off their feet); the street's vehicles hold back for them as for a car in
      their way along their path (swept a second along the obstacle's velocity), change lane round one that stands,
      sound the horn when made to brake hard, and its walkers on the carriageway step aside (`wasm/accra-sim game.rs`).
      The street writes after each step its cars within 60 m of the player (moving and parked, 32 at most) and its
      people within 40 m (24): kinematic boxes and sensors in the physics, a fixed pool, moved every step between the
      street's last two places as the page draws them. On a road of one lane each way they go round a stopped car of
      the game's over the middle when nobody comes (`game_round`). Street people are solid to the player on foot (the
      character controller stops at them; a sprint into one knocks them over). In the street itself people keep out of
      each other's way and out of vehicles' bodies, and vehicles hold for anyone in their path (`crowd.rs`)
- [x] Drifting (Kobina, 25 Oct: "drifting with holding the reverse key + left or right turn"): S with the wheel turned
      above 25 km/h is a drift, not the brakes (`vehicle.rs` drift): the rear tyres keep rolling and hold under half
      their side grip, a turn about up starts the slide, the slide is kept under about 45 degrees and the turn under 90
      degrees a second, so it slides round rather than spins; let go of S and the grip comes back
- [x] Tyres (Kobina: "Tyre screech marks burning rubber smoke", "what about grass wear and tear"): each tyre's skid from
      the physics; rubber marks on the road and worn tracks on soft ground (`Quality.tyreMarks`), smoke and dust
      (`Quality.tyreSmoke`), the player's screech (`src/game/tyres.ts`); the grass blades over a worn track lie down
      (`src/render/grassWear.ts`, High and Ultra)
- [x] Sound (the sound session, 27 Oct: `docs/worklog/sound-session.md`): engines from the physics' revs, gear and
      throttle, impacts, glass, furniture, trees, falls, the fights' voices, doors, starters, the graphs' sounds
      (`src/game/sound.ts` into the sound bus); the tyres' screech still plays on its own (`src/game/tyres.ts`)
- [ ] **Check**: drive a car and the okada from Kotoka to Osu and back on every preset; bench drive

## P5. Destruction and deformation (Kobina, 25 Oct: "hitting trees, street lights, traffic light poles, power lines,
cars, (buildings walls and gates, too if not too expensive) should respond")

- [x] Vehicle damage, built new (Kobina, 25 Oct: "don't use crash sim. build it anew", `damage.rs`): dents from each
      hard contact (place, way, depth from the jolt, width), the model's vertices pushed in (falloff, a crease, a
      little give to the middle, capped at 0.45 m), wheels left alone, normals remade, sent to that car's own copy of
      its model. The handling suffering with it: not yet
- [x] Street furniture that gives: street lights, utility poles, signal masts and posts, signs, bollards, kiosks,
      stalls, palms; knocked loose above a speed and mass by kind; carries its arm, plate or crown so it lies as the
      model does (a bare pole spun on the road like a fan's blade); hidden where it stood by its renderer (props,
      street lights, signs, signal poles and heads); drawn with its own renderer's model
- [x] Power lines: a fallen utility pole's wires hang from the next pole down to the ground (`src/game/cables.ts`).
      Sparks: not yet
- [x] Trees: trunks in the collision (to 4 m, as thick as the drawn stem); a car that jolts against one shakes it (it
      sways the way it was pushed and settles in a couple of seconds, the crown's leaves fluttering: the vegetation's
      shaders, the last four struck); a trunk under 0.6 m across snaps above a speed set by its thickness (0.24 m
      across at 18 km/h, 0.4 at 29, 0.6 at 43), tips over forwards about its foot and lies on its crown, drawn by the
      vegetation's own materials (and shadow) where its body is; the standing one is left out where it stood (the
      last 32 down). A bigger tree stops the car
- [x] Bus shelters: solid (back, ends, seat and roof as one shape); a car under 32 km/h stops against one, faster
      tears it from its footings (500 kg) and it topples, drawn with High's model in its own paint
- [x] Cars: a street car hit hard (the game vehicle's velocity changed by more than 2 m/s in the step) is the
      physics': a full vehicle of its model and paint where it was, the blow shared as cars of their masses share it
      (the kinematic contact undone), dented where struck, braking with its rear wheels locked until it stops, then
      parked there until the player is 150 m off and it is out of view (8 at most); the street drops it at once (the
      page sinks its record in the last snapshot). A nudge stops against it; leaning on it with the throttle for 0.6 s
      takes it. F beside a standing street car takes it for the player to drive. A spawned vehicle clears the street car
      it lands on. A taken car's driver stays at the wheel (the street's drivers, `Quality.lifeDriver`), and the player
      is drawn at the wheel of their own car
- [ ] Gates: knocked off when hit (next: on High the gate models can skip a broken gate; on Low and Medium the leaf
      is in the walls' mesh and must be hidden there)
- [ ] Walls: breaking a wall's segment into blocks (not started: needs its slice of the walls' mesh hidden and the
      blocks made; cost to be measured first)
- [ ] Caps per preset as Quality fields: loose bodies are a fixed pool of 128 and lie 45 s on every preset today

## P6. Road rage (Kobina, 25 Oct: "we'll need road rage animations: 1. drivers with humans (char and NPC) 2. human and
humans")

- [x] Clips from Mixamo's motion capture (as the walks were, `tools/npc/rage_bake.mjs` over `mixamo_bake.mjs`), nine,
      downloaded on Kobina's go-ahead in his Chrome: angry gestures, shaking a fist, yelling, pointing, arguing (from
      the waist up), a two-handed shove (a pose held 0.8 s), being shoved, a startled jump back (two metres; the whole
      body) and a driver raging at the wheel (seated). A pack of their own (`rage.bin`, 426 kB, the game worker's only:
      the street's clip texture is at 2,015 of 2,048 rows). A one-off clip keeps the way it faced at its start
- [x] A gesture layer in Rust (`gesture.rs`, `character.rs`): faded in and out over 0.25 s, from the waist up over the
      walk or the stand (the player walks on while shouting), or the whole body (the jump back carried along its baked
      path through the character controller, the feet left to the clip); the person turned to face what it is aimed at
      (4 rad/s); once, for a time, or after the one playing. Knocked down, it stops
- [x] The player at the wheel drawn there as themselves (the drivers' own seated pose from `vehicles.json`, the car's
      pitch and roll in the hips), their car's stand-in driver not drawn: the seated rage shows, and the person who gets
      out is the one who was driving (Kobina, 25 Oct: "Keep the player drawn at the wheel as themselves"). The okada's
      rider is still its own
- [x] Events and nodes: a near miss (`rage.rs`: over 22 km/h, within 1.5 m of the side, not touching; once in 4 s a
      person), a bump (the player on foot pushing into someone; once in 1.2 s a person), `person.gesture`,
      `person.gesturing`, `person.isPlayer`, `person.near` (whoever is in front, a street person taken for it); the
      person a vehicle knocked down gets up with it (`personUp.by`); Q (pad X) is the player's rage
- [x] The graph (`road.rage`): nearly hit, the player shouts at the vehicle as they walk on; anyone else jumps back
      first when it came over 32 km/h or within 60 cm, then rages at it; knocked down by a vehicle, they get up and
      rage at it, then point; bumped, they argue; bumped again while they argue, they shove the player, who staggers,
      and rage on. Q on foot shoves whoever is right in front (they stagger and rage back), else rages at what the
      camera looks at; at the wheel, the horn and the driver's rage
- [x] The street's people take part: passed close by the player's vehicle or bumped by the player, one is taken (as
      the people knocked over are) and handed back 1.5 s after their last gesture; two people slots are kept for the
      knocked over
- [ ] The street's drivers: a street car's driver is drawn by street life in a fixed pose, so raging at the wheel needs
      a hook in `wasm/accra-sim` (a seated gesture for a car's driver) and its driver shader; the game's taken cars'
      drivers likewise

## P7. The physics, again (Kobina, 25 Oct: "the game physics however, barely works", nine points)

- [x] Road rage ends when the one raged at goes (`rage.rs` rage_follow): a gesture aimed at someone of the game's
      follows them (at the wheel, their vehicle) and fades out, with whatever was queued at them, once they are 5 m
      away ("they still act like they're attacking me when I leave their presence")
- [x] Driving: let go of W and the engine and gearbox hold it back, 1.2 to 1.4 m/s2 at 50 km/h (0.5 before: a car in
      neutral); the brakes at 0.95 g, full pedal in an eighth of a second (0.8 g in a quarter); a drift keeps a third of
      the brakes (it took six sevenths: braking with the wheel turned barely slowed it) and starts above 36 km/h
- [x] Euphoria, again (`ragdoll.rs`): a car's hit is a strike, not a push at the chest: the legs go with the bumper,
      the body above lags and folds over the bonnet (cars now have one: the body to the waist as a hull with a sloped
      nose and boot, the cabin a hull of the glass's slopes, `vehicle.rs`), the legs give, the arms brace towards the
      car; falling, knees bent and arms out; down, curled and stirring a while (longer the harder the hit); limp; then
      up by Mixamo's get-up from the back or the front, turned and placed to lie as the body lies, taken over from the
      lying pose. A touch under 9 km/h staggers them back (the `shoved` clip) where the game has it, else the balance
      behaviour stands it out
- [x] Kerbs (`character.rs` step_up): stopped by a step of up to 40 cm, the person is lifted onto it and held there
      until over the top (the controller's own step-up let 20 cm stop a walk for 2 s and 25 cm for good, and never
      climbed a kerb met at an angle)
- [x] Jump (Space on foot): 0.7 m, 0.75 s in the air, Mixamo's standing or running jump from where the feet leave the
      ground, falling, a hard landing past 6.5 m/s; crawling (Ctrl): on hands and knees at 0.5 m/s; up a slope steeper
      than 27 degrees, on hands and feet (Mixamo's running crawl pitched along the slope), slower the steeper (half pace
      at 22 degrees); walking follows the slope (up 35 degrees went at a tenth of the pace asked)
- [x] A car into an okada: the rider (part of the bike's model) comes off as a person of the game's, thrown with the
      bike's speed and struck by the car; the bike, nobody on it, goes over; drawn without its model's rider. The
      player's own okada is drawn without one once they are off it
- [x] Lamps and glass shatter instead of denting (`damage.rs`): a lamp or a window's piece pushed in past 1.2 or 2 cm
      breaks whole; a broken lens drawn as a dark hollow, unlit; broken glass left out; shards of each thrown, tumbling,
      lying a minute (`src/game/shards.ts`, `Quality.gameShards`). The windscreen, laminated, stays
- [x] Grass takes tracks wherever it is: a collision chunk with no road in it had no surface grid and counted as hard
- [x] The clips: Mixamo's get-ups, jumps, falling, landing, crawl and running crawl in a pack of the game's own
      (`tools/npc/moves_bake.mjs`, `moves.bin` 217 kB, every preset: gameplay)
- [ ] A windscreen that cracks (a crack texture where it was struck); the handling suffering with the dents
- [ ] A step to catch the balance (Euphoria's stagger as physics; a light knock is the `shoved` clip today)

## P8. The physics playground (Kobina, 26 Oct: "let's build playgrounds for testing the human to human rage and crash
impacts. with toggle values setters and slider to control every physics variable that matters"; "this play ground
shouldn't open in game/editor, it should be it's own page")

- [x] A page of its own, dev only: `/playground.html` (`src/playground`), on any dev server (the game's is :5199). No
      city: a test ground (`arena.ts`: grass, a road, kerbs of 10 to 30 cm, ramps of 15 to 55 degrees) drawn and handed
      to the game worker as its collision in place of the city's; the game itself on it (`GameMode`, its worker, its
      graphs), its people and vehicles drawn with street life's models and materials loaded without the street's
      simulation (`LifeOptions.kitOnly`); the page's own camera (drag, right-drag, wheel) or the game's following the
      player (the keys then drive them)
- [x] Every physics number that matters tunable live (`wasm/accra-phys tune.rs`): 79 in six groups (vehicles, on foot,
      world, knocked down, road rage, damage), each with its unit, range, step and what it does; switches for what can
      be off (the drift, the kerb step-up, hands on slopes, the stagger clip, the get-up clips, the rage watch, lamps
      and glass breaking, okada riders thrown); the defaults are what the game plays with
- [x] Scenes (`src/workers/playground.ts`, `playground.rs`), where the camera looks: people round the player, a gesture
      (one or all, at the player), a bump, a walk, a car passing close at a speed and gap, the player's rage; a car into
      someone (speed, front, side or back, off-centre, standing, walking at it or crossing), into an okada with its
      rider, into another car at an angle and speed, into a wall; someone shoved, dropped limp. A test's car is held to
      its speed and way by an autopilot until its first hard contact, then brakes or rolls
- [x] The clock: slow motion (to a twentieth), held, a step at a time; the page draws on a clock run at the same share
- [x] The panel (`Panel.tsx`, the car editor's style): Scenes, with the camera put on each scene and a read-out of each
      person's body (on their feet, struck, falling, down, limp, getting up) and of what happened; Tuning, every number
      as a slider or a switch, changed ones marked, back to the game's by group or all, copied out and pasted as JSON
- [x] One subject a page (Kobina, 27 Oct: "I want to test things in isolation; so maybe I chose what I want to test and
      tune then I see things related to that only not everything mixed up. add different pages"): `/playground.html`
      is now the hub (`hub.ts`), listing the game's pages and the engine's (`engine/physics/playground`); each subject
      (`subjects.ts`) is `/playground/<id>.html` with only its scenes, its read-out, its events and its numbers, on a
      test ground with only its parts (kerbs and ramps where they matter): Driving (at the wheel from the start; 0 to
      100 km/h, top speed, each stop's distance, time and g timed in the worker), On foot (at the kerbs; where on the
      course in words), Knocked down, Crashes and damage, Road rage (the player parked far off on the scene pages).
      Changed numbers kept in the browser per page. The follow camera now cuts on a respawn (`Camera::cut`). Check:
      `node tools/pgcheck.mjs [--base=...] [--only=drive,foot,...] [--shots=dir]`
- [ ] Presets of tuned values kept by name; a value tuned here written back as the game's default

## Budgets (perf-gate)

| What | Budget |
|---|---|
| Main thread, the whole game layer, a frame | 0.1 ms Low, 0.15 Medium, 0.2 High, 0.3 Ultra (per-system ceiling) |
| Game worker, one 120 Hz step, typical drive | <= 1 ms on the M3 Pro (12% of the step); worst case (crash with ragdolls) <= 3 ms |
| Collision worker, one chunk | <= 50 ms a job (a chunk split if over) |
| Allocation in the frame loop and the step | none |
| Download | `accra-phys` wasm loaded only when the game starts, after the city is flyable |

Gameplay is the same on every preset; what changes by preset is drawn detail and the caps on things that are only
seen (how many people can ragdoll at once, debris).

## Not in this plan (later)

Flying (M1), missions, weather on the road
surface, tunnels as collision (the terrain closes over them today), traffic police.
