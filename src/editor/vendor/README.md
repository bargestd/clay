# Vendored: Clay, the world editor's UI

Kobina's world editor ("Clay — World Editor", formerly *Game World Maker*), copied with `cp` from
`~/WebstormProjects/flight-sim` on 14 Oct 2026, flight-sim commit `31b3dec` (18 Sep 2026; the copied paths had no
uncommitted changes there). The layout mirrors flight-sim's `src/`: `sculptor/` is its `src/sculptor/`, `roads/` the
four files of its `src/roads/` that the scene graph needs. The game's own editor (`src/editor/`) builds on it: the game
is the viewport, and Accra's systems are Clay modules.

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
`dockStore.ts`, `dockZones.ts`, `preferences.ts`, `menuBuilders.ts`, `menuPrompt.ts`, `selectionModifier.ts`,
`sceneGraph.ts`, `mergeEntities.ts`, `selectionMenu.ts`; `ui/ContextMenu.tsx`, `contextMenuPlacement.ts`, `controls.tsx`,
`DockGroup.tsx`, `DockRail.tsx`, `DockResizer.tsx`, `StripResizer.tsx`, `editBoundary.ts`, `RangeSlider.tsx`,
`sliderCurve.ts`, `Hint.tsx`, `hintMarkup.ts`, `hintPlacement.ts`, `HistorySlider.tsx`, `HistoryTextField.tsx`,
`TextField.tsx`, `LayerRow.tsx`, `hierarchyTree.ts`, `hierarchy.css`, `icons.tsx`, `PlanetEarthIcon.tsx` (+ its source
SVG in `ui/vendor/`), `ToolGroupButton.tsx`, `toolDockTab.ts`, `useDismissOnOutside.ts`, `usePerf.ts`;
`viewport/zoomShortcut.ts`, `zoomGesture.ts`; `modules/roads/compositeGroup.ts`, `roadEntity.ts`;
`modules/shared/planarTransform.ts`. `roads/`: `roadClasses.ts`, `surfaces.ts`, `geometry2d.ts`, `three/roadPath.ts`
(what `sceneGraph.ts` and `mergeEntities.ts` import; Clay's road classes, unused by the game's modules).

## Edited, each marked "Accra Flight" where it changes

| File | What changed, and why |
|---|---|
| `App.tsx` | The viewport is the game's canvas (`src/editor/GameViewport.tsx`) instead of Clay's R3F `<Viewport>`; no world menu (the game's world is its data); the chrome shows only while editing (the status bar always); selecting reveals Properties; no tool cursors baked during render (`renderToStaticMarkup` inside a render broke the hook order) |
| `core/types.ts` | The game's entity kinds (`block`, `structure`, `area`, `plant`, `landmark`, `streetlife`) and tools (`blocks`, `place.plant`, `place.structure`, `area.draw`, `road.surface`) |
| `core/EditorModule.ts`, `core/moduleRegistry.ts` | A module may draw an entity's Properties (`PropertiesComponent`, `kinds`; `registry.propertiesFor`) |
| `state/store.ts` | Cut to the scene graph, selection, grouping, tools and undo: Clay's heightfield, terrain, landmasses, rivers, atmosphere, world documents and render settings are gone. Added: editor open, picked and isolated blocks, unsaved count, status line, `registerExpander`. A history entry keeps the entities record by reference (every action replaces records, none mutates one), not a clone of every entity: an isolated block holds a thousand and more |
| `state/bootstrap.ts` | Seeds the game's world (`src/editor/seed.ts`); the game's keys (scale is X, S flies; T and N stay the game's); Ctrl+S saves into the world data |
| `state/canvasMenu.ts` | "The ground under the pointer" from the game's terrain instead of Clay's heightfield |
| `modules/placement.ts` | The place tools are the game's (a plant, a footbridge), made by the owning module's `createEntity` |
| `styles.css` | Tokens scoped to the editor's trees (`.clay`, `.ctx-root`, `.hint-pop`) instead of `:root`, and the page-wide `html`/`body` rules dropped: the game owns the page |
| `ui/Toolbar.tsx` | The game's tool groups; Save, Files, Play |
| `ui/ToolOptions.tsx` | Cut to the transform readouts and the game's tool bars (blocks, plant, footbridge, area, road surface) |
| `ui/Inspector.tsx` | Titled Properties; draws the owning module's fields |
| `ui/Hierarchy.tsx` | Past 200 rows only those in view are drawn (988 rows re-rendering cost 150–225 ms an edit; windowed, 12 ms) |
| `ui/StatusBar.tsx`, `ui/StatusToolbox.tsx`, `ui/DebugPanel.tsx` | The game's bar: Fly-to search, where you are, quality, night, trees, the edit switch; the Debug drop-up holds the labels (one switch and the kinds), the overlays, the terrain's debug and the city's layers; a Credits drop-up for the data licences |
| `ui/dockTabs.ts` | Properties in the right dock, Assets in the bottom strip |
| `viewport/perf.ts` | Only the counters (the game's frame hook counts renders); Clay's render-on-demand pump is not used |

## Not copied

Clay's own modules (terrain sculpting, rivers, water bodies, bridges, tunnels, rocks, settlements…), its R3F viewport,
gizmos and post FX, its world document I/O, `WorldMenu.tsx`, `ProfilerOverlay.tsx`, and the tests (vitest is not in
this project). `PlanetEarthIcon.tsx` notes that its SVG's licence (SVG Repo) is unconfirmed; it draws the toolbar's
globe.
