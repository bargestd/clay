# The ground's height in Rust (19 Dec 2026)

Follow-up of `telecom-session.md`: the walls' and fences' kernels still called back into TypeScript for the ground's
height. `src/gen/terrainSampler.ts` (TerrainSampler, RoadBed, MeshGround) is now Rust, once a page or worker.

## What it is

- **`wasm/accra-ground`**: the heightmaps (u16, as they come), the coast, the ground laid flat under the roads, the
  gradings and the sculpting; the ground as drawn, one by one, in batches and as a heightfield; what `roads.ts` split on
  the terrain's triangles (drapePieces, lineSteps); levelChunk. `terrain.rs`, `drape.rs`, its exports in `lib.rs`.
- **Built twice.** Alone (`src/wasm/ground`, 88 KB) for the page and the place, structures, track and street life
  workers; and compiled into `accra-gen` (640 -> 699 KB), whose kernels read the ground where it lies.
  `src/gen/groundKernel.ts` says which one holds it: `useGround` in the generation workers, `initGround` everywhere else.
  One of the two must be in before the first `TerrainSampler`.
- **`TerrainSampler`, `RoadBed`, `MeshGround`, `SculptField`** keep their names and methods, each now one call. New:
  `heights(xy)` (a batch), `MeshGround.field` (a heightfield), `.drape`, `.line`, `gradeAt`, `levelChunk` as a method.
- **One copy a worker.** `new TerrainSampler(t, true)` (the workers) drops the JavaScript copies of the maps and the
  coast: `t.detail.data`, `t.ring.data` and `t.coast.data` read and write the kernel's memory through a view made again
  when that memory grows. The page must not do that: its arrays are cloned to the workers, and cloning a view of wasm
  memory would copy all of it.
- **The walls' forecourts** (`wasm/accra-gen/src/forecourts.rs`). The profile showed that the walls' time was not in the
  heights but in the question beside them, "is this point on a forecourt?": each step of each line called the page, which
  tried every landmark's rectangle in the city. The rectangles are now in Rust by 500 m square, with the chunk's fuel
  stations.

A tile changed in place must be `set` again (the kernel has its own copy). A job's beds are in wasm memory, which the
garbage collector does not see: `chunkGround` remembers them and `freeGrounds` lets them go between two messages.

## Who asks for heights

Lookups a job, the mean of sixty chunks (`portcheck.mjs --count`, the old code):

| Job | heightAt | as drawn (at, roadAt, flatAt, drawnAt) | bareAt |
|---|---|---|---|
| walls | 6,341 | | |
| roads | 9 | 36,883 | 1,970 |
| street detail | | 19,339 | 1,945 |
| buildings | 2,985 | | |
| roof parts | 2,586 | | |
| building detail | 5,538 | 784 | |
| plants | 645 | 75 | |
| collision, base | 9,009 | 4,296 | 1,945 |
| collision, roads | 63 | 46,000 | 1,945 |
| collision, detail | | 35,925 | 1,945 |

Others: the street life worker (up to 4,000 points a step, as drawn), the track worker (each row's heights), the place
worker (a brush's lattice, the sea bed), the structures worker (piers and stairs), the page (the camera, the editor's
picks, what stands by the roads).

## Proof (bit for bit against a copy of `src/` as it was)

- `tools/terrain/portcheck.mjs <old> --all`: the generation worker's whole jobs, all 5,392 chunks with a pack (298 on the
  coast, 35 graded, 7 sculpted), ten kinds of job, 1.44 M arrays, 13.9 billion values: every one the same.
- `tools/terrain/lookups.mjs <old>`: fourteen kinds of lookup at 200,000 points each (sculpted blocks, cuttings, the
  coast, the detail map's edge, the mesh's own lines): every one the same.
- `tools/terrain/editcheck.mjs <old>`: eighty brush stamps of five tools, the sea bed before and after its rows change, the
  chunks made again after the strokes, 32 footbridges and 9 interchanges, the track before and after beds: the same.
- `tools/fence/portcheck.mjs` against the working tree's old files: the same (551 chunks and the made-up crashes). The
  old files must match the tree's imports: a set from the committed tree fails on `veg/models.gen`, which the
  uncommitted plants work removed.
- `cargo test`: accra-ground 6, accra-gen 47.
- Seen in the game, High: Tetteh Quarshie from the air and the Dr. Busia High Street footbridge at eye level. The street
  life worker was checked only by that (it uses the same lookups; its own answers were not compared).

## Numbers (M3 Pro, Node, both workers bundled as shipped)

One height, ns (along a street | scattered): TypeScript 112 | 211, one wasm call 54 | 113, a batch 36 | 72. As drawn: 108 |
437, 39 | 206, 23 | 151. So a single call is already about twice as fast, and no TypeScript copy of the maths is kept.

Memory a generation worker: 37.6 -> 25.4 MB with a chunk made; 62.4 -> 50.5 MB after 300 jobs.

Time, ms a job, before -> after:

| Job | 12 densest chunks | ~37 chunks across the city |
|---|---|---|
| walls | 61.3 -> 3.9 | 17.5 -> 1.4 |
| roads | 54.0 -> 38.5 | 25.4 -> 20.8 |
| street detail | 11.3 -> 7.4 | 3.5 -> 2.8 |
| buildings | 8.6 -> 7.9 | 2.6 -> 2.4 |
| roof parts | 10.7 -> 10.1 | 3.1 -> 3.0 |
| building detail | 20.5 -> 18.9 | 5.4 -> 5.0 |
| plants | 0.50 -> 0.33 | 1.13 -> 1.02 |
| collision, base | 68.1 -> 7.8 | 20.5 -> 2.9 |
| collision, roads | 60.5 -> 42.2 | 24.7 -> 19.1 |
| collision, detail | 17.7 -> 11.9 | 6.7 -> 5.4 |

Most of the walls' and base collision's gain is the forecourt question, not the heights. One run; the machine's load was
2.7 before and 5.4 after it.

Not measured: the game's frame time, the time to flyable (the generation module every worker loads is 59 KB bigger, and a
generation worker now holds its messages until that module is in), other machines.

`tools/terrain/portcheck.mjs <old> --bench`, alone; `--memory` with `node --expose-gc`.

## TypeScript left

- `terrainSampler.ts`, `sculpt.ts`, `groundKernel.ts`: the data's shape, the constants the shaders mirror, the hand-over.
  `SculptField` keeps its tiles in JavaScript too: the editor edits, packs and saves them.
- `Crossings.onTrack` (a wall near a level crossing): asked from Rust in the few chunks by one. Its tables belong to
  `src/rail/crossings.ts`, which the street life and the road builders share.
- `fuelWallCutIn`: the same forecourt test for the road builder's kiosks, a few asks a chunk from TypeScript.
- The rest of `roads.ts`, `collide.ts` and the generators round the heights: not part of this; see the follow-ups.

## The commit (19 Dec 2026)

Committed apart from the other sessions' uncommitted work in the same files: my lines alone on top of 556509c, with
`src/wasm/pkg` and `src/wasm/ground` built from those committed sources. That tree type-checks as 556509c did (the same
three errors in `src/playground/hub.ts`), its accra-gen tests are 29, and `portcheck.mjs --every=97` against 556509c gives
the same on 328 chunks, ten kinds of job. The numbers and the whole-city proof above are of the working tree. Left out
because the file is not in git yet: the two lines in `src/workers/track.worker.ts` (it waits for `initGround`), which go
in with the railway work, as do the uncommitted callers in the other files; `editcheck.mjs` needs that worker.
