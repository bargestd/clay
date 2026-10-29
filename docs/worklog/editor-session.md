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
