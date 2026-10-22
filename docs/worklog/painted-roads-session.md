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
