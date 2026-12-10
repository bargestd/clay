# Street paths session (9 Dec 2026)

Kobina: "the paths cars and people follow to drive and walk in traffic and signals are invisible to me hence I can't
also edit them manually when I want to. I want to be able to do that, let's add it." And: "when dealing with one part of
the game (like street life) toggle every other thing off by default to run tests in isolation".

## What was built

- **Seeing them.** Street life ▸ Street paths in Layers (its eye shows or hides them; editor only). Round the camera
  (320 m, up to 1,800 sections): the lanes vehicles drive (cyan, an arrow on each way's side every 18 m), the lines
  people walk (green, at the sim's own offsets), marked crossings (white), stop lines at lights in the light's colour
  now (red, amber, green), walking spots and their links (magenta), edited or drawn sections (orange), taken out (red).
- **Editing them.** A click on a line picks its section (a row under Street paths). Properties: lanes along and back
  (0 back = one way), standing where roads meet (the class: who gives way), carriageway width, sidewalks and the sides
  people walk, taken out, crossings (add, move, take out), stop lines where it has lights. Its nodes as every path's
  (pathKind): a middle node reshapes it, an end node moves the junction (a "Junction moved" row; every section there
  follows), Turn round reverses its traffic, Back to where it was undoes every edit, Delete takes a city section out.
  Toolbox (Roads group): Street Path and Walking Path (an end within 0.75 m of a junction joins it, within 2.5 m of a
  road splits the road there and joins it; points snap to junctions within 3 m), Walking Spots (a chain, each linked to
  the one before; a click on a spot links to it). Spots move with the gizmo; links follow a moved spot.
- **The sim follows.** No bake: wasm/accra-sim/src/edits.rs lays the edits over a copy of the city's lane graph and the
  street refills (lib.rs `paths_edit`), at start (sim.worker.ts, before the street fills) and 200 ms after a change.
- **Saved** in world.json `paths` (src/traffic/pathEdits.ts): sections by key (their ends and middle in the city),
  junctions and spots by where they were, so edits survive a new traffic.bin as long as those roads stay put.

Files (mine): wasm/accra-sim/src/edits.rs, examples/pathcheck.rs; graph.rs (`ed`, `build` pub(crate), `edge_grid`,
Grid Clone, keep_grid), lib.rs (`paths_near`, `paths_edit`), flow.rs (`renew`); src/traffic/pathEdits.ts, simPaths.ts;
src/editor/modules/streetPaths.tsx; hooks in src/npc/layout.ts, src/npc/life.ts, src/workers/sim.worker.ts,
src/data/worldEdits.ts, src/main.ts, src/editor/modules/index.ts, icons.tsx, pathCursor.ts, toolAvailability.ts,
vendor/sculptor/core/types.ts (kinds, tool ids), vendor/sculptor/ui/Toolbar.tsx; docs/editor-paths.md.

## Tests, in isolation

Page: `http://localhost:5173/?q=high&qset=m5:0,hero:0,heroRoutes:0,fuel:0,murals:0,light:0,ao:0,ssr:0,flags:0,fountains:0,riverLife:0,seaLife:0,fish:0,fx:0,sounds:0,engineVoices:0,sfxVoices:0,rain:0,powerLines:0,trains:0,drains:0,hedges:0,tunnels:0,godRays:0,veg:0,grass:0,birds:0,gates:0,roadSigns:0,placedAssets:0,minimap:0`
(terrain, roads, base buildings and street life on; everything else off). `__streetPaths()` in the console gives the
near data, timings and edits. Native: `gunzip -c public/data/v1/traffic.bin > /tmp/t.raw; cd wasm/accra-sim;
PATHTIME=1 cargo run --release --example pathcheck -- /tmp/t.raw 1452 -7145` (and 5491 -2572 for a signalled junction):
every record found, a second apply identical, all off gives back the city's section count, the street refills.

In the page (Makola): pick, lanes back 0 -> 1 (the section two-way in the sim, flags lose one-way), a reshape, a
junction move, a drawn street path (joined, the road split in two pieces), Delete = taken out, undo, eye, editor
closed (no lines) and reopened. Stop lines coloured by their light at 5491, -2572.

## Perf

```
Perf: street paths (editor only; edits laid over the lane graph)
Scales with: sections round the camera (capped 1,800) for the overlay; the whole lane graph for an apply (once per edit)
Frame: nothing in play (no lines, no messages, no per-step work: the sim steps the same arrays). In the editor, with the
  eye open: one message a second (or when the camera moves 40 m), its lines written on the page in 2.0-2.2 ms then
  (Makola, 156 sections); up to 9 line objects x 2 draws, no depth test
Worker (sim.worker.ts), one apply, wasm, M3 Pro:
  attribute edits 40-46 ms; reshape 48; junction moved 50; drawn section 59 (first apply +~50: the city copy, 12 MB)
  (before: 84-106 ms, of which ~45 re-standing every spot; now only new or moved spots, and the city's grid kept)
  native: 20 ms (attributes) .. 36 ms (all kinds)
Load: saved edits add one apply before the street fills (console: "street path edits applied in N ms")
Per preset: the same everywhere (gameplay): Low..Ultra identical
Bench flight: not run (no change to the frame in play: nothing of it runs unless the editor is open with edits made,
  and saved edits cost one apply at load)
Not measured: other machines; a city-wide pile of edits (hundreds)
```

Over budget: an apply that adds sections is 59 ms against the 50 ms worker-job line; the rest is `Graph::build` (every
derived table of the whole city, ~15 ms native). Next: rebuild only the junctions and cells an edit touched.

## 9 Dec, later: apply under 50 ms, lines that respect buildings (Kobina: "yes do both")

### The rebuild redoes only what an edit touched (wasm/accra-sim edits.rs `rebuild`, graph.rs)

`Graph::build`'s per-edge and per-node work is now `edge_len` and `node_build` (one node's roads sorted by angle,
radius, priority line, give-way, merges); everything a node gets depends only on the sections ending there. The city's
derived tables (lengths, adjacency, angles, radii, give-way, merges, both grids) are kept in the city copy at the first
apply, with the lights as they were at that load build (`built_sig`). An apply then: copies them; recomputes the
lengths of the sections it changed; rebuilds the adjacency runs and `node_build` only at the nodes those sections end at
(now and in the city), and at any node where a light placed or turned off at run time changed a section's lit-ness;
patches the edge grid (the city's cells minus changed sections plus their new cells); the spot grid only when spots
changed; stops as before. Node moves visit only the changed sections and the moved nodes' own roads.

Checked against a full build, every table, natively (`PATHVERIFY=1 ... pathcheck`): 0 differences at Makola and at
5491, -2572, with a light placed at run time and the city's lights near turned off (a deliberately broken snapshot
showed "give way differs", so the check sees it).

| Apply (worker, M3 Pro) | before | after |
|---|---|---|
| attributes (first, with the city copy) | 40-46 (+~50) | 27 |
| attributes after | 40-46 | 6-15 |
| reshape | 48 | 16 |
| junction moved | 50 | 21 |
| drawn section | 59 | 18 |
| all kinds at once | 59 | 16-19 |
| native, all six kinds / all off | 41 / 17.5 | 11.8 / 4.0 |

### The look

- Lines were drawn over everything (an overlay with no depth): across roofs and walls from every far view. Now each
  line is drawn twice: depth-tested in the scene (src/editor/fatLine.ts `depthTest`), and a faint (0.28) copy over
  everything so a path behind a building is still found. The selection's yellow line and its nodes stay over
  everything (the editor's own selection drawing, as for every path kind).
- Walking lines ran through the junctions to the node. Now they stop where walkers turn the corner: the junction's
  radius (at most 0.45 of the section), which the near data now carries per node (`NearNode.rad`).
- Heights: lines took the bare sampler's `heightAt`, off the road under its bed. Now `terrain.drawnAt`, the ground as
  drawn, which the simulation's cars and walkers stand on.
- Rings: docs/screens/look/sp_makola2..4 (git-ignored); views module docs/screens/look/streetpaths-views.js
  (`shootEd`: the editor draws outside requestAnimationFrame, so its frame is read in a microtask after render).

Cost of the doubled lines: editor only, eye open: 18 line objects (was 9), so up to 36 draws; nothing in play.

## 9 Dec, evening: the redesign after Kobina's six points

What he found: (1) the line a vehicle follows was not drawn or editable, only arrows; the editable line was the road's
middle, which read as reshaping the road; (2) no way to see how one section joins the next; (3) the picked thing was a
second line in another place (on the road, the rest in the air); (4) the lines should be debug switches, one a layer;
(5) walking showed no bounds and gave no way to correct them, and walkers walk in the road because of them; (6) lines
behind buildings fainter; and "where pedestrians cross roads is not even shown".

What it is now (src/editor/modules/streetPaths.tsx, wasm/accra-sim pathgeom.rs + edits.rs, src/traffic/pathEdits.ts):

- **Lanes**: each lane drawn where its vehicles drive (the simulation's own line, chevrons in its way), its own path
  (kind `streetlane`): click to pick, drag a node, double-click to add one, "Back to the line the simulation lays".
  Saved as `paths.lanes` (OP_LANE 6: the section's key, its way, the lane, the points). The section's middle line is
  no longer what is dragged to change where cars drive.
- **Turns and junctions**: every movement through a junction drawn as its curve (pale blue), the junction as a ring;
  a junction picked lists its movements, one check each; a movement off is banned (OP_TURN 7, `paths.turns`) and drawn
  red. A turn can be picked itself.
- **What is picked** is drawn once, in the selection colour, in place of its own line (a lane or a band edge through the
  editor's node drawing on the same line); nothing is drawn twice in two places.
- **Debug ▸ Street paths**: one switch a layer (lanes, turns, where people walk, where they cross, crossing anywhere,
  stop lines, walking spots), kept in localStorage, all off by default. A layer off is not asked for (the mask to
  `paths_near`) and not drawn.
- **Where people walk**: each side's band drawn as its two edges with ticks across (green); each edge is a path (kind
  `streetwalk`) dragged across the road, or the side's two sliders. Saved on the section as `wb` ([lo, hi] a side, m
  from the middle; EDGE and ADD records carry it). The band's panel warns when it lies in the carriageway.
- **Where people cross**: at the junctions' corners (dashed), marked crossings (two lines), where a few cross anywhere
  (dotted); per section "no crossing at the first end / last end / anywhere" (`nocross` bits 1, 2, 4).
- **Behind buildings**: every line depth-tested on the ground, plus a faint copy (12 %) over everything so a path
  behind a building is still found. The copy is drawn at most once a pixel (src/editor/fatLine.ts `once`: one depth,
  first line wins), because at eye level the far lines meet at the horizon and 12 % copies added up to a bright band
  across building fronts; and it fades out where the view grazes the ground (beyond about 100 m at eye level; whole
  from above).
- **Heights**: lines on the ground as drawn. The simulation marks which heights are the ground's (a trailer after
  `paths_near`'s blocks: their indices), the sim worker fills them from `drawn.at`, so the main thread does no
  ground lookups; a raised sidewalk keeps its 13 cm (ON_GROUND + up).

### Tests

- Native (`cargo run --release --example pathcheck`): tests 8-11 pass (lane line through the moved node, a turn
  banned between listed sections only, a band moved, crossings off); PATHVERIFY 0 differences at Makola and at
  5491, -2572.
- In the page, by clicks in the 3D view (:5271, street life alone): a lane picked, a node added by double-click and
  dragged 1.5 m: `paths.lanes` written, applied in 13.3 ms, the simulation's lane through the new node. A junction
  picked: its movements listed (one entry a movement), one unticked: the simulation reports it off. A band's outer edge
  dragged 3.10 -> 4.59 m and its inner slider to 4.35: the simulation's band 4.35-4.59. (Test edits not saved.)
- Look check (docs/screens/look/sp_ring_makola 23 views, sp_ring_signal 20, sp_ring_alajo 14, sp_band_edit; all
  git-ignored): straight down from 25, 60, 150 m, four obliques, four far, on each road in a driver's eye in and out
  and a walker's eye; at Alajo on the deck both ways, under it looking up both ways, across under it, beside it.
  Found and fixed in it: (1) a bright band of lines across building fronts at eye level: the faint copies of far
  lines adding up at the horizon (a plain box at the same spot was hidden: the depth test was right) -> drawn once a
  pixel and faded at grazing angles; (2) the selection box of a turn or a crossing was a 12 m cube -> flat at the
  road. Seen and left: faint copies show over cars and through decks (12 %, by design); a busy junction's turns make
  a dense web (the Turns switch hides it); at Makola most walking bands lie in the carriageway (below).

### Perf (editor only: nothing of it exists in play)

| Main thread, per new answer (camera moved 40 m, or an edit) | before | after |
|---|---|---|
| heights (ground under each point) | 3.5-13 ms | 0.06-0.26 ms (filled in the sim worker) |
| lines written | 2.5-6.4 ms | 1.8-5.7 ms (written in place, shared with the faint copy, key text made once); 6.5 ms with Zoom taking 43 % of the CPU (every layer slower by the same 2.4x) |
| rows brought in line | 0.6-1.4 ms | 0.2-0.5 ms |
| once a second with stop lines shown | the whole redraw (2-6 ms) | 0.34-0.49 ms: the lights asked alone (no layer's lines), the stop lines alone drawn again |

Worker: `paths_near` 300 m with every layer 0.95 ms native (0.03 ms with none). Draws while shown: 11 layers x (line +
halo) + 11 faint copies + the selection = 34 at most, editor only.

### Found, not fixed

- At Makola 216 of 283 walking bands lie wholly inside the carriageway, along the kerb (the lane graph's sidewalk width
  is 0 on those sides). Where a road has no pavement that is how people walk in Accra; where the game draws a pavement
  beside it (several of the ring's views) the walkers are on the road because of the data, which is Kobina's point 5.
  The tool shows and corrects each; the fix for all of them is in the bake (sidewalk widths from the drawn pavements).
- Writing the lines is still 2-6 ms on the main thread when a new answer comes (every 40 m of camera travel): one
  dropped frame at 120 Hz then, in the editor only. Writing them in the worker would take it off. (Done 9 Dec, below.)

## Not done / open

- Look check: Makola ring done; the signalled junction and a flyover deck (Alajo) not shot in the ring yet.
- Some lane lines run over bare ground where the lane graph and the road mesh disagree (the data, not the drawing).
- Lights placed at run time (Traffic Light tool) on a drawn section are lost when edits are applied again.
- A drawn section that splits a road: an edit made to that road's piece afterwards may lose its section if the road is
  reshaped again (keys of pieces come from where they were after the adds).
- The minimap's route worker (wasm/accra-map) still routes on the unedited lane graph.
- Per-junction signal timing is not edited here (Roads' signal schemes do it city-wide).

## 9 Dec (later): the lines made in the worker; a picked edge on a slope

Kobina: "yes move it to the worker (maybe its own worker) then fix the walk areas visualizer as in the shot" (his shot:
a picked walking band's edge stepping up halfway and hanging over the dirt beside the pavement).

### The picked edge on a slope

- Cause: a picked lane's or walking band's edge is drawn by its nodes (src/editor/draw.ts groundSegments, every few m)
  at the height its row gives (`heightAt`), and that was the height of the NEAREST NODE. The nodes are the section's own
  points, 70-80 m apart on a straight road, so on a slope the line held the first node's height to the middle, then
  jumped to the second's: on e12126 by the football field a 4 m rise drew a step and half the edge floating.
- Fix (src/editor/modules/streetPaths.tsx `zAlong`): the height at a point is the nearest point of the row's own line
  in the answer in hand (the simulation's line, every 2 m, x y z: its profile, a deck's, a raised sidewalk's), and
  between its nodes where the answer has none. A section's own line (streetPath) the same, between its points.
- Seen in the game (docs/screens/look/sp_walkfix, git-ignored): slope_before / slope_after from 9 m up, and
  slope_side_before / slope_side_after at a walker's eye: the edge now runs along the pavement, the walker's feet on it.

### The lines made in the simulation's worker

- wasm/accra-sim src/pathlines.rs (new): every colour's segments in the GPU's layout, what can be picked (kind, place in
  the answer, edge, reach, points), the heights left to the ground listed for the worker. lib.rs: `paths_keep` (the
  answer the worker gave, its heights in), `paths_lines(sel, layers, mode)`: mode 0 lines and picks, 1 lines (a pick
  changed), 2 the stop lines alone (the lights as they are now, read from the simulation's own clock).
- src/workers/sim.worker.ts: 'pathsNear' with `lines` keeps the answer and makes its lines; 'pathsLines' makes them
  again from it. Both transfer their buffers.
- Page (streetPaths.tsx): `upload` copies each colour into its line's own buffer (`Float32Array.set`, no loop), picks
  read from the worker's flat records at the click (a row made only for what was clicked), the picked rows sent as
  16-number records by their sections' keys. pathEdits.ts `decodeNear` reads an answer only when something asks (a
  panel, a click, rows to keep in line), its points as views, not copies. Rows brought in line only for the kinds of
  rows there are (with none, the answer is not read at all).
- Its own worker? No: the lines need the lane graph as edited, which lives in the simulation's worker; a second
  worker would need its own copy of the graph and every edit applied twice, for 2-3 ms of work an answer.
- A trap found on the way: the first dashed-line walk in Rust measured what it had moved from points made in f32; at
  the city's 7 km a step under half a millimetre rounds to nothing and the walk stopped moving (the worker hung). Now
  it counts the distance along each segment from its start.
- Dropped with the move: the page coloured a turn, a crossing or a lane as its row had it before the simulation had
  the edit. Now the colours follow the simulation's answer, which comes after each edit is applied (tens of ms).

### Perf (editor only: nothing of it exists in play)

Makola, 25 m straight down, every layer but spots (156 sections, 271 lanes, 509 turns, 286 bands, 383 crossings),
High, 1280x800 pane, alternate answers 50 m apart. Machine busy (Brave 95-213 % CPU, load 2.4-3.5).

| Main thread | before | after |
|---|---|---|
| per new answer (40 m of travel or an edit) | 3.5-7.6 ms (read 0.35-2.2, lines 2.8-6.0, rows 0.26-1.07) | 0.09-0.14 ms (lines handed over), rows 0-0.01 ms |
| a pick | the whole redraw, 2.8-6 ms | 0.04 ms |
| once a second with stop lines shown | 0.34-0.49 ms | 0.02 ms |
| first answer after the editor opens | | 6.7 ms once: the 23 line objects made |

| Simulation worker, per answer | before | after |
|---|---|---|
| lane graph (`paths_near`) | 3.7-6.8 ms | same |
| its ground heights (JS) | 10-14.6 ms | same |
| the lines (new) | | 1.8-2.8 ms (0.54 ms native: 33,899 segments, 1,724 picks) |
| a pick | | 0.55 ms |
| the lights, once a second | a whole `paths_near` | 0.085 ms |

So the page's thread is free of it (about 0.1 ms an answer); the worker gains 2-3 ms an answer. Its biggest part was
there before: the ground heights, 10-15 ms in JS, which holds the street life's step for that long once per 40 m of
camera travel while the overlay is on.

### Look check after the move

- docs/screens/look/sp_ring_makola_w (23 views), sp_ring_signal_w (20), sp_ring_alajo_w (14), against this afternoon's
  rings; sheets in docs/screens/look/sp_report_w (all git-ignored). The same lines, colours, chevrons, ticks, rings,
  crossings and stop lines (red at the signal's drive_in_0, as its light was), the deck's lanes on the deck at Alajo and
  their faint copies through it from below. Picking: a click on a band's edge picked it (row made from the worker's
  record), its line drawn by its nodes, the overlay's own line left out.
- Found, not from the move: at Makola the south arm's lane and band heights near the junction are 7-9 cm under the road
  as drawn (raycast on roads_42_5 = the page's drawnAt; the lines' heights the same through the old `simPaths.near`), so
  their solid lines are under the road there and only the faint copies show. This afternoon's ring had them on top. The
  heights come from the simulation worker's ground (its MeshGround and the profiles it fills), which the street's cars
  and walkers stand on too: they may sink as much there. Not looked into further.

## 10 Dec: the ground's heights kept for the next answer (Kobina: "yes cut the ground lookup cost and commit")

An answer's points stand at the same places along each section however the camera moves (pathgeom.rs geo_stations:
every 2 m from the section's start), so the ground under them is now asked of the worker once. pathgeom.rs
`GroundMemo`: the place to 1/256 m as the key, open addressing over 2^17 slots (2 MB of wasm memory, made with the
first answer: nothing while the editor's paths are off), a stamp a slot so forgetting all of it is one step: when three
quarters full, and in `refresh_box` when a road chunk's ground under what it holds changes (its box grown by a mesh
step). `ground_heights` takes a point's height from it where it has one and lists only the rest for the worker;
`paths_keep` stores what the worker gave (the worker now calls it with every answer). O(1) a point.

First tried in the worker (a JS cache in front of `drawn.at`): a repeated answer still took 3.6 ms against 4.9 without,
within the machine's noise. The loop runs once every second or so and never gets hot enough for the JIT, so the
lookups went to Rust, where the answer is made.

```
Perf: the street paths' ground heights kept (editor only)
Scales with: the points of an answer the simulation has no road height for (0 at Makola since the ground fix, 16,000 to
  34,000 where it has none: beyond street life's reach), capped by the answer's sections (1,800)
Worker, one answer, same build, A/B by forgetting before each answer (4 places x 3 answers, the 8 repeats each way;
  M3 Pro, machine busy: load 6, another session's test browser at ~250 % CPU):
  heights filled in JS:  2.1-3.3 ms (median 2.9)  ->  0.01-0.7 ms (median 0.3); points asked 16,668-33,908 -> 0-4,464
  paths_near (Rust):      median 1.25 ms           ->  1.9 ms (the lookups, ~20 ns a point)
  together:               ~4.2 ms                  ->  ~2.2 ms
  a first answer somewhere new: as before (every point filled: 2.4-4.7 ms warm, 9-43 ms on the first after a load)
Exact: kept heights equal fresh ones to 0.02 mm over 14,656 points; a road chunk's ground arriving forgets them (the
  next answer 0 kept, 1,542 filled; the one after all kept)
Main thread: unchanged (~0.1 ms an answer)   Memory: 2 MB in the sim's wasm, only once the editor's paths are on
Per preset: the same everywhere (editor only)   Download: sim wasm 608 KB (604 KB on 9 Dec: the memo and the ground session's fix)
Bench flight: not run (nothing of it runs in play: no editor in the shipped build, nothing while its paths are off)
Not measured: other machines
```

Look check: sp_ring_makola_m, sp_ring_signal_m, sp_ring_alajo_m (docs/screens/look, git-ignored; the rings are now in
docs/screens/look/streetpaths-rings.js). Found again: Makola's south arm under the road (its lanes 9.9 cm low) in the
first view after the camera came from 7 km away and 6 s after it came back from 4 km; right (1.4 cm) about 30 s later.
None of those heights were filled or kept here (0 of each): they are street life's own road heights, so it is the
delay after a camera jump that the ground session's fix leaves (docs/worklog/street-ground-session.md), not this
change. The rings now settle 25 s after each jump. After that, against 9 Dec's rings, side by side (sheets in
docs/screens/look/sp_report_m): Makola, top 25/60/150 m, the four obliques, drives in and out, walks: every lane, turn
and band on the road and pavement, the south arm solid again. Signal (5491, -2572): the same lines; two shots have a
street car across the camera (traffic, not the lines). Alajo: deck lanes on the deck, faint copies through the deck from
below and beside as before. Nothing of this change shows: the heights it gives are the ones it was given.

Committed with the ground session's fix in one commit: this session's files whole, its hunks of the shared ones (the
DigiMan outfit slots in lib.rs, ped.rs, out.rs, the worker, layout.ts and life.ts, and the walls, kerbs and drains in
worldEdits.ts, are another session's and stay uncommitted), and a sim wasm built from the commit's own Rust (no
DigiMan slots in it; the working tree keeps the full build).
