# Budgets

Set on 11 Oct 2026 from Kobina's target: 120 fps on 120 Hz screens, 60 fps on 60 Hz screens, every preset. The gates
are in [../budgets.json](../budgets.json), which `scripts/gate.mjs` reads; change a number there, and in the table in
`SKILL.md` if it is a frame time. This file says where the numbers come from.

Contents: the frame, the gates on this machine, scene budgets, what one feature may take, what the frame is spent on
today, what cannot be measured here.

## The frame

| Rate | Interval | Budget to design to |
|---|---|---|
| 120 fps | 8.33 ms | 7.0 ms |
| 60 fps | 16.67 ms | 14.0 ms |

The interval is end to end: simulation, streaming decisions, culling, draw submission, every GPU pass, and the
browser's own compositing. CPU and GPU work overlap, so their costs do not simply add, but neither may exceed the
interval alone. Design to the budget column: the difference (about 15%) is for the compositor, a garbage collection,
and the run-to-run variation of the benchmark.

A frame that misses at 120 Hz is shown for two intervals (16.7 ms). One of those is not seen; a few a second read as
judder. That is why the gate is on p99 as well as the median, and why no frame may run over 16.7 ms once the flight
has settled.

## The gates on this machine

The development machine is an Apple M3 Pro (14-core GPU) with a 120 Hz screen. The benchmark runs Chromium uncapped,
so its frame interval is the cost of a frame, not the screen's rate.

| Preset | Bench viewport | p50 | p99 | Worst after 2 s | Stands for |
|---|---|---|---|---|---|
| Low | 412 x 915, pixel ratio capped at 1.5 | 3.0 | 5.0 | 16.7 | 60 fps on a mid-range phone |
| Medium | 1600 x 900 | 6.5 | 8.3 | 16.7 | 60 fps on an M1 or Iris Xe laptop; 120 here |
| High | 1920 x 1080 | 7.0 | 8.3 | 16.7 | 120 fps on an M-series Pro or Max or a mid-range discrete GPU |
| Ultra | 2560 x 1440 | 14.0 | 16.7 | 33.3 | 60 fps here; 120 on a discrete GPU |

How each was set:

- **High** is built for this class of machine, so its gate is the 120 fps budget itself.
- **Medium** is built for an M1 or Iris Xe, which `docs/ARCHITECTURE.md` §10 takes as 2.2 times slower than this
  machine: 6.5 ms here is about 14 ms there, the 60 fps budget. It also happens to be 120 fps here.
- **Low** is built for phones. A mid-range phone's GPU is taken as about five times slower than this one, so 3 ms
  here stands for 60 fps there. This factor is a guess: nobody has run the game on a phone yet.
- **Ultra** is built for discrete GPUs, which this machine is not. Here it must hold 60 fps; whether it reaches 120
  on a discrete card is unmeasured.

The brief's older targets (60 fps on Medium and High, 30 on Low) are replaced: nothing runs below 60.

## Scene budgets

From `docs/ARCHITECTURE.md` §10, which set them for High and Low. Medium and Ultra have none yet (the gate script
skips them); do not invent them, measure and propose.

| Budget | High | Low |
|---|---|---|
| Draw calls, all passes | 1,200 | 350 |
| Triangles, main pass | 4 M | 1 M |
| Triangles, shadow passes | 2 M | 0.3 M |
| GPU memory | 1.2 GB | 450 MB (iOS Safari closes tabs above about this) |
| JS heap | 500 MB | 250 MB |
| Worker job | 50 ms | 50 ms |
| Download to flyable | 10 MB | 6 MB |
| Time to flyable (25 Mbit/s, 40 ms round trip) | 10 s | 10 s |

The bench reports draw calls and triangles summed over every pass, shadows included, so the gate script checks the
triangle total against main plus shadow (6 M on High, 1.3 M on Low).

Two of the old budgets were written for 60 fps and halve at 120:

| Budget | High | Low |
|---|---|---|
| Main thread a frame, everything | 4 ms | 4 ms |
| of which three's render submission | 3 ms | 2 ms |
| Uploads and new meshes a frame | 1 ms | 1 ms |

`Quality.uploadMB` and `maxNewMeshesPerFrame` are caps per frame, and at 120 fps there are twice as many frames: the
same cap uploads twice as much a second. What matters is the time one frame spends on it. If streaming pushes p99
over the gate, lower the per-frame cap before anything else; the city arrives over more frames, not later.

The scene budgets are ceilings, not targets. The last bench with High's lighting on (8 Oct 2026) peaked at 493 draw
calls and 5.6 M triangles, inside both, and the frame was 10.9 ms: the cost here is mostly pixels (see below).

## What one feature may take

Where there is headroom, one feature does not get all of it. Defaults, at the bench viewports, measured at the pose
where the feature costs most:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| An always-on effect or layer | 0.1 ms | 0.25 ms | 0.5 ms | 1.0 ms |
| Main thread, a system, each frame | 0.1 ms | 0.15 ms | 0.2 ms | 0.3 ms |
| Draw calls or triangles at the densest point | +5% | +5% | +5% | +10% |
| GPU memory | 10 MB | 25 MB | 50 MB | 100 MB |

More than this needs Kobina's word, with the number in front of him, because it is taken from every later feature.
Where there is no headroom (the preset is already at its gate) the allowance is zero: the feature comes with a saving
at least as large.

## What the frame is spent on today

Measured by the sessions that built each part, on this machine at 1080p unless said. They go stale: check the date,
and the worklog named, before leaning on one.

| Part | Cost | Source |
|---|---|---|
| Whole frame, High as shipped then (lighting and M5 on) | p50 10.9 ms, p99 20.0, 3 frames over 33 ms, 493 draws, 5.6 M triangles | `docs/perf/2026-10-08-LIGHT2-high-light-1.json`, 8 Oct, **before** the sky, the water and road wear |
| The same build with lighting off | p50 6.0 ms, p99 12.6 | `docs/perf/2026-10-08-LIGHT-high.json` |
| Whole frame, Low | p50 2.2 ms, p99 3.2 | `docs/perf/2026-10-08-roads-low.json` |
| Whole frame, High, since | "9 to 11 ms, the city's draws" at the sky session's poses | `docs/worklog/sky-session.md`, 10 Oct; not a bench run |
| Terrain | 1 to 1.2 ms, all of it fragment work | `docs/worklog/main-session.md` |
| Volumetric sky | +1.0 ms looking down, +2.0 level, +2.7 at street level looking up (High); +1.4, +3.3, +2.7 (Ultra) | `docs/worklog/sky-session.md` |
| Water (gpuocean) | open sea +1.5 ms, on the beach +2.6, coast from the air +0.5, low over a lagoon +2.7 (High) to +3.9 (Ultra), nothing with no water in view | `docs/worklog/water-session.md` |
| Anti-aliasing in the post chain | FXAA 10.8 ms a frame, MSAA 16.1, SMAA 17.1 | `src/core/quality.ts`, the `aa` field |
| Anisotropic filtering 16x to 4x | 0.7 ms saved at street level, no visible difference | `docs/worklog/main-session.md` |
| Building generation | 2.4 µs a building (M0 shells) | `docs/perf/2026-10-08-roads-high.json` |

Read together: **High does not meet its gate.** With its lighting on it measured 10.9 ms on 8 Oct, against 7.0, and
the sky, gpuocean, road wear and M5 by default have come on since without a full bench. Low passes. Medium and Ultra
have never been benched. So on High the allowance for anything new is zero until a fresh bench says otherwise: a
feature arrives with a saving at least as large as its cost, and the first thing to run is the bench itself.

## What cannot be measured here

- **Other hardware.** The phone, the M1, the Iris Xe laptop, a discrete GPU. The factors above are estimates. A
  report says "passes the gate on the M3 Pro", never "runs at 60 fps on phones".
- **The water on the bench.** `tools/lib.mjs` starts Chromium without the WebGPU flags, so the bench draws the plain
  sea, and the flight faces inland anyway. Water cost comes from `tools/waterprof.mjs`.
- **GPU time by itself.** WebGL timer queries over-report on this Mac (6.7 ms with only the sky drawn). The uncapped
  frame interval is the number; see `perf-measure`.
