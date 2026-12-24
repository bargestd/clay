# Railways, stations and a train the player can drive: everything that is needed

Kobina, 10 Dec 2026: "our railways tracks and sleepers look basic and the ballast look darker than it should. where it
meets's roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built. no
train stations ... the current one is great for mid maybe. but not high and ultra. AAA is the goal. our train is also
good for a start but too basic. wee need it upgraded and fitted with interior and dashboard, and all the materials to
being it up to speed with reality. we need a way for the player to drive it and so we need to add physics and all the
bells and whistles necessary to enable this. list everything that will be needed out and let's kill it when the
machine is free"

This is the list. Part 1 is what the game has today, read from the code on 10 Dec. Parts 2 to 9 are the work, in
the order it should be done. Part 10 is how it is measured, part 11 what Kobina decides.

**Since written (10 Dec):** the research in part 2 is done (files 01 to 05) and its decisions are in
[README.md](README.md), which supersedes part 11 here (the old line's train question changed: see README section 3).
The gauge is now read as millimetres and the ballast lifted to a mid grey, in code (README D1, D2).

## 1. What the game has today

| Part | Today | Where |
|---|---|---|
| Rails | a plain rectangle 7 cm wide and 15 cm tall, no head, web or foot; the concrete scan tinted brown, no metal, no shiny running band; straight OSM segments with mitred corners, no curves | `src/gen/roads.ts` `sleepersAndRails` |
| Sleepers | boxes 2.5 m x 0.22 m every 0.62 m, only the top 6 cm drawn, the same for both gauges (real: about 2.0 m on Cape gauge, 2.6 m on standard), concrete scan; merged into the chunk mesh, about 16k triangles a km | same |
| Fastenings | none: no clips, plates, joints or fishplates | |
| Ballast | a trapezoid 0.33 m high, crest 3.2 m, Poly Haven `gravel_stones` (his pick, 30 Oct); **drawn at the scan's own dark grey with no lift** (`GAIN` 1, while concrete gets 1.7 and laterite 2.1): why it reads too dark; laid straight on the 30 m terrain, so it rises and dips with the ground | `ballastOn`; `roadMaterial.ts` `GAIN`, `TINT` layer 10 |
| Gauge | **a bug** (fixed in code 10 Dec; live after the next roads run): `roads.py` reads "1435" through `parse_length`, which refuses anything over 700, so the new standard-gauge Tema to Mpakadan line is drawn at 1,067 mm while its train runs on 1,435 mm bogies | `roads.py` line 4424, `common.py` `parse_length` |
| Far away | beyond 260 to 600 m (by preset) the rails and sleepers are gone; beyond the road radius the ballast too | `lod0Radius`, `roadRadius` |
| Points (switches) | none: where lines meet they just overlap | |
| Signals | none (not even read from OSM) | |
| Level crossings | **none built**: OSM has 103 crossing nodes; the pipeline cuts the rails and ballast 0.5 m short of every road, so the track stops and the road runs on. No rails in the road, no ramp, no barrier, no lights, no signs. The train runs straight through; cars and walkers ignore it | `roads.py` "railways, minus level crossings" |
| Stations | **none built**: 12 stations and 11 platforms in OSM; only used for the train's stops and search names | `osm.py`, `rail_routes.py` |
| Rail bridges | one: Liberation Road, laid by hand. The other 21 OSM rail bridges are still on the ground; the Airport Bypass one needs a cutting | `railbridges.py` |
| Trees | trees stand on the tracks (vegetation avoids roads only) | `vegetation.py` |
| Train | Pesa Link II, 43.7 m, two-car with a shared middle bogie, livery from his 15 photos, about 620 triangles a car; **no interior, no cab, no dashboard, doors painted on, windows dark with nothing behind, lamps not lit at night**; the old line's train wears the same body (unit 001, a Regio160, not built; the research found 001 runs on the new
line beside 002, and the old line runs a locomotive and coaches: README D7) | `blender/trains/pesa_link.py` |
| Train running | not simulated: its place is worked out from the clock along a route (40 s at stations, 0.7 m/s², 100 km/h on the new line, 50 on the old); no cant, no sound, no collision | `src/rail/trains.ts` |
| Routes | Accra to Tema (old line) and Tema Harbour to Afienya (new line); **none on the Accra to Achimota to Nsawam line** | `public/data/v1/rail/routes.json` |
| Driving | the game drives cars and bikes (Rapier in the game worker, raycast vehicle, chase camera, a km/h and gear readout); nothing holds a body to a track; no cab camera; no dashboard | `wasm/accra-phys`, `src/game` |
| Editor | no rail tools at all | `src/editor/pathKind.ts` is where a rail kind would go |

## 2. Research first (CPU only, can start any time)

As the stone surfaces were done (`docs/research/stone-surfaces/`): findings in files Kobina can read, then the
decisions. Each needs pictures of Accra itself, not of railways in general.

1. **Ghana's track, both lines**: rail section and weight (the old Cape-gauge line; the new line's UIC 60 or similar),
   sleepers (steel, timber or concrete on the old line; concrete monoblock on the new), fastenings (clips, plates),
   jointed or welded rail, ballast stone and its colour, formation widths, drainage beside the track. Ghana Railway
   Development Authority documents, the contractors' (Afcons for Tema to Mpakadan), Street View along both lines.
2. **Level crossings in Accra**: every kind there is (manned with a keeper and a hand barrier, automatic with
   lights and booms, none at all), the road's ramp up to the rail, the panels between the rails, signs, markings,
   lights, a keeper's hut. Street View at each of the 103 crossings, grouped by kind.
3. **The stations**: Accra Central (the colonial building), Achimota, Tema, Tema Harbour, Community 1, Baatsona and
   the halts; the new line's new stations. Platforms (height, length, edge), canopies, buildings, footbridges, signs,
   lighting, fences, what people do there.
4. **The Pesa Link II**: its cab and driver's desk (speed display, brake gauges, master controller, brake handle,
   horn, vigilance button, radio, screens), its saloon (seats, poles, floor, lights, doors, displays), its lights and
   doors, its sounds. Polish operators' photos and videos (the type runs in Poland) and Ghana's own.
5. **Train-driving games**: how Train Sim World, Derail Valley and Microsoft Train Simulator model a train's pull and
   braking, the controls, the cab camera, the dashboard, signals and speed limits; what makes it feel real and what
   makes it fun.
6. **AAA track rendering**: how GTA V, RDR2 and the train simulators draw rails, sleepers and ballast near and far
   (instancing, a painted strip far away, parallax ballast, polished running bands).

## 3. The data (pipeline, CPU only)

1. **Fix the gauge parse**: 1,435 mm on the new line (rebuild roads, then `rail_routes`).
2. **Smooth the line**: fit the OSM centrelines to real track geometry (straights, circular curves, easement
   transitions) and a smooth grade (railways climb a percent or two, not with the 30 m terrain); banks and cuttings
   where the ground does not follow. Once, in the pipeline.
3. **A rail graph**: lines joined where they meet, with points (switches) and diamonds found from the OSM topology,
   each point's diverging side and its frog. Needed for yards, for points to draw, and for a driven train to choose its
   way.
4. **Crossings**: each of the 103 nodes with the road's width and angle, its kind (from the research and Street View),
   and the road's new profile over the rails.
5. **Stations**: each with its platforms (side, length, height), its building, its footbridge.
6. **Signals and speed limits** along each line, placed by rule where nothing better is known (approaching stations,
   crossings, points).
7. **The other 21 rail bridges and the Airport Bypass cutting**, each from Street View first (the 22 Oct rule).
8. **The Nsawam line's route** (Accra, Achimota, Dome, Amasaman, Nsawam) and whether a service runs on it.
9. **Trees off the track**: vegetation keeps clear of the railway's corridor.

## 4. The track on High and Ultra (Medium keeps today's, plus the fixes)

1. **Ballast colour** on every preset (a colour, not a cost): lifted to Accra's grey granite ballast, the scan he
   chose kept; cleaner on the new line, dusty with laterite and litter on the old. Its parallax already exists
   (`dirtRelief`).
2. **Rails with a real section** (head, web, foot), steel: rusty brown sides and a polished running band on the head
   that catches the sun; following the smoothed curves. Extruded per chunk in the worker.
3. **Sleepers by line and gauge** (concrete monoblock on the new line, steel or timber on the old, from the research),
   **instanced**: one model per kind, placements a few bytes each, the detailed one (with clips and plates) within 60
   to 100 m, today's box further out.
4. **Rail joints and fishplates** on the jointed old line; welded rail on the new.
5. **Far away**: a painted strip (rails and sleepers in a texture) on the ballast, so the line still reads from the
   air where today it vanishes.
6. **Points** drawn: switch blades, frog, check rails, the lever or motor.
7. **Trackside**: signals (colour lights), mileposts, cable troughs, drains, fencing where the new line is fenced.
   Ghana's trains are diesel: no overhead wires.
8. **Collision** for rails, sleepers and platforms in the game.

## 5. Level crossings (every preset; detail by preset)

1. **The track carried through the road**: rails set flush in the road with their flangeways, panels between them
   (concrete or rubber, by kind).
2. **The road ramped up to the rails**, as Kobina describes: the road's profile raised over a few metres each side
   in the roads stage, a concrete apron where Accra has one.
3. **Furniture by kind**: booms or hand barriers, flashing red lights and bells, the crossing signs and the warning
   signs ahead, markings and stop lines, a keeper's hut where there is one.
4. **Working**: barriers lower and lights flash as a train comes (from the trains' clock, known in the street worker);
   cars, motorbikes and walkers stop and wait; the train sounds its horn approaching. Gameplay, so the same on every
   preset.
5. **In the editor**: a crossing as its own kind of entity, its settings in Properties.

## 6. Stations (one site at a time, each from its references)

1. Platforms (height, length, edge and coping, the yellow line), canopies, benches, signs with the names, lighting,
   fences.
2. Buildings: Accra Central's as a landmark (the heritage building), the others from Street View.
3. Footbridges or crossings between platforms.
4. People waiting and boarding (Adam people: the single source rule), later.
5. The order: Accra Central, Tema Harbour, Achimota, Community 1, then the halts.

## 7. The train

1. **Exterior to AAA** on High and Ultra: real doors (sliding plug doors that open at stations), glazing with the
   interior behind it, detailed bogies, couplers and underframe, lights lit at night (head, tail, cab, saloon),
   materials (painted steel with clearcoat, glass reflecting the probe, rubber, grilles, dirt), its level ladder
   (near, today's, far, a shadow stand-in).
2. **Unit 001's own body** (Regio160) for the old line, if Kobina wants it (part 10).
3. **The saloon**: seats, poles, handrails, floor, ceiling lights, doors from inside, displays; drawn only when the
   camera is inside or near a window.
4. **The cab**: the driver's desk with a working dashboard (speedometer, brake pipe and cylinder gauges, the master
   controller, the brake handle, horn, vigilance and door buttons, the radio, the screens), the seat, the windscreen
   with wipers.
5. **Sound** (Freesound recordings in `wasm/accra-audio`, as the cars): the diesel engines, the two-tone horn, the
   wheels on the rails (the click of joints on the old line), brake squeal, door chimes, the cab's own sounds.
6. **Passengers**: Adam people sitting and standing, by the crowd levels; boarding at stations later.
7. **Collision**: a kinematic body in the physics, so cars crash into it and it into them.

## 8. Driving it

1. **Getting in**: walk to the cab door, F, the main character sits at the desk (the car's boarding pattern).
2. **The train's physics**, in Rust in the game worker at 120 Hz, along the track, not free: its place along the rail
   graph, its speed, its mass (about 100 t loaded), the diesel's pull by speed, rolling and air resistance, the grade
   from the smoothed track, air brakes that take time to apply and release, an emergency brake, wheel slip on a wet
   rail if wanted. The cars follow on their bogies as today.
3. **Controls**: the master controller in notches (W and S), the brake, the horn, doors, lights, the vigilance button,
   points chosen at junctions; gamepad too.
4. **Cameras**: the cab (first person, look around the desk and out of the windscreen), outside (a chase camera for a
   44 m train), and a few fixed trackside views.
5. **The dashboard live**: the 3D instruments move with the simulation; a small HUD with speed, limit, the next
   signal and the next station and its distance; the minimap's route.
6. **Rules and life**: speed limits, signals (red stops), station stops with doors, the timetable's other trains held
   apart from the player's, crossings that close ahead of it, cars that stop for it (and crashes when they do not).
7. **The same on every preset**: physics and rules never depend on the preset; only the picture does.

## 9. The editor

A rail path kind (`definePath`): the track's alignment and its settings (gauge, rail, sleepers, ballast, line), and
stations, crossings, signals and points as their own entities, with the Ctrl/⌘ selection rule.

## 10. How it will be measured

Every part signs the perf-gate contract: a `Quality` field with a value for all four presets, off costs nothing,
measured before and after at its worst pose (a long straight of track filling the view at the driver's eye; a station
with a train in; a crossing with a queue of cars; the cab at night), interleaved on a quiet machine, and the look check
from every side against the Street View shots. The likely costs to watch: sleepers (instancing and range), the cab and
saloon (drawn only when seen), the train's lights at night (emissive, not real lights), and the crossings' cars waiting
(the street worker, not the page).

## 11. For Kobina to decide

1. **The old line's train**: build unit 001's Regio160 body, or keep the Pesa Link on both lines?
2. **The Nsawam line**: a train on it too?
3. **How real the driving is**: a simulator (notches, air brakes, signals, the timetable, as Train Sim World) or
   lighter (throttle and brake, as the cars)? My suggestion: simulator underneath, with an assisted mode that handles
   the brakes for players who want it.
4. **Where the player may drive**: any line from any station, or a run from one station to the next?
