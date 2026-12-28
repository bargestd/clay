# High-voltage grid and substations (27 Dec 2026)

Kobina: lattice pylons and substations, "may need upgrades or missing things"; new devices modelled where better. Research: `docs/research/power-grid/README.md`.

**State: in the game and the editor** (27 Dec 2026): towers and wires as the Power Line tool's steel kinds, substations as their own tool; Tabora No. 2 and
its line are placed. The playground stays (`playground/grid.html`, server `accra-grid`, :5417). All uncommitted.

## What is where

- `wasm/accra-grid`: `tower.rs` (nine shapes), `line.rs` (a line to towers, strings, wires), `gear.rs` (22 kinds of yard device), `yard.rs` (a yard laid out from its settings), `lib.rs` (which level each thing is drawn at).
- `src/render/grid/index.ts` (`PowerGrid`: draws), `doc.ts` (`GridBook`: what the panel and an agent both call; saving, undo). `src/render/masts.ts` lends its shaders (`MastForm`).
- `tools/grid/equip.py` (his models to sources), `pack.mjs` (chosen levels to `public/grid/gear.bin`, normals creased at 35 degrees).
- `src/playground/grid.tsx`, `gridSet.ts`. Its wall, fence and gravel are the page's alone: in the game they are the game's own walls, fences and ground (`PowerGrid.rects()`).
- `Quality.grid`, `gridMid`, `gridFar`, `gridWires`. A yard's small devices have 0.6 of the near reach.

- Game: `src/render/grid/city.ts` (`CityGrid`: lines and yards, picking, solids, lamps), reached through `src/render/powerLines.ts` (`setYards`, `steelGrid()`: made only when a line or a yard needs it).
- Editor: `modules/powerLines.tsx` + `panels/towers.tsx`; `modules/substations.tsx` + `panels/substation.tsx`; `yardFrame.ts` (walls, gates, surfaces filed under a substation: `WallLine.yard`, `GatePlace.yard`, `SurfArea.yard`).
- Tabora: `tools/grid/tabora.py --write` (from `tabora.json`) puts the yard, its walls, gates, gravel and the graded ground into world.json, and replaces its own when run again.
- Checks: `tools/editor/gridcheck.mjs`, `tools/editor/yardcheck.mjs`, `tools/game/towercheck.mjs`, `tools/gridprof.mjs` (cost in the game).

## Learnt

- The gravel layer (7) reads brown; grey yard gravel is the railway's ballast layer (15).
- A long flat part (the 18 m trench) dives into sloping ground: laid in 3 m lengths, each on its own ground.

- The remesher's own normals round a tank's corners (its picture carries the crease): made again from the faces in `pack.mjs`.
- A second program without `discard` for the whole near things gained nothing (8.98 with, 9.54 without): taken out. Half the cost is geometry, half pixels.
- A saved yard's fields come back in another order, the same content.

## Cost

Playground, 1600x1000, M3 Pro, Browser pane, grid on and off in turns, 14 rounds of 12 frames, mean of the three quickest. **Machine busy (load 10 to 18, other sessions' browsers): good to about half a millisecond, frame totals not to be quoted.** No city in it.

| Preset | In the middle of the 161 kV yard | A line's open span |
|---|---|---|
| Low | +1.9 ms | +0.4 |
| Medium | +3.3 | +0.6 |
| High | +2.4 | +0.3 |
| Ultra | +3.4 (12 rounds of 8) | +0.5 |

31 draws in the yard, 5 on a span; 201,000 to 383,000 triangles in the yard, 7,000 to 27,000 on a span. 900 towers laid in 12 ms; choosing levels 31 to 52 microseconds natively.

- A normal map's own lean (its mean not flat) turns into a honeycomb once the anti-tiling turns each cell: measured per scan and taken out in `masts.ts`. A scan with blotches bigger than a cell does the same with colour: render takes its colour from noise.
- Cables end 0.8 m under the ground, or a slope shows their cut ends.
- A drawn wall's `colour` is taken as linear, so it shows much paler than its hex.
- `gridprof --only --qset=name:value` finds what a feature's cost really is.

## Checked, 27 Dec 2026

yardcheck and gridcheck pass; `towercheck` (a tower's leg) and `towercheck --from=-4542.57,-549.98 --to=-4550.01,-558.09` (the control building) stop a person and let them by with the grid gone. Looked at on all four presets by day, High at night, and beside Street View at the gate. Not checked: a car into a tower or the yard, the bench flight (it does not pass Tabora), any other machine.

## To do

The line past 5.6230, -0.2408 to Mile 7; the other mapped towers; the licences of his three models (the two big transformers; Tabora uses only our own small one); a yard's far look past `gridMid`. Gates cannot be drawn standing open.
