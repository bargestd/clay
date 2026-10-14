---
name: perf-rust-wasm
description: >-
  Writing fast Rust compiled to WebAssembly for Accra Flight, and fast TypeScript around it. Load it before writing
  or changing any CPU-side game code: mesh and geometry generators, simulation (traffic, pedestrians, physics),
  culling, LOD selection, sorting, packing, path or lane logic, pack decoding, anything in wasm/, src/gen,
  src/workers, src/stream or src/traffic, and any loop that runs per entity, per vertex or per frame. Covers what
  belongs in Rust, data layout, the JS to wasm boundary and its copies, zero allocation in hot paths, O(1)
  containers, bitwise packing and bitsets, lookup tables and memoisation, SIMD, compiler and wasm-opt settings, and
  workers.
---

# Fast Rust and wasm

Rust compiled to wasm is the main tool for CPU work in this game. This skill is about making that true in practice:
wasm is not faster by itself. A Rust loop called once per entity from JavaScript, copying its arguments in and its
results out, is slower than the TypeScript it replaced. The speed comes from three things done together: data laid
out for the loop, the whole batch crossing the boundary once, and nothing allocated on the way.

## What goes where

| Work | Where | Why |
|---|---|---|
| Loops over many entities, vertices, cells: generation, simulation, culling, sorting, packing, decoding | Rust, in a worker | predictable machine code, no garbage collector, SIMD |
| The same when the frame needs the answer now and it is small (visibility, LOD choice) | Rust on the main thread, one call a frame | no message round trip, but it spends the main thread's 4 ms |
| Per-vertex and per-pixel maths | the shader (`perf-gpu`) | the GPU does it for every vertex anyway |
| Browser APIs, three.js objects, messages, UI | TypeScript | wasm has to call out to JavaScript for these, one slow call each |
| Anything decidable once for the whole city | the pipeline, into the packs (`perf-world`) | free at runtime |

New CPU systems are written in Rust first. A TypeScript twin is not needed to justify one; the budget decides, in µs
per item measured in the worker (`perf-measure`). What stays in TypeScript should be glue: if a TypeScript function
has a loop whose length grows with the city, it is in the wrong language.

The crate is `wasm/accra-gen` (edition 2021, `wasm-bindgen` 0.2.129 pinned, built by `npm run wasm` into
`src/wasm/pkg`, about 150 KB). A new domain is a new module in it, or a new crate beside it when only some workers
need it: a simulation worker should not download the roof kernel. A second crate means `tools/build-wasm.mjs` learns
to build it.

## The boundary

Every call from JavaScript into wasm costs a little; every slice or array passed costs a copy.

- A number argument or return is nearly free.
- A `&[T]` argument is **copied into wasm memory** for the call: allocate, copy, call, free.
- A returned `Vec<T>` is **copied out** into a new typed array, then freed.
- A string is transcoded both ways. An object is a table lookup per access. Neither belongs in a hot path.

So:

1. **One call per batch, never one per entity.** `BuildingMesher.add` already works this way: one call a chunk, with
   the rings, vertices and a packed parameter block (12 floats and 12 bytes a building) for every building in it.
   Copy that shape.
2. **State lives in wasm.** A simulation keeps its entities in its own memory for its whole life; JavaScript sends
   only what changed (the camera, the time step) and reads only what it draws.
3. **Read results through a view, not a return.** Export a pointer and a length; JavaScript wraps wasm memory in a
   typed array and copies once, straight into the buffer it will transfer or upload. The kernel's getters today
   return `self.x.clone()`, which is two copies; that is tolerable once a chunk and wrong for anything per frame.
4. **A view dies when memory grows.** Growing wasm memory replaces its `ArrayBuffer`, and every typed array over the
   old one becomes empty. Size buffers once at start so the hot path never grows memory, and re-create a view whenever
   `view.buffer !== wasm.memory.buffer`.
5. **Count the crossings.** A per-frame system makes one or two calls a frame. If the count scales with entities,
   redesign the interface.

Code for each of these, the worker hand-off and compiling the module once for all workers:
[references/boundary.md](references/boundary.md).

## Lay the data out for the loop

- **Structure of arrays** for anything processed in bulk: `x: Vec<f32>, y: Vec<f32>, speed: Vec<f32>`, not
  `Vec<Vehicle>`. A loop that updates positions then touches only positions, the cache holds eight times more of
  what it needs, and the compiler can vectorise it. Keep an array of structures only for small records always used
  whole.
- **Hot and cold apart.** What every tick reads (position, velocity, a packed state word) in tight arrays; what is
  read rarely (name, route, spawn data) elsewhere, by the same index.
- **Indices, not pointers.** Entities are `u32` indices into the arrays; references between them are indices too.
  Half the size of a pointer-rich layout, trivially copyable to JavaScript and to the GPU.
- **Small types.** `f32` unless the value needs more (world coordinates across 40 km need care: keep positions
  relative to the chunk or the camera and `f32` is exact to well under a millimetre); `u16` and `u8` for ids, classes
  and angles; quantised positions as the packs do (int16 decimetres).
- **Pack flags and small fields into one word** and test them with masks:
  [references/bit-tricks.md](references/bit-tricks.md).
- **Sort by what the loop reads next.** Entities in the same grid cell next to each other in memory (sort by cell
  key or Morton code when the set changes, not every tick).
- **Write output in the layout its reader wants**: instance matrices or packed instance records in exactly the
  attribute layout the GPU buffer has, so the hand-off is one copy with no reshaping in JavaScript.

## O(1) by construction

Per-frame cost must not grow with the city (`perf-gate`, question 4). The containers that make that so:

| Need | Use | Not |
|---|---|---|
| Entity storage | dense `Vec`s by index, removal by swap-with-last | `HashMap<Id, Entity>`, `Vec::remove` (shifts everything) |
| Stable handles to things that die | index plus generation in one `u32` | pointers, `Rc` |
| "Is it in the set", "which are dirty", "which are visible" | a bitset, iterated by trailing zeros | `HashSet`, `Vec<bool>` scanned whole |
| Neighbours, "what is near here" | a uniform grid over the world, cells built by counting sort (two flat arrays, no `Vec` per cell) | testing every pair, a tree rebuilt each frame |
| Keyed lookup that must be a map | a dense id assigned by the pipeline, so it is an array index | string keys, the default hasher (SipHash is slow on integers) |
| Cache of computed values | a fixed-size direct-mapped table: hash, mask, compare, overwrite | an unbounded map |
| Queue | a ring buffer with a power-of-two size and a mask | `VecDeque` growth, `Vec::insert(0, …)` |
| Things due at a future time | a timing wheel: a slot per tick, wrap with a mask | a priority queue popped every frame |
| A function of a small or quantised domain | a lookup table built once | computing it per call |
| Ordered drawing or processing | a packed integer key and a radix or bucket sort, or keeping the order incrementally | a comparison sort every frame |

And the patterns:

- **Incremental, not recomputed.** Keep the visible set, the active set, the sorted order; update them when something
  moves between cells or chunks. A full rebuild is for load and for streaming events.
- **Dirty bits.** Mark what changed; process only that; clear.
- **Amortise.** Work that is not due this frame takes a slice per frame: every entity thinks once every 8 frames, an
  eighth of them each frame, chosen by index stride, with no timers.
- **A budget, not a count.** Long jobs (path queries, generation) run until a time or item budget is spent and resume
  next frame. Nothing runs an unbounded number of steps, including simulation catch-up after a stall.
- **Events over polling.** A vehicle asks about the signal when it enters the approach, not every frame.

## Nothing allocated in a hot path

The allocator is slow next to the loop around it, and in JavaScript garbage means a pause in some later frame.

- Buffers belong to the system and are reused: `clear()` keeps the capacity. Size them at construction from the
  preset's caps.
- No `Vec::new`, `collect`, `to_vec`, `clone` of a collection, `String`, `format!` or `Box` inside a per-entity or
  per-frame loop. `add` in `lib.rs` builds a `Vec<Vec<[f64; 2]>>` per building: fine at a chunk a job, and the first
  thing to pool if generation time matters.
- Scratch space for one job: one arena or a few reused `Vec`s, cleared at the start of the job.
- Small fixed counts live on the stack: arrays, not `Vec`.
- On the TypeScript side of the frame loop the same holds: no array, object, closure, spread or string per frame;
  reuse scratch vectors as `main.ts` does (`tmpV`, `seaSun`).

## Arithmetic that wasm does well, and what it does not

- Single instructions: `+ - * /`, `sqrt`, `abs`, `floor`, `ceil`, `trunc`, `round_ties_even`, `copysign`, integer
  shifts and masks, `count_ones`, `leading_zeros`, `trailing_zeros`, float-to-int `as` casts (saturating, with
  `nontrapping-fptoint`, which this toolchain turns on).
- **Library calls, many times slower**: `sin`, `cos`, `tan`, `atan2`, `exp`, `ln`, `powf`, `round`, and `mul_add`
  (wasm has no fused multiply-add outside relaxed SIMD: write `a * b + c`). In a hot loop replace them: a lookup
  table over a power-of-two domain, angles as integers, `x * x` for squares, squared distances compared without the
  root, a direction kept as a unit vector and rotated instead of an angle fed to `sin` and `cos`.
- Division by a constant is fine (the compiler turns it into a multiply); division or remainder by a variable is
  slow: make sizes powers of two and use `>>` and `&`.
- Integer and fixed-point arithmetic where the simulation must be exactly repeatable or the range is small.
- Hashing for seeds uses the project's `hash32` (lowbias32), identical in Python, TypeScript and Rust so a building
  looks the same everywhere. The Rust copy is in [references/bit-tricks.md](references/bit-tricks.md); keep it
  bit-for-bit with `src/core/hash.ts`.

## Letting the compiler help

Already set in `wasm/accra-gen/Cargo.toml` and `tools/build-wasm.mjs`; keep them: `opt-level = 3`, `lto = true`,
`codegen-units = 1`, `panic = "abort"`, `-C target-feature=+simd128`, then `wasm-opt -O3`.

- **Bounds checks.** Slice both inputs to one length before the loop (`let xs = &xs[..n];`) or iterate with `zip`
  and `chunks_exact`, and the checks leave the loop and it can vectorise. Reach for `get_unchecked` only with a
  proof in a comment and a measurement that it mattered.
- **SIMD.** With `simd128` on, simple loops over `f32` slices vectorise by themselves. Write the plain loop first,
  measure, and use `core::arch::wasm32` intrinsics only where it did not vectorise and the profile says it matters.
- **Inlining.** Small accessors used across modules get `#[inline]`. Error and fallback paths get `#[cold]` so they
  stay out of the hot code.
- **Generics over `dyn`** in hot paths: static dispatch inlines, a vtable call does not.
- **Constants.** Sizes, shifts, masks and table lengths as `const`, so divisions and bounds fold away.
- **Size is load time.** The module is downloaded and compiled by every worker before the city is flyable. Watch the
  size `npm run wasm` prints; avoid pulling in formatting (`format!`, panics with messages built at run time) and
  heavy generic dependencies. Speed first, but a dependency that doubles the module needs a reason.
- **Do not hand-tune what the optimiser already does.** Branchless tricks, manual unrolling and unsafe indexing
  often change nothing or make it worse. Measure each one.

## Memoise and cache

- Cache at the highest step of the ladder that the key allows (`perf-gate`, question 2): per archetype before per
  instance, per chunk before per frame.
- A key is the stable feature id, the generator's version, and the parameters that change the result, packed into
  an integer. (The architecture calls the version `GEN_VERSION`; it is not in the code yet, because nothing generated
  is persisted yet. The first cache that outlives a page load adds it.)
  Quantise float parameters before keying so near-equal inputs share (a 4.02 m and a 4.04 m lamp post are the same
  post).
- Bound every cache. A direct-mapped table sized to the preset is O(1) and cannot leak.
- Results that are cheap to recompute are not stored: the architecture regenerates meshes rather than persisting
  them, and stores the compact packs.
- Deterministic seeded generation is itself the cache key: the same id gives the same building, so nothing about a
  placed thing needs storing beyond its id and its few authored overrides.

## Workers

- One wasm instance per worker, created once. Workers do not share memory (hosting cannot be assumed to send the
  headers `SharedArrayBuffer` needs), so results cross as transferred `ArrayBuffer`s: transfer, never clone.
- A job is at most 50 ms and can be cancelled: the pool drops jobs the camera no longer needs (`src/workers/pool.ts`).
- Compute bounds, counts and anything else the main thread would otherwise derive by walking the buffers, in the
  worker, and send them along (`bounds` already travels with each mesh).
- Per-frame simulation in a worker runs on a fixed step and posts snapshots; the main thread interpolates between
  the last two. Two buffers ping-pong between the threads so neither side allocates.

## Before calling it done

- µs per item and ms per job, in the worker, at the densest chunk (`perf-measure`).
- Crossings per frame or per job counted, and constant.
- No allocation in the loop (read it once more for `collect`, `clone`, `to_vec`, `format!`).
- Output checked against the previous implementation or a validation run over real data, as `examples/roofcheck.rs`
  does for every footprint in the city.
- The module's size before and after.
