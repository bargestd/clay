# Adam's crowd: what each change did to the speed (13–14 Dec 2026)

Kobina: "Adam shoul 10x, 50x or even 100x". This table lists every change made to Adam's crowd for speed or memory
since the scaling work began on 13 Dec 2026, with the number measured before and after, the difference, the
percentage and how many times faster or smaller (×).

Every number is one that was measured. Where nothing was measured, the table says so. Sources:
`docs/worklog/adam-scale-session.md` and `docs/perf/2026-12-1[34]-street*.json`. The machine is Kobina's M3 Pro,
in headless Chromium, uncapped, at 1280 × 720 on High. Most runs were taken while other sessions were loading the
machine, so read a few percent either way as noise.

A frame has **16.7 ms** at 60 Hz and **8.3 ms** at 120 Hz.

The same tables as a page: https://claude.ai/artifact/X198qCRAStMRVQgWyfzvk6 (private to Kobina).

## The overall picture

### 60 people on High's ladder

The same scene, then and now. The "now" figures are two runs of today's code (14 Dec 00:25, `face-ab`). The
start figures are the first measurements at 60 people, from `probe.mjs` (13 Dec, pooled, before the live cloth
spares) and from `street_bench` (13 Dec 21:51, before near GPU skinning).

| Measure | Start | Now | Difference | % | × |
|---|---|---|---|---|---|
| Median frame (p50) | 19.2 ms (probe) / 18.12 ms (bench) | 12.39 to 12.73 ms | −5.4 to −6.8 ms | −30 to −35 % | 1.4 to 1.5× faster |
| 1 frame in 100 (p99) | 187 ms (probe) / 52.4 ms (bench) | 33.6 to 52.9 ms | −134 to −153 ms against the probe; −18.8 to +0.5 ms against the bench | −72 to −82 % (probe); −36 to +1 % (bench) | 3.5 to 5.6× against the probe |
| Worst frame | 205 ms (probe) / 148 ms (bench) | 47.7 and 305.6 ms | mixed | mixed | the long frames are not fixed yet |
| Page's main thread a frame | 14.03 ms | 11.23 to 11.62 ms | −2.4 to −2.8 ms | −17 to −20 % | 1.2× |
| Drawing (render) a frame | 12.16 ms | 9.25 to 9.69 ms | −2.5 to −2.9 ms | −20 to −24 % | 1.3× |
| Draw calls a frame | 1,057 (probe) / 981 (bench) | 625 to 641 | −340 to −432 | −35 to −41 % | 1.5 to 1.7× fewer |
| Triangles a frame | 9.05 M (probe) | 3.04 to 3.15 M | about −6 M | −65 to −66 % | 2.9 to 3.0× fewer |
| Workers made | 149 | 18 to 21 | −128 to −131 | −86 to −88 % | 7.1 to 8.3× fewer |
| Body worker, a pose | 6.62 ms | 1.10 to 1.24 ms | −5.4 to −5.5 ms | −81 to −83 % | 5.3 to 6.0× |
| Clothes worker, a pose | 4.75 ms | 1.46 to 1.93 ms | −2.8 to −3.3 ms | −59 to −69 % | 2.5 to 3.3× |
| Page heap | 1,272 MB | 1,346 to 1,510 MB | +74 to +238 MB | +6 to +19 % | **worse**; the cause is not pinned (the level mix differs, the ports' wasm now on the page, or load) |
| Body workers' memory (wasm) | 1,278 MB | 531 MB | −747 MB | −58 % | 2.4× smaller |
| Clothes workers' memory (wasm) | 1,453 MB | 1,073 MB | −380 MB | −26 % | 1.35× smaller |

**In plain words:** 60 people now hold 60 fps on the median frame (12.4 to 12.7 ms against 16.7). They do not hold
120 fps (8.3 ms). The slowest 1 frame in 100 still takes two to three frames' time (34 to 53 ms), so the crowd still
stutters. That is the long-frames work, which is not done yet.

### 19 people on High's ladder

Same tool (`street_bench`). Start: 13 Dec 01:18, `adam-before`. Now: two runs of today's code, 14 Dec 00:14. The
crowd stood differently in the two runs: then L0 2, L1 4, L2 10, L3 3; now L0 1, L1 4 to 6, L2 11 to 13, L3 1.

| Measure | Start | Now | Difference | % | × |
|---|---|---|---|---|---|
| Median frame (p50) | 15.88 ms | 9.79 to 10.49 ms | −5.4 to −6.1 ms | −34 to −38 % | 1.5 to 1.6× faster |
| 1 frame in 100 (p99) | 58.9 ms | 38.3 to 63.0 ms | −20.6 to +4.1 ms | −35 to +7 % | mixed |
| Worst frame | 162 ms | 154 to 256 ms | mixed | mixed | not fixed yet |
| Page's main thread a frame | 12.23 ms | 8.49 to 9.55 ms | −2.7 to −3.7 ms | −22 to −31 % | 1.3 to 1.4× |
| The people's update on the page | 3.02 ms | 0.52 to 0.62 ms | −2.4 to −2.5 ms | −79 to −83 % | 4.9 to 5.8× |
| Draw calls | 393 | 270 to 278 | −115 to −123 | −29 to −31 % | 1.4× fewer |
| Page heap | 673 MB | 506 to 540 MB | −133 to −167 MB | −20 to −25 % | 1.25 to 1.33× smaller |
| Body worker, a pose | 23.84 ms | 1.35 ms (13.85 ms in the second run, while a person was being made) | −22.5 ms | −94 % | 17.7× |
| Clothes worker, a pose | 6.10 ms | 1.15 to 1.58 ms | −4.5 to −5.0 ms | −74 to −81 % | 3.9 to 5.3× |
| The rigs a frame | 2.01 ms | 0.18 to 0.62 ms | −1.4 to −1.8 ms | −69 to −91 % | 3.2 to 11× |

### How many

| | Count |
|---|---|
| Changes made | 38 |
| Helped | 31 |
| Tied (inside the noise, or no speed aim) | 3 (the face in Rust on the page, six levels, faces ticked by their height on the screen) |
| Helped, with a cost elsewhere that was kept for what it buys | 3 (clothes fitted only either side: −26 % memory, +42 % worker time; hair keeping its grows: −30 % grows, +208 to 245 MB; maps by level: −97 % memory, p99 +27 %) |
| Measured worse at first, then fixed | 1 (the shared far body's first switch, fixed by programs made ahead; it is counted under "helped") |
| Not timed | 1 (the rig's street step: the same answers, its saving never timed) |
| Rust ports measured slower and given back to TypeScript | 18 functions (listed at the end) |
| Built, measured and not landed | 2 (the WebGPU correctives kernel: its job 6× faster but the frame's slow frames worse beside 60 people; the quantised pose upload: four forms within 0.1 ms) |
| Built but not measured yet (off by default) | 2 (far-crowd batch, pictures decoded off the page) |

## Change by change

Each group is ordered by its biggest gain first. "People" is how many were on the street in that measurement.

### The frame: the page's main thread and the GPU

| Change | Measure | People | Before | After | Difference | % | × | Verdict |
|---|---|---|---|---|---|---|---|---|
| Programs made before a first switch | worst frame of the first switch, 60 Hz | 19 | 66.7 to 83.3 ms | 16.7 ms | −50 to −67 ms | −75 to −80 % | 4 to 5× | helped |
| | same, uncapped | 19 | 74 to 148 ms | 23 to 37 ms | −51 to −111 ms | −69 to −75 % | 3.2 to 4× | helped |
| Live cloth spares | p99 | 60 | 187 ms | 48 ms | −139 ms | −74 % | 3.9× | helped |
| | worst | 60 | 205 ms | 70 ms | −135 ms | −66 % | 2.9× | helped |
| | p50 | 60 | 19.2 ms | 21.3 ms | +2.1 ms | +11 % | | tie: other levels in view |
| Worker pools | p99 | 19 | 66.5 ms | 30.0 ms | −36.5 ms | −55 % | 2.2× | helped |
| | worst | 19 | 95.9 ms | 33.1 ms | −62.8 ms | −65 % | 2.9× | helped |
| | p50 | 19 | 10.57 ms | 9.08 ms | −1.49 ms | −14 % | 1.16× | helped |
| GPU skinning at the near levels (L2, L3 upper) | p50 | 60 | 18.12 ms | 15.12 ms | −3.0 ms | −17 % | 1.2× | helped |
| | p99 | 60 | 52.4 ms | 34.8 ms | −17.6 ms | −34 % | 1.5× | helped |
| | main thread | 60 | 14.03 ms | 12.83 ms | −1.2 ms | −9 % | 1.1× | helped |
| | p99, all at the near level | 19 | 8.48 ms | 4.54 ms | −3.9 ms | −46 % | 1.9× | helped |
| | p50, all at the middle level | 19 | 3.59 ms | 2.96 ms | −0.63 ms | −18 % | 1.2× | helped |
| Each rig stepped in Rust | the people's update on the page | 60 | 2.94 ms | 1.05 ms | −1.89 ms | −64 % | 2.8× | helped |
| | the rigs a frame | 60 | 1.46 ms | 0.28 ms | −1.18 ms | −81 % | 5.2× | helped |
| | a person's step (Node) | 60 | 192.6 µs | 13.7 µs | −178.9 µs | −93 % | 14× | helped |
| The rigs stepped in one worker (`Quality.humanRigPool`, on at every preset) | the people's update on the page | 60 | 1.38 ms | 0.91 ms | −0.47 ms | −34 % | 1.5× | helped |
| | the people's update on the page | 19 | 0.57 ms | 0.32 ms | −0.25 ms | −44 % | 1.8× | helped |
| | p50 | 60 | 10.43 ms | 10.91 ms | +0.48 ms | +5 % | | tie: the page's render rose 0.35 ms; inside the noise |
| | p99 | 60 | 27.53 ms | 24.39 ms | −3.14 ms | −11 % | 1.13× | helped |
| | walkers' jumps from the pose a frame late (60 people, 32 to 34 thousand walker frames) | 60 | 0 | 0 | none | | | helped: no jumps, nobody drawn before a pose |
| Small parts cast no shadow (base layer, jewellery) | the page's render a frame | 60 | | | −0.79 ms | | | helped (a bangle's shadow on the wrist is gone; under a pixel at the near level) |
| Shadow twins (a mesh's shadow in one draw) | the page's render a frame (queue, load 8 to 14, 20 block pairs) | 60 | 9.180 ms | 8.635 ms | −0.545 ms (−0.485 by the block pairs' median) | −6 % | 1.06× | helped; 107 fewer draws |
| Faces ticked by their height on the screen (half a pixel; 0ab609f) | the page's render a frame | 60 | 11.050 ms | 10.895 ms | −0.155 ms (+0.055 by the block pairs' median) | | | tie: 18.1 faces ticked a frame against 12.3, the frame unchanged; a look change (blinks and mouths no longer missed in the middle level) |
| GPU skinning at the street's levels | p50, all at L4 | 19 | 1.93 ms | 1.41 ms | −0.52 ms | −27 % | 1.37× | helped |
| | p99, all at L4 | 19 | 3.58 ms | 2.08 ms | −1.50 ms | −42 % | 1.7× | helped |
| | GPU time, all at L4 | 19 | 0.58 ms | 0.38 ms | −0.20 ms | −34 % | 1.5× | helped |
| | p99, at L3's lower part | 19 | 4.13 to 4.86 ms | 3.45 to 3.48 ms | −0.7 to −1.4 ms | −16 to −29 % | 1.2 to 1.4× | helped |
| Shared far body | p50, all at L4 | 19 | 2.0 to 2.1 ms | 1.5 to 1.8 ms | −0.2 to −0.6 ms | −10 to −29 % | 1.1 to 1.4× | helped |
| | p99, all at L4 | 19 | 3.2 to 3.3 ms | 3.1 to 3.3 ms | 0 | 0 % | | tie |
| | worst, the first switch to L3 | 19 | 74 to 109 ms | 107 to 148 ms | +33 to +39 ms | +36 to +45 % | | hurt, then fixed by programs made ahead |
| The shoes' skeleton written once a pose, not by three every frame | the page's render a frame | 60 | | | −0.27 ms | | | helped (load 45 to 64; 46 of 56 held shots apart by 1 to 13 edge pixels of 576,000) |
| A pair of shoes in one draw | the page's render for the shoes | 60 | 1.68 ms | 1.43 ms | −0.25 ms | −15 % | 1.17× | helped |
| Clothes' look in Rust | the garment view on the page | 8 close | 0.30 ms a frame | 0.11 ms a frame | −0.19 ms | −63 % | 2.7× | helped |
| | show | 8 close | 4.4 ms | 1.9 ms | −2.5 ms | −57 % | 2.3× | helped |
| | placeLive, a call | 8 close | 97.9 µs | 36.6 µs | −61.3 µs | −63 % | 2.7× | helped |
| Figure in Rust: the layer's shape | on the page, a pose | street | 1.81 ms | 0.90 ms | −0.91 ms | −50 % | 2.0× | helped |
| | far normals, a pose | street | 0.175 ms | 0.005 ms | −0.17 ms | −97 % | 35× | helped |
| Jewellery in Rust | a worn place's frame on the page | 19 | 285 µs | 46 µs | −239 µs | −84 % | 6.2× | helped |
| | the body in base order | 19 | 863 µs | 58 µs | −805 µs | −93 % | 14.9× | helped |
| Shoes in Rust | placing a pose by the full rig (Node, load 30 to 40) | | 2.48 µs | 0.28 µs | −2.20 µs | −89 % | 8.9× | helped (0 of 60.6 million values differ; 56 of 56 shots identical) |
| | standing a fit (Node) | | 1.036 ms | 0.119 ms | −0.917 ms | −89 % | 8.7× | helped |
| | placing a pose by the street (Node) | | 2.68 µs | 0.51 µs | −2.17 µs | −81 % | 5.3× | helped |
| | measuring the body (Node) | | 0.752 ms | 0.226 ms | −0.526 ms | −70 % | 3.3× | helped |
| | a page press, 21,049 vertices (Node) | | 0.73 ms | 0.46 ms | −0.27 ms | −37 % | 1.6× | helped |
| | a pair's geometry (Node) | | 0.358 ms | 0.244 ms | −0.114 ms | −32 % | 1.5× | helped |
| | mirroring a shoe's sides (Node) | | 0.131 ms | 0.102 ms | −0.029 ms | −22 % | 1.3× | helped |
| Face, head and palettes in Rust | faceTick, a tick (Node) | | 6.4 to 7.3 µs | 0.93 to 1.04 µs | about −5.9 µs | −85 % | 7× | helped |
| | the people's update on the page | 19 | 0.62 ms | 0.52 ms | −0.10 ms | −16 % | | tie (inside the run-to-run drift) |
| | same | 60 | 1.53 ms | 1.57 ms | +0.04 ms | +3 % | | tie (worked out: about 0.05 ms a frame, too small to see) |
| Fabric maps shared by everyone wearing them | the page's fabric sends over a crowd's spawn | 19 | 68.7 ms | 63.7 ms | −5.0 ms | −7 % | 1.08× | helped (at spawn only) |
| Six levels instead of eight | the frame | 60 | 15.45 ms | 16.92 ms | | | | tie: the same work every frame (240,000 person-frames checked identical); the runs caught the crowd in different places |
| Maps by level (small copies far away) | p50, uncapped | 19 | 3.0 ms | 3.0 ms | 0 | 0 % | | tie |
| | p99, uncapped, later rounds | 19 | 5.9 to 7.6 ms | 7.5 to 9.7 ms | +1.6 to +2.1 ms | +27 % | | **hurt** (the small copies sent as people come near); at 60 Hz no frame went over 16.7 ms either way. Kept for the 97 % memory saving |
| The rig's street step: what the street does not read, not made | | 60 | | | | | | not measured (the answers are the same to the bit; it was not timed on a quiet machine) |
| A switch keeps the person moving, programs warmed fast (5406700, bea96f8) | a switch, ready to shown, p50 | 40 | 1,128 to 1,172 ms | 58 to 62 ms | about −1.1 s | −95 % | 19× | helped |
| | time standing still while carried, a page of 40 s × 2 | 40 | 518 to 535 s | 20 to 22 s | about −500 s | −96 % | 25× | helped (a person no longer stops through a switch) |
| | frame p50 / p99 (capped at 60 Hz) | 40 | 16.7 / 83.3 ms | 16.7 / 83.3 to 100 ms | 0 | | | tie |
| The ladder's pick in Rust (accra-ladder, 26c8ef2) | a pick (Node, replayed) | 60 | 5.09 µs | 1.75 µs | −3.3 µs | −66 % | 2.9× | helped |
| | the same | 20 | 1.47 µs | 0.58 µs | −0.9 µs | −61 % | 2.5× | helped |
| The ladder: L0 held unless a challenger is twice as tall for 4 s (26c8ef2) | level changes a minute, 20 m | 60 | 77.9 | 62.0 | −15.9 | −20 % | 1.26× | helped |
| High's caps 1/8/20 (from 1/6/16; 26c8ef2) | p50 / p99, 20 m | 60 | 7.72 / 10.82 ms | 7.81 / 11.18 ms | +0.09 / +0.36 ms | +1 % | | tie (the caps do not bind at 20 m) |
| Ultra's lines ×1.5 (`Quality.humanLineScale`, 26c8ef2) | p50 / p99, 20 m | 60 | 7.50 / 10.20 ms | 10.09 / 15.64 ms | +2.59 / +5.44 ms | +35 % | | **cost**, paid for the finer levels further out Kobina asked for; inside Ultra's 14 / 16.7 |
| Street levels remade by Kobina's remesher (97104cf) | p50, all at the middle level | 40 | 7.48 ms | 6.57 ms | −0.91 ms | −12 % | 1.14× | helped (repeated in three runs: −0.87, −0.91, −1.26) |
| | p99, the same | 40 | 16.82 ms | 13.64 ms | −3.18 ms | −19 % | 1.23× | helped |
| | p50, near / far | 40 | 11.99 / 6.18 ms | 12.18 / 6.05 ms | +0.19 / −0.13 ms | | | tie (inside the pages' drift) |
| The chain's drape on the GPU (e57e56b) | the page's frame | 60 | | | +0.10 ms | | | tie (inside the noise; +0.03 at 19) |
| Hair turned with the shoulders, close level only (e57e56b) | GPU a frame | 7 close | | | +0.3 ms (0.04 a person) | | | **cost**, for hair that no longer goes through the shoulders; about 0 / 0.1 / 0.3 / 0.4 ms on Low / Medium / High / Ultra |
| The ring's hole grown round the finger (62bcd08) | GPU a frame | 60 (13 rings) | 18.11 ms | 18.07 ms | −0.04 ms | | | tie: no cost |
| The skirts' and dresses' folds untangled after their skinning, L0/L1 (989c03f, `?untangle=0`) | p50 / p99, all at close | 40 | 27.23 / 67.85 ms | 27.11 / 65.41 ms | −0.12 / −2.44 ms | | | tie (its pages drifted 1.3 to 1.5 ms; the work is in the clothes worker) |
| A skirt's inner face carried by its outer face, L0/L1 (637d7e2, `?shell=0`) | p50, all at close | 40 | 28.89 ms | 29.98 ms | +1.09 ms | | | not read: its pages drifted 0.7 to 1.4 ms and the machine's load went to 41 (another session); the work is in the clothes worker |

### The workers (off the page)

| Change | Measure | People | Before | After | Difference | % | × | Verdict |
|---|---|---|---|---|---|---|---|---|
| GPU skinning at the near levels | body worker, a pose a person, near | 19 | 3.59 ms | 0.02 ms | −3.57 ms | −99 % | 180× | helped |
| | clothes worker, a pose, near | 19 | 2.29 ms | 0 | −2.29 ms | −100 % | gone | helped |
| | body worker, a pose | 60 | 5.69 ms | 1.18 ms | −4.51 ms | −79 % | 4.8× | helped |
| | clothes worker, a pose | 60 | 3.91 ms | 0.94 ms | −2.97 ms | −76 % | 4.2× | helped |
| GPU skinning at the street's levels (L3 lower, L4) | body worker, a pose a person | 19 | 3.4 ms | 0 | −3.4 ms | −100 % | gone | helped |
| | clothes worker, a pose a person | 19 | 1.9 ms | 0 | −1.9 ms | −100 % | gone | helped |
| Jewellery in Rust | the rest worker, a chain's rest | 19 | 3,634 ms | 285 ms | −3,349 ms | −92 % | 12.8× | helped |
| Worker pools | body worker, a pose | 19 | 28.2 ms | 6.5 ms | −21.7 ms | −77 % | 4.3× | helped |
| | clothes worker, a pose | 19 | 9.6 ms | 3.6 ms | −6.0 ms | −63 % | 2.7× | helped |
| | everyone made | 19 | 84.9 s | 37.9 s | −47 s | −55 % | 2.2× | helped |
| | workers made | 19 | 73 | 30 | −43 | −59 % | 2.4× | helped |
| Live cloth spares | workers made | 60 | 149 | 19 | −130 | −87 % | 7.8× | helped |
| | everyone made | 60 | 215 s | 226 s | +11 s | +5 % | | tie |
| Clothes fitting in Rust | a garment level made (Node, load 40) | | 268.7 ms | 70.1 ms | −198.6 ms | −74 % | 3.8× | helped |
| | a person's fit (Node) | | 353 ms | 167 ms | −186 ms | −53 % | 2.1× | helped |
| | the clothes threads' busy time per unit of work (Chrome) | 60 | 20.2 to 25.7 | 14.9 to 16.2 | | −20 to −42 % | 1.2 to 1.7× | helped |
| Figure in Rust | the figure's code in the body workers, 20 s | 60 | 734 to 961 ms | 255 to 379 ms | −479 to −582 ms | −61 to −65 % | 2.5 to 2.9× | helped |
| | a level switch's form, later switches | | 3.00 ms | 1.94 ms | −1.06 ms | −35 % | 1.5× | helped |
| | the same, a body's first switch | | 4.62 ms | 3.24 ms | −1.38 ms | −30 % | 1.4× | helped |
| | the teeth's list at a spawn | | 2.65 ms | 0.22 ms | −2.43 ms | −92 % | 12× | helped |
| | ridgeLayout at a spawn | | 8.40 ms | 4.43 ms | −3.97 ms | −47 % | 1.9× | helped |
| Body worker's finish in Rust | the finish, p50 | 19 | 2.21 to 2.23 ms | 1.15 to 1.17 ms | −1.06 ms | −48 % | 1.9× | helped |
| | a whole pose, p50 | 19 | 3.89 to 4.08 ms | 2.79 to 2.94 ms | −1.1 ms | −28 % | 1.4× | helped |
| Hair placing in Rust | a whole placing, over 629 (Node) | | 6,847 ms | 3,792 ms | −3,055 ms | −45 % | 1.8× | helped |
| | hair workers busy, 20 s (Chrome) | 60 | 62.1 s | 45.9 s | −16.2 s | −26 % | 1.35× | helped |
| Live cloth in Rust | a cloth's setup (Node) | | 468 to 1,102 ms | 119 to 210 ms | −349 to −892 ms | −75 to −81 % | 3.9 to 5.2× | helped |
| | live cloth workers busy, 20 s (Chrome, one run each) | 19 | 18.3 s | 11.9 s | −6.4 s | −35 % | 1.5× | helped |
| | a step (Node) | | 4.1 to 9.6 ms | 3.7 to 8.0 ms | −0.4 to −1.6 ms | −10 to −17 % | 1.1 to 1.2× | helped |
| Hair binding in Rust | restOf (Node) | | 201 ms | 33 ms | −168 ms | −84 % | 6.1× | helped |
| | a head's bind (Node) | | 376 ms | 83 ms | −293 ms | −78 % | 4.5× | helped |
| | hair workers busy, 20 s (Chrome, one run each) | 19 | 22.4 s | 15.4 s | −7.0 s | −31 % | 1.45× | helped |
| Clothes worker's loops in Rust | a person's pose | | 1.999 ms | 1.772 ms | −0.227 ms | −11 % | 1.13× | helped |
| | a garment's wrinkles | | 0.060 ms | 0.044 ms | −0.016 ms | −27 % | 1.36× | helped |
| Hair workers keep their grows (64 MB a worker) | grows asked that were answered from the keep | 60 | 0 % | 30 % | 0.24 s of hair worker saved a second; hair shown about 600 ms sooner on those switches | | | helped, for memory (below) |
| Shared far body | the page's part of a wake | 19 | 22 to 39 ms (first build) | about 0 | −22 to −39 ms | −100 % | gone | helped |
| Clothes fitted only for the levels either side | the workers' time over the whole recording | 60 | 19.6 s | 27.9 s | +8.3 s | +42 % | | **hurt**: every switch now asks for one more warm, mostly answered from the cache. Kept for the −380 MB |
| The hottest loops in wasm SIMD (28ef742, f98c120; `?simd=0` for the A/B; the same bits) | a pose in the body worker (Node, shipping build, 8,866 recorded poses) | | 1.512 ms | 1.253 ms | −0.259 ms | −17 % | 1.21× | helped (0 of 1.14 billion numbers differ) |
| | a person's preparation (Node, 20 recorded) | | 19.94 ms | 16.97 ms | −2.97 ms | −15 % | 1.17× | helped |
| | clothes posing a job (Chrome, 12 block pairs, one page) | 60 | 3.504 ms | 2.957 ms | −0.547 ms | −16 % | 1.18× | helped (lower in all 12 pairs) |
| | the body's street rest a job (Chrome) | 60 | 30.43 ms | 26.72 ms | −3.71 ms | −12 % | 1.14× | helped |
| | live cloth a frame's job (Chrome) | 60 | 11.35 ms | 9.99 ms | −1.36 ms | −12 % | 1.14× | helped |
| | the page's median frame (Chrome) | 60 | 12.43 ms | 12.38 ms | −0.05 ms | 0 % | | tie: the frame is the page's and the GPU's |
| The body's correctives made only when a near pose first needs them (7272933, `?lazykeys=0` for the A/B; the same bits on 194,298 replies) | the body's street rest a call (jobprof, A B B A) | 60 | 27.97 ms | 4.27 ms | −23.70 ms | −85 % | 6.6× | helped |
| | the body workers' cores in all | 60 | 1.135 | 1.09 | −0.045 | −4 % | | tie: poses take the same time either way (3.36/3.05 ms eager, 3.10/3.19 lazy); at a steady 60 the pool's time is mostly its 9,000 poses in 20 s |
| | the page's median frame (street_bench, two pages each) | 60 | 11.05 ms | 10.35 ms | −0.70 ms | | | tie: the eager pages drifted 1.4 ms apart |
| An outer garment clears the one under it (item 8b) | a fit, near, an outfit (Node) | 12 | 1.77 ms | 2.46 ms | +0.62 ms | +32 % | | **cost**, at a fit only (nothing a frame), for no inner garment through the outer one |
| | the same, middle | 12 | 0.87 ms | 0.97 ms | +0.10 ms | +10 % | | **cost** |
| Street levels remade by Kobina's remesher | a fit, near / middle / far (Node) | 12 | 1.91 / 1.41 / 1.02 ms | 1.87 / 1.37 / 1.00 ms | −0.01 to −0.03 ms | | | tie |
| The chain's drape | a chain's rest in the worker | | 144 ms | 145.6 ms | +1.6 ms | +1 % | | tie |
| Jewellery carried by the full rig's bone | a pose's jewellery (Node) | | | | +123 ns | | | tie |
| The skirts' and dresses' folds untangled after their skinning (989c03f) | a pose a person, close level (Node, 49 skirts and dresses) | | 1.255 ms | 1.398 ms | +0.114 ms (the worst tenth +0.82) | +9 % | | **cost**, for the torn flaps gone: worst on bodycon-full and the maxi dresses |
| | the same, editor level | | 1.429 ms | 1.755 ms | +0.285 ms (the worst tenth +1.88) | +20 % | | **cost** |
| | a fit and its first pose, close / editor | | 20.45 / 37.97 ms | 20.46 / 38.30 ms | +0.09 / +0.21 ms | | | tie |
| A skirt's inner face carried by its outer face (637d7e2) | a pose a person, close level (Node, 49) | | 1.424 ms | 1.463 ms | +0.038 ms | +2.7 % | | **cost**, for the shards gone (crossings a frame ÷6) |
| | the same, editor level | | 1.780 ms | 1.868 ms | +0.077 ms | +4.3 % | | **cost** |
| | a fit and its first pose, close level | | 21.12 ms | 26.88 ms | +5.58 ms | +27 % | | **cost**, once a person a level (the binding's search) |
| | the same, editor level | | 38.57 ms | 49.04 ms | +10.33 ms | +27 % | | **cost**: now at the worker's 50 ms a job; the search is the next to make cheaper |

### Memory

| Change | Measure | People | Before | After | Difference | % | × | Verdict |
|---|---|---|---|---|---|---|---|---|
| Maps by level | shoe and fabric maps, all at L4 | 19 | 169 MB | 5.2 MB | −164 MB | −97 % | 32× | helped |
| | a person's maps at L4 | | 8.9 MB | 0.3 MB | −8.6 MB | −97 % | 30× | helped |
| Body worker drops the expression carry | body workers' wasm | 60 | 1,278 MB | 531 MB | −747 MB | −58 % | 2.4× | helped |
| | the same | 19 | 564 MB | 364 MB | −200 MB | −35 % | 1.5× | helped |
| | the renderer (the page and its workers) | 60 | 8.59 GB | 7.67 GB | −0.92 GB | −11 % | 1.12× | helped (a single reading is ±0.4 GB) |
| Worker pools | all threads (the page's own count) | 19 | 3,085 MB | 1,404 MB | −1,681 MB | −54 % | 2.2× | helped |
| Body worker's shared copies | a person in the body worker | | 15.9 MB | 5.3 MB | −10.6 MB | −67 % | 3.0× | helped |
| Clothes workers' shared copies | the clothes workers (Node replay) | 19 | 878 MB | 596 MB | −282 MB | −32 % | 1.47× | helped |
| Clothes fitted only for the levels either side | clothes workers' wasm | 60 | 1,453 MB | 1,073 MB | −380 MB | −26 % | 1.35× | helped |
| | a person in the clothes workers (replay) | 60 | 17 to 18 MB | 12 to 13 MB | −5 MB | −28 % | 1.4× | helped |
| Fabric maps shared | fabrics on the GPU, all at L4 | 19 | 56.2 MB | 28.0 MB | −28.2 MB | −50 % | 2.0× | helped |
| | fabrics on the GPU, all at L2 | 19 | 90.3 MB | 50 to 56 MB | −34 to −40 MB | −38 to −45 % | 1.6 to 1.8× | helped |
| | images held in the page, L4 | 19 | 226 MB | 118 MB | −108 MB | −48 % | 1.9× | helped |
| GPU skinning at the near levels | page heap, all at the middle level | 19 | 515 MB | 318 MB | −197 MB | −38 % | 1.6× | helped |
| | page heap | 60 | 1,619 MB | 1,390 MB | −229 MB | −14 % | 1.16× | helped |
| | page heap, all at the near level | 19 | 447 MB | 373 MB | −74 MB | −17 % | 1.2× | helped |
| Shared far body | a far person, all processes | | 79.6 MB | 71.3 MB | −8.3 MB | −10.5 % | 1.12× | helped |
| | 19 at L4, all processes | 19 | 2,963 MB | 2,810 MB | −153 MB | −5 % | 1.05× | helped |
| A leak fixed (each person's bone texture never freed) | three.js textures after dropping and remaking a crowd twice, L4 | 19 | 146 → 158 → 187 | 146 → 136 → 146 | no longer grows | | | helped |
| Hair workers keep their grows | the 4 hair workers | 60 | 0 | 208 to 245 MB | +208 to +245 MB | | | **cost**, paid for 30 % fewer grows |
| No hair keep on Low (Low's levels never ask a grow twice) | the hair workers on Low | 60 | 57.6 MB | 0 MB | −57.6 MB | −100 % | | helped (the same grows: none again after the first 60 in 97 to 98 s) |

### Draws and triangles

| Change | Measure | People | Before | After | Difference | % | × | Verdict |
|---|---|---|---|---|---|---|---|---|
| Shoe levels (his remesher, Keep UVs) | the 17 shoes' triangles, as made → far level (L2) | | 662,553 | 40,422 | −622,131 | −94 % | 16.4× | helped |
| | as made → middle level (L1) | | 662,553 | 68,983 | −593,570 | −90 % | 9.6× | helped |
| | as made → close level (L0) | | 662,553 | 211,313 | −451,240 | −68 % | 3.1× | helped |
| A pair of shoes in one draw | the shoes' draws a frame | 60 | 275 | 135 | −140 | −51 % | 2.0× | helped |
| Shadow twins | draws a frame | 60 | | | −124 | | | helped |
| Small parts cast no shadow | draws a frame | 60 | | | −103 | | | helped |
| All the draw cuts together | draws a frame (street_bench) | 60 | 981 | 625 to 641 | −340 to −356 | −35 to −36 % | 1.5× | helped |
| GPU skinning (street and near) | programs made | 60 | 61 | 96 | +35 | +57 % | | cost at load only: they are made ahead and none during play |

## Rust ports measured slower, given back to TypeScript

Kept in TypeScript because the bench after the port showed it faster. Each Rust twin stays in its crate for the A/B.

| Function | TypeScript | Rust | Rust's speed |
|---|---|---|---|
| rigidSkin8 (clothes' look) | | | 0.53 to 0.82× |
| The hide's ring edit (clothes fitting) | 2.2 µs | 4.1 µs | 0.54× |
| The stance's floor (clothes fitting) | 7.8 µs | 12.9 µs | 0.60× |
| hash53 (clothes fitting) | 1.26 µs | 1.82 µs | 0.69× |
| The hide masks' OR (clothes fitting) | 5 µs | 12 µs | 0.42× |
| The hide masks' union (clothes fitting) | 8 µs | 25 µs | 0.32× |
| buildLayer called alone (figure; Node) | 0.55 ms | 1.19 ms | 0.46× |
| layerTris, baseLayerIndices, pantsCover, levelLayer, maskTris, pantsField, called alone (figure) | | | slower: copying the body's index in costs more than one pass over it. In a level switch they still run in Rust |
| hideLayer (figure; Chrome) | 0.010 ms | 0.015 ms | 0.67× |
| marks (figure; Chrome) | 0.005 ms | 0.010 ms | 0.5× |
| nearestRest's loop (figure) | 0.038 ms | 0.044 ms | 0.86× |
| eyesMiddle's loop (figure) | 0.021 ms | 0.022 ms | 0.95× |
| chainPoints (jewellery) | 4 µs | 6 to 11 µs | 0.4 to 0.7× |

Kept in Rust at a tie: foldRings (0.99× in the last run, 1.8× in the two before) and the clothes' indexOf with nothing
tucked.

## Built, not measured yet

All of these are off by default (0 or false on every preset), so the numbers above are without them:

- **The far crowd in four draws** (`Quality.humanFarBatch`): all far people's bodies, layers, garments and shoes in
  one draw each. It has not run in a page yet.
- **Pictures decoded off the page** (`Quality.humanPictures`): shoe, jewellery and fabric pictures that held single
  frames for 41 to 95 ms. Not proved yet.

Built, measured and not landed (14 Dec, through the measurement queue):

| What | Measure | Without | With | Difference | Why not landed |
|---|---|---|---|---|---|
| The body's 34 correctives on the GPU (WebGPU kernel, cfe170b, behind a build feature) | the worker's job, beside 60 people | 23.08 ms (Rust) | 3.79 ms | −19.3 ms (−84 %, 6.1×) | the frame is GPU-bound at 60 people: p90 18.54 → 21.15 ms, p99 49.78 → 59.49 ms against Rust doing the job; and 3 of 12 people differ by up to 0.1 mm |
| | the job alone | 14.37 ms | 2.51 ms | −11.9 ms (−83 %, 5.7×) | |
| Quantised pose upload (int16 and int8 in place of f32) | the upload a frame, 13 close people | 6.26 MB, 1.3 to 1.4 ms | 3.13 MB, 1.3 ms | about −0.08 ms | inside the timer's 0.1 ms; the packing costs 0.318 ms a pose in the worker |

The kernel's session found the bigger saving on the way: only the two closest levels ever read the correctives
(none on Low, 2 people on Medium, 7 on High, 10 on Ultra), so building them only when a pose first needs them would
save about 13.7 of the job's 14.4 ms on every preset, with no GPU. That change landed in 7272933: the street rest call went from about 28 ms to 4.3 ms (the workers table).

What still costs most at 60 people, measured: the long frames (p99 34 to 53 ms; worst up to 305 ms). Their causes
are measured in the long-frames hand-over:

- pictures decoded inside a frame;
- detail atlases sent whole;
- about 6,500 GL calls a frame;
- GPU bursts of 63 to 138 ms after the crowd comes into view.

## The fresh same-day A/B

The night's starting commit (`a88f1c3`, 13 Dec 23:49) against `be7a380` (14 Dec 03:31, 28 commits later), back to
back in one queue job each, 14 Dec 03:33 to 03:43. Each build is a code-only export with the same packs; four
`street_bench` processes in the order start, now, now, start; two pages of the crowd in each, so four pages a build.
Load 6 to 12. The numbers are the four pages' mean.

`a88f1c3` already holds most of the 13 Dec work (the pools, GPU skinning, the rig in Rust, the six levels), so this
measures only the night's last stretch: the figure, clothes look and clothes fitting in Rust, the far kernel (off),
the rig pool (on), SIMD, and Low's hair keep.

### Start against now, 60 people

| Measure | Start | Now | Difference | % | × |
|---|---|---|---|---|---|
| Median frame (p50) | 11.36 ms | 9.94 ms | −1.42 ms | −12.5 % | 1.14× faster |
| 1 frame in 100 (p99) | 36.8 ms | 21.4 ms | −15.4 ms | −42 % | 1.7× |
| Worst frame (mean of the pages) | 47.1 ms | 43.4 ms | −3.7 ms | −8 % | 1.09× |
| Page's main thread a frame | 10.16 ms | 8.96 ms | −1.20 ms | −12 % | 1.13× |
| The people's update on the page | 1.44 ms | 0.86 ms | −0.58 ms | −40 % | 1.7× |
| Drawing (render) a frame | 8.59 ms | 7.95 ms | −0.64 ms | −7 % | 1.08× |
| Main thread, all its tasks a frame | 12.49 ms | 10.59 ms | −1.90 ms | −15 % | 1.18× |
| Body worker, a person | 0.81 ms | 0.62 ms | −0.19 ms | −23 % | 1.3× |
| Clothes worker, a person | 0.73 ms | 0.66 ms | −0.07 ms | −10 % | 1.1× |
| Draws | 628 | 621 | −7 | −1 % | |
| Triangles | 2.66 M | 2.23 M | −0.43 M | −16 % | 1.2× fewer |
| Page heap | 1,334 MB | 1,295 MB | −39 MB | −3 % | |
| Ready | 27.4 s | 20.0 s | −7.4 s | −27 % | 1.4× sooner |

### Start against now, 19 people

The first run, as measured. The paragraph after the table shows the difference is the scene, not the code.

| Measure | Start | Now | Difference | % | × |
|---|---|---|---|---|---|
| Median frame (p50) | 7.52 ms | 7.97 ms | +0.45 ms | +6 % | **worse** |
| 1 frame in 100 (p99) | 24.6 ms | 37.4 ms | +12.8 ms | +52 % | **worse** (one page 58 ms) |
| Worst frame (mean of the pages) | 85.8 ms | 127.1 ms | +41.3 ms | +48 % | **worse** |
| Page's main thread a frame | 6.44 ms | 6.75 ms | +0.31 ms | +5 % | **worse** |
| The people's update on the page | 0.48 ms | 0.29 ms | −0.19 ms | −39 % | 1.7× |
| Drawing (render) a frame | 5.88 ms | 6.47 ms | +0.59 ms | +10 % | **worse** |
| Main thread, all its tasks a frame | 8.35 ms | 9.03 ms | +0.68 ms | +8 % | **worse** |
| Body worker, a person | 1.40 ms | 1.05 ms | −0.35 ms | −25 % | 1.3× |
| Clothes worker, a person | 1.19 ms | 0.93 ms | −0.26 ms | −22 % | 1.3× |
| Draws | 264 | 280 | +16 | +6 % | |
| Triangles | 2.59 M | 2.84 M | +0.25 M | +10 % | |
| Page heap | 599 MB | 669 MB | +70 MB | +12 % | |
| Ready | 11.4 s | 10.2 s | −1.2 s | −11 % | 1.1× sooner |

**In plain words:** with 60 people the night's last stretch made the median frame 1.4 ms faster and the slow frames
15 ms shorter; the page is ready 7 s sooner. With 19 people it is the other way: the workers and the people's update
are cheaper, but the page's drawing costs 0.6 ms more a frame and the slow frames are longer.

**That 19-person result is the scene, not the code.** A second run of four builds at 19 people (14 Dec 04:13 to 04:21,
load 4 to 11, A B C D D C B A, four pages each) showed it. Inside one page the median frame of a 240-frame round
moves from 5.3 to 10.3 ms with how many triangles the crowd puts on screen (1.1 to 3.0 M), and the start's pages
happened to hold more of the light rounds. Taking only the rounds with 2.6 to 3.0 M triangles on screen, the same
load, from both runs:

| Build, 19 people, rounds with 2.6 to 3.0 M triangles | Rounds | Median frame | Draws |
|---|---|---|---|
| Start (`a88f1c3`) | 8 | 8.93 ms | 255 |
| Now (`be7a380`) | 12 | 8.20 ms | 277 |
| Difference | | −0.73 ms (−8 %), 1.09× faster | +22 (+9 %) |

The four builds' page means (all rounds): start 7.69 ms, `7118f35` 8.47 ms, now with the rig pool and SIMD off 8.36 ms,
now 7.70 ms. The ports between the start and `7118f35` add about 22 draws at 19 people (the figure, the jewellery and
the clothes' look in Rust, and the fix that stopped a top being drawn at rest over its walk). Which of them adds the
draws is not pinned; at 60 people the draws did not rise (628 against 621). The rig pool and SIMD together take
0.66 ms off the median frame at 19 people.
