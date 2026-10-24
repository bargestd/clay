# Street lights and traffic signals session

## 21 Oct 2026: proper street lights and traffic lights on High and Ultra, placeable, joining the signals

Kobina, with six reference pictures (two street-light styles, solar ones, a mast over the road in Accra, a corner post
with clustered heads): "replace all street lights and traffic lights to proper ones. the ones we have look toyish and
only good for low-medium but not high. most of the street lights I've checked are also facing the wrong side (pointing
in alignment to the road instead of across)." Street lights: two styles (curved and angled straight bars), one or two
lights, orange by default or white (the angled one's default). Traffic lights: over the road (2 to 4 sets) and road
corner (1 to 4), working with the signal system. Round poles, painted metal (green signals, white street lights). High
and Ultra; placeable and customisable in the Properties dock; a placed traffic light joins the signals and vehicles
obey it. Perf rules as always.

### What was wrong with the facing

The pipeline (roads.py furniture) gives an OSM-mapped lamp (variant 1) heading 0, north, whatever its road, and a
double on a median the road's own direction (`atan2(tx, ty)`), so its two arms ran along the road. The stage's own
singles were right (they face their road). Fixed in the road worker where each chunk's furniture is decoded
(src/gen/roads.ts `lampLook`): a mapped lamp is turned to the nearest carriageway centre line (the wear axes, line
kind 40, which every pack has), a double whose arms run along its road is turned across it. Every preset gets it
(Low and Medium's old lamps face right too). The same pass picks each lamp's look from its road's seed, so a road's
lamps match: curved or angled (a double is more often curved, a single more often angled), white on an angled or solar
one, else sodium orange. roads.py itself still writes the old headings; the worker corrects them, so a rebake changes
nothing. (Moving the correction into roads.py is the right place in the end; it needs a roads + pack run.)

### Built

- `src/render/kit/poles.ts`: the models in the props kit (painted sheet steel scan, its paint tinted; galvanised
  fittings; concrete plinth): street light (curved: arms springing just under the pole's top and sweeping up to a long
  flat paddle luminaire; angled: straight arms raked 19 degrees, a gusset each, a slim LED head with fins), 1 or 2
  arms, optional solar panel (and battery box), near and far levels; signal pole (mast with tie rod and an arm for 2 to
  4 heads 2.2 m apart, arm at 6.6 m; corner post 3.7 m); signal head (black housing, three lenses, visors, black
  backplate edged white; hung from an arm or on a post bracket; a far level of 150 triangles). Lenses carry their kind
  in the vertex metal byte. Kobina, later the same day: "the over traffic lights should be made of galvanised steel
  look": the masts are bare galvanised steel now; the corner posts stay green.
- `src/render/kit/streetMaterial.ts`: the kit material plus one instance vec4: a lamp's colour (dark by day, lit at
  night), or a head's approach timing, the lit lens worked out in the vertex shader from the signals' clock exactly as
  signalHeads.ts does. One program (`propskit-street`) for all of it, warmed at load.
- `src/render/streetLights.ts`: the city's lamps (Props hands it each chunk's furniture: `props.lights`) and placed
  ones, one InstancedMesh per archetype (style x arms x solar) per level, re-sorted into near/far when chunks change or
  the camera has moved 25 m. Near within `Quality.streetPoles` m (High 140, Ultra 220), shadows with the props.
- `src/traffic/signalPoles.ts`: High and Ultra's signals. Builds poles from the sites' heads: a mast head becomes a
  mast with its approach's lanes (2 to 4) as sets, posts within 2.5 m become one post with their heads round it; a
  placed light's own sets and post grouping come through `SignalHead.sets` / `.pole`. Gathered within signalRadius
  every 60 m as signalHeads.ts was. Rebuilt when `Signals.version` changes.
- `src/traffic/signals.ts`: sites can be added and removed while running (`addSite`, `removeSite` keeps indices,
  `touch`, `version`). `signalHeads.ts` (Low/Medium) rebuilds on a version change.
- `wasm/accra-sim/src/placed.rs`: `signal_probe(x, y, reach)` (the junction nearest: its node cluster, every road
  entering from outside with its stop line where vehicles already wait, `nrad`; or with no junction, the road both ways
  3 m short of the point, a crossing), `signal_set(des, stops, timing)` (appends approach timing, sets `esig`/`esigs`;
  never overrides traffic.bin's), `signal_clear`. `Graph.appr_city` marks the city's approaches. Vehicles (veh.rs) and
  people (ped.rs) obey them as any signal.
- `src/traffic/simSignals.ts` (the worker's side: sigProbe / sigSet / sigClear messages; life.ts attaches its worker
  when the lane graph is in) and `src/traffic/placedPoles.ts` (world.json `poles`: lamps go to Props as chunk -1; a
  traffic light joins the site it stands at (city's or placed, within r + 20 m), else a site is made from the probe,
  staged by axis like roads.py (green by lanes 24/30/38 s, a single axis gets the 14 s pedestrian stage), timed into
  the simulation; without street life a site of its own heads' approaches, remade from the lane graph when the
  simulation attaches. Each head picks the approach coming towards it).
- Editor: `src/editor/modules/poles.tsx` (Street Light and Traffic Light tools in the Roads group; a new light faces the
  road nearest: a lamp's arm over it, a signal facing the traffic on its side, right-hand traffic; move on the ground,
  turn with the gizmo's ring; Layers group "Street lights and signals"), `src/editor/panels/pole.tsx` (bracket, lights,
  lamps colour, solar, facing; kind, heads, each corner head's facing, what it joined). Seams: Clay's types.ts (kind
  `pole`, tools), placement.ts, Toolbar.tsx ROAD_GROUP; icons drawn in lucide's manner (icons.tsx).
- `Quality.streetPoles` (Low 0, Medium 0, High 140, Ultra 220; `?poles=0|1`, `?qset=streetPoles:`).

### Checks

- `cargo run --release --example sigcheck -- <traffic.raw> x y [s]` (wasm/accra-sim/examples/sigcheck.rs): two runs of
  the real graph from one seed, without and with the junction signalled red for 60 s. Oxford Street (4210, -5434):
  0 vehicles held for a signal without; with it the queue on its 3 approaches grew to 6 (2 standing at the line),
  cleared after the green at 60 s. Independence Avenue (2859, -4986), 4 approaches: up to 18 queued, 3 at the lines;
  released on green.
- `node tools/poles/editcheck.mjs`: real clicks with both tools at the Oxford Street junction; all passed, no page
  errors: placed, faced (mast 189 deg, the lamp 279 deg with its arm over the road), joined ("Signals this junction
  (3 approaches in 2 stages)"), `Signals.ahead` finds a stop line on every approach, Properties shows both panes,
  kind change reaches world.json, 3 corner heads each on their own approach, delete takes the site away, undo brings
  it back. world.json on disk not touched (no Save).
- `node tools/poles/poleshots.mjs [--night]`: every model on Black Star Square, close and as the reference pictures
  frame them. Side-by-side with the references: shapes match; differences left: the reference mast's heads hang a little lower
  against the pole (mine keep 5.2 m clearance), the reference corner heads have full round visors (mine half cowls).
- Poses: tools/poles/poses.json (three signal sites' approaches at eye level and from 35 m, the wear poses' streets).

### Cost (perf-gate)

Triangles: street lights 676 to 1,512 near, 124 to 308 far; mast 460, post 352; head 836 to 936 near, about 150 far.
Building all 24 geometries: 16 ms once, at load. The road worker's facing pass: 0.15 ms a dense chunk (60 lamps,
1,120 segments; `tsx` microbenchmark of the same function). Main thread on the page: the lamps' re-sort and the
signals' gather under 0.1 ms (the timer's resolution), a signals rebuild 0.3 to 0.4 ms on a change of sites only.

`node tools/poles/polesprof.mjs --inpage --q=high --pairs=8` (one page, the street program's material hidden and
shown in turn, 8 pairs of 120 frames, median of the pairs' differences; M3 Pro, Chromium, 1920x1080, load average
about 5): junction jn-a (the busiest: 45 signal poles and 169 lamps in range) +0.3 ms over drawing none of them; jn-b
+0.1; Ring Road eye level +0.1; Liberation Road +0.1; Ring Road from 120 m +0.0. Draws +11 to +29 there. Split at
jn-a: signals +0.1, lamps +0.1 (noise floor about 0.2). Ultra (2560x1440): -0.1 to +0.3 on 23 to 32 ms frames.
The page-level A/B (3 rounds, `polesprof.mjs` without --inpage) was within its own noise on both presets.

Bench flight, High, same build, `--qset=streetPoles:0` against on (docs/perf/2026-10-21-poles3-high-streetPoles-0
and -poles4-high): p50 8.5 -> 8.5 ms, p99 17.8 -> 17.8, draws max 797 -> 801, triangles max 8.25 -> 8.25 M, GPU
578 -> 587 MB, download to flyable 9.46 -> 9.47 MB, 2 frames over 33 ms in both; High fails its gate either way (p50,
p99, worst, triangles, as before this work). Two things the bench caught and that are fixed: the kit's textures (1.6
MB and the KTX2 transcoder) loaded before flyable (11.64 MB to flyable; now after it, the layers' mean colours until
then: kitMeans in kit/material.ts), and a 34 to 38 ms frame at 76 s seen in the new runs only (each archetype's first
draw in flight; every archetype is now built and drawn once at load, src/render/warm.ts's way).

### Not done / open

- The editor-drawn roads' own furniture (flight-sim's lamps and signals, `Quality.drawnRoads` 2) is not replaced.
- Night ground light is still painted warm along roads (src/gen/nightPainter.ts): a white LED lamp's head is white,
  its pool on the ground is not.
- A placed light's height follows the ground when the list changes, not on a sculpt stroke under it.

## 22 Oct 2026: flags, one asset

Kobina: "rebuild the flags in the game ... too basic for high and ultra. let's build a flag asset (pole and fabric),
instance-able with changeable design on fabric. the fabric has to wave in close ups very well and with degrading
waviness and mesh density by distance. 6 LODs. pole (diameter and height) can be sized as we want. we'll replace the
flags at jubilee house, supreme court, university of Ghana entrance, and the canoes with this". Kobina believed they came
from one shared instance; they did not: each was modelled into its own model as flat quads (two triangles a band) on a
lathe pole: Jubilee House (one on the roof, ten in the forecourt rows), the Supreme Court (one on a plinth), the UG gate
(fourteen), and the canoe kit model (three a canoe).

### Built

- `src/render/flags/flags.ts`: the asset. A pole of unit size made the instance's height and diameter in the vertex
  shader (tapering shaft, truck and ball finial, a plinth if asked; galvanised, white or timber), and a fabric grid placed
  and moved entirely in the vertex shader: it flies downwind from the pole's top (Weather.state's wind; a 4.5 m/s
  south-westerly when no weather is set), droops as the wind drops (the fly's line integrated in closed form), and waves
  in four octaves of travelling waves slanted across the hoist (the big fold sharpened with its second harmonic and
  breathing; ripples gathering at the free end), quickening with the wind, with gusts; normals from the same function
  (finite differences). Weave close up, the sun through the cloth from behind, the street light at night. Six fabric
  levels: grids 64x40, 36x24, 20x12, 10x6, 4x3, 2x1, switching at 8, 22, 55, 110, 220 m from the camera per metre of fly
  (x Quality.flags); each octave fades out before the level that cannot carry it takes over; nothing past 450 m a metre
  of fly. Two pole levels. Instances: a frame (a placement's, or a canoe's), the pole's foot in it, pole, cloth, design,
  seed, and for an afloat canoe its hull's buoyancy (the same heave, pitch and roll as kit/material.ts FLOAT_NORMAL).
  The levels are chosen on the page when the camera has moved 4 m; buffers sized from the start (CAPS).
- `src/render/flags/designs.ts`: 15 designs drawn on a canvas into a texture array (3:2, Quality.flagTex wide): Ghana's
  (the star as tall as the gold band), the UG gate's six band flags as its model had them, eight canoe flags.
- Landmarks: `blender/lib/accra.py` `write_flags` (landmarks/<id>.flags.json beside the GLB); the three scripts write
  flags and model none (diffed: only the flags, their poles and the court's plinth left the GLBs). Rebuilt with
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/<script>.py` and
  copied into public/data/v1/landmarks (old GLBs in the session scratchpad). `src/render/flags/landmarkFlags.ts` stands
  them as the landmark attaches (main.ts wraps the landmark layer), placed as the landmark is (editor moves and turns:
  modules/landmarks.tsx calls `refresh`).
- Canoes: `kit/models.ts` CANOE_FLAGS (bow, stern, amidships from the hull's own section function) and `kitModel(id,
  { flags: false })`; the place worker's template request carries `noFlags`; `placedAssets.ts` hands each whole canoe's
  three flags to the asset (designs by where it lies), with its batch's buoyancy attributes (`onBuoy` when they change).
- Editor: the Flag tool (place.flag), `modules/flags.tsx`, `panels/flag.tsx` (design, flag length and height; pole
  height, diameter, finish, plinth, foot above the ground), world.json `flags`; the game reads them too (main.ts).
- `Quality.flags` (Low 0, Medium 0, High 1, Ultra 1.4; `?flags=0|1`), `Quality.flagTex` (256, 256, 512, 768). With 0
  the landmarks fly none and the canoes keep their own.

### Checks

- `node tools/flags/flagshots.mjs [--burst] [--night]`: test flags on Black Star Square, close to far; waving between
  frames 0.2 s apart. `node tools/flags/flaglod.mjs && python3 tools/flags/flaglod.py`: each switch shot with the clock
  and camera still: levels 0-3 show no change at their switches (23, 63, 158, 316 m for a 2.9 m flag); the last (632 m,
  4 px at normal zoom) straightened the droop a little with one quad, now two.
- `node tools/flags/canoeshots.mjs`: four canoes off the square (none are placed in world.json yet), flags on the sand
  and afloat. `node tools/flags/editcheck.mjs`: the Flag tool by clicks: placed, Properties, change to world.json,
  delete, undo: all passed, no page errors. Landmark shots: tools/flags/poses.json with tools/m5shots.mjs.

### Cost

Fabric triangles by level 5,120 / 1,728 / 480 / 120 / 24 / 4; pole about 450 near, 40 far. `tools/flags/flagsprof.mjs`
(one page, the flags hidden and shown in turn, 8 pairs, median of the pairs' differences; High, 1920x1080, load 5 to
11): Supreme Court +0.2 ms, UG gate +0.4 (fourteen mid-distance flags; the fabric's shadows then limited to the two
nearest levels), Jubilee House +0.0 / +0.2, canoes +0.1, nothing in range +0.0; draws +4 to +11. `update()` 1.2 us a
frame. Ultra could not be read (its control pose moved +1.8 ms with nothing drawn). Bench flight, High, quiet machine
(load 3.5 to 6.6), flags on vs off: p50 8.7 / 9.0 vs 8.8 / 9.0 ms, p99 18.2 / 19.4 vs 19.2 / 21.3, frames over 33 ms 0 / 3
vs 3 / 32; earlier runs under load 10 to 28 were unusable. Time to flyable unchanged (4.7 to 6.0 s both ways, one 14.8 s
outlier with a different byte count). GPU memory +14 MB (the designs at 512 px with mips, the buffers).
My slip: one `npm run build` wrote the shared dist/ (a build of the same working tree) instead of dist-poles.

## 22 Oct 2026: road signs, small and direction boards; the old signs' facing

Kobina: "1. the road signs (both small ones like stop, bus stop, bus top, speed limit and large ones like directional
one). 2. also let's fix the current signs they's also pointing in the wrong directions like the old street lights".

### What was wrong with the facing

`scratchpad/signfacing.ts` (tsx; decodes every road pack and measures each sign's heading against the nearest
carriageway axis, kind 40): the bus stop poles (PROP 10) were the wrong ones, 1,785 of 2,040 facing across the road
(the pipeline gives OSM-mapped stops heading 0). Stop and give way signs face their minor road's traffic, the shelters
face the road: right. There are no speed limit signs in the data.

Fixed in the worker for every preset: `src/gen/roads.ts` `busStopLook` turns each pole to face the traffic coming along
its side of the nearest axis within 25 m (vehicles keep right; on a one-way road, the way it runs). `lampAxes` now
keeps the one-way bit with each segment (6 floats).

### Built

- `src/render/signs/faces.ts`: the faces. Fixed designs drawn once on a canvas into a 256 px texture array (STOP, give
  way, speed limits 30/50/60/80/100, no entry, bus stop: Ghana's British pattern); lettering (street names, a board's
  rows: arrow and words, white on green) drawn into 8:1 layers of a second array only while a sign that shows it is
  near, 48 layers given out by text, least recently used first (`TextLayers`, one layer's upload when drawn).
- `src/render/signs/signs.ts`: `RoadSigns`. Eight shapes (stop octagon, give way triangle, round, bus stop plate, name
  plate, two- and three-row boards on two posts, an overhead board on a galvanised mast with an arm over the lanes);
  each a round post, an extruded plate with a rim, the printed face and clamps; two levels (10-sided posts and the rim
  near, 4-sided far). One instanced mesh a shape a level, one material (galvanised metal, retroreflective sheeting;
  at night the street light's pool, a little stronger on the sheeting). Records come from the road packs (PROP 6-10,
  which the props then leave to it), from the game's own junction signs and from the editor; sorted near/far when the
  camera has moved 20 m (`Quality.roadSigns` m of full detail, 700 m for the far level; caps 48 / 160 a shape). Name
  plates take their street from `labels.roadAt` 9 m behind them.
- `src/render/signs/roadside.ts`: the signalised junctions' signs: on each main approach (trunk, primary, secondary and
  links, 2 lanes or more) a direction board 35 m before the stop line on the right (an overhead board 45 m back over 3
  lanes or more on trunk and primary roads), a row for each way out (arrow from the turn), naming a far town and a near
  district in that direction from places.json (within 40 degrees of the bearing); a speed limit 35 m further back (100
  motorway, 80 trunk, 50 in the city). None where it would stand on another approach's carriageway, or within 6 m of
  one running the same way (two carriageways in side by side, the painted gore between them: found on Patrice Lumumba
  Road): 178 boards and 181 limits stand, of 207 / 207.
- Editor: the Road Sign tool (Roads group, before the Traffic Light): `modules/signs.tsx`, `panels/sign.tsx` (kind,
  limit, street name, a board's three rows of arrow and words, facing); a new sign faces the traffic on its side of the
  nearest road. world.json `signs`; the game puts them up too (main.ts).
- `Quality.roadSigns` (Low 0, Medium 0, High 70, Ultra 110; `?signs=0|1`), `Quality.signText` (48, 48, 64, 96 px a text
  layer). With 0 the props draw their own low-detail signs and there are no boards.

### Checks

- `node tools/signs/signshots.mjs [--night]`: one of each on Black Star Square, close and from a driver's distance.
- `node tools/signs/cityshots.mjs [--boardsOnly] [--night]`: junction boards from 45 m before them, and the city's
  signs at tools/signs/poses.json.
- `node tools/signs/editcheck.mjs`: the Road Sign tool by clicks on a road's kerb: put up facing the traffic on its side
  (95 against 95 expected), Properties, a board reaching world.json, delete, undo: all passed, no page errors.
- Night (`--night` on both shot tools): the faces take the street lights' pools and fall dark away from them.

### Cost

A sign is 73 to 198 triangles near (10-sided posts, rims), 25 to 80 far; 16 instanced meshes (8 shapes x 2 levels),
one program (warmed at load). `tools/signs/signsprof.mjs --inpage` (one page, the signs' material hidden and shown in
turn, 6 pairs of 120 frames, median of the pairs' differences; High, 1920x1080, M3 Pro, load 8 to 10): board-a -0.1 ms,
board-b +0.0, jn-a -0.2, jn-b +0.1, liberation-eye +0.1, ring-eye +0.0, ring-air +0.2: nothing above the noise; draws
+10 to +19 (all passes), triangles +0.02 to +0.08 M. The page A/B (`signsprof.mjs --rounds=3`, roadSigns 0 against 70)
was too noisy to read (rounds of one variant 1.9 ms apart, streaming left the pages with different draw counts):
-1.2 to +0.6 ms. GPU memory +10 to +14 MB (designs 3.2 MB, 48 text layers 8.4 MB on High, 19 MB on Ultra). Main thread:
the refresh (camera moved 20 m) under 0.1 ms median, 0.4 ms worst of 60 (a new text layer drawn), 380 to 430 signs
loaded at the junction poses; between refreshes under 0.1 us a frame. Bench flight not run (the machine stayed at load
8 to 10 all session, where it gave unusable runs before).

### Not done / open

- Bus shelters (PROP 11) keep their old model; their facing was right.
- The boards' destinations are a heuristic (places.json by bearing), not Accra's real boards; Kobina can place and
  letter their own with the Road Sign tool. Generated signs are not editable one by one.
- Drawn roads (src/editor drawn roads) get no signs of their own.
- Low and Medium keep the props' low-detail signs; the bus stop facing fix applies to them too.

## 22 Oct 2026: committed (street lights and signals, flags, road signs)

On Kobina's word, one commit of this session's files and hunks only, through a temporary index (HEAD, then the new
files, and each shared file as HEAD plus this session's hunks: main.ts, quality.ts, worldEdits.ts, placedAssets.ts,
kit/models.ts and material.ts, life.ts, layout.ts, the workers, the editor's registrations, Clay's Toolbar, accra.py).
Other sessions' hunks in those files stay uncommitted in the working tree (the freeze frame, the editor overlay and
holds, floating marks and broken canoes, cars and drivers, the landmarks' hedges). The sim wasm in the commit was
built from the committed Rust (`npm run wasm -- sim` in a scratch checkout), not the working tree's; sigcheck.rs is
committed in HEAD's model layout (3 numbers a model; the working tree's copy uses the 5 of the uncommitted cars work).
Checked on the scratch checkout: typecheck, `vite build` and `EDITOR=1 vite build`, sigcheck at Oxford Street (as
before: a queue of 6, 2 at the line, cleared on green), the three editor checks on its own dev server (all passed, no
page errors), Low and Medium loading with the three off (no page errors).

## 22 Oct 2026: vehicles' lane changes and curves (street life's simulation)

Kobina: "when turning they turn with their face but when they're switching lanes they just drift, never turning
wheels or angle tilt on the direction of movement"; then "turning or negotiating curves looks steppy/jagged ... like
the vehicles follow the jagged or polygon-like curves of the roads ... especially at close ups".

### What was wrong

- A lane change (wasm/accra-sim/src/veh.rs) switched the lane at once and worked the sideways offset off at 1.3 m/s
  whatever the speed, the heading staying on the lane's line: the vehicle slid across, even nearly standing, and its
  front wheels (steered from the heading's turn) never moved. A trotro's pull to the kerb did the same at 0.9 m/s.
- The lanes' centre lines are polylines (262,451 corners: turns p50 7 deg, p90 28, p99 53; the shorter piece either
  side p50 11 m): `Graph::at` gave each piece's direction, so a vehicle turned each corner in one step.
- The junctions' turns were quadratics about the lanes' ends, which met neither lane at its own heading (a kink where
  each turn began and ended), and took their lane offset at the vehicle, not at their ends, so in a squeeze (lanes
  pressed across the road) the turn moved under the vehicle; the squeeze's own sideways run had no heading either.

### Built

- Lane changes by distance: the minimum-jerk curve (10p^3 - 15p^4 + 6p^5) over 18 m at a crawl to 55 m at speed (19 to
  6 degrees off the lane at most), done before the junction's turn; standing, it does not move across. Its slope turns
  the heading (`lat_k`; Sim::place rotates the tangent), so the front wheels steer into it and back. While still half in
  the lane it left (over 0.8 m off its new lane), those behind in that lane keep behind it, and it behind the one ahead
  there (`lc_from`).
- The pull to the kerb likewise: its slope turned towards closing the gap in about 5 m, by at most 0.03 a metre, at most
  0.12 (7 degrees).
- Corners rounded in `Graph::at` (graph.rs `corner_d`, `corner`): within d of a corner the quadratic from the corner
  less d to the corner plus d (half the shorter piece either side: a bend of many short pieces is one smooth curve), and
  no further than keeps it within 0.4 m of the corner (the drawn roads keep their corners). Everything placed along the
  lines follows it: vehicles, people, the roads' height samples, birds, the far traffic.
- Junction turns: a cubic leaving its first lane along that lane and arriving along the next (handles a third of the
  chord, longer as the turn tightens), each end on its own lane there with the lane's heading (a squeezed lane's
  sideways run included, `lane_pt`).

### Checks

- `cargo run --release --example lanecheck -- <traffic.raw> 2080 -5850 240` (wasm/accra-sim/examples/lanecheck.rs; new):
  every vehicle's move each step against its heading. Before -> after: moves over 0.3 m/s sideways 66,458 -> 567; the
  path off the heading while moving p99 7.92 -> 0.30 deg, p99.9 19.9 -> 1.04; at a crawl, sideways over 0.1 m/s 4,782
  -> 194 (max 12.7 -> 1.1 m/s); front wheels while off the lane's middle p50 0.00 -> 1.6 deg, p90 0.03 -> 4.5; the
  heading's turn changing from one step to the next by over 1 deg 25,306 -> 4,884 of 1.9 M (p99 2.86 -> 0.22 deg, p99.9
  18.2 -> 1.8). What is left is mostly in junctions' turns (a turn's curvature starts at once: G1, not G2) and on
  edges a few metres long. The "before" is a scratch copy of the crate with these hunks taken out.
- `simcheck` (300 s, 5 interleaved rounds): step 0.227 -> 0.241 ms median natively; vehicles in each other 0.09 -> 0.10
  pairs moving, 0.95 -> 0.87 standing. `lanecheck` with PEDS=1: people 0 jumps both ways; steps backwards over 5 cm 81
  -> 132 of about 770,000 (the inside of a sharp corner, offset further than the rounding's radius, folds back for an
  instant).
- In the game, `node tools/npc/drivecheck.mjs --x=1089.9 --y=-4328.8` (new): waits for a vehicle that has held its
  heading to start turning, follows it with a chase camera and records the page; two lane changes and two bends on the
  Ring Road (docs/screens/drive/drive.mp4, not in git): the drawn heading turned at most 0.21 deg a frame and the turn
  changed by at most 0.09 deg from frame to frame.

### Cost

In the street life's worker only (no draw, no data, nothing on the main thread): natively +0.014 ms a 50 ms step
(0.227 -> 0.241, +6%, 5 rounds interleaved); in the game on High at the Ring Road (380 vehicles, wasm, the before
module served in its place, 3 rounds interleaved, load 3 to 5) 0.487 -> 0.563 ms median, the rounds overlapping (0.47 to
0.64 before, 0.48 to 0.67 after). The module 265 -> 269 KB. Main thread a snapshot 0.02 to 0.03 ms, unchanged.

## 24 Oct 2026: bus shelters on High and Ultra

Kobina, with three photographs of Accra's shelters (the green steel one twice, one of them stripped by the wind to its
frame; a yellow one with a corrugated roof): "let's replace all the bus stop shed in high and ultra with a proper one.
it should support ads images but none to be placed yet. just the sheds. match the reference shots (roof, seating area,
back, large side, small side, frame, etc)".

### Reading the photographs

All three are taken from in front of the shelter and to the right, low, so the right end is near and the shelter runs
away to the left. What they share:

- **No posts at the front.** The roof is carried by the back and the two ends and reaches out over the seat. The bare
  frame (second photograph) is square tube: an edge frame, rafters, beams over the posts.
- **Roof:** a sheet with a fascia round it, top at about 2.5 m at the front and a little lower at the back (the right
  end's fascia slopes down from front to back in the first and third). Flat painted sheet on the green ones,
  corrugated on the yellow.
- **Back:** a long landscape lightbox (one poster or two), its foot at seat height (about 0.45 m), its top at about
  1.8 m (measured against the small side where the two meet at the back corner: same distance from the camera).
- **Seat:** a steel perch along the back panel's foot, on legs braced back to the panel (one in the first, three in
  the third).
- **Small side:** a portrait lightbox (1.2 m x 1.75 m, a "6-sheet") on a short plinth (0.25 to 0.3 m) at the left
  end, set across the end: its edge nearer the camera is taller than its far edge in all three, which a panel parallel
  to the back cannot be from there. Two short struts from its top to the roof.
- **Large side:** a tall, narrow lightbox (about 0.45 m x 1.85 m) between two posts at the front of the right end,
  raised off the ground, the posts carrying the roof's front corner. In the third photograph three posts stand at the
  right end: the two either side of the panel (equal height, so near each other) and the back post behind, with the
  back panel's brackets; the end is open between them. I first modelled it as a full-depth end wall; the side-by-side
  sheet showed the photographs' narrow column, and the third's three posts settled it.
- **Paint:** Accra green (two of three), a sun-faded green (the stripped one), yellow.

### Built

- `src/render/shelters.ts`: the model in the props kit (`shelterModel(near)`): the roof (sheet, fascia, edge frame,
  rafters over the ends and the middle, beams over the back panel and the large side's front post), four posts with
  base plates, three lightboxes with rails standing proud of their faces, the plinth and struts, the perch with its
  lip, legs and braces. Near 636 triangles; far 132 (roof, posts, lightboxes, plinth and seat as boxes, the same
  outline). Seen from the road the small side is on the left (I had it mirrored at first: the model's +x is the
  viewer's left).
- Smooth paint: the kit's moulded-plastic layer wholly painted. The painted steel's scan is chipped all over, which at
  a shelter's size read as a wreck.
- **Ad slots:** the six lightbox faces (`SLOT`: back front and rear, small side in and out, large side in and out),
  each with its own 0..1 coordinates, u right and v down as the face is seen. Blank acrylic now. `setAds(texture,
  campaigns)` takes a texture array of campaigns x 6 layers; each shelter then shows one campaign, chosen by its place.
  Nothing is loaded until then (a one-texel stand-in is bound).
- **Program:** the kit's material plus one instance vec4 (`propskit-shelter`): the paint, on the surfaces marked by
  the vertex metal byte 245, and the campaign, which turns the faces marked 246..251 into an ad's layer. A blank face
  is its vertex colour, roughness 0.45, not metal, with the scan's normal left off.
- **Instances:** Props hands each chunk's furniture over (`props.shelters`, like the lamps and signs) and skips type 11
  when it is set. Sorted into near and far when the chunks change or the camera has moved 25 m. Paint from the place's
  hash: over the city's 633 shelters, 392 green, 125 faded green, 116 yellow.
- `Quality.busShelters` (m of full model): Low 0, Medium 0 (the props' own shelter), High 150, Ultra 250.
  `?shelters=0|1`. The kit's textures now load when either the street lights or the shelters are on.
- Tools: `tools/shelters/sheltershots.mjs` (a row of five on Black Star Square from the photographs' viewpoint and
  around, far level, `--city=` shelters of the city from the pavement, `--night`); `tools/shelters/sheltersprof.mjs`
  (A/B busShelters off/on, interleaved; `--inpage` hides and shows the material). A test chunk must not use key -1: the
  editor's placed lamps use it and clear it.

Checked: side-by-side sheet against the three photographs; six city shelters in place (on the pavement, facing the
road, people waiting in them); night (dark where no street light reaches, the blank faces catch the street's light).

### Cost

Measured 24 Oct 2026 on the development machine (Apple M3 Pro, Chromium uncapped, Playwright pages; 1920x1080 for
High, 2560x1440 for Ultra) while other sessions loaded it (load average 5 to 15). Poses: `sh-near` (7 m from a
shelter at Achimota, the densest of High's discs), `sh-dense` (that disc from 25 m up), `sh-ultra` (the densest of
Ultra's discs; the camera stands inside a shelter there), `jn-a`, `ring-eye`, `ring-air`.

- **Page A/B, busShelters 0 against on, 3 rounds (High):** unusable. The reference pose drifted 0.7 to 1.4 ms between
  pages as the load rose to 15, and the differences ran from -4.1 to +0.7 ms.
- **In one page, the material hidden and shown, 8 pairs of 120 frames (the new shelter against none):**
  - High: sh-near -0.0, sh-ultra +0.0, sh-dense +0.2, jn-a +0.1 ms. Draws +2 to +5 (near, far, shadow passes);
    triangles +1k to +8k where the traffic held still.
  - Ultra: sh-near +0.8, sh-ultra +6.6, jn-a +0.3 ms. The cause is Ultra's full-resolution ambient occlusion (N8AO,
    `ao: 2`). With `qset=ao:1` (half resolution) the same pose reads 13.7 to 14.2 ms shown or hidden, and sh-near
    +0.15 (noise). A 1.5 m AO radius around a surface half a metre from the camera covers much of the screen, and the
    pass slows. Any wall that close does the same. SSR (glass only) and the fourth cascade made no difference.
- **The old props shelter against the new, a page each, A B A B, median of 3 x 120 frames:**
  - Ultra: inside 35.8 / 36.0 → 36.8 / 36.5 ms (about +0.75), 7 m 29.2 / 29.3 → 29.4 / 29.7 (about +0.3).
  - High: inside 7.7 / 8.1 → 7.7 / 7.8, 7 m 8.4 / 8.4 → 8.8 / 9.0 (page noise: the in-page pairs at the same pose
    read -0.0).
- **Found on the way, not the shelters':** Ultra's full-resolution AO costs about 15 ms a frame at street level at
  2560x1440 (29 to 36 ms with `ao: 2`, 14 to 15 with `ao: 1`), against Ultra's 14 ms median gate. The bench flight
  does not see it: it flies at 150 m, where the AO fades out.
- **Memory:** about 86 kB (the two levels' geometry and instance buffers, registered as `shelters`). No download
  beyond the code; no texture until ads are given. The sort runs over 14 records at most, when the camera has moved
  25 m. Low and Medium build nothing new.
- Bench flight not run: the machine was shared, and the flight at 150 m sees only far levels.
