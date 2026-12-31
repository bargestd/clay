---
name: perf-gate
description: >-
  The performance gate for Accra Flight. Load it FIRST, before adding or changing anything that runs in the game: a
  feature, effect, shader, material, model, prop, generator, simulation, data format, library, quality-preset value
  or refactor of game code, even when the request never mentions speed and the change looks small. It holds the
  120 fps and 60 fps targets, the budgets per quality preset (Low, Medium, High, Ultra), the contract every feature
  signs, the design checklist (constant cost per frame, cache and reuse, compute nothing unseen) and the before/after
  report. Also load it when the game is slow, stutters or drops frames, or the user asks to optimise, speed up or
  "push the performance".
---

# The performance gate

Kobina's target, set on 11 Oct 2026: **120 fps on 120 Hz screens and 60 fps on 60 Hz screens, at every quality
preset**, with the picture at GTA V's level on the presets that carry it. 60 fps is the floor.

The promise this skill keeps: *whatever is asked for gets built, and the frame rate stays.* When the two pull apart,
the feature is reshaped (a cheaper representation, a shorter range, a higher preset only) until both hold. It is never
"add it now, optimise later": later the cost is smeared across the frame and nobody can find it.

Why a gate and not good intentions: at 120 Hz a frame is 8.33 ms for everything, simulation, streaming, culling, draw
submission, every GPU pass and the browser's compositor. A feature that costs "only" 0.5 ms takes 6% of it. Twenty of
those and there is no game left. So each one shows its number before it lands.

## The numbers

Uncapped frame intervals on the benchmark flight, on the development machine (Apple M3 Pro, Chromium):

| Preset | Built for | p50 | p99 | No frame over (after the first 2 s) |
|---|---|---|---|---|
| Low | phones | 3.0 ms | 5.0 ms | 16.7 ms |
| Medium | M1 / Iris Xe class laptops | 6.5 ms | 8.3 ms | 16.7 ms |
| High | M-series Pro or Max, mid-range discrete GPUs | 7.0 ms | 8.3 ms | 16.7 ms |
| Ultra | discrete GPUs | 14.0 ms | 16.7 ms | 33.3 ms |

Low and Medium are scaled for slower hardware than this machine, and the scale factors are estimates until someone
measures on the real devices. Where the numbers come from, the scene budgets (draw calls, triangles, memory, download,
main-thread time) and what the frame is spent on today: [references/budgets.md](references/budgets.md). The gates
themselves live in [budgets.json](budgets.json), and this checks a benchmark result against them:

```bash
node .claude/skills/perf-gate/scripts/gate.mjs                       # the newest result per preset in docs/perf
node .claude/skills/perf-gate/scripts/gate.mjs docs/perf/<after>.json --against=docs/perf/<before>.json
```

## The loop, for every change

1. **Say what it costs before building it.** Name the resources: main-thread ms, worker ms per job, draw calls,
   triangles (in every pass that draws them), pixels times passes, texture and buffer bytes, download bytes, shader
   programs. Then say what each scales with: buildings in view, screen pixels, road length, vehicles, lights. If you
   cannot say what it scales with, you do not understand the feature yet.
2. **Measure before** (`perf-measure`): the poses where the feature shows, plus its worst case. Without a "before"
   there is no "after".
3. **Give it a budget on each preset.** The budget is what is left: the gate minus the measured frame at that pose.
   If nothing is left, the feature pays for itself by making something else cheaper in the same change. Where there
   is room, the default ceilings in [references/budgets.md](references/budgets.md) stop one feature taking all of it.
4. **Design it against the ten questions** below, with the skill for that kind of work loaded (the table in step 5).
   Most of the saving is decided here, not in the code, so load the skill before designing, not when the code is
   already written.
5. **Build it where it belongs:**

   | Work | Goes in | Skill |
   |---|---|---|
   | Per-entity or per-vertex CPU work: generation, simulation, culling, sorting, packing | Rust compiled to wasm (`wasm/`), in a worker unless the frame needs the answer now | `perf-rust-wasm` |
   | Per-vertex and per-pixel work | GLSL in the WebGL2 renderer, which is the baseline | `perf-gpu` |
   | Work WebGL2 cannot do (compute, GPU-driven culling, one of Kobina's WebGPU projects) | WebGPU on a second device, feature-detected, with the plain version kept for browsers without it | `perf-gpu` |
   | Browser APIs, three.js objects, orchestration, UI | TypeScript, and little of it per frame | |
   | Anything that needs city-wide context or can be decided once | the offline pipeline (`pipeline/`), baked into the packs | `perf-world` |
   | Models, props, placement, LOD, streaming, traffic, pedestrians | the existing streaming and instancing systems | `perf-world` |

6. **Measure after**: same poses, same build, the feature on and off through its `Quality` field.
7. **Gate and report** (the template is at the end). A regression is told to Kobina before moving on, with the number.

A change that never runs in the game (docs, offline scripts, the screenshot and bench tools) skips the loop. A
pipeline change that alters pack size or what the workers must generate does not, and neither does the in-game
toolbox: its `update()` is in the frame loop.

## Ten questions

Work down the list. An earlier "yes" is worth more than every later trick.

1. **Does it have to run at all?** Out of view, behind the camera, too far to cover a pixel, too high up to see (road
   detail stops at `roadMaxAgl`, AO stops above 600 m), contributing nothing (no water in view means no water pass),
   off on this preset. Test for "nothing to do" first, and make that case cost nothing: no pass, no uniform upload, no
   allocation. **The answer belongs in the core, not in the feature** (`docs/core/README.md`, CLAUDE.md "The core decides what
   runs"): if the test for "nothing to do" would serve other things too, build it where they all get it.
2. **Can it be computed earlier?** Push it up the ladder, as far left as it will go:

   `pipeline (once ever)` → `build (const tables)` → `load (once a session)` → `per chunk or asset (worker, cached)`
   → `per archetype (one geometry, material, texture)` → `every N frames or on change` → `per frame` →
   `per visible object` → `per vertex` → `per pixel`

   Each step right multiplies the count by ten to a thousand. A value that does not change every frame does not get
   recomputed every frame.
3. **Does the result already exist?** The same geometry, material, texture, shader, table or number is made once and
   shared: one of each archetype, instanced everywhere it stands. A cache needs a stable key (the feature's id, the
   generator's version, the parameters) and a bound (fixed size or LRU), or it is a leak.
4. **Is the cost per frame constant?** It may depend on the preset's caps (radius, counts, resolution), never on the
   size of the city or the length of the session. No pass over all buildings, roads, chunks or entities each frame:
   walk the visible or active set only, keep that set up to date incrementally, and spread long work over frames
   under a time budget.
5. **Is every lookup O(1)?** Dense arrays by index, uniform grids, bitsets, lookup tables, fixed-size caches. No
   linear search, no string keys, no per-frame sort in a hot path.
6. **Does the frame loop allocate, compile or wait?** No `new`, array, closure or string per frame (a garbage
   collection is a missed frame). No shader first used in flight (warm it at load: the bench records `programs`, and a
   jump there is a compile). No GPU read-back, synchronous or "async": one stalled the sky for 70 to 100 ms every half
   second.
7. **What does the GPU pay?** Draw calls, triangles, pixels shaded times passes (1080p is 2.07 M pixels, so one
   full-screen pass at 120 fps shades 249 M pixels a second), texture samples per pixel, bytes of bandwidth. Can it
   ride in a draw, pass, texture array or render target that already exists?
8. **What is it on each preset?** A value for all four, designed and not defaulted. Where the feature matters to the
   picture, Low gets its own cheap form that keeps the intent (painted water, flat-colour roads), not a hole.
9. **How does it fade with distance, height and time?** Detail by projected size, update rate by distance, a
   transition that does not pop (dithered crossfade, hysteresis).
10. **What is the worst case?** The densest neighbourhoods (Nima, Jamestown, Circle), street level looking down a long
    road, top speed while streaming, the largest window, night with every light on. Budget for that, not the average.

## The contract every feature signs

- **A `Quality` field** in `src/core/quality.ts` with a value for each of the four presets, and its cost written in
  the field's comment as the others are. `?qset=name:value` then overrides it for free, which is what makes the cost
  measurable on one build and what a runtime controller can turn later
  ([references/adaptive-quality.md](references/adaptive-quality.md)).
- **Off means zero.** With the field at 0 or off: no pass, no draw, no per-frame code, no memory, no download.
- **Knobs before switches.** Radius, density, resolution scale, sample count, update interval. Turning a knob at
  runtime must not recompile a shader, reallocate a target each frame, or pop.
- **Gameplay does not depend on the preset.** Collision, physics and traffic rules are the same on Low and Ultra; only
  the picture changes.
- **Its memory is registered** with `memory.add` (`src/stream/memory.ts`), so the overlay's GPU estimate stays true.
- **It streams through what exists** (`src/stream`, the worker pool, the upload budget), not a loader of its own.
- **Its number is written down**: the session's worklog, and `docs/perf/` when the bench was run.

## When the budget says no

Reshape in this order, and stop at the first step that fits:

1. shorter range or smaller radius;
2. lower density;
3. lower resolution (draw the effect at 0.5 to 0.75 and upsample);
4. lower update rate (every Nth frame, on change, staggered);
5. bake it (pipeline, load time, a texture);
6. a cheaper representation (impostor, shader-only, vertex colour);
7. pay for it by making something else cheaper;
8. off on that preset, on above it.

Then tell Kobina plainly: what was asked, what fits on which preset, with the numbers. The look is his to trade. Do
not lower the look quietly either: blur, fog and darkness that hide cost are not optimisation.

## The report

End every change that touched the game with this, in the reply and in the worklog:

```
Perf: <feature>
Scales with: <what, and its cap on each preset>
Frame, before -> after (uncapped interval, median of <rounds> x 240 frames, <machine>, <viewport>, <preset>):
  <pose>: 6.1 -> 6.3 ms (+0.2)
  <worst-case pose>: ...
Draws / triangles / GPU MB / heap MB: before -> after
Main thread: <ms a frame>   Worker: <ms a job>   Download: <MB>
Per preset: low <value, cost>, medium <...>, high <...>, ultra <...>
Bench flight: p50 / p99 / worst after 2 s, gate pass or fail   (or: not run, and why)
Not measured: <the hardware that is not here, anything estimated>
```

Measured numbers only. If something could not be measured, say so in the last line; an estimate is never reported as
a result.

## Where to go next

- `perf-measure`: the tools, the protocol, and why numbers on this machine lie unless taken a certain way.
- `perf-rust-wasm`: data layout, the wasm boundary, bit tricks, compiler settings.
- `perf-gpu`: draw calls, shaders, passes, textures, WebGPU.
- `perf-world`: reuse of models and placements, LOD, streaming, simulation tiers, and how GTA V does each.
- [references/budgets.md](references/budgets.md): every budget and what the frame costs today.
- [references/adaptive-quality.md](references/adaptive-quality.md): presets, the degradation order, resolution
  scaling, frame pacing, the runtime controller.
- [references/kobina-perf-notes.md](references/kobina-perf-notes.md): Kobina's own field guide, unedited. The skills
  are built on it; read it when a case is not covered here.
