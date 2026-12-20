# The roads' loops in Rust (20 Dec 2026)

Follow-up of `ground-height-session.md`: what was left in TypeScript of the `roads`, `detail`, `collide:r` and
`collide:d` jobs.

## What it is

- **`wasm/accra-gen/src/roads/`**, one `RoadKernel` a worker (`src/gen/roadKernel.ts` holds it), reading the ground
  where it lies (accra-ground is compiled in):
  `surf.rs` (surfaces cut by the grid and each other, draped, triangulated), `poly.rs` (clipping), `bed.rs`, `line.rs`
  (markings), `deco.rs`, `drops.rs` (dropped kerbs), `mesh.rs` (the vertex batches), `drains.rs`, `pockets.rs`
  (`src/gen/pockets.ts` is gone), `detail.rs` (kerbs, kerbstones, inlets, open and covered drains, guardrails,
  barriers, slabs), `conc.rs` (the concrete's finish), `collide.rs` (raised surfaces, cuts for the drains, pieces).
- **`wasm/accra-ground/src/deck.rs`**: the decks' height solver (`decks_resolve`), also used by the page for the
  interchange kits; `drape.rs` takes batches.
- **The kiosks' forecourt test** is `on_forecourt` in `forecourts.rs`; `fuelWallCutIn` is gone from `src/fuel/index.ts`.
- Inputs are laid in one reused buffer, outputs read through views after the call. **A view is made after the call that
  can grow the memory, never in the same expression before it**: `ConcSolid.out` had it the wrong way round, so a
  street detail job failed in the game ("detached ArrayBuffer", two chunks) when that call was the one that grew the
  memory. The comparison in Node never hit it; the game's console did. Look at the console, not only at the pictures.

## Proof (bit for bit against a copy of `src/` as it was)

- `tools/terrain/portcheck.mjs <old> --all`: 5,344 jobs of each kind over the whole city, every one the same
  (roads 386.3 M values, detail 934.4 M, collide:r 7.9 M, collide:d 277.5 M).
- The same with `--low` (new: no wear, weathering, modelled concrete, drain covers or modelled track, as Low and Medium
  ask for): every one the same. This run was before two lines about the view above were reordered; the High run was
  repeated after them.
- `tools/terrain/editcheck.mjs <old>`: sculpt strokes, sea bed, 32 footbridges, 9 interchanges, the track: the same.
- `cargo test`: accra-gen 52, accra-ground 6. `npx tsc --noEmit` clean.
- In the game, High, 37 views (`docs/screens/look/roads-rust2`): covered drains, kerbs and kerbstones at eye level, five
  places from the air. No failed chunk in the console. Not looked at: Low and Medium, driving on it, night, the editor.

## Numbers (M3 Pro, Node, both workers bundled as shipped, run alone, two runs)

| Job | 12 densest chunks, ms | 38 chunks across the city, ms |
|---|---|---|
| roads | 40.4-40.9 -> 15.4-15.6 | 18.5 -> 5.3-5.4 |
| street detail | 8.7-9.1 -> 4.0-4.2 | 3.0-3.6 -> 1.6-1.8 |
| collision, roads | 44.0-44.1 -> 18.5-18.8 | 18.4-18.7 -> 5.4 |
| collision, detail | 13.9-14.2 -> 6.4 | 4.3-5.0 -> 2.2-2.6 |

The module every generation worker loads: 699 -> 1,016 KB, then 858 KB the same day (wasm-size-session.md). The time to flyable and the
game's frame time were not measured.

## TypeScript left, and why

- **Not computing**: decoding the pack's edits, choosing looks, messages, three.js-ready arrays handed over.
- **Computing, still to port** (no single function over 0.1 ms a job of its own in the last profile; the decks together were 0.4 to 0.9 ms in an earlier one): the decks' joints and laying out
  (`deck.ts`), level crossings and speed tables (`clearOfRails`, `crossingPlane`, `layCrossing`, `layTable`), ballast,
  plain rails and sleepers (Low and Medium), railway banks, lamps, cables and ramp signs, give-way markings. Crossings
  and tables are shared with `src/rail/crossings.ts` and the editor, where other sessions have open changes.
- **Not this task**: buildings, furniture, trunks and stands in `collide.ts`.

## The commit (20 Dec 2026)

The port took the place of lines in `src/gen/roads.ts` that already held other sessions' uncommitted work, so Kobina had them committed together. With the port went, from those sessions:

- the road looks (18 Dec, road-joins-session): `src/gen/roadLooks.ts`, `src/roads/cityLook.ts`, `wasm/accra-gen/src/roadlook.rs`, and of `roads/look.ts`, `roads/types.ts` and `place/ghost.ts` only the names and types these read;
- the level crossings (10 Dec, railways-session): `src/rail/crossings.ts` and the timber layer in `roadKinds.ts`;
- the street lights' signs: `src/render/ads/catalogue.ts` and the `sign` field in `data/worldEdits.ts`;
- what those sessions changed in `roads.ts` itself.

Looks and crossings are off in the commit: what switches them on (gen.worker.ts, quality.ts, the shaders, the editor) is still uncommitted, as is the drawing of the signs. What does show without it: no gully grates inside junctions, along medians or at dropped kerbs; the footways' open edges in the drains' concrete; the ballast's top by the gauge.

Checked on the commit's own files: types as clean as the commit before it (the same three errors, in `src/playground/hub.ts`), both crates' tests, and the roads, street detail and road collision over the whole city bit for bit with the TypeScript that held the same changes. Not looked at in the game in this form: the views above are of the working copy.
