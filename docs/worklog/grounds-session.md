# Grounds and roads upgrade (3 Dec 2026)

Kobina, 3 Dec 2026: "most of the dirt grounds just look glossy, flat, almost one color, no bumpy terrain ... when you
drive on dirt ground ... no place shows deformations, dust, mud (very watery of almost dry) ... make it possible to
edit dirt places ... places where I reshaped the curbs and they revealed dirt below instead of the tarred road
continuing ... on tarred roads, some places have dust ... but they look flat. in real life some places have leaves
and or a mix of sand and leaves at corners of roads. road marking also look flat ... I also can't quite edit road
markings". Then: "how the dirt grounds blend. it's sharp ... beach sand ... concrete grounds also show no texture or
wear ... the tooling should now allow doing all of these manually as well ... PBR textures that look real".

Nothing is committed. Shots are in `docs/screens/look/gd-*` (git-ignored).

## What was built

### The ground's own look (`Quality.groundDetail`: Low 0, Medium 1, High 2, Ultra 2)

A build-time define (`GROUND_DETAIL`). At 0 the code is not in any shader. It is arithmetic on noise the shaders already
have: no texture, no draw, no memory.

- **Terrain** (`src/render/terrain.ts`, the `GROUND_DETAIL` blocks):
  - Earth and laterite mottled red, brown and ash at three scales, with low bumps and damp hollows in the normal.
  - Dry ground's sheen taken down.
  - Class edges softened and broken into patches, so dirt no longer meets grass along a hard line.
  - Beach sand wet to dry from the waterline, a wrack line, trampled dips and wind ripples.
  - Concrete yards with slab joints, stains and cracks.
  - Level 2 adds the fine relief, the ripples and the wrack close up.
  - Every scale fades out by a pixel's size on the ground before it can shimmer. The whole look fades out from 300 to
    700 m.
- **Roads** (`src/render/roadMaterial.ts`, with the GLSL both share in `src/render/groundGlsl.ts`):
  - Earth roads (`DIRT_MAIN`, laterite, gravel and rough laterite): patches, mounds, damp hollows and a few leaves.
    Wheel ruts are decals (kind 7).
  - Concrete wear (`CONC_MAIN`).
  - Dust and leaves at the edges of paved roads, against the kerb or verge, thick enough there to hide the edge.
  - Loose earth spilt outwards over laterite roads' edges (spill decals in `edgeDust`). A spill starts 0.45 m inside
    the road, so the road's straight edge sits under it.
  - Puddles (kind 15).
  - Raised paint: thermoplastic markings stand 2 to 3 mm proud with rounded edges, in the normal, close up only.
- **Scan albedo flattened in the pipeline** (`pipeline/accra_pipeline/textures.py` `flatten()`): an FFT Gaussian
  high-pass on luminance takes the tile-scale shading out of the ground and road scans, so a yard no longer shows the
  scan's tiles as a grid from the air.
  - `public/textures/{roads_albedo,roads_albedo_etc1s,ground_albedo}.ktx2` and `roads.json`/`ground.json` were
    replaced from `pipeline/cache/textures/stage-flat`.
  - The old files are in `pipeline/cache/textures/backup-2026-12-03/`.
  - Normal and ORM files are byte-identical to before.

### The look painted by hand (any map, not only Accra)

- In the editor, **Paint Ground** has four look layers (`src/gen/groundPaint.ts` `LOOK_CLASSES`):
  - **Wet**: damp and dark, then mud, then water standing in the hollows.
  - **Leaves**: fallen leaves, dried and green.
  - **Dust**: pale dust over the ground and the roads.
  - **Bumps**: rougher ground, with mounds, clods and dips.
- Shift with a look picked takes that look back. Each layer's Properties can switch it to another look or to its
  eraser.
- `src/render/groundLook.ts` keeps one RGBA texel per 10 m cell over the painted blocks plus a margin, filtered. The
  terrain and the road shaders read it with one fetch (`uLook`, `LOOK_MAIN`).
- Nothing exists until something is painted: no texture, no memory, and the reads are skipped (`uLookOn`).
- Wet surfaces:
  - Water fills pores, so wet ground flattens the slope, the normal and the grain.
  - Roughness goes down in proportion to the dry roughness, so cracks stay rougher than stones.
  - Puddles form where the noise is low, on rotated multi-octave noise so no lattice shows from the air.

### Tyres on soft ground (`src/game/tyres.ts`, `?game=1`)

- What the ground is made of comes from the page (`Soil`: the ground's class, the look painted on it, the rain).
- A track is drawn pressed in: the floor goes down, a lip of earth is pushed up on each side, and it is lit by the sun
  from its slopes. The tread prints in the floor when dry. Wetter ground makes it darker and smoother, with water
  standing in it when soaked.
- Dry, dusty ground past a walking pace leaves a trail of dust that hangs and swells. Wet ground throws clots of mud
  instead. Both come from the existing pool of puffs.
- Tracks fade over time: rubber over 2 minutes, a worn track over 4, a track in mud over 6.

### Road markings made editable

A helper session did this. Its log is `docs/worklog/markings-edit-session.md`: picking, Properties, Draw Marking, 13
styles and the schema. Its open items are listed there.

### Reshaped kerbs

- **Kerb fills** (`src/gen/roads.ts` `kerbFills`, `src/gen/pockets.ts` `roadPockets`):
  - Bare ground left in the road by a kerb moved back is found on a fine grid and laid as the carriageway beside it.
  - A pavement behind a kerb moved onto the carriageway is carried forward to the kerb.
  - The fills are now made once with the chunk's road bed and kept with it (`Ctx.fills`).
  - Their ground is levelled like every other surface (`bedOf` marks them).
- **The real cause of "dirt below instead of the tarred road"** was the terrain's depth push (`terrain.ts`,
  `project_vertex`):
  - Ground goes 12 mm back in depth so flush roads win (`GROUND_BACK`, 18 Nov).
  - That push was done in clip space per vertex (`z -= P[3][2] * back / (w + back)`). This is exact at a vertex but
    not across a triangle.
  - A terrain corner just behind the eye (w a little under 0) took a large push the other way. Linear interpolation
    then pulled the big triangles round a low camera tens of centimetres forward, over the road, the arrows and even
    the kerbs.
  - Hiding the terrain at the spot showed the road whole underneath (`gd-kerbt-sheet.jpg`).
  - Now each vertex moves out along its own ray from the eye by `back` (the same pixel; the depth goes back by `back`
    times the cosine off the view axis), with sculpted ground's `FINE_BACK` added the same way. A triangle reaching
    behind the eye then stays behind the old one everywhere in front.
  - Seen at every low view at blocks 44,7 and 43,9: `gd-kerb1` (before) and `gd-kerb2` (after).

## How it was checked

- Look page `tools/look/run.html` on :5301, Ultra, `qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0`.
- **Navigating to the same URL with only the hash changed does not reload.** Use `location.reload()` or change the
  query (memory `look-page-reload-trap`). With `game=1` the look tool cannot move the camera: every view comes out as
  the chase camera behind the player's car.
- View modules (git-ignored):
  - `docs/screens/look/gd-look-views.js` paints block 43,8 in memory.
  - `gd-marks-views.js` lays the new marking styles at jn_a in block 44,7, in memory.
  - `gd-kerb-views.js` covers every edited kerb in the live edits, from the road, the air and grazing along it.
  - `gd-perf.js` does the GPU timing.

## Perf

### Made cheaper during the A/B

- **Roads' painted look** (`LOOK_MAIN`): its three per-pixel value noises cost 0.24 ms of the 0.42 a screen of painted
  road took at 1080p. They are now two reads of the wear-noise texture (four smooth noises a read, each read on its own
  rotated axes). That texture is now made on Medium too, where road wear is off (256 KB, registered as `groundDetail`;
  `createRoadUniforms(wear, ground)`, `main.ts`).
- **Medium's painted look on roads** keeps the colours, the gloss and the puddles. It drops the bump relief and the
  ripples: 0.26 against 0.32 ms. (It dropped the second noise read too, until the look check found Medium's road
  puddles round. The read is back: +0.04 ms a screen of painted road at 1080p, level 1, one paired run with the read
  folded to a constant [-0.078, -0.028]; a repeat came during a GPU slowdown, the base frame 39 to 55 ms, and is not
  used. In the same quiet page level 1 read 0.34 and level 2 0.50, where level 2's code had read 0.43 earlier: that
  run reads about 0.07 high throughout.)
- **Terrain**:
  - The detail's noises (`gn1..gn3`) are made once and shared by the ground's look and the painted look. They sit on
    rotated axes.
  - The painted look's edge takes the class borders' noise (`gj`).
  - The edges between classes take one pair of noises for all classes, instead of a noise per class.
  - The detail block moved after the grass, beside the painted look.
  - Medium's pools are still water (no ripple noises).
  - Puddle outlines take the class borders' 1.4 m noise wherever the fine scale is not made (Medium) or has faded with
    distance: +0.01 ms (level 1) and +0.02 (level 2) a screen of painted terrain, paired against the line before.
- **One-read painted look** (before the above): a second, noise-moved read of the look texture cost a dependent fetch,
  0.35 ms a screen.

### Numbers

How they were taken:
- Ultra page, 960x540 at DPR 2 = 1920x1080, `gd-perf.js`.
- The ground's meshes drawn N more times a frame with additive blending: Apple's GPUs shade only the front opaque
  fragment, so opaque copies at equal depth cost nothing.
- Synchronous renders, synced by a 1-pixel read of the frame's target. Pairs back to back in alternating order, the
  median of the differences over N + 1.
- Same-page old/new pairs come from `gd-terrain-old.js` (the old shader text put back at compile).
- Poses:
  - **Road**: (1600, -5800), 3 m up, looking straight down at the painted yard.
  - **Terrain**: (1660, -5830), 3 m up, straight down at bare concrete-class ground painted wet.
- Bench: `gd-boot.js`.

| 1080p, Ultra page | Level 1 | Level 2 |
|---|---|---|
| Road pose, nothing painted | 0.14 ms | 0.22 ms |
| Road pose, painted wet | 0.32 (was 0.53) | 0.43 (was 0.65) |
| Terrain pose, nothing painted | 0.38 | 0.51 |
| Terrain pose, painted | old - 0.20 (old 0.75) | old - 0.17 to 0.23 (old 0.87) |

- Terrain, new against old on the same page, paired: nothing painted +0.02 to +0.07 (inside the noise), painted -0.20
  (level 1) and -0.23 (level 2).
- From about 7:10 the GPU slowed: the same amplified frame went from 46 to 66 ms, and Brave was busy. Later absolute
  numbers read high and swing ±0.1 to 0.3 ms. The table's bare-terrain row is from the quieter tab before that.
- On Medium's own page (1600x900, `q=medium`), bare terrain read 0.38 to 0.42. That was taken during the slowdown and
  is not reliable.
- Draw calls, triangles, programs: unchanged (defines, not new materials).
- Memory: the look texture only where painted. Medium gains the 256 KB noise texture.

Per preset, against the ceiling for one always-on effect (`budgets.md`):
- **Medium** (level 1, 0.25 at 1600x900, which is 0.69 of 1080p's pixels):
  - Bare terrain: 0.26 scaled from 1080p, or 0.4 on its own page during the slowdown. At or over the ceiling.
  - Painted roads: 0.22.
  - Painted terrain: over.
- **High** (level 2, 0.5 at 1080p): bare terrain 0.51 (at the ceiling); painted roads 0.43; painted terrain about 0.65
  (over).
- **Ultra** (level 2, 1.0 at 1440p, which is 1.78x the pixels): bare terrain about 0.9; painted terrain about 1.2 (over).
- **Low** (level 0): no code in any shader.
- These are worst cases: a full screen of the ground, close, looking down. Painted ground exists only where it is
  painted.

Not measured:
- The decals' `GROUND_DETAIL` code (raised paint, ruts, spills, puddles). The A/B switched only the opaque ground
  materials.
- The tyres (game mode only) and the terrain's radial depth move (a few ALU a vertex).
- The bench flight, phones, M1 and Iris Xe, other browsers.
- A clean Medium and High pass at their bench viewports on a quiet machine.

## Look check (3 Dec 2026)

Shot in the game on the look page, Ultra and Medium, nothing saved (edits and paint in memory only). Sheets in
`docs/screens/look/` (git-ignored):

| Sheet | What it shows |
|---|---|
| `gd-kerbt-sheet.jpg` | the cause of "dirt instead of the road": the terrain hidden at the spot, the road whole underneath |
| `gd-kerb1-*` against `gd-kerb2-sheet.jpg` | every edited kerb in the live edits, before and after the radial depth move: road, air, grazing |
| `gd-kerb3-low` | the same at the lowest camera heights |
| `gd-conc1-airtop-pair` | a concrete yard from the air, before and after the scans were flattened (the tile grid gone) |
| `gd-g7-pairs.jpg`, `gd-ring7-pairs.jpg` | the 32 ground views (earth, laterite, sand, beach, concrete, junctions) against the last build |
| `gd-look7-pairs.jpg` | the painted look (wet, dust, leaves, bumps) at block 43,8 against the build before |
| `gd-7m-pairs.jpg` | Ultra against Medium |
| `gd-9m-pairs.jpg`, `gd-9m-rest.jpg` | Medium after the fixes below, against before |
| `gd-9u-pairs.jpg` | Ultra after the same fixes, against before |
| `gd-dry8m-sheet.jpg` | Medium's asphalt dry and wet at the same spot |

Found and fixed:
- Medium: the painted puddles were round discs, on the ground (the terrain had only its broad and middle noises there)
  and on the roads (one noise scale). The terrain's puddles now take the class borders' fine noise; the roads' take the
  second noise read on every level.
- A grid of soft squares over a laterite yard from the air: the roads' macro noise ran on the map's axes. Now on turned
  axes.
- Concrete bays shimmered far away: faded by pixel size.

Found, not changed:
- **Medium's asphalt cracking reads as a turtle shell.** With road wear off (Medium), worn and light asphalt gets a
  cellular crack pattern (cells about 0.45 m, in patches some 9 m across, darkened by 0.42). Close up it covers whole
  stretches of a lane as even polygons, dry and wet (`gd-dry8m-sheet.jpg`). It came with the road kinds (14 and 15 Nov,
  `roadMaterial.ts`, the `#else` of `ROAD_WEAR`), not with this work. Ultra and High draw road wear instead and do not
  show it. A first try at this (flattening the scan's normal more under water) changed nothing and was taken back.
- Medium's leaves are colour only by design (single leaves are level 2), so at the eye they hardly show.
- The faint cell pattern in earth ground from the air is the earth scan itself, on every preset.

## Open

- Medium's turtle-shell asphalt cracking (above).
- Concrete-class ground (class 8) reads a little olive in the ring shots.
- A yellow wavy line at block 44,6 (view e8 of the kerb set): not from this work, not traced.
- Perf: bare terrain detail is at or over Medium's and High's ceilings in the worst case, and painted ground is over on
  every preset (the Perf section). Kobina's call: what to trade.
- `src/main.ts` (shared) has three lines from this work: the noise texture made and registered when groundDetail > 0.
- The yard surface's straight south edge in block 43,8 has no spill decal (not found why; possibly an
  `otherRoadAt`/`onBorder` skip).
- Painted look boxes still show fairly straight edges where painted as boxes; strokes are softer.
- Markings, from the helper's log:
  - Pack rebuilds misplace city marking edits (`bakepacks.py` does not carry markings).
  - Arrows are white only, and Style resets Width.
  - Not exercised: Ctrl/⌘ multi-pick, Shift range, the right-click menu, cross-chunk drawn markings, Low/Medium.

## 4 Dec 2026: the art pass, and what it costs

Kobina's reply to the first pass, with six pictures (`docs/screens/look/pbr-refs/ref0..5.jpg`: his game's flat beige
speed ramp and hard road edge, "Your lane markings", three GTA references): the frame rate fell to about 30 fps at
60 Hz and 44 at 120 Hz; no sand close up on the beach; "can't see the lane marking thickness"; "the dirt merging is
utter trash"; "the concrete is the worst ... expansion gaps just anywhere ... lacks depth and weathering"; "why
didn't you get the PBR textures"; "Work on the things before baking/packing and benchmarking". Then: "I want a AAA
GTA 6 level art".

### What changed

- **Scans** (Poly Haven and ambientCG, CC0, 1K, through `pipeline/accra_pipeline/textures.py`; listed in
  `ATTRIBUTION.md`): roads' asphalt (tarred_gravel, asphalt_02, asphalt_04), concrete (brushed_concrete,
  cracked_concrete_02), laterite and gravel; the ground's nine classes, plus three layers no class has, laid by the
  shader: wet sand and shingle on the beach, a second stained concrete. `flatten` / `flatten1` take a scan's own
  light and shade out at the tile's scale, or it reads from the air as a grid of soft squares.
- **Concrete grounds**: no joints laid out on the map. Two pours mixed by a noise, the stained one's edge ragged by
  the scans' heights; damp, mould, washed laterite, cracks, leaves.
- **Earth**: the classes' borders broken by the scans' heights (`hb`), soft between soils; a warp on the scan's
  coordinates; the scan's grain again at five times the scale at the feet.
- **Beach**: wet to dry from the waterline (the wet sand layer), shingle and a wrack line, ripples.
- **Road edges**: a verge of the ground's own earth over every free edge of a paved road, in tongues, in over the
  asphalt and out over the ground (`edgeDust` parts, `DK.dust` in the decal shader). Earth roads spill out the same way.
- **Speed humps**: asphalt, with worn yellow triangles; no beige slab.
- **Paint**: a thickness (its near edge raised, lit by its slope), worn off the aggregate.
- **Standing concrete** (`groundGlsl.ts concWeather`, `heroMaterial.ts CONC_WEATHER`, `BridgeEnv.weathered`): rain
  runs, mould, washed streaks on decks' sides and soffits, piers, parapets, retaining walls and the landmark models'
  concrete; the ground's splash on piers' feet.

### Why the ground cost 1.85 ms, and the cut

Measured after the art pass (Ultra page, 960x540 at DPR 2, terrain pose): level 0 to 2 was **1.85 ms** a screen of
ground (3 Dec: 0.51). Found by switching shader text on one page (`docs/screens/look/gd-var.js`), not by guessing; the
first three guesses (one read a class, a fast path for one class, explicit gradients) saved nothing.

- **On Apple's GPU through ANGLE, a local array indexed by a loop counter is kept in memory, and so is a `const`
  array looked up by a variable.** The four-cell loop over `c[k]`, `w[k]`, `m4[k]`... cost whether or not its
  branches ran. The loop is now written out by JS with constant indices (`G_CELL`, `G_MIX`), the small loops too, and
  the gain table is a uniform (`uGGain`). Dynamic branches do skip texture reads on this GPU.
- The second layer of a cell (stained concrete, wet sand, shingle) is read only within reach of its edge (`gCell`).
- Same page, old against new, paired: level 2 **-1.22 ms** [-1.41, -1.14], level 0 **-0.42** [-0.45, -0.39]: the
  plain ground is cheaper on every preset. Picture unchanged (`pbr16-cut-pairs.jpg`).

### The verge strips

- First built in the road base job: along every road within `roadRadius` (3.2 km on Ultra). Fresh pages, same pose
  order, ground detail off / on: geometry 278.4 / 299.7 MB at the yard (roads 76.7 / 99.1 MB), 860,000 decal
  triangles loaded of which 657,000 were strips.
- **Moved to the near detail job** (`buildRoadDetail`, mesh `decals_dt_`), so they exist within `lod0Radius` only
  (260/350/450/600 m). `edgeDust(..., part)`: 0 the base's plain strip, 1 the outer half metre (roads with no wear
  drawn: Medium), 2 the whole verge (roads whose wear the shader draws). After: geometry 280.6 MB, roads 76.8 MB;
  319,000 decal triangles loaded. The detail decals draw before the base's (render order 0 against 10), so edge
  paint lies over the verge.
- Triangles drawn swing from frame to frame with the shadow cascades (yard: 3.5 M least, 3.95 M median, 5.5 M most
  over 40 frames), so single readings of `stats().tris` compare nothing. The memory figures are steady.
- **The strip's shader**: all strips against none cost 0.77 ms a frame at a road's edge close up and 0.81 at the
  hump (2560x1600, Ultra). By ablation: two thirds was the work before the alpha test, and in that the earth's
  colour: its seven arithmetic noises 0.20, its three texture reads next to nothing; the tongues' two noises 0.07;
  lighting the pixels that show 0.28. Now the alpha is found first, from the one height it needs, and the colour
  only where some earth shows: **0.62** [0.61, 0.63] and **0.69** [0.67, 0.72]. Picture unchanged (pbr17 against
  pbr18, the ground's pixels equal but for 0.01%).
- Not done: the colour's noises as reads of the wear-noise texture (0.2 ms there at most; it would change the
  verge's tone against the earth roads', which use the same function).

### Numbers (Ultra page, 1080p, `gd-perf2.js`, N = 8, median of paired differences, quartiles in brackets)

| Pose | Level 0 to 2 | Level 0 to 1 |
|---|---|---|
| terrain, straight down, 3 m | 1.10 [0.99, 1.17] | 0.92 [0.76, 0.95] |
| beach, straight down | 1.24 [1.14, 1.35] | 1.02 [0.99, 1.18] |
| road, straight down | 0.47 [0.32, 0.52] | 0.44 [0.25, 0.58] |
| hump, close | about 0.66 (noisy) | 0.61 [0.60, 0.61] |
| painted road, low | 0.39 [0.35, 0.39] | 0.33 [0.31, 0.35] |
| yard, eye level | 0.68 [-1.06, 0.72] | 0.62 [0.60, 0.64] |
| under the flyover | 0.62 [0.60, 0.63] | 0.56 [0.55, 0.57] |
| Alajo, a pier close | 0.47 [0.44, 0.50] | 0.40 [0.39, 0.43] |
| from the air (hump road) | 0.74 [0.69, 1.41] | 0.64 [0.63, 0.65] |

- Against the ground as it was before the field existed (the old level 0), level 2 at the terrain pose is +0.68 and
  level 1 +0.50.
- These pairs switch the level on one page, so they hold the verge strips' geometry on both sides; the strips' own
  cost is the paragraph above (taken at 2560x1600, not at 1080p).
- The reference frame read 25.9 ms at the start and 34.3 at the end (Spotlight: `mds_stores` at 70 to 95% of a
  core): the later poses carry the wider spreads.
- Against the ceiling for one always-on effect (0.1 / 0.25 / 0.5 / 1.0 ms): **over on Medium and High** at every
  pose with ground in it, at or over on Ultra for a screen of ground. Kobina's call.
- Not run: the bench flight (Kobina asked for the work before the benchmarks); Medium's and High's timings on
  their own pages; any other machine.

### Why the game ran at 30 and 44 fps (measured on the plain game page, in the pane)

The frame is bound by pixels. In the pane (1412x1069 CSS, High's 1.75 pixel ratio: 4.6 M pixels, 2.2 times 1080p)
the frame took 18.6 ms at the beach and 24 to 25 ms in the city (median); at pixel ratio 1 both fit a 60 Hz frame.
Ground detail's share on High at that size, before the cuts: +1.9 ms at the beach, +0.7 to 0.8 in the city. The other
23 to 24 ms is there with ground detail off and was not bisected. The page he had open was the look page on Ultra
(pixel ratio 2).

### Timing-tool traps found

- Road pieces that stream in after `setup()` are not hooked, and the game gives a road piece a new `onAfterRender`
  when it streams in again: call `setup` at each pose (`gd-perf2.js` marks the hook on the function).
- Shadow cascades redraw on some frames: the first pair after a pose is noisier.
- A javascript_tool call holds two poses at most (45 s).
- Shots are never taken with the amplification on (`__gdAmpObj.N = 0`).

### Look check (4 Dec)

Shot in the game on the look page; sheets in `docs/screens/look/` (git-ignored): `pbr18-pairs.jpg` (his six pictures
beside the game), `pbr16-final.jpg` (26 views, Ultra), `pbr16-soffit.jpg`, `pbr17-roads.jpg` (20 road views after
the verge move), `pbr17-air.jpg` (the hump road from 60 to 600 m up), `pbr17-edgepaint.jpg`, `pbr18-medium.jpg`
(16 views on Medium), `pbr15-high.jpg`, `pbr15-low.jpg`.

Still wrong, or not looked at:
- Soffits: no girders, facets show, lighter and flatter than his GTA 6 picture; their neutral grey is a tint laid
  over the lit chain, which lights down-facing faces by sky blue alone (the lighting's matter).
- Alajo: stains are smeared streaks, no fine grain, posters flat white, greenish grey where the reference is a warm
  dark brown; riprap streaks; plot walls clean white beside weathered structures.
- The sparse-ground scan reads as scales from 9 to 20 m up; the concrete scans' litter, brush bars and a round stain
  repeat.
- Medium: the turtle-shell asphalt is plain on the hump road; the ground from the air is blotchy and soft.
- Authored buildings' concrete finishes (1, 7, 11) weather too and were not looked at on a building.
- A pole stands in an open drain pit at (1715.8, -6046.7); a strip of earth between two kerbs at (2161.5, -6062.4).
  Not from this work.
- Not checked: night, a low sun, High's and Low's road edges after the verge move, game-mode tyres and dust, cars on
  the hump, the marking editor.

## 4 Dec 2026: where the whole frame goes (Kobina: "find the other 23 ms")

No game code changed for this. Kobina found the perf block of the reply before "nonsense": he wants it in plain words
(a picture takes X ms, 60 a second needs 16.7), not the template's table.

### How it was timed

`docs/screens/look/frameprof.js` (git-ignored) on the look page (`tools/look/run.html?ui=0&q=high`, street life on,
noon, sounds off). The look page drives frames from a worker; the tool takes that queue over and calls the game's own
frame callback K = 12 times back to back, then reads one pixel of the canvas **and of the composer's two buffers**
(which waits for everything on the GPU): uncapped ms a frame, with the main thread's share beside it. `pair(A, B)`
alternates two states for 4 to 8 rounds with three settling frames after each switch and gives the median of the
differences with quartiles. A group's own shading is found by drawing it in one flat colour (it still covers what it
covered); hiding it also uncovers what is behind. Pane emulated at 1412x1069 CSS (the pane's own size that day):
canvas 2471x1870 at High's 1.75, 4.62 M pixels. Machine load 1.9 to 2.0, one game tab.

Traps: with the last pass off nothing reaches the canvas and a canvas read waits for nothing (anti-aliasing "cost"
4.5 ms until the composer's buffers were read too); never swap the `skyquad`'s material (main.ts reads its uniforms
each frame; a frame that throws kills three's loop, so `step()` re-queues it); single readings of `stats().tris`
swing with the shadow cascades; the first reading after a long pause is high (settle first).

### The frame, High, 4.62 M pixels

| Pose | Frame | Draws / triangles |
|---|---|---|
| `paint_low`, a junction street at (2110.4, -6142.3), eye level | 19.2 to 20.7 ms (six readings), main thread 3.3 to 4.0 | 522 / 4.19 M |
| `yard_eye`, a yard with trees at (1660, -5830) | 21.8, 21.9 | 466 / 3.94 M |
| `street` of tools/profile.mjs (1089.5, -4326.9) | 16.6 | |
| the bench's start, 150 m up (1452, -7145) | 16.7 | 612 / 5.59 M |

Against pixels at `paint_low`: 1.16 M 8.09 ms, 2.07 M 11.53, 4.62 M 19.9: **about 4.2 ms + 3.4 ms per million
pixels** (the middle point is 0.3 off the line). `yard_eye`: 11.91 at 2.07 M, 21.8 at 4.62 M. The bench pose: 11.26
and 16.65.

Switched off one at a time at `paint_low` (median difference, quartiles), then the same at the yard and from the air:

| What | junction | yard | 150 m up |
|---|---|---|---|
| every surface in flat grey (`scene.overrideMaterial`) | -10.53 [-10.61, -10.35] | -12.87 | -9.32 |
| sun shadows (`lighting.debug({shadows})`) | -4.12 [-4.2, -4.07] | -5.16 | -4.25 |
| ambient occlusion | -3.03 [-3.1, -2.93] | -3.17 | -2.57 |
| `scene.environment = null` (the probe's light on every lit material) | -1.97 [-1.97, -1.51] | -1.92 | -1.82 |
| vegetation in flat colour | -1.97 | -4.64 | -2.2 |
| landmarks and hero buildings in flat colour | -1.63 | -0.57 | -0.56 |
| grade pass -0.61, FXAA -0.5, sky march -0.49, fog 0, fountain / ocean composite / river plume passes 0 | | | |
| `chunk_` buildings flat -0.51, `detail_` -0.48, props -0.22, roads -0.18, walls -0.16, glass -0.1, decals 0 | | | |
| street life hidden -0.64, -0.91; grass hidden -0.15; terrain hidden: noisy (-0.68, +0.61) | | | |

Shadows at a quarter of the pixels cost 2.0 ms: about 1.3 ms of drawing the maps (1 ms of it on the main thread) and
0.6 ms per million pixels of lookups (2.8 ms at 4.62 M). Ambient occlusion at a quarter of the pixels 0.84: all per
pixel. So the junction's 20 ms reads: materials' own texturing and shading 5.7 (10.5 less the shadow lookups and the
environment), sun shadows 4.1, ambient occlusion 3.0, environment light 2.0, grade + FXAA + sky 1.6, the rest
(submission, geometry, flat fill) 3.6. The parts were switched off singly, so they overlap a little; the two
remainders make the sum fit.

### Ground detail's share, same timer (one page load each, on / off / on)

| Pose | on | `groundDetail:0` | on again |
|---|---|---|---|
| `paint_low` | 19.4 to 20.7 | 18.5 | 19.24 |
| `yard_eye` | 21.8 | 20.13 | 21.89 |
| `street` | | 16.95 | 16.64 |

So +0.7 to 1.0 ms at the junction, +1.7 in the yard (bare earth fills the view), nothing measurable on Ring Road.

### Then and now, at the bench's picture size (1919x1079, 2.07 M pixels)

`docs/perf` High flight p50: 8.6 (12 Oct), 8.0 (14 Oct), 8.8 / 8.5 / 9.0 (20 to 22 Oct), 10.39 (28 Oct), fpsAvg 105
to 122 through October. No bench since (Playwright stopped on 6 Nov). Today, standing still at nine points along
`BENCH_PATH`, 150 m up, pitch -12: 9.9 to 11.9 ms, median 11.0 (the flight also streams, so the like-for-like
growth is a little more). About +2 ms in six weeks, +0.6 since 28 Oct: the game did not double in cost.

### Why he sees 30 and 44 fps

His screens (`system_profiler`): the laptop's 3024x1964 Retina (120 Hz) and an external 4096x2304 shown as 2048x1152
at 60 Hz, both at device pixel ratio 2, so High draws 1.75 x 1.75 pixels a point. A full window is about 4.0 to
4.6 M pixels on the laptop (17 to 22 ms: every third 8.3 ms tick, 40 fps, or between two and three) and about 6.5 to
7 M on the external (26 to 28 ms by the line above, **not measured**: every second 16.7 ms tick, 30 fps). The 110 to
118 he remembers matches October's bench at 1080p; what window he had then is not known.

### Open (his call)

There is no render scale: `pixelRatioCap` is the only control of how many pixels the 3D scene is drawn at
(`main.ts:231`). By the line above, his pane at ratio 1.25 would be about 12.2 ms and at 1.0 about 9.3; the external
screen full window at 1.25 about 16.2, at 1.0 about 11.9 (worked out, not measured). 120 fps in a full laptop window
(8.3 ms) needs the per-pixel work cut as well. Proposed to him: a render scale that holds the screen's rate by itself
(the HUD at native size), then the per-pixel lighting (ambient occlusion 3.0, shadow lookups 2.8, environment 2.0).

## 4 Dec 2026: the render scale that holds the screen's rate

Kobina: "yes, build the render scale. make it togglable and toggle available in debug panel. question: will the game
look less sharp or pixelated?"

### What it is

`src/core/frameHold.ts` (`FrameHold`), driven from `main.ts`'s loop (`hold.skip(time)` at the start, `hold.end(...)`
at the end). It changes how many pixels the 3D scene is drawn at (`renderer.setPixelRatio` + `lighting.setSize`, the
window-resize path); the browser stretches the canvas to the window; the HUD, labels and editor are page elements and
stay at the screen's own sharpness. It never goes above the preset's `pixelRatioCap` and never below the preset's
`scaleFloor`.

- `Quality.frameHold`: 0 off, 1 on where the frames are the browser's own (not the harness, not a page whose frames a
  tool drives), 2 on wherever asked. All four presets: 1.
- `Quality.scaleFloor`: Low 0.75, Medium 0.85, High 1.0, Ultra 1.0 (cap: 1.5, 1.5, 1.75, 2).
- Switches: the editor's Debug drop-up, "Frame rate" > "Hold the screen's rate (render scale)" with a "Now" line; the
  `?debug` panel's "Hold the frame rate (render scale)"; `?qset=frameHold:0`; `__accra.frameHold.setEnabled(v)`,
  `.pin(ratio)` (0 lets go), `.status()`; the perf overlay's `hold:` line.
- Off: the scale is the cap, `skip()` and `end()` return at once, no fence is made.

### How it decides

It measures the screen's tick (the median of the browser's frame times while frames are on time), then every eighth
frame puts a fence after the frame before and after the sampled frame, and polls them about once a millisecond
(`Atomics.waitAsync`, a timer where that is missing). GPU time = when the sampled frame's fence signals, less the later
of "the frame before finished" and "this frame was submitted" (a browser lets a frame queue behind the one being drawn;
one fence alone read 40 ms for a 20 ms frame).

- **Nothing is taken unless frames are really late.** Down needs frames slower than the rate held (interval over 1.04
  of it, or over 15% of frames late) and the reading over the budget. A plain over (reading over 1.1 of the budget)
  steps by a model (a fifth of the time fixed, the rest following the pixels, landing at 72% so it reads about 80%); a
  marginal over (over 96% with late frames, or 80 to 96% with over 35% late) is one notch (0.9 of the scale a notch).
- **Up by trials**: smoothed reading under 78% of the budget for 10 s with no late frames, one notch; undone within 3 s
  if it goes over; a step up taken back within 30 s doubles the wait (20 s to 160 s).
- **Half rate on 120 Hz and faster** (every second tick, 60 even) only when frames come at under two thirds of the
  screen's rate; back to every tick only where the readings say some scale fits one tick.
- **Do no harm**: where the lowest scale brings frames no faster than where the steps down began (within 10%), or a
  step shows the time does not follow the pixels (under 15% to gain at the floor), it goes back to the scale it had and
  leaves it alone for 60 s, doubling to 600 s. The note then reads "below it; fewer pixels did not help, so none are
  taken". Where the main thread is the limit: "(the processor is the limit)", and no pixels are taken.
- A change of scale is applied at the start of the next frame, never inside one; samples from loading, streaming
  passes, a covered or still page and the first 2 s of flying are dropped.

### The finding that shaped it: this GPU slows itself when it has time to spare

`docs/screens/look/spaced.js` (single frames spaced T ms apart, GPU time by a fence, against frames back to back),
High, junction, the pane at 1412x1069 points:

| Scale | back to back | one every 16.7 ms | one every 33 ms | one every 50 ms |
|---|---|---|---|---|
| 1.0 (1.5 M px) | 9.8 ms | 11.7 | 22.8 | 36 to 38 |
| 1.75 (4.62 M px) | 20.1 | 21 to 22.5 | | |

The Apple GPU runs about 70% busy whatever it is given: a frame with time to spare takes longer. So a reading near the
budget is true, a low reading says only "there may be room", and a high reading while every frame is on time is the GPU
idling slow, not cost. The main thread on a hidden page slows the same way (5, 11.5, 15.8 ms callbacks at 33, 66,
150 ms spacing). Hence the rules above: late frames decide, readings only size the step.

### Measured, on a stand-in for a screen

The Browser pane's page stays hidden (the Claude window was not on screen), so the browser's own frames could not be
used. `docs/screens/look/holdtest.js` takes the look page's frames over and ticks a timer at the screen's period; a
frame starts on a tick only while no more than `pending` earlier frames are still on the GPU (a fence each).
`pending` 1 (one frame may queue, as a browser's pipeline allows; his 44 fps on the laptop fits it) is the model used;
`pending` 0 (one at a time) decays even with the controller off and was used only to prove the do-no-harm rule (it
went back to full scale with the note). `holdrun.js` runs it: controller off 4 s, then on, a line every 2 s. Apple
M3 Pro, the pane's Chromium, 1412x1069 points at device pixel ratio 2, noon, the junction (2110.4, -6142.3) unless
said. Frames a second, off then on:

| Preset, screen | off | on | scale it settled at |
|---|---|---|---|
| High, 60 Hz | 45 to 47, uneven, at 1.75 | 62.5, every frame on its tick | 1.15 within about 2 s; tries of 1.28 held for seconds and taken back |
| High, 120 Hz | 50 to 53, uneven | 62 to 63, every second tick | 1.15, then 1.28 held |
| High, 150 m up, 60 Hz | 48.4 | 62.5 | 1.15 |
| High, 150 m up, 120 Hz | 51.7 | 62 | 1.15 |
| Medium, 120 Hz | 111 (12% of frames late) | 122 to 125 | 0.85 (its floor) |
| Low, 120 Hz | 114 to 120 | 122 to 124 | 0.98, then 1.09 |
| Ultra, 60 Hz | 17.2 at 2.0 | 50 to 56 | 1.0 (its floor): 60 is out of reach at this size here; "below it at the lowest scale" |

(The stand-in's timer runs a few percent fast: 62.5 is its 60.)

- The frame a change happens in: High 7 to 16 ms, Medium and Low 21 to 23 ms, Ultra 62 ms (the targets are remade).
  Changes are one at the start, then tries 10 s or more apart with the waits doubling.
- The controller's own cost on the main thread: about 0.02 ms a frame (poll 0.0115, `end` 0.0088, `skip` 0.0014).
- Off: 2471 px wide at 1.75 as before, back-to-back frame 20.1 ms as before.

### Sharpness (look check, High, noon)

`hold-views.js` pins each scale (1.75, 1.42, 1.28, 1.15, 1.0) at eight views and saves the drawing buffer;
`hold-sheet.py` stretches each to the screen's pixels as the browser does (bilinear) and cuts the same 600x420 piece
from each: `docs/screens/look/hold-sharpness.jpg` (7 views by 5 scales; `ring_rd` landed against a wall and was left
out), `hold-contact.jpg` (whole frames). Sent to Kobina.

- 1.42 and 1.28: a little softer; lamp posts and wires a little thinner. Hard to tell without the full-scale shot
  beside it.
- 1.15: fine grain on the ground (asphalt, paver joints, bark) starts to smooth; far kerb stripes and window grids
  from the air lose contrast.
- 1.0: clearly softer: far thin things (lamp posts, kerb stripes, window grids from 150 m) break up or fade, ground
  grain mostly gone, cloud edges' pattern coarser. Not blocky on the city.
- **The sea near the shore is the exception**: its sparkle is already drawn below the picture's resolution and its
  squares show at 1.0 (they are there, smaller, at 1.75 too).
- Whole frames at 1.0 (junction, beach): nothing misaligned or broken by the resize (sky, shadows, ambient occlusion
  and the sea's composite in place).
- Not looked at: night, a low sun, Medium's and Low's floors (0.85, 0.75), Ultra.

### Not verified

- **A visible window with the browser's own frames.** Everything above is the stand-in. The real tick measurement, the
  real back-pressure, half-rate pacing by the browser's frame times and his two screens are untested: his check with
  the Debug switch is the test. Worked out from the pixel line, not measured: the laptop's full window on High holds 60
  (half of 120) at about 1.15 to 1.28; the 4K external holds 60 at about 1.0 (2048x1152 drawn, stretched to 4096x2304:
  7.2 M pixels at the cap would be about 29 ms).
- Other GPUs (the self-slowing is Apple's; the rules do not depend on it), other browsers, phones.
- The `?debug` panel's checkbox was not clicked (the editor's switch was: on, off, the scale back at the cap, no
  console errors).
- No bench flight (Playwright is not run since 6 Nov).

### Report

```
Perf: render scale that holds the screen's rate (Quality.frameHold, Quality.scaleFloor)
Scales with: nothing in the city; one fence pair every 8th frame, polled about once a ms; scale between the preset's
  scaleFloor and pixelRatioCap (low 0.75..1.5, medium 0.85..1.5, high 1.0..1.75, ultra 1.0..2.0)
Frame, off -> on (frames a second on a stand-in screen, pending 1, M3 Pro, 1412x1069 pt at dpr 2, junction):
  high 60 Hz: 45-47 uneven -> 62.5 on every tick, at scale 1.15
  high 120 Hz: 50-53 uneven -> 62-63 on every second tick, at 1.15 to 1.28
  medium 120 Hz: 111 -> 122-125 at 0.85     low 120 Hz: 114-120 -> 122-124 at 0.98 to 1.09
  ultra 60 Hz: 17.2 -> 50-56 at 1.0 (worst case: 60 not reached at this size)
Draws / triangles / GPU MB / heap MB: unchanged (targets are remade at the new size; no new targets)
Main thread: +0.02 ms a frame on; 0 off. A change of scale: one frame of 7-16 ms (high), 21-23 (medium, low), 62 (ultra)
Worker: none   Download: none
Per preset: low on, floor 0.75; medium on, floor 0.85; high on, floor 1.0; ultra on, floor 1.0
Bench flight: not run (no Playwright since 6 Nov; the harness page has frameHold off by design)
Not measured: a visible window with the browser's own frames, his two screens, other GPUs and browsers, night
```

### Open (his call)

- The floors: High and Ultra stop at 1.0 (one drawn pixel a point). Lower would hold 60 on more screens and look
  softer still.
- What would let it hold a higher scale: the per-pixel lighting (ambient occlusion 3.0 ms, shadow lookups 2.8,
  environment light 2.0 of 20 at 4.62 M pixels).
- What would make a low scale look better: a sharpening step after the stretch, textures picked one step sharper at
  low scales, the sea's sparkle at the picture's own resolution.

Tools (git-ignored with the shots, `docs/screens/look/`): `spaced.js`, `holdtest.js`, `holdrun.js`, `hold-views.js`,
`hold-sheet.py`, on `frameprof.js`.

## 5 Dec 2026: the switch did nothing on a real browser (fixed)

Kobina: "toggling it shows no difference". Three faults, all in `src/core/frameHold.ts`; the 4 Dec stand-in hid them.

1. **No GPU readings with the GPU behind.** When the GPU falls behind, the main thread waits inside the GL calls. Every
   fence poll then comes late and every sample was dropped (none in 765 frames, on a stand-in that lets frames run
   ahead of the GPU), and the wait was counted as main-thread time (11 to 21 ms), so the note said "(the processor is
   the limit)" and nothing moved. The 4 Dec stand-in held each frame until the GPU was done, so the main thread never
   waited.
2. **The screen's tick read short.** In the app's browser pane the browser's own frame timestamps jitter (14.7 to
   18.6 ms round a 16.67 ms tick). The probe took the shortest of eleven intervals (14.7 to 16.4), so the budget was up
   to 12% short and frames on time looked late: with fault 1 fixed it stepped 1.75 down to 1.28 on a page already
   making 59 of 60. The probe now takes the median (16.66 to 16.99 every time).
3. **Long frames left out.** The smoothed interval leaves out anything over six ticks. With frames running ahead the
   GPU held some for 130 ms at a time, the rest came quickly, and the first frame-time path saw "on time" and stepped
   back up to 1.75 at 67 a second.

What changed:
- **A frame-time path** (`byInterval`) for when no fence time comes back for 0.6 s: each second of frames decides,
  long ones included, by its mean interval with the longest left out (one hitch decides nothing) and its share of late
  frames. Slow: a step down, sized from that interval as if it were the GPU's time (it is at least that), to land at
  80% of the budget. On time for ten seconds: one notch up on probation, back-off as before. Once frames are on time
  the fences read again and the GPU path takes over.
- The main thread's time is believed only while the GPU reads under 80% of the budget.
- The step-down and holding logic is shared by both paths (`over`, `held`).
- The Debug "Now" line adds ", going by frame times (no GPU timings come back)" while that path decides.

### Measured

- **Real page, browser's own frames** (the app's pane on a 60 Hz screen, High, 1280x800 window = 3.1 M pixels at
  1.75, junction street, `docs/screens/look/holdreal.js`): off 48.8 a second at 1.75, uneven (56 of 243 frames took two
  ticks) -> on: 1.28 after 1.7 s, 60 on every tick; tried 1.42 (held), then 1.57 (57 a second, undone within 3 s);
  stays at 1.42, 60 a second.
- **Stand-in, frames run ahead** (holdtest `pending` 50), 120 Hz: off 65 to 68 uneven (about seven 130 ms stalls a
  second) -> on: one step 1.75 to 1.0 at 1.2 s, then 118 to 128 a second, no change in 40 s; no fence sample in the
  whole run.
- **Stand-in, frames held to one queued** (`pending` 1), 120 Hz, the GPU path: off 65.8 uneven -> on: 1.42 at half rate
  at 6.7 s, a notch up to 1.57 at 17 s, an even 60. As on 4 Dec.
- The stand-in with frames run ahead is no guide to the fences: 50 frames queue there (one read 62 ms) where a browser
  queues two or three.

### Not verified

- A 120 Hz screen with the browser's own frames (the pane is on the 60 Hz one); Brave; his full window sizes; night.
- After loading, while the city streams in, frames are late and the scale steps down; it climbs back a notch every
  ten seconds or more (1.0 to 1.75 is five notches). Seen on the real page (at 1.0 when it went idle). Open: hold the
  steps up back less, or ignore the first seconds after flyable.

```
Perf: render scale, frame-time path and tick fix
Scales with: nothing in the city
Frame, off -> on (frames a second, real page, app pane, 60 Hz, High, 1280x800, junction): 48.8 uneven -> 60 at 1.42
Draws / triangles / GPU MB / heap MB: unchanged
Main thread: one clock read and a few compares a frame more (not measurable); a change of scale as before
Worker: none   Download: none
Per preset: unchanged (frameHold 1 everywhere; floors 0.75 / 0.85 / 1.0 / 1.0)
Bench flight: not run (the harness page has frameHold off by design)
Not measured: a real 120 Hz screen, Brave, his window sizes
```

## 5 Dec 2026: tiling, cracks, the kerb dirt, the leaves, the dirt blends

Kobina, on the 3-4 Dec ground and road work, with three pictures (Nii Haruna Quaye Close, the car park by the Court):
1. "the worst one is texture tiling and repetition. i hate it and hence forth we need a rule to make sure it never
   happens" ... texture bombing, and "distance fade with a mask (a concept I want us to implement as a generic thin and
   use to define how things like grass, trees, buildings, texture, etc. fidelity, fade into the distance.)"
2. Cracks only in one or two places on a road, rare, and controllable.
3. "the dirt merging and fading into other dirt is well made in places but some are shit".
4. The new dirt at the road corners: back to what was there before.
5. The leaves at the corners show the road through them, lie where no tree stands, and are flat.

The rule is in CLAUDE.md ("No texture is ever seen repeating") and in memory.

### 1. Tiling: one sampler, one fade

- **`src/render/antiTile.ts`**: hex tiling (Heitz and Neyret 2018, Mikkelsen 2022). Cells fixed to the world, a little
  over half a tile across (`AT_CELL` 0.6; the ground's `GCELL` 1.3 m), each reading the scan shifted and turned by its
  own random amount, blended by the variance-preserving blend so seams look like cell middles. Every tiled scan goes
  through it: the terrain's layers and grain, the roads, their overlays and grass, the decals. Scans with a direction
  (brushed concrete, ripples) get shifts only. `Quality.antiTile` 1 on every preset (0 only to measure).
  - Tried first and dropped: IQ's smooth-noise shift (its flat places showed the tile plainly); weights moved by the
    samples' brightness (a network of light stars on asphalt from 12 m).
- **The scans' own marks taken out in the pipeline** (`pipeline/accra_pipeline/textures.py`): asphalt_02's cracks found
  and filled twice from clean neighbours; dirty_concrete's clumps of litter (24% of the scan) filled; the old concrete
  scan (cracked_concrete_02, cracks over the whole tile) swapped for ambientCG Concrete044D, tone matched. The plain
  surfaces flattened finer (`FINE_FLAT`: shade a tenth of a tile across out, grain kept): the crack fill's darker
  blocks had made a mosaic of hexagons. Normal maps' mean slope taken out (`unslant`): turned per cell, a leaning
  scan took the sun differently in each. Road albedo set 10.1 -> 9.7 MB.
- **The car park by the Court** had three more causes, all in the road shader: every row of a car park drew its
  patches from one seed (columns of patches from the air); each piece's tone by its own seed (a patchwork of
  straight-edged shades); both now by rows and by a noise fixed to the world.
- **`src/render/fade.ts`**: the one fade. A table of kinds (splat, grain, scanNear, scanColour, blades, groundNoise,
  painted, roadGrain, roadNear, leaves), each a near and a far distance and a mask's reach; one uniform array
  (`uFade`), `fadeK(f, dist, m)` in GLSL and `fadeAt(name, dist, m)` for CPU code. The mask is a noise the shader already
  has, so the line costs nothing more. `Quality.fade` scales it: Low 0.75, Medium 0.9, High 1 (the distances as they
  were), Ultra 1.2. The ground and road shaders read it; grass, trees and buildings are the next users (not done).

### 2. Cracks

`src/render/roadCracks.ts` and the road shader's `crackSite`: a road is cut into stretches (320 m), a share (0.35) of
them hold one cracked place (14 m), fewer on roads less worn. Every crack line, the alligator cracking, potholes and a
slab's crack are drawn only there. The editor's Ground row has a **Road cracks** section (where: spacing, share, length,
least wear; look: how far gone, width, strength, alligator, potholes), live (uniforms only), saved in world.json
`settings.ground`, applied at start in the shipped build too.

### 4. The kerb dirt

The 4 Dec verge of earth over paved road edges is gone (`src/gen/roads.ts edgeDust`, the decal shader), and the kerb
sand of 3 Dec is back (`roadMaterial.ts`, "take me back to what was there before"). Earth roads keep their spill.

### 5. The leaves

- **Only under the game's trees.** The vegetation worker (Rust, `wasm/accra-veg` `canopy`) writes a 128 x 128 byte tile
  per 500 m chunk from the plants it holds (255 under a crown, falling to 0 a little past it); `src/render/canopyAtlas.ts`
  keeps them in one texture with a chunk table, `canopyAt(w)` in the shader (five fetches). Tiles within the leaves'
  far fade + 300 m (700 m on High), let go 150 m further: 9 to 16 tiles, 0.5 MB. Made only at groundDetail 2 with the
  trees. At his spot the canopy has two small clumps, so most of the leaves there went.
- **Heaped and opaque** (`roadMaterial.ts` ROAD_LEAVES `leafPile`): a height up to 7 cm, lumpy; its body is the
  leaf-litter scan read where the eye's ray meets its top (parallax); its edge ragged along the scan's leaves, as
  wide as the heap's rise over a pixel; hollows in shade, slopes lit by the sun; loose leaves on and round it, each
  with a contact shade, a few standing proud. What it covers of the road is gone: colour, relief and shine.
- **Where:** a patch noise (`rnoise(wxz * 0.025)`), against the kerb (a reach of 0.35 to 1.85 m that wanders), swept
  out of the wheel tracks with a ragged edge; car parks a little, in their corners.
- **The straight cut along every heap** was the road mesh: `AxisIndex.split()` cut the strip between the lanes and the
  kerb off as a piece with no road coordinates. A cut part no other road claims now keeps its own road
  (`src/gen/roads.ts`, within `AxisIndex.OVER` 4 m). This also gives that strip its road's wear and dust on High and
  Ultra (it was plain before).
- Faults found and fixed on the way: a see-through film at a thin heap's middle (the edge's width came from the scan's
  speckle), black ink blots on its shaded side (slope drawn too steep), a flat far tint that read as spilt mud.

### 3. The dirt blends (not changed)

(Wrong, found the same day: see "the dirt blends, built" below. The photograph is not the cause.) The bad blends in
his pictures are the ground's 10 m aerial photograph: its colour, blurred over 10 m cells, shows
through under the scans as red airbrushed blobs. Tried: soil-to-soil borders made softer and the soil classes' tint
taken from the class, not the photo (`terrain.ts`); the picture barely moved, so it was reverted. The fix is in how the
ground uses the photo: its colour picking between a few soil tints with ragged edges per pixel, instead of tinting the
scans directly. Open, his call.

### Look check

- His spot (Nii Haruna Quaye Close) and the car park, straight down from 25, 60 and 150 m, 30 m oblique, eye level both
  ways, the kerb close (`gd5-*` folders, `gd5-views.js`): no grid of the tile at any of them. The car park from 40, 80
  and 150 m: the patches are scattered, no columns, no patchwork (`gd5-tone`).
- The leaves under a tree, 2 m to 150 m (`gd5-leaf8`): opaque, heaped, ragged edge, no cut.
- Road views after the seam fix (`gd5-soil1/_roads.jpg`): no new strip or seam at the kerbs.
- Not checked: night; Low and Medium beyond the compile check below; roads other than these two spots.

### Measured (1080p, High, uncapped, Playwright, interleaved rounds of 240 frames, medians)

- Anti-tiling: +0.3 ms (street 10.4 vs 10.1, 150 m up 11.9 vs 11.8; paired median +0.3 at both; 6 rounds).
- Leaves on vs off (5 rounds): at the heap 2 m up +0.19 (11.05 vs 10.84); 30 m oblique +0.08; street -0.06 (noise);
  bench pose 0.00.
- Quality.fade 0.75 / 1 / 1.2 (5 rounds, `fade.ts setFade` live on one page): car park from 12 m 8.35 ms, +0.05 /
  -0.05; 30 m oblique 8.04, +0.01 / 0.00; street 10.75, -0.12 / +0.07; bench pose 10.12, -0.07 / 0.00. Nothing
  measurable: the fade moves where detail stops, and what lies past it was already cheap.
- Scripts: scratchpad `atab3.mjs` (leaves, `uCanQ.w`), `atab4.mjs` (fade); same method as the anti-tiling A/B.

## 5 Dec 2026: the dirt blends, built (his point 3)

Kobina: "yes build the dirt-blend fix".

### What the bad blends were (the earlier diagnosis was wrong)

The photograph is not the cause. Shown alone (`soil-var.js` `showmac`) it is calm; with the soils given one flat colour
(`flatmac`) the blotches stayed. Switching the parts off one at a time on one page found two causes:

- **Dark airbrushed blotches, 2 to 5 m across, all over the yards**: the ground's own soft noise between the scans
  (GROUND_DETAIL's light and dark and its hollows, `nolum` took them away). Soft noise multiplied into the colour reads
  as spray paint.
- **The red smear**: soil into soil (laterite, earth, sparse, mud) was mixed over metres (`gSoft` 0.62), so a strip of
  laterite cells in a yard of earth was laterite and earth half and half for metres either side: a pink-red smear from
  60 m, his "fading into other dirt".

### What changed (`src/render/terrain.ts`)

- Soil into soil is a pick, one or the other at each point (`gSoft` 0.05 where all four cells are soils), along a line
  moved by the two border noises at under two thirds of their strength, a half-metre wobble (`gjf`: the earth scan's
  height stretched 7.3 times and blurred three mip steps, a texture the shader holds already), and each soil's stones
  at a third of their strength (`G_CELL`). Without `gjf` the line ran in round lobes like spilt paint; with the stones
  at full strength a thin strip was picked stone by stone right across, a pink mix from 60 m.
- The dirt's own look (`dK` block) is picks with ragged edges, not soft noise: grey dust crust or red earth in areas
  about 20 m across, pale dust drifts in the low places, damp hollows (fewer, lighter: 0.22 threshold, 14% darker), each
  edge moved by the scans' stones and widened by how much its noise changes across a pixel (`aw`) so it never
  shimmers. The light and dark noise is a third of what it was.
- The stones for those edges come from the scans' occlusion, already at hand there (`gHt` from `gAo`, normalised by the
  share it was mixed in at, mud's mean apart).

### Cost (1080p, amplified A/B against the old shader text on one page)

Method: `gd-perf2.js` draws every ground mesh 24 more times a frame, K=3 frames a sample, new and old shader text
(`soil-var.js` `old`) alternated, the median of the differences over 25 is one frame's cost. Scripts in the scratchpad
(`atab8.mjs`, `atab9.mjs` two variants, `atab10.mjs` four poses, `atab11.mjs` with `Q=medium`, `atab12.mjs`).

What the shapes tried cost, at the 30 m slant over his yard (High):
- The scans' height carried past the grass for the dirt's stones: 0.17 ms. Replaced by the occlusion, read where used.
- The half-metre wobble as a hashed noise: 0.17 to 0.18 ms wherever it was read (once before the four cells and held
  across their scans' reads; in a pass after them, top cell picked again; in each cell). Read only in soil cells where
  two grounds meet: no better (most of a yard is near a border).
- The roads' noise texture (`wearNoise.ts`): the terrain's fragment shader already uses all 16 of its texture units;
  a 17th fails to link and no ground is drawn. It was in the shared tree like that for about ten minutes, reverted.
- A fold of the two noises already held: free, but it drew rings round their peaks, red loops like handwriting on the
  earth (`gd6-a6-fold`). Rejected.
- The earth scan's height, stretched and blurred: 0.07 ms cheaper than the hashed noise in the same session. Kept.

Final (40 rounds High, 30 Medium; the spread is wide, about +-0.15 ms):
- High: straight down 25 m **+0.17 ms**, 30 m slant **+0.09**, eye level **+0.10**, bench pose -0.03 (nothing).
- Medium: straight down 25 m **+0.18**, 30 m slant +0.02, eye level **+0.11**.
- Low: none (GROUND_DETAIL 0 compiles all of it out).
- Draws, triangles, memory, programs: unchanged (shader text only; no new texture).

### Look check (`gd7-*`, `gd8-final`, `gd7-views.js`: gd6's views plus the ring's five aerials)

- High, 25 views with the hashed wobble (`gd7-final`), then the ten soil views again with the scan wobble
  (`gd8-final`; framed a little differently, the views' ground height read after the terrain had loaded): his spot from 25, 60 and 150 m straight down, 30 m and 100 m obliques, the far ring
  north and east, the laterite strip from 8 m and at eye level, eye level both ways on the road, the kerb, the car park
  from 40, 80 and 155 m, five aerials. The grey blotches are gone; the laterite is one red band with a ragged, stony
  edge and islands off it; the earth is calm. No grid of the tile at 25, 60 or 150 m.
- Before and after at the same views (`gd7-old`, sheets `gd7-before-after-1/2.jpg`).
- Still wrong: inside the red, a few soft darker-red patches, the 10 m photograph's own colour (fainter than before).
  From 100 to 150 m the yards are more even in tone than before (the blotches were most of their variety).
- Medium (`gd7-medium`, `gd7-medium-old`, `gd7-medium-before-after.jpg`): the blotches are gone there too, but the
  laterite reads as a strong red patch with a spattered edge, like a stain, from 25 to 30 m. Softened on 6 Dec (below).
- Low (`gd7-low`): compiles, no console errors, plain as before.
- Two views show no ground (`cbd_low` faces a building, `qc_edge_dn2` a roof): the views' fault, not the ground's.
- Not checked: night, rain (the wet gloss in the hollows), other neighbourhoods' soils (Nima, the coast's sand edge),
  a soil-to-grass border close up.

## 6 Dec 2026: Medium's soil edge softened (Kobina: "Yes, soften it")

Medium has no 1 m noise in the dirt (`gn3`, GROUND_DETAIL 2 only) and no lit pipeline (`light: false`: no grade, no
shadows), so its laterite is a darker red than High's and nothing breaks up a line through it. At High's pick (0.05
wide, half-metre wobble 0.9, stones 0.37) the laterite in his yard was a hard dark-red stain with a spattered edge and
drops of red round it.

What changed (`src/render/terrain.ts`, FRAG_PARS): three defines, High and Ultra keep their values, Medium gets its own:
`SOIL_SOFT` (the pick's width, gSoft where only soils meet) 0.05 -> 0.2, `SOIL_WOB` (the half-metre wobble's weight)
0.9 -> 0.45, `SOIL_STONE` (how far the stones move the line) 0.37 -> 0.2. Low compiles none of it.

Tried, Medium, the same four views (`ms-cur`, `ms-ms16`, `ms-ms16w`, `ms-ms28w`, sheets in the scratchpad): the wider
pick alone (0.16) still left the drops; with the wobble and stones halved too they went; 0.28 began to read as the old
smear at eye level. 0.2 kept. Also tried narrowing it with distance (0.2 near to 0.07-0.1 by 60-70 m, `ms-msd`,
`ms-msd2`): from 60 m the edge was a little crisper but some drops came back; not worth a fade kind of its own.

Cost (`atab11.mjs`, Q=medium, 30 rounds, 1080p, amplified A/B; constants only, the shader does the same work):
- soft against Medium's hard edge (`soil-var.js` `medhard`): straight down 25 m +0.06 ms [-0.11, 0.14], 30 m slant
  +0.07 [-0.05, 0.12], eye level +0.03 [-0.01, 0.05]: within the noise.
- the whole dirt-blend fix on Medium against the shader before it (`old`): +0.10 [0.01, 0.15], +0.11 [0.04, 0.18],
  +0.04 [0.02, 0.08] (5 Dec: +0.18, +0.02, +0.11; the spread is about +-0.15).
- High, Ultra, Low: unchanged (High's shader text has the same values; checked it builds, 142 programs, none failed).

Look check, Medium, `gd7-views.js` 25 views (`ms-final`); before and after at four (`ms-medium-soft-before-after.jpg`):
- 25 m straight down, 30 m slants, the laterite strip low and at eye level: a soft ragged edge, no drops, no spatter.
- 60 m: a defined red patch with soft edges, a couple of faint red specks below it; not the 4 Dec smear (grey and red
  airbrush), compared side by side.
- 100-150 m, the far ring, the aerials: no change to be seen; no tile grid.
- Still wrong: the laterite on Medium is still a darker, stronger red than on High (Medium's lighting, not the edge).
  `cbd_low` is inside a tree (the view's fault).
- High, two views (`ms-high-check`): the same ragged, stony edge as `gd8-final`.
- Not checked: night, rain, other neighbourhoods on Medium.

