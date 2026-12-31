# Clay for other people

The plan and Kobina's nine calls: [`docs/research/studio/README.md`](../research/studio/README.md). Steps 1, 2 and 3 are built (31 Dec 2026).

## Step 1, untie

- The engine's files no longer import the editor. 147 files moved, the vendored ones whole and byte-identical: `src/editor/vendor` is `src/vendor`; `skeleton`, `roadIndex`, `search/engine` and `resume` stand outside
  the editor; the node cursor is `src/ui/nodeCursor.ts`; `MakeFabric` is with the fabrics.
- `node tools/core/borders.mjs` (in `npm run check`) fails when an engine file reaches the editor, an app or a playground. No exceptions but the one door: `src/main.ts` opens the editor.
- One Cargo workspace in `wasm/`: one lock, one `wasm/target`, one release profile. `rust-toolchain.toml` names the toolchain. `engine/physics/crate` and the crates under `tools/` stay on their own.
- The city's pictures before and after are the same but for what moves. Rust: 781 tests pass. The trees' old example programs were mended. Those of `accra-leaves` (`calm`, `gusts`, `lift`, `soak`, `sweep`) do not compile: that
  crate moved on without them, before this. So: `cargo test --release --workspace --lib --bins --tests --offline`.

## Step 2, the list's tabs

- `src/editor/frame/SceneList.tsx` hosts Scene entities, Drive and Project in the CompactTabbedView. `src/editor/project`: `drive.ts` (folders and their handles, kept in this browser), `files.ts` (import, embed, link, update,
  find, rename, take out), the two panes.
- A project file is a row of `assetFiles` in `world.json`: `from` says where it came from, `link` that it follows it, `v` its version. It is known by its id. Every import goes through `bringIn`: a file is tried whole before it takes the place
  of a good one, and `PlacedAssets.renew` swaps what is drawn without a reload.
- The originals are looked at when the page is come back to, and every 3 s while something is linked. Never in play.
- Check: `node tools/editor/projectcheck.mjs` (writes nothing of the repository's).
- Found on the way: the blank editor had a nameless row, from the railway's missing answer in `src/playground/editor.ts`. Fixed.

Reused: CompactTabbedView, the asset store, the place worker, `/__asset`, the Assets window's pictures and buttons.
TypeScript left: browser file handles, panes, messages. Reading the model itself stays in the place worker as it was.

Not yet: files other than models; Safari and Firefox; the build embedding links by itself; undo of an import or a rename. Frame rates were not measured.

## Step 3, blank projects

- `project.html` is the start page: New project, the list, and the city. `?p=<id>` opens `projects/<id>`. `tools/vite.projects.ts` makes, reads and saves them (dev server only). A save goes only onto the version that was read, a page of
  another site may write nothing, and only a project's own files can be named.
- `src/data/project.ts` says which project a page has open: where its world and models are, and the name its unsaved work is kept under in the browser. The city is the default and its names are as they were.
- `src/editor/game.ts`: what the editor is open on, handed to `boot`. The city's list is `games/accra` (the same 71 registrations in the same order, its people, vehicle and block windows, its library pages). A project's is
  `src/editor/blank/game.ts`. The editor's frame asks it and names no game.
- `src/editor/blank/bare.ts` is the host with no city, taken out of the empty-floor test page, which now stands on it too. `src/render/floor.ts` draws the floor: one draw for all blocks, the lines by the pixel.
- Found on the way: saved models were not drawn when a project was opened again; lamps stayed off at night; another site could have made a project. All three are in the check or fixed at the source.

Reused: the sky, the placed lights and their lamps, the placed models' drawer, the asset library, the settings rows, the guarded saving, the empty-floor page's host.
TypeScript left: the page, the panes, the dev server's files. The floor has nothing to compute.
Not yet: see D6 in the README. No frame rate was measured.

- Checks after it: 65 of 70 of the editor, plain and quick game checks. The five: `drains` and `fuel` (known); `homewaste` and `bins` call parts of the bins that 4905f9d4 took out; `merge` ends on the railway's own clearances (`rail.made`)
  worked out anew while the page is open (when, not looked into); the merges themselves undo cleanly. This step touched neither.
