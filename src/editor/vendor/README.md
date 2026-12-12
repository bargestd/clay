# Vendored: Clay, the world editor's UI

Kobina's world editor ("Clay — World Editor", formerly *Game World Maker*), copied with `cp` from
`~/WebstormProjects/flight-sim` on 14 Oct 2026, flight-sim commit `31b3dec` (18 Sep 2026; the copied paths had no
uncommitted changes there). The layout mirrors flight-sim's `src/`: `sculptor/` is its `src/sculptor/`, `roads/` its
`src/roads/` (the road system Clay's road tools draw with, added whole on 14 Oct 2026 with those tools), and
`features/flight-sim/engine/worlds/shared/renderedGround.ts` the one file of the game engine the road drape imports.
The game's own editor (`src/editor/`) builds on it: the game is the viewport, and Accra's systems are Clay modules.
Roads drawn with Clay's tools are meshed by flight-sim's road system in a generation worker and drawn by the game
(`src/workers/drawnRoads.ts`, `src/roads/drawn.ts`).

Imports inside `sculptor/` go through `@sculptor/*`, as they do in flight-sim (alias in `vite.config.ts` and
`tsconfig.json`). React 19.2.6, zustand 5.0.13 and lucide-react 1.16.0 are the versions flight-sim's lockfile has.

Check or refresh the copy:

```bash
S=~/WebstormProjects/flight-sim/src
cd src/editor/vendor
for f in $(find . -type f ! -name README.md); do
  case $f in ./roads/*) src=$S/${f#./};; *) src=$S/$f;; esac
  cmp -s "$src" "$f" && echo "same $f" || echo "EDITED $f"
done
```

## Byte-identical (do not edit: change flight-sim and copy again)

`sculptor/`: `devPerformanceBuffer.ts`; `core/contextMenu.ts`, `core/eventBus.ts`; `state/dockLayout.ts`,
`dockStore.ts`, `dockZones.ts`, `preferences.ts`, `menuBuilders.ts`, `menuPrompt.ts`,
`sceneGraph.ts`, `mergeEntities.ts`, `selectionMenu.ts`; `ui/ContextMenu.tsx`, `contextMenuPlacement.ts`,
`DockRail.tsx`, `DockResizer.tsx`, `StripResizer.tsx`, `editBoundary.ts`, `RangeSlider.tsx`,
`sliderCurve.ts`, `hintMarkup.ts`, `hintPlacement.ts`, `HistorySlider.tsx`, `HistoryTextField.tsx`,
`TextField.tsx`, `LayerRow.tsx`, `hierarchyTree.ts`, `hierarchy.css`, `icons.tsx`, `PlanetEarthIcon.tsx` (+ its source
SVG in `ui/vendor/`), `toolDockTab.ts`, `useDismissOnOutside.ts`, `usePerf.ts`, `zoomIcon.ts`;
`viewport/zoomShortcut.ts`, `zoomGesture.ts`; `modules/roads/` (Clay's road tools: `compositeGroup.ts`,
`roadEntity.ts`, `roadEditing.ts`, `roadsMenu.ts`, `nodeSelection.ts`, `networkFromEntities.ts`,
`roadMeshesFromEntities.ts`, `roadStats.ts`; not `RoadsPanel.tsx`, edited below); `modules/shared/planarTransform.ts`, `pathNodes.ts`;
`modules/terrain/` (Clay's sculpt brushes: `sculptHud.css`) and
`math/` (`heightfield.ts`, `noise.ts`, `prng.ts`, what the brushes run on). The brushes are given a small heightfield
round each stamp by `src/editor/modules/sculpt.tsx`: Clay's whole-world heightfield would be 42 million points here.
`ui/graduatedSlider.ts`, and `ui/GraduatedSlider.tsx` copied as `ui/GraduatedSliderView.tsx` (its contents
unchanged: flight-sim imports it with a `.tsx` extension past the case-only clash with `graduatedSlider.ts`, which
this project's TypeScript settings refuse); `../atmosphere/` (flight-sim's `src/atmosphere`: `spec.ts`, `presets.ts`,
`timeAxis.ts`, `sunPosition.ts`, for the Sky's time of day).
`modules/bridges/` (Clay's bridges: `bridgeClasses.ts`, `bridgeEntity.ts`, `bridgeGeometry.ts`, `bridgeMeshes.ts`,
`catenary.ts`, `gradeSeparation.ts`, `interchanges.ts`, `limits.ts`, `spanLayout.ts`, `structures.ts`,
`verticalAlignment.ts`, `bridgeStats.ts`, `bridgeEditing.ts`; `BridgesPanel.tsx` is edited, below; not `BridgesScene.tsx` (React Three
Fiber) or `BridgesModule.tsx`, which registers it: `src/editor/modules/bridges.tsx` does, and the generation worker
meshes the bridges with the drawn roads).
`modules/assets/` (Clay's asset library: `assetRegistry.ts`, `proceduralCatalog.ts`, `proceduralAssets.ts`,
`assetGroups.ts`, `assetManifest.ts`, `assetPath.ts`, `assetFit.ts`; not its `AssetsModule.tsx`, which draws with React
Three Fiber): the Assets panel's library and Place Asset (`src/editor/modules/placedAssets.tsx`), and what the game draws
them from (`src/render/placedAssets.ts`). Models dropped into `sculptor/model-assets/<Category>/` join the library on the
next build, as in flight-sim.
`roads/`: every file of flight-sim's `src/roads/` but the tests (`busStops.ts`, `carPark.ts`, `furnitureLimits.ts`,
`geometry2d.ts`, `groundDrape.ts`, `index.ts`, `roadClasses.ts`, `surfaces.ts`; `three/curbs.ts`,
`furnitureConfig.ts`, `furnitureMeshes.ts`, `junctions.ts`, `markingSpans.ts`, `markingStyles.ts`, `meshBuilder.ts`,
`network.ts`, `pavedAreas.ts`, `paving.ts`, `planting.ts`, `propGeometry.ts`, `roadMaterials.ts`, `roadMeshes.ts`,
`roadPath.ts`, `trafficSignals.ts`). `features/flight-sim/engine/worlds/shared/renderedGround.ts`.

`modules/sound/` (Clay's sounds: `soundCatalogue.ts`, its presets, falloff, time windows and synthesis, and
`soundPreview.ts`, its Web Audio preview; flight-sim commit `abea7f8`, copied 15 Oct 2026; `src/sound/ambience.ts`
plays the sounds in the game, with the catalogue's loops rendered in the place worker). Its `SoundModule.tsx` is
copied too and edited (below).

## Added (not in flight-sim)

`atmosphere/index.ts`: flight-sim's re-exports its whole atmosphere package; this one only what the copied files
import through it (`wrapTimeOfDay`, `formatClock`).

## Edited, each marked "Accra Flight" where it changes

| File | What changed, and why |
|---|---|
| `App.tsx` | The viewport is the game's canvas (`src/editor/GameViewport.tsx`) instead of Clay's R3F `<Viewport>`; no world menu (the game's world is its data); the chrome shows only while editing (the status bar always); selecting reveals Properties; the dock's floating windows and the tabs' portals (`FloatingDockWindows`, `TabPortals`, `src/editor/ui/dockFloat.tsx`) mounted after the chrome; no tool cursors baked during render (`renderToStaticMarkup` inside a render broke the hook order) |
| `core/types.ts` | The game's entity kinds (`block`, `structure`, `area`, `plant`, `landmark`, `streetlife`, `street`: a city street picked for its surface, apart from Clay's drawn `road`; `wall`; `roadedit`: a city road picked or a stretch of it changed; `drain`, `hedge`: drawn in the editor) and the tool `place.settlement` and tools (`blocks`, `place.plant`, `paint.plant`, `place.structure`, `place.asset`, `area.draw`, `road.surface`, `wall.draw`, `drain.draw`, `hedge.draw`, `carpark.draw`); the kind `paint` (a layer of painted ground, apart from `terrain`, which sculpt rows and the Ground row share) The kind `sealife` and the tool `place.sealife` (18 Oct 2026: a stretch of sea bed grown with plants and fish, src/editor/modules/seaLife.tsx). The kind `grass` (9 Nov 2026: the city's grass, src/editor/modules/grass.tsx). |
| `core/EditorModule.ts`, `core/moduleRegistry.ts` | A module may draw an entity's Properties (`PropertiesComponent`, `kinds`; `registry.propertiesFor`, which takes a singleton row's own module first: the sea and the inland water are both `water`) |
| `state/store.ts` | Cut to the scene graph, selection, grouping, tools and undo: Clay's terrain, landmasses, rivers, atmosphere, world documents and render settings are gone. Added: editor open, picked and isolated blocks, unsaved count, status line, `registerExpander`. Back with Clay's road tools: `roadPaint` and a `heightfield`, which is the game's terrain (its `size` only sets how long Add Spline Road makes a road). `EditPolicy` (`setEditPolicy`): the game narrows what Delete, Duplicate, Group and a Layers drag do to its rows (a block's row is un-isolated, not deleted; the city's buildings are not copied or filed outside their block). A history entry keeps the entities record by reference (every action replaces records, none mutates one), not a clone of every entity: an isolated block holds a thousand and more. `undoSteps`, `redoSteps`: several steps undone or redone as one change of the scene graph (the toolbar's lists of changes); `clearHistory`: the undo list, the redo list or both emptied. The brush's falloff starts at 0.3, a feather now (Clay's 0.7 made the same edge) |
| `state/bootstrap.ts` | Seeds the game's world (`src/editor/seed.ts`); the game's keys (scale is X, S flies; T and N stay the game's; O H F Z the camera tools; Clay's brush keys P raise, L lower, B paint, and [ ] from 0.5 m; G opens and closes the Blocks window; K the Dropped Kerb tool; the tools' keys read from one table, `src/editor/toolKeys.ts`, and a key whose tool the page cannot use says why); Ctrl+S saves into the world data |
| `modules/roads/RoadsPanel.tsx` | The panel is config now (Kobina, 18 Oct 2026): what it held (the creation band, the selected road's band with its shape, street furniture and section markings, the network) is `src/editor/panels/roads.tsx`, drawn by the Roads tab and by a road's Properties alike, with the road's sides as the Right & Left, Right and Left bands (`src/editor/modules/roadSides.tsx`: curb, footway, drain and plants switched, set and ordered) in place of the panel's own kerb, footway and planting controls; the file re-exports the tab (`RoadsDock`) |
| `modules/bridges/BridgesPanel.tsx` | The panel is config now (Kobina, 18 Oct 2026), as the Roads panel is: what it held (the selected bridge's band with its structure and deck, the creation band with grade separation and interchanges, the build's read-out) is `src/editor/panels/bridges.tsx`, drawn by the Bridges tab, and its selected bridge's band by a bridge's Properties; the file re-exports the tab (`BridgesDock`) |
| `modules/roads/RoadsModule.tsx` | No `RoadsScene` (React Three Fiber): the game draws the network, and `src/editor/modules/drawnRoads.tsx` does the scene's outline, anchors and stroke preview on the game's scene |
| `state/canvasMenu.ts` | "The ground under the pointer" from the game's terrain instead of Clay's heightfield |
| `modules/placement.ts` | The place tools are the game's (a plant, a footbridge, a building of the Buildings panel, a power line, an effect, a sound), made by the owning module's `createEntity`; Place Asset places the armed library asset as Clay's asset browser does (an arrangement as a group of pieces) |
| `styles.css` | Tokens scoped to the editor's trees (`.clay`, `.ctx-root`, `.hint-pop`) instead of `:root`, and the page-wide `html`/`body` rules dropped: the game owns the page; a dock group's action buttons always shown (Kobina, 12 Dec 2026), not only while the group is pointed at |
| `ui/Toolbar.tsx` | Named Clay, with Clay's icon (`public/icons`); the game's tool groups (Clay's sculpt brushes; Plants: Plant Area, Place Plant, Hedge, Paint Plants (the plants extension's two when it has added them); Walls and buildings: Wall, Place Building; Paint Ground; Water: Lake, River, Fishing Beach; Settlement, Power Line, Effect, Clay's Sound & Text group, Place Asset; Clay's Road and Paint Road with Draw Car Park (`src/editor/modules/carParks.ts`), Drain, the footbridge and the road surface; Clay's Bridges group; Name an area; the camera tools; Blocks opens the Blocks window; White box); Save, Files (download the edit files, open a world file, export GLB), Play; a tool the page cannot use (its quality leaves its work out: `src/editor/toolAvailability.ts`) greyed out with the reason, and undo, redo, duplicate, delete and Save greyed out with nothing to do; undo and redo each with a cyan chevron opening its list of changes, to go back or forward several at once (`src/editor/ui/HistoryMenu.tsx`) Sea Life in the Water group (18 Oct 2026). Every button's tooltip is the toolbox's (`src/editor/ui/ToolTip.tsx`, mounted here: name, key, use, why not here; 6 Nov 2026), and a greyed-out button is `aria-disabled` so it still shows one. |
| `ui/ToolGroupButton.tsx` | A member the page cannot use is greyed out in the flyout with the reason; the face shows the first that can be used, and with none it is greyed out (a click opens the flyout); the toolbox's tooltips (`src/editor/ui/ToolTip.tsx`) instead of `title`, and each flyout row shows its tool's key (`src/editor/toolKeys.ts`) |
| `modules/sound/SoundModule.tsx` | Its panel (the library, the selected sound's settings, the preview) is the game's Sound module's dock tab (`src/editor/modules/sound.tsx`); its React Three Fiber gizmo is not here (the game's module draws the badges and rings); a card puts its sound where the view looks, not at the world's centre; the time of day is the game's sky's; its `SoundModule` object is not registered |
| `ui/cursors.ts` | The tools' cursors (applied from an effect in `src/editor/GameViewport.tsx`, not during a render): a centred glyph's hotspot is its middle (pixel 12 of the 24 px cursor, not 15), so a brush's ring sits round the glyph (the tools that lay nodes on the ground have Kobina's pointer instead: `src/editor/pathCursor.ts`, in the game's code) |
| `ui/ToolOptions.tsx` | Cut to the transform readouts and the game's tool bars (blocks, plant, footbridge, area, road surface, Place Building, Place Asset, power line, tunnel, wall, drain, hedge, car park, settlement, planted area, fishing beach, lake, river, effect with its kind, sound with Clay's catalogue, Clay's zoom bar with its speed and Frame buttons), with Clay's own Road and Paint Road bars (Add Spline Road puts the road where you look), sculpt bar, texture paint bar with the game's ground classes for layers, and bridge bar (its deck height over the ground rather than a world Y; Add Bridge where you look); the sculpt and paint brushes' radius from 0.5 m (Clay's 2); the sculpt bar's Falloff named Feather The Sea Life tool's bar (18 Oct 2026). `MiniSlider` likewise draws the scrub field's options-bar look for a straight range of at most 60 steps (9 Nov 2026). |
| `ui/Inspector.tsx` | Titled Properties; draws the owning module's fields (by the row's id first); the Object block is a plain panel group, shut, and last (Kobina, 18 Oct 2026): `src/editor/ui/panel/ObjectGroup.tsx`, which a pane as config draws itself with the rows it files there (`src/editor/ui/panel/props.tsx`) |
| `ui/controls.tsx` | `Toggle` is a switch (Kobina, 18 Oct 2026: as the road sides' were): the label at the left, the switch at the right edge, `mixed` for some on and some off; the label wraps it and names it (`htmlFor`), so clicking the label switches it. Clay's check box is `Check`, its label likewise. `PanelGroup` collapses as a Section does (its label a button with a cyan chevron at its right end, turned while folded; `defaultOpen`) and has a third tone, `plain`, for a subject of its own. A section takes `tip`, what it is for, as its title's tooltip (descriptions as tooltips, not prose: Kobina, 18 Oct 2026). `Slider` draws Kobina's scrub field (`src/editor/ui/ScrubField.tsx`) when its range holds at most 60 steps (`fitsScrub`; Kobina, 9 Nov 2026: "about 40% of them when the range not large"), with its edit start and end as before; so does every pane's slider, which goes through it. |
| `ui/Hierarchy.tsx` | Past 200 rows only those in view are drawn (988 rows re-rendering cost 150–225 ms an edit; windowed, 12 ms), measured against the scroll box round it, found again when the tab is popped out or docked back (`accra:dock-moved`, `src/editor/ui/dockFloat.tsx`; 12 Dec 2026); with the panel in focus Ctrl/⌘+− and + shut and open the selected groups, with Shift every group (one pass over the entities); a Scroll to selected button in its action bar (the first selected row in the list, its closed groups opened); at its foot (`src/editor/ui/LayerFilter.tsx`, Kobina, 18 Oct 2026) a search over every row Layers can show, by name and kind (a match in a shut group shown with its groups, opened for the search only, the author's open and shut groups kept; the query reaches the rows in a transition, so a key press redraws only the field), and a funnel opening a list of the scene's kinds and standard groups (groups the modules make, and their rows at the top level) with a check box each, and Show all / Hide all, each one undo step through `updateEntities` as the eye is |
| `ui/Hint.tsx` | `HintChip` takes a glyph other than its tone's (`glyph`: the Blocks window's help is a question mark) |
| `modules/terrain/sculpt.ts` | A brush's falloff is its feather (`featherWeight`, `featherReach`; Kobina, 17 Oct 2026): the share of the radius it fades over, 0 a sharp edge, 1 from the middle, as `BrushSettings` says ("1 = soft"; Clay's kernel had it the other way round), a fade narrower than a lattice cell made a cell wide and linear so a sharp circle is round. Flatten takes a `level` (the height where the stroke began, held by `src/gen/place/strokes.ts`) in place of the ground under each stamp, and a stamp moves a point at most all the way to it (a strength over 1 overshot, over 2 diverged); and `only`: 'up' moves a point only up to the level, 'down' only down to it |
| `modules/terrain/sculptModifiers.ts`, `SculptHud.tsx` | For Flatten, Shift flattens upward only and Alt downward only (`flattenOnly`, carried as the stamp's `only`); Shift does not double its strength (`strengthModifiers`); the readout says which |
| `ui/StatusBar.tsx`, `ui/StatusToolbox.tsx`, `ui/DebugPanel.tsx` | The game's bar: Fly-to search, the location pin (its drop-up on hover), the readouts as icons in a row, what is still being made off the page after them (a spinner and its name: `src/editor/busy.ts`), the status line, Blocks, Isolate and White box while editing, quality, the Debug drop-up (the world's switches such as the trees, the labels and their kinds, the overlays, the terrain's debug, the city's layers, and the copyright link to its modal); Edit in play mode |
| `ui/ContextMenu.tsx`, `ui/LayerRow.tsx`, `ui/Hierarchy.tsx` (also windowed past 200 rows) | `openMenuAt`: a menu of given sections at a point, for a Layers row's right-click (`src/editor/layerMenu.ts`); a row carries its id (`data-id`), for Scroll to selected |
| `ui/dockTabs.ts` | Properties in the right dock, Assets in the bottom strip; Layers titled Entities (Kobina, 6 Nov 2026: "they're not stacked composite layers like photoshop"; its id stays `layers`). Graphs is a tab (bottom right; 12 Dec 2026, it was a full-screen modal), and every tab's content goes through `docked` (`src/editor/ui/dockFloat.tsx`), which draws it once and moves it between its dock slot and a window of its own, so a tab popped out keeps its state |
| `ui/DockGroup.tsx` | A pop-out button first in a group's actions (`PopOutButton`, `src/editor/ui/dockFloat.tsx`; Kobina, 12 Dec 2026): the active tab into a floating, movable, resizable window, its zone minimised; and a menu button after minimise (`DockMenuButton`, Kobina, 12 Dec 2026: pop out, move to another dock, minimise, dock every window back, put every tab back where it began), opened by a left or right click, and a right-click on the header opens it at the pointer (`dockHeadMenu`) |
| `state/selectionModifier.ts` | Ctrl or ⌘ only extends a selection in the view, never Shift (Kobina, 6 Nov 2026; CLAUDE.md "Editor input") |
| `viewport/perf.ts` | Only the counters (the game's frame hook counts renders); Clay's render-on-demand pump is not used |
| `modules/assets/assetRegistry.ts` | The game's props kit's categories (Accra trade, events, utilities, signs, coast) listed first (marked `ACCRA`) |

## Not copied

Clay's own modules (rivers, water bodies, rocks, settlements…; its Text is `src/editor/modules/text.tsx`, a label
of the game's labels overlay; its tunnels are `src/editor/modules/tunnels.tsx` and
`src/render/tunnels.ts`, its scene made with three and its carve a sculpt layer; its Power Line is
`src/editor/modules/powerLines.tsx`, its layout with the city's pole and cables; its bridges are copied as above; its terrain sculpting and asset library are copied as above; its Paint Texture's `splatMap.ts` is Clay's terrain's own whole-world RGBA map, so Paint Ground (`src/editor/modules/paint.tsx`) takes its brush falloff and paints the game's ground classes instead), its R3F viewport,
gizmos and post FX, its world document I/O (the game's project is its edit files: Files opens and downloads them; Clay's
`io/exportGltf.ts` is `src/editor/exportGlb.ts`, the isolated blocks rather than its whole scene), `WorldMenu.tsx`, `ProfilerOverlay.tsx`, and the tests (vitest is not in
this project). `PlanetEarthIcon.tsx` notes that its SVG's licence (SVG Repo) is unconfirmed; it draws the toolbar's
globe.

# Vendored: Kobina's ScrubbySlider (`scrubby-slider/`)

From `~/WebstormProjects/scrubby-slider` (Kobina's own, 9 Nov 2026: "customise it for our use in the dock tabs and
options bars"), copied with `cp`: `scrubby-slider.tsx` and `scrubby-slider.css`, and the CSS again as
`ScrubbySlider.css`, the name the component imports. Its `Demo.tsx` is not copied. Customised from outside only:
`src/editor/ui/ScrubField.tsx` (one undo step a gesture, the hint as its tooltip, the dock and options-bar looks) and
`src/editor/ui/scrub.css` (its `--scrubby-*` variables set from Clay's tokens). Every slider whose range holds at most
60 steps is drawn with it (`fitsScrub`): a pane's slider items (`src/editor/ui/panel/Panel.tsx`) and Clay's (the
seams in `sculptor/ui/controls.tsx` `Slider` and `ToolOptions.tsx` `MiniSlider`, above).

Edited, each marked `ACCRA`: the two `useRef<number>()` timers take `undefined` (React 19's types want useRef's
argument; the same value at run time).
