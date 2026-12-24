# The railways upgrade (from 10 Dec 2026)

Kobina, 10 Dec 2026: "our railways tracks and sleepers look basic and the ballast look darker than it should. where it
meets's roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built. no
train stations ... the current one is great for mid maybe. but not high and ultra. AAA is the goal. our train is also
good for a start but too basic ... we need a way for the player to drive it ... list everything that will be needed
out and let's kill it when the machine is free". Then: "start the railsways work".

The research, the decisions and the order of the work: `docs/research/railways/` (README first). This log is what was
built, how to run it, and what was measured.

## Step 1, the data (10 Dec)

- **The gauge** (`pipeline/accra_pipeline/roads.py` `gauge_m`): OSM's gauge went through `parse_length`, which refuses
  anything over 700 as a length, so the 1,435 mm line was drawn at 1,067 mm under a standard-gauge train. Live since the
  editor's bake of 10 Dec 11:58 (POST `/__bake` on :5173; 16 road packs swapped, all on the new line's columns).
- **The new line's stations** (`pipeline/accra_pipeline/rail_routes.py` `STATIONS_ADD`, `STATIONS_DROP`): our 6 Oct
  extract has Ashaiman and Afienya missing (the towns' centres stood in, 0.7 and 1.5 km off) and Tema Fishing Harbour
  still in (deleted in live OSM). The route now ends at Afienya station; stops Tema Harbour, Community 1, Ashaiman,
  Afienya. Run: `cd pipeline && uv run python -m accra_pipeline.rail_routes`.
- **Every track** (`pipeline/accra_pipeline/rail_track.py`, new; `public/data/v1/rail/track.json`, 367 kB, 15 kB
  gzipped): the lines the roads stage draws, chained through two-way nodes (82 ways -> 34 lines, 117.6 km), a sample
  every 2 m, the formation where the track is up, the gauge, the kind per stretch, the heads' polish and the old
  line's sleeper mix. Run: `cd pipeline && uv run python -m accra_pipeline.rail_track` (25 s).
  - The kind: 0 new (58.4 km); 1 old and open (26.4 km); 2 old and buried (32.9 km), where commercial or market land is
    within 30 m, or 3 buildings' centres within 12 m over 100 m (both spread 30 m), or a level crossing within 20 m.
    Checked on the three Street View spots of `01-track.md`: Circle buried, the Dzorwulu crossing buried, Dzorwulu to
    Airport Residential open. Building density alone did not separate them (25 to 33 % of the land built on within
    30 m at all three); commercial land did (8.5 m and 52 m at the two buried, 311 m at the open).

## Step 2, the ballast colour (10 Dec)

`src/render/roadMaterial.ts` layer 10: gain 2.5 and a warm tint (`FLAT[10]`, `TINT[10]`, `GAIN[10]`), from sRGB 79 to
about 122 to 160 as the photos n01, n08, c03 show. Seen in the game on 10 Dec (`docs/screens/look/stone-game-on1/`
new_track, old_track2): the top now mid grey. Still to check: the dark band down the new line's shoulder in new_track.

## Step 3, the track on High and Ultra (started 10 Dec)

`src/rail/track.ts` (new), `Quality.track`, `trackNear`, `trackMid`, `trackFar` (High 1/40/150/250, Ultra
1/60/250/400; Low and Medium 0: the road detail's merged sleepers and box rails as before):

- The track's samples in a float texture, a row of 256 texels for each 480 m stretch with its own origin (small numbers
  in the shader); a row's heights taken the first time a piece in it comes into range (the formation where up, else
  `terrain.drawnAt`, the triangles the ballast is laid on) and copied into the texture on the GPU.
- A piece is one model in its own frame, bent along the line in the vertex shader (Catmull-Rom through the samples);
  an instance is a piece's place (its row, its start, its line's look). New line: 9.6 m, sixteen 2.6 m concrete
  sleepers with pads, shoulders and e-clips, 60E1 rails welded. Old line: one 18.288 m rail length of BS 80A each side
  with a fishplated joint in the middle (four bolts, a 6 mm gap), 26 sleepers, each steel or hardwood or gone by its
  hash and the line's mix, a little out of square.
- Levels by the piece's distance: detailed (trackNear), simple sleepers and rails (trackMid), rails (trackFar).
- One material and program (`rail-track`), the look per part in the fragment shader (polished band by the line's
  `band`, rust, concrete, hardwood grain faded by its size on screen, steel); the wear noise texture shared with the
  roads (`src/render/wearNoise.ts` now makes it once: the three road materials had made one each while main.ts counted
  one).
- With it on, the road worker leaves its merged sleepers and rails out (`setTrackModelled`, gen.worker init `track`).
- The ballast's top came down from 0.33 to 0.30 m over the ground on every preset, so the sleepers stand 3 to 8 cm
  proud as the photos show (`src/gen/roads.ts` BALLAST).
- The trains now stand on `terrain.drawnAt` (the ground the ballast and the rails lie on), not the smooth heightAt.

### What the first look showed, and what was done (10 Dec; `docs/screens/look/stone-game-track1..4/`)

Shots: `node tools/stone/game.mjs shots <tag> '' <views> --preset=high` (views new_close, new_along, new_side, new_far,
new_down25/60/150, new_oblique30, open_close, open_along, open_down25, open_oblique30, buried_close, circle_along,
old_track2).

- **The rails were wavy**, an S every 10 to 20 m: the samples were stored to the decimetre, 5 cm of noise every 2 m,
  and OSM's lines are straight between nodes. Now the pipeline smooths each line (a Gaussian, sigma 6 m, ends kept)
  and stores centimetres (`rail_track.py` `smoothed`, version 2 of the file, 480 kB raw).
- **Sleepers lay on the asphalt at level crossings**, the rails 0.5 m over the road. The roads stage leaves the
  railway out there (`roads.py`, the rails less the roads grown 0.5 m); the file now carries those stretches ("x", m
  along; found every 0.25 m against the stage's own rail lines and the lifted ones), the texture carries how far each
  sample is into one, and the shader drops a sleeper within 0.3 m of one and a rail's length whose middle is in one.
  117 such stretches; 25.6 km of the new line beyond the roads stage's area has no pieces at all. The crossing itself
  (panels, ramps, signs) is D5.
- **The new line's sleepers**: white, and their middles under the ballast. Now pale grey (0x98948c) with mottling,
  pores held until a pixel is 12 mm, grime along the edges and the ends, rust round the seats; the middle 1.2 cm low,
  not 3.
- **Steel that read black or navy**: the scene's environment is the sky alone, so metalness 0.45 to 1 reflected a sky
  darker than the sunlit ballast. The running band is now half metal (0.6, roughness 0.35, light grey), the rust,
  shoulders, clips, keys and plates all but dielectric.
- **The fastenings** were black lumps with a rod sticking out: now a cast shoulder 3.5 cm high, grey iron, and an
  e-clip bent as the photos show (centre leg into the shoulder along the rail, front arch, toe on an insulator on the
  foot, heel arm back), dark blue-grey.
- **A row of bright dashes** along the far rail from 16 to 19 degrees above: the head's sloped underside, facing down
  and lit by the ground, seen edge on. Not AO (`ao:0` kept them); the simple model had none. The underside is level
  now, as the simple one's.
- **The old line**: sleepers 7.7 cm proud of the ballast where c03 shows them nearly flush. The ballast is now 0.345 m
  high under Cape gauge (0.30 under standard; `roads.ts` BALLAST.topCape, by the line's gauge). Hardwood greyer, with
  a grain that bends a few times over the sleeper and a few dark checks (a first try bent it every 7 cm: a printed
  wave); steel darker rust-brown.

Still wrong or not done, seen in the shots:

- The ballast's shoulder facing away from the sun is much darker than its top (34 degree slope; it is the road
  worker's ballast, as before).
- At Circle the rails stop at the ballast's end and the road runs across with no rails in it (D5).
- A 300 m stretch of line 1 at (731, -768) and others of 40 to 132 m are left out by the roads stage: to look at with
  D5.
- The trains follow `routes.json` (decimetres, not smoothed): they may sit a few centimetres off the smoothed rails.
- The buried look (earth up to the sleeper tops, litter: c01, c05), points, the painted far track, the rails' shadows.

### Off the main thread (10 Dec)

The first build picked the pieces and took each row's heights (`terrain.drawnAt`, 256 a row, up to three rows a frame)
on the main thread. Kobina's standing rule is a system's work entirely off it (memory: main-thread-is-for-webgl-only),
so before measuring:

- `src/rail/trackPick.ts`: the file's layout (rows, pieces, the 64 m cells), the pick round the camera and a row's
  fill, with no three.js.
- `src/workers/track.worker.ts`: its own `TerrainSampler` (one more copy of the terrain: terrain.bin is 2.9 MB, and the
  street-life, structures, placement and chunk workers each hold one) and its own `RoadBed`, fed every road chunk's
  ground laid flat as the page gets it (`main.ts` trackBed, and those that came before the track at its start). A
  pick: when the camera has moved 4 m, one at a time. Rows a pick needs go with it; rows already sent are filled again
  when a road chunk's ground changes under them (box test, then the row).
- The page (`src/rail/track.ts`): swaps the worker's arrays into the instance attributes (each CAP x 4 floats, as the
  attributes' own, so three sends them with bufferSubData over the used range) and sends the arrays they replace back
  with the next camera, so after the first pick no array is made on either side; a row's bytes go to texSubImage
  through a one-row DataTexture whose data is a view of the worker's bytes.
- Not followed yet: the editor's sculpting and the sea-bed edits change the page's terrain, not the worker's: the
  track under a sculpt edit keeps its old heights until the page is reloaded.
- The pick and the fill are TypeScript in the worker, not Rust: both are bounded by the preset's range (the cells
  within trackFar, 256 samples a row), not by the city. If the worker's time a pick shows up, it moves to Rust.

Measured (11 Dec, 00:00 to 00:24): `node tools/stone/game.mjs bench 'track:0|track:1' new_along,new_close,open_along,
circle_along,new_oblique30,none_street --rounds=5 --preset=high|ultra`, M3 Pro, Chromium, 1920 x 1080, uncapped, the
median of 5 interleaved rounds of 240 frames, one page a variant; no other browser running (the load of 4 to 12 was
the game's own workers; a run on 10 Dec, 22:19 to 22:59, with a second browser and another session's profiler going,
was thrown away). track:0 is Low and Medium's track (merged rails and sleepers in the road's detail):

| View | High off -> on | Ultra off -> on |
|---|---|---|
| new_along (the new line, walker's eye along it) | 11.16 -> 9.11 (-2.05) | 22.64 -> 20.96 (-1.68) |
| new_close (standing on it, looking down) | 11.39 -> 10.16 (-1.22) | 23.90 -> 22.74 (-1.16) |
| open_along (the old line, open) | 13.46 -> 12.39 (-1.08) | 27.94 -> 26.83 (-1.11) |
| circle_along (the old line, buried, Circle) | 10.68 -> 10.55 (-0.13) | 21.27 -> 20.83 (-0.43) |
| new_oblique30 | 9.57 -> 9.34 (-0.23) | 14.41 -> 14.53 (+0.12) |
| none_street (no track in view: the zero check) | 11.74 -> 11.53 (-0.21) | 21.21 -> 21.73 (+0.51) |

The modelled track costs less than the track it replaces wherever the track fills the view, by 1 to 2 ms. Ultra's
zero check is off by half a millisecond (its last round drew 443 and 650 draws with no track piece drawn: the two
pages had streamed differently), so Ultra's numbers are good to about 0.5 ms. The frame at these street poses on High
(9 to 13 ms) is over High's 7 ms gate before the track: the frame's known cost at 1080p (frame-bisect, 4 Dec), not
this work's. Not measured: Medium (track is off there), the bench flight.

### Level crossings (D5, 10 Dec)

Kobina: "where it meet's roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc)
isn't built". Before: every crossing was a gap in the track. The roads stage cut the railway 0.5 m short of each road
(roads.py, rails under `roads.buffer(0.5)`), so the ballast ended square at the kerb, no rails crossed, and at some the
ballast and sleepers ran through the sidewalk band (shots: docs/screens/look/stone-game-xing0/, High).

- Pipeline (`rail_track.py`, `crossing`, `finish_and_kind`): each gap where a road on the ground crosses becomes a
  crossing (90; 65 on a mapped OSM level_crossing node): the highest road of those at grade crossing the gap; its
  extent along the track from the roads stage's own surfaces, sidewalks and shoulders at that point (none, no
  crossing); the track's line across it at 1 m; the finish (blocks 55 on the Tema branch and the new line, timber 22
  and tar 6 on the old line, earth 7 on unpaved roads); the kind (flagman 16 on main roads, barrier 5 at the Tema port,
  informal 69). `public/data/v1/rail/crossings.json` (34 kB). The gaps are taken out of track.json's "x", so the
  modelled track runs through.
- Game (`src/rail/crossings.ts`; `layCrossing` in `src/gen/roads.ts`): a table across the road in the street detail's
  mesh, so in the game's collision too: the panel at the rails' heads (0.504 m over the road), the heads' strips
  (0.507, under the modelled rails on High and Ultra, the rails themselves on Low and Medium), a flangeway inside each
  rail (65 x 45 mm), a check rail beyond it on paving, 0.6 m of panel outside each rail, a 1 in 10 ramp square to the
  track each side (about 5 m). Skewed roads keep the road's own edges: the rows shift along the track by the skew. Tar
  crossings get mud troughs along the rails; earth ones laterite throughout.
- Timber: a procedural layer (17) in the road shader, boards along the track on the old concrete scan's grain.
- Street life (`sim.worker.ts`): road and sidewalk heights take `Crossings.liftAt` on top of the drawn ground.
- `Quality.railCrossings`: 1 on every preset (gameplay), 0 = the old flat road.
- First look (xing1, High): the tables stood as slabs with upright ends on the ground, walkers sank into them (the
  street sim takes its heights every 4 m along a road), and against the reference pictures the whole idea was wrong in
  town: at Dzorwulu (L39) and Circle the road runs flat over the rails (my own research, 02-level-crossings.md 2.1 and
  README D5, said so: "the road stays flat and the track comes down to it in town"). Changed:
  - the ends of a table are earth banks (1 in 1.5) running out along the track, not walls;
  - the street sim: sections through a crossing take their heights every metre (`graph.rs` PSTEP_FINE, `set_fine`; at
    most 1,300 stations, inside the host's batch of 4,000 points) and keep their edges' samples (no CROSS_MAX there);
  - `sink` per crossing (rail_track.py: 1 on the Cape-gauge lines, 55 crossings; 0 on the new line, 35): at a sunk
    crossing the track comes down to the road over 20 m (`Crossings.dropAt`, smoothstep, 3 m each side of its middle),
    in the modelled track's worker, the ballast and Low's merged rails (their points every 2 m near it: `nearDrops`) and
    the trains; the panel is 12 mm over the road, the heads 18 mm; grooves and troughs kept just over the road. The
    new line keeps the table (0.504 m, 1 in 10 ramps), as its track stands on a full ballast bank.
- Second look (xing3, High 52 views and Low 12, with the side views of the descent): the track comes down cleanly and
  the walkers stand on the tables, but:
  - roadside drains ran on through the track: the timber and the sleepers hung over the open channel at L4 and L3, and
    the drain's water showed between the rails at L49. Now a drain stops either side of a crossing's track, its ends
    capped as at its own ends (a culvert under the track): `Crossings.across` (the stretches of a line within the
    table's reach and the drain's half width plus 0.3 m, square to the track), `clearOfRails` in roads.ts, for the
    city's drains and those drawn in the editor, open, slab-covered (new `ends` argument of `coveredDrain`: its slabs
    stop short and are capped there) and ditches;
  - near a sunk crossing the ballast went under the ground with the track, leaving the rails on bare earth for 12 m and
    the bank coming back out as a grey wedge. Its top is now held at the ground (2 cm up, the rails' heads at least
    3.5 cm over it) until the bank comes out again: the Dzorwulu picture's stones at grade round rails a few cm proud
    (Circle's "rails sunk in packed red earth, ballast mostly buried" is the same);
  - the new line's tables had orange laterite banks at their ends on the sand: now the track's own ballast.
- Third look (xing5, High): the strip of stones stopped 8 m short of the road (its hold left out where the track is
  down by more than 3.3 cm under the rails' heads, i.e. the whole sidewalk band and 2.6 m past it): held now to 1.2 cm
  under the heads (6 mm over the ground) up to the panel's edge, and left out under the panel itself (6 mm apart). From
  the Dzorwulu picture's spot (views xL39_ref*): the rails flush in the road, stones at grade beyond as in the picture;
  the picture's packed earth over the stones is not drawn (the buried look, still to come). Tiling straight down from
  25, 60 and 150 m and at 30 m oblique over the timber (L4) and the blocks (L49): no repeat seen. The new line's
  tables on Aflao Road (views xA79_*): a van sat on the panel; a patch of earth (a road decal) showed on the table's
  ramp: the road's decals (`Decals.lift`, `onTables`) now take the table's height within 0.3 m of the ground.
- Fourth look (xing6, xing7): what else ran over the rails. On Aflao Road the guardrails along the road and in the
  median crossed the track; at L4 the kerbs on both sides of the road ran on over it, 15 cm over the rails, and once
  they were broken a raised sidewalk was found crossing the track 13 cm up (its face black in the kerb's gap). Now,
  with the drains: guardrails and jersey barriers (`clearOfRails`, 0.4 m), kerbs (`kerbAlong`, its ends capped and
  its inlets kept) and the city's raised sidewalks (the crossings' strips of track as cut areas, `crossingAreas`, so
  they stop at the track and are faced there) stop either side of a crossing's track. The strip (`Crossings.strip`:
  the road's extent along the track and 3 m past its skewed edges, the ramps' feet and 5 cm across) goes to the street
  sim too (`set_fine` now ten numbers a crossing; `Graph::kerb_keep`): a walker on it stands on the panel, not at a
  sidewalk's height over it (ped.rs, the three places the sidewalk's height is added). Sim rebuilt (611 KB), again
  with the other sessions' uncommitted Rust in the tree.
- Fifth look (xing8, xing9): the median guard rail on Aflao Road still crossed the track between its two tables. It
  is not one of the roads' guardrails but one of the median walls the plots stage bakes (steel guard rail, wall type
  10), drawn and made solid by src/gen/walls.ts. Every wall now stops either side of a crossing's track
  (`Crossings.onTrack`, the reach D and 0.4 m, anywhere along the crossing's 60 m of line; gen.worker.ts `wallCutsAt`
  adds it to the walls' cut in both the drawn and the collision builds, on every preset). With the sidewalks gone from
  over the track a gap showed at L3 (and wherever a crossing has sidewalks): the roads stage ends the railway's lines
  short of the roads and their sidewalks, so the rails ran over about 4 m of bare earth to the crossing. Each ballast
  line's own end (not a chunk border) that stops short of a crossing's table on its track is now carried on along the
  crossing's line to the table's skewed edge (`Crossings.reachTable`, roads.ts `toTables`, within 15 m).
- Sixth look (xing10, xing11, dbg shots): the carry above did nothing at L3. A probe (scratchpad l3probe.ts) showed
  the railway's lines already end exactly at the tables' ends (the roads stage cuts them there); the gap was the
  bank's last section lying on the table's end, inside the lift zone, where a sunk crossing's ballast is under the
  ground, so the bank only came up out of it 2 m on. `reachTable` now gives the point just clear of the table's end
  (half its skew over the crest and 3 cm), and `toTables` carries a line on to it or draws its end back to it. Seen
  straight down from 6 m under the overhead (xL3_top6): the stones run to the panel. The sidewalks' cut was 0.43 m
  narrower each side than the kerbs' (`strip` was D + 0.05, the kerbs D + KERB_W + 0.3): a sidewalk ran on 1 to 2 m
  past its kerb's end, its dark side face to the road (L4). `strip` is now D + 0.48: sidewalk and kerb end together
  (xL4_top10, High and Low). The sidewalks' side faces (concreteOld, [200,196,190]) read very dark in shade wherever
  they show; that is the city's sidewalk face as it was, not changed here.

#### The street stops for the trains (10 Dec, late)

- The street's cars drove through the passing trains at every crossing: the trains run on a timetable from the scene's
  clock and nothing in the street simulation knew of them. Now:
  - `src/rail/timetable.ts` (new, no three.js): the trains' timetable moved out of `src/rail/trains.ts` unchanged
    (checked: the joint's place the same to 1e-11 m over 20,000 s, scratchpad ttcheck.ts), and `shutAt`: a crossing
    is shut from `warn` seconds before the train's nose reaches it until its tail is 2 m clear (the train's sweep from
    now to `warn` s on, the train's half-length and 2 m either side). `warn` is each crossing's own, 45 to 60 s
    (02-level-crossings.md 3: the flagman stops the road about a minute before).
    **Fixed 12 Dec** (found in the flagman's look check at Beach Road): the window was measured from the crossing's
    middle alone, so a wide or skewed road opened with the train's tail still on its far half (crossing 29, Beach
    Road, is 28 m along the track: the back 12 m of road was under the train when the cars and walkers were let go;
    crossing 5, 10 m: 3 m). Now `shutAt` takes each crossing's `half` (`crossings.ts`: half the road's extent along
    the track, sidewalks included, from `a`, `b`) and the train must be clear of the road's whole width, 2 m more each
    way. The sim worker, the flagmen and the look tool pass it.
  - `rail_track.py route_at`: each crossing's route (routes.json's index) and its place along it, as the trains count
    it (`route` in crossings.json; null where no train runs: the Nsawam line, the new line past the trains' ends). The
    stage re-run into the scratchpad gave track.json byte for byte and crossings.json the same but for the new field:
    34 crossings on the old line's route, 26 on the new line's, 30 with no train. Over three hours each is shut 2 % of
    the time on the old line (twice in its 95-minute round), 5 % on the new (twice in 35 minutes).
  - The sim worker reads routes.json and computes the flags a quarter second apart on the trains' clock (`railT` in
    the step message: main.ts sNow / 1000, the clock the trains are drawn by), and sends them when one changes
    (`Sim::rail_shut`). The same on every preset, the trains drawn or not (Quality.trains 0 still shuts the roads).
  - `graph.rs mark_rail`: where each section through a crossing meets its track's middle line (with `mark_fine`, so
    again after the street paths' edits), the cars' stop line 6.5 m or more short of the track's middle (the strip's
    half width and 4 m: 5 to 10 m from the nearest rail, the law's 5 to 15 m) along the road at its skew, and the
    strip's edge for walkers. `veh.rs`: a car holds for a shut crossing's line on its edge or the next as for a red
    light (cause signal, so the deadlock breaker leaves it); one over its line goes on. `ped.rs`: a walker whose step
    would take them onto the strip stands at its edge, idle, until it opens.
- Seen in the game (look server, High, timed shots as the trains came: scratchpad xtime/xtime.mjs, shots in
  `docs/screens/look/xtime-l50a/` and `xtime-x2/`): at the Accra-Tema Beach Road crossing (L50, 26 degrees) the cars
  stop on both sides from 15 s before the shut's start, the queue grows to about ten each side, the train crosses at
  520 s, and by 530 s both queues move off; on Aflao Road (the new line's four tables, a dual carriageway and its
  service roads) both carriageways queue and clear the same way; on Numawose Road (L49) cars, a trotro and a police
  bike queue each side and the walkers wait on the pavement. The first pass had the walkers standing at the strip's
  edge, half a metre from the passing train's side: they now wait 2 m further back (`rail_h`: the strip's half width
  and 2 m, at least 4 m from the track's middle). Not seen yet: a car queued over the rails when the road shuts in a
  jam (nothing keeps the crossing clear: the train would pass through it), the motorbikes that slip past the flag,
  the flagman himself (Adam), the booms, the horn.

#### Measured: the crossings (10-11 Dec, 23:42 to 00:50)

`node tools/stone/game.mjs bench 'railCrossings:0|railCrossings:1' xL39_rda,xL4_low,xL50_trk,xL55_low,xL21_rda,
none_street --rounds=7|5 --preset=low|high`, M3 Pro, Chromium, 1920 x 1080, uncapped, interleaved, one page a variant,
no other browser running (the bench of 10 Dec, 22:19 to 22:59, taken beside a second browser and another session's
profiler, was thrown away: its rounds jumped between 9 and 25 ms and its zero check was off by up to 4.5 ms).

| View | Low off -> on (7 rounds) | High off -> on (5 rounds) |
|---|---|---|
| xL39_rda (Dzorwulu, driver's eye) | 2.72 -> 2.72 (0.00) | 9.27 -> 9.21 (-0.05) |
| xL4_low (Avenor, low by the table) | 2.73 -> 2.81 (+0.08) | 12.98 -> 12.80 (-0.18) |
| xL50_trk (Beach Road, on the track 14 m back) | 2.61 -> 2.65 (+0.04) | 9.58 -> 10.27 (+0.69) |
| xL55_low (Tema port, new line) | 2.63 -> 2.64 (+0.01) | 9.38 -> 9.50 (+0.13) |
| xL21_rda (Anyaa-Awoshie Road, 16 degrees) | 2.75 -> 2.73 (-0.03) | 10.78 -> 10.93 (+0.14) |
| none_street (zero check) | 2.77 -> 2.76 (-0.01) | 11.47 -> 11.42 (-0.05) |

Low: nothing measurable (the 1 ms hinted at by the busy run of 10 Dec was the machine). High: one pose costs, and it
held in a second run (4 rounds: xL50_trk +0.58, xL50_low +0.38, xL50_ob from 22 m +0.05): eye level at the Beach
Road crossing (26 degrees, sunk, tar). Not the dirt relief (dirtRelief:0 leaves +0.45 at xL50_trk); with the
modelled track off the gap drops to about +0.15 (noisy rounds). Hidden layer by layer in one page (scratchpad
xtime/layerprof.mjs, 3 rounds): everything 9.55 -> 10.21; with `detail_` hidden 9.52 -> 9.46. So the cost is in the
street detail the crossing adds there, close up: its panel over the road (a second surface over the road's pixels at
a long skewed table) or the ballast held at grade beside it; not split further yet. The street stopping for trains
(sim worker) is in these runs; its cost does not show (the views where no crossing is shut and none_street are flat).
Not measured: Medium, the bench flight, the sim worker's step time on its own.

#### Beach Road: what the table costs, and what was wrong under it (11 Dec)

**Where the +0.6 ms goes.** Split in one page by flattening the street detail's triangles by kind within 22 m of the
table (scratchpad `xtime/partprof.mjs`: A B B A quartets, 4 x 150 frames a variant; a fixed order drifted and gave
-0.45 one run and -0.03 the next). At xL50_trk, crossings on: the whole crossing within 22 m -0.54; the table
(block paving and its concrete strips) -0.33 to -0.42, every quartet negative; the paving alone -0.13; the rails'
metal tops -0.14; the concrete ramps -0.10 to -0.20; the ballast beside it nothing (+0.12, noise). So it is the
table's own drawing: 28 m of paving and thin strips at a 26 degree skew filling the bottom of the screen from the
track. Not overdraw: the road shaders write no depth and discard nothing, so the GPU's hidden-surface removal shades
each pixel once.

**Tried and taken back.** The thin strips (rail heads, grooves, the concrete edge) drawn without the concrete
ground's weathering (a plain layer, 18, in the road shader): 0.07 ms saved (12 pairs, -0.18 to +0.01), and the look
changed: the groove, the check rail and the concrete edge lost their laterite dust and the edge went bright grey.
Reverted whole (roadKinds, roadMaterial, layCrossing).

**What was wrong, found while splitting it** (shots `docs/screens/look/stone-game-xcut/`, `xplane/`, `xplane2/`):

1. The road's own asphalt showed through the paving in jagged patches. The road surface lies 12 mm under the table
   and its depth offset (-1, -4) carries it through at a distance and at grazing angles. Fixed: the road base is cut
   under every sunk table, to the ramps' middle (`crossingTables` in `buildRoadBase`, src/gen/roads.ts).
2. The sleepers' ends and one rail stood up through the paving on half of the table. The first guess (the table's
   far half reading the next chunk's bare terrain) was wrong: the whole table lies in one chunk, and against the
   ground as the terrain draws it (flat on the 7.8 m triangles, not `groundAt`'s bicubic) the table sits exactly
   12 mm proud everywhere, the road exactly on it (scratchpad `xtime/levels.mjs`). The real cause: the modelled track
   is laid level across at its middle's ground while the table and the road follow the terrain's own fall across
   the track, 16 per cent at Beach Road, where the coastal terrain has a pit right under the road (corners 3.09 m and
   4.28 m, 7.8 m apart; the road levelling adds nothing there: it only lays roads flat where the ground already is
   within 10 cm). Across all 54 sunk crossings, measured with each chunk loaded (scratchpad `xtime/xslope.mjs`): the
   low rail stood over the paving by 9.4 cm at Beach Road, 4 to 7 cm at five more (#47, #48, #43, #49, #0), 2 to 4 cm
   at eleven more.
   Fixed as the ground is on a real crossing: regraded level with the rails. `levelCrossings` (src/gen/roads.ts, in
   `bedOf` after `levelChunk`) sets the mesh corners of every cell the table's rectangle overlaps onto one plane,
   level across the track and rising along it (least squares through the bare ground and the grading over the
   table's reach: the same in every worker and chunk), and the ring of cells round them halfway there, so the road
   eases back to its own ground over two cells, not one (with one cell the beach-side kerb at Beach Road came out
   17 to 23 per cent; with the ring 7 to 10). It is the road chunks' levelled-ground tile, so the terrain, the road,
   the table, the track, the trains, the street's wheels and feet and the collision all take it. A chunk's own edge
   corners are left alone (each tile leaves them to the ground). After: all 13 worst crossings level across within
   1 mm. Beach Road's cross-sections before and after are in scratchpad `xtime/roadx.mjs`'s output: the 0.6 to 0.7 m
   pit across the road's middle 5 to 10 m from the crossing is gone; the north-west verge 20 to 30 m out came down up
   to 0.37 m with the ring.
3. A table that reaches over a chunk edge took the next chunk's bare terrain for its far part. Now the detail job
   gives such a table the neighbouring chunks' levelled ground (`bedsAround`; each tile made once a worker by
   `bedOf`). No table measured so far crosses an edge; the guard is for those that do.

Still wrong at Beach Road, not mine to change here: the coastal terrain under the road beyond the crossing (the road
falls 8 per cent across towards the sea 15 to 30 m out, and is not level across anywhere along that stretch).

Then one cut that keeps the look: the ramp was three strips, the first two in one plane; now two strips of the same
shape (`layCrossing`, src/gen/roads.ts).

Measured after all of it (11 Dec, 02:38 to 02:54; `node tools/stone/game.mjs bench 'railCrossings:0|railCrossings:1'
xL50_trk,xL50_low,xL50_ob,none_street`, uncapped, 1920 x 1080, M3 Pro; scratchpad `xb5-high.log`, `xb5-low.log`; load
about 4 to 5 from other sessions, Brave's GPU helper busy. `railCrossings:0` also takes the regrade away):

| View | High off -> on (6 rounds) | before the fixes (xb4) | Low off -> on (4 rounds) |
|---|---|---|---|
| on the track at Beach Road (xL50_trk) | 9.70 -> 9.91 (+0.21) | +0.58 | 2.50 -> 2.60 (+0.10) |
| low at the table's edge (xL50_low) | 9.88 -> 10.16 (+0.29) | +0.38 | 2.63 -> 2.63 (0) |
| oblique from 22 m (xL50_ob) | 15.03 -> 15.07 (+0.04) | +0.05 | 2.68 -> 3.44 (+0.76) |
| a street with no crossing (none_street) | 11.63 -> 11.54 (-0.09) | -0.09 | 2.83 -> 2.66 (-0.17) |

Low's +0.76 at the oblique is all in the terrain's draw (scratchpad `xtime/layerprof.mjs`: hiding the terrain leaves
2.34 either way; hiding the road costs the crossings-off page 0.8 ms and the crossings-on page nothing). The same
programs run in both pages (`xtime/termat.mjs`), and zeroing Beach Road's levelled-ground tile for the terrain in
the same page changes nothing (`xtime/bedab.mjs`). Loading straight to the same pose (`xtime/posesweep.mjs`, 03:06,
another session's Chrome and Brave on the GPU) gave off 2.63, 2.73 and on 2.79, 2.62, and poses a few degrees round it
jumped between 2.6 and 5.0 ms from load to load with the crossings on or off. Queued for a quiet machine: the same
bench (six rounds) and one with the oblique first (scratchpad `benchq4.sh`).

The queued runs (11 Dec, 06:40 to 06:53, scratchpad `benchq4.sh`; nothing else in Chromium, load 2 at the start and
4 to 5.7 during, most of it the bench's own page). Low, six rounds each, crossings off -> on:

| View | first run (`xb6-low.log`) | oblique first (`xb6-lowob.log`) |
|---|---|---|
| oblique from 22 m (xL50_ob) | 4.76 -> 4.84 (+0.08) | 3.51 -> 3.54 (+0.03) |
| on the track (xL50_trk) | 3.98 -> 3.88 (-0.10) | 2.78 -> 2.65 (-0.13) |
| low at the table's edge (xL50_low) | 3.96 -> 4.04 (+0.08) | 2.65 -> 3.50 (+0.85) |
| a street with no crossing (none_street) | 3.50 -> 3.85 (+0.35) | 2.70 -> 2.85 (+0.16) |

The oblique's +0.76 does not come back. The table's edge is not settled: in the second run its first two rounds with
the crossings on were 0.8 ms slower, the next two 0.1 to 0.2, while the first run gave +0.08; the street with no
crossing, which draws nothing of them, moves as much. One more run of those two and the oblique, eight rounds, is
queued (`benchq5.sh`, `xb7-lowedge.log`). The shots taken with them (`stone-game-xplane3/`, against `xplane2/`):
the crossing, the ramps, the kerbs and the regraded verge are the same; what differs is the street's cars and
walkers and other sessions' trees.

The third run (`xb7-lowedge.log`, eight rounds, 06:59): at the table's edge off -> on +0.06 over the six quiet rounds
(2.55 -> 2.61; the median of eight +0.21 takes two disturbed ones), the street with no crossing -0.11, and the
oblique 2.86 -> 3.48 (+0.62): on 3.45 in all eight rounds, off 2.7 in five. Then, at that oblique only (scratchpad
`xtime/revisit.mjs`, `objab.mjs`, Low, 1920 x 1080, uncapped):

- One page a variant, the oblique measured on arrival, after the track, and after a street 3 km off, three rounds:
  with the crossings on 3.27 to 3.45, every time; off 2.63 to 3.30, mostly 2.6 to 2.8. With `?life=0` the same.
- At a quarter of the pixels (`pixelRatioCap:0.5`) both run at 2.0 to 2.4: whatever it is, it is per pixel.
- In the crossings-on page, each object that draws hidden in turn (A B A): hiding the terrain, a road chunk or the
  street detail with the crossing's pieces moves nothing (3.44 -> 3.45), and part way through the run, with nothing
  changed, the frame dropped by itself to 2.75 to 2.95 for a few objects and went back to 3.45. The same flip as the
  off page's, which sits in the fast state more often.

So at that one view on Low, the frame has two states 0.7 ms apart, both with the crossings on and off, and flips
between them with nothing changed; the crossings-on page stays in the slow one. No part of the crossing, the terrain
or the roads carries it. Not found: what tips it (a GPU or driver state is the guess, not shown). Its cost at that
view is up to 0.7 ms of Low's 3.0 ms median gate; at the other views 0.1 or less. Shots on Low at Beach Road, off and
on (`stone-game-xlow0/`, `xlow1/`): nothing of the terrain shows over the road either way.

How far the regrade reaches (scratchpad `xtime/tilemax.mjs`, `xtime/cellmark.mjs`): the ground's mesh is 7.8 m squares
and the table only 3.2 m wide, so the squares under it reach up to about 10 m either side of the track and the ring
round them about 18 m. At Beach Road 42 corners move; the ring lifts the beach side under the road's edge by up to
2 m (corners at x 21227 to 21250, y 422, the coastal terrain's pit there about 4 m under the crossing's plane). In the
oblique view before and after (`stone-game-xcut/xL50_ob.jpg` against `stone-game-xplane2/xL50_ob.jpg`) the beach-side
kerb that dipped by the crossing now runs straight, and the sand beyond it looks the same.

#### The street at a crossing: keeping it clear, and the okadas past the flag (11 Dec)

Kobina: "continue with the crossings while the bench waits". The two street rules left from the first pass, in the
street simulation (the same on every preset):

- **Keeping the crossing clear.** Nothing stopped a car following a slow queue onto the rails; standing there when the
  road shut, the train passed through it. Now a car does not pass a crossing's stop line, shut or open, unless what is
  ahead in its lane (on this edge or the next) leaves room for its whole length beyond the walkers' line on the far side
  (the strip and 2 m), at its own lane's skew (L.I. 2180: not into a crossing it cannot clear). It waits at its line on
  whatever stands or crawls (under 3 m/s) there, as on a junction it cannot leave (cause C_BOX, held by that one, so
  the deadlock breaker follows it). `Graph::rail_next` (wasm/accra-sim/src/graph.rs), the check in `veh.rs` after the
  crossing hold. The research's "some queue over the rails in a jam" is left out: in the game the train does not stop.
- **Okadas past the flag.** The shut flag has a second level: 2 once the train is within 15 s of the crossing or on it
  (`NEAR`, `shutAt` in src/rail/timetable.ts). An okada with boldness over 0.58 (about a third of them: mind.rs
  `nature`, okadas 0.2 bolder) rides past a crossing at 1 and stops at 2 like everyone (`rail_ahead`'s `dash`).
  Walkers still stop at 1.
- A check that reads the street from the sim itself, not from pictures: `Sim::rail_probe` (lib.rs), asked of the sim
  worker with a `railProbe` message (src/npc/layout.ts; src/workers/sim.worker.ts; src/npc/life.ts lets the answer
  through): per crossing its flag and the vehicles over its track (how many, standing, okadas, okadas moving). A walk
  over every vehicle, only when asked. Run by scratchpad `xtime/railcheck.mjs` through the Numawose Road and Beach
  Road closures.
- The sim's wasm went from 630,791 to 634,354 bytes (it also takes whatever the other sessions changed in the crate
  since the last build: `npm run wasm -- sim` builds the whole crate).

### The flagman, in Adam (11 Dec)

Kobina: "start the flagman in Adam", then "i have a high_visibilty_vest_1 model on the external drive, use it
for its assets". Research D5: an Adam person in a reflective vest with a red flag, at the roadside, stepping into
the road 45 to 60 s before a train.

**His vest model** ("/Volumes/Arx 1T/high_visibilty_vest_1.glb": "High visibilty vest 1" by Issa, Sketchfab, CC BY 4.0,
https://sketchfab.com/3d-models/high-visibilty-vest-1-5a75d007bcb64ad29a326669d67a30dc; copied with cp to the
git-ignored `.cache/sources/sketchfab-garments/high_visibilty_vest_1/`). One mesh, 4,362 triangles, one material: a
painted colour map (lime cloth, grey tape, dark edge binding), its roughness and a normal map of wrinkles.

- Through Adam's importer (`tools/human/wardrobe/import.mjs ... --category top.sleeveless --layer outer`, the
  loose, regular and fitted templates; scratch output only) it fits at rest on every body (0.00 % inside) but fails
  the squat on every one: 8 to 10.6 % of it inside the thighs (the gate is 2 %), its long hem sinking in; and strain
  2.2 to 2.5 % past 0.5 (the gate 0.5 %). Its maps fit only its own UVs. Not packed; the gates are not loosened.
- So the vest is made by Bespoke, from what the model measures (`scratchpad flag/measure.py`, `layout2.py`): its cloth
  linear (0.65, 0.70, 0.005), its tape (0.39, 0.39, 0.39), its binding about 0.016; roughness 0.60 cloth, 0.32 tape,
  0.78 binding; tape 5.2 cm wide, the bands' feet 8.8 and 23.2 cm over the hem front and back, straight braces up the
  front and down the back, 11.8 cm from the middle at the chest and 13.6 at the shoulder; a V neck, a front closure
  bound dark.

What was added to Adam (its files are untracked in git; backups of each before the change in scratchpad
`flag/backup/`):

- `src/human/wardrobe/bespoke/parts.ts`: two part kinds. `tape` (TAPE: the bands round the body from the hem along the
  cloth, broken at a placket or a zip; `braces` 'straight' up from the top band over each strap's middle and down the
  back, or 'none'; sewn down along its edges, 0.5 mm thick), and `hemBinding` (the hem bound as the neckline's binding
  is). `blocks.json`: the bodice takes both.
- `tools/human/bespoke/made.mjs`: two fabrics of our own, `hivis_tricot` (a warp knit's 0.9 mm wales of V loops, its
  tile 1.44 cm, roughness 0.6) and `reflective_tape` (a glass-bead grain, 8 mm tile, roughness 0.32), into the library
  (`public/data/v1/npc/fabrics/hivis_tricot`, `reflective_tape`). The library's "vest" fabrics (ambientCG
  Fabric046 to 049) are quilted gilet padding. Re-running made.mjs also wrote the ripstop's and camo's source tiles
  in `.cache/sources/made-fabrics` again, four of their files byte-different from before (the drive's sources
  unchanged since 21 Nov; sips' output, it seems); the library's entries made from them on 28 Nov were not touched.
- Recipes `railway-hivis-vest` (men's: boxy, loose, outer) and `railway-hivis-vest-women` (shaped, loose, outer),
  `"uniform": "ghana-railway"`: lime tricot, the tape in the reflective tape, the zip, neckline, armholes and hem bound
  dark. Named outside `men-`/`women-`/`unisex-` so the street's civilian wardrobes (street_pack.mjs `wardrobeOf`)
  never pick them. Packed into `public/data/v1/npc/garments/bespoke/adult/`.

Fitting it (pack.mjs's QA, every gate as it is; scratchpad `flag/bes-*`): the first cut, unisex, boxy and loose,
passed the squat that sank the model (worst 1.71 %) but had 1.46 % of its area past 0.5 strain on the 80-year-old
woman's body. Without the tape 1.08, without the zip 1.69: the cut, not the parts. Shaped and regular passed strain
(0.41) but not the squat (2.26). The line decided it: the men's line boxy and loose (average M 0.00 / squat 0.03,
heavy M 0.18 / 1.68, muscular M 0.24 / 0.75), the women's line shaped and loose (average F 0.00 / 0.00, thin F 0.33 /
0.00, 80-year-old F 0.31 / 0.14). The women's boxy cut still failed on her (0.57). Levels: 11,920 / 6,908 / 408 / 48
/ 48 triangles (men's). The middle and far levels warn over their 36 and 24 triangles, as Adam's own vest does,
and both have its wedge over the shoulder (the street paints the body at those levels).

Geometry sheets (`tools/human/bespoke/look.mjs`, flat shaded; moved to scratchpad `flag/look-railway-hivis-vest*.png`,
out of docs): boxy, wide straps, the V neck, the zip, both bands front and back, the braces to the shoulders, on every
body of each line. Still to do: the look in Adam's window in its colours and fabrics; the retro-reflection at
night (would be Adam's garment material's); the lettering on the back (the Tema photo's GRDA vest); the red
flag on the prop bone and its clips.

#### The vest in Adam's window (11 Dec, later)

Shot in Adam's own window (live cloth on) on a 40-year-old man in a tucked short-sleeved shirt and loose trousers
and a 40-year-old woman in a blouse and tight trousers, from every side, close, from above and below and over each
shoulder (sheets in the git-ignored `docs/screens/look/flagman-vest/`, m7-* and f7-*). What was wrong and what was done,
all in Adam (its tree is untracked in git: the originals of every file changed are kept in
`tools/human/bespoke/originals-11dec/*.orig`):

- **The tape under the cloth's corners** (7 % of it at the editor level, the coarse cloth's ridges between its
  points): each quad of the tape raised until every vertex and edge of the cloth under it is its thickness and a
  quarter-millimetre under its face (`parts.ts` `clearOf`). Tape under the cloth as packed: 0.2 cm² men's, 6.3 cm²
  women's (at the shoulders).
- **Straps too narrow for the braces**: `straps: "broad"` (`make.ts` BROAD_STRAP 0.2, `blocks.json`), the braces kept
  inside the strap.
- **The bands in pieces**: each band split at the side seams (two fronts and a back where a zip parts the front), each
  brace at the top of the shoulder, so each piece lies on one panel smaller than it (the live cloth's rule for a piece
  lying on another).
- **Silver flaps hanging at the men's hips** with the live cloth on: the lower band, 6 to 8 cm off the skin over the
  tucked shirt and the waistband, was past the body search's reach (2 cells of 3 cm), so its points had no body, were
  never counted as lying on the cloth, and fell 29 cm. **A change to Adam's live cloth** (`runtime/live.ts`,
  run once at setup, nothing per frame): a point the walk along its own piece never reaches takes the body point of the
  nearest point within `onto` (1.5 cm) that has one, in rounds until none is left. Points that found the body are as
  they were. Checked against the old file on 17 other garments (hoodies, jackets, jeans, cargo trousers, the police
  shirts, dresses, skirts) in three poses each, 51 runs of `live_still.mjs`: results identical (16 runs never settle in
  both, as before). Both vests now settle in every pose by 2.5 s, nothing moving after.
- **Lime folds over the tape in the live cloth**: the vest's stiffness raised from 0.35 to 0.55 (men's; 0.75 and 0.9
  failed the heavy man's squat at 2.21 and 2.32 % against the 2 % gate) and 0.9 (women's).
- **Lime dashes along the black bindings** (a fifth of their outer faces under the cloth, the same corners): a binding
  in a colour of its own (a `tint` on the part; only these two vests have one) gets the same clearing, its roll raised
  with its edge. Neck / armholes / hem, cloth over them as packed, cm²: men's 24.2 / 48.0 / 37.1 to 4.8 / 7.0 / 13.2,
  women's 13.4 / 30.0 / 33.8 to 5.5 / 2.0 / 10.3. None left in the shots.

QA of the packs as they stand (pack.mjs, % of the area; gates strain 0.5, poses 2): men's average M strain 0, arms up
0.46, squat 0, sprint 1.15; heavy M strain 0.24, arms up 0.77, squat 1.78, sprint 1.34; muscular M strain 0.46, squat
0.74, sprint 1.81. Women's average F all 0; thin F strain 0.33; 80-year-old F strain 0.38, squat 0.32, sprint 0.29.
11,912 / 6,908 / 456 / 48 / 48 triangles (men's), 11,908 / 6,804 / 456 / 48 / 48 (women's).

**The crease through the man's tape** (Kobina: "Yes, stiffen it"): after the live cloth settled, a crease in the
front left (x 9 to 10 cm, both bands) came through the tape, a lime patch about 2 cm across on the lower band seen
even in the full-length front view; live stiffness 0.75 cleared it but the pack at 0.75 fails the heavy man's squat.
**A second change to Adam's live cloth**, set once at setup, nothing per frame:

- `LiveSpec.taped` (`runtime/live.ts`): the render vertices of a stiff strip sewn flat on the cloth. `liveCloth.ts`
  `tapedOf` fills it from the material named `tape` (`cloth.tape`; only the two vests have one), its triangle ranges
  taken from the fitted level's own groups (the street's close level is not the editor's; `wornOf`, the socks', reads
  the editor level's ranges at every level, not changed here).
- A hinge of the cloth between two triangles the tape's points are bound to bends as the cloth and the tape together,
  B = c³ρg of the cloth plus that of the tape (LIVE `tapeBend` 0.06 m, `tapeWeight` 0.25 kg/m²: the stiff end of the
  range, a heavy denim's length, not measured). `tune()` (the Garment tab's Physics) keeps the tape's share.
- Tried and left out: the hinges at the tape's edges as well, and a tape at 0.1 m. Both kept a head-on breeze off the
  tape altogether, but stiffened the cloth by the armhole so that one point under the arm (v851, which flips between
  the arm's skin and the torso's; it snapped 12.6 mm once before any of this) threw it 35 to 42 mm a frame with the
  arms up.

Measured (`flag/fitcover.mjs --sink` on fresh captures from the window, `SINK_MM=0`: the cloth's face in front of the
tape's): men's in still air 0 (was 12.4 cm²); in the city's 4.5 m/s breeze from the side or behind 0 to 0.4; head-on,
sampled from 1 to 10 s, 0 to 6.3 cm² (the old file at the same moments 3.5 to 27). Women's 4.8 cm² from the fit
itself, unchanged by the live cloth, at the shoulders: the ray meets the cloth's own inside face there, and no lime
shows over the braces in any shot. `live_still.mjs`: both vests settle by 2.5 s in every pose, nothing moving after.
The 17 other garments: all 51 runs identical to before. Shots m8-* and f8-*: the patch is gone in every view; one
lime tick about 1 by 3 mm stays on the men's lower front band in the close view (`m8-tick-crop.png`; the window has
the breeze on, so it comes and goes). Also open: v851's flip under the arm, Adam's, met on any garment there.

A slip: a stray `pack.mjs --help` (it has no help; it packs everything) ran for a few minutes before I stopped it, and
repacked five garments from their own recipes: men-beach-shirt and men-beach-shirt-ginkgo (adult and teen) and the
teen men-hoodie, and wrote `garments/index.json` again (all 240 bespoke entries in it). Their QA is as before (warn,
strain 0 to 0.3 %). The packs are git-ignored, so the old files cannot be compared byte for byte.

#### The uniform and the street pack (11 Dec, later; Kobina: "Back to flagman")

In Adam (untracked tree; every file changed first copied to `tools/human/bespoke/originals-11dec/`):

- **The vest's tape and bindings in their own street colours.** All six of the vest's tint slots were class OUTER, so a
  street level would have drawn the whole vest lime, the tape and bindings gone. A Bespoke part may now name its
  street class (`recipe.ts` RecipePart.streetClass, checked against the registry's classes, only on a part with its own
  tint or fabric; `make.ts` uses it for the part's tint slot). The vests' tape is ACC and the zip, neck band, arm bands
  and hem binding DARK. Repacked both (`pack.mjs railway-hivis-vest railway-hivis-vest-women --band adult`); the editor
  and near meshes are byte-identical to before, only the slots' classes changed.
- **The Uniforms tab takes a garment over the shirt.** `tools/human/wardrobe/uniforms/import.mjs`: a style may name an
  `outer` (and `outerWomen`), the women's shirt and trousers where the men's have no `-women` cut, `tuckedWomen`; the
  colours may name `shirt`, `trousers` and `outer` apart (else `cloth`); a print may sit `on` the outer garment and
  come from a file beside the uniform (`local`). The police's output is byte-identical to the old importer's (both run
  on scratch copies; the live police entry was not re-imported, as that would copy the drive's chest image over the
  one Kobina's session changed on 3 Dec).
- **The Ghana Railway uniform** (`tools/human/wardrobe/uniforms/ghana-railway.json`, kind Railway, adults): styles
  Flagman (short-sleeved shirt tucked, the women's blouse worn out) and Platform (long sleeves), the hi-vis vest over
  either, dark trousers, leather shoes. GHANA RAILWAY DEVELOPMENT AUTHORITY on the vest's back in four lines, as on the
  Tema Harbour platform photo, set by `lettering.py` (Archivo Black, SIL OFL), centred between the braces. The shirt's
  first blue (the photo's sleeve scaled by the vest's known lime) rendered navy in the window (median sRGB 0.09, 0.11,
  0.24 on the shirt); raised to [0.046, 0.22, 0.51], the trousers to [0.088, 0.123, 0.164]. Looked at in the window,
  man and woman, both styles, 19 views each (ring, close, the lettering square and at 45 degrees): the lettering
  follows the cloth in every back view; the 1 by 3 mm lime tick on the men's lower front band is still there.
- **Railway kinds in the street pack** (`tools/human/wardrobe/street_pack.mjs`): `rail_flagman` and `rail_platform`
  from the uniform's sets, on the adult bodies only (man-1, man-2, woman), never a civilian kind, `--rail` for a run
  of them alone; each record has `rail`, its colours by class (`classColours`, sRGB as Clay's tints are: the uniform
  set's tint, else the slot's default; TOP, BOTTOM, OUTER, ACC) and `look: { SHOES: 'leather' }`. Six combos, none
  over budget (near 5,663 to 5,916 triangles, middle 1,560, far 430). The 361 combos before are unchanged.
  `streetPalette.ts` personPalette takes a record's own `look` and `classColours`; `dressed.ts` types them;
  `crowd-bench.ts` draws a uniform's outer class from them (the bench has four colours a person, so the tape draws in
  the vest's lime there; the game has five).
- The street pack now needs `node --import ./tools/human/ts_hooks.mjs tools/human/wardrobe/street_pack.mjs` (its
  worker reads `src/human/contract.ts`, which has parameter properties Node's type stripping refuses).
- A partial run dropped each body's `faces` entry from `dressed/index.json` (written beside it by the 6 Dec pack; the
  writer is not in this tree). Put back from my copy, the variants checked equal to before; a partial run now keeps
  what else a body's entry has.

Found, not changed:

1. **The street pack in this tree is the reverted one.** It makes near, middle and far only, with no UVs, fabrics or
   faces: the close level was taken out at Kobina's word on 6 Dec ("revert those", "if the street_pack is the old street
   people, we don't need them"). The game's packer (`adam.py`) needs the close level and those arrays, and the 6 Dec
   packs it reads still have them. So the railway kinds cannot reach the game by this path as it stands, and the game's
   people do not come from Adam's spawn kit (HumanKit) yet. Which way the flagman goes is Kobina's call.
2. **The painted levels show the shirt through the vest's back**: blue patches on the middle and far levels (at the
   middle level 10 of the 34 back torso vertices take the shirt's class; the rays out of the skin miss the vest there).
   Seen in the crowd bench, man-1 and woman, both styles.
3. **The police's colours in the game are lighter than in Adam**: `adam.py` `_hex` encodes a tint's default as
   if it were linear, while Adam sets tints as sRGB (`src/human/wardrobe/look/view.ts`). The police blue [0.051,
   0.106, 0.243] comes out about [0.25, 0.36, 0.53] in the game.

Not done: anything in the game (the sim's flagman role, the flag on the prop bone, the flag clips, retro-reflection at
night, the perf report).

### The flagman in the game, through Adam's spawn kit (12 Dec; Kobina: "use the spawn kit")

At each open level crossing where trains run (12 of the 16 `flagman` crossings have a route: 1, 2 Graphic Road; 3, 4
Ring Road West; 5 Avenor Road; 8 Pascal Gaye Lane; 12, 13 Olusegun Obasanjo; 19 Airport Bypass; 25 Baatsonaa Road; 28
Numawose Road; 29 Accra-Tema Beach Road) one railway man in the Ghana Railway uniform waits at the roadside by the
track, on the footway 0.6 m in from the kerb's face (where there is one: the street simulation says, below). When the crossing shuts for a train (its own warning, 45 to 60 s, from the same clock and the same
`timetable.ts shutAt` the street simulation uses) he walks into the road on his side of the track, halfway between
the walkers' line and the cars' stop line (`graph.rs`: 4 and 6.5 m from the track on a sunk crossing, so about 5.25
m), turns to the cars and holds his red flag out at shoulder height; when the crossing opens he walks back.

**Adam makes him** (`src/rail/flagmen.ts` writes his DNA and asks `HumanKit.spawn` for him):
- an adult of the pack's archetypes by their shares (80 % men), varied per crossing by a seed (age 25 to 58, height,
  weight, muscle and fat within 0.15 to 0.85, a face blend, skin), short hair from Adam's own styles;
- dressed in the uniform's Flagman set as the Uniforms tab puts it on (`wardrobeOf`, the women's cut for a woman);
- on Adam's eight levels (`Ladder` with the preset's `humanLadder` caps, none finer than `flagmanFinest`, so
  never L0's live cloth in the game), culled and stepped as Adam's street playground does (`crowdView`, `see`,
  `Ladder.pick`, `update`, `beforeRender`/`afterRender` round the render);
- his idle clips Adam's (`idle`, `idleShift` in turn), his walk its `walk`, moved by the clip's own travel.

**Added to Adam for him** (untracked tree; the two files changed first copied to
`tools/human/bespoke/originals-12dec/`):
- `src/human/held.ts` (new): a thing held in a hand, carried by the hand's bone from the pose each frame
  (`figure.posedWatchers`), its grip found from the street skeleton's wrist and knuckles, the hand closed round it;
- `rig/controller.ts`: `pose.setGrip(side, {fingers, thumb})`, each hand's fingers and thumb curled over every clip
  (Adam's clips have no fingers, so a held thing hung in an open hand);
- `spawn.ts`: `Human.hold(object, hand, options)`.

**The game's thin wrapper round him** (all in `src/rail/flagmen.ts`, marked there):
- where he stands and walks and when (the sites from `crossings.json`, the shut flags, the four modes), his facing,
  the flag's raise by `rig.pose.setIK('handR', ...)` with a weight that eases over 0.7 s;
- his ground: the terrain as drawn plus the crossing's table (`liftAt`), and on a footway its top over that, from the
  street simulation itself (`walk_raise`, so he stands where its walkers do), the kerb walked down over a stride as
  `ped.rs kerb_up` does. For that the simulation answers a new probe: `wasm/accra-sim/src/lib.rs walk_raise_at` (x, y
  pairs in, a height each out), `src/workers/sim.worker.ts` and `src/npc/layout.ts` ('raiseAt'), `src/npc/life.ts`
  (its answer), `src/traffic/simSignals.ts raiseAt` (the page's call). Asked once a crossing, when he is first made:
  80 points along the line across the road at his distance from the track. The sim rebuilt (`node tools/build-wasm.mjs
  sim`, 620 KB, 619 before; no source of it was newer than the last build, so only this went in);
- a DirectionalLight stand-in for the game's sun (three's SunLight has no target; Adam's culling and hair read a
  DirectionalLight's way and colour); it is never in the scene;
- the flag itself, a game prop: a wooden stick and a red cloth (one shared geometry of 176 triangles and one material),
  the cloth hung under gravity and blown by the one wind in the vertex shader (rolled round the stick while it hangs
  down at his side, unrolling as he raises it), its shadow by the same code;
- the men under a `flagmen` group added to the scene once: the lighting sets shadow flags by name on whatever is added
  to the scene itself (`render/lighting` `flag`, and "flagman" is no caster's name), which took away the shadow Adam gives each level until his level next changed;
- the flag's two programs (its look and its shadow) drawn while the city loads (`render/warm.ts`: one flag of no size
  under the group, its materials kept so the programs outlive every man), not on the frame the first flagman shows;
- `Quality.flagmen` (how many at once: designed 1, 2, 2, 4; **0 on every preset since 12 Dec**, below), `flagmanRange`
  (120, 160, 220, 300 m), `flagmanFinest` (2, 2, 1, 1);
- `main.ts`: `__accra.flagmen({ programs: true })` (the renderer's programs by name and id, for the spawn checks), the crossings loaded for him once the world is, his update after the trains', his calls round the render,
  `__accra.flagmen()`, `__accra.flagmanSites()`, and `__accra.railClock(t)` (the trains' clock moved, for look checks:
  the trains, the street's shut crossings and the flagmen all read it).

Look tool: `node tools/rail/flagman.mjs shots <tag> [--crossing=5] [--night]` (his ring at his post, walking out,
flagging, the train passing, the moment before the crossing opens, walking back), `bench '<qset>|<qset>'` (the frame
at fixed views of him, uncapped) and `spawn '<qset>|<qset>'` (every frame from a camera jump to his crossing until 8 s
after he shows, uncapped, and the programs made meanwhile). Him on: the tool adds `flagmen:2` to a variant that does
not set it (`--men=N`). `node tools/rail/flagprobe.mjs [--vsync] [--qset=flagmen:0]` walks the camera from 8 m out
to 180 m, away 1.2 km and back, and prints each step's longest frame, his level and the programs that came and went,
then the bytes downloaded under `npc/`; `node tools/rail/flagprof.mjs [--vsync]` profiles the main thread over his
making and breaks each busy stretch over 40 ms down by function.

**Look check** (12 Dec; shots in `docs/screens/look/flagman-*`, git-ignored): each run a ring of 22 views at his post
and again flagging (eye level in eight directions at 4.5 m, his face, hand from front and back, feet front and side,
25 m in four directions, the driver's eye at 15 m and further, top, two obliques), three of him walking out, four of
the train passing, two half a second before the crossing opens, four of him back at his post. Runs: crossing 5 (Avenor
Road, a woman this seed) on High by day (a1 to a4, fixed between them), at night (n5) and on Low (low5); crossing 29
(Accra-Tema Beach Road, 26 degree skew, a man) and 19 (Airport Bypass, dual carriageway) on High by day; c29b and a5b
after the shut fix.
- Fixed on the way: his first post beyond Avenor's concrete drain (a1: the crossing's extent includes the footways, he
  was put 0.9 m outside it and walked through the drain wall); the waiting flag a stiff square at his knee (now rolled
  round the stick); a flat, salmon-washed cloth (folds, a gathered hem, its own normals, deeper red); the footway's
  height not used (he was made before the street simulation could answer: now he waits for it, 30 s at most); his
  shadow taken away by the lighting's name flags; the crossing opening with the train's tail still on the road (above,
  under the crossings' shut window).
- Seen right: feet on the paving at his post and on the road out in it, stepping down the kerb over a stride; the
  rolled flag a red baton at his side; arm and flag out at shoulder height towards the stopped cars, the cloth hanging
  in folds and moving with the wind; the train passing with him in front of the queue; walking back once it has gone;
  at 25 m the vest and the flag read; on Low the same; at night lit by the cars' lamps (vest yellow, flag red in their
  beams); his shadow and the flag's.
- Still wrong or not done (for Kobina):
  - the street simulation does not know him: its walkers pass through him at his post on the footway (seen: a4
    back_eye0) and in the road, and a bold okada can too. The simulation already gives the game's player room through
    the obstacle boxes the game worker writes (`wasm/accra-sim/src/game.rs`: cars hold back, walkers on the
    carriageway step aside); the flagmen would go in beside the player's, and walkers on a footway would need the same
    step-aside. A change to the simulation, its own piece of work;
  - at night, from the side away from the cars' lamps, he is nearly invisible: the vest's tape does not shine back
    (retro-reflection is Adam's to add to the uniform);
  - where a road has no footway (Beach Road: kerb, then tall grass) he waits on the road's edge 0.6 m in from the
    kerb, as the walkers there do; the cars in the kerb lane pass close by him (not measured);
  - one 404 on every load of the look page, from a worker (not caught by the page's response log); whether it is his
    is told by the bench with him off.

**Perf** (12 Dec; M3 Pro, headless Chromium on the GPU, 1920 x 1080, look server :5271, crossing 5 Avenor Road; another
session's `tools/veg/impbake.mjs` ran during the A/B, load 3 to 5.9):

```
Perf: the railway's flagman, made by Adam's spawn kit
Scales with: the crossings within flagmanRange (12 sites); men at once Quality.flagmen (designed 1, 2, 2, 4)
Frame, him off -> on (uncapped interval, median of 3 x 240 frames, him flagging, clock at the warning + 10 s):
  High close (4.5 m):        12.87 -> 14.36 ms (+1.49)   draws 443 -> 482, triangles 4.38 -> 4.69 M
  High driver (15 m):        13.03 -> 13.65 ms (+0.62)   draws 440 -> 466
  High 25 m:                 13.03 -> 13.20 ms (+0.17)
  High street, far from him: 11.96 -> 11.90 ms (-0.06: nothing)
  Low close / driver / far:   2.67 -> 2.86 / 2.73 -> 2.89 / 2.75 -> 2.95 ms (+0.16 to +0.20); street 2.66 -> 2.63
Main thread, his update: 0.49 ms at L1 (High close), 0.13 at L3, 0.05 on Low (L2); 0.004 with none made
Making one (60 Hz, vsync, High; flagprof, flagprobe), against 47 to 119 ms with him off at the same camera jump (two runs):
  his first draw: one frame of 0.52 s: texSubImage2D 327 ms (his maps uploaded, the shoes' 4096 px PNG among them,
    in the shadow pass that first draws him), getProgramInfoLog 145 ms (the first use of his programs)
  his making, three frames before: 0.23 s (spawn make: base layer and skin print 75 ms, hair placed 43 ms (the head
    SDF sampled), level geometry 19 ms, dress 17 ms), 0.12 s (the shoes stood, 89 ms of it native: the PNG decoded?),
    0.10 s (the base layer loaded, a garbage collection 26 ms)
  the longest frame (three runs): 0.52 to 0.66 s the first man, 0.45 to 0.83 s a man made again after one was let go
  programs: 13 new at L2, +4 (2 let go) at L3, +1 at L5; all let go with him (three frees a program with its last
    material), so every man made pays them again
  a level change (two runs): L3 at 15 m 73 to 124 ms, L5 at 60 m 30 to 69 ms, L6 19 to 99 ms, against 18 to 23 ms
    off at the same camera moves (part of it the camera's own streaming; not profiled)
Download: 45.6 MB once the first crossing is in range (91 files: shoes 16.4 MB (the PNG 14.7, the mesh 1.7), garments
  8.1, the body's targets 7.5, hair 4.9); the dev server served some files once to each worker (gnm.htgt three times)
GPU memory: not known (Adam registers nothing with memory.add); the shoes' map alone 4096 x 4096 RGBA with mips
  is 85 MB
Triangles: the leather shoes 34,829 a shoe at every level (70 k a man, more in each shadow cascade)
Per preset: off on all four (Quality.flagmen 0), on with ?qset=flagmen:N
Bench flight: not run (with the flagmen off nothing on by default changed)
Not measured: Medium and Ultra; 120 Hz; other machines; the level changes' cause
```

So he does not fit: a 0.45 to 0.8 s freeze each time one is made, in a game whose gate is no frame over 16.7 ms on
High. Most of it is Adam's spawn, not the wrapper (the wrapper's own frame is the update above). **Quality.flagmen
is 0 on every preset** (the gate's last reshape, off where it does not fit; the code, the sites and the look tools stay,
`?qset=flagmen:1` shows him) until Adam can make a person in flight. What that needs, each in Adam:
1. **The shoes.** The Flagman set wears the leather shoes, the bought model as is (Kobina, 28 Nov: "don't do anything to
   the shoe models, just import them and fit them"): a 4096 px PNG (14.7 MB, 85 MB on the GPU, 0.2 to 0.3 s to upload)
   and 34,829 triangles a shoe at every level. A game size of the map (compressed, 1024 px or less) and a coarser mesh
   for the far levels, made by the shoes' import tool; or another shoe for the set. Kobina's call: it is doing
   something to the shoe models.
2. **The make off the page**: the base layer and skin print, the hair's placing, the level geometry, the dress and the
   shoes' stand run on the main thread at spawn (0.45 s); the level switches were moved to the body worker in the
   crowd work (`layerForm.ts`), the first make was not.
3. **Programs made once a session**: compiled ahead (`compileAsync`) when the kit loads, for every level a person can
   be drawn at, and kept (a keeper per program) so neither the next person nor a level change makes one in flight.
4. **Textures sent ahead** (`initTexture`) when a person is made, a frame of their own, before the first draw.
5. **Its memory registered** (`memory.add`), so the overlay's GPU estimate holds.
6. **The level changes' frames** (up to 124 ms going to L3), profiled and moved off the page.
Then the same probes again: no frame over 16.7 ms from the camera's jump to him (High), programs flat after the kit's
load, and the A/B.
