# Work log: the world editor (Clay brought into the game)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "Game world editor UI system" (Claude Desktop), started 14 Oct 2026 on Kobina's word. Shares the checkout
with the other sessions: stage by path or hunk only, never stash / reset / `add -A`. Dev server: preview
`accra-editor` on :5186 (`tools/vite.editor.config.ts`, HMR off, own dep cache `node_modules/.vite-editor`).
Nothing committed yet (Kobina has not asked).

## The request (Kobina, 14 Oct 2026)

1. Remove the hint bar and the credits panel at the foot of the view.
2. Rebuild the tools: bring the world editor of `~/WebstormProjects/flight-sim` (Clay, `src/sculptor`) here, copied
   with `cp` before editing, and use it as the interface for customising the game: the sky, the ground, water bodies,
   roads and road infrastructure, NPCs, vehicles, the airport, vegetation, buildings.
3. Select a block or groups of blocks on the grid: they are isolated for editing; saving saves to the world data.
4. Models of the same entity editable one by one in edit mode, drawn merged (same draw calls) once saved.
5. As in Clay: selecting an entity puts its properties in the pane on the right; things can be placed.
6. Fly-to search into the status bar, with a better search algorithm.
7. One label switch in the debug drop-up, with the list of label kinds.

## State

| # | Item | State | Where |
|---|---|---|---|
| 1 | Hint and credits panels gone; the credits are a drop-up in the status bar whose button keeps the short form on screen (OSM's ODbL and the CC BY sources require visible attribution) | done | `index.html`, `src/editor/ui/Credits.tsx` |
| 2 | Clay's UI copied (66 files: 48 byte-identical, 18 edited, each listed with why in `src/editor/vendor/README.md`) and mounted round the game's canvas; the old toolbox (`src/ui/toolbox.ts`) is no longer started | done | `src/editor/vendor/`, `src/editor/boot.tsx`, `GameViewport.tsx` |
| 2 | Sky (night, sun bearing and height, haze, exposure and light multipliers on High/Ultra, the volumetric sky's look, cloud cover, density, base, wind) | done, live | `src/editor/modules/world.tsx` |
| 2 | Ground (relief, colour saturation and balance, blue cap, season dryness, far-city carpet, texture distances, reflections) | done, live | same |
| 2 | Water: sea (gpuocean: brightness day/night, wavelength, height, choppiness, direction, spread, foam, turbidity, chlorophyll; the plain sea's colour) and inland water (on/off, look pin, per look lagoon/lake/river) | done, live | same |
| 2 | Street life: on/off, vehicles / people / dogs / birds shown; how many (×) applies on reload | done | same; `src/main.ts` reads `settings.life` |
| 2 | Roads and infrastructure: every footbridge and interchange (move / turn / stretch with the gizmo, design, deck height, span, width, levels, each deck raise / type / hide, duplicate, reset, hide); named areas (draw, name, kind); road surfaces (pick a street, set, brush) — all the old toolbox did | done | `src/editor/modules/roads.tsx` |
| 2 | Airport and the other hand-built models (39): move, turn, hide | done | `src/editor/modules/landmarks.tsx`, `src/render/landmarks.ts placeLandmark` |
| 2 | Vehicles and people placed one by one | **not done**: the simulation (wasm/accra-sim) only spawns its own agents; it needs a pinned-agent slot and a message (see "Next") | Assets panel shows them as coming |
| 3 | Blocks: grid over the 500 m chunks, Blocks tool (click, Shift-click, Shift-drag rectangle), Isolate (I): everything streamed outside is hidden, the camera frames them, a row per block in Layers | done | `src/editor/modules/blocks.tsx` |
| 3 | Save: Ctrl+S / Save writes `public/edits/world.json` (new, `POST /__world`, `tools/vite.world.ts`) and `public/edits/city-edits.json` (`POST /__edits`, restored in `vite.config.ts`, see below) | done | `src/data/worldEdits.ts`, `src/editor/actions.ts` |
| 4 | A block's buildings and plants one entity each (Layers, or a click in the view); edits regenerate the block's chunk into its one merged mesh / instanced plants, swapped in without a hole (`Streaming.refresh`) | done (M5 shells, High and Ultra) | `modules/buildings.tsx`, `modules/plants.tsx`, `src/gen/worldEdits.ts`, `src/workers/editor.worker.ts` |
| 5 | Properties on the right for every kind; Assets panel (7 plant species, 2 footbridge designs; click to arm, or drag into the view) | done | `modules/assets.tsx` |
| 6 | Fly-to search in the status bar, ranked in a worker: exact, prefix, word prefix, words in any order with abbreviations (st, rd, mkt, jct, kia…), initials (kia, ug), substrings, typos (edit distance 1–2 at word starts), letters in order; ties by kind then distance from the camera; every named street now (4,725), not only the main ones | done | `src/editor/search/`, `src/workers/search.worker.ts`, `src/editor/ui/SearchBox.tsx` |
| 7 | Labels: one switch (L) and nine kinds in the Debug drop-up, remembered | done | `src/ui/labels.ts`, `src/editor/vendor/sculptor/ui/DebugPanel.tsx` |

## How it fits together

- **Mounting.** main.ts builds an `EditorHost` (the seam: `src/editor/host.ts`) and, once the city is flyable, loads
  `src/editor/boot.tsx` as its own chunk (129 KB gzip). Not loaded with `?harness` or `?ui=0`. The canvas, labels, HUD
  and touch buttons move into Clay's `.viewport-host`; `src/ui/viewport.ts viewRect` tells the picker, the mouse camera
  and the labels where the canvas is now (it was the window).
- **Modules.** `src/editor/accra.ts` extends Clay's `EditorModule`: `seed`, `apply(entity, prev)` (show the entity in
  the game; also on undo), `removed`, `gizmo`, `preview`, `materialise` (a click hit something not yet an entity),
  `bounds`, `save`. `src/editor/sync.ts` diffs the entities record on each store change and calls `apply`/`removed`.
  Clay's context-menu hit tests double as click picking (`interaction.ts`).
- **Entities.** World positions in three.js axes, as in Clay. Block rows sit at the origin (Clay composes a child's
  position with its parents'). Settings rows hold only what was changed (`modules/settings.tsx`).
- **Block edits.** `public/edits/world.json` `blocks["ci,cj"]`: buildings by the authored specs' ids (`w123`,
  `ob@x,y` by area centroid within 0.75 m): hidden, floors, storey height, roof shape / material / colour, wall
  material / colour, moved (dx, dy, turn about the centroid). Plants: `removed` ("qx,qy" of the pack's 12-bit grid) and
  `added` (with an `id`: the "qx,qy" a moved plant replaces, or a placed plant's id). The page sends them to the gen
  workers (`GenEdits`, before any chunk at start) and `Streaming.refresh` regenerates the block; the M5 kernel takes
  them through the authored-building override (`applyOverride`, floors 0 = keep the data's height) and a moved
  building keeps its seed (its look) and stands on its new ground.
- **History.** Clay's undo keeps the entities record by reference (no clone): every action replaces records.

## Measurements (14 Oct 2026, Apple M3 Pro, Chromium via Playwright, uncapped, median of rounds × 240 frames)

Before (old UI, this morning, load ~7): High 1920×1080 bench / street / air 7.7 / 8.0 / 8.2 ms; Low (412×915 @2.625)
2.4 / 2.2 / 2.5 ms.

After, same poses, `tools/editor/uiprof.mjs`, pages alternated A B A B (load 8–10, so absolute numbers are high):

| Page | bench | street | air |
|---|---|---|---|
| `?ui=0` (no editor UI) | 7.5, 7.5 | 8.2, 7.6 | 8.1, 8.0 |
| status bar (play) | 7.8, 7.6 | 7.9, 8.2 | 8.4, 8.0 |
| editor open | 5.5, 5.6 | 6.0, 6.0 | 6.4, 6.4 (the docks take pixels) |

Low (412×915 @2.625), alternated: `?ui=0` 2.3 / 2.1–2.2 / 2.5 ms, status bar 2.2–2.3 / 1.8–2.0 / 2.4–2.5 ms.

Bench flight (`OUT_DIR=dist-editor PREVIEW_PORT=4191 npm run bench -- editor --presets=high,low`; harness mode, so the
editor chunk is not loaded and only the game-side changes fly): High p50 8.0, p99 14.7, worst 49.5 ms, 4 frames over
33 ms, 692 draws, 7.27 M tris, 405 MB — gate **fails** on p50, p99, worst and triangles, as the 12 Oct run did (p50
13.4, p99 25.7; draws, triangles, download the same within 1%); load average 7–10 throughout. Low p50 2.4, p99 3.6,
worst 13.3 ms, 55 draws, 0.58 M tris, 110 MB, 5.21 MB to flyable in 2.46 s — gate **passes** (12 Oct: 2.9 / 8.1 ms).

Play mode with the status bar: no difference above the noise. Editing a building with a block open in Layers (988
rows): 150–225 ms long task per edit before windowing Layers; after, 12 ms per edit plus frame (median, 38 rows drawn),
no long task. Editor chunk 128.6 KB gzip after flyable; search worker 8.1 KB, editor worker 3.6 KB.

## 14 Oct 2026, second round: roads from Clay, the Blocks window, locked isolation, white box, every building

Committed first: `d21d712` (everything of the first round but the plants extension, which needs the vegetation
session's uncommitted code).

**Roads, as flight-sim adds and edits them.** Clay's road tools are copied whole (`cp`, byte-identical:
`sculptor/modules/roads/*` but `RoadsScene.tsx`, flight-sim's whole `src/roads/`, and the engine's
`renderedGround.ts` the drape imports; `RoadsModule.tsx` edited only to drop the R3F scene). Road (road.edit): click a
drawn road, drag its anchors, double-click the road to add one or an anchor to take it away, Shift/Ctrl on anchors for
a section's markings; the options bar has class, width, closed loop, add/remove/split/smooth/simplify and Add Spline
Road (placed where you look). Paint Road (spline.road): drag on the ground (Ctrl for straight). Flight-sim's Roads
panel does the rest (lanes, surface, markings by section, kerbs and footways, furniture, bus stops, roundabouts, car
parks, signals). The network is meshed by flight-sim's `buildRoadMeshesFromEntities` in the first generation worker,
which imports the road system only when the first road comes (`src/workers/drawnRoads.ts`), on the game's ground
(`TerrainSampler.heightAt`, 2 m stations); the game draws it with flight-sim's materials: one surface mesh, one
markings mesh, one instanced mesh per furniture archetype, whatever the number of roads (`src/roads/drawn.ts`,
compiled before it replaces the old one). Saved as Clay entities in `world.json` `roads`; play mode builds them after
flyable, and with none nothing is loaded. `Quality.drawnRoads`: 0 none, 1 surfaces and markings (Low), 2 with
furniture. The old "street picked for its surface" entities are kind `street` now, and the old roads module is
`structures`, so the two do not collide. Not done: a drawn road does not join the city's own roads at a junction, and
the city's streets are still edited through the pipeline (surface tool).

**The Blocks window** (toolbar Blocks or B): the whole city as a map painted once in the editor's worker from the
ground classes and the overview (`src/gen/mapPainter.ts`, 1280 px over 32 km), the 500 m grid, each block's name
(its own, or the nearest place) and lock, the camera; click picks, Shift adds, Shift-drag a rectangle, double-click
isolates and flies; a side panel names a block, locks it, isolates it; lists of isolated, named/locked and edited
blocks. Names and locks are kept in `world.json` `blocks[key].label/locked`. A locked block cannot be isolated (the
store refuses it) and a click in it picks nothing. The dock panel of the first round is gone.

**Isolation** now hides the hand-built models and road structures outside too, and the plants (the workers make the
outside chunks' plants empty while blocks are isolated: `GenEdits.only`, every loaded plant chunk made again), and
lays a veil over the ground round the isolated blocks: one draped mesh 4 km out at 50 m, darkened and hatched, fading
at its edge, made when the isolation changes. Outside the isolated blocks a click picks nothing (status: locked).
Block names float over their blocks in the view while the Blocks tool is armed or blocks are isolated (49 labels at
most, moved only when the camera moves). Street life is not cut to the blocks (its agents stay under the veil).

**Every building in a block**: the authored ("hand-built") buildings take hide, move/turn and floors
(`buildHeroChunk` gets the edits; their small parts follow through `hdetail`), and the plain shells on Low and Medium
take hide, move/turn, height, roof shape and material, and colours (`editedPack`: copies of only the arrays an edit
touches; `buildChunkMesh` skips the hidden). Picking reaches an authored building's full height (anything over its
outline up to 400 m).

**White box** (toolbar): while editing, buildings, hand-built models, walls, structures and furniture are one flat
light Lambert material, roads grey, glass pale; decals, plants and grass not drawn. Streamed chunks are whitened as
they arrive (child-count compare per frame, no allocation). Remembered in this browser.

### Perf

```
Perf: drawn roads (Quality.drawnRoads), the Blocks window, isolation veil, white box
Scales with: drawn roads: their count and length (one surface + one markings mesh for all, one instanced draw per
  furniture archetype); the rest is editor-only, nothing in play
Frame (uncapped median of 3 x 240 frames, interleaved, M3 Pro, Chromium, 1920x1080, load average 4-6.6 from other sessions;
tools/editor/editprof.mjs):
  High bench: play 10.0 | editor open 6.6 | white box 6.5 | block isolated 4.0 ms   (447 / 511 / 396 / 142 draws)
  High air:   play 10.3 | editor open 8.2 | white box 6.5 | block isolated 3.4 ms   (648 / 661 / 463 / 23 draws)
  Low bench:  play 4.3  | editor open 2.7 | white box 2.5 ms
  (the editor's numbers draw a smaller canvas: the docks take the rest; white box against editor open is the like pair)
  one drawn 400 m road in play, High bench: 9.8 -> 9.9 ms (+1 draw); Low: 4.4 -> 4.3 ms (+2 draws)
Worker: road build 175 ms the first time (the road system loads into the worker), 8-18 ms after; to the screen
  54-72 ms (the first 760 ms: two programs compiled before showing). City map: one worker job after the editor opens.
Main thread in play: nothing added per frame (no drawn roads: no worker job, no mesh; the editor's frame hooks return
  at once while it is closed)
Per preset: drawnRoads low 1 (no furniture), medium/high/ultra 2
Bench flight: not run this round (the game-side change is the drawn-roads layer, empty unless world.json has roads;
  the first round's bench stands: High fails as it did before the editor, Low passes)
Not measured: phones (Low measured at 1920x1080), Medium and Ultra, a city-wide road network
```

## 14 Oct 2026, third round: Layers' tools wired to the game, tool cursors, what else flight-sim has

**Layers.** Clay's action bar (Group, Ungroup, Merge, Duplicate, Delete) and each row's eye, padlock and trash now mean
something for every row of the game's:
- *Eye.* On the world rows (sky, ground, sea, inland water, street life) and on a block's rows (the block, its
  Buildings, its Plants, "Isolated blocks") it hides that part from the view while editing, saves nothing, and play
  shows everything (`viewHide`; a group whose `data.view` names its module). On a building, plant, structure,
  hand-built model, named area or drawn road it hides it in the game (saved, as Hide in Properties did). On a group
  it hides what the group holds, read through the groups (`shown`, as flight-sim's road network reads it).
- *Padlock.* A locked row (or anything in a locked group) has no gizmo and is not picked in the view (status says
  so); on a block's row it locks the block, which leaves isolation (undo unlocks and isolates it again).
- *Trash / Delete.* Unchanged for the city's rows (a building or model is hidden, a copy removed). On a block's row,
  or "Isolated blocks", it stops isolating; a block's Buildings and Plants cannot be deleted.
- *Duplicate.* Copies what the game can make more of: a structure (a copy of its design beside it), a drawn road, and
  groups of only those; for the rest the status line says why not.
- *Group / Ungroup / drag.* Free for the city-wide rows; a building or plant of a block stays in its block (grouped
  with others of it, inside it). Groups made in Layers, and what is filed in them, are kept in `world.json`
  `layers` (`src/editor/layout.ts`); groups made among a block's buildings go with the block.
- *Merge.* Clay's own: drawn roads weld into one; nothing else merges (it says why).
Two fixes on the way: the sea and the inland water are both `water`, so the inland water's row had been sent to the
sea's module and showed the sea's Properties (`moduleOf`, `propertiesFor` by id).

**Cursors.** Clay's `cursors.ts` copied unchanged: each tool's toolbar glyph as the view's cursor (white with a dark
halo, pointer tools aiming with the tip, the zoom with its lens), orbit's and pan's in camera modes. Baked in an
effect and handed to the canvas as a CSS variable, so the camera's own drag cursors still win while it drags.
The zoom tool also steps in on a click and out on an Alt-click, as in flight-sim.

**What else flight-sim's editor has, and whether Accra wants it** (not brought, for Kobina to choose):

| Flight-sim | For Accra | Note |
|---|---|---|
| Place Building (`buildings`) | high | Clay's are boxes with a window texture; the way to make new buildings is the game's own generator taking a footprint (synthetic pack records), with Clay's place tool |
| Assets (`assets`: GLB library, procedural prototypes, group arrangements) | high | placing props and models from a shelf; drawn by the game, one instanced draw per model |
| Power lines (`powerlines`) | medium-high | poles and catenary wires along a line; Accra's streets are strung with them (the pipeline's `cables_` layer) |
| Paint Texture (`terrain` paint) | medium | painting the ground classes (laterite, grass, sand, concrete) into the class texture the terrain reads |
| Bridges and tunnels (`bridges`, `tunnels`) | medium | decks and piers carrying a drawn road; Accra's footbridges and interchanges are the roads session's own kits |
| GLB export, project Save/Load | medium | an isolated block out to Blender and back |
| Sculpt (raise, lower, flatten, smooth, noise, erosion) | low-medium | the ground is the DEM with the pipeline's grading; height edits move every road and building on it |
| Vegetation layer, water bodies, rivers | low-medium | paint covers the plants; water would need gpuocean's inland mask |
| Text, sound, fx, rocks, aquatic, settlements, clouds, weather, lighting, materials | low | the game has its own labels, sky and lighting; no audio yet |

Not measured as a frame cost: nothing here runs per frame (the cursor is set when the tool changes; the eye on a
group re-hands its rows to their modules once).

## 15 Oct 2026: terrain sculpting

Kobina asked for every tool of the survey, sculpting first, then placing buildings, then the rest.

**Sculpting** with Clay's own brushes (Raise, Lower, Flatten, Smooth, Noise, Erosion; flight-sim's kernels, strength
modifiers and readout copied unchanged). The game's heightmap is 31.25 m, too coarse to flatten a plot, so the
sculpting is a layer of its own: metres added on a 3.906 m lattice (128 cells a 500 m block, the finest terrain mesh's
spacing), kept as 129 x 129 tiles for the blocks that were sculpted (`src/gen/sculpt.ts`). It is added last in
`TerrainSampler.heightAt` (so the main thread, the generation workers and the drawn roads all stand on it) and, mirrored,
in the terrain's vertex shader from one RGBA half-float atlas (`src/render/sculptAtlas.ts`: per texel the metres and
their slope east and north, so the normals bend without a fragment sampler, which the terrain has none of to spare;
the atlas's first tile is the block table). One fetch a vertex where a block is not sculpted, two where it is; not in
the shader at all (SCULPT 0) until there is sculpting. The CDLOD culling boxes grow by the highest raise and deepest
cut. The grass blades' field takes it too.

Clay's kernels run on one whole-world heightfield; Accra's would be 42 million points, so each stamp gives them a
heightfield round the brush (the ground there, sculpting included) and writes back what changed (into every tile a
point is in: borders are shared). As in Clay, the strokes of one brush within two seconds are one row in Layers under
"Sculpted ground" (eye leaves it out, trash removes it, one undo step a stroke). The ground follows the brush live
(the main thread's heights and the atlas, rows updated in place); at the end of a stroke the workers get the new tiles
and the blocks' buildings, details, roads, walls and plants, and the drawn roads, are made again on it. Saved in
`world.json` `sculpt.layers` (centimetres, base64; a tile is 44 KB there) and loaded into the terrain data before any
worker or sampler sees it, so play stands on it from the first frame.

Checked: a 90 m raise of 13 m at Maamobi; the GPU's ground under the pointer (the picker's depth) and the CPU's agree
to 0.1-0.2 m; hide, show, undo, redo; the saved form reloads to the same heights (to the centimetre).

```
Perf: terrain sculpting
Scales with: sculpted blocks in view (two vertex fetches a vertex there, one elsewhere once any sculpting exists);
  the atlas is 2 MB to start (32 tiles), doubling as needed; nothing without sculpting
Frame (uncapped median, 240 frames, 1920x1080, High, M3 Pro, load average 4.2-4.7 from other sessions;
tools/editor/sculptprof.mjs, the sculpted/empty pair interleaved x3):
  bench: no sculpt code 16.3 / 15.9 ms | sculpted block in view 15.9 | code in, no tile 15.7
  air:   no sculpt code 13.9 / 14.4 ms | sculpted block in view 14.2 | code in, no tile 14.4
  (differences inside the run-to-run noise of this load; the absolute numbers are this loaded machine's)
Main thread while sculpting: a stamp of a 90 m brush 1.9 ms at most (40 stamps a second at most); nothing per frame
Workers: the stroke's blocks made again (one chunk job each per layer)
Not measured: Low and Medium, phones; a quiet machine
```
Not live while sculpting (they follow on the next load): the footbridges (their own worker's terrain) and street life's
agents' heights.

## 15 Oct 2026: placing buildings; placeholders that move hand-built models

**Place Building** (toolbar, the Buildings panel, Assets): Clay's categories (house, cabin, barn, farm, warehouse,
shop, industrial, city block, skyscraper) as the game's kinds of building, and Accra's own (compound house, bungalow,
villa, block of flats, shops and flats, office, tower, hotel, kiosk, church, mosque, school block, market shed, fuel
station, unfinished). Clay draws its own boxes; here a placed building is a footprint (a turned rectangle) the game's
generators build like any building of the city: the block's placed buildings are a small pack of their own
(`src/gen/placedBuildings.ts`), built by the M5 kernel (High, Ultra) or the plain shells (Low, Medium) with their
roof, walls and colours, and their mesh is merged into the block's (no draw of its own; a tower added 40 vertices to
its block on High, 14 on Low). Saved in `world.json` `blocks["ci,cj"].placed`; moved across a block line it moves
lists. A block with none of the city's buildings builds its placed ones alone.

**Stretch** (X) for every building: a placed one's footprint and floors; one of the city's (a "placeholder" of the
packs, M5, plain or authored) stretched about its centroid along its own axes and in height (`sx`, `sz`, `sh` in its
edit; the authored buildings' outline is stretched too).

**Placeholders for hand-built models.** A placed building can stand in for a hand-built model (Properties → Stands
in for): the model then stands where the placeholder is, turned and stretched with it (hand-built models take a
stretch now, `LandmarkEdit.scale`), and the placeholder's shell is not built. The model's own row takes the
placement, so Save writes it into `world.json` `landmarks`, which the game loads; undo takes both back.

Not done: writing a moved hand-built model back into its Blender site file (`blender/sites/*.json`): the registry
(`tools/hero/landmark_registry.py`) would also have to move the footprints it clears. The world edits carry it now.

## 15 Oct 2026: assets (Clay's asset library), placeholders for custom models

**Place Asset** (toolbar; the Assets panel's Asset Library; drag a card into the view): Clay's asset browser, its
library copied byte-identical (`vendor/sculptor/modules/assets/`): 33 procedural props and buildings, its six
arrangements (beach, car park, farmyard, harbour, roadside, rock field: placed as a group of pieces, each its own row,
one undo), and every `.glb` dropped into `vendor/sculptor/model-assets/<Category>/` (none yet: flight-sim's 52 models,
211 MB, are mostly third-party with unchecked licences, so they wait for Kobina). **Import GLTF / GLB** keeps the file
with the world through the dev server (`POST /__asset` → `public/edits/assets/`, listed in `world.json` `assetFiles`);
without the dev server it is Clay's session-only import. Clay's fit (a downloaded model brought to its category's
size) applies to models, off in Properties. An asset stands where it is clicked: on the ground or on the roof the
click met (a rooftop tank). Move and Turn keep it on the ground (its Lift in Properties), Stretch scales it along its
own axes, Swap model keeps its placement, Duplicate makes a record of its own. Saved in `world.json` `assets`.

**Placeholders.** Any placed asset can stand in for a hand-built model (it then moves, turns and scales the model,
which saves into `landmarks`, and the placeholder is not drawn) or for a custom model of the library (drawn in its
place). Linking takes the model at its own size; from then on the placeholder's transform is the model's. The
library has a plain "Placeholder box" for blocking out; a piece whose model the library lacks (Clay's road cones are
a flight-sim model) draws as Clay's placeholder box.

**Drawn by the game** (`src/render/placedAssets.ts`), in play as in the editor: each model is made or loaded once; its
plain materials fold into one shared material (colour, roughness, metalness and glow on the vertices, lit at night by
the street lights' pools as the street furniture is), its parts merge, and it is one InstancedMesh per 500 m block
holding every placement of it there (frustum-culled, and dropped beyond `Quality.placedAssets`: 800 / 1,200 / 1,800 /
2,500 m). Named as street furniture, so the lighting gives them the props' shadows (nearest two cascades, High and
Ultra) and the probes skip them. The look material's programs are used by a warm-up triangle when the drawer is made
(while the city loads when `world.json` has assets, else when the editor first opens), and new models are made one a
frame. A slider or gizmo edit moves the asset's instances at once and rebuilds the batches 0.4 s after it rests.

Also fixed: a placed building copied with Duplicate kept the original's id, so the copy overwrote the original's
record (the check now duplicates one and finds two records).

### Perf

```
Perf: placed assets (Clay's asset library)
Scales with: models in view x 500 m blocks in range (Quality.placedAssets 800 / 1,200 / 1,800 / 2,500 m), not placements
Frame, shown -> hidden (uncapped interval, median of 3 x 240 frames, M3 Pro, Chromium, 1920x1080, High,
  300 assets of 10 models within 300 m; machine load average 11 to 13 throughout, so absolute times are inflated):
  street (25 m up): 11.70 shown / 11.80 hidden ms (earlier run 11.80 / 11.70): no difference above noise
  air (300 m up): 14.70 / 14.60 ms (earlier run 14.60 / 14.60)
Batches: 44 (street) / 37 (air) for 300 assets; 96 / 84 before the materials were folded
Draws: +15 to +100 (main pass, two shadow cascades, AO), depending on what is in view; triangles +0.2 to 0.3 M
GPU memory: +0.2 MB (204 kB of model geometry, 64 B an instance)
Main thread: first build of 10 new models, longest frame 27 to 31 ms (350 to 410 ms before the warm-up and one model a
  frame); an edit's rebuild of all 300: 2 to 4 ms of work, longest frame 23 to 30 ms against a loaded 12 ms baseline
Off (no assets in world.json): nothing imported, built or drawn; the frame loop's test is one null check
Per preset: low 800 m, no shadows; medium 1,200 m; high 1,800 m, props' shadows; ultra 2,500 m
Bench flight: not run (world.json has no assets, so the flight runs none of this code)
Not measured: other hardware; a GLB model (none in the library yet); Low and Medium (same code, shorter range)
```
Tools: `node tools/editor/assetprof.mjs [--q=high] [--n=300] [--rounds=3]`; `tools/editor/check.mjs --steps=assets`.

Not done: the hand-built models as library entries (a faithful copy needs the landmark layer's worker reader and the
authored materials; a placeholder linked to one moves the original instead); writing a moved hand-built model back
into its Blender site file.

## 15 Oct 2026: painting the ground

**Paint Ground** (toolbar; Clay's Paint Texture: its bar of layer swatches, radius, strength, Shift to erase, and its
brush's falloff from `SplatMap.paint`). Clay paints four splat weights over its own biome blend; here the layers are
the game's ground classes (laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete), on the pipeline's 10 m
cells. A painted cell takes the class from 96/255 of strength on (its ground textures close up, the grass shader and
the grass blades follow it) and the class's colour over the photograph as strongly as it was painted, keeping a
little of its light and shade. Water is never painted over (the water tools' job). Strokes of one class within two
seconds are one row under "Painted ground" (Clay's coalescing, as sculpting); a later row paints over an earlier
one, an eraser row takes paint back, the eye and Delete leave a row out, and a row can be given another class whole in
Properties. Saved in `world.json` `paint` (a strength a cell of each block a row touched).

How it is drawn: the class texture becomes two bytes a cell (`src/render/groundPaint.ts`: the painted class and
strength in the second), read in the same `texelFetch` the terrain's fragment shader makes already, behind a
`PAINT` define (`src/render/terrain.ts`): a world without paint keeps the one-byte texture and the shader as it was.
A world with paint compiles it in at load with the city's programs and paints the classes when they arrive; in the
editor, picking the tool makes it. A stroke updates the touched cells' row spans of the texture (three's ranges
are one row each, counted in four components a texel whatever the format, and not used before the first upload).

Also fixed: `WorldEdits.load` copied only the parts it knew, so saved `assets` (since 738f83a) would have been dropped
on the next load; it keeps every part now. The check's `reload` step saves a world with paint and an asset into the
browser's copy and loads it again (a static build: the dev server reads the file).

### Perf

```
Perf: painted ground (Paint Ground)
Scales with: pixels of the detail domain (one fetch they make already, a few multiply-adds); no per-frame CPU
Frame, PAINT 1 (25 blocks painted round the view) -> PAINT 0 (uncapped interval, median of rounds x 240 frames,
  M3 Pro, Chromium, 1920x1080, High; load average 6 to 19, so absolute times are inflated):
  street (25 m up, 6 rounds): 11.70 vs 11.50 ms (+0.2, ranges overlap: 11.1-12.1 against 11.2-12.2)
  bench (150 m up, 3 rounds): 13.90 vs 14.00 ms
  air (600 m up, 3 rounds): 12.30 vs 12.40 ms
Draws: none added. GPU memory: +6.4 MB (the class texture at two bytes a cell) only for a world with paint; CPU +12.8 MB
Main thread: a stamp composes the touched blocks' layers (2,500 cells a block) and updates their rows
Off (no paint): nothing made, the shader as it was (PAINT 0); no Quality field: paint is the world's data, like sculpt
Bench flight: not run (world.json has no paint)
Not measured: other hardware; Low and Medium (same shader path)
```
Tools: `node tools/editor/paintprof.mjs [--poses=street,bench,air] [--rounds=3]`; `check.mjs --steps=ground,reload`.

## 15 Oct 2026: power lines

**Power Line** (toolbar): Clay's (flight-sim `modules/powerlines`: a straight run of poles along its own X, so many
at an interval, wires sagging between them), drawn with the city's own utility pole (`props.ts utilityPole`, now
exported: concrete or timber, its height scaled) and cables (the street detail's cable material, its three conductors
on the cross-arm and the low-voltage line, its sag). Clay's crossarm spread and wire count are the city pole's. Click
the ground; move and turn it with the gizmo; poles, interval, pole height and pole in Properties; a click on a pole
picks the line. Saved in `world.json` `powerLines`. Per 500 m block: one instanced draw a pole kind, on the street
furniture's material and program (an instance colour as the props have, so nothing is compiled), and one draw of
wires; dropped beyond `Quality.powerLines` (600 / 900 / 1,300 / 1,800 m). Lines and placed assets stand on sculpted
ground again when a stroke ends.

```
Perf: placed power lines
Scales with: blocks in range with lines (2 or 3 draws each), not lines or poles
Frame, shown -> hidden (uncapped, median of 3 x 240 frames, M3 Pro, 1920x1080, High, 40 lines of 9 poles; load ~7):
  street: 11.50 / 11.30 ms (ranges overlap: 11.0-11.6 against 11.2-11.3)
  air: 15.20 / 15.30 ms
Draws: +7 at street (poles in the main pass and the props' two shadow cascades, wires); memory 0.2 MB
Main thread: 5 ms to build 360 poles (on load or an edit), nothing a frame but a distance a block every eighth frame
Off (none in world.json): nothing loaded or made
Not measured: other hardware; Low and Medium (shorter range, no shadows on Low)
```
Tools: `node tools/editor/linesprof.mjs [--n=40]`; `check.mjs --steps=lines`.

## 15 Oct 2026: bridges

**Bridge** (toolbar's Bridges group; Clay's): flight-sim's bridges module copied unchanged (`modules/bridges`: its
five structures, beam, arch, truss, suspension and cable-stayed, in wood, concrete, steel or stone; the deck's vertical
alignment, spans, piers and towers against the ground, catenary cables and stay fans, overpasses that hump over what
they cross, grade separation and interchanges; its Bridges panel), all but its React Three Fiber scene. A bridge is
saved with the drawn roads (`world.json` `roads`) and built with them in the same worker job
(`src/workers/drawnRoads.ts`: `buildBridgeMeshes` beside `buildRoadMeshesFromEntities`, on the game's ground), drawn
as Clay draws it: one structure mesh and one deck-markings mesh for every bridge, vertex-coloured, beside the roads'
(`src/roads/drawn.ts`). Click the ground (the deck 14 m above the point clicked, as Clay), move it with the gizmo,
height included; the tool's bar has Clay's Type, Length, Width, Rotation and a deck height over the ground (Clay's
Deck Y is a world height); Properties and the Bridges tab hold Clay's panel (structure, material, the drawn road it
carries, grade separation, interchanges). A click on a deck picks it (an interchange's part picks the interchange
first). White box draws them white.

```
Perf: bridges
Scales with: triangles of the bridges (a 200 m one: 1,600 beam to 4,800 cable-stayed); 2 draws for all of them
Frame, shown -> hidden (uncapped, median of 3 x 240 frames, M3 Pro, 1920x1080, High, 10 bridges of 200 m, all five
  structures, 55k triangles; load ~5):
  street: 12.10 / 12.40 ms;  air: 14.70 / 15.10 ms (shown no slower)
Memory: 1.9 MB for the 10. Draws: 2 (and the structure in the props' shadow cascades)
Worker: 186 to 306 ms for the 10 (19 to 31 ms a bridge) in generation worker 0, every bridge rebuilt on an edit
  (Clay's one-buffer bargain): over the 50 ms a job should take once there are more than two or three bridges; that
  worker's chunk jobs wait meanwhile. If it bites: build each bridge into its own buffer and rebuild only the edited
Off: no bridges, nothing built (the worker imports the bridge code with the roads' only when there are drawn roads)
Not measured: other hardware; the first frame a bridge's material casts a shadow (its shadow program is not warmed)
```
Tools: `node tools/editor/bridgeprof.mjs [--n=10]`; `check.mjs --steps=bridge`.

## 15 Oct 2026: tunnels

**Tunnel** (the Bridges group; Clay's `modules/tunnels`): a bore along its own X with a floor and a portal at each
end (two posts, a lintel, a ring), in Clay's five finishes, made with three's geometries as Clay's scene makes them
(the ring turned to frame the bore: Clay's lies along it) and every tunnel merged into one vertex-coloured mesh.
Clay lights the bore with point lights; none here (the game's night lights are emissive, never lights). Click the
ground (the bore's middle 6 m up, as Clay); move (height too) and turn it with the gizmo; the tool's bar has Clay's
type, length, width, height, rotation and a floor height over the ground, and **Carve Approach**: Clay's
`carveTunnel` rule (the floor under the bore, ramping up 30 m over an approach of 0.55 of its length each side) made a
sculpt layer, "Tunnel cut" under Sculpted ground (`carveLayer` in `src/editor/modules/sculpt.tsx`), so it is undone,
hidden, deleted and saved as any sculpting and the city on it is rebuilt. As in Clay, a tunnel carves only where the
ground is above its floor: sink it through a hill first. Saved in `world.json` `tunnels`.

```
Perf: tunnels
Scales with: tunnels (1 draw for all; ~4k triangles and 31 kB each)
Frame, shown -> hidden (uncapped, median of 3 x 240 frames, M3 Pro, 1920x1080, High, 20 tunnels): street 12.80 /
  13.30 ms; air 12.00 / 11.10 ms with a 16 ms first round on both sides (drift): within the noise
Memory: 0.6 MB for the 20 (indexed, byte colours; 2.7 MB as first written). Draws: 1, and the structure casters'
Main thread: 13 ms to build 20 (on load, or an edit: all are rebuilt); a tunnel ~0.7 ms
Not measured: other hardware
```
Tools: `node tools/editor/tunnelprof.mjs [--n=20]`; `check.mjs --steps=tunnel`.

## 15 Oct 2026: files: open, export GLB and back

**Files** (one menu in the toolbar): *Download edit files* (as before), *Open world file…* (Clay's project Load: a
`world.json` from disk replaces the world edits, is saved as Save saves it, and the page loads again on it; Clay's
project file is its whole scene, the game's is its edit files), and *Export GLB* (Clay's `exportSceneGLTF`, three's
GLTFExporter, binary, only what is visible) on the isolated blocks, or the block in the middle of the view: the
ground under them (a 4 m grid of the game's heights: the GPU makes the terrain, the scene does not hold it), the
city's buildings (the authored ones' packed faces unpacked into quads), walls, roads and street detail of those
blocks with their vertex colours, the hand-built models and street furniture standing there, and what the editor
placed, centred on the blocks' middle at the ground. The game's shaders do not travel: shapes and colours do. The
file's name carries that origin (`accra-43-9-o1750.0_-5250.0_35.5.glb`), and a file with one imported through the
Asset Library is placed at it, on its own origin (`AssetPlace.abs`) in its own units: out to Blender and back, it
stands where it came from. A block: 1.8 MB, 126 ms to make (its longest frame 39 ms; an editor action, nothing in
the frame otherwise).

Also: a model's parts merge only when their attributes agree in layout too (an exported block's colours come in
three and four components; the merge had dropped those parts).

## 15 Oct 2026: text

**Text** (toolbar; Clay's `modules/text`: legible labels placed in the world, a gate's name, a sign, a note). Clay
draws SDF glyphs on a plate in its scene; here a text is a label of the game's labels overlay (`src/ui/labels.ts`
`setTexts`: the DOM pool the place names use, projected every other frame), so it costs no draw and reads the same
from any height: Clay's words, size (small, sign, large), colour and plate, a height above the ground and the range
it is seen within. Ranked over the city's names, it is switched with them (L) and on its own in the Debug drop-up
("Text placed in the editor"). A click on the label picks it. Saved in `world.json` `texts`.
Perf: no draw, no GPU memory; a text is one more item of the labels' loop every other frame (the city has thousands).

## 15 Oct 2026: the status bar cleaned up, Layers' right-click, the Sky as a group

Kobina's list (15 Oct 2026), and what each became:
- *Play button* off the status bar (the toolbar's Play and T leave the editor); in play mode the bar keeps *Edit*.
- *Copyright*: off the bar, into the Debug drop-up as a link ("© Copyright and map data") that opens a modal with the
  credits (`src/editor/ui/Credits.tsx`). Note: OpenStreetMap's attribution guidelines and Google's terms ask for the
  credit to be visible where the map is shown, not one click away; the modal is what was asked for, and the
  licences' wording is in the reply to Kobina.
- *Trees* switch: into the Debug drop-up (a "World" section of what extensions add).
- *Tool* readout: gone. *History*: a delta glyph and its count. FPS, selected, history and unsaved: one row of
  icons and numbers.
- *Night* switch: gone from the bar; the Sky's own row has flight-sim's time-of-day slider (its graduated slider and
  nine stops, its sun model tilted for Accra's 5.6° N: the noon sun a little to the south); more than 4° below the
  horizon is the city's night. The N key still switches night.
- *Sky* as flight-sim's group: Sky (time of day, look) with Stars, Sky backdrop, Sun, Moon, Clouds under it, each a
  settings row of its own; Moon (phase, moonlight) and Stars (brightness) tune the volumetric sky's night look
  (High, Ultra). What the single Sky row saved before is read from there (`movedFrom`).
- *Where you are*: a pin; hovering it opens a drop-up with the place, street, height, speed, position and buildings
  loaded (its readout timer runs only while it is open).
- *Blocks* and *Isolate*, and *White box*: from the toolbar to the status bar.
- *Graphics quality should…*: the sentence was cut off; asked.
Layers: a right-click on a row opens Clay's context menu with View (the camera flies to it; a group, to what it
holds), Hide or Show, Lock or Unlock, Duplicate and Delete (greyed with the reason where the row cannot be).
Copied from flight-sim unchanged: `atmosphere/{spec,presets,timeAxis,sunPosition}.ts`, `ui/graduatedSlider.ts`, and
`ui/GraduatedSlider.tsx` as `GraduatedSliderView.tsx` (flight-sim imports it with its `.tsx` extension to get past
the case-only clash with `graduatedSlider.ts`; this project's TypeScript settings do not allow that import).
Perf: nothing per frame; the bar holds fewer elements and its location readout runs only while its drop-up is open.

## 15 Oct 2026: walls and roads picked and edited, walls drawn

**Walls.** The city's compound walls (the pipeline's plots stage: a few hundred lines a block, built by the generation
workers on High and Ultra near the ground, `src/gen/walls.ts`) are picked by a click in an isolated block (a row
under the block's new Walls group, which also lists them all when opened), and Properties sets a wall's height,
material (white panel, cement render, bare block, metal sheet, site hoarding) and colour; the eye or Delete hides it.
**Draw Wall** (toolbar) lays new walls: click along the ground (a point snaps to a wall's corner within 1.5 m), Enter
or a double-click ends it, Esc drops it; the bar sets the next wall's height and material. Drawn walls are rows under
"Drawn walls", moved and turned with the gizmo, and built by the same code as the city's (`buildWallMesh` takes the
editor's edits: hidden, height, material, colour by the wall's index in the block, and the drawn lines). Saved in
`world.json` `blocks["ci,cj"].walls` (`edits`, `added`: a drawn wall in the block of its first point; every block it
crosses is rebuilt). The editor's worker reads a block's walls for picking (`blockWalls`). No draw added: they are in
the block's walls mesh. Not on Low and Medium (no walls layer there).

**Roads.** With the select tool, a click on a road picks the stretch under it: a minor road (ways.json: tertiary down
to tracks) by its id, whose surface can be set as the surface tool sets it, or a named road's stretch (names.json:
the main roads too), with its name, kind and length. Both are rows under "Streets picked", highlighted along their
centreline. What the city's roads can be changed into beyond their surface (width, lanes, markings, hiding a stretch,
realigning it) is asked of Kobina: they are baked by the pipeline's roads stage into merged surfaces, so it is either
an edit the pipeline reads (city-edits.json, as surfaces are) or a stretch replaced by a drawn road, which needs the
roads generator to leave the stretch out.

## 15 Oct 2026: the city's roads edited, baked by the pipeline (Kobina's answers)

Kobina: road edits recorded for the pipeline "with a twist": a ghost road showing the edit until it takes effect on
save and reload. (He also said to drop "Graphics quality should…", keep the copyright in Debug's modal, build the rest
of the survey at the game's quality rather than flight-sim's toy models, and make the asset library worthy of Accra.)

- **Picking.** A click on any road with the select tool picks it by its OSM way: the editor's road index
  (`public/data/v1/ways-edit.json`, 47,654 roads, 3.1 MB, loaded the first time a road is clicked; written by the roads
  stage's `write_edit_index`, or from the last run by `tools/editor/edit_index.py`). Its row (under "Streets picked")
  shows name, kind, width, lanes, surface and length, and makes an edit: "A stretch here" (120 m round the click) or
  "The whole road". Without the index the old pickers (minor roads, named streets) still work.
- **Edits** are rows under "Road edits": the stretch (from, to, in metres along the way), width, lanes, surface, taken
  out (or the eye), reshaped (round handles on the ghost dragged along the ground; double-click adds or removes one; the
  ends stay where the stretch meets the rest of the road). Saved in `city-edits.json` `roads`
  (`{id, way, t0, t1, width?, lanes?, surface?, hidden?, line?}`, fractions of the way's line as the stage lays it out).
  `EditStore` now keeps every key of the file (the pipeline's hand-set `lanes` and `signals` would have been lost on
  the first save from the editor).
- **The pipeline** (`roads.py road_edits`, `edit_pieces`): an edited stretch becomes a way of its own (it keeps the
  way's id and tags; the cut is a new node both sides share, ids from 9e15 up), hidden ones are left out, the width and
  lanes are set after `fix_lanes` and count as measured (the buildings beside it do not narrow it), a reshaped one
  takes its line and is left alone by the dual carriageways' sideways moves. Checked in a sandbox (the stage run as
  `traffic.capture` runs it, writers off, edits from a temp file): Oxford Street's stretch came out 16 m / 4 lanes beside
  the rest at 9.8 m / 2, a hidden residential road was gone, a reshaped one had its three points and concrete.
- **The ghost** (`src/editor/roadGhost.ts`): one mesh while the editor is open: the stretch as it will be (cyan, its
  lanes dashed), hatched red when taken out, its surface's colour for a surface-only edit, and dashed orange edges where
  it is now; pulsing while a bake runs. `ways-baked.json` now lists the road edits the packs hold.
- **The bake** (`tools/vite.world.ts`, `/__bake`; `src/editor/bake.ts`): Save on the dev server starts it when an
  edit is not baked: roads, the interchange and footbridge kits, then traffic and plots when a width, lanes, line or
  presence changed (plots is about 9 minutes), pack into `pipeline/cache/bake/v1`, then only the road (and wall) packs
  copied by checksum and their manifest entries merged (`docs/data-report.md` kept). Road edits' Properties show the
  step and the time left, then "Reload". Not run for real yet (it rewrites the packs every session loads): the kits
  re-made from the current stage came out byte-identical, and a staged pack reproduced every live road, building and
  wall pack byte for byte, so a bake changes exactly what the edits change.

Perf: nothing in play (the index, the baked list and the ghost exist only once the editor picks a road or the file
has edits); in the editor one draw for all ghosts. Pack size unchanged (the edit index is 3.1 MB, editor only).

## 15 Oct 2026: the props kit (assets worthy of Accra)

Kobina: "improve the quality and textures of the assets to make them worthy of a city the kind that Accra is". Clay's
library was 28 flat-coloured procedural props (no textures) and the game's street furniture is flat-shaded too.

- **Textures** (`pipeline/accra_pipeline/props_textures.py` -> `public/textures/props_{albedo,normal,orm}.ktx2`,
  `props.json`): one 2D array of 24 layers at 512 px. 13 CC0 ambientCG scans (painted steel chipped to bare metal,
  rusty paint, galvanised and painted corrugated sheet, rust, timber, painted boards, plastic, canvas, rubber, concrete,
  steel, plywood); where a scan is paint its albedo is the paint's shading on grey and the paint mask is ORM.b, so a
  tint keeps the scratches, chips and rust under it (masks gated by brightness: a pink-edged scratch on red paint is
  bare steel). 22 original signs, two a layer, lettered with OFL / Apache fonts, invented names: ten hand-painted shop
  boards (God is King Enterprise, Vulcanizer, Mobile money, Chemical seller, Sweet Mother chop bar...), six printed
  billboards (Volta Water, Akwaaba Bank, Labadi Paints, Sunrise FM, Gold Coast Malt, Kente Telecom), a chapel and a
  school board, four canoe paintings (God's time is the best, Sea never dry, No king as God, Onyame nhyira), all
  weathered. 1.6 MB.
- **Material** (`src/render/kit/material.ts`): one MeshStandardMaterial program (front and two-sided) for every kit
  model: layer, paint, metalness, glow per vertex; normals by a screen-derivative frame (no tangents); AO into the
  indirect light; the placement's own colour repaints the paint (Properties: Paint); a surface without paint is
  multiplied by its colour (soot on an oven). Quality.kitTex: 2 everything (Medium up), 1 the colours only (Low: 1 MB;
  the signs still read), 0 each layer's mean colour.
- **Models** (`src/render/kit/build.ts`, `models.ts`): 39 library entries in five categories listed first: container
  shops (6 trades, a 20 ft container with its hatch propped as an awning, shelves of goods, its sign, on blocks),
  kiosks (4), a table-top seller under an umbrella, market umbrellas, a market shed, event canopies with monobloc
  chairs, the plastic chair and table, Polytanks (on a stand, large), a generator, a skip and a wheelie bin, a 30 m
  telecom mast, billboards (6), signboards, fishing canoes (4: a lofted hull, the painted band and motto down both sides
  reading right on each, thwarts, outboard, flags, nets), a fish smoker, a truck pusher's cart. Real sizes. Three Accra
  arrangements as Clay's groups: Roadside trade, Fishing beach, Outdooring.
- **Clay's 28 props made over**: their wood, metal, paint, rust and canvas parts drawn in the kit's layers (rocks,
  leaves, hay and lamps keep their plain look).
- `tools/editor/kitshots.mjs`: every model on Black Star Square, a photograph each and a sheet
  (`docs/screens/kit/sheet.jpg`).

Perf (M3 Pro, Chromium, 1920x1080, High, uncapped, median of 3-4 x 240 frames; the machine was loaded, load 7-13):
300 kit models within 300 m: street 7.6 -> 7.9 ms, air 10.9 -> 11.2 ms (+0.3, about the run spread), +119 / +133
draws (with the shadow passes), +0.8 / +0.9 M triangles counted over passes, GPU +8 MB (textures about 7 MB, once).
First build of the lot: longest frame 29-42 ms (the models are made on the main thread, one a frame: to move to a
worker); an edit after: 13-16 ms. Before trimming (produce, chairs, ribs, fish, rails) it was +0.8 ms. Every model is
now drawn no farther than 150 m plus 70 times its size (a chair to about 230 m). 300 of Clay's props made over:
within noise. Heaviest models: canopy with chairs 2.4k triangles, canoe 2.1k, container shop 1.8k.

## 15 Oct 2026: water bodies and rivers

Clay's water is a WebGL port of gpuocean with its own coast field per body, and its rivers draw a stand-in strip;
the game's water is the pipeline's: water-class 10 m cells over ground flattened to the water's level, painted by the
terrain (Low, Medium) or under gpuocean's inland water (High, Ultra), the terrain's edge being the water's. So a body
drawn in the editor is made the same way, of two layers the editor already has, filed under its row
(`src/editor/modules/water.tsx`):
- its bed: a sculpt layer (`shapeTiles` in sculpt.tsx): the ground inside at the water's level, a 6 m shore 0.3 m
  above it, then 10 m back to the ground as it was;
- its water: a paint layer of the water class over the 10 m cells whose middles are inside (a river's out to 3 m past
  its edge, so a narrow one stays whole), painted after every other layer.
**Lake** (toolbar): click round the shore, Enter or a double-click closes it; its level fills it to the lowest point
of its shore (Properties: Level, Fill to its shore). **River**: click along its course from its source; 16 m wide
(12 to 120), its level falling from its source to its mouth (both in Properties). Round handles reshape either (drag;
double-click on the outline adds one, on a handle removes it). The outline drawing is `src/editor/draw.ts`, for the
tools that lay areas and lines next. Saved as world.json `water` (outline and levels) and its layers in `sculpt` and
`paint`, so the game builds them with no editor and no new code. Checked by clicks on the canvas (`check.mjs
--steps=water`, dev and static builds): the ground inside at the level, the cells water, undone back.
Perf: nothing new at run time; a world with water bodies has paint and sculpt (the paint's second byte: +6.4 MB GPU;
the sculpt atlas), as any painted or sculpted world does. Edges follow the 10 m cells, as the city's lagoons do.

## 15 Oct 2026: planted areas

Clay's vegetation layer scatters cones and icosahedra over its whole world; here an area is the game's vegetation.
**Plant Area** (toolbar): click round it, Enter closes it; Properties: presets (City mix, Palm grove, Woodland, Mango
orchard, Shrubs, Casuarina windbreak), plants a hectare (10-1,200), the size classes, the seven species' weights,
"Take out what grows there first", Scatter again; handles reshape it (`src/editor/modules/vegAreas.tsx`). The plants
are not stored: each block it covers keeps a mask of 5 m cells where it may plant (inside, off water, off cells a
quarter covered by buildings, off the roads of the editor's road index: 1.7 kB a block) and the planting's numbers
(`blocks[...].plants.areas`), and the generation workers scatter them with the block's plants
(`src/gen/worldEditsPlants.ts scatter`): one plant in each square of a grid of the area's spacing laid from the world's
origin (a block and its neighbour agree), jittered by its hash, species, size, width, height and tone from it, thinned
by the preset's vegetation density as the city's plants are. No draw added; the plants cost what the city's do.
Worker time: a whole block at 1,200 a hectare (30,043 plants) 2.0 ms (median of 7). The outline handles of water
bodies and planted areas are one helper now (`draw.ts` addOutlineOwner). A planted area in a block the pipeline left
without plants shows after a reload.

## 15 Oct 2026: settlements

Clay's settlements are Townscaper towns and its building libraries round a circle; here a settlement is laid out the
way Accra's neighbourhoods are and built by the city's own generators (`src/editor/modules/settlements.tsx`).
**Settlement** (toolbar): click round it, Enter closes it. Patterns: compound houses along footpath lanes (Nima,
Jamestown: 17 x 15 m plots, 4 m lanes, 1-2 floors, unwalled, irregular), bungalows behind walls (Dzorwulu, Tesano),
estate villas (East Legon), blocks of flats, shops with flats over them, a growing edge (scattered, unfinished);
Properties set plot width and depth, lanes, the share built, floors, walls, the lanes' direction (or along the
outline's longest side) and Lay out again. Rows of two plots back to back between lanes, every plot fronting one;
plots not wholly inside, or on water, the city's buildings or a road, are left empty. Each plot's building is a placed
building's record and, walled, its compound wall with a gate on the lane is a drawn wall's: built like the city's (in
the block's mesh; walls on High and Ultra), marked with the settlement's id and not rows of their own (seedPlaced and
the walls' seed skip them); a change lays them out again. Saved in world.json `settlements`.
Layout time (main thread, 20 ha): compound houses 395 buildings 2.2 ms; bungalows 108 buildings and 108 walls 0.7 ms.
The blocks are then built again by the workers as any building edit is; the buildings cost the frame what the city's
do (no draw added).

## 15 Oct 2026: fishing beaches, and the making of all of it moved off the main thread

**Fishing Beach** (toolbar; Clay's Aquatic made Accra's): an outline over the sand and the water off it (Jamestown,
Chorkor, Teshie): canoes drawn up near the water with their bows down the beach (the ground's slope), canoes afloat
heading into the swell, fish smokers back from the water, umbrellas between; sand and sea told apart by the ground
(below the sea's level, or the water class). They are placed assets the zone owns (marked `zone`, no rows of their
own; `setZoneAssets`), laid out again from its numbers and seed. Canoes afloat ride the swell in the kit's floating
program (`KIT_FLOAT`: a heave and roll from the clock, `uGrass.x`, a phase per instance; a few instructions a vertex,
nothing on the CPU; warmed with the others). Saved in world.json `aquatic` (`src/editor/modules/aquatic.tsx`).
Check (`--steps=aquatic`): 12 canoes drawn up, 6 afloat, 4 smokers, 3 umbrellas on 1.1 ha below the lighthouse.

**Off the main thread** (Kobina, mid-task: "remember to move the drawing of all these things out of the main thread").
A new worker, the place worker (`src/workers/place.worker.ts`, its jobs in `src/gen/place/`, the page's side
`src/render/placeWorker.ts`), started the first time something placed needs making, holds the same ground as the
generation workers (the terrain data, 7.2 MB, the ground classes when they arrive, the editor's sculpting kept in step
at each stroke's end) and the editor's road index, and makes:
- the placed assets' models (kit models, Clay's procedural props made over, GLBs with their images as RGBA bytes:
  `src/render/assetGeo.ts`) and batches (which placements, their matrices, colours, bounds, the largest stretch);
- the road index (read and packed into typed arrays; the page gets a copy and picks by binary search, nothing built
  on the page) and the road edits' ghosts;
- a water body's bed and water tiles, a planted area's masks, a settlement's and a fishing beach's layouts;
- the power lines' poles and wires, the tunnels' merged geometry (both earlier rounds' work, made on the page until
  now).
The page wraps the arrays in buffers, sets the bounds the worker sent (no bounding-sphere pass over vertices or
instances), compiles before showing, and draws. What moved, timed on the page as it ran before (loaded machine): the
39 kit models 76 ms, 9 of Clay's props 13 ms, batching 300 placements 0.4 ms, the road index 154 ms (9 parse + 145
pack), a planted area's mask about 80 ms a block (10,000 road lookups at 8 µs). What is left on the page: WebGL
calls (buffers, programs, uploads, draws), a click's road lookup (8 µs), the outline drafts and handles (a few points),
and the editor's own state. Not moved (earlier rounds, still on the page): a sculpt or paint stroke's brush, and the
composition of sculpt and paint layers into the ground (a few tiles a stroke).

## 15 Oct 2026: weather

Clay's Weather (global FogExp2, CPU-simulated rain points, a point light for lightning) made the game's
(`src/render/weather.ts`, the Weather row under Sky in `world.tsx`): presets Clear, Harmattan, Overcast, Rain,
Thunderstorm, each setting the row's rain, dust, wind and lightning, the Sky row's look (Kobina's sky presets: partly
cloudy, hazy, stormy evening, thunderstorm) and the Clouds row's cover (High, Ultra), all of them then the rows' own
values to change and save.
- **Rain**: one draw of streaks round the camera, placed and moved entirely in the vertex shader from the instance
  number and the clock (a box of 70 m wrapping round the camera, slanted by the wind, a pixel and a half wide whatever
  the distance); lighter rain folds the rest away in the vertex shader. Quality.rain: 1,500 / 3,000 / 6,000 / 9,000.
- **Wet**: `shared.uWet` in the city's materials (`materials.ts wetPatch`: buildings, M5 and hand-built, terrain,
  roads and road decals): darker and glossier, most where a surface faces up; it comes on over a minute of rain and
  dries over five; a branch skipped at 0, no program changes.
- **Harmattan dust**: the haze distance drawn in on a log scale towards 900 m and three's fog with it, the haze tinted
  dust-coloured, and the sky's atmosphere thicker and whiter (turbidity, Mie scattering, fog, baked again).
- **Lightning**: in rain with lightning on, a flash every 4-18 s: a full-screen additive quad for a tenth of a second.
Perf (`tools/editor/weatherprof.mjs`, 1920x1080 High, uncapped, 4 rounds x 240 frames, interleaved; the machine was
very loaded, load 9-12, frames 14-19 ms against 8 when quiet): heaviest rain and wet against clear: street 14.40 ->
14.70 ms (+0.3), air 19.80 -> 18.50 (noise); one draw added while it rains. Not measured quiet.
To polish: the sun's light stays strong under a storm sky (it should follow the cover); no splashes or puddles.

## 15 Oct 2026: effects

Clay's Effects (a stub in flight-sim: the tab, the `fx` kind, the Sparkles icon) made the game's: the Effect tool
(`place.fx`) puts down smoke where the ground is clicked; Properties sets its kind (smoke, thick smoke, fire, dust,
spray, steam), strength, size, height above the ground and colour (`src/editor/modules/fx.tsx`, Layers "Effects").
A fishing beach's smokers smoke on their own (two in three; the zone's, saved with its id). Saved in world.json `fx`.
- **Drawn** (`src/render/fx.ts`): every particle an instance of one quad; the place worker (`src/gen/place/fx.ts`)
  gives each its emitter, kind, numbers and phase, by 500 m block, and the vertex shader does the rest from the clock
  (rise slowing as smoke cools, spread, growth, the Weather's wind leaning it over, the fade in and out, and out near
  the camera and at the end of the range). Fire is additive and short-lived, white-yellow to orange to red; spray is
  thrown up and falls in a ring. The puff is a 128 px RG texture made in the worker once: four lumpy noise puffs and
  how the sky lights each (lighter on top). Lit by the shared night amount; three's fog on the blended ones.
- Per block: one blended draw and, with fire, one additive; programs compiled before they are added. Nothing on the
  CPU a frame but the clock (and the wind, the night and the blocks in range every eighth frame).
- Quality.fx (particles an emitter at strength 1): 12 / 20 / 32 / 48; Quality.fxRange: 600 / 900 / 1,300 / 1,800 m.
Perf (`tools/editor/fxprof.mjs`, 1920x1080 High, uncapped, 4 rounds x 240 frames, interleaved, effects 40 m off at
Black Star Square from 9 m up and 380 m off from 250 m up; machine loaded, load 5.5-7): one of each kind (195
particles): ground 7.20 -> 7.20 ms, air 8.50 -> 8.60 (no difference above noise). A worst case, a dozen thick smokes at
twice the size and strength filling the view (1,092 particles): ground 7.30 -> 8.20 ms (+0.9, overdraw of big puffs
close to the camera), air 8.70 -> 8.80. Two draws a block with effects.
To polish: smoke takes no light from a fire under it at night; the spray reads as a cloud from far off.

## 15 Oct 2026: sound

Clay's Sound (flight-sim `src/sculptor/modules/sound`): its catalogue (eleven synthesised presets: wind, rain, distant
thunder, river, waterfall, ocean surf, birdsong, crickets, road traffic, crowd murmur, machinery; the raised-cosine
falloff, the time windows) and its preview copied byte-identical into `vendor/sculptor/modules/sound/`; its panel
(React Three Fiber) rewritten as `src/editor/modules/sound.tsx` with Clay's settings and Play preview. The Sound tool
puts the preset chosen in its bar down where the ground is clicked; in the editor each shows as Clay's badge, the
selected one its two radii on the ground. A fishing beach brings its surf and its crowd (the crowd from 05:30 to
19:00). Saved in world.json `sounds`.
- **Heard in play** (`src/sound/ambience.ts`): each sound as Clay's preview plays it (the preset's loop through its
  filter, its swell on an LFO), then a level by Clay's falloff from the camera and a pan from its side of the view; a
  one-shot preset (thunder) plays again every 8 to 28 s while heard. The weather's own: rain by how hard it rains,
  wind by how hard it blows (above 2 m/s), thunder after each flash at the speed of sound from 1.5 to 4.5 km.
- Five times a second the sounds filed in the camera's 500 m block (each filed in every block its reach touches) are
  weighed and the loudest Quality.sounds kept (4 / 6 / 8 / 12), the rest faded out. Loops are rendered in the place
  worker (three seconds a preset, once). The audio context starts on the first click or key, as the horns' does.
Perf (`tools/editor/soundprof.mjs`, 1920x1080 High, uncapped, 4 rounds x 240 frames, interleaved; load 4.6-5.7):
twelve sounds round the camera and a storm's rain and wind (8 voices playing, the rain's streaks drawn too) against
none: 7.30 -> 7.10 ms (no cost above noise). Main thread: a few AudioParam ramps five times a second.
To polish: no city ambience of its own yet (surf along the whole coast, traffic on the main roads, the markets): only
what is placed and the weather's; the sounds are Clay's synthesised stand-ins, not recordings.

## 15 Oct 2026: the open items done, and the tools refined (Kobina: "do these", then the tools)

**The road bake on the live data** (`tools/editor/baketest.mjs`): a stretch of way 172920772 near Makola (0.2 to 0.6
of its 691 m) given concrete in `public/edits/city-edits.json`, baked through the dev server's `/__bake` (roads, kits,
pack, copy: 236 s), then the edit taken out and baked again (414 s on a loaded machine): every file back as it was
(manifest, ways-baked/-edit/ways.json, traffic.bin, every r_ and w_ pack, the two kit .gen.ts files). A bake of no
edits rewrites no pack. The surface edit rewrote 49 of the 153 road packs (cols 10-15, rows 1-9): far more than the
stretch's own two, so something in the roads stage depends on more than the way itself (not found yet: the surface
classifier's training set leaves main roads out, and no running random stream is there). Correct, but a player
downloads 49 packs after one surface edit. The test script's first try read the bake as finished before it had
started (the POST answers before the bake marks itself running): it now waits for `startedAt`.

**A heavy sky takes the sun in** (`Weather.overcastLight`, after the lighting sets the sun each frame): the cloud cover
past half and the rain take the sun's light down by up to 82% and lift the hemisphere's fill by up to 70%, eased over
three seconds; nothing at night or under a clear sky. The cover comes from the weather's preset and the Clouds row's
cover, on every preset (`WeatherState.cover`).

**Effects**: smoke with a fire within 5 m under it, burning rubbish, and a fishing beach's smokers glow warm from below
at night (the young puffs, their undersides; the glow rides in the kind's number: `aA.w` = kind + glow/2). Spray reads
as drops: the puff's core only, thinning to a glitter past 25 to 140 m.

**Fishing beaches**: canoes drawn up in rows of one to five side by side, each 82 to 118% of the length; smokers in
runs of two and three (as at Chorkor), a fish seller's table landward of half of them and a polytank by every fourth;
one to three plastic chairs under each umbrella; a truck pusher's cart for every eight canoes.

**The city's own sound** (`src/gen/place/cityAmb.ts`, in the place worker; `ambience.ts`): the surf from the nearest
sea (the ground sampled on seven rings of sixteen points round the camera, 20 to 600 m), the traffic from the nearest
main road (the names data's motorways, trunk and primary roads, filed in 250 m cells once; quieter at night), and a
market crowd at each market point (the names data's markets, one within 150 m, 05:30 to 19:30), all panned to their
side. A **Sound** row (Layers) turns it all off (its eye too), sets its level, and turns the city's own off. The ask
is five times a second; its answer took 7 to 10 ms in the worker (a few ms of work behind the busy queue).

**Brush strokes off the page** (`src/gen/place/strokes.ts`): a sculpt stamp is Clay's kernel run in the place worker
over its own ground (kept in step: each stamp sees the ones before); the changed tiles come back whole with the
atlas's rows already packed in half floats (`src/gen/sculptPack.ts`) and their extent, so the page swaps them in and
copies rows (`SculptAtlas.setPacked`) and loops over no point. The stroke's own changes, and the row it joins with
them added, come from the worker at the end. Paint stamps and both modules' layer composition (an eye, an undo) are
done there too. Stamps, compositions and ends queue on one chain, in order.
Measured (`tools/editor/toolscheck.mjs --steps=strokes`, High, 1600x960, vsync on): the same stamp run on the page as
it was: 1.1 / 5.7 / 57 to 64 ms (radius 24 / 200 / 1,000 m); a 30-move stroke now: no long task while drawing at any
radius. After the stroke ends there is still one long task of about 90 ms: the profile puts it in React (Clay's
panels re-rendering for the new row: createElement and jsxDEV, a development build) and three's render, not the
stroke. The session's first stroke also pays 72 ms (the atlas made, the sculpt shader variant).

**Old water** (Kobina: "when I hide the sea and inland water... I see an old water shader beneath them. delete
that"): while gpuocean is the water (`TerrainRenderer.setWaterOwned`, every frame from main.ts), the terrain never
paints its old teal water: what it draws under the sea is the bed (wet sand at the waterline to dark silt by 12 m
deep), under the lagoons and rivers mud, one noise fetch a pixel. Seen through the water's edge (unchanged from the
air: screenshots) or with the water hidden. Low and Medium, and a browser without WebGPU, keep the painted water:
there it is the only water there is. Cost (`tools/editor/bedprof.mjs`, 1920x1080 High, uncapped, 5 rounds, load
8): the shore 7.30 -> 7.20 ms, the Korle lagoon 9.40 -> 9.60 ms (within this load's noise).

**The tools** (Kobina's three):
1. Sculpt and paint radius from 0.5 m (Clay's 2). The ground's sculpt lattice is 3.9 m, so a brush under half of that
   moves the one lattice point nearest the pointer (0.5 m at strength 2 raised the ground under it 10.75 -> 11.44 m);
   a paint brush under 5 m paints the one 10 m cell under it. A press or a drag with a tool armed keeps the tool's
   cursor (`MouseNav.cursors`, off while a tool is armed; the camera tools keep theirs): checked, the canvas keeps the
   tool's glyph through a press and a drag.
2. The selection box, the brush ring, a building's and a wall's outline, the outline being drawn and a sound's reach
   are thick lines (`src/editor/fatLine.ts`: three's screen-space lines, 2.5 to 3 px of #ffd21a over a 5.5 to 6 px
   dark halo, over everything; points written into one buffer, no allocation as the pointer moves).
3. The brush ring has the pointer in its middle as seen: a circle on the ground seen at a slant is an ellipse whose
   middle is not the point it is drawn round, so the point is moved until the ring's middle on screen is the pointer
   (up to eight passes). Measured at three places: 0.1, 0.2 and 4 px off (it was up to 16 px), and the cursors'
   hotspot is now their glyph's middle (pixel 12 of 24; Clay had 15).

Also: `spiderbench/` (the vegetation session's copy of that project) is in `.gitignore`.
Not measured this round: effects and sound again after the glow and the city's sound (the machine went to load 13:
both runs' frames swung 7 to 17 ms between rounds, unusable); a production build's stroke end.

## 15 Oct 2026: Clay's keys, the Pan and Zoom tools, Clay's Sound panel, the speaker, the inland water

- **Clay's brush keys** (`bootstrap.ts`): P raise, L lower, B paint ground, [ and ] the radius (Clay's 4 m steps above
  8 m, half a metre below, from 0.5 m to the sliders' 1,000). While the editor is open the game's P (perf) and L
  (labels) give way (` still shows the perf); the Blocks window moved from B to K. Toolbar titles say the keys.
- **Pan tool** (`MouseNav`, `leftDrag` 'pan'): it pans in the plane of the screen (right, left, up, down; never nearer),
  the point pressed staying under the pointer: a drag down lifts the camera into the sky. It was the ground-grab pan,
  in which a vertical drag moved the camera along the ground, which reads as a zoom. Right-drag and Shift-drag keep
  the ground-grab pan (the game's).
- **Zoom tool**: Clay's scrubby zoom as `ZoomTool.tsx` does it: absolute from the press (the distance to the point
  pressed over e^((right - up) x speed / 200)), still inside 4 px it is a click (the step), dragging back returns to the
  start exactly (checked: 2946.9 -> 2984.7 -> 2947.0), and its Speed slider (Clay's) now counts; Clay's Frame buttons
  (Selection, World) in its bar. It was incremental from each move, with a fixed speed.
- **Clay's Sound & Text group** in the toolbar (its MEDIA_GROUP: Sound Emitter, Text Label), and **Clay's Sound panel**
  (its library with categories and search, the selected sound's settings, the preview) as the Sound tool's dock tab:
  `SoundModule.tsx` copied and edited at marked seams (no React Three Fiber gizmo; a card puts its sound where the view
  looks and selects it; the time of day is the sky's).
- **The speaker** in the status bar (in play and editing): the game's sound on or off, kept in this browser
  (`src/sound/master.ts`): the ambience's master level to nothing and then its audio context suspended (no audio work),
  and the horns silent. The world's Sound row stays the world's setting.
- **Inland water** drawn on its own: it was drawn only inside the sea's branch, so hiding the sea hid it. Its numbers
  now count at once for the look worn (the pattern keys, wavelength and the rest, changed only when the look changed;
  the others eased in already); the row's note says which look the water in view wears.
Checked (`tools/editor/toolscheck.mjs --steps=keys,pan,zoom,panel,mute,inland`, `check.mjs` sculpt, ground, sound,
blocks with K): no console errors. Nothing here runs in the frame but the inland water's frame while the sea is hidden
(what it cost before, when both showed).

## 15 Oct 2026: Clay by name, the inland waves' direction, smoother sculpting, a steadier brush

- **Clay**: the toolbar's brand is Clay with its icon (`public/icons/icon-32.png`); while editing, the browser tab says
  "Clay · Accra Flight" with Clay's favicon (the game's again on Play); the status bar's Edit button wears the icon.
- **Inland water**: each look (Lagoons, Lakes, Rivers) has the sea's "Waves from (°)" and "Spread (°)"; they take effect
  at once for the look worn (the pattern keys follow an edit since the last round).
- **Smoothness** in the sculpt brushes' bar (0 to 1, 0.5 to begin with, `tools.sculptSmooth`): each stamp's change is
  blurred over the 3.9 m lattice round(4 x smoothness) times ([1 2 1] each way, its whole amount kept: the heightfield
  round the brush has room for it), in the place worker. One raise of 3 m (`toolscheck.mjs --steps=smooth`), the
  steepest step between neighbouring lattice points: radius 12 m 1.90 m at 0, 1.06 at 0.5, 0.80 at 1; radius 0.5 m 1.09,
  0.37, 0.27. At 0.5 a 0.5 m brush spreads its point over its neighbours (0.21 m under the pointer for strength 2,
  0.69 without).
- **The brush's ring on broken ground**: the ground under the pointer is found by marching the ray (from where it
  comes down to 700 m, in steps of 2% of the distance) and bisecting to a centimetre, not Clay's plane iteration, which
  settles on different answers a pixel apart on a peak; and the ring's middle on screen is taken from a level circle
  at the ground point (at the drawn ring's 0.6 m lift), not from the draped ring, whose outline changes from pixel to
  pixel there. Across a sculpted spike, 80 one-pixel moves (0.21 m each): the largest jump 2.75 to 2.86 m (where the
  ray passes from the spike to the ground behind it), against 10.4 to 13.5 m the old way (the same moves, computed
  in the page). The ring sits within 0.5 to 3.8 px of the pointer's middle.

## 15 Oct 2026: gpuocean's whole panel, under the sea, the sea bed sculpted, buoyancy

- **gpuocean's settings**: its panel's table (`src/ui.js` SPEC) cut out as it is into `vendor/spec.js`, and the Sea
  row's fields made from its water groups: Waves, Ripples, Above the water (s: caustics, chlorophyll, turbidity, sss,
  depth), Under the water (uw: turbidity, fog, caustics, distortion, particles, ripple strength, waterline), Above and
  under (chlorophyll), Foam (its plate and sixteen numbers), Debug (pause, wireframe); each closed until opened. The
  Inland water row has the same groups' numbers for each look (Lagoons, Lakes, Rivers). Not its scene, sky and clouds:
  the sky is the game's.
- **Under the sea** (Quality.underwater, High and Ultra, while gpuocean is the sea): the camera's floor over the sea is
  its bed (`FreeCamera.dive`); the terrain draws its bed then (no sea cull below 1 m up); gpuocean keeps drawing with
  the camera in the water, and its host keeps `camDepth`. The view from inside is made in the sea's composite pass as
  gpuocean's sky pass and murk made it (`under()`: its waterSigma, waterHue, the murk along the ray, the waterline
  split by the port's radius): everything under the surface loses its light to the water and takes the murk's colour
  by its distance, the surface's underside (gpuocean's frame) by its own. The bed has a moving caustic web from the
  terrain shader (gpuocean's under-water caustics times the sun's level; nothing above the water).
- **The sea bed sculpted**: the brushes reach the bed (the ground itself, not the sea's surface, under the pointer and
  the ring), and gpuocean's own sea bed takes the sculpting (`GpuOcean.setBed`: the place worker makes its texels over
  each sculpted block, `seabedRects`, at a stroke's end and when a world with sculpting starts), so the waves shoal and
  the water from above shows the bed over a reef. Its grid is about 31 m: a small sculpt shows under the water, not
  from above it.
- **Buoyancy** (Quality.buoyHz, 20 on High, 30 on Ultra): what floats (the kit's canoes, Clay's mooring buoy) placed
  over the water floats at its level less its draft (the sea's 0, inland water's own: the ground under it is its
  surface), in the place worker (`batchesOf` with the water at a point). Twenty times a second the page hands the place
  worker gpuocean's waves (`waveState`: the origin, the scrolled copies, the layers; the noise once) and each hull's
  water is sampled with gpuocean's own CPU sampler (`sampleWaveHeight`) at its middle, bow, stern and sides, damped near
  the beach by the depth: heave, pitch, roll and their rates, swapped into each floating batch's attributes; the
  floating programs (kit and look) carry them to the frame. Without gpuocean the clock's swell as before.
Perf (`tools/editor/buoyprof.mjs`, 1920x1080 High, uncapped, load 6 to 12, noisy): sixty canoes riding the waves
6.70 -> 6.90 ms (within noise); an ask answered in 6.5 ms (the worker's queue). Under the water against above it at the
same spot: 9.60 -> 11.00 ms (+1.4: the whole sea bed drawn, and the composite's murk); a far plane of 200 m under water
was tried and not kept (that run was taken at load 10 to 12 and is not usable). Nothing changes above the water: the
composite still leaves before reading the depth where the sea's frame has no water.

## Tools

- `node tools/editor/check.mjs [--steps=play,search,debug,editor,sky,bridge,block,plant,paint,camera,landmark,blocks,road,whitebox,layers,sculpt,build,assets] [--pose=lat,lon,agl,heading,pitch] [--out=dir]`:
  screenshots of each step into `docs/screens/<out>/` on the real GPU (the Browser pane gets no frames when hidden).
- `node tools/editor/editprof.mjs [--q=high] [--rounds=3] [--poses=bench,air]`: play, editor open, white box, a block
  isolated, and one drawn road, interleaved, uncapped.
- On the dev server a page can reach the editor's own modules: `await import('/src/editor/regen.ts')` is the same
  module the page runs (handy for scripted edits).
- `node tools/editor/uiprof.mjs [--rounds=3] [--q=low] [--extra=ui=0] ['{"play":{"edit":false},"edit":{"edit":true}}']`:
  frame intervals with the page's UI showing.
- `window.__accra.editor`: `setOpen(on)`, `open`, `store` (Clay's zustand store), `host`, `tools`.
- `node tools/editor/assetprof.mjs`: N placed assets shown and hidden in turn, with the build's longest frame.
- `node tools/editor/sculptprof.mjs`: the sculpted terrain against the terrain without the sculpt code.
- `node tools/editor/paintprof.mjs`: the terrain with its paint path against without.
- `__accra.editor.snapshot()`: the world edits as Save would write them, without writing (reload checks).
- `check.mjs --steps=walls,streets,sky,statusbar,layermenu`: walls picked, edited and drawn; roads picked; the Sky's
  time; the status bar; the Layers menu.
- `check.mjs --steps=export`: a block out as GLB and imported back (the import's save to the project refused, so
  nothing is written).
- `check.mjs --steps=streets,roadedit`: a main road picked, a stretch widened, reshaped by a handle, the ghost drawn,
  undone (nothing saved).
- `cd pipeline && uv run python ../tools/editor/edit_index.py`: the editor's road index from the last roads run.
- `cd pipeline && uv run --with pillow python -m accra_pipeline.props_textures`: the props kit's textures.
- `node tools/editor/kitshots.mjs [--only=accra/canoe] [--clay] [--night] [--q=low]`: the kit's models photographed.
- `node tools/editor/assetprof.mjs --kit`: 300 kit models shown and hidden in turn.
- `check.mjs --steps=water`: a pond and a river drawn by clicks on Black Star Square, checked and undone.
- `check.mjs --steps=vegarea`: a palm grove drawn by clicks east of the square, its blocks' planting checked, undone.
- `check.mjs --steps=settlement`: compound houses drawn by clicks, then bungalows behind walls, counted, undone.
- `check.mjs --steps=aquatic`: a fishing beach drawn over the shore at Jamestown, counted, undone.
- `check.mjs --steps=weather`: a thunderstorm then the harmattan at street height in Makola, back to clear.
- `node tools/editor/weatherprof.mjs`: the heaviest rain with the city wet against clear, street and air.
- `check.mjs --steps=fx`: one effect of each kind put down with the tool on Black Star Square, by day and at dusk.
- `node tools/editor/fxprof.mjs`: six effects and a worst case shown and hidden in turn, ground and air.
- `check.mjs --steps=sound`: the surf and a crowd put down with the tool, heard, then in the rain; undone.
- `node tools/editor/soundprof.mjs`: twelve sounds and a storm's beds against none.
- `node tools/editor/baketest.mjs [--keep]`: the road bake on the live data, with an edit and back, every file compared.
- `node tools/editor/toolscheck.mjs [--steps=radius,cursor,ring,lines,strokes,water,keys,pan,zoom,panel,mute,inland,smooth,jitter]`: the refined tools checked.
- `node tools/editor/bedprof.mjs`: the bed under gpuocean against the old painted water; the city sound's ask.
- `node tools/editor/buoyprof.mjs`: sixty canoes riding the waves against not; under the water against above it.
- `node tools/editor/sealifeprof.mjs`: a Sea life area's plants and fish against not at four poses (under the water
  across the bed, beside a shoal, above the water, in the air), the place worker's ask, the editor's overlay pass.

## Gotchas

- `vite.config.ts` had been overwritten at 04:48 on 14 Oct (by the scratch copy the graphics session served staged
  packs from, through a symlink by the look of it): the toolbox's `POST /__edits` was gone and so was `build`'s
  sourcemap/target. Restored, keeping its `preserveSymlinks` and `fs.strict: false`.
- The lighting files street furniture (`props`) on a layer of its own for the probes: a raycast against it needs
  `raycaster.layers.enableAll()` (placed assets were unpickable until then).
- three's `childadded` event object is shared module-wide: a listener that adds to another scene (the grass does)
  empties `child` for the listeners after it. Isolation watches the scene's child count per frame instead.
- A layer that keys its chunks (the vegetation's worker) must have the old chunk detached before the new one attaches.
- `renderToStaticMarkup` inside a render (Clay's cursor glyphs) breaks React's hook order: not used.
- `tools/roads/tooltest.mjs`, `kittest.mjs`, `surftest.mjs` drive the old toolbox (`__accra.roads.toolbox`) and no
  longer run; `tools/editor/check.mjs` replaces them.

## Next

- Vehicles and people placed one by one: a pinned-agent slot in `wasm/accra-sim` (Parked / Peds kept regardless of the
  radius, a `place` message), drawn through the same snapshot texture (no new draws). Talk to the street-life session.
- New buildings (a footprint not in the packs): the generators take extra records per chunk.
- A plant placed in a block the pipeline left bare shows after a reload (the vegetation layer's sites are fixed at
  start; edited blocks are added then).
- Street life is not cut to the isolated blocks (its agents stay, under the veil): it needs a region in the sim or a
  discard in its shader (the street-life session's code).
- A drawn road and the city's roads do not join at a junction; editing a city street's line still goes through the
  pipeline.
- The authored buildings' hunk in `src/gen/hero/chunk.ts` (and the `hdetail` call) is not committed: that file and
  layer carry the stream session's uncommitted work. Commit it with theirs.
- Hidden objects in white box are the decals and the plants; the terrain keeps its photo ground.
- The check's footbridge step finds none on screen at its Makola pose (the nearest built one is 1.7 km off since the
  footbridge sites changed): move its pose.

## 15 Oct 2026: the check screenshots are not kept

Kobina does not want the check runs' screenshots in the repository: the 331 under `docs/screens/editor*/` and
`docs/screens/kit*/` are deleted, and `.gitignore` keeps the tools' new ones out. The tools still write there; look
at them and leave them. (The screenshots above in this log are in the history before this commit.)

## 15 Oct 2026: Layers' group keys, the Blocks window redone, block picking with Ctrl and Shift

Kobina's list, as built:

- **Layers, in focus** (a click in it focuses it: `.hierarchy` has `tabIndex -1`): Ctrl/⌘+− shuts the selected groups,
  Ctrl/⌘++ (=, keypad +) opens them (a world part opened this way makes its rows, as a click on its arrow does); with
  Shift, every group shuts or opens. The groups are one pass over the entities (`parentIds`: a set of the ids that
  parent a row) and one map of overrides, so O(n). Opening every group leaves a world part never opened (a block's
  Buildings) shut: it would make a thousand rows and more. With no group selected the chord stays the camera's zoom.
  The handler is React's on the panel and stops the event, so the editor's window-level zoom and the free camera's
  speed (`freecam.ts` reads = and − with any modifier) never see it.
- **The Blocks window** (`src/editor/ui/BlocksModal.tsx`, `BlockMap.tsx`, `src/editor/blocksWindow.ts`): G opens and
  closes it (K still does). No window round it: the map is centre stage, 80vw × 80vh, on a dark backdrop (0.92, no
  blur: the view keeps drawing under it); the title and a line about the block under the pointer (or what is picked)
  at the top centre; a round close button in the screen's top right; the help behind a question mark in the bottom
  left (`HintChip` with a `glyph`, a seam); the tools in a toolbox below the map, accent icon buttons: follow the
  camera, the whole city, the camera's block, zoom out and in, name (a pop-up with the name field, one block picked),
  lock or unlock, isolate and edit, fly there (the middle of the picks, higher for more), clear, show the whole city,
  pick in the view (closes the map and keeps the Blocks tool), and the lists (isolated, named and locked, edited) in a
  pop-up. + and − (and Ctrl/⌘ with them, kept from the page's zoom) zoom the map; Esc closes a pop-up, then the map.
  Other single keys stop at the window, so nothing changes behind it.
- **Closing gives back the tool**: opening remembers the tool (or the camera mode) in hand, arms Blocks, and closing
  sets it back. It used to leave the grid tool and its cursor.
- **What cannot be picked is cut out**: since the east, the grid (116 × 68) has a corner with no city in it. The frame's
  `region` (two rectangles in `manifest.json`) says where the city is; `blockPickable` keeps a mask of the grid made
  once from it, and the map is drawn clipped to those rectangles, so the empty corner is not drawn at all. Hover,
  clicks, ranges, rectangles and the view's Shift-drag (`blocksInRect`) skip blocks outside it. `blockAt` is unchanged
  (the other tools use it to file things by block).
- **Picking blocks** (`clickBlock` in `modules/blocks.tsx`, for the map and for the Blocks tool in the view alike): a
  click picks that block only; Ctrl/⌘-click adds it or takes it away and keeps the rest; Shift-click picks the
  rectangle of blocks from the block clicked before (the anchor: the last plain or Ctrl/⌘ click) to this one, in place
  of the picks (with Ctrl/⌘ too, added to them). Shift-drag still picks a rectangle. The view's click now carries
  Ctrl/⌘ (`down.meta`).
- Found on the way: the map's "City" button (fit) drew the map centred on the camera, because the draw it called
  still saw `follow` on. A ref (`following`) now turns follow off before the draw.

Checked on :5186 (1024 × 768): G opens it and the toolbox is one row; the whole city is the city's L shape with the
north-west corner cut out; + and − zoom (keys and buttons); click, Cmd-click (2 picked, then one taken out of 72: 71)
and Shift-click (a range of 72) on the map, and click, Cmd-click, Shift-click with the Blocks tool in the view (1, 2,
12 picked); the help pins open; the lists and name pop-ups open (the name field focused with the place's name as its
placeholder) and Esc shuts them first; G closes it and the Raise tool and its cursor are back; "pick in the view"
keeps the Blocks tool. Layers with Sky selected: Cmd+− 109 → 103 rows, Cmd+= back to 109, Cmd+Shift+− 24 (the top
level), Cmd+Shift+= 109; the page did not zoom. No console errors.

Perf: editor only, nothing in the game's frame loop. The map draws on a change and on the camera moving a pixel
(checked four times a second while open, as before); the keys are events; picks are a mask lookup. Not measured.

The isolated blocks' tint (same day): isolating picks the blocks too, so the picked blocks' orange fill (16%, draped
over the ground) lay over the land being edited and read as a red tint. Overlay.draw no longer fills an isolated
block; its orange outline stays, and picked blocks that are not isolated keep the fill. Checked at block 42,3 (the
fishing harbour) before and after: the yards' sand is its own colour again.

Then (Kobina): toggling isolation off brought the tint back, since the blocks stay picked. So the 3D overlay has no fill
at all now: the picked blocks are outlined in the editor's selection yellow (FatLine, 2 px), the isolated ones in
orange (3 px, was a 1 px line), each set by its outside sides only (a side two blocks of the set share is not drawn),
draped on the ground; one buffer each, rewritten on a change. The Blocks window's 2D map still fills the picks.
Checked at 42,3: isolated, an orange outline and plain sand; I off, the city back with a yellow outline and plain sand;
I on again, orange. No console errors.

## 16 Oct 2026: Flatten levels, and tools greyed out where they cannot work

- **Flatten** "seemed to be lifting". Clay's kernel pulls the ground to the height under each stamp's middle, so a
  stroke that crosses a rise pulls the ground round it up to the rise (and from a rise's top, everything to the top);
  and a stamp moved a point `strength x falloff` of the way, so past strength 1 it overshot and past 2 it grew without
  end (the slider goes to 3, Shift doubles it). Now (a seam in `modules/terrain/sculpt.ts`, the level held per stroke
  in `src/gen/place/strokes.ts`): the level is the ground where the stroke began, held for the whole stroke, and a stamp
  moves a point at most all the way to it. Its hint says so. Checked (`toolscheck.mjs --steps=flatten`, the CBD at
  60 m): a mound raised to 18.7 m on ground at 9.4 to 11.6 m; Flatten from 11.52 m beside it across it at strength 0.5
  took its peak to 12.87 m in one pass (the low side came up to the level too, as a level does); at strength 3 the
  ground came out between 11.22 and 11.87 m (no overshoot); the six steps undone, the ground as before to 0.02 m.
- **Tools greyed out** (`src/editor/toolAvailability.ts`): a tool whose work the page's quality leaves out is greyed out
  in the toolbar, the reason in its tooltip: Draw Wall without the detailed (M5) buildings (Low, Medium); the plant
  tools and Plant Area with the trees off; Effect, Sound Emitter, Power Line, Tunnel, Place Asset, Clay's roads and
  bridges where their Quality field is 0 or off. A group button's members likewise in its flyout (the face shows the
  first that works; with none the button is greyed and a click opens the flyout). The Assets and plant panels arm their
  tools through `armTool`, which says why in the status line instead. Undo and Redo are greyed with nothing to undo or
  redo (their tooltips name the step), Duplicate and Delete with nothing selected, Save with nothing to save. Checked
  (`--steps=avail`): on Low with `veg=0`, Place Plant, Paint Plants, Draw Wall and Plant Area greyed with their
  reasons, and the five history and file buttons; on High, Undo, Redo and Save off at the start, on after a stroke,
  Redo on after the undos. No console errors.

Perf: the worker's stamp does one more lookup per stamp (the stroke's level); the toolbar reads the quality once a
render. Not measured.

Flatten's direction (16 Oct, Kobina: "flatten kind of pushed up and down in places"): Shift flattens upward only (the
ground below the stroke's level comes up to it, nothing is lowered), Alt downward only (the ground above it comes down,
nothing is raised); neither, or both, flattens both ways. For Flatten Shift is not a strength any more (Ctrl/⌘ still
halves it). `flattenOnly` and `strengthModifiers` in Clay's `sculptModifiers.ts` (seams), the stamp's `only` in
`src/gen/place/strokes.ts`, the kernel's `only` in `sculpt.ts`; the readout pill says "Shift · up only" / "Alt · down
only" (and the keys when neither is held), the hint says it all. Found by the check: the Smoothness blur spread a
change past the level (a cut carried 0.8 m below it onto the ground beside it, a fill 0.15 m above it), so after the
blur a Flatten stamp keeps each point between where it was and the level (up only: never lower; down only: never
higher). Checked (`toolscheck.mjs --steps=flatdir`, a mound to 18.7 m on ground falling from 11.6 to 9.4 m, the
stroke from 11.5 m beside it across it): Shift raised the low side up to 1.7 m and moved nothing down; Alt took the
mound down 5.9 m and moved nothing up; neither did both; all undone, as before. No console errors.

## 16 Oct 2026: the view gizmo, and Layers' Scroll to selected

- **The view gizmo** (`src/editor/ui/ViewGizmo.tsx`, mounted by `GameViewport.tsx` while editing): the world's axes as
  the camera sees them, X red, Y green, Z blue (Clay's colours: flight-sim's viewport has drei's GizmoViewport, an R3F
  piece; here an SVG over the canvas, as the game draws with its own renderer), 108 px in the view's bottom right
  corner. A drag on it turns the view about the ground in the middle of the view (`MouseNav.orbitAbout`, the Orbit
  drag's own turn and limits); a click on an axis looks along it: +Y straight down, north up; ±X and ±Z from that side
  at the view's tilt (35° down when it was straight down); −Y (under the ground) is dimmed and does nothing. The
  middle resets the view: north, 35° down, about the same point from the same distance. Turns take 0.35 s and give
  way if anything else moves the camera. The middle is drawn over every bubble (looking straight down, +Y covered it
  and the reset could not be clicked). Cost: no draw, no pass; a frame compares the camera's turn with the last, and
  the bubbles move only when it turned; a click or a drag's start picks the ground in the middle once.
- **Scroll to selected** (Layers, the first button of its action bar, which now stays at the top of the panel as the
  list scrolls): the first selected row in the list in the middle of the panel; a row the window has not drawn is
  scrolled near from the rows' height and centred once drawn (rows carry `data-id`); a layer inside closed groups has
  its groups opened first.

Checked (`toolscheck.mjs --steps=gizmo,scrollsel`): the gizmo 14 px from the view's right and bottom; from yaw -0.87,
pitch -0.52 about the ground at (3370, -6764) 603 m away: X+ gave yaw 1.571, Z- 3.142, Y+ pitch -1.55 with yaw 0,
-Y nothing, the middle yaw 0 pitch -0.61 (from straight down too), the same point to 4 m and the same distance to 4 m
throughout; a 60 px drag turned it 0.30 rad. Scroll to selected on a footbridge far down "Road structures" (rows not
drawn): the row in view, 0 px from the panel's middle; with every group closed first: opened, in view, 0 px. No
console errors.

## 16 Oct 2026: two wall types, a balustrade and the Law Courts' fence

Kobina's photo of a white balustrade, and "one like the high court one" (the Law Courts' fence, docs/hero/courts/
notes.md and docs/screens/lc-v1: white piers with caps on a white base, black arched railings with spear points).
`WALL_MATS` gains 'Balustrade' (5) and 'Piers and railings' (6), at the end (city walls carry pipeline MAT indices);
the Draw Wall bar's select is "Type", and choosing the balustrade sets its 1 m (back from it, 2.2 m); Properties says
"Type" too. Built in `src/gen/walls.ts` (`pierLine`) in the generation workers with the walls' own material, into the
block's walls mesh, so no draw is added: a pier at every corner and end and at even bays (2.6 m, 3.0 m), each bay
following the ground pier to pier.
- Balustrade (its height the rail's top; 0.6 to 2 m): a plinth to 0.2 of it, a rail from 0.86 of it, square piers
  0.36 m, six-sided turned balusters every 0.26 m (a foot, a belly low down, a neck, a head).
- Piers and railings (its height the piers'; 1.4 to 3.2 m): a base wall to 0.27 of it, piers 0.46 m with a cornice and
  a pyramid cap, black railings: a bottom rail, an arched top rail in six pieces (0.72 of the height at the piers,
  0.84 in the middle), bars every 0.12 m through it with spear points.
Measured (`toolscheck.mjs --steps=walltypes`, Black Star Square, 16.3 m of each): the walls' meshes +3,406 triangles
for the balustrade (209 a metre) and +2,148 for the railing (132 a metre); both drawn only within the walls layer's
radius (lod0Radius: 450 m on High), only where a wall of the type is laid; no draw call added. Screenshots from eye
height: docs/screens/editor-tools/12-wall-*.jpg (not kept in git).

## 16 Oct 2026: every path drawn and edited alike

Kobina: "align the rivers, wall drawing, power line drawing and editing and road drawing paths and path nodes
colouring, other styling and editing features to make the experience uniform and effective." A survey found one look
and one set of gestures only in `src/editor/draw.ts`'s owners (lakes, rivers, the sea, settlements, planted areas,
fishing beaches, wall editing); Draw Wall, Name an area, Clay's spline roads and the city's roads each had their own,
and a power line had no path at all. Now:
- **One look** (`draw.ts`): the path the editor's yellow (2 px over a dark halo), a node a blue disc with a white rim and
  a dark edge (it reads on bright ground), a picked one larger and green, over the path, all `NODE.lift` (0.8 m) off the
  ground; the line being drawn cyan with a node on each point, the last green. `makeHandles`, `setHandles`, `nearNode`
  (one hit tolerance) and `PICKED_GREEN` are used by the city's roads (a junction 4 px larger; the picked stretch's green
  and the arrows kept; path 3 -> 2 px, lifts 0.45/0.6 -> 0.8) and by Clay's spline roads (their 1 px line, 11 px square
  anchors at 2 m in blue/orange/yellow -> the same).
- **One drawing**: Draw Wall (corner snap kept, as the tool's `snap`), Name an area and Power Line are draw tools now,
  as the lakes and rivers were: click, Enter or a double-click ends, Esc drops (only the line: with none drawn, Esc is
  the editor's), Backspace takes a point back (never the selection's Delete: it deleted the selected row before). A
  double-click's two clicks give one point (they gave two). Changing tool or leaving the editor drops a line drawn.
- **One editing**: a press on a node drags it after 4 px (a 2 px wiggle is a click, no history step), every picked node
  with it; a click on one of several picked picks it alone; Ctrl/Cmd toggles a node; Shift picks the run from the last
  node picked (new); Ctrl/Cmd dragged off the nodes boxes them (`boxSelectOver`, the spline roads' too); a node added on
  the outline lands on the line (it took the ground point under the pointer); Delete removes the picked nodes, Esc lets
  go; the node cursor over a node. While a line is drawn the selected outline's nodes and keys stand aside. Spline
  roads: the same drag, box, Delete (picked anchors, not the road) and Esc; Clay's Shift/Ctrl picks, double-clicks and
  menus kept. Named areas gained node editing (they had none).
- **Power lines** follow a drawn line (`PowerLinePlace.pts`; `polesAlong` in src/gen/place/lines.ts): a pole on each
  corner, turned halfway between the runs, the others no further apart than the interval, the wires from cross-arm to
  cross-arm; selected, the editor's outline; the gizmo still moves and turns it; Properties: spacing, height, pole. A
  line put down before opens as its two ends (its poles where they were). Saved with `pts`.
- No selection box over an outline that is drawn (water, settlements, planted areas, fishing beaches, areas, power
  lines, spline roads; walls had it).
- `handleHover.ts` (the routes session's): the node cursor came back only after the pointer left a node when something
  had cleared the canvas's cursor meanwhile (its nodecheck failed "over a node the node cursor" after the walls step); a
  move with no button held ends a press whose release went elsewhere.
Checked (`toolscheck.mjs --steps=paths`): a power line drawn with two clicks and a double-click has 3 nodes and 5 poles;
selected, 3 nodes and the node cursor; a 2 px wiggle no history step, a 40 px drag one; click + Shift-click 3 picked,
Cmd-click 2; Delete with one picked 3 -> 2 nodes; Draw Wall: 3 nodes on the draft, Backspace 2 (the line still
selected), Esc drops it; an area: 4 nodes, Enter, 4 corners shown; a spline road's 4 anchors drawn by the shared
program, Delete with one picked keeps the road with 3. The routes session's `nodecheck.mjs --steps=walls,roads,water`
passes but "undo takes every edit back" (3 node edits saved in public/edits/city-edits.json at 13:10, uncommitted, stay
after the undos: the same without these changes), and `check.mjs --steps=editor,walls,streets,roadedit` passes.
Screenshots: docs/screens/editor-tools/13 to 15 (not kept).
Perf: editor only, but for the power lines' geometry in the place worker (the same work a pole as before). No frame
work: the nodes are rebuilt on a change, one draw while a line is drawn.
Not done: a river's width is not drawn round its line (only its middle); named areas' other outlines stay thin lines.

## 16 Oct 2026: drains and hedges

Kobina (with three photos: a stone-pitched V swale by a road, the Odaw's sloped concrete channel, its older upright
walls with rubbish on the water): "a drains drawing, adding, editing system: open and closed drains; open drains V, U
or storm drains, with customisable depth and height; a storm drain tapered (V-like with a flat base) or not; V drains
concrete or flat stone clad; standalone drains; then drains on either side of a road like its walkways, their
properties editable. And hedges drawn and edited with paths, reasonable customisations, procedural and very cheap."
- **Drains** (`src/gen/drains.ts`): a cross-section swept along the ground, each side on its own ground, the floor
  following the lower side. Open U (concrete, a coping each side), open V (concrete, or flat stones in mortar; a narrow
  flat invert, an edge beam each side), storm drain (sloped panels to a floor `base` wide, with or without a parapet;
  or upright walls with a coping), covered (precast slabs 10 cm past the walls). Width, depth, walls above the ground,
  water depth, rubbish. Open ones cut the terrain over their opening with the stencil mask the city's open drains use
  (`createDrainMaskMaterial`, render order 5 between the opaque detail and the terrain), so no terrain is edited.
- **Hedges** (`src/gen/hedges.ts`): a section (clipped box, rounded, wider at the foot) swept along the ground, pushed
  in and out by a noise along it (`trim`: a loose hedge's lumps 16% of its size, a clipped one's 1.2 cm). Plants:
  golden duranta, ficus, ixora (red), bougainvillea (magenta), copper leaf, hibiscus (red), croton; height, width,
  shape, clipping, flowers.
- **Shaders** (`src/render/lines.ts`, two programs, noise only, no texture): concrete with stains, rain streaks, joints
  (1 m precast U, 2 m V, 3 m panels, 4 m walls), darker the deeper and the narrower the channel, damp and green at the
  floor; stones (cells, each its colour, mortar, relief); water (silty, ripples drifting along the line, the haze's
  colour as the sky in it by Fresnel, rubbish rafts gathering along the walls); slabs with joints and a grate every
  third. Hedges: leaves as turned cells (no grid shows) over value-noise clusters, a screen-space relief, the foot in
  shade, new growth on a clipped top, flowers speckled leaf by leaf (bougainvillea in masses). Haze, rain and the
  street lights at night as the city's materials.
- **Streaming**: a layer of its own (`lines`, sites = every chunk of the grid, so a line drawn anywhere is built when
  the camera comes near), built in the generation workers chunk by chunk (`src/gen/lines.ts`: each line cut at the
  chunk's edges, Liang-Barsky, mitred corners, so chunks meet without a seam; an index of the chunks each line
  crosses). World.json `drains`, `hedges`; the workers get them in `GenEdits.lines` (initially from main.ts, then
  `regenLines` with the old and new boxes of what changed). Shadows: `drains_` and `hedges_` cast in the near
  cascades, neither in the probes.
- **Editor**: Draw Drain and Draw Hedge (the place tools, drawn as every line: `draw.ts`), options bar (drain kind,
  width, depth; hedge plant, shape, height, width), rows under Drains and Hedges, picked by a click, path and nodes
  edited as every path's, gizmo moves and turns them, Properties as above. A spline road drawn with Clay's tools gets
  "Drain, left side" and "right side" in its Properties (`data.drains` on the road): each laid past the carriageway,
  the kerb and the footway (Clay's own widths) and a gap, every 2 m along the road's curve, straight runs thinned,
  again whenever the road changes; saved in `drains` with `road` so the game builds them without the road's code.
  Tools greyed out where `Quality.drains` or `Quality.hedges` is 0.
Checked (`toolscheck.mjs --steps=drains`, Black Star Square; `paths` passes as before): 5 drains and 3 hedges laid,
328 triangles of drains, 64 of openings, 1,904 of hedges, all in world.json; a click on the V drain picks it with its 3
nodes, a node dragged moves; a hedge picked, Delete, undo; a drawn road given a U drain left and a stone V right: both
laid along it. Screenshots docs/screens/editor-drains/13-*.jpg (not kept). No console errors.
Perf: drains and hedges
Scales with: what Kobina draws, within `Quality.drains` / `Quality.hedges` of the camera (m): Low 250 / 200, Medium
  400 / 300, High 700 / 450, Ultra 1000 / 600 (less from high up: radius - agl / 2). A chunk holding any: 3 draws (drains,
  their openings, hedges) plus the drains and hedges in the two near shadow cascades.
Frame, before -> after (uncapped interval, median of 4 x 240 frames interleaved shown/hidden, M3 Pro, Chromium,
  1920 x 1080, High; `tools/editor/drainsprof.mjs`: 5 drains incl. a 300 m storm drain, 4 hedges incl. 200 m, 11,240
  triangles in 2 chunks):
  street level, hedges and drains filling the lower half: 6.40 -> 6.30 ms (-0.1, noise)
  looking down into the storm drains (6 m): 7.10 -> 7.20 ms (+0.1)
  low flight over all of it (60 m): 6.30 -> 6.30 ms (0.0)
  nothing drawn (the layer empty), page loads A/B/A with `qset=drains:0,hedges:0` as B, `tools/profile.mjs`: bench
  8.30 / 8.30 / 8.20 ms, street 8.30 / 8.10 / 8.00 ms: no difference beyond the runs' own.
Triangles: 11,240 for that set (drains 14 to 30 vertices a section, a section every 8 m or every 2 m where the ground
  bends; hedges 20 to 36 triangles a metre). GPU memory 0.1 MB.
Main thread: nothing a frame but the layer's 4 Hz visibility pass over the chunks it holds. Worker: a chunk's job 0.9 to
  1.1 ms warm (5 ms worst; 7 to 26 ms the first in a fresh worker, its code not yet compiled), measured on the page
  with the same code (`buildLinesChunk`, 300 m storm drain + 210 m of hedges). Download: none (no texture, no data).
Bench flight: not run (nothing on its path: the layer is empty there, measured above).
Not measured: Low and Medium hardware; Ultra; night. A first job in a fresh worker is slow (cold code), under the 50 ms
  ceiling.
Not done: drains on the city's own roads (the routes session's road panel keeps their as-built drain kinds: none,
  slabs, open, ditch); hedges along Clay's roads stay Clay's own (its planting's swept hedge).

## 16 Oct 2026: hedges with the trees' leaves

Kobina: "the hedges are shit. I want one that fakes leaves like the trees do yet look really good on High and Ultra
without sacrificing performance." Rebuilt as the trees' canopies are (src/render/vegetation.ts leafMaterial,
spiderbench's leaf shader, with the trees' own leaf atlas and per-leaf normals: no texture of its own; the atlas carries
the vegetation's open licence question, ATTRIBUTION.md).
- `src/gen/hedges.ts`: the lumpy swept core as before, and leaf cards over it (`withCards`): columns about 18 cm
  apart, cards about 20 cm apart round the outline, each a tile of the atlas facing out of the hedge (bent, tilted,
  rolled, a few cm in or out of the core; a loose hedge's further out), ranked by a golden-ratio walk with the outer
  ones kept longest, some in the plant's flower colour (bougainvillea most). 24 bytes a card, about 85 a metre on a
  1.2 x 0.8 m hedge; cards on the ends too.
- `src/render/hedgeLeaves.ts`: the core with the atlas as a canopy's core (coverage on the solid mass, a ragged
  silhouette; the shade behind the cards within their reach, the hedge's lit face and flowers beyond); the cards
  instanced (one quad drawn per record), their continuous level of detail (all within 10 m, then fewer and larger),
  the far side's shrunk away, all gone by `Quality.hedgeCards`, edge-on ones dissolved, light through the leaves,
  flutter, the atlas's normals. Both programs compiled at load on a stand-in atlas; `Vegetation.leafKit` (a field
  added to src/render/vegetation.ts) hands the atlas over when the trees' textures are in, and the hedges switch to it.
  Where the trees have no atlas (Low, the trees off) the hedges keep the noise shader; Medium the core alone.
- `Quality.hedgeCards`: Low 0, Medium 0, High 70 m, Ultra 110 m. The core casts the shadow; the cards none.
Perf: hedge leaf cards
Frame, before -> after (uncapped, median of 3 x 240 frames interleaved shown/hidden, M3 Pro, Chromium, 1920 x 1080,
  High; `tools/editor/drainsprof.mjs`: 5 drains incl. 300 m, 4 hedges incl. a loose 200 m one; 47,372 triangles in 2
  chunks, cards included):
  street level, hedges and drains in the lower half: 6.80 -> 6.80 ms
  over the storm drains: 7.40 -> 7.40 ms
  low flight: 6.70 -> 6.70 ms
  2.5 m from the 200 m hedge, filling the lower half (cards' worst): 7.00 -> 7.00 ms
  looking along it (the most cards behind each other): 7.10 -> 7.10 ms
Worker: a chunk's job 1 to 4 ms warm with the cards (12 ms the first in a fresh worker). GPU memory: the cards' records
  (24 bytes each) and the core as before; no texture.
Not measured: Ultra (110 m of cards), other hardware.

## 16 Oct 2026: a drawn road's sides, side by side and in order

Kobina: the road drains were good but always behind the footway; "in the dock panel for roads, a Right & Left panel
group, a Right panel group and a Left panel group, each with switches for curb, footway, drain and plants (label left,
switch at the right edge); a divider; the settings of each that is on, an inner divider, and an Order of them, full
width, dragged to reorder: where each comes after the road. Curb off: the footway at the road's height; curb on: at
the curb's. A drain before the footway at the road's height, after it at the footway's. The road's trees: the ones
we place." (His message ended "add an option to cho…": taken as choosing the trees; the Plants settings have it.)
- `src/roads/sides.ts`: the model (`data.sides` on the road: per side the order of all four, which are on, the kerb's
  height, the footway's width, the drain's section, the trees' species, size, spacing, verge and variation), the
  bands across a side and their heights by those rules; a road without it keeps Clay's furniture, and starts from it
  (`sidesFromClay`; a road given drains in the earlier version keeps them).
- `src/roads/sideMeshes.ts`, in the drawn roads' worker: Clay builds such a road without its kerbs, footways and
  planting (`clayWithoutSides`), then the sides are laid edge by edge as Clay's furniture is (its junction trims, its
  stations, its bus bays pushing a side outward, its bay hardstanding) with Clay's own kerb section and footway paving,
  and upright faces wherever two bands, the road's edge or the last band and the ground meet at different heights (a
  drain's own walls close its side where it is the higher). Merged into the roads' surface mesh: no draw added. The
  drains and trees come back to the editor (`DrawnRoadsResult.sides`), which writes them into the world edits
  (`src/editor/modules/roadSides.tsx applyRoadSides`): the drains as the drawn ones (built by the drains' layer, a
  rim at the road's height or the footway's), the trees as Place Plant's placed plants (ids `road:…`, which the plants
  module leaves to the road), so they are the city's trees. With no roads left, both are cleared.
- The panel: `RoadSidesGroups` under the selected road in Clay's Roads panel (a seam: `ACCRA_SIDES` hides its kerb,
  footway and planting controls); switches with the label left and the switch at the right edge, the settings
  (curb height; footway width; drain kind and section, its height the rule's; tree species from Place Plant's list,
  size, spacing, verge width, variation), the Order list (HTML drag and drop; the items switched off keep their
  places). Right & Left sets both sides and says when they differ. Each change one undo step.
Checked (`toolscheck.mjs --steps=sides`): the groups Right & Left, Right, Left under the road; Right's Drain and Plants
switched on, Drain dragged from after Footway to before it (Curb > Drain > Footway > Plants); Left's Curb off; the
road keeps that; its right drain at 0.18 m (the road's surface: Clay's ROAD_SURFACE_LIFT), 31 trees; screenshots
14-sides-*. `paths` and `drains` pass as before (a road with the earlier drains keeps them).
Perf: road sides. Editor and worker only: the road's build in the worker (on an edit) 7.1 ms with its sides against
3.4 ms with Clay's own (median of 7, the test road: a 200 m S-bend, kerb, drain, footway and trees on the right, a
flat footway on the left); with a kerb and footway each side the roads' mesh is 12,302 triangles against Clay's
11,550 (+6.5%: the faces closing the footway's back), one draw either way. Trees: the vegetation's instancing.
Not done: a block with no plants of its own when the page loaded gets its road trees on the next load (the trees'
layer has no site there).

## 17 Oct 2026: undo and redo lists, the path tools' cursor and click, Draw Car Park

Kobina: "upgrade the undo and redo tools such that they'll have a dropdown small cyan chevron icon only button by their
side, the clicking of which shows the list of changes (going back for several actions)"; and "when I click to add a
path node ... the point is added slightly away from where I expect": his wall cursor (a pointer, the hot spot its top
left corner, the tool's icon at the bottom right), its style for every path tool, the car park's icon lucide's
square-parking.
- Undo and redo (`src/editor/ui/HistoryMenu.tsx`, in Clay's toolbar at a seam): each with a 16 px cyan chevron
  (#3fd0ff, the line being drawn) that opens its list, the nearest change first; pointing at one marks it and those
  above it, the footer says how many; a click takes them all back (or does them again) as one change: the store's
  `undoSteps` and `redoSteps` (a seam in Clay's store), which leave both lists as that many undos or redos would.
  The arrow keys, Home, End and Enter work in the list; Esc or a click outside closes it.
- The click: a path tool's point was the depth picker's (whatever is drawn under the pointer: a roof, a tree's crown,
  a car), dropped to the ground straight below it, metres from the pointer seen at a slant; now it is where the
  pointer's ray meets the ground (the brush's march, the sea's surface over the sea), as dragging a node already was.
  And the nodes were drawn 0.8 m over the ground, so on screen they stood up from the point they were for: `NODE.lift`
  is 0 (the nodes and paths are drawn over everything, so the lift did nothing else).
- The cursor (`src/editor/pathCursor.ts`): his pointer with the tool's toolbar glyph at its bottom right (lucide's 24
  box with its 3..21 drawing put in 11..21, stroked 1.75: his wall SVG exactly), white over a dark edge as Clay's
  cursors are; 28 px, his 24 px drawing 2 px in for the edge, hot spot (2, 2), his top left corner. For Road, Paint
  Road, Car Park, River, Hedge, Drain, Wall, Power Line, Name an area, and the other tools that lay nodes on the ground
  (Lake, Fishing Beach, Settlement, Plant Area). The node cursor over a node is unchanged.
- Draw Car Park (`src/editor/modules/carParks.ts`; Roads group, after Paint Road; `carpark.draw`, square-parking):
  there was no car park tool (only the Roads panel's + Car park, a 40 x 30 m box at the view's middle). Its corners
  are clicked as every outline's, and it is made as Clay's car park: the hull of the corners (Clay lays bays out in a
  convex outline only; a corner that bends it in is left out, and the status line says so), turned so its aisles run
  along its longest side, the bay angle from the tool's bar (90, 60, 45). Its corners are then every outline's nodes
  (dragged, Shift and Ctrl picks, Delete, double-clicks); a drag that would bend it in stops where it last was convex.
Checked (`tools/editor/clickcheck.mjs`: Draw Drain armed, 24 clicks at each of three views, the node drawn projected
back; `toolscheck.mjs --steps=history,cursors,carpark`, and `paths,drains,cursor,avail,sides` as before):
  where a node lands, before -> after (median, worst; on screen, and on the ground from where the pointer's ray meets it):
    low slant (25 m, -22°), open ground: 6.3 px, 9.2 px; 0.15 m -> 0.0 px, 0.1 px; 0.00 m
    above (70 m, -45°), open ground: 2.4 px, 3.9 px -> 0.0 px; over a roof or a tree: 31.5 px, 37.6 px, 10.9 m -> 0.0 px, 0.00 m
    the square (70 m, -42°), open ground: 2.4 px, 3.7 px -> 0.0 px
  history: five drains drawn; the undo list's third clicked: 5 -> 2 drains in the scene and in the game (`drawnDrains`),
  three in the redo list; the redo list's second: 4; the lists close after. Three steps back as one jump 0.0 to 0.4 ms
  against 0.3 to 1.5 ms for three undos (the store and the game's sync, on the page).
  cursors: every path tool's canvas shows the image with hot spot 2 2 (sheet 15-cursors, his SVG beside them); select
  and the brushes keep Clay's.
  car park: five corners, one inside: four kept, 84 bays at 90°; a corner dragged 8 m out, then towards the middle: it
  stops convex (40 bays). Its build in the drawn roads' worker 0.4 ms.
Perf: editor only. Nothing added to the frame: the cursor is made once a tool, the lists are drawn while open, a click
marches the ground once (as a brush's press does), a car park is Clay's, meshed in the drawn roads' worker (0.4 ms).
Not measured: the jump on a long history with blocks isolated (one pass of the sync over the entities, as one undo).

## 17 Oct 2026: the brushes' falloff is a feather

Kobina: "when falloff (which I assume is equivalent to feather) is 0, I expect a raise or lower to have sharp edges,
but they slope. Let's fix it; if it's not like feather, what is it, and then let's add feather."
- It was the opposite of a feather. Clay's kernel weighted a point `1 - smoothstep(falloff, 1, d / r)`: falloff was the
  share of the radius kept at full strength, so 0 faded all the way from the middle (the softest brush) and 1 was the
  sharp edge, though Clay's own `BrushSettings` says "0..1, 1 = soft". Now it is the feather
  (`modules/terrain/sculpt.ts featherWeight`, a seam): the share of the radius the brush fades over, 0 a sharp edge,
  1 from the middle. A fade narrower than one lattice cell (3.9 m for sculpting, 10 m for Paint Ground, which shares
  the setting and the kernel: `src/gen/place/strokes.ts`) is made one cell wide and linear about where it would be,
  so a sharp brush's circle is round rather than a staircase of cells, and a brush under a cell keeps its middle
  point at full weight. The bar calls it Feather; the default is 0.3, the edge Clay's 0.7 made (measured the same).
- What else shapes the edge, measured (`toolscheck.mjs --steps=feather`: one raise of 3 m, radius 12 m, on the open
  square; the edge from 90% of the raise down to 10%, in the ground's heights and as drawn, picked from above):
    before: falloff 0 7.0 m in the heights (fading from 2.9 m out), 11.2 m drawn; falloff 1 3.1 m, 6.3 m drawn;
            Smoothness 0.5 adds 5 to 8 m to any of them (the default look, 0.7 and 0.5: 11.4 m, 13.4 m drawn)
    after:  feather 0, smoothness 0: 3.3 m in the heights, 6.3 m drawn; feather 0.3 and 0.5 (the default) 11.5 m,
            13.6 m; feather 1 as falloff 0 was
  Smoothness (Kobina's of 15 Oct, against jagged strokes) blurs each stamp, its edge too: feather 0 with smoothness 0
  is the sharpest (the hint says so).
- The ground cannot be drawn sharper than its mesh: the terrain's finest spacing is 7.8 m (MESH_STEP, LOD0), the
  sculpt lattice 3.9 m (src/gen/sculpt.ts said they were the same: corrected), so the mesh draws every other sculpted
  point, an edge is drawn over 6 m or more, and a 12 m brush's raise is drawn as a diamond (screenshots 16-feather-*).
  Sharper needs the terrain drawn finer where it is sculpted. Asked Kobina (a 0.98 m lattice drawn at that near the
  camera in sculpted blocks; or the 3.9 m lattice drawn as it is; or neither): leave the mesh as it is.
Perf: the kernel is per stamp in the place worker, as before (one weight a lattice point); nothing in the frame.

## 17 Oct 2026: clearing the history, the place tools in groups

Kobina: "in the history lists, add clear history options"; "group the toolbar items: plant area, place plant, hedge,
paint plants; wall, place building; add drain to the road group; lake, river, fishing beach".
- Under each history list (src/editor/ui/HistoryMenu.tsx): "Clear undo history" (or redo) and "Clear all". One click
  asks ("Clear 2 changes? Click again", in the danger red), a second clears (the store's `clearHistory`, a seam); the
  scene stays as it is, and the list closes. Leaving the buttons takes the question back.
- The toolbar (Clay's Toolbar.tsx, a seam): Plants (Plant Area, Place Plant, Hedge, Paint Plants; the plants
  extension's two are in it when it has added them, not as buttons of their own), Walls and buildings (Wall, Place
  Building), Water (Lake, River, Fishing Beach), Drain in Roads after Car Park. The place tools now read: [Plants]
  [Walls and buildings] Paint Ground [Water] Settlement, Power Line, Effect [Sound & Text] Place Asset [Roads]
  [Bridges] Name an area. A group's face is its first member at first, then the last one used; a member this page
  cannot use is greyed out in the fly-out with the reason (on Low with the trees off, Plants shows Hedge and greys out
  Plant Area, Place Plant and Paint Plants; the walls group shows Place Building and greys out Wall).
Checked (`toolscheck.mjs --steps=groups,clear,avail,cursors`): each group's fly-out in order; the clear buttons ask
once and clear on the second click (redo 2 -> 0, then all 4 -> 0; the scene's 419 rows unchanged; undo greyed after);
no console errors. Editor UI only: nothing in the frame.

## 17 Oct 2026: palms for High and Ultra, the royal palm, the trunk bend

In the vegetation worklog (docs/worklog/vegetation-session.md, last section): the coconut palm made again with every
leaflet on High and Ultra, evolveduk's bark on its stem, the royal palm with PlantCatalog's trunk and crownshaft, and
a trunk bend (and facing) for every plant, set in Place Plant's bar and a plant's Properties.

## 18 Oct 2026: what floats, broken canoes, sea life

Kobina: a canoe put on the sea had its gizmo on the ground (the sea bed), so once dragged into the sea it could not be
moved without hiding the sea; the canoes sat above the water with a gap under them; add an up arrow and a turn to the
Move gizmo for what floats; not everything that can float should (some go on the sea bed); underwater plants "in the
same philosophy of the other plants (high quality, LODs)" and fish; half canoes cut across and one broken diagonally.
Then, mid-task: "I can't see the canoe from under the water when I look up out of the water."

**Why the canoes sat high.** The place worker gave a canoe the water level of the inland body its spot is joined to
through water cells: off Jamestown the ground classes call the surf water, so the walk ran from the sea into Korle
Lagoon and the canoe floated at the lagoon's level (0.89 m) less its draft: +0.67 m against -0.22 m. The walk now
stops at the open coast's 55 m strip as the water worker's does (place.worker.ts inlandLevel, COAST_STRIP), so the sea
is the sea's: the canoe's instance at -0.28 m (sea level less its draft, now 0.28 m: 0.23 m of hull in the water).

**Why they were swamped once at the right height.** Two more things, found with the waves frozen and a camera
stepped through the water: (1) the buoyancy cut the waves by the depth down to 4 m, but gpuocean keeps their full
height into the shallows (it stretches them sideways there), now full to 1.5 m; sheltered water's share of the waves
(gpuocean's calm mask) is applied to the hulls too (GpuOcean.calmAt, sent once a build: `buoycalm`); (2) the sea's
composite showed the scene only above sea level (0 m) and drew the water over everything below it, so a hull riding
down into a trough was cut off flat at 0 m and one on a crest showed below the drawn water. What floats now marks its
pixels in the scene's alpha, above its waterline (0.07) or under it (0.18) (kit/material.ts FLOAT_MARK; its waterline,
`aWL`, its draft less its lift in its model's frame, rides with its heave, pitch and roll), and the composite shows the
one and draws the water over the other. Both marks are below 0.2, which the Ultra reflections keep (lighting/ssr.ts);
the inland water's test is narrowed to its own 0.125. From under the water a floating thing's pixels are always the
scene's (murked by distance), so the canoe shows over the camera, hull and all; before, gpuocean's underside (which
has no canoe in it) was drawn over everything beyond the surface over the camera. Sampling the waves where the
surface's sideways shift brings them from was tried, and put hulls 0.2 m low: gpuocean's own sampler agrees with the
drawn surface to the camera's near plane.

**The gizmo and the box.** A placed asset's height in the editor is where it floats (PlacedAssets.restOf, from the
batches' `rest`, the water level less the draft) plus its lift, not the ground; the live drag and the selection box
use it too. Afloat, the Move gizmo has its up arrow (a move up alone is its height on the water: `dz`) and a second
TransformControls, rotate only about Y, as a ring round the arrows (Gizmo.turn; one drag at a time). Properties: a
**Floats** switch for what can float (AssetPlace.buoyant false: it lies on the ground, the sea bed, plus its lift) and
"Height on the water" (-3..3 m) while afloat. The editor's gizmo, selection box, brush ring, path nodes and lines,
road anchors and the other depth-free outlines are now drawn in `host().overlay`, a scene rendered after the finished
frame (main.ts), so the sea's composite no longer paints over them; nothing is drawn there while the editor is shut.
The check tools that looked them up in the scene look in the overlay.

**Broken canoes** (props kit, models.ts): the canoe made with a break (`Break`: the piece kept runs from its end to a
ragged line round the section), its planks' raw ends and six splinters at the break, its paint bleached, no outboard,
flags or nets: `accra/canoe-bow#18`, `#20` and `accra/canoe-stern#19`, `#21` (halves, each centred on its own middle)
and `accra/canoe-broken#20` (broken diagonally, its two pieces where they fell). They do not float.

**Sea life** (Sea Life tool in the Water group; src/editor/modules/seaLife.tsx, panels/seaLife.tsx; world.json
`sealife`): an outline over water, laid out in the place worker (src/gen/place/seaLife.ts): plants on the bed where the
water is deep enough for each kind and the bed's patches suit it (rocky patches tens of metres across, each kind's own
patches in them), and shoals with a path round a point that stays under the water and over the bed. Kinds
(src/render/seaLife/species.ts): seagrass, sargassum, sea lettuce, sea fans (square to the surge), sea whips, sponges,
reef rocks; round sardinella, red pandora, grey triggerfish (sea), blackchin tilapia (sea and lagoons). Models made
once in the worker (src/render/seaLife/models.ts): three levels for each plant, the same plant on each (per-branch
seeds), the far ones a few broad pieces with the near one's outline; two for each fish (eyes, fins, the species'
colours and marks). Drawn (src/render/seaLife/index.ts): one instanced draw a kind a level; the worker chooses, as the
camera moves (an ask when it has moved 2 m in the water near an area), which plants are at which level, nearest
first, the small kinds ending sooner, the far ones thinned out (by their own phase, the same every ask) and grown a
quarter, a level over its share of the cap thinned evenly; in the vertex shader the turn, size, the surge (a swing
towards the shore and a flutter, less with depth) and the dithered fade between levels by the camera's distance now;
the bed's caustic web on them. Fish swim in the vertex shader from the clock: the shoal's path, each fish's place in
it (those behind earlier on the path), its own wander, its body bending in a wave to its tail. Drawn only with the
camera in the water: from above, gpuocean's surface covers what is under it (measured: +0.8 ms for nothing before).
Quality.seaLife (range: 0 / 0 / 60 / 90), seaLifeCap (0 / 0 / 8,000 / 16,000), fish (0 / 0 / 500 / 1,200): off on Low
and Medium, whose water is the opaque plane with no way under it. Gotcha: three fixes an InstancedBufferGeometry's
most instances (`_maxInstanceCount`) from its interleaved buffer's size at the first draw: buffers are made at the
cap and never replaced (the fish drew one each until then).

Perf (tools/editor/sealifeprof.mjs, High, 1920x1080, uncapped, 4 interleaved rounds of 240 frames, load 3 to 5; a
Sea life area of the defaults, 0.72 ha off the lighthouse, 150 plants a 100 m², about 8,400 laid out, 260 fish):
- under the water looking across the bed (the worst): 7.90 -> 8.00 ms (+0.10), 24 draws, 362 k triangles (all
  levels), 4,486 plant instances with the fades;
- beside a shoal: 8.70 -> 8.80 (+0.10), 15 draws;
- above the water over the area, and in the air 2 km off: 0 draws, within noise;
- an ask 7.9 ms in the place worker (worst 14.4), its answer put into the buffers on the page in 0.1 to 0.2 ms;
  1.93 MB on the GPU (models, the buffers at the cap);
- first try was 820 k triangles and +0.50 ms under the water (sea fans' tubes): the fine twigs are now flat strips
  in the fan's plane, the middle levels of sponges and sargassum coarser, the middle level ends at 38% of the range.
- the editor's overlay (gizmo, ring and box over the frame): within noise (6.5 / 6.6 ms).
- buoyancy (tools/editor/buoyprof.mjs, 60 canoes): 6.2 ms on and off; an ask 6.1 ms.
Not measured: Ultra, other hardware.

Tools: `node tools/editor/sealifeprof.mjs [--rounds=4]` (above).

## 21 Oct 2026: a Save with nothing edited leaves the edit files as they were

Seen by another session: a page loaded and saved with only `settings.cars` changed reversed `sculpt.layers`, moved
five drawn-wall corners in blocks 45,6 and 46,6 by 1 cm, and gave both files a new `savedAt`. Three causes:
- **Order.** `seed.ts` fills the record from the end (the first row on top in Layers), so a module's rows sit in the
  record in the reverse of its seed; the saves that listed rows in record order (sculpt, drawn roads, water and city
  water, planted areas, settlements, aquatic zones, sea life) reversed them every Save. They now take
  `seededRows(test)` (src/editor/accra.ts): the record reversed, which their seeds read back into the same record.
  Order does not change the ground (the sculpt layers are summed), but the file churned every Save.
- **Rounding.** A drawn wall's points about its middle were rounded to the cm, then the middle added back and
  rounded to the cm again: a corner could move 1 cm a Save. To the mm now, as the other lines' (lines.ts, power lines).
- **savedAt.** `WorldEdits` and the city edits' `EditStore` keep the time they were loaded or last saved with while
  their data is the same (one compare of the data's JSON on Save), so the file is byte for byte as it was.

Checked (scratchpad scripts, the looks server :5187): the current files, loaded, opened and snapshotted, and a real
Save (bake and car pack refused): both byte-identical (`cmp`, and `python3 -m json.tool` diffs empty). A world file
with three rows in each of those lists (served by interception, nothing on disk): each list's order kept, and a
second load-then-snapshot gives the first back byte for byte. An edit still saves: a sculpt row hidden and a drawn
wall moved 1.234 m give the new values and a new `savedAt`.
Not fixed: a water body's `:bed` layer is made again on every load (water.tsx `apply` with no `prev`), carved into the
ground as composed at that moment; lakes 30 m apart beside the sculpted blocks came out with different bed tiles on
the next load (600 m apart: identical). No water bodies are in world.json now.

## 30 Oct 2026: a road edit is in the city when its roads stage is done, and its ghost goes

Kobina: "when I edit a road and reload (with the editor reload or the browser reload), the edited road ghost still
stays and the edit doesn't take effect. why. let's fix it such that when a road is edited and the editor save button
is pressed, the edit is saved and applied and the ghost goes away."

Why: Save started the bake (tools/vite.world.ts), but the bake swapped the road packs only at its very end, after the
roads stage, the kits, the lane graph, the plots and a full `pack` of every pack: 29.5 minutes for his bake of 21:31
(roads 326 s, traffic 169 s, plots 1042 s, pack 211 s). A reload before then showed the old packs and the ghost, and
nothing showed the edit until he reloaded again after it. Two more faults: taking an edit out never baked (the
editor's pending count only counted edits the packs lack, so Save did not start the bake and the road stayed edited),
and ways-baked.json, written by the roads stage as it starts, said an edit was in the packs minutes before it was.

Now (src/editor/bake.ts, reloadCanvas.tsx reloadPacks, modules/cityRoads.tsx, panels/cityRoad.tsx, roadEdit.ts
pendingCount; tools/vite.world.ts; tools/editor/bakepacks.py; pipeline pack.py write_packs `bkeys`):
- The bake runs in rounds: the roads stage, then only the road packs written again from roads.pkl and those that
  changed swapped live (tools/editor/bakepacks.py, 15 s instead of the 211 s pack; the road packs list the chunks with
  buildings, read from the live building packs' first two sections, so an unchanged pack is the same file: a dry run
  against the 21:31 bake's packs changed 0 of 334 road and 0 of 323 wall packs). The open editors hear of the swap
  (BakeState.swaps, seq, boot) and load those packs again where they are, the road index and the baked list with them,
  with no veil: the edits show and their ghosts go. No page reload.
- Then what follows from the roads, owed until done (pipeline/cache/bake/owed.json): the interchange kits (written to
  src/roads only when they changed, as a write reloads the pages; the footbridges are left out, they read only OSM), and
  for a change of a carriageway's shape (width, lanes, line, sides, taken out, a node) the plots and their wall packs
  swapped the same way (bakepacks.py walls, 32 s), then the lane graph (after the plots: it reads walls.pkl for where
  cars park; also for one ways, signals, stops, bumps, roadside trade).
- A save during a round starts a new one at the next step; the plots or the lane graph are stopped for it (their
  process group; traffic.bin put back), and run again after the new roads.
- ways-baked.json as the live packs have it is served in place of the file while the roads stage runs, and put back on
  disk until the road packs swap (the stage writes its own as it starts).
- An edit taken out counts as waiting for the bake (bake.ts bakedGone), so Save bakes the road back as built.
- The state lives on the Node process (globalThis.__accraBake): an edit to these files restarts the dev server, and a
  bake running then is still seen.

Measured on the live data, dev server :5173, with other sessions' work on the machine:
- Save to the roads in the open editor and no ghost (bakecheck, three runs): 302, 419 and 316 s; the roads stage is
  almost all of it (280, 393, 301 s), the road packs 16 s, the page's reload of 196 packs 4 to 5 s. Before: about 30
  minutes, and a reload by hand.
- A surface edit's whole bake: 283 to 423 s (roads, road packs, kits). The edit taken out: the same, and every pack and
  file came back byte for byte.
- A save during the plots: their process group (uv, python, 9 workers: 11 processes) gone within 3 s of the stop,
  walls.pkl untouched (it is written whole as plots ends).
- The roads stage is deterministic: a bake back to the same edits gave the 21:31 bake's 334 road packs byte for byte.
  But an 18 m surface stretch changes 196 of 334 road packs (something in roads.py numbers across the city), so every
  bake reloads most loaded road chunks; within 4 s, no veil.
Check: `node tools/editor/bakecheck.mjs [--base=http://127.0.0.1:5173/]` (the GPU browser; an edit made, saved,
timed, taken out, saved, every file checked back; the edit files put back if nothing else wrote them).

Perf: no change to the game. The bake and the editor are dev only; pack.py's default output is unchanged (byte for
byte); reloadPacks runs once a swap, in the editor.
Kerb edits through the bake: see the next section.

## 31 Oct 2026: kerb edits carried through the road bake

Kobina: "Do this task here: Carry kerb edits through the editor's road bake". world.json's kerb edits (56 in 16 blocks)
are keyed by a kerb's index among its block's road lines; a bake that renumbers a block's kerbs would put them on other
kerbs, and an editor tab open through it would save the old numbers back (it happened on 25 Oct: kerbs-session).

Now:
- tools/editor/bakepacks.py roads, before the swap: the kerb edits in the blocks of the packs that change carried from
  the live packs to the new ones (tools/roads/kerbcheck.py, its carry split out as `carry_blocks`, the kerbs session's
  rules: to the new kerb along the old one; hidden and gone: dropped; reshaped or painted and gone: a drawn kerb; now
  part of a longer kerb: left out and listed in pipeline/cache/bake/kerbs-by-hand.json). The plan goes to
  tools/roads/kerbapply.mjs, which the bake runs as the packs go live; each carried block's kerbs before and after ride
  with the swap (BakeSwap.kerbs).
- The open editors (src/editor/reloadCanvas.tsx reloadPacks): the road bits read from the old packs are forgotten
  (blockData.ts forgetRoadBits; the editor worker's packs passed by under a new name), the carried kerbs taken
  (modules/kerbs.tsx takeCarriedKerbs: city kerb edits as carried; drawn kerbs as carried with this page's own changes
  kept; a city kerb edit made here since its Save was on the old kerbs: dropped and said in the status bar; the rows
  made again, quietly) and sent to the workers (regen.ts regenNow) before a chunk is made again.
- Every editor page asks the bake every 10 s (3 s while one runs), so a tab that did not start it hears of the swap.
- POST /__bake?packs=1: the road packs swapped from roads.pkl as it is, with no roads stage (after a stage run by hand).

Checked (`node tools/editor/kerbcarrycheck.mjs`, since folded into tools/editor/carrycheck.mjs, GPU browser, live data, :5173; two editor pages, one never touched):
- kerbs of 44,6 and 43,9 put in reverse order in roads.pkl and swapped: 21 of 21 kerb edits renumbered, each on the
  kerb it was made on (its line read through the editor's own road bits before and after); world.json, the page that
  started it and the idle page all hold the new numbers; put back: every edit and road pack as before. 19 s from the
  POST to both pages holding them.
- three real edits (a tertiary stretch made dirt, kerbs added along 950 m through 43,5 and 43,6, a residential stretch
  made dirt beside 42,7) renumbered no kerb that has an edit: the roads stage numbers kerbs steadily. A save during the
  plots stopped them (no process left), and walls and lane graph came back byte for byte (323 wall packs, traffic.bin).
- cost: the carry 0.2 s for all 56 edits in 16 blocks; the road-pack step 15 to 20 s with it (15 s before, machine load).

Found on the way, not changed (roads.py is other sessions' work): a hand-set surface on a minor road (classes 4, 9 to
14) is taken as a surveyed tag, so it joins the surface classifier's training pairs and moves its folds: one 30 m dirt
stretch flipped 5 untagged roads elsewhere from paved to dirt (pairs 6303 -> 6304, untagged paved 20283 -> 20278), and
kerbs changed in 135 chunks far from it.
Open: the other edits keyed by an index into packs a bake rewrites: road furniture (15) and surfaces (27, road packs),
walls (35) and gates (1, wall packs; the walls session has a carry for those). An undo across a carry can bring the old
kerb rows back.

## 31 Oct 2026 (later): every edit by index carried, surfaces, furniture, walls and gates too

Kobina: "Carry the rest too". The other world.json edits keyed by an index into packs a bake rewrites: road furniture
and surfaces (road packs), walls and gates (wall packs). Their carries already existed as command-line tools for
city-wide rebuilds (tools/roads/editcarry.py, the bridges session's, never committed; tools/walls/wallcarry.py, the
walls session's); the bake now runs them the way it runs the kerbs'.

- editcarry.py and wallcarry.py: their plan split out as `carry_blocks(a, b, blocks, say, bake)` and `block_after`
  (what a block's parts become), the command line as it was. With `bake`: a block whose surfaces, furniture, or walls
  and gates read the same in both builds keeps its edits untouched (run on the same packs twice, wallcarry's plan
  would hide 24 more walls along his drawn lines each time); only new walls that match no old one are hidden along his
  lines; an unmatched surface or furniture edit is left out (its old number names another thing now), not left where
  it was. Two edits matching the same new surface or item: the second goes by hand, not over the first.
- tools/editor/bakepacks.py `carry_edits(kind, ...)`: roads swaps carry kerbs (kerbcheck), surfaces and furniture
  (editcarry); wall swaps carry walls and gates (wallcarry). One plan for every part, each carried block's parts as they
  will be (null: gone), applied by tools/editor/carryapply.mjs (new; written as the editor writes the file) as the
  packs go live, for both swaps now. By-hand edits go to pipeline/cache/bake/edits-by-hand.json (was kerbs-by-hand).
  The swap tells the pages each carried block's parts before and after (BakeSwap.edits, was .kerbs).
- src/editor/carry.ts (new): `takeCarried`, takeCarriedKerbs made general. Each module says how it keeps its part
  (`carriedKind`: city rows' prefix, layers to make again, its drawn or placed ones and where they are kept); kerbs,
  surfaces, furniture, walls and gates register. reloadCanvas.tsx takes them for road and wall swaps alike; a wall swap
  first reads the isolated blocks' walls again (blockData.ts forgetWalls, the worker's copies passed by under a new
  name as the road bits are).
- POST /__bake?packs=1&walls=1: the wall packs swapped from walls.pkl as it is too (for the check).

Checked (`node tools/editor/carrycheck.mjs`, GPU browser, live data, :5173, two editor pages, one never touched): the
kerbs, surfaces and furniture of 44,6, 43,9, 51,8 and 43,6 reversed in roads.pkl, the walls and gates starting in 43,6
and 42,4 reversed in walls.pkl, both swapped (4 road packs, 3 wall packs): 35 of 35 kerb, 16 of 16 surface, 4 of 4
furniture, 15 of 15 wall and 1 of 1 gate edits on the thing they were made on, 70 of 71 with a new number (read through
the editor's own readers before and after; gates from the wall packs in the check itself); drawn kerbs, surfaces and
walls kept; world.json and both pages hold the new numbers. Put back and swapped again: every edit, road pack, wall
pack and traffic.bin as before; no page errors. Stage files matched the live packs before the test (dry runs: 0 of
334 road packs, 0 of 323 wall packs differ).
Cost (offline, in the bake; the game is not touched): full matching on every block with edits 0.21 s kerbs (16
blocks), 0.27 s surfaces and furniture (14), 0.45 s walls and gates (7); road-pack step 19.6 to 25 s, wall-pack step
34.8 s (30 s dry, without a swap).
Not carried still: traffic light heads (world.json heads, keyed by signal site and head number; none edited today) and
junction boards (keyed by node and approach, which do not renumber with packs). An undo across a carry can bring old
rows back.


## 5 Nov 2026: picking the street detail, and nodes added between close nodes

Kobina: "selecting entities (curbs, walls pavement, lawns drains) in the city is so hard. you can click so many times
before it works or you have to go and select one that is far away first", and "adding a node between 2 close nodes
almost always deletes one, even though the mouse is pointed nowhere close to one of them". Tested by him afterwards:
"it works really well".

Causes, all in the code the line-shaped rows share:
- The selected row's outline (src/editor/draw.ts, the `outline-nodes` hit test) answered every click within 8 m of its
  line, at HANDLE - 1, over any kerb, pavement, drain or wall (BODY + 1 or 2). Kerbs, pavements and drains lie within a
  few metres of each other, so once one was picked a click on its neighbour picked it again; only a click far away let
  go of it.
- A node was hit within 0.3 m + 1.2% of its distance of the ray: close up that is 25 to 70 px round a disc drawn 7 px
  wide, so between two nodes a metre or less apart a double-click took one out.
- City walls were picked only in isolated blocks (walls.tsx looped over `s.isolated`), though their data is read round
  the camera anyway (gates.tsx readNear).

Changes:
- interaction.ts `pickHit`: a click picks what is under the pointer from every hit test but the selected outline's
  (a press on one of its nodes is still the node's, before the click). A double-click whose first click picked what lies
  under the previously picked row's outline (a kerb along a pavement's edge) gives the double-click to that row: it is
  picked again and the node goes in (`before`, `outlineUnder`).
- draw.ts: nodes hit on the screen (`nearNode`: CSS pixels, the disc as drawn at the renderer's pixel ratio + 2 px, 6
  at least; `NODE.hitPx/minHitPx`); among close nodes (two within twice the reach) only the discs themselves, so the gap
  between them is the line's; the line hit within 8 px of it as drawn (`lineOnScreen`, `NODE.lineHitPx`; was 8 m).
  City roads and Clay's drawn roads get the screen test through `nearNode` too.
- walls.tsx: city walls picked in the click's block and those within a metre, isolated or not; a wall picked outside an
  isolated block is a row at the top (no Walls group to sit under), as kerbs and pavements are.

Checked (`node tools/editor/pickcheck.mjs`, new; Google Chrome headless with Metal in a fresh profile, since Playwright's
own Chromium is no longer installed; :5186; Osu at 48,8 and Stadium junction at 46,6). Before, the same check against
HEAD's three files served by a scratch vite config on :5188:
- kerb, pavement 1.5 m behind it, road 2.5 m in front, three rounds: 3 of 9 -> 9 of 9 (both places)
- a city wall, no block isolated: 0 of 3 -> 3 of 3 (isolated: 3 of 3 both)
- a city drain, then 2.5 m to either side, then the drain, three rounds: 6 of 12 -> 12 of 12
- a double-click between two nodes 1 m apart, from 6, 10 and 16 m, along and across: 3 of 6 added (3 took a node
  out) -> 6 of 6; 0.6 m apart: 0 of 6 -> 5 of 5 where the pointer is off the discs (16 m along, 11 px apart, the discs
  overlap under the pointer: one goes, as it should)
- a press on a node picks it, a double-click on one takes it out, and a double-click on a picked pavement's edge
  where its kerb is adds a node to the pavement and keeps it picked: as before.
Cost: editor only (no editor in the shipped build), on a click or pointer move: a projection per node of the shown
outline (tens to hundreds) and per 6 m of its line on a double-click. Nothing in the frame loop; no Quality field.

## 5 Nov 2026 (later): merging the street detail, and breaking lines apart

Kobina: "for things like curbs, pavement and median lawns, walls, drains, general lawns ... some are split are multiple
instances even though they follow each other ... i want to be able to select these and merge them which should make
them one entity instance and stored in or data as one entity instance not 2 or more. for path only ... (walls, curbs
and drains), if there is a space between them ... join them where the breaks are", and break a path apart at selected
nodes from the context menu. Then, asked how the city's own pieces should go: "new entity, replaces old ones. delete old
ones. we don't need to store what we won't use anywhere" (no marker on them).

What splits them: the pipeline cuts kerbs, walls, drains and surfaces at every block's edge (500 m). Probed round Osu:
across block edges 32 kerb pairs, 59 drain pairs and 157 wall pairs run straight on (end to start, 0 cm), and every
pavement pair shares exactly the two ends of the cut edge; inside a block they rarely touch (walls and drains often
have gaps under 1.5 m).

Merge is Clay's Merge (the selection's menu, the Layers button) through a seam in vendor mergeEntities.ts
(`accraMergePlanners`, before Clay's same-group rule: a city row sits under its block, a drawn one under "Drawn ...").
src/editor/merge.ts:
- lines (kerbs, walls, road drains): joined end to end in the order that bridges least ground; ends within 15 cm are
  one node (dropped when the line runs straight through it, within 5 mm), farther ones joined by a straight run
  ("Merge 2 walls into one (1 gap joined, 0.3 m)"). Kerbs keep their direction: one running the other way is refused,
  naming it.
- outlines (pavements, medians, lawns, any surface; one sort at a time): edge-cancelling union (points within 2 cm one,
  edges split where a node of another lies on them, shared edges out, the rest followed with the inside on the left);
  refused when they only touch at a corner, stand apart, or overlap (area round them not theirs together, checked
  before the cut's nodes on a straight edge go, within 5 mm).
- the result is always a new row of the editor's own, in the look of the first picked: a drawn kerb (its paint as it
  showed), a drawn wall (the city's colour kept: WallLine.look = the pack's typ, cs, pal, now in the editor worker's
  BlockWalls), a drawn surface (pavement raised, laid as it looked: block paving, a median turf; SurfArea.sk 4/2 lays a
  median or shoulder at its height), or a road drain made of the city's (new: CityDrainLine in blocks[k].drains.added,
  built by roads.ts as the city's are; rows `rdrain:`, the Road drain pane). The old ones are deleted: a drawn one's
  record goes; a city one, which the pipeline still makes, is deleted as Delete deletes it, its edit `{hidden:true}` and
  nothing else (the merge's in-session `absorbed` list tells the modules' `removed` to drop the rest). One undo step.
Break apart: the node menu of a line (draw.ts, OutlineOwner.split): "Break apart here", or "Break apart at N selected
nodes (N+1 parts)"; the row keeps the first part, each other part a new row in its look (kerbs, walls, drains).

Drawn records are built by every block they cross, each its own part (so a merged kerb does not vanish when the block
that keeps it is out of the street detail's reach, 260/350/450/600 m Low..Ultra): src/gen/clip.ts (clipLine with the
along offset and which ends are the line's own, clipRings); src/gen/worldEdits.ts blockEditsOf lists the drawn kerbs,
walls, surfaces and road drains crossing a block whichever block keeps them (index built once per edits message;
setEditsFrame from the gen worker's init); roads.ts clips drawn kerbs (stones' and paint's rhythm carried, capped only
at their own ends), their grates (along the whole line, those inside), flat and raised drawn surfaces, made road drains
(channels capped at their own ends, slabs each built by the block its start is in); walls.ts clips drawn walls
(buildWallMesh takes the chunk size). Modules rebuild every block a drawn kerb or made drain passes through.

Checked (`node tools/editor/mergecheck.mjs`, new; Chrome headless, :5186, Osu): kerbs 49,7:37 + 49,8:20 (21 + 35 nodes)
picked by a click and a Shift-click, the view's menu "Merge 2 kerbs into one": one drawn kerb (55 nodes), the two rows
gone, their edits {"hidden":true}, both blocks' views building it; pavements 48,7:42 + 48,8:45 merged into one raised
block-paved pavement, 163.31 m² (theirs 163.32); walls 48,8:72 + 48,9:92; drains 49,8:53 + 49,7:168 into a made road
drain (kind 0, 0.6 m); walls 0.3 m apart joined; two drawn kerbs running opposite ways refused; a city kerb broken at a
node (11 + 11 of 21) and at two picked nodes (three parts); every step undone, the edits as loaded (1,428,198 chars).
tools/editor/pickcheck.mjs passes as before. Kobina's three drawn balustrades across the 45,6/46,6 edge pictured from
two poses against the old build (HEAD walls.ts and worldEdits.ts on :5188): the same, only traffic differs.
Perf (Node, his world.json: 41 blocks with edits, 116 drawn records, 3 crossing an edge): index 0.08 ms per edits
change, a block's view 0.28 us, clipping every drawn record in every block it crosses 1.6 ms in all. Chunk builds on
the editor page after (High, Osu, three loads): roads 18.3-19.3 ms (71 chunks), detail 14.9-18.6 ms, walls 42-50 ms,
triangles the same each load. No frame-loop work; a same-build A/B of the chunk times was not run (the added work was
timed directly instead). Editor-only parts have no Quality field.

## 6 Nov 2026: Ctrl or Cmd picks more, Entities, every selected path shown, one path in parts

Kobina: "I have to hold shift to select multiple entities ... It must be cmd/ctrl. fix it and write a rule in our rules
that this should not be repeated anywhere"; "when I select more than one entity ... none of them have their paths
showing"; Ctrl or Cmd picks more nodes, Shift a range of them; "break apart just splits a node into 2 and disconnects
them"; a part whose two end nodes are picked can be broken away; two contiguous nodes either side of a gap can be
joined; "Rename the layers panel to Entities". Mid-way: "I can't seem to pick 2 walls from the editor canvas" and
"can't see join in the context menu when i select 2 disconnected but contiguous node".

The rule is in CLAUDE.md, "Editor input": Ctrl or Cmd adds to a selection or takes out of it (a click toggles, a drag
boxes); Shift picks a range only where things have an order (Entities rows, path nodes, road anchors, blocks); Shift
never adds. Where Shift added and now does not:
- the view's click (interaction.ts `click`: `select([id], meta)`; with nothing under the pointer, Ctrl or Cmd keeps the
  selection); Clay's selectionModifier.ts (Ctrl or Cmd only; moved out of the README's byte-identical list: flight-sim's
  own copy still counts Shift);
- the ground marquee (selection.tsx: Ctrl or Cmd as a press starts adds, Alt takes away; Shift now always squares);
- the Blocks tool and window: a Ctrl or Cmd drag adds a rectangle (was Shift-drag); Shift-click is still the range.
Layers' rows, road anchors and path nodes already had Ctrl or Cmd to add and Shift for a range.
Why two walls could not be picked: with a path selected, a Ctrl or Cmd press anywhere off its nodes began the nodes' box
(draw.ts boxSelectOver), so the click never reached the view's pick. A press that never drags is now the click it was
(PressDrag.clickThrough, interaction.ts onUp).

Entities: the Layers dock tab's title (dockTabs.ts; its id stays `layers`, so saved layouts hold), its search field,
eye buttons and hints, and every "in Layers" in hints and status lines.

Several rows selected: each one's path is drawn as the one selected alone shows it (a kerb's, a wall's, a drain's, a
pavement's outline, none over a gap), or its box when it has no path (interaction.ts `many`, one FatLine of up to 32768
segments, a point every 6 m or more; redrawn when the selection or one of its rows changes).

One path in parts (src/editor/paths.ts, pure; Kobina's kerbs, walls and drains): a line of the editor's own keeps
`gaps` (src/gen/clip.ts Gaps: a node listed has no run on to the next; each part two nodes at least), in KerbLine,
WallLine, CityDrainLine and DrainLine. The node menu (draw.ts):
- Break apart here / at N selected nodes: the node becomes two ends, each drawn back 20 cm along its own side (a quarter
  of the side at most) so the break shows and either end can be picked; still one row.
- Join (J, the node menu, a right-click in the gap, or on the line while the two ends either side of a gap are picked):
  the gap closed; two ends within 45 cm become one node where their sides meet (a Break apart undone to the mm).
- Break away this part / N parts: the parts whose two end nodes are picked become rows of their own in the line's look,
  selected; the row keeps the rest.
- Delete this stretch (any of the three; was kerbs' alone, which split the kerb into two rows): a gap there.
Gaps are drawn as gaps, a grey line across each, the nodes either side white with a blue rim. A city kerb, wall or
drain given a gap cannot keep it (the pipeline's lines are one run): a row of the editor's own takes its place (a drawn
kerb or wall in its look, a road drain made of the city's), selected in its stead with its picked nodes, the city's
deleted as a merge deletes it (`{hidden: true}` alone; draw.ts replaceRow). Merge keeps each line's gaps (merge.ts
chainLines with per-node "runs on" flags); merge.ts splitAt and the modules' split/cut went (the old Break apart).
Nodes picked by an undo's change of the node count are let go (they would be other nodes: draw.ts `writing`).
The workers: clipLine(pts, rect, gaps) clips each part on its own (ends capped, `along0` counting the gaps), used by
drawn kerbs and road drains (roads.ts; a slab drain laid part by part), drawn walls (walls.ts); gully grates along each
part only; a drawn drain in parts is built as a drain a part (gen/lines.ts partsOf: walled where a gap begins, a
narrowing drain narrowing along the whole line); the gates' wall snapping skips gaps. Properties: "in N parts", lengths
without the gaps, the node menu in each pane's tip.

Checked (`node tools/editor/partscheck.mjs`, new; Chrome headless with Metal, :5186 restarted, Osu): Shift-click picks
the second kerb alone, Cmd-click adds it and both paths draw (35 segments), Cmd-click again takes it out, Cmd on nothing
keeps the selection; one wall selected with its nodes shown, Cmd-click on another wall: both picked, both paths drawn;
nodes: click 2, Cmd-click 4, Shift-click 1 -> 1,2,3,4; Break apart on a city kerb's node: a drawn kerb in its place,
the city's `{"hidden":true}`, 7 nodes, gaps [2], the ends 41 cm apart, each 20 cm from the node, clipLine gives two
capped pieces; Join from a right-click in the gap: 6 nodes, the node 0 mm from where it was; Delete this stretch on run
3: gaps [2], still one kerb, the built kerb's top gone over that stretch in the pictures before and after (docs/screens/
editor-parts/5ab-stretch.jpg); broken apart at two nodes (gaps [1,4]), the middle part's ends picked, Break away: a
3-node kerb of its own selected, the first keeps gaps [1]; a city wall and a city road drain broken apart (dwall/rdrain
with gaps [2], the city's hidden) and joined (wall with J, drain from the node's menu); Blocks: Shift-drag picks none,
Cmd-drag 8; every step undone, the edits as loaded. mergecheck (Cmd-click now), pickcheck and selectcheck (Cmd adds an
ellipse; Chrome fallback added) all pass. Path operations in Node (esbuild bundle): break, join weld, break away,
removals, cuts, reversal, a corner rounded in its part, inserts, clipping with gaps; merging gapped lines in the page.

Found while checking, older than this change, then fixed on Kobina's word ("Fix it here"): a row made to show what is
there (a click's `materialise`, a block's group opened in Entities, an isolated block's rows, the kerbs and pavements a
rounded corner takes with it) is outside the undo history, so a step undone or redone to a record older than the row
had no such row, and its module read the row going as a delete. Before (tools/editor/partscheck.mjs --only=history,
the fix switched off for the run): a kerb drawn, a city wall clicked, Cmd+Z: the wall's edit `{"hidden":true}`;
undone, a wall clicked, redo: the same; a kerb drawn, block 48,9 isolated and its Buildings opened (735 rows), Cmd+Z:
all 735 buildings hidden. A Save would have kept every one. After: none deleted, the rows kept.
src/editor/shown.ts `keepShown(rows)`: such a row is written into every history record that has none of it, as it was
made (the records are written in place: no one's state, nothing re-renders or is copied; a few rows into at most 60
records); a row made inside a step and then changed comes back as it was made. `forgetShown(ids)`: a block leaving
isolation takes its rows out of the records they were written into, so an undo after does not bring them back without
their block (checked: 0 rows, no block row). Called after every such row is made: kerbs, walls, drains, surfaces,
furniture, gates, buildings, fuel stations, plants (ext/plants/module.tsx), picked streets (cityRoads.tsx, roads.tsx),
block isolation (blocks.tsx). Not called where a step makes something new (plants the brush paints, a corner fill).
partscheck, mergecheck and pickcheck pass.

Perf: one path in parts
Scales with: gaps in drawn records only (none in his world.json today); per chunk build, per drawn line crossing it
Chunk build: clipLine on a 60-node line to a block, 3 x 200k calls (Node, M3 Pro): no gaps 3.18-3.54 us, empty gaps
  3.18-3.35 us, 3 gaps 3.24-3.45 us: within noise; lines without gaps take the old path
Frame: no frame-loop code; nothing new on the GPU in play (the editor's lines exist only while editing)
Editor: several rows selected, the paths drawn once a change: 2 kerbs 0.1 ms, 50 kerbs 0.6 ms, 96 kerbs 0.9 ms (1915
  segments), median of 5 (dev build)
Data: `gaps` on the editor's own line records, a few bytes each, only where a line is broken
Per preset: the same on all four (gameplay geometry); no Quality field: editor work, and the gaps are the data
Bench flight: not run (nothing in play changed for data without gaps)
Not measured: chunk build times on the page with gapped records (timed clipLine directly instead)

## 6 Nov 2026 (later): Join on a line's own ends, loops

Kobina, after the first round: "I still can't see join in the context menu when I select 2 disconnected but contiguous
nodes. pressing J did nothing too". His saved walls (block 44,6, world.json 02:50) showed why: wall_mw4dityi_7, a
compound wall round a plot, one run of 6 nodes whose start and end are 1.23 m apart. Join only knew gaps inside a line
(both sides of a Break apart), so the menu left it out for a line with none and J returned without a word.

Join now joins any two picked ends (src/editor/paths.ts joinEnds; draw.ts joinPlan for the node menu, the line's menu,
J and the status line): either side of a gap as before; a part's start and end close it into a loop (its start
repeated at its end, or, within 45 cm, the two welded where their sides meet); the ends of two parts make one part (the
one ending at its picked end runs on into the one starting at its picked end, a part turned round where needed; never a
kerb's, whose road side would change: refused, saying so). A right-click on one end of a part with nothing picked offers
"Join the wall's two ends (a loop)"; J with one end picked does the same. A node with runs either side is refused with
the reason. Loops: their shared corner (two nodes in one place) drags as one, Delete on it closes the loop over the
corners either side, Break apart on it opens the loop there (each end drawn back 20 cm). Path nodes are picked and
dragged under the selection tools only (Select, Move, Turn, Stretch, road edit): with a wall selected, a Ctrl or Cmd drag
under the Blocks tool had boxed the wall's nodes instead of picking blocks.

Checked: his wall as saved, in Node (joinEnds: a 7-node loop, either order; a loop not closed twice; Break apart at the
corner opens it 0.40 m; deleting the corner closes over its neighbours; ends 30 cm apart welded at the corner; a gap
pair; start to start turned round; a kerb's start to start refused; an inner node refused). In the page
(partscheck --only=ends, a copy of his wall 150 m north): its two ends picked and Join from a right-click, a loop (last
on first, 0.000 m; the wall built across the opening, docs/screens/editor-parts/7ab-wall-join.jpg); one end alone,
"Join the wall's two ends (a loop)"; both picked and J; Break apart at the corner opens it; undone, as drawn. He had
joined his own wall by then (world.json 03:00: wall_mw4dityi_7 closed, 5 nodes). partscheck (all steps), pickcheck and
mergecheck pass.

## 6 Nov 2026 (evening): keys, the toolbox's tooltips, the city's power lines, poles and wires of every kind

Kobina: "as J is the short cut for join ... K : drop curb; cmd/ctrl + K : break apart and break away, depending on the
nodes selected"; "the tools menus in dropdowns should show their shortcuts"; "hovering over a tool in the root tool list
should show a tool tip and its short cut"; then "I can't select and edit/delete power lines" and "the power lines you
made seem basic and not true to life in accra ... let's make the power lines customisable" (pole types: green treated
wood, concrete, the kind made before, mast style pylons; cable count; arrangement: vertical, horizontal, both in rare
places, tower pylon style).

**Keys.** The tools' keys are one table (src/editor/toolKeys.ts): the hotkeys (vendor bootstrap.ts) set the tool a key
names and the toolbox shows the same key. K is the Dropped Kerb tool (it used to open the Blocks window as G does; G
alone does now, and K no longer closes it). A key whose tool the page cannot use says why in the status. Ctrl/⌘ K on a
line's picked nodes (draw.ts breakKey): a part whose two ends are picked breaks away; otherwise the picked nodes between
their part's ends break apart; neither, the status says what to pick. The node menu shows ⌘K (Ctrl+K off a Mac) on
Break apart and Break away, J on Join as before.

**Tooltips.** src/editor/ui/ToolTip.tsx, one layer mounted by the toolbar: any element with `data-tip` (tipAttrs: name,
key, hint, why not here) shows a card under it, the hint cards' look: the first after 450 ms, the next at once along the
toolbox, put away on a press, a key, a scroll, the pointer leaving. Every toolbar button uses it instead of `title` (the
transform tools, brushes, groups' faces, undo/redo, duplicate, delete, camera, zoom, Save, Files, reload, Play); greyed
ones are `aria-disabled` (class tool-off) so they still show why. Each group fly-out row shows its tool's key at its right
(Dropped Kerb K, Raise P...). tools/editor/toolscheck.mjs and check.mjs read `data-tip` now, and press G for Blocks.

**The city's power lines.** The furniture editor had left the city's utility poles alone ("their cables run between
them"), so nothing picked them. Now a click on a city pole, or on one of its wires, picks the whole run of poles its
cable spans join (the editor worker's road bits carry the spans, `cQ`; poles and span ends matched within 15 cm) as one
Power Line row, `cpl:<block>:<pole>`, its nodes the poles, its lamps where the city's poles had theirs, the side they
reach over the road's. As it is, nothing is written. Deleted: its poles' furniture edits go `hidden`, and src/gen/
roads.ts drops a span with a hidden pole at either end (the span and the pole are quantised in the same chunk, so they
meet exactly). Changed in any way (a node, its look, moved): the same, and it is drawn as an editor line (world.json
`powerLines`, id `city-<block>-<pole>`); undone to as it was, the city's come back. After a reload a changed one is an
editor line like any other. Picking is tiered (MENU_HIT): right on a pole as street furniture (BODY+2), right on a wire
BODY+1, within a few pixels BODY: a first version gave the whole halo BODY+2 and mergecheck's Cmd-click on a kerb picked
a power line.

**What Accra's lines are** (searched: ECG and GRIDCo tenders and a University of Ghana thesis on poles): distribution
poles timber most of all (cheap; pressure treated, CCA's green-grey), concrete (termite and fire proof, heavy; 9 m LV,
11 m 11 kV), galvanised steel tubes on newer 33 and 11 kV lines; 11/33 kV on cross-arms with pin insulators
(horizontal), the LV street mains (3 phases + neutral) on shackle insulators down the pole (vertical); GRIDCo's 161 kV
lines through the city (Volta-Achimota, Achimota-Mallam, Tema-Achimota) double circuits on steel lattice towers, twin
TERN conductors, an earth wire / OPGW over the peak. Not found: an ECG rule for which pole where.

**Looks** (src/data/powerLines.ts, one table for the models and the wires, so a wire ends on its insulator): pole
wood (green treated timber, 9 m, every 40 m, vertical, 4), concrete (square tapered, 11 m, 55 m, horizontal, 3), city
(the city's pole as made, 9.2 m, 38 m, both, 3: exactly the old wires, the old model), pylon (lattice tower, 36 m,
330 m, tower, 6 + earth); arrangement horizontal (arms 0.65 m under the top, a second past 4 wires), vertical (a rack
of shackles 0.4 m apart), both (an arm over a rack), tower (arms either side, stacked; a tower's 4.4-5.8 m out, 5.5 m
apart, on 2.4 m strings); wires 1 to 8 (12 on a pylon), stacks closed up to keep the lowest wire 4.5 m up on a pole,
9.6 m on a tower. Street lamps on nodes (every pole, every second or third, or as the city's were), reaching left or
right. New lines are timber with the street mains (vertical, 4). Properties: Pole, Made of (the city's), Height and
interval within the kind's ranges, Arrangement, Wires (said in words), Street lamps. Models src/render/powerPoles.ts,
one per look that stands anywhere (cached by poleKey), in the props' vertex format and material: nothing compiled.
Editor-placed poles are picked within a few pixels of their axis (a pole is too thin to hit as drawn).

Checked (tools/editor/powercheck.mjs): K the Dropped Kerb tool, G opens and shuts Blocks; Cmd+K on an end says nothing
breaks, on an inner node breaks apart, on a part's two ends breaks it away (a wall of its own selected); tooltips on
Raise (P), Lower (L, at once), Move (M); Roads fly-out "Dropped Kerb K" and its row's tooltip; a city pole clicked: its
run of 3 (or 5) poles one row, a wire clicked: the same row, nothing written; Delete: all its poles hidden, poles and
cables gone (3c); undone: back, edits as loaded; made concrete: an edited line, the city's out; undone: back. The six
looks on Black Star Square (docs/screens/editor-power/looks-heads.jpg). In Node, every kind x arrangement x wire count:
the right number of wires, each held, none on another, all clear of the ground; the city's look the old wires exactly.
partscheck, mergecheck, pickcheck, selectcheck pass. Kobina had by then converted and saved one lone city pole himself
(city-30-20-59, 17:55).

```
Perf: power line looks (editor-placed lines and the city's runs once changed; the city's own lines unchanged)
Scales with: poles and spans of the lines placed or changed, within Quality.powerLines of the camera (600 / 900 / 1300 m
  Low / Medium / High; per 500 m block: one instanced draw per look of pole there, one for lamps, one for wires)
Frame, shown -> hidden (uncapped interval, median of 4 interleaved rounds x 240 frames, M3 Pro, Chrome headless Metal,
  1920x1080, High, dev server; tools/editor/linesprof.mjs --look=, 40 lines of 9 poles in view):
  street, the city's look (= the model and wires every line had before): 7.53 -> 7.63 ms (+0.10)
  air, the city's look: 10.94 -> 11.16 ms (+0.22; hidden rounds spread 10.50-11.79)
  street, a mix (timber, concrete, city, concrete tower poles, every 8th line towers): 7.54 -> 7.84 ms (+0.30)
  air, the mix: 10.50 -> 10.49 ms (0.0)
  street, 360 lattice towers (40 lines, 300 m apart): 7.54 -> 8.12 ms (+0.58)   air: 10.34 -> 10.91 ms (+0.57)
Models (triangles; made once per look on first use, 0.1-0.9 ms main thread): timber/vertical/4 82, concrete/horizontal/3
  74, city/both/3 88 (as before), concrete/both/7 134, concrete/tower/6 166, tower/6 1,368, tower/12 1,848, lamp 20
Place worker (linesGeometry, 40 lines / 360 poles, median of 7): city look 1.07 ms, mix 1.13 ms, towers 1.26 ms;
  draws 6 / 10 / 4 over 2 blocks; wires 180 / 300 / 840 KB
Shader programs: none new (the props' material and its instanced variant, as before). Memory: registered under
  'powerlines' (instances, wires, each look's model once)
The city's side: src/gen/roads.ts builds a set of hidden utility poles only in a chunk whose furniture edits hide one
  (none in the shipped data but Kobina's one), then one lookup a span there
Per preset: the same looks on all four, drawn within Quality.powerLines (unchanged); no new field: nothing is made
  without lines
Bench flight: not run (no line is placed on its route; nothing in play changes without lines)
Not measured: the draw and triangle columns of linesprof (they move with streaming between samples: taken from the
  worker output instead); other hardware; Low and Medium
```

Towers are the costly look: 360 in view is +0.57 ms. A real 161 kV line through the city puts 10 to 30 in view
(330 m spans), within the noise; a far form of the tower (legs and arms, no bracing, past 400 m) is the next step if
many are drawn.

## 7 Nov 2026: power lines as paths, a pole on each node; timber and concrete close up on High and Ultra

Kobina: "I want power lines having the path node behaviour so I can add poles at nodes and lines become paths. also the
quality of the poles (concrete and green wood) and lines are good for low and medium and far view on high and ultra.
let's upgrade them to be high quality when up near and up close for high and ultra", with five photographs (stranded
aluminium conductor; an ECG concrete pole with its angle arm and brown post insulators; green treated timber poles, one
with shackles down it and a street lamp), and then: "note that concrete poles are square prisms shapes with larger bases
and smaller tops".

**A pole on each node.** A line's poles stood on its nodes and, between them, as many more as kept them no further
apart than its interval: poles that were not nodes, so not picked, dragged or deleted. Now a pole stands on each node
and nowhere else (src/gen/place/lines.ts polesAt): a node added is a pole added (double-click on the line), dragged a
pole moved, deleted a pole taken out. Drawing puts nodes in so none is more than 40 m (a timber line's spacing) from
the next, and says so; Properties' Path section has Spacing and **Fill in poles** (nodes put in where they are further
apart, the lamps kept on their poles). A line saved before keeps its `interval` in world.json and is drawn as it was;
the editor opens it with a node on each of its poles (lamps carried over) and saves it without. `PowerLinePlace.interval`
is optional now.

**Paths.** A power line is a line in parts as kerbs, walls and drains are (src/editor/paths.ts): the outline owner gives
its gaps and makes a line of its own in its look (`own`), so Break apart, Join, Break away, Delete this stretch, J and
Cmd/Ctrl K all work on it; `gaps` saved in the record. No wires across a gap; the two ends a Break apart leaves (0.4 m
apart) stand on one pole halfway, turned between the two parts, until one is dragged away (ONE_POLE 0.5 m), and its
lamp stays. Lines merge end to end (addMergeKind 'powerline', src/editor/merge.ts): one new line in the look of the
first picked, the lamps of all on the poles they were on; a run of the city's merged in is deleted (its poles out of the
city, drawn on the merged line). A city run given a gap is just changed (drawn as an editor line), as before.

**Close up on High and Ultra** (Quality.powerNear: 110 m High, 160 m Ultra, 0 Low and Medium; it needs the street
lights' kit, Quality.streetPoles):
- poles (src/render/kit/powerPoles.ts), in the props kit (scanned surfaces, the street lights' program, warmed by them):
  timber, 16 sides, not quite round or straight, the painted board scan tinted the treatment's green with the grain and
  checks running up it, a sawn bevelled top, a number tag; concrete, a square frustum 30 cm at the foot to 16 cm at the
  top (his note), chamfered edges, bolt holes a quarter metre apart through the faces along the line. A galvanised
  channel arm on timber, an angle on concrete, bolted through with washers and nuts, braced either side; brown porcelain
  pin insulators on steel pins (timber), line posts of six sheds (concrete); the street mains on brown shackles, each in
  its D-iron, on a strap down the pole. Lamps: a galvanised pipe bracket curving out and up from a plate to the street
  lights' curved head, its lens lit at night. Each wire rests where the layout says (data/powerLines.ts INSULATOR_UP: a
  pin 0.19 m over the arm's middle, a post 0.33 m; `up` is not stretched with the pole, so the wire meets the insulator
  at any height). The far models follow: the concrete pole's square turned square to the line (it stood at 45 degrees),
  their insulators as tall as the near ones, the timber a touch greener.
- In src/render/powerLines.ts: the poles within range stand as their near models (one instanced draw a look and height
  to the quarter metre; made on first use, 24 kept at most), their far instances zeroed in the far meshes; sorted every
  8 m of travel over the poles of the blocks in reach.
- The wires (the place worker builds them again as ribbons when asked): a strip turned to the camera in the vertex
  shader, as wide as the conductor (5.5 mm radius the street mains, 7 mm 11 kV, 14 mm a tower's) and half a pixel either
  side at least, moved towards the camera by its radius so the pixel-wide line under it is hidden; in the fragment
  shader round (a cylinder's normal across it) and stranded: six strands round the core, a lay of 13 diameters, each a
  ridge, the grooves darker, faded where a strand is under a pixel; blended to the line's colour from 22 to 45 m, where
  the strip collapses and the line is the wire. One new program (cables-near), warmed when the lines are made.

**The path and nodes up at the poles' tops.** Kobina: "add the path and node. i can't see it". They were drawn on the
ground, as every path's: at street level a power line's was a hairline at its poles' feet. An outline owner may now say
how high its path and nodes stand (draw.ts OutlineOwner `lift`): drawn, picked (nodes, the line, a box), and dragged
along that level (the ray meets a level plane at the node's height, so the node stays under the pointer); a node added
on the line lands where the line is nearest the pointer's ray; several selected rows' paths too (interaction.ts). A
power line's is its height: the path runs along its poles' tops, over its wires, a node on each pole's top. Seen in the
Browser pane from street level (docs/screens/editor-power/8-path-at-pole-tops.jpg).

Checked (tools/editor/powercheck.mjs --only=paths,near, before this last change): drawn with three clicks, 7 nodes and
7 poles, no interval saved; Cmd+K on node 2 broke it apart (8 nodes, one gap, 7 poles: the ends on one); one end dragged
6 m, 8 poles; the part's two ends picked, Cmd+K broke it away (a timber line of 5 poles), the line kept 3; merged back
("1 gap joined, 6.0 m"), one line of 8; Fill in poles at 20 m, 8 -> 14; a double-click on the line, 15; all undone, the
edits as loaded. Close up: 20 poles as their near models in 7 looks, a ribbon draw. Models (bundled in Node): timber
1,368 to 3,732 triangles (made in 1 to 9 ms), concrete 1,414 to 5,274, a lamp 512 (far: 70 to 174). Long-lens close-ups
(tools/editor/cableshot.mjs): the strands, the timber's grain, the shackles in their D-irons.
Those runs used Playwright (its launcher with the installed Chrome); Kobina's standing word since 6 Nov is no
Playwright (a CVE), seen only after: from here the Browser pane only.

```
Perf: power lines close up (Quality.powerNear) -- NOT finished: stopped on Kobina's word
Scales with: poles within powerNear of the camera (110 m High, 160 m Ultra; 0 Low, Medium): one instanced draw a look
  and height in use; ribbons: one draw a 500 m block within 45 m + 25 m of its edge
Taken (Playwright, Chrome headless, uncapped, 1920x1080, High, one page each, the three states interleaved), with his
  Brave tab at 100% CPU loading the GPU so rounds jumped between ~8 and ~20 ms: indicative only
  standing among 40 lines of 9 timber poles (84 near): far models 13.01 -> near level 13.38 ms (+0.37, 4 rounds)
  the same, a mix (63 near): 13.30 -> 13.92 ms (+0.62)
Main thread: a near model made 1 to 9 ms, once a look (now at load or edit, not in flight); a sort every 8 m of travel
Memory: ribbons ~1.3 MB for 40 lines (wires 0.6 MB before); a near model 150 to 560 KB, 24 kept at most
Shader programs: one new (cables-near), warmed when the lines are made; the poles use the street lights'
Not measured: a clean A/B (the machine was loaded); Ultra; the bench flight; other hardware
```

**Picking, and the timber.** Kobina: "wire clicks and pole/pylon clicks should select the power line"; "the wood
coloring looks great but the texture looks glossy and not right. you used a wood grain texture in the insides of the
canoes ... make it the green". A placed line was picked by its poles' axes only: now also by any of its wires (the place
worker says whose each wire segment is, `wireIds`; within a few pixels, right on it = ON_WIRE), by a pole's head (its
cross-arms and insulators: the top 1.6 m of the model's box) and by a tower's whole body and arms (its box, in the
instance's frame). A run of the city's, once changed, is drawn here under `city-<block>-<pole>`: its hit named a row
`pwr:city-...` that did not exist, so it could not be picked again; the hit now finds the row whose record it is
(rowOf). Checked in a tab of the Browser pane of its own (Kobina's tab, with unsaved edits, left alone), clicks sent to
the canvas: a timber pole's shaft, both its cross-arm's tips, its wire at mid-span, a tower's arm tip, body and leg each
pick their line; ground 4 m beside the pole and air 6 m off it pick the road and the wall there.
The timber pole is the canoes' insides' timber scan (Planks023A, rough), stained: the kit material (kit/material.ts)
takes `paint` on a wood scan, which has no paint in it, as a stain, the wood's own lights and darks (luminance over the
scan's mean, narrowed to 0.8) in the vertex colour at the paint's level; no surface had paint on timber or plywood
before. Grain along the pole, 2 m a tile as the canoes'. (docs/screens/editor-power/9-*.)
The timber pole's top sawn flat (Kobina: "the wood poles you made have a conical top. but it should be flat, saving
triangles"): a fan over the shaft's own top ring, 14 triangles where the bevelled cap was 64 (a timber pole of four
wires 1,368 -> 1,318; checked in Node: its highest point the pole's height, the 14 facing up).

**Pole tops cut close up: the near plane.** Kobina (pictures of a timber pole's top cut away as he came near): "I don't
know what causes this but when I get close to the top I see this funny clipping. what's in the way". Nothing: the
camera's near plane (src/main.ts) followed the height above the ground only, 12% of it, 1.1 m at a pole's top, so what
was nearer than that was cut. It now comes in beside a power line's pole or wire too: 0.45 of the way to the nearest
(none of it cut at the view's corners), 15 cm at least, from PowerLines.clearance (src/render/powerLines.ts): every pole's
and lamp's upright through its model's box (as far round as the box reaches) and every piece of wire within 16 m of
where the camera was, gathered again after 6 m along any axis, at most 1,024; a pass over them a frame. Same page, same
pose (0.6 m over a timber pole's top): clearance switched off, near 1.15 m and the top cut as in his picture; on, near
0.34 m and the top whole (docs/screens/editor-power/10-*). The rest of the city (lamps, buildings, the street detail's own
poles) still has the height rule only.

**Several lines, joined and broken (Kobina: "like every path entity we should support selecting multiple, join,
breaking etc. why can't I do that").** Ctrl/Cmd-click did pick several (three rows, checked); what stopped him was Merge:
where the city's poles stand with no cable between them (most of Castle Drive's), a click picks a run of one pole, and a
line of one pole was refused ("no end to join"). A line of one node now goes into a merge as a point, both its ends
(merge.ts MergeKind `points`, chainLines `least` 1; walls, kerbs and drains still refuse one node; checked in Node: lone
poles in any order, one between two runs, one welded on either end, gaps kept). And a city run picked before the blocks
it runs into were read came out short (one pole, two, six, from one load to the next): cityRun used only what was read
and asked for all 49 blocks within 1.5 km, more than the cache of 48 keeps; it now reads only the blocks within 100 m of
the run's poles that are not read, and the click picks the whole run once they are (a few rounds at most; the status
says it is reading). In a tab of its own: with only its own block read, the pole's run of six came 52 ms after the
click, picked; Cmd-click the green pole and the next run, right-click, "Merge 3 power lines into one (2 gaps joined,
76.0 m)": one line of 9 poles, 304 m, wired (192 pieces, 8 spans of 3), the city's poles under it out; one undo put back
the three rows and the city's poles as saved.

**Poles knocked by cars: lean or come down, the cables with them.** Kobina: "don't forget that wood and concrete poles
can be knocked b cars. they either tilt in place or fall; with their cable moved to match new position. it' takes a lot
more force to knock them down compared to street light poles though". The city's poles already came loose at 40 km/h
(a speed, whatever struck them) and their cables dropped (src/game/cables.ts); the editor's lines had no collision.
- wasm/accra-phys lib.rs pole_hit: by the blow's energy along the ground (half the vehicle's mass times its speed
  squared: a heavier vehicle does as much slower), timber (the variant's low bit) or concrete, a pole stands (the car
  stops as at a wall), leans over about its foot away from the car (the same static collider turned: 3 degrees at the
  threshold to 20 just short of coming down; blows add), or comes down as before (past 30 degrees leant, too). The
  lean is remembered (statics.rs Lean: the pole stands leant when its chunk comes back) and told (EV_LEAN, 14). Native
  test examples/poleknock.rs, the sedan: timber stands at 15 km/h, leans 3.5 degrees at 20 to 16 at 40, comes down at
  45; concrete stands at 20, leans 3 at 25 to 18 at 55, comes down at 60 (a street light: 18 km/h). Two blows at 30 lean
  timber 8.6 then 17.2; 35 then 40: 12.1 then 27.9; a leant pole's chunk let go and back, the next blow leans it on
  (5.7, 11.4).
- The page: game.worker posts `lean`; src/game/broken.ts files leant poles beside those down (leanAt, knocked); the
  props draw a leant city pole turned about its foot (props.ts leanOf); the city's cables (cables.ts) move a wire's end
  at a leant pole with its top (turned about the foot) and the wire with it, less towards its other end, worked from the
  wires as they came each time; a lean sounds as wood giving.
- The editor's lines (the drawn ones and the city's runs changed): their poles (not the steel towers) stand in the
  game's collision as the city's do (PowerLines.solid, sent as `powerPoles`, made into the worker's part 3 with the
  signal poles and the signs, variant | 2), sent again only when the lines change (a knock redraws them but does not
  remake the collision under the car). A knock at one of their poles makes them again in the place worker with
  broken.knocked(): a pole down left out with its lamp (the game draws it falling), one leant turned about its foot
  with its lamp, the wires' ends where its top went, a span to a pole down hanging to the ground at its foot (checked in
  Node: a pole leant 15 degrees north, up (0, 0.97, -0.26), its wires' ends 2.1 m north and 0.3 m down; the last pole
  down, 2 poles drawn, its span on the ground at its foot).
- In a tab: a city pole leant by hand (broken.lean) stood leant with its three wires leaving its leant cross-arm; the
  green pole (a line of the editor's) leant east; a city pole knocked down (broken.add) was gone from its place. Not
  driven into with a car in the pane (Kobina took the tab).
- Open: a pole of the editor's coming down falls as the city's pole model (timber or concrete), not its own look; the
  towers have no collision; a leant pole's lamp's night light stays where it was.

```
Perf: near plane by the power lines; poles that lean
Scales with: pieces within 16 m of the camera (poles, lamps, wire pieces), at most 1,024; knocks (a few a session)
Main thread: the clearance pass a frame, 0.30 us over 60 pieces (a street's line close up), 5.3 us at the cap of
  1,024 (Node, M3 Pro, the same loop); the gather after 6 m of travel, ~24 us over 5,000 pieces; on a knock only: the
  props' instances again (as for one down), the cables within 600 m from their copies, the lines' place job again
GPU: no new draw, program or texture; depth precision near a pole as at street level (near 0.15 m at the least, 0.2 m
  at street level)
Physics: pole_hit on a contact with a pole only; the editor's poles in part 3 (a capsule each, a handful a chunk)
Wasm: accra_phys_bg.wasm 2,344,644 -> 2,348,146 bytes
Per preset: the same on all four (gameplay does not depend on the preset); the clearance needs the lines drawn
  (Quality.powerLines > 0)
Not measured: the frame in the pane (Kobina: "the measure can be done later"); a car driven into a pole in the page
```

**Several selected: a one-pole line's node.** Kobina: "when I select more than one powerline entity, the ones with
multiple poles show the path but the ones with only single poles show nothing ... let's fix it by showing the nodes for
the ones with only one node and paths for one with multiple". Several rows selected draw each one's path
(interaction.ts fitMany); a path of one node has no segment, and a power line draws its own outline, so it had no box
either. Each one-node row among several is now drawn as its node, in the nodes' own look (draw.ts makeHandles, one
Points of its own, `editor_selection_many_nodes`), at its owner's lift (a pole's top). Made when the selection changes,
not a frame; one draw while two or more are selected, editor only. In a tab of its own, clicked and Cmd-clicked as he
would: the green one-pole line with runs of two and six, its node on its top beside their paths
(docs/screens/editor-power/11-*); then through the store: one single and a run, one node; two singles, two; two singles
and two runs, two and both paths; one alone or none, none drawn here (one alone shows its own, as before).

**Cables cut close up: the camera kept off the lines.** Kobina (a picture of a stranded cable ending mid-air): "camera
problem with the cables too. why does it happen and how can we stop it from happening in any case". The near plane
again: a perspective view draws nothing nearer than it, and with a 24-bit depth buffer reaching 90 km it cannot go much
under 15 to 20 cm without the city in the distance fighting; beside the lines it came in to 15 cm at the least, and his
camera was some 13 cm from the cable (80 px across). Whatever moves the camera (the orbit, the wheel, flying, the game's
camera, a fly-to), it is now kept 35 cm off every pole, lamp and wire of the lines (PowerLines.clearance(p, true) from
main.ts, CAMERA_KEEP): moved straight out from the nearest point of the nearest, a few times over where two are near.
With the near plane at 0.45 of the way, 15 cm at the least, none of them can be cut. For that the pieces are tighter
than the boxes they were: a look's own (piecesOf, made once a look from its layout): the shaft (0.22 m round), each
cross-arm along its length (0.35), each wire's hold up to where it rests (0.25), the rack down its side (0.32); a
lamp's and a tower's, the long axis of its box. In a tab of its own, on his merged line of 9 timber poles: the camera
put 12 cm over a cable, looking down along it, keep-out off: the cable ends mid-view as in his picture; on: lifted to
0.37 m, the cable whole (docs/screens/editor-power/12-*). Put 10 cm from the shaft: 0.57 m from its axis; 20 cm over
its top: 0.58 m over it; beside its rack: 0.62 m. Everything else (the city's own poles and lamps, signs, trees,
buildings) still has only the height rule: the cure for all of it is a floating-point depth buffer drawn the other way
round (near 1 to 2 cm, finer than now everywhere), which touches every pass that reads depth (SSR, night lights, the
water's composite, the picker, grass, terrain, flags, the hero material, white box) and the post chain: not started.
Cost: the same pass a frame (0.3 us over 60 pieces), up to three more while the camera is being moved out.

**The city's poles: green timber, concrete in places; a felled pole falls as itself.** Kobina (a picture of a knocked
pole lying as a brown box beside a car): "when I knock down a power line pole, it magically become a primitive brown
one, even though it was a wooden or concrete one ... also pls change 95% of all the power lines poles in the city to the
green wooden one. and 5% to the concrete one", then "note that 90% of the powerlines have vertical cables, the 10 are
horzontal". The game drew a loose pole with the props' old model (props.debrisMesh) whatever stood; and the city's
own poles were that old model (src/render/props.ts utilityPole), three wires at fixed places (src/gen/roads.ts).
- src/data/powerLines.ts CITY_LOOKS and cityLookNo: by the 400 m square a pole stands in (a street's poles alike): 5%
  concrete with three on an arm (ECG's 11 kV), 5% green timber with an arm, 90% green timber with the four mains one
  above another down it; 9.2 m. Over 14,641 squares: 90.0 / 5.1 / 4.9%. cityWiresAt: where each look holds its
  wires. lookOf resolves a row of the city's ('city' kind, or none) to the look there, so a run picked in the editor
  opens as what stands (checked: a run in a concrete square, 7 poles, concrete, horizontal, 3 wires, 9.2 m, nothing
  written).
- src/render/powerLines.ts draws them now (setCity, handed each detail chunk's furniture by Props.attachPoles; the props
  draw them no more where it does, every preset): one mesh a look for the whole city, turned as the old model was,
  their lamps this file's lamp a quarter turn round, close up their kit models (High, Ultra) as a line's, the camera
  kept off them and the near plane in by them as a line's, leant and left out as the game knocks them; the Layers eye
  and the props' count go with them. main.ts makes the lines' renderer at the start on any preset that draws them.
- src/gen/roads.ts strings each span's wires from the insulators of the pole at each end (its heading for its arm's
  way; a pole outside the chunk, across the span), paired highest first then from the span's left, so a pole turned
  round meets each wire on its own insulator. Checked: a city timber pole's four cable ends 0.24 m out on its shackle
  side at 8.27, 7.86, 7.46, 7.05 m (the layout's 8.28, 7.87, 7.46, 7.05); editor picking of a city cable uses them.
- Falls: a pole's variant carries its look (bit 0 timber, bit 1 one of these looks, bits 2 to 7 its number: the city's
  three first, src/gen/collide.ts; a line's own after, PowerLines.solid, which also says lamp or not); main.ts asks
  PowerLines.debrisMesh for such a pole: the kit model at its height (High, Ultra) or the far one stretched, its lamp
  with it. Laid on the ground in a tab: timber, timber with its lamp, concrete, each its own. A concrete pole's fall
  sounds heavy, not as wood.
- Checked in a tab: 411 city poles near Castle Drive (358 timber racks, 53 timber arms, 144 lamps), 10 standing as kit
  models; a concrete square at (3400, -5400): concrete poles with angle arms and brown posts, their cables on the posts.

```
Perf: the city's poles as the lines' looks
Scales with: the city's poles in the loaded detail chunks (676 at the concrete square), a mesh a look
Triangles: far 74 to 86 a pole and 20 a lamp (the old model 88 to 108); close up (High 110 m, Ultra 160 m) ~1,500 a
  pole, 15,404 for the 10 there; frame 2.89 M triangles there
Draws: 3 looks + lamps (the props drew up to 4 for the old model) + the near models in use (shared with the lines')
Main thread: the city's instances made again 0.9 ms (676 poles) on a chunk's coming or going or a knock only; the near
  sort 0.02 ms every 8 m; the keep-out/clearance gather over them every 6 m
Worker: the cable stringing per span end, the look's wires cached (three lists)
Not measured: the frame (Kobina: the measure later); Low and Medium in the pane
```
