# Street life session: vehicles, people, dogs, birds

Started 12 Oct 2026 on Kobina's request: "build the NPC system (human and animals) and vehicle traffic system": cars
that obey the traffic rules and honk, rarely, when someone gets in their way; people who obey the lights, some who
jaywalk; people walking dogs; birds that gather and play; birds flying; stray dogs on very rare occasions; modelled
for every quality level and instanced; spiderbench as the starting point. Built under the performance gate
(`CLAUDE.md`; skills `perf-gate`, `perf-world`, `perf-rust-wasm`, `perf-gpu`, `perf-measure`).

## What there is

| Part | Where | Notes |
|---|---|---|
| Lane graph | `pipeline/accra_pipeline/traffic.py` -> `public/data/v1/traffic.bin` (3.0 MB gzip) | 79,026 nodes, 99,598 road sections, 8,727 km, 17,542 lane km. Lanes, widths, shoulders, sidewalks and kerbs each side, deck heights, the signal approach and stop line at each end (all 202 placed), 273 marked crossings, 24,898 stalls / kiosks / stops / shelters, 3,787 bird spots |
| Simulation | `wasm/accra-sim` (Rust, 158 kB wasm) | graph, vehicles, people, birds, snapshot writer |
| Worker | `src/workers/sim.worker.ts` | loads the graph, writes terrain heights into it, steps, posts snapshots |
| Drawing | `src/npc/` (`life.ts`, `materials.ts`, `assets.ts`, `layout.ts`, `horn.ts`) | instanced from the snapshot texture |
| Models | `tools/npc/pack_models.py` -> `public/data/v1/npc/` | spiderbench's people, dog, cars, pickup, truck, bus; `blender/npc/accra_vehicles.py` for the trotro and the okada |
| Quality | `src/core/quality.ts`: `traffic`, `trafficRadius`, `people`, `peopleRadius`, `birds`, `lifeDetail`; `?life=0` | values per preset below |
| Tools | `tools/npc/lifeshots.mjs`, `tools/npc/lifeprof.mjs`, `tools/npc/poses.json`; `wasm/accra-sim/examples/simcheck.rs` | shots, on/off frame cost, a native run over the real graph |
| Dev server | `accra-life` (:5183, `tools/vite.life.config.ts`, HMR off) | |

### How it behaves

- **Vehicles** drive on the right, in lanes that match the painted ones (the same lane arithmetic as the markings in
  `roads.py`), follow the vehicle ahead (intelligent-driver model), take turns on an arc, stop at red and at amber when
  they can (the signals' own clock and timing, so the heads and the traffic cannot disagree), give way to the bigger
  road and to the roundabout where there are no lights (first come first served between equals, through a short
  reservation of the junction), and brake for anyone on the carriageway ahead of them. The horn: only when a person or
  a dog made a vehicle brake hard or stands in front of it, then with a chance (higher for jaywalkers), with a
  cool-down per vehicle and one for the whole street. Mix: taxis (cars with the four corner panels in yellow),
  trotros, okadas, cars, 4x4s, pickups, a few trucks and buses on the through roads. Density by road class, paved or
  not, and day or night.
- **People** walk the sidewalk where there is one, the road's edge on back streets, the verge on main roads without a
  sidewalk; never on motorways, decks without a sidewalk, or the median side of a carriageway. At a corner they follow
  the sidewalk round, turn back, or cross the arm they turned into: with the lights where the arm is signalled (they
  wait for its red), in a gap otherwise. They cross mid-block at marked crossings. One in nine is a jaywalker: crosses
  anywhere on a road up to primary, against the lights, in shorter gaps, sometimes at a run. People stand at stalls
  (vendor behind, customer beside), at kiosk counters, beside stop poles and under shelters; the same people each time
  a place comes back into range.
- **Dogs**: one walker in sixteen has a dog on a leash at their left; one or two strays in the whole radius, on back
  streets, trotting, stopping to sniff, crossing like jaywalkers (vehicles brake and may honk).
- **Birds**: gatherings on open ground (parks, pitches, beaches, markets, yards from OSM, clear of buildings and roads)
  and at the edge of quiet streets: egrets on grass, pied crows and pigeons elsewhere. They peck, shuffle, flutter up
  and down; a vehicle within 8 m, a person within 2 m or the aircraft within 30 m sends them up to circle and come
  back. In the air: flocks crossing (egrets in a V), kites circling at 70 to 240 m. All of a bird's motion is the
  vertex shader's; the simulation keeps flocks, not birds.

### Design decisions (perf-gate's ten questions)

- **Runs only where it can be seen**: vehicles below `roadMaxAgl`, people below 1.3 x `peopleRadius`; out of the view
  cone is not written to the snapshot (so not drawn); nothing at all with the fields at 0.
- **Decided earlier**: the graph, lanes, stop lines, crossings, spots are the pipeline's; heights once at load; models
  and clips once per session; a far vehicle or person is one of 8 shared geometries.
- **Constant per frame**: main thread two uniforms and an accumulator; per snapshot (20 a second) one texture upload
  and 45 header pairs. The simulation is bounded by the caps: fixed arrays, lane lists, grids, a few edges scanned per
  spawn pass with a budget.
- **One of each**: one geometry per model per level, instanced by `gl_InstanceID` from one RGBA32F texture; every far
  vehicle of every model is ONE draw (the merged geometry drops other models' vertices per instance).
- **No extra pass**: nothing casts into the sun's shadow cascades (moving casters would make the cached cascades redraw
  every frame); a soft quad under each thing stands in, one draw for all vehicles and one for people and dogs.
- **No frame-loop allocation**: buffers ping-pong with the worker; one typed-array view per snapshot.

## Data and tools

```bash
cd pipeline && uv run python -m accra_pipeline.traffic     # the lane graph (about 70 s; needs the roads stage's inputs)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/npc/accra_vehicles.py   # trotro, okada
cd pipeline && uv run python ../tools/npc/pack_models.py   # public/data/v1/npc (spiderbench at ~/WebstormProjects/spiderbench)
npm run wasm -- sim                                         # wasm/accra-sim -> src/wasm/sim
gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw && (cd wasm/accra-sim && cargo run --release --example simcheck -- /tmp/traffic.raw 2080 -5850 200)
node tools/npc/lifeshots.mjs --out=wip --poses=kerb-up,circle-low [--night] [--q=low --size=412x915]
node tools/npc/lifeprof.mjs --poses=kerb-up,junction-eye,ring-air,air --q=high --rounds=3
```

- `traffic.py` does not run the roads stage for its outputs: it runs `roads.run()` with the writers taken out, keeps the
  ways as built and the node heights, and stops it after the cuttings (nothing shared is written). It is registered as
  stage `traffic` after `roads`. If `roads.py` changes how ways are laid out, re-run it; if signals.json changes, too.
- A road section's centre line is the pipeline's as built, so lanes line up with the painted ones. Points on the
  ground take the runtime terrain's height (`heightAt`, or `highAt` on a ring over a cutting); deck points carry the
  pipeline's absolute height (the same number the deck is built from).
- `public/data/v1/npc` and `traffic.bin` are generated (git-ignored like the rest of `public/data`).
- Snapshot layout: `src/npc/layout.ts` mirrors `wasm/accra-sim/src/out.rs`. Change both.
- `StreetLife.hide('ped2')`, `?lifehide=ped,dog`, `StreetLife.setEnabled(false)`: leave groups out or switch it all
  off on a running page (what a group costs; which group is at fault).

## Gotchas met

- **A zero normal is a black screen at night.** The far people meshes carry a few zero-length normals; `normalize(0)`
  is NaN, one NaN pixel in the HDR buffer and the bloom pass (night only) spreads it over the frame. All life shaders
  go through `safeN()`.
- Skin albedo has to be dark in linear terms (0.06 to 0.19 red): spiderbench's lighter tones blew out to white in the
  tropical sun.
- The Browser pane gets no frames while hidden: use `lifeshots.mjs` (Playwright, real GPU), not the pane.
- A bus stop pole can stand inside a kiosk container (furniture rules overlap): people are placed by furniture type
  in its own frame (`ped.rs spawn_stander`), not by trial at one place.
- `tools/build-wasm.mjs` now builds several crates (`gen`, `sim`, and the vegetation session's `veg`).

## Log

- 12 Oct: graph stage, simulation, worker, drawing, models, quality fields, tools. Checked at Independence Avenue /
  Liberia Road (signals, queues, lanes against the arrows), the Kwame Nkrumah and Tetteh Quarshie interchanges
  (vehicles on decks and ramps), Efua Sutherland park (egrets), a shelter and stops (standers), night, Low.

## Cost (12 Oct 2026), and what could not be measured

The machine was not quiet on the day: three other sessions were running Playwright browsers, Blender and the pipeline
(load average 25 to 50 on 12 cores; frames that take 6 ms took 10 to 35). Counts below are exact; times are upper
bounds or unusable, as marked. **Re-run `tools/npc/lifeprof.mjs` and the bench on a quiet machine before quoting a
frame cost.**

Preset values (`src/core/quality.ts`):

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| vehicles / radius | 120 / 450 m | 220 / 600 m | 380 / 800 m | 600 / 1,100 m |
| people / radius | 60 / 140 m | 150 / 200 m | 320 / 280 m | 500 / 340 m |
| birds | 40 | 90 | 180 | 300 |
| `lifeDetail` | 0: far models, 2 people variants | 1: + middle, 4 variants | 2: + near, 6 variants | 3: near and middle further out, 8 variants |

Measured with `lifeprof` (on and off interleaved on one page; `--extra=light=0` on High so shadow passes do not move
the counts), Apple M3 Pro, Chromium uncapped:

| | High 1920x1080 | Low 412x915 |
|---|---|---|
| Draws, street level (Independence Ave junction) | +26 to +28 | +6 |
| Draws, low over the Kwame Nkrumah interchange / 120 m up | +19 / +16 | +6 |
| Triangles | +0.17 to +0.24 M | +0.03 to +0.04 M |
| GPU memory (`memory` kind `life`) | 3.99 MB | 0.74 MB |
| Download after flyable | 7.3 MB (graph 3.0, people 2.8, vehicles 1.9) | 4.6 MB (graph 3.0, people 1.3, vehicles 0.4) |
| Main thread, `update()` a frame | 0.01 to 0.05 ms | 0.007 to 0.015 ms |
| Main thread a snapshot (20 a second) | 0.002 to 0.06 ms | 0.007 to 0.04 ms |
| Frame interval, on minus off, light off, quietest run (load 25) | +0.8 (off spread 0.3), 0.0 (2.8), +0.5 (1.2) ms | -0.3 (0.4), 0.0 (0.1) ms |
| The same, second run | 0.0 (2.4), +0.7 (1.3), +0.3 (3.6) ms | |
| The same, lighting on, 8 rounds, load 35 to 50 | +3.4, +3.6 ms with off spreads of 5.9 and 7.6: not usable | +1.0, +0.5 with spreads 3.5, 3.9: not usable |

Simulation, natively over the real graph at the CBD with Ultra-sized caps (700 vehicles, 600 people, 300 birds),
`examples/simcheck.rs`: 0.07 to 0.11 ms a step at moderate load (20 steps a second), the first fill 0.8 to 2.8 ms; no
vehicle stood more than 20 s outside a red-light queue in 160 s. In the page's worker under the day's load it reported
0.2 to 3 ms a step.

Not run: the bench flight and the gate (their numbers would have been the other sessions' load). Not measured:
Medium and Ultra frame cost; any phone; the horn by ear (headless).

Where High stood before this: the newest bench that day (`docs/perf/2026-10-12-cuts2-high.json`, another session's)
fails its gate at p50 10.9 ms against 7.0. By `perf-gate` the allowance for anything new on High is then zero, so
street life on High is Kobina's call once the number is in front of him. The knobs, cheapest first: `lifeDetail` 2 -> 1
(no near models: about half the triangles and the people's four-bone skinning go), `people` and `traffic` caps,
the radii.

## Not built, and known limits (after the second pass below)

- Vehicles do not overtake into the oncoming lane on two-lane roads, and trotros stop only at mapped stops and
  shelters (not wherever someone flags them).
- Far traffic (the flow layer) never queues: its dots pass through junctions, so the seam with the simulated tier shows
  as a change of rhythm. At night far vehicles of the simulated tier are dimmer than the dots beyond them.
- Faces are projected from the front (they smear in profile); eight faces repeat in a crowd. Four number plates per
  colour repeat in a queue. Nobody steadies a head load with a hand.
- Cast shadows lie on a flat plane at the thing's own ground height: they do not climb kerbs or fall on other cars.
- A home compound's yard is a guess (the ground just outside the house's longest wall): `walls.pkl` has no plot polygons.
- The lane graph is one file for the whole city (3.7 MB after the city is flyable), not streamed.
- It follows the roads stage: re-run `traffic` after `roads` (the cuttings and carriageways move).

## Second pass (12 Oct, later): the ground, and Kobina's six

Kobina sent a walker sunk to the waist in a road ("in many places the NPCs and cars sink half way into the ground")
and asked for the six "not built" items to be resolved.

### How the ground under a vehicle or a person is found (and why they sank)

- **Before:** the lane graph's corner points took the terrain's height at load and everything between two points was a
  straight line. The pipeline keeps only the corners of a road's shape (0.2 m tolerance), so a straight road is two
  points that can be hundreds of metres apart: on any rise between them the line ran under the ground. Cross slope was
  ignored too (one height across the whole width).
- **Now:** a road gets a height profile when it comes into range: the terrain as drawn (`TerrainSampler.heightAt`, or
  `highAt` on a ring over a cutting; a deck's own heights where it is a deck), every 4 m along it, at its left and its
  right edge (the carriageway plus its sidewalk or 1.2 m of verge). A thing's height is read from that by its distance
  along the road and its offset across it: `Graph::z_at`, O(1). The simulation asks for profiles (`Graph::want`), the
  worker fills them after a step (`profiles()` in `sim.worker.ts`, at most 4,000 points a step, about a millisecond,
  only while new roads arrive), nothing is put on a road before its profile has come, and a thing that drives onto
  one a step early keeps the height it had. A fixed arena of 800,000 floats (about 1,600 km of road), started again
  when full. Stalls, stops, bird spots, parking spots and wander points take their heights once at load.
- **Check:** `node tools/npc/groundcheck.mjs` compares every vehicle's and person's height in the snapshot with the
  terrain under it. After the change, at eight places: 933 of 955 vehicles on the ground within 10 cm, the worst 13 cm
  low; the ones "above" are on ramps under 2.5 m and on sidewalks (16 cm).

### The six

1. **Far traffic**: see the flow layer below (when it lands).
2. **Lane changes, stops, parked cars.** Each directed edge's vehicle list is kept in order of distance (`resort`), so
   the nearest vehicle in any lane is a few steps along it. Every 0.6 s a vehicle held by a slow one looks at the next
   lane (left first) and moves over if the gap ahead and behind allows; one with nothing to pass drifts back towards
   the kerb. A trotro in the kerb lane decides, coming onto an edge, whether to pull in at a stop on its side (stops
   and shelters are put on their nearest road at load: `Graph::estop`): it slows, leans to the kerb, waits 6 to 15 s
   (someone waiting may board: never the last; someone may alight and walk off), and goes. Parked cars are the
   pipeline's: 60,000 verge spots clear of buildings, walls, gates, drains and other roads, about half taken, the same
   ones each time (`park.rs`); they are places and colours drawn through the vehicles' groups, nothing steps them.
3. **Junctions.** Three additions: a vehicle does not enter a junction whose exit is full (the next edge's last
   vehicle in its lane leaves no room); a left turn waits for the traffic arriving along the arm straight ahead; and a
   catch-all: every vehicle looks in a 12 m grid of where vehicles are for one from another road whose box lies in the
   corridor ahead of it, and brakes for it (of two in each other's way the lower slot goes; after 9 s it pushes on).
4. **Cast shadows.** The same models drawn a second time, flattened onto the ground along the sun's rays, with three's
   ShadowMaterial turned round so the shape darkens only ground the sun reaches, and a stencil bit so overlapping
   shapes do not darken twice. One draw for every vehicle (the merged far model), one per people variant (far model,
   one bone: the shadow walks), one for dogs. `Quality.lifeShadows`: 0 soft patch only (Low), 1 vehicles (Medium), 2
   people and dogs too (High, Ultra). The soft patch stays underneath, fainter, and is all there is at night. No shadow
   map, no shadow pass. (The flattened shape asks the city's shadows with the ground's normal: with the model's own a
   side normal pushed the lookup into the terrain, which shaded itself, and no shadow showed at all.)
5. **Faces, prints, head loads, plates**: see below (when it lands).
6. **People away from the roads.** The pipeline's wander points (45,382: parks and pitches, beaches, markets and bus
   stations, yards of schools and churches, and home compounds: 1 to 3 points in one compound in ten) with links
   between points of one place that a person can walk in a straight line (37,426, clear of buildings, walls and
   roads). A share of the points has someone (a market 55%, a compound 30%, a beach 22%, less at night), who stands a
   while, walks to a linked point, stands again (`ped.rs step_area`).

Data: `traffic.bin` is now version 2 (three more sections: parking, wander points, wander links), 3.66 MB gzip
(was 2.99). `walls.pkl` has wall lines and gates but no plot polygons: a compound's yard is taken as the ground 2.5
to 4 m out from the house's longest side with no wall, gate or roof between.

Also fixed: a flock crossing the sky could fly through the camera (a bird filling the screen: 4 ms a frame while it
lasted); flocks now pass 60 to 250 m to one side.

### Landed after the above

- **1. Far traffic (`wasm/accra-sim/src/flow.rs`, `src/npc/flow.ts`, `Quality.flowRadius` 1500 / 2500 / 3500 / 5000 m).**
  Beyond the simulated radius the roads of class motorway to tertiary carry dots: vehicle-coloured specks by day; at
  night a white point coming towards the viewer and a red one going away. Nothing is simulated: a record is a straight
  piece of a lane (40 bytes: its ends, its distance along a "conveyor" that runs on from one road section into the
  next, speed, spacing, seed and share of places taken), and the vertex shader places each dot from the simulation's
  clock. Laid out again by the worker when the camera has moved 250 m (0.04 to 0.7 ms of wasm, then ground heights
  3,000 a step), uploaded once; one blended draw; the main thread sets five uniforms a frame. Records capped at 3.6 a
  metre of radius (5,400 to 18,000). Thinned by the share of its wanted vehicles the near tier holds, so the roads do
  not look busier beyond the seam.
- **5. Faces, prints, head loads, plates (`Quality.lifeArt`, off on Low; `?lifeart=0`).** Photo faces at the near level
  from spiderbench's atlas (the eight darkest-skinned, 512 x 256, 0.7 MB): a person's `skin` bits are the face id and
  the body's skin at every level is that face's cheek colour, so nobody changes complexion between levels. Wax prints
  drawn by the fragment shader at the near and middle levels (seven motifs, colours derived from the garment's own,
  faded by `fwidth` before they alias; the far level shows the print's mean colour). Head loads are geometry added by
  the packer (basin, tray, bundle, sack; 48 to 66 / 30 to 35 / 12 to 16 triangles), skinned to the head, shown by
  mask bit 64: about one woman in seven and a few men. Near vehicles sample an atlas (1024 x 1024, 5.3 MB) for lamp
  lenses, grilles and number plates: plates are invented numbers in the Ghanaian format, white on private cars, yellow
  on trotros, taxis, trucks and buses (Kobina to confirm). `look` is now 21 bits: skin / face 3, hair 3, shoe 2, mask
  8, print 3, where the print is worn 2. No draw added.
- **Programs are warmed for the buffer the scene is drawn into** (`LifeOptions.sceneTarget`): with the post chain each
  life material was compiling a second time on the frame its first instance appeared.

### Findings outside street life (for the sessions that own them)

- A black frame at night at (2134.5, -6106.9), 1.3 m up, heading 208, with `night=1`, also with `life=0`, fine with
  `light=0`: a NaN in the lighting chain there.
- Low and Medium log "Trying to use 17 texture units while this GPU supports only 16" thousands of times, also with
  `life=0`.

### Districts differ (Kobina, 12 Oct: "not all areas have the same level of traffic")

- `traffic.bin` version 3 carries an **activity map**: 160 x 100 cells of 200 m, a multiplier in sixteenths for people on
  foot and one for vehicles (+15 kB gzip). People: homes (buildings per hectare, coverage, tall blocks; cut where pools
  are mapped), hubs (markets, bus and lorry stations), trade (shops, banks, schools, churches, stops, commercial land
  use). Vehicles: a trip model on the lane graph (shortest-time paths between ends sampled by floor area, plus the
  roads that leave the domain) blended with coverage and hubs. Maps: `docs/screens/citylife/activity-*.png`.
  Read at a point by `Graph::activity` (O(1), blended between cells) and applied to: the vehicles a road wants, walkers
  per 100 m, how many stand at a stall or a stop, the share of wander points taken, parked cars, and the far tier.
- **The caps were hiding it.** Every district wanted more vehicles than the preset's cap, so all of them filled to the
  cap and looked alike. `road_density` is now scaled by 0.36 (and walkers by 0.6) so the cap is met only where the map
  says two to three times the ordinary level. In range on High (cap 380 vehicles, 320 people), from 45 m up: Makola
  380 / 320; Kaneshie 380 / 320; Nima 380 / 320 (its disc takes in the Ring Road); Cantonments 178 / 119; East Legon
  199 / 87; beside the Tema motorway 88 / 83.
- Where it is weak (the map is an estimate from what is mapped, not a count): Jamestown, Teshie, Dansoman and 37 read
  low for people (their markets are a point or missing in OSM); Ring Road, Independence Avenue and Liberation Road read
  lower for vehicles than the N1 and the Nsawam road; there is no time of day in it. Kobina's word on a place beats
  it: a hand table of corrections in `traffic.py` would be the place.

### Cost after the second pass

`lifeprof` (street life off and on, interleaved on one page), M3 Pro, Chromium uncapped. The machine was quiet for part
of the morning only; each line says what it was.

| Preset, viewport | Pose | Off -> on | Off spread | Machine |
|---|---|---|---|---|
| High 1920x1080, first pass's build | street (kerb-up) | 7.90 -> 8.00 (+0.10) | 0.1 | quiet |
| | eye level at a junction | 6.50 -> 6.50 (0.00) | 0.2 | quiet |
| | low over the interchange | 7.50 -> 7.60 (+0.10) | 0.1 | quiet |
| High, full second pass | low over the interchange | 7.70 -> 7.70 (0.00) | 0.3 | fairly quiet |
| | 120 m up | 8.00 -> 8.20 (+0.20) | 1.0 | fairly quiet |
| | 600 m up (far traffic in view) | 9.50 -> 9.70 (+0.20) | 1.0 | fairly quiet |
| High, final build (densities scaled) | six poses | +0.2 to +0.5 on frames of 19 to 22 ms (one pose -1.1 with spread 3.1) | 0.3 to 1.0 | loaded: frames 2.5 x their quiet length |
| Medium 1600x900 | street / 120 m up | 3.60 -> 3.60 (0.00) / 3.90 -> 4.00 (+0.10) | 0.1 | quiet |
| Low 412x915 | street / 120 m up | 3.00 -> 3.10 (+0.10) / 2.80 -> 3.00 (+0.20) | 0.2 / 0.5 | quiet |

A clean street-level reading of the full second pass on High was not obtained (other sessions' load came back). Low
sits at its 3.0 ms gate at these poses with street life on.

- Draws with it on: High 23 to 40 (was 16 to 28: the cast shadows add 1 + one per people variant in view + 1, the far
  tier 1), Medium 9 to 19, Low 6 to 7. Triangles: High +0.3 to +0.7 M at street level (parked cars, shadows, head
  loads), Low +0.05 M.
- GPU memory (`life`): High 10.7 MB (4.0 before: the vehicle atlas 5.3, faces 0.7, far tier 0.5), Low under 1 MB.
- Download after flyable: High 8.4 MB (lane graph 3.65, people 2.8, vehicles 2.1, textures 0.09), Low 5.3 MB.
- Worker: 0.2 to 0.3 ms a step natively with Ultra-sized caps (was 0.07 to 0.11: the vehicle grid, lane changes and
  profiles); main thread 0.005 to 0.03 ms a frame, unchanged.
- wasm 214 kB (was 158).
- Not run: the bench flight and the gate. Not measured: Ultra; any phone.

## Third pass: the people themselves (12 Oct, evening)

Kobina: "all NPCs have the same face and hair ... I want the faces and the hair of the NPCs to look like (the attached).
Add variations for taste. improve the bodies and cloths fitting. upgrade the foot and footwaers too. improve the walking
animation too. add jogging and random people who are jogging. look at the spider man walking for the walking animation
and running animation inspo." Then: "the faces I added are mine, and I want us to be original with the faces and skin
color", and, on seeing a draft, "fix the shoulders. they're off."

So the people are no longer spiderbench's. They are made here, and only its rig, its standing clips, its phone and its
dog are still used.

### How a person is made (`tools/npc/people/`, numpy, run by `pack_models.py`)

- **A part is a tube** (`tube.py`): slices across an axis, each a radius round its centre. One description gives the
  mesh at any level (rings and sides are chosen, not decimated: the far level keeps the outline), an inside test, and
  bone weights by place. Normals are the mesh's own; ends close on a ring where the part has reached its width.
- **Bodies** (`body.py`): a man's and a woman's, from measurements. **Clothes are laid on them** (`clothes.py`): seen
  from its own axis a garment lies on the outermost of the parts it covers, eased off by its cut, spans hollows as cloth
  does, and below what holds it out it hangs. A garment's shoulder runs out over the top of the arm in one piece and the
  sleeve comes from under it (the shoulders Kobina called off were a shoulder line built too narrow and low, with the
  arm's top standing proud beside it). Skin under cloth is not made. Eight outfits: T-shirt and trousers, dress, jersey
  and shorts, top and jeans, kaba and slit, loose shirt, blouse and skirt, office shirt with belt.
- **Heads** (`head.py`): sculpted as a solid (rounded forms blended, hollows taken out) and read off as a tube round the
  head's axis, columns close together on the face. Head and neck are one mesh (two met in a ragged line on the throat).
- **Faces are painted** (`faces.py`), nobody's photograph: 8 men's and 8 women's, each a 320 px cell laid round the head
  by angle (so it does not smear at the cheek). The shading of the forms is read off the sculpture; eyes, lids, lashes,
  brows, lips, beards and the lines of age are paint from a short list of numbers a face. The sheet is in one reference
  skin with the share of skin in alpha, so **every face comes in every complexion**: the simulation gives each person a
  skin of their own on a scale from deep to light (most in the middle), a jaw and a chin.
- **Hair** (`hair.py`): cropped hair is paint on the head, worked out per pixel from nine numbers a style (hairline,
  temple corner, sideburn, nape, fade, grain: curls, waves, drawn back, plaited rows) and costs no triangles at any
  level. Hair that stands off the head is a shape: short natural, afro, high-top, locs, a puff with a bead band, a bun,
  plaits, a bob, a head tie; and a cap. Eight styles a sex, a bit each in the vertex; one person, one style.
- **Hands and feet** (`extremities.py`): fingers and a thumb near, one piece further off. Every person carries two pairs
  of footwear and shows one: a bare foot on a sandal with a strap, or a closed shoe (trainer, leather, a woman's flat).
- **Occlusion** (`ao.py`): baked per vertex from 120 directions; a part that comes and goes (a hairstyle, a pair of
  shoes) is shaded by the body and by itself only.
- Build types are spiderbench's `bodyShape`, copied as it is (`tools/npc/copy_bodyshape.py` -> `src/npc/bodyShape.ts`).
- Previews without a browser: `preview.py` (a small rasteriser) and `look.py` (the shader's colour rules in numpy).

### The walk, the jog

`tools/npc/gait_bake.mjs` runs spiderbench's Spider-Man gait (`src/player/anim/gait.js`, imported as it is) on the
pedestrians' rig and bakes ten clips: walk, a woman's walk, brisk, stroll, old, with a phone, with a load on the head
(steady head; and one with a hand up to it), jog, run. Checked on the baked matrices: a planted foot slides 0.11 to
0.26 % of the clip's speed (spiderbench's own walk: 79 to 165 % through a stance), nothing under the ground by more
than 0.1 mm, loops closed. Measured against the old clips: head bob 42 mm (was 60), head sway 15 mm (was 64).
Known: the trailing knee folds a little early, and nothing was judged in motion by eye, only in frames.
About one walker in fifty is out for a run (`PF_JOG`, 2.5 to 3.3 m/s, dressed for it where the preset has the jersey
and shorts); someone hurrying over a road breaks into the same jog; a load or old age slows a walk and picks its clip.

### In the game

- A person's record is six texels (was five): skin, sole and face shape, footwear colour and build are the sixth.
  `look` is 24 bits: face 5, hairstyle 4, optional parts 8, print 3, where worn 2, hair colour 2.
- The lowest preset now draws the middle model for whoever is within 12 m (it had only the far one).
- Faces are drawn on the near level (High, Ultra) and, where the middle level is the nearest, on it within 9 m (Medium).
  Low has no faces and no prints (lifeArt off), as before.
- Triangles a person, near / middle / far: about 6,000 / 1,050 / 240 shown (8,200 to 9,300 / 1,380 to 1,550 / 270 to
  370 in the mesh with the parts not worn; spiderbench's were 5,300 to 5,900 / 1,150 / 215).

### Cost (`lifeprof`, street life off and on, 3 rounds x 240 frames, M3 Pro, Chromium uncapped)

Final build, machine fairly quiet (off spread 0.0 to 0.2):

| Preset, viewport | Pose | Off -> on |
|---|---|---|
| Low 412x915 | kerb / Makola | 2.30 -> 2.30 (0.00) / 2.40 -> 2.40 (0.00) |
| Medium 1600x900 | kerb / Makola | 2.70 -> 2.80 (+0.10) / 2.60 -> 2.70 (+0.10) |
| High 1920x1080 | kerb / Makola | 8.00 -> 8.20 (+0.20) / 7.00 -> 7.00 (0.00) |

Before and after, the afternoon's build (spiderbench's people) against this one's first complete build, served side by
side and run in turn (A, B, A, B). Low: +0.00 / +0.20 and +0.10 / +0.10 before; +0.00 / +0.10 and +0.10 / +0.10 after.
Medium: +0.10 / +0.20 and +0.10 / +0.10 before; +0.20 / +0.20 and +0.10 / +0.00 after. High, on a loaded machine
(frames 13 to 15 ms): no difference outside the noise at three poses. So the new people cost what the old ones did.

- GPU memory (`life`): High 18.4 MB (10.7), Medium 9.95 MB (1.68), Low 1.02 MB (0.95): the sheet of faces is 8.7 MB
  with its mipmaps, and Medium now loads it.
- Download: people 2.81 MB on High (1.07 + 1.52 + 0.22; was 2.81), 1.07 MB on Low (was 1.27).
- Worker: 0.27 ms a step natively at Makola with Ultra-sized caps (0.25). wasm 218 kB (214).
- Draws: unchanged (a draw per variant per level in view). Programs: the same count.
- Not run: the bench flight and the gate. Not measured: Ultra; any phone.

### What is not there, or weak

- Low has blank faces (no sheet) and no prints.
- Bags and glasses are gone with spiderbench's meshes (the cap, gold and head loads are there).
- Cloth is flat colour and print: no folds, no weave.
- Where a sleeve leaves the shoulder there is a small notch; the middle level's necklines show a little skin crossing.
- Faces are eight a sex. A face's form is one sculpture a sex, varied by jaw and chin only.
- A head tie takes the top's colour and print; hair colour is black, soft black, brown or grey: no dyed plaits.
- Children and the old as body types do not exist (an old face walks an old walk on an adult body).

### Tools

- `node tools/npc/gait_bake.mjs` (first), then `cd pipeline && uv run python ../tools/npc/pack_models.py` (about 90 s).
- `node tools/npc/peopleshots.mjs --at=makola --clip=walkF --n=4`: the camera walks up to someone playing a clip.
- `node tools/npc/gait_sheet.mjs --dir=...`: the clips as jointed figures.
- Screens: `docs/screens/citylife/people/`.

## Fourth pass: children, and the faces again (13 Oct)

Kobina: "commit and add children then let's improve the faces, they are not nice. [use] my reference images to make
beautiful faces." The third pass was committed first (d36bcc5: this session's files and hunks only, type-checked and
built on their own from a temporary index, as the other sessions commit).

### Faces

What was wrong: flat paint on a head whose forms the coarse mesh could not carry (a band across the mouth from a jaw
squared off in height, a nose with separate lumps for wings, a mask of shade round the mouth), eyes too wide open over
a small iris, thin brows, lips whose colour did not follow their form.

- **The head was sculpted again** (`head.py`): a jaw squared in plan only, cheekbones, an arch of brow over each eye,
  a nose whose wings run into its tip, lips with a bow and a fuller lower lip; a softer version for women and another
  for children (smaller nose and brow, fuller cheeks, a small chin).
- **A second sheet carries the forms** (`faces.py`, `faces_n.webp`): for each texel of a face, the way the sculpted
  surface faces there, with the fine relief the paint adds (the dome of an eye, the fold of a lid, a nostril, the line
  of the mouth), and how matt it is. The near program lights the head's pixels by it in place of the mesh's own
  direction, so a lid, a lip and the side of a nose catch the sun as the form would. The head's mesh went back to
  about 2,400 triangles: its job is the outline.
- **The paint** is done at twice the sheet's size and averaged down: lids that sit lower over a larger iris with its
  own light, a lash line and lashes, brows drawn as hairs along their own way, lips to the sculpture's own lines with
  a rosy lower lip, a light lip colour (mauve) beside the red, beards that end under the jaw instead of on a line
  across the neck, a softer grey for the old.
- Torso and neck now meet on one ring (the head's mesh starts where the torso's ends): the ragged line round every
  throat is gone.
- Twenty faces: 8 men, 8 women, 2 boys, 2 girls.

Still weak: one sculpture a sex (faces differ by paint, jaw and chin); in deep shade the faces go flat; the hair
volumes' edges are jagged close up; the gold hoops are thin.

### Children

About one walker in eight by day is a child, none after dark (and among the people away from the roads too). A child
is one of the same eight models drawn small (0.60 to 0.80: about five to twelve years old), with a child's head for
its body (the shader grows the head about its joint, more the smaller the child), a child's face and softer head
forms in the sheet, cropped hair, a narrow jaw, and a girl's dress or top drawn flat over the chest. A little over
half wear a school's colours (a mustard top over brown). They walk in twos more often than alone (the second is
spawned beside the first with its way, pace and colours), walk a little slower, never stroll or read a phone, and one
in ten runs. No new model, draw or texture: `dress()` decides, a bit in the record tells the shader.

### Cost (`lifeprof`, off -> on, 3 rounds x 240 frames, M3 Pro, Chromium uncapped, fairly quiet: off spread 0.1 to 0.4)

| Preset, viewport | kerb | Makola |
|---|---|---|
| Low 412x915 | 2.30 -> 2.30 (0.00) | 2.40 -> 2.40 (0.00) |
| Medium 1600x900 | 2.90 -> 2.90 (0.00) | 2.80 -> 2.90 (+0.10) |
| High 1920x1080 | 8.00 -> 8.20 (+0.20) | 7.00 -> 7.10 (+0.10) |

The same as before the pass (0.00 / 0.00, +0.10 / +0.10, +0.20 / 0.00). GPU memory (`life`): High 23.1 MB (18.4),
Medium 14.6 MB (9.95), Low 1.02 MB: the colour sheet is a row taller and the form sheet is new. Download: faces 183 +
88 kB (was 219). Worker 0.20 ms a step natively at Makola; wasm 221 kB (218). Draws and programs: unchanged in number
(the near people program has one more fetch on a head's pixels and two more varyings). Not run: the bench flight.

Screens: `docs/screens/citylife/people2/`. `peopleshots.mjs` can now pick by `--face=N`, `--child`, `--adult`.

## Fifth pass: heads, faces, hair and children fitted to the reference pictures by laying the model over them (13 Oct)

Kobina on the fourth pass: "these models look stupid. bulged back of neck, angry looking faces, bulged, long cheeks, v
chin ... why do the kids look like adults. you keep lying that you made them look like my reference images but the
evidence shows otherwise", and then: "why don't you put your screenshots on the reference to see if they match."

He was right on both counts. The fourth pass was built from written notes on the pictures and judged on a small
side-by-side; nothing was ever laid over them. (The pictures were on disk the whole time; they are now in
`docs/screens/citylife/ref/`.)

### The method

1. **Measure the reference in its own pixels** (`tools/npc/fit/grid.py`: a gridded enlargement): the head's outline,
   the hairline, each brow's two edges, the eyes' corners, the nose's wings and base, the mouth's line, corners and
   both lips, the chin, the ears, the neck.
2. **Render the model in the reference's camera and pixels and lay it on the picture** (`tools/npc/fit/overlay.py
   man|woman|side`): reference, mine, the two blended half and half, the reference's half against mine, each
   outline drawn on the other, the head's outline row by row in millimetres for both, colours probed at the same
   points. Change the sculpture and the paint until the blend is one face.
3. **Do the same with a screenshot from the game** (`peopleshots.mjs --face= --hair= --nocap --aim` at a long lens,
   then `tools/npc/fit/ingame.py`, which finds where the screenshot agrees best with my own render and cuts it to
   the reference's frame). The game's light showed what the preview had not: in shade the painted eye-socket shadow
   read as a scowl, lips with any gloss mirrored the sky and went pale, black hair in the sun was a grey cap.

### What the first overlay showed (man, in the model's metres)

| | reference | fourth pass |
|---|---|---|
| hairline | 1.718 | 1.699 |
| brow, its middle | 1.648, 10 mm thick | 1.640, 7.6 mm |
| eyes | 1.629, 71 mm apart, 6 mm open | 1.626, 65 mm apart, 8 mm open |
| nose's base | 1.588 (41 mm under the eyes) | 1.577 (49 mm): the "long cheeks" |
| mouth's line | 1.564, 55 mm wide | 1.557, 61 mm |
| chin's foot | 1.518 | 1.510 |
| jaw at the mouth's height | 70 mm half-width, widest ahead of the ear | 74 to 78 mm, widest at the ear: the "bulge" |
| neck | 70 mm half-width | 63 mm |

The woman's head was 14 mm too wide at the skull and 20 mm at the cheeks, her jaw's shadow was painted as a V whatever
the form, and her puff was a mushroom above the band where the picture has a leaning egg that wraps the back of the
head down to the nape.

### What changed

- **Every head carries its own landmarks** (`head.py` `shape()`: eyes, brow, nose, mouth with the curve of its line,
  chin, ears, hairline, neck), the sculpture, the mesh's rings and the paint all read them, so nothing is a number
  repeated in three places. The man's and the woman's are the references', read off the overlays.
- **Man:** eyes wider apart and narrower, dark, the white showing only as a small light either side of the iris;
  thick soft brows whose thickness is above a nearly level lower edge; a short broad nose; the mouth up, its corners
  a little up (the sculpture's lips follow the same line); a jaw that is widest in front of the ear and a neck as
  wide as the jaw; ears that stand out; stubble painted as skin darkened, along the jaw, round the mouth and on the
  chin; the fade lined up square at the temple (a tenth number in `CROPS`, `lCrop` in the shader); a deeper, redder
  skin (the simulation's five tones are now about 3 red to 1 green, as the pictures are).
- **Woman:** a narrower skull, an oval face with full lower cheeks and a small round chin (it was a V), heavy lids,
  thin arched brows set high, a small nose with the light on its tip, full deep-rose lips; the jaw's shadow is read
  off the sculpture column by column and is soft.
- **The puff** (`hair.puff`): a leaning egg measured off both pictures (230 mm wide, its top 80 mm above the
  hairline, 250 mm front to back), in two rounded pieces each meshed about an axis inside it, so its cuts are clean
  faces: the crown, whose rings lie in the band's own plane, and the fall behind the ears to the nape. A thin band
  of pearls along the hairline, a long strand of pearls from each ear.
- **Children** now have a child's own shape, not only a child's size: every vertex carries where it moves to on a
  child (`aChild`, three signed bytes; `build.ChildShape`: a child's head and neck feature for feature, the collar
  in with the neck, shoulders in, a flat chest), which the shader adds for the people it draws as children before it
  grows the head. The vertex is 32 bytes (was 28). Smaller, lighter lips and a softer brow.
- **Shader** (`materials.ts`): hair, and what the face sheet marks as matt (brows, lashes, beard, lips), reflect a
  fifth of what skin and cloth do (`lSpecK`, two multiplies after `lights_physical_fragment`); the per-person change
  of jaw and chin is a third of what it was (it was undoing the fit); the squared temple; `aChild`. No texture,
  draw or program added; the people's program key is `life-ped6`.
- The faces' sheet now runs down the neck (to 1.476) so the head's shadow under the jaw is painted; the vertices'
  shade carries it on down to the collar.

### What the sheets show (`docs/screens/citylife/ref-fit/`)

`ov_man.png`, `ov_woman.png`, `ov_side.png` (my render on each picture, with `_zoom` crops), `game_man.png`,
`game_woman.png` (the game's own screenshots on the pictures), and the game's photographs themselves.

- Outline overlap with the reference (intersection over union of the head's silhouette): man 0.94, woman front 0.86,
  woman side 0.80. The man's outline is within 4 mm of the picture's from the crown to the collar, but for one ear
  (5 to 7 mm). The woman's is within 8 mm over most of her hair and face, 12 mm out at the top of the hair and 10 to
  27 mm where the hair ends beside her jaw.
- Still different, plainly: the pictures are lit hard from one side and are redder in their lights than the game's
  sky allows; the woman's picture is turned and tilted more than one camera angle explains, so her far cheek and the
  lower right of her hair are 5 to 15 mm out; her band is a plain line where the picture's is beads; her neck shows
  longer because the picture's dress has a higher collar; the hair is smooth where the picture's has curls and a
  shine; the other seven men and seven women are the same two heads with other paint, and were not fitted to anything.

### Cost (`lifeprof`, off -> on, 3 rounds x 240 frames, M3 Pro, Chromium uncapped, off spread 0 to 0.3)

| Preset, viewport | kerb | Makola |
|---|---|---|
| Low 412x915 | 2.30 -> 2.30 (0.00) | 2.40 -> 2.40 (0.00) |
| Medium 1600x900 | 2.80 -> 2.90 (+0.10) | 2.80 -> 2.90 (+0.10) |
| High 1920x1080 | 8.10 -> 8.00 (-0.10) | 6.90 -> 7.10 (+0.20) |

Within the noise of the fourth pass's readings (0.00 / 0.00, 0.00 / +0.10, +0.20 / +0.10). GPU memory (`life`): High
23.24 MB (was 23.1), Medium 14.66 (14.6), Low 1.04 (1.02): four more bytes a vertex. Download: people 1.14 MB (was
1.07), near level 1.78 MB (1.52), faces 200 + 76 kB (183 + 88). Triangles of a woman with every hairstyle: about
9,800 to 10,300 near, 1,600 to 1,700 middle, 380 to 410 far. Simulation unchanged but for the skin table: 0.185 ms a
step natively (`simcheck`, 700 vehicles), wasm 221 kB. No page or shader error on Low, Medium or High. Not run: the
bench flight; Ultra.

### Tools

- `cd pipeline && uv run python ../tools/npc/fit/overlay.py man --zoom=60,180,420,520` (4 s once the forms are cached).
- `node tools/npc/peopleshots.mjs --at=kerb --face=0 --hair=2 --adult --nocap --aim --dist=5 --fov=6 --side=4.5 --n=2 --every=0.05`
  (it prints px/m), then `uv run python ../tools/npc/fit/ingame.py man <jpg> <px/m x the person's scale x 1.06>`.
  A person is only comparable while walking with the head up and out of a building's shade: try `--settle=8|12|16`.
- `tools/npc/fit/allfaces.py`: all twenty faces on their heads; `cell.py N`: one face's two sheet cells.
- A pack takes several minutes now (the forms of four heads when `head.py` has changed, then the people); it was not timed.

## Sixth pass: vehicles (13 Oct, evening)

The fifth pass was committed first (c6125cb). Kobina then: vehicles "are animated into view like a scale from 0.
This shouldn't be. They should just appear. It's even better if we can predict that they may be appearing"; near a
vehicle the wheels should spin and the front wheels show the turn, close up only; and "the busses, vans, trucks look
ok but the cars look a little too rounded, which probably even uses too many triangles ... let's make them lower poly
and a bit boxier".

### Appearing

- The vehicles' vertex shader grew every vehicle from 30% over its first 0.6 s (`position * (0.3 + 0.7 * age)`). Gone:
  a vehicle is drawn whole from its first frame, and the record's fourth number is no longer an age.
- What he was seeing most was parked cars: they were allowed to appear in view from 110 m. Now a spot is taken up in
  view only in the outer seventh of the parked range (beyond 0.86 of it, 360 m: a car is about ten pixels there);
  nearer than that only while it is outside the view cone, or in the first seconds after a start or a jump.
- Moving vehicles already appeared only outside the cone or beyond 0.8 of the traffic radius; unchanged.

### Wheels (`Quality.lifeWheels`: off on Low, on from Medium)

- The simulation keeps two more numbers a vehicle: how far its wheels have turned (the way it has come over the
  model's wheel radius) and its steering (the angle a wheelbase makes of the path's bend, from the change of heading
  over the distance of each step, eased, held while it stands, at most 0.5 rad). They ride in the record's two free
  numbers: the steering in the fraction of the climb, the turn where the age was. A parked car's wheels stand as
  they stopped.
- The packer marks every wheel's vertices in the part byte (bit 128, the axle in bits 32 and 64) at the near and
  middle levels, and writes each model's axles, wheel radius and track. The new cars mark their own; the trotro's and
  the okada's are listed; the lorry's and the bus's are found (an axle is over where the rubber meets the ground).
- The program of the nearest level a preset has (the near one on High and Ultra, within 42 and 65 m; the middle one
  on Medium) turns those vertices about their axle, and the front pair about their own uprights. The far level and
  Low have no such code. Above about 30 km/h a wheel's disc runs to an even grey (at 60 Hz seven spokes would
  otherwise seem to stand or run backwards).
- Checked by sign as well as by eye: a larger heading turns the model's forward towards its left in `turnY`, the
  steering has the heading's sign, and the wheel's forward is turned towards -Z for a positive one.

### Cars (`tools/npc/cars.py`)

The saloon, hatchback, 4x4 and pickup were spiderbench's: soft, without an edge anywhere, about 9,000 triangles each near.
They are now made here, in the manner of the trotro (which he said looks right): a ring of nine points a side lofted
along stations whose heights and half-widths are tables against x (the side view is the tables), wheel arches zipped
into the wing with a dark well behind, glass set into blocks of cells with a frame and a sunk seal, nose and tail as
bowed grids with lamps, grille, bumper step and a plate, wheels turned about their axle with seven spokes in
alternate light and dark sectors (so that a turn shows), door mirrors, handles, the 4x4's roof rails, the pickup's
open bed. A taxi's four wings are their own part (24) and turn yellow; the old rule by position is gone.

| | near | middle | far |
|---|---|---|---|
| before (each car) | 8,900 to 9,550 | 1,320 to 1,520 | 170 to 215 |
| saloon | 1,810 | 926 | 208 |
| hatchback | 1,820 | 928 | 208 |
| 4x4 | 1,988 | 980 | 208 |
| pickup | 1,870 | 990 | 256 |

Download: near vehicles 1.76 -> 1.00 MB, middle and far 0.38 -> 0.35 MB. GPU (`life`, High) 23.24 -> 22.45 MB.

### Cost (`lifeprof`, off -> on, 3 or 4 rounds x 240 frames, M3 Pro, Chromium uncapped)

| Preset, viewport | kerb | Makola |
|---|---|---|
| Low 412x915 | 2.10 -> 2.20 (+0.10) | 2.30 -> 2.30 (0.00) |
| Medium 1600x900 | 2.80 -> 2.90 (+0.10) | 2.80 -> 2.80 (0.00) |
| High 1920x1080 | 8.40 -> 8.40 (0.00) | 7.30 -> 7.30 (0.00) |

The machine was not quiet for High (off spread 0.2 to 0.3, p99 16 to 20 ms where the afternoon had 10 to 12), and the
scene without street life had grown since the afternoon (475 draws and 4.15 M triangles at kerb with it off, against
386 and 3.18 M: another session's work in the shared tree), so only the difference off to on is to be read, and it is
nothing. Worker: 0.19 ms a step natively (`simcheck`, 700 vehicles; was 0.185), wasm 223 kB (221). Main thread
unchanged (0.003 to 0.012 ms a frame). No draw, texture or pass added; one program variant (the vehicles' with
wheels). No page or shader error on Low, Medium or High. Not run: the bench flight; Ultra.

**A bug this pass made, found by Kobina the next morning** ("where from the black patches in the areas there cars
are", from 230 m up over Tudu): the soft patch under each vehicle (`shadowMaterial`) still read the record's fourth
number as the age it used to be and scaled the patch by `0.3 + 0.7 x` it. That number is now the wheels' turn, 0 to
100 radians, so each patch was up to 70 times its size (150 m of 20% black a car, overlapping to black where cars
queue). The patch no longer scales by anything. Every reader of a record has to be checked when one of its numbers
changes meaning: `grep lifeAt( src/npc/materials.ts` lists them. My screenshots had all been taken from beside a
car, where a patch that size is an even darkening of the whole road and does not read as a fault; a shot from the
air is now part of the check (`lifeshots.mjs --poses=ring-air,kerb-up`).

Tools: `node tools/npc/vehshots.mjs --kind=sedan --still|--moving|--turning --side=40 --dist=7` (photographs a vehicle
in the game); `cd pipeline && uv run python ../tools/npc/cars.py` (sheets of every car and level, no browser);
`pack_models.py --vehicles` packs the vehicles alone in a quarter of a minute. Screens:
`docs/screens/citylife/vehicles/`, `docs/screens/citylife/cars/`.

Not done: the cars' doors have no seams; the okada's front wheel turns on its axle but does not steer (its fork is
part of the frame); lorry and bus are still spiderbench's.

## Seventh pass: vehicles driving through each other where traffic is thick (14 Oct)

Kobina, after the black patches: "look where cars are many and up close". Close up at a queue (Tudu, the gap in the
median by Thorpe Drive) there were no patches left, and there were cars standing in each other: a hatchback half
through a 4x4, a pickup in another's flank.

**Measured first.** `examples/simcheck.rs` now counts pairs of vehicles whose bodies overlap (less 15 cm), twice a
second, and with `TRACE=1` every new overlap as it happens: who drove into whom, what it was holding back for, how
the two stand to each other on the graph. The committed simulation built beside it with the same check
(240 s, 700 vehicles, pairs a sample moving + standing; new overlaps in the run):

| place | before | after |
|---|---|---|
| Ring Road / Independence Ave (2080, -5850) | 1.43 + 3.15; 116 or more | 0.08 + 0.38; 20 |
| Tudu (1689, -7322) | 2.41 + 7.95; 204 or more | 0.13 + 0.98; 32 |
| Makola (1452, -6845) | 2.32 + 7.86; 218 or more | 0.10 + 0.91; 26 |

Mean speed and the number standing are about what they were (4.4 / 3.8 / 4.2 m/s against 5.4 / 3.4 / 4.0): the
rules cost no flow. It is not nothing left: about one new overlap every ten seconds among 700 vehicles in the centre,
most of them two vehicles nose to flank in the middle of a junction who then stand there.

**What was wrong, in the order the trace gave it up** (all in `wasm/accra-sim/src/veh.rs` but the two marked):

1. A vehicle only ever looked at the one ahead in its own lane on its own road, or the last one in its lane on the
   road beyond. So: two lanes turning into one took the turn side by side; a left turn from the kerb lane ran across
   whoever was going straight on beside it; one that had changed lane still came out beyond the junction in the lane
   it had left. Now: the lane for a turn or the off-going arm of a fork is taken beforehand (`side`), one that cannot
   get into it goes straight on (`go_straight`), two lanes into one is a zip, and the lane beyond follows the lane
   it is in.
2. The check for "anything else in its way" left out the vehicle's own road, the road beyond and the oncoming
   direction altogether. Inside a junction's turns (the last 9 m) they are now in it.
3. Of two in each other's way the lower slot went, through the other if it was already there. It still goes first,
   but stops short of touching.
4. The rule for a vehicle that had waited too long reset itself the moment the vehicle moved, so it gave one step
   every nine seconds and nobody ever got out; the same for a side road's patience. Now `jam` counts while a vehicle
   gets nowhere and is forgotten only once it is under way: after 9 s it stops giving room and only keeps from
   touching, after 25 s out of sight it is taken away, after 40 s in view it goes regardless (the last resort; a
   handful of times in a run).
5. *(graph.rs)* Where two roads of the same standing crossed without signals neither gave way. One line through
   every junction now has the right of way (the straightest pair of the highest standing, the wider where two
   cross) and everything else gives way.
6. The main road said when it would arrive only once it was on the last piece of road before the junction, and
   approaches are cut into pieces of ten or twenty metres: a side road pulled out in front of it. It now says so from
   six seconds off and one junction further on. A queue on the main road stops short of a junction it cannot leave.
7. *(graph.rs: `esq`, `squeeze`, `lane_at`)* Where a dual carriageway begins or ends at one point its two halves
   lie over each other for twenty to fifty metres, each with its lanes about its own middle: the inner lanes ran
   head on. A one-way road now has, every 6 m, how far an opposite one-way on its left presses it over (half the
   shortfall each), worked out the first time the road is used (a fixed arena of 64k samples, no allocation after
   start); pressed closer than 2.5 m its lanes run into one file down the room that is left. This belongs in the
   pipeline (it is decided by the map alone); it is in the worker for now because a run of `traffic.py` is another
   session's risk.
8. A vehicle could appear on top of one of another lane or road, and 4 m from a junction at speed. It now needs the
   place clear by the grid, and appears no nearer than 24 m to the junction ahead.

Cost: `lifeprof` off -> on unchanged (High kerb 8.40 -> 8.40, Makola 7.10 -> 7.20; Medium 2.80 -> 2.90, 2.80 -> 2.80;
Low 2.20 -> 2.20, 2.30 -> 2.30). Worker 0.20 to 0.25 ms a step natively at 700 vehicles (was 0.185 to 0.21); wasm
235 kB (223). Screens: `docs/screens/citylife/vehicles/queue-tudu.jpg`, `median-gap-tudu.jpg`.

Run it: `gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw && (cd wasm/accra-sim && TRACE=1 cargo run --release
--example simcheck -- /tmp/traffic.raw 1689 -7322 240)`. Close looks: `node tools/npc/vehshots.mjs --at=tudu --dense`.

Still open: the look ahead is a straight box along the heading, so a turning vehicle sees what is on the inside of its
turn late (most of what is left); a deadlock of two nose to flank is ended only by the waits above; lanes on a
squeezed stretch leave the paving's own lane lines.

### On the east's data (15 Oct)

The map session regenerated `traffic.bin` for the city with the east (bf8a676: 594k points, 5.7 MB; the trip model
city-wide). The simulation runs on it unchanged: the graph is ready in 29 ms natively, a step 0.20 to 0.22 ms at 700
vehicles (worst 0.6 to 0.7 ms after the first seconds). Overlapping pairs, moving + standing, 240 s: Ring Road 0.15 +
0.71, Tudu 0.26 + 1.06, Makola 0.13 + 1.26, Tema (23500, 3000) 0.07 + 0.70, Ashaiman (21000, 8850) 0.16 + 0.60; the
rules before the seventh pass on the same data at Tudu: 3.14 + 14.18. The squeezes use 500 to 1,100 samples of their
64k arena in four minutes at one place; the arena now starts again when full (a vehicle's roads are worked out anew at
its next step), so a long flight over the whole city cannot run it out. The seventh pass itself went in with the
other sessions' work in 1cee0b2.


## Eighth pass: Kobina's two Sketchfab people (18 Oct, from the water and editor session)

Kobina: "the NPCs still look largely toyish. I got a free one (CC Attrib) from sketchfab ... bring them in and
customise them so we can add them to the existing NPCs, put them random clothing, and show the lady in bikini at the
beach only. the body shape looks perfect. will be great if we can make different hairstyles, and faces, for them and
apply them randomly." Models: "Low Poly Male" (Loves_Art) and "Low Poly Female" (Donte_Loves_Art), CC BY 4.0, from his
flight-sim/dist/assets, copied to `public/data/v1/npc/src` (credited in ATTRIBUTION.md and the game's credits).

`tools/npc/people/lowpoly.py`, called by `pack_models.py` after the built variants:
- **Rig and pose.** The Mixamo skeleton's weights are summed onto the rig's 18 bones (clavicles and jiggle bones to the
  chest and hips). They were modelled in an A pose: each arm is turned down onto the rig's line by linear skinning with
  their own weights; scaled to 1.76 m (him) and 1.70 m (her). Their proportions stay theirs (her legs are 10% longer
  than the rig's), so each has a **skeleton of its own**: `retarget()` keeps every bone's turn and hangs each joint off
  its parent by this skeleton's offsets, the hips' motion scaled by leg length. Packed as one RGBA texel a bone and
  frame (the translation) after the rig's 54 (the clip texture is 90 wide and as tall as before); the simulation adds
  the skeleton's first row to the record's clip rows (`var_row`), the shader takes the turn from the rig's texels and
  the place from the skeleton's, and walks are played at their own stride (`var_stride`, the hips' height ratio).
- **What the files hold.** The head skin is a face mask: there is no scalp under the hair (the hair cap is the top of
  the head) and no chin under his beard; she has no skin under her crop top and hot pants.
- **Clothes.** Hers at the beach: her own crop top and hot pants (`lp_f_beach`, VK_BEACH: chosen only for people at
  beach wander points, 30% of them, never elsewhere), her trainers' uppers as bare feet on a sandal's sole. In town:
  `lp_f_casual` (a top and trousers laid over her body and those two pieces: the skin cut along the hems by `split()`,
  offset along the normals) and `lp_f_dress` (a bodice, and a skirt of rings round the body that goes with the hips at
  the waist and more and more with each thigh towards the hem; the body inside it is not drawn). His: his own tee and
  trousers (`lp_m_tee`, split at the waist), prints allowed. Colours, prints, head loads and phones as everyone's.
- **Hair.** The simulation's eight styles a sex, in build.py's order, as shapes of his and her cap: closer crops drawn
  in along it, fuller ones pushed out from the head's centre (both from 0 at the hairline: the cap's seam is welded
  first or the top split), a high top, locs and braids as strands, puff, bun, rows, a head tie in the top's colour, a
  bob. **Faces**: four a sex from their own eyes, brows, lips and lashes (scaled, lifted, arched) and his beard (full,
  none: the beard drawn in 6 mm as skin, a goatee, short); a bit each in the high byte of `aHair`, the face being the
  simulation's face modulo four. Eye whites are a region of their own (SCLERA 17, 0.36 grey): at WHITE they stared.
- **Levels.** Near: the model as it is plus the styles and faces (8,000 to 9,000 triangles in the mesh, 4,300 to 5,000
  drawn); middle and far by Blender's collapse decimation (`decimate_blender.py`, cached), each connected piece of one
  region on its own with a floor (24 / 12 triangles), so nothing small is taken to nothing: 1,000 to 1,180 and 230 to
  310 drawn. Occlusion baked as for the built people.
- **Runtime.** `Quality.peopleOwn` (Low 2, Medium 3, High and Ultra 4) after the built variants; `MAX_VARIANT` 16 on
  both sides. VK_OWN: no child is made of them, no build is put on them. With more than eight variants the groups'
  table in the snapshot header ran past float 128, where the horns' events are written: `H_EVENT` is 192 now
  (out.rs asserts it).

Checked in the game (`peopleshots.mjs --own=1 --variant=N`, new pose `beach-la`): the beach outfit at La beach, the
dress, his tee in a print, her braids and bun; Low and Medium load them (2 and 3), none of the beach variant away
from a beach. Cost (`lifeprof`, High, street life off -> on, 3 rounds x 240 frames, loaded machine): Makola +0.30 ms
with them, +0.40 without (`qset=peopleOwn:0`); La beach +0.10 and +0.10: no difference that shows. Draws: people 29
against 20 at Makola; GPU memory for street life 24.1 MB against 22.9. Download: people.bin 1.14 -> 1.95 MB (every
preset), people0.bin 1.78 -> 2.74 MB (High, Ultra). Not run: the bench flight; Ultra; a phone.

Not built: the library Kobina would like (faces, hairstyles and clothing shown in the editor's assets, edited in a
modal). Faces and styles are baked by the packer today; editing them live needs their numbers as uniforms (a face
slot's eye size, brows, lips, beard) and the clothing palettes passed to the simulation.

### The face library (18 Oct, later)

Kobina: "yes, build it, faces first". The Sketchfab people's faces are no longer baked four a sex: the pack gives
each sex one face kit (eyes, brows, lips, lashes, eyeliner; his four beards: full, goatee, short, and the beard drawn
in as skin), each vertex carrying its kind in the high byte of `aHair` and its offset from its own part's centre
where a built person keeps its move to a child's shape (`aChild`: these are never children). `src/npc/faces.ts` holds
the simulation's sixteen faces (men's 0 to 7, women's 8 to 15, the three older ones among them) as numbers: the eyes'
width, height, lift and iris colour; the brows' thickness, lift and arch; the lips' width, fullness and colour; his
beard, her liner and lashes. One uniform array (48 vec4, `uFace`) carries them to the people's vertex shader, which
shapes the face parts about their centres and shows the beard, liner and lashes a face has; the lips' and irises'
colours come from it too. The game reads the saved faces when street life starts (main.ts `loadFaces`).

In the editor: a **Faces** row under Street life (its Properties: the sixteen cards and "Open the face library"), the
same cards in the Assets panel's **People**, and the **face library** window (`src/editor/ui/FacesModal.tsx`, the
Blocks window's look): the cards at the left, the face large in the middle (its own small WebGL renderer, alive only
while the window is open: `src/editor/facePreview.ts` builds the two heads from people0.bin and shapes them on the CPU
by the same rule; drag to turn, wheel to come closer; the picture's skin, hairstyle and hair colour are the picture's
only), its controls at the right. A change is the Faces row's record (a face's numbers by m0..m7, f0..f7, only those
changed): it shows on everyone in the game with that face as it is made (checked: a man's goatee gone, eyes and brows
changed, in the game with the editor closed), an undo takes it back, Save writes `settings.faces`. The cards' pictures
are drawn again for the faces that changed.

Found on the way: the editor's whole UI went blank when the window's renderer was disposed with `forceContextLoss` and
React's development mode mounted it again on the same canvas (a lost context; three throws reading its precision).
The window's own canvas is never force-lost now, and a boundary keeps any fault in the window inside it. Also: the
snapshot's group byte (bits 6 and 7 the dog a person walks) could not hold sixteen variants' groups: it is 16 bits now
(out.rs), the dog's bits 8 and 9.

Cost (`lifeprof`, High, street life off -> on, 3 rounds x 240 frames): Makola +0.00 ms, La beach +0.10; GPU memory for
street life 23.95 MB (24.11 with four baked faces); people0.bin 2.74 -> 2.56 MB. The editor's window costs nothing in
the game: its renderer exists while it is open.

### The close level, the hair library and the clothing library (18 Oct, evening)

Kobina: "hair next, then clothing. also these models are low poly, can we add LODs so that, when the camera gets up
close with one, the triangle count increases and they look better?"

**Close level.** A fourth level for the Sketchfab people (`Quality.lifeClose`: Low and Medium 0, High 5 m, Ultra 7 m):
`lowpoly.loop()` is one step of Loop subdivision of every piece of the body, clothes, hair and beards (vertices in the
same place welded first; open edges kept where they are, so a beard still meets the cheek and a hem the skin); the eyes,
brows and lips stay as they are. About 16,000 to 18,000 triangles drawn a person (the near level 4,300 to 5,000), in
`people00.bin` (2.49 MB), fetched only where the field is above 0. The snapshot has four groups a variant now (near,
middle, far, close: `PED_LEVELS`), the simulation files a person whose variant has one (VK_CLOSE) there within the
radius (Cfg.ped_close), and the close level skins with the near level's program. Side by side at 1.4 m: the tee's
shoulders and chest round, the head rounder. Also: garments keep a 12 mm band of skin under their edges (the inside
showed at a neckline).

**Hair library** (`src/npc/hair.ts`, the people library's Hair tab, the Hair row under Street life): each of the sixteen
styles has a width, height, depth and (plaits, locs, the bob) length: the pack gives a hairstyle's vertices their place
from the head's centre (`aChild`, 2.5 mm steps) and a ramp (the vertex's spare byte, now `aRA.w`) that is 0 at the
hairline, so a style grows and its edge stays on the face; the shader scales by `uHair`. How common each style is goes to
the simulation (`set_hair_weights`, for everyone: the style ids are everyone's), and the four hair colours are uniforms
now (`uHairCol`, everyone's hair). Checked: an afro made wider and taller on a man in the game; with every man's weight
on the afro, 6 of 7 new men wore it (the other under a cap or a load, which an afro cannot sit under).

**Clothing library** (`src/npc/clothing.ts`, the Clothing tab, the Clothing row): the ten palettes (tops, bottoms,
dresses and cloth, shirts, suits, bags, trainers, leather shoes, flats, sandals) as swatches (click to change, right-click
to take out, + to add), sent to the simulation (`set_palette`); each outfit's how common and the share of its prints it
keeps (`set_outfits`, weighted pick), the beach's share at a beach, and the Sketchfab dress's skirt length (the skirt's
rings are kind 11 with their drop from the waist in `aChild`, 5 mm steps; `uSkirt`). Checked: a woman in the game in the
dress at 1.45 its length, in the edited greens, no print. The people built here have no picture in the library (the
preview draws the Sketchfab people only).

Found: men's locs (strand kind 10) fell into the beards' branch of the face test and were hidden under a full beard; the
face test is kinds 4 to 9 only now.

Cost: not measured this time. The machine was loaded (load 7 to 12, other sessions' browsers): two lifeprof runs with
and without the close level had 3 to 4 ms of spread in the off frames. GPU memory for street life 24.0 -> 26.4 MB with
the close level. The libraries cost the game nothing a frame (uniforms; a few numbers to the worker on a change).

### The face editor: the head's shape, the nose, the chin, the mouth (18 Oct, night)

Kobina, after the libraries were committed (25023a9): "the settings panel can use some improvement in organisation ...
use the same components used in the properties dock tab like panel groups", and to add face shapes (his reference: oval,
round, square, heart, diamond, rectangle, triangle, inverted triangle), head width and height, the nose (shape, height,
top width, bottom width), the chin (height, width, protrusion, type: his reference's thirteen) and more lip settings
(the philtrum's height and width, the cupid's bow, the oral commissures).

**How.** The Sketchfab heads are 430 to 450 vertices of skin; between the nose and the lip there is one row. So the head
is not remodelled: its vertices are moved by smooth fields in the people's vertex shader, laid out from the head's
landmarks (`lowpoly.landmarks`: the eyes' and mouth's heights, the lips' edges and width, the nose's tip, subnasale,
nasion and wings, the pogonion, menton and mentolabial sulcus, the ears' depth, the jaw's corner, the crown; found on the
face's middle line and its outline, the man's from his face with the beard drawn in), packed in people.json (`heads`).
The fields (`src/npc/headMorph.ts`, one GLSL source the game and the editor's preview both include): the head's size
(wider from the middle, taller from the chin, a head load lifted with the crown); the face's width at the forehead,
cheekbones and jaw and the jaw's lower corners (only in front of the ears and above the jaw line, so the neck keeps its
shape); the lower face's length; the nose from its root to its wings (length, root and wing widths, bridge, hump, tip
lift and protrusion); the chin below the sulcus (height, width, protrusion; pointed or square, double, fleshy, crooked);
the mouth (moved by the philtrum's height; the cupid's bow, its peaks under the philtrum's columns; the corners). The
face parts, the hair, the beards and what is carried are moved by the same fields at their own places, so they stay on
the skin. The normal goes through the field (its gradient by differences: four evaluations a vertex). What is finer than
the close level's 5 to 7 mm spacing, the philtrum's groove and a cleft chin, is a height drawn per pixel (Mikkelsen's
bump on the rest position, `headBump`); as vertices they were smudges. Tuned first with a Python copy of the fields on
the meshes (scratch only), then ported; pictures of both agree.

A face's numbers grew from 12 to 40: the shader reads them from a 10 x 16 float texture (`faceTexture`, 2.5 kB) instead
of the 48-vec4 uniform array, which at 160 vec4 would have neared WebGL2's guaranteed 256 vertex uniforms on a phone.
Every vertex of a Sketchfab person carries the top bit of `aHair` (`OWN_BIT`), which the shader masks off the kind; the
far level and the cast shadow have no fields. `Quality.faceShapes`: Low 1 (the fields), Medium to Ultra 2 (and the
grooves); 0 is the heads as made.

The sixteen faces now come with a shape, a nose and a chin of the lists each (the men's noses mostly broad, flat and
Nubian), a philtrum 1 to 2.5 mm longer than the model's (its upper lip starts 5 to 8 mm under the nose), a groove and a bow; the
older faces' corners a little down.

**The window.** Its Faces tab's controls are the Properties' panel groups now: **Head** (Shape: the shape list, which
sets forehead, cheekbones, jaw, jaw corners and length; Size: width, height), **Features** (Eyes, Brows, Nose: its shape
list and height, top and bottom width, and Profile: bridge, hump, tip lift, tip protrusion; Lips: width, fullness,
colour, and Philtrum: height, width, depth; Cupid's bow; Corners: lift, depth; Chin: its type list, height, width,
protrusion), and **Beard** or **Make-up**. The Hair and Clothing tabs got the same bands (This style / Everyone's hair;
This outfit / Everyone's clothes). The picture is the close level now (people00.bin), shaped by the game's GLSL; closer
in, its middle comes down to the nose.

**Found and fixed: a clean-shaven man's face had a seam.** His lower face is his beard drawn in 6 mm as skin; it kept the
beard's outer normals, the close level gave it normals of its own, and its occlusion was a group apart from the body: a
hard line across the cheeks and a darker chin. Its normals are now its drawn-in shape's, welded to the face's where they
meet; it is shaded with the body; it is drawn in along normals welded down the middle (the model's halves had split
normals, and pushed apart they left a crease down the chin) and over 3 cm from its edge on a smooth ramp (a ramp with a
corner showed as a ridge).

Checked: in the editor (the man made square with a broad nose, a cleft chin, a deep philtrum and a marked bow; the woman
heart-shaped, upturned nose, pointed chin, mouth lower), no console errors, undo back to as it came; in the game, the
beach's woman at the close level at 1.5 m before and after `setFace` (wider head, narrower jaw, upturned nose, lower
mouth with raised corners, her braids moved with her head). People files unchanged in size (1.95 / 2.57 / 2.49 MB).

Cost (`lifeprof`, High, 1920 x 1080, street life off -> on, 3 rounds x 240 frames, uncapped; load 5.7 at the start,
10.5 at the end): with the shapes and grooves (High as set) La beach +0.20 ms, Makola +0.30, people-zoom +0.20; with
`qset=faceShapes:0` +0.20, +0.70 (off spread 2.2 ms), +0.20; with `qset=lifeClose:0` +0.20, +0.40, +0.10 (off spread 2.9).
No difference the machine could resolve: the frame was the main thread's (`cpu` 8.3 to 10.5 ms of an 8.5 to 10 ms
interval), so the vertex and pixel work hides under it here. Draws and triangles unchanged by the shapes (Makola 361 /
4.26 M with, 362 / 4.27 M without). GPU memory +2.5 kB (the faces' texture). Files the same sizes. Not measured: a
GPU-bound frame (a quiet machine, a slower GPU), Low and Medium, a phone.

### Bald by default, the hair bolted on, the seams gone (18 Oct, late)

Kobina: "add padding to the setting panel; let's add forehead settings; then let's upgrade the hair ... the part the
hairs join the face is messed up (especially visible when you set male facial hair to none) ... remove the default
hairs that come with the models, making them bald by default; smoothen out where the hairs (face + head) join the face
... then we can bolt on head and face hair ... hair that looks like hair up close and degrades the farther the camera
is", and, with two crops of the prototype's pictures: "don't forget to remove the cheek, jawline, chin area seams".

- **Panel**: the library's controls are the dock's panel body (`<Panel body>`) with 12/14 px round them.
- **Forehead** (`headMorph.ts`, a texel more a face): height above the brows (the crown and what it carries with it),
  slope, brow ridge, fullness; the men's faces come with a little ridge and slope. The face's numbers are 48 now (the
  beard's hair length and density are among them).
- **Bald** (`lowpoly.head_skin`): the cap of hair (the model's cranium) drawn in 12 mm as skin, his beard 6 mm as skin
  (`scalp`, `shaven`), both in the body's skin, so the close level subdivides them with the face as one piece. Then a band
  2.5 cm either side of where they meet the face smoothed (Taubin), the face's own vertices in it too: the beard and the
  cap rose steeply from the face at their edges, and drawn in kept that rise as the ridges round the cheek and the jaw
  that Kobina circled. The cap moves as its scalp did, so every hairstyle's edge stays on the face. The face keeps the
  model's normals (they hide a crease down its middle); the scalp, his lower face and the moved band take theirs from
  their shape, welded where they meet. His lower face's normals are smoothed by distance (6 mm): it is the beard's keel
  drawn in, and with a light from one side half his chin was lit and half dark along a line. The baked occlusion is
  smoothed over the head's skin, its halves as one (blotchy at the close level, and not the same either side of the
  middle). Prototype tried and dropped: subdividing his beard before drawing it in (its new edge points broke the seam),
  pushing his chin forward (no change to the light).
- **The hair bolted on**: each hairstyle (as before, made from the cap) and each beard (now layers over his drawn-in face,
  lifted 2.5 / 2.5 / 0.8 mm for full, goatee and short, each coming down to the skin at its own edge, so a goatee's
  edge is no longer 6 mm proud) is a surface whose colour, shading, roughness, sheen and grain become the skin's at its
  edge (`lCover` from the ramp; in lowpoly its normals and occlusion the skin's under it there): the hairline is soft,
  and where it touches the skin it cannot be told from it (pale facets at the temple were the shading rules differing).
  Over it, within the close level's reach, layers of hairs (`src/npc/hairShell.ts`, `Quality.hairShells`: High 12,
  Ultra 16, Low and Medium 0): one instanced draw a variant, an instance a layer of a person, out along the head-shaped
  normal by the style's hair length (`hair.ts`: length, density, curl, editable in the Hair tab; a fade shorter low on
  the sides; his beard's from his face), fewer with distance (all within 1.5 m, half at 3 m, a quarter beyond), each
  pixel kept only if it falls on a hair (coils that wind as they rise, taper, uneven tips, fewer at the hairline, darker
  at the root; no finer than 1.6 pixels, so they do not shimmer). Plaits and locs have a twist painted along them.
  The editor's picture draws sixteen layers by the same GLSL.
- **LOD**: the plain colour (far), the surface (middle), the surface with its grain (near, to 13 m on High), layers at
  the close level, 12 within 1.5 m down to 3 at 5 m (High).

Reshaped on the budget: the first build had layers at the near level too (a third as many) and the close level's own
hair (10,000 triangles a variant, all styles'): at the people close-up, triangles 4.40 -> 5.12 M with them (+16%, over
High's +5% for one feature at the densest point). Now only the close level has layers, drawn from the near level's hair
(2,500 triangles a variant): the close-up 4.42 M without, 4.39 / 4.41 M with (two runs); La beach 2.52 -> 2.53 / 2.67
(the second with several Sketchfab people within 5 m: about 30,000 triangles each). At 5 to 13 m a hair is less than a
pixel deep: no layers there.

Cost (`lifeprof`, High, 1920 x 1080, 3 rounds x 240 frames): not resolvable. The machine's load was 18 to 24 (other
sessions' browsers), every frame 17.5 to 20 ms and the main thread's (`cpu` the whole interval); street life on - off was
-0.2 to +0.4 ms with and without layers alike. Draws +1 a variant with a person within reach. Pack sizes: the near level
2.57 -> 2.59 MB, the close level 2.49 -> 2.57 (the scalp). Not measured: a quiet machine, a GPU-bound frame, Ultra.
Checked in the editor (every style, beards on and off, a neutral face, no console errors) and in the game (the beach's
woman and a man with locs at 1.5 m, the close level).

### The face's features again, against Kobina's references (18 Oct, night)

Kobina: "looks like you broke the default appearance ... the lips and eyes are detached such that, making them small
leaves spaces around them ... now the chin is completely broken ... they look like upside down pyramids ... changing the
values don't change much ... look at the facial feature references I attached earlier and fix them. also break the
facial features settings groups into panel groups."

What was wrong, found with `tools/npc/facesheet.html` (new: the editor's preview in a grid, any faces, settings and
angles, without the game; `node tools/npc/facesheet.mjs out.jpg '<cells>' cols`, about 2 s a sheet):
- The defaults: every face had been given a shape, a nose and a chin from the lists, and the lists were crude. With all
  of it neutral the faces were as Kobina liked them. The sixteen are as made again (their eyes, brows, lips, beards and
  make-up their own).
- Narrowing the jaw scaled the lower face's width by height in a straight taper: from the ear to the chin a V.
- His chin: a smoothing pass meant to round the drawn-in beard's keel shrank the chin. Removed.
- The eyes and lips were resized about their own centres alone; the face has holes for them.

Now:
- **The jaw line** is a curve, half width c + (w - c)(1 - t^n)^(1/n) from the mouth's height (t 0) to the menton (t 1),
  fitted to each head as made from a front silhouette of its face (`lowpoly._outline`: the man n 1.6, chin 8 mm; the
  woman n 1.2, chin 6 mm, the V she was modelled with). Jaw sets w, Chin width sets c, Jaw corners bend n (towards 1
  square: n + 0.9; towards -1 a point); the width scale is target over model at each height, capped 0.75 to 1.3 (her
  V-shaped jaw made square bulged and folded at 1.45), handed over from the widths above across 2.6 cm, and under the
  jaw line a point takes the scale of the jaw line above it (a smooth max over 1 cm: the kink of a plain max showed as a
  crease), so the underside stays on the jaw (taken at its own height it tore away from it). The fades that keep the neck
  and the back of the head out now lie below the jaw line (10 cm, the top of the neck widening with a wide jaw) and
  behind the ears (inside them the jaw was only partly moved: a crease at mouth height). The jaw corners' pull downwards
  is gone (a lump under a square jaw).
- **The eyes and lips** are fields over the head: each eye's width and height about its centre (lowpoly landmarks: an
  eye's centre and half sizes), raised; the lips' width and fullness about the mouth's middle, the lips pushed out as
  they fill; the skin round them going with them out to 2.3 and 2.6 times their size. The shader no longer moves those
  parts alone (only with Quality.faceShapes 0); the brows are as before.
- **The presets** redone: the eight shapes set forehead, cheekbones, jaw, jaw corners, length and chin width; the
  thirteen chins with ranges that show (height 0.6 to 1.5, width 0.4 to 2.2, protrusion -8 to 8 mm). The nose's base
  falls off over 1.6 cm and the bridge's middle over 1.2 cm (creases under wide nostrils, between the eyes on a flat
  bridge).
- **The panel**: Head (Shape, Forehead, Size), Eyes, Brows, Nose (Shape, Profile), Lips (Lips, Philtrum, Cupid's bow,
  Corners), Chin, Beard or Make-up: a panel group each.

Landmarks are eight vec4 a head now (people.json `heads`, 32 numbers). Checked with face sheets (eyes and lips at their
limits, the eight shapes and the thirteen chins on both heads, front, three-quarter and side, the noses) and in the
editor (the window, no console errors). Cost: the same vertex fields, a few more operations a head vertex; not measured.

Kobina then: "the male chin is still pointy". His chin of skin is his beard drawn in, and the beard's chin was narrow:
its sides fell 19 mm back within 2.5 cm of the middle and its bottom closed to a V, sloping back from the lower lip.
`lowpoly._chin` (before the head's seam band is smoothed, so the beards' layers, made from his drawn-in face, follow):
wider by 1.55 at its bottom, less upwards to nothing by the lower lip and less outwards to nothing at 4.8 cm (a U from
the front), its pad 4 mm forward 1.9 cm under the lower lip, the sides of its bottom 3 mm down; nothing moves at its own
edges (the lips' hole, where it meets the face). Tried and dropped: filling the sides of the keel (it left the middle a
groove), a parabola across it through the middle (the sections were already round: it was the width). Checked on face
sheets: no beard front, three-quarter and side, each beard, two other men's faces.

Committed on Kobina's word as 97cc8e7. Then: "add temple width settings, make -3 the min nose lift, make the default
chin protrusion 6 and the max 14 and add lips protrusion. move the jaw, jaw corners, chin width in head group to chin".
- **Temple width** (`templeW`, a face's texel 11 z): the head's sides beside and above the eyes, from just outside an
  eye's outer corner (at its centre's height + 2.8 cm, 2.4 cm either way), so the eyes and the brows stay; the shapes
  set it too (heart and inverted triangle wider, diamond and triangle narrower).
- **Lip protrusion** (`lipOut`, texel 11 w, -4 to 6 mm): the mouth forward or back, the skin round it with it.
- **Nose tip lift** from -3 (a tip turned well down) to 1.
- **Chin protrusion** 6 mm as standard (the chin list's first entry is Standard now, the others 6 mm further out than
  before: weak 0, protruding 12), up to 14.
- **The panel**: Head's Shape is shape, forehead width, temple width, cheekbones, length; the Chin group has Jaw (jaw
  width, jaw corners) and Chin (type, chin width, chin height, protrusion). There is one chin width: it was in both.
Checked on face sheets (both heads, each setting at its limits) and in the editor's window.

### The hair redone from Kobina's references (19 Oct 2026)

Committed the temple width etc. as d53cb90. Kobina then: "add temple fullness control ... then let's fix the hair":
hide the hair when editing a face (a switch to show it); laid hair for the women and cornrows (his references: 4C hair
brushed flat into a ponytail, straight-back cornrows into a bun); box braids redone (his sculpts: braids lying on the
head from the crown, hanging to the shoulder blades); the bob gone; locs redone (thick locs standing on top of faded
sides); the men's front hairline "is for women": a barber's line-up and a real fade (his two references).

- **Temple fullness** (`templeFull`, a face's texel 12 x, -5 to 5 mm; HEAD_TEXELS 10, FACE_VEC4 13): a mound about
  4 cm across in the hollow behind the eye socket's outer rim and above the cheekbone, out along the head's side.
- **The face library's picture** is bald unless "Show hair" is ticked (PreviewLook.bald; kept while the window moves
  from face to face); a beard stays, being the face's.
- **tools/npc/people/lowhair.py** (new): the Sketchfab people's sixteen styles, out of lowpoly.py. Each is a surface
  over the bald head and what each level adds of its own (`hairstyles` -> name, surface, {level: parts}); person()
  smooths and decimates the surfaces as before and takes the levels' own parts as they are.
  - The men's surfaces are the bald head (the scalp and the face's skin by the temples, never the ears) inside `LINEUP`
    (height by angle round the head: straight across the brow at 1.716, a square corner at 36 degrees, down and back to
    the sideburn at 62, its foot at 1.613, up the ear's front, over it, behind it to the nape), reaching 4 mm past it,
    lifted by the style's depth. Their edge is at most 1.2 mm off the skin (lying on it, it flickered; a high top's edge
    1.5 cm off showed the sky under it). The line itself is drawn per pixel (src/npc/hairLook.ts hairLine: as sharp as a
    pixel, from the line's gradient and the rest place's screen derivatives).
  - Fade (a curly top, 2.4 cm and clumpy, over sides faded to the skin), high top and locs (a taper) have a fade:
    hairFade, the hair thinning from the line + start up the fade's height (fade: 6 mm, 6 cm), from just past the
    temple's corner round to the back; drawn as 0.8 mm dots that become their mean below a pixel; the hair's layers
    shorter and fewer down it (by the square of the density: with the layers as long and as many, the back was solid).
  - Locs: 30 on top from the hairline to the crown, about 15 mm thick (thicker and thinner along each, a round tip),
    5 to 8 cm, up out of the head and over each its own way, the front ones over the brow; 7 sides x 9 rings up close,
    22 of them 4 x 2 near, 14 of them 3 x 1 at the middle level, none far.
  - The women's flat styles are lifted off the bald scalp (drawn in from the cap with a sharper edge than the scalp's,
    they went under it near the hairline and the skin showed as wide partings and a patch at the temple).
  - Box braids: rows from the crown drawn on the head (K_BOXES, 6 mm over the scalp); 44 braids from the temples round
    the back, each lying on the head 3.5 cm and then hanging (`hang`: straight down, or sliding over the skin and the
    model's own clothes 1.6 cm off them, those from in front of the ear in front of the shoulder, the rest behind;
    without the clothes they rested on her arms, she has no skin under her top) to about 1.245 m; up close tubes
    (5 sides, a ring each 2 cm, tapered tips) with a sheet of them inside (the tubes alone were a cage); near, middle
    and far a sheet through every 3, 6 and 11 braids (7, 4, 3 rings), two faces 8 mm apart closed beside the face, its
    foot in points. What hangs goes with the neck and the chest lower down (`hanging_weights`), not the head alone. A
    braid's coordinates round it (or braids across a sheet) and along it ride in the vertex's `opt` and ramp bytes
    (pack_models.py; the shader skips the optional-part test for them, and the head load's check does too).
  - Cornrows: 5.5 mm over the scalp, edge 7 mm, rows from the brow back to a bun at the nape drawn on it.
  - Laid (the bob's place, 15): 2.5 mm over the scalp, edge 5 mm, gelled lines combed to the tie; a ponytail lofted from
    the back of the crown (2.2 cm at the tie, 7.5 at its fullest, 25 cm, lumpy, 62% as deep as wide), resting on the
    head, the neck and the back (it stood 4 cm off the neck hanging from the bulge of the head), and a band.
  - Puff and bun: their slicked part gelled towards the puff or the bun.
  - Middle and far levels: a style's surface and a beard stand 3 and 6 mm further out and are hair to their edge (the
    scalp and the hair taken down each their own way, the skin came through; nearly every vertex of the far level's is
    on its edge, where the colour is the skin's: far heads were bald).
- **src/npc/hairLook.ts** (new; the game's and the preview's GLSL): kinds by the high byte (10 loc, 12 braid, 13 sheet,
  14 gelled, 15 cornrows, 16 braids on the head, 17 ponytail); `hairPixel` gives how much is hair, a shade, a roughness
  and a shine factor and a relief (three evaluations where there is relief) for `hairBump`. Plaits: lobes from either
  edge in turn leaning back to the middle; every pattern fades to its mean before it is finer than a pixel. Per style
  `uHairLook` (hair.ts LOOKS: lined up, the fade's start and height, the grain); per style its poles (people.json
  `hair`). A hair surface's pixel takes the skin's shade where it is not hair (else the margin past the line was a dark
  band).
- hair.ts: 15 is "laid", 12 "cornrows"; HANGS 11 and 15; no FADES. The hair's layers skip kinds 12 to 16 (assets.ts
  shellGeometry) and stop at a lined-up hairline per pixel. The built people's 15 is the sleek crop with the bun
  (build.py); hair.py's bob is no longer worn. tools/npc/facesheet.mjs takes `--level=0|1|2|3`.

Checked on face sheets (every style front, three-quarter and back on both heads; close-ups of the line, the fade, locs,
braids, cornrows, laid; the four levels), in the editor's window (bald as it opens, Show hair, the hair tab; no errors)
and in the game at La beach on High (a woman in braids at 1.5 and 8 m; no console errors).

Perf: the Sketchfab people's hair
Scales with: the people at each level (near within 13 / 20 m on High / Ultra, close within 5 / 7 m); per pixel the
hairstyles' pixels of those at the near and close levels.
Triangles (a variant's mesh, all eight styles; hair only), near / middle / far / close:
  women 2,760 / 1,227 / 323 / 11,040 -> 3,314 / 1,430 / 412 / 20,982 (box braids up close 10,358)
  men 2,142 / 956 / 250 / 8,568 -> 3,136 / 1,340 / 288 / 13,886 (locs near 1,008, close 5,374)
  vertices near: the man 4,584 -> 5,732, the woman 5,088 -> 5,522
  hair layers' triangles a person: the man 2,558 -> 3,552, the woman 2,516 -> 1,388
Download: people.bin 1.96 -> 2.00 MB, people0.bin 2.59 -> 2.63 MB, people00.bin (close, High and Ultra only) 2.57 ->
  3.47 MB.
Frame, A/B (two production builds served to their pages from disk, d53cb90's hair with the old pack against this;
uncapped interval, street life on minus off, median over rounds, M3 Pro, 1920 x 1080, High):
  art-faces (people within the close level), 4 rounds at load 5: 0.24 -> 0.28 ms (rounds spread +-0.2 ms: no
    measurable change)
  people-zoom 2 rounds: 0.21 / -0.07 -> -0.08 / 0.31 ms; beach-la 2 rounds: 1.50 (at load 18) / 0.13 -> 0.04 / 0.14 ms
    (noise)
Not measured: Ultra; other hardware; the bench flight (the hair is a street-level change: it is not on the flight).

### Hand-editing the hair; no skin at its edges; brows and lashes (19 Oct 2026)

Kobina: "add hair control tools so I can hand edit the hair: fit (vertical and horizontal circles for scaling),
hairline shape path for the men (what you did is not great). I see some skin attachments on the edges of the hair:
remove them (or make them transparent). I should be able to apply head shape to hair scalp shape. If the hair style
has multiple pieces, I should be able to select them and reposition them. Let's make the eye brows look like eye brows
and lashes look like lashes for the women and copy same for the men."

- **No skin at the edges.** A hairstyle's surface came down to the skin at its edge with the skin's colour, shaded
  apart from it (a lighter band at the ears, a flap at the temple). Now the Sketchfab people's hairstyles' surfaces,
  beards, brows and lashes are a draw of their own a variant a level (assets.ts cutGeometry, the same vertices, its own
  index; life.ts `pedcut`), whose material (materials.ts `cut`) cuts away what of them is not hair (hairLook.ts
  hairCut, against a threshold dithered over the screen: a natural hairline ends ragged, a lined-up one sharp). The
  body's draw cuts nothing, so its pixels keep their early depth test. The far level, which has no art, cuts by the
  vertex.
- **Hair keeps to the head's shape.** A surface's and a beard's height over the bald head (lowpoly.py person: the
  distance to the head's skin sown every 1.5 mm, in `opt` in quarter millimetres) lets the shader lay the face library's
  head shape at the place under it (materials.ts, facePreview.ts: headMorphN at position - normal x height), so it
  moves as the scalp does.
- **The men's hairline is a path** (hair.ts LINE_DEFAULT, twelve knots, settings.hair `line`; hairLook.ts uHairLine).
  The surface under it reaches LINE_MIN (lowhair.py: across the brow to 1.2 cm over the brows, the temples to the eyes,
  the sideburns to the ears' middle) and is cut away past the line.
- **Pieces** (lowhair.py K_PIECE 18 for buns, puffs and a ponytail's band; locs and a ponytail; the braids are piece
  1): an id each in the ramp byte, their middles in people.json `hair.*.pieces`; moved and sized by hair.ts (a 64 x 16
  float texture: a style a row, a piece's move and size, then its middle; settings.hair `k<slot>`), applied in the
  vertex shader before the head's shape (hairPiece).
- **The picture's tools** (facePreview.ts FaceStage tool and hooks; the window's Turn / Fit / Hairline / Pieces):
  Fit draws a ring across the hair at the head's middle (handles at the sides for width, front and back for depth) and
  one up and down it (its top for height, its foot for length where it hangs); Hairline draws the path on the bald head
  (the side facing the camera) with its knots, dragged where wanted (the two sides together, kept in order, above
  LINE_MIN); Pieces picks the piece under the pointer and drags it in the view's plane, the panel sizes it. A drag shows
  as it goes (hair.ts state alone) and is one undo step when let go (setDataStep).
- **Brows** (lowhair.py brows, K_BROWS 2): a patch of the level's own skin round each brow, 0.35 mm over it, with
  where along and across the model's brow it is (`opt`, `pad`); drawn per pixel (hairLook.ts hairBrow) from the face's
  thickness, lift and arch: the model's brow's outline (0.85 its slab's height), a soft inner end, a tail to a point;
  strokes rising at the inner end and lying along it towards the tail; their mean, thinner at the edges, past a pixel.
  The model's slab brows are gone.
- **Lashes** (lowhair.py lashes, K_LASHES 4): strips along each lid from the rim of the face's hole for the eye (upper
  1 cm, lower 4 mm), out and up (or down), both faces; 36 lashes a lid per pixel (hairLook.ts hairLash), leaning out to
  the outer corner, tapered, longest past the middle. Everyone has them; "Long lashes" (the old Lashes flag) makes them
  longer and thicker. The woman's model's lash strip is gone; the man now has lashes.

Checked: face sheets (brows and lashes at three distances, both sexes; hair edges at the ears and temples; strongly
reshaped heads with five styles), the editor (each tool: fit dragged, hairline knot dragged, a loc picked and moved;
each kept and undoable; no errors), the game at La beach (a woman in braids, a man with locs and a beard, close and
near; no console errors).

Perf (the hair's two rounds together against d53cb90, the A/B harness above):
Triangles, near: the man's mesh (all styles) 7,898 -> 8,472 (brows and lashes +238, the surfaces down to LINE_MIN
  +42 a style), the woman's +146; close +600 to +1,400; middle +150 (the man's).
Draws: the cut draw, a Sketchfab variant a level with people: at most 16 more (4 variants x 4 levels); +3 at the poses.
Frame (street life on - off, M3 Pro, 1920 x 1080, High; two of the four rounds were at machine load 16 to 20 ms frames):
  art-faces quiet rounds 0.48 / 2.85 -> 0.14 / 0.16 ms; people-zoom 0.03 / 0.29 -> 0.34 / 0.23 ms: no measurable change.
Download: people00.bin 3.47 -> 3.53 MB, people0.bin 2.63 -> 2.66 MB.
Not measured: Ultra, other hardware, the bench flight.

### The game's player in the street (25 Oct 2026, from the game's traffic session)

Additive, and inert while the game is off (no obstacles: `gm.n == 0` skips every new branch). `wasm/accra-sim/src/
game.rs` takes the game's obstacles before each step (the player's vehicle or the player on foot, the game's other
vehicles and its people down: `game_obs_ptr`, `game_set`) and writes after it the vehicles (moving and parked) within
60 m of the player and the people within 40 m (`game_near_ptr`); `game_take_vehicle` removes a vehicle or a parked car
for good, `game_take_person` holds a person (`ped.rs PF_GAME`: not stepped, not drawn) until `game_give_person`. Hooks:
`veh.rs` (a hold for an obstacle ahead along the path, a lane change round one standing, a horn when braking hard for
one; `boxes_meet`, `pose`, `remove_vehicle` now `pub(crate)`), `ped.rs` (`vehicle_reach` also clears the obstacles),
`out.rs` (held people skipped), `lib.rs` (`gm`, the near list before `write_out`). The worker side is
`src/workers/sim.worker.ts` (a `link` message: a MessagePort and a shared block, src/game/link.ts) and
`life.ts` (`link`, `hideAt`: the record of what the game took sunk until the next snapshot). Check:
`cargo run --release --example gamecheck -- /tmp/traffic.raw`. Numbers: docs/worklog/game-session.md.

### People keeping out of each other's way, and vehicles holding for anyone in their path (25 Oct 2026, the game's traffic session)

Kobina, passed on by the game session: "humans walking through humans and cars", "cars passing through cars and humans".
`wasm/accra-sim/src/crowd.rs` (new): everyone in a hashed grid of 4 m cells each step; whoever is on the move looks
2.4 m ahead and moves over across their way from anyone in it (head-on, both to the right), within their sidewalk's
band (a road without one: no further out into it, over onto the verge); anyone closer than 0.6 m to another is eased
apart; anyone inside a vehicle's body (the vehicles' grid of the last step) steps out by its nearest side. The offset
is eased (1.2 m/s, 2.5 out of a vehicle) and drifts back over a second. Hooks: `ped.rs` step_peds (the grid built
first; the offset added to the target in each state; waiting people kept back from the road), step_area (pausing at a
wander point apart, walking round others); `veh.rs` a hold for anyone of the crowd in a vehicle's short path, its body
exactly (crowd_in_path: what the edge lists miss, a person waiting at a corner its turn cuts), and, with the game on,
going round a stopped game car on a road of one lane each way (game.rs game_round). Checks:
`cargo run --release --example crowdcheck -- /tmp/traffic.raw [x y]` (people inside each other, people inside a
vehicle, by state), trafficcheck as before.

Makola (crowdcheck, 300 s, 700 vehicles, 600 people, sampled twice a second): people inside each other 7,462 samples
(2,365 pairs) -> 757 (497); walking/walking 5,418 -> 587, waiting/waiting 855 -> 78, pausing/pausing 628 -> 0; people
inside a vehicle 284 (102 pairs) -> 74 (44 pairs, all with the vehicle standing). Circle (trafficcheck, drift 8 m/s):
people inside a vehicle 81 (76 with it moving, 44 pairs) -> 40 (7 moving, 26 pairs); vehicles driven into another 69
(27 pairs) -> 74 (36 pairs): unchanged within the run's spread (the junction rules are this session's, untouched);
rings of waiting 9 / 81 ring-seconds -> 5 / 58. The step: 0.31 -> 0.50 ms median at those caps (native, a loaded
machine; the in-game caps are lower). What is left of people inside vehicles: walking or crossing into one standing
for someone (42 + 21 of the 74).
