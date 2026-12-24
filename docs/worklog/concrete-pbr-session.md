# Concrete from scans, each bridge its own age (10 Dec 2026)

Kobina, 10 Dec 2026: the concrete weathering of the grounds session (groundGlsl `concWeather`, heroMaterial
`CONC_WEATHER`, `BridgeEnv.weathered`) "seems like a hack ... good enough for low and medium but not high and ultra",
procedural where he had asked for PBR textures, and every bridge aged alike. He gave four Sketchfab models with proper
concrete in them and asked for: a concrete library from them; per object the kind of concrete, how weathered, algae or
moss from the foot or the top; all of it in one texture tab shared by the model editor, the main editor and the vehicles
editor; cracks, breakages, spoilage and joints; kerb and lane paint wear under the same umbrella; more rust and ageing;
research on how it is done (Blender tools too).

## What was built

**The library** (`pipeline/accra_pipeline/concrete.py`, run `SHEET=1 .venv/bin/python -m accra_pipeline.concrete` in
`pipeline/`; review sheet `pipeline/cache/textures/work/conc_sheet.jpg`):

- Eleven layers in three KTX2 arrays (`public/textures/conc_{albedo,normal,orm}.ktx2`, 512 px, UASTC colour and normal,
  ETC1S ORM) and `conc.json`:
  - five concretes: `fence` (the fence model's cast panel), `barrier` (the traffic barricade's), `formwork` (the
    tunnel's board-marked wall), `precast` (I-95's precast wall), `panel` (I-95's panel sheet);
  - `algae` and `rust` (the fence's mould and rusted plates), `moss` (ambientCG Moss003, CC0: none of the four has any);
  - `leaks` (runs, leaching, rust bleed: cut out of I-95's baked bridge, see below), `cracks` (the tunnel's), `spalls`
    (I-95's trim sheet: four spalls with their rebar, one a quarter, with a mask of where it is broken).
- How the surfaces are cut: crops of the model's own images, made tileable by toroidal quilting (minimum-error cuts
  across all the stacked maps at once), the low frequencies flattened, recoloured to one mean; a normal map missing is
  made from the colour (and its relief then drawn at a third, see the sparkle below); height integrated from the normal
  (Frankot-Chellappa) into the normal's blue.
- The runs layer: `d = gaussian(L, (5, 1)) - gaussian(L, 40)` on the bridge's lightness, dark (runs), light (leaching,
  from a sharper `(2, 0.8)` look) and rusty (from hue) masks, kept tall by a vertical `grey_opening`, joint columns
  (dark more than 75% of the height) taken out, each run given a fading tail downward (each row at least the row above
  times 0.975), the top rows' band (the coping's soffit) ramped out; stored as ranks (each channel over its 99.5th
  percentile, square-rooted) so `concRank(mask, amount)` shows a share of it. Tile 3.2 m wide.

**The look per object** (`src/surface/look.ts`): `SurfaceLook { concrete?, paint?, metal? }`, only what was set.
`ConcreteLook`: kind, tone, age (0 new .. 1 forty years), grime, runs, leach, rust, growth + growthKind (algae, moss,
mixed) + growFrom (base, top, both) + reach (m), splash (red earth up the foot), cracks, spalls, joints (every n m).
Age is the master: `aged(age)` gives every amount, and `resolveConcrete` lays what was set by hand over that. An object
with nothing set gets `defaultConcrete(id)`: kind, tone and age from a hash of its id, so no two bridges age alike.
`PaintLook` (wear, dirt, fade) and `MetalLook` (rust on ISO 4628-3's Ri scale, chips, dull) are the same idea; the
field lists (`CONC_FIELDS`, `PAINT_FIELDS`, `METAL_FIELDS`) carry every label, hint and range once, for every pane.

**In the game** (`Quality.concrete`: Low 0, Medium 0, High 1, Ultra 1):

- The bridges' concrete goes in a mesh of its own per chunk (`roads_conc_<i>_<j>`, `roads_brconc_<i>_<j>`): in
  `src/bridges/build.ts` a `SplitSink` sends the pale grey faces on the concrete layers to a `ConcSink`, the rest to the
  road mesh as before (a face with corners in both stays whole in the road mesh). Each vertex carries the bridge's look
  packed in 12 bytes (`aSurfA/B/C`, u8 x 4 each, non-normalised) and two heights in u16 cm (`aSurfH`: above the ground,
  below the top of its face; a face's top is the highest of its corners).
- One material, one program (`src/surface/material.ts`, MeshStandardMaterial patched, key `surface-concrete`), the
  shader in `src/surface/glsl.ts`: the kind's scan through the anti-tiling sampler (upright faces not turned, so
  formwork boards stay level), grime mostly in broad patches, runs from each face's top (longer with age), leaching,
  rust bleed, algae or moss from the foot or the top within its reach, splash, crack and spall stamps in 2.6 m and
  1.5 m cells, joints; each fades by its `FADE_CONC*` row in `src/render/fade.ts`.
- Off (Low, Medium, or `?qset=concrete:0`): the old road-shader weathering, unchanged. Nothing of the new is loaded.

**The editors**:

- `src/editor/ui/look/AgeTab.tsx`, a tab of the look panel (`LookPanel.tsx`, the model editor's), shown when its host
  passes `age`: the concrete kinds as tiles with their swatches, age in years (0 to 40), tone, Weathering (grime, runs,
  leaching, rust, splash), Algae and moss (amount, which, grows from, reach), Damage (cracks, spalls, joints), "Amounts
  as its age" and "As drawn", Paint and Metal when the host has them. A row set by hand has a dot.
- A bridge's Properties (`src/editor/panels/bridgePath.tsx`): section "Age and weathering", the look panel with its Age
  tab, stored in the bridge's settings as `surfaceLook` (its own key: `settingsOf` strips the older `surface`). On a
  preset without it, a note says so.
- The marking pane's Wear row takes its words and range from `PAINT_FIELDS` (`src/editor/panels/marking.tsx`), where it
  was.

## Defects found by looking, and fixed

- Upright soffit swirled: the hex sampler turned the formwork's boards. Upright faces and the directional kinds are not
  turned.
- Runs invisible at moderate amounts: the first extraction subtracted each column's median, which removed long runs;
  rewritten as above, and stored as ranks.
- Growth invisible at moderate amounts: rank style formula.
- The editor's default look differed from the game's: it hashed `brp:<id>` where the game hashes the def id.
- A record setting only its age kept the old amounts: `concreteOf` resolves through `resolveConcrete`.
- Forty-year flyover (Ring Road West High Street, `city-1367075087`):
  - white salt-and-pepper sparkle on the piers: the colour-made normals of formwork and precast at full strength
    glinting in the sky light, smoother spots of the scans glinting (roughness floored at 0.72), and grime driven into
    the pores; fixed by their relief at 0.35, the floor, and grime mostly broad;
  - a row of red-brown squares along the deck's lower edge: the runs layer's top rows held the coping soffit's rust as
    a band, and rust took from the dark channel too; ramped out and rust from its own channel only;
  - runs as bars with square ends: given their fading tails; leaching from a sharper look so it is thin and long;
  - the crack and spall stamps' masks floored (`smoothstep`) so the compression's noise in their blue does not speckle.
- The look-check ring at the flyover (80 views: air, far, mid, eye all round, under the decks looking along and up, a
  pier orbit at 9 m, along both decks at the driver's eye, over the parapets, straight down from 25, 60 and 150 m, 30 m
  obliques), each suspect view shot again with parts of the shader switched off one at a time (a temporary `cdbg` page
  switch: relief off, scan only, runs off, cracks off, and a view of the kind and the tile lines):
  - **every upright face's scan scattered sideways into vertical streaks** (piers, girders, parapets, close up and at
    middle distance; the narrow side of a pier as a granite speckle). The tile lines showed it: along the face the
    lines were spread over a metre. The face's direction came from the flat normal, which three.js makes from screen
    derivatives and which wavers by a ten-thousandth or so from pixel to pixel, and that direction was dotted with the
    floating origin (5.5 km out at the flyover): a metre of scatter. Fixed at the source: the worker lays each upright
    face's metres along itself (`aSurfU`, f32, `ConcSolid.out` in `src/gen/roads.ts`). Faces in a row (sharing a corner
    to the centimetre, turned less than 30 degrees from each other) are one strip whose metres carry on from face to
    face, so a curved deck's scan runs on without a seam at each joint; a sharper corner starts a strip of its own (its
    vertices made twice). A strip starts at its first corner's metres along its direction wrapped to 1024 m (fixed to
    the world, small enough to stay exact as a float). The tile lines are now straight and the formwork's grain level;
  - **runs as rows of dark blocks** under every ledge and along the girders' faces (a short face reads only the top of
    the runs layer, where its columns are wide flat bars, and the rank's cut is sharp): split into streaks a few
    centimetres to a hand across, each of its own length, tapering, with a soft edge;
  - **algae and moss cut by straight lines** into rectangles on the Obetsebi Lamptey decks (`mixed` growth chose the
    layer with a `step` of a 4 m noise): blended over a hand or two along a ragged line, both layers read only there;
  - **a scaly look on faces seen edge on** (a normal map's bumps foreshortened): the relief laid down to 0.25 where the
    face is seen within about 30 degrees of edge on, and the colour-made kinds' (formwork, precast) relief at 0.22.
- The ring shot again after those fixes, and a second bridge's ring (75 views at the Obetsebi Lamptey interchange,
  `city-1367075092` precast 0.43 and `city-996348169` formwork 0.93 with heavy growth); four more defects:
  - **the soffits' formwork grain ran with the world's east**, diagonal to the deck. Tops and soffits now take their
    places from the worker too (`aSurfU` is two floats a vertex: along and across): the world's metres turned to the
    strip's direction, its first face's longest edge. A strip of tops or soffits holds the faces sharing corners within
    30 degrees of that direction, so a deck curving further starts another (a seam every 60 degrees or so of a curve).
    Carrying the metres from face to face, as the upright faces do, was tried first: across a curved deck they came to
    a corner by paths of different lengths and the faces between sheared until the scan was streaks along the deck (seen
    with the tile lines drawn); a turn of the world's coordinates has no paths;
  - **the precast's soffit swirled like fur**: the hex sampler turned its trowel grain cell by cell. Only the two scans
    with no grain (cast in place, smooth precast) are turned now, on tops and soffits only;
  - **crack stamps as black lines drawn on**, seen from the road under the deck: a crack a few millimetres wide is
    sharp only while a pixel is under a centimetre or two; further off its filtered mask is used as it is, paler;
  - a footprint seen edge-on longer than the 4 samples of the arrays' anisotropic filtering is widened across to a
    quarter of its length (`concGrad`), so it does not shimmer when the view moves (it did not cause the streaks above:
    a limit of 2 changed nothing there, which is how the shear was found).
- `concrete:0` at the same poses gives the old picture (piers, soffits, parapets), and Medium is unchanged.
- The flyover set to forty years through the editor's own `setSettings` (what the Age tab calls; not saved) and shot
  at five poses after every fix above: grime dark, rust runs down the piers, spalls with their edges and rebar, algae
  and fine cracks on the soffit, the chamfer's runs as stripes across it seen from below (they run down that face); no
  streaks, fur or tile lines.
- Seen and not this session's: pale or black old-paint lines along the lanes on the Obetsebi Lamptey decks (changed
  between two shoots with no change here to the roads' surface); `src/render/drainCover.ts` (another session's) has a
  `#define CDBG 0` added while this session's debug switch was in the concrete chunk; the switch is gone and the line
  is now dead.

## Measured

How: `scratchpad/tools/concab.mjs <preset> 3` (kept in the worklog's words here, the scratch copy may be gone): one page
load per value on the look server (`http://127.0.0.1:5271/?harness=1&q=<preset>&qset=sounds:0,engineVoices:0,
sfxVoices:0,lights:0,concrete:<0|1>`; :5271 has no hot reload, an edit elsewhere in the tree reloaded a :5173 page and
killed the first run), A B A B A B, at four poses: `flyunder` (-1060, -5460, 1.7 m up, heading 5, pitch 8: under the
Ring Road West flyover), `flyside` (-1100, -5400, 3 m, 100, 6: along its side), `close` (-1060, -5445, 1.7 m, 15, 12: a
pier filling the left of the frame), `street` (the profile tool's street pose, 1089.5, -4326.9, 2.4 km from the flyover, where it should
cost nothing). At each: 1.5 s, `__accra.idle()`, 1 s, then the median of 240 uncapped frame intervals. 1920 x 1080,
Apple M3 Pro, Playwright Chromium 159, load average 8.5 to 10 (other sessions' browsers). `lights:0` because another
session's src/render/lights had a compile error that day (the city did not draw); so the A/B is without the lighting
upgrade's passes, the same on both sides.

High, 10 Dec (median of 3 rounds; ms per frame; the first round's off load was a warm-up, 20 ms, and is in its median
only as one of three):

| Pose | concrete 0 | concrete 1 | Difference |
|---|---|---|---|
| flyunder | 10.05 (10.47 / 9.64 / 10.05) | 9.94 (9.36 / 9.94 / 9.94) | -0.12 |
| flyside | 11.96 (11.96 / 12.25 / 11.89) | 11.70 (11.70 / 11.53 / 12.50) | -0.26 |
| close | 11.38 (11.38 / 11.22 / 11.50) | 10.87 (10.86 / 11.26 / 10.87) | -0.50 |
| street | 10.72 (10.46 / 10.72 / 10.96) | 10.75 (10.48 / 10.75 / 10.97) | +0.02 |

All within the round-to-round spread (0.3 to 0.9 ms): the concrete costs nothing measurable at these poses, and where
the bridge fills the frame it is if anything a little cheaper than the road shader's procedural weathering it replaces
on those faces. Draw calls and triangles move by streaming from load to load (flyside off 493 to 570 draws across its
three loads) more than by the switch; the switch adds one draw a chunk with a bridge in it (`roads_conc_`,
`roads_brconc_`), no shadow pass (`roads_` is not a caster), and moves the same triangles from the road mesh to its own.
GPU memory: +9.6 MB (`memory.concrete`, the three arrays transcoded); download +6.1 MB, after the city is flyable.

Ultra, 10 Dec, the same way (load average 6 to 10; a first Ultra run was thrown away: another session's profiler
started in its second round, the load went to 17 and even the street pose moved 3 ms; this one was watched and no
other profiler ran during it):

| Pose | concrete 0 | concrete 1 | Difference |
|---|---|---|---|
| flyunder | 18.95 (19.15 / 18.94 / 18.95) | 18.54 (18.97 / 18.25 / 18.54) | -0.41 |
| flyside | 18.87 (19.35 / 18.87 / 18.84) | 18.37 (19.01 / 18.16 / 18.37) | -0.50 |
| close | 19.95 (20.52 / 19.95 / 19.61) | 18.85 (19.13 / 18.46 / 18.85) | -1.10 |
| street | 19.95 (20.82 / 19.93 / 19.95) | 19.95 (19.95 / 18.78 / 19.95) | -0.01 |

The same story: no cost, and at `close` (a pier filling a third of the frame) about a millisecond cheaper in every
round than the road shader's procedural weathering. Two things to know about these Ultra numbers: Ultra is at 19 to
20 ms at all four poses on this machine at 1080p with or without the concrete (over its 14 ms gate before this
change; not this session's to fix, said here so it is not mistaken for this change's cost), and the many 19.95s
suggest the frames are paced to steps there, which could hide a cost smaller than a step (it would show as the on
side's medians moving up a step; they moved down).

After the look fixes (10 Dec, later: the strips, the soffits' places, the grain, the cracks, `concGrad`):

- The worker's strip pass (`ConcSolid.out`, once a chunk with a bridge in it, in the generation worker): timed with a
  temporary log at the flyover and Obetsebi Lamptey poses on the look page, 44 chunk jobs, each run three times and the
  fastest kept (the machine at load 10 to 12; a single run's wall time there doubled at random, a worker waiting for
  a core). Median 0.8 ms, p90 5.5 ms, the largest chunk (8,635 faces, 26,697 vertices out) 3.4 ms, about 0.4
  microseconds a face; one 4,868-face job took 21 ms even at its fastest of three (a starved worker). The first
  version, with a `Map` keyed by place (numbers too big for V8's small integers: a heap number each look-up) and
  `Math.hypot`, took a median of 4 ms and 10 to 50 ms on big chunks; rewritten with typed arrays (the vertices welded
  by place in an open-addressed table, the faces at each place as one list, each corner's metres kept on its face, a
  vertex's copies in a short list).
- The same A/B as above, 3 rounds, High then Ultra. Another session's game page was drawing in the Claude app's pane
  the whole time (its renderer at 55% CPU, the app's GPU process at 43%): every frame was about twice the morning's,
  with the concrete on or off (High's street pose 23.7 ms against 10.7), and the rounds spread by 3 to 5 ms.

  | Pose | High off | High on | Diff | Ultra off | Ultra on | Diff |
  |---|---|---|---|---|---|---|
  | flyunder | 21.24 | 22.01 | +0.77 | 35.22 | 32.40 | -2.81 |
  | flyside | 26.53 | 28.07 | +1.54 | 34.97 | 33.63 | -1.34 |
  | close | 25.55 | 25.43 | -0.12 | 37.25 | 34.42 | -2.83 |
  | street | 23.72 | 23.67 | -0.05 | 34.18 | 34.48 | +0.30 |

  Nothing measurable either way, but at that load nothing under about 1.5 ms could be: the morning's quieter A/B is
  the better number for the concrete's cost; what changed since in the shader is a few multiplies a pixel
  (`concGrad`, a top's axes from its metres' derivatives) and one turn fewer (the precast).

- The bench flight and the gate, High and Ultra, concrete on and off: how it was run. `npm run bench`'s own build
  copies all of `public/` (70 GB through its links) and stops at the first of 6,758 dangling links in other sessions'
  trial data folders (`public/data/arr*v`, `med1v`, `slip1v`...), so the code alone was built and `public/` linked in
  (33 MB, nothing copied; Kobina: never copy files that exist to test):
  `node --input-type=module -e "import { build } from 'vite'; await build({ configFile: 'vite.config.ts', build: { outDir: 'dist-perf', copyPublicDir: false } });"`,
  `for e in public/*; do ln -s "$PWD/$e" dist-perf/; done`, then `OUT_DIR=dist-perf PREVIEW_PORT=4191 npm run bench -- <tag>
  --presets=high,ultra --no-build`. Port 4190 (the skill's example) never works: Node's `fetch` refuses it as a "bad
  port", so the bench never sees its server. The links serve the live data, so the runs compared go back to back.
- The bench flight, 10 Dec 11:45 to 11:59, three flights back to back (concrete on, off, on again), load 3.5 to 4.7, the
  screen held awake (`caffeinate -d -u`), 1920x1080 for High and 2560x1440 for Ultra, uncapped, M3 Pro, Chromium. Files
  `docs/perf/2026-12-10-conc-{on,off-*-concrete-0,on2}-{high,ultra}.json`.

  | | p50 ms | p95 | p99 | frames > 33 ms | draws avg / max | GPU MB max | MB to flyable |
  |---|---|---|---|---|---|---|---|
  | High on | 12.24 | 23.87 | 34.88 | 127 | 447 / 788 | 749 | 12.14 |
  | High off | 12.45 | 22.60 | 26.42 | 6 | 434 / 752 | 745 | 12.14 |
  | High on again | 12.06 | 21.84 | 25.89 | 6 | 444 / 787 | 749 | 12.14 |
  | Ultra on | 27.89 | 56.83 | 64.51 | 936 | 553 / 928 | 1027 | 12.67 |
  | Ultra off | 28.63 | 58.43 | 64.38 | 973 | 537 / 908 | 1026 | 12.67 |
  | Ultra on again | 28.00 | 57.12 | 64.11 | 974 | 553 / 967 | 1032 | 12.67 |

  The two "on" flights agree within 0.2 ms at p50, so the machine held still; the off flight sits between them or
  above. No cost to the frame that the flight can see; 10 to 16 more draws on average (the concrete's own mesh, one in each
  chunk with a bridge in view; it casts no shadow); 4 to 6 MB more GPU memory at the peak; nothing more before flyable (the
  scans load after). The first flight's 127 long frames on High are the session's first flight (programs first used,
  see the perf-measure traps); the second has 6, as off has. Shader programs: two more than with it off (161 against
  159 at the start), and they wander by the same few through the flight on and off alike.

  The gate fails on both presets with the concrete on **and off**: High's frame is 12 ms against 7, Ultra's 28 against
  14, the triangles (8.1 M against 6), the download to flyable (12.1 MB against 10) and the worst frames are over too.
  That is the game before this change; the concrete neither causes it nor makes it worse.

```
Perf: concrete from scans (Quality.concrete, High and Ultra)
Scales with: bridges in view (one draw a chunk with a bridge); pixels of bridge concrete on screen; per chunk in the worker
Frame, off -> on, fixed poses (median of 3 x 240 uncapped frames, M3 Pro, 1920x1080, High, lights:0, load 8.5-10):
  under the flyover: 10.05 -> 9.94 ms (-0.12)   along it: 11.96 -> 11.70 (-0.26)
  a pier filling the frame: 11.38 -> 10.87 (-0.50)   2.4 km away: 10.72 -> 10.75 (+0.02)
Bench flight, off -> on (on twice, back to back): High p50 12.45 -> 12.24 / 12.06 ms, p99 26.4 -> 34.9 (first flight) /
  25.9; Ultra p50 28.63 -> 27.89 / 28.00, p99 64.4 -> 64.5 / 64.1
Draws avg / GPU MB max: High 434 -> 444-447, 745 -> 749; Ultra 537 -> 553, 1026 -> 1027-1032
Main thread: nothing per frame   Worker: strip pass median 0.8 ms a chunk, largest 3.4 ms   Download: +6.1 MB after flyable
Per preset: low 0 (procedural, unchanged), medium 0 (unchanged), high 1, ultra 1 (the same cost)
Gate: FAIL on High and Ultra, the same with the concrete off (the game's frame, triangles and download, not this change)
Not measured: other GPUs and browsers; Low and Medium (off there, unchanged); with the lighting upgrade's passes
```

## Not done, and open

- Placed cracks, spalls and patches (an editor tool to add, move, remove one, stored in world.json, Ctrl/⌘ to add to a
  selection): only the per-object amounts exist. Next step.
- Kerb paint has no per-kerb wear to share yet (kerbs' paint wear is city-wide); lane markings share `PAINT_FIELDS`.
- The model editor's and vehicles editor's hosts do not pass `age` yet: their shaders have nothing to draw it with.
  Metal's rust, chips and dull are in the look and the tab, not yet in a shader.
- Landmarks' concrete (heroMaterial `CONC_WEATHER`) and grounds still use the procedural weathering on every preset.
- The traffic-equipment model's licence is not public on Sketchfab: Kobina to confirm before it ships (ATTRIBUTION.md).
- A deck curving more than about 60 degrees has a seam in its soffit's grain where one strip ends and the next begins
  (both strips straight and unsheared; the grain turns there by up to 60 degrees). Not seen in the two rings; a
  centreline-based place (the deck builder's station and offset) would remove it.
- The strip pass is TypeScript in the generation worker, as the rest of `roads.ts` is; if the roads stage moves to Rust
  it goes with it.
- The second frame A/B (10 Dec, later) could only resolve about 1.5 ms (another session's game page drawing): a quieter
  repeat is owed.

## 18 Dec 2026: a concrete look on footbridges, barriers and buildings; tabs in Properties; the Materials tab; the footbridges rebuilt

Kobina: "foot bridges, jersey barriers and some buildings are made of concrete but currently there isn't a way to
customise their concrete look", compact tabs for the Properties dock tab and the building's settings re-organised in
them, the model editor's material tab in the main editor ("I'm yet to see it": it had never been built), and then "the
foot bridges (all kinds) look crappy and not true to real life. do research, get images of the variations used in the
city".

- **Tabs**: `tabs(key, [tab(id, label, items)])` in `src/editor/ui/panel/items.ts`, drawn by `Panel.tsx` with
  CompactTabbedView; `openPanelTab(key, id)`. The building's pane: General, Roof, Walls, Concrete, Doors & windows,
  Outside, Shops (every setting it had). The footbridge's: General, Stairs & ramps, Piers & rails, Concrete.
- **Concrete look**: one section (`src/editor/ui/look/concreteItems.tsx`: `concreteSection(ConcreteOf)`) in the panes of
  buildings, jersey barriers, bridges and footbridges, and in the dock's **Materials** tab (`panels/materials.tsx`, a map
  by module id). Kept as `surfaceLook.concrete` on the record, only what was set; the rest is drawn from the thing's id.
- **Drawn by the concrete program** (Quality.concrete, High and Ultra): barriers as a mesh of their own a walls chunk,
  buildings' concrete walls and flat roofs (`src/gen/buildingConcrete.ts`), authored buildings' concrete walls
  (`wasm/accra-structs` walls.rs), footbridges.
- **Footbridges**: research in `docs/research/footbridges/README.md` (seven real types, a table of the 32 sites, the
  pictures in `img/`, git-ignored). Built in Rust (`wasm/accra-structs` footbridge.rs on parts.rs) in the structures
  worker: six designs (steel arch, steel truss, steel beams, concrete girders, slim concrete, concrete box), stairs and
  wheelchair ramps on their mapped lines (`ways` in `footbridges.gen.ts`, from OSM by `tools/roads/footbridges.py`) or
  laid beside the road (left, right, both, straight on), rails as bars, long rails or mesh, seven kinds of pier. The
  settings and each design's defaults: `src/roads/footbridge.ts`; the hand-over: `footbridgeBuild.ts`. The rails' bars
  are drawn by the fragment shader from metres along and up (`createFenceMaterial`), not by triangles.
- **Clear of the ways up** (`src/gen/footbridgeClear.ts`): generated walls and gates stop either side of a stairs' or
  ramp's low part, and the Open Buildings shapes a way runs through (`clear` per site; eleven, most of them the
  footbridge traced from above) are not drawn. What Kobina changed or placed himself is left.
- The paint of steel and rails goes to the vertices in linear light (`footbridgeBuild.ts` rgb): as bytes of sRGB every
  steel part looked near white.
- Look tools: `tools/look/conc.js` (`K.fbAll(siteId)`: every view a footbridge is looked at from, in its own axes). On
  `tools/look/run.html`, never `/`, when the pane is hidden.

What the look rings found, and what was done (each design shot from 23 to 31 views, `K.fbAll`, High):

- every concrete stairs had no risers (each step's hidden face was kept and its riser left out): seen only from the foot;
- stairs at Kaneshie came down on the carriageway: a stairs now goes further along the road before it turns to it
  (`off_road`), a mapped ramp's line stops at the kerb and a straight stairs goes down beside it (`beside`). Over the 32
  sites nothing low stands in a carriageway but at two: a ramp's foot 95 m from fb-1549213110, where the road bends away
  from the straight bands `roads` gives, and fb-936532709, whose mapped ramp lies in the service lane beside it;
- the truss stood on every gap between carriageways, as four humps: its spans are now as long as they can be, one or two
  meeting on the median, as at Lapaz and Tetegu;
- Kaneshie's shop-side end ran into the building's balconies: brought in 2.8 m (`TRIM` in footbridges.py);
- the traced shapes were still drawn in blocks without an edit (an early `return null` in buildingEditsFor);
- blue-leaning greys read as blue paint under the game's sky: the steel and rail paints are warm-neutral now.
- a street bin stood in a stairs and stubs of a compound wall beside it: bins are not placed on a way up
  (`buildingDetail.ts`) and a piece under 2.5 m left beside a cut is dropped (`walls.ts` STUB);
- on Low and Medium the concrete was brown, like earth (the road material's plain concrete averages #8a8172): its clean
  concrete, toned down, instead;
- the arch's beams, towers and bents are painted much darker than its tubes, as at Mallam (`body()` in footbridge.rs).

In the editor: each tab opened; kind of concrete, design, stairs, ramps, rails and piers changed and undone back to the
same record; a footbridge placed by hand (truss and box), duplicated and undone. Nothing was saved.

Checked besides High by day: Low, Medium and Ultra (three bridges, 7 to 10 views each) and Ultra at night (six views). The
building's six tabs opened, walls made concrete and undone. Not looked at after this: barriers and buildings on Low,
Medium and Ultra, crash damage on them, the Shops tab, and most of the 32 sites (seven were shot).

Cost not measured (side sessions do not: the main session's queue). What it scales with: the footbridges within
`structures.ts`'s reach, three meshes each; 397,522 triangles over all 32 sites.

Open: collision keeps the pipeline's old decks under the footbridges (`withoutZones` in gen.worker.ts), so what is walked on
is not the new stairs and ramps; walls and bins are cleared for the mapped ways only, not for ones laid by a setting or a
bridge placed by hand; advert boards, lamps, clearance signs and rust are not modelled. Seen once in a look run: the
browser lost the WebGL context and gave it back, and the picture stayed black (three's `maxTextures` back at 16 shows it);
nothing in src handles that. A second full round had none.
