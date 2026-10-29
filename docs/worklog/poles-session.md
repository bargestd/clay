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

## 22 Oct 2026: signals, gridlock, drivers and people, walking

Kobina, with a picture of a gridlocked junction on Prof. Atta Mills High Street: "1. I've seen some cars crossing the
red light (the overhead type) 2. There are traffic deadlocks at intersections without traffic lights 3. cars don't stop
for humans to pass sometimes. and when they stop for them to pass, they don't wait for people to completely cross the
road before the cars move, hence you see the people moving through the car. 4. human walking is a bit slow and feels
unnatural ... slow walks should only be for old men. children should have children walks, and playful runs."

New check: `cargo run --release --example trafficcheck -- <traffic.raw> x y [s] [drift]` (red, amber and green stop-line
crossings; vehicles standing over 20 s near unlit junctions; rings of vehicles each held back by the next; people
inside a vehicle's body, by what each was doing; the step's time). Places used: 2550,-1111 / 2080,-5850 / 1452,-6845 /
430,-4600, 300 s, camera still, and the signal poses of tools/npc/poses.json.

### Red lights

- **The lane graph had no signals.** `public/data/v1/traffic.bin` was rewritten at 03:16 today with 0 signal
  approaches (signals.json: 100 sites, 360 approaches). traffic.py reads signals.json next to its output, so a run with
  its output redirected elsewhere finds none, and every vehicle drove through every city light. Rebuilt into a scratch
  folder with signals.json copied in (360 of 360 placed; every other count as the live file's, one spot and one parked
  car fewer for the signal boxes), checked, and swapped in whole. traffic.py now reads signals.json from the live data
  folder when there is none beside its output, and stops with an error rather than write a graph with no lights.
- **The game hands the simulation the lights' own timing** (`Signals.timingTable`, `simSignals.city`, `Sim::signal_city`),
  so a signals.json written since the lane graph cannot leave vehicles on other timings than the heads show. A count
  that does not match is a console warning to rebuild the lane graph.
- **Amber:** a vehicle stops where firm braking (3.2 m/s²) does it, and also where its front would not be over the line
  before red, if it can stop at all (7 m/s²). **Red:** a front a little over the line at a crawl stays.
- **Lights a few metres past a junction point** are looked at from the road before (stop lines 4.6 m into an edge were
  first seen from on it).
- Result at six signal places, 300 s each: 0 red runs at five, 1 at one (a car reaching the line in the step the light
  turned), against 13 at -3244,-396 before the look-ahead.

### Gridlock where there are no lights

- **What it was:**
  - Rings of waiting, almost all pairs, each vehicle taking the other to be in its way: 34–66 different rings in 300 s
    at each place.
  - "Going regardless" (40 s of getting nowhere: bodies ignored) 2.7 to 125 vehicles a sample, with the lights back.
- **Height:** vehicles on a flyover and on the road under it held each other for good. Others more than 2.5 m above or
  below are no longer in the way. At the Circle, going regardless 125 → 22 with the old test.
- **The test along the path:** the "in its way" test is now the vehicle's own path ahead (`path_of`: 7 places along its
  lane or its turn, `pose`, worked out once a step when first wanted), its body at each place against the other's body
  as it stands (`boxes_meet`). Before, the other's whole body was projected across the vehicle's heading.
  - At the mouth of a junction the path runs all the way through it, so a vehicle does not go in to meet someone in
    the middle.
  - Side by side, vehicles pass with 8 cm to spare.
- **Two in each other's way:** the one further through its junction goes, the lower slot where they are even, so one of
  any pair always gets by.
  - Measured against letting it squeeze by only a little closer than it would choose: as many pairs stuck, and more
    vehicles in each other.
- **Result** (same places, rings different / ring-seconds; going regardless a sample):

  | | 2550,-1111 | 2080,-5850 | 1452,-6845 | 430,-4600 |
  |---|---|---|---|---|
  | Rings, before | 66 / 1476 | 34 / 841 | 34 / 1272 | 40 / 927 |
  | Rings, after | 3 / 44 | 10 / 66 | 3 / 113 | 4 / 18 |
  | Going regardless, before | 10.7 | 56.8 | 23.6 | 21.9 |
  | Going regardless, after | 8.5 | 48.4 | 1.4 | 1.5 |

  The before here is the old test with the lights and the height already put right.
- **Vehicles in each other** (simcheck; moving + standing pairs a sample):

  | | 2550,-1111 | 2080,-5850 | 1452,-6845 |
  |---|---|---|---|
  | Old test | 0.23 + 0.92 | 0.10 + 0.59 | 0.13 + 1.45 |
  | New test | 0.48 + 0.06 | 0.36 + 0.43 | 0.32 + 0.26 |

  The Circle's are mostly its flyover pairs, which simcheck counts without height.
- **Left:**
  - A full roundabout near 2500,-5580 (its ring queued all the way round, entries giving way, exits full): saturation,
    not a deadlock of the rules.
  - Roads that run side by side closer than a vehicle's width (a slip road along a main road before they meet, two
    ways that cross with no junction node).

### People and drivers

- **What it was:** nearly every person found inside a vehicle (1,182 in 300 s at 2080,-5850, 946 of them with the
  vehicle moving) was walking along a road with no sidewalk, inside its edge.
  - Drivers looked only at people crossing.
  - People did not look at vehicles at all.
- **People on the carriageway** are on its list for the drivers, with those crossing.
- **Drivers pass round them:**
  - They ease over in their lane, or across the middle of a road of one lane each way where nobody comes the other way
    (`dodge`, a curve by distance as a pull is).
  - They slow to a walking pace and some as they pass.
  - Where there is no room, they follow behind.
- **Crossing:** a driver waits until the person is clear of it by a stride more than before.
- **People step to the road's edge** when a vehicle is near, ahead or coming up behind (`vehicle_near`, looked at every
  third step).
- **People inside a vehicle**, before → after:

  | 2550,-1111 | 2080,-5850 | 1452,-6845 | 430,-4600 |
  |---|---|---|---|
  | 2126 → 160 | 552 → 43 | 1242 → 396 | 1071 → 241 |

  Most of what is left is a sidewalk of one road lying on another road's lanes (two ways too close together), which the
  lane graph should leave out.

### Walking

Research: docs/research/walking.md (a sub-agent's survey, with sources).

- **A bug:** `unit()` reads a hash's top 24 bits, and the code fed it `h >> 3` and the like. Every walker's speed came
  out within 0.95–1.02 m/s, every wanderer in a compound faced north, every parked car's jitter was the same.
  - 18 uses fixed to `unit(h.rotate_right(k))`, in ped.rs, veh.rs, park.rs, birds.rs and out.rs.
- **Speeds as measured:**
  - Men 1.36 ±0.14 m/s, women 1.26 ±0.13; one adult in seven strolls at 1.12.
  - Older women 1.02; older men 1.12, a frail third of them 0.74 (the old man's shuffle).
  - Children 1.27; head loads 0.95, loads in the hands 1.10.
  - Crossing 1.12 times their own pace.
- **The walk clip by speed:** of the clips a person may walk (stroll, their own, the plain walk of their sex, brisk),
  the one whose pace is nearest theirs. Before, it was drawn at random, and played in slow motion or hurried.
- **Children at play:** a run of 1.5–4.5 s every 8–33 s on the sidewalk; a pair runs together.
- **Measured** (`cargo run --release --example gaitcheck`, 240 s at Makola; new):

  | | Speed (m/s) | Steps a minute | Research | Clip in slow motion |
  |---|---|---|---|---|
  | Men | 1.46 | 119 | 103–111 | 82% before → 0% |
  | Women | 1.35 | 123 | 110–119 | 11% before → 0% |
  | Older men | | 112 | 102–106 | |
  | Older women | | 111 | 110–114 | |
  | Children | | 150 | 131–152 | |

  - Speeds are measured from position, a little above the set speeds.
  - Children run 3.9–4.6% of their time (3.1% at high intensity in free play).
  - Adults step about 10% more often than measured because the baked clips' strides are short: rebaking longer strides
    (tools/npc/gait_bake.mjs) is the next step there.

### Cost

All of it in the simulation's worker (Rust); nothing on the main thread but the timing table sent once.

- **Step time, native, camera still, 2 rounds interleaved:** the commit's crate against now, 0.21–0.23 → 0.31 ms a
  50 ms step (+0.09 ms, +40%), at street level or 80 m up alike. Over 240 s at the four places: 0.20–0.25 → 0.29–0.34.
- **In the game** (wasm, High, a "before" module of the working tree without these changes served in its place, 3
  rounds, load 11 to 18): ring 0.56 → 1.07 ms, kerb 0.82 → 0.85 median. The rounds were 2x apart within either variant:
  not readable on this machine today.
- Main thread a snapshot 0.02 to 0.03 ms, unchanged. Module 270 → 275 KB.

## 22 Oct 2026: the rest (sidewalks on other roads, narrow roads, roundabouts, strides)

Kobina: "nice, fix the rest". The rest was what the last report left open: sidewalks lying on another road's lanes,
roads too narrow for two cars to pass, the roundabout near 2500,-5580 jamming, and the walk clips' short strides.

How measured: `trafficcheck` (native, 300 s) at five places (2550,-1111; 2080,-5850; 1452,-6845; 430,-4600;
2500,-5580), four seeds each, averaged. The sim takes `seed | 1`, so seeds must be odd: 2 and 3 were the same run. A
contact is now also counted as an incident: each pair once, however long it lasts. One lorry crawling beside a
walker had been 100 samples.

### Sidewalks on other roads (the lane graph)

- **traffic.py:** a side of a road whose walking line runs over another road's carriageway is marked nobody-walks
  (`nowalk`, the EDGE record's last byte, which was padding).
  - The test is the walking line against an STRtree of ground-level carriageways, with the ends trimmed (8 m, or 30%).
  - Pieces under 14 m are tested whole, needing half their length over another road. Skipping them had left most of
    what remained.
  - Result: 4,955 of 323,331 sides marked. traffic.bin is otherwise byte-identical (3,886 bytes differ, all that
    byte), and its size is unchanged (5.69 MB gzip).
- **ped.rs:** nobody spawns on, turns onto or crosses to a nowalk side.
- **People inside a vehicle**, the same build, old lane graph → new, 4 places x 2 seeds: 2,029 → 1,129 samples.
  - 1452,-6845: 312/411 → 75/90. 430,-4600: 354/333 → 256/150. 2550,-1111: 232/289 → 186/139.
  - 2080,-5850: 41/57 → 15/218. The 218 was one lorry crawling on a narrow road while a walker on the road's edge
    walked through its back.

### Walkers stepping aside

- **Before:** walkers jumped to the road's edge (hw + 0.3) when a vehicle came near. A lorry pulled over to pass
  another reached past that, and a walker overtaking a crawling lorry walked through it.
- **Now** (`vehicle_reach`, `aside`, `PF_BLOCKED`):
  - They step as far out as the vehicle's side reaches, up to 1.4 m past the edge, easing across at 1.6 m/s rather
    than jumping.
  - A vehicle coming towards them is seen 1.5 s of its speed further off.
  - With no room, they wait for it to pass.
- Incidents with people were flat across builds (63–66 a run). Samples fell, because long incidents got shorter.

### Narrow roads

`oncoming_near`: a car on a road of one lane each way eases right, onto the verge if it must, for an oncoming
vehicle when the two together are wider than the road. Verge walkers are on the drivers' list (hw + 1.3) so those
cars see them. At 2550,-1111 vehicles driven into another fell 396 → 84 samples.

### Roundabouts

The ring at Ridge froze solid: 93% of the vehicles on it standing, for minutes. A census (`RING=1`) found four
causes in turn:

1. **The ring waited on itself.** At every ring node a car waited for room beyond, the rule for not blocking a
   junction box. A full ring waited all the way round, and since nobody was named as holding it up, nobody's
   patience ran out. Going on round, a car now just follows the car ahead through the node.
2. **The merge rule ignored priority.** "Two bound for the same lane beyond: the nearer goes first" made a ring car
   fall in behind a car waiting to enter, which was giving way to the ring. A car that gives way and has not been given
   the junction (`yields`) now goes second, there and in the in-each-other's-way standoff.
3. **Entering cars stopped with their nose in the ring.** The stop line came from the junction radius, which a shallow
   merge doesn't clear. Entries now stop back by the merge angle: (ring half-width + 0.4 + half their width x cos) /
   sin, at least 20 degrees, at most 80% of the road.
4. **A car waiting to enter with its nose in a ring car's way:** the ring car now stops and waves it out (`waved`),
   and it goes. Ignoring it, the ring car drove into it.

Also:

- **Going round:** a ring car whose exit is full goes round again (`go_round`), decided at least 7.5 m before its turn.
- **Entries into a ring** don't push in after waiting, and need room on the ring (`box_tight`).
- **Room checks:** `go_straight` and `go_round` switch the way ahead only with room to stop behind whoever is last in
  that lane (`room_into`). Switching a few metres from a junction, a car went at 12.7 m/s into a queue and piled up
  (106 incidents in one run).
- **Looking past a short piece:** with a road piece under 25 m ahead and nobody in its lane, a car looks along the
  straightest way past it (`straight_on`). From two short pieces back, a queue at a light just past them had been out
  of sight until too late. Same-road contacts fell 194 → 77.

Result, the build before these rules → now, 20 runs each on the new lane graph:

| | Before | Now |
|---|---|---|
| Vehicles standing over 20 s near a junction (a sample) | 11.35 | 6.73 |
| Going regardless (a sample) | 34.65 | 14.48 |
| Vehicles on rings standing | 60% | 18% |
| Vehicles leaving a ring (a run) | 63 | 109 |
| Vehicles driven into another, incidents a run | 30.5 | 32.4 |
| People inside a vehicle, samples / incidents a run | 187 / 63 | 156 / 66 |
| Stop lines crossed on red (a run) | 0.25 | 0.55 |

Contacts between vehicles are level within the spread (paired differences go both ways) while much more traffic
moves. Most that remain are at clusters of very short junction pieces, e.g. 2130,-6080, where pieces are 8–11 m long.

### Strides (the walk clips rebaked)

tools/npc/gait_bake.mjs, the CLIPS table, from the research (docs/research/walking.md):

- **Men's walk:** 1.36 m/s, 106 steps of 0.77 m. Was 1.3 m/s, 120 steps of 0.65 m.
- **Women's walk:** 1.26 m/s, 112 steps of 0.67 m.
- **Brisk:** 129 steps of 0.79 m. Longer steps sank the hips past the baker's floor.
- **Stroll:** 1.12 m/s, 100 steps of 0.67 m.
- **Old man's shuffle:** 0.72 m/s, 95 steps of 0.46 m.
- **Head loads:** 1.0 m/s, 112 steps of 0.53 m.
- All pass the baker's checks (loop, slide, reach, knees, hips). The contact sheets look right; the head bobs 42 mm
  (research: about 43 at this speed).

Packing was done in staging:

- With the current walks, the repack reproduced all six live files byte for byte.
- With the new walks, only people.bin (1,555 → 1,565 clip frames, +7 KB) and people.json's clips changed.

Measured (`gaitcheck`, which now reads people.json: PEOPLE=<path>):

| Steps a minute | Before | After | Research |
|---|---|---|---|
| Men | 118 | 105 | 103–111 |
| Women | 123 | 112 | 110–119 |
| Older men | 115 | 103 | 102–106 |
| Older women | 108 | 94 | 110–114 |
| Children | 153 | 142 | 131–152 |

Older women now step too slowly: they play the stroll, which has a man's steps. Their own walk played slower did no
better (94, a third in slow motion). It needs a women's short-step clip (a new clip in the pack, the sim and the game).

### Installed

The live public/data/v1/traffic.bin, npc/people.bin, npc/people.json and npc/src/gait.* are installed, copied in
beside and renamed over. The old ones are in the session's scratchpad (backup/). The sim module is rebuilt
(src/wasm/sim, 282 → 290 KB). Typecheck clean. Nothing is committed.

### Cost

All of it in the simulation's worker (Rust) or the pipeline; nothing on the main thread.

- **This task's rules alone,** native, interleaved, 3 rounds, load 1.1: 0.305 → 0.315 ms a step at 2080,-5850 and
  0.321 → 0.328 at 430,-4600 (+0.01 ms). p99 within the spread.
- **The commit's crate (before the signals work) → now,** native: 0.19 → 0.26, 0.21 → 0.31, 0.23 → 0.33 ms a 50 ms
  step. The signals work's +0.09 measured before; this task adds nothing measurable on top.
- **The shipped module in Node,** the same inputs: 0.38 ms median, 0.87 p99 (700 vehicles, 386 people).
- **In the game** (tools' uncapped browser, High, 1280 x 720, worker step averaged over 15 s): kerb 0.68, Ridge
  roundabout 0.66, Makola 0.72 ms. The Browser pane read 3.5–3.9 ms at the same places: the pane, not the module.
- **Not measured:** the frame with street life on and off. No drawing or main-thread code changed; the snapshot is
  the same size.

## 23 Oct 2026: Mixamo's motion capture for the people, and the people viewer

Kobina: "what I wanted you to research was walking animation ... mixamo ... proper mo-cap animations all free to
download ... let's get them use those for our human movement animations: walking (start, stop, turn, texting walking,
female walking, old man etc), running (at different speeds)", and "add the full body humans section and make a preview
modal like the vehicle one and use it to preview the walkings".

### The files

- Downloaded from mixamo.com in Kobina's Chrome (signed in there by Kobina; the built-in browser had no login).
  - Settings: on Mixamo's Remy, FBX binary, without skin, 30 frames a second, keyframe reduction none.
  - Forward motion kept (not In Place): the bake measures each clip's speed from it and takes it out itself.
  - Chrome held each finished file behind a "Keep" warning, so the first two were taken from its temporary files, with
    Kobina's agreement.
- 28 files, in tools/npc/mixamo/fbx (and Remy's T-pose from the Male Locomotion Pack).
  - Kept out of git and out of public/ (tools/npc/mixamo/.gitignore). Mixamo's terms let a game use them but not hand
    the files on.
  - Each clip's Mixamo name and slider settings are in the CLIPS table of tools/npc/mixamo_bake.mjs.
- Mixamo's sliders made what it lacks:
  - an older woman's walk: Female Walk at Speed 65, Stride 30;
  - a longer-stepping old man: Old Man Walk at Stride 100;
  - a woman's brisk walk: Female Walk at Speed 75, Stride 65.
- Mixamo has no elderly woman's walk and no skipping.

### The bake (tools/npc/mixamo_bake.mjs, new)

FBX read by three's FBXLoader in Node. The output is the gait bake's layout (mixamo.bin and mixamo.json beside
gait.bin).

- **Rotations:** in world space, from each Mixamo bone's turn from its T-pose.
  - An arm is first turned from the rig's hanging rest to Mixamo's held-out one, by the shortest turn (a hanging palm
    facing in then faces down, as Mixamo's does).
  - The torso, neck and head need no first turn.
- **Legs:** two-bone IK to Mixamo's ankle paths, scaled by the hips' heights (0.936 m against Remy's), with the knee
  in Mixamo's bend plane, so planted feet stay planted.
  - The foot turns as Mixamo's ankle-to-toe-tip line does.
  - The ankle rises when the rig's longer rigid foot would put its tip under the ground (16–71 mm before the fix,
    0 after).
- **In place:**
  - A loop's straight-line travel comes out and becomes its stride (metres a cycle).
  - A start's or stop's smoothed path comes out, and its travel is stored as its stride.
  - A turn's smoothed yaw also comes out; its angle is in the pack.
- Starts and stops are trimmed to the change itself (Mixamo's start stood for 0.4 s and walked on for 1.5 s).
- The texting walks are cut to one cycle, because the clips' texture is a row a frame and WebGL2 only promises 2048.
- **Head scale:** 1.06, as the old clips have it.
- **Phone:** shows only in the texting walks, in the hand Mixamo holds higher.
- **Checks:** NaN, the loop's wrap, soles under the ground, knees, leg reach. Told: speed, stride, steps a minute
  (cycles found by the ankle path's self-similarity), planted-foot slide (median 1–6% on most clips, 17% on the jog),
  hip heights.
- Contact sheets through tools/npc/gait_sheet.mjs (the output copied in as gait.*): natural heel strike, arm swing,
  the woman's feet closer to the line, two-handed texting with the head bowed.

| Clip | Mixamo | m/s | Steps a minute |
|---|---|---|---|
| walk | Standard Walk | 1.38 | 103 |
| walkF | Female Walk | 1.12 | 103 |
| walkStroll | Male Standard Walk | 0.93 | 95 |
| walkBrisk | Male Standard Walk, Speed 80, Stride 80 | 1.34 | 100 |
| walkFBrisk | Female Walk, Speed 75, Stride 65 | 1.69 | 133 |
| walkOld | Old Man Walk, Stride 100 | 0.55 | 78 |
| walkFOld | Female Walk, Speed 65, Stride 30 | 1.26 | 120 |
| walkPhone, walkPhoneF | Walking While Texting; Texting And Walking | 0.80, 1.05 | 90, 109 |
| jog, run, runFast, sprint | Slow Run, Medium Run, Fast Run, Running | 2.76, 4.12, 4.99, 3.33 | 164, 212, 225, 171 |
| runF, runPlay | Female Run Forward, Happy Run Forward | 4.50, 3.19 | 200, 133 |
| walkStart(F), walkStop(F) | Start/Stop Walking, Female Start/Stop Walking | 0.48–0.61 m over 1.1–1.6 s | |
| walkTurn180, walkTurnL, walkTurnR | Walking Turn 180; Walking Left Turn, plain and mirrored | -161°, +35°, -35° | |

### The pack

- **pack_models.py:** CLIPS has 34 names (14 new after the first 20, which keep their places). A clip comes from
  Mixamo's bake first, then the gait's, then spiderbench's. The head-load walks stay the gait's.
- **Staged:** with the old walks, the repack reproduced the live files byte for byte, so only the clips changed.
  - people.bin 2.01 → 2.33 MB (+0.32 MB, loaded after the city is flyable).
  - Clip frames 1,565 → 2,015 (under WebGL2's guaranteed 2048).
  - The clip texture 0.9 → 1.16 MB of GPU memory.
- **Installed:** people.bin, people.json and src/mixamo.* (backups in the session's scratchpad). Old and new code read
  either pack.

### The simulation (ped.rs)

- **Clip table:** N_CLIP 20 → 40 (lib.rs, src/npc/assets.ts). New C_* 20–33. Mixamo's clips are used only where the
  pack has them (`has_clip`).
- **Which clip:**
  - Women walk their own walk and brisk walk.
  - Older women walk walkFOld; frail old men the old man's walk.
  - A woman texts the woman's texting walk.
  - Children at play run the happy run; a woman runs the woman's run.
  - A man runs the slow, quick, medium or fast run by speed.
- **One-off clips** (`play_once`, played from their first frame; ONCE_START, ONCE_STOP, ONCE_TURN) are for plain
  walkers only (no head load, not jogging or running):
  - **Start:** stepping off the kerb to cross after waiting over a second; their pace eases up from 0.3 over the clip.
  - **Stop:** arriving to wait (begin_wait from a walk). The stop's steps carry them its distance on, slowing to
    nothing, then they idle. No crossing until stopped.
  - **Turn round** when their facing would swing over 2.4 rad (going back); **turn left or right** at 0.6–1.4 rad.
    The facing eases at 0.09 (round) or 0.15 a step instead of 0.3, and the pace drops to 0.3 (round) or 0.85.
- Measured (`gaitcheck`, 200 s at Makola; it now reads 40 clips and counts these): a minute brings 58 starts, 79
  stops, 68 turns round and about 410 left or right turns across about 600 people.

| Steps a minute | Before (procedural, 22 Oct) | Now | Research |
|---|---|---|---|
| Men | 105 | 101 | 103–111 |
| Women | 112 | 112 | 110–119 |
| Older men | 103 | 104 | 102–106 |
| Older women | 94 | 101 | 110–114 |
| Children | 142 | 143 | 131–152 (running 4.1% of the time) |

- **Contacts,** with Mixamo's starts, stops and turns on against off (`trafficcheck PEOPLE=people.json`, 4 places x 2
  seeds): people inside a vehicle 1,544 → 1,382 samples (pairs 602 → 545), vehicle contacts 291 → 241. Within the
  spread, and no worse.

### The viewer (editor only)

- **Assets panel:** a Full-body people section (src/editor/modules/assets.tsx) in place of the disabled "Standing
  person" card. It shows the twelve people as cards, read from people.json alone.
- **The window** (src/editor/ui/HumansLibrary.tsx, styles humansLibrary.css, mounted in boot.tsx) is like the vehicles'
  one:
  - the people at the left;
  - the person large in the middle, drawn by the game's own people program from a one-person record texture
    (src/editor/peoplePreview.ts);
  - the clips grouped at the right (Walks, Starts and stops, Turns, Runs, Standing), each with its source, frames,
    speed, stride or distance, and steps a minute;
  - pace, play, ground moves, and the look (skin, hairstyle, hair colour, face, top, bottom, sandals, build).
- The floor goes by at the clip's speed. Starts, stops and turns replay with a 0.7 s hold, and a turn turns the person.
- Drag to orbit, wheel to zoom; ← → the next person, ↑ ↓ the next clip, Space pauses, Esc closes.
- Checked in the browser:
  - built-here and Sketchfab people both draw and face their travel;
  - walk, run, start, the woman's texting (phone in the right hand, head bowed) all look right;
  - the turn round turns -161° over its second.
- Not in the shipped game: the editor is `__EDITOR__` only.

### Cost

- **Worker step,** native, with Mixamo's clips on against off in the same build: medians 0.53–0.65 ms both ways.
- **Worker step in the game** (tools' uncapped browser, High): 0.77, 0.70, 0.73 ms at kerb, Ridge and Makola, at load
  5 to 6. Before, at load about 3: 0.68, 0.66, 0.72.
- **Frame:** no shader or draw changed; the same texelFetch per bone. GPU +0.26 MB for the taller clip texture.
- **Download:** +0.32 MB, after the city is flyable.
- **Module:** 290 → 288 KB.
- **Not measured:** the frame with street life on and off. Nothing in the frame's work changed.

### Open

- **Older women** step 101 a minute, not 110–114. Mixamo's Stride slider shortens the steps little.
- **Turns:** left and right are frequent (any 35–80° change of facing while walking); the right threshold wants
  watching in the game.
- **Female stop** ends at 0.26 m/s, Mixamo's clip settling late.
- **Shared files edited** (others' hunks in them): pack_models.py, src/npc/assets.ts, wasm/accra-sim/src/lib.rs and
  ped.rs, src/editor/boot.tsx and modules/assets.tsx.

### 23 Oct 2026, later: "people are moving slowly"

Kobina: "the new movement animations are in place but people are moving slowly, why?"

Measured in the game (a probe reading the snapshot in the tools' uncapped browser at the kerb and Makola poses: each
person's speed from their two places, their clip, its pace, steps a minute, and the speed their feet imply, scaled by
the person's size and body):

- **People were not slower.** Walking speeds were 1.1–1.5 m/s, as set, and in the walks the feet kept to the ground
  (body against feet 1.00).
- **Slow, long steps.** The Sketchfab people (the detailed ones nearest the camera) have hips 6% (the man) and 10%
  (the women) higher than the rig's. So a clip carries them that much further a step, on top of their own size (up to
  1.08). In Mixamo's long-stepping Standard Walk the Sketchfab men stepped 86–96 times a minute at 1.3–1.5 m/s, and
  the women 87–105. Measured: 103–111 and 110–119.
- **Gliding through one-off clips.** In starts, stops and turns the legs ran slower than the body:
  - turns 1.5–1.9 times;
  - the turn round 6 times;
  - starts 3 times;
  - stops 4–12 times: a stop played while they slid up to 2.5 m/s to the spot, and the corner catch-up sprint (1.7 times
    their pace) ran under them.

What changed:

- **The walk by cadence** (ped.rs walk_clip): of the walks that keep the feet on the ground, the one whose steps come
  nearest the measured cadence at that speed. Men 107 a minute at 1.36 m/s, women 115 at 1.26, past seventy 104 and 112
  at 1.12, children 140 at 1.27, rising with the square root of speed. A pace far from the clip's own (under 0.8 or over
  1.3) is penalised. It is chosen every fourth step per walker, staggered; the pace follows every step.
- **Quicker-stepping walks:** Mixamo's Male Hurried Walk is back (walkHurry: 133 steps a minute at 1.37 m/s, 0.62 m
  steps). The woman's quick short-step walk (now walkFQuick) serves all women, not only older ones. 35 clips,
  2,042 frames.
- **One-off clips move people as their steps do** (once_speed: a start up from nothing, a stop down to nothing, a turn
  at its mean, scaled by the person's stride):
  - **Start:** played up to 1.6 times its own pace, so it ends near walking pace. It carries them at its speed on the
    road, and on the pavement too if it outlasts a narrow road's crossing.
  - **Stop:** the waiting spot moves on by the stop's own distance. They walk to it at their pace (no catch-up sprint),
    and the stop plays over the last of the way at up to twice its pace, carrying them in at its speed. They face the
    road only once there.
  - **Left and right turns:** played at their pace, with the catch-up held to 1.15.
  - **Turn round:** moves them only as far as its steps do (about 0.08 m/s).

Measured after, in the game:

- **Sketchfab men:** mostly the hurried walk, 112–122 steps a minute; the fastest keep the standard walk at about
  100–109, near the measured cadence at 1.5 m/s.
- **Sketchfab women:** the quick walk, 106–112; the slowest stay on the woman's walk at 90–97.
- **Built-here people:** 105–132.
- **Body against feet:** walks 1.00; turns 1.00–1.15; turn round 1.00.
- **Native trace of a start and a stop:** drawn speed equals the clip's step by step (start 0 → 1.19 m/s, stop
  1.20 → 0).
- **gaitcheck** (built-here people only: its table has no Sketchfab people): men 105, women 115, older men 112, older
  women 98–101, children 145.
- **Contacts** (trafficcheck PEOPLE=, 4 places x 2 seeds): people inside a vehicle 1,382 → 1,306 samples, pairs
  545 → 565; vehicle pairs 241 → 263 (within the spread).
- **Step time,** one run at a time at 1452,-6845: 0.38 ms with the choice by cadence, 0.38 with the previous build,
  0.38 with Mixamo's clips off. An earlier 0.58 → 0.83 was eight checks sharing the machine.
- **Module:** 292 KB. **Pack:** people.bin 2.35 MB.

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

## 24 Oct 2026: editing the city's kerbs, furniture, traffic lights, boards and gates; gate and shop gate models

Kobina, with twelve pictures (three of the old gates, four of kerbs running across carriageways, five of shop gates):
"on some roads, there are curbs in wrong places ... in some locations gates are in wrong places ... some street lights
aren't well placed ... some traffic lights ... some road signs ... some signages / billboards aren't well placed.
unfortunately I'm unable to edit all of these. let's make it possible to edit these. the curb editing experience
should be like the wall editing one. I should be able to delete any instance of these entities too ... the gates you
made are crap (they look like walls) ... like we have wall variations, let's make gate variations too. like walls, we
should also be able to place gates. another thing that I want fixed it shop gates. The one you used across the city
seems like the building shader. Let's make it better ... make them so they can be applied to the various shops."

### Where they came from (read first)

- **Kerbs:** the road pack's kerb lines (pipeline roads.py: the outline of the kerbed surfaces inside the kerb zones),
  per chunk, no id. They land on carriageways because a way with one kerbed side gets a zone over both sides
  (roads.py 2276), concrete surfaces are "paved" in the profile but not KERBED (an asphalt/concrete boundary inside a
  zone becomes a kerb, straight across a side road's mouth), and every edge of the union in a zone is kept with no
  sliver filter (gores, slip roads, roads shifted apart). Fixing that is a pipeline change and a re-bake (the roads
  session's stage); not done here.
- **Street lights, signs, bus stops and shelters, billboards, kiosks, stalls, bumps, palms, bollards:** the road
  pack's furniture (roads.py rules; billboards 6 to 11 m behind the sidewalk with only a 3.5 m clearance check, which
  is why they stand on walls).
- **Traffic lights:** signals.json's sites and heads (High and Ultra draw them as src/traffic/signalPoles.ts poles).
- **Junction boards and speed limits:** made at run time from the sites (src/render/signs/roadside.ts).
- **Gates:** the plots stage cut a gap in a compound's wall for each (a slab and two posts in the walls' building
  material: the corrugated-cladding look, hence "like walls"); OSM barrier=gate nodes stood where mapped, heading 0,
  often on roads.
- **Shop gates:** the facade shader's flat grey rippled rectangle on the mixed and market buildings' shop bays; on the
  route streets a flat quad with the cladding's upright ribs.

### Built: editing (all presets where the thing exists)

- **Kerbs** (src/editor/modules/kerbs.tsx, panels/kerb.tsx): as walls are. A click picks a kerb in any block near the
  camera (the editor's worker reads a block's kerbs and furniture out of the road pack: `roadbits`, blockData
  `blockRoadBits`, the blocks round the camera read twice a second while editing, 48 kept); its line and nodes show
  (drag, double-click to add or take out, Ctrl/box to pick several, Delete them); the gizmo moves and turns it; the
  context menu on a stretch has **Delete this stretch** (a new `cut` on draw.ts's OutlineOwner: the kerb keeps the
  part before it, the part after becomes a drawn kerb); Delete or the eye takes a city kerb out. Properties: paint
  (as the city has it / bare / black and yellow / black and white), turn round (the carriageway on its other side),
  back to where it was. **Draw Kerb** in the Roads group. Saved in `blocks[k].kerbs` (`edits` by the kerb's index
  among the block's road lines; `added`). src/gen/roads.ts builds the kerbs and their gully grates from the edits
  (regen `detail` and `roads`).
- **Street furniture, traffic lights, junction boards** (src/editor/modules/furniture.tsx, panels/furniture.tsx): one
  module, three sources, picked with a click on what is drawn (a box per kind in the thing's own frame; looked for
  along the ray, because the depth pick sees through a thin pole to what stands behind it), an entity only then.
  Move, turn, Delete (the eye or undo brings it back), "Back as the city has it". A street light also gets the placed
  ones' bracket, lights, lamps and solar panel. Saved: road furniture in `blocks[k].furniture` (by index among the
  block's; src/gen/roads.ts furnEdited moves, turns and restyles the record), traffic lights in `heads`
  ("site:head", src/traffic/headEdits.ts, a mast or a post with its heads picked as one), boards in `boards`
  ("site:approach:b|s", junctionSigns takes the edits). Utility poles are left out (their cables run between them).
- **A junction with all its lights deleted signals nothing:** headEdits marks the site `off` and turns the city's
  stop lines on its approaches off in the simulation (new `signal_off` in wasm/accra-sim placed.rs, keeping what was
  there to put back; the junction found with the placed lights' probe). A placed light there makes a site of its own.
  The sim wasm was rebuilt (`npm run wasm -- sim`, the working tree's Rust).
- **Gates** (src/editor/modules/gates.tsx, panels/gate.tsx): picked with a click (from the renderer's records, any
  block near), Move/turn, Delete, Properties: style, width, height, paint (named or any colour), piers, lamps on the
  piers, facing and turn round, "wall up the gap when it is taken out or moved" (on by default for a generated gate),
  back as the city has it. **Gate** tool in Walls and buildings: clicked on a wall it stands in it facing the road
  nearest; elsewhere where clicked. Saved in `blocks[k].gates` (`edits` by index among the block's gates; `added`).

### Built: gate models (Quality.gates, gateFar: High 120 / 300 m, Ultra 200 / 450, Low and Medium 0)

- src/render/kit/gates.ts: eight styles (sheet panels, bars over sheet, spear bars, ribbed sheet, sheet with a door,
  the burglar-proof lattice, arched top, sliding), three width classes (1.1, 2.6, 3.8 m: one leaf, a pair, a wide
  pair) stretched to the gate's width and height, a far model (frame and sheet, or a frame and a few bars). Flat sheet
  in the kit's smooth paint (the chipped steel scan put white scratches over a whole leaf), frames and bars and the
  ribbed cladding in the painted sheet's scan. A globe lamp for some piers.
- src/gen/walls.ts: gates go out as records (GATE_REC 12 floats) when `gateKit`; the piers stay in the walls' mesh in
  their wall's render (plinth, shaft, band, cap, chamfered top or a lamp). The walls job now also: applies gate edits,
  stands OSM gates in the nearest wall (along it, cutting it) and drops those with no wall within 2 m, cuts a placed or
  moved gate's opening out of the walls it stands in (and of the blocks about it: `round`), walls up a generated
  gate's gap when it is deleted or moved. Gate style by seed (sliding only where 3 m wide or more), paint by seed.
- src/render/gates.ts: a draw per archetype in use (24 near, 6 far, 2 lamps), one program (`propskit-gate`), records
  sorted into levels when the chunks change or the camera has moved 20 m; models made the first time wanted, one a
  frame. With the Walls city layer.
- Triangles: near 220 to 1,716 (lattice wide 1,716; sheet pair 628; spear pair 460); far 44 to 184; lamp 112 / 56.

### Built: shop gates (Quality.shopGates, shopGateFar: High 80 / 200 m, Ultra 140 / 320, Low and Medium 0)

- src/render/kit/shopGates.ts: the five from his pictures: perforated roller grille (the holes drawn in the material
  over smooth slats, the shop's light through them at night), roller shutter (slats 75 mm), frameless glass doors with
  long pull handles and patch fittings (fixed panes either side on a wide front), the steel bar lattice with its lock
  box, ribbed steel doors with a hasp and two padlocks. Shut or open (rolled up into the box; a pair swung out square
  to the wall). Made for a 2.7 m opening, stretched to the bay's.
- src/gen/buildingDetail.ts: a record per shopfront bay on the shader's bays (`bayLayout`), BPROP.shopGate 31,
  variant = kind | open << 3 | width (5 cm) << 4 | height code << 11 | seed << 16. Kind by the building's seed
  (roller shutters 30 %, grilles 24 %, lattices 20 %, ribbed doors 16 %, glass 10 %), 45 % of bays open.
- The route streets' authored shops (src/gen/hero/build.ts shopsBay) emit the same records in the detail pass, leave
  their drawn shutter out and show the room behind; ShopsSkin.gates sets an area's kind.
- src/render/shopGates.ts: Props hands the records over (`props.shopGates`, building detail keys and the authored
  buildings' at 60,000,000 + chunk), a draw per archetype (18 at most), `propskit-shopgate` (paint, PERF holes, GLASS).
- The facade shader (materials.ts): within `FACADE.uShopR` (= shopGateFar) every shop bay shows its inside behind the
  model; beyond, its own shutters. Open shops' insides glow dimly at night, a third of them dark.
- Per building in Properties (Shops section of a mixed or market building): Shop gates (its own by place, or one of
  the five), Open share; BuildingEdit.shopGate / shopOpen. A shop-only edit leaves the building's detail on (any other
  edit still makes it bare, as before).
- Triangles: perforated 96 shut / 84 open; shutter 432 / 84; glass 296; lattice 1,456 / 1,260; ribbed 524 / 360; far
  24 to 132.

### Checks

- `tools/streetedit/editcheck.mjs` (real clicks round Danquah Circle, Osu): kerb picked, deleted, undone, two nodes
  added, a stretch deleted from the context menu; a street light picked, moved 2 m (its edit), deleted, undone; a
  traffic light picked, deleted, undone, the junction off with all its lights out and on again; a junction board; a
  city gate deleted (its gap walled up); the Gate tool in a wall; Draw Kerb. All pass, no page errors. The first
  tries failed on the test's own framing (a camera aimed with the target's height wrong; one inside a house, which the
  depth picker sees from inside since it draws both faces; a double-click off the canvas under the Properties dock).
- `tools/editor/toolscheck.mjs --steps=groups,avail,paths`: Gate in Walls and buildings, Kerb in Roads, Gate greyed
  on Low; no console errors.
- `tools/gates/gateshots.mjs` (a test wall and row of placed gates on Black Star Square: every style, a gate for
  people, a wide one, slant, behind, far), `tools/shopgates/shopshots.mjs` (Kaneshie's shops, each kind shut and open,
  `--night`, `--hero` the route streets' on Kwame Nkrumah Avenue).

### Cost

Measured 24 Oct 2026 on the development machine (Apple M3 Pro, Chromium uncapped, Playwright pages, 1920x1080 High,
2560x1440 Ultra), load average 3.8 to 6.9. `tools/gates/gatesprof.mjs --what=gates|shops` (page A/B with the field 0
against the preset, 3 rounds interleaved; `--inpage`: the models' group hidden and shown, 6 pairs of 120 frames).
Poses: gate-street (a street of compounds in Osu, 4196, -5392), gate-air (35 m up), shops (Kaneshie, 1452, -6845),
shops-air (30 m up), jn-a, ring-eye.

- Gates, High: page A/B gate-street 7.30 → 7.30, gate-air 7.10 → 7.20, ring-eye 9.10 → 9.20, jn-a 10.0 → 9.4 (noise;
  reference drift 0.2 to 0.6). In one page: +0.1, +0.1, 0.0, jn-a +0.7 (pairs from -1.9 to +1.9: noise). Draws +11,
  triangles +46k at gate-street (15 near, 146 far). GPU memory about +5 MB.
- Gates, Ultra, in one page: gate-street +0.1 (61 near, 311 far), gate-air 0.0, jn-a +0.3, ring-eye -0.1.
- Shop gates, High: page A/B shops 8.80 → 8.80, shops-air 8.70 → 8.60, jn-a 9.50 → 9.50, ring-eye 9.00 → 9.20 (its
  pages streamed differently: draws 427 against 567). In one page: 0.0, +0.1, 0.0, 0.0. Draws +15 to +17, triangles
  +12k to +40k (36 near, 201 far). GPU memory about +1 MB.
- Shop gates, Ultra, in one page: shops -1.5 (consistent over the six pairs: shown, the models hide facade pixels the
  shader would shade), shops-air +0.1, jn-a +0.4 (noise), ring-eye 0.0.
- Main thread: nothing a frame; a sort of the loaded records when the camera has moved 20 m (gates within 450 m, shop
  bays within 320 m), not timed separately. Workers: the walls job's cutting and fills, the building detail's records,
  not timed separately. No download (code only).
- Editing costs only on an edit (a regen of the block's layers, a probe message for a junction turned off).
- Bench flight not run (Ultra fails its gate already on the AO; the other session's change is pending).

## 25 Oct 2026: pavements, medians, dirt and footpaths editable; rounded corners; dropped kerbs; paving designs; dirt with relief

Kobina: "I started rounding the corners of raised pavement, unfortunately, when I do the sharp corner side
walk/partition/median pavement still remain. 1. like the kerbs you drew that I'm able to edit now, let's make the
pavement selectable and editable. 2. there are areas where a curb and its pavement are lowered to the level of the road
(for blind people) either at both sides of a pavement of one side (sloped up). let's make it possible to do this for
painted roads' curbs and pavement and also for curbs and pavement you laid 3. when I select a paved area, I should be
able to edit the pavement design. 4. also let's add close up pavement blocks texture to paved places. I also want to be
able to select dirt grounds and foot paths. some you applied asphalt or dirt wrongly so I can edit them. Another thing I
want is texture for dirt grounds. They look like flat picture ... there areas where the dirt roads are not flat so let's
also get dirt textures that are for very rough ground" (with a dropped-kerb diagram: flush kerb, 1:20 ramp, side
tapers); then "https://polyhaven.com/textures/ground-terrain is a great resource ... doesn't have to be 4k, 1k-2k is
fine".

### What was built

- **Road surfaces in the editor** (`src/editor/modules/surfaces.tsx`, `src/editor/panels/surface.tsx`): the road
  pack's surface polygons of a block (raised sidewalks, medians, carriageways, shoulders, and the per-material unions
  that hold footpaths, parking and dirt grounds) are rows `surf:<block>:<j>`, picked with a click (pavements and
  medians over the road; a carriageway, footpath or dirt ground where no road of the road index is under the click;
  **Alt-click** picks the surface under a road or anything else: `src/editor/interaction.ts`), their outer ring the
  editor's outline (drag, add, delete corners; holes kept), moved and turned with the gizmo, deleted (the ground
  shows), back as the city has it. Properties: made of (the road layers, rough laterite, grass), and for block paving
  the design (pattern, colours, tone, laid along its edges or at an angle). The editor worker's road bits carry each
  block's surfaces (kind, layer, box, rings).
- **Drawn surfaces**: Draw Surface (flat, asphalt to start with) and Draw Pavement (raised, block paving, faced all
  round), rows under "Drawn surfaces". A drawn surface cuts the city's surfaces away under it (both layers: draped
  pieces less the drawn area's convex parts, `Cutter` in `src/gen/roads.ts`), and a raised city pavement keeps its side
  faces only outside it and gets faces along the cut, unless "Over the city's surfaces" keeps it a centimetre above.
- **Round this corner** (`src/editor/draw.ts filletCorner`, a submenu of radii on any outline's node, one or the
  selected corners): an arc tangent to both sides. On a kerb, the pavement behind it rounds about the same centre
  (radius less or more the kerb's 0.18 m width), and the reverse; and where the kerb turned right round a pavement, the
  sliver between the old corner and the arc on the road's side is laid as the road beside it is ("Corner fill", a
  drawn surface). That is what his corners lacked: the pavement and the road now follow the kerb.
- **Dropped kerbs** (`src/gen/drops.ts`, `src/editor/modules/drops.tsx`, `src/editor/panels/drop.tsx`): the Dropped
  Kerb tool puts one on the nearest kerb (city, drawn) or along the nearest painted road. Its field lowers kerbs (the
  section down to a 12 mm upstand over the flush length, tapers each end, or one end square) and pavements (a ramp back
  to the full height over `depth`, or "the whole pavement down" for a median crossing, both kerbs dropped), with blister
  paving (buff or red, `L.tactile` drawn in the road shader: 400 mm flags, 25 mm domes) on the lowered part. Laid by
  the city's kerbs, raised sidewalks, medians and drawn pavements (pieces broken on the ramp's lines, side faces
  lowered, furniture on them lowered) and by the painted roads' kerbs, footways and risers (stations added at the
  breaks). Saved per block (`blocks[].drops`); the painted roads rebuild after the edits reach the workers.
- **Paving**: the block paving's pattern is worked out before the texture fetches, and each block reads its own patch
  of the clean concrete scan (an offset per block), so the fetches every layer makes (they read the paving scan and
  threw it away) give the blocks grain, pores and a normal; chipped arrises. Three new patterns (basketweave, 400 mm
  square slabs, stack bond) and four schemes (charcoal, yellow and grey, red/yellow/grey, buff): the colour's g byte
  keeps the pattern's high bits in its low two (`paverParams`), old values read as before.
- **Dirt**: the road arrays' laterite is Poly Haven's red_dirt_mud_01, gravel gravel_road, and a new tenth layer rough
  laterite (`L.lateriteRough` 13 → texture layer 9) brown_mud_dry recoloured to laterite; the ground arrays' laterite,
  earth and mud are red_mud_stones, dry_ground_rocks and brown_mud_dry (1K, CC0; `pipeline/accra_pipeline/textures.py`
  takes "ph:" assets; ATTRIBUTION.md). The roads' normal maps carry each scan's height in blue (z rebuilt in the
  shader), and `Quality.dirtRelief` gives earth and gravel relief close up: High 2 (offset mapping, two reads of the
  height a mip coarser), Ultra 12 (parallax occlusion, steps by the view: a third looking down), `dirtReliefFar` 25 /
  40 m; Low and Medium 0 (no code). Laterite's colour pull halved (the new scan is red already).

### Checks

- `tools/streetedit/surfacecheck.mjs` (real clicks round Danquah Circle): a pavement picked; a corner rounded from the
  node's menu, its kerb with it (and the road laid up to the new kerb); concrete; basketweave in yellow and grey;
  square slabs; deleted, undone. A dirt ground in Labadi: a click picks the road on it, an Alt-click the surface; rough
  laterite. Draw Surface (rough laterite cut into asphalt) and Draw Pavement. A dropped kerb on a kerb with a pavement
  behind it, ramped and level. All pass. The painted road (world.json's one) took a dropped kerb too (pictures).
- `tools/streetedit/editcheck.mjs` (yesterday's kerbs, furniture, lights, boards, gates) and
  `tools/editor/toolscheck.mjs --steps=groups,avail,paths` (Pavement, Surface, Dropped Kerb in the Roads group): pass,
  no console errors.

### Cost

Measured 25 Oct 2026 (Apple M3 Pro, Chromium uncapped, Playwright, 1920x1080 High, 2560x1440 Ultra), load average 4 to
5.5. `tools/streetedit/reliefprof.mjs` (page A/B with `dirtRelief:0` against the preset, 3 rounds; `--inpage`: the
relief's range set to 0 and back, 16 pairs of 120 frames). Poses: dirt-eye and dirt-down (a laterite road in Labadi,
5200, -4797, eye height, looking along it and 30° down), dirt-air (20 m up), pav-eye (Danquah's paving), jn-a, ring-eye.

- First form, 8 steps of parallax occlusion on High: +0.48 ms at dirt-down in one page (+0.22 with 16 pairs and 6
  steps, the steps mattering little): over a feature's share, so High was reshaped to offset mapping.
- High as shipped (offset mapping): dirt-down +0.06, dirt-eye +0.02 in one page (16 pairs), within noise; page A/B of
  the first form: dirt-eye +0.05, dirt-air +0.05, ring-eye +0.07, jn-a noise (2.5 ms between rounds of one variant).
- Ultra (12 steps): dirt-down +0.32, dirt-eye +0.20, dirt-air +0.04, pav-eye +0.02 in one page; Ultra frames here are
  20 to 38 ms (its AO, the other session's), so about 1% of them.
- Paving grain: no switch; the same fetch count as before (the paving's fetches read the concrete scan instead of the
  thrown-away paving scan), not measured separately.
- Download (after the city is flyable): the road arrays High downloads 4.42 → 5.19 MB (ETC1S albedo 1.83 → 2.00,
  normals 2.20 → 2.76, ORM 0.39 → 0.43), Ultra 9.68 → 11.29 (UASTC albedo 7.09 → 8.10); ground 5.18 → 5.35 MB. GPU: a
  tenth layer in each road array (about 2 MB).
- Surfaces, drops, cuts: no draw, no frame cost; work in the workers only for edited chunks (not timed); the editor's
  road bits per block carry the surfaces too.
