# Kobina's fountain project, vendored

Copied as it is (`cp -R`) from `~/WebstormProjects/fountain/src` (`fountain/`, `river/`, `env/`, `post/`, `quality.ts`)
on 12 Nov 2026, at its commit `17bb141` plus the working tree of that morning (06:33). Changed only at seams marked
`ACCRA`; everything else is byte for byte his. To take a newer version: copy the files again and put the seams back
(each is listed here).

On 16 Nov 2026 his dirty river (trash afloat) was taken in from his working tree of that day: `river/trash.ts`,
`trashDraw.ts` and `trashSim.ts` copied as they are, and his changes since `17bb141` to `build.ts`, `editor.ts`,
`model.ts`, `scene.ts`, `water.ts` and `worker.ts` merged in round the seams below.

The game's side is `src/render/fountain/` (`index.ts` the water features and the pass, `rivers.ts` the rivers,
`plume.ts` where rivers meet the sea).

## Seams

| File | What |
|---|---|
| `fountain/spec.ts` | `FountainSpec.yaw` (a fountain turned about its centre) and `ground` (the level it stands on); `Basin.plinth` (its outer wall down to the lowest ground under it), `stone`, `tiles` (their colours) |
| `fountain/basin.ts` | `roundRim`, `rectRim`: the outer wall from `-plinth` |
| `fountain/system.ts` | `build`: nozzles turned by the yaw and raised by the ground; the landing test in the fountain's own frame; meshes turned and raised; a turned fountain's pool not simulated; the wall film's frame (`uFilmRot`), its top raised; the basin's stone and tile colours; `compile` (every program made ahead, each as it is drawn; `simKept`), `simulate`'s `first` (one pool's, for its programs' first draw) |
| `fountain/glsl.ts` | `landY`: a turned long pool tested in its own frame (1 + yaw in texel 5's z) |
| `fountain/pool.ts` | `patchFilm`: the film in the wall's own frame (`uFilmRot`) |
| `river/ground.ts` | `HostGround`, `setHostGround`, `hostGround`: the game's ground (heights round the rivers, its dry ground's colours) instead of the gorge |
| `river/model.ts` | `RiverNode.sl`, `sr` (a node's own shore length either side), swapped by `reversed`; `RiverNode.walls` (a storm drain's sides) |
| `river/build.ts` | the water's level by the river's `levelMode` (`ground` his rule with `levelBelow` for his 0.28 m; `even`: `evenLevels`; `set`: `setLevels`, from `levelStart` to `levelEnd`), and where it stands over the ground its bed and banks built up (`fillC`, `fillB`); each side's shore length (`Row.sl`, `sr`) in the carve and the wet band; the grid round the rivers (the host's core and margin); no gorge boulders or trees; the base ground's cache keyed by the host's ground; ground tiles only where the river's own (`TileOut.cut`), its shore a vertex (`TileOut.shore`); the shore's settings (`shoreRise`, `shoreBeach`, `shoreWet`, `shoreLap`, `shoreFoam`); `grid.cutH` (the carved heights for the terrain's cut); a river's parts hidden (`showUnder`: no water colour or light web on its bed; `showBed`: its cells left to the terrain); the host's dry ground colours; `rowsOf` looks for a node's row only where the node sets a fall (every row for every node was most of a long river's build); surface-only rivers (`SoloSettings`, `isSolo`: a storm drain's water, `src/data/drainRivers.ts`): their own row step, vertices across and rows a chunk, `levelMode` `nodes` (rising allowed), no carve, joins, falls or rocks, their trash in reaches built on request (`soloCuts`, `soloKept`, `soloSlice`, `SoloSlice`, `RiverOut.trashSlices`, `BuildOut.soloBuild`); a storm drain's sides (`RiverNode.walls` eased into `Row.walls`, 8 numbers a vertex in `ChunkOut.bank`) |
| `river/worker.ts` | takes the host's ground with a build; a long river's grid coarsened (`minStep`); transfers `cut`, `shore`, `cutH`, a chunk's `bank`; the trash's buffers (`trashBuffers`); a reach of a surface-only river's trash on request (`slice`) |
| `river/scene.ts` | `groundFor` (the host's ground sent with each build), `groundMaterials`, the tiles' `aCut` and `aShore`; `makeWorker` (the game's worker: `src/render/fountain/riverWorker.ts`), `extraMessage`, each water mesh's `userData.river`; the trash drawn and stepped by how near it is (`trashLod`, `trashJump`, `TRASH_FAST`, `trashDraws` with `far`, `trashSims` with `owed`), `warmTrash` compiled as if shown, `addTrash`; a surface-only river's (`userData.solo`, no light web for it: `bed`; its trash a reach at a time: `soloFar`, `soloSlices`, `soloNear`, `addSlice`, `dropSlice`, `onTrash`; its water in `soloGroup`, drawn in the scene's own pass with the `opaque` variant, `warmSolo`; its reaches stepped by `DRAIN_FAST`, at most `soloSteps` a frame, the nearest due first, at most `soloHz` a second, `age` set each frame; no `SIM` for it) |
| `river/editor.ts` | a shore handle out past each bank handle and the shore's line along the river (`shoreDir`, kind `shore`: drag across, Alt both sides, double-click back to the river's); run inside the game's editor (`RiverEditorHost`): its presses, double-clicks and keys routed in by the editor (`down`, `double`, `key`), each change given to the host (its undo and the river's entity) instead of its own undo and build, no status, toast or listeners of its own on the page; `setWorld`, `picked`; the centre path in Clay's yellow |
| `river/water.ts` | the water's edge lapping x `uPlunge.z` (the shore's lapping; 1 as it was); its colour kept finite; `RiverVariants.opaque` (`OPAQUE`: a storm drain's, nothing seen through it, no mirror; its sides mirrored by the ray met across the drain and lit as the game lights their concrete, the other rim's shade on them, `aBankL`, `aBankR`, `DRAIN_SIDE`: the concrete's albedo; not blended and no `discard`, so the GPU skips what it hides; no polygon offset, which put thin water behind the drain's floor) |
| `river/trash.ts` | every kind's pieces in one buffer (`TrashOut.f`, `c`; each kind's `base`, `rd`, `rc`, `sd`; a kind's mode + 4 x kind in aC.x), a sphere round each reach's water (`reaches`), `fieldLen` and the reaches from the first row (a reach of a longer river), `trashBuffers` |
| `river/trashDraw.ts` | the far stand-in (a box a piece, every kind in one draw, under `uLod` pixels: `Quality.riverTrashLod`), one GPU copy of the pieces, `view()` culling by distance a reach and up to a limit, `driftSeen`; what drifts moved on from its last step by its speed and turn for `uSimAge` |
| `river/trashSim.ts` | `step`'s `sub`: the longest step taken whole (1/30 s on a far river); `uSimAge`, `lastH`, `age()`: how long ago the state drawn was |
