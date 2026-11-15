# Street manners: obstacles, walls, crossing, the white bags (7 Nov 2026)

Kobina, 7 Nov 2026: white "bag like things" falling off people and riders knocked down, and one out of a car he took;
walkers that cannot tell an obstacle, walk through buildings, through parked cars, bikes and fallen poles; street
vehicles that drive over fallen poles and give up on blocked roads unreliably. Later the same session: dodging done by
gliding, walkers squeezed into walls, everyone reacting at the same moment, "turn their back against the wall",
crossing walkers who see a car coming, street cars passing through people, and a list of behaviours (startle freeze,
bracing, drop and discard, gap acceptance and pacing, body language at the kerb, looking left and right).

Uncommitted. Nothing here depends on the quality preset (gameplay).

## The white bags

A head load (a sack: `lp_m_tee`, the drivers' man, carries one in its model) dropped by someone who never carried one,
drawn ten to forty times its size.

- `wasm/accra-phys/src/traffic.rs` `drop_loads` tested the load bit of `look[0]`. For the game's own people (a jacked
  driver, a thrown rider) `look[0]` is their vehicle's paint, a packed 24-bit colour: white and silver paints have the
  bit (0x8000) set. Own people and drivers are now skipped.
- `src/game/draw.ts` `drawLoads` took the dropped load's look from the person's record, which for own people holds
  paint and model: the model number became the load's height scale (`lD.z` in the people's shader). Only records of
  people taken off the street are read now, and the height is clamped to 0.5..1.3.

## Walkers through walls and houses

The plots stage stands a compound wall 0.5 m past the road's surface and a house may stand at its edge; a road without
a sidewalk had its walkers 0.45 to 0.95 m past the carriageway's edge (`ped.rs walk_off`), stepping out to 1.4 m past
it for a vehicle. New pipeline step `pipeline/accra_pipeline/walkroom.py` (run at the end of `traffic`, or alone:
`uv run python -m accra_pipeline.walkroom`, 57 s) writes `public/data/v1/walkroom.bin`: per edge side, the least room
from the carriageway's edge to the nearest roof, wall or gate along its middle (corners left out), 0.05 m steps. 165,521
edges; 50,190 left and 52,515 right sides have under 0.5 m. 0.33 MB, 0.219 MB gzip; tied to traffic.bin by its edge
count and a checksum (`set_room` refuses another graph's).

The sim (`graph.rs room`) keeps walkers' lines, steps aside, crowd pushes and the waiting spot inside it (`BODY_ROOM`
0.32 m); where it is too narrow they walk on the carriageway's edge. Vehicles going onto the verge (round something, or
for one coming the other way on a narrow road) keep inside it too, and none over an open drain.

## What stands in the way

- Physics (`traffic.rs traffic_obstacles`): obstacles now include the street furniture knocked loose (`props.rs
  furniture`: poles, lights, signals, signs, palms, kiosks, the utility poles that come down), kind 3 `OK_THING`, their
  footprint from the shape's box as it lies. `OB_CAP` 16 -> 48, `OB_REC` 12 -> 16: four more floats, the room beyond
  each face measured against houses, walls, poles and trees by a thin box swept out (`room_round`: 4 casts, at most 2
  obstacles a call, cached while it lies within 0.25 m). `src/game/link.ts` mirrors it.
- Walkers (`crowd.rs`): anything ahead within 3.6 m is a box: the game's obstacles (not the player on foot), the
  parked cars (a grid of 8 m buckets built each step), and the street's vehicles standing still. They move over to the
  clear place nearest where they are (no side swapping), up to 1.8 m into the road past their sidewalk; with none, they
  stand (`stuck`) and after 8 steps cross the road (most, where people cross) or turn back. Wanderers go back to the
  point they came from. Someone waiting under something that came down leaves. Inside a vehicle's body they step out by
  its nearest side, into the road or along it, never into the wall behind.
- Walkers no longer wait for a vehicle standing still (`vehicle_reach`): with walls leaving no room to step aside, they
  and the car waiting for them stood for good. A car following someone walking in its lane follows at their pace
  (`crowd_in_path` returns their speed along its way): stopped as if they stood, it could not move over to pass.

## Vehicles round it, or turning back

- `game.rs game_round` (any road, not only one lane each way) returns `Round::{Clear, Pass(d, gap), Blocked(gap)}`:
  the least move across that clears everything in its way by 0.5 m; right from the kerb lane onto the shoulder at once
  and, once its mind has chosen to go round (`think_held`), past the edge onto the verge or pavement as far as
  walkroom.bin and the obstacle's measured room allow (3.6 m at most); left over the middle from the lane next to it
  when nobody comes (on roads of two lanes each way only once chosen: a lane change comes first). Obstacles are read
  square to the road where they lie. A pass is taken only where `game_ahead_at` along the path moved across by it clears
  them (on bends and through junctions the square reckoning took cars into a pole's end).
- Cars stand 5 m back from what stands still, steer up to 0.7 m/m at a crawl, creep while turning out near it and
  stop going forward while their path still touches it; the kerb raises them onto a pavement (`place`).
- Turning round (`veh.rs turn_round`, chosen in `mind.rs think_held` when the head of the queue is `blocked_across`,
  geometry only, every other lane its way blocked too, after 1.5x its patience at the front and 2x behind, with nobody
  coming within 20 m): onto the road the other way in its kerb's lane, drawn along a short cubic (swings round in
  about the road's width), the road marked closed 150 s for those choosing their way (`choose_next` weighs it 0.002).
  Bug found by the check: the rest of the step put the car back at its old place along the road, so it drove 30 m
  through the pole to reach the end of its turn; the step now ends after turning.

## Crossing, dodging, variety

- Crossing (`ped.rs cross_danger`, `react_crossing`): a vehicle that will be over the rest of their way within 3.2 s
  and cannot stop short braking at 4 m/s2 (the game's vehicles are not taken to stop at all). After their own moment
  (0.12-0.6 s, old longer, children shorter; some freeze where they stand, more the nearer it looms) they step back a
  moment facing it (the walk played backwards), then walk or run back to the kerb they left, or a bold few sprint
  over. A car coming that is no danger makes them quicken (`PF_HURRY`, 1.25-1.55x each).
- At the kerb: some step back while it is not clear, some look at their phone after 8 s (`C_PHONE`).
- Gap acceptance before stepping off counts the game's vehicles too (`gap_ok`).
- Stepping aside: each their own reaction (0.15-0.9 s), extra distance (0-0.45 m), speed (0.8-1.7 m/s, old slower)
  and way (walk on slower, stop and step over, hurry over). Any movement while standing is walked, facing it (no
  glide). Waiting by a wall, 65% turn their back to it and face the road.
- Street cars knock street people down (`traffic.rs street_hits`): both are kinematic in the physics and never met; a
  street car above 2.5 m/s with someone in its front half takes them as the player's car does (`by` -1).

## Measured (native, `wasm/accra-sim/examples/streetcheck.rs`, A/B on one build with `Sim::street_off`)

`gunzip -c public/data/v1/traffic.bin > t.raw; gunzip -c public/data/v1/walkroom.bin > w.raw`
`cargo run --release --example streetcheck -- t.raw w.raw` (`OFF=7` for the new walker manners off; `SEED`, `TRACE`).

| (1417, -6843), 120 s, seed 12345 | off | on |
|---|---|---|
| walker body past the room (in a wall or house) | 8.0% | 0.9-1.1% (5 seeds) |
| more than 0.3 m into it | 5.8% | 0.7-0.9% |
| inside a parked car (samples) | 14 | 0-1 |
| inside a vehicle standing still (samples) | 15 | 3-47 |

Pole lying across a road of a lane each way and both verges, 5 seeds: 11 cars came up, 0 met it, all turned round. Along
the kerb lane (placed straight along the first car's heading, so across the lane on bends): 10 came up, 6 went round,
1 turned round, 3 grazed it on bends.

Step (street worker), 120 s, alternated 3x: off 0.528 / 0.508 / 0.509 ms, on 0.529 / 0.528 / 0.533 ms: +0.02 ms a
50 ms step. gamecheck: its car on a lane each way now goes round a stopped car over the middle when clear (HEAD stood);
sixteen obstacles' step 0.574 ms (HEAD 0.533, other vehicles and people that run). Unit tests pass.

Not measured: the game worker's cost of the obstacle report, the room probes and street hits in the page; anything in
the browser (not run: the machine is shared). wasm: sim 368 -> 401 KB, phys +10 KB.

## His list, the rest (built later the same night, his "Yes, build them")

- A pose laid under each person's clip, in the rest pose, by the people's shader (`src/npc/materials.ts` POSE_GLSL):
  the head's yaw and pitch about the head joint (the neck half), a lean forward about the spine joint (everything above
  the hips), and a brace (elbows bent up, arms raised forward and in about the shoulders, hands before the face), each
  bone's turn blended by the vertex's weights before the skinning, normals too. No repack, no new clip: the rig's joints
  (the Sketchfab people's heads already grow about the rig's head joint). The street sends it as a 13-bit code above the
  build in the record's last float (`out.rs`: build to 0.01, as the shader reads it, plus 2 x code; yaw 7 bits of
  0.0203 rad, pitch 2, lean 3 of 0.035 rad, brace 1). `draw.ts plainBuild` strips it where a street look is copied.
- `ped.rs pose_step`: at the kerb the look round (near lane's traffic first: Ghana drives on the right), again every
  4-9 s, following a vehicle that comes (most), each their own pace (the old slower, half the children careless); crossing,
  the traffic of the half they are in, or the danger once seen; on the carriageway a look back at a vehicle coming up
  behind; the head eased at 2.4 rad/s. At the kerb, when a gap is nearly there (gap_ok at 0.55 of their need), 60% lean
  in 3-4 steps and step 0.12 m to the edge.
- Bracing (`begin_brace`, BRACE_T 0.55 s, held BRACE_HOLD 0.8 s): crossing with the danger on them, or a vehicle of the
  game's whose box will be over them (`game_hit_soon`, within 40 m of the player); standing, turned away, chin down.
- Drop (`drop_load`, game only): running from a car or bracing, a head load is let go (look bit and trait cleared, the
  near list's last float 1 for half a second); the physics drops it from their head (`traffic.rs street_drops`, a loose
  KIND_LOAD body, slot -1), drawn in the look of whoever of the street is nearest where it fell (`draw.ts lookNear`).
- Checked in the browser (`:5183`, street life, a person standing still, the code forced on every record by a page hook):
  head turned 1 rad to her left at the neck, the brace (front and side), the lean (side), back to normal with it off; no
  shader errors. Capped on/off, everyone braced against nobody: p50 16.67 ms both (60 Hz cap), p99 noise both ways.
- streetcheck: 32-44 of 600 people with the head turned at a sample, 50-90% of those waiting at a kerb looking along the
  road. Step, 3 alternated runs: off 0.510 / 0.507 / 0.506, on 0.545 / 0.545 / 0.549 ms (+0.038 ms a 50 ms step, of
  which the pose about 0.016). sim wasm 411 KB.

## Mixamo's clips (7 Nov 2026, his downloads)

He downloaded on his Mixamo (his Chrome, his login; character CH01_NONPBR left as it was: the bake scales by each file's
own hips): Walk Backwards ("Slowly Backing Away In Fear"), Terrified, Reacting ("Being Surprised And Looking Right") and
Reacting mirrored, as FBX without skin at 30 fps, in `tools/npc/mixamo/fbx/` (walkBack, terrified, reacting, reactingL;
kept out of git). Mixamo's trim does not reach the file.

- `mixamo_bake.mjs`: `walkBack` a loop with `back: true` (the body faces away from its travel), 116 frames, 0.41 m/s;
  `react`/`reactL` once, frames 20-75; `cower` once, frames 0-54. The 23 clips before bake byte-identical.
- The clips' texture passed 2048 rows (2042 + 283 = 2325): frames past 2048 go in a second band of columns
  (`assets.ts` ANIM_BAND, `materials.ts skinGlsl` bandW; 180 x 2048, 2 bands). Checked in the page: 3960 texels of frames
  either side of 2048 match people.bin.
- People repacked with `--people --out=` a staging folder, compared with the live pack (geometry, near and close levels,
  faces identical; people.bin +204 KB of frames, its old frames identical), then installed. The live pack before is in
  `models/people-stage/live-backup-7nov/` (people.bin/json, src mixamo.bin/json).
- The sim (`ped.rs` C_WALK_BACK 35, C_REACT 36, C_REACT_L 37, C_COWER 38): backing away facing the vehicle at 0.6 m/s for
  0.55-1.4 s each; the startle freeze plays the react clip once toward the side the vehicle is, 0.7-1.2 s; the brace plays
  the cower once (the pose's arms only without the clip). A pack without them falls back as before.
- Looked at in the browser (`:5183`, frames pinned on a stall-keeper and walkers): cower, startle and backing away draw as
  whole bodies in their poses. Download: people.bin 2.38 -> 2.59 MB.

Committed a8ec791 (his "commit", 7 Nov), own hunks only: the plates and stencils in materials.ts and
pack_models.py and the drain line in ped.rs stay in the tree; the wasm in the commit built from its own sources.

## Open

Bags are not dropped (an optional part not on the head: its own draw), nor phones as objects (the run's clip puts them
away). The game's own characters (taken, own people) have no pose layer. Brace and drop counted only through code paths
natively (the speeding-car scenario found too few people in its path). The GPU cost of the pose is not resolved on this
machine (capped pane). Standers at stalls do not leave when something comes down on them.
