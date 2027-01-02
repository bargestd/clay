# Game graph nodes

Written by `npm run graphs -- --schema` from `src/game/graph/nodes.ts`: do not edit. How graphs work and an example: `docs/game/graphs.md`.

Pins: `exec` wires say when (white); the rest carry values: `bool`, `int`, `float`, `vec3` (`[x, y, z]`, three.js axes: x east, y up, z south), `string`, `vehicle` and `person` (handles; -1 is none), and enums (a fixed set of names). An `int` may go into a `float`. An exec output goes to one input (use `flow.sequence` to fan out); a value output may go to many.

## events

### `event.start`: When the game starts

Runs once, when the game starts (G, or ?game=1 once the city is in).

Outputs:
- `then` exec: what runs next

### `event.load`: When the world loads

Runs once on the page as the city loads, before and without the game (flying, the editor, the game): for the world's values (the AC units' fan speed, the wind). Only what needs no game may follow it: game values, maths, logic, variables, branches, sequences, print.

Outputs:
- `then` exec: what runs next

### `event.loaded`: When a saved game is loaded

Runs once a saved game is back: the player where they were, the vehicles, and the variables marked to be saved. "When the game starts" has run before it.

Outputs:
- `then` exec: what runs next

### `event.areaEntered`: When someone enters an area

Runs when the player, one of the game's people, a vehicle or an animal comes into an area drawn in the editor (toolbox: Area). Looked at ten times a second; an area only notices those it is set to notice.

Inputs:
- `area` string (a constant): the area's name

Outputs:
- `then` exec: what runs next
- `person` person: who (none for a vehicle)
- `vehicle` vehicle: the vehicle (none for a person)
- `player` bool: it is the player, or the vehicle they are in
- `animal` float: the animal's number (-1: it is none)

### `event.areaLeft`: When someone leaves an area

Runs when someone the area notices goes out of it.

Inputs:
- `area` string (a constant): the area's name

Outputs:
- `then` exec: what runs next
- `person` person: who (none for a vehicle)
- `vehicle` vehicle: the vehicle (none for a person)
- `player` bool: it is the player, or the vehicle they are in
- `animal` float: the animal's number (-1: it is none)

### `event.button`: When a panel's button is pressed

Runs when the player presses a button of an on-screen panel (made in the editor's Panels window).

Inputs:
- `panel` string (a constant): the panel
- `button` string (a constant): the button's name

Outputs:
- `then` exec: what runs next

### `event.panelSays`: When a panel says something

Runs when a rule of an on-screen panel does "Tell the game" with this message. What it said as text, and the row of a list it was said in: "What the panel said".

Inputs:
- `panel` string (a constant): the panel
- `message` string (a constant): the message's name

Outputs:
- `then` exec: what runs next
- `value` float: what it said, as a number

### `event.panelAsks`: When a panel asks something

Runs when a rule of an on-screen panel does "Ask the game" with this message. Answer it with "Answer the panel" within three seconds; without an answer it is no.

Inputs:
- `panel` string (a constant): the panel
- `message` string (a constant): the message's name

Outputs:
- `then` exec: what runs next
- `value` float: what goes with it, as a number
- `question` int: which question: for the answer

### `event.tick`: Every step

Runs every physics step (120 a second). Keep it short: prefer "Every few seconds" for anything that can wait.

Outputs:
- `then` exec: what runs next
- `dt` float: seconds since the last step (1/120)

### `event.every`: Every few seconds

Runs every `seconds` seconds of game time.

Inputs:
- `seconds` float (a constant), default `1`: how often

Outputs:
- `then` exec: what runs next

### `event.action`: When an action is pressed

Runs when the player presses (or lets go of) one of the game's actions: use (F), horn (E), lights (H), camera (C), reset (R), jump (Space), sprint (Shift), crouch (Ctrl), rage (Q); and the dev ones: drop (B), shove (X), spawnCar (1), spawnBike (2), spawnFoot (3), spawnQuad (4), spawnSki (5), spawnPaddle (6), spawnCanoe (7), spawnBoat (8).

Inputs:
- `action` one of `use`, `horn`, `lights`, `camera`, `reset`, `jump`, `sprint`, `crouch`, `rage`, `drop`, `shove`, `spawnCar`, `spawnBike`, `spawnFoot`, `spawnQuad`, `spawnSki`, `spawnPaddle`, `spawnCanoe`, `spawnBoat` (a constant), default `"use"`: which action
- `edge` one of `pressed`, `released` (a constant), default `"pressed"`: when it goes down, or comes up

Outputs:
- `then` exec: what runs next

### `event.vehicleHit`: When a vehicle hits something

Runs when a vehicle pushes against something harder than one and a half times its weight: the world (0), another vehicle (1), a person (2) or something loose (3).

Outputs:
- `then` exec: what runs next
- `vehicle` vehicle: the vehicle
- `force` float: how hard (N)
- `what` int: 0 the world, 1 a vehicle, 2 a person, 3 something loose
- `at` vec3: where the vehicle was
- `jolt` float: how sharply its speed along the ground changed (m/s): a crash is several, a landing next to none

### `event.propBroken`: When something is knocked loose

Runs when a vehicle knocks a piece of street furniture loose: a street light, a utility pole, a traffic light, a sign, a bollard, a palm, a kiosk.

Outputs:
- `then` exec: what runs next
- `what` int: its type (src/render/props.ts PROP: 0 to 2 street lights, 3 and 4 utility poles, 5 a traffic light, 6 to 10 signs, 14 to 16 kiosks and stalls, 18 a palm, 19 a bollard)
- `variant` int: its variant
- `at` vec3: where its base stood
- `speed` float: how fast the vehicle was going (m/s)
- `vehicle` vehicle: the vehicle

### `event.personDown`: When someone is knocked down

Runs when a person goes down (hit by a vehicle, shoved, thrown).

Outputs:
- `then` exec: what runs next
- `person` person: who
- `by` vehicle: the vehicle that hit them (none otherwise)

### `event.personUp`: When someone gets up

Runs when a person who was down starts to get up.

Outputs:
- `then` exec: what runs next
- `person` person: who
- `by` vehicle: the vehicle that knocked them down (none otherwise)

### `event.personKilled`: When someone is killed

Runs when a person is killed: struck hard by a vehicle (the faster, the likelier) or run over where they lie. They never get up.

Outputs:
- `then` exec: what runs next
- `person` person: who
- `by` vehicle: the vehicle that killed them (none otherwise)

### `event.nearMiss`: When someone is nearly hit

Runs when a vehicle doing more than 22 km/h passes within a metre and a half of someone on their feet without touching them: the player on foot, or anyone the game has (a person of the street's passed by the player's vehicle becomes the game's for it, and goes back to the street once they have stood a while after the last gesture). At most once in four seconds a person.

Outputs:
- `then` exec: what runs next
- `person` person: who
- `vehicle` vehicle: the vehicle (none: a car of the street's)
- `speed` float: how fast it went (m/s)
- `at` vec3: where the vehicle was
- `gap` float: how far from them it passed (m)

### `event.personBumped`: When someone is bumped

Runs when the player on foot pushes into someone (one of the game's, or one of the street's, who becomes the game's for it). At most once a second and a bit a person: a second bump soon after is the one that starts a fight.

Outputs:
- `then` exec: what runs next
- `person` person: who was bumped
- `by` person: who bumped them
- `speed` float: how fast they came (m/s)

### `event.vehicleEntered`: When the player gets in

Runs when the player takes the wheel of a vehicle.

Outputs:
- `then` exec: what runs next
- `vehicle` vehicle: the vehicle

### `event.vehicleLeft`: When the player gets out

Runs when the player leaves a vehicle (gets out or is thrown).

Outputs:
- `then` exec: what runs next
- `vehicle` vehicle: the vehicle

## flow

### `flow.branch`: Branch

Runs `true` or `false` by a condition.

Inputs:
- `in` exec: run this
- `condition` bool, default `false`: which way

Outputs:
- `true` exec: when the condition holds
- `false` exec: when it does not

### `flow.sequence`: Sequence

Runs `a`, then `b`, then `c`, then `d`.

Inputs:
- `in` exec: run this

Outputs:
- `a` exec: first
- `b` exec: second
- `c` exec: third
- `d` exec: fourth

### `flow.doOnce`: Do once

Lets the first run through and no other until `reset` runs.

Inputs:
- `in` exec: run this
- `reset` exec: let one through again

Outputs:
- `then` exec: what runs next

### `flow.gate`: Gate

Lets runs through while open. `open`, `close` and `toggle` set it.

Inputs:
- `in` exec: run this
- `open` exec: open it
- `close` exec: close it
- `toggle` exec: open it if closed, close it if open
- `startOpen` bool (a constant), default `true`: open at the start

Outputs:
- `then` exec: what runs next

### `flow.flipFlop`: Flip-flop

Runs `a`, then `b` the next time, then `a` again.

Inputs:
- `in` exec: run this

Outputs:
- `a` exec: the first, third, ... time
- `b` exec: the second, fourth, ... time

### `flow.delay`: Delay

Runs `then` after `seconds` of game time. A second run before then does not start another.

Inputs:
- `in` exec: run this
- `seconds` float, default `1`: how long

Outputs:
- `then` exec: what runs next

## maths

### `math.add`: Add

a + b

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.subtract`: Subtract

a - b

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.multiply`: Multiply

a × b

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.divide`: Divide

a ÷ b (0 when b is 0)

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.min`: Min

the smaller

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.max`: Max

the larger

Inputs:
- `a` float, default `0`: the first
- `b` float, default `0`: the second

Outputs:
- `out` float: the result

### `math.abs`: Absolute

|a|

Inputs:
- `a` float, default `0`: a number

Outputs:
- `out` float: |a|

### `math.clamp`: Clamp

value kept between min and max

Inputs:
- `value` float, default `0`: the value
- `min` float, default `0`: lowest
- `max` float, default `1`: highest

Outputs:
- `out` float: the clamped value

### `math.lerp`: Lerp

a + (b - a) × t

Inputs:
- `a` float, default `0`: at t = 0
- `b` float, default `1`: at t = 1
- `t` float, default `0.5`: how far

Outputs:
- `out` float: the blend

### `math.compare`: Compare

a compared with b

Inputs:
- `a` float, default `0`: left
- `op` one of `<`, `<=`, `>`, `>=`, `==`, `!=` (a constant), default `"<"`: how
- `b` float, default `0`: right

Outputs:
- `out` bool: whether it holds

### `math.random`: Random

a number from 0 up to 1, new each time

Outputs:
- `out` float: the number

## logic

### `logic.and`: And

both

Inputs:
- `a` bool, default `false`: one
- `b` bool, default `false`: the other

Outputs:
- `out` bool: a and b

### `logic.or`: Or

either

Inputs:
- `a` bool, default `false`: one
- `b` bool, default `false`: the other

Outputs:
- `out` bool: a or b

### `logic.not`: Not

the opposite

Inputs:
- `a` bool, default `false`: a condition

Outputs:
- `out` bool: not a

## vectors

### `vec3.make`: Make vector

a point or direction from its parts (three.js axes: x east, y up, z south)

Inputs:
- `x` float, default `0`: east
- `y` float, default `0`: up
- `z` float, default `0`: south

Outputs:
- `out` vec3: the vector

### `vec3.split`: Split vector

a vector's parts

Inputs:
- `v` vec3: the vector

Outputs:
- `x` float: east
- `y` float: up
- `z` float: south

### `vec3.add`: Add vectors

a + b

Inputs:
- `a` vec3: one
- `b` vec3: the other

Outputs:
- `out` vec3: the sum

### `vec3.scale`: Scale vector

v × s

Inputs:
- `v` vec3: the vector
- `s` float, default `1`: by how much

Outputs:
- `out` vec3: the scaled vector

### `vec3.distance`: Distance

how far apart two points are (m)

Inputs:
- `a` vec3: one
- `b` vec3: the other

Outputs:
- `out` float: metres

### `vec3.heading`: Heading of

the compass heading a direction points along the ground (radians clockwise from north)

Inputs:
- `v` vec3: a direction

Outputs:
- `out` float: the heading

### `vec3.along`: Along a heading

a step along the ground: so far ahead along a compass heading and so far to its right (m)

Inputs:
- `heading` float, default `0`: which way (radians clockwise from north)
- `ahead` float, default `1`: metres ahead
- `right` float, default `0`: metres to the right

Outputs:
- `out` vec3: the step

## variables

### `var.get`: Get variable

a variable of the graph (declared in its "vars")

Inputs:
- `name` string (a constant): the variable

Outputs:
- `value` float: its value (its declared type)

### `var.set`: Set variable

sets a variable of the graph

Inputs:
- `in` exec: run this
- `name` string (a constant): the variable
- `value` float: the new value (its declared type)

Outputs:
- `then` exec: what runs next

## player

### `player.vehicle`: Player's vehicle

the vehicle the player drives, none on foot

Outputs:
- `vehicle` vehicle: the vehicle

### `player.person`: Player

the player's person (none before one is spawned)

Outputs:
- `person` person: the player

### `player.onFoot`: Player on foot

whether the player is walking (not driving, not down)

Outputs:
- `out` bool: on foot

### `player.position`: Player position

where the player is (their vehicle's place when driving)

Outputs:
- `out` vec3: the place

### `player.spawn`: Spawn player

puts the player on foot at a place, facing a heading; any person they were before goes

Inputs:
- `in` exec: run this
- `at` vec3: where (on the ground)
- `heading` float, default `0`: which way (radians clockwise from north)

Outputs:
- `then` exec: what runs next
- `person` person: the player

### `player.enterVehicle`: Get in

the player gets in at the wheel of a vehicle (on foot and standing): walks to its driver's door, opens it, gets in and shuts it, then drives; or seated at once

Inputs:
- `in` exec: run this
- `vehicle` vehicle: which vehicle
- `now` bool, default `false`: seated at once, without the door (a test's or a dev key's)

Outputs:
- `then` exec: what runs next
- `ok` bool: whether getting in began

### `player.exitVehicle`: Get out

the player gets out beside the driver's door: brakes to a stop, opens it, steps out and shuts it; or out at once

Inputs:
- `in` exec: run this
- `now` bool, default `false`: out at once, without the door

Outputs:
- `then` exec: what runs next
- `ok` bool: whether getting out began

## vehicles

### `vehicle.nearest`: Nearest vehicle

the vehicle nearest the player within a distance of its edge (none if none)

Inputs:
- `radius` float, default `3`: how far (m)

Outputs:
- `vehicle` vehicle: the vehicle

### `vehicle.valid`: Is a vehicle

whether a vehicle handle points at one

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` bool: whether it is one

### `vehicle.speed`: Vehicle speed

how fast it goes forward (backwards below zero)

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `ms` float: metres a second
- `kmh` float: kilometres an hour

### `vehicle.position`: Vehicle position

its ground point

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` vec3: the place

### `vehicle.velocity`: Vehicle velocity

how it moves (m/s)

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` vec3: the velocity

### `vehicle.upset`: Vehicle upset

on its side or roof, or (a bike) gone over

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` bool: whether it is

### `vehicle.isPlayers`: Is the player's

whether it is the vehicle the player drives

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` bool: whether it is

### `vehicle.isBike`: Is a bike

whether it is a motorbike

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` bool: whether it is

### `vehicle.lights`: Lights on

whether its lamps are on

Inputs:
- `vehicle` vehicle: the vehicle

Outputs:
- `out` bool: on

### `vehicle.setLights`: Set lights

turns its lamps on or off

Inputs:
- `in` exec: run this
- `vehicle` vehicle: the vehicle
- `on` bool, default `true`: on

Outputs:
- `then` exec: what runs next

### `vehicle.spawn`: Spawn vehicle

a vehicle at a place, facing a heading: by model (a vehicles.json name) or by kind (sedan, hatch, suv, pickup, trotro, truck, bus, moto, bicycle: one of the bicycles at random) Cost: a body, its collider and its draws.

Inputs:
- `in` exec: run this
- `model` string, default `"sedan"`: a model name or a kind
- `at` vec3: where (on the ground)
- `heading` float, default `0`: which way (radians clockwise from north)

Outputs:
- `then` exec: what runs next
- `vehicle` vehicle: the new vehicle (none if every slot is taken)

### `vehicle.reset`: Reset vehicle

puts it upright where it is, a metre up, still

Inputs:
- `in` exec: run this
- `vehicle` vehicle: the vehicle

Outputs:
- `then` exec: what runs next

### `vehicle.remove`: Remove vehicle

takes it out of the world

Inputs:
- `in` exec: run this
- `vehicle` vehicle: the vehicle

Outputs:
- `then` exec: what runs next

### `vehicle.horn`: Sound horn

sounds its horn (heard where it is)

Inputs:
- `in` exec: run this
- `vehicle` vehicle: the vehicle

Outputs:
- `then` exec: what runs next

## people

### `person.valid`: Is a person

whether a person handle points at one

Inputs:
- `person` person: the person

Outputs:
- `out` bool: whether it is one

### `person.isDown`: Is down

whether they are on the ground (a ragdoll)

Inputs:
- `person` person: the person

Outputs:
- `out` bool: down

### `person.position`: Person position

where their feet are (under their hips when down)

Inputs:
- `person` person: the person

Outputs:
- `out` vec3: the place

### `person.knock`: Knock down

knocks a person over: a push at the chest (N s) and a velocity for the whole body (m/s); the player is thrown out of a vehicle first

Inputs:
- `in` exec: run this
- `person` person: who
- `push` vec3: the push
- `velocity` vec3: how the body is moving

Outputs:
- `then` exec: what runs next

### `person.gesture`: Gesture

a person plays a gesture over what they do, turning to face a place: from the waist up (rageArms, rageFist, rageYell, ragePoint, rageArgue: they can walk on; rageAny one of the first four) or with the whole body (shove, a two-handed push; shoved, staggering from one; startle, a jump back of two metres). At the wheel the player plays any of them from the waist up (seatRage: a driver's own). Nothing for someone who is down.

Inputs:
- `in` exec: run this
- `person` person: who
- `gesture` one of `rageAny`, `rageArms`, `rageFist`, `rageYell`, `ragePoint`, `rageArgue`, `shove`, `shoved`, `startle`, `seatRage` (a constant), default `"rageAny"`: which
- `at` vec3, default `[0,0,0]`: what to face (left at [0, 0, 0]: nothing)
- `seconds` float, default `0`: how long (0: once through; longer goes round)
- `after` bool, default `false`: after the one they play now, instead of in its place

Outputs:
- `then` exec: what runs next
- `ok` bool: whether they play it

### `person.gesturing`: Is gesturing

whether they play a gesture now

Inputs:
- `person` person: the person

Outputs:
- `out` bool: whether they do

### `person.isPlayer`: Is the player

whether it is the player's person

Inputs:
- `person` person: the person

Outputs:
- `out` bool: whether it is

### `person.near`: Person in front

the person on their feet nearest someone within a distance in front of them: one of the game's, or one of the street's, who becomes the game's for it (and goes back to the street once they have stood a while) Cost: a look at the people near (at most 8 of the game's, 24 of the street's).

Inputs:
- `in` exec: run this
- `person` person: whose front
- `radius` float, default `1.5`: how far (m)

Outputs:
- `then` exec: what runs next
- `found` person: who (none if nobody)

## physics

### `physics.set`: Set physics value

sets one of the physics' numbers (wasm/accra-phys tune.rs, the playground pages' sliders) by its key: the brakes' stop time, the grip, how much of a crash's spin a car keeps, a walking pace ... Kept to its range; read by the physics from its next step (the vehicles' mass: by what is spawned after). A switch is 0 or 1.

Inputs:
- `in` exec: run this
- `key` one of `veh.power`, `veh.throttleOn`, `veh.throttleOff`, `veh.brakeG`, `veh.brakeOn`, `veh.brakeOff`, `veh.coast`, `veh.coastRevs`, `veh.roll`, `veh.drag`, `veh.grip`, `veh.steerRate`, `veh.steerLock`, `veh.suspHz`, `veh.suspDamp`, `veh.antiRoll`, `veh.mass`, `veh.driftOn`, `veh.driftKey`, `veh.driftSpeed`, `veh.driftBrake`, `veh.driftGrip`, `veh.stopTime`, `veh.brakeBite`, `veh.brakeCurve`, `veh.brakeGrip`, `veh.traction`, `veh.abs`, `veh.shiftDip`, `veh.skidSlip`, `veh.hitSpin`, `veh.hitTip`, `veh.hitLift`, `veh.boardClips`, `veh.boardRate`, `veh.jackHow`, `bike.power`, `bike.push`, `veh.riderThrow`, `foot.walk`, `foot.jog`, `foot.sprint`, `foot.stepOn`, `foot.step`, `foot.ik`, `foot.stepRise`, `foot.climbMax`, `foot.slopeSlow`, `foot.scrambleOn`, `foot.scramble`, `foot.scrambleV`, `foot.crawlV`, `swim.calm`, `swim.slow`, `swim.fast`, `swim.under`, `swim.breath`, `swim.calmFor`, `swim.fastFor`, `wade.pace`, `car.sinks`, `wade.knock`, `foot.jumpV`, `foot.climbWall`, `foot.fallPose`, `foot.hardLand`, `world.gravity`, `rag.hitMin`, `rag.shove`, `rag.staggerOn`, `rag.strikeLegs`, `rag.strikeBody`, `rag.strikeLift`, `rag.struckT`, `rag.struckLegs`, `rag.struckArms`, `rag.fallLegs`, `rag.fallTrunk`, `rag.fallArms`, `rag.groundMin`, `rag.groundPer`, `rag.groundMax`, `rag.limp`, `rag.getUpWait`, `rag.riseClips`, `rag.riseRate`, `rag.muscle`, `rag.assist`, `rag.assistFade`, `rag.standOut`, `rag.friction`, `rag.damping`, `rag.mass`, `kill.at`, `kill.spread`, `kill.runOver`, `kill.bloodAt`, `rage.on`, `rage.fast`, `rage.close`, `rage.cool`, `rage.bumpV`, `rage.bumpR`, `rage.bumpCool`, `rage.leave`, `rage.turn`, `rage.fade`, `dmg.dentDv`, `dmg.depth`, `dmg.radius`, `dmg.maxPush`, `dmg.breakOn`, `dmg.lampBreak`, `dmg.glassBreak`, `dmg.takeDv`, `hl.on`, `hl.from`, `hl.dead`, `hl.body`, `hl.wheelFrom`, `hl.wheelOff`, `hl.kerb`, `hl.fall`, `hl.rim`, `hl.tank`, `hl.lid`, `hl.fly`, `hl.fuelFor`, `hl.thirst`, `hl.fuseMin`, `hl.fuseMax`, `hl.cook`, `hl.blastR`, `hl.blastPush`, `hl.kill`, `hl.chainR`, `hl.chainMax`, `hl.burnFor`, `hl.heat`, `hl.soft`, `hl.road`, `hl.wash`, `hl.ageKm`, `hl.alarmShare`, `hl.alarmFor`, `hl.alarmR`, `hl.thief`, `stam.on`, `stam.runFor`, `stam.jogFor`, `stam.runNeeds`, `stam.back`, `stam.slope`, `stam.walkBack`, `stam.standBack`, `stam.tire`, `stam.tiredMax`, `stam.restFor`, `stam.pant`, `stam.rate`, `sweat.on`, `sweat.for`, `sweat.dry`, `sweat.wetFrom`, `sweat.soak`, `sweat.clothDry` (a constant), default `"veh.stopTime"`: which number
- `value` float, default `0`: its new value

Outputs:
- `then` exec: what runs next

### `physics.get`: Physics value

one of the physics' numbers now, by its key (as physics.set takes it)

Inputs:
- `key` one of `veh.power`, `veh.throttleOn`, `veh.throttleOff`, `veh.brakeG`, `veh.brakeOn`, `veh.brakeOff`, `veh.coast`, `veh.coastRevs`, `veh.roll`, `veh.drag`, `veh.grip`, `veh.steerRate`, `veh.steerLock`, `veh.suspHz`, `veh.suspDamp`, `veh.antiRoll`, `veh.mass`, `veh.driftOn`, `veh.driftKey`, `veh.driftSpeed`, `veh.driftBrake`, `veh.driftGrip`, `veh.stopTime`, `veh.brakeBite`, `veh.brakeCurve`, `veh.brakeGrip`, `veh.traction`, `veh.abs`, `veh.shiftDip`, `veh.skidSlip`, `veh.hitSpin`, `veh.hitTip`, `veh.hitLift`, `veh.boardClips`, `veh.boardRate`, `veh.jackHow`, `bike.power`, `bike.push`, `veh.riderThrow`, `foot.walk`, `foot.jog`, `foot.sprint`, `foot.stepOn`, `foot.step`, `foot.ik`, `foot.stepRise`, `foot.climbMax`, `foot.slopeSlow`, `foot.scrambleOn`, `foot.scramble`, `foot.scrambleV`, `foot.crawlV`, `swim.calm`, `swim.slow`, `swim.fast`, `swim.under`, `swim.breath`, `swim.calmFor`, `swim.fastFor`, `wade.pace`, `car.sinks`, `wade.knock`, `foot.jumpV`, `foot.climbWall`, `foot.fallPose`, `foot.hardLand`, `world.gravity`, `rag.hitMin`, `rag.shove`, `rag.staggerOn`, `rag.strikeLegs`, `rag.strikeBody`, `rag.strikeLift`, `rag.struckT`, `rag.struckLegs`, `rag.struckArms`, `rag.fallLegs`, `rag.fallTrunk`, `rag.fallArms`, `rag.groundMin`, `rag.groundPer`, `rag.groundMax`, `rag.limp`, `rag.getUpWait`, `rag.riseClips`, `rag.riseRate`, `rag.muscle`, `rag.assist`, `rag.assistFade`, `rag.standOut`, `rag.friction`, `rag.damping`, `rag.mass`, `kill.at`, `kill.spread`, `kill.runOver`, `kill.bloodAt`, `rage.on`, `rage.fast`, `rage.close`, `rage.cool`, `rage.bumpV`, `rage.bumpR`, `rage.bumpCool`, `rage.leave`, `rage.turn`, `rage.fade`, `dmg.dentDv`, `dmg.depth`, `dmg.radius`, `dmg.maxPush`, `dmg.breakOn`, `dmg.lampBreak`, `dmg.glassBreak`, `dmg.takeDv`, `hl.on`, `hl.from`, `hl.dead`, `hl.body`, `hl.wheelFrom`, `hl.wheelOff`, `hl.kerb`, `hl.fall`, `hl.rim`, `hl.tank`, `hl.lid`, `hl.fly`, `hl.fuelFor`, `hl.thirst`, `hl.fuseMin`, `hl.fuseMax`, `hl.cook`, `hl.blastR`, `hl.blastPush`, `hl.kill`, `hl.chainR`, `hl.chainMax`, `hl.burnFor`, `hl.heat`, `hl.soft`, `hl.road`, `hl.wash`, `hl.ageKm`, `hl.alarmShare`, `hl.alarmFor`, `hl.alarmR`, `hl.thief`, `stam.on`, `stam.runFor`, `stam.jogFor`, `stam.runNeeds`, `stam.back`, `stam.slope`, `stam.walkBack`, `stam.standBack`, `stam.tire`, `stam.tiredMax`, `stam.restFor`, `stam.pant`, `stam.rate`, `sweat.on`, `sweat.for`, `sweat.dry`, `sweat.wetFrom`, `sweat.soak`, `sweat.clothDry` (a constant), default `"veh.stopTime"`: which number

Outputs:
- `out` float: its value

## values

### `param.set`: Set game value

sets one of the game's live values by its key (src/game/graph/params.ts): the AC units' fan speed, the wind ... Kept to its range; the page writes it into its system (a uniform or a field: nothing is rebuilt). Sent only when it changes, so it may run every step.

Inputs:
- `in` exec: run this
- `key` one of `acUnits.fanSpeed`, `wind.speed`, `wind.from`, `wind.gust`, `flies.volume`, `music.volume`, `world.hour`, `world.rain` (a constant), default `"acUnits.fanSpeed"`: which value
- `value` float, default `0`: its new value

Outputs:
- `then` exec: what runs next

### `param.get`: Game value

one of the game's live values now, by its key (as "Set game value" takes it)

Inputs:
- `key` one of `acUnits.fanSpeed`, `wind.speed`, `wind.from`, `wind.gust`, `flies.volume`, `music.volume`, `world.hour`, `world.rain` (a constant), default `"acUnits.fanSpeed"`: which value

Outputs:
- `out` float: its value

## camera

### `camera.trace`: Where the camera looks

casts from the camera along its view onto the city: the point it meets Cost: one ray through the world.

Inputs:
- `in` exec: run this

Outputs:
- `then` exec: what runs next
- `hit` bool: whether it met anything
- `point` vec3: the point
- `normal` vec3: the surface's way out

### `camera.forward`: Camera forward

the way the camera looks

Outputs:
- `out` vec3: unit direction

### `camera.position`: Camera position

where the camera is

Outputs:
- `out` vec3: the place

## world

### `world.road`: Nearest road

the nearest road to a place, within 150 m, as a place to put something: for a vehicle the kerb-side lane of the way it faces (traffic keeps right), for a person the road's edge; and the way along the road nearest the heading given (a one-way road's own way). With no road near: the place and heading given Cost: a look along the road lines of the chunks held (a few thousand segments) and four rays down.

Inputs:
- `in` exec: run this
- `at` vec3: near where
- `heading` float, default `0`: the way wanted (radians clockwise from north)
- `for` one of `vehicle`, `person` (a constant), default `"vehicle"`: what it is a place for

Outputs:
- `then` exec: what runs next
- `found` bool: whether a road was near
- `point` vec3: the place on the road
- `heading` float: the way along it

### `world.isNight`: Is night

whether it is night

Outputs:
- `out` bool: night

### `time.now`: Game time

seconds since the game started

Outputs:
- `out` float: seconds

## tables

### `table.get`: Table cell

a cell of a table of values (made in the editor's Tables window). Its type is the column's. A row that is not there gives 0, no or nothing: ask "Table has row" first where that matters

Inputs:
- `table` string (a constant): the table
- `row` string, default `""`: the row's name
- `column` string (a constant): the column

Outputs:
- `value` float: the cell

### `table.has`: Table has row

whether a table has a row of that name

Inputs:
- `table` string (a constant): the table
- `row` string, default `""`: the row's name

Outputs:
- `out` bool: it has

### `table.rows`: Table rows

how many rows a table has

Inputs:
- `table` string (a constant): the table

Outputs:
- `out` int: rows

### `table.row`: Table row name

the name of a table's row by its place (0 the first)

Inputs:
- `table` string (a constant): the table
- `index` float, default `0`: which, from 0

Outputs:
- `out` string: its name (nothing past the end)

## words

### `text.number`: Number as text

a number written out

Inputs:
- `value` float, default `0`: the number
- `places` int, default `0`: places after the point

Outputs:
- `out` string: the text

### `text.join`: Join text

one text after another

Inputs:
- `a` string, default `""`: the first
- `b` string, default `""`: the second

Outputs:
- `out` string: both

## saved games

### `game.save`: Save the game

keeps the game as it is now in a slot on this computer: the player, the vehicles, the hour, and every variable marked to be saved

Inputs:
- `in` exec: run this
- `slot` string, default `"auto"`: the slot (one kept before under the name is replaced)

Outputs:
- `then` exec: what runs next

### `game.load`: Load a saved game

puts back the game kept in a slot; "When a saved game is loaded" runs once it is in. A slot with nothing in it does nothing but say so

Inputs:
- `in` exec: run this
- `slot` string, default `"auto"`: the slot

Outputs:
- `then` exec: what runs next

## hud

### `panel.show`: Show panel

shows an on-screen panel made in the editor's Panels window

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel

Outputs:
- `then` exec: what runs next

### `panel.hide`: Hide panel

takes an on-screen panel away

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel

Outputs:
- `then` exec: what runs next

### `panel.text`: Set panel text

a text a panel shows by name: its parts write it as {name}

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `name` string (a constant): the name in {}
- `value` string, default `""`: the text

Outputs:
- `then` exec: what runs next

### `panel.number`: Set panel number

a number a panel shows by name: in its texts as {name}, or how full a bar is (0 .. 1)

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `name` string (a constant): the name
- `value` float, default `0`: the number

Outputs:
- `then` exec: what runs next

### `panel.said`: What the panel said

what a panel said or asked last, as text, or the name of the row of its list it was pressed in. Read it at once: the next thing said replaces it

Inputs:
- `what` one of `text`, `row` (a constant), default `"row"`: which

Outputs:
- `out` string: the text

### `panel.answer`: Answer the panel

yes or no to what a panel asked, and words it can show

Inputs:
- `in` exec: run this
- `question` int, default `0`: which question
- `yes` bool, default `true`: yes
- `words` string, default `""`: what to say of it

Outputs:
- `then` exec: what runs next

### `panel.list`: Fill panel list from a table

the rows of a table as a list a panel shows by name (game.<name>): all of them, or those with something in a column

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `list` string (a constant): the list's name
- `table` string (a constant): the table
- `column` string (a constant), default `""`: only where this column (none: all rows)
- `is` string, default `""`: is this

Outputs:
- `then` exec: what runs next

### `panel.rowText`: Set panel row text

a text in a row of a panel's list; a row that is not there yet is added

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `list` string (a constant): the list's name
- `row` string, default `""`: the row's name
- `column` string (a constant): the column: item.<column> in the panel
- `value` string, default `""`: the text

Outputs:
- `then` exec: what runs next

### `panel.rowNumber`: Set panel row number

a number in a row of a panel's list; a row that is not there yet is added

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `list` string (a constant): the list's name
- `row` string, default `""`: the row's name
- `column` string (a constant): the column: item.<column> in the panel
- `value` float, default `0`: the number

Outputs:
- `then` exec: what runs next

### `panel.rowOff`: Take out panel rows

a row out of a panel's list; with none named, all of them

Inputs:
- `in` exec: run this
- `panel` string (a constant): the panel
- `list` string (a constant): the list's name
- `row` string, default `""`: the row's name

Outputs:
- `then` exec: what runs next

### `hud.message`: Show message

a line of text on the screen for a while

Inputs:
- `in` exec: run this
- `text` string, default `""`: what to say
- `seconds` float, default `3`: how long

Outputs:
- `then` exec: what runs next

### `camera.shake`: Shake the camera

the picture shakes, and the gamepad with it, for a second or so: 0.3 a knock, 1 a blast

Inputs:
- `in` exec: run this
- `strength` float, default `0.6`: 0 .. 1

Outputs:
- `then` exec: what runs next

## sound

### `sound.play`: Play sound

a sound at a place

Inputs:
- `in` exec: run this
- `sound` one of `horn`, `crash`, `thud`, `door` (a constant), default `"thud"`: which
- `at` vec3: where
- `volume` float, default `1`: 0 .. 1

Outputs:
- `then` exec: what runs next

## debug

### `debug.print`: Print

writes a label and a value to the console (left out of the game that ships)

Inputs:
- `in` exec: run this
- `label` string, default `""`: what it is
- `value` float, default `0`: the value

Outputs:
- `then` exec: what runs next

