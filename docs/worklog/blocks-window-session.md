# One Blocks window for the city and any project (1 Jan 2027)

The city's Blocks window now serves a project of its own too. What it shows is as it was; where the blocks come from is a
`BlockSource` (`src/editor/blockSource.ts`) that the game or project hands over: `games/accra/blocks.ts` and
`src/editor/blank/blocks.ts`. How it is used: `docs/editor/06-vehicles-people-graphs-blocks.md`, 4.8.

## What was reused
- The window, its map, the veil, the outlines and the names in the view: the city's, moved onto the source.
- Claims: Share's own menu and calls, moved to `src/editor/live/held.ts` and used by both. No rule changed.
- The ground map: the project's own scene, drawn from above on the page's own canvas (`src/editor/blank/overhead.ts`).
  Looked at first: the round map (`wasm/accra-map`) and the city's block map (`src/gen/mapPainter.ts`). Both are made from the
  city's data packs, which a project does not have.

## Names and locks
Kept in `world.json` at `blocks["i,j"]` by `WorldEdits.editBlock`, so a claim on the block covers them. While the project is open
they are also one value per block on the Floor's row (`b:32,32`), which is what gives undo and what other people's changes come
in by (`withMarks`).

## Found on the way
- **I** in the open window did nothing for blocks picked after it was opened: it went by the picks from before. Mended, for the
  city too.
- Esc on a menu over the window shut the window with it. Mended.

## TypeScript left, and why
All of it is the editor's: React, calls to three.js and the canvas, and the edits. The one loop over cells (a painted area of
plants, 100 x 100) fills a canvas picture when the map is drawn, some tens of thousands of steps for each area, never in a frame.

## Perf
Editor only. Nothing runs in the game or in an exported one; in the editor nothing runs in a frame while nothing is isolated.
A map picture is one drawing of the scene, at most 2,048 pixels across, when the window opens, when something changed, and once
the map has come to rest. Not timed.
