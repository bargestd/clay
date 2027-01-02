// Quality presets (docs/ARCHITECTURE.md §8.8). M0 covers the streaming / resolution knobs; M2 adds the render stack.
// Any field can be overridden from the URL for A/B tests: ?q=high&qset=workers:2,uploadMB:1

export type PresetName = 'low' | 'medium' | 'high' | 'ultra';

export interface Quality {
  preset: PresetName;
  pixelRatioCap: number;
  /** the render scale that holds the screen's rate (src/core/frameHold.ts; Kobina, 4 Dec 2026): 0 off (the drawing
   *  buffer stays at `pixelRatioCap`, as before), 1 on where the frames are the browser's own (not the bench or
   *  screenshot harness, not a page that drives its frames from a timer), 2 on wherever asked (testing). It moves the
   *  drawing buffer's pixel ratio between `pixelRatioCap` and `scaleFloor` in steps of a tenth to keep the GPU's time
   *  for a frame at 80% of the screen's tick; where even the floor cannot make a tick on a 120 Hz screen it holds 60
   *  on every second tick. The Debug panel switches it live. Cost on: two compares a frame, a fence and about one
   *  poll a millisecond for one frame in eight, a reallocation of the render targets at each change of scale (few:
   *  down at once, up after ten seconds with room). Off: nothing runs. Measured: docs/worklog/grounds-session.md. */
  frameHold: number;
  /** how much crashes, blasts, hard landings and areas shake the picture and the gamepad (src/camera/shake.ts; docs/game/kit.md): 1 as designed on
   *  every preset, 0 not at all, and then nothing of it is fetched. The player's own switch is in Settings. 27 KB; a frame under 1 us. */
  cameraShake: number;
  /** how far from where it began photo mode's camera flies (m; src/camera/photo.ts, docs/game/kit.md): Low and Medium 30, High and Ultra 40; 0: there is
   *  no photo mode. It is drawn at `pixelRatioCap`, as the game stands still. 7 KB, fetched when it is opened; closed it costs nothing. */
  photoReach: number;
  /** the lowest pixel ratio the render scale may go to: Low 0.75 (a phone's dense screen), Medium 0.85, High and Ultra
   *  1 (never softer than a plain non-Retina screen). A screen whose own ratio is lower sets the floor there. */
  scaleFloor: number;
  /** building streaming radius (m): grows with height above ground, clamped to [minLoadRadius, maxLoadRadius] */
  minLoadRadius: number;
  maxLoadRadius: number;
  workers: number;
  /** the night street light's detail: pixels across 32 km (the first city's width, which the whole-domain texture had;
   *  Low 20.8, Medium 15.6, High 10.4, Ultra 7.8 m a pixel) */
  nightTexWidth: number;
  /** the night light's window around the camera (src/render/nightWindow.ts), pixels across at nightTexWidth's metres:
   *  it wraps and repaints the strips the camera uncovers (one an eighth of it a frame), so its cost is the same
   *  whatever the size of the city; its far edge is at least 3/8 of it from the camera (Low 4 km, Medium 4.5, High 6,
   *  Ultra 6 against the load radius 3.2 / 4.5 / 6 / 8 km). A second layer of the same size holds the whole domain,
   *  coarse. GPU, both layers with mips: Low 2.8 MB (512), Medium 6.3 (768), High 25 (1536), Ultra 45 (2048). The
   *  whole-domain texture it replaced was 30 MB on High for the first city and 92 MB with the east. */
  nightWindow: number;
  /** terrain LOD (M3 A/B): 'cdlod' = quadtree by 3D distance, 'clipmap' = nested rings around the camera */
  terrain: string;
  /** CDLOD: LOD range in grid spacings (>= 128 keeps neighbouring nodes within one LOD) */
  terrainRatio: number;
  /** the level under the finest (3.9 m, each triangle into four) over sculpted ground only: its reach in its own grid
   *  spacings of 3.9 m (Low 48 = 187 m, Medium 96 = 375 m, High 128 = 500 m, Ultra 192 = 750 m). 0 is for measuring only:
   *  roads and collision follow the finer shape at every value, so gameplay is the same on all presets, and with no level
   *  the coarser ground covers stretches of road over sculpting. Nothing is drawn or spent away from sculpted ground.
   *  Cost, terrain alone over sculpted ground, M3 Pro at each preset's own pixels: street +0.04 /
   *  +0.05 / +0.11 / +0.12 ms, worst view (150 m up, sculpts filling it) +0.07 / +0.21 / +0.35 / +0.53 ms for Low /
   *  Medium / High / Ultra; 0 with no sculpting in view. docs/worklog/terrain-fine-session.md */
  terrainFine: number;
  /** clipmap: ring half-size in blocks (even) */
  terrainRings: number;
  /** Sentinel-2 ground colour at 20 m instead of 10 m (a quarter of the download and memory) */
  macroHalf: boolean;
  /** ground colour format (M3 A/B): 'ktx2' (GPU-compressed) or 'webp' */
  macroFmt: string;
  /** ground textures splatted within this distance (m): beyond ~0.3 m a pixel their detail is gone, the cost is not
   *  (M3 profile, 1080p: 1200 m cost 0.9 ms a frame at 600 m up for nothing visible) */
  splatFar: number;
  /** splatting (M3 A/B): 'blend' = four 10 m cells height-blended, 'nearest' = the dominant class only */
  splat: string;
  /** anisotropic filtering of the ground and road texture arrays (0 = the GPU's maximum). M3 A/B at street level,
   *  1080p: 16x to 4x took the frame from 3.6 to 2.8 ms, no visible difference (the detail fades with distance) */
  texAniso: number;
  /** GPU upload budget per frame */
  uploadMB: number;
  maxNewMeshesPerFrame: number;
  /** staged uploads (src/stream/streaming.ts `stage`) per second, MB, on top of the budget per frame; 0 = no limit.
   *  Chromium passes vertex data to its GPU process through a 16 MB buffer, and a page that fills it faster than that
   *  process empties it waits there. Twenty landmark models at once (28 MB), uncapped: sent 3 MB or 1 MB a frame, one
   *  frame of 0.33 to 0.85 s where the total passed 16 MB; sent at about 14 MB a second, none. With the frame rate
   *  capped the wait is shorter (0.17 s, once in three). Whether this rate is low enough on a busy GPU is not settled
   *  (docs/worklog/m5-session.md, 12 Oct 2026). The first 8 MB go at once, so one model (6.5 MB at most) never waits.
   *  The same on every preset: it is the browser's buffer, not the machine's speed. Every chunk layer stages too
   *  (src/stream/layers.ts), so in flight the rate governs the whole city, which arrives at 2 to 9 MB a second; it is
   *  left off while the city first loads and for a few seconds after the camera jumps (streaming.ts `bulkUntil`) */
  stageRateMB: number;
  antialias: boolean;
  /** road surfaces + decals within this radius (m), while the camera is below roadMaxAgl */
  roadRadius: number;
  roadMaxAgl: number;
  /** street detail (kerbs, sidewalks, drains, props) within this 3D distance (m) */
  lod0Radius: number;
  /** road texture arrays: 'uastc' (7 MB albedo), 'etc1s' (1.8 MB) or 'none' (flat colours) */
  roadTex: string;
  /** M5 buildings: straight-skeleton roofs, eaves, parapets, class-driven shaders, compound walls and gates, building
   *  detail; and with `hero` the authored ones. On High and Ultra since 10 Oct 2026 (Kobina); Low and Medium keep the
   *  M0 shells. `?m5=0|1` overrides at any quality (the building packs serve both) */
  m5: boolean;
  /** M5 authored buildings (faithful recreations, src/hero) instead of the procedural ones; needs `m5` */
  hero: boolean;
  /** with `hero`: the route streets' authored buildings (Kobina, 15 Oct 2026: Kwame Nkrumah Avenue, Nsawam Road,
   *  Graphic Road, Ring Road West and Korle Bu, Dr. Busia High Street, Winneba Road; about 1,500 frontage buildings
   *  from Street View, src/hero/areas registered with `route`). Off, those streets keep the procedural shells. Its cost
   *  is in docs/worklog/routes-session.md; `?qset=heroRoutes:0` turns it off for an A/B */
  heroRoutes: boolean;
  /** with `hero`: the fuel stations (Kobina, 15 Oct 2026; made again 1 Jan 2027, docs/research/fuel-stations): ~630 from OSM, each one of the city's twelve companies (src/fuel/atlas.ts),
   *  laid in Rust (wasm/accra-fuel): canopy, columns, islands, road sign and shop in the authored buildings' chunk streams (no draws of their own), their signs from one 2048 x 4096 KTX2
   *  sheet (1.3 MB to download, loaded after the city, only when on). Off, the stations' canopy footprints keep the procedural shells. Low and Medium draw them open near the camera
   *  (`openNear`) in plain colours. `?qset=fuel:0` for an A/B */
  fuel: boolean;
  /** the pumps, with their hoses and nozzles, and the fire points, bins, oil, cones and air posts on the forecourts (src/fuel/forecourt.ts): how far the whole models go, those for
   *  across the forecourt, the plain boxes (m); [0, 0, 0] none. A pump is 1,660, 384 and 52 triangles; one draw a company and level in reach (one or two stations near, four or five far).
   *  The stations' grounds are the roads' own surfaces, on every preset */
  forecourt: [near: number, mid: number, far: number];
  /** the hand-built landmarks' painted murals (the Flower Pot Interchange's columns and caps): one 2048 x 2048 KTX2
   *  atlas (src/render/heroMaterial.ts loadMurals; about 4-6 MB on the GPU with mips, about 2 MB to download), loaded
   *  after the city; one texture fetch a pixel on mural faces only. Low and Medium draw the landmarks' low versions,
   *  which have none. Cost in docs/worklog/interchanges-session.md; `?qset=murals:0` for an A/B (mural faces white) */
  murals: boolean;
  /** authored buildings' small parts (mullions, frames, sills, rails) within this distance (m); beyond, the glass
   *  shader draws the mullion lines. They stream on their own (layer 'hdetail'), so a chunk's small parts are built
   *  and held only while the camera is within about this distance of it, not for as far as the buildings load */
  heroDetailR: number;
  /** authored buildings as packed faces: each flat face is one 72-byte record (its corners, the uv at two of them,
   *  colour and surface), drawn as an instance of one unit quad whose vertex shader picks the corner; off, each face
   *  is four full vertices and six indices, 152 bytes (the format before 12 Oct 2026). The picture is the same either
   *  way; packed is half the memory, the upload and the worker's copying, and has no index buffer. On wherever `hero`
   *  is; the field is there to measure the two against each other on one build and to fall back */
  heroPack: boolean;
  /** the glass of the procedural buildings (materials.ts FACADE_GLSL, the M5 shells' windows and curtain walls): 0
   *  dark painted panes (the look before 20 Oct 2026); 1 glass that reflects: Fresnel over the environment, and below
   *  the horizon, where the environment is only sky, a stand-in for the city; 2 also a room seen through each pane (a
   *  ray into a box behind the glass: floor, ceiling, walls, curtains). Only on the glass's own pixels; the city in it
   *  from the lighting's probe (no render of its own), and on Ultra the offices' curtain walls within 250 m in the
   *  screen-space reflections. Measured (High, 1080p): +0.0 to +0.1 ms at street level, +0.2 from 300 m up; Ultra +0.2
   *  to +0.3 (docs/worklog/looks-session.md) */
  facadeGlass: number;
  /** close-up relief of the procedural buildings' surfaces (plaster, render, concrete, sandcrete block, metal sheet):
   *  within this distance of the camera (m) their normal is bent by a height from the noise texture, faded out by the
   *  pixel's footprint before it can alias; beyond it, and at 0, the branch is skipped. With it, out to 1.8 times as
   *  far, the walls' weathering (streaks, patches, block joints: one fetch). A 0.8 MB texture array made at load.
   *  Measured with the glass (High, 1080p): +0.0 ms close to a wall, +0.1 along a street */
  facadeRelief: number;
  /** the roofs' own surfaces on the M5 shells (Kobina, 10 Dec 2026: "the roofs look basic and flat ... lacks depth and
   *  color variations"; research in docs/research/houses): each roof is one of eight kinds (corrugated zinc, long-span,
   *  step tile, standing seam, stone-coated, clay, shingle, asbestos-cement) at the rates of its district, with an age,
   *  picked in the generation worker (src/gen/typology.ts planRoofKind) and drawn from its real profile as a height in
   *  the shader (materials.ts ROOF_GLSL): the normal from the height, each band faded out by the pixel's footprint and
   *  its slope into the roughness. 0 today's three roof classes; 1 the kinds, parallax of 8 steps; 2 parallax of 16
   *  steps and the self-shadow. Needs Quality.m5 (the M0 shells on Low and Medium have no kinds yet) */
  roofKit: number;
  /** the roofs' parallax within this distance of the camera (m; 0 none), faded out over its outer 40%: live */
  roofDepth: number;
  /** the roofs' self-shadow toward the sun within this distance (m; 0 none; roofKit 2 only): live */
  roofShadow: number;
  /** the pitched roofs' parts (Kobina, 10 Dec 2026: "joint caps, rain gutters and drain pipes"; wasm/accra-gen
   *  roofparts.rs): ridge and hip caps or ridge tiles, valley flashing, fascia and barge boards, gutters and downpipes,
   *  built from the roof kernel's own skeleton by a second pass of the shells in the generation worker, each chunk's
   *  cut in 125 m tiles, a tile drawn while its near edge is within this distance of the camera (m), one draw a tile in
   *  the buildings' material. 0 none (no layer, no job, no draw). Needs Quality.roofKit (the parts take its kinds).
   *  Costs (11 Dec 2026, M3 Pro, 1080p, paired A/B): 150 m +0.1 to +0.3 ms on High, +0.26 to +0.42 ms on Ultra; 250 m
   *  cost Ultra +1.67 ms over Nima for gutters past ~110 m, where they are under a pixel wide (thin triangles shade
   *  whole 2x2 quads): no further than that pays */
  roofParts: number;
  /** the secret roofs (Kobina, 11 Dec 2026; docs/research/houses; wasm/accra-gen roof.rs hidden_roof): the share of the
   *  planner's secret roofs built (0 none, 1 all; src/gen/typology.ts planSecret): a low hip or gable of sheet hidden
   *  behind a 0.9 to 1.5 m parapet on the concrete deck, some with a back corner left open for the water tanks; with
   *  Quality.roofParts their caps, a galvanised box gutter round them, and (on every flat roof) the parapet's coping and
   *  outlets with downpipes. Needs M5 and Quality.roofKit (the sheet takes a kind). 0 costs nothing (the houses keep
   *  the roof they had). Generation only: the share is read when a chunk is built. Costs (11 Dec 2026, M3 Pro, 1080p,
   *  page loads A, B paired): High -0.01 to +0.27 ms over six poses; Ultra under the noise of a loaded machine (pairs
   *  -2.1 to +1.3 ms, no pattern) */
  secretRoofs: number;
  /** The roofs' water tanks as Kobina's own tank model (src/render/roofTanks.ts, tools/houses/tanks.py: his worn black
   *  and white 1000 L tanks, and a new black one on the same geometry), within this many metres; beyond, the props'
   *  plain cylinder in the look's colour. 0: the cylinder everywhere (no download, no program). M5 only. Costs (11 Dec
   *  2026, M3 Pro, 1080p, tools/looks/tankprof.mjs: tanks shown against hidden in one page, paired): High -0.15 to
   *  +0.07 ms, Ultra -0.24 to +0.02 ms over six poses (one over a deck of six); +3 draws and their shadow casters,
   *  1 MB download after the city is ready. */
  roofTanks: number;
  /** the houses' water tanks in the yard on a stand (Kobina, 11 Dec 2026: "only tanks not on roofs stand on a
   *  platform"): the share of houses with a pitched roof (or a secret roof with no open deck) that have them, at the spot
   *  the pipeline found behind the house (yards.py, y_i_j.bin: 2 to 20 KB a pack tile, fetched with the building
   *  detail). A welded angle-iron stand, block piers under a slab, a braced tower or a pad, one or two tanks (his model
   *  within Quality.roofTanks). M5 only (the building detail's radius). 0: no file fetched, no stand drawn.
   *  Costs: not measured yet. */
  yardTanks: number;
  /** the air conditioners' outdoor units (src/render/acUnits.ts): his split-system and commercial condenser models
   *  (CC BY, ATTRIBUTION.md) within this many metres, the fans turning; his remesher's lighter versions to 3.5 times
   *  that; a 12-triangle box in pictures of his model to 200 m; none beyond. Aged in the shader (dust, run-off, rust,
   *  yellowing) by each unit's own age. 0: the props' plain coded units (no download, no program). M5 only.
   *  Costs (12 Dec 2026, M3 Pro, 1080p, tools/looks/acprof.mjs: units shown against hidden in one page, 9 pairs):
   *  Ultra +0.02 to +0.07 ms, High -0.03 to +0.14 ms over four poses (the Legon yards' walls, the CBD's condensers);
   *  up to 9 draws and their shadow casters; 1.5 MB download after the city is ready. */
  acUnits: number;
  /** fallen and falling leaves under the plants and planted areas given them in the editor (src/render/leaves.ts,
   *  wasm/accra-leaves in a worker of its own): the most leaves lying drawn one by one, each at one of three levels by its
   *  size on the screen; 0 none (no module, no worker, no draws). Nothing is loaded until a plant with leaves is in a
   *  loaded chunk. Cost: nine draws at most, four programs, 7 MB of pictures a kind of leaf in use, one buffer to the
   *  worker and back a frame. Measured numbers: docs/worklog/leaves-session.md */
  leaves: number;
  /** how far they are drawn one by one (m; less by itself where more than `leaves` would be), their ground sheet rising
   *  through them from 0.4 of it */
  leafReach: number;
  /** the most in the air at once: falling, and lifted by the wind and by vehicles */
  leafAir: number;
  /** how far their ground sheet is drawn (m) */
  leafFar: number;
  /** 1: the sheet carries the loose scatter past leafReach too; 0: heaps only (0.2 to 0.3 ms less on Low and Medium) */
  leafSheet: number;
  /** the fallen leaves' pictures' finest levels left out (0 all; 1 half the size, a quarter the memory): each kind of
   *  leaf's colour and relief (128 x 256, ten) and litter (512 x 512, three) are 7.7 MB at 0, 1.9 at 1; up to eight
   *  kinds. Painted the same, only less of it sent up */
  leafTex: number;
  /** 1: the road-side trees (a crown, or the metre past it, over a road surface: 312,388 of the city's 3.76 million
   *  trees, at most 664 in a chunk) shed the default leaves (src/veg/fallen.ts LEAF_DEFAULTS) unless switched off on one
   *  in the editor; they replace the leaves painted on the roads under trees (roadMaterial.ts ROAD_LEAVES, and the
   *  canopy atlas made only for them), left out with it (Kobina, 21 Dec 2026: "add fallen leaves to only the plant that
   *  had the previous flat texture (only road side trees)"). 0: only the plants given leaves. Worker: 0.12 ms a chunk.
   *  Frame cost: docs/worklog/leaves-session.md */
  leafTrees: number;
  /** the animals (src/animals, wasm/accra-animals in a worker of its own; Kobina, 22 Dec 2026): the most drawn at once,
   *  the nearest ones; 0 none (no pack, no worker, no draws). Nothing is loaded until one is placed. A draw a model and
   *  level in view. Labadi's horses with their riders, one drawing at eye level: 0.03 / 0.06 / 0.13 / 0.18 ms on Low / Medium /
   *  High / Ultra (not measured at the caps; docs/worklog/animals-session.md) */
  animals: number;
  /** how far they are drawn (m; less by itself where more than `animals` stand nearer), the size on the screen each of the
   *  four levels is held to (1; more keeps the finer ones longer), the pictures' finest levels left out (0 all, 1024 px a
   *  coat), and how many of the levels, from the finest, cast shadows */
  animalReach: number; animalDetail: number; animalTex: number; animalShadow: number;
  /** the most riders and handlers drawn with the horses, the nearest first (src/animals/riders.ts; Adam's street people): a draw an
   *  outfit and level in view, four outfits; 0: the horses go without */
  animalRiders: number;
  /** waste bins in the compounds and streets (src/render/wasteBins.ts; placed by src/gen/wasteBins.ts, wasm/accra-gen
   *  bins.rs; M5 only): the 240 L wheelies by the gates, small bins and painted drums in the yards and at shops, the
   *  skips with their heaps of bags by markets and junctions. The near range (m) of his models (the skips' and heaps'
   *  1.5 x that), his remesher's middle level to 4 x it, far boxes to 150 m (skips 250 m); 0 none (no module, no
   *  download, no placement, no draws). Cost: one program, 18 draws at most (six models x three levels), the near and
   *  middle small shadow casters; level choice in Rust (wasm/accra-bins) on a refresh (8 m or a new view), never a frame;
   *  610 KB geometry + 1.8 MB KTX2 after the city is ready; placement one Rust call a building-detail job. Measured
   *  numbers: docs/worklog/bins-session.md */
  wasteBins: number;
  /** the flies over the skips and heaps, the two roaches on a skip's litter and the flies' buzz (Kobina, 17 Dec 2026:
   *  src/render/refuse.ts, src/sound/ambience.ts): seen within this distance (m) of a skip or heap; 0 none (no
   *  download, no draws, no sound). Moved wholly in the vertex shader: the page gives them the clock and nothing else.
   *  At most three small blended draws (2,688, 1,024 and 748 triangles an instance), only within the distance; one more
   *  ambience voice. 217 KB after the city is ready, 116 KB of sound the first time a swarm is heard. With wasteBins only */
  binBugs: number;
  /** the TV aerials (Kobina, 14 Dec 2026: src/render/aerials.ts, wasm/accra-aerials): DStv-class offset dishes (60 and
   *  80 cm, turned to Intelsat 20 from Accra: east, 13 deg up; one in five to Astra 2F for Multi TV) on wall brackets
   *  and pipes through the roofs, UHF Yagis on galvanised or timber masts (some leaning, some bent), an old big dish on a
   *  few slabs, the coax down the wall; placed in Rust in the generation worker, models made in Rust once a page in the
   *  props kit's scanned surfaces (no download but its 60 KB module). The full model within this many metres (camera
   *  distance), a lighter one to 3.5 times that, a far one to 200 m, none beyond. 0: the props' plain dish on a few
   *  flat roofs, as before (no module, no program). M5 only.
   *  Costs: not measured yet (queued through the keeper, 14 Dec 2026). Up to 9 draws and the near and middle ones'
   *  shadow casters; triangles 1,000 / 190 / 45 a dish near / middle / far, 200 / 150 / 32 a Yagi. */
  aerials: number;
  /** the selling points (Kobina, 19 Dec 2026: src/render/trade.ts, wasm/accra-trade, tools/trade): umbrella stands, MoCa
   *  booths, food kiosks, market and roadside sellers. Drawn within this many metres: boxes and cones beyond 0.4 of it
   *  (two draws for all of them), each stand one mesh of at most 650 triangles within that (a draw a kind of stand, the
   *  only shadow casters). 0: none (no module, no download, no draws). Chosen in Rust on a refresh (8 m, a new view),
   *  never a frame. Costs: docs/worklog/markets-session.md */
  trade: number;
  /** their pieces as modelled within this many metres (at most 5,000 triangles a stand, a draw a kind of piece), with
   *  normals, relief in the beds of grain and glass; 0: the middle level is the nearest, and only the colours are loaded,
   *  at half the size */
  tradeNear: number;
  /** stands in view drawn at that level at most, the nearest first (wasm/accra-trade near_reach): a packed market has
   *  hundreds within `tradeNear`, a street a few dozen. 0: all of them */
  tradeNearCap: number;
  /** how far the beaches' umbrellas, tents and benches are seen (m; tools/trade/beach, 22 Dec 2026): past `trade` each is a
   *  cone and a box, 18 triangles in the two draws the far stands already make. 0: as far as the rest. Costs:
   *  docs/worklog/beach-session.md */
  tradeLong: number;
  /** people sitting, drinking and dancing at the bars and the beaches' benches (src/npc/clips.ts): 2, all of it; 1,
   *  only the sitting, every motion in fewer rows; 0, only those who stand are there. One download either way (clips.bin, 0.15
   *  MB for the street's and the bars' motions), and the clips' texture is 8.9 MB at 2, 7.8 at 1, less at 0. How many they are is `tradePeople`. At 2 those who drink have a glass or a bottle in their hand
   *  within `drinks` metres (src/render/heldDrinks.ts: the drinks' own shapes and shader, three draws at most, 64 people at
   *  most, placed in the vertex shader; bent light within `drinksReal`, not measured yet). Needs `trade` and `people`. Costs:
   *  docs/worklog/beach-session.md */
  barLife: number;
  /** the bottles, sachets, bofrot and nkate cake within this many metres as a hand would hold them (src/render/tradeClose.ts,
   *  tools/trade/hawkers/close.py): each bottle its own shape with its drink bending the light, water in its film, dry to
   *  iced, crusts with their relief; 2,000 to 21,000 triangles a basin, for the few that near; on stands and on heads. A pack
   *  of its own, not downloaded at 0. Needs `tradeNear`. Costs: docs/worklog/markets-hawkers.md */
  tradeClose: number;
  /** every bottle, can, glass and cup of the bars, stands and hawkers, and the ice they lie in, drawn one by one within this
   *  many metres (Kobina, 22 Dec 2026: "photorealitic platic and glass bottles up close"; src/render/tradeDrinks.ts,
   *  tools/trade/{bottles,drinks}, wasm/accra-trade drinks.rs): one shader for all 82 drinks, and only the side towards the
   *  eye, on the leanest of six meshes (2,744 to 48 triangles) that does from where the eye is; past it painted faces in the
   *  stand's middle mesh. One instanced draw a mesh, dealt again on the stands' refresh and as the view turns. 0: painted
   *  faces only (no tables, no label sheets, no draws). Needs `trade`. Costs: not timed yet (Kobina, 22 Dec 2026: no
   *  benchmarks until he says so); triangles in docs/worklog/drinks-session.md */
  drinks: number;
  /** within this many metres (at most `drinks`) their glass and what is in it bend what stands behind them: each pixel
   *  follows its ray through the wall, the drink and out, into one half-size copy of the scene taken once a frame when any
   *  is in view; with their shadows, the light they gather, and lumps of ice within 6 m. 0: the plain ones at every
   *  distance (no copy, the labels at half the size). Needs `tradeNear` */
  drinksReal: number;
  /** of them drawn one by one at most, the nearest stands first and whole; the rest keep their painted faces */
  drinksMost: number;
  /** hawkers selling along the queues at red lights at most, in groups of two to four (wasm/accra-sim hawk.rs), and up to
   *  twice as many people on foot with a load on their head; taken out of `people`, not added to it. 0: none, and no
   *  load is drawn. Needs `trade` and `people`. Costs: docs/worklog/markets-hawkers.md, markets-session.md */
  hawkers: number;
  /** sellers and customers at the stands at most, the nearest stands first (wasm/accra-sim hawk.rs spawn_stands): three
   *  quarters of them sellers (Kobina, 20 Dec 2026: "about 200 sellers"), customers with what is left; on top of `people`,
   *  so a market neither empties the pavements nor is emptied by them; by the beaches' bars the tables near you share what
   *  the sellers leave (hawk.rs share_out). 0: the stands stand alone. What they cost close by is held by `lifeFull`,
   *  `lifeNear` and `hairFull`: docs/worklog/markets-stands.md, beach-session.md */
  tradePeople: number;
  /** what shops sell, seen through their openings (src/render/shopStock.ts): the shelves, the counter and the goods of six
   *  kinds of shop, a ray into a room in the facade's own shader, no geometry. 2: goods with depth and normals close up,
   *  strips and what stands on the counter; 1: the shelves flat, one read at most; 0: the plain dark inside. Only where
   *  an opening's pixels are (M5 and `openings`); the goods fade to their mean colour past about 110 m. 14 MB of
   *  textures. Costs: docs/worklog/markets-session.md */
  shopRoom: number;
  /** advert stands, posters and signs (Kobina, 16 Dec 2026: src/render/ads/stands.ts, wasm/accra-ads; his billboard
   *  pictures of Chale City): the rule billboards become stands of his models (a head on its pole, the two-faced lattice
   *  board, the medium one on two legs), plus the stands placed in the editor (any face size, the picture cropped or
   *  stretched to it), the median lightboxes, chalk A-frames and street lights' signs. The near level of the big pieces
   *  within this many metres (the small ones within 0.3 x it), a lighter one to 1400 m (small 260 m), none beyond. 0:
   *  the props' plain billboards (no module, no download, no draws). Cost: one program and its shadow program, 14 draws
   *  at most, the near big pieces shadow casters; level choice in Rust on a refresh (8 m or a new view), never a frame;
   *  812 KB geometry + 1.8 MB stand maps + the pictures (adPictures) after the city is ready. Numbers in
   *  docs/worklog/ads-session.md */
  adStands: number;
  /** the advert pictures' size (px a side: 256, 512 or 1024; public/textures/ads_<size>.ktx2: 330 KB, 1.0 MB, 3.6 MB) */
  adPictures: number;
  /** the telecom masts (Kobina, 19 Dec 2026: src/render/masts.ts, wasm/accra-masts; his Antennas Collection): about 50 in
   *  the city and those placed in the editor. The near mesh (5,300 to 42,000 triangles) within this many metres of a mast,
   *  a lighter one of solid parts and camera-facing ribbons to 6 x it, a card of one picture to 45 x it (all the cards and
   *  the red lamps in one draw). 0: none of it (no module, no download, no draws). Cost: at most four draws a kind of mast
   *  within the middle range and one for the cards; level choice in Rust on a refresh (8 m or a new view), never a frame;
   *  4.9 MB after the city is ready, a near mesh (110 to 860 KB) on the first approach to one of its kind. At a 53 m
   *  tower's fence, 1080p: +0.2 ms on Low, 1.0 to 1.3 on Medium, 0.7 on High, 1.2 on Ultra (the pixels it covers, lit); from
   *  its street or over the skyline too little to measure. docs/worklog/telecom-session.md */
  masts: number;
  /** the parallax in the masts' cabinet doors and louvres (m; twelve steps, the cabinets' pixels only); 0 flat */
  mastRelief: number;
  /** the high-voltage grid (Kobina, 27 Dec 2026: src/render/grid, wasm/accra-grid): lattice towers, their strings and wires, substations. A
   *  tower's true steel angles (6,000 to 13,000 triangles) and a yard's near models within this many metres; 0 the lighter forms only */
  grid: number;
  /** past `grid`, every member a camera-facing strip as covered as the steel covers it (740 to 1,800 triangles a tower), to this many metres;
   *  its strips cast the shadow. All of the city's lattice is three draws, whatever stands in it */
  gridMid: number;
  /** past `gridMid`, 31 to 81 fat strips for a whole tower, as dense as its steel, to this many metres. 0: none of the grid at all (no module,
   *  no download, no draws) */
  gridFar: number;
  /** the wires, and the strings and spacers on them, to this many metres: two draws, 48 bytes a wire, bent in the shader */
  gridWires: number;
  /** the yards' plants (Kobina, 14 Dec 2026: "ornamental plants, fruit plants and backyard gardens"; src/gen/yardPlants.ts,
   *  wasm/accra-gen yardplants.rs, pipeline yardplants.py g_i_j.bin): the share of Accra's yard rates dealt, as the
   *  vegetation's own records (Eden mango and orange with fruit, coconuts, banana and plantain stools; with yardShrubs the
   *  wall beds' and gate shrubs, the gardens' crops). They are drawn, faded and shadowed as every plant is, so the cost is the
   *  vegetation's for a few more plants a house (about 1 to 3 trees, 4 to 12 shrubs); the deal is one Rust call a chunk in
   *  the vegetation and collision jobs. 0: no file fetched, nothing dealt. Costs: not measured yet. */
  yardPlants: number;
  /** with yardPlants: the yards' shrubs and the gardens' crops too (Low keeps the trees only) */
  yardShrubs: boolean;
  /** with yardPlants and M5: the yards' pots (cement, plastic, cut jerrycans, old tyres) with a plant in each, and the gardens'
   *  ridges (src/render/yardPlants.ts), within this many metres (the building detail's range bounds it): the full models
   *  within 0.15 of it, a six-sided form beyond (so the plants in them never stand on air). 0: no pots, no ridges, no
   *  plants in pots. Costs: not measured yet. */
  yardPots: number;
  /** the houses' doors and windows by kind (Kobina, 12 Dec 2026: "doors, windows ... each of these should be
   *  customisable"; src/gen/openings.ts, src/render/openingsGlsl.ts): steel security, panelled timber, glass and flush
   *  doors with grille gates; sliders, louvres, casements, picture glass and shutters in their frame colours and glass;
   *  burglar bars in seven patterns, sills and hoods; each building's own, set in the editor. A record of 48 bytes a
   *  building (a texture, rows by chunk) and a 4-byte tag a vertex. 1: drawn flat in the facade; 2: with depth close up
   *  (the glass and door set back in the reveal, the bars proud of it). 0: the facade's own doors and windows (no
   *  attribute, no texture). M5 only. Costs: in the worklog (docs/worklog/openings-session.md). */
  openings: number;
  /** the balconies (Kobina, 12 Dec 2026: "you only cover the front but not the sides and there's only one shape plus not
   *  modern styles"; src/gen/balconies.ts, wasm/accra-gen balcony.rs, src/render/balconies.ts): on any wall, wrapped
   *  round corners, curved, juliet, verandahs on columns, semi-recessed; balusters, parapets, bars, ornamental panels,
   *  glass, slats; each building's own, set in the editor. Drawn within this many metres (the slabs, rails, posts,
   *  glass and panels), the door behind each in the facade (Quality.openings). Laid out in the building detail job
   *  (64 bytes a part), drawn as six instanced meshes (one program each, small shadow casters). 0: none (no job, no
   *  draw). M5 only. Costs: in the worklog (docs/worklog/balconies-session.md). */
  balconies: number;
  /** the balconies' fine parts (balusters, bars, slats) as geometry within this many metres; a card of their pattern
   *  beyond, to Quality.balconies. Ultra 100 -> 60 m on 12 Dec 2026: 440 to 660 fewer parts at street level, the
   *  handover at 70 m not visible, the frame-time gain under the noise of a loaded machine (the worklog) */
  balconyFine: number;
  /** porches at the front door (Kobina, 12 Dec 2026, "porches ... each of these should be customisable";
   *  src/gen/porches.ts, wasm/accra-gen balcony/porch.rs): era B's slab on slim columns with a breeze-block screen,
   *  era C's Tuscan or square columns (under the first floor's balcony, or to the eaves), era A's verandah with a low
   *  wall, era D's thin canopy on steel posts; steps down to the ground, rails, each building's own, set in the editor.
   *  Drawn by the balconies' renderer (its meshes, its range: needs Quality.balconies > 0). 0: none. M5 only. Costs:
   *  in the worklog (docs/worklog/openings-session.md). */
  porches: number;
  /** carports along a house's side wall, open end to the front (Kobina, 12 Dec 2026: "carport are usually by the right
   *  or left wall of a house. orthogonal to the entrance"; src/gen/carports.ts, where in wasm/accra-gen yard.rs, drawn
   *  by src/render/carports.ts), after Accra's: a cantilever (Y-posts, curved roof), an arched polycarbonate one, a
   *  flat glazed one, a tensile fabric shade; single or double as the room allows; houses of one or two floors with a
   *  vehicle gate. Within this many metres their full models, beyond it a far form. 0: none (all presets until Kobina
   *  has seen the remake). M5 only. Costs: in the worklog (docs/worklog/openings-session.md). */
  carports: number;
  /** lighting upgrade (PLAN §4 later task 1, M2 pulled forward): sun shadows, AO, bloom, tone mapping and grade in a
   *  post chain (src/render/lighting). On High and Ultra since 8 Oct 2026 (accepted); `?light=0|1` overrides */
  light: boolean;
  /** sun shadow cascades (0 = none), each a square tile of `shadowRes` texels, out to `shadowFar` m at street level
   *  (farther with height) */
  shadowCascades: number;
  shadowRes: number;
  shadowFar: number;
  /** street and rooftop props cast shadows too */
  shadowProps: boolean;
  /** ambient occlusion (N8AO): 0 off, 1 half resolution (depth-aware upsampling), 2 full */
  ao: number;
  /** AO samples a pixel (N8AO's hemisphere taps; 16 with its Medium denoise, more with its High one). The pass costs
   *  about its pixels times this: street level, Ultra, 2560x1440, 24 Oct 2026, over no AO: half res 16 +0.0 to +1.7 ms,
   *  half 64 +1.2 to +3.8, full 16 +3.1 to +7.4, full 64 +9.8 to +24 (inside a bus shelter) */
  // (Ultra 17, was 64 until 27 Dec 2026: about 6 ms less in a dense street; above 16 keeps the finer blur, see post.ts)
  aoSamples: number;
  /** reflection probe for the authored glass: cube face size (0 = sky-only environment) */
  probeRes: number;
  /** what the vehicles mirror (Kobina, 1 Jan 2027: "no specular highlights like exists in the attached image"; src/render/lighting/street.ts): the side in pixels of a cube taken of
   *  the street from a car's height round the eye, the real sky and its clouds behind it, and taken again every 4 m it goes, a face every other frame. 0: the city's probe from 35 m up,
   *  as before. A face: 0.2 ms of the page's time, some 30 draws; nothing while the eye stands still or is over 14 m up. 12.6 MB at 256. Needs `light` and the volumetric sky */
  carMirror: number;
  /** what time and weather do to a vehicle (Kobina, 1 Jan 2027: "dirt accumulation", "rusting and aging", and soot once it has burnt; src/npc/wear.ts): 0 none; 1 a film of dust low down and a
   *  coat gone dull, worked out at the corners: no fetch, nothing a pixel; 2 and, on the near level, by the pixel: dust in clouds and runs, splashed mud, rust from the sills and the arches,
   *  chalked paint, soot and ash: four fetches of one 256 x 256 tile (0.34 MB, made at load in a worker) a pixel of a body that has any of it. With no finish (lifeGloss 0: Medium)
   *  the film alone is laid on the plain paint; at 0 (Low) only a burnt-out one's colour, one fetch. Measured on and off in the street, 1 Jan 2027: within the noise on Medium, High and Ultra */
  carWear: 0 | 1 | 2;
  /** screen-space reflections on the authored glass (Ultra) */
  ssr: boolean;
  /** bloom on the night lights */
  bloom: boolean;
  /** anti-aliasing in the post chain: 'fxaa', 'smaa', 'msaa' (4x scene buffer: resolving its depth for the AO costs
   *  ~3 ms on Apple GPUs through ANGLE), 'none'. Lighting A/B, 8 Oct, 1080p: FXAA 10.8 ms, SMAA 17.1, MSAA 16.1 a frame */
  aa: string;
  /** the sky: 'off' = the M0 gradient dome; 'low' | 'medium' | 'high' | 'ultra' = the volumetric sky (src/sky: physically
   *  based atmosphere and raymarched clouds) at that march quality. Needs `light` (it draws into the post chain's HDR
   *  buffer); `?sky=0|1` overrides */
  sky: string;
  /** the volumetric sky's internal resolution relative to the drawing buffer (its cloud march is most of its cost
   *  and scales with it; the sky is soft, and the city's edges against it stay at full resolution) */
  skyScale: number;
  /** clouds of a project's own (src/systems/clouds): the size they are drawn at beside the picture (their shader runs on
   *  the sky's pixels of that, each frame the eye moves, every third while it stands); 0 none. Nothing of it runs where
   *  the clouds are Clay's or there are none. Costs: docs/research/engine-forest/clouds.md */
  cloudLayer: number;
  /** a sky of a project's own that it draws by hand (src/systems/sky): the side (px) of each of the six pictures of it, one drawn a frame after something
   *  changed, all of them in turn where it says it moves. One made of a shader needs none: it is run on the picture's own sky pixels. 8 bytes a pixel */
  skyBox: number;
  /** the shade those lay on the ground: the side (px) of its picture, drawn about once a second; 0 none. One texture
   *  reading for each pixel the sun lights */
  cloudShade: number;
  /** road wear (graphics pass, 11 Oct 2026): asphalt drawn in each road's own coordinates (wheel paths, lane-centre
   *  oil, long and transverse cracks, alligator cracking, repair patches and trenches, potholes, dust towards the edges)
   *  and kerbs as precast kerbstones. 0 off (the M4 look), 1 on, 2 with close-range relief (crack and patch edges
   *  shaded from a height field). `?wear=0|1|2` overrides */
  roadWear: number;
  /** the grading (graphics pass, 11 and 12 Oct 2026): roads dug through higher ground (the N1 under Dimples, the N4 at
   *  Legon, Ring Road under Ako Adjei) run in vertical-walled cuttings, the land beside them level with the
   *  roundabouts over them. It is the shape of the ground, so every preset has it (buildings, roads and collision
   *  stand on it); the field is there to measure it and to fall back. Costs 35 kB before flyable, 0.4 MB of texture,
   *  three rectangle tests per terrain vertex and pixel, five texture fetches a pixel inside a site's rectangle, and a
   *  few more fetches for the vertices beside a wall (docs/worklog/graphics-session.md for what could be measured).
   *  Off: no fetch, no texture, no shader code (and the three roundabouts' roads then lie on the ungraded ground) */
  grade: boolean;
  /** signal heads (src/traffic/signalHeads.ts) are drawn within this distance of the camera (m); 0 = none. Two
   *  instanced draws of the heads in range (a junction has 2 to 15), rebuilt when the camera has moved 60 m. The
   *  controllers behind them run on every preset: vehicles obey the same lights whatever is drawn */
  signalRadius: number;
  /** street lights and traffic signals as the kit's models (Kobina, 21 Oct 2026: "the ones we have look toyish and only
   *  good for low-medium"; src/render/kit/poles.ts): round painted-steel poles, curved or angled brackets with one or two
   *  heads, sodium or LED lamps, masts over the road with 2 to 4 heads and corner posts with 1 to 4
   *  (src/render/streetLights.ts, src/traffic/signalPoles.ts). The value is how far (m) a street light keeps its full
   *  model (550 to 1,300 triangles; beyond, its outline: 120 to 300, no shadow, to the props' range). 0 = the props'
   *  own low-poly lamps and signal heads. One program for all of it; a draw per archetype and level in use (a street
   *  has one or two; a junction adds up to six). `?poles=0|1` turns it off or on at the preset's range (or 140 m) */
  streetPoles: number;
  /** road signs as models (src/render/signs: Kobina, 22 Oct 2026; made again 26 Dec 2026, "upgrade road signs"): stop, give
   *  way, speed limits, no entry, bus stops and street name plates on galvanised posts, and map-type direction boards (two
   *  posts, or hung over the road) on the signalised junctions' main approaches, with grime, rain's runs, rust and faded
   *  film by each sign's age. The value is how far (m) a sign keeps its full model (750 to 2,050 triangles; beyond, 16 to
   *  55, to 700 m); 0 = the props' own signs and no boards. One program, a draw a shape and level in use; which are drawn
   *  is sorted in Rust when the camera has moved 20 m */
  roadSigns: number;
  /** direction boards lettered at a time (512 x 384 texture layers, 1 MB each with mips, drawn in a worker), and twice as
   *  many street names (0.13 MB each); the eighteen fixed designs take 6.3 MB beside them */
  signFaces: number;
  /** light sent back to where it came from (src/render/retro.ts: Kobina, 26 Dec 2026: "the surface material has to be
   *  reflective when light is shined on it day or night like real road signs ... added to lane marking material as well"):
   *  the signs' sheeting and the glass beads in lane paint, for the sun behind you and the four head lamps nearest the eye.
   *  0: painted, as Low and Medium. No texture and no draw: at night up to four lamps' beams more for a pixel of a sign or
   *  of paint, by day some ten instructions */
  retro: number;
  /** the speed ramps' warning signs (Kobina, 5 Dec 2026: "all speed ramps should come with signage"): a red-bordered
   *  triangle over a SPEED RAMP plate on a post, one each side of every ramp 15 m out on the traffic's side, made with
   *  the ramp by the road worker (src/gen/roads.ts rampSigns: 12 floats a ramp, no pack). Drawn by the road signs on
   *  High and Ultra (one more shape: a draw a level in use, 120 triangles near, 30 far), else by the props as a plain
   *  model in the chunk's instanced draw; knocked down as a speed sign. On every preset: a sign is a thing a car hits,
   *  and gameplay does not change with the preset. Off: no sign drawn (the posts are still made, 12 floats a ramp) */
  rampSigns: boolean;
  /** bus shelters as models (src/render/shelters.ts: Kobina, 24 Oct 2026, three photographs): Accra's roadside shelter,
   *  its roof reaching out from the back panel and the two ends, a perch seat, three lightboxes whose six faces are ad
   *  slots (blank until ads are given), in smooth green, faded green or yellow paint. The value is how far
   *  (m) a shelter keeps its full model (636 triangles; beyond, 132: roof, panels, posts, plinth, seat, to the props'
   *  range, no shadow); 0 = the props' own low-poly shelter. One program; a draw a level in use (two, and the near one
   *  in the shadow passes): at most 9 shelters in High's prop range, 14 in Ultra's (the city has 633) */
  busShelters: number;
  /** compound gates as models (src/render/gates.ts, src/render/kit/gates.ts, src/render/kit/gateLook.ts: Kobina, 24 Oct
   *  2026, "the gates you made are crap (they look like walls) ... let's make gate variations too"; 6 Nov 2026, fifteen
   *  of Accra's gates: container corrugation, bevel plates, gable, double gable and arch tops, doors in a leaf or beside,
   *  widths, colourways, sliding or hinged). Fourteen bodies, six tops, six crests, one leaf or two, five door choices,
   *  hinged or sliding, paint and trim, each built at the gate's own width and height between two (or three) rendered
   *  piers, some with lamps. The value is how far (m) a gate is in the shadow-casting batch (its mid model, or its near
   *  one within `gateDetail`); `gateFar` how far it is drawn at all (its outline and rails, no shadow). 0 = the walls'
   *  own flat leaf and posts. One program, two draws whatever the looks (BatchedMesh; three draws each gate alone where
   *  the browser lacks WEBGL_multi_draw); near 500 to 6,800 triangles, mid 400 to 3,500, far 24 to 160; models made
   *  in the place worker (a few to 20 ms each). Gates come with the walls, so with Quality.m5 only. Measured 6 Nov 2026
   *  (docs/worklog/gates-session.md) */
  gates: number;
  gateFar: number;
  gateDetail: number;
  /** two compound walls from Kobina's pictures (6 Nov 2026, src/gen/wallStyles.ts): panels stepped in and out (by a
   *  depth of their own) in a rough sprayed render, and an old render wall peeling to grey with damp and a painted
   *  coping; some of the city's render and panel walls become them (16 % round villas and bungalows in planned
   *  districts, 9 to 20 % round older houses), and the editor lays them. 1: as themselves (a box a 1.9 m panel; the
   *  facade shader's finishes on their pixels); 0: plain render, the pack's types (walls are M5's, High and Ultra).
   *  Cost: docs/worklog/gates-session.md */
  wallStyles: number;
  /** piers on most of the city's render and block walls (Kobina, 7 Nov 2026: "almost all walls have the interleaved
   *  piers"; 86 %, 2.8 to 3.6 m apart, 0.3 to 0.4 m wide, 4 to 9 cm proud; src/gen/wallStyles.ts cityWallOpts): a
   *  box of 10 triangles each in the walls' chunks. 0: only the panel walls' pilasters and walls given piers in the
   *  editor. Every wall's piers are an option in the editor either way */
  wallPiers: number;
  /** A crash's fracture of a wall or a jersey unit (Kobina, 15 Nov 2026: "build our cracking method into [three-pinata]
   *  for the destruction", "broken things have rough edges"; src/destruct, drawn by the walls job, src/gen/walls.ts):
   *  the same cracks and the same pieces on every preset (gameplay does not change), these only how much of it is made:
   *  the largest `fractureBodies` pieces as bodies of their own, sliced out and roughened, the next `fractureRubble`
   *  as small bodies, their outlines pushed through (no slicing), the rest dust: all convex hulls in the physics and
   *  one batched draw, in the nearest two shadow cascades; the broken faces split to `fractureRough` (m, 0 the plain
   *  cuts) and moved by one noise field so pieces fit; cracks thinner than `crackMin` (half width, m) not drawn.
   *  Cost: nothing with no crash. A breach, once, in a generation worker: 46 to 48 ms on High with its 44 pieces (the
   *  crack pattern and the roughening in Rust, wasm/accra-gen fracture.rs: pattern 7, pieces 10, what stays 6,
   *  roughness 15; the 24 small pieces 1 to 2 of it), 35 to 40 on Medium, 16 to 28 ms a later remake without them
   *  (cached per worker); hit to hole and pieces 240 ms driven; the page 1.0 to 2.3 ms once (the first crash of a
   *  page 1.7 to 10); 44 bodies (23 to 29 k triangles), the wall left 10 to 20 k, crack strips up to 2 x 6,000 quads;
   *  physics step 0.8 ms with them flying (docs/worklog/editing-fixes-session.md) */
  fractureBodies: number;
  fractureRubble: number;
  fractureRough: number;
  crackMin: number;
  /** how far (m) walls' spikes are drawn (an option on any wall: the old walls and some others in the city; src/render/
   *  wallSpikes.ts: a metre strip of 41 triangles instanced along them, one draw, no shadow); 0 none */
  wallSpikes: number;
  /** the compound walls as plain boxes where the M5 walls are not drawn (`m5` off: Low and Medium), so a car never
   *  stops at a wall nobody can see (the physics has the walls on every preset). How far (m) round the camera (whole
   *  500 m chunks within it, less 2 m a metre of height); 0 none. The walls job's plain form: no staggered or old looks,
   *  no piers, no spikes, the gates as the collision has them (a leaf and its piers), a crash's damage drawn the old way
   *  (holes course by course, crack lines, rubble boxes: the physics throws its own pieces where the fracture is off);
   *  drawn with the buildings' own M0 program (position, uv, colour: nothing new to compile), no shadow (Low and Medium
   *  have none). Cost: being measured (docs/worklog/editing-fixes-session.md, "Plain walls on Low and Medium") */
  plainWalls: number;
  /** the buildings open at the ground (stands, buildings on stilts, colonnades: src/gen/solids.ts) and the fuel stations drawn
   *  open near the camera where every building is a closed block (`m5` off: Low and Medium; Kobina, 25 Dec 2026: "Near the
   *  player"), so nobody walks through a wall that is drawn: the physics has them open on every preset. How far (m) round the
   *  camera; the closed block is dithered into the open form over the last third, a building as one; 0 none. What is drawn is
   *  their solids in their models' colours (src/gen/opens.ts), a chunk's in one mesh, held only this near. Cost: at most
   *  80,000 triangles and a draw a chunk that has any (534 in the city, three or four in reach), one program more; High and
   *  Ultra draw the models themselves and use none of it */
  openNear: number;
  /** the wire mesh on the jersey barriers and of the mesh fences (src/render/wireMesh.ts; Kobina, 10 Dec 2026: the
   *  barrier's mesh "don't show well unless in special camera angles"): each stretch a flat panel drawn blended, each
   *  pixel covered as much as the wires cover it (worked out, box-filtered: no shimmer, no moire), wires as wide as they
   *  show from where they are seen, round close up, a faint shadow. How far (m) it is drawn (fading over the last 30%,
   *  within the walls' range); 0 none (the posts and rails still). Only where the M5 walls are drawn (High, Ultra).
   *  Cost: one draw a walls chunk with wire, the pixels its panels cover at about 40 ALU, no texture; measured in
   *  docs/worklog/streetbits-session.md */
  wireMesh: number;
  /** the mesh fences (src/gen/wallStyles.ts FENCES: drawn ones, as the telecom masts' compounds have, and walls of the
   *  city's made one) where the M5 walls are not drawn (Low, Medium): their posts, rails, arms and wire mesh, built by the
   *  walls job on their own without reading the wall packs. How far (m) round the camera (whole chunks; the wire fades
   *  over the last 30%); 0 none. On High and Ultra they are in the walls (`lod0Radius`, `wireMesh`) and this is 0.
   *  Cost: two draws a chunk that has a fence, nothing for one that has none; docs/worklog/telecom-session.md */
  fences: number;
  /** shop gates as models (src/render/shopGates.ts, src/render/kit/shopGates.ts: Kobina, 24 Oct 2026, five pictures):
   *  in every shopfront's opening of the mixed and market buildings, the building's kind (perforated roller grille,
   *  roller shutter, glass doors, steel bar grille, ribbed steel doors; the editor sets it) shut or open, the shop lit
   *  inside at night through the holes and the glass. The value is how far (m) a gate keeps its full model (a shadow
   *  caster with the props); `shopGateFar` how far it is drawn at all, within which the facade shader shows the shops'
   *  insides behind their openings (beyond, its own painted shutters, as on Low and Medium). 0 = the shader's shutters
   *  only. One program, a draw an archetype in use (18 at most; 48 to 1,456 triangles near, 24 to 132 far); with
   *  Quality.m5 only. Measured 24 Oct 2026: within noise on High (0.0 to +0.1 ms among Kaneshie's shops) */
  shopGates: number;
  shopGateFar: number;
  /** the relief of earth and gravel close up (src/render/roadMaterial.ts; Kobina, 25 Oct 2026: "dirt grounds ... look
   *  like flat picture"): on the road layers' laterite, rough laterite and gravel the view ray steps through the scan's
   *  height, so ruts, grit and stones stand out: 1 or 2 is offset mapping (that many reads of the height, no
   *  occlusion), 3 and up parallax occlusion with at most that many steps (stones hide what is behind them). 0 = none
   *  (no code in the shader); `dirtReliefFar` the metres from the camera by which it has faded out.
   *  One fetch a step, only on those layers' pixels within the range; no draw, no memory (the height rides in the
   *  normal map's blue). Measured: see the poles worklog, 25 Oct 2026 */
  dirtRelief: number;
  dirtReliefFar: number;
  /** the ground's own look (GROUND_DETAIL in src/render/terrain.ts and roadMaterial.ts; Kobina, 3 Dec 2026: "dirt
   *  grounds just look glossy, flat, almost one color ... beach sand ... concrete grounds show no texture or wear", and
   *  of the first try "the concrete is the worst ... lacks depth and weathering ... like the world is new"):
   *  - earth and laterite mottled red, brown and ash at three scales with low bumps and damp hollows, their sheen taken
   *    down, class edges broken into patches by the scans' height, the scan's own grain at five times the scale at your
   *    feet; beach sand wet to dry from the waterline with a wrack line, trampled dips and wind ripples;
   *  - concrete grounds: two pours mixed, damp and mould, laterite dust washed over, stains, wandering cracks, leaves
   *    (no joints laid out on the map: a concrete road has its sawn joints in its own coordinates, a yard has none);
   *  - a verge of earth lying over every free road edge, in the terrain's colour (strips the road generator adds to
   *    the near road detail, so only within `lod0Radius`: the worker flag `verge`); paint with a thickness: its near
   *    edge raised, worn off the aggregate (the decal shader);
   *  - concrete that stands in the weather (groundGlsl.ts concWeather): rain runs, mould and washed streaks on decks'
   *    sides and soffits, piers, parapets and retaining walls, and on the landmark models' concrete (heroMaterial.ts
   *    CONC_WEATHER); the ground's splash on bridge piers' feet (two rings of vertices a shaft, src/bridges/build.ts).
   *  1: the colours, the bumps, the edges, the weather; 2: also the fine relief, ripples, wrack, cracks and leaves
   *  (close up). 0: none: no code in any shader, no verge strips, no extra rings.
   *  Costs (4 Dec 2026, 1080p on the Ultra page, a frame): a screen of ground close up 1.1 ms at level 2 and 0.9 at
   *  level 1 (the same day's cuts made every level's ground 0.4 cheaper, so against the ground before this field it is
   *  +0.7 and +0.5); roads and paint 0.3 to 0.7; under a flyover 0.6; from the air 0.7. Over the ceiling for one
   *  effect on Medium and High in the worst case: Kobina's call. Medium gains the 256 KB wear-noise texture; no pass;
   *  the verge strips ride in the near detail's decal draws and the pier rings in the bridges' own: +2 MB of geometry
   *  on Ultra at the densest pose (laid along every road within `roadRadius`, as first built, they were +22 MB and
   *  650,000 triangles: moved the same day). docs/worklog/grounds-session.md */
  groundDetail: number;
  /** road gullies in depth (src/render/roadMaterial.ts gullyGrate; Kobina, 10 Dec 2026: "flat and look like shiny
   *  patches when not viewing from straight above"): the grate's slots followed into its bars' sides and the pit under
   *  them by the view's angle, nothing in a slot reflecting the sky, the grate's average where a slot is under a pixel.
   *  0: the flat picture. Cost: about 60 ALU a pixel of a grate (a few hundred pixels a frame at street level), no
   *  texture, no draw; measured in docs/worklog/streetbits-session.md */
  gullyDepth: number;
  /** covered drains' tops in depth (src/render/drainCover.ts; Kobina, 10 Dec 2026: "some parts are fully covered and some
   *  with slabs ... a flat sheet of triangle and get the brushed texture and the separations and depth at the top with
   *  PBR textures and ... parallax occlusion mapping"): one sheet over the channel with the concrete library's precast,
   *  its slabs' joints and lifting slots and the cast cover's saw cuts traced by the view's angle into their sides and
   *  the dark under them, the cast cover's broom lines as relief. Needs Quality.concrete; 0 (or the concrete off): the
   *  same sheet on the road shader, joints and slots painted dark. Cost: one draw a chunk with a covered drain, one
   *  program, no texture of its own; measured in docs/worklog/streetbits-session.md */
  drainCover: number;
  /** how far detail reaches before it fades (src/render/fade.ts, Kobina 5 Dec 2026): every kind's near and far distance
   *  in that file's table times this (the ground's grain at your feet, its scans' close look, the grass blades, the
   *  road scans' grain and close look), the line moved about by a mask fixed to the world so it never reads as a ring.
   *  The splat's own reach stays `splatFar`. Low 0.75, Medium 0.9, High 1 (the distances as they were), Ultra 1.2.
   *  Uniforms only: changing it compiles nothing. Costs nothing measurable between 0.75 and 1.2 (5 Dec 2026, High page,
   *  1080p, uncapped, 5 interleaved rounds of 240 frames, against 1: the car park from 12 m 8.35 ms, +0.05 at 0.75 and
   *  -0.05 at 1.2; a 30 m oblique 8.04, +0.01 and 0.00; the street 10.75, -0.12 and +0.07; the bench pose 10.12, -0.07
   *  and 0.00: all inside the rounds' spread). Not measured on Low and Medium's own pages. */
  fade: number;
  /** every tiled scan read through the anti-tiling sampler (src/render/antiTile.ts: hex tiling, CLAUDE.md "No texture
   *  is ever seen repeating"): 1 on every preset, as the rule holds on every preset; 0 reads them plainly, for
   *  measuring only. Costs about 0.3 ms a frame at 1080p on High (5 Dec 2026, in-page A/B, 6 rounds of 240 frames
   *  uncapped, paired: on the street 10.4 against 10.1 ms, 150 m up 11.9 against 11.8, the pairs' median +0.3 at
   *  both); not measured on Low and Medium, which read fewer scans. */
  antiTile: number;
  /** the roads' crack networks (src/render/crackNet.ts, wasm/accra-cracks): alligator cracking in the wheel paths, an
   *  old lane's block cracking, a yard's concrete and dried mud as networks grown the way real cracks form and baked
   *  once at load into one texture (Kobina, 10 Dec 2026: no Voronoi cells). 1 on every preset (each bakes only the
   *  tiles it draws: Low 1.6 MB of texture, Medium 2.8, High and Ultra 7.0; grown in a worker of its own after the
   *  road textures are in); 0 off: no network, no worker, no texture, the shaders compile without it, and the cracked
   *  places keep only the single cracks (joints, wheel tracks, edges, across). One filtered fetch a pixel, only inside
   *  a cracked place. */
  crackNet: number;
  /** concrete with a look of its own (src/surface; Kobina, 10 Dec 2026: PBR scans, not procedural, on High and Ultra,
   *  and no two bridges aged alike): the bridges' decks, piers, caps, walls and parapets drawn from the concrete library
   *  (pipeline concrete.py: five concretes from his four Sketchfab models, algae, moss, rust, runs, cracks and spalls),
   *  each bridge with its own look (its age, grime, runs, leaching, rust, algae or moss from its foot or top, splash,
   *  cracks, spalls, joints: set in the editor's Age tab, or drawn from its id). Their concrete goes in a mesh of its own
   *  per chunk (`roads_conc_`), one program. 0: as before (the road shader's procedural weathering, groundDetail);
   *  1: on. Low 0, Medium 0, High 1, Ultra 1. The library is 6.1 MB to download after the city is flyable, 9.6 MB on the
   *  GPU. Its cost: see docs/worklog/concrete-pbr-session.md. */
  concrete: number;
  /** stone pitching and grouted riprap from scanned stones (src/surface/stone.ts; Kobina, 10 Dec 2026: "stone pitching
   *  (in differed shapes) and grouted rip rap ... PBR textures and then we add parallax occlusion mapping"; the study:
   *  docs/research/stone-surfaces/README.md): the stones laid as cells fixed to the world, each wearing a real stone's
   *  face (sixteen a kind, two layers of the road arrays, pipeline stones.py), in a scanned mortar. `stone` 0: the old
   *  procedural stones (no code), 1: on. `stoneRelief` the depth: 0 none (the stones' normals only), 1 one offset read,
   *  2 and up parallax occlusion with at most that many steps; `stoneReliefFar` the metres by which the depth has
   *  faded out. No draw, no memory of its own (1.5 MB more in the road arrays, loaded with them). Its cost: see
   *  docs/research/stone-surfaces/04-measured.md. */
  stone: number;
  stoneRelief: number;
  stoneReliefFar: number;
  /** the beach's sand by kinds (src/render/shore/sandGlsl.ts; Kobina, 22 Dec 2026: "not real PBR beach sand texture, sand
   *  sparkles. I want sand varieties"): 0 as before, 1 all nine kinds from their own scans, with the editor's sand patches (on
   *  Low, which draws no ground detail, those patches alone, as flat colour, and nothing where there are none).
   *  `sandSparkle`: how far (m) a grain is seen to flash in the sun, 0 none. `sandRelief`: their depth (Kobina, 23 Dec 2026:
   *  "I hope we're doing POM to give the shore sand the depth look it deserves"), parallax occlusion mapping with at most
   *  that many steps, seen to 4 m and 0.6 m a step more; from 6 the prints' walls shade them from the sun (four reads); 0
   *  none, and no code. `shorePrints`: the feet, hooves, paws and tyres told a frame by the workers that move them
   *  (src/shore/touch.ts), 0 none, nothing kept or sent; to 8 they lie on the sand as flat dark marks, the last 64.
   *  `shoreSand`: over 8, the squares of sand round the camera that take the prints as depth (src/render/shore/sandWindow.ts):
   *  1 (15 m across, a texel 1.5 cm), 2 (8 and 31 m), 3 (5, 15 and 51 m, half a centimetre round the feet) or 4 (4, 10, 26 and 82 m),
   *  8 MB on the GPU each, drawn into only
   *  when something is pressed; the ground reads them only round the camera and only while there are prints. The kinds take the ground's normal textures with five more layers in them
   *  (ground_normal_sand.ktx2, 1.6 MB more on the GPU), no draw, pass or sampler. On since 25 Dec 2026 (Kobina: "turn the new sea on as default for the game");
   *  its cost is not measured yet. */
  sandKinds: number;
  sandSparkle: number;
  sandRelief: number;
  shorePrints: number;
  shoreSand: number;
  /** what the shore's water does about whoever is in it (src/render/shore/splash.ts; Kobina, 22 Dec 2026: "there's no
   *  interaction with human and animal legs and feet, vehicle wheels, splash when something drops into it, when something
   *  emerges, rain drops ripples"): `shoreSplash` how many drops of water may be in the air at once, one instanced draw, with
   *  0 / 2 / 6 / 12 crowns by it; `shoreWater` how many rings on the water, one more, and
   *  where the water stands on a leg or a wheel (src/render/shore/waders.ts: one copy of the sea's block a frame while someone is by the water, High
   *  and Ultra); `shoreRain` how many raindrops splash up
   *  within 12 m of the camera at once, on the sand and the wash, while it rains. A pass of their own after the sea's, run only
   *  while something is in the air; 0 none, and no code. On since 25 Dec 2026, with the sea; not timed */
  shoreSplash: number;
  shoreWater: number;
  shoreRain: number;
  /** a thing dropped into the water near the eye and lifted out of it (src/render/shore/plunge.ts, wasm/accra-shore plunge.rs; Kobina, 24 Dec
   *  2026: "emerge and drop splash droplets"): how many round drops may be in the air at once, each a lens with the scene behind it; with
   *  them the crown, the jet, what runs off it as it leaves and the ring of each drip (12 sheets, 160 rings at most), and the water round it as it
   *  moves (wasm/accra-shore pool.rs: three squares of 160 x 160 half floats, 20,000 triangles each, only while it moves). A copy of the frame at
   *  half its size and three instanced draws, only while something is in the air; one call a frame while there is a thing at all. 0: none, and
   *  no code. On since 25 Dec 2026, with the sea; not timed */
  shoreDrops: number;
  /** the rain on what it lands on (src/render/rainWet.ts, reached through wetPatch; Kobina, 24 Dec 2026: "no ground showing rain drops and
   *  getting wetter over time"): 0 the one even gloss of before, no line of the new in any program; 1 single spots that join, dark all over, a
   *  film, water in the hollows, and beads that sit on boats, goods and cars; 2 and beads that run, rings in the pools, and near by the little
   *  crowns where drops strike a thing and the drips off its edges (src/render/shore/rainOn.ts, with shoreDrops), and what stands about mirrored in
   *  standing water within 50 m (src/render/poolMirror.ts: one full-screen pass, run only after 210 s of rain). Nothing while it is dry but one
   *  branch a pixel; wet, some 12 to 20 hashes a ground pixel. On since 25 Dec 2026, with the sea; not timed */
  rainWet: number;
  /** the sand that feet, hooves and wheels stir up from under the water (src/render/shore/clouds.ts, wasm/accra-shore splash.rs stir; Kobina,
   *  24 Dec 2026: "sand and water work together"): how many clouds of it may spread at once. In the sand's window (shoreSand), a quad each a
   *  square ten times a second for the six seconds they spread, and one subtraction a sand pixel; on Low one draw of a quad each. Nothing
   *  with nobody in the water; 0: none, and no code. On since 25 Dec 2026, with the sea; not timed */
  shoreCloud: number;
  /** the rubbish along the wrack lines (src/render/shore/strewn.ts): how far from the camera it lies (m), five pieces a metre
   *  of that at most, each shape one instanced draw; 0 none, and no code or download (52 kB and the refuse atlas) */
  shoreLitter: number;
  /** boats that take on water (src/render/shore/boats.ts, wasm/accra-shore boats.rs): how many of the nearest with a hole, a load or
   *  water in them are worked out every frame, with the water in each drawn (one small draw and 350 triangles each); the others
   *  one a frame in turn. 0: no holes, no code, and the floating things' program without them */
  floodBodies: number;
  /** thatch's straw from scans (src/surface/thatch.ts; Kobina, 22 Dec 2026: "get some PBR ones ... and add POM for
   *  realism"), on the hand-built thatch roofs and the houses given one, and in the same arrays the stacked stone of Accra Mall's pillars
   *  and planters, outside and in (src/surface/ledge.ts): the scans' size, 512 (colour alone, 0.36 MB) or 1024 (with its slopes, hollows
   *  and roughness, 6.9 MB), 0 none. Fetched when the first of either comes in, nothing before.
   *  `thatchRelief` the most steps its depth takes (0 none), within `thatchFar` metres (FADE.thatchRelief) */
  thatch: number;
  thatchRelief: number;
  thatchFar: number;
  /** the beach bars' own materials (src/surface/bar.ts; Kobina, 22 Dec 2026: the bars "all look alike and lack
   *  character"): boards, canes, mats, slabs, rust and painted signs from scans: 512 all at half size (1.2 MB), 768
   *  the scans at half size and the painted pictures whole (2.8 MB: a name board is read from the sand), 1024 all of it with
   *  the scans' slopes (5.9 MB), 0 none (each finish its mean colour). Fetched when the first of the two beaches comes in,
   *  nothing before; one or two reads on the pixels that have them */
  barTex: number;
  /** how far (m) a beach bar's fittings show (src/render/nearKits.ts): its bottles, stools and shelves to here, its signs,
   *  rails and posts to 4 times this. A file of about 50 kB a bar (3.3 MB for the two beaches' 76), fetched when one comes
   *  that near; 0.8 to 4 MB on the GPU a bar while it is held, 24 bytes a vertex; one draw a bar, two while its small parts fade
   *  out; at 4 Hz a distance to each bar held, nothing a frame. 0: nothing fetched, drawn or held (Low and Medium draw the
   *  beaches' low models: plain counters, lamps and stools, part of the one mesh) */
  barKit: number;
  /** how far the exposure opens where the camera stands under a beach bar's roof by day (times the city's; 1: not at all;
   *  src/render/eye.ts): one number of the grade that runs anyway, so nothing on the GPU, and on the main thread up to
   *  sixteen bytes read a frame while a beach is loaded; 61 and 28 kB for the two beaches */
  eye: number;
  /** flags as one asset (src/render/flags: Kobina, 22 Oct 2026): a sized pole and a fabric waving in the vertex shader
   *  with the wind, six levels (64 x 40 down to one quad) whose waves fade out with distance before the coarser grid
   *  takes over; the landmarks' (Jubilee House, the Supreme Court, the UG gate), the canoes' and those placed in the
   *  editor. The value multiplies the levels' distances (High 1: the finest grid within 8 m a metre of fly); 0 = none
   *  (the landmarks then fly no flags, and the canoes keep their own). A draw a level in use, eight at most, one program */
  flags: number;
  /** the flags' designs: a texture array this many pixels wide (3:2), 15 layers (512: 3.4 MB, 768: 7.6 MB with mips) */
  flagTex: number;
  /** water features (src/render/fountain: Kobina's fountain system, vendored): tiered fountains, floating ponds, dry
   *  decks and water walls placed in the editor. 0 none (nothing made, no pass); 1 drawn, in one pass of the lighting
   *  chain after the scene and only while one is in view: a quarter-size copy of the frame, the pools' and jets' own
   *  pixels, the mist at a half or a quarter of the frame each way. Its detail (drops, mist, simulation) is the fountain
   *  project's own preset of the same name. Not on Low or Medium yet: they draw the scene straight to the screen, with
   *  no frame and depth for the water to read */
  fountains: number;
  /** what lives in the rivers drawn with the River tool (src/render/fountain/riverLife.ts: tape grass, reeds, papyrus,
   *  water lilies, fish; with fountains only): how far plants and fish are drawn (m; 0 none, nothing laid out), the
   *  most plants laid out in all, the most fish. A draw a plant kind a 128 m cell in range and view (five kinds, one
   *  program), a draw a fish species (three at most); their vertices the cost */
  riverLife: number;
  riverLifeCap: number;
  riverFish: number;
  /** a dirty river's trash afloat (the fountain project's: src/render/fountain/vendor/river/trash.ts places it in the
   *  rivers' worker, trashSim.ts moves what drifts on the GPU, trashDraw.ts draws it; with fountains only): how much of
   *  what a river's settings ask for (x; 0 none: nothing built, simulated or drawn). A clean river costs nothing. A
   *  dirty one: its pieces' vertices (a draw a kind) and a two-pass step a frame while it is in view */
  riverTrash: number;
  /** A dirty river's trash drawn as its own shape from this many pixels across (a little more piece by piece, up to
   *  1.6x), as a box under it: every kind in one draw of 8 vertices a piece instead of its 24 to 169. 0: its own shape
   *  however small (the fountain project's drawing). At 4 on the test river (4,393 pieces), the trash drawn alone:
   *  from 110 m up 0.42 -> 0.22 ms, from 400 m 0.38 -> 0.06, from 1,200 m 0.38 -> 0.05; on the bank the same (0.59,
   *  0.60). docs/worklog/waterfx-session.md, 16 Nov 2026 */
  riverTrashLod: number;
  /** How far (pixels) a dirty river's drifting trash may move between two of its steps: the further off the nearest
   *  of its water in view, the fewer steps (one a frame close by, never under 30 a second). 0: a step every frame.
   *  Off the screen, or too far for any of it to show, it is not stepped at all, whatever this is. */
  riverTrashJump: number;
  /** roads drawn in the editor (src/roads/drawn.ts: flight-sim's road system, meshed in a generation worker): 0 not
   *  drawn, 1 their surfaces, kerbs, footways and markings, 2 with their street furniture too (lamps, signals, street
   *  trees: one instanced draw per archetype). However many roads: 2 draws and the furniture's archetypes, built only
   *  when world.json has roads (none: nothing loaded, built or drawn). Phones keep the roads and drop the furniture */
  /** the city's bridges and flyovers as bridges of nodes (src/bridges, world.json `bridges`; Kobina, 12 Nov 2026): each
   *  one built whole by the road chunks it crosses, in place of the pipeline's deck records and the interchange kits
   *  over them. On every preset: they are the roads cars drive on (gameplay), and they cost what the decks they replace
   *  cost (one road mesh a chunk, no draw of their own; measured in docs/worklog/bridges-session.md 12 Nov 2026). Off:
   *  the old decks and kits */
  bridgePaths: boolean;
  drawnRoads: number;
  /** the drawn roads in the city's own materials (Kobina, 22 Oct 2026: "the road lacks texture material, the curbs are
   *  basic"; src/roads/cityMesh.ts): their carriageways, kerbs, footways and paint meshed in the city's road layout and
   *  drawn with the city's road, street-detail and decal materials, so they take its texture arrays, road wear (where
   *  `roadWear` is on), kerbstones, block paving and worn paint, and add no program; three draws however many roads
   *  (surfaces, kerbs, paint), 35% fewer triangles and a third of the geometry Clay's paving blocks took. Measured 22 Oct
   *  (8 streets of 400 m filling the view): within the noise on High, +0.2 ms on Low; Ultra not measured
   *  (docs/worklog/painted-roads-session.md). Off: Clay's flat vertex colours, its two programs */
  drawnLook: boolean;
  /** assets placed in the editor (src/render/placedAssets.ts: Clay's asset library) are drawn within this distance of
   *  the camera (m), by 500 m block; 0 none. One instanced draw per model per block in range (a textured model: one a
   *  material), whatever the number placed; built only when world.json has assets (none: nothing loaded, built or
   *  drawn). They cast shadows where street furniture does (shadowProps). A model is drawn no farther than 150 m plus 70
   *  times its size (a chair to about 230 m, a mast to the range). 300 props of 10 models: 37 to 44 batches, 0.2 MB, no
   *  difference in the frame above noise on High (docs/worklog/editor-session.md) */
  placedAssets: number;
  /** the props kit's textures (src/render/kit: the Accra models of the editor's asset library and Clay's props made over
   *  in them): 2D arrays of 24 layers at 512 px (CC0 scans and this project's signs), loaded with the first kit model
   *  placed; a kit model is one draw a block (its surfaces are layers of the one array), three fetches a pixel where it
   *  covers the screen. 2: colour, normals, AO/roughness/paint (1.6 MB download, about 11 MB on the GPU); 1: the
   *  colours only, so the signs read (1.0 MB, about 8 MB); 0: each layer its mean colour (nothing loaded). The same
   *  program at every level. 300 kit models within 300 m on High: +0.3 ms */
  kitTex: number;
  /** the levels of detail of what is placed (the canoes of four sizes, the broken ones, the jet skis, the fishing boat, paddles, the rod:
   *  src/render/craft.ts, levels.ts): the middle and far models begin this many times as far off as designed (canoe 16 and 60 m, 4,531,
   *  1,806 and 595 triangles; the largest 7,309, 2,812 and 737; jet ski 9 and 50 m, 5,855, 2,589 and 362; fishing boat 16 and 70 m, 12,374,
   *  4,485 and 696); 0: the near model everywhere. Which one is picked in Rust when the eye has moved half a metre; a batch (a size of
   *  canoe, whatever its designs) is a draw a level that has any in it. From 1 on their pictures are 1024 texels a side (19 MB on the GPU
   *  with the normals), under it 512 (4.2 MB), loaded with the first of them placed; none placed: nothing loaded or drawn */
  assetLods: number;
  /** the craft drawn up on a beach cast their shape on the sand (src/render/craftShade.ts, 25 Dec 2026), up to this height (m); 0: none. Every one where
   *  street furniture is in no shadow map (Low and Medium); on High and Ultra the skis, dugouts, paddles and rods, too low for the maps' 9 cm texels,
   *  which then leave the maps. Their far model (a ski's middle one) flattened along the sun's rays, as `lifeShadows` has the vehicles'. A draw a size of
   *  craft ashore in a block, 282 to 737 triangles each (a ski 2,576, where the maps drew her 5,500 a cascade), 80 bytes a craft; no pass, nothing
   *  where none is placed */
  craftShade: number;
  /** the camera may go under the sea (gpuocean's view from inside the water: the sea's composite pass, the bed drawn,
   *  its caustics; only while gpuocean is the sea). Off: the sea's surface is the camera's floor, as with the plain
   *  sea where `plainUnder` is 0. Costs nothing above the water */
  underwater: boolean;
  /** the same under the plain sheet, which has no inside of its own: how far one sees under it (m); 0: its surface is the camera's floor. While the eye
   *  is under, the city's haze is the water's and a plane lies over it (src/render/water/plainUnder.ts: 2 triangles, no pass, no texture); over the
   *  water one comparison a frame */
  plainUnder: number;
  /** whoever and whatever is in a lagoon, a lake or a river seen through its water (src/render/gpuocean/lakeThings.ts), where gpuocean lays that water on
   *  the ground alone. 0: drawn before it, as if it hung there. In the sea's composite pass: one texture read on what is not the ground, no draw,
   *  no memory; off more than 60 m over the water. (The plain sheets of Low and Medium stand before what is under them by themselves) */
  lakeThings: number;
  /** the sea bed's relief finer than its heightmap (31 m texels), in the terrain's normal: sand ripples a metre apart
   *  and low mounds (terrain.ts: the bed's mottling noise with its gradient, and two cosines; no lookup of its own).
   *  0: none (the branch is skipped). The bed is only drawn under the water, with the water hidden, or through its
   *  thin edge: above the water it costs nothing */
  bedRelief: number;
  /** what floats (canoes, buoys) rides gpuocean's waves: so many times a second the place worker samples them under each
   *  hull (src/gen/place/buoy.ts) and the floating program carries the answer forward; 0: the clock's slow swell. The
   *  page's part: the waves' few numbers sent and the answers' arrays swapped in */
  buoyHz: number;
  /** what lives under the water (src/render/seaLife: the editor's Sea life areas, and the ambient layer, seaAmbient):
   *  its plants, rock formations and fish are drawn within this distance of the camera (m); 0 none (nothing laid out,
   *  asked for or drawn). Plants at three levels of detail (to a sixth of it, to nearly two-fifths, to the end; a
   *  formation's by its size), a dithered fade between two, one instanced draw a kind a level (33 at most), chosen in
   *  the place worker as the camera moves (an ask when it has moved 2 m or turned 12 degrees: in range and in a cone a
   *  little wider than the view); fish swum in the vertex shader from the clock (`fish`). Nothing drawn or asked with the camera out of the water and no
   *  sea near that is seen through. Low and Medium have the fish and no plants (seaLifeCap 0): in their plain sheet's clear
   *  shallows from above, and all of them with the eye under it */
  seaLife: number;
  /** at most so many plants drawn at once (a level's share: 12, 33 and 55 in a hundred, nearest first); 32 bytes each
   *  on the GPU and per ask. 0: none, nor any rock, and none of their models made */
  seaLifeCap: number;
  /** at most so many fish drawn at once, the areas' and the ambient layer's, in range and in view. The fish kit's (26 kinds;
   *  tools/fish) at four levels of detail by their size on screen: 860 triangles to 90 pixels long, 360 to 28, 120 to 9, 47 on;
   *  five of our own at two. A draw a kind a level that has any, 64 bytes a fish; the worker is asked three times a second
   *  while there are any. 1.3 MB of models and the pictures (`fishPictures`) are fetched when the eye first comes to the water */
  fish: number;
  /** the side of the fish's pictures (px; 26 of them in one compressed array): 1024 is a download of 12.7 MB and 34 MB on the graphics
   *  chip, 512 3.7 and 9, 256 1 and 2.3 */
  fishPictures: number;
  /** how many of its pixels a fish counts for when its level of detail is chosen: 1 all, 0.35 goes over to each lighter model at 2.9 times
   *  the size (the nearest then ends 257 pixels long, not 90) */
  fishLod: number;
  /** the sea life everywhere under the water, not only in the editor's areas (src/gen/place/seaAmbient.ts): plants and
   *  rock formations (outcrops, ledges, boulder piles) by seeded rules per 32 m cell round the camera, shoals, schools,
   *  big fish and chases per 128 m cell, by the bed's depth, its habitat (bare sand, meadows, reefs) and whether it is
   *  the sea or inland water; derived, never stored. The place worker makes the window round the camera (6 ms an ask at most, nearest
   *  first) and ahead of it along its way, drops what is far behind with a margin, and chooses what is in range and in
   *  view; the draws are the areas' (seaLife, seaLifeCap, fish bound them). The density's share: 0 none (nothing laid
   *  out, asked or drawn beyond the areas). Nothing above the water */
  seaAmbient: number;
  /** predators hunting a bait ball (a great white, a hammerhead, a blue marlin or a school of yellowfin through a ball
   *  of sardines or mackerel), at most so many drawn at once (0 none). Its fish are in `fish`; the chase is the vertex
   *  shader's (each bait fish's predators' rose, up to 7, a vertex: a few hundred fish of 300 triangles) */
  seaChase: number;
  /** plankton: motes drifting round the camera under the water (src/render/seaLife/plankton.ts), so many at most (more
   *  of them drawn in murkier water); one instanced draw of a quad each, opaque, a few pixels each; 0 none. Nothing
   *  above the water */
  plankton: number;
  /** effects placed in the editor (src/render/fx.ts: smoke, fire, dust, spray, steam): so many particles an emitter at
   *  strength 1 (0 none: nothing made or drawn). Each is an instance of one quad moved in the vertex shader from the
   *  clock (nothing on the CPU a frame but two uniforms); per 500 m block with emitters one blended draw and, with fire,
   *  one additive draw. Their pixels are the puffs' area on screen, one texture fetch each */
  fx: number;
  /** effects are drawn within this distance of the camera (m), by block; they fade out over the last fifth */
  fxRange: number;
  /** ambient sound (src/sound/ambience.ts: the sounds placed in the editor, Clay's synthesised presets, and the
   *  weather's rain, wind and thunder): how many play at once, the loudest kept; 0 none (no audio context). The audio
   *  thread's: a loop, a filter, two gains, an oscillator and a panner a voice; the main thread weighs the emitters in
   *  the camera's block five times a second and sets a few levels */
  sounds: number;
  /** the street's engines heard at once (src/sound/mixer.ts, wasm/accra-audio: recordings, tools/sound/bank.py; each its
   *  kind's idle and driving loops crossfaded and pitched by its revs, with gears and tyres), the loudest within
   *  engineReach of the camera, chosen by the street-life worker after each step (wasm/accra-sim sound.rs); the game's
   *  own vehicles have four more. The audio thread's, about 1 µs a voice a 128-sample quantum; the workers' a pass over
   *  their live vehicles; the main thread's nothing a frame (once, when sound starts, the 2.1 MB bank decoded and handed
   *  over a piece a frame). 0 with sfxVoices 0: no audio worklet, no module or bank downloaded */
  engineVoices: number;
  /** how far the street's engines are heard (m); they fade out over the last quarter */
  engineReach: number;
  /** one-shots playing at once (crashes, glass, poles, trees, falls, the street's fights, doors, starters, horns): the
   *  quietest is cut short for a new one. The audio thread's, one clip read a sample each */
  sfxVoices: number;
  /** what goes into the water heard (a swimmer's strokes, a float, a car, a hull's slaps, fish that leap: wasm/accra-phys touch.rs, src/game/sound.ts), and
   *  the fishing rod's reel and line: how many splashes a second at most, those too far to hear left out first. Each is one of sfxVoices; the reel and
   *  the line two voices of their own while they run (wasm/accra-audio run.rs), nothing when they do not. 0: neither, and nothing written */
  splashSounds: number;
  /** what walls do to a sound, in play (src/workers/kit.ts, wasm/accra-phys hearing.rs, wasm/accra-audio room.rs): rays a tick
   *  that feel how shut in the ear is, and with any at all two rays for one vehicle a tick and for each one-shot, which
   *  come through dulled, with a room's short echo. The game worker's and the audio thread's, nothing on the page's.
   *  0: every sound as in the open, and no rays */
  hearing: number;
  /** rain's streaks (src/render/weather.ts): how many round the camera in the heaviest rain (lighter rain draws fewer);
   *  one draw of a quad each, placed and moved in the vertex shader, nothing on the CPU; 0 none (the city still gets
   *  wet). Drawn only while it rains */
  rain: number;
  /** the rain with depth (src/render/rain.ts; Kobina, 24 Dec 2026: "no realistic rain droplets"), in the streaks' place: how many clear drops fall
   *  within 8 m of the camera, one instanced draw of a quad each; with them the rain further off, a tube round the camera drawn once over the
   *  picture (under 2000: 1, under 5000: 2, else 3), and a low grey sky over the sky's own pixels. All of it in the shaders, a few uniforms a
   *  frame. Drawn only while it rains. 0: `rain`'s streaks, as before, and none of it made. On since 25 Dec 2026, with the sea; not timed */
  rainLook: number;
  /** power lines placed in the editor (src/render/powerLines.ts: Clay's Power Line with the city's utility pole and
   *  cables) are drawn within this distance of the camera (m), by 500 m block; 0 none. A block in range: one instanced
   *  draw a pole kind (the street furniture's program) and one draw of wires, whatever the number of lines; built only
   *  when world.json has lines. Wires are a pixel wide: past a kilometre or so they are not seen */
  powerLines: number;
  /** those power lines close up (src/render/powerLines.ts, Kobina, 7 Nov 2026): within this distance of the camera (m)
   *  their timber and concrete poles and lamps are the kit's models (src/render/kit/powerPoles.ts: 1,500 to 4,500
   *  triangles a pole, scanned wood and concrete, porcelain insulators; the street lights' program, so it needs
   *  streetPoles), one instanced draw a look in use, sorted every 8 m of travel; and within min(this, 45) m the wires
   *  are ribbons as wide as the conductor, round and stranded (one program, one draw a block in reach). 0 none: the far
   *  models everywhere, no ribbons built */
  powerNear: number;
  /** the passenger trains (src/rail/city.ts: Pesa's Link, unit 002 from Tema Harbour to Afienya and a second unit from
   *  Accra Central to Tema, on routes from public/data/v1/rail) are drawn within this distance of the camera (m); 0 none,
   *  and nothing is loaded. What is seen of each by distance: trainLevels, trainDesk, trainSaloon */
  trains: number;
  /** the railway's track modelled (src/rail/track.ts; docs/research/railways README D3, D4): 1 = rails with their head,
   *  web and foot, and sleepers by the line's kind (the new line's concrete ones with their clips; the old line's steel
   *  and hardwood ones, some gone, its rails jointed with fishplates), drawn round the camera from the track's samples
   *  (public/data/v1/rail/track.json) bent along the line in the vertex shader, the road detail's merged sleepers and box
   *  rails left out; 0 = those merged ones (within the detail's radius). A frame: a walk of the 64 m cells within
   *  trackFar when the camera has moved 4 m (a few hundred pieces of track at most), one instanced draw a model in
   *  range (eight at most); nothing allocated */
  track: number;
  /** the railways' ballast (docs/research/train): [the most steps the view goes down through the stones, at any slope of the bank; by how many
   *  metres that depth has faded out; loose stones lying on it within so many metres]. 8 steps and up the stones shade each other too. With steps
   *  the bank also runs out on its own slope to the ground, its foot ragged (Rust, no more triangles). Loose stones: about 15,000 triangles a 9.6 m piece (760 stones)
   *  of track in range, a draw a kind of line, set down in the vertex shader. [0, 0, 0]: as it was. Its cost: docs/worklog/train-session.md */
  ballast: [steps: number, far: number, stones: number];
  /** the Pesa Link's levels (src/rail/pesa.ts, wasm/accra-train; 30 Dec 2026, in place of the two car models of 30 Oct): each one's end (m): with its underside and bolts, as built,
   *  plain, a shell. Drawn in all: `trains`. Two trains in the city; each at most 10 draws and 150,000 triangles at the first level. Costs: docs/worklog/train-session.md */
  trainLevels: [closest: number, near: number, mid: number, far: number];
  /** the driver's desk in its cabs: whole within this many metres, plain to the next, and how sharp its screens' picture is (1: whole). [0, 0, 0]: none, and it cannot be driven from the seat */
  trainDesk: [whole: number, plain: number, sharp: number];
  /** its saloon: the whole shell this near (m), its seats' three levels, and their pictures whole (1) or at half (0). A first 0: none, behind dark glass */
  trainSaloon: [shell: number, near: number, mid: number, far: number, full: number];
  /** what stands beside the railway (src/rail/side.ts: signals, barriers, boards, buffer stops, platforms): whole within so many metres, plain to the next. [0, 0]: none.
   *  A draw a kind and level in range, sorted in Rust when the eye has moved a metre */
  railSide: [near: number, far: number];
  /** the railway's stations (src/rail/stations.ts) to this many metres; the rest of what is seen of one goes with the preset (STATION there). 0: none, nothing fetched.
   *  At its hall and platform at 1920 x 1080: Low 0.9 ms, Medium 1.9, High 0.3 to 1.0, Ultra 1.6 to 2.2 (30 Dec 2026, M3 Pro) */
  station: number;
  /** the hero's house by the sea (src/home/house.ts): the building whole to so many metres, its rooms' insides, its furniture, its furniture at the full model, and its plain form of
   *  200 triangles as far as the last. Three draws and a picture of its light (0.8 M texels); its furniture a draw a kind, only near or inside. Last: the longer side of the picture in the one mirror he stands before, drawn only then (0: a plain room in it). Its floors, doors and walls are the same on every preset */
  heroHouse: [whole: number, rooms: number, things: number, near: number, far: number, mirror: number];
  /** How full the stations are of passengers, against the hour's own busyness (0: nobody, the clerks neither). They are places given to the street's people (`people`), which draw nothing themselves:
   *  measured full (30 Dec 2026, the hall, 15:30) 0.0 ms on Low, 0.1 on Medium, 1.1 on High, 2.5 on Ultra, whose people carry the more triangles */
  stationPeople: number;
  /** The trains' passengers at most (wasm/accra-sim board.rs): in through the gates, aboard, sat, off again; those on the platform and those in the two trains nearest together. 0: nobody boards, and the
   *  platform's people only stand. They take the place of those `stationPeople` stood there. In the simulation's worker 0.02 ms a step; drawn as
   *  everybody is: at Afienya's platform with a train in, off -> on, Low 2.86 -> 2.94 ms, Medium 3.60 -> 3.71, High nothing measured, Ultra 15.1 -> 15.6 (at 36 and 48 it was +0.34 and +1.3; 30 Dec 2026, M3 Pro, 1920 x 1080) */
  passengers: number;
  /** the detailed track (sleepers with their clips, pads, keys, fishplates and bolts) within this distance (m) */
  trackNear: number;
  /** simple sleepers (boxes) and rails within this distance (m) */
  trackMid: number;
  /** the rails alone within this distance (m); beyond, the ballast */
  trackFar: number;
  /** the level crossings (src/rail/crossings.ts; docs/research/railways README D5): 1 = where a road on the ground
   *  crosses a railway, a table across it in the street detail's mesh (the panel at the rails' heads with its grooves
   *  and check rails, timber, paving, tar or earth by the site, a ramp up from each side; the rails' heads drawn in it
   *  where the track is not modelled), and the street's wheels and feet lifted onto it in the simulation; 0 = the road
   *  flat and the track stopping at it, as before. The same on every preset: cars and the game's collision ride it (90
   *  crossings, a few hundred triangles each in its chunk's detail, no draw of its own; rail/crossings.json, 34 kB, read
   *  by the road and the simulation workers) */
  railCrossings: number;
  /** the railway's flagmen (src/rail/flagmen.ts; docs/research/railways README D5, 02-level-crossings.md 3): at each
   *  open level crossing a flagman, an Adam person made by its spawn kit (src/human/spawn.ts HumanKit.spawn) in the
   *  Ghana Railway uniform, who stands at the roadside and steps into the road with a red flag 45 to 60 s before a
   *  train and back once it has gone. The most made at once (the nearest crossings within flagmanRange), each with its
   *  own workers (its body's and its clothes'); 0 none, and nothing of Adam loaded.
   *  0 on every preset until Adam's spawn can make a person in flight (measured 12 Dec 2026, M3 Pro, High, 60 Hz:
   *  each flagman made froze one frame 0.45 to 0.83 s (in one profile 327 ms the leather shoes' 4096 px PNG and his
   *  maps uploaded on his first draw, 145 ms the first use of his 13 programs, made again for each man: three lets them
   *  go with him) and
   *  took 0.45 s more of the page over three frames (Adam's base layer and skin print, hair placement, shoes
   *  stood); a level change frames up to 124 ms; 45.6 MB downloaded when the first crossing comes in range (16.4 MB
   *  of it the shoes); close up +1.5 ms a frame on High (L1, 39 draws, 0.31 M triangles: the shoes 70 k of them)).
   *  ?qset=flagmen:1 to see him. The numbers and what Adam needs: docs/worklog/railways-session.md */
  flagmen: number;
  /** a flagman is made within this distance of the camera (m) and let go past a quarter more */
  flagmanRange: number;
  /** the finest of Adam's six levels a flagman is drawn at (src/human/ladder.ts; the preset's humanLadder caps
   *  the rest): 1 the close level (cards, skinned clothes, posed each frame), 2 the near level (posed 30 times a second).
   *  Never 0 in the game: L0's live cloth costs 25 to 47 ms p99 a frame (Quality.humanLadder) */
  flagmanFinest: number;
  /** Adam's workers a kind (src/human/pool.ts: the body's bake and poses, the clothes' fit, the hair's grow and
   *  placing; a crowd's people share them, each a slot): more make people faster, each costs its memory whether it
   *  holds anyone or not. 0: each person its own three workers (the editor's way). Measured 13 Dec 2026 at 60 people
   *  (tools/human/scale/probe.mjs, M3 Pro): see docs/worklog/adam-scale-session.md */
  humanPool: number;
  /** Adam's rig workers (src/human/rigPool.ts, rigWorker.ts; 14 Dec 2026, Kobina: the main thread for WebGL only): the
   *  people's rigs (the clips' blend, the feet's IK, the look, the face's mix, the head's map, the street palette's
   *  layout; wasm/accra-rig) stepped in this many workers, not on the page, the same answers to the bit a frame later.
   *  The page writes each person's calls as numbers into memory shared with the workers and reads its answers back:
   *  no message, no object, no wasm call a person. 0: the rigs on the page as before (also wherever the page cannot share
   *  memory with its workers, not cross-origin isolated). Each worker is one more thread, asleep between frames, and its
   *  own copy of the clips' frames (1.9 MB) and the kernel. Proved 14 Dec 2026 (every number of every answer the same
   *  as the page's, 19 and 60 people moving). Measured on High (M3 Pro, street_bench A B B A from the measuring queue):
   *  the people's update on the main thread 0.57 -> 0.32 ms a frame at 19 people, 1.38 -> 0.91 ms at 60; the frame the
   *  same within its noise; one worker 0.3 to 0.5 ms busy a frame for 9 to 17 steps. 1 on every preset (Low, Medium
   *  and Ultra not measured; one worker has room for several times High's 60): see docs/worklog/adam-scale-session.md */
  humanRigPool: number;
  /** drains drawn in the editor (src/render/lines.ts, src/gen/drains.ts: open U and V drains, storm drains, covered
   *  drains, and drawn roads' side drains) are drawn within this distance of the camera (m, less from high up); 0 none.
   *  Built by the generation workers by 500 m chunk, only where world.json has drains: a chunk with drains is one draw of
   *  their surfaces (14 to 30 vertices a section, a section every 8 m, every 2 m where the ground bends) and one of
   *  their openings, which cut the terrain through the stencil as the city's open drains do (no colour, a few
   *  triangles). One program; its shader does the concrete's stains and joints, the stones, the water and its rubbish:
   *  noise, no texture. Measured: docs/worklog/editor-session.md (16 Oct 2026, drains and hedges) */
  drains: number;
  /** the storm drains drawn in the editor (the Odaw from Achimota to Circle, laid by pipeline stormdrains.py) are
   *  drawn this far (m, at least `drains`): a chunk that holds one is built and shown out to here, its other drains with
   *  it (src/render/lines.ts). Beyond, the ground's concrete class over the drain stands in. The Odaw crosses some 16
   *  chunks: two draws a chunk (its surfaces and its opening), about 1,200 triangles a chunk. Measured (30 Oct 2026,
   *  docs/worklog/odaw-overhead-session.md): High, from the Achimota Overhead 84 m up, 10 chunks against 5 at `drains`'
   *  range, +4,500 triangles, frame time within noise; Low +2 draws, no measurable time. 0: as `drains` */
  stormDrains: number;
  /** the storm drains' water drawn as the fountain project's rivers (src/data/drainRivers.ts; with fountains only):
   *  milky brown, flowing, with its trash afloat (as much as each drain's litter says, x riverTrash), out to
   *  `stormDrains`; the drains' own water (their shader's: src/render/lines.ts) is left out of them then. 1 on, 0 the
   *  drains keep their own. Drawn in the scene's own pass with nothing seen through it (no frame copy, no screen
   *  mirror: its sides mirrored by a ray met across the drain), not blended (the GPU skips the drain's floor under it).
   *  Cost, High, 2240x1400 on an M3 Pro (16 Nov 2026, docs/worklog/waterfx-session.md), its own share on one load
   *  (water, trash and steps hidden in turns), 60 frames a second: on the bank 0.61 ms, over the middle 1.01 (0.68 at
   *  120), 60 m up 0.39, 300 m up under 0.35 (noise), 1.2 km off none; +47 to +59 draws and +0.55 to +0.91 M triangles
   *  near (the trash: a draw a kind a reach). Of it, near: the water 0.08 to 0.14, the trash's steps 0.12 to 0.38 (at 30
   *  a second: stormTrashHz), its draws 0.15 to 0.46 (vertex work: every piece of a reach in view runs its shape's
   *  vertices, drawn or not) */
  stormRiver: number;
  /** how far from the camera a storm drain's trash is made and drawn (m; with stormRiver): a reach of about 200 m at a
   *  time, made in the rivers' worker (about 5 ms) as the camera comes within this, let go past 1.25x + 50 m. Its
   *  pieces are a pixel or two across at 600 m (a 30 cm bottle at 1080p). A reach: about 2,000 pieces, 1 MB. 0 none */
  stormTrash: number;
  /** how many of the storm drains' reaches of trash may take a step of their drift in one frame (with stormRiver), the
   *  nearest due first: a step is a few small passes (about 0.1 ms on High). The others wait their turn and step the
   *  further when they do (up to 1/15 s). Each reach steps by its own speed: every frame near, at least 15 a second */
  stormTrashSteps: number;
  /** how many steps a second a storm drain's reach of trash takes at most, however near (with stormRiver): drawn every
   *  frame all the same, each piece moved on by its own speed and turn between steps (the drawing's, a few
   *  instructions a vertex). Near the drain, 30: 1.5 to 1.75 steps a frame at 60 frames a second (2, stormTrashSteps'
   *  cap, before) and 0.75 to 0.88 at 120; the steps 0.12 to 0.38 ms a frame at 60 (16 Nov 2026). 0 as often as its
   *  speed asks (every frame near) */
  stormTrashHz: number;
  /** hedges drawn in the editor (src/render/lines.ts, src/gen/hedges.ts) are drawn within this distance of the camera
   *  (m); 0 none. A chunk with hedges: one draw (20 to 36 triangles a metre of hedge), casting shadow in the nearest two
   *  cascades. Its leaves, their relief and flowers are the shader's (noise, no texture) */
  hedges: number;
  /** the hedges' leaf cards (src/gen/hedges.ts, src/render/lines.ts; 16 Oct 2026, Kobina: "fake leaves like the trees
   *  do"): within this distance of the camera (m) a hedge is the trees' leaf cards over its core, as their canopies are,
   *  with the same atlas (no texture of its own: the trees' must be loaded, which needs `vegCardPx`), fewer and larger
   *  with distance and none on its far side, shrinking away towards this distance where the core (the atlas on a solid
   *  mass) carries the look. About 85 cards a metre of a 1.2 x 0.8 m hedge, 24 bytes each; one instanced draw a chunk;
   *  no shadow of their own (the core casts). 0: none, the core alone */
  hedgeCards: number;
  /** tunnels placed in the editor (src/render/tunnels.ts: Clay's Tunnel): drawn or not. All of them are one mesh (one
   *  draw, culled by the frustum, a few thousand triangles a tunnel), built only when world.json has tunnels */
  tunnels: boolean;
  /** median islands (road audit, 14 Oct 2026): the ground between the two carriageways of a dual carriageway is an
   *  island, paved where it is narrow and planted where it is wide, cut through where pedestrians cross. It is the
   *  shape of the road, so every preset has it; the field is there to measure it and to fall back. The islands are
   *  flat polygons in the road meshes (no draw, texture or pass of their own; their triangles and bytes are in
   *  docs/worklog/graphics-session.md), and a planted one costs a pixel what any road layer does. Off: the workers
   *  leave them out (the kerbs either side stay, with the terrain between them) */
  medians: boolean;
  /** the sea: 0 the flat M0 plane; 1 a GLSL ocean after gpuocean's wave model (src/render/water), only ever by
   *  request (`?qset=ocean:1`); 2 gpuocean itself, on WebGPU next to the game and composited into the post chain
   *  (src/render/gpuocean). Where 2 cannot run (no WebGPU in the browser, `light` off) the plane stays and the HUD
   *  says why: it never falls back to 1. With 2 the inland water (lagoons, the reservoir, rivers) is gpuocean's too;
   *  otherwise the terrain paints it */
  ocean: number;
  /** gpuocean's frame size relative to the drawing buffer (it is laid over the scene with a linear filter) */
  oceanScale: number;
  /** the sea's new look (docs/research/sea-shore, step 2 of the sea session, 23 Dec 2026): 0 the sea as it was. 1: the
   *  game's own ground, rocks and what stands in the water show through its shallows (src/render/gpuocean/composite.ts:
   *  the scene's own colour behind each pixel, dimmed by the water it lies under, three fetches; gpuocean's floor pass and
   *  its two taps are no longer drawn), the beach's sand runs on under the water (terrain.ts), the weather and the city's
   *  shadows reach the water, ripples of three sizes in calm and ruffled patches (five fetches for six), foam with a body.
   *  2: the foam's relief and bubbles close up, and the real sky, clouds and all, mirrored where it is on screen. 3: the
   *  bed shows deeper. On Low and Medium the sea is the plain sheet: only its weather and its depth's tint. Chosen when
   *  the page loads (the shaders are made for it); 0 leaves all of it out of them. On since 25 Dec 2026 (Kobina: "turn the new sea on as default for the game").
   *  Slower than the sea as it was: beside it on High 9.8 ms a picture against 6.8, from 30 m up 12.8 against 8.0 (24 Dec 2026, the shore's test page,
   *  1920 x 1080, before seaPlain; docs/worklog/sea-session.md) */
  surf: number;
  /** with `surf`, on High and Ultra: how many pixels of its own frame a cell of the sea's meshes is to be wide (Kobina, 24 Dec 2026: "make this even
   *  faster ... LODs"). Its grid, its breakers and its wash are in pieces, and each frame Rust (wasm/accra-sea lod.rs) takes for every piece in view the
   *  one of its levels whose cells come out that wide, by how far off and how high over it the eye is. The more pixels the fewer triangles: it was
   *  690,000 of them, each a pixel or less. 0: every cell is drawn. It can be changed while the sea is drawn (GpuOcean.lod) */
  seaLod: number;
  /** with `surf`, on High and Ultra: how plainly the wash on the sand and the water far off are drawn, 0 (as richly as near by) to 1 (Kobina, 24 Dec 2026:
   *  "do the simpler wash and far water"). Its triangles may grow by this share of a third looked along the water and of twice their size looked
   *  down on, over seaLod (it can be changed while the sea is drawn: GpuOcean.plain). Over 0 the shader leaves out what a pixel is too wide to
   *  show (the foam's picture, the wind's shortest waves, both faded).
   *  It saves on High 1.1 ms of 13.1 from 30 m, 1.0 of 11.5 from 60 m, 0.3 of 5.2 from 600 m, 0.5 of 10.0 seen from the beach, nothing at the water's edge
   *  or out at sea; on Ultra 1.5 of 19.5 from 30 m, 0.4 of 7.3 from 600 m */
  seaPlain: number;
  /** with `surf`, on High and Ultra: 1 has the wash on the beach (its water, its foam, the waves at its foot) worked out in a worker, the same
   *  to the bit and one frame later (src/render/gpuocean/washLink.ts; Kobina, 24 Dec 2026: "Move it"): some 0.2 ms a frame off the page's thread. 0: on the page */
  seaWorker: number;
  /** with `surf`, on High and Ultra: 1 leaves the sea out while nothing of it can be seen past the city (src/render/gpuocean/seaSeen.ts; 24 Dec 2026).
   *  The card is asked with an occlusion query, some 13,000 boxes and no colour, and never waited for; until then the whole sea was drawn behind the
   *  houses of every street that looks towards the coast (0.6 to 0.7 ms on High). 0: drawn whenever it is in the view */
  seaHide: number;
  /** the most boats near the camera (within 260 m) whose inside the sea is not drawn in (Kobina, 22 Dec 2026: the sea stood in
   *  the canoes; docs/research/sea-shore/05, 4.3): each a volume of sixteen stations, asked in the water's own pixels after
   *  a circle a boat; no boat near, one comparison a pixel. The block of them is made in Rust each frame (wasm/accra-sea
   *  hull.rs), 2 kB to the GPU. 0: the sea stands in them, and none of it is in the shaders. On since 25 Dec 2026 */
  hulls: number;
  /** boats under way (world.json `boatRuns`, drawn in the editor: big canoes with outboards, jet skis; src/render/water/boatRuns.ts), and
   *  of how many of them, the nearest of those in the picture within 900 m, the wake is drawn (Kobina, 23 Dec 2026). Where they are, how they lean and the way
   *  they came by is Rust's, one call a frame for all of them (wasm/accra-sea run.rs, at most 48); a painting is a draw a level of detail
   *  that has any in it. On High and Ultra a wake is one tile of 768 texels in a picture of heights, slopes, foam and stirred water that
   *  the sea reads (gpuocean/wake.wgsl: 15,000 triangles a wake, 30 MB for all four of them, up to four fetches a pixel of the water it lies
   *  on); on Low and Medium a ribbon of foam and lit slopes on the plain sheet (wakeRibbon.ts). None near: no pass and no fetch. 0:
   *  no boat goes, and none of it is made or in the shaders. On since 25 Dec 2026; there are none until a run is drawn */
  wakes: number;
  /** the water those boats throw up (Kobina, 23 Dec 2026: "use them to test the wake and splash"): how many drops of it may be in the air
   *  at once, in one instanced draw of its own by the shore's own splashes (src/render/water/boatSpray.ts, src/render/shore/splash.ts);
   *  fewer of them, thrown less often on the lower presets, and on Low the white of it alone. What is thrown is Rust's (wasm/accra-sea spray.rs), told some sixteen times a
   *  second, only for boats within 300 m. No boat near: no pass and no draw. 0: none, and no code. On since 25 Dec 2026 */
  wakeSpray: number;
  /** the surroundings (the city, the land, boats) reflected in the sea (the editor's Reflections > Surroundings;
   *  src/render/gpuocean/composite.ts envSea): the most steps of the reflected ray's march across the scene's depth,
   *  in the sea's composite pass, for its water pixels only where the water reflects more than 3% (seen at a slant);
   *  0 leaves it out of the shader. Needs gpuocean (`ocean` 2). Its cost: docs/worklog/water-session.md (17 Oct 2026) */
  waterEnv: number;
  /** whether the surroundings are reflected from the start (the editor's switch then decides): Ultra yes, High no
   *  (it costs High 0.4 to 0.5 ms at the sea, where High is at its gate) */
  waterEnvOn: boolean;
  /** god rays under the water (src/render/gpuocean/composite.ts godRays; 20 Oct 2026): shafts of sunlight from the
   *  moving surface (gpuocean's own caustic web, refracted sun), marched along the view ray at half the drawing
   *  buffer's size, only with the camera under the sea or an inland body, by day, above 40 m. The steps of that march
   *  (spent in the nearest 24 m; the glow beyond in closed form); 0 leaves it out of the shader (no field, no target,
   *  nothing a frame). Strength per water body: its Water settings > Seen from under > God rays (0 none). Needs gpuocean
   *  (`ocean` 2). Cost at 1080p under water: High (8) +0.2 to +0.4 ms a frame, Ultra (12) +0.3 to +0.5; the two passes
   *  alone 0.24 ms (High); 4.4 MB; two programs made at load; above the water and in the air nothing is drawn.
   *  docs/worklog/water-session.md (20 Oct 2026) */
  godRays: number;
  /** vegetation (M8, 12 Oct 2026; src/render/vegetation.ts): trees and shrubs, about 2 million city-wide, in packs of
   *  6 bytes a plant fetched by chunk after the city is flyable (8.3 MB for all of Accra, 50 to 250 kB a 2 km pack).
   *  On on every preset since 12 Oct 2026 (Kobina), with the preset's `veg*` values below; `?veg=0|1` overrides, and
   *  so does the Trees button. Off: no index, no code, no models, no textures, no layer, no draw. Its cost:
   *  docs/worklog/vegetation-session.md */
  veg: boolean;
  /** vegetation streams within this radius of the camera (m, horizontal). Each plant is drawn by its height on screen
   *  in pixels, on a ladder of four rungs (the next fields), and cross-fades between them */
  vegRadius: number;
  /** leaf-card canopies and trunk meshes (480 to 1,400 triangles a tree, alpha-tested) while a plant stands taller than
   *  this many pixels; 0 = never. They need the leaf atlas and bark arrays (11 MB on the GPU, 20 with their normals) */
  vegCardPx: number;
  /** solid crowns while taller than this many pixels: one of 240 to 400 triangles above 2.6 times this, one of 60 to
   *  100 below; under it a plant is a 2-triangle impostor from its chunk's static buffer. 0 = impostors only, with a
   *  trunk strip (4 triangles a tree): then no models, no textures and no selector are loaded at all */
  vegCrownPx: number;
  /** nothing is drawn of a plant under this many pixels tall */
  vegMinPx: number;
  /** caps: plants drawn as leaf cards, and as solid crowns (a third of it for the larger crown), at once. When more
   *  qualify, the rung's pixel threshold rises until they fit: the nearest keep the rung, the rest step down. This,
   *  not the forest, sets the triangle count */
  vegCardMax: number;
  vegCrownMax: number;
  /** share of the plants kept (the large ones always stay), thinned in the worker */
  vegDensity: number;
  /** trees within this distance (m) cast sun shadows, as their far crown, in the nearest two cascades; 0 = none.
   *  Needs `light`. At most `vegShadowMax` of them: where more stand within the distance, it shrinks to the nearest */
  vegShadowR: number;
  vegShadowMax: number;
  /** wind: crowns sway and outer leaves flutter in the vertex shader (no cost on the CPU) */
  vegWind: boolean;
  /** the grass shader (12 Oct 2026; src/render/terrain.ts): where the ground classes say grass, the terrain's colour goes
   *  from the dry-season photograph's straw to grass (more in the rains: `?season=wet|dry`). 0 off (no shader code),
   *  1 the colour (two noise lookups a grass pixel), 2 also blades within 75 m and gusts crossing it (five more).
   *  It rides in the terrain's own pass: no draw, no texture, no memory */
  grass: number;
  /** the grass lit as a layer of blades, not a surface (9 Nov 2026; src/render/grassGlsl.ts GRASS_CANOPY_GLSL; Kobina:
   *  "it only looks like grass when looking at it directly from above, in other views it shows a glossy surface"), on
   *  the terrain's grass, the hand-built sites' lawns, the roads' grass and the blades. 0 as before (no shader code);
   *  1 its mirror-like reflection cut to a sixth, the sun's light on it by the direction it is seen from (brighter with
   *  the sun behind, a hot spot round the eye's shadow, darker towards the sun), and seen from low down more of it
   *  grass; 2 also tufts and hollows (about 1 and 3 m across, faded out by a pixel's size). Arithmetic on grass pixels
   *  only: no texture, draw, pass or memory. Needs `grass`. Measured 9 Nov (High, 1080p, standing in Kotoka's grass
   *  facing the sun, grass on ~60% of the screen; the terrain drawn 17 times a frame, the difference over 17, median of
   *  five runs): 1 +0.05 ms, 2 +0.23 ms; Low (1920x1080 drawn) 1 +0.035 ms (docs/worklog/grass-session.md) */
  grassCanopy: number;
  /** grass blades (14 Oct 2026; src/render/grass.ts; their density, reach, varieties, new growth and the rest are the
   *  editor's Grass settings, src/grass/settings.ts, 9 Nov 2026): the most blades a square metre (0 = none: no field, no
   *  mesh, no program), `grassBladeR` the furthest they reach (m), beyond which the grass shader carries on, and
   *  `grassCover` the most layers of blades that may cover the ground from the camera (where the density would pile on
   *  more, far off or seen low, there are this many: the cost follows the pixels the grass covers, not its area). They stand where the
   *  grass shader is green and as densely as it is green, on the hand-built sites' lawns, on the roads' grass
   *  (`roadGrass` 2), never through roads, paving, kerbs or floors. Placed on the GPU in rings of tiles doubling in
   *  distance; the tiles drawn a frame are those in view, within reach and over grass, listed by the grass worker
   *  (wasm/accra-grass) from the camera a frame before; a ring thins by drawing the first part of its tiles' blades
   *  (sorted by the share they stand at). Only within the reach of the ground (none from higher). What is ground and
   *  what is not comes from a field round the camera, drawn again on the GPU when the camera has moved about 20 m or the
   *  city under it has changed */
  grassBlades: number;
  grassBladeR: number;
  grassCover: number;
  /** the plants and flowers that grow in the grass (9 Nov 2026; src/render/grassPlants.ts, the kinds and their mix the
   *  editor's Grass settings): how far they reach (m; 0 = none: no mesh, no program). Placed on the GPU from the
   *  blades' field, so only where there are blades; each kind two draws (near and far models) */
  grassPlants: number;
  /** Mission grass's heads as real models (21 Dec 2026; wasm/accra-grass plants.rs kind 7, drawn with the plants out to
   *  their reach, the near model to 10 m): tufts of seed stalks a m² where the blades' Mission grass grows (0 = none: the
   *  blades' own flat spindle heads everywhere). Needs grassPlants */
  grassPlumes: number;
  /** vehicles press the grass (9 Nov 2026; src/render/grassPress.ts; Kobina: "when a car passes or is parked over
   *  grass, tall grass is shows up in the car's cabin and on top of it, even on the sides"): a map of how much each spot
   *  is pressed by a street or game vehicle, this many metres round the camera (half its side; 0 none: no target, no
   *  draw, no shader code), drawn each frame while the blades are. No blade stands under a vehicle, those beside it lean
   *  away, lower; no plant within its margin. Needs `grassBlades`. A quarter-metre texel: 256 kB at 64 m, 1 MB at 128;
   *  a clear and a box a vehicle a frame, a blade one fetch within the map (three beside a vehicle). Measured 9 Nov in
   *  docs/worklog/grass-session.md */
  grassPress: number;
  /** what stands on the ground holds the grass out of its footprint (9 Nov 2026; src/render/grass.ts STAND, BUILD;
   *  Kobina: "it's similar with other objects too"): 0 only what lies on the ground (roads, kerbs, drains, the sites'
   *  floors), 1 also the street furniture, walls and their gates, shop gates, hedges, bus shelters and placed assets, 2
   *  also the buildings. Drawn into the grass's field when it is drawn again (every 20 m or so the camera goes, or the
   *  city under it changed), nothing a frame; the far field holds out only the buildings. Needs `grassBlades` */
  grassStand: number;
  /** the grass patches' edges, withering and mowing on the ground and the blades (20 Dec 2026; src/render/turfMap.ts;
   *  Kobina: "an option for sharp edges"): texels a side of each of the turf map's three levels (a quarter of a metre,
   *  1.5 m and 10 m a texel round the camera); 0 none (a patch's ground is its class cells alone, natural edges). Drawn
   *  in the grass worker when the camera has gone an eighth of a level, or a patch changed. Not in the
   *  shaders of a world with no sharp, mown or withered patch; with some, one to nine fetches a grass pixel (0.04 to 0.2 ms
   *  a frame), 6 MB (512) in the ground classes' texture and 3 MB for the blades */
  grassTurf: number;
  /** mown grass (a patch's Mown setting; 20 Dec 2026, Kobina: "viewing mowed grass at close up shows ... barely any
   *  blades"): its blades a square metre at 30 mm, near the eye (0: none, the ground's grass shader alone). Short and
   *  narrow, all cut at one height, they need some twenty times the wild grass's; so rings of their own, listed over mown
   *  patches only, thinner with distance as a pixel allows (src/render/grass.ts mownDensity) and gone where a blade is under
   *  three to six pixels tall (from 5 to 9 m at 30 mm), the ground carrying on. No ring, draw or program in a world with no mown patch. Needs `grassBlades`.
   *  Cost standing on a pitch (M3 Pro, 1080p, 1.2 M triangles on High, 1.6 M on Ultra): High +1.3 to +2.4 ms by day, +2.4
   *  to +4.5 at night; Ultra +6 to +13, 2.6 to 3.1 of it the blades and the rest its full-size ambient occlusion (`ao` 2)
   *  over them; a pitch across the road +0.8 and +1 */
  grassMown: number;
  /** the roads' grass (planted medians, the drawn roads' verges, medians and islands: road layer 11) as the terrain's
   *  (Kobina, 22 Oct 2026: "the medians ... don't use the grass texture ... and also has a grass shader. as a result it
   *  looks flat"; src/render/roadMaterial.ts GRASS_MAIN): 0 the laterite scan tinted green (the old look); 1 the
   *  terrain's grass scan and the grass shader's colour; 2 also its grain and gusts, and the blades (where
   *  `grassBlades` is on) grow on it as wild grass (src/render/grass.ts). Capped by `grass`. Per road-grass pixel the
   *  four fetches of the scan it replaces and the grass noise; no draw, pass or memory of its own (the ground textures
   *  are the terrain's). Measured 22 Oct (High, the machine loaded): nothing with a median filling the view; perhaps
   *  +0.2 to +0.6 ms at eye level beside one, from its blades (1 keeps the look without them;
   *  docs/worklog/painted-roads-session.md) */
  roadGrass: number;
  /** continuous level of detail inside a canopy: it shows the share of its leaf cards its size on screen calls for,
   *  the rest shrunk away in the vertex shader. Off: every card at any size (the field is there to measure it) */
  vegClod: boolean;
  /** draw only the side of a canopy that faces the camera: cards deep on the far side are shrunk away (not close up).
   *  Off: both sides (to measure it) */
  vegSides: boolean;
  /** Eden Tree's canopy tops (11 Dec 2026, Kobina: "fuller branch cover when looking from above ... and still maintain
   *  ground level naturalistic look"): cards of the crown's clump leaves lying over each crown's top, baked with the
   *  crowns (wasm/accra-trees mesh.rs canopy_cards: 17 to 29 a near crown, 9 to 14 a middle one, 5 to 7 a far one), so
   *  a crown reads as canopy from above while the street, which sees them edge on, keeps seeing its limbs. 0: they
   *  shrink to nothing in the vertex shader (their few vertices still run). Low draws no crowns of cards. Cost in
   *  docs/worklog/trees-session.md */
  vegCanopy: number;
  /** the crowns' own shade where a tree casts no shadow on itself (11 Dec 2026): past the trees' shadow reach
   *  (`vegShadowR`, as the worker has it in force), on the presets without tree shadows, and on the small trees that
   *  cast none, each leaf card's sun is dimmed by how much of its crown lies between it and the sun (a ray through the
   *  crown's ellipsoid, in the leaf vertex shader). Without it those trees are in full sun on every leaf and read
   *  pale and flat, a line across the woods from the air where the reach ends. false: the code is left out of the leaf
   *  shaders. A few sums a card corner; cost in docs/worklog/trees-session.md */
  vegSelfShade: boolean;
  /** the leaf cards in two passes (11 Dec 2026, Kobina: "what techniques can we employ to reduce the timings"): first
   *  their depth alone (the leaf's cut-out and the rung's fade, no lighting), then the full leaf shader with the depth
   *  test at equal and no cut-out, so each pixel of a crown is shaded once, for its front leaf, instead of once for
   *  every leaf over it (a shader that can discard stops Apple's GPUs from skipping hidden pixels). Costs the cards'
   *  vertices a second time and one more draw a model in view; their pixels are where the trees' time went
   *  (docs/worklog/trees-session.md). Only where there are leaf cards (High, Ultra). 0: one pass, as before.
   *  2: the shrubs' near models too (30 Dec 2026): by a station's beds 0.5 ms less of 9.6 on High, 0.8 of 15.3 on Ultra,
   *  nothing where few are near; 6 to 15 draws and their triangles a second time (docs/worklog/train-session.md) */
  vegPrepass: number;
  /** what stands in for a tree below its far crown (11 Dec 2026, Kobina: "add the imposters and billboards"): 0 the
   *  ellipsoid (two triangles shaded as the crown's ellipsoid, coloured by its tone); 1 the billboard, 2 the impostor:
   *  the same two triangles painted from pictures of the tree itself, as close to it as its own leaf cards (12 Dec 2026,
   *  Kobina: "the impostors should look like LOD 0"). tools/veg/impbake.mjs draws each Eden model (115 layers,
   *  src/veg/treeimp.gen.ts) with the playground's own materials from 8 x 8 directions, 64 px a picture: colour, normal
   *  and what it is, depth, and how far the sun reaches each point through the rest of the crown (public/veg/timp_col,
   *  timp_nrm at half size, timp_vis at a quarter: KTX2, 30.3 MB to download, about 50 MB on the GPU with mips). The
   *  cover is kept as it is in every mip and cut against a noise fixed to the tree, so a far tree keeps its leaves at
   *  every distance; it is lit as its leaf cards are (sun on the pictures' normals, the sun's reach, the light through
   *  the leaves, the highlight). The billboard reads only the ring of pictures round the horizon and stays upright; the
   *  impostor turns to every way it is seen from, the sky's too. The far block's material takes it (no draw, pass or
   *  program more), chosen by the preset. Its records: 20 bytes a far tree in the blocks' textures (12 Dec 2026; 80 to
   *  160 until then). Low (1 Jan 2027: balls until then) has no crowns, so these are its trees at every distance, from the lean
   *  set the Plants pack carries (public/veg/own: 17 kinds, 4 MB to fetch, 8 on the card), three reads a pixel. Cost: vegImpostorPx */
  vegImpostor: number;
  /** a tree shorter on screen than this (px; the line moved about by each tree's seed) reads its picture with no depth:
   *  three texture reads; taller ones carry the point to the tree's surface by the picture's depth first: four. (Each
   *  pixel reads one of the three nearest pictures, picked by a noise fixed to the tree; until late on 12 Dec 2026 the
   *  taller ones blended all three in every pixel, ten reads, and a crown seen large was a smear.) (Until 12 Dec 2026 the ellipsoid
   *  stood under it, the "candy balls" from the air.) Measured 12 Dec (High, 1920 x 1080, M3 Pro, the trees' whole cost,
   *  4 x 240 frames): from 150 m +1.69 to +2.06 ms with 22, +2.13 to +2.77 with 0 (three pictures everywhere), +0.93 to
   *  +1.29 with the ellipsoid under 22; at eye level within 0.2 ms of the ellipsoid */
  vegImpostorPx: number;
  /** the hiding of plants behind what stands in front of them (12 Dec 2026, Kobina: "Inside dense stands, skip trees that
   *  the rows in front hide"): rows of the small view of depths the vegetation's worker tests each plant against
   *  (wasm/accra-veg `hide`); a plant every cell of whose outline is hidden is on no list, and the impostors look up the
   *  same view in their vertex shader (one texture read a plant). Every outline is grown by as far as the camera may
   *  move before the next pass, so nothing that can be seen is left out. 0 = off (no pass, no texture, no shader branch).
   *  Nothing fills the view yet, so it is 0 everywhere: the crowns' own dense cores filled it at first, and measured on
   *  12 Dec (High, 96 rows, 1920 x 1080, M3 Pro) they hid nothing at ten poses, at eye level and 16 to 35 m up, the
   *  crowns standing on open trunks; frame within the noise, the worker's pass 0.26 -> 1.72 ms at Achimota. Taken out
   *  at Kobina's word (saved on the branch trees-stand-hiding); buildings and hills are to fill it (his item 1).
   *  docs/worklog/trees-session.md, 12 Dec */
  vegHide: number;
  /** the shrubs (28 Oct 2026, Kobina: "let's completely remake the shrubs"; remade as thirty kinds on 4 Nov 2026: "high
   *  quality and beautiful"; tools/veg/shrubs.mjs, tools/veg/shrubtex.ts, src/render/shrubs.ts): every leaf, spray, frond
   *  and flower textured from a painted atlas (public/veg/shrub_col.webp / shrub_nrm.webp, 46 layers, 20 MB on the GPU
   *  with mips, loaded only where `shrubFarPx` > 0), on a ladder of their own beside the trees'. The near model (300 to
   *  4,600 triangles; the share of its pieces its height on screen calls for, the rest shrunk away in the vertex shader)
   *  above `shrubPx` px, at most `shrubMax` at once; the far model (4 to 250 triangles) above `shrubFarPx`, at most
   *  `shrubFarMax`; under that the impostor, coloured by kind. One instanced draw per kind in view on each rung (60 at
   *  most). `shrubFarPx` 0 = impostors only (no models, no program, no atlas, no download of shrubs.bin, 834 kB);
   *  `shrubPx` 0 = no near models. Measured 4 Nov (High, models on against impostors only, one page): +0.23 to +0.50 ms
   *  at eye level in the densest scrub (the sixteen before: +0.32 to +0.39), +0.24 from 12 m, +0.08 from the air with
   *  +49 draws (every kind's far list in view), nothing on the street (docs/worklog/shrubs-session.md) */
  shrubPx: number;
  shrubMax: number;
  shrubFarPx: number;
  shrubFarMax: number;
  /** the shrubs' atlas layers' size on this preset (px; the painted ones are 256, the relief 128): Medium takes them
   *  halved in the vegetation's worker, 4 MB on the GPU instead of 20 (its whole budget for a feature is 25) */
  shrubTexPx: number;
  /** the shrubs' far stand-ins are small pictures of their kind's own model, from the side or from above (22 Dec 2026,
   *  tools/veg/shrubfar.py), lit as the model is close to, instead of a shaded ball: past 60 to 130 m open ground was
   *  full of near-black balls, solid where the plants are mostly gaps. 64 pictures of 64 px, 1.4 MB on the GPU, 91 kB to
   *  download; one texture read a pixel of a far shrub, as the ball's leaves took on Medium and up. On every preset (off:
   *  the ball) */
  shrubFarLeaves: boolean;
  /** street life (src/npc, wasm/accra-sim; `?life=0|1`): vehicles simulated and drawn at most, within `trafficRadius`
   *  metres of the camera and below `roadMaxAgl`; 0 = none. They keep lanes, obey the signals, give way and brake for
   *  people on every preset: only how many and how far changes. The simulation is a worker's (0.1 ms a step, 20 steps a
   *  second); the main thread uploads one 20 to 60 kB float texture a snapshot. Drawn instanced from that texture: one
   *  draw per model per level in view, and a single draw for every far vehicle (about 200 triangles each) */
  traffic: number;
  trafficRadius: number;
  /** people on the sidewalks and at stalls and stops (and the dogs some of them walk, and the rare stray) at most, within
   *  `peopleRadius` metres and below 1.3 times that above the ground; 0 = none. Skinned on the GPU from baked clips:
   *  a draw per variant per level in view */
  people: number;
  peopleRadius: number;
  /** birds at most: gatherings on open ground and street edges, flocks crossing the sky, kites circling. Their motion is
   *  the vertex shader's: one draw, nothing a frame on the CPU. 0 = none */
  birds: number;
  /** how street life is drawn: 0 = far models (vehicles of about 200 triangles, people of 240; 2 people variants), and
   *  the middle model for people within 12 m; 1 = with the middle level (a car 950, a trotro, lorry or bus 1,000 to
   *  2,800 and a person 1,050 triangles, within 110 and 30 m;
   *  4 variants); 2 = with the near level (a car 1,900, a trotro, lorry, bus or motorbike 4,000 to 9,000 and a person
   *  6,000 triangles, within 42 and 13 m; 6 variants; another 1.0 MB of vehicles and 1.8 MB of people); 3 = the same further out (65 and 20 m, the middle level to 260 and 70 m; 8 variants). Triangle counts are
   *  what a person shows; the mesh also holds the hairstyles and footwear they do not wear (a third as much again),
   *  which cost their vertices and no pixels */
  lifeDetail: number;
  /** how many of the people built here are drawn (tools/npc/people: bodies, heads and clothes of their own on
   *  spiderbench's rig; of 8 variants, a draw each per level in view). Kobina, 24 Oct 2026: "for the NPCs only sketch fab
   *  people / custom models and ones created out of them should show in high and ultra": 0 there, his Sketchfab people
   *  alone (`peopleOwn`), and no children (a child is drawn on a built body). Was tied to lifeDetail (2, 4, 6, 8) */
  peopleBuilt: number;
  /** of Kobina's Sketchfab people (tools/npc/people/lowpoly.py: his two models with their own bodies and skeletons,
   *  dressed, styled and faced here), how many variants come beside the built ones: the beach's (her crop top and hot
   *  pants, at the beach only), his tee and trousers, her top and trousers, her dress. Two draws each per level in view
   *  (the body; its beard, brows and lashes, which cuts away what of them is not hair: src/npc/faceHair.ts; the
   *  hairstyles are cards of their own, `hairCards`) and one more cast shadow each (`lifeShadows` 2); a person 4,650 to
   *  7,000 / 970 to 1,620 / 230 to 450 triangles at the near, middle and far levels (as packed 19 Nov 2026, without the
   *  hairstyles they had: tools/npc/people/lowpoly.py); their clips are the
   *  rig's, retargeted (one more texel a bone and frame read for them). 0 = none: nothing loaded beyond the pack's
   *  extra 0.34 MB of clip translations */
  peopleOwn: number;
  /** Adam's people (Adam/: Kobina, 6 Dec 2026, "all NPCs and characters should now come from
   *  [Adam]", "clothing MUST be [Adam] clothing", "we need to implement streaming and optimistic windowing"): how many
   *  outfits the street holds at once, its slots, in place of the built and Sketchfab people (`peopleBuilt`, `peopleOwn`
   *  then load nothing). Every outfit Adam's street packer made from the Wardrobe and the police's uniforms (361 on
   *  6 Dec 2026, a body in an outfit each: tools/npc/people/adam.py) is in files of its own; the page keeps this many
   *  in, by age, sex and service (src/npc/outfits.ts ORDER: the grown first, one police slot, the older, children,
   *  teens), and turns one over every 8 s once nobody wears it (the next fetched first, so no one is seen to change).
   *  A slot is one draw a level in view and one cast shadow (`lifeShadows` 2), like a variant's, so the draws are this
   *  times the levels in view whatever the Wardrobe holds; a person 5,725 to 7,061 / 1,576 to 1,611 / 434 to 450
   *  triangles at the near, middle and far levels (as packed 6 Dec 2026). Memory: room for the largest outfit at each
   *  level a slot (0.25 MB a slot with the near level, 0.06 MB without). Download: the window's outfits at load (0.2 to
   *  0.25 MB each with the near level, 0.05 MB without), then one outfit each turn. Capped at 16 (layout MAX_VARIANT). 0 = none: the built and Sketchfab people as before, Adam's
   *  files not fetched */
  humanPeople: number;
  /** Adam's LOD 0 drawn where the near level is (Kobina, 6 Dec 2026: "LOD 0 at near as is been made in [Adam]"):
   *  the body at its editor-close level (23,700 triangles) with the garments as Adam fits them, 22,800 to 26,100
   *  triangles a person in place of the near level's 5,900 to 6,500 (as packed 6 Dec 2026), each vertex's place on its
   *  fabric 8 bytes more (`humanCloth` draws the fabric). Only where the near level is (`lifeDetail` 2 and up: within
   *  13 m on High, 20 m on Ultra); one draw a slot, as the near level was. Memory: room for the largest close level a
   *  slot (about 0.6 MB a slot against 0.25); download: an outfit's close file (0.75 to 0.95 MB) where its near one
   *  was (0.2 to 0.25 MB). 0 = the near level as packed */
  humanClose: number;
  /** street people at most drawn as Adam's LOD 0 (`humanClose`), and after them as the near level, the nearest ahead of the
   *  camera first (wasm/accra-sim out.rs rank_people), within the near level's range; the rest of them have the middle
   *  level, and nobody behind the camera more than the far one. They cap what a crowd costs: without them 110 people in a
   *  market were 2.8 M triangles (docs/worklog/markets-stands.md). At most 31,221 triangles each for `lifeFull`, 6,565 for
   *  `lifeNear`. Nothing where there is no near level (`lifeDetail` under 2). 0 = none at that level */
  lifeFull: number;
  lifeNear: number;
  /** Adam's sixteen face presets (MakeHuman's faces, Adam's face library) on the street's people, two of them
   *  blended a person by who they are (src/npc/materials.ts): a table of each body's face vertices' moves and normals'
   *  changes (57,000 rows of 32 half-float texels, 14.0 MB of GPU memory and download, every body's), read in the vertex
   *  shader of the close, near and middle levels: four fetches a face vertex (5,700 of a close level's 15,000, a few
   *  hundred at the middle level), none elsewhere. 0 = every body's face as it was made (they all looked alike) */
  humanFaces: number;
  /** Adam's fabrics (the clothes' scans: colour, roughness, normal; Adam's fabric library) on the close level's
   *  garments, through the anti-tiling sampler (src/render/antiTile.ts) at each garment's own scale: 1 = 256 x 256 a
   *  fabric, 2 = 512 x 512 (the scans as made); the layers are the fabrics the Wardrobe's street outfits wear. A cloth
   *  pixel within the fade's `cloth` reach: one to three fetches of colour and of normal (two where two hex cells meet)
   *  and one of the mean; a frame from the UVs' change across the pixel. Memory: the layers with their mips (about 0.45
   *  MB a fabric at 1, 1.8 MB at 2). Only where `humanClose` draws the close level. 0 = the garments in the person's
   *  colours alone */
  humanCloth: number;
  /** Adam's six levels (src/human/ladder.ts; Kobina, 7 Dec 2026: "8 LODs which get shown by distance from
   *  camera"; 13 Dec 2026: "If 8 LODs is too much let's reduce it to 6 or 5": one level a body mesh, the two pairs
   *  that shared one made one level each, their caps added): the most people at each of the levels L0 … L4 (L5, under
   *  8 px tall, is not drawn), the tallest on the screen first, the rest a level down. L0 is Adam's editor person
   *  (strands, live cloth: a body worker, a clothes worker and up to four cloth workers, 25 to 47 ms p99 a frame with
   *  live cloth, so the nearest one or two only); L1 the close level (cards, skinned clothes, posed each frame); L2 to
   *  L4 pose 30, 20 (12 under 60 px) and 8 (5 under 18 px) times a second, their shadows and jewellery dropped on the
   *  way. For now every level is an Adam person of its own (the
   *  page's crowd, HumanKit.spawn): the caps from L2 down are the instanced crowd's to come and hold no one past the
   *  page's few dozen. Measured (tools/human/street_bench.mjs, 19 people, 1280x720, High, uncapped, M3 Pro:
   *  docs/perf/2026-12-07-street19-ladder-edge.json, -ladder-45.json): from 45 m 2.95 ms a frame median, 9.75 p99,
   *  against 8.64 and 19.8 with everyone at near; at the plaza's edge 7.08 median against 8.02 (near) and 12.1 (close),
   *  but 83 ms p99 against 19.9: each switch of a body's level was ~50 to 100 ms of Adam's work on the page (the
   *  outfit's base layer built again, the hair placed at the level), and walkers cross the lines. Since 8 Dec both are
   *  made in the person's workers ahead of the switch (spawn.ts switchThere, layerForm.ts) and one switch lands a frame:
   *  2 to 5 ms a switch on the page, the edge's p99 72 > 32 ms, from 45 m 6.8 > 5.0 (-switch-ab-edge.json,
   *  -switch-ba-edge.json, -switch-ab-45.json). All 0 = off: every person at the level it was made at. High's
   *  1/8/20 since 14 Dec 2026 (was 1/6/16: in a crowd its caps, not the lines, held 14 of 60 people at the plaza's edge
   *  below the level their height asks for, 2.7 with 1/8/20; +1.2 ms median there, none from 20 m, where no one is
   *  held; laddercaps4, the worklog's "High's middle steps") */
  humanLadder: readonly number[];
  /** how far out Adam's levels hold (src/human/ladder.ts LINES): every level's line on the screen (px) divided by it,
   *  so each level is kept to this many times as far (Kobina, 14 Dec 2026: "the distances for switching seem too
   *  short"). The cost is more people at the finer levels, bounded by the caps (humanLadder), so it is the caps that
   *  set it at the plaza's edge and the lines from further out: x1.5 on High's caps cost +0.7 ms a frame from 45 m and
   *  +3.3 ms from 20 m with 60 people (7.99 to 11.33 ms), about +5 ms at the edge at most (laddercaps3, M3 Pro,
   *  1280x720, uncapped); x1.2 on High +0.9 ms from 20 m (7.71 to 8.59, past its 120 Hz gate: not taken). 1 = the
   *  ladder's own lines */
  humanLineScale: number;
  /** Adam's people at the levels whose skin is the street's (the far level, src/human/ladder.ts) skinned on the GPU
   *  (src/human/gpuSkin.ts, 13 Dec 2026): the body, its base layer and its clothes keep their street rest in their
   *  buffers and three.js's skinning moves them by the pose's 18 street matrices, one 12 x 12 float texture a person
   *  (2.3 KB a pose); their workers pose nothing there but a switch's pose. Before, each pose at that level was a round
   *  trip to two workers and 505 KB of the body's positions and normals sent to the GPU, besides the clothes'. The
   *  positions the workers' to 0.3 um (tools/human/scale/gpuskincheck.mjs); the normals the rest's turned by the bones,
   *  not made again from the posed triangles (the far level's 0.17 deg apart at the median vertex, 9 at the 99th).
   *  Costs the vertex stage 4 matrix reads a vertex at the far level (430 triangles a person). false: posed in the
   *  workers at every level */
  humanGpuSkin: boolean;
  /** Adam's near levels skinned on the GPU too (src/human/gpuSkin.ts FullPalette, 13 Dec 2026): at the near level and
   *  the middle level's upper part, whose skin is the full rig's (163 bones, 8 a vertex), the body, its layer and its
   *  clothes keep their street rest in their buffers and the vertex stage moves them by the pose's full-rig matrices
   *  (the 135 that carry weight: the body's, the root for skirts, the head for glasses; 6.5 KB a pose); the body's
   *  worker makes the matrices alone and the clothes' worker
   *  nothing. Before, each pose there was the full rig's skinning and normals in the body's worker, the clothes' in
   *  theirs, and 505 KB of the body's positions and normals sent to the GPU besides the clothes'. Positions the workers'
   *  to 0.4 um (gpuskincheck.mjs --skin=full); normals the rest's turned (body p99 3.9 deg, clothes p99 19 deg at the
   *  folds). Expressions worked out on the posed body after the skinning; the shoes' press made at their still pose in
   *  the body's worker (`restPress`). Needs humanGpuSkin and 3 x 135 + 400 vertex uniform vectors (else posed in the
   *  workers). Costs (street_bench, M3 Pro, 1280x720 uncapped, same build off and on, 13 Dec 2026, docs/perf
   *  *-gpunear-*ab2.json): the middle level's 19, frame p50 3.59 -> 2.96 ms, p99 6.77 -> 4.45; 60 on High's ladder,
   *  p50 18.1 -> 15.1, p99 52.4 -> 34.8; the workers' pose there 6.5 ms a person -> 0.02; the page 197-229 MB less; draws
   *  +3 (garments culled by a grown sphere, view.ts GPU_REACH); the vertex stage 8 matrix reads a vertex (the body's from
   *  a uniform array, the rest from the palette's bone texture, 9 KB a person). false: posed in the workers there */
  humanGpuSkinNear: boolean;
  /** Adam's shared far body (src/human/farBody.ts, 13 Dec 2026; Kobina: "at some LODS I believe body can be
   *  shared/referenced or instances to save memory"): a person at the far level this many seconds is drawn by its
   *  variant's far body (one copy a variant, scaled about the feet in the vertex stage: the farthest vertex 21.5 mm
   *  from its own over the playground's 19, 0.44 px at the level's tallest) and lets its own full-size body go: its
   *  21,049-vertex buffers on the GPU, its Human in the body's worker and its fits in the clothes'. Coming nearer its
   *  workers are loaded and baked again before its switch, and its buffers are sent again at the switch's first draw.
   *  Costs the far level nothing a pose (the stand-in is skinned by the person's own palette); a sleep or a wake is
   *  worker work. Needs humanGpuSkin. 0: never */
  humanSharedFar: number;
  /** Adam's maps by level (src/human/wardrobe/mapLevels.ts, 13 Dec 2026): a person's fabrics, shoes and jewellery
   *  drawn from copies made small in the pack (256 px, 128 px) where they cover a few pixels, the maps as made let go
   *  when no one near draws them (playground, 19 people, 13 Dec 2026, off -> on): at L4 the people's GPU textures
   *  310 -> 147 MB (shoes 139 -> 2.4, fabrics 30 -> 2.8) and their maps sent as they came 306 -> 0 ms of the page's
   *  time; at L3 337 -> 192 MB; at L2 621 -> 528 MB (shoes 117 -> 9, fabrics 44 -> 19). The screen: not a pixel of a
   *  person more than 8 of 255 off at L1, L3 and L4, at L2 14 pixels at most (mapLevels.mjs's lodcheck); a level
   *  crossed draws what it drew till its copy is in. Nothing a frame; a person coming near sends its small copies
   *  (uncapped p99 while 19 switch 6-8 -> 8-10 ms, none over 16.7 at 60 Hz). Off: every map as made */
  humanMapLevels: boolean;
  /** Adam's hair workers keep the grows they made (src/human/hair/grow.ts growCached, 13 Dec 2026), at most this many
   *  MB each: a grow is its request's alone (style, settings, face, what is shown, the level's detail), and a person
   *  crossing the line of a level that draws the head's hair (L0-L2) and back asks one again. Each person's last two
   *  kept, its scalp map once; asked again, answered by a copy, proved the same to the byte (?hairkeepcheck=1: 122 of
   *  122). A grow is some 600 ms of a hair worker (his project's TypeScript), 2.3 MB at the near level, 5 to 7 MB
   *  closer. Playground, 60 people walking round the camera on High, 75 s, 4 hair workers: 64 MB answers 30% of the
   *  grows asked (the shared newest-first queue it replaced: 12% at 48 MB, 46% at 128, 90% at 256). Costs the hair
   *  workers' memory up to this, nothing on the page or a frame. 0: every grow made. Low 0 (14 Dec 2026): the near,
   *  middle and far levels grow the same cards (hair/lod.ts hairOrderAt), so only a switch to or from L0 or L1 asks a
   *  grow again, and Low draws neither: its crowd of 60 asked no grow after its first in 97 s of its own time, with the
   *  keep or without, while 16 MB a worker held 57.6 MB of grows for nothing (tools/human/scale/hairwatch.mjs). Medium 0
   *  (14 Dec 2026): its crowd of 60 (two at L1) asked 199 grows in 90 s of its own time with 32 MB, 25 answered by a
   *  copy (13%), and grew 174 against 182 without: 8 grows of a worker's half second saved for 113 MB held */
  humanHairKeep: number;
  /** the first of Adam's levels (src/human/ladder.ts: 0 editor, 1 close, 2 near, 3 middle) whose small parts cast no
   *  shadow (ladder.ts SMALL_SHADOWS, 13 Dec 2026): the base layer (on the skin, a few mm off it, so its shadow falls
   *  inside the body's) and the jewellery (under a texel of the shadow map at these heights). A draw a part a person
   *  saved in the shadow pass: at 60 people on High (the playground) 103 draws, 0.79 ms of the main thread a frame
   *  (in one page, cast and not in alternated blocks); in close views 2.4 m away at most a bangle's faint shadow on
   *  the wrist differs, under a pixel at these levels' heights. 5: all cast, as before */
  humanSmallShadows: number;
  /** Adam's meshes drawn into the shadow map in one call each (src/human/shadowTwin.ts, 13 Dec 2026): three draws a
   *  mesh a call a group there, all with one depth material (the body's face parts too, with no triangles: its shadow
   *  hides them). A twin sharing the mesh's buffers draws the groups that cast in one call, the same triangles with the
   *  same depth material, so the same shadow (0 pixels differ in 104 close views); nothing copied or sent again, a
   *  twin's node and a few property reads a frame. At 60 people on High (the playground) 124 draws fewer a frame,
   *  0.2 to 0.7 ms of the main thread (measured on a loaded machine). On every preset: it only takes draws away.
   *  false: three's draws as before */
  humanShadowTwins: boolean;
  /** Adam's far crowd in four draws (src/human/farBatch.ts, 14 Dec 2026): everyone drawn by the shared far body
   *  (humanSharedFar) is drawn by four batches, one draw each for all of them (the bodies, their base layers, the
   *  garments, the shoes; WEBGL_multi_draw), with no object of theirs left in the scene, instead of six or seven draws a
   *  person. The value is the most people the batches hold (their buffers made for that many at the start); 0: each
   *  person by its own objects, as before. 0 on every preset until it is proved and measured (14 Dec 2026: built, not
   *  yet seen in a page; ?farbatch=1 in the street playground tries it at 400) */
  humanFarBatch: number;
  /** the people of a project that is not the city (the People pack: src/player/packs/people.ts): the most that are made at once, the nearest first, and
   *  how far off one may be (m). Those beyond are only walked on, in Rust. Costs by what is made: docs/worklog/city-systems-session.md */
  ownPeople: [number, number];
  /** within this many metres of the camera the Sketchfab people are drawn at a close level: Loop-subdivided once
   *  (tools/npc/people/lowpoly.py loop: every triangle in four, the body, clothes and beards smoothed; 16,700 to 26,100
   *  triangles a person as packed 19 Nov 2026, against the near level's 4,650 to 7,000), from its own file (1.9 MB, fetched only where this is above 0). It scales with the
   *  people that near, a handful at most. 0 = none */
  lifeClose: number;
  /** the player in the game (?game=1) as the main character (tools/npc/hero: Kobina's man from his Men package, in
   *  his tee, cargo pants, Air Max and bucket hat), one draw of his own skinned as the people are from the game's live
   *  bone rows (src/npc/hero.ts), his clothes from one atlas and sized by the editor's rings (src/npc/heroRings.ts: four
   *  ring matrices more on a garment's vertex), his skin his own picture: 2 = his full level (52,000 triangles; the
   *  atlas 2048 x 1024, his skin 2048 with its surface map 1024: 1.42 + 0.24 + 0.63 + 0.17 MB fetched with the game,
   *  about 40 MB of GPU memory with mips; a pixel of him two or three fetches), 1 = his light one (13,600 triangles, a
   *  quarter of his body's and half his clothes', no teeth, brows or lashes; the atlas 1024 x 512, his skin 1024, no
   *  surface map: 0.38 + 0.06 + 0.28 MB, about 9 MB), 0 = the street's Sketchfab man as before (nothing fetched). One
   *  person, so it does not scale */
  playerModel: number;
  /** the main character's sweat (wasm/accra-phys stamina.rs works it out on every preset; src/npc/hero.ts,
   *  materials.ts heroMaterial draw it): his skin shines and darkens a little as he sweats, the face first, and his
   *  top darkens in patches that grow from the spine, the collar, the armpits and the breastbone until it is soaked.
   *  Where each vertex comes in that order is worked out once when his model loads (a byte a vertex: 51 kB at his
   *  full level, 17 kB at his light one). 0 = not drawn (no attribute, no code in his program); 1 = the patches' edge
   *  as his vertices give it (one varying more, a dozen instructions on his skin's and his top's pixels while he
   *  sweats, none while he is dry); 2 = the edge broken up by two octaves of noise from his rest pose (sixteen hashes
   *  more on those pixels, three floats more a vertex). His pixels only (a few percent of the screen at the game's
   *  camera), no fetch, no draw, no pass; one person, so it does not scale */
  heroSweat: number;
  /** the main character's hands close round what he holds: handlebars, a paddle, a tiller, a wheel (src/npc/heroGrip.ts): in his own vertex shader, a
   *  test a vertex while they are open, six small turns on his hands' (7,200 of 51,000 at his full level) while shut. false: they hang half open,
   *  as his model came, and nothing of it is in his program */
  heroHands: boolean;
  /** The shop and lobby lights on the main character at night (Kobina, 18 Nov 2026, of him beside a shop: grey and
   *  stippled): how many of them his own material adds up, the ones that light him most (src/npc/materials.ts
   *  heroMaterial; src/render/lighting/nightLights.ts `strongest`, picked again when he has moved half a metre or the
   *  lights have changed: a walk over the lights known, hundreds, a few times a second at most). He then marks his
   *  pixels in the stencil and the night light pass skips them: that pass knows no surface's colour and shades by
   *  flat triangles, so beside a shop he was a grey clay figure. 0 = as everything else is lit (the pass's grey on
   *  him; nothing in his program). Only where the lighting chain is (High and Ultra). His pixels only, at night only:
   *  each a loop over the lights within reach, a direct-light sum each; the pass's own work on those pixels is saved */
  heroPools: number;
  /** The main character's clothes in the wind (Kobina, 19 Nov 2026: "can we add cloth reaction to wind?"): the loose
   *  cloth of his shirt, its sleeves and his trouser legs billows and ripples with the wind he feels, the weather's
   *  less his own speed, so a sprint presses his shirt to his chest and flaps it behind him (src/npc/materials.ts
   *  heroMaterial; how loose each vertex hangs is in his pack, tools/npc/hero/dress.py `loose`, the fourth byte of its
   *  normal; src/game/draw.ts sets the wind, four floats a frame). In the vertex shader only: on a loose vertex (about
   *  4,000 of his full level's 51,000, 1,500 of his light one's 17,000) a square root, three sines, two cosines and some fifty
   *  operations, on the others one test; a byte a vertex more on the GPU (51 kB, 17 kB). No pixel work, no draw, no
   *  pass; one person, so it does not scale. 0 = none: no attribute, nothing in his program */
  heroCloth: number;
  /** the face library's shapes of the Sketchfab heads (src/npc/headMorph.ts): 0 = the heads as made (the eyes, brows
   *  and lips still shaped); 1 = their size and shape, nose, chin and mouth, by smooth fields in the people's vertex
   *  shader (a head's few hundred to few thousand vertices at the near, close and middle levels, four evaluations of
   *  about 150 operations each); 2 = and the philtrum's groove and a cleft chin per pixel (the skin between the nose and
   *  the chin of those at the near and close levels, three evaluations of about 30 operations a pixel) */
  faceShapes: number;
  /** The street people's hairstyles as cards (Kobina, 19 Nov 2026: his hair project's styles, src/hair, at two
   *  levels, light and, for the nearest `hairFull`, full: the style's own cards, the cards that stand in for short hair and an afro's coils, an afro's body),
   *  within this many metres of the camera, dissolving over the last fifth (src/hair/street.ts). A draw a style in view
   *  that someone near wears and level (32 at most), instanced over them from the simulation's lists; 1,532 to 8,324 triangles a
   *  head light, skinned rigidly to the head (the people's middle-level skinning, one bone) and
   *  shaded by his Marschner hair lobes, one atlas fetch a pixel (1024 square, 5.6 MB on the GPU), alpha to coverage in
   *  one pass. Beyond it, under a cap or a head load and at the far level, the scalp alone takes the hair's colour from
   *  the style's map (one fetch of a 64 x 1024 texture on the heads' skin). Fetched with the people: hair2.bin 2.7 MB
   *  and the atlas 1.05 MB. 0 = no cards (nothing fetched for them; the scalps still painted) */
  hairCards: number;
  /** of those, how many at most wear the full hair (his level 0, 7,382 to 63,420 triangles a head), the nearest ahead of
   *  the camera first (wasm/accra-sim out.rs rank_people). 0 = none: hair.bin, 20 MB, is not fetched */
  hairFull: number;
  /** the shadows street life casts: 0 = a soft patch under each thing; 1 = vehicles cast their shape (their far model
   *  flattened along the sun's rays: one more draw, about 200 triangles a vehicle, no shadow map and no shadow pass);
   *  2 = people and dogs too (a draw per people variant and one for dogs, 215 triangles a person). Sunlit ground only:
   *  the shapes test the city's own shadows, so nothing is darkened twice. */
  lifeShadows: number;
  /** the far tier of traffic (src/npc/flow.ts, wasm/accra-sim flow.rs): beyond `trafficRadius` and out to this many
   *  metres the major roads (motorways to tertiary) carry moving dots, vehicle-coloured specks by day, a white point
   *  coming towards the viewer and a red one going away by night; 0 = none, and none without `traffic` or above
   *  `roadMaxAgl`. Nothing is simulated: one blended draw of two triangles a record, each dot placed by the vertex
   *  shader from the simulation's clock. A record is a straight piece of a lane (40 bytes); at most 3.6 a metre of
   *  radius are held, the nearest (5,400 / 9,000 / 12,600 / 18,000: 0.22 to 0.72 MB on the GPU; central Accra fills
   *  40 to 99% of that), laid out again by the simulation's worker when the camera has moved 250 m (0.05 to 0.7 ms
   *  of wasm, then 1,300 to 12,700 ground heights, 3,000 a step) and uploaded once. Main thread: 35 ns a frame */
  flowRadius: number;
  /** street life's surface detail: painted faces on the nearest people (twenty of them on two sheets: colour, 1280 x
   *  1600, and the sculpted surface's direction with how matt it is, 640 x 800, which lights the face in place of
   *  the coarse mesh; 13.6 MB together with their mipmaps, 0.28 MB to fetch: on the near level within 13 or 20 m, and
   *  where the middle level is the nearest (`lifeDetail` 1) on it within 9 m), wax prints and the hairline and grain of
   *  cropped hair drawn by the fragment shader at the near and middle levels (no texture), and an atlas for the lamp
   *  lenses, grilles and number plates of near vehicles (1024 x 1024, 5.3 MB, `lifeDetail` 2 and up). Head loads, hair
   *  that stands off the head and footwear are geometry and are there regardless. Off: the plain programs, no
   *  texture, no per-pixel work (hair is coloured per vertex, faces are bare). No draw is added either way. Measured
   *  with all of street life: +0.0 to +0.2 ms */
  lifeArt: boolean;
  /** vehicles' wheels turn as they roll and the front pair turns with the steering, on the near and the middle levels
   *  (the converted cars' middle level is their near one reduced, wheels and all, so the swap at 42 or 65 m shows no
   *  wheel stopping: tools/npc/carpack.py middle_level). The vertex shader turns the vertices marked as a wheel's (about
   *  300 of a near car's 2,000) about their axle and, at the front, about their upright: a sine and cosine pair each;
   *  no draw, texture or pass. The simulation keeps two numbers a vehicle for it on every preset. Off: those programs
   *  are the plain ones. Low has the far models only, whose wheels are six-sided and blank: off; the game's own few
   *  vehicles (src/game/draw.ts) and the beaches' quads turn theirs there too */
  lifeWheels: boolean;
  /** the vehicles' finish on the near and middle levels (src/npc/vehicleLook.ts; 20 Oct 2026, Kobina: "body reflections,
   *  specular highlights ... side mirror reflections"): 0 = the plain programs; 1 = paint under a clear coat (a second,
   *  sharp specular lobe with its Fresnel; duller on old cars and the vehicles that work for a living, dusty low down),
   *  the panels' normals bowed a little, chrome, wheel discs and lenses that shine, door mirrors that mirror, and the
   *  city's reflection probe as their environment (with a stand-in below the horizon where there is none); 2 = and the
   *  flakes of metallic paint within a few metres (band-limited). Per pixel of the near and middle vehicles: one more
   *  GGX lobe and one more environment lookup (two taps); the flakes a hash and a few dozen operations. No draw, pass
   *  or texture (the probe is the lighting's, captured anyway). Measured 20 Oct (High, the vehicles drawn 8 times a
   *  frame and the difference divided, machine loaded): +0.03 to +0.05 ms a frame (docs/worklog/looks-session.md) */
  lifeGloss: number;
  /** the vehicles' lamps when they are off (Kobina, 23 Oct 2026: "the head lamps look like flat white/red patches.
   *  they should look like lamps that are off (glassy/perspex material)"): the head and tail lamps and the turn signals
   *  of the near and middle vehicles. 0 = flat, the lens's colour; 1 = a glossy lens over a reflector (smooth and mostly
   *  metal, tinted by the lens: the sky and the street in it), a few operations per vertex of the lamps; 2 = and, on the
   *  near level with lifeGloss, chrome reflector bowls behind the lens seen in parallax with a frosted bulb in each (none
   *  modelled: a ray against a sphere and a bulb per pixel of an unlit lamp, gone to an even chrome before a bowl is
   *  a few pixels across). No draw, pass, texture or vertex. Measured with vehprof (see the worklog). Level 2 archived
   *  28 Oct 2026 (Kobina: "we don't need shaders for the lights chrome", with the low-poly cars, whose lamps are
   *  modelled): no preset uses it, the code stays (src/npc/reflectors.ts, the bowls in materials.ts and vehicleLook.ts),
   *  ?qset=lifeLamps:2 still shows it (docs/worklog/lowpoly-cars-session.md) */
  lifeLamps: number;
  /** doors, bonnet, boot and bumpers that open, wind and fall on the near level of the converted cars (Kobina, 28 Oct
   *  2026; tools/npc/panels.json cut by tools/npc/carpack.py, turned in src/npc/materials.ts): 1 = a vehicle the game
   *  gives a panel slot (src/game/draw.ts: its doors as people get in and out, its bumpers as it is hit) is drawn with
   *  them as they are; a compare per vertex for every other vehicle, a texel and a turn where one is open. 2 = a check:
   *  every near vehicle with all of them open (pictures, the worst case). 0 = shut: no code. What opened and what fell
   *  is the game's on every preset; Low and Medium never draw the near level. Measured: the worklog,
   *  docs/worklog/lowpoly-cars-session.md */
  lifePanels: number;
  /** the tyres' tread on the near level (Kobina, 29 Oct 2026: "tyre grooves, appropriately"; src/npc/materials.ts
   *  TREAD_FRAG, on the round tyres tools/npc/carpack.py makes): grooves round each tyre and blocks across it, per pixel,
   *  faded before they are under a pixel; a few dozen operations on tyre pixels, four gradients on the rest of a near
   *  vehicle's. false: plain rubber. Low and Medium never draw the near level. Measured: the worklog,
   *  docs/worklog/lowpoly-cars-session.md */
  lifeTread: boolean;
  /** the near level's windows as a blended draw of their own within this many metres (one per model that has glass,
   *  at most 7): Fresnel reflection, the sun's glint, the cabin (seats, headrests, dash, wheel: tools/npc/cabin.py,
   *  250 to 900 triangles a model) and the driver behind tinted glass, closing to dark glass by the range's end; 0 =
   *  the windows are closed dark glass in the body's draw and no cabin is drawn. With lifeGloss, measured as above:
   *  +0.04 to +0.08 ms a frame; +0.34 MB to download (the cabins in the near level's file) */
  lifeGlass: number;
  /** the vehicles' designed insides (31 Dec 2026; docs/research/car-interiors, src/npc/cabin.ts): a design's sheet (px; 0 none: the packed cabins), what its pixels
   *  have (0 its colour, 1 and its relief, 2 and its grain), how far (m) other vehicles' light form is drawn (0: glass alone, as lifeGlass 0), and whether the car you
   *  are in and one that is open have the full form (up to 12,000 triangles, 2,500 the light one), last the street's sheets (px; one array, a layer a design in use, each
   *  fetched with the first car near by that has it). Low and Medium keep closed dark glass (lifeGlass) and no insides
   *  on the street: there the full form is fetched and drawn for the one car whose driver's eyes you look from, while you do (life.ts seatKit). On the card, a design: 11.2 MB at 2,048 with its relief, 2.8 at 1,024, 0.7 at 512; the full form's are held for the one car alone */
  carInside: readonly [number, number, number, number, number];
  /** drivers at the wheel of the moving near vehicles within this many metres (src/npc/driver.ts): Kobina's Sketchfab
   *  people seated, faced, haired and dressed by the vehicle's own numbers; which vehicles have one is the simulation's
   *  (in the view's cone, at most 48), a man's and a woman's draw (and their hair's) at the people's near level within
   *  13 or 20 m and their middle level beyond; a small turn of the head from the clock. Needs lifeGlass and lifeGloss.
   *  0 = none (no draw, no records, no memory). The V key turns them off and on while flying. Measured as above:
   *  0 to +0.05 ms a frame on High (the noise of the shared machine), +0.04 to +0.15 on Ultra with one level */
  lifeDriver: number;
  /** those drivers each at their car's own steering wheel (vehicles.json grips: tools/npc/carpack.py found it, or the
   *  editor's Hands tool placed it) with their hands going round it as the car steers (Kobina, 31 Oct 2026; src/npc/
   *  driver.ts poseDriver): seven poses a car and sex in a texture (0.48 MB, made at load in about 10 ms), an arm's
   *  bones blended between the two nearest the steering (three texel fetches more for an arm's vertex, only while it
   *  steers). false = the packer's one pose for every car from uniforms, the hands still, no texture but the editor's
   *  re-posed cars'. Needs lifeDriver. Measured: docs/worklog/game-session.md */
  lifeDriverSteer: boolean;
  /** The Sketchfab people's fingers posed (Kobina, 12 Nov 2026; src/npc/fingers.ts): their near and close levels'
   *  finger bones drawn as their hand times a hand shape, the grip while a clip holds a phone or a head load's rim, a
   *  driver's round the wheel (its own shape a car). Costs: a hand shapes' texture (22 kB) and a drivers' one (115 kB),
   *  made at load; per finger vertex of those levels three texel fetches and a matrix product more (about 1,000 of a
   *  person's 5,000 to 7,500 near vertices, 2,300 to 3,200 of the close level's 21,000 to 23,000); nothing at the middle
   *  and far levels or for the people built here. false = each finger rigid with its hand, as before 12 Nov 2026 (no
   *  table, no fetch). Only where the near level is drawn (High, Ultra). */
  lifeFingers: boolean;
  /** the cars Kobina brought from Sketchfab and the 3D Warehouse (21 Oct 2026; tools/models/convert.mjs, then
   *  tools/npc/carpack.py: eleven of them, a Corolla, two Civics, two Yarises, a Veloster, two CR-Vs, an ix35, a Voxy
   *  and a Sprinter van) in the traffic, each as one of the roles (saloon, hatchback, 4x4, lorry) as often as its weight
   *  says: 0 = the built models alone; 1 = with them; 2 = in place of the built models of the roles they fill (Kobina:
   *  "hide the old one for now"). Their middle level is 1,000 to 1,500 triangles (the built ones' 930 to 990), their
   *  far level their role's; their near level (within 42 or 65 m, on the presets with it) is their source's (since
   *  21 Oct, 8,600 to 1,050,000 triangles) reduced until a surface would move 5 mm (tools/npc/carlod.mjs, 25 Oct):
   *  7,700 to 258,000 (the Accent; then the Voxy 124,000, Veloster 92,000, Frontier 77,000, RAV4 69,000, Corolla
   *  55,000), against the built ones' 2,400, and 35 MB more to fetch (the source's file, 81 MB, is the editor's). Cost
   *  at a junction with 14 of them in the near level, High 1080p: 13.2 ms a frame against 18.8 with the source's and
   *  11.5 with the built models (docs/worklog/playmode-session.md). A draw a model a level, as the built ones: more
   *  models in view is more draws (one and the windows' one each at the near level) */
  lifeCars: number;
  /** from this many metres out to the near level's end (42 or 65 m) the converted cars are drawn at their outer level
   *  (tools/npc/carlod.mjs --outer-err: their near level collapsed further, the cabin across its seams), their windows
   *  and cabin still drawn through the glass; within it, the near level. The built models keep their near one. A draw
   *  more per converted model in that band (two with the windows); vehicles0o.bin fetched. 0 = none: no groups, no
   *  fetch, the simulation's outer range the near one. 0 on all four: tried 25 Oct 2026 for Kobina ("show me pictures
   *  before it goes live"), no limit held every car: 2 cm (527,000 triangles for the sixteen against the near level's
   *  806,000; a junction 9.75 -> 8.95 ms, High 1080p) laid a tan patch on the RAV4's white bonnet from the surface
   *  under it and roughened a Corolla's bumper at 13 m, 1 cm (596,000) still a smudge; clustering and collapse across
   *  seams on the outside went further (233,000 to 332,000, 1.7 ms) with white flecks, colour bled from a grille and
   *  tyres opened (docs/worklog/playmode-session.md). Kept for a level made car by car */
  lifeCarOuter: number;
  /** the Ghana Police Service's vehicles in the traffic (Kobina, 7 Nov 2026; tools/npc/police.py): a saloon, a pickup, an
   *  armoured car and a motorbike, one colour each always, lettered and crested (decals laid on the body: 240 to 420
   *  triangles a vehicle, their atlas cells in the vehicles' atlas the near level has already), light bars flashing on
   *  a third of them (a branch a vertex of the lens part). Their near levels 5,800 to 10,600 triangles, middle 1,500 to
   *  3,800; a draw a model a level when one is in view, as any car. Off: their weights 0, nothing of theirs built or
   *  drawn (their bytes still in the pack). On everywhere: on Low the street draws only the roles' far models */
  lifePolice: boolean;
  /** the motorbikes from the ARCADE pack beside the okada (Kobina, 7 Nov 2026: civilian ones, a scooter and a delivery
   *  bike among them; tools/models/lowpoly/picks.json), each with the okada's rider on it (blender/npc/riders.py, 1,272
   *  triangles near, 440 middle): near levels about 5,000 to 6,000 triangles, middle 1,400 to 1,950. Off: their weights
   *  0 (the okada alone plays the role) */
  lifeMotos: boolean;
  /** quad bikes on the beaches (wasm/accra-sim rides.rs, src/npc/rider.ts, public/data/v1/beach-rides.json; docs/worklog/quads-session.md):
   *  how many are ridden at most, over all the tracks (a track's own only while the camera is within reach of it), each
   *  with one of Adam's people on it; the ones for hire stand there with any number above 0. Cost, with one in view: the
   *  quad 14,925 triangles within 30 m (High, Ultra), 3,323 within 30 (Low), 55, 85 or 130 m, 1,328 beyond; its rider
   *  about 6,100 (within 13 or 20 m), 1,600, 450; a draw a level of each and one for their shadows (Medium up; the
   *  riders' High up). None in view: no draws. 0: nothing fetched, made or stepped */
  beachRides: number;
  /** the head lamps' light on the street at night (Kobina, 23 Oct 2026: "the head light show no beam and doesn't shed
   *  light on the surroundings"; src/npc/headlights.ts, src/render/lighting/nightLights.ts): within this many metres
   *  the nearest moving vehicles' lamps light the road and whatever stands ahead of them, a low beam's cone a pair, at
   *  most `lifeHeadlightMax` vehicles (the farthest fading as they near the first left out). Screen-space: one
   *  instanced draw of a wedge a vehicle into the lit scene, rebuilding the surface from the depth; no light in any
   *  material, no shadow. Needs `light` (the night light pass): 0 = none (no draw, nothing a frame); by day nothing.
   *  Main thread: 10 to 13 us a snapshot (20 a second), 3 to 5 us a frame. Measured 23 Oct (same build, the lamps off,
   *  on, and on with beams in interleaved rounds, night, uncapped; the machine shared, A/A noise 0.3 to 2 ms): High
   *  (1920 x 1080, full size, 8 and 2) +0.0 ms from 30 m up, +0.2 to +0.5 at street level in traffic (worst: the
   *  Independence Avenue kerb with eight lamps, +0.45); Ultra (2560 x 1440, half size, 14 and 4) +0.05 to +1.0 at
   *  street level, +0.4 from the air. One draw (two at half size).
   *  Since 10 Dec 2026, with the local lights (`lights` > 0: src/render/lights), a vehicle's two head lamps and its tail
   *  lamps are real lights in every material (three a vehicle of the local lights' cap) and the pass draws only the
   *  beams in the air; so Medium, which has no pass, has its lamps light the street too (cost: measured with `lights`) */
  lifeHeadlights: number;
  /** vehicles whose lamps light the street at most (the nearest within `lifeHeadlights`) */
  lifeHeadlightMax: number;
  /** the nearest this many of those vehicles also show their beams in the air (haze and dust lit by the lamps, seen
   *  strongest looking along them), along their first 20 m, within 80 m of the camera: the view ray's piece inside
   *  the cone integrated in five pieces by the same draw, up to the surface. 0 = none (the draw keeps only the light
   *  on the street). Measured with the above: +0.0 to +0.2 ms on High at 2 */
  lifeBeams: number;
  /** the resolution the head lamps' light and beams are drawn at: 1 = full, straight into the scene buffer with the
   *  lobbies' lights; 0.5 = half (a quarter of the pixels) into a target of their own (8 bytes a texel), added to the
   *  scene by a full-screen composite that keeps edges by depth. Half pays for its target and composite (about 0.2 to
   *  0.3 ms here) and saves three quarters of the wedges' pixels: it wins where they cover much of a large screen */
  lifeHeadlightRes: number;
  /** the game (src/game, docs/game/plan.md; `?game=1`): physics, characters and vehicles in the game worker
   *  (wasm/accra-phys, src/workers/game.worker.ts), collision built round the player by the generation workers
   *  (src/gen/collide.ts). 0 = not started at load: no worker, no download, nothing a frame until the editor's Play
   *  (or G) starts it; in the build without the editor, not there at all. Gameplay is the same on every
   *  preset, so this is a switch, not a knob; what costs by preset comes with its own fields. Off on all four until the
   *  driving phase is done and measured. Main thread a frame while on: the input into shared memory, a 16 kB snapshot
   *  copy when a new one is there, the matrices of what it draws */
  game: number;
  /** with the game on, the street (street life) and the player meet (src/game/link.ts, wasm/accra-phys traffic.rs,
   *  wasm/accra-sim game.rs): its vehicles brake for the player and its walkers step aside; its cars within 60 m and
   *  people within 40 m stand in the physics, a car hit hard and a person run into become the game's. 1 on every
   *  preset (gameplay), 0 = the two ignore each other: no link, no pool, the street worker as before. Costs a little
   *  in the two workers only (the step's numbers in docs/worklog/game-session.md); the main thread, the channel once */
  gameTraffic: number;
  /** with the game on, road rage (wasm/accra-phys rage.rs, gesture.rs; src/game/graphs/road.rage.graph.json): the
   *  road-rage clips (in clips.game.bin, 115 kB with the player's other moves, the game worker's), the watch for near misses and bumps (the street's people
   *  passed close by the player's vehicle or bumped become the game's to react), and the player drawn at the wheel as
   *  themselves (two draws, in place of the stand-in driver's two). 1 on every preset (gameplay), 0 = none of it: no
   *  download, nobody rages, the stand-in at the wheel. Costs microseconds in the game worker (the step's numbers in
   *  docs/worklog/game-session.md), nothing on the main thread */
  gameRage: number;
  /** the game's tyre marks (src/game/tyres.ts): rubber where a tyre slides on a road, a worn track where one drives on
   *  soft ground; how many segments are kept (the oldest go first), 0 none. One instanced draw multiplied onto the
   *  ground, thin strips' pixels, faded out beyond 60 m; 40 B a segment. On High and Ultra the grass blades over a worn
   *  track lie down (src/render/grassWear.ts: a 256 kB map, one fetch a blade vertex while there is wear) */
  tyreMarks: number;
  /** the game's tyre smoke and dust (src/game/tyres.ts): puffs at most at once, 0 none. One instanced draw of soft
   *  blended quads, thinned within 3 m of the camera; their pixels are what costs (a drift fills part of the screen) */
  tyreSmoke: number;
  /** the game's shards of broken lamps and windows (src/game/shards.ts; wasm/accra-phys damage.rs breaks them on every
   *  preset): shards at most at once, the oldest go first, 0 none. One instanced draw of three vertices a shard, a few
   *  pixels each, only while any lies (a minute after a crash); 48 B a shard */
  gameShards: number;
  /** the game's blood (src/game/blood.ts; wasm/accra-phys injury.rs: someone struck hard, run over or killed bleeds on
   *  every preset): pools at most at once, the oldest go first, 0 none. One instanced draw of a quad a pool, its pixels
   *  under the body only (a metre or so across), drawn only while any lies (two minutes); 32 B a pool */
  gameBlood: number;
  /** fire, smoke, explosions, sparks and soot (src/game/blaze.ts over wasm/accra-ground blaze.rs): which row of its caps (FIRES: puffs, sparks, pieces and burnt patches
   *  alive at once, the oldest go first), 0 none. That a vehicle smokes, burns, blows up and harms is the physics' and the same on every preset. Nothing is made, fetched or drawn
   *  until something first smokes; then a draw a kind of thing (four at most), up to twelve lights that move, and its pictures: 5 MB of the card's memory on Low and Medium, 21 on High
   *  and Ultra, where the air is drawn at half the screen's size before the grade. Ultra's air shakes over it */
  gameFire: number;
  /** how far off the radio of a trotro or a taxi passing is heard (m; src/sound/radio/passing.ts), 0 none. The nearest one only: looked for four times a second in Rust, one stream of
   *  a song while it is near, nothing where there are no stations. The player's own radio is on every preset and costs nothing until they are in a vehicle with one */
  radioPassing: number;
  /** how far the workshops (repair, tyres, wash, respray: src/services/draw.ts) and the chargers at some fuel stations are drawn (m), 0 none drawn. Never more than one workshop and one
   *  charger in range, whatever the city has: 4 to 7 draws and up to 6,900 triangles within a quarter of it, 2 draws of 210 triangles beyond. What is done there, and filling up, is the
   *  same on every preset */
  services: number;
  /** the shadows of what the game draws itself (src/game/shade.ts): the player, its vehicles (16 at most), its people (8)
   *  and the head loads lying loose (8). They are in no shadow map, as the street's are not. 0 = none, nothing made; 1 = a
   *  soft patch under each, a quad's draw a thing; 2 = their shapes too, laid along the sun's rays on ground the sun
   *  reaches (a draw more a thing, of a car's middle level, 1,000 to 6,800 triangles, a motorbike's or
   *  bicycle's body, 15,000 to 28,000, someone's, 1,290, or the player's own: 13,500 on Medium, 55,000 on High and
   *  Ultra), none at night. Medium has the shapes, where the street's people
   *  have a patch (`lifeShadows`), as they are few and one is always in the middle of the picture. The ground under them
   *  is one to three rays a thing a step in the physics worker (wasm/accra-phys shade.rs) */
  gameShadows: number;
  /** the player's moves by the kit (wasm/accra-phys character/traverse.rs; src/game/moves.ts): over, onto and up walls, off edges, dives, ladders,
   *  crouching and squatting. 1 on every preset (gameplay), 0 = the plain jump and the crawl alone, nothing downloaded. 117 kB in the game worker once
   *  the game is on (clips.kit.bin); nothing on the main thread or the GPU: the player is posed by the same bones either way */
  gameMoves: number;
  /** the fishing rod in the player's hands drawn: rod, line, float and the fish on the hook (src/game/angling.ts): 1, or 0. Put away it costs nothing;
   *  out, 3 draws and about 5,000 triangles, the fish's pictures those of the shoals (`fishPictures`). The fishing itself is the same whatever it is */
  angling: number;
  /** what the player holds drawn (src/game/held.ts: phone, bat, baton, handgun, rifle, a shot's flash and streak), and how many marks of shots stay on walls;
   *  0 = none of it drawn. Nothing in the hands: one compare a frame, nothing downloaded. Out: 1 or 2 draws, at most 1,200 triangles, 75 kB and a picture
   *  of 0.56 MB (1.4 MB on the GPU) fetched the first time; the marks 1 draw of two triangles each. What it does is the same whatever the value is */
  heldMarks: number;
  /** what things are made of (wasm/accra-phys matter/, src/matter: blows, breaking, sounds, grip), 0 off to 4: how much of it at once, src/matter/caps.ts
   *  (loose pieces 32/64/96/128, pieces a break 4/8/14/20, hits heard 4/6/10/16, cloth and soft things that truly bend 0/0/2/4). The rules are the same
   *  on every preset. A worker's; the page's a matrix a thing that moves. The materials playground reads it, and the mall, on its page and in the city (src/mall/loose.ts: 24/40/64/96 loose things near
   *  the player), its worker made when the player first walks in */
  matter: number;
  /** the minimap (src/ui/minimap.ts): bottom left, turned with the camera, closer on foot and further out with speed
   *  and height. Drawn by its own worker on an OffscreenCanvas (src/workers/minimap.worker.ts, wasm/accra-map) as 256 px
   *  tiles painted from the ground classes and the overview's lines, which the game has already downloaded (read again
   *  from the browser's cache once the city is flyable; no download of its own but its 50 kB module). The value is its
   *  canvas's pixel ratio at most (the screen's caps it); 1 or less keeps the ground at 20 m instead of 10, a quarter of
   *  the worker's ground. 0 = none: no worker, no canvas, nothing a frame. The page's part is a few numbers into shared
   *  memory a frame; the tiles kept are two views' worth at its size, 256 kB each (Low 6 MB, Medium 8, High and Ultra
   *  12.5 at most). The route to the waypoint (src/ui/waypoint.ts) is found in the same worker: the roads of traffic.bin
   *  (cached by street life, else fetched) are read the first time a waypoint is set, 11.4 MB held; a route is about a
   *  millisecond there, again only when the player leaves it */
  minimap: number;
  /** the minimap's redraws a second at most, 0 = with the screen; it redraws only when the view has moved, turned or
   *  zoomed */
  minimapHz: number;
  /** what the player drives, on the screen (src/ui/instruments.ts; 1 Jan 2027): the meter's redraws a second at most, the vehicle's own screens' from its driver's eyes, and
   *  how many pixels those have a pixel of the design's sheet. All drawn by the minimap's worker, and only when a figure on them changes; on foot nothing */
  instruments: readonly [number, number, number];
  /** the full-screen map (M: src/ui/bigMap.ts), north up, to look round and set the waypoint; drawn by the minimap's
   *  worker from its tiles (no minimap, no map). The value is its canvas's pixel ratio at most (the screen's caps it), 0
   *  = none. Shut it costs nothing; open, the view behind it is not drawn, and it holds its canvas and up to 1.2 views
   *  of tiles (at 1920 x 1080 and ratio 1 about 32 MB of tiles and 17 MB of canvas; 1.5, about twice that) */
  bigMap: number;
  /** Culling by view for the systems that keep their own instance lists and that three cannot cull (one InstancedMesh
   *  spans a whole disc): street and rooftop props, the street kit (lights, signs, shelters, gates, shop gates, wall
   *  spikes, signal heads and poles, the city's power poles, flags) and the night light volumes
   *  (src/render/viewCull.ts). The value is the margin in degrees added round the view; an instance is kept when its
   *  sphere is inside the widened view, within 30 m of the camera, or (where it casts) when its shadow can fall inside
   *  it. The lists are chosen again when the camera has turned half the margin or moved 8 m (a loop over what the
   *  system holds, copying 16 floats a kept instance; nothing a frame otherwise). Measured 8 Nov 2026 at street level
   *  on High: 96-99% of these triangles were outside the view or hidden (docs/worklog/culling-session.md).
   *  0 = off: every instance in range drawn, as before */
  viewCull: number;
  /** Street life's vehicles (moving, parked, the beaches' quads, with their windows, drivers and shadows) that no one can
   *  see are not drawn (wasm/accra-sim/src/cull.rs, src/npc/life.ts cut; Kobina's session on the drinks counted a million
   *  triangles of them behind a beach bar's fridges, 25 Dec 2026). 1: by the view. The simulation, which writes the list
   *  of vehicles in its worker 20 times a second, puts those the camera could come to see soonest first in every group,
   *  their flattened shadows judged by where the sun throws them; each frame draws so many from the front as the camera's
   *  turn and way since then call for, and all of them past 45 degrees, so nothing is missing or late however quick the
   *  turn. The far vehicles and the shadows are drawn a role at a time, each with its own model's triangles and not all
   *  eight models', and no sun's shadow at night or under full cloud, when it has no strength.
   *  2: and not those behind solid walls (walls.rs): the buildings' outlines the occlusion worker has too (`occlusion`; at
   *  0 there are none) and, of the hand-built landmarks near by, the walls with no opening in them, found once as a model
   *  is made (wasm/accra-tops/src/uprights.rs; src/render/solidWalls.ts brings both). The simulation draws those within
   *  160 m into a small round depth picture with each list, and what lies behind it, with the way the camera may go until
   *  the next list allowed for, comes last in its group; a camera gone further, or a wall gone, and it is drawn.
   *  The street's people, their hair and their shadows go by the same (tools/occlusion/people.mjs): 0.4 ms less at Makola on High.
   *  Cost: a dozen sums a frame on the main thread, no loop over vehicles; in the worker, a step, two tests a vehicle and
   *  the walls near by once; up to 14 draws more; 0.3 to 2 MB of walls held in that worker. Nothing on the graphics
   *  card. 0 = off: everything within 30 m and in a round cone about the view, as before */
  lifeCull: number;
  /** Occlusion: the city's drawn objects wholly behind the buildings near the camera are left out of the main view
   *  (src/render/occlusion.ts; they still cast shadows). The generation workers send each building chunk's walls
   *  (src/gen/occluders.ts, some tens of kB a chunk, held in the worker); a worker of its own (wasm/accra-vis, 29 kB)
   *  draws those within this range (m) into a 512 x 256 depth buffer and tests every streamed city mesh's box against
   *  it, each frame with no request in flight; the page sends a matrix and flags the hidden objects. Nothing is asked
   *  above 100 m. Measured 8 Nov 2026 at street level on High: 29% of the main pass's draws and 18% of its triangles
   *  were wholly hidden (docs/worklog/culling-session.md). 0 = off: no worker, no occluders made, nothing a frame */
  occlusion: number;
  /** The core's list of everything drawn and who sees it (src/core/scene, wasm/accra-core; docs/core parts 1 and 2): every thing in the scene, whatever it is called and wherever it hangs,
   *  boxed once in squares of this side (m), and left out of the main view where none of its squares is in the picture or all are behind walls (`occlusion`, which then judges all of them, not
   *  fifteen names). 0 = off: nothing patched, nothing a frame, the old lists. On the page 0.04 ms a frame
   *  (Low, Medium), 0.17 (High's streets), 0.24 to 0.29 (Ultra), 0.42 (High in the mall, 4,300 things); against the old lists, 30 Dec 2026: High 0.35 to 0.8 ms a frame less, Ultra 0.5 to 0.6,
   *  Medium and Low level (docs/worklog/core-session.md) */
  seen: number;
  /** The near plane follows the height above whatever is under the camera (roofs, roof decks, bridge and flyover decks,
   *  landmarks), not the terrain alone (src/main.ts; Kobina's roof tanks were cut by a 2 m near plane on a 30 m roof,
   *  11 Dec 2026). The generation workers send with each building, roof parts, road, bridge and landmark result the top
   *  of its flat surfaces by 8 m cell (src/gen/tops.ts: a pass over the result's triangles in the worker; a byte a
   *  cell, 3.8 kB a chunk with anything standing off the ground, none for the rest); the page reads at most 2 x 2 cells
   *  of a handful of grids round the camera a frame (src/render/surfaceTops.ts). The same on every preset: it is a
   *  correction, not detail. false = the terrain alone, as before: nothing made, nothing read */
  nearTops: boolean;
  /** The sun's shadow pass leaves out the casters whose shadow cannot fall in the view (their sphere swept along the
   *  sun to the ground misses the view widened by Quality.viewCull's margin): a test a caster when the view changes
   *  (src/render/lighting chooseCasters), a flag a skipped caster a frame (src/render/mainCull.ts). three's own test
   *  against each cascade's box stays. Only where there are shadows (High, Ultra); false = every caster in a cascade
   *  drawn into it, as before */
  shadowCull: boolean;
  /** Out of each of the sun's cascades are left the casters none of whose shadow there can be seen (docs/core part 3b; with the core's list, `seen`): every box of a caster is followed down the
   *  light to the ground, and what falls behind walls, outside the picture or where another cascade is read shades nothing (wasm/accra-vis shade, in the occlusion's worker with its walls).
   *  Where the answer no longer holds (the eye went or turned farther than it was asked for) all are drawn. Only where there are shadows (High, Ultra). false = none left out so, nothing asked.
   *  Measured 30 Dec 2026 (without traffic, with -> without): High, street 11.69 -> 12.02 ms, 274 -> 390 draws, 2.28 -> 3.73 M triangles; Makola 11.28 -> 11.91 ms, 390 -> 523, 2.40 -> 3.65 M;
   *  Ultra, street 17.69 -> 18.71 ms, 332 -> 462, 3.54 -> 5.01 M. The page pays 0.01 ms a frame, the worker the walk down the light */
  shadeSeen: boolean;
  /** Local lights (the light system, Kobina 9 Dec 2026: "these lights should work like real light"; src/render/lights,
   *  wasm/accra-lights): the street lamps (the utility poles' too), the signals' lit lenses, the vehicles' head, tail and
   *  brake lamps and the editor's placed lights light every lit material through its own BRDF (colour, normal,
   *  roughness, clearcoat), as real point and spot lights (the shops' and lobbies' spill is still the night pass's). At most this many at once: chosen each frame on the main thread (wasm,
   *  one call) from those within `lightsRadius` m by how much of the view each can light, sorted into 16 x 9 screen tiles
   *  and 64 depth bins, uploaded as one 10.8 kB uniform block; a pixel walks only the lights that reach it. Cost scales
   *  with the lights touching each pixel at night, not with the city; by day only the placed lights that shine by day.
   *  Cost (10 Dec 2026, M3 Pro, 1920x1080, uncapped, lights on against off, paired in rounds): Medium at night +1.7 ms at
   *  a signalled junction, +1.4 on the Ring Road, +0.6 under a lamp, about nothing by day; most of it the light loop
   *  per pixel, the vehicles' lamps the larger share (lightsMergeAt 0 takes about 0.45 ms off the junction). High: not
   *  yet measured cleanly (the machine's load moved the reference pose 8 to 12 ms a run); the morning's run, before the
   *  per-pixel cap and the shorter lamps, gave +0.9 to +1.7. docs/worklog/lights-session.md. 0 = off: no shader
   *  change, no wasm, nothing a frame */
  lights: number;
  /** how far from the camera (m) a local light is used at most (its light fades out over the last fifth; beyond it the
   *  painted night light and the lamps' own glow carry the street) */
  lightsRadius: number;
  /** about how many local lights a pixel runs the material's whole sums for (its shine with them), about 0.5 ms each on High where
   *  twelve lamps fill the view: a light gets them when its share of the pixel's light passes 1 / this, faded in to twice that. Every
   *  light that reaches the pixel gives it its plain light whatever this is, so more of them in one place leave no edge (27 Dec 2026; until
   *  then those past the count were left out whole, a hard line). Sent in the lights' block each frame (no shader compiled to change it) */
  lightsPerPixel: number;
  /** beyond this (m) from the camera a vehicle's two head lamps are one local light between them carrying both lamps'
   *  light (src/npc/headlights.ts): on the road they cannot be told apart from there, and each light is a pass of the
   *  beam's sums over every pixel it reaches. 0 = always one: where the beams in the air do not show the two lamps
   *  apart (Medium), the vehicles' lamps' cost about halves. Costs nothing itself */
  lightsMergeAt: number;
  /** how far the vehicles' head lamps light, as a share of each look's length (src/npc/headlights.ts; 1 = as the car
   *  editor set it, 30 m by default). A knob, 1 on every preset: on Medium at night 0.75 (22.5 m, the beams ending a
   *  little nearer, the cars close up unchanged) saved 0.1 ms or nothing, within the noise of four paired runs, and 0.5
   *  lost the road ahead of the car in the chase view (10 Dec 2026, docs/worklog/lights-session.md). The lights' cost is
   *  the pixels within their reach, whatever lights them: a flat beam profile saved nothing measurable either */
  lightsBeamReach: number;
  /** The placed lights' shapes (tubes, panels, discs, street lamps' throw), what stops their light, how they burn, and their lit faces
   *  (src/render/lights/doc.ts, gameLights.ts): 4 kB more in the lights' block, and a branch a light a pixel. Off: a placed light is not drawn.
   *  Cost measured in docs/worklog/placeable-lights-session.md */
  lightShapes: boolean;
  /** Where `lights` is 0, how many placed lights still show their glow and their lit face, casting no light (Low: Kobina, 27 Dec
   *  2026, "the glow at the lamp only"). src/render/lights) */
  lightsGlow: number;
  /** Placed lights that may throw a shadow at once (src/render/lights/shadowPool.ts): those that light the most of the view. A
   *  spot, a panel or a disc is one 512 px view, a bulb or a tube six; what stands still is drawn once and kept. 0 = none, no
   *  atlas, no sampler in any shader. The playground alone, as above */
  lightShadows: number;
  /** The light a room's lamps bounce off its walls (src/render/lights/bounce.ts, wasm/accra-bounce; docs/research/room-light): 0 none; 1 one colour a
   *  room, no texture (Medium); 2 points `bounceSpacing` apart (m), four reads of a small 3D texture a pixel in a room. Traced once in a worker, never
   *  in a frame; outdoors a branch. In a room +0.3 ms Medium, +0.5 High and Ultra, 0.1 outside it (1600x900, M3 Pro)
   *  (docs/worklog/room-light-session.md) */
  bounce: number;
  /** Chale City Mall's inside in the city (src/mall/city.ts): 1 fetched when one has been within 250 m of it for a second, drawn within 60 m of a way in, let go past 480 m; 0 nothing of it, its
   *  ways out stay dark glass. What it costs is in docs/worklog/mall-session.md; where no open air is in sight from its floor the city outside is not drawn */
  mall: number;
  /** Shops of the mall drawn whole at once (src/mall/fitout.ts), the nearest within 12 m; the others in 35 m are plain forms, past that a picture. 0: the rooms
   *  stand empty. About 300 to 400 thousand triangles a whole shop in view */
  mallShops: number;
  /** Its shops from so many metres off are one picture in each window with how deep things in it stand (src/mall/panes.ts), the eye's ray followed into it in so many steps: two triangles
   *  a window and one draw for all of them. Nearer than that and not whole (`mallShops`): plain forms. 18 MB of GPU memory. From 36 m: nearer, a picture
   *  showed the wrong things from the side (seen from 18 and 26 m, 30 Dec 2026), for 0 to 0.4 ms */
  mallPanes: readonly [from: number, steps: number];
  /** The picture of all the mall's goods (public/textures/mall_goods*.ktx2, src/mall/goodsMaterial.ts): pixels a side, 4096 or 2048 (44 MB or 11 MB of GPU memory) */
  mallGoods: number;
  /** The drinks on its nearest shelves are the city's real bottles (src/mall/drinks.ts; `drinks`, `drinksReal`), dealt a row at a time: within this many metres,
   *  so many at most, seen through to their far side within so many. The rest are painted rows. Drawn depth first in the shop (one more draw a kind, no colour),
   *  so what is behind glass is shaded once: 7.9 to 6.8 ms at the supermarket's fridges on High. [0, 0, 0]: all painted */
  mallDrinks: [reach: number, most: number, real: number];
  /** What the mall's glass and metal show of it (src/mall/shine.ts): 0 nothing, 1 the glass and the frames, 95 pictures 64 pixels a side, two reads of an array a pixel of them (2.1 MB), 2 the floor and
   *  tiles too, 128 a side, three to six reads (8.3 MB, a file of 6.2 MB). The pictures are a file; nothing is drawn for them at run time */
  mallShine: number;
  /** The cinema's films (src/mall/cinema.ts): each a video of 1 to 3 MB (960 x 402, 24 pictures a second) loaded only when one walks into its hall, sent to the GPU as it
   *  plays (1.5 MB a picture), nothing outside the halls. 0 the film alone, 1 its light on the seats and the walls too (one soft light worked out a pixel, in a hall only) */
  mallFilm: number;
  /** Chale City Mall's whole racks (src/mall/racks.ts): metres within which a rack's goods are drawn as they are made (bottles 2.5 times as far: racks.rs HOLD), and
   *  how high the pictures of them are past that (pixels: 208 or 416; 0: no pictures, every rack in an open shop as made). What a rack stands in is geometry at any
   *  distance; goods in pictures are 8 triangles a rack, one draw for all. High, 1080p: 1,149 racks of pictures 0.5 ms; every rack as made, 3 ms more. */
  mallRacks: [near: number, high: number];
  /** The mall's outside models (beds, cookers, clothes, shoes: src/mall/home.ts), what of their baked look is read: 0 the colour alone at half size and the lighter level at every distance (14 MB of GPU
   *  memory), 1 with the normals and the shine at half size (28 MB), 2 whole (89 MB). Its cost a frame is in docs/worklog/mall-session.md. */
  mallFit: number;
  /** the depth of the mall's tiles, paving blocks and slats, close to (src/mall/relief.ts): 0 none, 1 their slopes and dark joints, more: that many steps of a march
   *  through it too. Only on faces with a joint, within 9 m; the stacked stone goes by `thatch`, `thatchRelief` */
  mallRelief: number;
  /** The airliners on the stands (src/airport/plane.ts): metres within which one sees into them through their glass and the open door (it is never less than aboard), how wide the airline's picture is (px; 1,024: 2.4 MB of
   *  GPU memory, 4,096: 38 MB an airline), the sun's patches through the cabin's windows (worked out a pixel, aboard on the sunny side), and from where on their middle and far levels are drawn (m) */
  plane: readonly [see: number, art: number, sun: number, mid: number, far: number];
  /** The jets at Kotoka in the city (src/airport/cityJets.ts): from how near the airport they are fetched and drawn (m; 0 none, and nothing fetched), the widest an airline's picture is there (px). The same
   *  jets fly the same way on every preset; how finely one is drawn is `plane`'s. A jet is 3 draws, its inside 6 more when one is near it or aboard */
  jets: readonly [near: number, art: number];
  /** The airport's inside (src/airport/hall.ts), how finely its many small things are made: 0 to 3 (the check-in hall: 1.6, 2.6, 3.6 and 5.0 hundred thousand triangles in all, in 22 draws). Its polish and
   *  its reflections go by `mallShine`, its light by `bounce` */
  airport: number;
  /** Its floor's mirror (src/airport/floorMirror.ts): the share of the picture's height the hall is drawn at once more, from under the floor; 0 none, and none drawn while nothing moves or no floor is seen */
  airportMirror: number;
  /** Its security cameras (src/airport/cams.ts): how high each one's picture is (px) and every how many frames one of them is taken again, in turn; only while a screen that shows them is in view */
  airportCams: readonly [high: number, every: number];
  /** the food court's plants (src/mall/green.ts): from 0.6 its seven clipped figs as Eden Tree grew them (about 5,000 triangles each), under it their middle level (2,400); and the share of
   *  the hedges' leaves, each larger the fewer; 0 none. Seven draws, 0.9 MB to fetch, 3 MB of pictures */
  mallGreen: number;
  /** What goes on being heard in the mall at once (src/mall/sound.ts: people, the food court, air conditioning, fridges, tills, fryers, popcorn), the loudest first; 0 no
   *  sound of its own. One call to the core a frame; the audio is the browser's own thread. Its recordings (2.2 MB, 23 MB decoded) are fetched when one first walks in, never before flying */
  mallSounds: number;
  bounceSpacing: number;
  /** The placed lights' lamps (src/render/lights/fittings.ts: bulbs, battens, ceiling lights, pendants, floods and their poles): how many metres off a
   *  metre of lamp is still drawn (0: none are), and how many parts at most (a lamp is one or two). Cost measured in docs/worklog/placeable-lights-session.md */
  lampReach: number;
  lampsDrawn: number;
  /** at most this many of them drawn again in one frame, as things move by them */
  lightShadowDraws: number;
  /** the shine of a tube, a panel or a disc drawn in its shape, not as a point's (a tube in a puddle is a line): the
   *  material's sums run twice for each shaped light on a pixel. Cost measured in docs/worklog/placeable-lights-session.md */
  lightShine: boolean;
}

const PRESETS: Record<PresetName, Quality> = {
  low: {
    preset: 'low', cloudLayer: 0.35, cloudShade: 128, skyBox: 384, pixelRatioCap: 1.5, frameHold: 1, cameraShake: 1, photoReach: 30, scaleFloor: 0.75, minLoadRadius: 1800, maxLoadRadius: 3200, workers: 2, nightTexWidth: 1536, nightWindow: 512,
    terrain: 'cdlod', terrainRatio: 128, terrainFine: 48, terrainRings: 6, macroHalf: true, macroFmt: 'ktx2', splatFar: 300, splat: 'blend', texAniso: 4,
    uploadMB: 1, maxNewMeshesPerFrame: 2, stageRateMB: 12, antialias: true,
    roadRadius: 1200, roadMaxAgl: 1200, lod0Radius: 260, roadTex: 'etc1s', m5: false, hero: false, heroRoutes: false, fuel: false, forecourt: [0, 25, 90], murals: false, heroDetailR: 250, heroPack: true, facadeGlass: 0, facadeRelief: 0, roofKit: 0, roofDepth: 0, roofShadow: 0, roofParts: 0, secretRoofs: 0, roofTanks: 0, yardTanks: 0, acUnits: 0, leaves: 400, leafReach: 14, leafAir: 30, leafFar: 50, leafSheet: 0, leafTex: 1, leafTrees: 1, animals: 12, animalReach: 60, animalDetail: 0.55, animalTex: 2, animalShadow: 2, animalRiders: 4, wasteBins: 0, binBugs: 0, trade: 140, tradeNear: 0, tradeNearCap: 0, tradeLong: 350, barLife: 1, tradeClose: 0, drinks: 12, drinksReal: 0, drinksMost: 420, hawkers: 4, tradePeople: 60, shopRoom: 0, adStands: 40, adPictures: 256, masts: 30, mastRelief: 0, grid: 25, gridMid: 300, gridFar: 2500, gridWires: 400, aerials: 0, yardPlants: 0.6, yardShrubs: false, yardPots: 0, openings: 0, balconies: 0, balconyFine: 0, porches: 0, carports: 0,
    light: false, shadowCascades: 1, shadowRes: 1024, shadowFar: 400, shadowProps: false, ao: 0, aoSamples: 16, probeRes: 0, carMirror: 0, carWear: 0, ssr: false, bloom: false, aa: 'fxaa', sky: 'off', skyScale: 0.75,
    ocean: 0, oceanScale: 0.5, waterEnv: 0, waterEnvOn: false, godRays: 0, surf: 1, seaLod: 0, seaPlain: 0, seaWorker: 0, seaHide: 0, hulls: 3, wakes: 2, wakeSpray: 768,
    plainUnder: 9, lakeThings: 0, seaLife: 26, seaLifeCap: 0, fish: 90, fishPictures: 256, fishLod: 0.35, seaAmbient: 1, seaChase: 0, plankton: 0,
    ballast: [0, 0, 0], trainLevels: [0, 12, 150, 1500], stationPeople: 0.8, passengers: 16, trainDesk: [3, 14, 0.5], trainSaloon: [4, 1.5, 5, 14, 0], railSide: [12, 250], station: 700, heroHouse: [90, 24, 20, 0, 900, 0], roadWear: 0, grade: true, signalRadius: 260, streetPoles: 0, roadSigns: 0, signFaces: 0, retro: 0, rampSigns: true, busShelters: 0, gates: 0, gateFar: 0, gateDetail: 0, wallStyles: 0, wallPiers: 0, wallSpikes: 0, plainWalls: 0, openNear: 260, wireMesh: 0, fences: 120, fractureBodies: 6, fractureRubble: 8, fractureRough: 0, crackMin: 0.0006, shopGates: 0, shopGateFar: 0, dirtRelief: 0, dirtReliefFar: 0, groundDetail: 0, gullyDepth: 1, drainCover: 0, fade: 0.75, antiTile: 1, crackNet: 1, concrete: 0, stone: 0, stoneRelief: 0, stoneReliefFar: 0, sandKinds: 1, sandSparkle: 0, sandRelief: 0, shorePrints: 8, shoreSand: 0, shoreSplash: 128, shoreWater: 16, shoreRain: 0, shoreDrops: 150, shoreCloud: 12, rainWet: 1, shoreLitter: 0, floodBodies: 2, barTex: 512, barKit: 0, eye: 1.4, thatch: 512, thatchRelief: 0, thatchFar: 0, flags: 0, flagTex: 256, fountains: 0, riverLife: 0, riverLifeCap: 0, riverFish: 0, riverTrash: 0, riverTrashLod: 0, riverTrashJump: 0, bridgePaths: true, drawnRoads: 1, drawnLook: true, placedAssets: 800, kitTex: 1, assetLods: 0.5, craftShade: 99, underwater: false, bedRelief: 0, buoyHz: 0, fx: 12, fxRange: 600, sounds: 4, engineVoices: 3, engineReach: 70, sfxVoices: 4, splashSounds: 6, hearing: 1, rain: 1500, rainLook: 1500, powerLines: 600, powerNear: 0, trains: 1500, track: 0, trackNear: 0, trackMid: 0, trackFar: 0, railCrossings: 1, flagmen: 0, flagmanRange: 120, flagmanFinest: 2, humanPool: 2, humanRigPool: 1, drains: 250, stormDrains: 700, stormRiver: 0, stormTrash: 0, stormTrashSteps: 0, stormTrashHz: 0, hedges: 200, hedgeCards: 0, tunnels: true, medians: true,
    grass: 1, grassCanopy: 1, grassBlades: 0, grassBladeR: 0, grassCover: 0, grassPlants: 0, grassPlumes: 0, grassPress: 0, grassStand: 0, grassTurf: 256, grassMown: 0, roadGrass: 1, veg: true, vegRadius: 1200, vegCardPx: 0, vegCrownPx: 0, vegMinPx: 3, vegCardMax: 0, vegCrownMax: 0, vegDensity: 0.5, vegShadowR: 0, vegShadowMax: 0, vegWind: false, vegClod: true, vegSides: true, vegCanopy: 0, vegSelfShade: true, vegPrepass: 0, vegImpostor: 2, vegImpostorPx: 1e5, vegHide: 0, shrubPx: 0, shrubMax: 0, shrubFarPx: 0, shrubFarMax: 0, shrubTexPx: 0, shrubFarLeaves: true,
    beachRides: 2, traffic: 120, trafficRadius: 450, people: 60, peopleRadius: 140, birds: 40, lifeDetail: 0, peopleBuilt: 2, peopleOwn: 2, humanPeople: 8, humanClose: 0, lifeFull: 0, lifeNear: 0, humanFaces: 0, humanCloth: 0, humanLadder: [0, 0, 4, 52, 520], humanLineScale: 1, humanGpuSkin: true, humanGpuSkinNear: true, humanSharedFar: 2, humanMapLevels: true, humanHairKeep: 0, humanSmallShadows: 2, humanShadowTwins: true, humanFarBatch: 0, ownPeople: [12, 60], lifeClose: 0, playerModel: 1, heroSweat: 1, heroHands: true, heroPools: 0, heroCloth: 1, faceShapes: 1, hairCards: 8, hairFull: 0, lifeShadows: 0, flowRadius: 1500, lifeArt: false, lifeWheels: false, lifeGloss: 0, lifeLamps: 0, lifePanels: 0, lifeTread: false, lifeGlass: 0, carInside: [1024, 0, 0, 1, 0], lifeDriver: 0, lifeDriverSteer: false, lifeFingers: false, lifeCars: 2, lifeCarOuter: 0, lifePolice: true, lifeMotos: true,
    lifeHeadlights: 0, lifeHeadlightMax: 0, lifeBeams: 0, lifeHeadlightRes: 1,
    game: 0, gameTraffic: 1, gameRage: 1, tyreMarks: 512, tyreSmoke: 24, gameShards: 128, gameBlood: 8, gameFire: 1, radioPassing: 0, services: 160, gameShadows: 1, gameMoves: 1, angling: 1, heldMarks: 12, matter: 1,
    minimap: 1, minimapHz: 30, instruments: [20, 8, 1], bigMap: 1,
    viewCull: 10, lifeCull: 2,
    occlusion: 400, seen: 64, nearTops: true,
    shadowCull: false, shadeSeen: false,
    lightShapes: true, mall: 1, plane: [9, 1024, 0, 22, 70], jets: [700, 1024], airport: 0, airportMirror: 0, airportCams: [90, 8], mallShops: 2, mallPanes: [36, 4], mallGoods: 2048, mallDrinks: [3.5, 260, 0], mallShine: 0, mallFilm: 0, mallRacks: [2.4, 208], mallFit: 0, mallRelief: 0, mallGreen: 0.45, mallSounds: 3, bounce: 0, bounceSpacing: 1, lampReach: 90, lampsDrawn: 96, lightsGlow: 24, lightShadows: 0, lightShadowDraws: 0, lightShine: false, lights: 0, lightsRadius: 0, lightsPerPixel: 0, lightsMergeAt: 0, lightsBeamReach: 1,
  },
  medium: {
    preset: 'medium', cloudLayer: 0.5, cloudShade: 192, skyBox: 512, pixelRatioCap: 1.5, frameHold: 1, cameraShake: 1, photoReach: 30, scaleFloor: 0.85, minLoadRadius: 2000, maxLoadRadius: 4500, workers: 3, nightTexWidth: 2048, nightWindow: 768,
    terrain: 'cdlod', terrainRatio: 128, terrainFine: 96, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 400, splat: 'blend', texAniso: 4,
    uploadMB: 2, maxNewMeshesPerFrame: 4, stageRateMB: 12, antialias: true,
    roadRadius: 1800, roadMaxAgl: 1500, lod0Radius: 350, roadTex: 'etc1s', m5: false, hero: false, heroRoutes: false, fuel: false, forecourt: [10, 45, 150], murals: false, heroDetailR: 300, heroPack: true, facadeGlass: 0, facadeRelief: 0, roofKit: 0, roofDepth: 0, roofShadow: 0, roofParts: 0, secretRoofs: 0, roofTanks: 0, yardTanks: 0, acUnits: 0, leaves: 1000, leafReach: 20, leafAir: 60, leafFar: 70, leafSheet: 0, leafTex: 1, leafTrees: 1, animals: 24, animalReach: 100, animalDetail: 0.75, animalTex: 1, animalShadow: 3, animalRiders: 8, wasteBins: 0, binBugs: 0, trade: 200, tradeNear: 0, tradeNearCap: 0, tradeLong: 500, barLife: 2, tradeClose: 0, drinks: 18, drinksReal: 0, drinksMost: 640, hawkers: 8, tradePeople: 140, shopRoom: 0, adStands: 80, adPictures: 512, masts: 45, mastRelief: 0, grid: 45, gridMid: 450, gridFar: 4000, gridWires: 600, aerials: 0, yardPlants: 1, yardShrubs: true, yardPots: 0, openings: 0, balconies: 0, balconyFine: 0, porches: 0, carports: 0,
    light: false, shadowCascades: 2, shadowRes: 2048, shadowFar: 800, shadowProps: false, ao: 1, aoSamples: 16, probeRes: 0, carMirror: 0, carWear: 1, ssr: false, bloom: true, aa: 'fxaa', sky: 'off', skyScale: 0.75,
    ocean: 0, oceanScale: 0.5, waterEnv: 0, waterEnvOn: false, godRays: 0, surf: 1, seaLod: 0, seaPlain: 0, seaWorker: 0, seaHide: 0, hulls: 4, wakes: 3, wakeSpray: 1536,
    plainUnder: 11, lakeThings: 0, seaLife: 40, seaLifeCap: 0, fish: 220, fishPictures: 512, fishLod: 0.55, seaAmbient: 1, seaChase: 0, plankton: 0,
    ballast: [0, 0, 0], trainLevels: [0, 25, 180, 2500], stationPeople: 0.8, passengers: 24, trainDesk: [4, 20, 0.5], trainSaloon: [5, 2, 7, 28, 0], railSide: [25, 450], station: 1100, heroHouse: [160, 35, 28, 10, 1600, 384], roadWear: 0, grade: true, signalRadius: 350, streetPoles: 0, roadSigns: 0, signFaces: 0, retro: 0, rampSigns: true, busShelters: 0, gates: 0, gateFar: 0, gateDetail: 0, wallStyles: 0, wallPiers: 0, wallSpikes: 0, plainWalls: 0, openNear: 350, wireMesh: 0, fences: 200, fractureBodies: 12, fractureRubble: 16, fractureRough: 0.06, crackMin: 0.0003, shopGates: 0, shopGateFar: 0, dirtRelief: 0, dirtReliefFar: 0, groundDetail: 1, gullyDepth: 1, drainCover: 0, fade: 0.9, antiTile: 1, crackNet: 1, concrete: 0, stone: 0, stoneRelief: 0, stoneReliefFar: 0, sandKinds: 1, sandSparkle: 8, sandRelief: 4, shorePrints: 24, shoreSand: 1, shoreSplash: 400, shoreWater: 48, shoreRain: 150, shoreDrops: 400, shoreCloud: 32, rainWet: 1, shoreLitter: 16, floodBodies: 4, barTex: 768, barKit: 0, eye: 1.4, thatch: 512, thatchRelief: 0, thatchFar: 0, flags: 0, flagTex: 256, fountains: 0, riverLife: 0, riverLifeCap: 0, riverFish: 0, riverTrash: 0, riverTrashLod: 0, riverTrashJump: 0, bridgePaths: true, drawnRoads: 2, drawnLook: true, placedAssets: 1200, kitTex: 2, assetLods: 0.7, craftShade: 99, underwater: false, bedRelief: 0, buoyHz: 0, fx: 20, fxRange: 900, sounds: 6, engineVoices: 5, engineReach: 90, sfxVoices: 6, splashSounds: 10, hearing: 1, rain: 3000, rainLook: 3500, powerLines: 900, powerNear: 0, trains: 2500, track: 0, trackNear: 0, trackMid: 0, trackFar: 0, railCrossings: 1, flagmen: 0, flagmanRange: 160, flagmanFinest: 2, humanPool: 2, humanRigPool: 1, drains: 400, stormDrains: 1100, stormRiver: 0, stormTrash: 0, stormTrashSteps: 0, stormTrashHz: 0, hedges: 300, hedgeCards: 0, tunnels: true, medians: true,
    grass: 1, grassCanopy: 1, grassBlades: 0, grassBladeR: 0, grassCover: 0, grassPlants: 0, grassPlumes: 0, grassPress: 0, grassStand: 0, grassTurf: 512, grassMown: 0, roadGrass: 1, veg: true, vegRadius: 1800, vegCardPx: 0, vegCrownPx: 14, vegMinPx: 2.5, vegCardMax: 0, vegCrownMax: 450, vegDensity: 0.75, vegShadowR: 0, vegShadowMax: 0, vegWind: true, vegClod: true, vegSides: true, vegCanopy: 1, vegSelfShade: true, vegPrepass: 1, vegImpostor: 1, vegImpostorPx: 22, vegHide: 0, shrubPx: 70, shrubMax: 40, shrubFarPx: 18, shrubFarMax: 450, shrubTexPx: 128, shrubFarLeaves: true,
    beachRides: 4, traffic: 220, trafficRadius: 600, people: 150, peopleRadius: 200, birds: 90, lifeDetail: 1, peopleBuilt: 4, peopleOwn: 3, humanPeople: 12, humanClose: 0, lifeFull: 0, lifeNear: 0, humanFaces: 1, humanCloth: 0, humanLadder: [0, 2, 8, 104, 800], humanLineScale: 1, humanGpuSkin: true, humanGpuSkinNear: true, humanSharedFar: 2, humanMapLevels: true, humanHairKeep: 0, humanSmallShadows: 2, humanShadowTwins: true, humanFarBatch: 0, ownPeople: [24, 90], lifeClose: 0, playerModel: 1, heroSweat: 2, heroHands: true, heroPools: 0, heroCloth: 1, faceShapes: 2, hairCards: 15, hairFull: 0, lifeShadows: 1, flowRadius: 2500, lifeArt: true, lifeWheels: true, lifeGloss: 0, lifeLamps: 1, lifePanels: 0, lifeTread: false, lifeGlass: 0, carInside: [1024, 1, 0, 1, 0], lifeDriver: 0, lifeDriverSteer: false, lifeFingers: false, lifeCars: 2, lifeCarOuter: 0, lifePolice: true, lifeMotos: true,
    lifeHeadlights: 50, lifeHeadlightMax: 4, lifeBeams: 0, lifeHeadlightRes: 1,
    game: 0, gameTraffic: 1, gameRage: 1, tyreMarks: 1024, tyreSmoke: 48, gameShards: 256, gameBlood: 12, gameFire: 2, radioPassing: 14, services: 260, gameShadows: 2, gameMoves: 1, angling: 1, heldMarks: 24, matter: 2,
    minimap: 1.5, minimapHz: 60, instruments: [30, 12, 1.25], bigMap: 1,
    viewCull: 10, lifeCull: 2,
    occlusion: 500, seen: 64, nearTops: true,
    shadowCull: false, shadeSeen: false,
    lightShapes: true, mall: 1, plane: [24, 2048, 1, 30, 100], jets: [1100, 1024], airport: 1, airportMirror: 0, airportCams: [120, 4], mallShops: 4, mallPanes: [36, 8], mallGoods: 2048, mallDrinks: [5, 420, 0], mallShine: 1, mallFilm: 1, mallRacks: [3, 208], mallFit: 1, mallRelief: 1, mallGreen: 0.7, mallSounds: 5, bounce: 1, bounceSpacing: 1, lampReach: 160, lampsDrawn: 160, lightsGlow: 0, lightShadows: 0, lightShadowDraws: 0, lightShine: false, lights: 32, lightsRadius: 70, lightsPerPixel: 4, lightsMergeAt: 0, lightsBeamReach: 1,
  },
  high: {
    preset: 'high', cloudLayer: 0.5, cloudShade: 256, skyBox: 768, pixelRatioCap: 1.75, frameHold: 1, cameraShake: 1, photoReach: 40, scaleFloor: 1, minLoadRadius: 2300, maxLoadRadius: 6000, workers: 4, nightTexWidth: 3072, nightWindow: 1536,
    terrain: 'cdlod', terrainRatio: 128, terrainFine: 128, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 500, splat: 'blend', texAniso: 4,
    uploadMB: 3, maxNewMeshesPerFrame: 6, stageRateMB: 12, antialias: true,
    roadRadius: 2400, roadMaxAgl: 1800, lod0Radius: 450, roadTex: 'etc1s', m5: true, hero: true, heroRoutes: true, fuel: true, forecourt: [22, 70, 260], murals: true, heroDetailR: 450, heroPack: true, facadeGlass: 2, facadeRelief: 60, roofKit: 1, roofDepth: 20, roofShadow: 0, roofParts: 150, secretRoofs: 1, roofTanks: 150, yardTanks: 0.85, acUnits: 15, leaves: 2200, leafReach: 28, leafAir: 120, leafFar: 100, leafSheet: 1, leafTex: 0, leafTrees: 1, animals: 48, animalReach: 160, animalDetail: 1, animalTex: 0, animalShadow: 3, animalRiders: 16, wasteBins: 18, binBugs: 16, trade: 280, tradeNear: 28, tradeNearCap: 60, tradeLong: 800, barLife: 2, tradeClose: 9, drinks: 28, drinksReal: 9, drinksMost: 1100, hawkers: 14, tradePeople: 260, shopRoom: 2, adStands: 150, adPictures: 1024, masts: 70, mastRelief: 12, grid: 80, gridMid: 700, gridFar: 7000, gridWires: 900, aerials: 25, yardPlants: 1, yardShrubs: true, yardPots: 300, openings: 1, balconies: 250, balconyFine: 60, porches: 1, carports: 0,
    light: true, shadowCascades: 3, shadowRes: 2048, shadowFar: 1200, shadowProps: true, ao: 1, aoSamples: 16, probeRes: 256, carMirror: 256, carWear: 2, ssr: false, bloom: true, aa: 'fxaa', sky: 'medium', skyScale: 0.75,
    ocean: 2, oceanScale: 0.75, waterEnv: 16, waterEnvOn: false, godRays: 8, surf: 2, seaLod: 12, seaPlain: 1, seaWorker: 1, seaHide: 1, hulls: 8, wakes: 4, wakeSpray: 4096,
    plainUnder: 11, lakeThings: 1, seaLife: 60, seaLifeCap: 8000, fish: 700, fishPictures: 512, fishLod: 1, seaAmbient: 1, seaChase: 1, plankton: 1500,
    ballast: [8, 12, 12], trainLevels: [18, 55, 220, 4000], stationPeople: 0.5, passengers: 28, trainDesk: [6, 35, 1], trainSaloon: [7, 3, 9, 58, 1], railSide: [50, 900], station: 2200, heroHouse: [280, 60, 45, 18, 3000, 768], roadWear: 1, grade: true, signalRadius: 450, streetPoles: 140, roadSigns: 70, signFaces: 10, retro: 1, rampSigns: true, busShelters: 150, gates: 120, gateFar: 300, gateDetail: 40, wallStyles: 1, wallPiers: 1, wallSpikes: 60, plainWalls: 0, openNear: 0, wireMesh: 300, fences: 0, fractureBodies: 20, fractureRubble: 24, fractureRough: 0.04, crackMin: 0.00015, shopGates: 80, shopGateFar: 200, dirtRelief: 2, dirtReliefFar: 25, groundDetail: 2, gullyDepth: 1, drainCover: 1, fade: 1, antiTile: 1, crackNet: 1, concrete: 1, stone: 0, stoneRelief: 0, stoneReliefFar: 0, sandKinds: 1, sandSparkle: 14, sandRelief: 10, shorePrints: 64, shoreSand: 3, shoreSplash: 1500, shoreWater: 96, shoreRain: 400, shoreDrops: 900, shoreCloud: 64, rainWet: 2, shoreLitter: 28, floodBodies: 6, barTex: 1024, barKit: 70, eye: 2.8, thatch: 1024, thatchRelief: 8, thatchFar: 14, flags: 1, flagTex: 512, fountains: 1, riverLife: 180, riverLifeCap: 10000, riverFish: 300, riverTrash: 1, riverTrashLod: 4, riverTrashJump: 0.5, bridgePaths: true, drawnRoads: 2, drawnLook: true, placedAssets: 1800, kitTex: 2, assetLods: 1, craftShade: 1.25, underwater: true, bedRelief: 1, buoyHz: 20, fx: 32, fxRange: 1300, sounds: 8, engineVoices: 8, engineReach: 120, sfxVoices: 10, splashSounds: 16, hearing: 2, rain: 6000, rainLook: 7000, powerLines: 1300, powerNear: 110, trains: 4000, track: 1, trackNear: 40, trackMid: 150, trackFar: 250, railCrossings: 1, flagmen: 0, flagmanRange: 220, flagmanFinest: 1, humanPool: 3, humanRigPool: 1, drains: 700, stormDrains: 1800, stormRiver: 1, stormTrash: 600, stormTrashSteps: 2, stormTrashHz: 30, hedges: 450, hedgeCards: 70, tunnels: true, medians: true,
    grass: 2, grassCanopy: 2, grassBlades: 1200, grassBladeR: 350, grassCover: 4, grassPlants: 30, grassPlumes: 1.2, grassPress: 64, grassStand: 2, grassTurf: 512, grassMown: 16000, roadGrass: 2, veg: true, vegRadius: 2600, vegCardPx: 110, vegCrownPx: 10, vegMinPx: 2, vegCardMax: 60, vegCrownMax: 600, vegDensity: 1, vegShadowR: 140, vegShadowMax: 400, vegWind: true, vegClod: true, vegSides: true, vegCanopy: 1, vegSelfShade: true, vegPrepass: 2, vegImpostor: 2, vegImpostorPx: 22, vegHide: 0, shrubPx: 50, shrubMax: 120, shrubFarPx: 13, shrubFarMax: 1200, shrubTexPx: 256, shrubFarLeaves: true,
    beachRides: 6, traffic: 380, trafficRadius: 800, people: 320, peopleRadius: 280, birds: 180, lifeDetail: 2, peopleBuilt: 0, peopleOwn: 4, humanPeople: 16, humanClose: 1, lifeFull: 8, lifeNear: 44, humanFaces: 1, humanCloth: 1, humanLadder: [1, 8, 20, 160, 1300], humanLineScale: 1, humanGpuSkin: true, humanGpuSkinNear: true, humanSharedFar: 2, humanMapLevels: true, humanHairKeep: 64, humanSmallShadows: 2, humanShadowTwins: true, humanFarBatch: 0, ownPeople: [40, 130], lifeClose: 5, playerModel: 2, heroSweat: 2, heroHands: true, heroPools: 8, heroCloth: 1, faceShapes: 2, hairCards: 25, hairFull: 4, lifeShadows: 2, flowRadius: 3500, lifeArt: true, lifeWheels: true, lifeGloss: 2, lifeLamps: 1, lifePanels: 1, lifeTread: true, lifeGlass: 42, carInside: [2048, 2, 42, 1, 512], lifeDriver: 30, lifeDriverSteer: true, lifeFingers: true, lifeCars: 2, lifeCarOuter: 0, lifePolice: true, lifeMotos: true,
    lifeHeadlights: 80, lifeHeadlightMax: 8, lifeBeams: 2, lifeHeadlightRes: 1,
    game: 0, gameTraffic: 1, gameRage: 1, tyreMarks: 2048, tyreSmoke: 96, gameShards: 512, gameBlood: 16, gameFire: 3, radioPassing: 18, services: 420, gameShadows: 2, gameMoves: 1, angling: 1, heldMarks: 48, matter: 3,
    minimap: 2, minimapHz: 0, instruments: [30, 15, 1.5], bigMap: 1,
    viewCull: 10, lifeCull: 2,
    occlusion: 600, seen: 64, nearTops: true,
    shadowCull: true, shadeSeen: true,
    lightShapes: true, mall: 1, plane: [45, 4096, 1, 45, 150], jets: [1800, 2048], airport: 2, airportMirror: 0.4, airportCams: [180, 2], mallShops: 6, mallPanes: [36, 12], mallGoods: 4096, mallDrinks: [6, 800, 3], mallShine: 2, mallFilm: 1, mallRacks: [6, 416], mallFit: 2, mallRelief: 6, mallGreen: 1, mallSounds: 7, bounce: 2, bounceSpacing: 0.6, lampReach: 260, lampsDrawn: 256, lightsGlow: 0, lightShadows: 4, lightShadowDraws: 1, lightShine: true, lights: 96, lightsRadius: 140, lightsPerPixel: 4, lightsMergeAt: 25, lightsBeamReach: 1,
  },
  ultra: {
    preset: 'ultra', cloudLayer: 0.75, cloudShade: 512, skyBox: 1024, pixelRatioCap: 2, frameHold: 1, cameraShake: 1, photoReach: 40, scaleFloor: 1, minLoadRadius: 2600, maxLoadRadius: 8000, workers: 6, nightTexWidth: 4096, nightWindow: 2048,
    terrain: 'cdlod', terrainRatio: 192, terrainFine: 192, terrainRings: 8, macroHalf: false, macroFmt: 'ktx2', splatFar: 800, splat: 'blend', texAniso: 8,
    uploadMB: 4, maxNewMeshesPerFrame: 8, stageRateMB: 12, antialias: true,
    roadRadius: 3200, roadMaxAgl: 2500, lod0Radius: 600, roadTex: 'uastc', m5: true, hero: true, heroRoutes: true, fuel: true, forecourt: [35, 110, 420], murals: true, heroDetailR: 800, heroPack: true, facadeGlass: 2, facadeRelief: 90, roofKit: 2, roofDepth: 35, roofShadow: 25, roofParts: 150, secretRoofs: 1, roofTanks: 150, yardTanks: 0.85, acUnits: 25, leaves: 3500, leafReach: 36, leafAir: 200, leafFar: 140, leafSheet: 1, leafTex: 0, leafTrees: 1, animals: 80, animalReach: 240, animalDetail: 1.3, animalTex: 0, animalShadow: 4, animalRiders: 24, wasteBins: 25, binBugs: 20, trade: 400, tradeNear: 45, tradeNearCap: 110, tradeLong: 1200, barLife: 2, tradeClose: 14, drinks: 45, drinksReal: 14, drinksMost: 2400, hawkers: 20, tradePeople: 270, shopRoom: 2, adStands: 250, adPictures: 1024, masts: 110, mastRelief: 18, grid: 130, gridMid: 1000, gridFar: 10000, gridWires: 1300, aerials: 40, yardPlants: 1, yardShrubs: true, yardPots: 450, openings: 2, balconies: 400, balconyFine: 60, porches: 1, carports: 0,
    light: true, shadowCascades: 4, shadowRes: 2048, shadowFar: 1600, shadowProps: true, ao: 2, aoSamples: 17, probeRes: 512, carMirror: 384, carWear: 2, ssr: true, bloom: true, aa: 'fxaa', sky: 'high', skyScale: 0.75,
    ocean: 2, oceanScale: 1, waterEnv: 32, waterEnvOn: true, godRays: 12, surf: 3, seaLod: 10, seaPlain: 0.5, seaWorker: 1, seaHide: 1, hulls: 8, wakes: 4, wakeSpray: 8192,
    plainUnder: 11, lakeThings: 1, seaLife: 70, seaLifeCap: 16000, fish: 1400, fishPictures: 1024, fishLod: 1, seaAmbient: 1, seaChase: 2, plankton: 3000,
    ballast: [16, 25, 30], trainLevels: [30, 90, 350, 6000], stationPeople: 0.5, passengers: 32, trainDesk: [10, 50, 1], trainSaloon: [12, 5, 14, 95, 1], railSide: [90, 1600], station: 4000, heroHouse: [450, 90, 70, 30, 6000, 1024], roadWear: 2, grade: true, signalRadius: 600, streetPoles: 220, roadSigns: 110, signFaces: 16, retro: 1, rampSigns: true, busShelters: 250, gates: 200, gateFar: 450, gateDetail: 70, wallStyles: 1, wallPiers: 1, wallSpikes: 90, plainWalls: 0, openNear: 0, wireMesh: 450, fences: 0, fractureBodies: 28, fractureRubble: 32, fractureRough: 0.03, crackMin: 0, shopGates: 140, shopGateFar: 320, dirtRelief: 12, dirtReliefFar: 40, groundDetail: 2, gullyDepth: 1, drainCover: 1, fade: 1.2, antiTile: 1, crackNet: 1, concrete: 1, stone: 0, stoneRelief: 0, stoneReliefFar: 0, sandKinds: 1, sandSparkle: 22, sandRelief: 18, shorePrints: 128, shoreSand: 4, shoreSplash: 4000, shoreWater: 192, shoreRain: 900, shoreDrops: 1400, shoreCloud: 96, rainWet: 2, shoreLitter: 42, floodBodies: 8, barTex: 1024, barKit: 110, eye: 2.8, thatch: 1024, thatchRelief: 14, thatchFar: 24, flags: 1.4, flagTex: 768, fountains: 1, riverLife: 300, riverLifeCap: 20000, riverFish: 600, riverTrash: 1, riverTrashLod: 3, riverTrashJump: 0.25, bridgePaths: true, drawnRoads: 2, drawnLook: true, placedAssets: 2500, kitTex: 2, assetLods: 1.5, craftShade: 1.25, underwater: true, bedRelief: 1, buoyHz: 30, fx: 48, fxRange: 1800, sounds: 12, engineVoices: 12, engineReach: 150, sfxVoices: 16, splashSounds: 24, hearing: 4, rain: 9000, rainLook: 12000, powerLines: 1800, powerNear: 160, trains: 6000, track: 1, trackNear: 60, trackMid: 250, trackFar: 400, railCrossings: 1, flagmen: 0, flagmanRange: 300, flagmanFinest: 1, humanPool: 4, humanRigPool: 1, drains: 1000, stormDrains: 2600, stormRiver: 1, stormTrash: 900, stormTrashSteps: 3, stormTrashHz: 60, hedges: 600, hedgeCards: 110, tunnels: true, medians: true,
    grass: 2, grassCanopy: 2, grassBlades: 1600, grassBladeR: 800, grassCover: 6, grassPlants: 40, grassPlumes: 1.6, grassPress: 128, grassStand: 2, grassTurf: 512, grassMown: 22000, roadGrass: 2, veg: true, vegRadius: 3600, vegCardPx: 80, vegCrownPx: 8, vegMinPx: 1.5, vegCardMax: 120, vegCrownMax: 1200, vegDensity: 1, vegShadowR: 200, vegShadowMax: 600, vegWind: true, vegClod: true, vegSides: true, vegCanopy: 1, vegSelfShade: true, vegPrepass: 2, vegImpostor: 2, vegImpostorPx: 16, vegHide: 0, shrubPx: 36, shrubMax: 220, shrubFarPx: 10, shrubFarMax: 2000, shrubTexPx: 256, shrubFarLeaves: true,
    beachRides: 8, traffic: 600, trafficRadius: 1100, people: 500, peopleRadius: 340, birds: 300, lifeDetail: 3, peopleBuilt: 0, peopleOwn: 4, humanPeople: 16, humanClose: 1, lifeFull: 16, lifeNear: 88, humanFaces: 1, humanCloth: 2, humanLadder: [2, 8, 24, 220, 1900], humanLineScale: 1.5, humanGpuSkin: true, humanGpuSkinNear: true, humanSharedFar: 2, humanMapLevels: true, humanHairKeep: 96, humanSmallShadows: 2, humanShadowTwins: true, humanFarBatch: 0, ownPeople: [60, 180], lifeClose: 7, playerModel: 2, heroSweat: 2, heroHands: true, heroPools: 8, heroCloth: 1, faceShapes: 2, hairCards: 35, hairFull: 8, lifeShadows: 2, flowRadius: 5000, lifeArt: true, lifeWheels: true, lifeGloss: 2, lifeLamps: 1, lifePanels: 1, lifeTread: true, lifeGlass: 65, carInside: [2048, 2, 65, 1, 1024], lifeDriver: 45, lifeDriverSteer: true, lifeFingers: true, lifeCars: 2, lifeCarOuter: 0, lifePolice: true, lifeMotos: true,
    lifeHeadlights: 120, lifeHeadlightMax: 14, lifeBeams: 4, lifeHeadlightRes: 0.5,
    game: 0, gameTraffic: 1, gameRage: 1, tyreMarks: 4096, tyreSmoke: 160, gameShards: 1024, gameBlood: 24, gameFire: 4, radioPassing: 22, services: 600, gameShadows: 2, gameMoves: 1, angling: 1, heldMarks: 96, matter: 4,
    minimap: 2, minimapHz: 0, instruments: [60, 20, 2], bigMap: 1.5,
    viewCull: 10, lifeCull: 2,
    occlusion: 800, seen: 64, nearTops: true,
    shadowCull: true, shadeSeen: true,
    lightShapes: true, mall: 1, plane: [75, 4096, 1, 70, 260], jets: [2600, 2048], airport: 3, airportMirror: 0.6, airportCams: [240, 1], mallShops: 8, mallPanes: [36, 14], mallGoods: 4096, mallDrinks: [9, 1600, 5], mallShine: 2, mallFilm: 1, mallRacks: [8, 416], mallFit: 2, mallRelief: 10, mallGreen: 1, mallSounds: 7, bounce: 2, bounceSpacing: 0.45, lampReach: 400, lampsDrawn: 512, lightsGlow: 0, lightShadows: 8, lightShadowDraws: 2, lightShine: true, lights: 128, lightsRadius: 200, lightsPerPixel: 8, lightsMergeAt: 25, lightsBeamReach: 1,
  },
};

export function defaultPreset(): PresetName {
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}

export const PRESET_NAMES: readonly PresetName[] = ['low', 'medium', 'high', 'ultra'];
/** the least and the most pixels to one of the page's that a preset draws with */
export const scaleOf = (q: PresetName): [number, number] => [PRESETS[q].scaleFloor, PRESETS[q].pixelRatioCap];

let start: PresetName | undefined;
/** `picked`: what to start with when the address names none (./pick.ts); whoever asks later on the same page gets it too */
export function getQuality(params = new URLSearchParams(location.search), picked?: PresetName): Quality {
  const name = params.get('q') as PresetName | null;
  start = picked ?? start;
  const q: Quality = { ...PRESETS[name && name in PRESETS ? name : start ?? defaultPreset()] };
  q.workers = Math.min(q.workers, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
  if (params.has('m5')) q.m5 = params.get('m5') === '1';
  if (params.has('hero')) q.hero = params.get('hero') === '1';
  if (params.has('light')) q.light = params.get('light') === '1';
  if (params.has('signs')) q.roadSigns = params.get('signs') === '0' ? 0 : q.roadSigns || 70;
  if (params.has('shelters')) q.busShelters = params.get('shelters') === '0' ? 0 : q.busShelters || 150;
  if (params.has('shopgates')) { q.shopGates = params.get('shopgates') === '0' ? 0 : q.shopGates || 80; q.shopGateFar = q.shopGates ? Math.max(q.shopGateFar, q.shopGates) || 200 : 0; }
  if (params.has('relief')) { q.dirtRelief = params.get('relief') === '0' ? 0 : q.dirtRelief || 2; q.dirtReliefFar = q.dirtRelief ? q.dirtReliefFar || 25 : 0; }
  if (params.has('gates')) { q.gates = params.get('gates') === '0' ? 0 : q.gates || 120; q.gateFar = q.gates ? Math.max(q.gateFar, q.gates) || 300 : 0; }
  if (params.has('flags')) q.flags = params.get('flags') === '0' ? 0 : q.flags || 1;
  if (params.has('poles')) q.streetPoles = params.get('poles') === '0' ? 0 : q.streetPoles || 140;
  if (params.has('wear')) q.roadWear = Math.max(0, Math.min(2, Number(params.get('wear')) || 0));
  if (params.has('sky')) q.sky = params.get('sky') === '0' ? 'off' : q.sky === 'off' ? 'medium' : q.sky;
  if (params.has('veg')) q.veg = params.get('veg') === '1';
  if (params.get('life') === '0') q.traffic = q.people = q.birds = 0;
  if (params.get('lifeart') === '0') q.lifeArt = false;
  if (params.has('game')) q.game = params.get('game') === '1' ? 1 : 0;
  const overrides = params.get('qset');
  if (overrides) {
    for (const kv of overrides.split(',')) {
      const [k, v] = kv.split(':');
      if (k && v !== undefined && k in q) {
        const cur = (q as unknown as Record<string, unknown>)[k];
        (q as unknown as Record<string, unknown>)[k] = Array.isArray(cur) ? v.split('/').map(Number) : typeof cur === 'number' ? Number(v) : typeof cur === 'boolean' ? v === '1' || v === 'true' : v;
      }
    }
  }
  return q;
}
