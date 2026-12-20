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
- **Computing, then still to port**: done the same day, see "The rest of the roads" at the end.
- **Not this task**: buildings, furniture, trunks and stands in `collide.ts`.

## The commit (20 Dec 2026)

The port took the place of lines in `src/gen/roads.ts` that already held other sessions' uncommitted work, so Kobina had them committed together. With the port went, from those sessions:

- the road looks (18 Dec, road-joins-session): `src/gen/roadLooks.ts`, `src/roads/cityLook.ts`, `wasm/accra-gen/src/roadlook.rs`, and of `roads/look.ts`, `roads/types.ts` and `place/ghost.ts` only the names and types these read;
- the level crossings (10 Dec, railways-session): `src/rail/crossings.ts` and the timber layer in `roadKinds.ts`;
- the street lights' signs: `src/render/ads/catalogue.ts` and the `sign` field in `data/worldEdits.ts`;
- what those sessions changed in `roads.ts` itself.

Looks and crossings are off in the commit: what switches them on (gen.worker.ts, quality.ts, the shaders, the editor) is still uncommitted, as is the drawing of the signs. What does show without it: no gully grates inside junctions, along medians or at dropped kerbs; the footways' open edges in the drains' concrete; the ballast's top by the gauge.

Checked on the commit's own files: types as clean as the commit before it (the same three errors, in `src/playground/hub.ts`), both crates' tests, and the roads, street detail and road collision over the whole city bit for bit with the TypeScript that held the same changes. Not looked at in the game in this form: the views above are of the working copy.

## The rest of the roads (20 Dec 2026)

Kobina: "port the remaining typescript road code to rust too".

| What | Where now |
|---|---|
| bridge decks: levels, joints, parapets, piers, banks and railway spans | `wasm/accra-ground/src/deck.rs` (the interchange kits on the page use it too), `accra-gen/src/roads/decks.rs`; `src/gen/deck.ts` is gone |
| level crossings: their lines, planes, strips, what is near a point | `accra-ground/src/crossings.rs` (`RailCrossings`), one for the generation, simulation, track workers and the page; `src/rail/crossings.ts` is a thin cover over it |
| the crossings' tables, the road levelled with the rails | `roads/xing.rs` |
| ballast, plain rails, sleepers, railway banks | `roads/rail.rs` |
| speed ramps (paved table, hump), their looks and signs | `roads/ramps.rs` |
| lamps, lamp signs, furniture records, overhead cables | `roads/furn.rs` |
| carriageways, axes, markings, give-way triangles, hatching, arrows | `roads/street.rs` |
| the ground beside kerbs reshaped in the editor; lines and outlines cut to a block | `roads/fills.rs`, `roads/clip.rs` |

`src/gen/roads.ts` went from 2,878 to 1,294 lines, `src/rail/crossings.ts` from 358 to 117.

Proof, against a copy of `src/` as it was: the whole city on High (walls, roads, street detail, both collisions: every
value the same), 1,027 chunks as on Low, `editcheck.mjs`, and the new **`tools/terrain/roadeditcheck.mjs <old src>`**:
made-up edits of every kind on 302 blocks (kerbs, drains, markings, surfaces, dropped kerbs, furniture, ramps' looks,
roads' looks, three rounds), 24 drawn roads with speed ramps, and all 90 level crossings' answers at 400 points each.

- The whole-city run found one fault the samples had missed, in one chunk of 5,344: cables were laid before the ground
  round a level crossing was fetched, so a pole over the chunk's edge stood 1 to 3 cm off. Order put back.
- **One thing differs on purpose**: at the foot of a drawn road's speed ramp the TypeScript turned one triangle of each
  ramp end to face inward. The Rust faces it outward. The check counts those (120 in 24 roads) and allows nothing else.

Numbers (M3 Pro, Node, both workers bundled as shipped, the two runs of five in which no other session's browser or build ran):

| Job | 12 densest chunks, ms | 37 chunks across the city, ms |
|---|---|---|
| roads | 15.4-16.0 -> 15.0-15.8 | 5.2-5.6 -> 4.9-5.3 |
| street detail | 4.3-4.4 -> 4.2-4.3 | 1.5-1.7 -> 1.5-1.7 |
| collision, roads | 19.4-19.5 -> 18.8-18.9 | 5.5-6.0 -> 5.3-6.2 |
| collision, detail | 6.3 -> 6.1-6.2 | 3.1-3.2 -> 2.8-3.1 |

So 1 to 3% on the densest chunks: these parts were already small. The price is size: accra_gen 857 -> 1,036 KB (gzip 345 ->
416), accra_ground 92 -> 134 KB (gzip 37 -> 53). By function it is the road code itself, no copies of library code left to take
out (two hash maps went: 2 KB). Not measured: time to flyable, frame time.

Looked at in the game: 92 pictures on High, 12 on Low (`docs/screens/look/roads-rust3*`): level crossings at Circle, Dzorwulu and
Numawose Road, two speed ramps, the railway bridge over the dual carriageway at (4885, 938) also from below, deck joints and
soffits, lamps, cables. No failed chunk in the console. Not looked at: Medium and Ultra, night, the editor's windows, driving.

Seen on the way, not from this and not touched: `src/render/gpuocean/index.ts` makes the inland water's level texture with one
half-float channel and no `unpackAlignment`; at an odd width (1275) WebGL refuses it ("ArrayBufferView not big enough") and it stays
empty. `unpackAlignment = 2` should do (traced to the size and format, not to that line by name). Green water also lies outside
the Odaw's walls round (250, -4750); whether that is the same fault is not known.

TypeScript left in the roads: reading the pack's and the edits' records and laying them in the kernel's buffer (walks over objects,
which wasm cannot read), choosing looks, three.js-ready arrays handed over, and `paverParams` (a few sums for one ramp's paving
in the editor). Not roads, so still TypeScript: buildings, furniture, trunks and stands in `collide.ts`.

**The commit** holds this port only; other sessions' lines in the same files stay uncommitted. Level crossings are in it but
switched off, as before it: what reads and starts them (`gen.worker.ts`, with this port's few lines there), the timber boards in
`roadMaterial.ts` and the crossings' other users belong to the railways' open work. Both modules are built from the commit's own
files: accra_gen 743 -> 922 KB, accra_ground 92 -> 135 KB. Compared with the commit before it:
roads, street detail and both collisions over the whole city on High every value the same, `roadeditcheck.mjs --every=40` the same
(181 blocks), types clean, both crates' tests pass. `editcheck.mjs` stops there at its last step, the railway track worker, which
is not in git yet. Not looked at in the game in this form: the pictures are of the working copy.
