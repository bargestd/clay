# Work log: graphics pass (roads first), lanes, lights and signals

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "graphics" (Claude Desktop), started 11 Oct 2026 on Kobina's word: "bump up the quality of the graphics, start
with the roads, AAA is the target for Ultra". Shares the checkout with the other sessions (Water was live the whole
time): stage by path or hunk only, never stash / reset / `add -A`. Dev server: preview `accra-roads` on :5177 (HMR off).

## The requests (Kobina, 11 Oct)

1. Asphalt looks new everywhere, "just voronoi-looking cracks in some places"; roads bland; kerbs boxy. Reference: a GTA V
   street (patched, cracked asphalt, a chunky worn painted kerb).
2. Many roads are wider in real life; some are 3 lanes but drawn as 2: check again and fix.
3. Traffic lights and street lights wrongly placed, sometimes in the middle of the road.
4. A traffic system that runs the traffic lights, to be used by the vehicle traffic system that comes next.

## What exists now

| # | Item | Where |
|---|---|---|
| 1a | Road wear in road coordinates (Quality.roadWear: High 1, Ultra 2, `?wear=0|1|2`) | `src/render/roadMaterial.ts` WEAR_*, `src/gen/roads.ts` Axis |
| 1b | Kerbstones: half-battered profile, 915 mm units, joints, chipped paint block by block, grime | `src/gen/roads.ts` kerbStones, shader KERB_MAIN (layer 10) |
| 1c | Lane paint: chips, crazing, dirt | decal shader, `#if ROAD_WEAR` |
| 2 | Lanes: checked corridors, gap fill, even counts for two-way roads, paved shoulders, hand overrides | `pipeline/accra_pipeline/roads.py` fix_lanes |
| 3 | Lights off the carriageways (street lights, mapped lamps, signs); traffic lights from signal sites | roads.py furniture, signal_sites |
| 4 | Signal controllers and heads | `src/traffic/signals.ts`, `src/traffic/signalHeads.ts`, `public/data/v1/signals.json` |

### Road wear: how it works

- **Wear axes** (pipeline): every paved carriageway's centre line goes into the road packs as line kind 40 (`axis`), cut
  per chunk with a 20 m margin, width in `ln_w`, and per axis line `ln_ax_a` (lanes | one-way << 4 | traffic level << 5),
  `ln_ax_b` (seed), `ln_ax_c` (wear 0..255: class, surface, a 700 m district noise, the street) and `ln_ax_s` (metres
  along the way at the line's start, so wear runs on across chunk borders). Old code ignores kind 40; old packs have no
  `ln_ax_*` and the wear falls back to map axes.
- **Generator**: each draped piece of asphalt takes the axis its centroid belongs to (inside a road's width the busier,
  then wider road wins, so its wear runs through junctions) and every vertex gets (metres along, offset, half width) in
  `aRd`; the piece's colour carries (attr, wear, seed). Pieces with no axis (parking, aprons, bridge decks) stay plain.
- **Shader** (asphalt layers, top faces): stretch tone and construction joints, half-width relays, wheel tracks and
  lane-centre oil, patches / a trench along / a trench across (saw-cut or ragged, some tar-sealed), paving-joint,
  wheel-track, edge and transverse cracks (meandering lines, not cells), alligator cracking in the wheel tracks,
  potholes showing laterite, oil drips, dust thick towards the edges. Hairlines fade by pixel coverage (`lineCov`).
  Relief comes from analytic slopes in road coordinates turned by the road's axes: derivative bump mapping sparkled.
- `ih` / `in1` / `in2` / `wn` are integer-lattice noises: the old float hash loses its bits a few km from the origin
  (that was the blocky lane-paint wear). `wn(rel, f, salt)` needs 512 f whole.
- A paved shoulder lies outside the axis' width (the axis is the middle of the lanes), so it gets dust and age but no
  wheel tracks.
- **Pieces are cut along road edges** (`AxisIndex.split`): where a draped piece reaches more than 0.4 m past the edge of
  the road its middle lies on (junctions, neighbouring carriageways), it is clipped there and the far part finds its own
  road. Before that, the seams between roads' wear followed the triangulation's diagonals (brown wedges at junctions).
- **Exposed aggregate** (Kobina's second reference, a close-up of stony asphalt): stones of about 14 mm as a cellular
  dome field on the map's axes, paler and a little polished on top with dark binder between; amount from the road's wear
  and the stretch's age, most in the wheel tracks, none on fresh patches or under oil, tar and dust. Resolves within a
  few metres (it fades by the pixel's footprint), then blurs into a paler, rougher grey.
- The scattered patch / pothole / oil decals and the edge-dust ribbons are not made for asphalt when wear is on.

### Lanes (2)

- OSM tags were being followed; the errors are in the tags (and in untagged stretches defaulting to 2). Checked 85
  points on the 60 longest named main roads against satellite imagery (look only: `node tools/roads/satlook.mjs`).
  Raised to 3 each way: Independence Avenue, Liberation Road, Ring Road Central, Nsawam Road, J.J. Rawlings Avenue,
  La Road, George Walker Bush Highway, Graphic Road, Teshie Road, Accra-Tema Beach Road (`LANES_CHECKED`, raise only).
- Confirmed at 2: Ring Road East and West, Giffard Road, Spintex Road, the motorway, Achimota Forest Road,
  Agblezaa-Manet Road, Dansoman High Street.
- Paved shoulders on one-way motorway / trunk / primary carriageways outside the built-up streets (`SHOULDER`); two-way
  roads with no tag get an even count (a 9.8 m secondary was "3 lanes"); tertiary default 6.4 -> 7.0 m.
- **Where a widened carriageway grows**: OSM drew its line for a narrower road between a median and, often, a frontage
  road. It may take the median down to 1.2 m between the pair, the rest goes outwards while a metre of any separator is
  left, and what still does not fit comes off the lane width (down to 2.9 m). The line moves by half the difference
  (`shift_line`, vertex for vertex so node ids stay aligned). 760 carriageways grew, 78 were tight. Growing only about
  the line closed medians (Independence Avenue); growing only outwards swallowed Ring Road Central's paved separator.
- **By hand**: `public/edits/city-edits.json` `"lanes": [{"way": <osm id>, "lanes": n}]` wins over everything. There is
  no toolbox UI for it yet (the surface tool's `ways.json` only lists minor roads).

### Signals (3, 4)

- `signal_sites`: OSM `highway=traffic_signals` nodes within 45 m are one junction; its box is a circle; every
  carriageway entering the box towards its middle is an approach with its stop line where it enters (links inside the
  box are not approaches: that put the old lights in the middle of junctions). Approaches along one axis share a
  stage; a single-axis site (a pelican crossing) gets an all-stop stage. Heads: kerb side (a mast with an arm for wide
  approaches), plus the median side of wide one-way carriageways, each tested against every carriageway.
- `Signals` (runtime): fixed time, green / 3 s amber / 2 s all-red, per-site offset. `state(site, approach)`,
  `ahead(x, y, headingDeg, reach)` for vehicles, `near`, `stage`, `tick(dt)`. Harness: `__accra.traffic.signals`.
- `SignalHeads`: two instanced meshes; each instance carries (cycle, green start, green length) and the shader picks the
  lit lens from the clock, so the heads cannot disagree with `Signals.state`.
- The furniture stream no longer carries traffic lights (type 5).

### Cuttings rebuilt (12 Oct): one level, a vertical-walled cutting, modelled structures

Kobina, 12 Oct: the three junctions were still wrong ("you only elevated some of the terrain"). Slip roads and approaches
hung at their own heights as walled ramps over low ground, wall tops curved, the footbridges ramped above the ring. He
asked for each to be removed and redrawn, one after the other, checked against Street View, the structures modelled in
Blender; the roundabout, slip roads, approaches and land at one height, wall tops straight at that height, the bridges'
walkways level with the ring; the UG main gate rebuilt from his photos; and no palms on medians (that is where the
lights stand). **This section replaces the one below.**

What the real ones are (Street View 2024 and the satellite, looked at only):

- **Dimples** (N1): three lanes and a 7 m paved shoulder each way, a 4.9 m median with twin-arm lights, level in a
  straight cutting 43 m wide between plain cast concrete walls; a concrete barrier on each wall with a two-lane service
  road right behind it and a paver walk on the road's far side; two straight flat slabs (about 20 m wide, edges square
  to the N1, post-and-three-rail concrete balustrades, four flared columns in the median) carry the ring; half-moon
  islands of rough grass with a low curved wall. West of the ring the high ground runs on past Sal Heights.
- **Legon** (N4, the UG main gate): the road dips under between precast-panel walls 33 m apart; the ring's middle is a
  round opening about 36 m across with a broad plain parapet, sand and rocks between it and the kerb; steel railings
  on the decks' outer edges, plain parapets on the wall tops with the one-way service roads behind them.
- **Ako Adjei** (Ring Road): a covered underpass under the whole roundabout and its island, two portals under a plain
  headwall, cast walls with steel railings; Independence Avenue flies over (kit `ic-kanda`, unchanged).

How it is built:

- **Two-surface grading** (`cuts.py` -> `grade.bin` v2, 34 kB, was 13): per vertex of the finest terrain mesh `hi`
  (the ground as it was: level with the ring round it, along the road at the service roads' level, blended to the
  heightmap over 110 m), `lo` (the floor) and `sd` (signed distance to the cutting's edge, 0.5 m behind the wall
  faces). The ground is `lo` inside the edge, `hi` outside: a vertical step. `TerrainSampler.heightAt` steps;
  `highAt` gives `hi` whatever the side (bridges). The terrain vertex shader moves every vertex within an edge's
  length of the edge onto it (`gradeSnap`, the two finest levels), so the mesh has a vertical face there, shaded as
  cast concrete where nothing modelled covers it; node boxes over a patch are padded 44 m for the culling.
- **Sites by hand** (`cuts.SITES`: `dimples`, `legon`, `ako-adjei`; the keys are documented above the table). Two
  kinds: `descend` (Dimples: the road runs level through a rise, the service roads come down to it 80 m short of
  `merge`) and the default underpass (the road dips and is back on the land by `merge`). `cuts.place` lays the roads
  out before cross-sections: each carriageway followed along the road (`_chain`: by name, else straight on), both
  made parallel either side of a smoothed centre line with the real median; service roads (found: roads running
  beside the walls) `slip` behind the wall faces; `centre_ring` moves a ring onto the centre line (Legon's was 4 m
  off). `cuts.profiles` gives them cross-sections and the lights' side. `drop` lists the footway "bridges" OSM draws
  beside the rings' own (they are the slabs' walkways).
- **Roads**: ring, service roads and approaches are ordinary ground roads on `hi`. Where a ring crosses its cutting
  the surface is a polygon of pack kind 3 (`rs_kind`), draped on `highAt` (`roads.ts` `c.high`). Nothing is draped in
  the bands along the walls, no kerb runs beside them, nothing but carriageways and the median lights lies on a floor.
- **Models** (`blender/lib/cutting.py`; `blender/landmarks/cut_dimples.py`, `cut_legon.py`, `cut_ako_adjei.py` from
  `blender/sites/cut-<id>.json`, which `cuts.py` writes; registry entries `cut-*` with `low`): walls and their top
  strips, barriers / parapets / railings, slabs with walkways, columns and piers, islands (draped). Z = 0 is the floor
  at the ring's middle (`datum`). Faces are wound outwards (`C.up`, `C.out`): the runtime draws landmarks two-sided,
  but the shadow's normal bias follows the stored normal, and a lawn wound downwards was striped with its own shadow.
  New finish `panel` (precast facing panels, `heroMaterial.ts`, `landmarks.ts` FIN 11).
  High / low kB: Dimples 359 / 182, Legon 130 / 102, Ako Adjei 106 / 64. The low ones draw on Low and Medium: a
  ring's surface needs its slab at every quality.
- **UG main gate** (`blender/landmarks/ug_main_gate.py`, registry `ug-main-gate`): built by a subagent from Kobina's
  photos; its notes are in the script's docstring.
- **Palms**: the median palms are gone from `roads.py` furniture (0 of type 18 in the packs; the model stays in
  `props.ts` for anything placed by hand later).
- After a `roads` run: `interchanges.py`, `footbridges.py`, then the three `cut_*.py` (they read the site files the
  run rewrote), `landmark_registry.py`, `plots` (walls follow the roads), pack to staging and rsync as before.
- **Round 2 at Ako Adjei** (Kobina's screenshots, 12 Oct, mid-session: a lawn on the island that is not there, a gap
  between the railing and the road, the railing running into the road on the Circle side, broken joins at the foot
  of the flyover, a board standing up through it):
  - `_chain` follows one-way roads with the traffic only. At the node where the north-east service road ends, the road
    on is named "Ring Road East" and the service road "Ring Road Central" like the carriageway: the chain turned back
    up the service road, which was then laid as a carriageway and pushed the wall out into a fan.
  - Walls of a laid-out site are straight, at the offset `place` used (`_TWALL`), and every way of the through road in
    the cutting takes `under_lanes`. Underpass sites lay their service roads along the wall top from the ring out to
    where the wall ends (`lay(..., to_ring=True)`), `slip` behind the face (0.8 m at Ako Adjei, `slip_lanes` 2).
  - The island is paved (no lawn).
  - `roads.py weld_near_bridges`: carriageways are moved sideways one way at a time by different amounts, so two ways
    of a road stood up to 2 m apart at their shared node; within 300 m of a bridge shared nodes go back to one
    position (965 nodes). Kits take the short run-out pieces that meet their decks' ends (`interchanges.py`).
  - `deck.ts` `DECK.low`: an approach within 1.5 m of the ground takes the ground's height at its edges and middle
    where the ground is higher (a ramp's last metres sank into sloping ground: the "gap" at the flyover's feet).
  - Street lights, poles and billboards under or through an elevated deck are dropped (192 city-wide; the red board
    in the flyover's median gap was a billboard on the ground below).
  - `deck.ts nearestOn`: "past the end" was tested on the end segment alone, so the segment before it answered from
    3 m back and a ramp's first segment beyond a wider span counted as lying on the span and was left out: the 3 m
    hole between every ramp and its span where their widths differ (city-wide, since 8 Oct). Now past an end when
    the nearest point of the whole line is that end.
  - `resolveDecks`: ends that meet take no abutment face, and the wedges their square-cut ends leave where they meet
    at an angle (a road forking at the foot of a ramp) are filled with road surface (`Deck.fills`). No barrier on an
    approach lower than 0.6 m (`DECK.barFrom`): the stubs on the run-out pieces.
- **Round 3 at Ako Adjei: drawn by hand, modelled whole** (Kobina, 12 Oct, after seeing rounds 1 and 2: "the ako
  adjei interchange and the surrounding connecting roads are broken still and not modelled faithfully. did you use
  blender?"; his annotated captures: the island "should not be covered so we can see through to the 1st tier",
  "missing balustrade", "stray concrete into roundabout", "apart from the underpass the bottom of the 3rd tier is all
  covered", "service lanes start from 37 start at the wrong sides (from the retaining wall) and 2 side walks are
  clashing", "at the traffic light right after interchange towards Circle the road merges badly").
  **Read every attached image, not only the ones shown inline**: his references were in the attachments.
  - What was wrong underneath: only the underpass was a model; the flyover was still kit `ic-kanda` on OSM's lines,
    which are 2 to 3 m off here (traced from imagery of a deck 7 m up), with the slip roads leaving from the foot of
    the ramp walls; and I had covered the middle of the roundabout, which is an open pit.
  - **`pipeline/accra_pipeline/drawn.py`**: a cut site with a `frame` (origin, heading of the through road) is laid
    out from measured dimensions in its own axes (v along the cutting, u along the flyover). Ways keep their ids,
    tags and nodes; all get new coordinates: the cutting's axis a straight line, the ring a circle (`ring_r`), its
    legs where their lines cross it, service roads along the wall tops out to `slip_run`, the flyover two straight
    carriageways `deck` from the axis, their slip roads `link` from it beside the ramp walls. At a fork the road
    beyond keeps `inner` from the axis; the carriageway goes on along its inner edge, the slip road along its outer
    one and moves out to its line by the ramp's `nose`; the gore between them is an island in the model.
    Drawn ways are marked `drawn` (the weld near bridges leaves them alone) and the flyover's `fixed`, `fly`.
  - The flyover's heights (`drawn.profile`): a crest `crest` above the ring, one grade either side down to the
    graded ground at the noses. Its carriageways go to the packs as **bare decks** (bridge kind 2; `deck.ts`
    `bare`: road surface and markings only); beyond the noses they are ground roads. Kit `ic-kanda` is gone
    (`interchanges.py`: 12 kits).
  - Levels: `depth` 6.0, `ends` (37.0, None): the ground where the cutting ends north-west is set by hand (the
    heightmap along the road there is the smeared cutting); the service level runs on an even grade from the ring to
    each end, the floor from under the ring to the same point, so the cutting is exactly 0 deep where the service
    roads meet the through road (the torn merge at the lights was a cutting still a metre deep there).
  - **Model** `blender/landmarks/cut_ako_adjei.py` (405 kB; low 205 kB): the cutting's walls and railings; two lids
    from the portals in to the pit with the median wall under them, the walk and railing at each portal; the pit
    (21.6 x 24.6 m) railed all round; lawn crescents inside the ring's kerb with AKO-ADJEI / INTERCHANGE in 5 x 7 dot
    letters on a frame over a bed of stones, a guardrail round the kerb; the flyover's beam-and-slab deck, three
    bents (the middle one in Ring Road's median), abutments with pilasters, solid ramp walls down to the noses,
    parapets with rails, the median barrier, lamp posts, the gore islands (draped).
  - How the dimensions were taken (look only, scratch only, nothing traced or kept): satellite captures every 50 m
    (`satlook.mjs`, 5 m scale bar = 68 px at this zoom, 13.65 px/m) put into the site's axes with a metre grid, and
    the stage's own outlines drawn over them to check; Street View from 30 viewpoints (`svlook.mjs`).
  - Poses `ka-*` in `tools/roads/cutposes.json` (`ka-ref18/20/21/22/23` stand where Kobina's references do). On a
    lid the terrain under the camera is the cutting's floor: `agl` there is 6 m more than eye height.
- **Tetteh Quarshie as earthworks and a model** (Kobina, 12 Oct: "replace the tetteh quarshie interchange with a
  blender version too. observe how the space in and around the clover leaf interchange petals rise and fall and the
  rock surfacing for some of those parts"). What it is (Street View Aug / Sept 2024 from 62 viewpoints, the satellite,
  the heightmap): the land falls east to west, the east petals about 7 m above the west ones; the N4 runs through at
  its own level, cut into the high ground on its east side; the motorway crosses on a bridge (beam and slab, a pier
  row in the N4's median, blue painted abutments and wing walls), at grade to the east and on fill to the west; loops
  and ramps climb between. The banks beside the N4, beside the south-east loop and round the abutments are pitched
  with rubble stone; a paver walk runs along their foot; concrete stairs go up the east bank beside the bridge.
  It was kit `ic-tq`: the motorway lifted on panel-walled ramps over flat ground.
  - **`pipeline/accra_pipeline/earthworks.py`** (called from roads.py beside cuts.py; its patch goes into grade.bin
    with the cuttings'). Roads keep OSM's plan (it fits the satellite here). Design levels: `under` (N4) its own
    level with the heightmap's bump at the bridge taken out; `over` (motorway) `clear` 6.6 m above it at the crossing
    and on the land either side, 2.5% at most; every link the land's shape plus a correction tying its ends to what
    it joins. The ground as it was, G': the heightmap bridged straight across the N4's corridor (80 m either side).
  - **The terrain there is one surface, with no step** (`hi` only; `lo` = `hi`, `sd` far outside). Beside every road
    the ground is level for 11.5 m (more than the mesh's 11.05 m diagonal, so no triangle that touches a road has a
    corner on a slope and the road lies flat), then 1:2 up to the ground in a cut, 1:3 down from a fill. A
    cross-section belongs to the nearest point of each road (not to every sample within reach: that terraced roads on
    a gradient by gradient x 12 m). Where a cut meets a fill at another level each road keeps its own.
  - **The banks are the model's, laid over the terrain**: a level strip 2.7 m beyond the road's edge, then 1:1.5 up to
    the ground as it was (`was`: the terrain without the cuts of the banked roads), then that ground itself out to
    where the terrain comes back up to it, with a 1.5 m rim on the terrain round the edge. Banked roads: the N4, and
    the links in the site's `banks` (the south-east loop down to the N4, the north-west loop). Stone pitching where a
    face is a metre deep or more, grass (new finish `turf`) on the low faces and on the ground behind. The ground
    behind is cut on the terrain's own triangles, so its rim lies on them exactly.
  - **What did not work, and why** (the morning's version, and five more tries): the cuttings' step (`sd`). The
    vertex shader moves every mesh vertex within 11 m of a step onto it (22 m while a level morphs), which redraws
    the ground for some 19 m either side of the step as one plane from the step to the vertices beyond. At Dimples,
    Legon and Ako Adjei that strip is flat ground with the service road in its plane. Here a slip road runs beside
    the cut at another level, or two at two levels: the plane buried it (the north-west and north-east loops where
    they join the N4, up to 0.8 m). A cut narrower than about 22 m between its two steps cannot be drawn at all (a
    triangle runs from the floor on one side to the top on the other). Keeping the step only where the N4 stood 26 m
    clear of every other road left 110 m of banks, ending inside the motorway's embankment. So: no step.
  - **The check** (`_rendered`, `_drawn_at`): the terrain as the game draws it at its finest level, the shader's snap
    done in numpy, against every designed road across its width. The roads stage prints it:
    `earthworks tq: 17055 road points against the terrain as drawn: 0 under it`. It found 462 with the step.
  - `over` ways are not lifted (`place` un-bridges them); each is a **bare deck** at its own design level
    (`split_over`, `over_level`) from 24 m behind one abutment to 24 m behind the other: the terrain under the bridge is
    the N4's level ground, and the fill behind the abutments begins past it.
  - **The lane graph** (the street-life session's `traffic.py`) knew decks only from the elevation solver, so vehicles
    crossed the Tetteh Quarshie bridge at the old kit's height and the Ako Adjei flyover on the ground. `roads.
    laid_heights(cut, k, w, pts)` gives a way's own deck heights (earthworks decks, hand-drawn flyovers); traffic.py
    asks it first (six lines, marked). `uv run python -m accra_pipeline.traffic` rerun (120 s): 1,949 deck edges.
  - **Model** `blender/landmarks/cut_tq.py` from `blender/sites/cut-tq.json` (the ground as triangles with `rock` and
    `grass` index lists; abutment and wing wall pieces; deck ring, beams, piers, rails, stairs): the script gives
    materials and builds the bridge. Finishes `pitch` (FIN 12: rubble in paler mortar, a 9-tap cell pattern) and `turf`
    (FIN 13: two noise fetches) in `heroMaterial.ts` / `src/gen/landmark.ts`. Shared-vertex smooth meshes.
  - The petals themselves are the terrain (the heightmap's own rise and fall, with the fills and the swales).
- **Legon, the gate**: `pads` holds the ground under the UG main gate and its forecourt at the ring's level; `clear`
  keeps the roads stage's furniture and drains out of the forecourt.
- Poses: `tools/roads/cutposes.json` (`dsv-*`, `lsv-*`, `ksv-*` stand where Street View panoramas do, `dk-*` are
  Kobina's two views). Street View, look only: `node tools/roads/svlook.mjs OUT "name:lat,lon,heading[,pitch,fov]"`
  (headless works once the user agent is a desktop one). Shots: `docs/screens/roads-cuts2/` (High),
  `roads-cuts2-low/`, `roads-medians/`. The side-by-side sheets hold Google imagery and stayed in the scratchpad.

### Cuttings (11 Oct, second request) — superseded by the section above

Kobina: at the Dimples roundabout (N1), in front of the University of Ghana (N4) and at Kanda (Ako Adjei, Ring Road)
the roundabout is the real ground level and the road under it was dug out; the model had lifted the roundabout on
approach ramps over low ground instead. Sal Heights (the "green faceted building") stands on that high ground above
the N1.

- **Solver** (`roads.py solve_elevations`, `CUT_RINGS`): a roundabout that bridges a through road is not lifted. Its
  ring is one level deck at the land's height, nothing ramps up to it, and its crossings go to `cuts.py`.
- **`pipeline/accra_pipeline/cuts.py`** works out per site: the ring's level (the land on a circle 45 m outside it, away
  from the dug road: under the ring the 30 m heightmap is the smeared cutting), the through road's profile (under the
  ring with 6.5 m to spare, from there no steeper than 1.2% and never above the ground, so it stays down through a rise
  and comes out where the land falls), a flat floor across the carriageways + 11 m, banks at 0.8, the land beside the
  cutting put back (the heightmap 60 m further out, at most +3 / -1.5 m) and levelled to the ring round the ring, and
  the slip roads between ring and through road as decks on a straight grade (walled where they stand over the floor,
  the ground cut down to them where it is higher). Per-site settings in `SITES` (Dimples 820 m either side: its slip
  roads are 600-700 m long and the cutting runs on past Sal Heights; Ako Adjei a short 4% underpass).
- **Grading at runtime**: `public/data/v1/grade.json` (three patches, 98 kB): per vertex of the finest terrain mesh
  (7.8125 m, from the detail heightmap's north-west corner) the centimetres to add. `TerrainSampler.heightAt` adds it
  (`gradeAt`: linear on the mesh's own triangles), `naturalAt` leaves it out; the terrain shader mirrors it
  (`GRADE_GLSL`, patches stacked in one R16F texture, up to `GRADE_MAX` = 8) and shades the banks from its slope;
  `nodeBounds` takes it in. Decks given as heights above ground stand on the natural ground (`DeckEnv.natural`), so
  kits over a cutting keep their level.
- `roads.pkl` carries `cut_areas` (floor and banks as polygons); `plots.py` treats them as street, so no compound wall
  runs down a bank. 74 building footprints lie on dug ground (kiosks and sheds by the road): they sit lower.
- Sites found from OSM: every roundabout with a bridge arc that crosses a road: Dimples, the Legon roundabout
  (J.J. Rawlings Avenue), Ako Adjei. A fourth would need nothing but its own entry in `SITES` if the defaults do not fit.

### Medians and edges (11 Oct, second request)

- **Medians**: 52 of 1,171 dual carriageways had none as mapped (the two lines closer than the road is wide), 71 after
  the lane fixes. Each carriageway is now placed by its room: growth goes outwards, the pair keeps 1.2 m, a metre is
  kept from a road beside it while that fits, then lanes narrow to 2.9 m, and if that is still not enough the median
  wins and the strip to the road beside it goes (68 carriageways). A second pass closes what the per-way measure left.
  One pair remains closed.
- **Dust and the hard line**: dust used to gather at a road's nominal edge (centre line +- half width), so where the
  kerb stood further out a brown band ran along the edge line and ended on a line where the next way was wider. Every
  asphalt vertex now carries its distance to the surface's real edge (`EdgeIndex`: kerb lines and verges, not chunk
  borders or seams; `aRd.w`, capped at 6 m) and the dust and the edge cracking follow that.
- Worn asphalt is cut into pieces of at most 15.6 m (road coordinates are linear across a piece) and every piece is cut
  by its road's band wherever its middle lies: on the flat floor of a cutting pieces were 62 m and whole blocks took
  one road's coordinates.

### Road audit (14 Oct): buildings, barriers, lights, medians, crossings

Kobina, 14 Oct, after "commit" (16ad7e2): check all the roads. (1) whole buildings in the middle of a road, (2)
buildings reaching onto roads, (3) steel crash barriers in the road (Tetteh Quarshie) and traffic lights missing,
(4) no medians where there are medians, (5) crossings without the right kerbs or a paved place to stand.

`tools/roads/audit.py` counts all five city-wide from the stage files (`cd pipeline && uv run python
../tools/roads/audit.py --out=x.json`, 20 s; the JSON lists the worst places). Before -> after:

| | before | after |
|---|---|---|
| footprints with their middle or half on a paved carriageway / reaching > 0.6 m onto one | 2,185 / 13,183 | 341 / 189 (*) |
| the same on unpaved roads | 2,791 / 19,256 | 4 / 16 |
| footprints on sidewalks | 568 / 2,655 | 0 / 0 |
| guardrail / median barrier on a carriageway | 10.4 km / 8.5 km (of 77.8 / 64.0) | 0 / 0 (62.7 / 51.6 km left) |
| bus stops and shelters on a carriageway | 63 / 23 | 0 (58 had no room and were dropped) |
| signalised junctions / approaches / heads; approaches with no head | 57 / 202 / 310; 7 | 98 / 352 / 550; 1 |
| median islands | none (bare ground between the kerbs) | 1,290 islands, 95 ha, 874 planted |
| zebras with a paved place to stand at both ends / one / neither | 37 / 123 / 197 of 357 | 280 / 51 / 28 of 359 |

(*) what is left on paved surfaces stands on car parks, squares, forecourts and aprons (OSM areas, not roads: a kiosk
in a car park), or is a roof over the road (79) or an authored building (81), all left alone on purpose.

How (`pipeline/accra_pipeline/clearance.py`, new; roads.py):

- **Nothing had ever tested a footprint against a road.** A road is an OSM line with a width that is mostly a default;
  a footprint is traced (OSM) or detected (Open Buildings, which takes lorries, bridges and market sheds for
  buildings). Each gives way where it is the weaker evidence:
  - `fit_ways`: a minor road (unclassified, residential, living street, service, track) whose width nobody mapped
    (`w_tag`: no width or lanes tag) narrows to the buildings that line it when they pinch it over a fifth of its
    length (`FIT_SHARE`), down to `FIT_CLS` (2.6 to 4.2 m). 7,193 roads, 736 km; 4,661 to their least width. Under
    4.6 m a road is one lane. traffic.py gets the fitted widths (it runs `roads.run` up to the cuttings).
  - `clear`: a footprint mostly on a carriageway (or with its middle on it) goes; one reaching onto it is cut back to
    0.3 m from the edge and kept while half of it is left. Never: roofs (filling-station canopies, `min_height` >=
    2.5 m) or anything authored (src/hero/areas, landmarks.gen.ts). Open Buildings shapes under a deck over 3 m high
    go (17). A big building (>= 120 m2) on a minor road of unmapped width that would lose more than 25 m2 or 15% keeps
    its footprint and the road stops at its walls (1,628 roads at 1,578 buildings: service ways drawn through
    malls, markets, factories). 5,214 dropped (mostly Open Buildings under 30 m2 on residential roads), 23,556 cut.
  - -> `cache/stage/clear.pkl`; `pack.py` applies it (`clearance.apply`). A cut building keeps its old middle so it
    stays in its chunk and pack (moving it put one building in a pack outside the grid). **plots.py, vegetation.py,
    traffic.py's parking and the hero tools still read the uncut buildings_t.pkl**: walls round a dropped building
    still stand (no wall stands in a road: plots cut against the road shapes). Rerun `plots` when convenient.
  - Sidewalks, drains, landings and median islands give way to every building left (`_tiles`); footpaths stop at
    buildings (571).
- **Barriers**: rails and barriers were cut only round junction circles, so where a slip road or loop ran alongside
  (every interchange) or a road had been widened, they stood in it. Now every carriageway, sidewalk and landing is cut
  out of them with `GUARD_KEEP` to spare (0.4 m rail, 0.25 m barrier: less than they stand from their own road) and
  pieces under 12 m go. Bus stops step out from the kerb until they are clear of every road, or go.
- **Signals**: crossings tagged `crossing=traffic_signals` are signals (15 stood at no site: +10 sites). OSM maps
  only 57 signalised junctions in the detail area. `tools/roads/sigcand.py` lists junctions of main roads with no
  signal (179); the 62 biggest were looked at in Street View (look only, `svlook.mjs`, scratch): 32 have heads, 30
  showed none or could not be told. The 32 are `roads.SIGNALS_SEEN` (their OSM node ids); more by hand in the edits
  file (`"signals": [{"node": id}]`). The 115 smaller candidates were not looked at. An approach with no room on its
  kerb tries the far side, further back, then the far corner across the junction (7 -> 1 with no head).
  traffic.py rerun: 352 of 352 approaches placed.
- **Medians**: the ground between a dual carriageway's centre lines (as far as each has its partner beside it, at most
  18 m apart edge to edge), minus every carriageway, sidewalk, landing, building, deck footprint, cutting and water,
  without threads under 0.6 m, is an island (pack surface kind 4). Under 2.4 m wide it is paved, wider it is planted
  (material 11, `L.turf`: the road shader's laterite scan in grass greens, drier patches and bare earth; no fetch of
  its own). Flat in the base road layer (so it is there from the air), 11 cm up, under its kerbs' tops.
  `Quality.medians` (on everywhere; off leaves them out of the meshes).
- **Crossings**: every zebra has a landing at both ends: 3.8 x 1.8 m, paved, at road level, the kerb dropped across
  it, cut out of the sidewalk (so it reads as a dropped section) or through the median island as a refuge; drains are
  covered there. A landing that would fall on another carriageway or a building is not made (the 51 + 28 left).
- **Kerbs across the road at every bridge end** (what read as barriers across the carriageway at Tetteh Quarshie):
  where a road leaves the ground for a deck, its ground surface ends across the carriageway, and kerbs are the outline
  of the kerbed surfaces, so that edge got one, often painted black and yellow. Boxes across each deck's two ends
  (`deck_ends`) take them out, city-wide. Shots `docs/screens/roads-audit/compare-5.jpg` (before | after).
- Poses: `tools/roads/auditposes.json`; shots `docs/screens/roads-audit-before/` and `roads-audit/` (same build,
  live data then staged data), side by side in `roads-audit/compare-*.jpg`. The checks ran on a scratch copy of the
  game serving the staged packs (a folder of symlinks with `public/data/v1` -> the staging folder, its own vite config
  with `preserveSymlinks`), and the packs went live after (rsync of `p_*`, `r_*`, manifest).

```
Perf: road audit (buildings off carriageways, barriers cut back, 41 more signal sites, median islands, crossing
      landings, kerbs off deck joints)
Scales with: data only. The islands and landings are flat polygons in the chunks' existing road meshes (1,290 and
  687 city-wide); a planted pixel costs what any road layer does (the scan it already fetches, two noise evaluations)
Frame, Quality.medians off / on, same production build and staged data, High 1920x1080, median of 3 x 240 frames,
  pages alternating (uncapped):
  Liberation Road at eye level (lib-median-eye): 8.0 / 7.5 / 8.7 ms off, on, off; the next three pages 15.7 / 14.3 /
    13.1 (machine)
  a zebra and its landings (landing-2): 7.9 / 8.2 ms
  Liberation Road from 60 m (lib-median-air): 7.9 and 7.0 on, 7.2 off, 7.4 and 6.7 with a no-op qset
  -> no difference to be told from the noise (about 0.5 ms here). The live-data against staged-data pages (all the
  changes at once, dev servers) were not usable: the two "before" pages disagreed by 5 ms.
Draws / triangles: no difference beyond what had streamed (344-378 draws, 3.0-3.6 M at lib-median-eye either way)
Main thread: nothing per frame.  Worker: road chunk job 15-24 ms on and off (same pages)
Download: road packs 11.06 -> 11.30 MB (after flyable); building packs 16.594 -> 16.592 MB; signals.json 43 -> 76 kB
  (fetched at start, does not hold up flyable); traffic.bin 3.65 -> 3.67 MB (after flyable). Nothing else.
Per preset: the same data on all four; Quality.medians on on all four
Bench flight: not run: the machine's load stood at 9 to 15 throughout (the Claude app's renderer at about 480% CPU)
Not measured: a quiet machine; Medium, Ultra and Low frames at a median; GPU memory per island (the road meshes'
  share is under the 1% the stats move by between pages)
```

## Running the data

- `npm run data -- roads` then `cd pipeline && uv run python ../tools/roads/interchanges.py && uv run python
  ../tools/roads/footbridges.py`, then `plots` if road widths changed (walls follow the roads), then pack.
  Since 14 Oct the roads stage also writes `cache/stage/clear.pkl` (buildings on carriageways), which pack applies,
  and changes widths and signal sites that the lane graph reads: rerun `uv run python -m accra_pipeline.traffic`
  after it (120 s), then `uv run python ../tools/roads/audit.py` to see the five counts.
- **Walls (from the Buildings session, 12 Oct):** `plots.py` was rewritten: plots are cut against the real road,
  sidewalk, shoulder, drain, bridge, cutting and water shapes (the `cut_areas` lines are kept). A full `plots` run now
  takes about 9 minutes, not 150 s; check one with `tools/walls/wallcheck.py`. That session swapped the wall packs
  (`w_*.bin`) and their sizes in the manifest itself after this session's last roads run; `walls.pkl` holds the new
  walls, so a later `pack` writes the same ones.
- **After a change to a deck this stage lays itself** (the Tetteh Quarshie bridge, the Ako Adjei flyover): also
  `cd pipeline && uv run python -m accra_pipeline.traffic` (the street-life session's lane graph, 120 s; it writes
  only `traffic.bin`), or vehicles ride the old heights.
- A roads run prints the earthworks check; anything but `0 under it` is a road the terrain will bury.
- **Pack without a hole**: other sessions' pages fetch packs while `pack` deletes and rewrites them for ~100 s. Pack into
  a staging folder and copy only what changed (rsync by checksum, each file replaced atomically): see the Log for the
  commands. The first run changed only `packs/r_*.bin` and `manifest.json`.

- 12 Oct, from the Buildings session: `plots.py` is rewritten (plots are cut against the real road, sidewalk,
  shoulder, drain, bridge, cutting and water shapes; the `cut_areas` lines are kept). A full `plots` run takes about
  9 minutes now, not 150 s; check one with `tools/walls/wallcheck.py`. That session swaps the wall packs itself.

## Tools

- Poses: `tools/roads/wearposes.json` (eye / kerb / 7 m / 120 m on eight streets), `tools/roads/sigposes.json`.
  `node tools/m5shots.mjs --base=http://127.0.0.1:5177/ --posefile=tools/roads/wearposes.json --out=NAME --q=ultra`
- Before: `docs/screens/roads-wear-before/`.
- `node tools/roads/satlook.mjs OUT_DIR --points=points.json --m=60` (declines Google's optional cookies; writes outside
  the repo; look only).

## Gotchas

- zsh does not split `$VAR` into arguments: pass lists through a file.
- `rhash` on whole numbers is periodic (dot lattices): use `ih`.
- A hairline's coverage must fade with its share of the pixel, or grazing views turn cracks into thick soft bands.

## Log

- 11 Oct: baseline shots; wear axes in roads.py / pack.py (kind 40, `ln_ax_*`), decoder, generator (road coordinates,
  kerbstones), shader (wear, kerbs, paint). Derivative relief sparkled on hairlines: analytic slopes instead. The M4
  "glints" turned into square confetti once the hash was exact: off with wear.
- 11 Oct: Kobina added lanes, lights and signals. Satellite check of 85 points; `fix_lanes`; signal sites, stop lines and
  arrows from approaches; street lights and mapped lamps tested against every carriageway (double median lights
  4,404 -> 3,198, kerb lights 7,058 -> 6,177: the difference stood on side-road mouths and turn lanes); `Signals`,
  `SignalHeads`. 57 signalised junctions, 202 approaches, 300 heads.
- 11 Oct: junction pieces cut along road edges; dust in streaks along the traffic (it was blotchy from the air); medians
  and separators kept when carriageways grow; exposed aggregate.
- Data runs: roads (80-150 s), interchanges.py + footbridges.py (interchanges.gen.ts changed: lanes), plots (150 s, walls
  follow the widths), pack into the scratchpad then
  `rsync -rc --include='packs/' --include='packs/r_*.bin' --include='packs/w_*.bin' --include='manifest.json' --exclude='*' STAGE/v1/ public/data/v1/`
  (staging by `import accra_pipeline.pack as p; p.OUT = Path(STAGE)/'v1'; p.run()`). Buildings, terrain (eight `co_*`
  sections) and overview came out byte-identical every time.
- 15 Oct: the east session switched the city to the new frame (bf8a676, `docs/worklog/east-session.md`) and reran
  roads, traffic and pack. Its log reads `earthworks tq: 17055 road points ... 0 under it` and 2,648 deck edges for
  traffic (the `laid_heights` hook survived the merge). The site files moved with the terrain (Dimples up to 4.3 cm,
  Ako Adjei 3.9 cm, Legon 1.0 cm; Tetteh Quarshie's bank mesh re-cut), so the four `cut_*.py` models were rebuilt
  (sizes within 0.3 kB; the old ones in the session scratchpad). The registry was not rerun: it holds only anchors and
  bounds, which did not move. Shots `docs/screens/roads-east-check/`: all four sites as before. The :5177 server,
  running since 12 Oct, could not load the editor's `@sculptor/*` imports (an alias added to `vite.config.ts` since):
  restarted.

### Perf (12 Oct, the cuttings rebuilt)

Machine: M3 Pro, Chromium (Playwright, real GPU, uncapped). **It was not quiet**: Kobina was flying the game in
Firefox throughout (its GPU helper at ~43% CPU) and other sessions were live, so absolute times are about double the
8 Oct runs and no gate can be read from them; only same-run pairs mean anything.

```
Perf: cuttings (two-surface grading + wall snap in the terrain shader), three cut models, road layout at the sites
Scales with: nothing per frame beyond the terrain's own vertices and pixels; 3 patches (GRADE_MAX 8), fixed
Frame, grade off -> on (uncapped interval, median of 3 x 240 frames per page, High, 1920x1080, 6 pages alternating):
  Dimples from 70 m (d-ring-air): 15.9 / 16.6 / 16.1 -> 16.8 / 16.2 / 16.9 ms  (+0.4, inside the 0.7 ms spread of either)
  Legon from 60 m (l-ring-air):   14.6 / 14.6 / 14.8 -> 15.3 / 15.4 / 15.0 ms  (+0.5; taken before the shader was
                                  trimmed from 5 to 3 fetches a pixel and one field read a vertex; not re-taken)
Triangles (from the files): Dimples 8,236 / low 3,332, Legon 4,254 / 1,860,
  Ako Adjei 6,378 / 1,120 (before its island became one fan), UG gate 10,270. Each model is one merged mesh plus one
  instanced mesh per repeated part (posts; rocks at Legon). Draws a frame and GPU MB were not read separately: the
  A/B pages' totals moved more with what had streamed in (261-304 draws, 1.5-2.1 M triangles at one pose).
  Grade texture 0.2 -> 0.4 MB.
Main thread: none per frame.  Worker: road chunk 13-26 ms under load, the same on and off.
Download: grade.bin 13 -> 34 kB (before flyable); road packs 11.11 -> 11.07 MB; models 359 / 130 / 106 kB on High
  and Ultra, 182 / 102 / 64 kB on Low and Medium, each fetched near its site; UG gate 455 kB (High, Ultra)
Per preset: the grading and the low models on all four; the full models and the UG gate on High and Ultra
Bench flight (docs/perf/2026-10-12-cuts2-*.json, grade on, and -gradeoff-, same build, same hour):
  High  p50 10.9 / p99 25.7 ms, 9 frames > 33 ms   (off: 11.8 / 29.1, 51 frames)   gate FAIL either way (7 / 8.3)
  Low   p50 2.7 / p99 8.2 ms                        (off: 2.9 / 9.3)                p50 pass, p99 FAIL either way
  the 400-790 ms frames are in both runs at the same places (0.6 s, 44 s, 84 s, 91 s): not from this change
Not measured: a quiet machine (so no absolute gate result); Medium and Ultra; the Legon pair after the shader trim;
  the Ako Adjei round-2 fixes (generation and data only) were made after the bench.
```

```
Perf: Ako Adjei drawn by hand and modelled whole (round 3: replaces kit ic-kanda and the first underpass model)
Scales with: nothing; one model loaded within the building radius of its bounds, 3 instanced meshes
Frame, model shown -> hidden (tools/profile.mjs layers toggle, High, 1920x1080, 240 frames each, alternating, at the
  ring from 38 m): 31.9 / 31.8 / 30.6 -> 31.8 / 30.6 / 30.5 ms. No difference to be seen, and no more than that can be
  said: the machine's load average was 11 to 86 through this round (other sessions' benchmarks, the pipeline), frames
  were twice as long as in the morning.
Triangles (from the files): 14,100 (low 3,664); 405 kB (low 205 kB). Was: 6,378 / 1,120 and 106 / 64 kB for the
  underpass alone, plus the kit's decks built in a worker (not counted then).
Main thread: none per frame.  Worker: one kit fewer to build (12).  Download: grade.bin 34.6 kB; road packs
  11.06 MB (11.11 at the session's start); walls 9.47 MB (unchanged)
Per preset: the low model on Low and Medium (walls, lids, deck, bents, ramps, plain parapets; no sign, no railings)
Bench flight: not run again: no result taken on this machine today can be read against the gates.
Not measured: everything above on a quiet machine; Medium and Ultra.
```

```
Perf: Tetteh Quarshie as earthworks and a model (replaces kit ic-tq), finish `turf`, deck heights in the lane graph
Scales with: nothing per frame; one model drawn within the landmark radius of its bounds (extent 420 m); the grade
  patch is the size it was (135 x 135 vertices of the 45,229 in the four patches); GRADE_N still 4
Frame, landmarks shown -> hidden (tools/profile.mjs layers toggle, High, 1920x1080, 240 frames each, alternating):
  the bridge from 35 m (tq-centre): 14.0 / 17.0 / 15.5 -> 28.2 / 16.8 / 16.5 ms
  from the south at 140 m (tq-air-s): 19.5 / 18.7 / 17.1 -> 18.9 / 19.3 / 16.4 ms
  No difference to be read: the machine's load average was 7.6 (other sessions), frames twice a quiet morning's.
Draws / triangles at tq-centre: 384 -> 374, 2.91 -> 2.85 M (all landmarks in view, shown -> hidden)
Model (from the files): 9,774 triangles, 12 draws, 7 materials, 340 kB (the morning's: 13,180, 402 kB);
  low 6,300 triangles, 7 draws, 240 kB (9,754, 304 kB)
Shader: one more branch in the landmark material; a `turf` pixel takes two more noise fetches, no other pixel any
Main thread: none per frame.  Worker: one kit fewer (11).
Download: grade.bin 46.2 -> 41.7 kB (before flyable); road packs 11,064,119 -> 11,064,048 bytes; traffic.bin
  3,648,826 -> 3,648,822 bytes (after flyable)
Per preset: the terrain grading on all four; the full model on High and Ultra; the low model on Low and Medium (the
  ground, walls, deck, half the columns, plain upstands; its grass is a flat colour there)
Bench flight: not run: no result taken on this machine today can be read against the gates.
Not measured: a quiet machine; Medium and Ultra; a far view while the terrain's levels morph.
```

## Open

- 15 Oct: the east session widened the region (Nungua to Prampram, north to Afienya; frame.py REGION) and reran the
  stages with this audit's code in (it went into 1cee0b2). Audit on its data: buildings on paved carriageways 379 in /
  231 on (car parks, squares, aprons, roofs, authored, as before), none on sidewalks, 0 m of barrier on a carriageway
  (142.3 / 73.5 km), 1,583 median islands (128.5 ha), 304 of 386 zebras landed at both ends, 100 signal sites. **The
  east has 2 signal sites**: its junctions (Tema, Ashaiman, Kpone) are not in SIGNALS_SEEN; run `sigcand.py` there and
  look at them as for the first city.
- Road audit (14 Oct): the 115 smaller unsignalised junctions from `sigcand.py` are not looked at, nor the 30 of the
  62 that showed no heads from one viewpoint (some may have them out of frame). Rerun `plots` so walls round the 5,214
  dropped buildings go (plots.py does not read clear.pkl yet; neither do vegetation.py or the hero tools). 4,661 minor
  roads went to their least width (2.6 to 4.2 m): look at a few in Nima, Chorkor and Jamestown. 79 zebras still lack a
  landing at one or both ends (another carriageway or a building is there). Landings are plain pavers: tactile blocks
  would read better. Median islands are not broken for U-turn gaps OSM does not map.

- Tetteh Quarshie: the banks are the model's, the terrain under them is the wide graded cut. So for about 10 m behind
  each bank top what is drawn (the model) stands up to 3 m above what things stand on (the terrain): a person, a
  bush or the camera's ground there is under the modelled grass. Vegetation and `plots` were not rerun after it.
  The modelled grass has less grain than the terrain's beside it (a flat colour on Low and Medium). The stone banks
  beside the south-east loop are about a metre and a half high where the real ones are nearer three (the heightmap has
  the petal lower there). Murals, the direction signs on the bridge, the billboards in the petals, the fences between
  the loops and the N4: not modelled. The north-east and south-west loops are plain grassed swales.
- `traffic.py` belongs to the street-life session: tell it of `roads.laid_heights` (its worklog does not know).

- Dimples: south-east of the ring the service road really stands on a tall wall above a back street (Street View Aug
  2024); here the land beside it is level with it. The murals, billboards and zebra crossings are not modelled.
- Legon: the wall panels are a plain running bond, the real ones a hexagonal / cruciform pattern; the rubble-stone
  retaining wall east of the service road is not modelled.
- Ako Adjei: the murals on the piers, abutments and ramp walls, the advertising boards on the deck's edges and the
  bollards are not modelled; Independence Avenue south of the fork is drawn three lanes southbound (the checked
  corridor) where the satellite has two.
- UG main gate (subagent's notes in `blender/landmarks/ug_main_gate.py`): roofs are gabled from the photos' ridge
  lengths; Low and Medium still draw the procedural footprints there; no night lighting; rubble walls use `stone`.
- The bench should be re-run on a quiet machine: today's absolute numbers are not usable.
- The cuts' models have no night lighting of their own, and their decks no road-wear coordinates.
- The N1's other retaining walls and service lanes (Global Summer Hotel, MultiChoice) are not modelled.
- Bridge decks and interchange kits have no road coordinates yet (plain wear on map axes): `src/gen/deck.ts` knows its
  centre line and could pass them.
- Concrete roads could take slab joints from the same axes.
- A lanes tool in the toolbox.
- Vehicles: `Signals.ahead` is ready; lanes come from the wear axes (centre line, width, lanes, one-way per chunk).
