# Kobina's fountain project, vendored

Copied as it is (`cp -R`) from `~/WebstormProjects/fountain/src` (`fountain/`, `river/`, `env/`, `post/`, `quality.ts`)
on 12 Nov 2026, at its commit `17bb141` plus the working tree of that morning (06:33). Changed only at seams marked
`ACCRA`; everything else is byte for byte his. To take a newer version: copy the files again and put the seams back
(each is listed here).

The game's side is `src/render/fountain/` (`index.ts` the water features and the pass, `rivers.ts` the rivers,
`plume.ts` where rivers meet the sea).

## Seams

| File | What |
|---|---|
| `fountain/spec.ts` | `FountainSpec.yaw` (a fountain turned about its centre) and `ground` (the level it stands on); `Basin.plinth` (its outer wall down to the lowest ground under it), `stone`, `tiles` (their colours) |
| `fountain/basin.ts` | `roundRim`, `rectRim`: the outer wall from `-plinth` |
| `fountain/system.ts` | `build`: nozzles turned by the yaw and raised by the ground; the landing test in the fountain's own frame; meshes turned and raised; a turned fountain's pool not simulated; the wall film's frame (`uFilmRot`), its top raised; the basin's stone and tile colours |
| `fountain/glsl.ts` | `landY`: a turned long pool tested in its own frame (1 + yaw in texel 5's z) |
| `fountain/pool.ts` | `patchFilm`: the film in the wall's own frame (`uFilmRot`) |
| `river/ground.ts` | `HostGround`, `setHostGround`, `hostGround`: the game's ground (heights round the rivers, its dry ground's colours) instead of the gorge |
| `river/model.ts` | `RiverNode.sl`, `sr` (a node's own shore length either side), swapped by `reversed` |
| `river/build.ts` | the water's level by the river's `levelMode` (`ground` his rule with `levelBelow` for his 0.28 m; `even`: `evenLevels`; `set`: `setLevels`, from `levelStart` to `levelEnd`), and where it stands over the ground its bed and banks built up (`fillC`, `fillB`); each side's shore length (`Row.sl`, `sr`) in the carve and the wet band; the grid round the rivers (the host's core and margin); no gorge boulders or trees; the base ground's cache keyed by the host's ground; ground tiles only where the river's own (`TileOut.cut`), its shore a vertex (`TileOut.shore`); the shore's settings (`shoreRise`, `shoreBeach`, `shoreWet`, `shoreLap`, `shoreFoam`); `grid.cutH` (the carved heights for the terrain's cut); a river's parts hidden (`showUnder`: no water colour or light web on its bed; `showBed`: its cells left to the terrain); the host's dry ground colours |
| `river/worker.ts` | takes the host's ground with a build; a long river's grid coarsened (`minStep`); transfers `cut`, `shore`, `cutH` |
| `river/scene.ts` | `groundFor` (the host's ground sent with each build), `groundMaterials`, the tiles' `aCut` and `aShore`; `makeWorker` (the game's worker: `src/render/fountain/riverWorker.ts`), `extraMessage`, each water mesh's `userData.river` |
| `river/editor.ts` | a shore handle out past each bank handle and the shore's line along the river (`shoreDir`, kind `shore`: drag across, Alt both sides, double-click back to the river's); run inside the game's editor (`RiverEditorHost`): its presses, double-clicks and keys routed in by the editor (`down`, `double`, `key`), each change given to the host (its undo and the river's entity) instead of its own undo and build, no status, toast or listeners of its own on the page; `setWorld`, `picked`; the centre path in Clay's yellow |
| `river/water.ts` | the water's edge lapping x `uPlunge.z` (the shore's lapping; 1 as it was); its colour kept finite |
