# Work log: six interchanges and bridges, modelled (8 Nov 2026)

**Keep this file current.** Written so a new session can continue without this one's history. Kobina, mid-session:
"keep track of session info in an md file so I can pick up with another account later": this is that file; start
with "Hand-over" below.

## READ FIRST: where it was left (9 Nov 2026, about 00:35)

Kobina, after seeing the new models: **"you old blender models were great. these new set are all shit. stop all the
background activity"**, then "log everuthing. I'll use m other account to fix it". He did not say what is wrong with
them. The models he calls great are the earlier sessions' (the cuttings: Ako Adjei, Legon, Dimples, Tantra, Achimota,
Tetteh Quarshie; built street by street from Street View and compared side by side with it before he saw them, see
memory "real-place-parity-check" and "overlay-on-reference-before-claiming"). The new set is this session's five:
caprice-culvert, cut-alajo, cut-underpass, flowerpot, circle. They were checked mostly by drivecheck (collision against
drawn), NOT laid against the Street View pictures before being shown: that is the likely failure. Ask him what is
wrong (shapes, look, scale, placement) before changing them; the surveys are in docs/hero/interchanges/.

**Nothing is running.** Stopped on his word: the bake (killed in its kits step), the wait loops, the test tab.

**The live game is half-published.** What the two bakes (POST /__bake on :5199) did to the shared tree:
1. First bake (23:53, a mistake: pipeline/cache/bake/owed.json set to plots, walls, traffic, which makes the bake skip
   the roads stage): plots re-derived from the OLD roads.pkl (21 min), 1 wall pack swapped, traffic.bin rewritten from
   the old roads. Harmless in itself.
2. Second bake (00:21): the roads stage ran in the tree with this session's pipeline changes: wrote
   pipeline/cache/stage/roads.pkl and clear.pkl, public/data/v1/grade.bin, the ways files, and the site files in
   blender/sites (cut-alajo, cut-underpass, flowerpot-routes, circle-routes, cut-achimota, cut-tq "roads" lists);
   bakepacks swapped **241 of 334 road packs** live and carried the editor's index-keyed edits: **public/edits/world.json
   rewritten, 12 parts of 11 blocks renumbered, 1 edit left out** (pipeline/cache/bake/edits-by-hand.json, copied into
   the backup folder). Killed in "kits": pipeline/cache/bake/owed.json is {"owed":["kits"]}, so the next Save reruns
   kits (tools/roads/interchanges.py; this session's version has no ic-circle, ic-flowerpot).
3. **traffic.bin does not match the new roads** (it was made by bake 1 from the old ones): the street cars' lanes are
   the old ones where the roads changed (Alajo, the underpass, Flowerpot, Circle). Either restore everything (below)
   or run traffic (`cd pipeline && uv run python -m accra_pipeline.traffic`).
4. Building packs were not rebuilt (clear.pkl changed; a full `pack` run takes them).
5. The new models are drawn now: they are in src/hero/landmarks.gen.ts (working tree) and public/data/v1/landmarks.

**Backup of everything the bakes replaced** (taken just before bake 1): `pipeline/cache/interchanges-backup-2026-11-09/`
(git-ignored, 418 MB): live-before-publish/v1 (packs/, grade.bin, traffic.bin, walkroom.bin, signals.json, ways.json,
ways-edit.json, ways-baked.json, manifest.json), live-before-publish/stage (roads.pkl, clear.pkl, walls.pkl),
live-before-publish/src (interchanges.gen.ts, world.json as they were), live-before-publish/sites (blender/sites),
interchanges.before.gen.ts (the kits with ic-circle and ic-flowerpot), world.before-median.json (world.json before
the Nsawam median walls), bake.log, edits-by-hand.json.

To put the live game back as it was before the publish (run from the repo root; check public/edits/world.json first:
if Kobina saved editor edits after 9 Nov 00:26, restoring it loses them):
```
B=pipeline/cache/interchanges-backup-2026-11-09/live-before-publish
cp -R $B/v1/packs/. public/data/v1/packs/
for f in grade.bin traffic.bin walkroom.bin signals.json ways.json ways-edit.json ways-baked.json manifest.json; do cp $B/v1/$f public/data/v1/$f; done
cp $B/stage/roads.pkl $B/stage/clear.pkl $B/stage/walls.pkl pipeline/cache/stage/
cp $B/src/world.json public/edits/world.json
cp pipeline/cache/interchanges-backup-2026-11-09/interchanges.before.gen.ts src/roads/interchanges.gen.ts
printf '{"owed":[]}' > pipeline/cache/bake/owed.json
```
(the packs folder copy puts every old pack back over the new; no new pack names were added by the bake.) Then, to
take the five new models out of the game: remove their entries from tools/hero/landmark_registry.py MODELS
(caprice-culvert, cut-alajo, cut-underpass, flowerpot, circle) and regenerate src/hero/landmarks.gen.ts with it (or
delete those five lines there); their GLBs in public/data/v1/landmarks can stay or go. And the pipeline code that lays
their roads: earthworks.py SITES "alajo", "underpass"; viaducts.py INTERCHANGES "flowerpot", "circle" and BARE
(caprice); blender/sites/circle-ground.json (grounds.py levels the plaza) — keep or revert as the fix needs.

Scratch folders to delete by hand (rm through a variable is blocked here): public/data/fix2, fix2v, fix4v, fix5v; the
session scratchpad's runs/ (/private/tmp/claude-501/.../scratchpad/runs: base, fix1..fix5, about 2 GB).

What is independent of the new models and worth keeping (all uncommitted, working tree):
- collision: src/gen/collide.ts cutSteps (no ramps across cuttings' walls), landmarkSolids (Blender models collide),
  `base.up` (decks over drawn drains collide: they never did anywhere), gen.worker.ts landmarkColsIn + withoutZones
  (kits' decks collide); the registry's `col` field; blender/lib/accra.py col_* objects.
- Ako Adjei's step at the north-west traffic light (cuts.py END_FADE): the step cars jumped on.
- terrain: GRADE_MAX 32 with the index in the grade texture's alpha (the Odaw's grading reaches the game).
- the median wall type 9 (mesh) and the four Nsawam Road median lines in world.json block "40,11".
- tools: tools/roads/drivecheck.mjs, gradesteps.py, mkrun.sh, packrun.sh, mkview.sh, osmbox.py.

This session's own files (for a commit or a revert; other sessions' changes share some of these files, so stage hunks):
src/gen/collide.ts, src/workers/gen.worker.ts, src/gen/roads.ts (withoutZones), src/gen/terrainSampler.ts,
src/render/terrain.ts, src/render/grass.ts, src/render/heroMaterial.ts (lamp finish), src/gen/landmark.ts and
tools/hero/parity/reference.ts (FIN lamp), src/gen/wallStyles.ts (MEDIAN, mesh), src/gen/walls.ts (medianLine),
src/render/materials.ts (mesh finish), src/data/worldEdits.ts, public/edits/world.json (block "40,11"), src/hero/
landmarks.gen.ts, src/roads/interchanges.gen.ts, tools/hero/landmark_registry.py, tools/roads/interchanges.py,
pipeline/accra_pipeline/{cuts,earthworks,roads,viaducts}.py, blender/lib/{accra,flyover,murals}.py,
blender/landmarks/{caprice_culvert,cut_alajo,cut_underpass,flowerpot,circle}.py, blender/sites/{caprice-culvert,
cut-alajo,cut-underpass,flowerpot,flowerpot-routes,circle,circle-routes,circle-ground}.json, docs/hero/interchanges/,
this worklog, .gitignore (the refs line), tools/roads/{drivecheck.mjs,gradesteps.py,mkrun.sh,packrun.sh,mkview.sh,
osmbox.py,tema_overlay.py}. Nothing committed.

Tema Motorway: not started in code (see "Next" below for the way ids and why cuts.py cannot take it as it is).

## 10 Nov 2026: the Circle (Kwame Nkrumah Interchange), second pass (in progress, preview only)

Preview: `http://localhost:5199/?data=fc2v` (run fc2 roads + model built with CIRCLE_ROUTES=$RUNS/fc2/... into the
scratchpad's ci/lm3, copied into fc2v/landmarks; fc2v also carries the fp8 Flowerpot). Run fc3 (this tree's pipeline,
adds the Circle's fresh asphalt) was started; make fc3v from it (tools/roads/mkview.sh fc3v fc3, then the view's own
landmarks/ folder as for fp8v) and rebuild the model on fc3's routes.
Pipeline (viaducts.py): `design` now takes `pairs` (a list; `_pair`), `smooth` routes (`_smooth_route`: Gaussian,
ends pinned to the decks' moved nodes); Circle: wb/eb paired 13.0 m apart at one level (OSM had them 5-10 m apart:
11 m decks overlapping by up to 6 m), sb/nb paired 8.6 m at one level (were up to 1 m apart in height), the loop
smoothed (an 11.5 m-radius corner; now 29 m), `clear` as the Flowerpot, `fresh`.
Model (blender/landmarks/circle.py rewritten; helpers moved to blender/lib/interchange.py, the Flowerpot rebuilt
byte-identical after the move): beam-and-slab decks (girders as web + flange, fascia with a sloped cantilever), the
loop a box; top tier: one big rounded column per bent on the median under a haunched hammerhead carrying both decks,
an NJ on each inner edge, double-armed lamps in the gap; middle tier: portal frames, a T cap off-centre or a straddling
portal where a road runs under a deck, and on Nsawam Road (roads under both outer sides) one column on the median
under a hammerhead; loop on T caps; galvanised three-rail railings on upstands (posts instanced); panel walls with
joints on the fills; the plaza rebuilt (horseshoe channel with lobes, draped; 4.2 m podium with the blue eight-step
cascade and step lights; the walkway ramp between white walls; small pools, pedestals, lawns; the round fountain with
a three-tier bowl and lit spray; four uplights), the statue a metaball figure in the pose (4.3k triangles).
Kobina's three shots (10 Nov, of fc2v): a pale slab over the road and railings across the lanes where the loop meets
the westbound and southbound decks. Fixed: the loop's slab strip only beyond its carriageway; the decks' outer railing
stops where the loop's deck covers it (`loop_on`), a nose where the railings meet; the loop's railings only over its
drawn deck. The south join checked after the fix (nose, no slab); the loop's start at the westbound NOT yet re-checked
(the pane was hidden). drivecheck before those fixes (box 380,-4700,700,-4250): ok 10954 / sink 459 / bump 3956 /
hole 29 / block 567 (the blocks at +1.46 on the loop: the railing walls across its lane in the collision): re-run.
Not done: drivecheck again, the east abutment and the west end over the Odaw looked at, perf A/B, Nsawam mesh median
looked at in the game. Triangles: 41.8k structure + plaza ~4k + statue 4.3k; 2.6 MB (old 30k, 1.6 MB); low 1.15 MB.
Kobina's second three shots (10 Nov, ~03:50, of fc2v after the fixes above), "fix these and keep going":
1. a gap of about 4 m between the westbound's railing and the loop's outer railing where the loop leaves (the deck's
   railing stopped where the loop's deck covered its edge, the loop's started only where its own deck was a metre
   wide). Fixed in circle.py: the outer corner (where the loop's outer edge crosses the deck's, `sx_w` 7.6 m along the
   loop, `sx_s` 234.3 m at the southbound) and the nose (`sn_w` 31.4, `sn_s` 213.7) worked out once; the deck's
   railing stops exactly at the corner and comes back at the nose (`gaps`; runs snapped to them, they are found every
   metre), the loop's outer upstand runs 1.2 m on past each corner into the deck's, its rails corner to corner; the
   loop's thin deck wedge there drawn (was cut below 0.6 m wide).
2. and 3. a pale step along the loop where it lies over the decks: the loop's surface fell 0.5 m under the westbound's
   lanes over its first 30 m (its own profile ran straight down from the start node on the deck's centre line, the deck
   level) and stood 0.45 m over the southbound's over its last 25 m; the deck edge faces showed between. Fixed in the
   pipeline: the loop follows the westbound's level to 4 m past its nose (`follow` ("wb", 0, 32, 4)) and the
   southbound's from 26 m before its end, the profile flat at their levels there; `at()` in `_given` takes (mark,
   metres) for a follow's ends. Same overlap as the Flowerpot's motorway ramp, which draws clean at one level (looked
   at in fc3v). Run fc4 for it.
fc3v (`?data=fc3v`) = run fc3 (the Circle's fresh asphalt) + lm3: the routes came out identical to fc2's.
fc4 (the follows): the loop within 1 mm of the decks' levels where it lies on them, but 8 % where the follow's blend
met the straight profile; the profile now holds the decks' levels to 44 m and from 34 m before the end: 5.5 % at most.

Kobina, 10 Nov ~04:05, of the Flowerpot (one shot looking north at the ramp's taper), "when done, with circle fix
what's I've highlighted at flowerpot. the concrete guard rail, the over-extended lane demarcation. i don't know the
cause but cars on the outer lane enter the midle lane before going the green marked direction". Causes found:
- the ramp (n1) tapered out of the northbound deck from a node on its centre line: the street cars follow a road's
  line, so they took it from the middle lane; and its edge lines ran across the deck's lanes;
- the game resolves overlapping decks (sinks the narrower, hides its covered surface, drops barriers on the other)
  only between decks of one chunk (src/gen/roads.ts: `s.bridge` per chunk), and the pipeline puts a deck whole in the
  chunk of its midpoint (roads.py, `for b in bridges + rail_up`): the 1.3 km northbound deck and the 0.5 km ramp are
  in different chunks, so nothing between them was resolved: the ramp's left edge line was painted across the deck's
  lanes, the deck's right edge line stayed solid beside the ramp's lane (two solid lines), surfaces at one height;
- the model's deck parapet stopped only where the ramp's deck covered the deck's edge (`ramp_on`), 20 m into the
  ramp's lane, ending square there ("the concrete guard rail"), the ramp's outer parapet beside it.
Fixed (all also for the Circle's loop, which leaves the westbound and joins the southbound the same way):
- viaducts.py: a fork's taper starts `start` metres right of the deck's centre, flush with its right edge (n1 2.5,
  the Shiashie join ends flush, 2.0); a smoothed route's ends can be moved flush (`flush`, eased: the loop 2.25 m at
  the westbound over 25 m, 0.5 m at the southbound over 20 m). The ramp's first vertex keeps the deck's node id but
  lies off its position (welding leaves realigned ways alone; traffic averages node positions, edges keep their own
  points): the cars' lane runs on from the outer lane.
- roads.py `parapet_flags`: over the whole city, per deck vertex, where two decks overlap at about one height (not end
  to end): bit 6 the narrower's surface sunk, bit 2/4 its edge line left/right not painted, bit 3/5 the wider's edge
  line painted as a lane line (dashed). src/gen/deck.ts reads them (makeDeck) and does the same for decks in one chunk
  (resolveDecks, `edgeL`/`edgeR`; deckMarkings switches a line's kind along it). src/data/pack.ts documents the bits.
- flowerpot.py: the corner (the ramp's outer edge crossing the deck's) and the nose worked out per ramp (`ends`,
  `gaps`); the deck's parapet stops exactly at the corner and comes back at the nose, the ramp's outer parapet runs from
  the corner; the ramp's thin wedge of deck drawn from 0.05 m (was 0.6). On the flush taper the corner is the taper's
  start: the parapet runs on unbroken onto the ramp.
- Open: the Nsawam Road median's mesh (wall type 9) shows only within about 5-8 m; beyond, even with the shader's
  far dither forced solid nothing of the panels is drawn (and from 14 m across the road the posts are gone too):
  something culls the wall's upper parts by distance, not the mesh shader. A slant-coverage change to the shader was
  tried and taken out again (it could not show).
Runs: fc5 (the levels, flush ends; no flags), fc6 (everything), fc7 (the edge-line rule refined, below). Models:
scratchpad ci/lm6 (Circle), fp/lm10 (Flowerpot) on fc6's routes (= fc5's, = fc7's).
Looked at in fc6v: the Flowerpot taper (the deck's parapet flares unbroken into the ramp's, no barrier in the lane, no
line across the deck's lanes, the deck's edge line dashed beside the new lane), its gore and nose; the Circle's loop
at both ends (no step, no slab; the railings meet at the corners, noses where they part).
Further fixes from those looks:
- with the narrower deck sunk 3 cm, its surface and the models' slab strips (3 cm under the road) were one plane:
  the models' slab tops beside and under the road and the feet of what stands on them now 6 cm under (interchange.py
  TOP_Z; f_shape and nj_both feet, both models' sections, strips, fill tops, upstand feet, nose rings, gore paint);
- in the alongside stretch the two solid lines 0.7 m apart (the deck's edge line and the ramp's inner one): the rule
  is now, for the narrower, no edge line where it lies in the wider's lanes (more than 0.6 m inside its edge) or on the
  side facing the wider within 0.5 m of its edge, the outer one kept; for the wider, a lane line where its edge line
  is within 0.5 m of the narrower's surface (roads.py parapet_flags and deck.ts resolveDecks alike);
- deck.ts resolveDecks hid a narrower deck wherever its centre line was inside the wider one, though half of it
  stuck out beyond the wider's edge (a hole to the slab under it at the loop's merge): now hidden only where all of
  it lies inside (sunk where it overlaps).
Pale wedges seen from above on both ramps are the road shader's wear patches (the dark rectangles' light kind): flat
normals, from the ramp's own road mesh; left as they are.
drivecheck on fc6v (1.5 m): Circle [380,-4700,700,-4250] ok 20322 / sink 273 / bump 273 / hole 29 / block 3 (was
10954 / 459 / 3956 / 29 / 567); bumps +0.55 on the railing upstands (the collision's wall is the railing's height),
holes the pier caps' tops in the slots between paired barriers, blocks the start of the Nsawam median wall at grade.
Flowerpot north ok 24072 / 87 / 48 / 0 / 0, south 8896 / 74 / 30 / 2 / 0: as before.
**Preview now: `?data=fc7v`** (run fc7, everything above, its own traffic.bin; models scratchpad ci/lm7 Circle, fp/lm10
Flowerpot). Looked at in fc7v: the Flowerpot alongside stretch has one dashed line between the deck's outer lane and
the ramp's lane, the solid edge line along the parapet; the taper from Kobina's viewpoint has no barrier in the lane,
the parapet flares out with the lane. The street car seen in the outer lane held it through the taper (fc6v).
The statue: a "lit" finish (src/gen/landmark.ts FIN lit 65, src/render/heroMaterial.ts hLit: its colour given off
at night only, x1.6), so at night it reads as floodlit instead of a black figure against the sky (by night the plaza's
step lights, rim, pools and spray showed and the statue did not).
Not done on the Circle: the Nsawam median's mesh shows only within a few metres (open, above); nothing else known.

Perf: the Circle model (lm7) and the deck overlap flags
Scales with: a fixed set (one landmark): one merged draw + 5 instanced (railing posts, lamp poles and heads); High/Ultra
  the full model, Low/Medium the low one. The flags: per deck vertex in the pipeline (roads stage +~10 s of 270);
  in the game makeDeck reads one byte a vertex; resolveDecks adds 3 nearestOn a vertex per pair of one chunk's decks
  whose boxes overlap (1 where they are not at one height), in the gen worker, once a chunk.
Frame, GPU time of the scene render with the model on minus off (synchronous renders + a 1-px read, the Browser pane,
  M3 Pro, High, median of 12 interleaved pairs x 4 renders), fc7v:
  over the interchange (470,-4530, 35 m): +0.51 ms (q1 0.47, q3 0.59)
  under the decks at the core (478,-4478, 6.5 m): +0.49 ms (0.38, 0.74)
  Ring Road east of the core (600,-4520, 9 m): +0.45 ms (0.33, 0.59)
Draws / triangles drawn at those poses: +6 / +72k (51.2k unique in the merged mesh, the rest instanced posts and lamps).
Model: old (live, 8 Nov) 30.0k triangles, 1595 KB; new 51.2k, 2626 KB; low 20.8k -> 21.9k, 1108 -> 1159 KB.
Not measured: the old Circle model's GPU time (the pane went hidden and the live city would not stream in), the roads
  gen worker's time with the overlap flags (same reason), uncapped frame intervals (no Playwright), Low/Medium hardware.

Scratch runs only run the roads stage: traffic.bin (the street cars' lanes) in a view is the live one unless the
run's traffic stage is run too (`accra_pipeline.run traffic` in the run root writes the run's own copies of
traffic.bin and walkroom.bin; copy them into the view). fc6 and fc7 have it.

## 10 Nov 2026: the Flowerpot, third pass (ready in the preview, NOT live; newest at the top of this section)

**Where it stands (10 Nov, about 03:40).** Checked in the game at `http://localhost:5199/?data=fp8v` (run fp8: this
tree's pipeline + model lm8). Kobina chose to look first ("I'll look first"): nothing is published. To publish, in
this order (the dev server :5199 `accra-game` running):
1. Back up what the bake replaces (as on 9 Nov: public/data/v1 packs/, grade.bin, traffic.bin, walkroom.bin,
   signals.json, ways*.json, manifest.json; pipeline/cache/stage roads.pkl, clear.pkl, walls.pkl; public/edits/
   world.json, city-edits.json; blender/sites/*-routes.json).
2. `pipeline/cache/bake/owed.json` must be `{"owed":[]}`; `curl -X POST localhost:5199/__bake` (roads in the tree,
   road packs swapped with the editor's index-keyed edits carried, kits). Watch `GET /__bake` until done.
3. Then `{"owed":["plots","walls","traffic"]}` into owed.json and POST again (no roads stage this time): the plots and
   walls follow the moved frontage road, the street cars the new ramp.
4. The model on the tree's new routes file: `Blender -b --factory-startup --python blender/landmarks/flowerpot.py`
   (no ACCRA_LANDMARK_OUT: it writes public/data/v1/landmarks/flowerpot{,-low}.glb). The murals' atlas is already in
   public/textures/murals-flowerpot.ktx2 (tools/hero/murals_paint.py remakes it).
Checked in fp8v: from the decks both ways, under them, the roundabout (island stones, A-frame, murals), the walkway and
flower pot, the south feet (ramps side by side, median barrier between, no earth showing), the gore, the ramp over the
frontage road (T caps, the arm), the ramp's landing by the motorway, the long span (hammerheads), the Shiashie join
(one asphalt), the north landing. drivecheck (1.5 m): south [7380,1480,7480,1860] ok 8887 / sink 70 / bump 29 /
hole 2 (the sculptures' tops) / block 0; north [7180,1860,7500,2380] ok 24060 / 82 / 48 / 0 / 0 (the rest: barrier
faces against the collision's plain wall, one parapet end, and ground streets' older -0.57 m offset).
Left as it is: where each deck's surface starts over the ground road there is a seam a few cm high (the pipeline's
deck start, ELEV_T, as everywhere). The pipeline fixes found on the way (all in this tree): viaducts.py `fresh`
(fresh asphalt on the Flowerpot's ways; the Shiashie ramp's minor-road class gave it pale asphalt beside the deck);
roads.py: the late median pass leaves `viaduct` ways alone (it moved the ramps' feet 2.2 m off the designed lines,
earth showing between the fills).

Perf: the Flower Pot model (Quality.murals for its atlas)
Scales with: a fixed set (one landmark): one merged draw + 2 instanced (lamp poles, heads); High/Ultra the full model,
  Low/Medium the low one (no murals, no atlas).
Frame, GPU time of the scene render with the model on minus off (synchronous renders + a 1-px read, the Browser pane,
  M3 Pro, 1779x1858 drawing buffer, High, median of 12 interleaved pairs x 4 renders; worst pose under the decks at the
  roundabout, #@5.6249168,-0.1526456,6.0,-20.9,-0.8): old model +0.29 / +0.30 ms, new +0.34 / +0.38 / +0.37 ms.
Draws / triangles at that pose: old 2 / 33.1k, new 3 / 31.3k. Model (unique triangles, lamps instanced besides):
  old 31.1k, 1672 KB; new 29.5k, 1532 KB (fp8, the longer ramp; 23.2k / 1374 KB on the old ramp); low 14.4k, 766 KB ->
  18.3k, 968 KB.
Murals' atlas: 767 KB download (KTX2 UASTC, zstd), ~5.6 MB GPU as BC7 with mips (High/Ultra only, after the city).
Not measured: uncapped frame interval (no Playwright), Low/Medium hardware, the atlas' cost on its own.

Kobina, 10 Nov: "continue [the flowerpot], then when done, do another till we finish all. your initial models were
shit. do a good job. visually inspect you work for defects on all sides at all angles". Mid-way: "shift the road being
cover", then, with a drone shot of the real ramp: "actually the problem is not the road beneath but the ramp
descending to the wrong place at the wrong time" (the motorway ramp stays up round its curve over the east frontage
road and runs on east, elevated, beside the slip road; its columns stand to the west of the frontage road under T caps;
a green band on the northbound deck's east parapet beside the factory, on along the ramp).

State found: the 9 Nov 20:03 bake (Kobina's own editor Save) ran the roads stage with fp2's design: the live roads ARE
the designed Flowerpot (decks 13 m apart, ramps as lanes), traffic too; but the live model was still the first one
(8 Nov 23:50), so live it is mismatched. Nothing of the earlier scratchpads survives (runs fp1/fp2, the photos).

Done this session (uncommitted):
- blender/landmarks/flowerpot.py rewritten: built on the road surface the game draws (SURF -0.10: src/gen/roads.ts
  deckOf draws a bare deck 10 cm under the pipeline's height, so the old fill tops, parapet toes and median barrier
  stood 7-10 cm above the asphalt: the "pale slab" on the ramp); bents laid evenly by a DP (`layout`: spans 20-34 m,
  each clear of the roads under it) with ONE 44 m span over the motorway on hammerhead piers on its verges and a deeper
  girder (2.5 m) there; square block caps (2.3 m, chamfered foot, photo 8) on 1.5 m columns (instances, smooth); cream
  fascia/wing/soffit under grey F parapets; parapets and the median barrier ramp down at grade instead of stopping
  square; the median barrier runs on down the walled fills; the two fills meet in a raised median at the south foot
  (the earth showed between them); ramp columns only where clear, an arm off the main bent where a ramp leaves the deck
  over a road, T caps with the column to one side under a ramp over a road; the green band (GREEN_Y, GREEN_N1).
- murals as a texture: tools/hero/murals_paint.py paints a 4x4 atlas (12 column wraps, 4 cap prints; flat
  illustration, figures on posed skeletons) -> public/textures/murals-flowerpot.ktx2 (767 KB, UASTC);
  blender/lib/murals.py rewritten (UVBuilder; mu_<tile> materials; accra.export(texcoords=True));
  src/gen/landmark.ts reads TEXCOORD_0 for mu_ faces (finish 49+tile); src/render/heroMaterial.ts uMurals +
  loadMurals + the shader branch (textureGrad); Quality.murals (High/Ultra); tools/hero/parity/reference.ts mirrors it.
  Seen in the game: right way round, sharp up close.
- pipeline viaducts.py: `_beside` (ground roads under a ramp moved to its side over a stretch) and the n1 route/profile
  (see the 10 Nov note in INTERCHANGES). Scratch runs in this session's scratchpad runs/ (fp4..fp7); view folders
  public/data/fp3v (live data + new model), fp4v.
- Tools: scratchpad fp/mkviews.py + tools/roads/lmview.py (68 Blender views), fp/pose.py; in the page,
  `__accra.game.o.free[0].set(...)` moves the camera without a reload (needs the editor: no `ui=0`).

## 9 Nov 2026, next session: the Flowerpot redone, one site at a time (in progress)

Kobina, 9 Nov: "you did shoddy work with the modeling ... you seemed to focus more on collision but I expected you fix
the bridges and model them well in blender first ... do things one after the other. let's start with the flowerpot
interchange. look at the model visually from all sides and all angles and let's fix it". His five pictures (game, fix5v):
parapets crossing the lanes and a barrier stub standing in the road where a ramp meets the deck; the lane markings
jumping sideways with a cross line; a slot between the decks showing the fill walls; the deck's deep and shallow parts
meeting with open ends; a pier cap with red and black spikes.

Looked at: the game (pane), the model alone in Blender from 33 poses (tools/roads/lmview.py, below), Graphic Online's
opening photos (flowerpot1-12.jpg, 21 Nov 2024: square block caps a little wider than the columns, grey edge, cream
wing and soffit, F parapets, lamps both sides, the A-frame), the satellite at both ramps and the north end.

What was wrong, and the cause of each:
1. Ramps on the centre line. OSM starts the motorway ramp and ends the Shiashie ramp on the main carriageways' centre
   lines; the model ran each route's parapets its whole length, so they crossed the lanes, and the motorway ramp fell
   2 m while still inside the northbound deck. Real (satellite): the motorway ramp is a fourth lane beside the
   northbound deck for about 70 m and parts at OSM's gore; the Shiashie ramp joins as a fourth lane to y 2158.
2. The 2 m jog in the road at both ends of the south ramps: OSM's ways meet, but roads.py's median spacing moved the
   two-lane ground ways sideways before viaducts.mark set their width. Not the model.
3. The two decks at different levels, up to 1.1 m, under one median barrier: each route had its own profile over its
   own smoothed ground; and their OSM lines 11-14 m apart, so the barriers overlapped or a gap opened.
4. A road under the north end: the lower Boundary Road (1427738210) and a service road pass under both decks and the
   Shiashie ramp near y 2300, but OSM ends the flyover 55 m on, so the decks were 3.8 m up there (2 m under the
   soffit) and the road ran into the fill's wall in the game.
5. Bents: the two columns of a bent at different chainages; 9 m flared hammerhead caps (the photos show ~2.6 m
   square caps); the column wider than the cap's foot.
6. The spikes: murals.cap offset each painted cell along an un-normalised Newell normal (twice the face's area long):
   cells floated 0.4 m off the big cap faces, seen edge-on as slivers.
7. No abutment: the deep deck (1.7 m) and the fill's shallow deck (0.6 m) met with open ends; nothing closed the fill
   under the first span.
8. Kinked ramps (OSM polygons), Palace Mall ring clearance 4.9-5.3 m.

Fixed (uncommitted):
- pipeline/accra_pipeline/viaducts.py: INTERCHANGES "flowerpot" `design` (re-lays the route ways in viaducts.mark:
  `_relay`): `pair` (one median line from OSM's two, smoothed 20 m; each deck's centre 6.5 m from it: 13.0 m apart from
  y 1511 to 2326, measured), `fork` n1 (from NB node 12471842458, 60 m taper, alongside 9.0 m to the gore node
  12486742663, then parting 4 cm/m), `join` shiashie (a Hermite curve from its own line into the lane beside SB, the
  nose where the curve keeps >= 30 m radius: 32 m past the surveyed nose; alongside 9.5 m, 60 m taper into SB node
  13125334083). `pair: "nb"` puts SB at NB's level; `follow` keeps a ramp at its deck's level while beside it; `clear`
  (5.3 m under the soffit over every road passing under, found in _relay: `under`) lifts the profiles with a 9 % fall-off.
  Routes extended: SB from 1348311811, NB to 1348311813 (the decks land along Boundary Road), shiashie from 1352318504.
  Profile markers ("gore", "nose", "end") resolved after the design. Ways re-laid keep their end nodes and shared nodes,
  new vertices get cuts._next_id ids, `realigned` so weld leaves them.
- blender/landmarks/flowerpot.py rewritten (one viaduct: decks with grey edge/cream wing and soffit 1.8 m deep, the
  median barrier on the joint, paired bents every ~28 m clear of the roads below, square caps on bearings, abutments
  closing the fill, ramps cut at the main deck's edge where they lie against it, parapets only where a deck has an open
  edge, a nose where two parapets meet, gore chevrons, adaptive stations); blender/lib/flyover.py Route.near;
  blender/lib/murals.py normal fixed.
- tools/roads/lmview.py (Blender: a model with its ground and road surfaces from any poses), tools/roads/siteground.py
  (the ground grid for it).

Runs (RUNS = this session's scratchpad runs/): fp1 (first design), fp2 (final design: roads + pack done, traffic
was still running when the session stopped). View folder public/data/fp2v made (its own landmarks/ folder: links to
v1's, with the new flowerpot.glb / flowerpot-low.glb copied in, so the live game keeps the old model).

STOPPED HERE (usage limit, 9 Nov ~02:10). Open, in order:
1. In the pane at `?data=fp2v` the road surfaces are the new ones (lane beside the northbound deck, decks 13 m apart)
   but the Flowerpot model did not load at all (no request for flowerpot*.glb): find why (the per-file links in
   fp2v/landmarks, landmarks.json, or the loader's path) before judging anything in the game.
2. When fp2's traffic finishes: copy its traffic.bin, signals.json, walkroom.bin into public/data/fp2v.
3. In the game: Kobina's five poses, drivecheck on both halves, the A/B frame cost (scratchpad fp/lmprof.js).
4. Model triangles measured: full 33.1k -> 34.3k, low (collision) 14.4k -> 13.5k; file 1672 -> 1723 KB, low
   766 -> 716 KB. Frame cost not measured yet.
5. Nothing published, nothing committed. blender/sites/flowerpot-routes.json in the tree is fp2's (the old one in the
   scratchpad, fp/flowerpot-routes.before.json). Publishing needs Kobina's word (roads bake + the model).

## Hand-over (state at the last update; newest first)

Where everything is:
- Surveys of the five sites (Street View, satellite, web; numbers with confidence tags, image lists, plans in local
  metres): `docs/hero/interchanges/<site>-notes.md` and `<site>-plan.md` for circle, caprice (= Alajo + Caprice),
  flowerpot, underpass (East Legon - Spintex), tema; the brief the surveyors had: `survey-brief.md`. The pictures
  (Google imagery: look only, never in git) are in `docs/screens/interchanges/refs/<site>/` (git-ignored).
- Run roots for the pipeline that write nothing in the shared tree: `tools/roads/mkrun.sh NAME` (then run a stage in
  `$RUNS/NAME/pipeline` with `.venv/bin/python -m accra_pipeline.run roads`, GRADE_OUT into the run root).
- `tools/roads/osmbox.py X0 Y0 X1 Y1 [all]` (from pipeline/): OSM bridges/tunnels/layered ways in a box.
- The game's dev server for checks: launch config `accra-game` (:5199, HMR off: reload after edits). Kobina plays in
  the pane's first tab: do checks in a tab of your own (`tabs_create`, then front it briefly; a background tab draws
  nothing).

Done (all uncommitted, in the working tree):
1. Collision: cuttings' steps, kits' decks, Blender models (below, "Collision fixes"). Ako Adjei, Dimples checked with
   drivecheck.
2. Grading cap 8 -> 32 with an index in the grade texture's fourth channel (src/render/terrain.ts gradeTexture,
   GRADE_GLSL gradeFirst; src/gen/terrainSampler.ts GRADE_MAX, GRADE_CELL). The Odaw's ten patches (30 Oct) now reach
   the game for the first time. Checked: renders, no new shader errors (a "16 texture units" error in the console is
   older and not from this).
3. Ako Adjei's "nasty formation" at the north-west traffic light: a 25 cm step across every lane where the trench's
   edge closes across the road (the floor follows the road, the land fades to the heightmap); coarse terrain triangles
   over the step are the brown wedges, and street cars jump on it. Fix: `cuts.py` END_FADE (the floor comes up onto
   the land over the trench's last 25 m), all four cuttings. Needs a roads run + publish of grade.bin (run "fix1").
4. viaducts.py INTERCHANGES (several hand-laid routes a site with height profiles; site file <site>-routes.json):
   written, not used yet.
5. Alajo: `earthworks.py` site "alajo" (Obibini Street + the railway dug 6.6 m under a level N6), per-site
   dig_flat/dig_grade; model `blender/landmarks/cut_alajo.py` (written, not run yet). Run alajo1: "bridge at 12.7 m
   over 6.0 m ... 0 under it".

6. Ako Adjei's step: checked gone in run fix1 (`tools/roads/gradesteps.py GRADE_BIN x0,y0,x1,y1 ...`: live 26 cm on
   all four lanes at the north-west end, fix1 none).
7. Alajo model built: blender/sites/cut-alajo.json (from run fix1; fix2 rewrites it), cut-alajo.glb 280 kB / low 226
   kB, registered (`cut-alajo`, col "low").
8. Caprice: `blender/landmarks/caprice_culvert.py` + `blender/sites/caprice-culvert.json` (hand-made site: anchor on
   the game's drain line), built (14 kB / 5 kB), registered (`caprice-culvert`), seen in the game over the drain. The
   N6's span there becomes a bare deck (pipeline viaducts.BARE + roads.py hook) so the old parapets and mid pier go.
9. A `lamp` finish for landmarks (finish 48, after the logos' 16-47): its colour given off, 0.6 by day, 4.0 at night
   (src/render/heroMaterial.ts hLamp; src/gen/landmark.ts FIN/ROUGH; tools/hero/parity/reference.ts). For the
   underpass's soffit lamps and Circle's fountain at night.
10. Underpass: earthworks site "underpass" (under = the new box's way and the old crossing's, over = the motorway's two
   ways, dig 5 m at 6.5 %, banks at 1:0.8), `earthworks.KEEP` (the roads stage keeps those tunnel ways), over ways
   kilometres long are no longer fixed along their whole length; earthworks site files now carry `roads` (the designed
   roads' 3D lines). Model `blender/landmarks/cut_underpass.py` written (box, portals, wing walls, banks, lamps, the
   old crossing); needs run fix2's site file.

11. Runs: base (shared tree before my pipeline changes, packed: staging only, no manifest), fix2 (Alajo, cut ends,
   Caprice bare deck, underpass; packed + traffic; view folder `public/data/fix2v`, `?data=fix2v`), fix3 (+ Flowerpot
   routes), fix4 (+ Circle routes). `tools/roads/packrun.sh` (pack into the run's own staging; never into the live
   folder: pack deletes the packs it finds there), `tools/roads/mkview.sh NAME RUN` (a ?data= folder: run files copied,
   live linked; it removes nothing, so give a new name). fix2 vs base: 187 road packs differ (mostly line order from the
   kept tunnel ways, as when the bridges session added two ways).
12. Flowerpot: viaducts INTERCHANGES "flowerpot" (sb, nb, n1 ramp, Shiashie ramp; `above: "ground"` heights; a profile
   point may be another route's name: the ramps meet the decks exactly), `blender/lib/flyover.py` (Route, sweep, deck,
   parapet F/NJ, solid_wall, fill_walls, bent, bent_stations clear of the roads below, lamps),
   `blender/landmarks/flowerpot.py` (structure only so far: 19.9k tris, 1 MB; low 14.3k), `blender/sites/flowerpot.json`
   (hand-made anchor) + flowerpot-routes.json (from fix3), registered. Not yet: painted columns and caps, the
   sculptures, the wall murals (landmarks take no textures: vertex-colour mosaics, original paintings of the surveyed
   themes, are the plan).
13. Circle: INTERCHANGES "circle" (wb, eb top tier; sb, nb middle; loop from wb to sb; `ground_smooth` 240 m so the top
   deck does not dip over the Odaw), `blender/landmarks/circle.py` (structure + the plaza: podium, cascade with lit
   steps, plinth, a plain bronze figure in the statue's pose, the walk, the round fountain lit blue, the horseshoe
   channel with its lime rim light) written, not run (needs fix4's circle-routes.json + a site file
   `blender/sites/circle.json` with the anchor (510, -4472)). Kits ic-circle and ic-flowerpot removed from
   tools/roads/interchanges.py SITES (regenerate src/roads/interchanges.gen.ts with `--roads=` the final roads.pkl).
14. The Nsawam Road median: wall type 9 "Median barrier with mesh" (src/gen/wallStyles.ts MEDIAN, WALL_FINISH.mesh 3;
   src/gen/walls.ts medianLine; src/render/materials.ts mesh finish: wires kept, openings discarded, dithered far;
   src/data/worldEdits.ts WALL_MATS, WALL_MAT_HEIGHT 2.06) and four wall lines in public/edits/world.json block "40,11"
   (median_nsawam_1..4 on the game's own midline between the carriageways: mesh, the 12 m gap by the lamp, mesh, the
   bare nose). Backup of world.json before it: the session scratchpad's world.before-median.json (the diff is only that
   block). Not yet seen in the game.

15. Runs fix4 (all the above) and fix5 (fix4 + `blender/sites/circle-ground.json`, the Circle plaza levelled by
   grounds.py at 7.45 m, 4 m clear of the roads round it). View: `?data=fix4v` (tools/roads/mkview.sh; mkrun.sh now
   makes RUN/docs, the pack's report needs it; mkview copies walkroom.bin too). src/roads/interchanges.gen.ts
   regenerated without ic-circle and ic-flowerpot (9 kits; the old file in the scratchpad, interchanges.before.gen.ts).
16. drivecheck on fix4v (1.5 m grid; counts ok/sink/bump/hole/block):
   Ako Adjei 17223/222/50/2/106 (the sinks and blocks are railings); Alajo 9188/3/72/1/69; underpass 16780/1/0/0/3;
   Caprice 1883/344/25/47/7 -> 2244/12/25/18/7 after the fix below; Flowerpot S 12562/181/49/0/271 -> 12782/181/49/0/51,
   N 23906/132/70/1/59 (the sinks: the drawn barrier tops over the collision's road); Circle 24419/373/262/25/453 ->
   24836/361/263/0/71. The 0.57 m sinks on streets 80-160 m round Circle are the same on live data (older, not ours).
17. Fixes from it:
   - Decks over a drain drawn in the lines layer (src/gen/roads.ts `up`: drawn before the drains' mask) never reached
     collision: collideRoads now takes `base.up` too (src/gen/collide.ts). Every such deck in the city, not only Caprice.
   - Circle plaza: one ground group over 75 m stood on its lowest ground, 1.7 m under the rest (drawn buried): split
     into podium, walk, fountain and three channel groups (`ground-mid*` on the mean ground), and the ground levelled
     (fix5, above).
   - Flowerpot and Circle decks: a run's depth was taken from its middle, so the deep (1.7-2 m) section ran into the
     walled-fill ends 2 m into the ground: deep on the bents' stretches, 0.6 m over the fill.
   - flyover.bent: a cap whose flare was wider than half its width crossed its short faces (spikes): the foot narrows
     at most to 30 % across.
18. Flowerpot murals and sculptures (blender/lib/murals.py, flowerpot.py `paint`, `sculptures`): painted columns from
   the roundabout to Spintex Road (y 1650-1850) in one ground colour each, a wavy band at the foot, a figure each side
   (sprites: fists "water is life", jump, girl with a ball, dancer, cat's cradle, oware board), dots; caps in kente or
   wax-print cells on their own ground colour; the A-frame with two gold ribbed pods on a white plinth in gravel and
   dark-stone rings, four warm uplights (lamp finish); the flower pot (bowl between two blades, three-step plinth)
   between the decks near y 1725. Plinths are in the low (collision) version. flowerpot.glb 1056 -> 1665 kB, 19.9k ->
   30.9k triangles (High/Ultra only; Low/Medium draw flowerpot-low, 766 kB). Not done: the boundary walls' murals
   (W1 by Palace Mall, W2 east frontage: the game's walls, not this model).

19. fix5 checked (?data=fix5v): Circle plaza block 63 -> 0; Caprice as fix4 after the fix; the cap feet (now proper
   rectangles, down-facing, inside the columns) read as drivecheck "holes" (false: nothing drives on them). Sculpture
   rings and the pot's bed drape (drape-*), they were buried up to 0.5 m on the group's lowest ground.
20. Publish attempted 8-9 Nov through the game's own bake and stopped half-way on Kobina's word: see "READ FIRST"
   at the top (what is live, the backup in pipeline/cache/interchanges-backup-2026-11-09, how to restore). Lesson:
   do not put follow-ups in owed.json before a bake (it then skips the roads stage); run the roads bake with nothing
   owed, then the follow-ups.

Perf: the five models, their collision, the over-drain decks, the grading index
Scales with: landmarks in view (a fixed set: one draw each plus instanced lamps); per collision chunk, the triangles of
  the col models over it and the over-drain decks (once per chunk, in the generation worker).
Frame (built-in pane, capped at 60 Hz, M3 Pro, High, 4 rounds x 240 frames, model shown/hidden alternately, same build):
  Flowerpot (7425,1640, murals in view): p50 16.67 -> 16.67, p99 17.51 -> 17.52 ms
  Circle (600,-4560, plaza and decks): p50 16.67 -> 16.67, p99 17.65 -> 17.67 ms
Triangles / download: flowerpot 30.9k (19.9k without the murals), 1672 kB (+616 kB for murals and sculptures);
  flowerpot-low 14.4k, 766 kB; circle 1596 kB / low 1108 kB; caprice-culvert 14 kB; cut-alajo 280 kB; cut-underpass 87 kB.
Grading: a texel fetch of the index and one patch test per vertex instead of testing every patch (8 before, 20 now).
Per preset: Low/Medium draw the low models (no murals, no sculpture details); High/Ultra the full ones. Collision the
  same on all four (the low models).
Not measured: uncapped frame time (no Playwright; the pane is capped), Low/Medium hardware, the grading's shader cost
  on its own, the generation worker's collide job before/after.

Next, in order:
- fix5 done -> mkview fix5v -> drivecheck Circle plaza -> publish: the packs that differ between runs "base" and fix5
  near the five sites, grade.bin, traffic.bin (+ walkroom.bin, signals.json if changed), the manifest's figures, the
  models, landmarks.gen.ts, interchanges.gen.ts; carry index-keyed edits (kerbcheck/wallcarry) if the roads renumber.
- Tema Motorway (not started in code): cuts.py only knows a cutting under a roundabout ring; Tema is a 188 m covered
  box with a whole signal junction on its roof, so the roof's roads must be decks over the trench (as Ako Adjei's
  lids) and the island between them a modelled roof slab (col_ground). Survey and numbers: tema-notes.md, tema-plan.md;
  OSM ways: tunnel 512172784 (EB) / 838382218 (WB); EB in 419690754 -> tunnel -> 637971174; WB 1098236801 -> tunnel ->
  642301120; flyover SB 838382212, 1067473335, 1096880320, 1219362554, 264685293 (N to S); NB 1416452515, 1219362555,
  1219362557, 512172788, 838382209, 1416452514 (S to N); centre spacing 7.3-10.6 m (width 8.0 each); ring
  1219362559-62 (not tagged roundabout).
- Perf report (perf-gate) and the answer to Kobina.

Kobina, 8 Nov 2026: "let's fix 6 interchanges and bridges":

1. Ako Adjei: "the model is perfect but the road at the lowest tier, to nkrumah circle has invisible blockers and
   sinking parts and funny formations that come out of the ground onto the road at the traffic light on the western
   side".
2. Kwame Nkrumah Interchange (Circle): the toolbox kit "looks ok but is actually pretty shit, you fall through while
   driving and you can drive through the piers"; a proper model, the water fountain and the Nkrumah statue monument to
   its south-east ("will be nice if it lights up at night"), and "the concrete median (as a new wall type) and the
   square wire mesh on top of it, that starts where the interchange ends at the northern side and ends at close to the
   next intersection".
3. The bridge over the storm drain (the Odaw) at Alajo / Caprice: "totally broken".
4. The Spintex (Flowerpot) flyover, "the beautiful ornaments and murals too".
5. The East Legon - Spintex underpass, "which you didn't draw but made as disconnected roads (note the lights beneath)".
6. The Tema Motorway interchange, "I think you didn't do this".
"street view will help here a lot. draw all these with blender please." And: "why is it that almost all the bridges you
made without modelling in blender are broken? why are there always disconnected parts? did you visually check them
after creation?"

## Why the bridges were broken (answer to his question)

- **The game's collision never had the structures in it.** `src/gen/collide.ts` builds a chunk's collision from the
  ground, buildings, the road packs' decks, walls, furniture and trees. The toolbox's interchange kits (`ic-*`, built
  in `src/workers/structures.worker.ts`) take the pipeline's own decks out of their zone (`zonedOut`) and draw their
  own, which never reached the collision: a car fell through all eleven (Circle, Obetsebi, Pokuase, Flowerpot, Apenkwa,
  Mallam, Airport Hills, Atomic, Achimota, Ofankor, Hilla Limann). The Blender models (the six cuttings) were drawn
  only: no parapet, pier, lid or lawn on them was solid.
- **The collision's ground had no cutting in it.** It is a 7.8 m heightfield at the terrain mesh's corners; at a
  cutting each corner takes the floor or the land, so every cell across a wall was a ramp: at Ako Adjei up to 2.7 m
  over the road in the outer lanes (the invisible blockers) and as far under the service roads on the walls (the
  sinking). The drawn terrain hides this (the vertex snap and CUT_DROP); nothing in the collision did.
- **Tunnels are dropped.** The roads stage leaves out every `tunnel=yes` way, so a road OSM maps as passing under
  something (the Tema Motorway under its roundabout, the East Legon - Spintex underpass) is a gap: disconnected roads.
- **The procedural decks follow OSM's lines and tags**: separate ways for each ramp, metres off at elevated roads,
  heights solved per way. The audits (`deckaudit.py`, `sinkcheck.mjs`) counted sags, steep decks, hanging ends and
  the street cars' heights; nothing compared what a car drives on with what is drawn, and the checks were shots from
  a few poses. No, they were not checked by driving every lane.
- The check that would have caught all of it, written today: `tools/roads/drivecheck.mjs` (below).

## Tools

- `tools/roads/drivecheck.mjs` (in the page, no Playwright): the game's collision for a box, built by the generation
  workers exactly as the game asks for it, laid against every drawn road, deck, kit, sidewalk and road-carrying model
  on a grid. Each point: ok, sink (collision under the drawn surface), bump (over it), hole (nothing from 1.5 m under
  to 1.8 m over), block (collision 0.3-1.8 m over the road where nothing is drawn). `run({ box, step })`, `show(r)`
  draws the map over the page (grey ok, orange sink, cyan bump, magenta hole, red block).
  ```
  const D = await import('/tools/roads/drivecheck.mjs?v=' + Date.now());
  D.run({ box: [x0, y0, x1, y1], step: 1 }).then((r) => { window.__r = r; D.show(r, 700); });
  ```
  The camera must be low enough for the roads to be drawn (Quality.roadMaxAgl) and over the box. Railings read as
  "block" lines (a model's railing collides as a solid 1 m parapet): expected.

## Collision fixes (src/gen/collide.ts, src/workers/gen.worker.ts, src/gen/roads.ts)

- `cutSteps`: every heightfield triangle across a cutting's edge (grade.bin `sd` changes sign) or whose corner takes
  another patch than its inside (patch borders) is taken out and put back as pieces: the land side on `hi`, the floor
  side on `lo`, each on its plane, and the step as a wall (kind 1). An open drain over one is cut out of those pieces
  (`cutGround` starts from them). In the street detail part, with the drains.
- Kits: the collision's road base is built `withoutZones` (the pipeline's decks under a placed structure kept; in
  place, a kit's decks are built from the same heights).
- Models: the registry's `col` (tools/hero/landmark_registry.py): `<id>-col.glb` when a script makes `col_*` objects
  (blender/lib/accra.py `col()`, `col_ground()`, `col_solid()`), or the model's low version (`"col": "low"`: the six
  cuttings, whose low models have plain 1 m parapets). The road base part of a chunk adds the triangles of every model
  over it (`landmarkSolids`): painted COL_GROUND or unpainted facing up are driven on, the rest solid.
- `accra.reset()` clears the material cache.

Ako Adjei, drivecheck over (3080..3500, -4330..-4050) at 1 m, before -> after: ok 33,794 -> 42,481; sink 2,177 -> 532
(the rest: wall-top railings, the flyover's railings); bump 3,289 -> 134; hole 4,118 -> 1; block 0 -> 230 (the railings).

## Open

- Ako Adjei's "funny formations ... at the traffic light on the western side": not found from the air or the road on
  High; asked Kobina for a picture.
- grade.bin has 18 patches; the runtime takes 8 (`GRADE_MAX`, the terrain shader's rectangles): the Odaw's eleven from
  the Achimota/Odaw session are not in the game.
