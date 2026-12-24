# Building shapes session (12 Dec 2026)

Kobina, 12 Dec 2026: "currently I can't alter the shape of a buildings but I see that buildings have varying shapes and
I want to be able to edit the shape."

Any of the city's buildings (OSM, Open Buildings, and the authored ones built on their footprints) can be reshaped in
the world editor: its corners are handles like a path's nodes, Properties has a Shape section with presets, and the
building is generated again from the new outline with everything it had.

## What it does

- Select a building (isolate its block, click it). Its outline's corners show as the editor's path nodes
  (`src/editor/draw.ts` OutlineOwner, the same tool every path uses, so the input rules hold): a press drags a corner,
  Ctrl or ⌘ adds or takes out a corner or boxes them, Shift picks the corners along the outline from the one picked
  before (never adds), Delete takes the picked corners out, a double-click on an edge puts a corner in, on a corner takes
  it out, the node menu has what it has for a closed outline (no Round: `round: false`).
- A dragged corner snaps onto a corner of another building of the block within 35 cm, else each of its two axes onto
  its neighbours' along the outline's main axis (right angles). Alt held, or Snap corners off, no snap.
- Properties > Shape: the outline's corners, floor area and box; presets laid in the outline's own box along its main
  axis (Rectangle, L, T, U, Courtyard: wings 3 m at least, a courtyard 2 m across at least, refused with the reason
  otherwise); Square the corners (every edge along or across the axis, runs one way made one line); Turn 90° / 180°,
  Mirror (puts a preset's opening on another side); Add a courtyard, Fill this courtyard, which ring's corners are
  edited (Corners of: Outer, Courtyard 1..); The data's outline (back to the data's). Reset to the data clears it too.
- A shape that would cross itself, turn inside out, put two corners on one spot, fall under 4 m², or put a courtyard
  outside or across the walls is refused (the status line says why) and the outline stays as it was.
- Undo and redo: each drag, insert, delete and button is one history step (checked in the game: Cmd+Z / Cmd+Shift+Z).

## How it is kept

- `BuildingEdit.shape?: number[][]` (src/data/worldEdits.ts): the rings, the outer counter-clockwise first, then any
  courtyards clockwise, flat x, y pairs in metres about the building's area centroid as the data has it, in the frame
  it stood in. The move, turn and stretch (dx, dy, turn, sx, sz) apply on top, so reshaping keeps every other setting
  and moving or turning keeps the shape. Nothing else is stored: no marker, no copy of the data's outline (the shape is
  dropped when it is set back to the data's).
- Saved with the rest of the block's edits (world.json `blocks[k].buildings[id].shape`).

## How the new outline reaches everything

- `src/gen/worldEdits.ts` `outlinesPack`: per generation job of a block with a reshaped or moved building, a copy of
  the pack's ring arrays (rings, ringFirst, ringLen, ringVert, verts) with the reshaped buildings' rings in place of
  theirs (ring counts and lengths may change; the runs between them copied whole with TypedArray.set), the moved ones'
  vertices moved, and a reshaped outline's street front and party edges carried onto its new edges (the new edge nearest
  the old front and along it; an edge lying on an old party edge, both ends within 10 cm). `ChunkBuildingEdits.geo`.
  Other columns shared. Replaces `movedVerts` in the M5 path (kept exported).
- What a building looks like is still planned from the data's outline (its seed, its area, so its roof style, kind,
  colours, parapet and secret roof stay), then stood on the ground where its outline now is (`buildingsM5.ts`
  `planEdited` + `groundOn`: the facade datum at the new corners' middle, the base under their lowest), then its
  settings (`applyOverride`). The shells, the tank decks and the detail all plan with `planEdited`, so they agree.
- Roof kernel (`wasm/accra-gen`, unchanged): takes `geo`'s rings, front and party. Rings with any corner count and
  courtyards already work there (it orients them itself; the shape is kept oriented so edge indices hold).
- Roof parts (`rparts` layer): the same kernel input. Plain shells on Low and Medium and the collision: `editedPack`
  (moveVerts) takes `geo`'s rings.
- Building detail (`buildingDetail.ts`, the `bdetail` layer): edited buildings used to be left bare ("their parts would
  sit on the old shell"); now each is planned with `planEdited` and its parts placed on `geo`'s ring (roof clutter on
  flat roofs, wall units and canopies on its street front, shopfronts, the secret roof's tanks on the deck the kernel
  cuts in the new outline). A yard's tanks go with a moved house; none stand where a reshaped one now covers their spot
  (1.6 m round it). Authored kernel-drawn (`bare`) buildings, when edited, stay without detail as before.
- Authored buildings (`src/gen/hero/chunk.ts`): a spec only says how to build on the pack's footprint, so a reshaped or
  moved authored building builds on `geo`'s outer ring and party edges; its sides (runs) are found again on the new
  outline. Their courtyards: the hero builder uses the outer ring only (as before).
- Occluders leave reshaped buildings out (as moved ones). The editor regenerates `collide` too, so the game is solid
  where a moved or reshaped building now stands.

## Editor files

- `src/editor/buildingShape.ts` (new, pure geometry), `src/editor/modules/buildingShape.tsx` (new: the outline owner,
  snapping, the Shape section, the hit test and drawn outline of a reshaped building).
- `src/editor/modules/buildings.tsx`: entity `data.shape`, `editOf` writes it, the picked outline, hit test and bounds
  from the shape, `pressAt`/`doubleClickAt` to the corners, `collide` regenerated.
- `src/editor/panels/building.tsx`: `shapeSection(e)` after Building; `shape: null` in Reset.
- `src/workers/editor.worker.ts`: `BlockBuildings.holes` (the data's courtyards, so a reshape keeps them).

## Not done / open

- An authored building's courtyards are not built by its spec (outer ring only), reshaped or not.
- A preset fills the old outline's box, which for an irregular footprint is bigger than the footprint: a T or U can
  reach the yard's walls. The walls, yards and plot clearing are baked in the pipeline from the data's footprints and
  do not move with a reshape.
- The minimap, the walkers' rooms (walkroom.bin) and the pipeline's yards are baked from the data's outlines.

## Look check (12 Dec, look server :5341, High, 1600 x 1000)

Three buildings in block 50,13 (Cantonments), each reshaped in the running game and shot with the full ring (29 views:
air top and four obliques, eight far, eight middle, eight at eye level) plus views of their own; shots in
`docs/screens/look/shape-{house,block,hero}[-own]` and `shape-reload` (git-ignored).

- **House** `w447559517` (two storeys, hip roof), 8 corners -> T. Hips, valleys and ridge caps meet over the T's
  joint; eaves and fascia run round every new wall; windows, door and the wall AC unit sit on the new walls; the yard
  tank stands clear. Nothing floating or sunk; no holes. The T fills the old footprint's box, so its bar reaches near
  the compound wall (see open items).
- **Block** `w883262419` (three storeys), rectangle -> courtyard. The hip roof runs round the courtyard with its own
  hips at the inner corners, the inner walls carry windows, the courtyard's ground shows through, eaves overhang into
  it. Nothing floating; no holes.
- **Hero** `w204723665` (USAID, authored spec), rectangle -> L (then a corner added, one deleted, Square the corners).
  The spec's punched stone skin, plinth, parapet and coping follow the L, windows on both faces of the inner corner,
  parapet continuous round it. The dark band at the foot of the south-east wall is the spec's plinth on falling
  ground (as on unedited authored buildings). `mid_ne` and `mid_n` stand inside the neighbouring wing and a wall
  (back faces culled): the camera, not the building.
- `air_top` of the house came out black (pane hidden at that moment); re-shot as `shape-house-own/top25`, `top60`.
- **Save and reload**: the editor's save snapshot holds only `shape` for the three (129 bytes of rings); a fresh page
  on those edits (`?worldEdits=shapetest`, a scratch copy of world.json with the three added, deleted after) built all
  three as edited. `public/edits/world.json` was not written.

Not checked: Low and Medium shells; a secret roof or tank deck on a reshaped building (none of the three has one;
the code path is the same `edits.geo` ring); night.

## Placed buildings reshaped, buildings picked without isolation (12 Dec, second request)

Kobina, 12 Dec 2026: "1. make placed buildings reshapable too 2. make buildings selectable without isolating their
block first".

- Placed buildings (Place Building, a w x d rectangle turned by `turn`) get the same Shape section, corner handles and
  presets. The outline is kept in `BuildingPlace.shape` (`src/data/worldEdits.ts`): rings in metres about (x, y) along
  its own axes; w and d become the outline's box. None: its rectangle, as before. "Back to its rectangle" clears it.
  Width and Depth in Properties stretch the outline along that axis (`placedSize`); the gizmo's stretch is folded into
  the rings by `recOf`, as into w and d. One standing in for a hand-built model has no shell and no Shape section.
- `src/gen/placedBuildings.ts` `placedRings` turns the rings into the placed pack (rings of any length and count, the
  courtyards too); the hit test, the drawn outline and the bounds use the rings (`placedReach`, `onRing`).
- Snapping a corner also finds the placed buildings within 80 m and the city buildings of the block it stands in.
- Picking: with no block isolated, a press in the view reads the outlines of the block under it (the editor worker's
  `blockBuildings`, the same read isolation does), and the click selects the building there. A click that comes
  before the outlines are in picks once they arrive (status "Reading the buildings here…"), unless the selection
  changed meanwhile. Such buildings are filed under a "Buildings picked" group (undeletable; its rows hide or show
  them). Up to 12 blocks read this way are kept; past that the oldest let go (`forgetBuildings`), unless the block is
  isolated or one of its buildings has a row open. Isolating still works as before and its Layers rows are unchanged.

Checked in the game (look server :5341, High): a house placed at (5486, -3493), made 14 x 11, T preset, turned 0.4 rad:
record `{w: 14, d: 11, turn: 0.4, shape: [[8 corners]]}`, the T built and the outline and handles on it turned; the
block of flats ob@5505.9,-3480.8 picked with no block isolated, L preset stored in `blocks['51,13'].buildings`. Look
ring of both below.

Perf: editor only. No game-frame code; the placed pack's rings are built in the generation worker per block job as
before (a few more corners). A press in the view with no isolation costs one `pickPoint` read (as every click already
does) and, once per block, the editor worker's outline read.

## Perf: building shapes

```
Scales with: one rebuild of the edited building's pack rings per chunk job that has a moved or reshaped building;
  nothing per frame
Worker: outlinesPack on the densest pack (p_9_1, 19,934 buildings, 92,885 corners) with one reshaped building:
  0.13 ms median, 1.6 ms worst of 50 (node, M3 Pro); chunk jobs with no move or reshape skip it
Frame: no frame-loop code added; the editor's handles exist only while a building is picked in the editor
Draws / triangles: a reshaped building is drawn in its chunk's existing meshes; triangles follow its corner count
  (a T of 8 corners vs the house's 8 before: the same order)
Data: the edit is the rings in world.json (about 40 bytes a corner as JSON)
Per preset: the same on all four (no Quality field: an edit, not a feature with a cost per frame)
Bench flight: not run (no runtime change outside edited chunks' jobs)
Not measured: the whole job time of an edited block before/after in the worker (the kernel gets the same number of
  buildings; only the rings change)
