# A street life that thinks

Kobina, 27 Oct 2026: "I want a more intelligent street life (like real humans)." He named: kerbs climbed with a jump,
a weird jump getting out of a vehicle, starting on the road and being knocked down, inconsistent honking, traffic
stopping for him and staying stopped, deadlocks, people not noticing a vehicle coming or someone knocked down, drivers
not noticing an accident ("they all just stop and never go again"), "and several other": the rest is for us to fill
in. Step 1 was built on 4 Nov 2026, as rules with a slot a trained network can take for any one decision (his
choice): `wasm/accra-sim/src/mind.rs`; what, why and the numbers are in `docs/worklog/street-mind-session.md`. On
one-lane roads an oncoming driver may stop and flash a queue stuck behind the player through (drawn: the head lamps).
The deadlock breaker is built but off (it measured worse).

## Street manners (7 Nov 2026)

Built on his reports that day (worklog `docs/worklog/street-manners-session.md`): walkers keep out of walls and houses
(`walkroom.bin`), go round what stands in their way as boxes (the game's cars, people down, fallen poles and lights,
parked cars, vehicles standing) or cross the road or turn back where there is no way round; street vehicles go round
what the game knocked down onto the verge or pavement, or turn round where the road is blocked across and others avoid
it; crossing walkers react to a vehicle that will not stop; street cars knock street people down. Behaviours he named,
and where they stand:

| Behaviour | Status |
|---|---|
| Dodging walked, not glided; each their own timing, distance, speed and way | built |
| Pinned by a wall: turn their back to it, facing the road | built (65%) |
| Seeing a car while crossing: step back facing it, walk or run back to the kerb they left, or sprint over | built: backing away is Mixamo's Walk Backwards |
| Startle freeze ("deer in the headlights"), likelier the nearer it looms | built: Mixamo's Reacting, looking toward the vehicle |
| Gap acceptance and pacing: quicken to be over ahead of it, or wait at the kerb | built |
| Body language at the kerb: step back, look at the phone while waiting; lean in and step to the edge when about to go | built |
| Look along the road at the kerb (the near lane's traffic first, the other way, the near way again), tracking a car | built: a pose under the clip (head yaw, pitch, lean, brace) |
| Bracing and shielding before an unavoidable hit: turned away, arms up before the face, chin down | built: Mixamo's Terrified (cower), the pose as fallback; the game's ragdoll takes over at the hit |
| Drop and discard: a head load let go when running from a car or bracing | built in the game (a loose body, their look); phones put away by the run's clip; bags not yet |

## His answers (27 Oct 2026)

| Question | Answer | What it decides |
|---|---|---|
| Flashing headlights | "go ahead" | a driver who yields flashes; flashing is the wave through at junctions, at a car pulling out, at someone crossing |
| After a crash, what first | "A few people gather around to help the victims (if there are fatalities), else if a car hit the bumper of another one they just ..." (the minor case was cut off: ask) | a serious incident draws a few helpers, not a crowd at once |
| Hit-and-run, and a crowd turning on the player | yes, both | some street drivers drive off after hitting someone; a crowd turns on the player who hits someone |
| Boldness getting past (kerb, oncoming lane) | 3 out of 10 | most drivers wait; passing over the middle only with a long clear gap; along the kerb rare (okadas and trotros more than cars) |
| Kerbs | never used Space: the automatic step "jumps like crazy" | the step-up itself is the fault, not where it gives up |

The crowd turning on the player is kept to surrounding, shouting, banging on the car, blocking it and chasing; nobody
is beaten in the game (my line; he can move it).

## Why it does what it does now

- A street vehicle holds behind anything of the game's in its path (`wasm/accra-sim/src/game.rs` `game_ahead`) with no
  patience. Only the one right behind may pass: on roads of two lanes or more and over 45 m from the road's end
  (`veh.rs` the lane change with `round`), or on one lane each way when nobody comes (`game_round`). The rest of the
  queue holds on it. A jam is taken away after 25 s only out of sight (`veh.rs` `jam > 25`), so what can be seen
  waits forever.
- A struck car is taken by the physics world and left where it stops, its driver at the wheel: to the street one more
  obstacle. Nothing in the sim knows a crash happened.
- A walker reacts to a vehicle only walking along the carriageway (`ped.rs` `vehicle_reach`); crossing, they rely on
  street vehicles braking for them, and the player's car does not. Someone knocked down is held out of the sim
  (`PF_GAME`) and nobody near is told.
- Horns: one in the whole city every 2.5 s at most (`last_honk`), then a 5 to 40 % chance and a 5 to 14 s cool-down a
  vehicle; for the player's car only on hard braking, never while standing behind it.
- `player.spawn` puts the player at the edge of the carriageway (`world.road`): the kerb-side lane vehicles keep to.
- The kerb step lifts the capsule the whole rise in one 8 ms step with no step in the body (`character.rs`, `step_up`
  and `perch`).
- Getting out goes from seated to standing beside the door in one step, with no clip (`wasm/accra-phys/src/lib.rs`
  `exit_vehicle`).

## The situations

On foot: walking through a crowd; running at people; shoving someone; standing in the road; crossing in front of
traffic; knocked down by a car (most stop, some drive off; a few help; traffic slows to look and goes round); taking a
street car (the driver protests, "thief", some chase); kerbs, steps, doors; starting the game on the pavement.

Driving: stopping in a lane (horn, then passing, 3/10 bold); cutting in (brake, horn, a gap; no freeze); blocking a
junction (wait, then creep round); the wrong way or on the pavement (pull aside; people scatter, children grabbed);
standing at a green (two taps from behind); the player's horn (people look and step back, the car ahead moves over);
crashing into a street car (hazards, out, looks at the damage, angry); hitting a person (the crowd turns on the
player); a car left in the road (a breakdown: passed, towed out of sight); an okada filtering.

Street drivers: junctions without lights (right of way, who came first, boldness; the one who yields flashes);
deadlocks broken; trotros and taxis stopping when hailed; breakdowns; slow trucks overtaken; rubbernecking; rush hour;
night. Later, with the vehicles: ambulance and police.

People: a vehicle coming (time to arrival; on a phone late; children dart); crossing as a group; someone falls (a few
help, others look, some film); an argument (people gather and calm it); hawkers at red lights; hailing; danger seen
(panic spreads by sight and sound, not to the whole street).

An incident's life: 0 to 2 s heard within about 60 m, seen by whoever faces it; 2 to 10 s those in it stop, the
nearest move in, traffic behind brakes; 10 to 60 s drivers out, a ring of people (a few for a serious one), traffic
round the closed lanes; 1 to 3 min people drift off; out of sight the scene is cleared.

## The design

1. **A small mind for everyone: notice, judge, choose, act.** One event board in the street-life worker (a fixed
   pool: about 64 incidents and 256 short stimuli, in the crowd's 4 m grid): crashes, people down, horns, shouts, near
   misses, a car on the pavement, a car standing in a lane, the player sprinting. Noticed by distance, in front or not,
   loudness and attention (phone, child, old), after a reaction time drawn per person (drivers 0.7 to 1.5 s, walkers
   0.5 to 1 s). Judged as danger (time to reach me), in my way (for how long), worth watching, mine to deal with.
   Chosen among a few options by personality (boldness, patience, kindness, curiosity: four numbers from the hash;
   boldness centred on 3/10) and stress (rises with events, fades). Acted through the movement there is (lanes,
   sidewalks, crowd) plus look-at, gestures, horn patterns, flashing, shouting, walking to a place, a ring, fleeing,
   getting in and out. About 16 bytes an agent.
2. **Nothing waits forever.** A clock on every hold; past patience: horn, then pass (another lane; over the middle
   with a long clear gap; along the kerb rarely), else turn round or re-route at the junction behind. Blocked lanes
   marked in the lane graph (a closure table: edge, from, to, lanes, until), so cars far back change lane early and
   routes avoid a closed road. Deadlock breaker: each held vehicle records whom it waits for (`by`); once a second the
   chain is followed a few hops, and on a loop the one with room is given the go (the other flashes). Junction claims:
   who is in the box and since when; a stalled claim stops counting.
3. **Incidents as records** (kind, place, closed lanes, who is in it, phase, start) running the life above; roles
   handed out by distance and personality, capped (helpers, watchers, one filming, those involved); a hit-and-run
   chance per driver; the crowd's turn on the player.
4. **The horn as a language**: tap (here / thanks / passing), two taps (go), long (angry), the trotro's call, the
   okada's beeps; each with a reason; a limit within earshot instead of the city-wide 2.5 s; horns heard.
5. **A situations table** (options and weights by personality, packed for the sim, a Situations window in the editor)
   so Kobina sets what Accra people do without code changes.
6. **Close to the player**: head and eyes on what they look at (one number in the record), gestures (the road-rage
   clips; new Mixamo bakes: wave through, point, hands on head, kneel to help, film, flinch, dive aside, shout from a
   window, get out of a car). The preset sets how many get this, not what anyone decides: gameplay identical on all.
7. **The player's body**: start on the walking line with the kerb lane clear; the kerb step eased over about 0.2 s
   with a foot lifted; out of a car by the door, clear of passing traffic, the passenger side if the driver's is
   blocked.

Cost: the mind in Rust in the street-life worker, nothing new on the main thread. A step today 0.73 to 0.83 ms each
50 ms (High). Estimate +0.1 to 0.3 ms a step on Ultra, to be measured before and after (simcheck, trafficcheck,
lifeprof). The close tier: one more number a record, no extra draw. A Quality field for the close tier (a guess: 16 /
32 / 64 / 96); everything else on every preset. Load perf-gate before building any of it.

## Order

1. Flow (patience, passing, closures, deadlock breaker, junction claims, flashing) and the player's body (start on the
   pavement, the kerb step, getting out).
2. Incidents and noticing.
3. The horn language and hearing.
4. Look-at and the new gestures.
5. The situations table and its window.
6. The rarer ones: hailing, hawkers, breakdowns, thieves, emergency vehicles.
