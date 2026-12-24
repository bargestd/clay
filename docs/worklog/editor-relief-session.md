# Editors: quick relief (22 Dec 2026)

Kobina: "edit in the city, start with quick relief" (the first phase of `docs/research/surfaces-editor`).

- **Buttons** (`src/editor/editor.css`, end): a panel's `.btn` is grey, orange only where picked. A row's buttons are as
  wide as their words ("Rectangle" was cut). `.asset-search` (libraries, a text's words) has the fields' look.
- **Graphs** (`src/editor/ui/GraphEditor.tsx`): the Settings graph (12 Dec) is gone. With an entity selected: its kind's
  graphs, or "No graph is written for ... yet" with New graph and Every graph; the graph open before comes back on
  deselect. A graph with unsaved changes is never switched away from.
- **Vehicles** (`carsLibrary.css`, `VehiclesLibrary.tsx`): the editor's greys; the top row and the bottom bars wrap in place
  of covering or cutting each other (looked at from 1512 and 1100 px wide).
- **Thatch, Zinc, Bamboo** in the model editor's finishes. Placing the model in hand is Rust (`wasm/accra-model/src/place.rs`
  `place`), and a thatched face with no coordinates in an object that has some is given them on save (`thatch_uv`).
  Thatch has no Metalness slider: that value says which of its parts it is.

Checks: `node tools/models/placecheck.mjs` (85 models, 833 objects, 2.03 M vertices: places equal to the bit, coordinates
at most 1.2e-7 apart); `node tools/models/glbrs.mjs` passes. Looked at in the game on the Great Hall's roof (nothing saved).
Nothing was timed (his words: no benchmarks); no game frame code changed.

TypeScript left: the loop reading the terrain's height for draped objects (`world.ts`; the sampler is the host's), and
`glb.ts`'s TypeScript reader behind its switch for A/B.

Open: finishes on repeated (instanced) parts have no slope rule in the shader; the Studio draws finishes flat; flat faces show no
courses. The Great Hall's top eave flickers (soffit and roof on one plane) with its own tile too. Shots taken while the
model editor is open come out black now and then (2 of 9 with the original tile): capture, cause not found.
