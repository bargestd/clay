# Making the new water crazily fast

24 December 2026. First written as a report only. Kobina said "Start" the same day; what was built and measured since is in the next part, and it corrects some estimates further down.

## The short answer

I was wrong to say there was no big waste left. I had looked for waste inside the water's shader and not at how the whole thing is built. Built differently, it has a lot left to give:

- **Every water pixel runs one giant program.** Calm water a kilometre out goes through the same 980 lines as a breaking wave at your feet.
- **All the maths is in 32-bit numbers.** The card has 16-bit maths and we never ask for it.
- **The sky is worked out again in every pixel**, though the answer is the same for the whole picture.
- **Water behind buildings and hills is fully drawn, then thrown away.**
- **Every pixel is worked out from nothing, every frame**, though most of it hardly changed since the last one.

On High, the water costs **6.3 ms a picture beside the sea and 9.2 ms from 30 m up**. My estimate is that the work below brings it to **about 3 to 3.5 ms and 4 to 5 ms**. That is an estimate, not a measurement.

## Built and measured (24 December, after "Start")

High, 1920 x 1080, M3 Pro, the shore test page. The new way and the old way were switched back and forth in one run, 6 to 8 rounds of 30 pictures, middle value taken. Nothing is committed, and the new sea is still off in the game.

**Every piece of sea now gets the smallest program that covers what is there** (item 1; `src/render/gpuocean/programs.ts`, `wasm/accra-sea/src/lod.rs`). Rain, the eye at the water, clouds, drawn water looks, ponds and rocks are left out when the picture has none. Boats and wakes are left out piece by piece, decided in Rust. A new program is compiled in the background while the full one draws.

| View | One program for all | Now | Saved |
|---|---|---|---|
| Beside the sea | 10.95 ms | 10.31 ms | 0.6 to 0.9 ms |
| From 30 m up | 14.78 to 15.89 ms | 13.00 to 13.19 ms | 1.6 to 2.8 ms (two runs) |
| From 600 m up | 6.56 ms | 5.21 ms | 1.3 ms |
| Out at sea | 5.76 ms | 4.52 ms | 1.2 ms |

Also in: the sky is worked out once a picture (item 5), the shore's distance takes one gathered read, and the code for beds drawn in the editor is left out where none is on the map (0.25 to 0.3 ms with the code cut out by hand on the beach; Labadi has such a bed, so nothing there; on the one coast without one that was timed, no clear gain).

**The picture:** `tools/sea/programscheck.mjs` draws one held frame both ways over 14 cases on High and Ultra. They match: mostly within 1 or 2 steps of 255, and now and then a few dozen colour values on single pixels differ more (one Ultra run with clouds had 66; three repeats had none). Rain and under water move by themselves between two pictures and differ no more than that.

**Tried and left out, because no gain could be measured** (a single run cannot tell apart less than about 0.1 to 0.2 ms):

| Tried | Result |
|---|---|
| Sending one picture to the game, not two | 0 to 0.15 ms if the second is not sent at all, about 0.05 as one sheet |
| 16-bit maths in the foam's photographs and light | -0.1 to +0.1 ms. The rest of the surface is untried |
| Not reading the height maps near the beach | -0.2 to -0.1 ms |
| No shore and bed reads at all (the most a map of its own could give) | 0.1 beside the sea, 0.6 from 30 m. A map still has to be read, so less than that |
| Open sea without surf code | 0 to 0.1 ms |
| Skipping dry sand in the wash | -0.4 to -0.1 ms: hardly any of it is dry |
| Wave pieces without foam code | 0.2 beside the sea, 1.0 from 30 m if NO piece had foam. But foam can lie 163 m out and that mesh ends at 110 m, so no piece can be known to be free of it |

**What is left of the water, by part** (left out altogether): the waves' mesh 2.1 ms beside the sea and 3.3 from 30 m; the wash 1.5 and 1.2, of which 1.0 to 1.2 is colouring; the open sea 0.2 and 1.2 (1.7 out at sea); all of the surface 4.1 and 6.5.

**The wash in parts** (item 2, built the same day after "Build the wash"; `lod.rs` CUTS, `chain.rs` dry, `ocean.wgsl` FILM). The strip where the wash goes over into the sea keeps the whole wash's program; the sheet on the sand has one without the open sea; and the part of it no wave can reach has one without the breaking waves too. Rust finds that part for every piece of shore, every picture, from where each corner will be drawn: 0 to 70 % of the sheet as the waves come and go.

| 14 to 16 rounds, two runs | Wash in one | In parts | Saved |
|---|---|---|---|
| Beside the sea | 10.3 to 10.5 ms | 10.2 ms | 0.1 to 0.2 ms |
| From 30 m up | 13.2 to 13.5 ms | 13.3 to 13.5 ms | nothing clear |

That is far less than the 1 ms this report hoped for. Left out part by part, the strip costs 0.55 ms, the sheet a wave may stand on 0.65, the rest 0.15 to 0.3: most of the wash needs the breaking waves' code. More has to come from drawing the strip and the wet sheet more simply, which can be seen, or from fewer pixels.

Same picture: `tools/sea/washparts.mjs`, some 100 moments on High and 24 on Ultra. At a few moments a patch of up to some 20 pixels differs by up to 47 of 255; the same pixels differ by the same amounts between two makings of the shader without any parts (`--against=whole`), so it is the compiler's rounding. That also explains the odd pixels noted above.

**One graphics device for the sea and the game** (items 8 and 15, tried after "Try it"). It cannot be done for the sea alone: a browser gives WebGPU and WebGL no texture in common, only a copy. Sharing means drawing the whole game in WebGPU: 151 source files here set or patch WebGL shaders. So what was timed is the most it could give back, and the cheaper ways to hand the picture over (`seaflip.mjs --set=hand` and `--set=rows`; saved, ms a picture, minus is slower):

| Way | Beside the sea | From 30 m up |
|---|---|---|
| No copy at all (the limit; the sea stands still in the game's picture) | 0.7, 0.8, 1.0 (three runs) | 0.6, 0.55, 0.5 |
| Both pictures given away as bitmaps, not copied | 0.1, 0.4 | 0.15, -0.05: nothing clear |
| Only the lower half of the rows sent | -0.3 | -0.3 |
| Lower half, given away | -3.8 | -3.3 |

The last run of each view was taken with the machine busier (14.6 and 18.1 ms a picture against 9.9 and 13.5). Nothing was kept. Not timed: what else a game all in WebGPU could save (the city's depth for the sea, a smaller last pass) or lose.

**The rest of group 1, 24 December ("do all the tasks till finish").** M3 Pro, High, 1600x900, ms a picture:

| Item | What came of it |
|---|---|
| 6, water hidden behind the city | Built: `Quality.seaHide` (0, 0, 1, 1), `seaSeen.ts`. The card is asked whether any of the sea's boxes stands before the city, and the sea is left out while none does. In a Jamestown yard the sea's cost goes from 0.9 to 0.2. Where a sliver still shows between houses the whole sea is drawn and nothing is saved (the "street" view: 0.7 both ways) |
| 7, sums less often | Not built. Leaving a sum out altogether is worth 0.0 to 0.2 beside the sea, with 0.8 of scatter; every second picture would give half of that at most, and needs a blend |
| 9, fewer numbers from the mesh | Not built. Eight more numbers cost nothing that can be measured (9.37 against 9.36), so taking some away wins nothing |
| Block choosing on the processor | 0.135 to 0.04 beside the sea, 0.08 to 0.035 from 30 m, the same numbers to the last bit |

**The full game with the new sea on** (city, traffic, worker), with the sea and without it:

| View, High | with | without | | View, Ultra | with | without |
|---|---|---|---|---|---|---|
| beach | 7.3 | 5.7 | | beach | 12.1 | 8.7 |
| at the shore | 9.6 | 6.0 | | at the shore | 15.7 | 9.1 |
| off the fort | 10.6 | 7.8 | | along the beach | 17.5 | 11.2 |
| coast from the air | 8.6 | 6.8 | | coast from the air | 14.5 | 10.6 |
| Jamestown yard | 7.5 | 7.3 | | Jamestown yard | 13.3 | 13.0 |

So at the water High misses 8.3 (120 a second) by 1.3 to 2.3, and Ultra along the beach misses 16.7 (60 a second) by 0.8. Single runs, not by turns: differences under some 0.3 say nothing.

**Still to win:** group 2 (the small trades in the picture), the sliver case of item 6 (draw only the part of the sea that shows), and on the processor the depth under the camera (0.035), the breakers' pieces (0.025), the wash's pieces (0.015) and sending the wash only when a new one has come.

### Spray drops, boat bits and the small ones (24 December, night)

The picture stays the same. Together they save about 0.1 to 0.2 ms, at the edge of what can be measured, and less than the 0.3 to 0.5 I had estimated.

| | High, before | now | Ultra, before | now |
|---|---|---|---|---|
| beside the sea | 11.26 | 11.19 | 17.85 | 17.64 |
| at the water's edge | 11.24 | 11.19 | | |
| from 30 m | 14.02 | 13.86 | 21.09 | 20.90 |

A second run on High, with the smaller wash table in: beside the sea 11.91 -> 12.18 (its rounds ran from 10.4 to 14.8, so it says nothing), edge 13.00 -> 12.91, 30 m 15.79 -> 15.71.

- **D, spray drops: built, no gain that shows.** All the spray cost 0.0 to 0.2 ms before and costs about that now.
- **E, boat bits: built, 0.25 ms close to the jet skis**, nothing from the beach.
- **Small ones built:** the running total, the multiplications, the built-in unpacking, whole-number rain (no gain in time), the waves' constants kept until a setting changes, plain square roots in most of the Rust, and the wash's table at half the bytes. The Rust for a frame takes the same time as before (0.27 to 0.35 ms).
- **The wash in half the bytes** is whole numbers of 1/1024 m, not half floats: those step by 8 to 16 mm at the far end of the sheet. Sending it takes the page 0.025 ms for 0.048.
- **Taken out again: starting the wind waves from the last frame.** Two rounds took as long as five (nine times over: 2.3 ms against 2.2).
- **Not done:** 32-bit, four-at-a-time sums in the rest of the Rust.

### The processor's work (after "Move it")

Two things, on High and Ultra. The sea is still off in the game.

1. **The Rust is cheaper, with the same numbers to the last bit.** The open water's blocks are ruled out eight by eight, the shore's own numbers at the wash's feet are kept from frame to frame, and the waves' heights are summed two at a time.
2. **The wash on the beach is worked out in a worker** (`Quality.seaWorker`, `washLink.ts`, `wash.worker.ts`). It is the page's own wash to the last bit, one picture later: half its points are under 1 cm from where they would be, the fastest edges some 6 cm at 60 pictures a second.

The sea's whole time on the page's thread, ms a picture (High, test page, M3 Pro, medians, old and new by turns):

| | before | now |
|---|---|---|
| beside the sea | 0.93 | 0.61 |
| from 30 m | 1.18 | 0.32 |
| out at sea | 0.23 | 0.23 |

- Tried and left: setting the worker's waves one picture ahead, so that nothing is late. The water then takes other steps and drifts half a metre away.
- Cost: one more worker, with 5 MB of memory for its Rust.
- Still on the page, beside the sea: choosing the open water's blocks (about 0.1 to 0.15 ms), the waves and the pieces of the breakers, handing the numbers to the card and drawing (about 0.3 ms). All of the sea could go to a worker with its own canvas, but its picture then has to come back to the game each frame: not tried.
- Checks: `tools/sea/kernelsame.mjs` (old and new Rust side by side), `tools/sea/washapart.mjs` (page and worker side by side), `tools/sea/cpuparts.mjs` (times by part).

## Where the time goes today

Measured on 24 December: High, 1920 x 1080, M3 Pro, the shore test page (not the full city). A picture has 8.3 ms at 120 fps and 16.7 ms at 60 fps.

| | Beside the sea | From 30 m up |
|---|---|---|
| Whole picture | 11.1 ms | 14.7 ms |
| The same page with no sea | 4.8 ms | 5.5 ms |
| **So the new water costs** | **6.3 ms** | **9.2 ms** |
| The old water, taken the same way | 2.5 ms | 3.3 ms |

What the water's time is made of:

| | Beside the sea | From 30 m up |
|---|---|---|
| Colouring the pixels | about 4 ms | about 7.5 ms |
| Everything else: meshes, wave sums, copies, laying it in the picture | about 1.7 to 2 ms | about 1.7 to 2 ms |

The colouring, cut off after each stage to see what each one adds:

| Stage | Beside the sea | From 30 m up |
|---|---|---|
| Boats' hulls | 0.4 | 0.3 |
| The surf's shape | 0.7 | 1.3 |
| Wakes | 0.2 | 0.1 |
| Ripples | 0.6 | 1.5 |
| Which way the surface faces, and the sky sums | 0.6 | 0.8 |
| Sun glint and whitecaps | 0.2 | 0.4 |
| The bed and the shallows | 1.0 | 1.8 |
| The mirror | 0 | 0.6 |
| Foam | 0.5 | 1.0 |
| The rest | 0.5 | 0.1 |

The two pages of numbers were taken in separate runs, so they agree to about half a millisecond, not exactly.

## Everything we can do

"Est." is my estimate. "Measured" is a time already taken. The gains overlap, so they do not simply add up.

### Group 1: the picture stays the same

**1. Split the giant program into several small ones.** Est. 0.4 to 1.0 ms beside the sea, 0.8 to 1.8 ms from 30 m.
Now: `fsMain` (`vendor/shaders/ocean.wgsl`, from line 1199) serves the open sea, breakers, wash, falling lip, boats, wakes and underwater. The sea is already cut into pieces by distance in Rust, so Rust can also say which program each piece needs. Open water then carries no surf, foam, bed or hull code. Assassin's Creed III shipped this way: one shader for shallow water and a plain one for deep water, blended about 400 m from shore ([fxguide](https://www.fxguide.com/?p=38193)). The makers of the Crest ocean kit advise the same ([Crest](https://crest.readthedocs.io/en/4.16/user/performance.html)). Risk: a seam where two programs meet, so they must give the same answer along the join.

**2. A cheaper wash on the sand.** Est. 0.5 to 0.9 ms in both views.
Measured: the wash strip costs 1.6 to 1.7 ms in all, a quarter of the water beside the sea. It needs a small program of its own, to be drawn only where water is on the sand now, and to stop where it is too small to see.

**3. Fewer texture reads.** Est. 0.3 to 0.6 ms and 0.6 to 1.2 ms.
Now: a near pixel can read the wind waves up to 13 times, the foam plates up to 7 times and the foam photo up to 8 times. Apple puts one texture read at a couple of hundred cycles on average, and reads that wait on another read or sit inside an `if` cost twice the wait ([Apple, WWDC16](https://developer.apple.com/videos/play/wwdc2016/606/)). We can pack what is read together, bake combinations ahead, and drop reads whose share is too small to see. We can also store the wind-wave sheets in half the bytes (they are 16-bit floats today). In the best published ocean test I found, lighter textures were one of the two biggest wins, 4.0 to 2.7 ms on an RTX 4070 ([Tryan](https://rtryan98.github.io/2026/03/22/ocean-rendering-part-2.html)). It started from heavier textures than ours, so we will gain less. Risk: repetition. The rule against visible tiling still decides.

**4. 16-bit maths.** Est. 0.2 to 0.6 ms and 0.4 to 1.1 ms.
Now: no use of it in any water shader, and the card is never asked for it (`host.ts:530`). Colours, foam amounts, normals and light do not need 32 bits. Positions and wave phases do and stay as they are. Apple recommends 16-bit wherever possible, and says the M3 runs 16-bit and 32-bit work side by side ([Apple on the M3](https://developer.apple.com/videos/play/tech-talks/111375/)). Chrome has had it since version 120 ([Chrome](https://developer.chrome.com/blog/new-in-webgpu-120)).
Do not expect double speed: big published gains (up to 3 times) are for AI models ([Chrome](https://developer.chrome.com/blog/io24-webassembly-webgpu-2)), and one independent test finds the same raw rate for both sizes on M1 and M2 ([measurements](https://github.com/philipturner/metal-benchmarks)).

**5. Work the sky out once a frame.** Est. 0 to 0.5 ms.
Now: `skyState(...)` runs in every water pixel (`ocean.wgsl:1415`, again at 2208 and 2413) with powers, tangents and exponentials, all from numbers that are the same for the whole picture. Rust should do it once and send the answer. The gain could be nothing if Apple's compiler already lifts it out; I found no statement either way. It is a small job, so it is worth doing first.

**6. Do not draw water nobody can see.** Nothing on the open test page. In the city, it saves whatever share of the water is hidden.
Now: the sea never gets the city's depth, so water behind buildings, hills and boats is fully coloured and then dropped in `composite.ts`. A small depth picture from the frame before, or the occlusion worker we already have, would let the card skip it. At street level near the coast this could be the biggest gain of all. Risk: holes at edges when the camera turns fast, so the test must lean towards drawing.

**7. Run the wave and foam sums less often.** Est. 0.1 to 0.4 ms.
Now: the 512 x 512 foam sum, the two ripple blends, three wind-wave sheets and the wakes all run every frame. Most can run every second frame with the result blended. Measured: leaving out the long waves, the wind waves or the wakes each saved under 0.2 ms, so this is real but small. Published tests agree: the wave sums are rarely the cost ([NVIDIA](https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/OceanCS_Slides.pdf)), and one developer got no speed from doing them in 16-bit ([Dubey](https://contra.com/p/r6AeEEeZ-the-blood-curse)), so I would not spend time on that. The foam sum on its own has not been timed cleanly.

**8. Hand the frame over with fewer copies.** Est. 0.1 to 0.5 ms.
Now: two canvases go from WebGPU to WebGL every frame (`host.ts:888` and `891`). Reading Chrome's source suggests our way makes two copies of each, and that `transferToImageBitmap()` first would make it one ([source](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/modules/webgpu/gpu_canvas_context.cc)). Nobody states this outright, so it needs a side-by-side test. We should also send only the rows that hold water, and a smaller number format.

**9. Send less from the mesh to the pixels.** Est. 0.1 to 0.3 ms.
Now: 13 sets of values, about 34 numbers, travel with every vertex. Several can be packed or worked out again. The split in item 1 does most of this by itself.

**10. Free the main thread.** Est. 0.5 to 0.8 ms of processor time. No gain in the frame while the card is what holds it back.
**Built in part, 24 December** ("The processor's work" above): 0.3 ms less beside the sea, 0.9 less from 30 m. As it stood before that was measured: Now: 1.15 ms a frame against 0.69 for the old water. The Rust part was put at 0.25 ms; timed by part it was most of it (0.5 to 0.8). The rest is TypeScript copying numbers and giving the card its orders. That can go to a worker, the copies can become direct views of Rust's memory, and more of the Rust can use four-at-a-time maths. The game's pages already send the headers that shared memory needs (`vite.config.ts:22`, `public/_headers`), so the worker and the main thread can read the same numbers with no copying.

### Group 2: a small trade in the picture, to be judged by eye

**11. Colour fewer pixels and rebuild the rest from the last frame.** Est. 0.5 to 1.6 ms and 2 to 3.3 ms today. Less once group 1 is in, because each pixel is then cheaper.
This is how big games reach 4K: colour half the pixels each frame and fill in the others from the frame before ([Frostbite](https://es.slideshare.net/DICEStudio/4k-checkerboard-in-battlefield-1-and-mass-effect-andromeda), [Intel](https://intel.com/content/dam/develop/external/us/en/documents/checkerboard-rendering-for-real-time-upscaling-on-intel-integrated-graphics.pdf)). A free port of AMD's upscaler already runs on WebGPU and reports 0.63 ms at 1080p on an Apple chip it does not name ([its measurements](https://raw.githubusercontent.com/pmndrs/upscaler/main/docs/research/PARITY.md)). High already draws the sea at three quarters size.
The evidence is mixed: Dark Souls Remastered went from 16.9 to 13.5 ms at 4K but only 5.2 to 4.6 ms at 1080p, and its makers do not recommend it at 1080p ([their talk](https://www.slideshare.net/slideshow/checkerboardrendering-in-dark-souls-remastered/148444255)). It pays most on large windows and sharp screens.
Risk: foam, spray and sun sparkle can smear or shimmer, because they move differently from the surface.

**Items 12 and 13 are built, 24 December, evening** (`Quality.seaPlain`: High 1, Ultra 0.5, Low and Medium 0; the new sea is still off in the live game).
Triangles may grow by a third seen along the water and to twice the size seen from above; the foam's picture and the wind's shortest waves fade out where a pixel is too wide to show them. High, saved per picture: 1.1 ms from 30 m (13.1 to 12.0), 1.0 from 60 m, 0.3 from 600 m, 0.5 looking out from the beach, nothing at the water's edge or out at sea. Ultra: about 1.5 from 30 m, 0.4 from 600 m. That is less than the 1 to 2 ms (beach) and 1.5 to 3 ms (30 m) first guessed.
Tried for the wash and taken out: one look at its noise in place of two drew its foam as bent straight lines, for 0 to 0.3 ms.

**12. Make far water simpler still.** Est. 0.2 to 0.5 ms from the air.
Past the distance where a wave is smaller than a pixel, stop reading waves and use one roughness number for the glitter. The method is well known ([Bruneton's, in slides](https://cgg.mff.cuni.cz/%7Ejaroslav/teaching/2012-npgr031/prezentace/Realtime%20Realistic%20Ocean%20Lighting.pdf)).

**13. Bigger triangles on Ultra and from the air.** Measured on High, from 30 m: 16-pixel triangles against today's 12 saved about 0.8 ms. Beside the sea there was no gain. Risk: crests turn angular.

**14. Bake the breaking wave into a picture.** Est. 0.3 to 0.9 ms.
Horizon Forbidden West stores one breaking wave, every moment of its life, in a texture and uses it for every wave on every beach ([Guerrilla's talk](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Water-Malan.pdf)). Ours works the shape out from formulas in each pixel, 0.7 to 1.3 ms of the frame. Risk: the waves could look alike, which you have already complained about, so each needs its own size, timing and gaps.

### Group 3: the big rebuild

**15. One graphics device for the whole game.** Measured limit of the copies: 0.5 to 1.0 ms (see "Built and measured").
Today the city is drawn in WebGL and the sea in WebGPU, with a copy between them. If the whole game drew in WebGPU, both copies would go, the sea would get the city's depth for free (item 6), and the final laying-in pass would shrink. This is a project for the whole game, not the water, and should not be started for the water alone.

## What will not help much

- **Taking the last `discard` out of the shader.** The costly one is already gone. Making the falling lip whole saved nothing beside the sea.
- **Asking the browser to colour some areas more coarsely** (variable rate shading). WebGPU does not have it yet; the request has been open since 2019 ([gpuweb](https://github.com/gpuweb/gpuweb/issues/450)).
- **Apple's own upscaler, MetalFX.** I found no way to reach it from a browser.
- **Pre-recorded draw lists** (render bundles). They only save processor time, and we make few draws ([WebGPU best practices](https://toji.dev/webgpu-best-practices/render-bundles.html)).

## Algorithms, data layout and bit tricks

Found by reading our own loops on 24 December. All gains are estimates. Most of them sit inside items 1, 3, 4 and 9 above, so they are how those gains are reached, not extra on top. In the shader paths, `ocean.wgsl` is in `src/render/gpuocean/vendor/shaders/`, the rest in `src/render/gpuocean/`.

### On the graphics card, where the time is

| | What the code does now | Better | Est. gain |
|---|---|---|---|
| **A. One byte of flags for each piece of sea** | Every pixel asks again whether it has surf, wash, boats, wakes or foam | Rust already picks the pieces (`lod.rs`). It sets one bit for each thing that can be there: surf 1, wash 2, boat 4, wake 8, foam 16, shallow 32. The byte picks the small program to run | This is how item 1 is done: 0.4 to 1.0 ms, 0.8 to 1.8 from 30 m |
| **B. One map of the shore** | Distance to the shore, bed height, sandbars and calm water sit in separate textures, and the distance is read twice in one pixel (`surfOff`, then again in `terrainHeight`) | Put what is read together into the four channels of one texture, with the way to the sea already worked out. Near the shore, finding that way takes 16 reads for each corner of the mesh (`surfSeaward`, `ocean.wgsl:71`) | 0.2 to 0.5 ms |
| **C. Four reads in one** | `surfOff` (`surf.wgsl:304`) fetches four neighbours one by one | `textureGather` fetches all four at once, with the same result. We already use it in one other place | Up to 0.2 ms, part of B |
| **D. Work out each drop once** | A drop has four corners, and the card repeats the whole sum for each: up to five random numbers and a search through the waves (`surfMesh.wgsl:492`) | One compute step per drop, which also throws away the dead ones, then draw only what is left | 0.1 to 0.2 ms. All the spray costs 0.2 to 0.3 (measured) |
| **E. A bit for each boat** | Each pixel in the boats' rectangle loops over every boat (`hull.wgsl:59`) | Each piece carries a mask of the boats that touch it. The pixel steps through the set bits only with `countTrailingZeros`. No bits, no loop | 0.1 to 0.2 ms with boats in view |
| **F. One read for three** | Far off, each wind-wave sheet is read in three overlapping cells to hide the repeat | Pick one cell at random by its weight, and let the last frame smooth it | Only together with item 11, or it shows as grain |
| **G. Pack what the mesh sends** | About 34 full numbers for each corner | Two 16-bit numbers in one (`pack2x16float`), directions in two bytes | Part of item 9 |

### Small ones, cheap to do on the way

- **Multiply instead of `pow`.** `pow(x, 4)` and `pow(x, 5)` are two or three multiplications.
- **Built-in unpacking.** `surfPiece` cuts a number into four bytes with shifts, masks and a division. `unpack4x8unorm` gives the same answer in one step.
- **Whole-number random numbers for rain.** `rainRings` (`ocean.wgsl:953`) still uses the old `fract(sin(...))` trick, three sines for each of two layers. The bit-mixing hash used elsewhere is cheaper and does not break up far from the origin.
- **Start the wind waves from the last frame.** The final step searches five times for each point (`windsea.wgsl:146`). Starting from the last answer, two should do. All the wind waves together cost under 0.2 ms.
- **A running total in the breaker sums.** `frontOut` adds up 26 rows the long way, 325 additions where 25 would do. I left it like that to keep the last digits the same. The whole step takes about 0.1 ms.

### In the Rust

All the sea's Rust takes 0.25 ms a frame, so the most these can save together is about 0.1 ms. They are still worth taking.

- **Stop at the first answer.** For pieces near the shore, `Cover::all` (`lod.rs:36`) measures to every stretch of shore to find the nearest. It only needs to know whether any is close enough, so it can stop at the first one.
- **A plain square root.** The sea still uses a slow, exact copy of JavaScript's `Math.hypot` (`js.rs`) in places. It was there to prove the port matched. It can go where nothing depends on the last digit.
- **32-bit and four at a time.** Most of the sums are 64-bit, which wasm can only do two at a time. Only `chain.rs` does four.
- **Work out the constants once.** `frame.rs` works out the same powers, sines and cosines every frame. They change only when a setting changes.
- **Half the bytes for the wash.** Its table goes to the card in 32-bit numbers, 160 KB a frame. 16-bit would halve that, if the sheet's edge stays smooth.

### Already done

- Pieces are sorted by one packed whole number (list in the high bits, distance in the low bits), nearest first, so hidden water is not coloured.
- The breakers' shape is worked out once for each column, not for each corner.
- The wave transform puts two real sums through one complex one, which halves the work.
- Random numbers in the foam, surf and spray use bit mixing. The 16-bit conversion in Rust is pure bit work.
- Fixed-size arrays and reused buffers in the frame's Rust, no search trees or string keys.

### What bit tricks will not do

They make a cheap step cheaper. Our cost is texture reads and pixels that should not run all that code. That is why A and B come first: they use a few bits to skip work, which saves far more than doing the same work with faster maths.

## Google's list, checked against our code

Kobina asked Google's AI the same question on 24 December. Its answer is sound for a water simulation built in WebGL that sends its results to the card every frame. Ours is built differently, so most of it is already done or does not apply.

| Its advice | Ours |
|---|---|
| Move the simulation onto the card | Done. Waves, wind waves, foam and wakes are summed on the card in WebGPU. Rust sends small tables, not the water itself |
| Use WebGPU compute shaders | Done for the wind waves and the breakers |
| Pack data into channels, 16-bit textures | Mostly done. Three small tables are still 32-bit. What is missing is 16-bit maths in the shaders (item 4) |
| Simulate at a lower resolution than the screen | Done. The sums are 128 to 512 wide whatever the window |
| Fewer pressure steps | Does not apply. We solve no pressure |
| One big triangle for full-screen passes | Done in the wave and foam passes |
| Draw droplets in one instanced draw | Done. All the spray is one draw |
| Wasm SIMD, `-O3`, link-time optimisation | Done |
| Workers and shared memory | **Not done for the sea. Worth doing** (item 10) |
| Nothing created inside the frame loop | Nearly done. A few small WebGPU objects are made each frame, as WebGPU requires |
| WebGL timer queries | We have them, but on this Mac they read too high. We compare whole frames instead |

It says the traffic between processor and card is almost always the biggest cost. Here it is not: about 4 of the water's 6.3 ms, and 7.5 of the 9.2 from 30 m, is colouring pixels. Its list has nothing on that apart from drawing at a lower resolution.

## What it could add up to

| Water on High | Beside the sea | From 30 m up |
|---|---|---|
| Today (measured) | 6.3 ms | 9.2 ms |
| After group 1 (est.) | 4 to 5 ms | 5.5 to 7 ms |
| After groups 1 and 2 (est.) | 3 to 3.5 ms | 4 to 5 ms |

On the test page that would be about 8 ms a picture beside the sea, right at the 120 fps line, and 9.5 to 10.5 ms from 30 m, still over it. In the full city there is less room, because the city needs its own share. So 120 fps with this water in the full city is not promised by these numbers. After group 2 we time it again and find what is biggest then.

Ultra gains the same way and by more, because it colours more pixels. Medium and Low use a different, plain sheet of water, so most of this does not touch them. On the test page the new look adds about 0.5 to 3.5 ms there, depending on the view; it needs its own look for savings.

## The order I would do it in

1. Sky sums once a frame (5), four reads in one (C) and one copy instead of two (8). Small jobs, and they tell us quickly whether the guesses are right.
2. Split the program (1, using the flags in A), with the wash (2) as its own. This is the biggest gain that leaves the picture alone, and it makes everything after it easier.
3. Fewer texture reads (3, starting with the shore map in B), then 16-bit maths (4), one small program at a time.
4. Skip hidden water (6), timed in the city.
5. Sums at half rate (7) and the main thread (10).
6. The baked wave (14), then rebuilding from the last frame (11), each beside today's picture so you can judge it.

Each one is timed before and after on the same page, with the same pictures compared.

## What I do not know yet

- Every "est." above. None has been built or timed.
- What the water costs in the full city, at night, or in rain. All times here are from the shore test page.
- How much water is hidden behind buildings in a normal street view.
- Which Chrome path our canvas copy really takes on your Mac.

## Sources

The links are beside each claim above. Our own times come from this project's test runs of 24 December. The web pages were read through a tool that summarises them, so check a page before quoting a figure from it. Published times are from other graphics cards unless it says Apple.

Looked for and not found: how many milliseconds the water takes in Horizon Forbidden West, Sea of Thieves, Uncharted or Assassin's Creed. Their talks explain the methods and do not give the times.
