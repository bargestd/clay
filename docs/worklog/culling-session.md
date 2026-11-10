# Culling: what occlusion culling would save, what the game culls today

8 Nov 2026. Measurement only: no game code changed. Tools added: `tools/occlusion/occcheck.js` (the in-page census)
and `tools/occlusion/run.html` (the game with timer-driven frames, for a Browser pane that is not on screen).

## How it was measured

- Browser pane, `127.0.0.1:5173` (the shared dev server, today's working tree), High, 1920×1080 at High's pixel-ratio
  cap of 1.75 (3360×1890 drawing buffer), Apple M3 Pro, load average about 3.
- The pane was hidden (the session had no window), and a hidden pane gets no animation frames. So the game ran from
  `tools/occlusion/run.html`, which is `index.html` with `requestAnimationFrame` driven by an 8 ms timer. Frame
  intervals from that page are meaningless; draws, triangles and main-thread milliseconds are not.
- `occcheck.js` renders the main view once into its own target with the game's own materials. It logs every draw three
  issues for the main camera (`renderBufferDirect`), reads the depth back as a 2×2-max half-size image, builds a
  max-depth pyramid and tests each draw against it, Hi-Z style, at three levels:
  - whole object: what a per-object occlusion test would cull;
  - each instance of an `InstancedMesh`;
  - 64 consecutive triangles of a plain mesh: meshlet granularity, frustum and occlusion.

  Draws whose bounds three cannot trust are "untested" and count as visible: `frustumCulled = false`, custom
  instancing, skinning.
- **Checked against the picture at every pose.** Everything called hidden was drawn again over the captured depth
  (depth test on, its own side) and the texels it reached were counted. Whole objects: 0. Clusters: 0. The control
  (the objects called visible) reached 42k to 829k texels a pose. The test never hid anything that shows.
- Streaming state differs between poses: the standard street pose drew 3.23 M triangles at the start and 3.67 M at
  the end of the tour, as more had loaded. These are counts of what was drawn at that moment.

## Results (High, main pass only; shadows, probes and post passes not included)

Street level is 1.7 m above the ground, pitch -3°. Dense places were taken in four directions each; Oxford Street,
Airport City and Circle in two; the bench and air poses are the controls.

| Pose | Draws | Main-pass tris | Untested | Whole objects hidden: draws / tris | Clusters + instances hidden | Outside the view (inside drawn objects) | All culled at cluster level |
|---|---|---|---|---|---|---|---|
| Nima, 4 directions | 258-383 | 2.53-3.39 M | 53-64% | 32-44% / 22-33% | 22-36% | 10-14% | 36-46% |
| Makola, 4 directions | 254-380 | 2.55-3.68 M | 63-74% | 26-45% / 15-33% | 16-31% | 6-11% | 25-37% |
| Ussher Town, 4 directions | 171-431 | 1.88-4.36 M | 57-85% | 5-41% / 1-32% | 5-34% | 8-12% | 13-41% |
| Oxford Street, 2 | 233-291 | 2.30-3.06 M | 65-67% | 16-29% / 6-16% | 15-20% | 14-16% | 31-34% |
| Airport City, 2 | 290-319 | 2.64-2.94 M | 71-80% | 24-32% / 11-12% | 15-21% | 5-6% | 20-27% |
| Circle, 2 | 305-334 | 3.37-3.46 M | 59% | 13-16% / 3-13% | 22-24% | 12-14% | 36% |
| Standard street pose, start and end | 298-357 | 3.23-3.67 M | 51-55% | 23-27% / 20-24% | 25-31% | 15-16% | 42-46% |
| **Street level, median of 20** | **304** | **3.04 M** | **63%** | **29% / 18%** | **24%** | **11%** | **36% (1.15 M tris)** |
| bench (150 m up) | 383 | 3.06 M | 55% | 1% / 1% | 2% | 10% | 12% |
| air (600 m up) | 237 | 1.67 M | 58% | 0% / 0% | 0% | 9% | 9% |

- **Of the triangles the test could judge** (buildings, walls, roads, detail, decals), a median of **97% are hidden
  or out of view** at cluster level at street level (85-99%). From the air it is 22-26%, nearly all out of view.
- The untested 63% is grass, props, street life, the authored (hero) buildings and their glass, terrain and vegetation.
  At Nima looking south (3.41 M triangles):

  | Draws | Triangles | Breakdown |
  |---|---|---|
  | chunk buildings, 43 | 550k | 422k in wholly hidden objects |
  | grass, 15 | 521k | untested |
  | props, 53 | 344k | untested |
  | roads, 47 | 303k | 292k wholly hidden |
  | hero, 24 | 239k | untested |
  | walls, 5 | 186k | |
  | detail, 6 | 119k | |
  | terrain, 1 | 114k | untested |
  | street-life vehicles and people | ~310k | untested |

## Main-thread time saved by skipping the hidden objects

The whole-object hidden set was taken at the pose, then the game's own main pass skipped those draws (shadows,
probes and the rest untouched). Off and on were alternated in three rounds of 240 frames, and the figure is the
median time in `lighting.render` (all passes' submission).

| Pose | Draws skipped | Triangles skipped | Submission: all -> skipped | Rounds (all / skipped) |
|---|---|---|---|---|
| Nima, south | 170 | 1.14 M | 3.82 -> 3.27 ms (-0.55) | 3.82, 3.94, 3.81 / 3.27, 3.19, 3.33 |
| Makola, north | 172 | 1.21 M | 3.88 -> 3.30 ms (-0.58) | 3.79, 3.90, 3.88 / 3.30, 3.24, 3.33 |
| Standard street | 82 | 0.73 M | 4.39 -> 3.60 ms (-0.79) | 4.39, 4.19, 4.43 / 3.76, 3.60, 3.19 |

- The frame's draws went 567 → 396 at Nima and 635 → 463 at Makola (all passes). Its triangles went 5.63 M → 4.43 M
  and 6.36 M → 5.15 M.
- This is the main thread only. The GPU side was not timed: the pane is not vsync-free, the page ran on a timer,
  and the WebGL timer query lies here. On this Apple GPU (tile-based, with hidden-surface removal in hardware), hidden
  triangles cost vertex shading and tiling, not pixels. On immediate-mode GPUs (most discrete and Intel/AMD laptops)
  they also cost early-Z-rejected fragments.
- Not counted: what a real culler would cost to run. The numbers above are the saving, not the net.

## Props and the street kit: drawn in every direction

The kit is everything three does not cull and that is placed by instance matrix: props, street lights, shop gates,
signs, poles, drain masks and the rest. `occcheck.js` with `analyse({ kit: true })` tested each instance against the
view and the depth.

| Pose | Kit instances | Kit triangles | Outside the view | Hidden | Visible |
|---|---|---|---|---|---|
| Standard street | 6,112 | 384k | 302k (79%) | 66k (17%) | 4% |
| Nima, south | 4,386 | 305k | 219k (72%) | 84k (28%) | under 1% |
| Makola, north | 5,346 | 320k | 212k (66%) | 107k (33%) | under 1% |
| Ussher Town, north | 4,888 | 282k | 143k (51%) | 133k (47%) | 2% |
| Oxford Street, north | 4,649 | 287k | 220k (77%) | 62k (22%) | 2% |
| Circle, north-east | 2,985 | 184k | 132k (72%) | 47k (26%) | 3% |
| bench (150 m up) | 2,184 | 158k | 140k (89%) | 2k | 10% |
| air (600 m up) | 0 | 0 | | | |

Checked against the picture: at the standard street pose, all 6,112 instances drawn over the depth reach 3,719
texels, and the 94 called visible reach the same 3,719. At Makola, none of the kit reaches a pixel.

The same run lists whole landmarks and interchanges drawn while wholly hidden. At Makola and Ussher Town that included
the Kwame Nkrumah Circle interchange (90k triangles), the Supreme Court (85k), the Obetsebi Lamptey interchange (59k)
and the Holy Spirit Cathedral (56k).

## What is culled today (survey of the code, 8 Nov)

- **No occlusion culling anywhere**: no occlusion queries, no Hi-Z, no PVS, no portals. The only GPU query is the
  timer in `src/ui/perf.ts`.
- **three's per-object frustum test** (bounding sphere), main pass and each cascade: the 500 m chunk meshes (`chunk_`,
  `hero_`, `roads_`, `decals_`, `detail_`, `walls_`...), landmarks, trains, placed-asset and fx blocks, grass ring
  quarters.
- **Streaming by radius**, each layer its own, shrinking with height (`src/stream/layers.ts`). Its frustum test only
  raises job priority (`streaming.ts:373-377`). Buildings dither out at 0.86-0.99 of the load radius
  (`materials.ts:461`), with no distance LOD.
- **Terrain**: CDLOD quadtree by frustum and distance every frame, and sea-bed nodes skipped.
- **Vegetation** (Rust, worker), cheapest test first:
  - the chunk, then the 125 m cell, by pixel size and frustum;
  - the plant, by pixel size;
  - rung caps;
  - vertex-shader drops;
  - shadow casters by distance and cap.
- **Street life** (Rust, worker):
  - nothing above `roadMaxAgl`;
  - despawn by radius;
  - spawn out of view;
  - a cone and distance view test at snapshot write;
  - LOD by distance.

  Every live entity is still stepped every step.
- **Kit and props: distance bands only, no view test.** The survey found 63 `frustumCulled = false` sites, and most of
  them cull in their own code. Props, street lights, signs, shelters, shop gates, gates, wall spikes, signal poles,
  power lines and flags do not: they draw every instance in their disc, in the main pass, and (named `props`) in the
  first two cascades. Night lights draw every light of the loaded hero glass on every night frame.
- **Lighting**:
  - casters by name prefix, with small casters in cascades 0-1 only;
  - far cascades redrawn by turns;
  - AO off above 600 m;
  - the reflection probe captured per 400 m cell, one face a frame.
- **Water**: nothing when a ray sweep finds no water in view; 16×16 grid blocks frustum-tested; refraction off above
  260 m.
- **Sky**: skipped when no screen row can show sky, scissored to the rows that can.

## What could be added, by what was measured

1. **Kit and props culled per instance.** 96-99% of their triangles at street level are outside the view or hidden;
   51-79% are outside the view alone. They are already rebuilt on 8-25 m of movement. Add the view (widened, rebuilt
   on a turn, as vegetation does) and keep a separate caster list for the cascades: a caster outside the view can
   still shadow it. Best as one Rust selector that every kit system feeds.
2. **Static-city occlusion at street level**: whole objects median 29% of draws, 18% of triangles; −0.55 to −0.8 ms
   main thread.
   - Baked visibility per street cell in the pipeline: O(1) lookup, nothing on the GPU, editor saves rebake the
     cells near the edit.
   - Or software occlusion in Rust in a worker: the nearest building boxes rasterised small, one buffer shared by
     blocks, landmarks, kit, vegetation and street life.

   Not GPU queries or depth read-back (the frame loop does not read back). Not meshlets (three's WebGPU renderer
   only).
3. **Chunks split into blocks for the view test**: 5-16% of main-pass triangles at street level, and 9-10% from the
   air, lie outside the view inside drawn 500 m chunks. `WEBGL_multi_draw` is available here, so a chunk can stay one
   call with a range per block. It also helps the cascades, and makes (2) work per block: 24% of triangles hidden at
   cluster level against 18% for whole objects.
4. **A far level for buildings.** One level is drawn out to the load radius (6 km on High). The air pose drew 1.67 M
   main-pass triangles, of which 0.69 M were buildings, roads and detail; occlusion gives nothing there.
   Not measured.
5. **Shadow casters that cannot reach the view** (the view extruded along the sun). Not measured. Nima drew 567 calls
   a frame, of which 383 were the main pass.
6. **Night lights per light**, by view and distance. Not measured.
7. **Street-life steps by distance and view** (worker time, not the frame). Not measured.

```
Perf: occlusion culling (measured potential, nothing built)
Scales with: draws and triangles in view at street level; nothing from the air
Main pass, street level, High: median 304 draws / 3.04 M tris; whole-object hidden 29% of draws, 18% of tris;
  cluster level 36% of tris (1.15 M)
Kit and props, street level, High: 184-384k triangles at 6 poses, 96-99% outside the view or hidden (checked in pixels)
Main thread: -0.55 to -0.79 ms of 3.8-4.4 ms render submission at three street poses (3 rounds × 240 frames each)
GPU: not measured (pane capped/hidden, timer frames, timer query unreliable on ANGLE/Metal)
Not measured: Low and Medium (the tool needs __accra.lighting), Ultra, other GPUs, the cost of the culler itself
```

## Built, 10 Nov 2026 (Kobina: "start and do all in the best order. measure last.")

Nothing committed. Typecheck clean. Three Quality fields, all live on every preset where they apply:

| Field | Low | Medium | High | Ultra | Off means |
|---|---|---|---|---|---|
| `viewCull` (margin, degrees) | 10 | 10 | 10 | 10 | 0: every instance in range drawn, as before |
| `occlusion` (occluder range, m) | 400 | 500 | 600 | 800 | 0: no worker, no occluders made, nothing a frame |
| `shadowCull` | false | false | true | true | every caster in a cascade drawn into it |

### 1. Culling by view for the instance lists (`src/render/viewCull.ts`, Quality.viewCull)

- One shared test. The view is widened by the margin, and `version` steps after a turn of half the margin or 8 m of
  travel. An instance is kept when its sphere is in the widened view, within 30 m of the camera, or (where it casts
  and the sun is up) when its shadow can fall in the view: its sphere swept along the sun, capped at 120 m.
- `src/render/props.ts`: a chunk change makes every record ready (matrix, colour, sphere); a view change copies the
  kept ones into the buffers. Upload ranges cover only the part in use. `count` is held, `drawn` is drawn, and the
  editor's `countOf` counts held.
- `src/render/streetLights.ts`, and by a helper agent on the same pattern: `signs/signs.ts`, `shelters.ts`,
  `shopGates.ts`, `gates.ts` (BatchedMesh: kept gates put, the rest left out), `wallSpikes.ts`,
  `traffic/signalHeads.ts`, `traffic/signalPoles.ts`, `powerLines.ts` (the city poles are written packed by
  `writeCity`; their originals stay in `cityOwn` for picking and the near sort), `flags/flags.ts` and
  `lighting/nightLights.ts`.
- `main.ts` runs `powerLines.update` on a view change too (`viewStale`), not only every 8th frame.
- Not changed: `src/editor/exportGlb.ts` exports what the instance buffers hold, so an export now leaves out kit
  outside the view beyond 30 m. Set the margin to 0 for a frame before an export if that matters.

### 2. Occlusion (`src/gen/occluders.ts`, `wasm/accra-vis`, `src/workers/vis.worker.ts`, `src/render/occlusion.ts`, `src/render/mainCull.ts`; Quality.occlusion)

- **Occluders.** The generation worker makes each building chunk's occluders: every building's outer ring as walls
  from the ground at its centre to the lowest eaves any roof has, about 15 int16s a building. Left out: buildings
  drawn by someone else (authored, edited, moved), roofs on posts, under 20 m², walls under 2.5 m. They are
  transferred with the mesh. The building layer hands them to the occlusion in `shown` and takes them back in
  `detach`.
- **The worker** (Rust, 29 kB). It draws the walls in range, in view, facing the camera and bigger than 1.5 px into a
  512 × 256 depth buffer. A pixel is written only where its centre is covered, at the farthest depth the wall has in
  that pixel. Then comes a max-depth pyramid, then each registered box. A box is hidden only if every texel of its
  rectangle grown by one (read at a level where it is at most 16 texels across) is nearer than its nearest corner.
  Unit tests: `cargo test` in `wasm/accra-vis`.
- **The page.** Every streamed city mesh (`chunk_`, `hero_`, `heroglass_`, `herodetail_`, `landmark_`,
  `landmarkglass_`, `struct_`, `structdecal_`, `walls_`, `roads_`, `decals_`, `detail_`, `drains_`, `hedges_`) is
  registered with its box grown by 1.5 m. Each frame with no request in flight, the camera's matrix goes to the
  worker. An answer is applied only while the camera is within 1.5 m of where it was asked. Nothing is asked above
  100 m.
- **Main view only.** `mainCull` makes the hidden objects invisible before the frame's render. three projects the
  main list before it draws the shadow maps, so the lighting's cascade hook makes them visible again for the shadow
  pass and invisible after it, and everything is restored before the reflection probe's face and the picker.
  Without the lighting (Low, Medium) the one render is wrapped the same way.
- **Checked:**
  - Everything the game hid, drawn over the full scene's depth, reached **0 pixels** at the standard street pose, Nima
    south, Makola north and Ussher Town north (31, 152, 169 and 150 objects hidden).
  - Whole frames, culling on against off (frozen scene, sky noise masked), changed no city pixel. The only
    differences were in the sky, which varies by itself between two renders of the same frame.

### 3. Shadow casters (`src/render/lighting/index.ts` chooseCasters, `mainCull.shadowSkip`; Quality.shadowCull)

- On each view change, every caster three can bound is tested with `viewCull.shadowReaches`: its sphere swept along
  the sun to the ground, the whole length. Those that miss are made invisible for the shadow pass only, by the same
  hook. With the sun low or no sun, nothing is skipped.
- Checked with the same whole-frame comparison: no city pixel changed.

### Not built, and why

- **Chunks split into blocks** (5-16% of main-pass triangles outside the view inside drawn chunks). On three r186's
  WebGL path, drawing part of a mesh in one call needs `BatchedMesh` (multi-draw). Turning the 500 m chunk meshes
  into BatchedMeshes would change:
  - the stream session's staged uploads, since BatchedMesh copies geometry into its own buffers;
  - the picker's depth pass;
  - every building material and shadow path;
  - the editor's per-building rebuilds.

  Splitting them into separate meshes instead adds draws, and we measured that draws are what cost the main thread.
  The gain is GPU vertex work only, which can't be timed here. Worth doing with a design of its own (and with the r187
  upgrade).
- **A far level for buildings.** It is a change of look (silhouettes at the swap, a dithered fade), and the look is
  Kobina's to trade. It also needs the streaming to swap a chunk's mesh by distance (the stream session's code).
  Not started without his yes.
- **Street life in tiers.** Every live entity is stepped every step, in the simulation worker: worker time, not the
  frame's. Changing how far or unseen vehicles and people step changes their behaviour (gaps, signals, crossings), and
  needs the street-life session's checks (trafficcheck, streetcheck). Not started.

### Measured last (10 Nov, after everything above was built)

How:
- this session's own server (`accra-cull` on :5241, HMR off; the shared :5173 reloaded pages mid-run);
- `tools/occlusion/run.html?harness=1&q=high&tick=0`: uncapped timer frames, as the pane was hidden;
- 1920 × 1080 at High's pixel-ratio cap 1.75 (3360 × 1890), Apple M3 Pro, load average 3.4-4.5;
- the scene frozen (`setFrozen`);
- five variants switched live on the same page: all on; occlusion off; shadow culling off; view culling off (which
  also stops the shadow culling, which needs it); all off;
- three rounds in alternating order, 240 frames each after 30 to settle.

The figures:
- **Draws and triangles** are per frame, all passes, exact.
- **Frame** is the mean frame time over the sample, median of the rounds. Uncapped frames here are bimodal (most at
  the main thread's pace, every tenth or so a 50-75 ms wait for the GPU), so the mean is the figure that includes
  the GPU.

| Pose | Draws all / none | Triangles all / none | Frame all / none, ms (rounds) | Hidden | Worker, ms | Casters skipped |
|---|---|---|---|---|---|---|
| Standard street | 431 / 540 (-20%) | 4.60 / 5.65 M (-19%) | 19.05 (19.29, 18.83, 19.05) / 20.05 (19.17, 20.14, 20.05): **-1.0** | 31 | 0.71 | 108 |
| Nima, south | 376 / 553 (-32%) | 3.55 / 4.98 M (-29%) | 19.75 (20.46, 19.75, 19.28) / 21.33 (21.14, 21.33, 21.38): **-1.6** | 152 | 2.1 | 87 |
| Makola, north | 400 / 624 (-36%) | 4.18 / 5.78 M (-28%) | disturbed: rounds from 16.9 to 48.7 | 169 | 1.4 | 57 |
| Ussher Town, north | 430 / 609 (-29%) | 4.59 / 6.05 M (-24%) | disturbed: 47.1, 19.3, 21.2 / 20.3, 20.6, 21.6 | 150 | 1.9 | 30 |
| Oxford Street, north | 375 / 491 (-24%) | 3.56 / 4.46 M (-20%) | 17.99 (18.61, 17.99, 17.09) / 20.64 (20.64, 20.83, 19.51): **-2.6** | 40 | 0.61 | 93 |
| bench (150 m) | 622 / 687 (-9%) | 5.27 / 5.64 M (-7%) | 17.61 (22.24, 17.55, 17.61) / 17.74 (17.73, 17.78, 17.71): -0.1 | 0 | 0.69 | 59 |
| air (600 m) | 500 / 730 (-32%) | 4.92 / 6.52 M (-25%) | 15.59 (15.77, 15.59, 15.54) / 15.92 (15.90, 15.92, 54.15): -0.3 | 0 | none asked | 280 |
| Standard street, again at the end | 497 / 611 (-19%) | 5.16 / 6.21 M (-17%) | disturbed: 55-65 | 40 | 0.78 | 96 |

By feature, from the same runs:
- **Nima:** occlusion -152 draws and -0.99 M triangles, view culling -25 and -0.44 M, shadow culling -9 and -0.13 M.
- **The standard street pose:** shadow culling -58 and -0.40 M, occlusion -30 and -0.14 M. View culling and shadow
  culling together: -79 and -0.91 M.
- **600 m up:** shadow culling alone -230 draws and -1.6 M triangles; the cascades are wide there.

Read with care:
- The frame at these poses is the GPU's: 3360 × 1890 on High. At four poses the rounds agree: 1.0-2.6 ms saved at
  street level, 0.1-0.3 ms from the air.
- One feature at a time moves the frame less than the rounds' spread (about ±0.5 ms), so it is not resolved here.
  Only the draws and triangles are.
- **The machine's load changed during the run.** The standard street pose measured 19.05 ms at the start and about
  58 ms at the end (other work on the machine). Makola, Ussher Town and the end pose are disturbed and not quoted.
  By the skill's rule (references must agree within 0.3 ms) the run is not clean. The counts are exact regardless.
- The occlusion worker takes 0.6-2.1 ms a request on High, and about 3 ms on Low at Nima. The first half-minute after
  loading is up to 8-11 ms, until the wasm is optimised. This is in its own worker.

```
Perf: culling by view (props, kit, night lights), occlusion, shadow casters
Scales with: kit instances in the detail disc (refilled after a 5° turn or 8 m); city meshes judged (300-410 on High);
  occluder walls in range (600 m High) and in view (300-2,600 a request); casters (tested on a view step)
Frame, all on -> off (mean, 3 rounds x 240 frames, frozen, uncapped timer frames, M3 Pro, 3360x1890, High):
  standard street 19.05 vs 20.05 (-1.0), Nima S 19.75 vs 21.33 (-1.6), Oxford N 17.99 vs 20.64 (-2.6),
  bench 17.61 vs 17.74, air 15.59 vs 15.92; Makola, Ussher and the closing reference disturbed by load
Draws / triangles (all passes): -9% to -36% / -7% to -29% at every pose measured
Main thread: kit refills on view steps and the page side of occlusion not measured separately; on 8 Nov skipping the
  hidden objects saved 0.55-0.79 ms of submission
Worker: occlusion 0.6-2.1 ms a request (High), ~3 ms (Low), up to 11 ms in the first half-minute
Per preset: viewCull 10 deg on all; occlusion 400/500/600/800 m; shadowCull High and Ultra only
Bench flight: not run (Playwright is off limits)
Not measured: Medium and Ultra, other GPUs, a moving camera (refill cost, popping), the run's references disagree
  (load), Low only checked to work (34 of 119 hidden at Nima S)
Checked: every hidden object reaches 0 px over the full scene's depth; whole frames on and off differ only in the sky
```

### Committed, 10 Nov (this session's hunks only)

Shared files were staged as the committed version plus this work's edits; the staged tree was typechecked on its own.
Left in the working tree, uncommitted, because they sit inside other sessions' uncommitted code:
- the view culling in `src/render/powerLines.ts` (the city poles' meshes are the editor session's 7 Nov work), with
  `main.ts`'s `powerLines.viewStale` line;
- the view culling in `src/render/gates.ts` and `src/render/wallSpikes.ts` (the gates session's, wall spikes still
  untracked).

They go in with those sessions' commits: each is a `viewCull.keeps()` in a fill loop and a `cullVersion` check.
