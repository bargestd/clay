# Water features and rivers from the fountain project

Kobina, 12 Nov 2026: "bring in the fountain and river from /Users/kobina/WebstormProjects/fountain", with a list for
the river tool (draw the fountain's river, general depth and node depth overrides, joining the sea and merging like
dirty and clean water, the centre path in Clay's yellow, the fountain river's settings grouped with the Scrubby
slider, shore settings) and a Water Feature tool (indoor wall types, Tiered, Floating Pond, Dry Deck; placed or drawn
by type; edited by selection and Properties), all in the toolbox's Water group.

Dev server: launch config `accra-waterfx` (:5262, HMR off: reload by hand). Uncommitted.

## What is built

**His code, in as it is.** `src/render/fountain/vendor` is `~/WebstormProjects/fountain/src` copied with `cp -R`,
changed only at seams marked `ACCRA` (its README lists them). Typechecks clean in the game.

**The frame.** `src/render/fountain/index.ts` `Fountains`: made the first time a water feature or river exists (or at
load when world.json has any). One pass in the lighting chain right after the scene (`FountainPass`): a half-size
copy of the frame with its depth (what his water refracts), the pools, the rivers' water, the jets, sheets and drops
into the scene's own buffer against its depth, the mist in its own small target laid over, the frame kept half size
for the rivers' mirror. Nothing runs with none in view. The sky's probe is a small cube of the game's sky dome,
redrawn when the sun moves half a degree. `Quality.fountains`: High and Ultra 1, Low and Medium 0 (they draw the scene
straight to the screen: no frame or depth for the water to read). The fountain project's own preset of the same name
sets its detail, less the particle fluid (unmeasured here).

**Water features.** `src/data/waterFeatures.ts` (records, the four kinds as specs of his system, adapted from his
designs), `src/editor/modules/waterFeatures.tsx`, `src/editor/panels/waterFeature.tsx`. The tool (`place.waterfeature`,
Water group) shows the kinds in the options bar; Tiered, Floating Pond and Dry Deck are placed with a click, a Wall
is drawn along its foot (each straight run a wall; style sheet / film / both / rain curtain; Flip turns its trough to
the other side). Gizmo moves and turns them. A basin's floor marks the stencil so the terrain leaves it (the drains'
cut). Seen working in the city at Black Star Square from the console (tiered, pond, deck, wall) before the editor
module was written.

**Rivers.** `src/data/rivers.ts` (records: a river's width and depth, a node's own only where set; the shore's and
sea's settings), `src/render/fountain/rivers.ts` (his river scene as it is, built in his worker on the game's ground
sampled round the rivers; its ground tiles only where the river carved; the terrain drops its pixels standing above
the carved ground: `terrain.ts setRiverCut`, the cut nodes' material, `RIVER_CUT`), `src/render/fountain/plume.ts`
(where a river meets the sea: its mouth held at sea level, its water run out over the sea in a plume that fans and
mixes in; its own pass after the sea's composite). Editor: `src/editor/modules/rivers.tsx` (the River tool now draws
these; its path is the editor's path, in Clay's yellow; banks drawn for the selected river), `src/editor/panels/
river.tsx` (River, Nodes (the picked nodes' own width, depth, flow, falls, bed, pinned level, each back to the
river's), Shore, Bed, Surface, Ripples, Foam, Falls, Plunge pools, Sea; every number a scrub field: `slider` items'
new `scrub` flag). The rivers drawn before (water bodies) stay as they were.

Checked in Node: the build on a synthetic slope, 330 m of river: 257 ms in the worker, 15 ground tiles kept of the
grid's, a node's own 2 m depth over the river's 0.9 m.

## Not done or not checked

- The editor tools, Properties and rivers have **not been seen in the pane**: it was hidden for the rest of the turn
  (the page does not run there hidden). Next: draw a river and each feature kind, check the cut, the banks, the plume.
- **Not measured** (perf-gate): no before/after yet. Cost by design: nothing with none in view; with one in view a
  quarter-size copy, the water's own pixels, the mist at a quarter or half.
- Low and Medium: no water features or rivers of this kind (`fountains: 0`). Kobina to decide: an HDR frame for them
  while water is in view, or a cheaper form.
- The water does not take the city's sun shadows yet (his water reads one shadow map; the game's is a cascaded atlas).
- No bank handles, end outlines or fall lips in the editor yet (his editor has them); widths are set per node in
  Properties. No rocks tool.
- One build for all rivers: a long river coarsens the ground grid (1.2 M cells at most).
- The river ground's dry bank colour is his gorge's grass, not the city's ground classes.
- The cut material's program compiles the first time a river is made (a hitch once).

## 12 Nov 2026 (later): what is in a river, and its parts shown or hidden

Kobina: "add options to add bed furniture like rocks, under water plants, even ones that grow out above the water or on
top like water lily, fishes. make it possible to toggle hide/show for the parts" (his list after "the parts:" was cut
off: taken as all of them).

- **Rocks**: the fountain's own (the water foams and wakes round them), laid along the river before its build
  (`riverLife.ts riverRocks`): how many a 100 m, size, the share standing out.
- **Plants and fish**, laid out in the river's worker after the build from its carved bed, level and flow
  (`riverLife.ts`; the worker is now `riverWorker.ts`, the fountain's build plus this): Sea Life's tape grass under the
  water, reeds and papyrus along the edges and water lilies (with flowers) on slack shallow water (new models,
  `riverModels.ts`, in Sea Life's form), Sea Life's tilapia, silver catfish and mudfish in groups (`buildGroup`).
  Drawn with Sea Life's own materials (exported from src/render/seaLife: `plantMaterial`, `fishMaterial`,
  `geometryOf`; its model helpers exported from models.ts), a draw a plant kind a 128 m cell in range and view, a draw
  a fish species (`riverLifeDraw.ts`). `Quality.riverLife` (range: High 180 m, Ultra 300), `riverLifeCap` (10k / 20k),
  `riverFish` (300 / 600); Low and Medium 0.
- **Parts** (Properties ▸ Parts, saved with the river): water surface, under water (the water's colour and light web
  on the bed), bed (its channel left to the city's ground), rocks, plants under the water, out of it, floating, fish,
  falls, plume at sea. Surface and falls hide at once; the rest rebuild the river (~0.3 s in the worker).
- Node test: 330 m river, 30 rocks, ~1,100 plants of five kinds, 11 fish groups; layout 3 ms in the worker.
- Seen in the pane at Achimota: rocks with their wakes, reeds, papyrus, tape grass under clear water.

Fixed on the way: the terrain's cut material went over the fragment shader's 16 textures with the river's (the
terrain over a river failed to draw): the river-cut nodes leave out gpuocean's inland frame. The water's shadow
sampler had no texture (GL errors: a 1-texel comparing depth texture now). The rivers' kept frame was never cleared
and fed NaNs back through the mirror: cleared, and kept finite. The city's grass blades grew up through rivers: they
read the river cut too (`RIVER_CUT_U`, `inRiver` in src/render/grass.ts). The banks' dry ground was the gorge's pale
grass: the city's olive and laterite now.

Open:
- **Black frame with plants in the river**: with the lilies/plants drawn, the river water made a non-finite colour
  somewhere and the AO's blur spread it over the frame. Guarded at the water's output (its colour kept finite, else
  what is behind it); not yet reloaded to check (Kobina was using the page). Check first next time.
- Achimota Forest's trees stand in a river drawn through it: the vegetation does not know rivers.
- Lilies and fish not yet looked at closely; frame cost not measured.

## 12 Nov 2026 (later still): his river tool, the bank's edge

Kobina: "the river shaping gizmo here is different from the one in fountain. why? apart from the central spine path
color did I ask you to change something else?" He had not: I had used Clay's path nodes and drawn plain bank lines,
my own choice. Now the fountain's own river tool (vendor/river/editor.ts, its overlay.ts) runs inside the editor at
marked seams (`RiverEditorHost`): his nodes, bank handles (width across, where along), ends' outlines, fall lips,
chevrons, handles hidden behind what is in front (his depth test and readback, while a river is selected in the
editor only), his drags and double-clicks; Clay routes the presses (`pressAt`), double-clicks (`doubleClickAt`) and
Delete/Esc on picked nodes to it, and keeps the undo (each change one step), the selection and Properties. A change
comes back into the river's entity (`recFromRiver`: a node's own width or depth kept only where it differs from the
river's). The centre path is Clay's yellow, the one change he asked for. The Nodes section follows his tool's picks.
Kobina used it in the pane at once: a node put in, a bank dragged out and along; Properties showed that node's own
left bank and the river's right.

"the bank edge ends abruptly, it should fade out": the terrain over a river's carved ground no longer stops on one
line. The ground as it was reaches out over the bank's top in patches (world-space noise, a metre or so), fewer the
further the bank is cut below it, none past 0.3 m (`riverCut` in src/render/terrain.ts RIVER_CUT_FN); the grass
blades follow the same rule. Not yet looked at closely.

The black frame with river plants: gone after the reload (the water's output kept finite).

## 13 Nov 2026: a river's level and shores; pools' shape and edge; jets as their own sets

Kobina: "for the river I want to be able to set: 1. as part of it's position, an outer node's shore length 2. the water
level, I created a river it made a deep hole in the ground and the water was vary low and not way to set the level";
"for the fountains the controls aren't great ... the tiered one needs shape settings for its base pond. that pond's
edge need setting to define look and how it fits into some places ... the tiered one comes with the laminar flow jet
and a set of floating kinds. these should all be separate. using a number of them should be explicit and separate".

**Why the hole.** The fountain's rule: a river's level is the ground at its centre less 0.28 m, and never rises
downstream. On the city's uneven ground the first dip it meets sets its level for the rest; past it the bank is cut
down to that level (Node test on a slope with a 2.5 m dip: the water 2.3 m under the ground after it; drawn uphill,
4 m all the way). In the pane at Achimota: the water 0.75 m under the ground at the river's far end.

**River's water level** (Properties ▸ River ▸ Water level, `levelMode` in src/data/rivers.ts; build.ts `levels`
seam):
- Follows the ground: his rule, with how far under the ground (`levelBelow`, his 0.28 m) a setting.
- Evened out along the ground (the default for the game now): the least-squares level that never rises
  downstream (pool-adjacent-violators over the rows), so rises are cut through and dips banked up over; falls on a
  cliff stay (a fall is a drop it keeps).
- Set at its ends: a level at its first node and its last (m over the sea; buttons put either at the ground there),
  straight between, never rising downstream.
- A node's own pinned level (Nodes ▸ Level) holds in each.
- Where the water stands over the ground its bed and banks are built up (a channel's bed filled, a bank raised over
  the shore's length; ground any river carved stays carved); the river's own ground then includes raised cells.
  Only in evened and set modes: his mode builds nothing up, as before.
- In the pane: all three change the river's level as asked (set 66.2 to 63.0: the water up to 0.86 m over the old
  ground mid-way, its bed built under it).

**Shore length on a bank handle** ("outer node": his model calls the bank handles a node's outer nodes): each bank
handle (orange) has a shore handle (sand) out past it, where the bank meets the ground as it was, and the shore's
line runs along the river on both sides; drag it across for that side's shore there (Alt both sides), double-click
it back to the river's. A node's own `sl`/`sr` (src/data/rivers.ts), eased along the river as the widths are
(build.ts rows, the carve and the wet band); Properties ▸ Nodes ▸ Shore; the river's own is Shore ▸ Shore length
(his taper). Switch flow swaps them. Dragged in the pane: node 3's right shore to 8.03 m, its bank and embankment
reaching out there, Properties showing its own right shore and the river's left.

**Pools** (tiered and pond; src/data/waterFeatures.ts `poolSpec`): round (radius) or rectangular (across, along),
depth; the edge: Raised / Seat wall / Low kerb / Flush presets and the coping's height (0 flush), width, the water
under it, the stone's colour and the tiles'. It stands on the highest ground under its edge; its stone reaches down to
the lowest (basin.ts `plinth` seam). The terrain is cut by each pool's opening at its coping's top (a no-colour mask,
the drains' stencil), not by its tiles: a pool sunk flush with the ground cut the ground in front of it at a low
angle the old way. Seen in the pane: a flush rectangular pool in Black Star Square's paving, no hole in front.

**Jets** as sets, each added on its own (Properties ▸ Jets: Geyser, Bubbler, Laminar arc, Spray jet, Crown, Tulip;
Copy, Remove): kind, one / a ring / a row, how many, ring radius or row length, turned, where in the pool, height (a
tulip: its bell's radius), lean and which way (to the middle, away, round; to the front or back), in the pool or on
the top bowl, its show (steady, rises and falls, on and off, a wave round them, one after another), lit. Each set its
own program channel. A new tiered fountain has none (its bowls' curtains only); a new pond one geyser. Jets that would
stand outside the water they are in are left out, and the set says how many. Node: a new tiered 3 nozzles (curtains);
16 arcs + 8 bubblers + a geyser on the top bowl 28 on 4 channels; a pond with a crown, four tulips in a ring and a row
of seven spray jets 20.

Not done: the pond/tiered rings do not follow a change of the pool's shape (they keep their radius; what falls outside
is left out); jet sets have no handles in the viewport (Properties only); the deck and the wall keep their own jets.
Not measured: the opening masks (a disc or quad a pool, no colour), the rest as before (perf-gate report still owed
for the whole water work).

## 13 Nov 2026 (later): jets and floating fountains as kinds of their own

Kobina, on the jet sets above: "jets I said laminar jets are a kind on their own". He meant kinds of water feature in
the tool, not sets inside a pool's Properties. So the Jets section is gone from pools, and the tool's bar has three
columns: Kind (Tiered, Floating Pond, Dry Deck, Wall), Jets (Laminar Jet, Bubbler), Floating (Geyser, Crown, Tulip).

- Each is an entity of its own (world.json `waterFeatures`, kinds `laminar`, `bubbler`, `geyser`, `crown`, `tulip`),
  placed one a click. One is one; Properties ▸ How many makes it a ring of them or a row (count, radius or length) only
  when set. Its own height (a tulip: bell radius), lean and which way (the way it faces / away; a ring: in, out,
  round), show, pumps, program speed, lights. Turned with the gizmo.
- Where it stands is worked out, member by member (`jetPlaces`): in the water of the pool it is over (the highest
  bowl's where it is over one), on the coping where it is on a pool's edge, else on the ground. A laminar jet on the
  ground whose arc lands in a pool is drawn with that pool. Properties says where ("It stands on the ground, arcing
  into Tiered."); a floating fountain on dry ground is warned.
- Drawn (`sceneSpecs`): a jet in a pool goes into that pool's spec (its own program channel), so it lands in its water
  and ripples it; one on the ground is a spec of its own with no basin (style 'none').
- A laminar jet placed in or within 6 m of a pool's edge faces the pool's middle.
- Picking: a click within 35 cm (more far off) of a jet's column picks the jet before the pool it stands in.
- A pool saved with jet sets in it (the earlier form, test data only) is split into the pool and a jet each at load
  (`splitOldJets`); world.json had none.
- Node test: a geyser at a tiered fountain's middle stands on the top bowl (y 3.04 over its ground); a laminar jet on
  its edge faces in (azimuth -90 at +z); a ring of 12 in the water; a laminar jet 9 m out on the paving lands 4.6 m
  from the middle and is drawn with the pool; a row of three crowns in a turned pond on a slope.
- In the pane (Black Star Square, High): placed from the bar a tiered fountain, a geyser on its middle, a laminar jet
  on the paving east of it, a bubbler in its water: four entities, one spec. The arc clears the coping and lands in
  the pool (seen at night; in daylight the glass rod is all but invisible against the pale paving, his shading). A
  click on the jet's nozzle picks the jet. Bubbler made a ring of 8 in Properties: 6 in the pool (one in its lowest
  bowl), 2 on the ground drawn on their own. A crown on dry ground warned; moved onto the water, drawn with the pool.
  Test entities removed after; nothing saved.

Files: src/data/waterFeatures.ts, src/editor/modules/waterFeatures.tsx, src/editor/panels/waterFeature.tsx,
src/editor/vendor/sculptor/ui/ToolOptions.tsx (the bar's columns), src/main.ts (one line: the game loads through
`sceneSpecs`). No vendored code changed. Not done: moving a pool leaves its jets where they were (select both with
Ctrl/⌘ to move them together); a jet over a river stands on the ground there. Not measured, as before.

## 13 Nov 2026 (later still): the laminar jet drawn as a path of nodes

Kobina: "the tool for placing the laminar should be path and nodes. also the current one doesn't allow setting where
the flow points to".

- **Laminar Jet is drawn, not placed** (`isPathKind`: wall and laminar). With it armed, a click puts where it springs,
  the next where it lands; each click after that is another arc from where the last one landed (a leapfrog). Enter
  or a double-click ends it; the bar's Nodes column has End it, Point back, Drop. Its record keeps `pts` (as a wall's)
  and `nodes` (each node's own: `h`, the height of the arc that springs from it).
- **Each arc is aimed at its landing node** (`laminarArcs`, src/data/waterFeatures.ts): what each end stands on is
  worked out (`standAt`: a pool's water, the highest bowl under it, a coping, the ground); the arc rises `jetH` (or its
  node's `h`) over the higher of its two ends; its upward speed is the system's own `speedFor` for that apex with the
  laminar column's drag (0.035/s), its lean the one that brings it down on the node at that height (the drag
  trajectory solved for the time it comes down, then the speed across). Too long for its height (a lean over 81°):
  flagged, it falls short, Properties warns.
- **Drawn** (`laminarSpecs`): an arc landing in a pool's water or a bowl goes into that pool's spec (splash and
  ripples on its water); arcs landing on the ground or a coping share a spec of the jet's own (no basin) per landing
  level (within 8 cm). The system lands a stream once it is under its spec's ground outside its basin from 0.05 s on,
  and a pool's ground is the highest under its edge, so an arc whose nozzle cannot be over that ground by then (a jet
  on lower ground beside a pool, an arc uphill) gets a spec of its own: its ground just under the nozzle, its basin
  (style none) a disc round the landing at the landing's height. Each such spec is about three draws (column, drops,
  mist). The pump runs as designed (flow 1): the arc's height sets its throw; Pumps is not shown for it.
- **Editing**: its nodes are the editor's path (draw.ts), drawn on what each stands on (the owner's `heightAt`):
  dragged, Ctrl/⌘ to pick more, Shift a run, Delete, a double-click on the path puts one in. A node keeps its own
  arc height when others are put in or taken out (`setPts` matches by place). Picked by a click on an arc (ten
  straight pieces an arc). Properties: the picked nodes' Arc height (theirs, or the jet's) and Back to the jet's
  height (the last node: nothing springs from it); Arcs (each arc, where from and to, how far), Arc height, Show (a
  wave or chase runs along the arcs), Turn round (`flipPath`: it springs from its last node, each arc keeping its
  height); Program speed; Lights. The gizmo moves and turns it whole.
- **Older ones**: a laminar jet placed with a click (earlier today) is made a path at load (`splitOldJets` →
  `oldLaminarPaths`): from where it stood to where it landed, one path per member of a ring or row.
- Node test (the system's own flight loop copied, landY and all): every arc lands within 1-4 cm of its node (7 cm on
  a 10.8 m throw across a pool): ground into a pool, pool water up into the top bowl, leapfrogs up and down a 1-in-5
  slope, ground into a turned pond from lower ground (was 8.5 m off before the disc spec), six nodes on flat paving
  in one spec.
- In the pane (Black Star Square, High, night): a tiered fountain, a path from the paving into its water and on into
  the top bowl, a five-node leapfrog ending in the pool; in the system every arc lands on its node. Node 2's arc
  height typed to 3 m: that arc rose, Back to the jet's height showed. Node 3 dragged with the mouse: the arc into it
  and the one out of it followed, node 2 kept its 3 m. A click on an arc mid-air picked the jet. One drawn with real
  clicks from the bar (Laminar Jet, two clicks, Enter); Turn round sprang it from the other end. Test pieces removed,
  nothing saved.

Files: src/data/waterFeatures.ts, src/editor/modules/waterFeatures.tsx, src/editor/panels/waterFeature.tsx,
src/editor/vendor/sculptor/ui/ToolOptions.tsx. No vendored code changed. Not measured: the frame (as before); the
landing splash on dry paving is the system's laminar splash, big white puffs at night.

## 13 Nov 2026 (last): every jet setting back on the laminar jet, and Direction as an angle

Kobina: "put back all the settings and add the direction ... the direction should be where they point, and should be
set as an angle". The path version had dropped Kind, How many, Lean, Leaning and Pumps (he had not asked for that).

- **Laminar jet, Properties** (src/editor/panels/waterFeature.tsx `laminarItems`): Kind (any jet kind), How many
  (One, a ring, a row; Count; Ring radius or Row length), Height, Lean, Leaning (a ring's: to the middle, away, round),
  Direction, Show, Turn round, Pumps, Program speed, Lights; with nodes picked, the arc from each picked node's own
  Height, Direction and Lean.
- **Direction is a compass angle** (0° north, 90° east, 180° south, 270° west). On a laminar jet it is its path's:
  setting it turns the path round its first node (a picked node's: the nodes after it round that node); dragging the
  nodes changes it. Lean likewise moves where each arc lands, out or in along its way (`aimLaminar`, solved with
  `reachOf` against what stands there), the nodes after it going with it. Height keeps the landing nodes (its lean
  changes). On a ring the Direction is a turn (deg, clockwise) from where Leaning points each one (`turn`).
- **The other jets** that lean (Bubbler, Geyser) have Direction too: one or a row, the way it faces as a bearing
  (`pointJet`: its turn); a ring, the turn. Their Kind select includes Laminar Jet.
- **A ring or a row of a laminar jet** (`laminarMembers`): copies of its whole path, a row across the way its first
  arc points with the path in the middle, a ring round its first node, each turned as Leaning says and then by the
  turn. Every copy's arcs aimed at its own nodes as one jet's are; a wave or a chase runs through the set, then along
  each one's arcs.
- **Kind switch** (`switchJetKind`): a laminar jet becomes a placed one at its first node facing the way its first arc
  points; a placed one becomes a laminar jet whose path goes 3 m the way it faced. Set, show, pumps, lights kept; no
  node data left behind.
- **Pumps** are back on it: at 1 each arc lands on its node; less falls short, more goes past.
- A laminar jet placed before it was a path loads as one record with its ring or row kept.
- Node test: lean set then solved back exact (10-75°); ring to the middle / away / round / turned 90 point as said;
  row across; bubbler ring azimuths turned 30; landing checks still 1-4 cm.
- In the pane (a background tab: Kobina was using the pane): Properties shows every section; Direction 45 turned the
  path round its first node, its length kept; Lean 30 brought both arcs to 30.0; node 2's Direction 180 pointed its
  arc south alone; a ring of 8 of a two-arc path drew 16 arcs; Bubbler kept the ring and the 45° direction with no
  node data; its Direction 270 pointed it west; back to Laminar pointed west; undo works. Nothing saved.
- Not measured: the frame (the pane was in use).

## 13 Nov 2026: the river's icon and cursor; committed

- Kobina: "change the river icon and cursor to" his SVG (a filled winding ribbon, 64 units). Fitted into the icons'
  3..21 box (`RIVER_D` in src/editor/icons.tsx, checked point for point against his, 0.002 units off at most): the
  River tool's toolbar icon and the river entities' icon draw it filled; its cursor is the path tools' pointer with
  it filled at the bottom right (src/editor/pathCursor.ts `FILLED`, through the car editor's filledPointerCursor). At
  the toolbar's 16 px it is a thin line: his ribbon is thin.
- **Committed 4eba910** (Kobina: "commit what you've done"; asked how, he chose "mine + what it needs"): this
  session's files whole and its hunks of the shared files, built as HEAD plus those in a temporary index (scratchpad
  commit/build.py), typechecked and built (editor and game) from that tree alone. Also in it because this work calls
  them: the cuttings' cut material and grade index (terrain.ts, grass.ts, terrainSampler.ts) and the car editor's
  filledPointerCursor. Left in the working tree: the laminar jet's nodes drawn on what they stand on (the module's
  `standHeight` and the owner's `heightAt`), which needs draw.ts OutlineOwner.heightAt, the bridges session's: commit
  it with or after theirs.

## 13 Nov 2026: the river's icon and cursor, his second drawing

- Kobina: "update the river icon and cursor to" a second SVG: a river's winding course as one stroked line (64 units,
  stroke 2, round ends). Fitted by its curves' true bounds (sampled, not the control points) into the icons' 3..21 box
  (`RIVER_D` in src/editor/icons.tsx, no longer exported); the icon is stroked now, not filled.
- Line widths, from a sheet at 16, 24 and 48 px and the cursor at 1x and 2x on sand and grass: his bends sit closer
  than lucide's lines, so at the toolbar's full 2 the top hairpin closes into a blob at 16 px. The icon draws at three
  quarters of the toolbar's stroke (1.5 at the default 2). In the cursor the usual 1.75 white over a 4 px edge runs the
  bends together in the 10 px glyph; it draws at 1.25 over 3 (pathCursor.ts `THIN`, pointerCursor's new optional
  widths; every other tool's cursor is unchanged, same cache key). The River tool's cursor now draws the registered
  icon like the other path tools; the `FILLED` table is gone (filledPointerCursor stays for the car editor's Hands).
- In the pane: the River button's svg is the new path at stroke 1.5, fill none; with River picked the viewport's
  cursor holds the new path at 2.25/5.4 glyph units (1.25/3 px), hot spot 2 2; no console errors. Editor only, nothing
  in the game's frame. Committed and pushed with this entry (Kobina: "Commit and push").

## 16 Nov 2026: his dirty river (trash afloat), cheaper; the storm drains' water as his river

- Kobina: "check the fountain project, now there is code for dirty river (trash afloat). bring the code in here. let's
  make the dirty water even more performant. go". Taken from his working tree of the day: `river/trash.ts`,
  `trashDraw.ts`, `trashSim.ts` copied as they are; his changes since `17bb141` to build, editor, model, scene, water
  and worker merged in round the seams (vendor/README.md lists every seam).
- Made cheaper, at the seams (numbers on this M3 Pro, the pane at 1280x800):
  - The water's build: `rowsOf` looked for every node's row in every row (1,255 nodes x 5,200 rows on the Odaw's
    drain) to find the few nodes that set a fall: 105 -> about 27 ms warm (40 to 79 in mixed runs, about 100 the first
    cold run). Now only a node that sets a fall looks.
  - The far trash: a box a piece, every kind in one draw, under `Quality.riverTrashLod` pixels (4 on High, 3 on
    Ultra). On the test river (4,393 pieces), the trash drawn alone: from 110 m up 0.42 -> 0.22 ms, from 400 m 0.38 ->
    0.06, from 1,200 m 0.38 -> 0.05; on the bank the same (0.59, 0.60).
  - Steps by how near: a far river's trash steps less often (`Quality.riverTrashJump`, pixels a piece may move between
    steps; never under 30 a second), not at all off screen.
- The storm drains' water as his river (Kobina, mid-turn: "the storm drain, we have in the game should contain the
  river. maybe make a copy of the river, surface only, no fall, plunge pool detail, shore etc for the storm drain. the
  storm drain comes with gutter water shader, i think, replace it with this. and make it milky brown with trash on the
  surface by default"):
  - `src/data/drainRivers.ts`: a run of storm drain pieces that go one into the next is one river (no seam), its nodes
    the drain's own water stations (`drainWaterLine` in src/gen/drains.ts), a little wider than the water each side so
    its edge runs into the concrete. Surface only (`SoloSettings`): no carve, shore, falls, rocks, plants or fish.
    "Milky brown": his `milky` tint reads as pale sand in the city's light (four tried, docs/screens/look/drain-tint-*);
    his `murky` (milky coffee) is the colour. Trash by the drain's litter (`trash` = 4 x litter, at most 3), piled at
    its end where the water stops (a culvert, a wall).
  - The trash a reach at a time: all of the Odaw's drain up front was 40 reaches, 190 ms in the worker, 80,686 pieces,
    28.9 MB. Now a reach of about 200 m is made when the camera comes within `Quality.stormTrash` (High 600 m, Ultra
    900 m; Low and Medium 0) and let go past 1.25x + 50 m: about 5 ms a reach in the worker (18 the first, cold), 1 MB
    or less. In the game 7 to 9 reaches held near the camera (11,000 to 17,000 pieces, 11 to 17 MB).
  - `Quality.stormRiver`: 1 on High and Ultra, 0 on Low and Medium (they keep the drains' own gutter water). When on,
    the drains' own water is left out of the drain mesh.
- The water's level settled (the look check found it): the drain's floor follows the terrain and steps 2 to 4 m up and
  down in a few metres where the terrain holds the real channel's hollow (the "hollow" rule in section(); several such
  steps on the Odaw between 2.8 and 5.5 km), and at the Kaneshie culvert's mouth rises 4.1 m in its last 2. The water followed
  it and stood as a sheet across the drain (the old gutter water does the same). Settled (`settle()` in drainRivers.ts):
  it runs to the lower end; from its outlet (the lowest level within 30 m of that end) up it never sits lower than the
  drain lays it nor lower than the water below it, and stays 0.3 m under the lower rim; then no steeper than 0.15 either
  way, let down under the floor where the floor steps (dry concrete at a step's head). The Odaw's steepest stretch of
  water: 2.19 -> 0.15; its culvert end 2.10 -> 0.08; pits filled up to 3.5 m deeper than the drain lays its water.
  `drainWaterLine` now also gives each station's lip and section (`drainReach`: the water's reach at another level).
- Two soft dark lines along the settled water (the look check, site B, over the middle looking down): the ambient
  occlusion's, not the water's. The post chain's copy of the frame's depth (postprocessing 6.39: `depthRenderTarget`,
  blitted after a pass that sets `needsDepthBlit`, the scene's pass only) is taken before the fountains' pass draws the
  water, so N8AO shaded the drain's floor under it, and its creases 3 m down (floor to side panel) showed over the
  surface. Found by elimination: the bed hidden by absorption, the frame's copy replaced, the water's shadow off, the
  cables, masks, drains, terrain and trash hidden, all still there; the water shader patched to a flat colour, still
  there; the AO off (`lighting.debug({ ao: false })`; setting `ao.enabled` alone is undone each frame by the height
  rule), gone. Fixed in `FountainPass.render` (src/render/fountain/index.ts): `needsDepthBlit` when it draws water, so
  the passes after it (AO, the sea's composite, the plumes, the grade's haze) see the water's surface. One depth blit a
  frame, only with water in view. (Uniform tests in the page lie: the shadow matrix, the sun's colour and the surface
  settings are set again every frame; patch the shader or give the uniform a new object.)
- The cost (the perf gate), and the drains' water reshaped to cut it. Measured: High, the pane at 1280x800 (2240x1400
  drawn), synchronous composer renders, median of 7 x 10 frames, a fresh load each side, the poses on the Odaw (bank at
  site A 1.7 m, 60 m up over A, 2.5 m over the middle at site B, 300 m up over B, 1.2 km off at 250 m). First form
  (the drains' water in the fountains' pass, as a river's): +2.6, +2.3, +3.7, +1.5, +0.8 ms. Taken apart on one load
  (tools/waterfx/tmp-drainprof, removed): any drain in view (out to 1.8 km) ran the fountains' pass's three full-frame
  passes (the frame's half-size copy, the frame kept for the mirror, the depth copy for the AO): 0.5 to 0.85 ms; the
  water itself 0.9 to 1.5 (the mirror's march most of it); the trash's steps 0.5 (7 to 8 reaches, every frame near, 30
  a second far); its draws 0.35 to 0.5.
  - The drains' water is drawn in the scene's own pass (`soloGroup` in river/scene.ts, a seam): his water shader with
    `OPAQUE` (water.ts, a seam): nothing seen through it (the murky tint takes 95 % of the bed's light in 0.3 m: the
    bed was not seen anyway), so no copy of the frame under it and no mirror (that walks the copy): the sky's cube only.
    The fountains' pass and its copies run for the fountains and the river tool's rivers only; the drains' depth is
    in the scene's, so the AO and haze see it with no copy. Its program made before it shows (`warmSolo`); the sky's
    cube kept up while a drain is near (`drainsNear`).
  - The trash's steps: a drain's reaches by their own speed (1 m/s at most, not a fast river's 2.5), at least 15 a
    second, a step up to 1/15 s whole; no more than `Quality.stormTrashSteps` a frame (High 2, Ultra 3), the nearest
    due first.
  - Tried and no gain: the finger-long wavelets (FINE) and glints off, the foam off, the trash's own shapes from 8 px,
    its range 300 m (still 5 to 6 reaches).
  - After (fresh loads, on against stormRiver 0): bank A 7.63 -> 8.59 (+0.96), 60 m up 10.13 -> 10.72 (+0.59), over B
    9.36 -> 10.73 (+1.37), 300 m up 12.16 -> 12.61 (+0.45), 1.2 km 10.16 -> 10.32 (+0.16, noise). Draws +47 / +53 near
    (trash: a draw a kind a reach), triangles +0.55 M / +0.94 M (trash). Of it, near: the water 0.40 to 0.73, the trash's
    two steps 0.3 to 0.38, its draws 0.25 to 0.45.
  - The drains' sides in the water again (the look check: without the screen mirror, grazing views read pale where
    the true mirror showed the dark wall). Each vertex of the drains' water carries its two sides (`aBankL`, `aBankR`
    from the drain's own section in drainRivers.ts: how far to the water's edge, the rim's height, how far the side
    leans, and which way is left); the mirrored ray is met on the side across from it, and that side is lit as the game
    lights the drain's concrete (`DRAIN_SIDE`, its albedo 0.33, over pi; the sun on its face where the other side's rim
    does not shade it; the sky's hemisphere); over the rim, the sky's cube. The water's own shadow darkens it only
    where the drain's sides do not explain it (a building's, a tree's). First lit as his bank is (x 0.5): the sunlit
    side's reflection came out brighter than the side (a white band along its foot at site A, 200/188/170 against the
    true mirror's 160/138/104); lit as the game, 166/143/110. Buildings, trees, people and cars are no longer mirrored
    in the drains (the screen mirror is gone from them); the dark side's reflection is back (site B).
  - After, paired fresh loads (`stormRiver` 1 against 0, 17:40): bank A 7.58 -> 8.41 ms (+0.83), 60 m up 10.14 ->
    10.66 (+0.52), over the middle at B 9.46 -> 10.71 (+1.25), 300 m up 12.30 -> 12.51 (+0.21), 1.2 km off 10.74 ->
    10.39 (none, noise). Draws 244 -> 291 and 312 -> 371 near; triangles +0.55 M and +0.91 M (the trash). Still over
    the 0.5 ms a feature may take on High near the drain. Kobina, offered the trash on Ultra only or the drains' river
    on Ultra only: "keep as is" (16 Nov). High keeps the water and its trash.
- The look check (docs/screens/look, git-ignored): sites A and B, each the ring's air and far views and the drain's
  own 15 (banks both ways, down over each edge both ways, 12 m up each side, far along each bank, over the middle
  three ways), and 18 views of the places the settled level changed most; shot again in full after each fix (-f the
  first form, -h the side mirror lit as his bank, -i lit as the game).
  - Fixed: the white band (above). The AO's dark lines (above).
  - Still wrong, not from this work: the drain's floor crests stand out of the water across the drain at 2.89 and
    5.10 km along the Odaw (s2890, s5095: the floor steps up higher than the settled water is let reach); the water
    stops short of the drain's head (s22: dry floor, a straight edge); a sliver at site A; the drain's floor pits and
    steps; the test river's south end step; a teal band beside the railway east of site B in the far views (it stays
    with the drains' water hidden and the sea's pass is off there: not the drains', cause not found).
  - The trash's patches drift: how much floats past one spot changes over minutes (by design: his patches ride the
    flow round the reach).
- Not measured: Medium and Low (off there); hardware other than this M3 Pro; the bench flight (not run; the fixed
  poses above are on the drain, where it shows).

## 16 Nov 2026 (later): the drains' river cheaper still

Kobina, after "keep as is": "apart from turning trash on high, what else can we do to improve cost?" Offered four (the
trash stepped 30 times a second and drawn moved on between; the water's shader trimmed; one draw a kind for all reaches;
the water's pieces merged); he said "all".

- Taken apart first, on one load, at the two worst poses (bank A, over the middle at B; tools/waterfx/tmp-drainprof,
  removed): the water's blending off saved 0.32 to 0.75 ms (blended, the drain's floor under it was shaded and then the
  water over it; not blended, the GPU's hidden-surface removal skips the floor: at bank A the frame was lower than with
  no water at all). The trash's draws cost nothing a draw (the same draws with one piece each: as cheap as none), only
  their vertices: own shapes 0.19 to 0.52 ms, far boxes 0.08 to 0.25 (every piece of a reach in view runs all its
  shape's vertices, culled or not: 0.49 M vertex runs for own shapes, 0.1 M for boxes, at B). The shadow taps, the
  plunge pools' code, the finger-long wavelets and glints: no difference.
- Built:
  - The drains' water not blended and with no `discard` (water.ts, `OPAQUE`: it joins no other river, its alpha is 1;
    no drain has a fall), and no plunge-pool code for it (scene.ts: `sim` off for a surface-only river).
  - The drains' trash stepped at most `Quality.stormTrashHz` a second (High 30, Ultra 60; scene.ts `soloHz`) and drawn
    every frame moved on from its last step by its own speed (along and across) and turn for the time since
    (trashSim.ts `uSimAge`, `age()`; trashDraw.ts; not a piece in the air over a fall). Checked by reading the state
    back for three pieces over 14 frames at 60: steps every other frame, the drawn piece moving 8 to 9 mm every frame
    (without, 0 then 18 mm).
- Not built, measured as no gain: one draw a kind across reaches, and the water's 37 pieces merged (draws cost nothing
  here). What would cut the trash's draws is fewer vertex runs: the far stand-in as one point a piece instead of a box
  of 8 (the far pieces then flat dots), or the GPU culling its own pieces (WebGL2 has no way to do it in one pass).
  Offered, not built.
- The cost after, the drains' own share on one load (all against water, trash and steps hidden; the states in turns
  round by round, median of 7 x 10 frames, High, 2240x1400), before (16 Nov split, the same way) -> after, at 60
  frames a second: bank A 1.05 -> 0.61 ms, 60 m up 0.46 -> 0.39, over the middle at B 1.52 -> 1.01, 300 m up 0.35 to
  0.65 -> under 0.35 (noise), 1.2 km off none. At 120: 0.64, 0.37, 0.68, 0.34. Of it near now: the water 0.08 to 0.14
  (was 0.43 to 0.75), the steps 0.12 to 0.38 at 60 (1.5 to 1.75 a frame; 0.75 to 0.88 at 120), the draws 0.15 to 0.46.
  Draws and triangles unchanged (+47 to +59, +0.55 to +0.91 M near). Fresh-load pairs against stormRiver 0 were taken
  too and are not used: the machine's load changed between the loads (the off load came out slower than the on one at
  two poses).
- Still over the 0.5 ms a feature may take on High near the drain (bank A 0.61, over B 1.01 at 60; 0.64 and 0.68 at
  120): what is left is the trash's vertex work and, over B, its steps.
- The look check, shot again in full on the build with the cuts (-j: sites A and B, 28 views each; the 18 spots): the
  water, its sides' reflection and the trash as before, view for view against -i (the trash's patches elsewhere: they
  drift). Still wrong, not from this work, as listed above (the floor crests at s2890 and s5095, the dry floor at the
  head and at the culvert's mouth, the teal band east of B).
- Not measured: Medium and Low (off there), other hardware, the bench flight.

## 16 Nov 2026 (last): the far trash as points, tried

Kobina: "Try points, show me". The far stand-in (pieces under riverTrashLod pixels) drawn as one point a piece instead
of a box of 8 corners (trashDraw.ts `TRASH_DOTS`: the box's outline on the screen taken as a rectangle along its
longest side, the point that rectangle turned, the rest of the point not drawn; one under a pixel drawn as a pixel by
its share of it, the same piece always; lit as a lump seen from the camera). `Quality.riverTrashDots` picks boxes or
points frame by frame (scene.ts `trashDots`); both draws are made per reach.

- The look: the same views with boxes and with points, the trash held still between the two (docs/screens/look/
  dotcmp-A-box, -A-dot, -B-box, -B-dot; sheets drain-sheets/far-trash-boxes-vs-points.jpg and far-trash-zoom.jpg, the
  far end x3): the same picture; the whole frames' mean colour within 0.2 of a level (one view 1.3, clouds moved).
- The cost: boxes against points in turns on one load (median of 9 x 10 frames, High, 2240x1400), two runs: bank A
  0.10 and -0.01 ms saved, 60 m up 0.01 and 0.05, over B 0.05 and -0.04, 300 m up 0.05 and -0.03. Nothing measurable.
  The far trash's cost is each piece's own work in the vertex shader (its state fetched, culled), done once a point as
  once a corner, not its corners. Left off (boxes, as before); offered to take the points out.
- The trash's whole share now (all trash and its steps hidden, same runs): bank A 0.33 to 0.57 ms, 60 m up 0.24 to
  0.35, over B 0.73 to 0.84, 300 m up 0.17 to 0.25.
- Taken out on his word ("Take the points code back out?" "Yes"): `TRASH_DOTS`, `trashDot`, the `river-trash-dots`
  draw, `TrashShared.dots`, scene.ts `trashDots`, `Quality.riverTrashDots` and its plumbing (main.ts, rivers.ts,
  riverWorker.ts `TrashQuality`), the README seam. trashDraw.ts's far stand-in is again as it was before the points
  (one box draw, its material's uniforms inline). Type-check clean; sites A and B shot again (-k: six views each)
  against the -j boxes.
