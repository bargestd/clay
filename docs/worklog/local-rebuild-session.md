# Work log: local rebuild of the world pipeline, and faster development

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "local rebuild" (Claude Desktop, shared checkout), started 16 Nov 2026. Task from Kobina: add a LOCAL rebuild
beside the FULL one (change one place, rebuild what it touches, splice it into the live data in a minute or two), keep
the full build exactly as it is as the reference, and find other ways to make day-to-day development faster.
Order: 1 measure and map, 2 design, **report to Kobina and wait for his yes before step 3 (build)**, 4 prove
equivalence byte for byte, 5 measure.

State 16 Nov ~06:20: steps 1 and 2 done; Kobina said "implement this plan" (~05:15). **Step 3 built** (section
"Step 3: what was built" below), the cold and warm no-change runs byte-identical to a full build; **step 4 running**
(six cases, scratchpad `bin/cases.sh`, results in scratchpad `equiv/`). Nothing committed, nothing published.

## Step 1: what a full rebuild costs (measured 16 Nov 2026)

How: two full rebuilds in isolated run roots (`tools/roads/mkrun.sh`, scratchpad `runs/base1`, `runs/base2`), each
stage niced (`nice -n 10`) and timed with `/usr/bin/time -l`, packed with `tools/roads/packrun.sh` into the run's own
`stage/v1`. Machine: M3 Pro, 11 cores, 18 GB; no game page drawing, load average 2 to 6 from other sessions and
Spotlight. Script: scratchpad `bin/full.sh` (roads, kits, plots, traffic, walkroom, pack; the order the editor's bake
runs them, tools/vite.world.ts).

| Stage | Run 1 | Run 2 | CPU (run 1) | Peak memory |
|---|---|---|---|---|
| roads | 236 s | 235 s | 648 s (9 processes for the per-chunk part) | 4.8 GB |
| kits (tools/roads/interchanges.py) | 5 s | 5 s | | 1.8 GB |
| plots | 954 s | 918 s | 5,957 s (9 processes) | 4.6 to 5.2 GB |
| traffic (includes walkroom, called at its end) | 195 s | 191 s | 191 s (one process) | 6.2 GB |
| walkroom alone (run again by my script; the bake does not) | 28 s | 29 s | | 3.2 GB |
| pack (whole, `pack.run`) | 118 s | 115 s | | |
| **all** | **1,536 s (25.6 min)** | **1,493 s** | | |

The brief's "~10 min" is the roads stage plus the road packs; with plots and the lane graph a full rebuild is 25 min,
and **plots is 62 % of it**. The editor's bake (roads, road packs, kits, plots, wall packs, traffic) is about 23 min of
the same; its road edit shows after roads + road packs (302 to 419 s measured 30 Oct).

### Where the time goes inside each stage

**roads (236 s wall)**, from its own log lines (cumulative) and a cProfile run of the main process (299 s under the
profiler; scratchpad `roads.prof`):

| Part | s | Scope |
|---|---|---|
| load, edits, way pieces, lanes | 10 | city |
| surface classifier + narrowing minor roads to buildings (`clearance.fit_ways` 10 s) | 40 | classifier city-wide; narrowing per way |
| medians, cuttings, interchanges, earthworks placed, welds, cross-sections | 6 | pairs, sites |
| elevations (`solve_elevations` 28 s; ground height sampled point by point: `stormdrains.many` 23 s, `drape.many` 20 s, `roads.at` 16 s, overlapping) | 30 | connected graph |
| own junctions 15 s, buildings on carriageways (`clearance.clear`) 25 s | 46 | per node, per building |
| per-chunk overlays `_tiles` on 9 processes (main process waits; 10 s of it unpickling the workers' geometry) | 62 | **per 500 m chunk** |
| markings | 12 | per way, cut per chunk |
| furniture (`free` 16 s) | 20 | per way |
| assemble, write roads.pkl, ways*.json, signals.json, grade.bin, site files | 7 | chunk / city |

**traffic (195 s)**: `capture()` (traffic.py:270) **re-runs the roads stage up to its cuttings** to get the ways as
built: 88 s. Then walking sides 9 s, walls and gates read into shapes 32 s, parking 7 s, wander 5 s, activity 8 s,
activity map 26 s (trip model over the whole graph), write and thinning ~25 s, and `walkroom.run()` 31 s.

**plots (954 s)**: setup 27 s (compounds, 1,159 tiles of 1 km, street polygons, barriers), tiles on 9 processes
665 s, joins and city-wide post-passes (`undoubled`, stubs, mapped walls, medians) ~260 s.

**pack (118 s)**: every pack kind plus overview, terrain, ground, water. The bake's `tools/editor/bakepacks.py` writes
only the road or wall packs (15 s, 30 Oct).

### Determinism (needed for "byte-identical")

Run 1 and run 2 are byte-identical in every output: all 994 packs and the manifest, grade.bin, signals.json,
traffic.bin, walkroom.bin, ways.json, ways-edit.json, ways-baked.json, clear.pkl, walls.pkl, interchanges.gen.ts and
every blender/sites file. The one difference: roads.pkl's `stats` holds wall-clock seconds (`overlap_marks_s` 2.9 vs
2.8; also `gore_fills_s`, `lane_arrows_s`). So a full rebuild is a usable reference; equivalence tests compare
roads.pkl without `stats`.

**Found on the way, not mine to change:** the live data is not what the tree builds today. A fresh full build differs
from public/data/v1 in 239 of 337 building packs (`p_`), 3 of 334 road packs, 17 of 323 wall packs, traffic.bin and
walkroom.bin (grade.bin, signals.json, ways.json are the same). Some sessions' code changes are in the tree but not
built into the live data (or the live building packs came from another path). A prod build today would change those.

### What each output depends on, and what stops it being local

(From reading roads.py, traffic.py, plots.py, walkroom.py, pack.py, bakepacks.py and the carry tools; line numbers
as of 16 Nov.)

| Output | Keyed by | Local? | What stops it, and how far an influence reaches |
|---|---|---|---|
| roads.pkl chunks (surfaces, sidewalks, kerbs, drains, shoulders, rails, crossings, medians, landings, drops) | 500 m chunk | **yes, per chunk**, given the city-level way state | `_tiles(cell)` (roads.py:1992) reads only the shared trees within chunk + 8 m. Its inputs are city-level buffers of whole ways after every earlier pass |
| roads.pkl markings, guards | chunk, cut at its border | per way | phased along the whole way (a way can be km long); junction cuts 80 m |
| roads.pkl furniture, bridges, spans | chunk of the midpoint | per way | phase `rnd(way id)` along the whole way; order inside a chunk follows the global way order |
| everything before `_tiles` (classifier, narrowing, medians, welds, junctions, elevations, clearance) | city | **no** | surface classifier trained on the whole city with seeded folds (one changed tagged way reshuffles them); `SYN_NODE + len(syn)`, `cuts._next_id`, `virt()` running ids; elevations over the connected near-bridge graph (450 m densify, ramps 150 m+); cuttings up to ~1 km; signal clusters and coordinated corridors (transitive) |
| clear.pkl | building uid (stable) | per building | buildings vs road polygons near them |
| signals.json | site id (min OSM node id, stable) | per corridor | transitive 45/60 m clusters and 220 m wave groups; cheap to redo whole |
| ways.json, ways-edit.json, ways-baked.json | global way order, `names` index first-seen | no | rewritten whole (seconds) |
| grade.bin | ordered patch list, first patch wins | per site | one file, order matters; rewritten whole |
| blender/sites/*.json | site id | per site | roads within 45 m to ~1 km of a site |
| walls.pkl | global list | **yes, per 1 km tile + 160 m** | `do_tile` is a pure function of the shared state; own compounds use neighbours within 160 m; post-passes reach 0.4 to 1.5 m; joined in tile order (deterministic since d47eb46) |
| wall packs, wall/gate edit indices | 500 m chunk, index among walls touching it | local | a block renumbers only when walls touching it change |
| traffic.bin | node and edge ids in creation order | **no** | ids shift for every later way after one change; parking hashes by edge index; birds one RNG stream city-wide; wander indices global after a chunk sort; activity map: city medians and a trip model sampled over node indices, so every byte can change; gzip-budget thinning |
| walkroom.bin | edge order of traffic.bin, checksum over all edges | per edge (8 m + half width) | only after traffic's ids are fixed |
| packs p_/r_/w_ | 2 km pack, 4 x 4 chunks | **yes** | a pack depends only on its chunks' records (no string table or global index); r_ lists every chunk with buildings (bkeys); walls clipped at chunk edges |
| manifest.json | | patched | per pack: bytes, counts; city totals; `generated` date. No hashes |

Index-keyed edits in world.json (live count: kerbs 25 blocks, drains 24, surfaces 23, walls 19, furniture 13, gates
11) are carried geometrically by bakepacks' `carry_edits` for the packs that changed; a local rebuild reuses that
as is.

Swap and reload today: bakepacks replaces each pack by tmp + rename, the manifest last, then carryapply writes
world.json; pages hear by polling `/__bake` and reload only the swapped chunks. traffic.bin, walkroom.bin,
signals.json and grade.bin are written in place and read once at page start (a page reload picks them up). The
manifest is never re-read, so a pack that gains its first r_ or w_ file needs a reload.

## Step 1b: other ways to speed up development (measured where it says so)

| Idea | Measured | Saving |
|---|---|---|
| **traffic reads roads' ways as built instead of re-running roads** (`capture()`) | 88 s of 195 s | ~85 s every lane-graph build (bake and full) |
| **plots by tile with a cache** (step 2) | tiles 665 s on 9 processes, 1,159 tiles | a road edit touches about 9 tiles: estimate 954 s -> ~60 s |
| **roads per-chunk overlays with a cache** (step 2) | 62 s | estimate -> ~5 s |
| roads hot spots (profile): ground height sampled one point at a time in elevations (`stormdrains.many` 23 s, `drape.many` 20 s, `roads.at` 16 s); `cuts.catmull` 16 s; furniture `free` 16 s; 10 s unpickling `_tiles` results | profiled | maybe 30 to 50 s of the roads stage; must stay byte-identical (checked against the deterministic baseline) |
| Run roots copied with `cp -c` (APFS clone) instead of `cp` | 193 MB file: cp 0.16 s and +193 MB of disk, cp -c 0.01 s and +0 MB | time nil; **disk**: 0.34 GB per run root (mkrun copies roads.pkl, clear.pkl, walls.pkl), the data volume is 96 % full (20 GB free) |
| wasm: accra-sim after an edit, release (LTO, 1 codegen unit) -j 6 niced | compile 4.2 to 4.3 s, wasm-opt -O3 5.3 s on the fresh module | |
| wasm: accra-sim, dev profile (no LTO, 16 units, incremental) | 0.3 to 2.5 s, wasm-opt skipped or -O1 0.2 s | ~7 to 9 s an edit |
| wasm: accra-phys (Rapier) release | cold 31 s, after an edit 3.7 s, wasm-opt -O3 10.8 s | |
| wasm: accra-phys dev profile / thin LTO | 0.6 s / 1.4 s after an edit (cold 17 s / 19 s) | ~13 s an edit |
| `npm run wasm` with no crate named | builds all 8 crates and runs wasm-opt on each (4.7 s phys, 1.7 s sim on already-optimised input); not niced, no -j | name the crate; nice and -j 6 in the script |
| sccache | not installed (would need a download); deps are already cached per crate in target/ | little expected; not measured |
| Game start-up in dev | **not measured**: the Browser pane was hidden, so the page's timers were throttled (first load after a server start 54.7 s to flyable; a warm reload sat at "starting the builders" past 47 s). 11 worker scripts loaded on High | needs a visible pane or tools/look/run.html-style worker-driven frames |
| Look-check shooting (tools/look/ring.ts) | not measured. By its code each view costs 600 ms + stream idle + 2,200 ms settle, so a 208-view ring is at least 10 min plus streaming | order views by place so streaming is shared; settle on the frame changing rather than a fixed 2.2 s |


## Step 2: design (proposed, not built; needs Kobina's yes)

### The idea: cache the pure per-piece work by what it reads, instead of guessing a region

The parts that are local (roads' per-chunk overlays, plots' tiles, later walkroom's edges) are already written as a
function of one piece (a 500 m chunk, a 1 km tile) over shared state. Each piece gets a **key: a hash of exactly the
inputs it reads, in the order it reads them, plus the stage's code version**. If a piece's key is in the cache, its
stored result is used; if not, it is computed as today and stored. A road edit changes the inputs of a few pieces, so
only those are computed again. The "region" is found, not chosen: it is the set of pieces whose inputs changed.

Why this and not "bbox + margin": the margins in step 1 run from 8 m to a whole corridor and differ by pass; a margin
too small gives a chunk that silently differs from a full build. A key that misses an input fails the same way, but
the equivalence test (step 4) catches it and it is fixed once in one place, not per edit.

`--local <site|bbox>` then means: build with the cache, and **check** that nothing outside the site or bbox (+ the
margin of step 1) changed; anything that did is listed (a guard, so Kobina knows when an edit reached further than
expected, e.g. a classifier flip city-wide).

Measured for the roads chunks (scratchpad `bin/keyprobe.py`, one roads run): keying all 7,888 chunks costs 48.8 s of
CPU against 457 s for computing them (10.7 %), about 5 s on the 9 processes; p50 5.9 ms a chunk. 4,821 distinct keys
(the empty chunks share one). Hashing each source geometry once instead of per chunk should take keying under a
second; not measured yet.

### One entry point, two modes

`tools/rebuild/rebuild.py` (new, this session's):
- `--full`: today's stage commands, in today's order, with no cache code in the path (the hooks are not called), so its
  output is byte-identical by construction; checked anyway by comparing with this file's baseline runs. Prod stays
  `npm run data` / the stages as now.
- `--local [<site>|<x0,y0,x1,y1>]`: the same stages with `ACCRA_MEMO=<dir>`; writes into a run root and a staging
  folder, never into public/data/v1; then splices (below). `--verify N` recomputes N % of the cache hits and fails on
  any difference.

### Per stage

| Stage | Today | Local | Change in the owner's file |
|---|---|---|---|
| roads | 236 s | city-level passes stay as they are (~165 s: classifier, numbering, elevations, clearance, markings, furniture); `_tiles` cached per chunk: 62 s -> ~5 to 10 s. **~180 s** | roads.py: one line, `pool.map(_tiles, ...)` through `memo.map("roads.tiles", ...)` |
| road packs | 15 s (bakepacks) | the same | none |
| plots | 954 s | `do_tile` cached per tile (key: its working set, building indices, bars and street polygons it reads); post-passes rerun whole (cheap). **~60 s** est. | plots.py: the `pool.imap_unordered(do_tile ...)` call through `memo.map` |
| traffic | 195 s | roads writes its ways-as-built state (`capture()`'s dict) to the stage as it runs; traffic reads it instead of re-running roads: **~105 s**. The lane graph stays global (its ids, parking hashes, birds RNG, activity map) | roads.py: dump at the point `capture()` stops; traffic.py: `capture()` reads the dump when its inputs' hash matches |
| walkroom | 31 s inside traffic | unchanged (global edge order) | none |
| kits | 5 s | unchanged | none |

So a road edit end to end: **~25 min today -> ~6 min** (road visible after ~3.3 min, plots and lane graph follow as the
bake's "owed" steps already do). Getting the road itself to "a minute or two" needs the city-level part of roads
(~165 s) to shrink too. Options, in order of value for the risk, each checked byte-for-byte against the baseline:
1. vectorise the ground-height sampling in elevations (`stormdrains.many`, `drape.many`, `roads.at`: ~35 to 45 s
   profiled, overlapping) and furniture's `free` (16 s);
2. cache `clearance.clear` per 1 km tile (25 s) and `fit_ways` per way (10 s);
3. cache markings and furniture per way (32 s; keyed by the way's line and its neighbours).
With 1 to 3: roads ~70 to 90 s, so a road visible in ~1.5 to 2 min, all done in ~4 min. Not measured: these are
estimates from the profile.

### What stays global, and why that is fine

- Ids and running numbers (SYN_NODE, cut ids, `virt`, the names table): every city-level pass still runs, so they come
  out as in a full build.
- The surface classifier: trained every run (10 s); a change to it reaches the cached chunks through their keys.
- signals.json, ways*.json, grade.bin, blender/sites: rewritten whole by the stage, as now (seconds).
- traffic.bin's node and edge ids: rebuilt whole. Making it local means stable edge keys (way id + piece), parking and
  birds re-keyed: the cars and birds would change once in a full build. Not proposed now.
- The manifest: patched per changed pack, as bakepacks does.

### The cache

`pipeline/cache/memo/<stage>/<kk>/<key>.pkl` (git-ignored), written tmp + rename. Key: blake2b over the piece's inputs
(geometry as WKB, arrays as bytes, in read order) + the stage version (hash of the stage's module sources and the
shapely/GEOS/numpy versions, so any code change misses everything). Bounded: the newest two generations per stage,
about 0.15 GB (roads chunks) + 0.2 GB (plots tiles) each; older entries removed by the run that writes new ones.
Disk is at 96 %: the bound matters.

What breaks if it is wrong: a key that leaves out an input reuses a stale piece, which shows as a chunk that differs
from a full build (a kerb, a wall where the full build has none). Guarded by: step 4's equivalence test on real edits,
`--verify`, prod always full, and any code change clears the stage's cache (version in the key).

### Splicing into the live data

As the bake does today (bakepacks: stage, byte-diff against live, carry the index-keyed edits, replace each changed
file by tmp + rename, manifest last, pages told through `/__bake`), with three fixes:
- world.json's carried edits written **before** the pack renames (today a page streaming in between reads new packs
  with old indices for a few seconds);
- traffic.bin, walkroom.bin, grade.bin, signals.json written tmp + rename (today in place: a page loading during the
  write can read half a file); pages still need a reload for those (as today);
- a change in building packs (`p_`, when the clearance drops or cuts a building for a moved road) is swapped too;
  today bakepacks roads mode only swaps `r_`. To check in step 3.
Never into public/data/v1 without Kobina's yes; until then `?data=<view>` folders (tools/roads/mkview.sh).

### Equivalence test (step 4)

`tools/rebuild/equiv.py CASE`: from a clean base, apply one change (an interchange's earthworks file, one road edit in
city-edits.json, a kerb edit, a wall/gate edit in world.json, an edit straddling a pack border), run `--full` and
`--local` in two run roots, compare every output byte for byte (roads.pkl without `stats`), and list the differing
chunks/packs. Five cases x (full ~25 min + local ~6 min): about 2.5 h of machine time, run niced one at a time.

### Other speed-ups proposed

1. traffic reads the dumped ways-as-built (above): -85 s per lane-graph build. Low risk.
2. `mkrun.sh` copies with `cp -c` (APFS clone): 0.34 GB less disk per run root, no time. One-word change in a shared
   tool.
3. `tools/build-wasm.mjs`: nice + `-j 6`; `--dev` flag for a no-LTO incremental profile without wasm-opt for
   iteration (sim 9.5 s -> ~1 to 3 s, phys 14.5 s -> ~1 s per edit); release stays the default and is what every perf
   number is taken on.
4. Game start-up and look-check timing: to measure with a visible pane (or worker-driven frames) before proposing
   anything.

## Step 3: what was built (16 Nov, 05:15 to 06:15)

Files (this session's):
- `pipeline/accra_pipeline/memo.py` (new): the cache. Off unless `ACCRA_MEMO=<dir>`. Keys (blake2b-128) over every
  input a piece reads, in read order, plus the stage version (its modules' source, Python, numpy, shapely, GEOS).
  - `roads.tiles`: a batch of 16 chunks of `roads._tiles`, keyed per chunk by every item of `_T`'s trees it queries
    (with `big`, and `rect` for `ld`/`deck`), their per-item values, and the city-wide `cut`, `water`, `cover` (hashed
    once a worker). An `_T` entry the key does not know raises (a new input must be added to the key).
  - `plots.tiles`: one `do_tile`, keyed by its tile, own and near compounds (found as do_tile finds them), their
    members, and every footprint (with cx, cy, typ, ctx, key, area, walled, lab, pal), street polygon, barrier and
    centre line within 120 m of their footprints and the 160 m site box, with their indices.
  - Hits go back to the main process still pickled (`Blob`) and are unpickled there: a result object's sharing (key
    strings, numpy dtypes) is then what a fresh worker result has, and roads.pkl and walls.pkl are the same files byte
    for byte (found the hard way: content-equal walls.pkl was 4 MB bigger when results crossed processes differently).
  - `mapped_kept`: plots' "mapped walls win" loop (one GEOS difference per wall, 228 s on one process) on 9 forked
    processes, same calls in the same order, the wall dicts made in the main process from the pieces' WKB. (Taking
    untouched walls as they are is NOT the same: GEOS nodes a line in `difference` even against a shape it misses.)
  - Store `pipeline/cache/memo/<stage>/<kk>/<key>.pkl` (git-ignored with pipeline/cache); `gen-<n>.txt` per run, the
    newest 4 generations kept. Size after one run: roads.tiles 109 MB, plots.tiles 166 MB.
- `pipeline/accra_pipeline/roads.py` (other sessions' file), **my two hunks**: the line `from . import memo  # (the local
  rebuild's cache ...)` after the `from . import bridgepaths, ...` line, and in the per-chunk overlays
  `results = memo.roads_tiles(pool, batches) if memo.ON else pool.map(_tiles, batches, chunksize=1)`.
- `pipeline/accra_pipeline/plots.py` (other sessions' file), **my three hunks**: `from . import memo  # (...)` after
  `from . import clearance, median_survey`; in run() `jobs = sorted(tiles, ...)` and
  `for t, r in (memo.plots_tiles(pool, jobs) if memo.ON else pool.imap_unordered(tile_job, jobs)):`; in "mapped walls
  and gates win" `kept = memo.mapped_kept(out["walls"], mu, pieces) if memo.ON else []` and the loop over
  `out["walls"] if not memo.ON else ()`. With ACCRA_MEMO unset these run exactly the old code.
- `tools/rebuild/rebuild.py` (new): `--full NAME` (today's commands: roads with GRADE_OUT, kits, plots, traffic with
  walkroom, pack.run into RUN/stage/v1; ACCRA_MEMO removed from the environment) and `--local NAME [--base live|RUN0]
  [--bbox] [--into DIR]`. Run roots made with APFS clones (`cp -c`, 0.1 s, no disk until written); `--edits copy` by
  default (a run never writes the live edits), `--pkg/--edits-src/--sites-src` for frozen inputs. Never writes
  public/data/v1 (`--into` refuses it).
- `tools/rebuild/stages.py` (new): the local roads step **forks at `cuts.write`**, the point traffic.py's `capture()`
  stops a second roads run at: the copy waits for the walls, then runs `traffic.run()` with `capture` returning the
  ways it holds. traffic.bin and walkroom.bin come out byte-identical to the full build's, and the 88 s replay is gone.
  The pack step writes road packs (and building packs when clear.pkl differs from the base's), or wall packs, keeps
  only those that differ from the base, and patches the base's manifest.
- `tools/rebuild/equiv.py` (new): the equivalence test (below).

Measured (same machine, niced, other sessions running; the scratchpad's frozen copy of the package and edits):

| Run | roads | road packs | kits | plots | wall packs | traffic after walls | total | vs base |
|---|---|---|---|---|---|---|---|---|
| full (base1, 04:00) | 236 | (pack 118) | 5 | 954 | | 195 + walkroom | 1,536 s | |
| local, cold cache (L0, 06:00) | 240 | 14 | 5 | 1,050 (tiles 918: machine busier) | 36 | 140 | 1,448 s | every file the same but roads.pkl's timing stats |
| local, warm, no change (L1, 06:10) | 210 | 14 | 5 | 118 (tiles 6, mapped walls 37) | 30 | 120 | **466 s** | the same (roads.pkl: only `gore_fills_s`, `overlap_marks_s`) |

So with nothing to recompute a local rebuild is 7.8 min against 25.6; the floor now is the roads stage (210 s, its
city-wide part) and the lane graph (120 s, city-wide by its ids). The road is visible after roads + road packs:
224 s.

## Step 4: equivalence (16 Nov, 06:15 to ~13:00)

`tools/rebuild/equiv.py run CASE --base base1` makes two run roots from the same frozen inputs (scratchpad
`frozen/`: package, edits, sites), applies one change to both, rebuilds one `--full` and one `--local`, and compares
1,121 files byte for byte: the seven city-wide files, clear.pkl, walls.pkl, roads.pkl (without its timing stats when
the whole file differs), interchanges.gen.ts, every blender/sites file, all 994 packs (the local run's own, or the
base's where it wrote none) and the manifest's packs, totals, files, frame, grid, version.

Cases: `none`; `road` (way 1501759978 widened 5.4 -> 7.5 m, at -1192,-5400); `border` (way 278303102 across x = 4000
widened to 7.5 m); `kerb` (painted kerb, way 448569177 left side); `wall` (a 60 m median barrier laid by hand along
one of the stage's, world.json walls.added); `earthworks` (Alajo's dig 6.6 -> 7.0 m in earthworks.py).

What the rounds found:
1. **`--full` is untouched**: with my hooks in the tree (memo off) the full build equals the 04:00 baseline in every
   file (all packs, manifest, city-wide files, pickles; roads.pkl only by `overlap_marks_s`).
2. Round 1 (key with absolute indices): road, border equivalent (0 differ); but only 3 of 1,159 plot tiles reused
   after a road edit (a road's polygons more or fewer shift every later index).
3. Round 2 (street/barrier/centre-line geometry in index order, no indices): road and kerb equivalent with 1,153 and
   1,155 of 1,159 tiles reused (local 514 s); **border: w_9_2 differed** (6 km from the edit). The border widening
   flips the city-wide surface classifier (96 road packs change); the barrier polygons in that tile were the same set
   in the same array order, but the spatial tree, rebuilt over the changed city, returned them in another order, and
   do_tile's unions follow that order (scratchpad `bin/tileprobe.py`): walls moved by about 2 cm.
4. Round 3 (items in the order the tree returns them, plus their index ranks; buildings with their indices, which the
   walls carry): road, border equivalent; reuse drops (road: plots 195 of 1,159 tiles, local 1,133 s; border: 55,
   local 1,199 s), because a changed polygon count anywhere reorders the STR tree city-wide.

So **the local rebuild is exact, but plots can only be reused where the trees' order holds**, and in today's plots
code a road edit's polygon counts reorder them. The full build has the same sensitivity: an edit anywhere moves walls
by centimetres city-wide and renumbers wall edits (wallcarry has to carry them). Making plots (and roads' overlays)
take tree hits in index order (`np.sort` on the hits before the unions) would remove it: a one-time change of the
full build's walls (centimetres), after which round 2's reuse (99.5 %) is exact. Kobina's call: it changes the prod
output once.

## Notes for whoever continues

- Run roots: `RUNS=<scratch>/runs tools/roads/mkrun.sh NAME`, then the stages as in scratchpad `bin/full.sh`; pack with
  `tools/roads/packrun.sh NAME` (never into public/data/v1: pack.run deletes the packs in its output folder).
- A run root's roads.pkl differs between identical runs only in `stats` timings: compare without them.
- Scratchpad (lost on restart): `bin/full.sh`, `bin/keyprobe.py`, `roads.prof`, `runs/base1` (0.42 GB, kept as the
  reference until step 4; delete if the session ends). Deleted: `runs/base2`, the cargo copies, the key probe's output.
- Nothing of this session is committed; the only file it wrote in the tree is this worklog.
