# Work log: bridges, interchanges and roads on the ground

**Keep this file current.** Written so a new session can continue without this one's history.

Session "bridges", started 29 Oct 2026 on Kobina's request (with 18 pictures: Ashaiman, Dawhenya, Tema Communities 1,
4, 9, 12, Nungua, Teshie, the beach road from Korle Gonno, the Odaw at Circle, the interchanges after the Mile 7
overpass by Best Point and after St John's Grammar School): "you used the procedural bridge but it's so broken. most
have missing parts, are weirdly bent downward in places, shifted in places, disconnected, with stepped road segments
instead of gentle climbs or descents, houses in the roads, trees in the roads etc. ... let's also try and align all
roads on the ground with the ground or fix their descent. the road from jubilee house that turns right at ako adjei
interchange 2nd tier to Circle sinks the cars and has them stuck. ... let's build a variation of the raise tool that
stops the ground raise when it hits the road above."

## Causes found

1. **Every mapped crossing of water lifted the road 2.5 m over the ground under it** (`roads.py solve_elevations`).
   OSM maps 2,010 drains, 373 streams, 269 ditches in the city; a bridge-tagged way over any of them became a 2.5 m
   hump on walled embankments 50 m long each side. Over a river or lagoon the "ground" under it is the bed terrain.py
   carved (inland_depth), so the deck sat at about the bank's level there and dipped.
2. **Heights were relative to the ground and decks followed it.** The solver spread clearance as height above the
   ground: over a dip or a carved channel the deck went down with the ground. Spans had no rule against sagging: a
   long bridge with two crossings fell at 5 % between them (Harbour Road, Tema: 35 to 39.7 to 36 to 40 m). 100 spans
   sagged more than 0.3 m, the worst 5.6 m.
3. **The pipeline's ground was not the game's.** Decks were set on a bilinear sample of the 31.25 m heightmap; the
   game draws a Catmull-Rom of it plus the coast model: up to 6 m apart along the shore (the beach road), 0.3 m at
   p99 inland. Deck ends stood above or under the draped roads they meet.
4. **The game rebuilt decks between their points as "height above the ground"** (`src/gen/roads.ts deckOf`): every
   3 m between two stored points the deck followed the ground (a stream's bed, a cutting) while the cars on it
   interpolate the absolute heights: decks bent down, cars floated or sank.
5. **Ako Adjei (cars sunk and stuck on the slip roads beside the cutting):** the traffic simulation samples each
   road's height 1.2 m beyond both edges (for cross slopes); beside or in the 6 m cutting one sample lands on the
   other side of the wall. Cars on the slip roads rode up to 2.5 m into the road, cars in the cutting 3 m above it,
   and the false 6 m cross step made a huge climb that slows them to a crawl.
6. **Footbridges lifted roads:** a footbridge's stairs (graded at 10 % like a path) spread its 5.5 m along the
   pavement and onto the road the stairs land on (Achimota Forest Road climbed at 121 %).
7. **Dead ends in the air:** a short service road or yard access joined to a lifted approach climbed with it and
   stopped in mid-air.
8. **Trees in the roads:** vegetation.py keeps trees off the ground road surfaces only; decks are separate records.

## What changed

- `pipeline/accra_pipeline/drape.py` (new): the game's ground in the pipeline (Catmull-Rom on terrain.bin's
  quantised heights + the coast model, mirrored line for line). Checked against the game's TerrainSampler on 19,200
  points: max 2 cm, p99 0.2 mm (the old bilinear: max 6 m, p99 0.3 m).
- `roads.py solve_elevations` rewritten: absolute heights; clearance from what is crossed (a road's ground, a
  railway's, water's surface: a body's level, or a stream's bed; `WATER_CLEAR`, `POOL_CLEAR`); drains and ditches pass
  in culverts at the road's level; a bridge with nothing mapped under it stays at its own level (layer 0); the deck
  falls away as a level, never higher above the ground than 1.5 x a ramp that follows it (`RAMP_FOLLOW`); spans
  hulled (no sag, end to end of a run of bridge ways), roads that stay up between two crossings held level, both
  spread again; road bridges spread along roads only and footbridges along paths only; stairs at 70 %
  (`GRADE_STEPS`); dead ends near bridges pinned to the ground. The reach of a road crossing grows with its angle.
  Later passes: a road's node takes road heights only (a footbridge mapped onto a road ends at its level);
  footbridges clear roads at the road's solved height and pin nothing; a floor under every bridge's requirement at
  10 % (`GRADE_UP`; 30 % down a spur, `GRADE_SPUR`) so a pin and a bridge meet as a slope, not a cliff; a minor
  road's bridge over nothing mapped stays at its level (5.5 m only for main roads a layer up); long road viaducts
  over roads held up (`HOLD_MIN/H/GRADE`: 200 m, 6.5 m, 5 %, the Mile 7 kit's rule now the pipeline's); and a bridge
  way's low ends are walled approaches (pack kind 1) until it crosses something or stands `SPAN_E` = 2.5 m up (a
  culvert over a drain stays a span: its parapets).
- `tools/roads/interchanges.py`: kits carry the absolute heights (`z`); `--roads=`, `--out=`.
- `src/roads/interchange.ts` + `structures.worker.ts`: a kit where it was laid builds from `z` (levels and raises on
  top); kits without `z` keep the old way (and the Mile 7 hold in code).
- `tools/roads/editcarry.py`: surface and furniture edits carried across a roads rebuild (kerbs: kerbcheck.py).
- `traffic.py`: deck heights on the same ground (drape.Ground).
- `src/gen/roads.ts deckOf`: decks from the pack's absolute heights, straight between points (as the lanes are).
- `wasm/accra-sim/src/graph.rs`: a centre sample per station; an edge sample steeper than 12 % from it (`CROSS_MAX`)
  takes the other side's slope (or none). `npm run wasm -- sim`.
- `vegetation.py`: deck footprints join the road mask.
- Editor: **Raise to Road** (`sculpt.toRoad`, toolbar after Raise): Raise, each point stopping at the underside of
  the road deck over it (0.35 m under the drawn surface), nothing where no road is over it.
  `src/gen/place/deckCeiling.ts` reads the road packs' decks in the place worker (6 packs kept, forgotten on init);
  `strokes.ts` caps the stamp. Tool id added to Clay's ToolId, Alt inverse (none), HUD label, icon (ArrowUpToLine),
  toolbar, options hint.

## Tools

- `tools/roads/deckaudit.py [A.pkl [B.pkl]] [--out=]`: decks by kind and metres, sagging spans, decks steeper than
  9 %, deck ends hanging in the air or meeting another deck at a step; roads and footbridges apart.
- `tools/roads/bridgeposes.json`: aerial and close poses at every place Kobina named (`node tools/m5shots.mjs
  --base=http://127.0.0.1:5177/ --posefile=tools/roads/bridgeposes.json --out=bridges/before`).
- Run roots in the session scratchpad (`mkrun.sh NAME [before]`, `stage.sh NAME`), as the kerbs session did:
  "before" built roads.pkl byte-identical to the live one.

## Log

- 29 Oct: before shots at every named place (`docs/screens/bridges/before`, not in git). Live audit
  (`deckaudit.py`): 677 spans, 2,080 approaches (73.6 km of walled ramps), 86 road spans sagging over 0.3 m (5.6 m
  the worst), 204 road decks steeper than 9 % (143 % the worst: Achimota Forest Road), 20 road deck ends in the air.
- Run roots: "before" (committed roads.py) rebuilt roads.pkl byte-identical to the live one.
- First solver pass: sags 86 -> 0, approaches 73.6 -> 66.9 km; but road decks hanging 20 -> 46 (dead-end spurs
  climbing with a lifted road) and the Achimota cliffs stayed. Second: footbridges spread along paths only, stairs
  at 70 %, dead ends pinned: hanging 5, but footbridge nodes mapped onto roads made spikes. Third: a road's node takes
  road heights only; footbridges clear roads at the road's solved height and pin nothing; a floor under every
  bridge's requirement at 10 % (30 % on a spur) so pins and bridges meet as slopes. Quick harness (`quick.py`: the
  stage up to its solve, the decks rebuilt from the heights, ~2 min): worst road deck 30 %, 4 ends hanging.
- Ako Adjei, sim fix, measured on the live data in the browser (`tools/roads/sinkcheck.mjs`, raycast onto the road
  meshes): cars within 450 m before: 2.46 m into the road to 3.0 m over it; after: -0.14 to +0.43 (a centre sample
  and a clamp); with the step rule: -0.04 to +0.25. The other cuttings and decks the same (Dimples, Legon, TQ,
  Circle, Harbour Road all within -0.22 / +0.26); Achimota still off on the live data (its cliffs).
- Raise to Road checked on the dev server under the Teshie Road approach (way 1491037798): the ground rose 6.81 ->
  8.24 m under a cap of 8.27, points beside the deck untouched but for the lattice's interpolation; undo restores it.
- The vegetation stage rebuilds a pack byte-identical to the live one (v_16_3), so only packs with decks are rebuilt.
- Second full build (after2): sags 86 -> 0, road ends hanging 20 -> 6, worst road grade 143 % -> 30 %, walled ramps
  73.6 -> 57.3 km; 308 of 334 road packs and 66 of 337 building packs change (walls, terrain, overview identical);
  109 of the 142 tree packs with decks change (954 plants fewer, of 4.69 M); signals.json and traffic.bin change,
  grade.bin and the editor's road indexes do not. Shots: `docs/screens/bridges/after2`.
- **The named interchanges are the toolbox's kits** (`tools/roads/interchanges.py` -> `src/roads/interchanges.gen.ts`,
  built at run time by `src/roads/interchange.ts`): "Achimota Flyover" = the Mile 7 overpass, "Apenkwa" = the
  Achimota Forest Road interchange after it, "Ofankor" = the flyover after St John's, Circle, Obetsebi, Pokuase,
  Flowerpot, Mallam, Airport Hills, Atomic, Hilla Limann. Kits were built from heights above the ground (bending with
  it) and the Mile 7 span held at 6.5 m in code, while the lanes on them ride the pipeline's heights: cars on kits
  never matched the decks (sinkcheck on Apenkwa: -2.5 to +7.3 m). Now: interchanges.py writes each deck's absolute
  heights (`z`) too; a kit in its laid place builds from them (levels and raises still apply on top); the hold is the
  pipeline's (`HOLD_*`: a road bridge run of 200 m or more over a road or railway rises at 5 % to 6.5 m and holds
  it), so the lanes are lifted with it. Kits made before have no `z` and keep the old behaviour (HOLD in code).
  No kit has a toolbox edit (city-edits.json `structures` holds one footbridge), so all are in place.
- A minor road's bridge over nothing mapped stays at its level (5.5 m only for main roads a layer up): elevated nodes
  11,710 -> 6,167.
- Index-keyed edits (world.json): `tools/roads/editcarry.py plan|apply` for surfaces and furniture (dry run on after2:
  36 keep their index, one hidden item in 53,8 moves 45 -> 42); kerbs with `kerbcheck.py carry` (all keep theirs).
- **Final build (after4, staged, not live)**: walled ramps 73.6 -> 19.2 km; road spans sagging 86 -> 0; road decks
  steeper than 9 % 204 -> 78 (worst 143 % -> 27 %); road deck ends in the air 20 -> 4, footbridge ends 95 -> 3; nodes
  lifted 11,710 -> 5,727; 289 bridge ends walled; 1,293 viaduct nodes held. Packs: 310 of 334 road, 65 of 337
  building; 109 tree packs (883 plants fewer); site files, grade.bin, editor road indexes unchanged. Kits rebuilt from
  it (`<scratch>/kits/interchanges.gen.ts`): lighter (Apenkwa 49k -> 34k tris); the decks they lost were stubs under
  1.1 m lifted by the old 1 m rule. Edit carry dry run: 36 keep their index, 53,8 furniture 45 -> 46; kerbs all keep.
- Cars (sinkcheck, final data + kits, High): Ako Adjei -0.16/+0.16, Dimples, Harbour, Circle within 0.16, Apenkwa two
  cars at the railing (-1.3), TQ one at -0.45 (another run -0.18). Not mine: a car standing at (4450, 4461) in the Legon
  cutting rides 6.55 m under the ground on the live data too (parked or waiting cars in graded cuttings: open).
- Before/after page: https://claude.ai/artifact/DgEp7B68pR1zst6uUyEfdK (shots in `docs/screens/bridges/before|after`).
- Go-live script (not run, waits for Kobina): `<scratch>/publish.sh after4` (backups into `<scratch>/live-backup`, the
  changed packs renamed into place, the live manifest's pack figures only, traffic.bin, signals.json, tree packs and
  their stats/index, roads.pkl and clear.pkl, the kits into src/roads, then the edit carries applied). The view
  server's launch entry `accra-bridges-view` points into the scratchpad: drop it before any commit.

```
Perf: bridges and decks (roads stage: elevation solver, deck records; game: deckOf, kits, sim profiles; editor brush)
Scales with: deck records in the loaded road chunks (fewer: walled ramps -74 %); sim profile samples per station 2 -> 3
  under the same 4,000-point cap a step; the brush: dev only (not in the shipped build)
Frame, before -> after (uncapped interval, median of 3 interleaved rounds x 240 frames, M3 Pro, Chromium, 1920x1080,
  High, life=0; before = live data on :5177, after = staged data on :5209, same code):
  harbour (22837, 8128, 120 m): 8.53 -> 8.74 ms (rounds 8.41/8.72/8.53 | 8.81/8.42/8.74: noise)
  teshie: 8.10 -> 8.08   circle: 9.51 -> 9.47   apenkwa: 8.42 -> 8.44   bench pose: 8.91 -> 8.97
Draws / triangles (mean of 120 frames, 2 rounds): harbour 300 -> 300, 1.660 -> 1.660 M; teshie 273 -> 273,
  2.296 -> 2.286 M; circle 428 -> 426, 4.023 -> 4.011 M; apenkwa 353 -> 356, 2.666 -> 2.653 M; ofankor 323 -> 324,
  2.264 -> 2.258 M; bench 557 -> 558, 4.295 -> 4.291 M. GPU MB within 2.
Main thread: unchanged. Worker: deck building the same path (absolute heights); sim profiles the same cap a step.
Download: road packs +34 kB (+0.2 %), building packs -0.3 kB, trees -3.5 kB, traffic.bin -31 kB; to flyable unchanged
Per preset: the same data on all four; no Quality field (a data fix, and the brush is editor-only)
Bench flight: not run (data-only change at a few poses; the machine shared with other sessions, load 5 to 19)
Not measured: other hardware; the sim worker's time per step (bounded by its point cap, not timed)
```

### Live (29 Oct 2026, about 21:00, on Kobina's word)

`publish.sh after4`: 375 packs (310 road, 65 building), the manifest's pack figures (its wall figures kept), traffic.bin,
signals.json, 109 tree files (packs, stats.json, index.json), roads.pkl and clear.pkl, `src/roads/interchanges.gen.ts`;
world.json: kerb edit 50,7 #19 -> #18 with its kerb, hidden furniture 53,8 #45 -> #46, nothing else. Every file checked
equal to the staged build. Backups: `<scratch>/live-backup/` (undo: copy them back). Checked on live (:5177):
sinkcheck Ako Adjei, Circle, Harbour clean; Apenkwa three cars at the railing.

### Tantra Hills (Kobina, 29 Oct 2026: "where is the interchange at tantra hill roundabout ... fix the tantra hills
cutting-under-roundabout like Dimples")

- Cause: OSM maps the N6 under the roundabout as a 444 m `tunnel=yes`, layer -1 (ways 804654778, 804654780) and the
  ring without a bridge. The roads stage drops every tunnel way, so the N6 had a 444 m gap there, and cuttings only
  start from rings with a bridge arc.
- Street View (Oct 2024, looked at only) and the satellite: Dimples' pattern. Two lanes each way and a concrete median
  barrier with twin-arm lights in a cut between plain cast walls about 6 m high with steel railings; the ring on two
  flat slabs, each with a wall pier in the median, open between them; one-way service roads at the land's level. The
  cut starts about 340 m south-east and ends about 300 m north-west (the land falls away there).
- `cuts.SITES["tantra"]` (two lanes, 1 m shoulder, 1 m median, merge 300 / 340), `cuts.UNDER_IDS` (a site's through
  road is kept even when OSM calls it a tunnel), `cuts.ring_site` (a site's ring starts the cutting though OSM gives
  it no bridge). Laid out: walls 10 m either side, -305 .. +345 m, ring level 55.8 m, the N6 6.6 m under it; grade.bin
  6 -> 7 patches (44.6 -> 54.8 kB).
- Model `blender/landmarks/cut_tantra.py` (from cut_dimples.py): walls, upstands and steel railings, two slabs
  13.9 .. 28.1 m from the ring's middle with walkways and railings, the median wall piers, bearing shelves, draped grass
  islands; 191 kB, low 121 kB. Registry `cut-tantra` (tools/hero/landmark_registry.py; extent 380, low).
- Build `tantra`: one building pack (p_8_6) and 230 road packs differ from live; away from Tantra only the order of
  lines within chunks (two ways added), same content. Trees unchanged; kits unchanged.
- Checked on the view (:5209, with the staged registry and models): the slab and pier as in Street View from the N6,
  the ring open over the cut from above; sinkcheck Tantra 72 cars within -0.05 / +0.12 m; Ako Adjei, Dimples, Legon,
  Circle as before. Shots `docs/screens/bridges/tantra/`.
- To go live: `publish.sh tantra models` (also grade.bin, the two glbs, src/hero/landmarks.gen.ts; backups into
  `<scratch>/live-backup-tantra/`). blender/sites/cut-tantra.json is already in the tree (new file).

### The brown wedges on the cut (Kobina, 29 Oct 2026: "where from these hills on the road")

- Cause: the terrain draws a 20 m cutting with one mesh. Vertices snap to the walls only at the two finest levels
  (spacing under 20 m). From the third level on, 15.6 m spacing, a triangle straddles the trench: one vertex on the
  floor, one on the land, a slanted wedge across the road. Dimples and Ako Adjei had the same wedges further out.
- Fix, `src/render/terrain.ts`: nodes of level 3 or finer over a trench (`cutRects`: each grade patch's ground below
  the land, tiled by 125 m, padded by a snap) go to two draws of their own (`terrain-cut`, `terrain-cut-quarters`).
  Their material is the terrain's with `CUT_DROP`, which drops a pixel standing more than 0.25 m above the cutting's
  floor inside the trench. The discard is kept out of the main terrain draw so its early depth rejection stays.
  `blender/lib/cutting.py` `walls(floor=True)` puts a floor strip between the walls in each cutting model, so a dropped
  pixel shows the model's floor and road, never the sky. The cutting models are rebuilt with floors: Tantra, Dimples,
  Legon, Ako Adjei, and their low versions.
- The cut program is used while the city loads, not on the first approach: one node of no size is drawn with the
  scene until warm (`warmPrograms`). Checked loading at Prampram, 25 km from any cutting: the CUT_DROP program was
  first drawn 2.3 s into the load. Flying to Tantra then first drew two other programs and no CUT_DROP program, and
  no WebGL call took over 4 ms.
- Checked on the view (:5209): the wedges are gone; swap the plain material back in and they return.

```
Perf: cut terrain draws (CUT_DROP)
Scales with: terrain nodes of level <= 3 over a cutting's trench (4 cuttings live and staged, at most 512 + 512)
Frame, before -> after (uncapped interval, median of 4 interleaved rounds x 240 frames, M3 Pro, Chromium, 1920x1080, High):
  Tantra Hills, over the cut: 7.54 -> 7.62 ms (+0.08)
  Dimples: 8.69 -> 8.86 ms (+0.17)
  Ako Adjei: 9.31 -> 9.28 ms (-0.03)
  All three are under the 0.3 ms this machine can resolve from one on/off pair.
Draws: +2 where a trench is within reach (the same nodes, split off from the terrain's two draws), +1 one-triangle
  draw for the first seconds of a load. Triangles: unchanged. GPU memory: +16 kB (two instance buffers).
Main thread: one rectangle test per node of level <= 3 visited (a few hundred a frame at most)
Per preset: the same on all four (grading is in the data, not a preset); measured on High only
Bench flight: not run (the change moves existing nodes between draws; it adds no pass)
Not measured: Low and Medium, other hardware, tile-based mobile GPUs where a discard costs more
```

- Note: the terrain change is in the shared tree, so dev servers on live data already drop the wedges at Dimples,
  Legon and Ako Adjei, although the live models there have no floor strips yet. I compared live (:5177) with the view's
  floored models (:5209) at Dimples and Ako Adjei, 400 to 900 m away at 50 to 70 m up. The two match. Their pixel
  difference is only tree sway and road-surface noise, and no gap shows at the walls (`<scratch>/gapshots/`). The
  floored models go live with `publish.sh tantra models`.

### Tantra Hills live (30 Oct 2026, ~02:55), on top of the walls build

Kobina (29 Oct): "Yes, after walls": once the walls session's build is live, rebuild Tantra on it, check, publish.

- The walls session ("City building placement corrections") put its build live at ~02:05 (clearance.uid keys, squared
  plots, OB shapes no longer stopping roads). Its run's package differed from the shared tree only by my Tantra hunks
  (cuts.py, roads.py) and a plots.py docstring.
- Build `tantra3` from a fresh mkrun (roads 3.5 min, plots 18 min with PLOTS_WORKERS=6, pack, traffic, trees). Against
  live: p_8_6, 216 r_ (line order only away from Tantra: two N6 ways added), 11 w_ (w_7_6, w_7_7, w_8_6, w_8_7: walls
  changed within 1.7 km of Tantra; w_19_12, w_23_9, w_23_10, w_26_9, w_27_9, w_3_8, w_4_8: the same walls in another
  order, because plots.run() joins tiles as the pool finishes them; the walls session will propose sorting them).
  Overview, terrain, water, ground, trees and the kits identical; decks identical (deckaudit). Site files identical to
  the ones the models were built from.
- Edit carries planned against live: 37 surface/furniture edits keep their index, kerbs all keep, 35 wall edits and 1
  gate keep (wallcarry). After publish world.json differs from its backup only in savedAt.
- wallcheck in -3400,3400 .. -2500,4300: 0 m on roads, drains, barriers or in buildings, 0 crossings (live had the
  same); no wall or gate within 11 m of the cut's axis.
- publish.sh now: plan mode, plan files per run, the walls session's manifest merge (raw, roads, wallRaw; wall fields
  dropped where a pack has none), traffic/signals/ways-edit.json only when changed. mkview.sh takes the run's grade.bin.
- Published `publish.sh tantra3 models` (backups `<scratch>/live-backup-tantra3/`): 228 packs, manifest figures,
  traffic.bin, signals.json, ways-edit.json, grade.bin, roads.pkl, clear.pkl, walls.pkl, the eight cut models (Tantra
  new; Dimples, Legon, Ako Adjei with floors) and cut-tantra spliced into the live src/hero/landmarks.gen.ts. Every
  staged pack now byte-identical to live. Shots `docs/screens/bridges/tantra-live/`.
- Cars on live after publish (sinkcheck, High): Dimples, Legon, Circle within -0.06 / +0.15; Ako Adjei one car per run
  at -0.26 .. -0.28 or +0.51 (as before). Tantra 73 to 76 cars within -0.22 / +0.23 except one spot, (-3137, 4076), the
  north-west end of the cut where the N6 climbs back onto the land, a car at -0.28 / -0.31 in two of three runs. Ground
  lanes take the runtime terrain's height there, so it is the graded terrain against the drawn road at the top of the
  climb. Open. Known and unchanged: Apenkwa (achimota pose) cars at the railing -0.85 .. -1.86, TQ one at -0.49.

```
Perf: Tantra Hills cutting (model, grading, cut terrain draws)
Scales with: one landmark within 380 m (low model on Low/Medium), cut nodes over its trench
Frame, before -> after (uncapped interval, median of 3 rounds x 240 frames, one page load per round, M3 Pro, Chromium,
1920x1080, High, life=0; live :5177 vs staged :5209, same code; machine load 4 to 11 from other sessions):
  over the cut, 110 m up: 7.34 -> 7.49 (+0.15); reversed order 7.19 -> 7.56 (+0.37)
  20 m up over the N6: 7.78 -> 7.52 (-0.26)
  on the N6 in the cut: 7.03 -> 7.08 (+0.05)
  bench pose (11 km away, identical draws): 8.77 -> 9.15 first order, 8.97 -> 9.05 reversed: order drift, not cost
The model alone, shown and hidden on one page, 5 interleaved rounds, 110 m up: 7.67 off, 7.56 on (no measurable cost);
  on the N6 the rounds swung 7 to 20 ms with the machine's load and are not usable.
Draws / triangles: +6 to +9 draws, +29k (model) to +66k (all) triangles near Tantra; GPU memory +2 to +3 MB
Download: cut-tantra.glb 209 kB, low 138 kB (only within 380 m); grade.bin 44.6 -> 54.8 kB
Per preset: model on High/Ultra, low model on Low/Medium; grading and cut draws on all four; measured on High only
Bench flight: not run
Not measured: Low, Medium, Ultra; other hardware; a quiet machine
```

### cut-tantra dropped from the registry and put back (30 Oct 2026)

At 03:48 the UG stadium session's rebuild rewrote `src/hero/landmarks.gen.ts` without the cut-tantra entry, though both
models were live; the Achimota/Odaw session noticed. Spliced back with the scratchpad's regsplice.py (only cut-tantra
added, the stadium's changes kept; the 03:48 file kept as regfix/before-0348.ts). After any other session's publish or
registry regen, check the live list still has every cut-* entry whose model is live.

### Tantra after the Achimota/Odaw publish (30 Oct 2026, 06:37, build b4)

Checked on live: cut-tantra (and the new cut-achimota) in the registry, cut-tantra.glb unchanged; my seven grade.bin
patches byte-identical in the new file (`gradecmp.py`, which also lists its 11 new ones: Achimota and the Odaw from
Alajo to the lagoon); the decks in the Tantra and Ako Adjei boxes identical to tantra3 (`tantradecks.py LIVE RUN box`).
sinkcheck on :5177: Tantra 72 and 70 cars, worst -0.22 and -0.28 (the same NW-end spot, -3136,4075, still open);
Dimples -0.01/-0.02. Ako: one car at -0.26/-0.27 (3161,-4106) in two live runs, none in a third (-0.04) nor on the
tantra3 view (-0.06): heights there are unchanged (ground.bin is ground classes only), so where a car stops, not the
publish.

## 12 Nov 2026: bridges as paths of nodes

Kobina: "the bridges and interchanges that are not hand modelled in the game ... almost all broken, have disconnected
parts, stepped in places, which blocks vehicles driving on them ... let's fix it such that we can [make] it a path and
nodes system too like roads. it should work with roads, i.e roads should sit on its surface ... piers settings,
retaining walls. make it possible to place piers by nodes and customise each pier. guard rails ... check the road
drawing tool for hints".

### Why the old ones broke

A bridge was one deck record a road way a chunk (roads.pkl `bridges`), built separately and joined by guesses
(src/gen/deck.ts resolveDecks) that only saw the chunk's own records; heights came from the solver with the game
relaxing grades at run time by raising low points (makeDeck relax, 8 %), which left cliffs at ramp feet and decks off
the lanes the cars drive. The interchange kits were the same records in another worker.

### What it is now

- `src/bridges/types.ts`: a bridge = nodes (x, y, z deck surface, z0 the pipeline's height, own pier or none, the
  stretch after it on fill or open, rails off left/right) + settings (width, lanes, one way, surface, markings, smooth
  curve, deck box/I-girders/slab and depth, the bridge's pier: hammerhead, round column, twin, portal, wall, V, with
  width, thickness, columns, reach, cap, footing; lowest pier; fill below a height; walls: panels, cast concrete, stone
  pitching, grass slopes; abutments; rails each side: F-shape, parapet + railing, W-beam, solid wall, none; rail height;
  lamps spacing and side). world.json `bridges`.
- `src/bridges/path.ts`: stations through the nodes (centripetal Catmull-Rom or straight; heights a monotone cubic by
  distance: through every node, no overshoot, no kink), `BridgeIndex` (32 m grid: deck height under a point,
  `roadZ` for lanes), `joined()` (an end on another deck takes its height; two ends meeting take the mean: no step at a
  joint, and a raised deck takes its ramps' ends with it).
- `src/bridges/build.ts`: built by the road chunk jobs (src/gen/roads.ts buildRoadBase), each chunk the pieces whose
  middle is in it, every chunk computing the same stations (3 m) so parts meet; decks that meet resolved without
  changing heights (grid of segments per bridge, 12 m); pack deck records a bridge replaces are left out (`claimed`: on
  its deck at its z0, both quarter points; narrow footway records along a ramp: any of three points).
- Cars: src/workers/sim.worker.ts profiles and far-traffic heights go through `BridgeIndex.roadZ` (a lane point whose
  own height is a bridge's z0 within 1.2 m takes the deck's z). Collision: the bridge is in the road mesh, so
  src/gen/collide.ts takes it as it took the decks.
- Interchange kits stand down when bridges are on (`Structures.kitsOff`); `Quality.bridgePaths` (true on all presets;
  `?qset=bridgePaths:0` = the old decks and kits).
- Seed: `tools/roads/bridgeseed.py` (roads.pkl kinds 0/1, road classes; kind 2 under hand-built models, railways and
  footbridges left): pieces joined end to end where exactly two meet and run on (<40°, width within 1.5 m), nodes by 3D
  Douglas-Peucker (0.15 m plan, 5 cm height) + fill/span and rail boundaries + a pier node every 28 m on open spans moved
  off the roads below; heights cleaned (dips under 120 m filled, grades over 8 % spread with the ends fixed: lower node
  up 3/4, higher down 1/4; at most 4 m). 594 bridges, 3,124 nodes, 35.9 km; written as the editor writes
  (JSON.stringify(…, null, 1)); backups in the session scratchpad (world.json.orig = before).
- Editor: `src/editor/modules/bridgePaths.tsx` (kind `bridgepath`, "Bridges" in Entities, Bridge tool `bridge.draw`
  first in the toolbox's Bridges group, Clay's renamed "Clay Bridge"), `src/editor/panels/bridgePath.tsx`.
  src/editor/draw.ts outlines gained `heightAt` (nodes and line drawn, picked and dragged at the deck). Node drag moves
  along its level, Alt-drag up/down (picked nodes together), double-click adds/removes, Ctrl/⌘ and Shift as CLAUDE.md.
  An edit sends the bridges to the workers and refreshes the road chunks of the old and new boxes (120 ms debounce).

### Checks (12 Nov, :5173, tools/occlusion/run.html: the pane was hidden, timer frames)

- In-page audit (every bridge, joined): steps at joints 1 (1.36 m at 254,-2401, pipeline data); hanging ends 7 (5 on
  hand-built decks kind 2, not in the index; 0.69 m at 9369,-3652; 0.89 m at 14480,5180); steeper than 9 % 29 (was 77
  before cleaning; worst 18.7 %, an 11 m ramp whose ends fix it; next 12.8 %). Old live audit: 75 road decks > 9 %.
- Cars (the sinkcheck measure, in the page): achimota 60 cars -0.15/+0.16 (live before: -0.85..-1.86 at the railing),
  harbour 102 -0.08/+0.05, ako 80 -0.03/+0.13, tq 45 -0.17/+0.21, circle 58 -0.44 (one car, gone in 5 later samples)/+0.13.
- Editor: 594 rows; select shows deck-height nodes; Properties bands; node pick shows its height/pier/stretch; Alt-drag
  "Node up 12.24 m" one undo step; Bridge tool laid 3 nodes / 30 m; setNodes +3 m rebuilt the chunk (hump in the wall);
  undo restores the file's values. Nothing saved from the editor.

```
Perf: bridges as paths (Quality.bridgePaths)
Scales with: bridges whose box meets a road chunk (a 256 m grid of boxes); stations 3 m; nothing per frame
Frame: not measured (hidden pane: timer frames; intervals meaningless). Per frame draws and triangles, same build,
  ?qset=bridgePaths:0 vs on, 1280x800, High, life=0, five samples each (draws alternate frame to frame):
  pokuase: 279/245 -> 276/242 draws, 2.752/2.456 M -> 2.751/2.455 M tris (kits' draws gone, bridges in the road mesh)
  achimota: 393 -> 393 draws, 3.154 -> 3.149 M; harbour: 244 -> 243, 1.428 -> 1.428 M
Road layer triangles: pokuase 763k -> 825k, achimota 693k -> 756k, harbour 624k -> 622k (the kits' were outside it)
Road layer GPU MB: 31.1 -> 34.0 (pokuase), 34.2 -> 36.9 (achimota), 27.6 -> 27.5 (harbour)
Worker: road chunk job mean 91.1 / 91.4 / 87.5 ms -> 86.2 / 87.6 / 84.7 ms (first build 127.6 / 104.9 / 95.6 before the
  3 m stations and the segment grid). The road jobs were over the 50 ms job budget before this change too.
Main thread: none per frame (editor only). Sim worker: one grid look-up per profile point (<= 4,000 a step), unmeasured.
Download: world.json 196 -> 261 kB gzip (2.14 -> 2.66 MB raw), before flyable.
Per preset: on for all four (gameplay: cars and collision); measured on High only.
Bench flight: not run (hidden pane). Not measured: frame time, Low/Medium/Ultra, other hardware.
```

### Roads lifted onto drawn bridges (12 Nov 2026, later)

Kobina: yes to "lift a city road onto a bridge you draw new, so traffic uses it".
- `pipeline/accra_pipeline/bridgepaths.py`: reads world.json `bridges` (not `city-*`: the seeded ones keep the stage's
  own decks; `BRIDGES_WORLD` env for another file), the deck's line ported line for line from src/bridges/path.ts
  (checked: the test bridge's 95 stations equal to 4 decimals). `mark(ways)` after solve_elevations: a way whose points
  lie within the deck's half width + 0.9 m, within 30° of it and between its ends, for 15 m or half the bridge, is
  carried (`w["bpath"]`), its dcoords given a point every 2 m there (ids from -50,000,000 down).
- roads.py: the output loop lays a carried way as the viaducts are (split_by_elevation on the deck's heights): deck
  records kind 1 on fill / 0 open (node `fill`, else under wallBelow over the ground), ground parts either side;
  `laid_heights` gives traffic.py the deck's heights; ways-baked.json `bridges` = the drawn bridges it lifted (stable
  JSON by id).
- tools/vite.world.ts bake: drawn bridges that differ from ways-baked.json's start the roads stage and owe plots, walls,
  traffic; src/editor/bake.ts `bridgesOwed`, bridgePaths module `saved()` starts the bake on Save (dev server).
- Test (run root `<scratch>/runs/bp1`, world.json copy with a 180 m bridge along Abelemkpe Road, way 20911514, up to
  5.4 m): roads stage 328 s, "carries way 20911514 for 179 m"; 3 deck records (fill 38 m, open 97 m, fill 40 m) within
  -0.09/+0.09 m of the deck; traffic 253 s; view `?data=bp1` with the bridge added in memory: every car on it at the
  deck's height (within 0.03 m) and on the drawn surface (0.00 m), up to 5.3 m over the ground; the road's surface on
  the ground gone under it. The run also differed at the Flowerpot and Circle (the interchanges session's designs in
  the tree, not live): a bake from the tree publishes them too. View folder deleted after.

### Open

- Not run end to end on live data: an editor Save with a drawn bridge starts the real bake (roads stage on the shared
  tree's pipeline: other sessions' unpublished designs go live with it). Cars take edited heights after a
  reload (the sim's profiles are cached). Game collision of an edited bridge until its chunk reloads: not checked.
- The 1.36 m step and the two small hanging ends above are data to fix by hand in the editor.
- Uncommitted. An editor tab opened before the seed would drop `bridges` on Save: reload editors first.

## 13 Nov 2026: Kobina's test of the bridges, fixed

His list (12 Nov, late, with six pictures; "the work you did previously on medium effort left much to be desired"):
deleting a bridge left it; moving nodes was hard (default horizontal, Ctrl/⌘ vertical); hanging piers; no merging of
bridges; retaining walls by picking nodes, their settings when a node of one is picked, grouted riprap with depth and a
normal map instead of the striped stone pitching, a stone pitching slope, a slope's gradient, the slope grass's outline
on the ground, the gap between a grass slope and the abutment; pier cap settings; the road's own settings on the bridge
with its width the road's; better panel groupings; Ctrl/⌘+Shift −/+ in Properties; the heat while editing.

### What was wrong, what is now

- **Delete.** With bridges on, the road chunks drew any old deck no bridge lay on, so a deleted bridge's old deck came
  back. Now none of the old decks of kinds 0/1 is drawn while bridges are on (src/gen/roads.ts `deckOut`; the claim test
  is gone), except under a footbridge's kit zone, and the collision keeps those (withoutZones now flags COLLIDE).
- **The "nasty thing" (picture 3)** was the old footway decks (classes 15-19, which the seed had left out): footway ramps
  on fill by the Achimota overhead at the Odaw. `bridgeseed.py` now seeds footways too: 130 footway bridges (those under
  footbridge kits, 126, and those on a road bridge, 17, left out); 724 bridges in all, 654 retaining walls.
- **Heat while editing.** Three causes, all fixed:
  1. Opening the editor marked every bridge whose record differed from the file in key order or a default name as
     changed: 312 unnamed "Bridge"s and then all 724 were sent to the workers and their road chunks rebuilt on every
     editor open. Records are now compared with sorted keys and written in the seed's order with their name; all 724
     round-trip exactly, nothing is sent at open.
  2. Each step of a drag (every 120 ms) sent all bridges to every worker (joined + stations of all of them) and rebuilt
     every road chunk under the bridge (86-160 ms a job). Now a step sends that bridge alone (`BridgeUpdate` put/drop;
     `BridgeSet` re-joins it and the bridges whose ends lie where it was or is), and a bridge, from its first change, is
     built apart from the road chunks by a new streamed layer `bridges` (src/stream/layers.ts bridgeLayer, meshes named
     roads_br_*, radius 0 until something is apart: src/bridges/editing.ts). Measured in the pane: bridges-layer jobs
     7.3 ms a chunk against 157.6 ms for the road jobs in the same session; ten changes in 0.5 s were 5 sends of one bridge
     each, 8 bridges apart (the one and those joined to it).
  3. The editor's index was rebuilt from all bridges after each send; now kept per bridge (`BridgeIndex.put/drop`).
- **Node moves.** A drag moves a node on its level (as before); Ctrl/⌘ and a drag raises or lowers it and the picked
  nodes (draw.ts `verticalDrag`, handlePress `vertical`); a Ctrl/⌘ click still toggles it. Alt is gone. Recorded in
  CLAUDE.md "Editor input". Checked with pointer events: Ctrl-drag +2.47 m, x/y kept; plain drag moved x/y, z kept.
- **Merge.** Ctrl/⌘-click picks more bridges (checked); Merge joins those that run on end to end (ends within 1 m one
  node, up to 60 m joined straight, each turned as needed with its left and right; side-by-side carriageways refused),
  the first picked's settings, walls renumbered (src/editor/modules/bridgePaths.tsx planMerge on `accraMergePlanners`).
- **Piers.** Each column stands on the lowest ground under its footprint and footing, or an open drain's floor where it is
  in one (src/gen/lines.ts `drainFloorAt`, the drain's section rule); no pier where a fill meets an open span.
- **Pier caps.** `capStyle` flared / square block / none, height, width along, reach, a flared cap's lip, bearing
  plinths; each shape's default when the shape is chosen (portal: box; hammerhead: flared).
- **Retaining walls** are objects: `walls` on the bridge, `wall` on the node a stretch starts at. Pick 2+ nodes → Add
  retaining wall (in the look of the wall it meets, else the bridge's "New walls look"); a picked node's band shows its
  wall: each side Wall: precast panels / cast concrete / grouted riprap, Slope: grass / stone pitching; the slope's
  gradient (1 in 0.5-4), a wall's lean and coping, the riprap's stone size and how far they stand out. Walls where low
  (a height) puts walls under the open stretches below it. A slope's end is closed where it meets an open span (the
  abutment's face now follows the fill's section out to the slopes' toes; it was also wound backwards, culled from the
  open side) and where it meets a wall of another kind.
- **Grouted riprap** (L.riprap, layer 16, road shader): warped Voronoi stones (rounded, irregular, a tone each, granite
  speckle, the odd brown or dark stone), cement grout of varying width, pillow normals (flat crowns, steep rims), on High
  and Ultra in the face's own coordinates (vertex road coords: metres along and down) with one step of offset mapping;
  Low and Medium on the face's axes, no offset. Stone pitching drawn in the face's coordinates too (no more stripes on an
  upright face).
- **The road on the bridge** is the road's own cross-section: carriageway (lanes, width, one way, surface), markings
  (centre line by width / none / dashed / solid, lane lines, edge lines), each side's shoulder, drain (covered slabs with
  gratings every 8 m, or an open channel), kerb (plain or painted, the city's kerbstones by road coords) and footway
  (concrete or pavers), street lights. The deck is as wide as the road (`extentsOf`: left and right separately); rails,
  girders, piers, walls and lamps follow. In Properties under one amber-headed "Road" group (GroupItem `hue`).
- **Properties** groups: picked nodes (Height, Retaining wall, Pier, Stretch after it), Road, Bridge (Line, Deck, Guard
  rails, Ends), Piers (Where, the bridge's pier: Column, Cap, Footing), Retaining walls (its walls, Where it is low, New
  walls look). Ctrl/⌘+Shift+− shuts every band in Properties, +Shift++ opens them (controls.tsx setPanelGroupsOpen,
  Inspector onKeyDown); checked.
- **Slope grass outline** (picture 2): road grass patches traced from turf triangles keep those triangles' heights; the
  outline is drawn, picked and dragged on them (grassPatches.ts surfaceOf, grass.tsx outline `heightAt`); checked: every
  ring point on the slope's surface (top edge 21-27 m where the ground is 18-21 m).
- Pipeline: bridgepaths.py takes a drawn bridge's whole road width and its walls for fill.

### Checks (13 Nov, :5173, my own tabs)

- Delete of a footway ramp: gone, nothing old in its place; undo brings it back.
- Achimota with sides, riprap, grass slope (gradient 2), pitching, box caps: drawn as set (pictures in the session, not
  kept). The abutment face closes the grass slope.
- Cars (sinkcheck measure in the page, High): ako 71 cars -0.03/+0.11, harbour 93 -0.08/+0.06, tq 11 -0.07/+0.09;
  achimota 55 cars, one 1.96 m under a deck at -1071,1136 (a ramp, city-172921792, runs under the edge of
  city-173184985 1.9 m higher: seed data, heights unchanged from the 12 Nov seed); circle 47, one 1.63 m under something
  at 462,-4294 that is no bridge of these (a landmark or kit mesh).
- Low preset compiles (no console errors).

### Perf

Not measured as a frame yet: Kobina's order was "do everything, look for ways to improve perf, I'll test, then you
measure last". Measured so far: an edit step's worker cost (above). The game outside the editor builds bridges in the
road chunks as before; new geometry in play: 130 footway bridges (they replace the old footway decks), closed slope ends,
bearing plinths (2-4 small boxes a capped pier). The bridges layer and its draws exist only while a bridge has been
changed in this session.

### Open

- The frame measure (before/after, same build) after Kobina's test.
- The Achimota ramp under its main deck's edge (above); the 1.36 m step at 254,-2401.
- Deleting a city bridge removes it from the picture; the traffic still drives where it was (traffic.bin) until a bake
  takes the way's deck out (not built).
- Uncommitted.

## 13 Nov 2026, later: rails, ends, the road tool's road, the deck slider

Kobina (with a picture of a ramp end): "don't measure yet. let's fix the guard rails. the top of a bridge joining another
should remove the rails where they intersect. also I should be able to manage rails like retaining walls. slight changes
on the deck level slider changes the bridge shape dramatically. fix it and make it a scrubby slider ... the bridge ends
end poorly in a broken mess ... why is the kerb and foot way setting for both sides only. why is the pavement material
only 2. did you check the drawn hand drawn road tool and it's options? i see no side walk controls and bus stop
settings. look at the roads tool."

- **The road on a bridge is a drawn road's data** (src/bridges/road.ts): Clay's class, lanes, lane width, shoulder, one
  way (resolveRoadProfile), the city look (src/roads/look.ts: material incl. block paving, wear, traffic, paint, details,
  median island), the sides (src/roads/sides.ts: per side kerb in its section/height/paint/gutter, footway in any of the
  six pavings with its pavers' pattern/colours/tone, drain of any kind, verge; their order), Clay's furniture (raised
  median, bus stops at nodes with their bays and shelter). world.json `bridges[].road`; on the entity its keys sit at the
  top of the data, so the Road tool's own bands (roadLookItems, roadSidesItems: Right & Left, Right, Left) drive it.
  Width = lanes × lane width + median + shoulders + each side. Older records' settings (width, lanes, oneway, surface)
  read as a road (roadFromSettings); the seed now writes `road`.
- Build (src/bridges/build.ts): carriageway with the road-wear coordinates (wheel paths, cracks on High/Ultra), shoulders
  and bays off-axis, median island with kerbs, each side's bands with faces at every step, kerbstones in road coords
  (painted blocks by the shader) or plain, drains let into the deck (U, V, storm, slabs), verge (no trees on a deck),
  bus bays pushing the kerb into the footway (as deep as it leaves 0.6 m), shelters behind them (steel posts, roof,
  screen, bench). Markings by the road's class (double solid on an arterial, none on a track) unless set, paint faded by
  the look's paint. A stretch at the ground where a city road lies is left to the road (no slab, no patch on the road).
- **Guard rails as objects**: `rails` on the bridge, `rl`/`rr` on the node a stretch starts at (the bridge's otherwise;
  older noL/noR read as none). Node band "Guard rails": left and right, the bridge's or their own (kind, height, posts);
  bridge band lists them (pick nodes, ✕). Posts of W-beams and railings every `posts` metres.
- **Rails where decks join**: taken off where the point just outside a rail lies on another deck or within 0.3 m of it
  (was: inside it by 5 cm). **T-junctions**: a deck whose end lies on another's side gives way whatever the widths
  (`endsOn`), is cut at the other's edge (`trimAt`: a station moved to the crossing, its height the other deck's, the
  rest hidden, no end face). Seen at Ring Road West (-1242,-5786): the stub that lay on the loop ramp as a slab now ends
  at its edge.
- **Joints end to end** (`join0`/`join1` from resolve): a fill meeting an open deck closed by a face; walls of different
  widths joined by a wall between their ends; a slope meeting a wall closed; rails joined by a piece of the first's
  rail across. Fill walls' feet go 0.5 m into the ground at each station and half way between.
- **Deck level**: was a slider whose ±20 m range followed the value while it was dragged (each move moved the range);
  now scrub fields (Kobina's ScrubField) on a range from the ground under the node (−10..+60 m, over the ground −5..60),
  1 cm a pixel on the label. Most of the bridge's numbers are scrub fields now.
- Editor: bus stops follow their nodes when nodes go in or out; merge keeps rails and every bridge's stops; turn round
  swaps sides, rails and stops.

### Checks (13 Nov, my own pane tabs)

- All 721 records round-trip exactly; nothing marked changed at editor open.
- Road tool's side switches on a bridge (Curb, Footway): deck widened, kerb + 2.4 m pavers drawn; painted yellow kerb,
  concrete footway, U drain; bus bay into the left footway; worn asphalt with wheel tracks on the deck.
- Ring Road West stub: trimmed at the loop ramp's edge (pictures in the session, not kept).
- Builder run in the page over all 360 bridge chunks: no error. Edits: bridge jobs 8.8 ms mean; road jobs ~106 ms.
- Not checked: Low/Medium look of the new sides (no road wear there: plain kerbs, axis-free asphalt).

### Data

world.json re-seeded with `road` records (backups in the scratchpad: world.json.before-reseed3 = Kobina's 00:44 save).
Kobina had deleted three Achimota footway ramps (613145857, 613145858, 1429868908) and saved at 00:44; the re-seed put
them back and they were taken out again: the set of bridges is his. **Before re-seeding, diff world.json against the
last seed: he saves edits while I work.**

### Dust (13 Nov 2026)

Kobina: "now there is so much dust but not a way to control the dust amount. the edge dust toggle does nothing as well".
- The bridge decks gave the wear shader the distance to the edge as the fourth road coordinate, which it takes as the
  inset of the real edge from the lanes' (the drawn roads pass -shoulder): the edge was everywhere, edge dust over the
  whole deck. Now -shoulder, as the drawn roads.
- RoadLook `dustAmount` (0 none .. 1 the city's .. 2 twice), a "Dust" slider by the "Edge dust" switch in the road
  look (drawn roads and bridges). Both reach the shader on top of the fourth coordinate (cityMesh.ts `dustCode`: 64 ×
  (1 + eighths + 32 if edge dust off)); WEAR_MAIN decodes it (only above 32: the city's own roads unchanged), scales the
  dust by the amount and drops the edge drifts when the switch is off. The drawn roads' bays, pads and footways of
  asphalt carry it too (Paint `flag`).
- Checked in the pane on the Achimota deck: vertex codes 1088 / 2112 / 576 as set; amount 2 brown streaks between the
  wheel tracks, amount 0 with edge dust off a clean deck. The road-wear shader is High and Ultra only: on Low and Medium
  a bridge has no dust either way (drawn roads keep their dust decals, which the switch already governed).
