# Work log: rail ballast, the Achimota Overhead, the Odaw storm drain

**Keep this file current.** Written so a new session can continue without this one's history.

Session started 30 Oct 2026 from the stadium/trains session, on Kobina's three pictures (a close view of a railway; the
"where you are" panel at 5.61087 N 0.22622 W, Old Tesano / Abofu, 84 m up; the Achimota Overhead from there) and his
words: "the train tracks have brown sand ballast instead of gravel. the overhead at the location shared is flat, not
arched as you did but and the road underneath is lower. the storm drain (which you made a water body) is also on lower
ground, wayyy deeper. use the storm drain entity. it stretched all the way to Nkrumah circle".

## 1. Ballast

- Cause: every railway's ballast (`src/gen/roads.ts`, the ground loop, `ballastOn` on the banks, the track deck's
  surface) was the road texture array's `gravel` layer, which is Poly Haven's `gravel_road` scan: a brown dirt road.
  It also stood 2.2 m wide under 2.5 m sleepers, the sleepers sitting on top of it with brown between them.
- Now road layer 15 `ballast` (`src/gen/roadKinds.ts`), which samples the road array's eleventh texture layer,
  Poly Haven's `gravel_stones` (Amal Kumar, CC0, a 2 m scan; Kobina, 30 Oct: "use https://polyhaven.com/a/gravel_stones
  for the ballast"), built by `pipeline/accra_pipeline/textures.py` (layer `ballast`) into public/textures/roads_*.ktx2
  with its height in the normals' blue, so the relief steps (Quality.dirtRelief, High and Ultra) take its stones as they
  take the earth and gravel's (`RELIEF_M` 3 cm). Two procedural tries came first (Voronoi stones on the concrete scan's
  grain, 4.5 cm then 3 cm a stone): Kobina judged the first "not like gravel but large rocks" and named the scan.
  Arrays: albedo UASTC 8.10 -> 9.01 MB, ETC1S 2.00 -> 2.21 MB, normals 2.76 -> 3.11 MB, AO/roughness 0.43 -> 0.48 MB
  (fetched after the city is flyable, not on the way to it); the old files in the scratchpad's live-backup-textures.
- The bank (`ballastOn`, one builder for the ground, the rail banks and the Liberation Road span): the cribs filled to
  3 cm under the sleeper tops (0.33 m), a 0.35 m shoulder past the sleeper ends, 1:1.5 to a foot 4.2 m wide; on the
  ground each foot on the terrain where it stands (2 terrain reads a station), 3 cm into it. Same vertex count as
  before. The sleepers' sides start at 0.30 m (the rest is in the ballast).

## 2. The Achimota Overhead

- Street View (Aug and Sept 2024, scratchpad only): from Nsawam Road (N6) both ways, from the N1 both ways, under the
  deck; the satellite. The N1 runs level across on two beam decks side by side, columns under crossheads in the N6's
  median, abutment walls painted with murals, banks above them; the N6 comes down to it from both sides and is lowest
  under the deck. Loops in the NW and SE quarters, slip roads in the others.
- Cause of the arch: the 30 m heightmap has the N1's fill smeared 5 m onto the N6 (15.1 m 290 m south, 20.4 m at the
  crossing, 15.5 m 110 m north). The N6 was draped up over that bump, and the solver lifted the N1 bridge (OSM ways
  112738221, 173184990) 5.6 m over it on 150 m ramps each side: a deck at 26.5 m.
- Now an earthworks site (`pipeline/accra_pipeline/earthworks.py` "achimota", the pattern Tetteh Quarshie uses): the
  bump taken out over 140 m either side (`bump`), the N6 dug 1.7 m under its own level at the crossing (`dig`; level
  20 m either side, back up at 4 %), the N1 crossing 6.6 m over it on fill where the land is lower. Result: N6 at
  15.7 m under the deck, the N1 deck 21.5 to 22.8 m across (about 1 %), its links designed between the two levels,
  banks along 488 m, 10,338 road points checked against the drawn terrain: none under it. `drop`: the seven footway
  ways OSM maps as bridges beside the deck (they stood 4 m over it); `roads.py` leaves `earthworks.DROP` out.
- Model: `blender/landmarks/cut_achimota.py` (from cut_tq.py: the banks, pitched where steep, grass elsewhere; the
  abutment and wing walls in a pale ground colour (the murals left out); the deck, beams, columns painted, pale
  crossheads; upstands and guardrails; no stairs), site file `blender/sites/cut-achimota.json`, registry
  `cut-achimota` (extent 380, low version). 229 kB, low 170 kB.

## 3. The Odaw storm drain

- How it was water: the waterway lines painted 14 m wide into the ground classes (ground.py), its riverbank areas
  (w11793906, w11793912, w11789642) and the drain area north of the N1 (w1558153147) laid flat at their level and
  carved down on the 31 m heightmap (terrain.py hydro, inland_depth: the trough reaches 30 m either side, 3 to 4 m
  deep from Alajo to Circle), City water rows (waterbodies.py), gpuocean on High and Ultra, a flat plane on Low and
  Medium.
- Street View along it (Aug to Oct 2024, scratchpad only): from the Achimota Forest Road bridge, the N1, Abeka
  Junction, Alajo, Kawukudi, Avenor, Circle; the satellite at the N1. Sloped concrete panels to a flat floor from
  Achimota to Alajo, upright walls with a coping from Alajo to Circle; about 4 m deep; 17 to 28 m across; shallow water
  and rubbish.
- `pipeline/accra_pipeline/stormdrains.py` (new): a site (`odaw`) by hand: the OSM ways chained north to south
  (129824089, the N1 culvert 20913174, 12150639, 746980657), from the Achimota Forest Road bridge to where the river
  goes under Circle (OSM layer -2), its areas, its looks by metres along it.
  - `layout`: stations every 5 m; the areas' chords across give its width and middle (smoothed, chords under 12 m
    ignored, the look's width 150 m away from any area, 16 to 28 m); culverts where a ground road crosses its middle
    (the N1 and its slip roads: 863 to 954 m) and where OSM puts it in a tunnel; its edges kept 0.5 m off the roads
    beside it (the middle moved off a road on one side, the drain narrowed where roads close it in on both).
  - `drain_rows` -> world.json `drains`: 31 rows `drain_odaw_00..30`, each about 200 m, joined open end to open end,
    each tapering from the width at its start to the width at its end (`w1`, `base1`), a 15 m transition piece at the
    Alajo Street bridge from sloped panels (floor = width - 2 x depth) to near-upright walls (a 1:20 batter: floor =
    width - 0.4); culvert mouths at the N1 and at both ends. `python -m accra_pipeline.stormdrains rows [world.json]`
    replaces only the `drain_odaw_*` rows.
  - `patches` (grade.bin, via roads.py): the heightmap beside it bridged straight across the carve, 34 m either side,
    blended over 16 m, only raised, where it rises 0.25 m or more: 21 patches, up to 6.6 m (Kawukudi). The roads stage
    solves the bridges' heights on that ground (`Lifted`), so the bridges over the drain meet the land put back.
  - `dry` (ground.py, and `stormdrains dry SRC DST` on a ground.npz): the cells under the drain the concrete class (the
    channel where it is not drawn), the water cells within 18 m beside it the land class found most in a band beyond.
  - `lying`: its footprint for the other stages: waterbodies.py (its areas no bodies, the lines through it cut out),
    vegetation.py (no trees on it), the clearance (buildings with their middle on it go, as on a rail bank).
- The drain entity (`src/gen/drains.ts`, `src/data/worldEdits.ts`, the editor's `src/editor/modules/drains.tsx`):
  `w1`, `base1` (a section tapering along the line), `ends` (`wall`, `open`: no wall where the next piece goes on,
  `culvert`: a dark opening in the end wall, floor to three quarters of the depth). The editor keeps them through an
  edit (its Properties do not show them).
- Road decks over an open drain: the drains' stencil mask cut them (it writes before the road surfaces draw). A deck
  within reach of an open drain (`src/gen/lines.ts overDrain`, the drains of the chunks round it) goes into a mesh of
  its own, `roads_up_<ci>_<cj>`, drawn with the opaque detail before the mask (`src/stream/layers.ts`): one draw more
  in a chunk where a drain runs under a deck, nowhere else.
- Range: `Quality.stormDrains` (Low 700, Medium 1100, High 1800, Ultra 2600 m; drains stay 250 / 400 / 700 / 1000): a
  chunk holding a storm drain has its site in the lines layer grown by the difference (`src/render/lines.ts`), so it is
  built and shown that far; past it the concrete class stands in.

## Runs

Run roots in this session's scratchpad (`mkrun.sh`, `build.sh NAME`: roads, drain rows, ground dry, plots, pack with
water.json, traffic; `fromplots.sh NAME`; `veg2.sh NAME`; `mkview.sh NAME`; `publish.sh NAME [plan|models]`, from the
bridges session's, with ground.bin/ground.npz/water.json and the drain rows added). View server `accra-odaw-view`
:5215 (drop it from `.claude/launch.json` before any commit; the app's preview slots were full, so it ran from a shell
for the headless checks).

- ov1: the overhead alone. b1, b2: stopped (b2: the patches lifted the natural valley north of the N1 too and moved the
  Apenkwa flyover +1.25 m: the patches now follow the carved areas only). b3: the earthworks closure bug showed up
  (Tetteh Quarshie's decks flat at 37.6 m: `over_level` read the last site's roads); 32 compound walls (452 m) stood
  across the drain (plots.py now keeps walls off it). b4: final.
- b4 against live (roads.pkl chunk by chunk, order-free): content changes round the overhead and along the Odaw
  (packs 8_4, 9_3, 9_4, 9_5, 10_2, 10_3); elsewhere centimetre-level shifts in nine chunks (medians, two kerb/landing/drain
  lines: an effect of the seven ways dropped) and line order in most chunks (the same effect the bridges session saw
  adding two ways at Tantra). deckaudit: TQ and Tantra decks identical; Achimota 17 decks out, 7 bare earthworks decks
  in; Odaw 14 moved (the bridges at Alajo, Kawukudi, Avenor up 0.5 to 1 m onto the land put back), 10 out, 6 in.
  grade.bin: the 7 live patches byte-identical, 11 added (54.8 -> 63.7 kB). Walls over the drain 0 (was 32). Buildings
  on the drain cleared: 16. Trees: v_9_4, v_9_5. Kits: ic-circle's footbridge decks over the Odaw (`e` only).
- Checks shot headless (`tools/m5shots.mjs` on :5215, poses in the scratchpad's poses.json): Kobina's viewpoint, the
  overhead from both roads and under the deck, the Odaw from Abeka, Alajo, Avenor, Circle, the N1 culvert mouths, the
  bridges from the air (decks whole over the drain), the rail close and from the air.

## Live (30 Oct 2026, 06:37), on the ack of the bridges and walls sessions

`publish.sh b4 models`: 219 packs (209 road, 3 building, 7 wall), the manifest's pack and ground figures, traffic.bin,
signals.json, ways-edit.json, 4 tree files (v_9_4, v_9_5, stats, index), roads.pkl, clear.pkl, walls.pkl,
ground.bin and cache/stage/ground.npz, water.json, grade.bin, src/roads/interchanges.gen.ts, cut-achimota(-low).glb
and its entry spliced into the live src/hero/landmarks.gen.ts (cut-tantra kept after it), then the carries (37
surface/furniture edits, every kerb edit, 35 wall edits and 1 gate: all kept their index) and the 31 `drain_odaw_*` rows
written into the live world.json. Backups: the scratchpad's `live-backup-b4/` (undo: copy them back), the old road
texture arrays in `live-backup-textures/`. Every staged file checked equal to live after.

- sinkcheck on live (a scratchpad copy with poses at the overhead and the bridges over the Odaw) found cars on the Odaw
  bridges 0.5 to 1.4 m off the deck: traffic.py rebuilt deck lanes as the plain ground + the solver's height, which is
  now over the land put back. traffic.py takes the same `stormdrains.Lifted` ground; traffic.bin rebuilt and put live
  (the first one in `live-backup-b4/traffic-first/`). After: every car on the road at the overhead (45 cars, -0.11 /
  +0.16 m), Kawukudi, Avenor, Alajo, Tetteh Quarshie (42, -0.07 / +0.14) and Tantra (53, -0.04 / +0.17).
- Before/after sheet, Street View beside the game: `docs/screens/odaw-overhead/before-after.jpg` (not in git).

## Not like the real ones yet

- The overhead: one deck over both carriageways (the real one is two side by side with light between); the murals,
  billboards and the direction signs; the abutment walls are pale. The N6 under it keeps its grass median and lamps
  from before (the real one has a concrete kerbed median there).
- The Odaw: its water is the drain shader's (clear and reflective; the real water is brown); the transition at Alajo is
  15 m under the bridge; joints between pieces turn up to 0.57 degrees (a gap of up to 10 cm at the rim); the stretches
  without a mapped area take 22 m; the market structures over and beside it at Circle are not built; the tributary
  stream west of Kawukudi is still water.
- The other stages used the drain's footprint before its joints were moved to straight places (at most 0.2 m off at
  its edges).

## Perf

```
Perf: gravel ballast (texture layer), the Achimota Overhead earthworks, the Odaw storm drain
Scales with: ballast: rail pixels (unchanged geometry: 4 vertices a station, 2 terrain reads a station in the worker);
  overhead: one landmark within 400 m (10 draws, 6.2k triangles; low 8 / 3.9k on Low and Medium), one grade patch;
  Odaw: the drain's chunks within Quality.stormDrains (Low 700, Medium 1100, High 1800, Ultra 2600 m; drains 250 / 400 /
  700 / 1000), two draws and ~1,200 triangles a chunk, decks over it one draw more a chunk (roads_up_), 10 grade patches
Frame, before -> after (uncapped interval, median of 3 interleaved rounds x 240 frames, one page load per round, M3 Pro,
  Chromium headless, 1920x1080, High, life=0; before = live data :5177, after = staged b4 :5215, same code; load 3.5-6):
  Kobina's viewpoint (84 m, the overhead and the drain): 8.11 -> 8.20 ms (+0.09)
  under the deck: 7.03 -> 6.72 (-0.31); second run 7.41 -> 7.16
  Avenor bridge over the drain: 7.66 -> 7.37 (-0.29); second run 8.03 -> 7.66   (the inland water pass has no Odaw now)
  the Odaw from 140 m: 8.72 -> 8.54; second run 8.94 -> 9.06 (noise)
  rail close (the ballast fills the lower screen): 6.88 -> 6.47; second run 7.08 -> 6.76  (the water 100 m away gone)
  bench pose: 8.23 -> 8.10; second run 8.61 -> 8.53 (identical draws)
The drains alone, through their Quality fields on the staged data (stormDrains:0 / default / drains:0), first round
  (the later High rounds had load 6 to 18): High 84 m 8.09 / 8.16 / 8.05, Avenor 7.42 / 7.42 / 7.16, Odaw 140 m 8.59 /
  8.54; Low (3 rounds, load 4.5): 84 m 5.15 / 5.16 / 5.15, Avenor 2.89 / 2.91 / 2.83, Odaw 140 m 4.10 / 4.09 / 4.08,
  rail 2.90 / 2.91 / 2.89. Draws on Low 88 / 90 / 85 at 84 m.
Draws / triangles: totals swing by tens of draws with building streaming between page loads; per layer (streamer
  stats, High, 84 m): lines 0 -> 10 chunks, 11.7k triangles, 0.33 MB (5 chunks, 7.2k at drains' own range); roads
  774,765 -> 772,875 triangles (the arch's girders and ramps gone); the model 10 draws, 6.2k triangles. GPU memory
  +1 to +4 MB (one road texture layer, the model).
Main thread: none added per frame (the lines layer's visibility test per shown chunk, as before).
Worker: a lines chunk 1.8 to 2.1 ms; road chunks unchanged within noise (14 to 16 ms).
Download: grade.bin 54.8 -> 63.7 kB (before flyable); road textures after flyable: ETC1S albedo 2.00 -> 2.21 MB,
  normals 2.76 -> 3.11 MB, AO/roughness 0.43 -> 0.48 MB (Low to High +0.61 MB), UASTC albedo 8.10 -> 9.01 MB (Ultra
  +1.31 MB); road packs -248 B, wall packs -7 B, ground.bin -61 B; water.json 309.6 -> 307.8 kB (not needed to fly);
  cut-achimota 229 kB / low 170 kB within 400 m.
Per preset: ballast scan on all four (its relief steps on High and Ultra, Quality.dirtRelief); earthworks model on High
  and Ultra, low on Low and Medium; grading and dried ground on all four; drains as above.
Bench flight: not run (the changes are local; the bench pose measured the same; the machine was shared, load 3.5 to 18)
Not measured: Medium and Ultra; other hardware; the ballast's own cost against the old gravel layer (same path: one
  layer of the same array, its relief as the gravel's was; the procedural tries were dropped)
```

## Committed (30 Oct 2026), and a fault found while committing

Committed on Kobina's "Commit it": this session's lines only, on top of the other sessions' uncommitted work. Where a
line of mine sits on another session's uncommitted code, the commit has it on HEAD's code instead:
- roads.py: the storm drains' ground (`ground_s`) wraps HEAD's bilinear `ground_h`, not the bridges session's
  drape.Ground.
- traffic.py: HEAD's ground function is renamed `ground_0` and wrapped.
- `stormdrains.Lifted` takes any `g(x, y)`, so that version runs (checked: imports, and the lift over a plain function).
- Left out because they are other sessions' work: the deckOf hunk in roads.ts (bridges); trains in quality.ts,
  main.ts and gen.worker.ts (stadium/trains); the stadium's rows in ATTRIBUTION.md and the registry; cut-tantra in the
  registry and landmarks.gen.ts (bridges); the first hunk in vegetation.py (bridges); plots.py's tile order (walls,
  d47eb46).
- world.json: only the 31 drain_odaw rows. The carried wall, kerb and road edits from the 06:37 publish stay
  uncommitted with the rest of that file.
- Not committed: the sheet and the check shots in docs/screens/odaw-overhead.

The fault, found while committing: the Odaw's grade patches were 300 m stretches whose rectangles overlap. The runtime
(terrainSampler.ts gradeAt) and `Lifted` take the first patch that holds a point, and that patch had no lift past its
own stretch. So between Alajo and Circle the land beside the drain, and the drain's rim, which samples it, is up to
6.2 m low in strips at the joints: about 280 m of the line loses more than 0.25 m. Eight decks within 80 m of the
drain sit on that ground: three by 2.6 to 4.5 m (447784723-5), one by 2.9 m (512647404), the others under 0.4 m.
- The fix: one field over the line, each vertex against its nearest station, cut into 24-cell tiles that share their
  edges, so overlapping patches agree. It gives 25 patches and 14,490 cells, against 10 and 11,897; the new values are
  within 7 to 14 cm of the old patches' best on the rim.
- It is set aside in the scratchpad (commit/stormdrains-tiles.py), not in the tree: it needs a roads + traffic rebuild
  and a publish, because those decks move. The next plots run also renumbers most wall blocks once (walls, d47eb46):
  carry and publish every differing w_ pack.
