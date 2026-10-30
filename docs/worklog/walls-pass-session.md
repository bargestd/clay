# Walls and buildings pass (29 Oct 2026)

Kobina: "across the city you drew walls in the wrong places and shapes. so many foolish shapes. some even entering
roads. there are so many building in roads too. i've corrected so many by hand but it's tiring. let's do a pass of our
entire built out city and fix them."

## What was wrong (measured on the live data, 29 Oct 22:00)

Walls (`tools/walls/wallcheck.py` on the live walls.pkl, buildings as drawn):

- 845,640 generated lines, 28,964 km. 296,507 jogs (a turn over 30 degrees next to a segment under 1 m) in 177,789
  lines: the notches and zigzags he straightened by hand; 12,857 spikes (the wall doubles back); 477,489 skewed corners;
  13.46 corners a 100 m; 512 free-standing stubs; 176.8 km of wall within 1.5 m of another for over 4 m (double walls).
- 1.02 km on a road surface (100 lines), 3.61 km in roadside drains (419 lines), 4.62 km on any barrier: walls.pkl
  dates from 24 Oct and the roads were rebuilt since (kerbs 25 Oct, bridges 29 Oct) without the plots stage.
- 823 lines (17.2 km) were the walls of 451 houses the game does not draw: plots.py laid walls round every building of
  buildings_t.pkl, before clear.pkl drops the ones on carriageways.
- His own corrections (world.json, 50 wall edits in 5 blocks, 6 drawn walls, 2 gates), laid over the old lines
  (`<scratch>/maps/his_*.png`): rectangles square to the street with the front wall on the road's edge, 2 to 4
  corners where the generator had 6 to 18, walls running straight between houses in the dense blocks, mapped (OSM)
  walls along a road joined up where they had been cut into pieces.
- Causes in plots.py: a plot took its main building's axes even where the street runs at 20 to 30 degrees to it and
  the plot runs up to the street; the plot is the rectangle cut by its Voronoi cell, whose line between two facades a
  metre or two apart is a sawtooth of 1.5 m period (the footprints' sample spacing) that the straightening could not
  take out (it wanted 0.35 m clear of both); the facades taken out of the boundary left the rest of those lines as
  short zigzag walls.

Buildings (live packs, `<scratch>/streetblock.py`): 2,181 footprints have a street's centre line running through them
(30.7 km of street inside buildings), 2,048 of them Open Buildings shapes and nearly all over 120 m2. clearance.py
let a minor road of unmapped width "give way" to any building over 120 m2 (cut at its walls) — meant for a service way
drawn through a mall or a factory, but for Open Buildings shapes it kept long strips lying on dual carriageways and
service roads (the model tracing the road or the stalls on it) and a car park spanning four service lanes at a mall,
and cut the roads away under them.

## What changed

- `pipeline/accra_pipeline/clearance.py`: an Open Buildings shape no longer stops a road unless a service road or
  track leads into it and ends there (`leads_in`); one that a street runs through or along is cut back to the road's
  edge like any other footprint, and a big one goes when slivers under 3 m wide are all it leaves (`thin`). Buildings
  he moved or hid in the editor are protected like authored ones. Roads stage: 8,649 -> 8,984 dropped, 37,768 ->
  39,710 cut back, 2,510 -> 300 roads stopping at 2,450 -> 170 buildings.
- `pipeline/accra_pipeline/plots.py`: walls laid round the buildings clear.pkl leaves; a plot whose house is within 30 m
  of its street takes the street's axes (`street_axes`) and runs up to it (FRONT_REACH 14 -> 30 m); every plot squared
  (`squared`: sides within 12 degrees of the axes turned square, steps between parallel sides closed, sides under
  1.2 m gone, sides along a road left following it), set back from barriers, stepped round a neighbour's house, its own
  houses taken in, closed up to a lower neighbour across gaps under 2.5 m; a first straightening rung (0.5 m, 0.1 m
  clear) for the sawtooth; each wall line straightened where it stays clear (`straight`); free-standing stubs under
  3 m dropped; double walls under 1.2 m apart for over 2.5 m: the higher key's gives way and its cut ends are carried
  to the other (`undoubled`); a mapped wall strayed onto a road along it follows the road's edge (`mapped_along`).
- `tools/walls/wallcheck.py`: shape measures (jogs, spikes, skewed corners, stubs, corners a 100 m), `--bbox=`, and the
  buildings as drawn. `tools/walls/wallcarry.py`: his wall and gate edits carried to new wall packs.

## Build and go-live

Run root `<scratch>/run/fix`: the bridges session's after4 package (the live code) with clearance.py and plots.py over
it; roads, plots, pack into `<scratch>/stage/fix/v1`, traffic. The bridges session (Tantra staged, waiting on Kobina)
publishes after this and rebuilds Tantra on top (agreed 29 Oct 22:20).

### The plots stage's memory (29 Oct, 22:16-23:25)

Two full plots runs stalled: the machine (18 GB, other sessions holding about 12 GB of swap) filled its 27 GB of swap.
Each forked worker copied the parent's objects as Python's collector walked them, finished workers kept their memory
until the pool closed, and the diagram of one 2 km tile took over 3 GB, several at once; the last worker of the second
run was killed with the biggest tile and the pool waited forever. plots.run() now drops what the workers do not need
(the roads stage's data once the barriers are made, the building records; osm.pkl is read only for the gates, after
the pool), `gc.freeze()`s the rest before forking, recycles workers every 8 tiles, and works in 1 km tiles (TILE): the
same walls on the test boxes (302 lines, one differing at a tile seam), a quarter of the diagram's memory. PLOTS_WORKERS
sets the pool size.

### clear.pkl keyed by a building's key alone (an old bug, found 29 Oct 23:55)

The third plots run built one Voronoi diagram 30 km across (827,453 footprints, 41 GB, stopped): an OSM house at
(-18373, -7583) had taken the cut shape of an Open Buildings footprint at (10894, 22444). clear.pkl was keyed by
`b["key"]`, and keys are not unique: 129 Open Buildings keys are also OSM way ids, and 208 keys are used more than once
(a multipolygon's parts share their relation's id). Live, 11 clearance decisions fell on two buildings each (3 drops, 8
cuts). It never showed before because plots.py did not apply clear.pkl, and pack.py's ring quantisation silently
dropped a footprint 30 km from its chunk. Now `clearance.uid(b)` = (key, Open Buildings or not, cx, cy to 0.1 m) keys
clear.pkl; roads.py (one line, told the bridges session), pack.py and plots.py (through `apply`) and
tools/roads/audit.py read it so.

### Walls to the road's edge (Kobina, 30 Oct 00:45, marking Cash Link in Tabora on the w-tabora-air shot)

"walls usually come to the edge of the road or at least very close to them by a few meters as in the tabora one you
pointed out. the correct wall look for that area is like what I have marked. fix the ones like it". He drew four
compounds side by side along Cash Link: each from the road's edge back to just behind its house, divided by straight
lines square to the road halfway between the houses, the corner one running to the side road too.

- What the generator did there: the corner house's nearest street is the side road (6 m), so only that side ran up
  to a street; toward Cash Link and toward its neighbours it kept fixed yards of 2.5 to 5 m (a small box round the
  house); the Voronoi line between it and the staggered house behind ran diagonally; and of the row's houses only
  62 % of "compound" types, 68 % of bungalows, 50 % of blocks and 45 % of unfinished ones in planned districts got a
  wall at all.
- plots.py now (plot_of): each side of a plot runs to the first of a street's edge (set back 0.5 m) or halfway to the
  next house beyond it (among houses whose extent across overlaps the plot), within YARD_REACH 25 m; only a side facing
  open land keeps a yard. Front and back over the houses' width, then the sides over the plot's length, then front and
  back again over its width. The Voronoi diagram is gone (and with it the 3 to 41 GB tiles). Plots facing each other
  under SHARE_GAP 6 m share one wall (2.5 m before). Planned districts' houses are walled as nearly as estates':
  compound 0.90, bungalow 0.92, villa 0.95, block 0.75, unfinished 0.60.
- Gates: one per compound on its wall nearest the street (front first); with plots running to the street from 30 m
  back, the 3.5 m rule had left 70,000 compounds without one.

### Live (30 Oct 2026, ~02:05)

Run root `<scratch>/run/fix` (after4 code + clearance.py, plots.py, the roads.py line), published with `<scratch>/publish.sh
fix`: 835 packs (255 p_, 258 r_, 322 w_), the manifest's pack, road and wall figures, traffic.bin (signals.json the
same), roads.pkl, clear.pkl, walls.pkl; world.json carried (editcarry: 37 surface/furniture edits kept; kerbs: block
37,7 #12 -> 11 and #15 -> 14; walls: 4 edits moved, 37 reshaped walls became drawn walls on his lines, 31 new walls
along his lines hidden (within 3 m for half their length), his moved gate at 43,10 placed where he put it, his hidden
gate at 43,6 has none near to hide). Backups `<scratch>/live-backup-fix/` (undo: copy back). The bridges session
rebuilds Tantra on top. Shots `docs/screens/walls-pass/{before,after,live-after}`, sheets `pairs-walls.jpg`,
`pairs-roads.jpg` (not for git).

Walls, generated (wallcheck, live before -> after; the buildings as drawn):

| | before | after |
|---|---|---|
| lines / km | 845,640 / 28,964 | 1,245,188 / 35,899 |
| compounds / gates | 375,627 / 322,913 | 421,653 / 415,196 |
| wall pieces (6 triangles each) | 5,379,491 | 5,804,096 (+7.9 %) |
| corners a 100 m | 13.46 | 10.52 |
| jogs (in lines) | 296,507 (177,789) | 20,873 (16,951) |
| spikes | 12,857 | 5,392 |
| skewed corners | 477,489 | 74,860 |
| within 1.5 m of another for over 4 m | 176.8 km | 26.7 km |
| on a road, sidewalk or shoulder | 1.02 km | 0.46 km (90 % of it within 3 cm of the edge) |
| in a roadside drain / on any barrier | 3.61 / 4.62 km | 0.33 / 0.0 km |
| crossing another wall | 59 lines | 46 lines |
| walls of houses the game does not draw | 823 lines (17.2 km) | 0 |

Mapped (OSM) walls: in drains 0.65 -> 0.02 km, on any barrier 0.87 -> 0.05 km, 1,280 -> 1,217 lines (joined along roads).
Buildings (live packs): a street's centre line runs through 2,181 -> 217 footprints (Open Buildings 2,048 -> 84; 30.7 ->
3.1 km of street inside buildings); 316 fewer footprints, 53.4 ha of footprint taken off roads and 32.6 ha of cut-back
shapes in its place. Left: OSM buildings with a mapped service way into them (kept: mapped evidence), and Open
Buildings shapes a service road leads into and ends in (the Accra Mall car park at (3583, -3394) is one: a car park the
model took for a building; for a look by hand). "Mostly on a carriageway" (348) counts buildings on paved yards and car
parks whose paving is the building's own outline: not a fault.

```
Perf: walls and buildings pass (data; the stage and the clearance, no game code)
Scales with: wall pieces and gates in the chunks within the wall radius (High 450 m, Ultra 600 m); nothing per frame
Frame, before -> after (uncapped interval, median of 2 runs x 2 rounds x 240 frames each, live data on :5212 against
  staged on :5211, same code, interleaved A B A B, M3 Pro, 1920 x 1080, High; Blender at 98 % CPU in another session,
  the reference pose drifted by up to 2.6 ms in A1 and 1.3 ms in A2):
  w-lane-air: 7.12 -> 7.25 ms   w-airport-air: 8.90 -> 9.01   k-42-4 (dense): 8.66 -> 8.73   w-kaneshie-eye: 7.52 -> 7.45
  w-tabora-air: 8.99 -> 7.65   w-dzorwulu-air: 9.81 -> 7.91 (both A means carry the drifting rounds: read as no change)
Wall layer geometry at the poses, MB: 8.44 -> 9.78, 4.80 -> 5.60, 7.72 -> 8.88, 6.01 -> 6.72, 5.70 -> 6.40, 1.11 -> 1.30
  (+12 to 17 %: more compounds walled in planned districts, plots running to the street, a gate for every compound)
Main thread: no code changed   Worker: wall chunks carry about 8 % more pieces; time a job not measured
Download: wall packs 15.65 -> 17.00 MB, fetched near the camera, none before flyable; building packs 25.73 MB (same to
  the 10 kB); road packs 17.60 -> 17.57 MB
Per preset: Low and Medium draw no walls (0); High and Ultra as above
Bench flight: not run (machine loaded by another session's Blender; the change is data)
Not measured: worker time a wall chunk, Ultra, other hardware; frame differences under 0.3 ms are inside this run's noise
```

## 30 Oct 2026: the same numbering on every run

world.json keys wall and gate edits by their place in the block's wall pack, so a rerun on unchanged data has to number
them the same. It did not: `run()` joined the tiles' walls in the order the workers finished (`imap_unordered`), and a
block where two 1 km tiles' walls meet came out in another order each time. The Tantra publish showed it in 7 of its 11
wall packs (only the order changed: w_19_12, w_23_9, w_23_10, w_26_9, w_27_9, w_3_8, w_4_8), and the Odaw one in
w_23_9 and w_23_10 again. Now each tile's result is kept by its tile and they are joined in tile order (`tile_job`).

Checked on x -4000..-1000, y 2000..5000 (9 tiles, `PLOTS_BBOX`, live stage of the Odaw build b4, `<scratch>/order.sh`
and `ordercmp.py`):

| runs | walls (17,907) | gates (6,130) |
|---|---|---|
| new code, 6 workers vs 2 workers | identical | identical |
| old code, 6 workers, twice | the same set, 6,845 in another place | the same set, 2,294 in another place |
| new vs old | the same set | the same set |

So the walls themselves are unchanged; only their order is. The first plots run with this code numbers most blocks
differently from what is live (tile order instead of finishing order), once: that publish carries the edits with
wallcarry across every wall pack that differs, as every publish does. After it, a rerun changes the numbers only where
the walls change.

Perf: none in the game (the packs hold the same walls in another order; the stage keeps its tiles' results until all
are in, which it held anyway in `out`).
