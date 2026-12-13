---
paths:
  - "wasm/**"
  - "src/gen/**"
  - "src/workers/**"
  - "src/stream/**"
  - "src/traffic/**"
  - "src/data/**"
  - "src/main.ts"
---

# CPU-side game code

This file runs in the game, in a worker or in the frame loop. Before changing it, load `perf-gate`, then
`perf-rust-wasm` (and `perf-world` if the change touches streaming, generation or anything that scales with the
city).

- Anything that can be Rust/wasm is Rust/wasm (CLAUDE.md, "Everything that can be Rust/wasm is Rust/wasm", Kobina
  13 Dec 2026): ported as part of the work without asking, TypeScript kept only where a bench after the port shows it
  faster. A loop whose length grows with buildings, roads, vehicles or vertices is called once per batch, with its
  results read through a view or copied once.
- Nothing allocated per frame or per entity: reuse buffers, no arrays, objects, closures or strings in hot paths.
- `src/main.ts` holds the frame loop: every system added to it states its rate (most things do not run every
  frame) and its main-thread cost, inside the 4 ms the main thread has at 120 fps.
- Worker jobs stay under 50 ms and return transferable buffers with their bounds.
- Measure before and after (`perf-measure`) and end with the report from `perf-gate`.
