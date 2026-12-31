---
name: perf-measure
description: >-
  How to measure performance in Accra Flight so the numbers can be trusted: the benchmark flight, fixed-pose frame
  profiles, same-build A/B through quality fields, finding whether a frame is CPU-, GPU-, draw-call- or memory-bound,
  hunting stutters, and writing the result down. Load it before and after any change to the game (perf-gate sends you
  here), whenever a frame time, fps, draw-call, memory or load-time number is about to be quoted, when something is
  slow or hitching and the cause is not known, and before claiming that a change made anything faster.
---

# Measuring

Two rules make everything else work.

**A claim needs a measurement.** "This should be faster" is a hypothesis. Until a before and an after exist, taken
the same way, nothing is known, and several obvious optimisations in this project measured as nothing (switching off
the terrain's parts one at a time saved under 0.2 ms together) while a setting nobody suspected saved 0.7 ms
(anisotropy 16x to 4x).

**On this machine the easy numbers lie.** The sections below say which ones and what to read instead.

## What to read

- **Frame intervals, not average fps.** Report the median (p50), p99 and the longest frame after the first two
  seconds. An average of 150 fps hid a 1% low of 41.
- **Uncapped.** With vsync on, a 6 ms frame and a 2 ms frame both read as 8.3 ms, and at a capped rate the GPU clocks
  down so timings stop meaning cost. The tools launch Chromium with `--disable-gpu-vsync --disable-frame-rate-limit`.
  Use `--vsync` only to look at pacing.
- **The same build, one thing changed.** Two builds, two runs, two times of day differ by more than most features
  cost. Switch the feature through its `Quality` field (`?qset=name:value`) or a harness toggle, in one session.
- **Interleaved.** Measure A, B, A, B in rounds and take the median of each. The machine drifts (thermal state, what
  has streamed in, other sessions), and interleaving puts the drift in both.
- **At fixed poses for a feature's cost, on the flight for the gates.** The benchmark flight is mostly aerial and
  varies between runs; it answers "does the preset pass", not "what does this cost".

## What lies here

| It looks like a measurement | Why it is not | Read instead |
|---|---|---|
| The WebGL timer query (`gpu` in the overlay, `gpuMsAvg` in the bench) | Over-reports through ANGLE on Metal: 6.7 ms with only the sky drawn | the uncapped frame interval |
| `gl.finish()` timings | Meaningless on this driver | the same |
| Frame intervals from the Browser pane | The pane is capped to the screen, and when hidden it gets no frames at all | the Playwright tools below |
| Any number taken while another session's pane shows the game | It loads the GPU and can double every number | bracket the run with a reference pose; send idle game tabs to a static page |
| The bench, for the water | `tools/lib.mjs` starts Chromium without the WebGPU flags, so the sea is the plane, and the flight faces inland | `tools/waterprof.mjs` |
| A cost smaller than about 0.3 ms from one on/off pair | Below the frame-to-frame variation (about 0.5 ms with streaming) | draw the pass N times a frame and divide the difference (how the sky was measured: 9 draws, difference over 8) |
| A page after an edit, on a session's dev server | Hot reload is off on those servers: the page still runs the old code | reload it |
| The bench and `tools/profile.mjs`, for anything the page's UI costs | They load the page as `harness`, with no UI: a `backdrop-filter` over the canvas cost play a third of its frames at 60 Hz and never showed there | `tools/editor/playprof.mjs`, `tools/editor/uiprof.mjs` |
| A "before" from a worklog | Taken on another day, another build, another load | measure before yourself |

## The instruments

| Tool | What it gives | Use for |
|---|---|---|
| Overlay: `P` in the game, or `?perf=1` | fps, 1% low, worst frame, draws, triangles, GPU memory estimate, heap, streaming and worker queues, upload a frame | watching while flying |
| `window.__accra.stats()` | the same as data, plus `cpuMs` (terrain, render submission, whole frame callback), `memory` by kind, terrain nodes, lighting stats | scripts, and telling CPU from GPU |
| `npm run bench -- <tag> [--presets=high,low] [--qset=k:v] [--no-build] [--vsync]` | the fixed 131 s flight (CBD, Ring Road, Airport City, 150 m up, 70 m/s) and time to flyable at 25 Mbit/s, into `docs/perf/<date>-<tag>-<preset>.json` | the gates, close-outs |
| `node .claude/skills/perf-gate/scripts/gate.mjs [file] [--against=file]` | pass or fail against the budgets, and against a baseline | reading a bench result |
| `node tools/profile.mjs '<variants>' [--q=] [--qset=] [--url=] [--extra=] [--poses=bench,street,air] [--pose=x,y,agl,heading,pitch]` | median uncapped interval over 240 frames at fixed poses, per variant; variants are `__accra.setTerrain` options, including `{"layers":{"chunk_":false}}` to hide a layer | what a layer or terrain feature costs |
| `tools/lightprof.mjs`, `tools/skyprof.mjs`, `tools/waterprof.mjs` | the same idea for lighting, sky and water, interleaved, with ablation variants | those systems; and as the pattern for a new system's profiler |
| `tools/variants.mjs`, `npm run shots`, `tools/street.mjs` | screenshots at fixed poses under different settings | proving the picture did not change |
| `genbench.worker.ts`, `cargo run --release --example roofcheck` | kernel speed in a worker; kernel correctness over every footprint | Rust and generator work |

For what is drawn for nothing and for old code against new (from the core, `docs/core/README.md`; all on the look server, :5271):

| Tool | What it answers |
|---|---|
| `tools/perf/waste.mjs --q= --at=` | how many draws and shadow casters nobody can see |
| `tools/perf/without.mjs --names=REGEXP` | what some things cost, seen or not: the most a cut of them can win |
| `tools/perf/ab.mjs --set=field:0 [--was=URL] --warm=1500` | two settings, or two servers' code, in turns; without `--warm` the first second after a change of page spoils p99 |
| `tools/perf/{shade,passes,fields,cpuprof}.mjs` | where shading, passes, settings and the page's own work go |
| `tools/core/seen.mjs`, `tools/occlusion/people.mjs` | is anything left out that would have shown |
| `tools/core/same.mjs --was=URL` | the same places by two servers, pixel for pixel; hold the old code against itself the same way first |
| `tools/core/{planpage,shaders,knocked,copyspots}.mjs` | resting parts, programs that fail to build, things knocked down, where each copied thing stands |

Other sessions share this checkout, `dist/` and port 4173. Run the bench in your own folder and port:

```bash
OUT_DIR=dist-perf PREVIEW_PORT=4191 npm run bench -- <tag> --presets=high,low
```

(Not 4190: Node's `fetch`, which the bench uses to wait for its server, refuses that port as unsafe, so the bench
gives up after 20 seconds with the server up. The same holds for every port on the Fetch standard's bad-ports list.)

The profile tools need a dev server (`preview_start` with the session's entry in `.claude/launch.json`); pass its
address with `--url=` or `--base=`.

## What a feature costs: the protocol

1. **Make it switchable.** The `Quality` field does this. If the feature can only be switched by rebuilding, fix that
   first; it is part of the contract anyway.
2. **Choose the poses.** The three standard ones (`bench`, `street`, `air` in `tools/profile.mjs`), the pose where
   the feature fills the screen, the pose where it should cost nothing (prove that it does), and its worst case.
3. **Quiet the machine.** No other game tab drawing. Take a reference pose first and again at the end; if the two
   differ by more than 0.3 ms, the run is not usable.
4. **Run interleaved rounds**, 240 frames each after the page reports idle (`__accra.idle()`), at least three rounds.
5. **Record what moved besides time**: draw calls, triangles, `memory.byKind()`, heap, and for generators the worker
   time per job and bytes transferred.
6. **Check the picture** at the same poses, on and off, and on each preset.
7. **Run the bench and the gate** when the change is ready, for the presets it touches.

One page load per value is fine when a field cannot be changed live: run A, B, A and require the two A's to agree.

## Finding the bottleneck

Do not start fixing until one experiment has pointed at the cause. Each of these changes one thing:

| Experiment | How here | If the frame gets much shorter |
|---|---|---|
| Fewer pixels | a smaller window (`--size=` where the tool has it) or `--qset=pixelRatioCap:0.5` | pixel-bound: fragment shaders, overdraw, full-screen passes, texture sampling |
| No post chain | `&light=0` | the passes: shadows, AO, grade, AA |
| No sky, no water, no wear | `&sky=0`, `&qset=ocean:0`, `&wear=0` | that system |
| Procedural shells instead of M5 | `&m5=0` | building geometry or its shaders |
| Hide a layer | `tools/profile.mjs '{"off":{"layers":{"chunk_":false}}}'` (also `roads_`, `decals_`, `detail_`, `props`, `cables_`), `{"terrainVisible":false}` | that layer's draws and pixels |
| Fewer objects, same pixels | a smaller `maxLoadRadius`, `lod0Radius` | draw-call or vertex-bound, or main-thread submission |
| Stand still | the camera at rest after `idle()` | streaming, uploads, generation |

Then read `stats().cpuMs`: if `frame` is close to the whole interval, the main thread is the limit and no shader work
will help; if `render` is most of `frame`, it is three.js submitting draws (fewer objects, fewer materials); if both
are small and the interval is long, it is the GPU. For the main thread and the workers, record a Chrome DevTools
Performance profile: it shows which function, and garbage collections appear as their own blocks.

Classes, and where the fix usually is:

- **Pixels** (the usual one here): `perf-gpu`. Resolution of the effect, samples per pixel, overdraw, passes.
- **Draw calls and submission**: `perf-gpu` and `perf-world`. Instancing, merging per chunk, shared materials.
- **Vertices**: LOD, triangle count in shadow passes, fewer cascades drawing the same mesh.
- **Main-thread logic**: `perf-rust-wasm`. Move the loop to Rust, make it incremental, spread it over frames.
- **Worker time**: `perf-rust-wasm`. The kernel, the copies across the boundary, the job size.
- **Memory and bandwidth**: texture formats and sizes, render-target count and depth, duplicate geometry.
- **Loading and compile**: what is on the critical path to flyable; shaders compiled in flight.

## Stutter

A stutter is one long frame, and averages hide it. Read `longFrames` in the bench JSON: the ten longest, each with
its time, position and what was happening.

| In the long frame | Cause | Fix |
|---|---|---|
| `programs` went up | a shader compiled in flight | compile every material at load (`renderer.compileAsync`), no new variants later |
| `upMB` or `attached` is high | too much uploaded or attached in one frame | lower `uploadMB`, `maxNewMeshesPerFrame`; split the mesh |
| `streamPass` is true | the 4 Hz streaming pass is too heavy | make it incremental, or move the decision to Rust |
| `heapMB` drops just after | garbage collection | find the per-frame allocation (DevTools allocation timeline) |
| none of these, GPU side | a read-back, a render-target reallocation, a texture first used | no read-backs in the loop; allocate once; touch textures at load |
| a regular period (every 0.5 s, every N frames) | a timer or a staggered update that does too much at once | spread it: a slice each frame instead of all at once |

Then prove the fix on the flight: `framesOver33ms` at zero and the worst frame under the gate.

## Memory and loading

- GPU memory cannot be read in WebGL: it is the sum of what was registered with `memory.add` in
  `src/stream/memory.ts`. An allocation that does not register is invisible. Check `stats().memory` by kind before
  and after.
- For leaks, fly out and back to the same pose after `idle()`: GPU memory, heap and geometry counts
  (`renderer.info.memory`) should return to where they were.
- Time to flyable and bytes to flyable come from the bench (cold cache, throttled). A feature that is not needed to
  fly loads after `ready`, as the road textures, the night light and the ground textures do.

## Writing it down

- The report in the reply uses the template in `perf-gate`.
- Bench results stay in `docs/perf/` (the tool writes them). Name the run with a tag that says what it was.
- The session's worklog gets the numbers and how they were taken, so the next session can repeat them.
- State the machine, browser, viewport, preset and any `qset`. State what was not measured: other hardware, other
  browsers, the presets not run.
- Never write an estimate as a result, and never compare runs taken on different builds or at different loads without
  saying so.
