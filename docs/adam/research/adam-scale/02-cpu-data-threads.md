# Adam at scale, part 2: CPU work, data layout and threads

Research, 13 Dec 2026. The question: how do AAA engines get extreme CPU performance, and how does each technique map
to the web (Rust compiled to wasm, Web Workers, WebGL2 now, WebGPU next) on Kobina's Apple M3 Pro, so that Adam (Adam's character system) scales from 19 detailed people to 60+ near the camera and hundreds further out.

Today, per [the Clay inventory](../crowds/00-clay-inventory.md) (section 2 and "what a crowd must stop doing"):

- **Workers:** each person has its own body, wardrobe, hair and up to four cloth workers, about 5 a person and about 96
  for 19 people. Each worker has its own wasm instance and its own copy of the pack.
- **Messages:** they go per person per frame, and the body pose message re-sends the DNA JSON text every frame.
- **Work:** the body is skinned on the CPU twice a frame, the full rig pose takes 1.47 ms in the worker, and some loops
  are still in TypeScript.

Every claim has its link. **[unverified]** marks what rests on secondary sources or on my own inference. **[measured
here]** marks numbers I took on this machine on 13 Dec 2026 (section 1); the other numbers are the sources' own.

## 0. The short answer

1. **Fixed pools sized to the cores, never threads per entity.** Naughty Dog runs 6 worker threads locked to 6 cores,
   160 fibers and 800 to 1,000 jobs a frame. Unity runs as many workers as cores, with work stealing. Bungie made almost
   the whole engine a job graph. Here, 96 jobs of 50 µs each took 0.66–0.72 ms a frame on an 11-worker shared-memory
   pool, against 0.81–0.89 ms on 96 workers with one `postMessage` each (today's shape). Dispatch cost 0.010 ms against
   0.34–0.39 ms **[measured here]**.
2. **One wasm `Memory` shared by the pool, with the pack loaded once.** Compile once and post the `WebAssembly.Module`:
   instantiating it in a worker took 0.2–0.7 ms, against 3.5–14 ms for each worker to compile the bytes itself
   **[measured here]**. The price is cross-origin isolation (COOP/COEP), growth pitfalls, and Safari's history of
   out-of-memory errors with shared memory (3.4).
3. **Messages cost microseconds, copies cost milliseconds.** Measured round trips: 11–12 µs for a small `postMessage`,
   ~2 ms to clone 4 MiB, 0.01–0.02 ms to transfer it, 3.5–4.4 µs for `Atomics.wait`/`notify` between workers, and 0.1 µs
   spinning. The main thread may not `Atomics.wait`; `Atomics.waitAsync` has been Baseline since November 2025.
4. **Do not skin on the CPU.** Skinning 20,000 vertices (position and normal, 4 bones each) took 0.075 ms with explicit
   wasm SIMD, 0.26 ms in plain Rust and 0.38 ms in JavaScript **[measured here]**. The upload is the real cost: 60
   people × 640 KB = 38 MB a frame, 4.6 GB/s at 120 fps. Bone palettes are 4.6 KB a person, 276 KB a frame for 60.
   Skin on the GPU, as Unreal's skin cache and every crowd system do.
5. **SIMD gives 2–4× on 4-wide float maths, mostly when written by hand.** With `+simd128` the compiler vectorised the
   matrix chain (2.0×) but not the skinning gather (1.0×); hand-written `core::arch::wasm32` code gave 3.4× and 2.5×
   **[measured here]**. Relaxed SIMD is in Chrome 114+ and Firefox 145+, but in Safari only behind a flag, so build for
   plain `simd128`.
6. **Data-oriented layout is most of the win.** Structure of arrays, hot and cold data apart, indices, arenas, nothing
   allocated per frame. M3 Pro cache lines are **128 bytes**, so pad per-thread atomics to 128 B.
7. **Share, cache and budget.** Unreal evaluates a pose once per bucket and copies it to every member (Animation
   Sharing). It caps animation at 1.0 ms by default and drops far meshes to lower update rates (Budget Allocator). It
   skins once for all passes (skin cache).
8. **Quantise at boundaries.** Positions unorm16 in a box (0.03 mm in 2 m), normals octahedral, quaternions as
   "smallest three" (29–32 bits), weights unorm8, half floats for the GPU. The meshoptimizer codecs decode at 3–6 GB/s.
9. **Find neighbours with a uniform grid built by counting sort**: O(N) to build, O(1) per query. ORCA handles
   "thousands of agents in a few milliseconds".
10. **Pipeline the frame.** Naughty Dog went from 25 ms to 15.5 ms by running game logic for frame N+1 while rendering
    frame N. On the web, Adam's pool runs a frame ahead of the main thread's WebGL, joined by a triple buffer in shared
    memory.

## 1. What I measured on this machine

These numbers are not in any source. I took them so the advice has numbers for this exact machine.

- **Machine:** Apple M3 Pro, 5 performance + 6 efficiency cores, 18 GB.
- **Load:** shared with other sessions; the 1-minute load average was 5–39. The tables give min or median values.
  They are indicative, not gate numbers.
- **Software:** headless Chromium 159 (Playwright 1.65.2), served with COOP/COEP so the page was
  `crossOriginIsolated`; Node v26.5.0.
- **Code:** written in the session scratchpad, **not kept in the repo** (this task wrote one file only); the method
  below is enough to redo it.

**Cache and core facts** (`sysctl`):

| Fact | Value |
|---|---|
| Cache line | `hw.cachelinesize`: 128 |
| L1 data | 128 KB per P core, 64 KB per E core |
| L2 | 16 MB shared by the 5 P cores, 4 MB shared by the 6 E cores |
| Page | 16 KB |
| `navigator.hardwareConcurrency` in Chromium | 11 |

**Rust to wasm, one thread, Node 26** (opt-level 3, LTO, one codegen unit, panic=abort):

| Kernel | JavaScript | Plain Rust | Rust + `simd128` (autovectorised) | Explicit `simd128` |
|---|---|---|---|---|
| Linear blend skinning: 20k vertices, 4 influences, position + normal, 96 bones, f32 | 0.38–0.40 ms | 0.255–0.27 ms | 0.257–0.29 ms (no gain) | **0.075–0.080 ms** (3.4×) |
| Local-to-model chains: 60 skeletons × 96 bones (5,760 mat4 multiplies) | – | 0.055–0.062 ms | 0.028–0.030 ms (2.0×) | **0.022–0.023 ms** (2.5×) |

All outputs were checked equal. The SIMD skinning keeps the blended matrix as four `f32x4` columns. The gather of four
bone matrices defeats the autovectoriser; a fixed 4×4 multiply does not. That is about 3.8 ns a vertex for SIMD
skinning and about 4 ns a bone for the chain.

**Browser** (headless Chromium, isolated page):

| What | Result |
|---|---|
| `new Worker()` to its first message, one at a time | 2.6–2.9 ms median (min 1.7–2.2 ms) |
| 20 workers started at once, all ready | 15–21 ms |
| Idle worker with a tiny script, macOS RSS | ≈0.25–0.29 MB each (see Gaps) |
| `postMessage` round trip, small object, main thread to worker | 11–12 µs average |
| `MessagePort` round trip | 11 µs |
| 4 MiB `ArrayBuffer` round trip, transferred | 0.010–0.020 ms |
| 4 MiB `ArrayBuffer` round trip, structured clone | 1.93–1.99 ms (≈1 ms a copy, ≈4 GB/s) |
| `Atomics.wait`/`notify` ping-pong between two workers | 3.5–4.4 µs a round trip |
| Spin on `Atomics.load` between two workers | 0.095 µs a round trip |
| `WebAssembly.compile`, main thread, `accra_human_bg.wasm` (1.2–1.4 MB; being rebuilt between runs) | 1.3–1.8 ms |
| `WebAssembly.compile`, main thread, `accra_phys_bg.wasm` (2.4 MB) | 2.2–2.9 ms |
| Instantiate a posted `Module` in a worker, human / phys | 0.2–0.7 ms / 0.19–0.31 ms |
| 8 workers each compiling the human bytes, at once | 3.5–13.8 ms each, 6–16 ms wall |

These `compile()` times are too short to compile 1.2 MB of code up front. That suggests functions are compiled when
first called, which moves the cost into each worker's first frames **[unverified, inference]**.

**Pool shapes, same work.** 96 jobs of about 50 µs of float maths each, 4.6–5.0 ms if run serially. 300 frames per
row; median, with p90 in brackets:

| Shape | 96 jobs × 50 µs | Dispatch with empty jobs |
|---|---|---|
| 96 workers, one `postMessage` each (today's shape) | 0.81–0.89 ms (1.09–1.22) | 0.34–0.39 ms |
| 10 workers, `postMessage`, jobs split evenly up front | 0.90–0.93 ms (1.12–1.38) | 0.04 ms |
| 8 workers, split up front | 1.04–1.08 ms | 0.035 ms |
| 4 workers, split up front | 1.61–1.67 ms | 0.02 ms |
| **11 workers on one `SharedArrayBuffer`**: each takes its next job with `Atomics.add`; the main thread wakes them with `notify` and waits with `waitAsync` | **0.66–0.70 ms** (0.90–0.96) | **0.010 ms** |
| 10 workers, same shared pool | 0.715–0.725 ms | 0.010 ms |
| 4 workers, same shared pool | 1.31 ms | 0.010–0.015 ms |

**Reading the pool table.**

- **96 workers do not lose on wall time here.** The OS spreads them over 11 cores and the jobs are independent. They
  lose elsewhere: 0.35 ms of dispatch a frame on the main thread that also drives WebGL; 96 instances and 96 copies of
  the pack, nothing shared; about 300 workers at 60 people.
- **Taking jobs one at a time beats splitting them up front.** The P and E cores run at different speeds, so a fixed
  split waits for the slow ones. The shared pool with an atomic counter was best at every size.

## 2. Job systems and thread pools in AAA engines

### 2.1 Naughty Dog: fibers, counters, jobs everywhere

**What it is.** On PS4 (*The Last of Us Remastered*), every job ran inside a *fiber*: a user-mode stack with saved
registers. A job can wait mid-way (for its ray casts) without blocking its thread. The thread runs another fiber, and
the waiting job resumes later, perhaps on another core.

**Numbers**, from [Gyrling, GDC 2015, slides](http://www.swedishcoding.com/wp-content/uploads/2015/03/parallelizing_the_naughty_dog_engine_using_fibers.pdf)
pp. 7, 18, 44–64, 71, 77 and 84–88 (listed on [Naughty Dog's GDC 2015 page](https://www.naughtydog.com/blog/2015_naughty_dog_gdc_talks_and_art_bootcamp)):

| Topic | What the slides say |
|---|---|
| Threads | 6 workers, each locked to a core, to "avoid context switches and unwanted core switching" |
| Fibers and queues | 160 fibers (128 with a 64 KiB stack, 32 with 512 KiB); 3 priority queues; no job stealing |
| Waiting | atomic counters only; `WaitForCounter(counter, 0)` parks the fiber |
| Volume | ~800–1,000 jobs a frame: game objects, animation and joint blending, ray casts, command buffers. Everything except the I/O threads |
| Frame time | The first port took 132 ms. Jobified: 55 ms, then 25 ms, CPU-bound with "lots of idle time on CPU cores", and "~100 ms worth of work" against 16.66 ms × 6 cores. Running game N+1 alongside render N: **15.5 ms** |
| Frame data | A frame is "a piece of data", not a length of time. 16 `FrameParams` rotate, holding frame number, time step, skinning matrices and meshes |
| Memory | A "tagged heap" of 2 MiB blocks (one TLB entry on PS4), each owned by a 64-bit tag and freed by tag, with no `free(ptr)`. One block per worker per allocator: "no locks required for 99.9% of memory allocations" |

**For us.** Wasm has no fibers today. [Stack switching](https://github.com/WebAssembly/stack-switching) is at phase 3
and behind a flag in Chrome ([features.json](https://github.com/WebAssembly/website/blob/main/features.json)). JSPI only
suspends on JavaScript promises. So:

- **Jobs run to completion.** Split a job where Naughty Dog's would wait: the ray casts are one job, their consumer
  the next.
- **Keep the counters:** an `Int32` in shared memory per job group, counted down with `Atomics.sub`.
- **Keep the per-frame block:** camera, time step and palettes for frame N, together.
- **Keep the tag-freed arenas:** one bump arena per worker per frame tag, reset when that frame retires.

### 2.2 Bungie, Guerrilla, Frostbite, Intel: graphs of jobs

**Bungie, *Destiny*:** "turning almost every part of our engine into a job graph", with an "entirely job-based frame
structure", system-level pipelining and data parallelism.
- [Genova, GDC 2015 abstract](https://gdcvault.com/play/1022164/Multithreading); the renderer side is in
  [Tatarchuk, GDC 2015](https://advances.realtimerendering.com/destiny/gdc_2015/Tatarchuk_GDC_2015__Destiny_Renderer_web.pdf).
- The talk is members-only; I read the abstract **[unverified detail]**.

**Guerrilla, *Killzone Shadow Fall*:** entity updates threaded as jobs on PS4
([Rouwe](https://www.slideshare.net/jrouwe/killzone-shadow-fall-threading-the-entity-update-on-ps4)).

**Frostbite, FrameGraph:** a render-pass graph with setup, compile and execute phases. It culls unused passes, orders
async compute and aliases transient memory ([O'Donnell, GDC 2017](https://www.gdcvault.com/play/1024612);
[slides](https://www.slideshare.net/DICEStudio/framegraph-extensible-rendering-architecture-in-frostbite)).

**Intel, Games Task Scheduler:** the same model as a library
([Intel](https://www.intel.com/content/www/us/en/developer/articles/technical/games-task-scheduler.html)).

**For us.** Adam's frame becomes a small graph, each node a job over a batch of people: sample and blend animation →
local-to-model chains → secondary motion (cloth near, springs further) → pack palettes and instance records → hand off
to the GPU. The graph is fixed per quality preset, so building it costs nothing a frame.

### 2.3 Unity: job system, work stealing, Burst

**What it is.** Unity "ensures that there are only enough threads to match the capacity of the CPU cores". An idle
worker "looks at the other worker threads' queues and then processes tasks assigned to another worker thread". Burst is
"specifically designed to compile jobs"
([Unity manual](https://docs.unity.com/en-us/engine/current/manual/scripting/programming-distribute-work-threads/job-system/overview)).

**For us.** Rust with opt-level 3, LTO and `simd128` plays Burst's role, already set in `wasm/accra-gen`
([perf-rust-wasm](../../../../.claude/skills/perf-rust-wasm/SKILL.md)).

### 2.4 Work stealing, lock-free queues, pooled job records

**What it is.** Each worker owns a double-ended queue: it pushes and pops at one end, and idle workers steal from the
other. Job records come from a pre-allocated ring, so a new job allocates nothing.

**Numbers.** On a 4-core/8-thread i7-2600K, Reinalter's rewrite took single jobs from 18.5 to 9.9 ms (1.86×) and
`parallel_for` from 5.3 to 1.35 ms (3.92×). Per-thread job arrays removed the atomic from allocation
([Molecular Matters, part 2](https://blog.molecular-matters.com/2015/09/08/job-system-2-0-lock-free-work-stealing-part-2-a-specialized-allocator/);
parts [1](https://blog.molecular-matters.com/2015/08/24/job-system-2-0-lock-free-work-stealing-part-1-basics/),
[3](https://blog.molecular-matters.com/2015/09/25/job-system-2-0-lock-free-work-stealing-part-3-going-lock-free/),
[4](https://blog.molecular-matters.com/2015/11/09/job-system-2-0-lock-free-work-stealing-part-4-parallel_for/),
[5](https://blog.molecular-matters.com/2016/04/04/job-system-2-0-lock-free-work-stealing-part-5-dependencies/)).

**For us.** At tens of batched jobs a frame, one shared "next job" counter is enough, and it already balanced the P and
E cores in section 1. Per-worker queues and stealing pay off only when jobs spawn jobs. Rayon brings stealing
ready-made (3.2).

### 2.5 Frame pipelining: game and render overlap

**What it is.** Consecutive frames' stages run at the same time: game logic on frame N+1, render submission on N, the
GPU on N−1. Each stage owns its frame's data, so no locks. It buys throughput for up to a frame of latency (Naughty Dog:
25 to 15.5 ms).

**For us.** The browser already overlaps the main thread with the GPU process
([RenderingNG](https://developer.chrome.com/docs/chromium/renderingng-architecture)). We add Adam's pose stage, a frame
ahead in the pool: it writes frame N+1's palettes while the main thread uploads frame N's. A triple buffer (3.6) joins
them, so the main thread never waits.

## 3. On the web: threads, shared memory, messages

### 3.1 Wasm threads and cross-origin isolation

**What it is.** "WebAssembly threads is not a separate feature, but a combination of several components": Workers,
`SharedArrayBuffer` and atomics ([web.dev, Stepanyan](https://web.dev/articles/webassembly-threads)). Chrome 74,
Firefox 79 and Safari 14.1 support it ([features.json](https://github.com/WebAssembly/website/blob/main/features.json)).

**What it needs.**

- **Headers:** `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Every
  cross-origin resource then needs CORP or CORS ([web.dev](https://web.dev/articles/coop-coep)). `COEP:
  credentialless` relaxes that, in Chrome 96+ and Edge only according to web.dev.
- **Document-Isolation-Policy** isolates one document without COOP/COEP: Chrome 137 on desktop
  ([Chrome blog](https://developer.chrome.com/blog/document-isolation-policy)). Safari reportedly ignores it
  ([WebKit 325516](https://bugs.webkit.org/show_bug.cgi?id=325516)) **[unverified, secondary]**.
- **Timer:** isolation gives `performance.now()` a 5 µs resolution instead of 100 µs
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now)).

**For us.** The game already uses `SharedArrayBuffer` (game worker, minimap, audio bus), and Adam's sandbox
server is isolated ([inventory](../crowds/00-clay-inventory.md), section 2). Yet
[perf-rust-wasm](../../../../.claude/skills/perf-rust-wasm/SKILL.md) says "Workers do not share memory (hosting cannot
be assumed to send the headers)". That rule decides the architecture, so Kobina settles it: either the shipped host
sends COOP/COEP and Adam is built on one shared memory, or Adam keeps a fallback with the same job shape, passing
transferred buffers.

### 3.2 Rust: rayon in the browser, or a hand-rolled pool

**What it is.** `std::thread` does not work on `wasm32-unknown-unknown`.
[wasm-bindgen-rayon](https://github.com/RReverser/wasm-bindgen-rayon) gives rayon a pool of Web Workers sharing one
memory. Rust re-exports `init_thread_pool`; JavaScript calls `await initThreadPool(navigator.hardwareConcurrency)`.

**What it costs.** A nightly toolchain (tested `nightly-2025-11-15`); `-C target-feature=+atomics,+bulk-memory` and
`-Z build-std=panic_abort,std`; link args `--shared-memory --import-memory --max-memory=1073741824` plus the TLS
exports. The main thread cannot block ("such code will throw an error"), so rayon runs inside a worker
([web.dev](https://web.dev/articles/webassembly-threads)). The README's demo: Mandelbrot in 273 ms on one thread, 87 ms
on all.

**For us.** Choose per crate. **Rayon** gives ready-made work stealing, at the cost of nightly and a rebuilt `std`. **The
hand-rolled pool of section 1** is stable Rust: N workers instantiate one module over one shared `WebAssembly.Memory`,
with a job counter in that memory; smaller, and fully ours. Either way the main thread only signals "frame N is ready"
(an atomic store and `notify`) and reads the results.

### 3.3 Compile once, instantiate many

**What it is.** A `WebAssembly.Module` "can be efficiently shared with Workers, and instantiated multiple times"
([MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module)).

**V8's code cache** ([V8 blog](https://v8.dev/blog/wasm-code-caching)) holds the optimised code of modules of at least
**128 kB**, keyed by URL, and only for `compileStreaming`/`instantiateStreaming`. Compiled code is 5–7× the `.wasm`
size; a changed file or a V8 update (about every six weeks) clears it.

**Measured here:** 0.2–0.7 ms to instantiate a posted 1.2 MB module, against 3.5–14 ms to compile the bytes in each of
8 workers.

**For us.** One `compileStreaming` per crate, on the main thread or a loader worker, then the `Module` is posted to every
pool worker. No worker fetches or compiles bytes.

### 3.4 Shared memory pitfalls

**Growth breaks views.** Growing an ordinary memory detaches its old `ArrayBuffer`. A shared memory's old buffer does
not detach, but it "will not be updated" in length, so re-read `memory.buffer` and re-wrap views
([MDN `Memory.grow`](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow)).
Emscripten warns that threads plus growth "may run non-wasm code slowly"; a benchmark there found the growable path
2.9× slower in V8 even with no growth ([WebAssembly/design#1271](https://github.com/WebAssembly/design/issues/1271)).
Growable `SharedArrayBuffer` has been Baseline since July 2024
([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer/grow)).

**The maximum is reserved, and Safari is fragile.** Shared memories declare a maximum (wasm-bindgen-rayon sets 1 GiB).
Safari has repeated "Out of memory" reports with `shared: true`, including after reloads
([Emscripten #19374](https://github.com/emscripten-core/emscripten/issues/19374);
[WebKit 255103](https://bugs.webkit.org/show_bug.cgi?id=255103)), and iOS reliably gives wasm pages "only ~300 MB"
([WebKit 269777](https://bugs.webkit.org/show_bug.cgi?id=269777)).

**For us.** Size Adam's shared memory once from the preset's caps (people × levels × palette sizes), with a modest
maximum. Never grow it in play, re-wrap views only after a deliberate resize, and test Safari reloads on purpose.

### 3.5 Messages, copies, transfers and wake-ups

**What the sources say.** Structured-clone cost follows the object's JSON size: "everything up to 10KiB will not pose a
risk to your animation budget", and transferring an `ArrayBuffer` is "extremely fast and independent of the size"
([Surma](https://surma.dev/things/is-postmessage-slow/)). Mozilla measured ~40 ms to create a worker on a 2015 low-end
phone ([hacks](https://hacks.mozilla.org/2015/07/how-fast-are-web-workers/)); it is 2.6–2.9 ms here. `Atomics.wait`
"cannot be used in the main thread"
([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/wait));
`Atomics.waitAsync` has been Baseline since November 2025
([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/waitAsync)).

**For us.** At 11 µs a round trip, 96 posts a frame cost about 1 ms of latency and, measured, 0.35 ms of wall time,
mostly on the main thread. Re-sending the DNA text each frame ([inventory](../crowds/00-clay-inventory.md), "Body pose
message") clones a string per person per frame for something that changes only when the person is edited. Send the DNA
once, refer to it by a `u32` id, and make the per-frame signal one atomic store.

### 3.6 Lock-free ring buffers, double and triple buffering

**A single-producer, single-consumer ring.** [ringbuf.js](https://github.com/padenot/ringbuf.js) (Paul Adenot, Mozilla)
is a "wait-free thread-safe single-consumer single-producer ring buffer using SharedArrayBuffer", built for
AudioWorklet. Its read and write indices are two atomics beside the data.

**A triple buffer**, for state the reader needs only the newest of (palettes, instance records): three slots plus one
`Int32` holding the newest finished slot and a "fresh" bit. The writer fills its back slot and `Atomics.exchange`s it
in, getting its next slot back; the reader exchanges at the start of its frame. Neither side waits or allocates. With
two slots (double buffering), one side must wait.

**A seqlock**, for a small record read often (camera, time): the writer makes a counter odd, writes, then makes it even;
the reader retries if the counter was odd or changed meanwhile.

**For us.** In shared memory these are a few `u32`s, and the main thread uploads straight from the slot (3.8). Without
shared memory, the fallback is the two transferred `ArrayBuffer`s the sim worker already passes back and forth
([inventory](../crowds/00-clay-inventory.md), "Sim worker").

### 3.7 Worker count, cores and Apple Silicon

**Cores.** This machine has 5 P and 6 E cores; Chromium reports 11 **[measured here]**. Safari reportedly clamps
`hardwareConcurrency` to 8 ([caniuse](https://caniuse.com/hardwareconcurrency);
[Firefox bug](https://bugzilla.mozilla.org/show_bug.cgi?id=1728741)) **[unverified, secondary]**.

**Scheduling.** macOS places threads on P or E cores by QoS class
([Apple](https://developer.apple.com/documentation/apple-silicon/tuning-your-code-s-performance-for-apple-silicon);
[Eclectic Light](https://eclecticlight.co/2024/02/19/apple-silicon-1-cores-clusters-and-performance/)). A page cannot
set QoS, and I found no source on the QoS browsers give workers **[unverified]**. Apple's CPU Optimization Guide needs a
developer login ([Apple](https://developer.apple.com/documentation/apple-silicon/cpu-optimization-guide)).

**For us.** Pool size = `hardwareConcurrency − 1` (the main thread) − the game's resident workers, capped by preset,
never per person. Take work from the shared counter, not in fixed shares. Pad per-thread counters to 128 B.

### 3.8 Uploading straight from shared memory

**What the specs say.** WebGL2's IDL types `bufferSubData`'s data as `AllowSharedBufferSource`, and its texture uploads
take `[AllowShared]` views ([webgl2.idl](https://github.com/KhronosGroup/WebGL/blob/main/specs/latest/2.0/webgl2.idl)).
WebGPU's `writeBuffer` and `writeTexture` take `AllowSharedBufferSource`
([WebGPU §GPUQueue](https://www.w3.org/TR/webgpu/#gpuqueue)).

**What browsers do.** caniuse lists Chrome 60 and Firefox 79, and Safari as unsupported up to 27.3
([caniuse](https://caniuse.com/mdn-api_webgl2renderingcontext_buffersubdata_srcdata_param_accepts_sharedarraybuffer))
**[unverified: may be missing data]**.

**For us.** The main thread wraps the finished slot in a `Float32Array` and uploads it, with no copy in JavaScript.
Feature-test once at start-up; where it throws, copy into one reused staging buffer (276 KB for 60 palettes).

## 4. Data-oriented design

**What it is.** Lay data out for the loop that reads it ([Acton, CppCon 2014](https://www.youtube.com/watch?v=rX0ItVEVjHc);
[Fabian, *Data-Oriented Design*](https://www.dataorienteddesign.com/dodbook/)): structure of arrays (`x[]`, `y[]`,
`z[]`) for bulk work, hot fields apart from cold, indices not pointers, iteration in memory order.

**Entity component systems.**

- **Unity Entities** stores entities that share components (an "archetype") in **16 KiB chunks** of parallel arrays,
  at most 128 entities a chunk. 100,000 unique archetypes would waste over 1.5 GB of mostly empty chunks
  ([chunk allocations](https://docs.unity3d.com/Packages/com.unity.entities@1.4/manual/performance-chunk-allocations.html);
  [archetypes](https://docs.unity3d.com/Packages/com.unity.entities@1.3/manual/concepts-archetypes.html)).
- **Flecs** advertises "cache friendly archetype/SoA storage that can process millions of entities every frame"
  ([flecs](https://github.com/SanderMertens/flecs)).
- **Bevy** lets each component pick table storage (fast iteration) or sparse sets (fast add and remove)
  ([`StorageType`](https://docs.rs/bevy_ecs/latest/bevy_ecs/component/enum.StorageType.html)).

**What fits on the M3 Pro.**

- A 128 B line holds 32 `f32`s, two 4×4 matrices, or 2⅔ bone rows of 3×4.
- A P core's 128 KB L1 holds 2,730 such rows (28 people's 96-bone palettes), or one person's 20k positions at 6 B
  (120 KB).
- A crowd's palettes (60 × 96 × 48 B = 276 KB) sit in the 16 MB P-cluster L2.

**No pointer chasing.** Skeleton parents and garment-to-body bindings are flat index arrays, sorted parents first, so a
chain is one forward pass (the chain test in section 1). No `Vec` per person, no `Box<dyn>` per part.

**Arenas and pools.** Naughty Dog's tag-freed 2 MiB blocks (2.1); [bumpalo](https://docs.rs/bumpalo) in Rust (allocate
by moving a pointer, free everything with `reset()`); pools as dense `Vec`s with swap-remove and generation-checked
`u32` handles. The project already forbids allocating in hot paths
([perf-rust-wasm](../../../../.claude/skills/perf-rust-wasm/SKILL.md)).

**For us.** All people's per-frame state lives as a few SoA arrays in one shared memory: pose time, clip ids, blend
weights, LOD, visibility and dirty bits, palette slot. Cold DNA and outfit records share the index. A person is an
index, not an object with workers.

## 5. SIMD

**What it is.** One instruction on four floats (wasm `v128`).

**In Rust.**

- `core::arch::wasm32` has been stable since Rust 1.54 ([Rust blog](https://blog.rust-lang.org/2021/07/29/Rust-1.54.0/);
  [docs](https://doc.rust-lang.org/core/arch/wasm32/index.html)).
- `-C target-feature=+simd128` also turns on autovectorisation ([V8](https://v8.dev/features/simd)).
- "WebAssembly does not currently have dynamic detection at runtime". A SIMD build and a scalar build are separate
  modules, picked with [wasm-feature-detect](https://github.com/GoogleChromeLabs/wasm-feature-detect).

**Reported speed-ups:**

| Source | Speed-up |
|---|---|
| TensorFlow.js wasm | SIMD 1.7–4.5× over plain wasm, threads a further 1.8–2.9×, gains "independent of each other" ([TF blog](https://blog.tensorflow.org/2020/09/supercharging-tensorflowjs-webassembly.html)) |
| MediaPipe hand tracking | 14–15 fps to 38–40 fps with SIMD ([V8](https://v8.dev/features/simd)) |
| Squoosh | threads alone, "consistent 1.5x–3x" ([web.dev](https://web.dev/articles/webassembly-threads)) |
| Ours | skinning 3.4× explicit / 1.0× autovectorised; chains 2.5× / 2.0× **[measured here]** |

**Animation runtimes.**

- [ozz-animation](https://guillaumeblanc.github.io/ozz-animation/documentation/animation_runtime) stores joints SoA,
  four at a time (`SoaFloat3` = `xxxx yyyy zzzz`). It blends in local space and converts to model space in a separate
  job.
- [ACL](https://nfrechette.github.io/2018/09/08/acl_v1.1.0/), later Unreal's default codec, reports up to 4.8× faster
  decompression than UE4's. Its author notes decompression "often can be memory bound" **[self-reported]**.

**Relaxed SIMD and half floats.**

- Relaxed SIMD (fused multiply-add, faster min/max and swizzle) is standardised (phase 5). It is in Chrome 114 and
  Firefox 145 (caniuse says 146), and **in Safari only behind a JavaScriptCore flag**
  ([features.json](https://github.com/WebAssembly/website/blob/main/features.json);
  [caniuse](https://caniuse.com/wf-wasm-simd-relaxed)).
- Plain SIMD: Chrome 91, Firefox 89, Safari 16.4.
- The [half-precision proposal](https://github.com/WebAssembly/half-precision) is at phase 1, in no browser.

**For us.** Write the 4×4 and 3×4 kernels (chain, blend, palette pack) with intrinsics, each tested against a scalar
twin. Lay inputs out so a lane is a joint or a column, never a gathered vertex. Ship one `simd128` module (Safari has
had SIMD since 16.4). CPU maths stays `f32`; halves are for storage and the GPU.

## 6. Bit tricks, lookups and quantisation

**Bitsets.** Visibility, dirty and "needs upload" flags as one bit per person in `u64` words, walked with
`trailing_zeros`: 512 people fit in 64 bytes, scanned in 8 words
([bit-tricks reference](../../../../.claude/skills/perf-rust-wasm/references/bit-tricks.md)).

**Branchless selects.** Lemire measures more than 10 cycles lost per mispredicted branch, enough that they "can multiply
the running times". Writing a value every iteration instead of branching removes them
([Lemire](https://lemire.me/blog/2019/10/15/mispredicted-branches-can-multiply-your-running-times/)). Use them where the
condition is data-random, such as LOD picks over a shuffled crowd.

**Lookup tables or arithmetic.** A memory access costs "between 4 and 250 CPU cycles" depending on which cache holds it.
A table that wins a microbenchmark, where it stays hot, can lose in a real frame
([specbranch](https://specbranch.com/posts/lookup-tables/) **[blog]**). Rule: a table of a few cache lines in a tight
loop beats `sin`, `cos` or `exp` (library calls in wasm); a large table loses to a few multiplies.

**Packed integers and Morton codes.**

- Pack LOD (3 bits), clip id (10 bits) and flags into one `u32`.
- Morton codes interleave a cell's x and y bits, so cells near in space sit near in memory
  ([ryg](https://fgiesen.wordpress.com/2009/12/13/decoding-morton-codes/); [libmorton](https://github.com/Forceflow/libmorton)).
- Re-sort people by their cell's code only when the set changes.

**Quantisation, with the error of each format:**

| Data | Format | Step or error | Source |
|---|---|---|---|
| Position in a 2 m box | unorm16 per axis | 2/65,535 m = **0.031 mm** | [meshoptimizer](https://github.com/zeux/meshoptimizer), [KHR_mesh_quantization](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_mesh_quantization) |
| Normal or tangent | octahedral, two snorm components | best of the methods surveyed | [Cigolle et al., JCGT 2014](https://jcgt.org/published/0003/02/01/) **[unverified detail: page not read]** |
| Rotation | smallest three: 2-bit index + 3 × 9 bits = **29 bits** | ≈0.0028 a component (3 × 10 bits, 32 bits: ≈0.0014) | [Gaffer On Games](https://gafferongames.com/post/snapshot_compression/) |
| Skin weights | unorm8 × 4, re-normalised to sum to 255 | 1/255 = 0.39% | meshoptimizer README |
| GPU-only floats | half | ≈0.49 mm steps between 0.5 and 1 m (11-bit significand) | IEEE 754 binary16 |
| Bone palette row | 3×4 `f32` | 48 B a bone, 4.6 KB for 96 bones | – |

**For us.** Quantise in Adam's pack step where possible, otherwise at the boundary. Palettes go to the GPU as 3×4
floats; switch to halves or dual quaternions only if a measurement shows the upload is the cost.

## 7. Spatial structures for many agents

**Uniform grid or spatial hash.**

- **Teschner et al.** map an unbounded grid into a hash table with a cheap prime-multiply hash, and accept collisions
  ([VMV 2003](https://cgweb.informatik.uni-freiburg.de/publications/2003_VMV_collisionDetectionHashing.pdf)). The primes
  73856093, 19349663 and 83492791 are as widely reproduced **[unverified: host unreachable]**.
- **Müller** ("Finding overlaps among thousands of objects blazing fast") builds it from dense arrays with no lists:
  count per cell, prefix-sum into `cellStart`, scatter the ids. That is O(N)
  ([Ten Minute Physics 11](https://matthias-research.github.io/pages/tenMinutePhysics/index.html);
  [PDF](https://matthias-research.github.io/pages/tenMinutePhysics/11-hashing.pdf)).
- **NVIDIA**'s particle sample sorts by cell hash and finds each cell's start
  ([Green](https://developer.download.nvidia.com/assets/cuda/files/particles.pdf)).

With the cell as wide as the interaction radius, a query reads 9 cells (2D) or 27 (3D): O(1) per agent at bounded
density.

**Avoidance.** ORCA solves a small linear program per agent against its neighbours: "thousands of agents in only a few
milliseconds" ([ORCA](https://gamma.cs.unc.edu/ORCA/); [RVO2](https://gamma.cs.unc.edu/RVO2/)). RVO2's k-d tree holds
at most ten agents a leaf ([what's new](https://gamma.cs.unc.edu/RVO2/documentation/2.0/whatsnew.html)).

**Crowd tiers in shipped games.** *Hitman* and *Assassin's Creed Unity* cap each tier by count and distance; Hitman 2
has 25 people within 7 m, 75 within 15 m and 300 within 22 m. Sources:
[Hitman, GDC](https://gdcvault.com/play/1015315/Crowds-in-Hitman) and
[ACU, GDC](https://www.gdcvault.com/play/1022141/Massive-Crowd-on-Assassin-s), summarised in
[crowds/README](../crowds/README.md).

**For us.** Walkers belong to the street sim (`wasm/accra-sim`). Adam needs neighbours only for look-at, cloth contact
and near avoidance: one grid a frame in the pool, by counting sort over the small active set, never a tree rebuilt
every frame.

## 8. Caching and memoisation

**Skin once, use in every pass.** Unreal's skin cache "skins positions and normals / tangents using a Compute Shader,
and the results are cached in vertex buffers" for the later passes. A per-world memory budget applies; meshes that do
not fit fall back to vertex-shader skinning
([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/skeletal-mesh-rendering-paths-in-unreal-engine)).

**Share poses.** Animation Sharing evaluates animation once per state "bucket" and copies the pose to every member,
with blending and random start offsets for variety
([Epic](https://dev.epicgames.com/documentation/unreal-engine/animation-sharing-plugin-in-unreal-engine)). Epic's
Chinese page says going from 100 to 1,000 characters adds very little cost **[translation]**.

**Budget animation.** The Animation Budget Allocator
([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-budget-allocator-in-unreal-engine)):

- **Budget:** `a.Budget.BudgetMs` is 1.0 by default, or 1.0 / 1.5 / 2.0 / 2.5 ms by quality.
- **Over budget:** it ranks meshes by significance, lowers their update rate (`MaxTickRate` 10) and interpolates
  (`MaxInterpolatedComponents` 16).
- **Starting estimate:** 0.08 ms a mesh.

**Baked results.** Levels of detail come from the simplifier (section 9). Clips are baked per skeleton: Clay already
bakes Mixamo clips to half-float rows ([inventory](../crowds/00-clay-inventory.md), "Animation baking").

**Shader and pipeline caches.**
[KHR_parallel_shader_compile](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/) in WebGL,
[`createRenderPipelineAsync`](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/createRenderPipelineAsync) in
WebGPU, and the wasm code cache (3.3).

**Bounded caches.** The key is the id, the generator version and the quantised parameters, packed into an integer. It
indexes a direct-mapped table sized by the preset ([perf-rust-wasm](../../../../.claude/skills/perf-rust-wasm/SKILL.md),
"Memoise and cache").

**For us.** A pose cache keyed by (clip id, frame quantised to the clip's rate, LOD), so people on the same clip and
phase share a palette. The budget as a preset field: near people every frame, middle every 2–4 frames, far every 8 with
interpolation, under a fixed ms cap. DNA-derived meshes made once per (DNA hash, LOD) in a bounded cache.

## 9. Compression and streaming

**meshoptimizer** ([README](https://github.com/zeux/meshoptimizer)): vertex-cache optimisation reaches an average cache
miss ratio of 0.5–1.5 on real meshes (3 is the worst). The vertex codec decodes at "3-6 GB/s" and shrinks quantised data
a further 2–4×; the index codec gets to 1–1.2 bytes a triangle, about 6× smaller than 16-bit indices; filters decode at
5–10 GB/s. The simplifier works to an error relative to the mesh size (`1e-2` ≈ 1%), with attribute weights. glTF
carries it as EXT_meshopt_compression / KHR_meshopt_compression
([gltf-transform](https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression)).

**Draco** ([Google](https://google.github.io/draco/)) usually makes smaller files, but decodes slower with a larger
decoder. One test: 0.42 s for meshopt against 1.05 s for Draco on a laptop, with Draco's files 11% smaller
([elf3d](https://elf3d.pages.dev/blog/blog-25-008.html)) **[secondary]**.

**Textures: KTX2 and Basis** ([Basis](https://github.com/BinomialLLC/basis_universal); [KTX](https://www.khronos.org/ktx/)):

| Format | On disk | Transcodes to |
|---|---|---|
| ETC1S | about 0.3–3 bits a pixel | BC1–5, BC7, ETC and others |
| UASTC | 8 bits a pixel | BC7 or ASTC 4×4, fast |

In GPU memory RGBA8 is 32 bits a pixel, BC7 or ASTC 4×4 is 8, and BC1 is 4.

**For us.** Quantisation and meshopt encoding belong in Adam's pack ([Adam rule](../../../../CLAUDE.md));
the game decodes once a level, in the pool, into shared memory. The ~32 MB of identical skin and wrinkle textures made
per person ([inventory](../crowds/00-clay-inventory.md), problem 6) become one KTX2 set shared by everyone, about 4×
smaller in GPU memory as BC7 or ASTC. GPU memory budgets per preset:
[budgets.md](../../../../.claude/skills/perf-gate/references/budgets.md).

## 10. Finding the real bottleneck (brief)

**Naughty Dog's lesson (2.1).** "CPU bound … lots of idle time on CPU cores": a frame can be CPU-bound with most cores
idle, because of its critical path rather than its total work. Profile per thread and per stage.

**On the web.** Chrome's performance panel shows each worker's timeline, and the 5 µs isolated timer makes µs per job
measurable. GPU time needs `EXT_disjoint_timer_query_webgl2` or WebGPU's `timestamp-query`, neither guaranteed in Safari
**[unverified]**. If halving the render scale leaves the frame time unchanged, the CPU sets it; if emptying Adam's jobs
(or shrinking the pool to one worker) changes it, Adam is on the critical path. Method:
[perf-measure](../../../../.claude/skills/perf-measure/SKILL.md); the GPU side:
[perf-gpu](../../../../.claude/skills/perf-gpu/SKILL.md).

## 11. What this means for Adam

| Today ([inventory](../crowds/00-clay-inventory.md)) | Technique | Expected effect |
|---|---|---|
| About 5 workers a person, ~96 for 19 people | One pool of `hardwareConcurrency − 1 − resident` workers over one shared memory, jobs batched by stage | Dispatch 0.35 to 0.01 ms a frame, wall time −20% (§1); flat as people grow |
| Each worker loads the wasm and its own pack | Compile once, post the `Module`; pack decoded once into shared memory | 0.2–0.7 ms instantiate against 3.5–14 ms compile (§1); pack memory ÷ worker count |
| DNA JSON posted every frame | DNA sent once, referred to by id; per-frame signal an atomic store | No string clone per person per frame (§3.5) |
| Body skinned on the CPU twice a frame | Palettes only; GPU skinning (Clay has `skinGlsl`); skin once for all passes | Upload 38 MB to 0.28 MB a frame for 60 people (§0, §8) |
| Full rig pose 1.47 ms a person | SoA joints, SIMD chains, pose sharing and caching, update rate by distance under a ms cap | Chains 2.5× (§1); shared buckets (§8); far people every 4–8 frames |
| Loops in TypeScript | Rust kernels | Skinning: JS 0.38 ms, Rust 0.26 ms, SIMD 0.075 ms (§1) |
| Copies to every cloth worker | Cloth reads the body from shared memory; garment batches as jobs in the same pool | No copies; cloth scales by job, not by worker |

These are changes to people, so under the [Adam rule](../../../../CLAUDE.md) they are built in Adam
(`src/human`, `tools/human`). The game adds only its pool, its quality fields and its snapshot.

## Gaps

- **Safari was not measured.** Playwright here has only Chromium, and enabling Safari's remote automation is a settings
  change I did not make. Unmeasured on Safari: worker start-up, `Atomics` wake-up and `Module` posting; `bufferSubData`
  from a shared view (caniuse says no, perhaps missing data); shared-memory out-of-memory on reload; what
  `hardwareConcurrency` reports.
- **Load.** The load average was 5–39 during the runs. Microsecond latencies are the most inflated; the SIMD ratios and
  the pool comparison ran interleaved and hold better. None of these are gate numbers.
- **Per-worker memory.** The 0.25 MB is an idle worker with a tiny script. A worker holding Adam's instance and
  pack (the real cost) was not measured: `measureUserAgentSpecificMemory` was unavailable headless.
- **First-call compile.** Short `compile()` times suggest compilation on first call. That first-frame cost per worker
  was not measured.
- **Synthetic kernels.** Random weights and 96 bones, not Adam's meshes, skeleton or garment fitter. The 1.47 ms
  rig pose was not re-profiled.
- **Primary text not read** (figures from abstracts or secondary pages, marked where used): Bungie's job-graph talk,
  Cigolle 2014's numbers, Teschner's primes, the Hitman and ACU talks (via `../crowds/`), the Draco and meshopt timings.
- **Not covered.** Wasm `memory64` (Chrome 133, Firefox 134, Safari behind a flag) and multi-memory. Splitting Adam's
  shared memory by system. OffscreenCanvas rendering from a worker (a renderer decision). WebGPU compute skinning on
  Apple GPUs (for the GPU file). Browser worker QoS on Apple Silicon (no source found).
- **Hosting headers.** Whether the shipped host sends COOP/COEP is Kobina's call, and it decides between the
  shared-memory design and the transfer fallback (§3.1).
