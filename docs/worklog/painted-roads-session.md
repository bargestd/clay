# Painted roads session

Roads drawn in the editor ("painted" with Clay's road tools) brought up to the city's roads. Dev server `accra-painted`
on :5197 (`tools/vite.painted.config.ts`, HMR off: reload by hand after an edit).

## 22 Oct 2026: the drawn roads in the city's materials

Kobina, with a picture of the Painted Road next to Ring Road West: "the road lacks texture material. the curbs are
basic. let's bring in the different kinds of materials and texturing of the roads, not drawn by hand; the curbs looks
and texture options; the sidewalk looks and pavement options; expanding on the roads properties panel to make these
roads come to life too."

### What was there

Drawn roads were meshed by flight-sim's road system (`src/editor/vendor/roads`, byte-identical, not to be edited) and
drawn with its two materials: flat vertex colours (`createRoadSurfaceMaterial`, `createRoadMarkingMaterial`). Kerbs
were Clay's five-point section in one grey; footways Clay's paving blocks, each block its own quads (most of the
6.8 MB of geometry the test grid below took).

### What it is now (`Quality.drawnLook`, on for all four presets)

The roads are meshed in the city's road layout (`src/gen/roads.ts` SolidMesh / DecalMesh: a texture layer, a colour
that is either a tint or the layer's parameters, and on High / Ultra the wear shader's road coordinates `aRd`) and drawn
with the city's own `roadMat` (flat: carriageways, pads, car parks, footways, verges, gutters), `detailSolidMat`
(kerbs, steps) and `decalMat` (paint, grates, manholes, dust, ruts, patches). No program of their own: the two Clay
materials are no longer compiled when the look is on.

- `src/roads/look.ts`: the model, `data.look` on a road or car park: material (asphalt, worn, dusty, concrete, old
  concrete, block paving, laterite, gravel), shoulders, wear, traffic, paint condition, line colours (class or all
  white), variation seed, details (gully grates, manholes, edge dust, wheel ruts), the raised median's island (grass,
  pavers, concrete), the pavers of a paved road. A road with no look reads its Clay surface. Choosing a material also
  sets Clay's `surface` (concrete's slab joints come from Clay).
- `src/roads/sides.ts`: a side's kerb has a section (half-battered as the city's, bullnose, square, splayed), paint
  (bare, black and yellow, black and white: every other stone black, as the city's roundabouts) and a gutter; its
  footway is paved with block paving (pattern, colours, tone: the city's shader) or concrete, old concrete, dusty asphalt,
  laterite, gravel; its verge (plants band) is the ground, grass or bare earth.
- `src/roads/cityMesh.ts` (worker): the builders in the city's layout, the kerb sections (with road wear: layer 10
  kerbstones with their coordinates scaled to the shader's 15 cm; without: the clean concrete scan, painted stone by
  stone on the city's plain box section), paved strips (a paver direction that wraps past half a turn is held for the
  step where it does), steps, Clay's surface mesh converted, Clay's painted lines as worn-paint decals.
- `src/workers/drawnRoads.ts` `buildCityRoads`: Clay lays the network out without kerbs, footways or raised medians
  (its trees stay its own on roads whose sides are not, set out by the footway they would have stood behind); its
  carriageway vertices are matched one by one to the edges by replaying its emission order (every edge's bands,
  trimmed at the junctions, two vertices a frame), checked against the mesh at every strip's ends, which gives each
  vertex its exact road coordinates (metres along, offset, lane half width, the inset of the real edge) for the wear
  shader's lanes, wheel paths and cracks; if Clay ever emits otherwise, every vertex is laid as a junction pad is.
  Then the raised medians (kerbs facing each carriageway, the island, its ends closed), every road's sides (its own, or
  those Clay's furniture would have given it), the painted lines (each to the nearest road's paint condition), and the
  carriageway decals (manholes in the lanes, ruts on laterite and gravel, and without road wear the patches and
  potholes the shader would draw).
- `src/roads/sideMeshes.ts`: the same stations take the city's pieces in the city look, plus gully grates in front of a
  kerb that meets the road (every 26 m or so, none in a bus bay) and dust where none does (swept to a sealed road's edge,
  spilling off an unsealed one).
- Shaders (`src/render/roadMaterial.ts`, two small hunks): asphalt away from a centre line may carry its road's wear
  parameters, flagged in `aRd.w` (junction pads, car parks, bus bays wear as their roads do, not at the city's default
  0.5); the decals' size byte is the paint's colour for line kinds (0 white as all the city's, 1 yellow, 2 a slab
  joint). The rail session's uncommitted `pitch` hunks sit in the same file: commit only these two.
- Panel: `src/editor/panels/roadLook.ts` (the road's Look section, a car park's surface), the sides' Curb (section,
  height, paint, gutter), Footway (width, paving, pattern, colours, tone) and Plants (verge) in
  `src/editor/panels/roadSides.tsx`. Clay's Surface select is replaced by Material.

Not changed: Clay's bridges and the roads they carry (still Clay's look), the street furniture props, the drains
(world edits, `src/gen/drains.ts`). Junction corners have no kerb returns (they had none before either). Drawn roads
still stand 18 cm above the ground (Clay's `ROAD_SURFACE_LIFT`), so a laterite road reads as a low raised strip.

### Tools

- `node tools/editor/drawnroadprof.mjs [--q=high] [--looks=0,1,0,1] [--rounds=3]`: eight residential streets of 400 m
  (kerbs and footways both sides, two crossing: 12 junctions) at (-2400, -7600), shown and hidden in turn at a street
  pose (1.7 m up, on a footway) and from 150 m, one page a look; worker ms, triangles, geometry bytes.
- `node tools/editor/drawnroadshots.mjs --out=<dir> [--q=] [--grid] [--pose=n:x,y,agl,h,p] [--variant='n:{json}']
  [--extra='[entities]']`: pictures with the saved roads' data merged with a variant (world.json untouched).

### Perf

```
Perf: drawn roads in the city's materials (Quality.drawnLook)
Scales with: the drawn roads' length (geometry, made on edit in the worker); pixels of drawn road in view at the city
  road material's per-pixel cost. Three draws however many roads (flat, kerbs, paint) against Clay's two.
Frame, before -> after (uncapped interval, median of 3 x 240 frames, M3 Pro, Chromium, 1920x1080; roads shown minus
  hidden, the test grid, one page a look, looks 0,1,0,1 interleaved):
  High street (roads fill the lower view): old -0.1 / -0.1 ms, new -0.2 / 0.0 ms (noise; the two old pages agree)
  High air (150 m): old +0.1 / 0.0 ms, new 0.0 / +0.1 ms
  Low street: old 0.0 / +0.1 ms, new +0.2 ms; Low air: old +0.1 / 0.0, new +0.1 ms
  Ultra: see below
Triangles (test grid): 95,252 -> 62,074 (High), 62,140 (Low), 63,758 (Medium); Medium with every kerb painted
  85,430 on the plain box section (146,790 with the full sections, stone by stone, before that change)
Geometry: 6.77 MB -> 2.24 MB (High, with aRd), 1.54 MB (Low)
Worker: 46-56 ms -> 39-61 ms a build of the whole grid (one 248 ms outlier, the machine loaded); 2-17 ms for the
  saved road with a roundabout or car park
Programs: none new (the city's road-solid and road-decal programs; Clay's two are no longer made)
Per preset: the city's road material at that preset's road wear (Low, Medium: textures, no wear; High, Ultra: wear)
Bench flight: not run (the flight sees no drawn road; the two shader hunks are a branch on a flat varying for city road
  and decal pixels, below what an on/off pair resolves)
Not measured: phones and the M1 / Iris Xe class Low and Medium are for; Ultra (machine load 7 to 10 from other
  sessions during the run: the two old-look pages disagreed by 13 ms)
```

## 22 Oct 2026 (evening): the roads' grass as the terrain's

Kobina, with a picture of a junction's planted medians beside a terrain lawn: "the medians or partitions where grass
are don't use the grass texture that looks like grass at close ups and also has a grass shader. as a result it looks
flat. let's change it. same problem with the grass in painted roads too."

The roads' grass is road layer 11 (`L.turf`): the city's planted medians and, since this morning, the drawn roads'
verges, raised-median islands, flush median bands and roundabout islands. It was the laterite scan tinted green, and
the blades' field counted every road mesh as something blades never grow through.

- `src/render/roadMaterial.ts` `GRASS_MAIN` (`Quality.roadGrass`, a `GRASS` define capped by `grass`): the terrain's
  grass ground scan (layer 2 of the ground arrays, `setRoadGrass` once they are in; its anti-tiling sample and normal),
  the grass shader's green in its patches over the dry season's straw as far as the terrain's grass covers, drier
  patches and a photograph-like light and dark (the terrain gets those from its aerial photograph), the blades' shade
  within their reach, and at level 2 the grain drawn out along the wind and the gusts. The road scan is not fetched
  for it. Program name `road-solid-<wear>-<grass>`.
- `src/render/grass.ts`: road grass is a third kind of ground in the field (pass 2 writes half green for it from the
  mesh's `aLayer`; pass 3 gives it the surface's height, density 0.75 and kind +4), where the blades grow as wild
  grass from its surface (a lawn's are mown). `drawn_roads` joins what lies on the ground, so blades no longer stand
  through a drawn road laid over grass; the drawn roads' group leaves and rejoins the scene on each rebuild
  (`src/roads/drawn.ts`) so the field follows it. A fix on the way: when a mesh inside a watched group was first drawn,
  the field's redraw check tested that mesh's own name against the watched prefixes and never redrew.
- `roadGrass`: Low 1, Medium 1 (scan and colour; no blades on those presets), High 2, Ultra 2. 0 is the old look.

Poses: Ring Road West's planted median beside the Painted Road, (-223.4, -8720) 1.7 m up heading 10, pitching -10
(the grass a third of the view, blades in front); from 8 m at (-221.4, -8690); the drawn verge as this morning.

```
Perf: the roads' grass as the terrain's (Quality.roadGrass)
Scales with: road-grass pixels in view (the shader), and the blades standing on it within grassBladeR (High 28 m,
  Ultra 32 m); no draw, pass, texture or memory of its own (the ground arrays are the terrain's)
Frame (uncapped interval, median of 240 frames a page, M3 Pro, Chromium, 1920x1080, High, one page a value,
  interleaved; machine load 7 to 17 from other sessions throughout):
  the median filling the view (2.6 m above it, looking down): roadGrass 0 8.3 / 8.1 / 7.7 ms, 2 8.3 / 6.4 / 7.9 ms:
    no cost measurable (the grass's four fetches replace the road scan's)
  eye level beside it (1.7 m, along it, blades in front): ten 0/2 pairs, differences -0.5 to +1.4 ms (median +0.55,
    mean +0.34; the +1.4 at load 17); a 0/1/2 run gave 8.6 / 8.9 / 8.8 ms (medians of three). So: perhaps +0.2 to
    +0.6 ms there, from the blades on the median; not resolvable at this load
Programs: road-solid-<wear>-<grass> in place of road-solid-<wear> (the same count); one more stand-in program in the
  blades' field (grass-on-turf, warmed with the others)
Per preset: low 1, medium 1 (scan and colour, no blades on those presets), high 2, ultra 2
Bench flight: not run (machine load; the flight is mostly aerial, where neither part costs)
Not measured: Ultra; the eye-level cost at a quiet machine; phones and M1 / Iris Xe for Low and Medium
```

## 22 Oct 2026 (night): grass blades thicker close to the camera

Kobina: "the grass shader's blade density for thick areas is okay in ultra but [low in] high. let's increase it more
the closer we get". High and Ultra had the same density (`grassBlades` 96, `grassNear` 4: four times 96 a square
metre within 2 m, falling as 1 / d^2 beyond 4 m); only the radius differs (28 and 32 m, so on High the blades thin from
20 m, on Ultra from 23 m). At eye level the nearest ground in view is about 2.3 m away, where the fall has begun.

`Quality.grassClose` (`src/render/grass.ts`): C times the density out to 0.75 `grassNear` (3 m), fading back by 2.25
`grassNear` (9 m) in the blades' vertex shader (`uGClose`); the rings that begin inside 9 m (the 1 m and 2 m tiles)
carry C times their blades. 1 is the old field exactly. High 2, Ultra 2 (Low, Medium: no blades).

Blades walked a frame (High, from the rings' sizes): 1: 170,000 (625,000 vertices); 2: 266,000 (1.03 M); 3: 360,000
(1.41 M). A dropped blade costs its vertex shader's first lines.

```
Perf: grass blades close to the camera (Quality.grassClose)
Scales with: the blades near the camera (the two nearest rings, fixed per preset); pixels of blades within 9 m
Frame (uncapped, median of 240 frames, M3 Pro, Chromium, 1920x1080, High, a grass field at Awudome (-595, -4535),
  1.6 m up heading 0 pitching -14; one page a value, the blades on and off in turn within it, 4 rounds, two pages a
  value; load 4.5 at the start, 18 at the end):
  1: blades +0.6 / +0.3 ms (frame with them 8.3 / 8.4)
  2: +0.1 / +0.4 ms (8.3 / 8.3): within the noise of 1
  3: +0.7 / +0.6 ms (8.9 / 8.8): +0.5 ms
Programs, draws, memory: unchanged (the rings' geometry a few hundred kB more)
Bench flight: not run (aerial: above the blades' radius there is no field and no blade drawn)
Not measured: Ultra at either value; the earlier runs that evening at load 12 to 20 (frames doubled) were discarded
```

Seen on the way: at the Korle Lagoon's edge (-176, -8705) blades stand in the water (the field takes the ground classes'
grass under gpuocean's inland water). Not this change.
