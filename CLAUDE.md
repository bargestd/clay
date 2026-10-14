# Accra Flight

A browser flight game over a faithful 3D Accra. Brief: `BRIEF.md`. Design: `docs/ARCHITECTURE.md`. Each session keeps
a worklog in `docs/worklog/`; several sessions share this checkout, so stage and commit only your own files.

## Performance comes first, in every session and every change

Kobina's target, set on 11 Oct 2026: **120 fps on 120 Hz screens and 60 fps on 60 Hz screens, at every quality
preset** (Low, Medium, High, Ultra), with the picture at GTA V's level on the presets that carry it. 60 fps is the
floor. This replaces the older 60 and 30 fps targets in the brief and the architecture.

Whatever a prompt asks to add, the frame rate stays. A feature that does not fit is reshaped until it does (cheaper
form, shorter range, higher preset only), and Kobina is told what fits where, with numbers. It is never added now
and optimised later.

**Before adding or changing anything that runs in the game, load the `perf-gate` skill and follow it.** That means
any feature, effect, shader, material, model, prop, generator, simulation, data format, library or quality value,
whether or not the request mentions speed. It is short and sends you to the others:

| Skill | Load it |
|---|---|
| `perf-gate` | first, always: the budgets, the ten design questions, the contract a feature signs, the report |
| `perf-measure` | before and after: the tools, and why numbers on this machine lie unless taken a certain way |
| `perf-rust-wasm` | for CPU-side code: generation, simulation, culling, anything per entity, the wasm boundary |
| `perf-gpu` | for shaders, materials, passes, textures, draw calls, WebGPU |
| `perf-world` | for models, placement, LOD, streaming, traffic, anything that scales with the city |

When you hand work to a subagent that will touch game code, tell it to load `perf-gate` too.

### The rules that hold even with no skill loaded

1. **Where code goes.** CPU work that loops over entities, vertices or cells is Rust compiled to wasm (`wasm/`), in a
   worker unless the frame needs the answer now. Per-vertex and per-pixel work is GLSL in the WebGL2 renderer, the
   baseline for every preset. WebGPU is for what WebGL2 cannot do, on its own device, feature-detected, with the
   plain version kept. TypeScript is glue. Anything decidable once for the whole city is decided in the pipeline.
2. **The preset sets the cost, not the city.** Work per frame is bounded by the preset's caps and never grows with
   how much city exists or how long the session has run. Lookups are O(1); nothing walks every building, road or
   entity each frame.
3. **Compute it once, as early as possible**: pipeline, then build, load, per chunk, per archetype, every N frames,
   per frame, per object, per vertex, per pixel. Cache under a stable key with a bound.
4. **One of each.** A model, geometry, material, texture or shader is made once and instanced or shared everywhere
   it appears. A placement is a few bytes.
5. **Nothing for what cannot be seen.** Out of view, too far, too small or contributing nothing means no work, no
   pass, no memory.
6. **The frame loop does not allocate, compile shaders or read back from the GPU.**
7. **Every feature has a `Quality` field** (`src/core/quality.ts`) with a value designed for all four presets, and
   costs nothing when off.
8. **Measured, not assumed.** A before and an after, taken the same way, in the report. A regression is told to
   Kobina before moving on.

Budgets and gates: `.claude/skills/perf-gate/references/budgets.md`. Check a benchmark result with
`node .claude/skills/perf-gate/scripts/gate.mjs`.
