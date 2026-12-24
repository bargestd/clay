# Adam at scale: many people from Adam (12-13 Dec 2026)

Kobina, 12 Dec 2026, going to bed: Adam (to be called **Adam**) should scale to 19, 30 and 60 people in the
street-life playground "which should now mimic the game set up with the wasm and threads"; research what large games do
(GTA and the like), write it up as an interactive page, find where we fall short, and build it. "Adam should 10x, 50x or
even 100x the current perf." Later the same night he pasted Google's generic list (GPU compute, a global bone texture,
VAT, hair cards with Kajiya-Kay, guide-strand interpolation, proxy-mesh cloth, XPBD, SDF collisions, sim culling by
distance, SoA, zero-allocation loops, wasm SIMD, SharedArrayBuffer, staggered updates): "le't use what's useful here".

## The research

`docs/adam/research/adam-scale/`: four write-ups by research helpers (01 skinning and animation, 02 CPU, data
and threads, 03 hair, cloth and geometry, 04 WebGPU and the web) and `index.html`, the page for Kobina: the measured
numbers, a frame calculator by number of people, the ladder, the techniques with what large games do and what it
measured here, the gaps, and the order of work. Google's list is folded in where it applies; most of it Adam
already has (hair LOD ladder strands to cards to scalp map, street pack GPU-skinned at 4 influences, live cloth only at
L0, simulation by distance through the ladder) or it is in the roadmap (bone texture and GPU skinning, SIMD loops).

## What was built (all in Adam's own files: Adam's maths and Kobina's values untouched)

1. **Shared worker pools** (`src/human/pool.ts`, new). Every person used to get a body worker, a clothes worker and a
   hair worker of its own (and up to four cloth workers at L0), each reading the 40 MB pack again: 19 people made 73 to
   85 workers. Now a few workers per kind, sized to the cores (`poolSize()`: 4 on the M3 Pro; `?pool=n` overrides, 0
   turns the pool off), hold everyone, each person a **slot** in one of them. The pack is read once a worker and each
   slot is a fork of it in wasm (`Human::fork`, the pack shared by `Rc<Pack>`, `#[derive(Clone)]` on the structs it
   holds; `WardrobeBody::fork`). Body (`worker.ts`), clothes (`wardrobe/runtime/worker.ts`) and hair
   (`hair/grow.ts`, `hair/runtime.ts` with `RoutedPool`) all pooled. A worker loads light (`light: true`) when warmed.
   `HumanKit.load` warms all the pool's workers in parallel with the kit's own topology load.
2. **One queue a slot, the making of someone first** (`src/human/slotQueue.ts`, new). Requests for one person still run
   in order; across people a worker takes the next request that is not a pose (someone being made), otherwise the oldest
   pose. Before this a new person's bake waited behind every pose in the worker.
3. **People made four at a time** in the playground (`HumanKit.makeAtOnce`, the body pool's size), the gait drawn
   before the making so a seed's crowd is the same however many are made at once (this changed the crowd against runs
   before 13 Dec). `MAX_WALKERS` 120 so 60 fit; the walkers' ring widens past 30.
4. **Live cloth workers kept as spares** (`wardrobe/runtime/liveCloth.ts`, `liveWorker.ts` 'drop'). An outfit's cloth
   workers used to be made when its person stepped into L0 and ended when it stepped out: 149 workers made in a few
   minutes at 60 people. Now they go back to up to 8 spares, their outfit dropped, and the next outfit takes them. The
   serials are counted across all outfits, so a late answer from a worker's old outfit is never taken by its new one.
5. **Timings of each spawn step** on `Human.makeMs` (load, canonical, bake, look, rigAndDress, hair grown and placed;
   dress load, fit, the fit's worker time, show, shoes and jewels), so the next step is chosen from numbers.

### Checked exact

`tools/human/scale/identity.mjs` records the page's own requests for one person and replays them to a worker of its own and
to a slot of a pooled worker that also holds a second person (another body baked, posed between each of ours): body
canonical, bake, rig and 8 poses; the clothes' fit and 8 poses; the hair's init, place, grow, place. **Every float of
every reply is the same** (`Object.is` on each element). So the pool changes nothing anyone sees; a look check of the
people themselves is not needed for it, and none was taken.

## Measured (`tools/human/scale/probe.mjs`: street-life, headless Chromium with the game's GPU flags, uncapped, 1280x720, High ladder, seed 7, M3 Pro)

The same crowd at the same levels (L0 1, L1 6, L2 10, L3 2), the same build, the pool off (`?pool=0`) and on:

| 19 people | pool off | pool on |
|---|---|---|
| All ready | 84.9 s | 37.9 s |
| Frame p50 | 10.57 ms | 9.08 ms |
| Frame p99 | 66.48 ms | 30.04 ms |
| Worst frame | 95.9 ms | 33.1 ms |
| Workers made | 73 | 30 |
| Memory, all threads | 3,085 MB | 1,404 MB |
| Body worker, a pose | 28.2 ms | 6.5 ms |
| Clothes worker, a pose | 9.6 ms | 3.6 ms |
| Draws / triangles | 411 / 3.39 M | 412 / 3.10 M |

30 people, pooled: ready 56 s, p50 12.05, p99 34.7, worst 47.6 ms, 569 draws, 4.85 M triangles, 3.38 MB sent to the GPU
in 263 calls a frame. 60 people, pooled, before the live cloth spares: all 60 made, ready 215 s, p50 19.2, p99 187,
worst 205 ms, 1,057 draws, 9.05 M triangles, 149 workers made. After the spares: see below.

### Where a frame goes now

- **The shoes.** One 30-person page, the shoes hidden and shown twice (`--ab`): triangles 5.18 M to 2.14 M (the shoes
  3.0 M of them, main pass and shadow), p50 11.25 to 9.10 and 11.11 to 7.72 ms, p99 33.5 to 30.1 and 35.0 to 20.9 ms.
  A pair is 34k (leather shoes) to 192k (cebo) triangles, with no levels, at every distance. **Not changed: Kobina said
  not to touch the shoe models.** Levels for them need his word.
- **Posing.** The same page with posing held (`--ab=PAUSE`): p50 12.5/13.5 to 14.8/10.4 ms, p99 47/98 to 34/28 ms.
  Posing is not the median frame; it is in the stalls.
- **The stalls** (`slowframes.py` on a 22 s profile at 30 people): single GL calls blocked 50 to 150 ms
  (bufferSubData 147 ms, uniform1fv 96 ms) waiting on a GPU process backed up with triangles and uploads. On the page:
  bufferSubData 15%, uniforms 14%, three.js's per-draw work 11%, the rig and IK 12%, GC 3%, message decoding 2.5%.
- **GPU skinning, measured before building** (`tools/human/scale/tfbench.mjs`, a WebGL2 bench: 60 people, 8 influences, a bone texture,
  skinned once by transform feedback into the buffers the draws read, then drawn twice): main thread 2.2 to 0.3 ms at
  20k vertices a person, 4.6 to 0.4 ms at 40k; the GPU pays 1.3 to 3.4 ms when every person is skinned every frame. Sending
  the CPU-skinned meshes costs the GPU almost nothing on this machine (bytes are nearly free on the M3's shared memory, as
  the crowd session found). So on the M3 GPU skinning is worth its main-thread time and the stalls, not the bytes; skinned
  only when a pose arrives (30, 20, 12 Hz by level) its GPU price is about a quarter of that.

## Not done, and why

- Shoe levels: Kobina's word first.
- GPU skinning in Adam (L2 to L6): designed (`Fitter.skinned(level)` already makes GPU-skinnable garments, the
  levels carry skin weights, L4+ have the street matrices on the page), not built. The CPU readers of posed positions
  (shoe press and hide, jewellery, bounds, base layer, far normals, hair fit, the live cloth's body) need the bone
  palette instead, and normals would become rotated rest normals unless rebuilt on the GPU: a look difference for Kobina
  to see before it lands.
- Rig and IK off the page (12% at 30 people), fewer draws a person (about 20), hand-written SIMD in the wasm loops,
  posting the compiled wasm module to pooled workers.
- No `Quality` field for the pool size yet: the game's only Adam user is the flagman (off on every preset), which
  gets the default pool. One goes in when the game spawns an Adam crowd.
- The rebrand to Adam: the doc uses it; code and paths keep Adam's names until Kobina says how far it goes.

## Tools (tools/human/scale; results go to .cache/human-scale, kept out of git)

`probe.mjs` (--people --level --tag --settle --frames --shot --profile --ab=<mesh regex | PAUSE>), `slowframes.py`
(slow frames from a .cpuprofile), `identity.mjs` (pooled against own worker, bit for bit), `tfbench.mjs` (skin-once
against upload). The files as they were before this session: `*.orig` and `wasm-human-orig/` in the session scratchpad
(/private/tmp/claude-501/s/377065659050/scratchpad/adam/, gone on a reboot).

## After the live cloth spares (60 people, same seed, a run apart)

Workers made 149 -> 19; p99 187 -> 48 ms; worst 205 -> 70 ms; p50 19.2 -> 21.3 ms (levels L0 2, L1 12, L2 16, L3 30
against L0 1, L1 11, L2 16, L3 32, so not the same frame); ready 215 -> 226 s; all threads 3.8 GB (not reported in the
run before). 60 people do not yet hold 60 fps on the median frame: 21 ms against 16.7.

```
Perf: Adam worker pools (body, clothes, hair), making before poses, live cloth spares
Scales with: people in the playground (19 / 30 / 60); workers fixed at 4 a kind + up to 8 cloth spares
Frame, before -> after (uncapped interval, one page each, 240 frames after settling, M3 Pro, 1280x720, High ladder):
  19 people, same crowd and levels: p50 10.57 -> 9.08, p99 66.5 -> 30.0, worst 95.9 -> 33.1 ms
  60 people (cloth spares only): p99 187 -> 48, worst 205 -> 70 ms, p50 19.2 -> 21.3 (other levels)
Draws / triangles / memory: 411 -> 412 / 3.39 -> 3.10 M / 3,085 -> 1,404 MB all threads (19 people)
Main thread: unchanged in kind   Worker: body 28.2 -> 6.5 ms a pose, clothes 9.6 -> 3.6 ms   Download: none
Per preset: no Quality field yet (the game's only user, the flagman, is off on every preset)
Bench flight: not run (the change is in Adam's kit; the game's crowd does not use it yet)
Not measured: other machines; the game page with an Adam crowd
```

Doc published as a private artifact, "Adam at scale": https://claude.ai/artifact/TRzj15FFnYn5tE3Ceefrid

## 13 Dec, second round: "do everything planned", memory, shoe levels (Kobina's go-ahead)

Kobina: "Use the remesh tool to reduce tri count for everything that can use a reduction (remesh as tris not quads ...
reduce percentage gradually while checking to ensure shape is kept). Let's try and reduce memory footprint." Then:
"for the shoes if we can only use only one foot's shoe per shoe, reference and mirror ... wasm wasm wasm" and "one
shared copy of garment will be great too".

### Memory: what a worker holds, and the shared copies (all in Adam's crate and runtime; answers bit for bit)

- Body worker: a person 15.9 -> 5.3 MB (Rc sharing between forks, earlier this round).
- Clothes workers, 19 people (seed 7, 4 workers, `tools/human/scale/clothesmem.mjs`, a Node replay of the page's
  recorded requests, hashed against the run before): **878 -> 596 MB**, every one of 119 answers the same. In order:
  - the faceless Human and the one with the face share one pack (`Human::fork_for_face`, pack parts in `Arc`):
    878 -> 702 MB;
  - one made-ready garment a worker, forked per person (`WardrobeGarment::fork`; garment, binding, skin, own
    correctives behind `Rc`, copy-on-write in the setters that change them; `fitter.ts ReadyStore`, 16 unworn kept):
    a fork is 0.1 MB, where a copy was about 200 KB; 702 -> 686 MB;
  - the skin the street never reads let go once a garment is ready (`WardrobeGarment::lean`: the transfer's dense
    weights, level 1, level 4 unless the repose fades by it); the authoring body's cage kept once for all garments bound
    on it (`fit::interned`, about 380 KB a garment): 686 -> 625 MB;
  - the bundles kept in the one buffer they arrive in (`Pack::load_whole`, `Store::part`): the load's high-water 81 ->
    48 MB a Human (the 33 MB were copied out bundle by bundle and the hole stayed): 625 -> 622 MB;
  - the body's constant parts shared between a worker's forks (`WardrobeBody` cage and topology, the BVH's order and
    triangles, the SDF's and the surface's tables behind `Rc`): 622 -> **596 MB**.
- Live bytes (the `memcount` feature build, diagnostic only), worker 0 after: load 90 MB, prepare 39 (was 61), warm
  48 (was 66), fit 9.5, pose 13. What is left is mostly the Human and its pack (45 MB, 33 of it the bundles), the
  face (5.7), the posers (prepare_pose 10 MB).
- `cargo test --release`: 169 pass (the pack's parts went `Rc` -> `Arc` so the tests' static packs still compile; in a
  wasm build without threads they cost the same).

### Shoe levels (tools/human/wardrobe/shoes/lighten.mjs, his remesher's Keep UVs, triangles)

- Each shoe cut in steps (90 %, 80 % ...), each level the last step inside its bounds: distance (L0 0.3/0.03 mm, L1
  1.5/0.2, L2 4/0.6), and the surface shown inside out no more than as made (+0.05 / 0.25 / 0.25 points of its area).
- The right is the left mirrored where it is exactly that (13 of 17); airmax, clogs and the police boots have a right of
  their own (airmax's heel reads NIKE the right way round).
- Normals: remesh's at hard edges where the shoe as made is split too (spiky sandals' facets); elsewhere the shoe as
  made's, filtered over the vertex's patch, guided by the cut's own faces (as made, a rim is rounded with bent normals,
  which a level's long triangles spread over the whole insole: the high heels' L1 crumple). Shaded past 20° off the
  shoe as made, of the seen surface: high heels L1 11.6 -> 1.8 %, L2 16.3 -> 2.7 %.
- Look tools: `lookcheck.mjs OUT [model] [--px=N]` (the as-made shoe beside L0/L1/L2 from 13 sides; `--px` draws each
  view at the size the street does, the shoe N px long, enlarged), `--swaps` and `--seen` measures on the written levels.

- The levels as cut (triangles; the right the left mirrored unless said):

  | shoe | as made | L0 | L1 | L2 |
  |---|---|---|---|---|
  | airmax (own right) | 1108 | 664 | 442 | 332 |
  | canvas-high-tops | 109514 | 38330 | 14237 | 3284 |
  | cebo | 95953 | 33584 | 8636 | 3837 |
  | clogs (own right) | 33700 | 16849 | 8762 | 5392 |
  | flip-flops | 55994 | 8958 | 1400 | 1400 |
  | high-heels | 7604 | 3422 | 1216 | 456 |
  | leather-shoes | 34829 | 12190 | 2612 | 1044 |
  | mary-janes | 2408 | 1613 | 962 | 962 |
  | pandan-crocs | 2257 | 710 | 710 | 710 |
  | police-combat-boots (own right) | 23094 | 18474 | 9238 | 9238 |
  | police-derby-shoes | 37144 | 9657 | 3343 | 2229 |
  | skate-shoes | 4846 | 4846 | 3876 | 3876 |
  | slides | 2931 | 1318 | 468 | 380 |
  | sneakers | 13952 | 11162 | 3627 | 2232 |
  | spiky-sandals | 1472 | 382 | 336 | 336 |
  | striped-shoe | 155667 | 17122 | 3112 | 3112 |
  | suede-sneaker | 80080 | 32032 | 6006 | 1602 |

- Judged at the size each level is drawn (`lookcheck --px=30` for L1, `--px=9` for L2; the ladder's L1 is a shoe of
  about 9 to 30 px, L2 smaller): all 17 read as made at both sizes but the skate shoes, whose insole sank under the
  lining at L1 and L2 (a solid black inside where the as-made shows two dark bands). Measured, that is what
  `seenShare` catches (11.7 and 16.6 % of the surface showing something other than the shoe there; every other level
  under 0.2 / 2.7 / 4.2 %), so it bounds the search now (`SEEN_BOUNDS` 0.5 / 3 / 6 points): the skate shoes re-cut to
  L0 as made, L1 and L2 3876 (80 %), their inside as made again at 30 px.
- Shading past 20° off the shoe as made (`shadecheck`, scratch), L0 / L1 / L2, worst: cebo 3.7 / 7.4 / 11.9 %,
  flip-flops 1.2 / 10.5 / 10.5, suede-sneaker 0.05 / 3.0 / 11.3, skate-shoes (before the re-cut) 2.8 / 5.4 / 7.3; all
  others under 4.6 % at L2. At their drawn sizes none of these shows (the sheets above); close up they would, which is
  why L1 and L2 are never drawn close.

### The rig step: what the street does not read, not made (src/human/rig/controller.ts, spawn.ts)

- Profiled at 60 people (`probe.mjs --profile`, main thread): drawing (three's render, its shadow pass a third of it)
  is 63 % of the main thread's time, the people's update 15 %, of which Adam's rig step 12 %: the clip's pose (the
  feet locked to the ground, `solveLimb`, half the step; the limits, `clampPose`, a quarter) and its street matrices.
- The street made its own street matrices from the rig's pose (with the shoes' heel) and never read the rig's, and an
  unseen person's whole step went for its root. `HumanRig.update(dt, { street: false, rootOnly })`: the street
  matrices not made when the caller makes its own; out of view, only the times, weights and root on (the look, which
  carries its own state, makes it a whole step while used). Checked bit for bit in a Node bench of the rig on the
  street's walks (scratch `rigbench`, Adam's own code bundled): the street matrices and roots hash the same before and
  after, in view and with three steps in four out of view.
- The rig in Rust (planned): not this round. It is Adam's TypeScript rig with the editor's skeleton and Clay's pose
  maths under it (about 1,500 lines), and a port has to answer the same to the last bit; a measured step is 0.13 ms
  (Phase 9's bench), 3.4 ms a frame at 60 people.

### Pool size (Quality.humanPool), 30 people, one run each (probe.mjs, this machine: 11 cores)

| workers a kind | ready | median frame | worst | resident, renderer |
|---|---|---|---|---|
| 2 | 47 s | 12.5 ms | 71 ms | 5.9 GB |
| 3 | 31 s | 11.8 ms | 32 ms | 6.5 GB |
| 4 | 47 s | 14.9 ms | 82 ms | 6.8 GB |

Three is best here, which is High's value (Low 2, Medium 2, High 3, Ultra 4 kept). One run each on a loaded machine:
not an A/B to quote to the decimal.

### The real memory: the page's own count leaves most of it out

The probe's "all threads" figure (`performance.measureUserAgentSpecificMemory`, the 3.1 -> 1.4 GB in the doc's headline
of the first round) is what Chrome attributes to JavaScript: it does not count the wasm memories, nor what the
allocators hold. The renderer process as macOS counts it (`vmmap --summary`, physical footprint, the number Activity
Monitor shows; `scratchpad vmprobe.sh`), the street-life playground, ladder, seed 7, pool 4, after this round:

| people | page's own count | renderer footprint | its peak | resident | compressed or swapped |
|---|---|---|---|---|---|
| 19 | 1.17 GB | 5.1 GB | 5.7 GB | 5.1 GB | 0 |
| 60 | 2.92 GB | 9.5 GB | 10.3 GB | 4.5 GB | 5.0 GB |

Nearly all of it is in two kinds of region: tag 255 (V8: its heaps and the wasm memories; 3.4 GB at 19, 6.9 at 60)
and tag 253 (Chrome's PartitionAlloc, where ArrayBuffers live: 1.7 GB at 19, 2.4 at 60). No "before" of these exists
(the first round measured only the page's own count); the clothes workers' wasm (878 -> 596 MB at 19, the Node
replay) and the body worker's (15.9 -> 5.3 MB a person) are in tag 255.

#### By Chrome's own allocators (`tools/human/scale/memdump.mjs --gc`, memory-infra, after every thread's garbage collected)

Same playground and settings; the renderer (the page and all its workers) and the GPU process, in MB:

| people | renderer | its ArrayBuffers | Blink buffers | malloc | WebGL | V8 heaps | not named (wasm memories) | GPU process |
|---|---|---|---|---|---|---|---|---|
| 1 | 1245 | 225 | 381 | 134 | 82 | 41 | 320 | 549 |
| 19 | 3291 | 985 | 687 | 401 | 198 | 94 | 820 | 1795 |
| 60 | 8587 | 2904 | 1103 | 541 | 876 | 136 | 2893 | 3364 |

So a person on the street costs about 115 to 130 MB in the renderer and 40 to 70 MB in the GPU process: some 170 MB.
Of the renderer's share, a person's ArrayBuffers are about 47 MB (the page's own arrays about 14.5 of them, the rest
in the workers: the hair grow pool about 10 MB a person, the clothes pool 8, the body pool 4, from the page's count by
thread), the wasm memories about 50 (what no allocator names: V8 maps them itself), Blink's buffers 10, WebGL's client
side 16, malloc 3. Collecting garbage frees 0.4 GB at 19 people and changes nothing in kind: the memory is held, not
waiting to be collected.

What the GPU holds that is a person's own, from the page's count at 60: the expression table (`uExprTex`, 2048 x 131
float texels, 4.3 MB a person, 258 MB in all), the body's attributes (position, normal, aSeal, aSkTile, aSkRidge,
aExpr: about 1.5 MB), the hair's cards (about 2.4 MB), the scalp map (6 x 256² RGBA, 1.5 MB). ANGLE's Metal buffers for
what is sent every pose take more than their size (a busy buffer sent again is a new buffer while the GPU still reads
the old).

#### Each thread's wasm memory (memdump.mjs asks each worker's V8 for its WebAssembly.Memory objects)

At 19 people, pool 4: 1,191 MB in 8 wasm memories, the clothes workers 138, 154, 174 and 160 MB, the body workers 145,
145, 145 and 128 MB. With one worker a kind: the body worker 76 MB with one person and 145 with five (17 MB a
person), the clothes worker 83 and 160 (19 a person). The page and the hair workers have none.

The body worker's 17 MB a person, replayed in Node with Adam's own wasm (scratch `bodymem.mjs`: the worker's pack
load, then each person's set_dna, bake, expressions, pose_expression, bake_levels, bake_street, prepare_pose and
poses, in the worker's order; it lands on the browser's 145.4 MB for five people exactly): the pack 56 MB once a
worker, then a person's fork and bake 0.7 MB, **the expression carry 13.3 MB**, the street bake and full rig 2 MB. The
carry is read out to the page in the same request (the page draws it on the GPU: `uExprTex`) and nothing in the
worker reads it again: only `pose_expression`, which the bake calls once right after it, and which needs a new carry
anyway. Kept, each person grew the worker's memory by its own 13 MB, and a wasm memory never gives memory back.

**Fixed in Adam** (`Human::drop_carry`, api.rs; worker.ts calls it once the carry and its rest normals are read out):
the carry's buffers freed, so each next person's carry is made in the same memory. Fifteen people in one body worker
(60 people, pool 4): 319.6 -> 132.8 MB. Every answer the same to the last bit with and without it (the replay hashes
the carry's lists, the normals, tangents and positions, three poses, and every person baked again after the others:
e350a61c533af301 both ways), and identity.mjs (a pooled slot against a worker of its own, 23 answers) the same.

In the browser after (memdump, one run each, pool 4): the body workers' wasm 564 -> 364 MB at 19 people (145 -> 92 MB
each, both measured), 531 MB at 60 (133 each; before, by the replay that lands on the browser's 145.4 MB to the tenth,
4 x 319.6 = 1,278 MB). The renderer's footprint at 60, after garbage collection: 8.59 -> 7.67 GB. A footprint taken
once is loose by some 0.4 GB (two dumps of one run three seconds apart differ by that, as macOS compresses pages), so
the wasm sizes are the exact measure here. The frame is untouched (the bake request only); not timed.

The clothes workers, replayed (`clothesmem.mjs --wasm=<memcount build>`, 19 people): each worker the pack 61 MB, the
garments made ready 45 to 57 MB (45 to 50 kinds, one copy a worker for all its people), then 9 MB a person (its fit,
its body for the clothes' rig 2, its poses). Held, not left behind: live 137 to 150 MB of 143 to 152.

#### The GPU's share: what the people's textures are (memdump's walk over what the people hold, 19 people)

Textures 762 MB (estimated from sizes, formats and mips), buffers 165 MB. The biggest: the garments' detail atlases
246 MB (26 atlases, one a garment, shared by its wearers, 9.4 MB each), the shoes' maps 155 MB (30: each shoe and
look's colour, normal and roughness, 1024², shared), the expression tables 78 MB (one a person), the shoes' and
garments' other maps 99 MB, the hair atlas 43 MB, the wrinkles 21 MB. The atlases and the shoes' maps are held at
full size while their wearers are 18 px tall; only the near rungs need their top level.

### The shoes in the street, at every rung (`tools/human/scale/shoeshots.mjs`)

Eight people of seed 7 walking (striped heels, two pairs of skate shoes, clogs, spiky sandals, Air Max, flip-flops,
suede sneakers), the ladder on, at 1280 x 720, device pixel ratio 2. Each person's feet from the front, back, left,
right and above at about a metre (the ladder's L0 and L1: the shoe as made, the right drawn as the left mirrored),
then the person from 7, 14, 25, 45 and 80 m, the feet cropped and enlarged (L0, L1, L2, L3, L4: the shoe's L1 at the
ladder's L2 and L3, its L2 at L4). 80 shots, no page errors.

- The mirrored right shoes are lit the right way round in every close view (no shoe inside out, no dark or missing
  faces). Looked at in sheets of all 40 close views, three of them at full size (heels, clogs, sandals): no shoe
  seen off its foot or sunk into it, though most feet are mid-step, where a gap to the ground is the walk's.
- The skate shoes' side label reads backwards on the right shoe. As made it does too: a right is drawn as the left
  mirrored only where, as made, it is the left mirrored with the same UVs (lighten.mjs mirrorsLeft, 99 % of vertices
  within 0.2 mm), so the model's own right shoe carried the reversed label.
- At 25, 45 and 80 m the shoes keep their colours and shapes against the 7 m views: the stripes of the heels, the
  checks of the skate shoes as a grey, the Air Max's orange, the clogs dark; no shoe lost or holed.
- Not seen: the flip-flops beyond 14 m (another walker stood in front in those crops); the switch between levels
  while it happens (stills only); the above view of the skate shoes (the camera was inside the walker's swinging arm).
- Ground shadows under the sandals show streaks (the playground's shadow map, not the shoes).

### Perf, this round (13 Dec 2026)

```
Perf: Adam's crowd: shoe levels (skate shoes cut again under the seen bound), the rig's street step, the carry let go
Scales with: people made (the carry: one a person, now one a worker at a time); people on screen (shoes, rig)
Frame (probe.mjs, uncapped, 1280x720, High ladder, seed 7, pool 4, M3 Pro under other sessions' load, one run each):
  19 people: p50 7.96 ms, p99 30.1 ms, worst 32.0 ms (tris 2.73 M, 339 draws)
  60 people: p50 16.55 ms, p99 37.6 ms, worst 50.7 ms (update 3.6 ms, render 10.0 ms, the rigs 3.4 ms)
  The carry change is in the bake request, not the frame: frame not re-measured for it.
Memory: body workers' wasm at 19 people 564 -> 364 MB, at 60 ~1,278 -> 531 MB; the page at 60 (Chrome's dump,
  after gc) 8.59 -> 7.67 GB, one run each, loose by ~0.4 GB
Main thread: the rig step no longer makes street matrices nobody reads (bit-identical); its saving not timed on a
  quiet machine (the Node bench is 3-10x slower under load)
Per preset: Quality.humanPool low 2, medium 2, high 3, ultra 4 (kept; 3 best of 2/3/4 at 30 people here)
Bench flight: not run (the playground is Adam's; the game's flight has no Adam crowd yet)
Not measured: the frame on 60 Hz and 120 Hz screens; Low and Medium hardware; the rig's time saved on a quiet machine
```

## 13 Dec 2026, later: the name, six levels, sharing, Rust

Kobina: "If 8 LODs is too much let's reduce it to 6 or 5. Also at some LODS I believe body can be shared/referenced
or instanced to save memory. rust/wasm ftom Ts is very important to me. Migrste all we can. New name is Adam no more
digiman".

### The name

The old names are gone from the code, the docs, the ignore rules and CLAUDE.md. In Kobina's own quoted words the old
name is written `[Adam]`. Two names were stored in the browser, and both are moved over without losing anything:
- the reference pictures' IndexedDB store (`digiman-ref-images` to `adam-ref-images`, copied over and checked on first
  open, then the old one deleted: refImages.ts `moveOldStore`);
- the Adam dock's panel order (`digiman/...` scopes read as `adam/...`: Panel.tsx `decodeOrders`).
The ignore rules for Adam's check shots still pointed at `docs/clay-human/phase-*/shots`, a folder renamed to
`docs/adam`: fixed, so those shots stay out of git. Left as they are: the byte copies of originals kept under
`tools/human/bespoke/originals-*` (backups, not code).

### Six levels

Of the eight, L3 and L4 drew the same mesh (middle), as did L5 and L6 (far). They only differed in how often they
posed, their skinning, their jewellery and the shoes' level. Now there is one level per mesh:

| Level | Mesh | Lower part |
|---|---|---|
| L0 | editor | none |
| L1 | close | none |
| L2 | near | none |
| L3 | middle | under 60 px: 12 poses a second, street skinning, no jewellery, far shoes |
| L4 | far | under 18 px: 5 poses a second |
| L5 | hidden | none |

- **Within a level.** The lower part changes inside the level, with no switch of body. Its line has the same room and
  the same 0.4 s hold as a level's.
- **Shoes.** Their level is now part of each level (`Rung.shoe`); `SHOE_LEVEL_AT` is gone.
- **Caps.** Merged levels add their caps: Low 0/0/4/52/520, Medium 0/2/8/104/800, High 1/6/16/160/1300, Ultra
  2/8/24/220/1900.
- **The flagman.** `flagmanFinest` (1, 2) means the same as before.
- **Checked:** the old and new ladders side by side in Node, on 60 walkers over 4,000 frames, uncapped
  (scratch lad6/eq.ts). Every person-frame got the same body, pose rate, skinning, jewellery, shadow, shoes and drawn:
  240,000 checked, 0 different. The first try differed in 8,715, because the lower part had no hold and took no room
  from below; both fixed.
- **Frame** (probe.mjs, pool 4, uncapped, one run each, machine loaded):

  | People | Before (eight) | After (six) |
  |---|---|---|
  | 60 | p50 15.45, p99 36.95, worst 51.1 | p50 16.92, p99 36.38, worst 37.6 |
  | 19 | p50 6.51, p99 12.89 | p50 8.24, p99 28.53 |

  The two runs caught the crowd in different places, since walkers move while people are made. At 19, the after run
  had 6 people at L1 (posed every frame) against 5, and 2.0 M triangles against 1.48 M. The per-frame code is the same
  by the check above, so these differences are the crowd's, not the change's. A like-for-like frame needs a paused
  crowd, which the probe cannot set yet.

### Clothes fitted ahead for the levels either side alone (spawn.ts warmAround, fitter.ts hold/restore/keepLevels)

Each person's clothes were fitted at every level up front: on dress, the clothes' worker fitted the four other levels
(worker.ts 'warm') so that any later switch was a cache hit, and kept every level's garments made ready for good. At 60
people (replayed: `clothesmem.mjs --rec=<recording> --against=c60base`, the browser's requests recorded at 60, pool 4)
that warm held 138–160 MB of each worker's 316–334 MB.

- **Now.** A person warms only the levels either side of the one shown: on dress, and again after each switch's fit,
  for the new level. Levels further away are let go (`keep`); the worker's store and the fits' cache make them again if
  the person comes back that way. A person never switches two levels at once (ladder.ts), so the next switch is always
  to a warmed level.
- **Order.** A warm may now come after a switch's fit. The fitter holds the fit being posed through the warm's own
  fits (`hold`/`restore`), and the store's eviction passes its garments by.
- **Checked.** Both recordings replayed in Node against the answers saved before the change: the old requests on the
  new code, and the requests as the page now asks them (`scratch around.py`: dress warm cut to the neighbours, a warm
  after every refit). 748 fit and pose answers, 0 differ.
- **Memory (replay, 60 people, 4 workers).** 1306.5 -> 978.6 MB (-328 MB, -25%); a person 17-18 -> 12-13 MB.
- **Memory (browser, 60 people on the ladder, pool 4; memdump.mjs --gc).** The clothes workers' wasm 1452.9 ->
  1073.2 MB (-380 MB, -26%; each worker 342-379 -> 258-274). All wasm 1984 -> 1604 MB. No page errors. Ready
  119 -> 97 s, but the machine was loaded by two agents compiling Rust during the after run, so the times are not
  comparable.
- **Worker time (replay).** The whole recording took 19.6 s before and 27.9 s after, summed over the workers: every
  switch now asks for one more warm. Mostly cache hits; the rest are the fits the old warm made up front.

### Look check: the six levels and the clothes switches (tools/human/scale/levelshots.mjs)

How it was shot: four people in the playground, the follow camera taking each one out to 2.5, 5, 9, 16, 30, 60, 90,
150 and 260 m and back again. Each was shot whole at every stop (64 shots, enlarged pixel for pixel, sheets in
scratch). Levels seen, both ways: L0, L1, L2, L3, L3's lower part, L4.

**Right**
- Clothes, shoes and body are there at every stop after every switch, out and back, with no missing garment.
- No clothes from the wrong level on a body.
- Page errors 0, warnings 0.

**Wrong, and already so before this change** (the fits and poses are the same bit for bit, and the level picked is
the same every frame):
- **L3, hair:** a head of twists or braids reads as bald, with a light brown top, at 30-60 px tall. The middle level
  draws the scalp map only (hair/lod.ts HAIR_AT), and its hair colour hardly shows on the skin.
- **L2 and L3, a print in the wrong places:** one woman's black tank top with pink side panels shows pink blotches
  across the front. They are not there at L0 or L1. It looks like the garment's coarser levels' UVs or atlas.
- **L3, shirt hems:** a shirt's hem over trousers is jagged, a stair step at the hip.

**Not checked**
- The 260 m stop is past the playground camera's reach, so the frames are empty.
- L4's lower part (under 18 px) was not reached.

### The body worker's finish in Rust (wasm/accra-human/src/finish.rs, src/human/finishWasm.ts)

The work the body worker does after each pose, ported from TypeScript (finish.ts) to Rust by a helper agent and
checked here:
- the placed shoes' press (shoe.ts shoeMaps/pressFeet/footHide and all under them);
- the base layer's shape (baseLayer.ts shapeOver, BaseLayerShape);
- the bounds.

How it was made the same, bit for bit:
- V8's Math.hypot method, reproduced;
- f32 rounding where TS stores into a Float32Array;
- Map and Set insertion order;
- JS min, max and NaN rules.

How it runs:
- worker.ts runs it by default.
- `?finish=ts` (SpawnOptions.finishTs, the 'finish' request's `ts`) keeps finish.ts for an A/B.
- The crate grew by 68.9 KB (1,296,253 -> 1,365,165 bytes).

**Checked**
- **The agent's replays** (two browser recordings, every pose finished by both): 70,942 poses with 12 shoe models
  and 58,890 with the other 5 (boots, heels, crocs, slides, derbies, barefoot). 0 differ. Set-ups no recording gave
  (a layer not outside, a layer with no shoes, shoes with no layer, neither): 320 poses each, 0 differ.
- **Mine, the repo's own build** (`npm run wasm -- human`), recording 2 at every other pose: 29,444 poses, 0 differ.
  In-line ms: TS 1.85, Rust 0.83.
- **Browser, 19 people on the ladder, pool 4.** Workers' own times over 20 s once ready, Rust and TS taken in turn,
  twice each:

  | | finish p50 | finish p90 | whole pose p50 | poses in 20 s |
  |---|---|---|---|---|
  | TS | 2.21 / 2.23 ms | 4.30 / 4.63 | 3.89 / 4.08 ms | 10,916 / 11,156 |
  | Rust | 1.17 / 1.15 ms | 2.51 / 2.34 | 2.94 / 2.79 ms | 11,485 / 11,582 |

  0 page errors. The finish runs in the body worker, so the main thread's frame does not change. A pose comes back
  about 1 ms sooner, and each worker has that much more room.

### Each person's rig stepped in Rust (wasm/accra-rig, src/human/rig/wasm.ts)

What was ported, from TypeScript to a new crate, by a helper agent and checked here: Adam's HumanRig.update and all it
runs each step:
- clips and retarget, in clips.rs;
- IK, limits and heel, in ik.rs;
- the look, in look.rs;
- the face's visemes;
- npc/pose.ts and editor/rig/skeleton.ts, in pose.rs.

How it is made the same, bit for bit:
- sin, cos, atan2, asin and acos are the page's own Math functions, called from wasm. V8's are fdlibm built with
  fused multiply-adds, so a Rust copy could only match one kind of CPU.
- They are memoised by the input's bits, which is exact.
- hypot, round, min and max are V8's own methods, reproduced.

How it runs:
- One RigBatch per kit (HumanKit.rigBatch). Each person is a slot in it.
- spawn.ts steps it with `heeled`, so streetMatrices(info.street, withHeel(pose, heel)) is made in the same call.
- `?rig=ts` (SpawnOptions.rigTs) keeps controller.ts for an A/B.
- The module is 105 KB. tools/build-wasm.mjs has one line for it: `rig`. The file's other changes belong to other
  sessions.

Left in TypeScript, once a person or a page: limitsAt, decoding the clips' frames, the controls table, the face's
channel names, headMatrix and faceTick.

**Checked**
- **The agent's harness** (TS HumanRig and the Rust rig side by side, every output compared bit for bit each frame:
  root, street, heeled, pose, face, anim.state): seeds 1, 2, 3 and 11, 96 and 72 people x 2,000 frames, 455,210
  person-steps, 355 M numbers, 0 differ. Bodies: 72 real ones plus 24 edge cases. Out of view: a root-only step
  every 4th frame, as spawn.ts does.
- **Mine, seed 7**, 96 x 2,000: 123,675 person-steps, 96.3 M numbers, 0 differ.
- **Never reached by the harness:** a few degenerate IK branches (ported line for line but unproved). A NaN dt is
  not bit-identical.
- **Node, 60 people**, µs a person-step, TS -> Rust:
  - seen: 192.6 -> 13.7 (x14);
  - root only: 54.1 -> 2.5 (x21).
- **Chrome itself** (rigpage.mjs in scratch): on the street-life page, each of 19 people's own body, limits and heel
  stance (all 19 had one) and the kit's clips. A TS HumanRig and a slot of the page's Rust batch, stepped side by
  side with clip changes, visemes, the look and root-only steps. spawn.ts's heeled street matrices, the root and
  the face compared every step: 22,515 steps, 12.0 M numbers, 0 differ. All 19 of the page's people were on the
  Rust rig.
- **Browser, 60 people, ladder, pool 4.** Rust and TS taken in turn, twice each, 480 frames after 8 s.
  The machine was loaded by other sessions (load average 17 to 18), so the numbers are noisy.

  | | main thread update p50 | the rigs, a frame | frame p50 | errors |
  |---|---|---|---|---|
  | TS | 5.28 / 2.94 ms | 2.86 / 1.46 ms | 45.97 / 14.72 ms | 0 |
  | Rust | 1.02 / 1.05 ms | 0.74 / 0.28 ms | 14.34 / 14.61 ms | 0 |

  The first TS run's frames were slowed by the load (its render 36 ms). Like for like, the second pair shows the
  update going 2.94 -> 1.05 ms of the 8.3 ms a frame at 120 Hz.
- **Look, with the Rust finish and the Rust rig** (levelshots.mjs, 4 people, 2.5 m to 260 m and back, 64 shots,
  0 errors, 0 warnings).
  - The four 2.5 m shots, looked at full size: every walk's pose is right; shoes are on the feet (high-tops,
    skate shoes, derbies, flats), shadows meet the soles, and no hand, wrist or foot is bent.
  - Every level, out and back: clothes and shoes are there at each stop.
  - The defects noted before are there unchanged (bald-looking hair at L3, the tank top's pink blotches at L2 and
    L3, jagged hems at L3); no new one.

### What is left on the page's main thread at 60 people (profile, both ports in)

probe.mjs --profile: 60 people, pool 4, 45 s, machine load 11 to 17. The rig's functions (posePerson, turnOf,
poseMatrices, poseTurns: 2.7 s of 34 s before) are gone from the top 30. Frame p50 13.6 ms, update 1.0 ms, render
10.8 ms, 958 draw calls.

The rest, biggest first, in ms of the 45 s:
- **The draws:** uniform uploads (1fv 2,534, 3fv 2,326, Matrix4fv 1,150, 4fv 540, Matrix3fv 420) and
  renderBufferDirect 2,495, plus three's per-object work (refreshMaterialUniforms, getProgram, getParameters,
  projectObject). This is the far crowd's draws: about 16 a person. The shared, instanced body at L3 and L4
  (ADR-0014: Adam's street variants, GPU-skinned from a clip texture) is what takes it away. It needs GPU skinning
  in Adam's figure, which it does not have.
- **Geometry sends:** upload 1,520, bufferSubData 1,484, flatten 1,127, copyArray 344 (three).
- **Adam's own loops left in TypeScript on the page:**
  - drawPosed (figure.ts) 1,015;
  - wrinkleField 964: the page's fallback in view.ts wrinkleOf, which runs when the clothes worker's answer has no
    wrinkle of the right length (live cloth garments, and the poses either side of a level switch). Not yet
    counted per case;
  - placed.ts place 398.
- **Their TypeScript in the workers:** the clothes worker's vertexNormals, toRender and wrinkleField, layerForm and
  hair. Not profiled here (this profile is the page's thread).

## 13 Dec 2026, later still: "Remaining Ts then gpu skinning"

### The clothes worker's loops in Rust (wasm/accra-human/src/clothrender.rs; fitter.ts, worker.ts)

cloth.ts `vertexNormals` and `toRender`, and look/wrinkleField.ts `wrinkleRest` and `wrinkleField`, ported bit for bit
(V8's fdlibm `hypot`, JS `Math.min`/`max` NaN and ±0 rules, a read past the end NaN, each store rounded to f32), and
three's `computeBoundingSphere` with them so the page no longer walks each posed garment for its bounds
(view.ts place takes the worker's sphere). Fitter.pose runs the pose, the normals and the render copy in one call
(`WardrobeGarment.pose_render`); the wrinkle rest is a `WrinkleRest` kept a fit. `?clothes=ts` keeps the TypeScript.

Proof (tools/human/scale/clothesmem.mjs):
- replay of the 60-around recording against its TypeScript answers: 748 answers, 0 differ; 327 garment wrinkles,
  1,537,404 numbers, 0 differ;
- `--cross=40` (each slot's last fit posed on 40 recorded poses both ways): 60-around 2,400 poses, 4,360 wrinkles,
  38,861,640 numbers, 0 differ; clothes-rec-19 273 poses, 507 spheres equal to three's, 507 wrinkles, 8,085,663
  numbers, 0 differ.
- time, the order swapped each pose: pose 1.999 → 1.772 ms a person, wrinkles 0.060 → 0.044 ms a garment.

`expressions.ts` shapeWeights' Set and Map now made once per ExprInfo (a WeakMap), not each frame.

### GPU skinning at the street's levels (src/human/gpuSkin.ts; figure.ts, view.ts, shoes/placed.ts, spawn.ts)

At a rung whose skin is the street's (L3's lower part and L4), with no switch on its way, no live cloth and no held
poses, a person is no longer posed in its workers. Its body, base layer and garments keep their **street rest** in
their buffers, with the street skin's four bones and weights a vertex (`Topology.skin`, a finger folded into its
hand; one shared attribute for everyone), and three.js's own skinning moves them by the pose's 18 street matrices,
written into one 12 × 12 float texture a person (`StreetPalette`, a `THREE.Skeleton` whose `update` does nothing;
`skinMesh` flips a plain mesh to skinned, detached bind, identity). The worker's pose, the clothes worker's pose and
the 505 KB of the body's positions and normals each pose are gone at those levels.

What it needs, and where it comes from:
- **The street rest** (body worker, new `streetRest` request: the street bake's render positions and normals, read
  where `bake_street` leaves them). The page keeps the body's own rest (the editor's pose), which is not the rest the
  street matrices move: my first build used it and showed everyone with arms out and feet beside their shoes. Asked
  once on entering, written into the existing buffers, not kept.
- **The face's expressions** are added in the body's rest; with the buffers at the street rest, `uPosed` is 1 and
  `uPoseHead` the head's map from the body's rest to the street rest (`headMatrix` of identity street matrices), so
  the offsets land where the worker's pose puts them, before the skinning.
- **The garments' skinned rest** (clothes worker, new `skinned` request: `Fitter.skinned(2)`), once a fit; placed
  glasses on their one bone.
- **The shoes** by the street skeleton's feet (`PlacedShoes.placeStreet`: `footMaps`, no press; the feet stay hidden
  as last pressed). The workers' poses carry them by the full rig's foot, which stands up to 2 cm aside in a run.
- **Things carried by bones** (jewellery, a held thing) are told each GPU pose with its street matrices.
- **Programs**: the skinned variants are other programs (the far level's colour a vertex and each garment's maps
  are each their own): 40 against 23 in the playground. Before a person's first switch at a level and fit, its meshes
  are compiled skinned with `compileAsync` (parallel compile, polled) and the switch waits until they are ready, so
  no frame waits on a compile (`HumanKit.drawnBy(renderer, scene, camera)`; the playground calls it). Measured: 0
  programs made during 900 frames of forced switching.
- Any worker pose (a switch, a wake, the live cloth) takes everything off the GPU again (drawPosed, place).

`Quality.humanGpuSkin` (true on all four presets), `SpawnOptions.gpuSkin`, `?gpuskin=0|1` in the playground.

Proof of the maths (tools/human/scale/gpuskincheck.mjs, 9 people, 27 recorded poses, the street rest skinned in JS as
the shader does, against the workers' answers): positions the same to 0.3 µm everywhere (body, clothes, far and
middle levels). Normals are the rest's turned by the bones, not made again from the posed triangles: body 0.01° /
3.78° / 144° (p50 / p99 / max), clothes 0.22° / 18.5° / 64°, far level 0.17° / 9.35° / 41°, middle 0.01° / 7.24° /
72°.

Look (tools: the scratch cmp.mjs; everyone frozen, each view shot skinned on the GPU, then every person posed by the
workers from the very same street matrices and shot again):
- the ring: four sides at 9 m, from above at 12 m, low at 0.3 m, and from 30 m where L4 is drawn; 19 people at L4.
- what differs: edges under a pixel all round; shading on some clothes' faces (a skirt's soft fold highlight is
  flatter on the GPU, a red shirt's front a touch lighter); shoes 1 to 2 cm from where the workers put them (the
  street foot, above). At 30 m: 25 pixels over 96 of 3.7 million.
- nothing broken: no one in a wrong pose, no skin through clothes, no shoe off a foot, no hole.
- the first build's fault (above) was found by this look, not by the maths proof, which skinned the right rest.

Two faults found after the first look and fixed (both in figure.ts; the first look above was at L4 only):
- **L3's lower part drew no bodies.** Its middle level's skin program asked for 18 vertex inputs (the four skin
  attributes on top of the live cloth's four slopes and the rest); a GPU has 16, so the program did not link and
  nothing was drawn. The live cloth's slopes are left out of the skinned variant (`#ifndef USE_SKINNING`): a person
  skinned on the GPU has no live cloth, so they weigh 0 there anyway.
- **The body's skin material had no texture unit left for the bone texture.** It binds sixteen samplers (shadow map,
  wet, expressions, eight skin maps, wrinkles, scalp map, env map, dfgLUT), the most three gives a program; the bone
  texture made seventeen, so the last (dfgLUT, the env light's lookup) was not bound, and three warned on every draw
  (97,847 warnings in one 900-frame run: the console calls alone cost the page 0.75 ms a frame). That one material
  now reads the 18 street bones as a uniform array (`STREET_BONES_GLSL`, 54 vec4, the street matrices as they come);
  the others and the shadow pass keep three's bone texture. Checked: every skinned material at L3 and L4 has 16
  samplers or fewer; no warning in any run since.

A test trap, for whoever compares poses next: the playground moves its walkers itself, apart from `Human.update`;
freezing `update` and `see` is not enough, hold them too (`p.held`), or a walker moves between the two shots and
shows as a whole-person difference.

The ring again after both fixes (scratch cmp.mjs: everyone held, each view shot skinned on the GPU, then posed by the
workers from the same street matrices; difference ×4), both levels:
- **L3's lower part** (19 people, 18 on the GPU): pixels differing by more than 8 of 255: 3k to 22k a view of 3.7 M
  (by more than 96: 25 to 377); edges under a pixel, faint shading on clothes, shoe edges.
- **L4** (19, 18 on the GPU): 5k to 59k over 8 (86 to 2,031 over 96): the same, and flatter shading on some
  garments seen close (a skirt's soft fold highlight and darker side are lost: the normals turned from the rest, not
  made again from the posed triangles).
- nothing broken in either: no one in a wrong pose, no skin through clothes, no shoe off a foot, no hole, shadows the
  same.

Perf: GPU skinning at the street's levels
Scales with: the people at L3's lower part and L4 (the ladder's caps); a texture of 2.3 KB and a uniform array of
  864 B a person, sent once a pose
Frame, before -> after (`?gpuskin=0` -> `1`, uncapped interval, 900 frames twice each, M3 Pro, 1280 × 720, High,
  machine load 4 to 7 from other sessions; scratch l3perf.mjs, the camera on the crowd):
  19 at L3's lower part (14-15 on the GPU): p50 2.57 / 2.61 -> 2.48 / 2.44 ms, p99 4.13 / 4.86 -> 3.45 / 3.48;
    the render call 2.16 / 2.20 -> 2.10 / 2.05; GPU time 0.47 -> 0.47 (timer queries)
  19 at L4 (all on the GPU): p50 1.93 -> 1.41 ms, p99 3.58 -> 2.08; render call 1.38 -> 1.06; GPU time 0.58 -> 0.38
  forced switching (caps 0/0/0/4/200): 4 switches in 900 frames at 2.2 ms each on the page, 0 programs made in the
    window; a GPU pose 0.02 ms median, 0.8 at the 99th; frames p50 1.61 -> 1.53, worst 6.5 -> 5.6
Workers a pose a person, at those levels: body 3.4 -> 0 ms, clothes 1.9 -> 0 ms
Programs: 23-25 -> 39-42 (the skinned variants, made ahead with compileAsync before a person's first switch)
Heap: noisy run to run (243-411 on, 251-524 off); geometry sent a frame at those levels: 0
Per preset: Quality.humanGpuSkin true on all four; it costs nothing when off (no texture, no uniform, no program)
Bench flight: not run (the people are not in the game's flight yet)
Not measured: other GPUs and browsers (the 16-sampler limit is the common one, so it holds there); the shadow
  pass's skinned depth program is likely the shoes' own (they are skinned and cast shadows), not proved; the earlier
  numbers in this section from before the fixes are void (L3's people were not drawn)

Open: the switch's 2.2 ms on the page could go to the body worker (the layer's shape over the street rest is its
`form` work already).

### The remaining TypeScript: live cloth and hair in Rust, wired (two background agents, proofs re-run by me)

- **Live cloth** (`wasm/accra-live`, 3,780 lines, `src/human/wardrobe/runtime/liveWasm.ts`): live.ts ported bit for
  bit. The agent's proof replayed a 300 s recording of every message to the 8 cloth workers through live.ts and
  through the crate: 69,675 requests, 1,008,520,542 floats, 0 differ, and 10 kinds of input the playground never
  sends, 0 differ. I re-ran its first 12,000 messages on the build `npm run wasm -- live` makes (the same bytes as the
  proved one): 146,022,840 floats, 0 differ.
  Wired: liveWorker.ts steps the crate (messages that come before the kernel is loaded wait, in order; if it fails to
  load, live.ts steps it and says so once); `?live=ts` keeps live.ts (liveCloth.ts `liveClothInTs`). The worker now
  also works out each live garment's wrinkle field on the frame (clothrender.rs's code) and sends it, so the page no
  longer works it out for live frames (view.ts placeLive passes it to wrinkleOf). Checked in Chrome against the
  page's own wrinkleField.ts on the same frames: 952 frames, 13,527,078 numbers, 0 differ.
  Times in Node (one worker, medians): setup 468-1,102 -> 119-210 ms, a step 4.1-9.6 -> 3.7-8.0 ms (sequential float
  work V8 already runs near native), a pose 0.67-0.97 -> 0.30-0.47 ms; a wrinkle field 0.31 ms on the page -> 0.24
  in the worker.
- **Hair** (`wasm/accra-hair`, ~900 lines, `src/human/hair/fitWasm.ts`): fit.ts SkinIndex and its bind, grow.ts
  restOf and onTheSkin, place.ts nearAnchors. The agent's proof: every call of a 150 s recording (563 binds, 258
  restOf, 258 nearAnchors), 269,431,593 numbers, 0 differ; Node's TypeScript checked against the browser's own hashes
  (4,363, 0 differ). I re-ran the whole proof on the build `npm run wasm -- hair` makes: 0 of 269,431,593 differ.
  Wired: grow.ts binds by the crate; `?hair=ts` keeps fit.ts (runtime.ts `hairInTs`; an init's `ts`).
  Times in Node: restOf 201 -> 33 ms, a head's bind and onTheSkin 376 -> 83 ms, a face's 20.7 -> 5.1, nearAnchors
  10.5 -> 5.3.
  His hair project (src/hair/vendor) stays his TypeScript, as the rule says; placeHair (4.2 s over 629 recorded
  placings) is the next piece if wanted. The agent found 212 of 264 grows identical to an earlier grow of the same
  person (level switches): a cache per person in grow.ts would skip them; not built.
- In Chrome (threadprof.mjs, 19 people, 20 s, one run each way, so rough: the body workers on the same code moved
  78.5 -> 60.7 s between the runs): live cloth workers busy 18.3 s -> 11.9 s, hair workers 22.4 -> 15.4 s; no page
  error either way. Close shots at L0 both ways: hair and live cloth draw the same; a shirt's hem shows the waistband
  through it in both (there before).
- tools/build-wasm.mjs builds them (`live`, `hair`; sixteen crates now).

## 13 Dec 2026, last: the shared far body ("yes keep it on, then do the shared far body")

GPU skinning stays on (Quality.humanGpuSkin true on all four presets, as it was). Then Kobina's "at some LODS I
believe body can be shared/referenced or instances to save memory", at the far level (L4).

### What it is (src/human/farBody.ts; figure.ts, spawn.ts, gpuSkin.ts, worker.ts, farbody.rs)

- **The fit, measured first** (scratch farfit.mjs, 19 people, seed 7): each person's far rest (the 217 vertices the
  far level draws, on the street rest) against its variant's (ADR-0014's, archetypes.json) scaled about the feet. Scale
  alone: p95 median 6.5 mm, the worst vertex 21.5 mm (0.44 px at the far level's tallest, 35 px for 1.7 m). Adding
  Clay's build (the archetypes' shape slopes) gave nothing more, so scale alone.
- **In Rust** (wasm/accra-human/src/farbody.rs): `far_fit` (least squares scale about the origin, then the median, p95
  and farthest distance) and `far_normals` (levels.rs own_normals over the far triangles). The body worker's new
  'farFit' asks: the person's far rest and each variant's (made once a worker, kept), the best by p95, its rest and
  normals sent back.
- **Asleep at far**: a person at the far level `humanSharedFar` seconds (settled: no switch, no worker pose, no live
  cloth, GPU skinned, not wet or dirty) is drawn by a stand-in and lets its own body go:
  - the stand-in: the variant's far rest, one copy for everyone of that variant (six shapes for the 19), scaled in
    the vertex stage by its bind matrix (skinMesh takes a bind now), skinned by the person's own street palette (the
    one its clothes are skinned by: nothing more a pose); its own paint (the far colour at its 217 vertices) and its
    own far triangles as drawn (the outfit's hides out);
  - its base layer where the far level draws it (every one of the 19 does: 44 to 67 triangles): the layer's far
    triangles, Adam's shape's offset from the skin (BaseLayerShape over the street rest, less that rest) laid on the
    variant's rest, its normals and hem field, drawn with baseLayerMaterial and patchBaseLayer as they are (one
    material a cut and band). The layer's wet and dirt patches read their tables by vertex id, which a compact mesh
    cannot give, so a wet or dirty person is not stood in for;
  - let go: its buffers on the GPU (the figure's geometry, 21,049 render vertices, its levels' and its layer's; the
    channels shared with others kept, as dropGeometry keeps them); its Human in the body's worker and its fits in the
    clothes' ('drop');
  - kept: its arrays on the page (rest, fields, the layer's shape), its expressions' table on the GPU, its clothes
    (GPU skinned as before), shoes, jewellery, hair (no hair is drawn at L4: checked, 0 of 19), rig.
  - The face at far is at rest under the stand-in (no expressions): under a tenth of a pixel there.
- **Woken** when the ladder asks for any other level: its workers loaded and baked again (off the page), then switched
  as any person is, its buffers sent again at the switch's first draw; the stand-in drawn until that switch is shown.
- **Reshaped once, on the numbers.** The first build let everything go, the page's arrays and the expressions' table
  too: a wake then remade them on the main thread (setTopology 7 to 11 ms, setBase 14 to 24 ms, 22 to 39 ms a person,
  frames up to 23 ms and one 57 ms long task while 19 woke). Keeping the arrays and the table (sending the table back
  alone cost 15 to 20 ms a person on ANGLE Metal, in whatever frame it went) makes the page's part of a wake nothing.
- Fixed on the way: bodySkin's shared skin channels (one copy a skin for everyone) were not banked, so one person's
  geometry disposed freed a GL buffer the others draw with (figure.ts gpuSkin banks them now).
- `Quality.humanSharedFar` (seconds; 0 never): 2 on all four presets. Needs humanGpuSkin. The playground reads it
  (`?sharedfar=<s>` over it). The game itself does not spawn Adam's people with these options yet.

### Checks

- Sleep and wake, 19 people at L4 (farcheck): 18 of 19 asleep in 3 s (the 19th out of view, not GPU skinned); six
  variant shapes; the farthest vertex 11.0 mm (p95 4.1 to 8.4 mm); all woken to L3 and asleep again after; no warning
  or error.
- Same pose two ways (tools/human/scale/farcheck.mjs --what=look; the update held so the palette is the same; 12 views:
  four sides, above, low, four close at 2 m, one below, far): pixels apart by more than 24/255 0.03 % (far) to 0.39 %
  (close at 2 m, which play never shows at L4), every one a thin line along a silhouette (the variant's shape a few mm
  off its own). Looked at full size: no holes, no skin through clothes, the base layer where it was, colours the
  same. Seen in both columns alike: a white triangle at one man's crotch in the 2 m close-up (the far level's own,
  not the stand-in's). Sheets: .cache/human-scale/far/sheet-0..2.jpg.
- Woken against never asleep (--what=wake, a control taken after a stay at far; what changes by itself over 6 s left
  out, a walker's layer at L3): 19 of 19 the same in every body channel but position and normal (the GPU's), the rest,
  the expressions' table, the index, the layer, the materials, the hair's paint.
- The stand-in casts no shadow, even in the frames between a nearer level asked and shown (applyStep): the far level
  casts none, and cast there it built shadow programs of its own on first use.

### Perf (M3 Pro, Chromium uncapped, 1280 x 720 at 2x unless said, playground 19 people, seed 7, pool 4)

- Memory (memdump --gc, 19 and 1 people at L4, sleeping 0 against 2; a far person = (19 - 1) / 18):
  all processes 2,963 -> 2,810 MB at 19 (-153 MB); a far person 79.6 -> 71.3 MB (-8.4 MB, -10.5 %): renderer 56.5 ->
  50.4 (the body workers' wasm 795.7 -> 702.3 MB at 19), GPU process 22.5 -> 20.0. The first build (all let go) saved
  17.5 MB a person (2,988 -> 2,641 MB) but stalled the page 22 to 39 ms a wake.
- Frames at L4, 19 asleep against none (900 frames x 3 runs each, 1x): median 2.0-2.1 -> 1.5-1.8 ms, 99th 3.2-3.3 ->
  3.1-3.3 ms; the render's GPU time by timer queries around the render call: median 1.2-1.6 -> 1.0-1.2, 99th 2.4 ->
  2.4-2.5 ms; draws 143 both. Nothing sent to the GPU a frame either way.
- Sleeping: frames while 17-19 fell asleep median 2.8-3.1 ms, worst 3.8-4.8 ms, no long task. A sleep 31 ms median in
  the worker (the first 788 ms: the variants' rests made once a worker).
- Waking all 19 at once (a level cap changed, the worst case: a camera cut): each wake 57-451 ms in the workers, the
  page's part nothing; frames while they woke worst 5.6-5.8 ms (farcheck) and, over two later rounds, worst 10.6 /
  10.9 ms against 10.9 / 12.4 ms never asleep; none over 16.7.
- **Not fixed, before this change too**: the first switch to L3 after the page loads builds 16 programs on first use
  (shadow-depth and physical ones the switch's warm (warmGpu, compileAsync) does not make), and the frame waits on
  them: worst frame 74 / 109 / 91 ms never asleep, 107-148 ms with sleeping (the same 16 programs and one more depth
  variant; asleep, the shadow ones are first needed at the switch frame instead of the frame the level is asked, so
  they pile into one frame). Keeping the GPU buffers asleep changed nothing (108-122 ms). The cure for both is the
  programs made before a first switch, the shadow pass's included.

```
Perf: the shared far body (Quality.humanSharedFar)
Scales with: people at the far level settled 2 s (no cap of its own: the ladder's caps); one shape a variant (six)
Frame, before -> after (uncapped interval, median of 3 x 900 frames, M3 Pro, 1280x720 at 1x, playground, 19 at L4):
  19 at L4: 2.0-2.1 -> 1.5-1.8 ms p50, 3.2-3.3 -> 3.1-3.3 ms p99
  19 woken at once (later rounds): worst 10.9 / 12.4 -> 10.6 / 10.9 ms; none over 16.7
  first switch to L3 after load (cold programs, before too): worst 74-109 -> 107-148 ms  <- told to Kobina
Draws / triangles / GPU MB / heap MB: 143 -> 143 / 79-82k -> 77-80k / GPU process 22.5 -> 20.0 MB a far person / page held 9.8 MB a person both
Memory a far person (all processes): 79.6 -> 71.3 MB (-8.4); 19 at L4: 2,963 -> 2,810 MB
Main thread: a sleep ~0, a wake ~0 (was 22-39 ms in the first build)   Worker: a sleep 31 ms median, a wake 57-451 ms
Per preset: low 2 s, medium 2 s, high 2 s, ultra 2 s (needs humanGpuSkin, on at all four); 0 = off, costs nothing
Bench flight: not run (the game does not spawn Adam's people with these options yet)
Not measured: other GPUs than the M3 Pro; the game itself; 60 people (19 only)
```

## Programs made before a first switch (13 Dec 2026)

Kobina: "fix the warm-up next and work on the rest of the plan".

The first switch to L3 after load drew with programs nobody had used yet, and three waits on the GPU process at a
program's first use (the link's log, then its uniforms): worst frames 74-148 ms uncapped, 66.7-83.3 ms at 60 Hz (four
or five frames lost). What was cold, found by wrapping the GL calls that wait and naming each program's mesh:

- the shadow pass's every program: L4 casts none, and three's compileAsync never makes the shadow pass's depth
  materials (the body's and its base layer's own, three's own default one set for each garment, shoe and hair piece);
- the main pass's programs of the level as the switch's first pose draws it, posed on the CPU (at L4 everyone is
  skinned on the GPU, so the CPU-posed body and garments had not drawn since load).

What is built (Adam: `src/human/warmPrograms.ts`, new; `spawn.ts`, `figure.ts`):

- `ProgramWarmer`, one a kit. `Human.refitAt` asks it for the level coming (`warmLevel`) while its workers fit the
  clothes and form the body, and the switch is shown only once the warm is over (or after 3 s at most). It compiles
  stand-ins: meshes drawn by nothing that share each real mesh's geometry and material, skinned as each variant
  draws it (CPU-posed, and the GPU's palette where the level skins on the GPU). For the shadow pass it sets the depth
  material as three's shadow pass sets it (`WebGLShadowMap.getDepthMaterial`, three 0.186: the mesh's own
  `customDepthMaterial`, else a depth material with what the pass copies from the mesh's material: side by
  `shadowSide`, map, alpha map and test, clipping, displacement), compiled under a 1x1 render target as the pass draws
  into one (the key's colour space). The body's material at the level comes from `figure.bodyMaterialsAt(level)`,
  which is applyMaterials' own choice split out (`withParts`), not a copy.
- Spread over frames: a compile a material, at the frame's start (`warmer.tick()` from `Human.update`, before the
  frame's draws are sent), until 2 ms of the page are used (one compile at least). Then each program's first use
  (`getUniforms`, `getAttributes`) once all of them report linked, at a frame's start: a first use waits for all the
  GPU process was sent before it, so after a frame's draws it waited 4-33 ms and at a frame's start, capped, 0.1-0.3.
- A program is made once a session (three shares them by key), a material once a way (`done`: the pass, skinned or
  not, the vertex layout, a depth setting). The first build marked a shared depth stand-in done for its first mesh, a
  shoe skinned by its own skeleton, and never made the garments' unskinned one: the key now has the skinning and the
  vertex layout three's key reads.
- The person's shadow is cast from the frame the level is shown (`shadowNow`), not the frame it is asked: asked and
  still drawn at L4, it cast with programs not yet made.
- `SpawnOptions.warmSwitch` (default true), `?warm=0` in the playground: the old way, for the A/B.

### Perf (M3 Pro, Chromium, 1280 x 720 at 2x, playground 19 people, seed 7, pool 4; the first switch of all 19 to L3
after load, the worst case: one level cap changed)

- At 60 Hz (vsync, what a player sees), warm-up off -> on, interleaved:
  without the shared far body worst 66.7 / 83.3 -> 16.7 / 16.7 / 16.7 / 16.7 ms; with it (sharedfar 2) 83.3 / 83.3 ->
  16.7 / 16.7 / 16.7 ms (an earlier build with 8 meshes a compile: one frame of 33.3 ms, no program wait in it).
  No program waits in a frame with it on.
- Uncapped: worst 74-148 -> 23-37 ms. Uncapped, any call that waits does so behind a frame already sent (memory note:
  uncapped runs and waiting GL calls); what is left is the playground's kerb (below) and first uses at 20-30 ms each.
- The warm's own cost: page time 79-91 ms in all for the 19 first switches, over 220-250 frames; the longest a frame
  3.0-4.6 ms (one compile making a new program, once a session); after the first switch of a level nothing.
- Shadow timing, frame by frame through the switch (warmcheck.mjs): with it on, no person shown at L3 without its
  shadow and none at L4 with one, 0 of ~8,000 person-frames, with and without the shared far body; with it off, the
  people still drawn at L4 cast from the frame L3 was asked.
- Look: the crowd at L3 after the switch from the far body's 12 views, on and off (.cache/human-scale/warm/): the same
  materials and shadows. What the shots also show, both ways, and not from this: L3's garments seen at 2-5 m (the
  caps held everyone at L3) are coarse (a white top's back open to the skin, faceted hems): L3 is for 35-110 px.

Not made by the warm, left: the playground's kerb's shadow program. three made it in the first frame, before the sun
was set up (no lights in its key), and keeps it until another caster changes three's one default depth material's
state; once people's skinned shadows share that material, three makes the kerb's again with the lights, in the frame.
It is scenery, not a person (the game's warm.ts draws its scenery in every pass at load); 17-23 ms uncapped, no frame
lost at 60 Hz. Worth knowing for the game: every caster on three's default depth material is keyed again each time
the pass goes from a skinned caster to an unskinned one.

```
Perf: programs made before a first switch (warmPrograms.ts; SpawnOptions.warmSwitch, default on)
Scales with: the materials a level draws that the kit has not made yet (a session's first switch to each level); nothing after
Frame, before -> after (60 Hz vsync, worst frame of the first switch to L3 of 19 people, M3 Pro, 1280x720 at 2x, playground):
  never asleep: 66.7 / 83.3 -> 16.7 / 16.7 / 16.7 / 16.7 ms
  sharedfar 2: 83.3 / 83.3 -> 16.7 / 16.7 / 16.7 ms
  uncapped: 74-148 -> 23-37 ms
Draws / triangles / GPU MB / heap MB: unchanged (stand-ins draw nothing; a few depth materials and a 1x1 target)
Main thread: 79-91 ms in all over 220-250 frames for 19 people's first switches, at most 3.0-4.6 ms a frame; 0 after
Per preset: the same on all four (people's levels are the ladder's); off (?warm=0) costs nothing
Bench flight: not run (the game does not spawn Adam's people with these options yet)
Not measured: 120 Hz (a 4.6 ms frame of the warm's first compile sits in an 8.3 ms frame); other GPUs; without
KHR_parallel_shader_compile (each first use then waits for its compile, in the warm's frame); the game's scene (each
compile walks the scene for its lights: there a cost per compile, not measured)
```

Wrappers (game-forced): `HumanKit.drawnBy(renderer, scene, camera, into)` takes the target the game's main pass draws
into (its composer's: the program key's colour space), null the canvas.

## Fabric maps shared by everyone who wears them (13 Dec 2026)

Each person's garment view (`src/human/wardrobe/look/view.ts`) loaded its own copy of every fabric map and garment
map it drew: the same image decoded once a person and sent to the GPU once a person. Now one texture an image for the
whole kit (`takeMap` / `dropMap`, counted by the views that took it, let go 8 s after the last, so a person made again
soon does not load it again); a view still draws through clones of its own a repeat, which share the image and its one
copy on the GPU. A clone made the image count as changed in three (its `copy()`), which sent the image again for each
new clone; its version is put back after the clone, so each image is sent once.

Found on the way, and fixed: each person's street palette (the GPU skinning's bone texture, made this session) was
never disposed with its person: 19 textures left on the GPU each time a crowd of 19 at L4 was dropped (traced by every
GL texture's creation; `Human.dispose` now disposes it).

### Perf (M3 Pro, Chromium, the playground, 19 people, seed 7, pool 4; texmem.mjs groups every texture the people reach by its image and three's sampling key, as three keeps them on the GPU)

- At L2 (near caps): the fabrics' GPU copies 90.3 MB in 91 textures -> 50-56 MB in 51-57; the images held in the page
  for them 125 -> 35-48 MB; texture sends of 256 px and more 171 -> 154, fabric images sent 74 -> 54 (54 images).
- At L4 (far caps): fabrics on the GPU 56.2 MB in 68 -> 28.0 MB in 34; images in the page 226 -> 118 MB.
- Drop and remake (churn.mjs: seed 7, 8, 7 again, 15 s after each crowd is in): three's textures 146 -> 136 -> 146 at
  L4 (before the palette fix 146 -> 158 -> 187; with per-person maps 167 -> 191 -> 215); at L2 221 -> 221 -> 219.
- The frame: no change to draws, programs or the frame's work; the saving is at spawn (decodes and sends) and in
  memory. The page's time in fabric sends over a crowd's spawn 68.7 -> 63.7 ms uncapped (most of it each image's
  first send, decode included).

### Checked

- Every garment material's maps (image, repeat, offset, rotation, wrap, filters, anisotropy, colour space, flip,
  mips, channel) the same with per-person maps and shared, for every person in both runs: 19 of 19 at L4 (72 map
  references), 11 of 11 at L2 (63; the playground's crowd at L2 is not the same from run to run, 8 people differed).
- Drawn from their images: the crowd held still, a shot, a second shot, then every map on the people sent to the GPU
  again and a third: 0 pixels changed outside the stats box in the overview and three close views at L2.
- Shots (.cache/human-scale/share/): fabrics drawn (check shirt, denim, corduroy, prints). Seen in them and in the
  shots from before this change, not from it: a pink and black top with the grey layer under it through its front,
  hems cut jagged at L2 seen from 1.6 m (the caps hold everyone at L2 there).

## Maps by level: fabrics, shoes and jewellery drawn from small copies (13 Dec 2026)

The plan's "texture levels by distance". A person 35 to 200 px tall draws its fabrics and shoes through the smallest
mips of their maps, but the GPU held every map whole: 19 people at L4 held 139 MB of shoe maps (1024 px each) for a
few pixels of shoe. Now each level draws a copy made small once in the pack (`tools/human/wardrobe/mapLevels.mjs`,
sips/Lanczos), and the maps a level no longer draws are let go:

- fabrics (`look/view.ts`): L2 the 256 px copy, L3 and L4 the 128 px (`<fabric>/<px>/<kind>.jpg`, 198 entries, 1188
  copies, 15 + 5 MB on disk); `fabric.mjs` makes them with each new fabric.
- shoes (`shoes/placed.ts`): shoe level 1 (L2, L3 over 60 px) the 256 px copy, level 2 the 128 px, listed in each
  shoe.json's `levelMaps` (4.5 MB on disk; clogs and flip-flops have none, their maps are small); `lighten.mjs` makes
  them. A shoe's materials are made a map level (`takeMaps`/`dropMaps`, counted by its wearers, let go 8 s after the
  last) and swapped in once their maps are in.
- jewellery (`jewellery/placed.ts`): L1 and down the 256 px copies of the two packs' nine maps. Found on the way: the
  five earring pieces and four ring pieces point at the same nine 1024 px maps, but each piece loaded its own, and
  none was ever let go (19 textures of 1024 px held at L4 after one visit to L2, about 100 MB). Now one texture a
  file for every piece, counted by the materials that drew it.
- A level crossed draws what it drew until its own copy is in (no frame without a map, so no program changes); the
  same maps in each level's materials, so nothing compiles at a switch. A copy that fails to load: the map as made.
- One switch for all three: `MAP_LEVELS` (`src/human/wardrobe/mapLevels.ts`), the game's `Quality.humanMapLevels`
  (on at every preset), the playground's `?maplevels=0|1`.

Found and fixed on the way, a leak in three's shadow pass (`src/human/wardrobe/retire.ts`): every caster without a
depth material of its own is drawn with one depth material three shares, its map set from each caster's material,
but its map uniform is only set when the material has a map. So it keeps the last garment's map, and a texture Adam
disposed meanwhile was sent to the GPU again by the next caster drawn without a map (the ground, a kerb) and kept for
good. The crowd sent from L4 to L2 and back four times held 193, 196, 198, 201 textures at L4 (two or three 256 px
fabric copies more a round; 8 of 12 sent again by the shadow pass, traced by each upload's draw). Adam's textures
are now retired, not only disposed: disposed and their version put to 0, which three never sends (a stale uniform
binds nothing for that draw). After: 191, 191, 191, 191. Every texture Adam drops elsewhere has the same exposure
(hair, faces, prints): not changed yet.

### Perf (M3 Pro, Chromium, the playground, 19 people, seed 7, pool 4, same build, ?maplevels=0 -> 1)

GPU textures the people reach (texmem.mjs), and the page's time in texture sends of 256 px and more over the crowd's
coming in:

| level held | GPU, all | shoes | fabrics | sends at spawn |
|---|---|---|---|---|
| L2 | 621 -> 528 MB | 117 -> 9 MB | 44 -> 19 MB | 476 -> 245 ms |
| L3 | 337 -> 192 MB | 128 -> 8.5 MB | 28 -> 2.8 MB | 330 -> 32 ms |
| L4 | 310 -> 147 MB | 139 -> 2.4 MB | 30 -> 2.8 MB | 306 -> 0 ms |

(The playground's L2 crowd differs from run to run by up to about 30 MB of the total; shoes and fabrics are the
measure.)

```
Perf: maps by level (Quality.humanMapLevels, on at every preset; ?maplevels=0|1)
Scales with: the people near enough for a level, and the fabrics, shoes and jewels they wear; memory per person at
  L4 about 0.3 MB of shoe and fabric maps instead of 8.9 MB (19 people: 5.2 MB instead of 169 MB)
Frame (farframes6.mjs: 19 people woken from far and switched to L2, three rounds, off -> on):
  60 Hz vsync: every frame 16.7 ms in both, no frame over (two runs each)
  uncapped: median 3.0 -> 3.0 ms; worst 9-12 -> 8-12 ms in rounds 1-2 (round 0, the first wake: 23/40 -> 28/47,
    one frame, in both); p99 in rounds 1-2 5.9-7.6 -> 7.5-9.7 ms (the small copies sent as people come near: before,
    the full maps were already on the GPU)
Draws / triangles: unchanged. GPU MB: the table. Heap: the page's images at L4 125 -> 109 MB
Main thread: nothing a frame; at a level crossed, the new copies decoded and sent (a 256 px copy about 0.3 ms)
Bench flight: not run (the game does not spawn Adam's people with these options yet)
Not measured: 120 Hz; other GPUs; the switch's sends at 120 Hz (8.3 ms frames, p99 uncapped 9.7 ms); ImageBitmap
  decodes off the main thread (would take the decode out of the send)
```

### Checked

- The copies against the maps as made (realcheck.mjs: the crowd held at each level's tallest, a shot, then every
  copy drawn swapped for its full map, the pixels in each person's box over 8 of 255 counted): L1 (jewellery) 0 of
  19; L2 10 to 14 of 19, 14 pixels at most, 16 off at most; L3 2 to 6, 3 pixels; L4 0. Sheets looked at full size:
  `.cache/human-scale/lod/r2-pairs.jpg` (L2, 3x, with the difference), `r2-corduroy.jpg` (4x), `r1-heads.jpg`,
  `r1-earrings.jpg` (5x). The corduroy at 185 px: the full map draws 5 or 6 stripes across the leg that are moiré
  (114 wales a 0.27 m tile, about 4 to a pixel), the copies draw it smooth; the reason L2's fabrics are 256 px and
  not 128 (at 128 the L2 count was 32 pixels a person).
- Switches (switchcheck.mjs, cyclecheck.mjs): the crowd L4 -> L2 -> L4 -> L2, and four rounds; every frame, no garment
  that drew a fabric map drew none (0 frames); 20 s after each switch back to L4 no person's view holds anything but
  the 128 px copies; the 1024 px textures left at L4 after a visit to L2 29 -> 2 (the face's), the jewellery's small
  set kept (nine of 256 px, 3 MB, while hidden).
- Not checked: L0 (the editor's level; its maps are the maps as made, unchanged); a garment's own maps (`texture()`:
  none in the test crowd, no copies made for them); the game.

Wrappers: none new. `MAP_LEVELS` is Adam's; the playground sets it from the preset before each spawn.

## GPU skinning at the near levels: L2 and L3's upper part on the full rig (13 Dec 2026)

The plan's next item after the maps by level ("fix the warm-up next and work on the rest of the plan"). Up to now a
person at L2 (near) or in L3's upper part (60 px and taller) was posed in the workers every pose step: the body
worker skinned all 21,049 vertices on the full rig with its correctives, pressed the feet into the shoes and shaped
the base layer; the clothes worker skinned every garment; the page sent all of it to the GPU. Now the GPU does the
skinning there, as it already did at the street's levels (L3 low, L4), but on the full rig (163 bones, eight a
vertex) and not the street's 18:

- The body worker's new `bones` request (`Human.pose_bones`, wasm/accra-human api.rs) runs the full rig for the pose
  (with the shoes' toe turns, `extra`) and sends back only the bones' matrices (163 x 12 floats, 7.8 KB a pose in
  place of 2 x 252 KB of positions and normals and the garments').
- `FullPalette` (gpuSkin.ts): the 135 bones the body and its clothes are weighted to (the body's, the root for
  skirts, the head for glasses) as a uniform array of rows (`uFullBones`, 405 vec4), read by the program under
  `ADAM_SKIN8` (eight influences: `skinIndex1`/`skinWeight1` beside three's four; `patchSkin8`). The full rig's skin
  cut to eight a vertex (`Human.full_skin_index/weight`, the editor's 8) is put on the body's levels' geometry, the
  garments' (`garmentSkin8`, from the clothes worker's skinned rest at level 0) and the glasses' (`rigidSkin8` on the
  head). Shadows: one shared skin8 depth material a slot count. Needs 3 x 135 + 400 vertex uniform vectors (the M3
  has 1,024); where the GPU has fewer, `HumanKit.fullSlots` is null and the workers pose as before.
- The expressions: worked out after the skinning, on the posed body, with the posed head's map as a worker's pose
  does (`EXPR_SKIN_NORMAL`/`EXPR_SKIN_POSITION` in figure.ts). Worked out before the skinning at first, the lids'
  seal was made where the lid bones then moved them from (5.6 mm at most) and the eye whites showed greyer: found by
  showing the eyes' occlusion normal as colour both ways (`nearcheck.mjs --debug=`), fixed, faces now the same to the
  pixel. The hair is carried with the head on a GPU pose too (`followHair`; it stayed where the last worker's pose put
  it, unseen at L4 where hair is off).
- The shoes: the press of the feet into the shoes is made once a fit in the body worker (`restPress`) at the shoes'
  still pose (the street rest stood in them: the heel's pitch and the toes bent back, heel.ts), in Rust (finish.rs,
  as a pose's), and taken back to the rest the GPU skins (`Human.unskin_moves`: each moved vertex by the inverse of its
  eight bones' blend there). The street pose turns no toe, so on any pose the toes stand to the foot as there. At
  first the press was made at the flat rest on the page: the heels' toes, bent back by the heel, came out over the
  vamp (seen in `near-feet` shots of the striped pump). It is also off the main thread now.
- Switching: `gpuNear` in spawn.ts; the body, layer, garments and shoes go onto the full palette when the skinned rest
  of the fit at level 0, the street rest and the rest press are in, and the programs are made (warmPrograms.ts, the
  full variant added to warmLevel). Not on the GPU (the workers pose): live cloth, held poses (the hands' grips), a
  fit refused (a garment weighted to a bone with no slot: none in the playground's crowd).
- Switch: `Quality.humanGpuSkinNear` (on at every preset), the playground's `?gpuskinnear=0|1`.

Two faults found while timing it, both fixed:
- **Programs made again mid-run.** three lets a program go when the last material drawn by it is disposed, and a
  person's garments are new materials at every fit (each level switch), the old ones disposed. With few people of
  each look, the garments' programs went with the last of them and the next switch made them again in its frame
  (scratch progwatch.mjs, the middle level's 19, 45 s: 37 programs made again, 42 let go, 6 frames over 16.7 ms, the
  worst 38 ms, each on a switch; the warm-up's own comment said "made once a session", which three did not keep).
  Now the warm-up holds every program it makes, and those a switch to the GPU's skinning compiles, once more than
  three does, never let go, up to 256 a session (`ProgramWarmer.keepOf`/`keep`, warmPrograms.ts; spawn.ts warmGpu).
  After: 0 made again, 0 let go, no frame over 10 ms in the same 45 s (9 switches).
- **Garments drawn uncull'd.** On the GPU's skinning the garments were drawn with culling off (their buffers hold
  the rest, not the pose), so every shadow pass drew them where the workers' path had culled them: 32 more draws a
  frame at the middle level's 19, 50 at 60 people. Now they are culled by a sphere of their own that no pose takes
  them out of: the bounds of the pose last drawn on the CPU grown by 0.9 m (`GPU_REACH`, view.ts). The body and the
  base layer were never culled on either path (figure.ts), unchanged.

Wrappers (the game's): none new. All of it is in Adam (src/human, wasm/accra-human, apps/sandbox, tools/human).

### Perf (street_bench, M3 Pro, headless Chromium with the game's GPU flags, uncapped, 1280x720, the same build with
`?gpuskinnear=0` and `=1`, two pages each in A B B A order, 3 rounds of 240 frames; both fixes above in)

```
Perf: Adam's near levels skinned on the GPU (Quality.humanGpuSkinNear)
Scales with: people at L2 and in L3's upper part (Quality.humanLadder's caps, low/medium/high/ultra: L2 4/8/16/24,
  L3 52/104/160/220, of whom those 60 px and taller)
Frame, off -> on (median of the rounds' medians):
  19 at the near level (qset humanLadder 0/0/200/0/0):   p50 3.73 -> 3.01 ms, p99 8.48 -> 4.54, worst 9.54 -> 5.08
  19 at the middle level, camera 21 m back (200/200):    p50 3.59 -> 2.96 ms, p99 6.77 -> 4.45, worst 8.89 -> 4.78
  60 on High's ladder (L0 1-2, L1 6-12, L2 16, L3 31-36): p50 18.12 -> 15.12 ms, p99 52.39 -> 34.81, worst 65 -> 40
Workers a pose a person: near body 3.59 -> 0.02 ms, clothes 2.29 -> 0; middle 4.03 + 2.45 -> 0.02; at 60 (L0-L1 still
  on the workers) body 5.69 -> 1.18, clothes 3.91 -> 0.94
Draws: near 344 -> 338, middle 380 -> 383, 60: 1002 -> 979. Triangles the same within the levels' mix
Page heap: near 447 -> 373 MB, middle 515 -> 318, 60: 1619 -> 1390
Programs: 37 -> 56 near, 54 -> 84 middle, 61 -> 96 at 60, made ahead and held; none made during the rounds
Main thread in the frame: near 3.06 -> 2.65 ms, middle 3.23 -> 2.67, 60: 14.03 -> 12.83
Per preset: on at all four (the GPUs that lack 805 vertex uniform vectors fall back to the workers by themselves)
Bench flight: not run (the game does not spawn Adam's people yet)
Not measured: other GPUs and browsers; a 60 Hz capped run; the GPU's own time apart (the vertex stage's 8 matrix reads)
```
Results: docs/perf/2026-12-13-street19-gpunear-ab2.json, -street19-gpunear-mid-ab2.json, -street60-gpunear-ab2.json
(the first runs, before the two fixes, -gpunear-ab.json and -gpunear-mid-ab.json: 60's p99 did not move then, 48.5 ->
51.5, the programs made again and the uncull'd garments eating the gain).

### Checked (tools/human/scale/nearcheck.mjs: the same pose drawn by the workers and by the GPU, people held still)

- Positions (`--what=pos`, 12 to 16 people a run, near and middle): the bones the same to the bit on every person;
  the body p50 0, p99 0.0002 mm away from the feet; the garments 0.0004 mm at most. The feet after the still-pose
  press: the striped pump's skin that shows p99 6.3 -> 0.03 to 0.15 mm, clogs 3.3 -> 0, high heels 0.4 mm at most,
  flip-flops and slides 0. Still apart: the skin at the ankle's collar, weighted to the foot and the shin, which the
  workers press anew every pose as the ankle bends (5 to 21 mm on a few vertices; the cebo shoe the most).
- Normals: the body's p99 6 to 13 degrees (eight bones blended against the workers' correctives' normals); the
  garments' differ at folds (the workers make theirs from the posed triangles).
- Looks (`--what=look`, 3 to 12 people, 14 to 18 views each: eight round, the face and its side at the eyes, hands,
  feet from four sides, from below, from above), every pair looked at full size with its difference: the faces the
  same to the pixel after the expressions' fix; hands the same; garment edges shifted a pixel and folds shaded a
  little rounder on the GPU; the heels' toes in the shoe after the press's fix (before it, out over the vamp); at the
  ankle collar both ways show small skin slivers at the shoe's edge, in different places (`.cache/human-scale/
  near-gpu-sheet.jpg`). Seen both ways, not from this change: hair cards standing off one woman's temple, a pale
  pocket patch on a plaid shirt.
- Not checked: the game (it does not spawn Adam's people yet); live cloth and held poses (they stay on the workers);
  a GPU with fewer than 805 vertex uniform vectors (the fallback is the workers, by `fullSlots`).
- After the garment culling (view.ts GPU_REACH), the look check again (`nearcheck --what=look`, 8 people, near and
  middle, 52 views each way, `.cache/human-scale/near-cull*`): no garment missing in any of the 104 pairs, people at
  the frame's edge included; the pixels that differ are the one-pixel hem and seam edges seen before the change (the
  worst pairs side by side with their difference: `.cache/human-scale/cull-worst.jpg`).

## The hair workers keep their grows (13 Dec 2026, late)

A grow (src/human/hair/grow.ts: his project's TypeScript, ScalpMap.bake, hairField, generateHair, buildStrands) is some
600 ms of a hair worker under today's load, 2.3 MB at the near level and 5 to 7 MB closer, and a grow is its request's
alone (style, settings, face, what is shown, the level's detail). Hair is grown only at switches onto levels that draw
the head's hair (L0 to L2), so the repeats come from people crossing a line and back. Measured without a cache: 233
grows in 75 s at 60 people walking round the camera on High, about 3 a second.

`growCached` keeps each person's last two grows (a slot's keys) and each scalp map once (refcounted), at most
Quality.humanHairKeep MB a worker (low 16, medium 32, high 64, ultra 96; `?hairkeep=<MB>` over it); a request asked again
is answered by a copy. The first form, one newest-first queue for the worker, answered 12% at 48 MB, 46% at 128, 90%
at 256: too much memory for what it saved, replaced.

Proof (`?hairkeepcheck=1`: every copy grown again and compared byte for byte, all fields but id, ms, keep): the queue
at 256 MB 300 of 300 the same; the per-person form at 64 MB 122 of 122 the same (hairwatch2-64check: 90 s, 4 workers,
49 kept, 241 MB in all).
At 64 MB without the check (hairwatch2-64), from 15 to 90 s: 59 answered, 137 grown, so 30% of the grows asked,
about 0.24 s of hair worker a second saved and the hair shown some 600 ms sooner on those switches; 38 to 51 kept,
208 to 245 MB over the 4 workers. Nothing on the page or in a frame.
Not measured yet: 32 MB (its run's browser did not start in 180 s under the machine's load; to be run again) and 16 MB.
Tools (scratch): hairwatch.mjs, grownsize.mjs.

## A pair of shoes one draw; the small parts' shadows (13 Dec 2026, late)

Draws at 60 people on High (drawsby60, 30 frames): 1,012, screen 472 and shadow 540; an L3 person 8.6 + 8.6, of which
body ~1.6, garments ~2.5, jewellery ~1.6 (studs L and R, a bracelet), base layer 0.8, shoes ~2.1 (each side its own
SkinnedMesh: two draws a pass where a material is shared, never culled).

- Shoes (wardrobe/shoes/placed.ts): one SkinnedMesh a pair, four bones (each side's foot and shin), the pair's
  geometry made once a model and level (pairOf: the left's vertices then the right's, a material's triangles of both
  sides together, so one draw a material), culled by a sphere round both feet kept by place(). A boot's own shaft
  weights over both sides (weigh). Look check: nearcheck --what=look, 8 people, 52 views, against the shots before
  (`.cache/human-scale/shoepair.jpg`: the feet views side by side; the poses differ a little between runs, the shoes
  the same). Draws at 8 people at the near level: 155 -> 129, 158 -> 133, 170 -> 142, 154 -> 127.
  Measured (60 people on High, the playground, `?smallshadows=5` both ways): street_bench's A B B A
  (docs/perf/2026-12-13-street60-shoepair-ab.json) is no use: five port agents' builds started during it and its
  pages drifted 2.7 ms apart (draws 993/1009 -> 871/812, p50 14.23 -> 15.05 ms inside that drift). Measured instead in
  one page, the pairs shown and hidden in 20 alternated blocks of 30 frames (scratch toggleab.mjs, the block pairs'
  median): each side drawn apart and never culled 275 draws, 1.68 ms of the main thread's render; one draw a pair and
  culled 135 draws, 1.43 ms; so 0.25 ms saved (the emulation kept one skeleton a pair: the two the old code had cost
  more). Of the pairs' 1.4 ms, 0.41 ms is three updating each pair's own skeleton and sending its bone texture every
  frame whatever the pose (the same way, updates on and off): handed to the shoes' port (update at the pose's rate).
  The `?shoepair=0` switch is out again.
- The small parts' shadows (ladder.ts SMALL_SHADOWS, Quality.humanSmallShadows, `?smallshadows=<level>`): from the
  near level on, the base layer (a few mm off the skin: its shadow inside the body's) and the jewellery (a stud is
  under a texel of the shadow map there) cast none. 5 = all as before.
  Look check (nearcheck --what=look --toggle=small: the same pose, the small parts casting and then not, 8 people at
  the near level and 8 at the middle, 52 close views each, 2560 x 1440): pixels apart by more than 40 of 255, 11 in
  all at the near level (2 views), 38 at the middle (6 views); worst pairs with their difference in
  `.cache/human-scale/small-near-worst.jpg` and `small-mid-worst.jpg`. The one mark that shows: a bangle's shadow,
  a faint band on the wrist under it, seen from 2.4 m with the woman 1,400 px tall (`small-near-zoom.jpg`); at the
  near level's 110 to 200 px it is a seventh of that, under a pixel. Draws in the same views: 125 -> 106, 114 -> 95,
  134 -> 115 at the near level, 118 -> 94 at the middle (8 people).
  Cost (60 people on High, one page, cast and not in 20 alternated blocks of 30 frames, the people held): 103 draws,
  0.79 ms of the main thread's render a frame (the block pairs' median; 1.6 ms by the blocks' medians), all saved.

## Shadow twins: a mesh's shadow in one draw (13 Dec 2026, late)

What each person at L2 and L3 drew into the shadow map, counted (scratch meshprobe.mjs, 60 people on High, 47 of them
at L2 and L3, `?smallshadows=2`): the bodies 98 draws a frame, 58 of them with no triangles (the face parts' groups:
figure.ts holds their counts at 0 while the shadow is drawn, but three still makes the call); the garments 106 draws
for 90 meshes; the shoes 58 for 47 pairs (a call a material); the hair one draw a mesh. Every one of a mesh's draws
there is the same depth material.

`src/human/shadowTwin.ts` (new, mine): a twin, a child of the mesh, sharing its attributes table and index (nothing
copied, nothing sent to the GPU again), draws the range of the groups that cast in one call with the mesh's own depth
material and skin; the mesh then casts none. The body casts its own triangles only (`'first'`), others every group; a
mesh with a shadow hook of its own other than the body's keeps its draws. Where the groups that cast are not one range
or their materials would give depth materials that differ (side, alpha test, alpha map, clipping, displacement), the
mesh casts itself as before, looked at each frame. The twin is drawn only into shadow maps: three culls the screen
against the renderer's frustum and a shadow map against the light's; a sentinel, first child of the person, never
casting, is asked only by the screen's cull and keeps that frustum, and the screen's cull comes before the shadow
maps in a render. The twin's geometry lets go of the shared buffers (without freeing them) when the source's is
disposed. `Quality.humanShadowTwins` (true on all four presets), `?twins=0|1` in the playground; spawn.ts makes them
in applyStep after the shadows are set and runs `frame()` in update().

Checked (nearcheck --what=look --toggle=twins: the same pose cast through the twins, then by three's draw a group with
the twins held off, 8 people at the near level and 8 at the middle, 52 views each at 2560 x 1440): 0 pixels differ
in all 104 pairs outside the HUD (whose draw count reads 102 with the twins, 121 without, in the same view). 16
twins for 8 people (each body and one other mesh in more than one group).

Cost (60 people on High, `?smallshadows=2`, one page, the twins casting and held off in 20 alternated blocks of 30
frames, the people held; the machine at load 60 from the port agents' builds and browsers, the render 20 ms a frame
against ~10 quiet): 124 draws fewer a frame; the main thread's render 0.66 ms less by the block pairs' median, 0.22 ms
by the blocks' medians. To time again on a quiet machine.

Wrapper note (Adam's rule): the twin is three's draw bookkeeping round Adam's own meshes and depth materials; it
changes none of Adam's maths, triangles or materials.

For the game (not wired yet): src/render/lighting's `flag()` sets every mesh's castShadow by its name's prefix when an
object joins the scene; people brought in will need their twins left as spawn.ts sets them.

Draws left, with twins on (scratch meshprobe, 47 people held at L1 to L3, High, both passes counted a frame):

| Pass | Body | Garments | Shoes | Layer | Jewellery | Hair | Twins | All | Empty |
|---|---|---|---|---|---|---|---|---|---|
| Screen | 106 | 123 | 55 | 43 | 35 | 12 | | 373 | 0 |
| Shadow | | 45 | 39 | 3 | | 19 | 98 | 204 | 0 |

No empty draws are left in either pass. The screen pass needs each group apart (its own material), so the next cut there
is drawing fewer things, not merging groups: jewellery too small to see at L3 (a look question for Kobina), and one
mesh a person for the middle level (plan item 1). In the shadow pass, the next cut is one shadow mesh a person
(body and garments together, about 90 draws fewer): it needs the merge loop in Rust and is not built.

## Committed (13 Dec 2026, late)

Kobina: "start tracking and commiting the changes pls". Adam went into git for the first time as a88f1c3 on main
(1,071 files, built in a temp index so that no other session's work went in). The shared files carry only Adam's
hunks: quality.ts's human* fields, build-wasm.mjs's eight crates, launch.json's two servers, .gitignore, ATTRIBUTION.md.
Left out: the .orig backups, docs/adam's check shots and renders. On its own, the commit's garment part editor
(src/editor/human/partedit, src/editor/model/hosted.ts) did not type-check: it needs the model editor's tools made for
the garments (29 Nov to 3 Dec). On Kobina's "Yes, commit them" those went in as 9c93820 (15 files: layers, knife,
bevel, cage, blender, remesh, session, stage, doc, ModelEditor, model.css, sculpt, carMesh, carTopo, Toolbar), and
the tree type-checks from git alone, 0 errors. Each port below is committed by itself once it is proved and benched.

## The TypeScript left, ported seven at a time (13 Dec 2026, late)

Kobina: "can you do the ts to rust/wasm ports in parallel to finish early? at least 5 at a time". Seven agents, each
its own files and crate so no build breaks another's, notes in scratchpad/adam/<area>/NOTES.md:
hair placing (accra-hair, `?hair=ts`), clothes fitting (accra-human, `?clothes=ts`), jewellery (new accra-jewel,
`?jewel=ts`), shoes (new accra-shoes, `?shoes=ts`), the figure and base layer (new accra-figure, `?figure=ts`), the
clothes' look and paint (new accra-look, `?look=ts`), the face and the palettes (accra-rig, `?face=ts`). A shared lock
(scratchpad/locks/browser) keeps the browser runs that time frames apart.

### Hair placing and grow's loops (wasm/accra-hair: place.rs, warp.rs, turns.rs, shell.rs, hat.rs, grow.rs; landed in a88f1c3)

The hair worker's placing (place.ts basePlaces, placeHair, rootSphere; fit.ts's warp, turns, bounds, RootKeep, clothes
shell; hat.ts's column to hatOverHair) and grow.ts's own loops (toHead, ringsOf, overRoots, scalpHash, the two
smoothing passes, trimAtSlits) run in Rust; keepGrown, placeNow and takePlace are one call each into `PlacingWasm`
(fitWasm.ts), the person's state kept in the module. `?hair=ts` runs the TypeScript.

Proof: grow.ts's real functions replayed over 629 recorded placings, 320,284,533 numbers, 0 differ (the 3,948 hashes
the browser gave at recording too); again with made-up hats on 3 in 4 (640,570,482 numbers, 0 differ); grow's loops
recorded fresh in the playground (34,802,974 numbers, 0 differ) and every face set cut at made-up slits (66,316 hairs,
0 differ). Shots of 17 people alone from three sides, Rust against TypeScript, two loads each: 75 of 78 pairs the same
to the byte; the other 3 are one person whose top draws as a flat dark-blue shape in some loads either way (a clothes
fault that comes and goes, not the hair: open below).

Node, median of 5 over the 629 placings: whole placing 6,847 -> 3,792 ms (warpCards only 1.3x: 27 f64 divisions a
vertex that bit-exactness keeps); new HeadWarp 500 -> 152; overRoots 1,331 -> 210 ms; init 15.5 -> 1.3 ms;
scalpHash, smoothing, trimAtSlits a tie within the noise (load 37 to 61), kept Rust. takePlace is the one TypeScript
win (1.7 -> 9 ms over 629: the module copies positions and clothes, about 0.014 ms a placing; the placing reads that
copy, so it stays). Chrome, 60 people, pool 4, A B A B, 20 s: the hair workers' busy time 62.1 s -> 45.9 s (median),
26% less (with the earlier Rust also off under `?hair=ts`).

TypeScript left: fitWasm.ts's hand-over (copies, messages); the TypeScript bodies kept for `?hair=ts`; cardsOf,
faceStrandsOf, strandsOf, ownBrows, frontZ and grow's hairField loop (each calls his vendor code an element; ported when
his functions are, on our side); init's readBase, baseTriangles, normals, placeCtx, scalpCandidates (once a worker:
can be Rust, not done); runtime.ts's page-side fit for the editor's person; hat.ts readHatVolume, applyHat,
hatDirection. Notes: scratchpad/adam/hairplace/NOTES.md.

Open from it: one person's top (key f32ecf1c at 2.00, 7.92 in street-life, seed 7) sometimes drawn as a flat dark-blue
shape with the skin over it, in some loads and not others, with either hair path.

### The figure and the base layer (new wasm/accra-figure: form.rs, normals.rs, skin.rs, misc.rs, js.rs; figureWasm.ts)

What runs in Rust now, `?figure=ts` (street-life.ts; the body worker follows the page) running the TypeScript:
- A level switch's form (layerForm.ts makeForm, in the body worker): one call into a `FormKernel` kept with the hems
  (FormMemo), the body sent once a body and the levels once a set. The field, the layer's triangles, the pants' rays
  against the outfit, the pants' cover, the editor's hide, the level's layer and hem and the fill all happen inside it.
  Called on their own (the page's), pantsHits, hiddenVerts, fillCover and hideAtLevel run in it too.
- baseLayer.ts fieldAt and hemField; skin.ts uvIslands, islandFrames and ridgeLayout (a spawn's).
- figure.ts: the far level's normals each pose (`FarNormalsRs`, holding only the far level's own vertices in runs, 217
  of 21,049); the layer's shape on the page (spawns, GPU-skinned people, a pose whose worker shape is stale) by
  accra-human's own PoseFinish, the clothes crate's, called and not copied (figureWasm.ts shapeLayerRs, four kept, the
  least used given over); the body hair's cover field, the cloth parts, the skin's tile identity, the channel bank's
  "all zero" and "the same" tests, the teeth's vertex list, the eyes' lists and spread, the level's and the layer's runs;
  the pants' lift off the skin each pose (liftPants) and the body's measures a bake; levels.ts farColours, the far
  level's paint.
- The editor's loops (editor.rs): pickBody's search (three 0.186's watertight ray and triangle test over the body's
  26,756 triangles, at each hover and click in Adam's window), garmentHiddenIndex and setRigWeights's loop.

Proof, the same answer to the bit:
- makeForm: 278 forms recorded in the playground replayed through the body worker's code, each third also varied 13
  ways (levels, outfits, cuts, hides): 2,085 forms, 0 differ, and each inner function on its own 0 differ (fieldAt and
  layerTris 2,085 each, pantsHits 1,529, pantsCover 3,058, buildLayer and baseLayerIndices 2,085 each, hiddenVerts
  1,946, hemField and levelLayer 1,705 each, hideAtLevel 3,632, fillCover 2,028).
- The page's: 160 recorded street poses over 24 bodies, 15 functions, 0 differ (far normals 160, the layer's shape
  109, cover field 480, islandFrames and ridgeLayout 24 each, the rest as many).
- In Chrome itself, on the live people of the playground (6 people walked out through the levels): 13 checks, 0
  differ (makeForm 240 at four levels, the layer's shape 60, far normals 60, pantsHits 60, uvIslands, islandFrames and
  ridgeLayout 60 each, the eyes 180, the runs 115, cover field 60, cloth parts 60).
- The editor's, on the same 160 poses: 1,920 rays (1,061 of them hits, a third with the editor's cut), 24 hide masks,
  72 weight sets (short arrays among them): 0 differ; in Chrome, 126 rays at the live people: 0 differ.
- The three moved after Chrome's bench (below), their dispatch against the TypeScript: measure 160, liftPants 109,
  farColours 480 (and 160 with the layer's colour, which keeps the TypeScript): 0 differ.
- Shots of the same 6 people at 2.5, 9, 30, 90 and 260 m, Rust and `?figure=ts`: the same people, clothes, skin, hair
  and levels both ways. The walk is at another moment in each load, so the pictures cannot be compared byte for byte.
  Nothing wrong showed in one way that was not in the other. At the middle level (30 m) a hem or two looks ragged in
  both, which is the clothes' level, not this port.

Node, medians, ms (machine load 27 to 43 throughout):
- makeForm, a switch: 9.78 -> 5.05 the first for a body, 8.30 -> 3.81 after (24 forms, 5 rounds).
- Each pose on the page: far normals 0.159 -> 0.008; the layer's shape 1.94 -> 0.88 (the first shape for a new
  layer, its making included, 2.42 -> 1.35).
- Each spawn: ridgeLayout 11.6 -> 4.75, islandFrames 1.91 -> 0.84, uvIslands 0.69 -> 0.45, tile identity 0.53 ->
  0.043, the teeth's list 1.30 -> 0.05, all-zero 0.36 -> 0.039, same 0.063 -> 0.015, cloth parts 0.039 -> 0.017,
  cover field 0.042 -> 0.023, eye lists 0.109 -> 0.028, eye spread 0.035 -> 0.025, level runs 0.045 -> 0.028, layer
  runs 0.058 -> 0.031.
- The editor's: pickBody's search 0.89 -> 0.48, the hidden index 0.082 -> 0.050, the rig's weights 0.53 -> 0.15.
- accra_figure_bg.wasm 134 KB (each body worker and the page). The page also instantiates accra-human, from the
  module spawn.ts already compiles for the workers, for the layer's shape: 0.43 ms once in Chrome, and 0.065 ms for
  each of its four PoseFinish slots (21,049 vertices each, 1.6 MB each in its memory).

Chrome, on the live people of the playground (6 people, 7 rounds, the page's own modules, medians, ms; the clock
steps by 5 µs here): makeForm the first for a body 4.62 -> 3.24 (near), 4.62 -> 3.11 (middle), 4.48 -> 3.08 (far),
again 3.00 -> 1.94; the layer's shape a pose 1.81 -> 0.90; far normals a pose 0.175 -> 0.005; pantsHits 2.39 ->
1.32; ridgeLayout 8.40 -> 4.43, islandFrames 1.65 -> 0.88, uvIslands 0.75 -> 0.47; the teeth's list 2.65 -> 0.22;
all-zero 0.48 -> 0.04; cover field 0.055 -> 0.025; cloth parts 0.040 -> 0.015; eye lists 0.045 -> 0.025; level runs
0.085 -> 0.045; pickBody's search 0.65 -> 0.38; the rig's weights 0.26 -> 0.10. And the ones the Node runs split
on: liftPants 0.065 -> 0.060, farColours 0.070 -> 0.055, measure 0.120 both ways (all three moved to Rust: the
TypeScript is not faster); marks 0.005 against 0.010 and hideLayer 0.010 against 0.015 (both kept in TypeScript).

Chrome, the playground with 60 people, pool 4, threadprof 20 s, pages A B B A (Rust, `?figure=ts`, `?figure=ts`,
Rust; the first Rust page before liftPants, measure and farColours moved): the figure's own code in the body workers
(self time, all 8 threads) 734 and 961 ms with the TypeScript, 255 and 379 ms with the Rust, 63% less; on the page
the base layer's shape (BaseLayerShape's limit, apply, edgeDistance: 363 and 170 ms) gone from the list (each of
accra-human's functions there under its 80th entry, 26 ms). The workers' and the page's whole busy times swing by
twice that between pages of the same kind (the 60 people still loading), so they say nothing about this port. The
tool's frame list came back empty on all four pages (0 frames), so there are no frame times from it.

Kept in TypeScript because it measured faster, the Rust twin kept for the A/B:
- Called on their own on the page (makeForm runs them in Rust): layerTris 0.12 against 0.32, baseLayerIndices 0.33
  against 0.76, buildLayer 0.55 against 1.19, pantsCover 0.04 against 0.16, levelLayer 0.16 against 0.32, maskTris
  0.10 against 0.11, pantsField 0.05 against 0.10. Copying the body's index in costs more than one pass over it.
- hideLayer 0.003 against 0.007 (Chrome 0.010 against 0.015); marks 0.010 against 0.016 (Chrome 0.005 against
  0.010); eyeSpread with the drag's slopes (trackEyes) 0.041 against 0.047; the far parts' own() and gathers 0.0085
  against 0.010 and 0.0043 against 0.012; the editor's nearestRest loop 0.038 against 0.044 and eyesMiddle's 0.021
  against 0.022.

TypeScript left in these files and why: three.js geometry, attributes, uniforms, updateRanges and the GPU sends
(sendLayer, sendRuns); figureWasm.ts's hand-over (copies through views, the slot pool); covers() (a few runs);
setExprCarry, setExpression and applyWrinkles (uniform writes and fills of a few dozen values); the channel bank's
lookups; the TypeScript twins under `?figure=ts` and until a crate is in; BaseLayerShape and shapeOver as the
fallback; rayHits on its own (Rust inside pantsHits); farColours with the base layer's colour (no caller passes it
today).

Notes and the proof and bench scripts: scratchpad/adam/figure/ (NOTES.md, formproof.mjs, formbench.mjs,
pageproof.mjs, smallbench.mjs, partbench2.mjs, edproof.mjs, keptproof.mjs, browserproof.mjs, browserbench.mjs).

### Jewellery (new wasm/accra-jewel: frame.rs, place.rs, chain.rs, m4.rs, js.rs; the first port landed in a88f1c3, the skips and the staging after it)

jewel.ts placeFrame (the ear, limb and neck frames, the sections, the ray hits; contract.ts socketAt and landmarkAt),
placement, chainSkin and chainRest (contract.ts TriIndex and closestBary on our side), and placed.ts's own loops (the
body put in base order, the ears' vertices, the per-pose placing) run in Rust, through the thin hand-over
`jewelWasm.ts`. The pack's part of a body goes into the module once (`JewelStatics`), a bake's body once a wear
(`JewelBody`, freed when its frames are found), a placement through a staging with nothing made a call
(`JewelPlacer`), a person's pieces into a `JewelPoser` that places all of them in one call a pose, the pose written
into its memory and the matrices read through a view. rest.ts's worker indexes the skin once a bake and finds each
chain's rest there; its answers carry their ms. `?jewel=ts` (placed.ts jewelleryInTs, passed to the worker in each
message) runs the TypeScript.

Exact by the rules the other crates use: Math.sin, cos and atan2 the page's own (imported), V8's hypot, JavaScript's
min and max, `|| 1`, no fused steps. Three skips keep the answers the same while doing less: the section asks libm's
atan2 (in the module) which of its 16 ways round a point is, and the page's only within 1e-9 of a way's edge (a
wrist's section was slower than the TypeScript before, all those calls out of the module); TriIndex.closest skips a
triangle met already in the same search and one whose box is further than the best so far by more than rounding could
make up; chainRest's `inside` asks first of the point that was in the skin last time (it only says whether any is).

Proof (Node, the TypeScript and the Rust on inputs recorded in the playground, Object.is on every number): seeds 7 and
11, 29 bodies: the body in base order 29, the ears 6, placeFrame 696 (every place on every body) and 64 found by the
port in Chrome, the 5 refusals in the same words, placement 27,310 (every piece at every place, four ways worn) and 50
from the page, TriIndex.closest 56,000 points (2 and 8 rings), chainRest 14 worn chains (and the first port's 18
rests in the bench against the skips': the same), every chain on every body of seed 7 (210 rests), the per-pose
placing 512: 0 differ. In the page itself: everyone's jewellery placed by the Rust, then found again by the TypeScript
in the same held page: the meshes' matrices 24 of 24 and 33 of 33 the same, and close shots of every piece (two runs,
24 and 33 pieces) the same to the pixel; a page with `?jewel=ts` places everything with no error.

Bench, Node, interleaved, medians (load 27 to 35 from the other agents, so the times are long and the ratios are the
figure): a chain's rest 9,888 -> 681 ms (14.5x; fastest 474 -> 42), the first port 2,681 (the skips made it 3.9x
faster, the same rests); the chain's skin indexed 21.6 -> 9.8 ms; a wear's frames 4.36 -> 0.45 ms (9.7x; wrist 3.1x,
finger 4.9x, lobe 10.5x, helix 14x, neck 3.9x); a placement 4.3 -> 0.8 µs; the body in base order 15.3 -> 0.37 ms; a
person's pose placed 13 -> 0.2 µs; the ears 34 -> 17 µs. Chrome, the street-life playground, 19 people, pages A B B A: the
rest worker's time a chain 3,634 -> 285 ms (median of 10 and 14 chains; 12.8x); on the page, a worn place's frame 285
-> 46 µs, a placement 2.2 -> 0.45 µs, the body in base order 863 -> 58 µs a body, a person's pieces in a pose 3.0 ->
0.19 µs (14 people, 34 pieces).

TypeScript left: jewel.ts whole, for `?jewel=ts` and for tools/human/wardrobe/jewellery/look.mjs (the pictures, in
Node); chainPoints (a stride through a piece's vertices once a piece: 4 µs in TypeScript, 6 to 11 in the module with
its copy in, so it stays); jewelleryOf and withJewellery (the DNA's wardrobe, objects), the tables (PLACES, SEAT,
METALS, STONES) and the lookups by name (placeOf, streetBone, SEAT[spot][id]) that the hand-over turns into slots and
numbers; readJewelMesh (views over the fetched bytes); placed.ts's three.js meshes, materials and maps, fetches,
the worker's messages; rest.ts's queue. Notes: scratchpad/adam/jewel/NOTES.md.

Seen in the shots, not the port's (the TypeScript draws it the same): a herringbone chain over a red zip-up's collar
stands out from the chest as a stiff loop.

### The face, the head and the palettes (wasm/accra-rig: face.rs, pal.rs, `head` in lib.rs, mul4 in m3.rs; landed in a88f1c3)

What runs in Rust now, each frame, for each person around the rig:
- **The face** (spawn.ts faceTick with expressions.ts's whole mix: the face asked, the talk and cycle clips, idle
  life's blinks, glances and breath, the rig's own face, the age's cap and the correctives). The ask goes into the rig
  kernel once when it changes (WasmHumanRig.faceAsk); then one call a tick (faceStep) writes the weights into the
  kernel's buffer, and figure.setExpression reads them through a view. The TypeScript made about a dozen objects a
  tick (spreads, Object.fromEntries, strings, the rig face's object); the Rust path makes none.
- **The palettes' layouts** (gpuSkin.ts StreetPalette.set and FullPalette.set): pal.rs `Palette` turns the 3 × 4 rows
  into three's 4 × 4 columns, and the full palette's rows by slot, in one call: one copy in, one copy out.
- **The head's matrix** (rig/posed.ts headMatrix, three Matrix4 a pose): made in the kernel from the step's heeled
  matrices, with THREE.Matrix4.multiplyMatrices's sums in its order (`rs.result.head(fromRest)`).
- `?face=ts` puts all three back in TypeScript; `?palette=ts` the palettes alone (palettesInTs). With `?rig=ts` the
  face and the head are the TypeScript's anyway.
- Two remainders by a variable were fmod calls (a software loop in wasm). They are now integer remainders, exact for
  the integers they take.

Proof, bit for bit (the real spawn.ts faceTick both ways in Node, Math's functions the page's):
- the playground's ticks, recorded: 19 people, 9,311 ticks, 735,569 weights, 0 differ; 60 people (ladder), 6,585
  ticks from 41 faces, 520,215 weights, 0 differ. Node's TypeScript against the page's own output: 0 differ.
- made-up asks on real Rust rigs (lookAt, visemes, presets, unknown and corrective names, every clip, ages 0 to 85
  and -1, seeds 0 and 0xffffffff): 36,000 ticks and 144,000 ticks, 2,780,484 and 11,245,176 weights, 0 differ.
  The same run with the Rust twin's seed off by one gives 76,627 differ, so the harness does catch a change.
- the palettes: 960 street poses from 16 Rust rigs, 552,960 floats, 0 differ; 200 full poses recorded on the page
  (135 slots), 784,800 floats of the bone texture and rows, 0 differ. The head: 15,360 numbers, 0 differ.

Speed. Node, CPU time, median of 25, recorded inputs:

| Function | TypeScript | Rust | Faster |
|---|---|---|---|
| faceTick, a tick | 6.4 to 7.3 µs | 0.93 to 1.04 µs | x7 |
| FullPalette.set, a pose | 7.0 to 7.7 µs | 1.2 to 1.5 µs | x5 |
| StreetPalette.set, a pose | 0.23 to 0.27 µs | 0.20 µs | x1.2 |
| headMatrix, a pose | 0.065 µs | 0.049 µs | x1.3 |

On the page (street_bench, ladder, 1280x720, face=ts then face=rs in the same build, A B B A, loaded machine), the
people's update a frame:
- 19 people: 0.62 -> 0.52 ms.
- 60 people: 1.53 -> 1.57 ms.

Both are inside the drift between two loads of the same case (1.6 to 4 ms in the whole frame). The page records 549
face ticks a second at 60 people. Times 5.5 µs saved a tick, that is about 3 ms of main thread a second, about
0.05 ms a frame at 60 fps: too small to show in these runs. That figure is worked out from the counts and the Node
times, not measured on the page. Results: docs/perf/2026-12-14-street19-face-ab.json, 2026-12-14-street60-face-ab.json.
The module is 126 KB (124 before the head).

Look check (scratchpad/adam/face/facelook.mjs): eight people held still, then the face, head and palette made again
the Rust way, the TypeScript way, and the Rust way once more, each time from the same inputs at the same moment. The
same 19 views were shot each time:
- near: full palette, faces aimed at the eyes;
- far: street palette.

Outside the page's ms readout, 70 M pixels a way: 0 differ in both. The weights as drawn (768) and the head in the page
(128 numbers) also differ in none.

TypeScript left in what this touched, and why:
- expressions.ts, all of it: the `?face=ts` and `?rig=ts` path; the editor's face (editor/human/expr.ts);
  controller.ts's visemes; streetFace.ts's and look.ts's blink, used once a bake.
- seedOf: a string's hash once a spawn. Moving it would mean moving the string's characters across first.
- FaceNames in rig/wasm.ts: the names to indices, once a kit; the arkit pairs filtered once an ask changes. Glue.
- The views on the kernel's memory, figure.setExpression and three's arrays: glue. The `turn` arrays that
  setExpression makes each call are in the figure's file (figure.ts), not touched.
- headMatrix and the palettes' loops: kept for `?face=ts`, `?palette=ts` and `?rig=ts`. headMatrix is also used by
  the editor's pose window.
- One `new THREE.Matrix4` a pose for the head, kept because the matrix is held after the call; it was three before.

Seen in the shots, the same both ways, so not this port's:
- woman 90 (seed 7): her braids stand off the scalp in black flakes.
- woman 516 and older-woman-2 562: a pale grey patch between the lips.

Notes: scratchpad/adam/face/NOTES.md.

### The clothes' look on the page (new wasm/accra-look: folds.rs, blocks.rs, wrinkle.rs, fast.rs, mesh.rs, skin.rs, jsmath.rs; lookWasm.ts; landed in a88f1c3)

What runs in Rust now, `?look=ts` (street-life.ts) running the TypeScript: each garment the view draws keeps a
`LookGarment` in the module (its rest, lowest point and bounds, its fold rings and their rest, its wrinkle rest), and a
pose, a live frame or a refit is one call (`place`) that works out what was asked of it: the bounding sphere three's
computeBoundingSphere makes (box by SIMD min and max, which behave as Math.min and Math.max do), detail.ts's fold
blends (foldRings at a show, setFolds at each pose below level 3), wrinkleField.ts's wrinkleRest and wrinkleField (the
squeeze, when the clothes worker sent none). Besides: view.ts lowest, the tuck's and the inside's vertex lists
(indexOf), recolour.ts blockPlaces (the bodice blocks' places; Math.atan2 done in one loop in lookWasm.ts over the
pairs the module leaves, since a call out to JavaScript a vertex cost more than the loop and Rust's own atan2 is not
V8's to the bit), and gpuSkin.ts skin8Of (a garment's and the body's eight bones and weights at the near levels). The
module is 44 KB, loaded with the kit (spawn.ts HumanKit.load).

Proof (tools/human/scale/lookcheck.mjs, Node, the TypeScript as the page calls it against the module on garments
recorded in the playground at four settings: close, near with `gpuskinnear`, the ladder's 30, the editor's 6; every
number compared with Object.is): 343 fitted garments, 476 posed, 160 skinned (139 on eight bones, 21 on four) and the
body's full skin: lowest, sphere at rest, made-up tuck masks, made-up distances, blockPlaces (159 bodices), foldRings,
setFolds at rest, wrinkleRest's uv scale, sphere at each pose, setFolds at each pose, wrinkleField, skin8Of: 0 differ in
every one. Not a proof of zeros: the poses bent 612 of 1,228 fold blends past their rest value (the largest 0.847) and
squeezed up to 0.990. In the page (`--shots`, close, the other ports' switches at their TypeScript so only this port
differs): the playground held, stepped four 60ths, every person's garments made again by the TypeScript and given the
same pose, shot, then by the Rust: 24 views (a ring round the crowd and four people close from four sides), 0 pixels
differ; the 16 garments' drawn buffers (positions, normals, index, blocks, wrinkles, bones, sphere, folds) 0 differ.

Node, the two ways in turns, median of 5 after a warm-up, µs a call TypeScript -> Rust (three runs at load averages
27 to 43, the ratio of each; absolute times swing with the load, the ratios less):
- a pose's folds: 8.7 -> 4.1 (2.1x; earlier runs 3.1x, 1.7x)
- a live frame's sphere and folds: 61.1 -> 16.1 (3.8x; 2.1x, 2.1x)
- the squeeze where the worker sent none: 405 -> 214 (1.9x; 1.7x, 1.4x)
- a show's foldRings and rest blends: 349 -> 351 (a tie; 1.8x, 1.8x)
- blockPlaces: 248 -> 201 (1.2x; 1.45x in its own bench of 154 bodices; 0.74 to 0.84x before atan2 left the module)
- a show's lowest and sphere: 84 -> 45 (1.9x; 2.9x, 2.2x)
- wrinkleRest: 1,338 -> 179 (7.5x; 5.6x, 8.7x)
- skin8Of, a garment: 32 -> 24 (1.4x; 1.1x, 1.6x); the body once: 2.0 -> 1.6 ms (1.3x; 2.3x, 1.6x)
rigidSkin8 (a placed thing on one bone) was ported and measured 0.53 to 0.82x as fast (a fill of one value is all it
does, and the copy out costs more): taken back out of the crate, kept in TypeScript with that note in gpuSkin.ts.
In Chrome (`--page`: the view's methods timed by the page's clock, street-life at the close level, 8 people, all on
live cloth there, a fresh page a round, A B A B, median of 2, µs a call TypeScript -> Rust): over 15 s of walking,
place 48.1 -> 17.4 (2.8x, 11,136 calls), placeLive 97.9 -> 36.6 (2.7x, 5,568 calls), setPosed 0.7 -> 0.6; so the
view's main-thread time for the 8 (placeLive, which holds their place calls) went from 36 to 14 ms a second (0.30 to
0.11 ms a frame at 120). At their dressing: show 4,413 -> 1,879 (2.3x), detailOf 389 -> 109 (3.6x), applyWrinkles
1,291 -> 384 (3.4x); indexOf with nothing tucked 8.1 against 10.0 and 6.9 in the two Rust rounds (a tie at 8 calls;
kept Rust).

TypeScript left: view.ts's three.js work (attributes, needsUpdate, the sphere object, materials, meshes, the GPU skin's
setup) and lookWasm.ts's hand-over (views on the module's memory, one copy in and out a call, the atan2 loop); the
TypeScript bodies, kept for `?look=ts` (detail.ts, wrinkleField.ts, recolour.ts blockPlacesTs, gpuSkin.ts skin8OfTs);
rigidSkin8 (faster in TypeScript, above); paint.ts's zonesOf, prints and artFrame and view.ts's paint, paintZones,
dots, pins and hit (the editor's alone: the street's people carry no tint, art or pins, so they never run there; to be
ported when the editor's paint is worked on); fabrics.ts and library.ts (lookups, nothing that loops); wrinkles.ts (its
shader chunk and the maps' loading); garmentSkin, rigidSkin and bodySkin (the street's skin, the palette's port).
Notes: scratchpad/adam/look/NOTES.md.

The flat dark-blue top (open from the hair placing above): found and fixed, not in the look. The person (f32ecf1c at
2.00, 7.92, seed 7) stands at L0, where the live cloth draws both garments. Its cloth's first step can come before any
pose was sent to the cloth (the frame's pose number 0: the cloth at the rest it was made at, arms out), and spawn.ts's
liveFrame drew it; the body was then posed and the skinned garments of that pose were skipped for the cloth's, so the
walking chest and arms showed through the top at rest until the cloth's next step, and for good while the street was
held. Seen in 3 of 3 loads held either way (`?look=ts` too). Now a frame in no pose is not drawn and the skinned
garments stand until a frame in a pose is in: held, 3 of 3 loads show the top whole from the front, back, both sides
and below, and after four steps the cloth's frames take over as before. The window's own driver
(src/editor/human/wardrobe/driver.ts) has the same line and is left: its stage stands at rest, where such a frame is
right.

### Clothes fitting (wasm/accra-human: clothfit.rs; landed in a88f1c3, two helpers given back to TypeScript after it)

The clothes worker's fitting runs in Rust: cloth.ts's clothOf, ringsOf with its Dijkstra, seatsOf (the union-find and
the box grid's add and near), waistOf, level, seat, stiffen, placeRings and applyRings (eigenSym3, the ring affines),
toRender and the normals; fitter.ts's make, the ring step of fit, fitOne's fit under the stack with level, seat and
stiffen in the same call, skinned, hatVolume, measureStance's sides, soles and footwear, levelAnchors and the
glasses' carried; overLayer through finish.rs's PoseFinish (the base layer's Rust twin, called, not copied); heel.ts
shellScales; footInShoe; readLod's checks and the worker's scan of the base triangles. A garment level is one
`ClothFit` in the module, made at make and kept in the ReadyStore beside its garment, freed with it. `?clothes=ts`
runs the TypeScript: spawn.ts sends `ts` on the clothes worker's 'load', and the store keys the two ways apart.
Exact by the rules the other crates use: f64 throughout with f32 at the stores, V8's hypot, JavaScript's min, max and
round with their NaN and -0, reads past the end as NaN, V8's sort for the three-way orders, Dijkstra's heap ties in
the same order; Math.sin, cos and atan2 the page's own, imported (Rust's atan2 differed in the last bit on 3,683 of
5,000,000 inputs).

Proof, every number the fit gives compared both ways on recorded inputs (tools/human/scale/clothesmem.mjs's
recordings replayed through two Fitters, one each way, in one Node; scratch fitcheck.mjs):
- The recordings hold no shoes, hats or glasses and no edited rings, so each run also fits them again with those
  added, at every level 0 to 4 (fit, hat volume, skinned 0 to 2, stance, the street's hide and a level's, the pose
  both ways). The only throws were the same message both ways (hide at a level in a pooled worker, which keeps no
  levels).
- 19 people: 390 garment levels made (cloth, loops, rings, seats, waist), 580 layers' level, seat, stiffen and rings,
  6,946 answers (5,320 of them from 380 added fits, all fitted: 80 in shoes, 80 in glasses, 190 with their rings
  edited, 70 hat volumes, 80 stances), 264,216,936 numbers, 0 differ. Another run: 375,454,419 numbers, 0 differ.
- 60 people: 455 levels, 7,993 answers, 120,801,911 numbers, 0 differ. 60 walked around, with 1,800 added fits: 695
  levels, 2,073 layers, 31,735 answers, 1,203,261,248 numbers, 0 differ.
- After the two helpers went back to TypeScript: 19 people again with 190 added fits, 3,806 answers, 138,615,864
  numbers, 0 differ.
- In Chrome (street-life, port 4351, 5 people each spawned twice, held still, at the editor, close, near, middle and
  far levels): the fit shown the same to the bit for all 5; with the cloth skinned (live cloth runs on the wall
  clock), 32.5 million numbers of the drawn meshes the same, the one difference the base layer's hair attribute of
  one person (the hair's, not the clothes'); the garments drawn alone 0 pixels differ in 20 of 20 views; the whole
  person 10 pixels over 20 views (0 in 15), outside the clothes. No page or worker error.

Node, ms, the two ways in turn on the same inputs (machine load about 40 throughout, so the ratios hold better than
the times): a garment level made 268.7 -> 70.1 (in it clothOf 3.79 -> 0.11, the rings 21.2 -> 3.17, the seats 37.9
-> 5.40, the waist 2.42 -> 1.07); a person's fit 353 -> 167; level, seat and stiffen as fitted 3.40 -> 0.96; rings
and their render 1.05 -> 0.46; skinned 12.8 -> 5.2 (asked again, 8.1 -> 2.1); overLayer 0.36 -> 0.12; footInShoe
0.055 -> 0.043; shellScales 0.048 -> 0.033; readLod 0.023 -> 0.017. A tie: fitOne 19.3 and 19.5 (its fit under is
Rust both ways), the pose (Rust both ways), the hat 0.131 and 0.124, the hide 168 and 160.

Kept in TypeScript because the Rust was slower (copying in costs more than the loop), the twins kept in the crate:
hash53 for the fit keys 1.26 against 1.82 µs; the hide's ring edit 2.2 against 4.1 µs; the stance's floor 7.8
against 12.9 µs; the hide masks' OR 5 against 12 µs and their union 8 against 25 µs.

Chrome (threadprof, 60 people, pool 4, 20 s, Rust and `?clothes=ts` in turn, A B A B): the repo's threadprof names a
thread by the file it runs most, and with the fitting in Rust the clothes workers and the body workers both run mostly
accra_human_bg.wasm, so they came out as one; a scratch copy (scratchpad/adam/clothesfit/threadprof-threads.mjs)
tells the clothes threads by the files they run. The four clothes threads' busy time: Rust 37,969 and 17,504 ms,
TypeScript 17,057 and 25,943 ms. Those follow how much was being made in the window more than the port: the steps
that are Rust both ways and run once a garment level is made (transfer_skin and bind) took 2,547 and 1,080 ms in the
Rust runs and 664 and 1,285 ms in the TypeScript runs. Per ms of those, the clothes threads were busy 14.9 and 16.2
ms with the Rust, 25.7 and 20.2 with the TypeScript: about a third less, a rough measure and not a clean A/B. In the
TypeScript runs cloth.ts alone was 4.9 and 9.3 s of the clothes threads' time; in the Rust runs all their TypeScript
(fitter.ts and worker.ts, the hand-over and the messages) was 1.5 and 0.8 s. The tool counted no frames in these runs,
so the page's frame times were not measured here.

TypeScript left and why: the worker's messages, the ReadyStore and its caches; the JSON the Rust is handed (openings,
landmarks, manifest); the cache keys (hash53 and the ring edits' strings); the places and edits objects built for a
fit; the loops turned back into JavaScript arrays (for the JSON and their undefined ends); the filters over rigid
groups and correctives (a few dozen entries); the morphs' slicing in skinnedRs; the five helpers above; the whole
TypeScript path for `?clothes=ts`; lod.ts's own loops for its other callers. The module grew 1,364 -> 1,495 KB.

Not checked: other browsers and machines; the live cloth at the editor and close levels mesh for mesh (it runs on the
wall clock, so two loads differ either way); street_bench (the main session's). Notes, the proof and the bench:
scratchpad/adam/clothesfit/ (NOTES.md, fitcheck.mjs, shotcheck.mjs, atan2check.mjs, threadprof-threads.mjs).

### Placed shoes (new wasm/accra-shoes: fit.rs, foot.rs, m4.rs, js.rs, lib.rs; landed in a88f1c3)

The placed shoes' maths runs in Rust on the page (shoesWasm.ts is the glue, placed.ts calls it): the body's feet and
legs found by their regions with K0 and the two foot frames (bodyOf, once a bake), the fit stood (stand, once a fit:
the stancer over the heel, easeAcross, the placements, B, the squeeze, the ankles, the shaft's weights and deep flags),
a boot's own weights a level (weigh), the pair's geometry a level (pairOf's index by material, the four bones and
weights a vertex, three's bounding sphere), a side read mirrored (mirrorGeo), and each pose's maps (shoeMaps: one call
into a kit that keeps the body and the fit, read through a view, nothing allocated a pose; it was about ten
Float64Arrays a pose). A pose the page presses itself (the Adam window, `?finish=0`) is pressed by accra-human's own
finish.rs, compiled into accra-shoes by `#[path]` (not copied, not edited) and driven by finishWasm.ts's
PoseFinisherWasm as the body workers drive it, so the page does not load accra-human's 1.4 MB module. `?shoes=ts` in
the playground runs the TypeScript (bodyTs and standTs in placed.ts are its twins; shoe.ts is unchanged but for
stanceRaw/restStreet split out of stanceStreet and an optional mirror argument on readShoeMesh/readShoeLevels).
The module is 143 KB.

Proof: 19 wearers recorded in the playground (`?finish=0`, level near; the 3 of the crowd and one person for each of
the 16 placed models, ages 17, 30, 38, 43), 152 poses with their full-rig bones and the skin before the press.
PlacedShoes itself run in Node both ways on them: the body, the fit stood, the pairs' geometries at three levels, the
sides and levels as read, each pose placed by the full rig and by the street alone and pressed on the page three ways
(bones, street, rest), and 60 edited fits a wearer (auto on, pitch 0/25/34, moved across, narrowed and widened: the
crowd's own fits never ease, these do, 104 by a move and 283 by a move and a widening) stood and placed: 27,085 typed
arrays (60,563,172 values) and 42,581 numbers, 0 differ. The page's own placing (Rust) matched Node's TypeScript on all
152 poses. Shots of 8 wearers (two boots, heels, flip-flops, mary-janes, clogs, cebo, skate shoes) from 7 sides each,
held still, Rust then the TypeScript on the same poses in one page: 56 of 56 the same to the byte.

Node, the steps again and again over the 19 (TypeScript -> Rust, the least loaded of four alternated pairs, load 30
to 40 from the other agents; every pair had Rust ahead): bodyOf 0.752 -> 0.226 ms; stand 1.036 -> 0.119 ms; a pair's
geometry 0.358 -> 0.244 ms; a shoe's sides mirrored 0.131 -> 0.102 ms; a pose placed by the street 2.68 -> 0.51 us, by
the full rig 2.48 -> 0.28 us; a pose pressed on the page (21,049 vertices) 0.73 -> 0.46 ms. No TypeScript kept.
On the page (Chrome uncapped, 60 people at the ladder's
levels, Rust): 6.1 us a call into placeStreet and drawn, about 9 calls a frame, 0.06 ms of a frame in all. The page
A/B against `?shoes=ts` was not taken: at a machine load of 85 to 108 the 30-person page was not ready in 15 minutes.

The pair's skeleton (the main session's change, not a port): three updated each pair's Skeleton every frame it was
drawn (its four matrices and a bone-texture upload), whether or not the pose had changed. Its update is now none, and
place() writes the four matrices and marks the texture once a pose (20 to 30 Hz at L2/L3). The person's root is
placed in the world (the mesh is not at identity), so the bind is detached (bindMatrix the identity): the shader takes
the bones' own matrices and the model matrix adds the world, as before, and a person who only moves along needs no
upload. Shots, held still, three's update and the attached bind put back against the new way: 4 of 56 the same to the
byte, 46 apart by 1 to 13 pixels of 576,000 (edge pixels: the old way's meshWorld^-1 x meshWorld in floats); walkers
followed mid-stride, the shoes on the feet. Its number (Chrome uncapped, 1280 x
720, 60 people at the ladder's levels, all 60 shod, 8 alternated blocks of 240 frames with three's update back on and
off, machine load 45 to 64): the page's render clock, where three ran the updates and the uploads, 0.27 ms a frame
less with it off (median of the block pairs); the main session had measured 0.41 ms. The whole main thread and the
frame interval swung by more than that between blocks at that load (6 and 8 ms), so 0.27 ms is the number kept.

TypeScript left in the shoes: the hand-over in shoesWasm.ts; the TypeScript bodies kept for `?shoes=ts` (bodyTs,
standTs, pairOf, weigh's loop, place's, shoe.ts's maths, which the clothes worker's finish.ts and the editor also use);
fitAt/lerpFit and stanceOf (a fit is a JSON object, a few numbers); the rig's streetMatrices, withHeel and restPose,
which stand and bodyOf hand to the Rust (other ports' code); pairOf's three attribute copies (typed-array set: a native
copy); drawn's gather of the legs' skin and pressRest/restoreLegsIn's scatter (a few thousand of the skin's vertices:
in Rust the whole skin would be copied in first, 63,000 floats, more than the gather); autoFit and toeJoints (the
editor's, autoFit runs the rig's TypeScript on every step); the three.js objects. Open, seen in the shots and the same
both ways and with the old skeleton (not this port): skin shows through cebo's toe and instep and at the high heels'
vamp, and toes past the flip-flops' straps. Note: finish.rs is compiled into accra-shoes, so a change to it means
`npm run wasm -- shoes` too. Notes: scratchpad/adam/shoes/NOTES.md.

## The rigs stepped in workers (14 Dec 2026, night)

Plan item 2 of "Adam at scale", for Kobina's "the main thread for WebGL only" and "a pretty fast crowd system". Up to
now each person's rig (wasm/accra-rig: the clips' blend, the feet's IK, the limits, the look, the face's mix, the
head's map, the street palette's layout) was stepped on the page's main thread, in Rust, every step its level asked
for. Now a pool of workers steps them, the same kernel on the same clips, and the page reads the answers a frame later.

- `src/human/rig/poolMem.ts` (new): the memory the page and the workers share (SharedArrayBuffer): a control block
  (posted, done, the calls' count, the face's shapes), the calls as f64 numbers `[code, slot, ...]` (`Op`, up to
  2^15 a frame), the answers per slot (root, head's matrix, both layers' state and the made flag in f64; the heeled
  street matrices, the street palette's rows and the face's weights in f32) and a step number per slot.
- `src/human/rigWorker.ts` (new): its own `RigBatch` and `Palette` (18 bones) built from the clips and the
  expressions the page sends once; each frame it waits (`Atomics.waitAsync`) on the posted count, makes the calls in
  the page's order, writes each stepped person's answer and then its step number, and counts its busy time.
- `src/human/rigPool.ts` (new): the page's side. `PooledHumanRig` is a rig like `WasmHumanRig` (both extend
  `RigCalls`, rig/wasm.ts, committed alone first in 8c23820): its kernel calls are written as numbers in place of
  made; `step` and `done` write a step; `take()` reads the answer when its step number has come. A microtask after the
  frame's code posts the frame's calls to each worker and wakes it. A new person goes to the worker with the fewest.
- `spawn.ts`: `HumanKit.load({ rigPool, rigPoolCheck })` makes the pool (null where the page cannot share memory, not
  cross-origin isolated, or with 0); `make()` gives a person a pooled rig first; `update` asks a step (`askPooled`)
  and takes the last answer (`takePooled`), carrying the root on at its rate between (`carryRoot`, as between a
  level's poses), then does with it what it did with a step's answer before (`afterStep`, the old code taken out
  whole). The street palette takes the worker's rows as they are (`StreetPalette.setLaid`, gpuSkin.ts): the layout
  in pal.rs is done in the worker too.
- Switch: `Quality.humanRigPool` (the workers' count), the playground's `?rigpool=N` (0: on the page as before).
  `?rigpoolcheck=1`: every person has a twin stepped by the page's own batch from the same calls, every number of
  every answer compared with `Object.is` (`kit.rigPool.check`); `=break` puts the twin's 50th step's dt off by 2^-30,
  to show the check sees a difference.

Wrappers (the game's): none. All of it is in Adam (src/human, apps/sandbox, tools/human); the kernel is unchanged.

### Proved

- **The same numbers, worker and page** (the playground, moving, `?rigpoolcheck=1`, cross-origin isolated, 0 page
  errors): 19 people, 20 s: all 19 rigs pooled, 21,969 steps, 20,514,743 numbers compared, 0 differ. 60 people, 30 s:
  all 60 pooled, 107,116 steps, 90,225,582 numbers, 0 differ.
- **The check sees a difference** (`?rigpoolcheck=break`, 19 people): 15,750 steps, 2,176 numbers differ, the first
  `root[2]` 1.21190213550678 on the page against 1.2119021355045811 in the worker, at step 50.
- **?rigpool=0 is the rig as before** (rig/wasm.ts split into `RigNames` and `RigCalls` for the two ways a rig runs):
  HEAD's wasm.ts against the new, in Node, the same seeded calls to both (bodies, clips, IK, grips, looks, faces,
  visemes, heels, removes): seeds 1 and 7, 24 people x 3000 frames each, 144,000 steps, 79,784,217 numbers, 0 differ;
  a broken control (one step's dt x (1 + 2^-30)) 942 differ. Committed alone as 8c23820.
- **The picture the same** (scratch lookcmp.mjs: the crowd held still, every person drawn from the pool's answer, from
  its page twin's, and from the pool's again; 39 views each: top, four obliques, eight round at the middle distance,
  eight at the eye, three people close from four sides, a face, the feet):
  - 19 people, the default cloth (L0 1 on the workers, L1 4, L2 11 and L3 3 on the GPU): 26 of 39 views 0 pixels
    differ; in the other 13 one person's clothes only (a navy top and khaki trousers, at L0, the live cloth stepped on
    the wall clock), as much between the pool and the pool again (12,903 px) as between the pool and the page
    (10,980 px).
  - 19 people, `cloth=skinned` (no live cloth): 39 of 39 views 0 pixels differ, both ways.
  - 60 people (drawn: L0 1 and L1 6 on the workers, L2 16 on the workers and the GPU, L3 16 on the GPU, L3 low 14 on
    the workers and the street palette; 53 in view): the check alongside, 20,944 steps, 17,914,498 numbers, 0 differ.
    In each of the 39 views the pool against the page differs by no more than the pool against the pool again
    (697,755 px against 805,229 in all). The worst six pairs looked at full size with their differences in red
    (p0_ring3, p1_ring1, p1_feet, eye_4, p0_face, p2_ring3): every differing pixel is on one woman, the L0 person with
    live cloth, and the same in both pairs. Everyone else is the same to the pixel, the street palette's people (the
    worker's rows, `setLaid`) included.
  - Looked at full size (the pool's sheets, 19 and 60): everyone posed, feet on the ground, shadows down, faces drawn.
    Seen both ways, so not from this change: a small tear at the back of a navy shirt's collar (19). The far people
    seen close at 60 are grey, faceted boxes: the compare holds each person at the level the playground's camera gave
    it (`ladder.pick` held), so its ring's camera comes close to far levels. The harness's doing, not the game's.
- **No jump from the frame's lag** (scratch jumps.mjs through the measuring queue, job
  20261214T032046-adam-rig-pool-jumps60: 60 people moving, 900 frames, each walker's travel a frame against its own
  usual step; a jump is over 2.5 times it and over 3 cm): with the workers 32,377 walker frames, 0 jumps, the largest step 1.37 times the walker's
  usual; on the page 33,595, 0 jumps, 1.39 times. Nobody drawn before a pose of it landed, either way; 0 page errors.

### Perf (from the measuring queue, 14 Dec 2026: the sessions stop measuring; the main Adam session runs every
measurement, one at a time)

street_bench through the queue's runner (M3 Pro, headless Chromium with the game's GPU flags, uncapped, 1280x720,
High's ladder, seed 7), the same build with `?rigpool=0` and `=1`, pages A B B A, three rounds of 240 frames a page.

**19 people** (job 20261214T031028-adam-rig-pool-street19, load 36 at the start, 18 at the end;
docs/perf/2026-12-14-street19-street19-rigpool.json):

| a page | rigpool=0 | rigpool=1 | rigpool=1 | rigpool=0 |
|---|---|---|---|---|
| people's update on the main thread (ms a frame) | 0.63 | 0.32 | 0.31 | 0.52 |
| main thread in the frame | 10.29 | 6.16 | 7.85 | 7.09 |
| main thread, all its tasks | 14.92 | 7.96 | 9.01 | 11.87 |
| frame p50 / p99 / worst | 11.91 / 34.99 / 227.7 | 7.33 / 24.07 / 44.4 | 9.03 / 27.92 / 259.1 | 8.13 / 65.26 / 185.8 |
| rig worker busy, steps (a frame) | | 0.40 ms, 9.1 | 0.32 ms, 9.2 | |

- The people's update halves, on both pairs: 0.57 -> 0.32 ms a frame (averaged), the rig's step and face gone from
  the page. The worker's busy time is about what left the page (0.3 to 0.4 ms for 9 steps a frame).
- The frame and the main thread's other tasks moved more than that (p50 10.02 -> 8.18 ms, all tasks 13.4 -> 8.49), but
  the two pages of one case are 3.8 and 1.7 ms apart: read those as noise round a small gain, not as the gain.
- Ready: 80.9 and 70.0 s with the workers against 14.8 and 9.2 s without. The worker stored the word that says its
  batch is made without waking the page, so the page's wait on it ran to its 60 s timeout before the kit loaded. Fixed
  in ac5af78 (`Atomics.notify` after the store); the answers and the frames after ready are not touched by it.

**60 people** (job 20261214T032010-adam-rig-pool-street60, load 16 at the start, 14 at the end;
docs/perf/2026-12-14-street60-street60-rigpool.json):

| a page | rigpool=0 | rigpool=1 | rigpool=1 | rigpool=0 |
|---|---|---|---|---|
| people's update on the main thread (ms a frame) | 1.40 | 0.92 | 0.89 | 1.36 |
| main thread in the frame | 9.83 | 9.10 | 10.05 | 9.01 |
| main thread, all its tasks | 11.62 | 11.29 | 11.90 | 10.51 |
| frame p50 / p99 / worst | 10.81 / 28.7 / 32.9 | 10.45 / 31.64 / 45.1 | 11.36 / 17.13 / 33.1 | 10.04 / 26.35 / 33.6 |
| ready (s) | 22.2 | 24.5 | 19.8 | 22.9 |
| rig worker busy, steps (a frame) | | 0.48 ms, 15.1 | 0.51 ms, 17.2 | |

- The people's update: 1.38 -> 0.91 ms a frame (averaged), the same on both pairs.
- The frame does not move outside its noise: p50 10.43 -> 10.91 ms, the two pages of a case 0.77 and 0.91 ms apart,
  the pages in order 10.81, 10.45, 11.36, 10.04 (no side ahead on both pairs). The main thread in the frame 9.42 ->
  9.57 ms the same way (9.83, 9.10, 10.05, 9.01). At 60 people on High the frame here is the render's (8 ms); the
  rigs were about half a millisecond of it.
- Triangles a frame differ page to page on both sides (60: 2.14, 3.51, 1.94, 2.11 M; 19: 1.94, 1.70, 2.99, 2.98 M):
  they follow the levels the ladder holds when the rounds are taken, and the pool changes no geometry and no answer.
- Ready: these pages loaded after ac5af78 (the job began 03:26:09, the fix was saved 03:26:43, the first page with
  the workers loaded after the empty plaza and the first page without, over 30 s in), 24.5 and 19.8 s against 22.2 and
  22.9 s: the 60 s is gone.

```
Perf: Adam's rigs stepped in workers (Quality.humanRigPool)
Scales with: the people stepped a frame (their levels' rates; High's ladder caps L0 1, L1 6, L2 16, L3 160, L4 1300)
Frame, rigpool 0 -> 1 (street_bench, median of 3 rounds x 240 frames, the two pages of each averaged, M3 Pro,
  headless Chromium uncapped, 1280x720, High):
  19 people: p50 10.02 -> 8.18 ms, p99 50.13 -> 26.00, worst 227.7 -> 259.1 (the pages of a case 3.8 / 1.7 ms apart)
  60 people: p50 10.43 -> 10.91 ms, p99 27.53 -> 24.39, worst 33.6 -> 45.1 (the pages of a case 0.8 / 0.9 ms apart)
Draws / triangles / heap: the same within the pages' spread (60: 608, 630 -> 604, 575 draws)
Main thread: the people's update 0.57 -> 0.32 ms a frame at 19, 1.38 -> 0.91 at 60
Worker: one, 0.32 to 0.51 ms busy a frame for 9 to 17 steps (longest frame's job 3 to 7 ms)
Memory: a worker's clips' frames 1.9 MB and the kernel (128 KB of wasm); download: none (the same wasm and clips)
Per preset: 1 on every preset (measured on High only)
Bench flight: not run (the game does not spawn Adam's people yet)
Not measured: Low, Medium and Ultra; other machines and browsers; a capped 60 or 120 Hz run; two workers
```

The presets: 1 on every preset. On High the pool takes 0.25 ms (19 people) to 0.47 ms (60) a frame off the main
thread, which is what Kobina asked for, and the frame is the same within what can be seen at this load. One worker is
busy half a millisecond a frame at 60 people, so one is enough for several times that crowd; a second was not
measured. On Low and Medium it is unmeasured: the same work leaves the page, and a page that cannot share memory falls
back to the rigs on the page by itself.

Taken before the queue, not to be read as the result:
- A first street_bench at 19 people (M3 Pro, headless Chromium uncapped, 1280x720, High; load 48 at the start, 115 at
  the end), cut off by a 30 s page load on its fourth page, so A B B only: the people's update on the main thread
  (who is seen, the ladder's pick, each person's update and walk) 1.04 ms a frame with the rigs on the page, 0.48 and
  0.45 ms with one rig worker; that worker busy 1.0 and 4.0 ms a frame for 8.7 and 4.8 steps a frame (its busy time
  counts the time the machine took it off the core). The frame
  itself (p50 27.3, then 17.0 and 26.6 ms) moved with the load, not the change.
- The kernel's CPU time a step in Node (scratch stepbench.mjs, `process.cpuUsage`, 60 people every frame; wall time
  meant nothing at that load): what the page did a step (the step and the face) 42 to 50 µs; what the worker does
  (the step, the face, the head, the palette, the state copied out) about 50 µs.

### The TypeScript left, and why

- rigPool.ts: the calls written as numbers and the answers read (a few numbers a person a frame into typed arrays, the
  hand-over itself), the workers made and woken (Worker, Atomics: browser calls), the twin check (a test's glue).
- rigWorker.ts: the calls read and passed to the kernel's methods one by one, the answers copied out of the kernel's
  views (the hand-over); the wait and the count (Atomics, performance.now).
- spawn.ts: when a person steps and with what (its level, out of view, a switch): orchestration, as before.
- rig/wasm.ts `RigNames`: the clips', channels' and visemes' names to ids, once a kit (strings, Maps; nothing a frame).

### For the other sessions

- `src/rail/flagmen.ts` (the railways session's, untracked) loads the kit with `pool: this.q.humanPool`; add
  `rigPool: this.q.humanRigPool` there for its flagman's rig to step in the workers. Left for its owner.

### Not checked

- The game itself (it spawns Adam's people only as the flagman, off on every preset).
- Other browsers; a page that is not cross-origin isolated (falls back to the page by `canShareRigs`, not run).
- A capped 60 or 120 Hz run.

## The open items of Adam at scale (14 Dec 2026, night)

A side session ("Adam: open items, cheaper far faces and skin, look faults"), working alone while Kobina slept: the plan's
open items, each fixed and proved or written down with its reason. Four helpers looked for the look faults' causes. The
machine was loaded all night (load 50 to 150: the other Adam sessions' builds and browsers). From 03:25 Kobina's order
held: no session times anything or opens a browser; every measurement and look run is a job in the main session's
queue. So what was not measured before then went through the queue; its results are folded in below.

Commits: 4e68afd (the hair keep off on Low), ad3196e (faces by their height on the screen, off until checked), 09722cf
(skin influences by level: the tools and the findings), 0ab609f (the faces' rule on, at half a pixel), bee5a69 (the hair
keep off on Medium), 34d2b76 and 9675da6 (the GPU's press at rest drawn with its own hide; nearcheck's collar views),
814610f (garments stand off by their layer: the pocket patch), 4dcd3fc (chains rest on the clothes).

### 1. Faces held by their height on the screen, not by level (ad3196e; on at half a pixel, 0ab609f)

Asked: past the near level, stop a person's face tick, weights upload and expression texture where its move is under
half a pixel. That is already so, but by level and not by size. The ladder's middle and far rungs have `face: false`: no
face tick, no weights made, no expression texture written. The near level and up tick every pose.

Measured first (tools/human/scale/facemoves.mjs, `.cache/human-scale/facemoves.json`): each level's largest face move
against Neutral, over the vertices it draws, seed 7's eight people, in mm a metre of stature:

| Level | idle life (blink at 1, breath) | a moving mouth (each viseme and preset at 1) | half a pixel at |
|---|---|---|---|
| close | 15.36 | 15.36 | 33 px / 33 px |
| near | 11.03 | 15.31 | 45 / 33 |
| middle | 6.12 | 13.11 | 82 / 38 |
| far | 5.38 | 9.97 | 93 / 50 |

(jawOpen alone 45 mm; a saccade's 1.8 degrees 0.7 mm; the eyes are not drawn at far.)

The middle level is 35 to 110 px tall by its own range. So a talking middle-level face above 38 px tall, and an idle one
above 82 px, moves more than half a pixel while held. The caps also take people down a level whatever their height. With
60 people on High walking round the camera, the middle level's lower part held people 154 to 1,392 px tall (249 at the
median, 1,952 samples over 60 s). There a held face missed 1.5 px blinks and 3 px visemes. The far level (8 to 35 px)
is under every line.

Built (Adam's own code; only the switch that decides whether a face is ticked, as the rig-pool session asked):
- `src/human/ladder.ts`: FACE_MOVE (the table above), FACE.px, and faceShows(px, level, mouth, on), with the ladder's
  own room either side of the line (UP 1.12, DOWN 0.9). The ladder's pick sets each person's `screenPx`.
- `src/human/spawn.ts` faceTicked(r): on the ladder, a face is ticked while its largest move (a moving mouth's, or idle
  life's alone) is FACE.px or more at the person's height on the screen. The far stand-in is never ticked. Off the
  ladder, or with FACE.px 0, the rung's `face` decides as before. Called where `update` ticks the face and in the rig
  pool's `askPooled`.
- `apps/sandbox/street-life.ts`: `?facepx=<px>` (0: the levels' rule, as before), and FACE on `window.__street`.

So the rule ticks more faces, not fewer. In the 60-person crowd on High, the levels tick 25 faces (L0 1, L1 7, L2 17).
The rule ticks all 60: every one of the 35 middle-level people is above its line. Because the rule costs more, FACE.px
was committed at 0 (the levels' rule) until its look and cost came back; both did (below), and it is 0.5 since 0ab609f.
There is no Quality field: half a pixel is a rule of the look, the same on every preset. `?facepx=` is the A/B (0: the
levels' rule).

The upload: three.js sends a material's array uniforms at every draw, changed or not (it keeps no cache for arrays).
So a held face's 96 weights, its eyes' matrices and its seal are sent anyway. What sending them costs is queued
(toggleab `--part=expruni`: the uniforms skipped in the context, the same page).

The look (queue job 20261214T032507, facelook.mjs: one held page, the same bodies, hair hidden by Adam's own switch;
sheets in `.cache/human-scale/face-look/`), looked at full size:
- The rule against every face made: 0 head pixels changed by 16/255 or more at any level (L0 1 head, L1 5, L2 8, L3
  21); the face views' face boxes 0 to 5 px, most by 1/255. The crowd view's 884 px are the stats panel's numbers. So
  the rule draws what making every face draws.
- The levels' rule against the rule: 5 of 22 middle-level heads changed by 16/255 or more (up to 36/255; 228 to 326 px
  tall, 3 of them talking), and the middle-level face views 3,919 to 11,041 px of the face box (up to 111/255): the
  eyes' turn held stale. That is what the levels' rule got wrong and the rule now draws.
- Not covered: 2 of 8 face views missed their face (one on a chest, one on the grass: the aim did not follow a turned
  body); hair hidden; one held pose; daylight only.

The cost (job 20261214T032508, toggleab `--part=face`, 60 people on High, alternated blocks of 30 frames in one page,
load 7.5 to 11): 18.1 faces ticked a frame against 12.3; the main thread's update and render 10.895 ms against 11.050 by
the blocks' medians, +0.055 ms by the pairs' median: in the noise. Sending the held faces' uniforms (`--part=expruni`):
8.350 against 8.255 ms, +0.075 by pairs, also noise, so they are left as they are.

```
Perf: faces ticked by their height on the screen (FACE.px 0.5)
Scales with: the people at the middle level above the line (High's cap 160; 35 of 60 in the playground crowd)
Frame, before -> after (main thread's update + render, median of alternated 30-frame blocks, M3 Pro, 1280x720, High,
  60 people, load 7.5-11): 11.050 -> 10.895 ms by blocks, +0.055 ms by pairs' median: no difference above the noise
Draws / triangles / GPU MB: unchanged (the face is drawn the same; only whether its weights are made changes)
Faces ticked a frame: 12.3 -> 18.1   Worker: in the rig pool's workers when it is on, the same count
Per preset: 0.5 px on all (a rule of the look)
Bench flight: not run (people are not on the flight)
Not measured: other machines; Low and Medium (fewer middle-level people above the line than High)
```

### 2. Skin influences by level (09722cf, nothing changed)

What the GPU skinning reads, by kind and level, at 60 people on High (tools/human/scale/vtxinv.mjs: each drawn mesh's
skinning program and its index and weight buffers in one frame; vertices counted once for the screen and once more
where the mesh casts):

| Kind | Level | Reads | Vertices drawn + cast | Influences carried a vertex (mean) |
|---|---|---|---|---|
| shoes | L1 / L2 / L3 lower | 4 from the bone texture | 135k / 102k / 291k | 1.00 / 1.17 / 1.02 |
| body | L2 and L3 upper, full rig | 8 (ADAM_SKIN8) | 47k | 2.44 |
| garments | L1 to L3, full rig | 8 | 26k | 5.6 to 6.2 |
| body, other, layer | L3 lower, street rig | 4 | 54k | 1.47 |
| garments | L3 lower, street rig | 4 | 8k | 3.5 |
| body, garments | L1, L2 by the workers | none (posed in Rust, sent) | 210k | |
| hair, jewellery | all | none (placed, not skinned) | 870k, 527k | |

All the people's vertices a frame, screen and shadow: hair 870k, shoes 529k, jewellery 527k, other 334k, body 204k,
garments 144k, layer 13k: 2.6 million. The 8-influence reads are some 120k vertices. The shoes read 4 on 529k, where
nearly every vertex carries one.

What the look needs (tools/human/scale/skincut.mjs, `.cache/human-scale/skincut-*.json`): every person skinned on the
CPU with all its influences, then with its K heaviest renormalised, as the shader would with fewer read.
- Near data (8 carried), read as 4: the body's p99 1.03 mm a metre of stature, its largest 4.47, which is 1.0 px at the
  near level's tallest uncapped (224 px). Garments' largest 5.8 (1.3 px). Reading 2 or 1 is worse.
- Street data (4 carried), read as 2 at the middle level: the body's largest 7.15 mm/m (0.48 px at 67 px). Read as 1 at
  the far level (the ADR's cut, levels.rs INFLUENCES): the body's p99 0.43 px, largest 0.70 px at 35 px; garments
  5.29 px.
- The caps put people of any height in the lower levels (154 to 1,392 px in the middle level's lower part of the same
  crowd). A cut that is under half a pixel at a level's own heights is 5 to 20 times that on the capped people.

So no cut by level is safe as the levels stand. A cut by height on the screen, the way the faces now go, is the form
that would be.

What an influence costs the GPU a vertex (skinread.mjs, queue job 20261214T034901 after a first run whose frames were
snapped to 1.2 ms steps; 48 M vertices a frame on points clipped, so the vertex work is all there is; four rounds each,
load 8 to 10):

| Influences read | ms a frame | ms a million vertices |
|---|---|---|
| 1 | 10.3 | 0.215 |
| 2 | 10.2 | 0.213 |
| 4 | 10.3 | 0.215 |
| 8 | 15.5 | 0.323 |

On this M3 reading 1, 2 or 4 costs the same; only 8 costs more, about 0.11 ms a million vertices. So the shoes' 4 reads
against the 1 they carry cost nothing to cut (0 of 529k vertices' worth), and the 8-influence reads (about 120k
vertices a frame at 60 people on High) cost about 0.013 ms. Nothing here is worth a cut or its look risk; item 2 is
closed with nothing changed. Not measured: other GPUs (a phone's or an integrated one may price the reads otherwise).

### 3. Skin slivers at the shoe's ankle collar

Two faults; the ankle helper's notes are in the scratch folder (ankle.md), and its shots are in
`.cache/human-scale/fault-ankle/`.

- **The GPU path drew one pose's press with another pose's hide.** Fixed, 34d2b76 (and nearcheck's views, 9675da6).
  - `src/human/wardrobe/shoes/placed.ts` pressRest set the foot's hide once a fit, from whichever came first. For a
    person drawn by the workers before the GPU, that was a walking pose's hide, drawn with the still pose's press.
  - Skin hidden in the walk but outside the shoe at rest left holes into the shoe. Skin hidden at rest but not in the
    walk came through it.
  - Measured in the page before 03:21, hidden skin outside the shoe: an airmax 408 mm² with that hide against 132 with
    the press's own; a cebo 222 against 71; another airmax 136 against 0.
  - The fix: each press at rest is drawn with its own hide, set once when it comes (`restHide`). `?shoehide=first` keeps
    the old way. Nothing a frame. TypeScript glue at the stage, nothing to port.
  - The look (job 20261214T033017, no timing): the two hides differ by 0 to 22 triangles a person over 12 near people.
    The collar views (each foot from six sides, above and low, the press's own hide then the walking pose's) were made
    of 5 people only, in four shoe kinds (striped shoes twice, a cebo, flip-flops, sneakers), whose hides differ by 0 to
    3 triangles; the combat boots' wearer got no collar views, and the people with 7 to 22 (an airmax, flip-flops, a
    cebo, the boots) were not picked. In those 80 views no pixel differs by 16/255 or more outside the stats panel, which
    is to be expected with so few triangles apart. So this look says nothing about the people the mismatch hits most.
    34d2b76's message says "six shoe kinds" and the airmax and boots among them: that is wrong, and is corrected here.
    The ones with the most apart, shot again (job 20261214T041919, `.cache/human-scale/fault-ankle/resthide2/`): the
    `--wear` shoes land on whoever is first in the page's order, which moves from run to run, so of the four named only
    man-1 990 (cebo, 10 triangles apart) was there and shot; older-man 278 came out in the combat boots, 0 apart, so no
    views; man-1 540 and man-1 832 were not in that crowd. His 32 collar views (each foot from six sides, above and low,
    rest then walk; sheets `resthide2-990-L.jpg`, `-R.jpg` in my scratchpad): each pair alike, no sliver at the collar's
    edge in either. Both show the second fault (skin cutting jagged notches into the shoe's walls at the collar, specks
    on the toe), below. The three most apart in that crowd in their own shoes (man-1 168 suede sneaker 13, man-1 300
    airmax 11, man-1 659 airmax 9) were queued by name (job 20261214T044243), but none of them was there: without
    `--wear` the seed-7 page holds another twelve. The three most apart in that crowd, in their own shoes (job
    20261214T044515, `.cache/human-scale/fault-ankle/resthide4/`): older-woman-1 910 airmax, older-man 317 skate shoes,
    man-2 446 cebo, 32 collar views each (10, 10 and 9 triangles apart in that run; 10, 15 and 18 in the one before:
    the count moves with the walk's phase). Each rest and walk pair, cropped below the stats panel and compared in
    ffmpeg: 0 pixels differ by 16/255 or more in all 48 pairs (two different views of the same person give an average
    difference of 120/255, so the count works). Looked at too: no sliver at the collar's edge in any. So the two hides
    draw the same: the mismatch 34d2b76 fixed was real in the data and invisible on the four people it hits most. The
    slivers a viewer sees there are the second fault, below: skin through the cebo's welt at the toe (446), specks
    through the slip-on's upper beside its elastic gusset (317), the jagged notches at 990's collar. In 910's view from
    above, thin skin-coloured lines run out of the shoe's opening, the same in both hides; the camera is inside the shin
    there (see below), so it is likely its near plane, not proved.
  - Seen in those views: the "above" views' flat brown band is the camera inside the shin (its near plane cutting the
    leg), not a fault; skin in an oxford's throat between the laces and the collar; jagged skin along a heel counter's
    top. Those are the second fault, below.
- **Skin over the shoe on both paths: not fixed.**
  - What shows: the cebo's facing seam, between its laces and V-notches at the collar's front, and a 0.5 to 5 mm band
    out of the high heels' inner wall.
  - With the body hidden the shoe is whole there, so the slivers are skin.
  - Found: the throat's extra push (shoe.ts footHide `deeper`, finish.rs foot_hide) stops at its 12 mm limit on
    vertices joined to shin skin 135 to 156 mm up. The press's height in each cell (import.mjs hideMaps) is set by the
    shoe's highest triangle, laces and facing edges included.
  - Two changes were tried in copies, in a Node probe that times nothing, and neither is better everywhere:
    - a 30 mm push limit: the cebo worse;
    - the press under the lowest closed top of the 3 × 3 cells round: the mary-janes 930 to 522 mm² and the heels
      1,831 to 1,532, but the airmax 1,309 to 1,701.
  - Next: the probe on a street person's eased fit and a walking pose. The winner goes into shoe.ts and finish.rs alike,
    bit for bit.
- Also left: on the GPU path, collar skin weighted half to the foot and half to the shin drifts 5 to 22 mm against the
  rigid shoe as the ankle bends. That comes from pressing once at the still pose, the GPU path's no-work-a-frame trade.


### 4. The flat dark-blue top (f32ecf1c at 2.00, 7.92, seed 7)

Already found and fixed by the clothes' look port in 0b0a187. The live cloth's first frame, taken before any pose was
sent, was its made rest drawn over the walking body; a frame in no pose is no longer drawn. Checked there: in three
loads out of three the top is whole from every side.

### 5 and 8a. Braids off the scalp in black flakes; hair cards off a woman's temple: written down for Kobina

The hair helper's notes are in the scratch folder (hair.md); the sheets are in `.cache/human-scale/fault-hair/`.

- The cause is his hair project's LOD 3, which Adam's near level grows by design (ADR-0012; `hair/lod.ts` hairOrderAt
  grows `lod: max(o.lod, 3)` for 'street', so HAIR_AT.near.lod 2 is never read).
  - His LOD 3 stand-ins are 3.16 times as wide as at LOD 0 (standIn.ts STAND_IN_SHARE[3], about 24 mm) and twisted up to
    ±0.45 rad, so one edge sits about 5 mm into the skin and the other 5 mm off it: these are the black flakes.
  - At LOD 3 cornrows are one flat ribbon a row (braids.ts), and long locs are three-sided prisms 2.1 times their girth
    (locs.ts).
- Adam places them where his own head has them, to the millimetre. The cornrow stand-ins measure −5.2 / −3.0 / 1.2 /
  5.1 / 8.0 mm off the skin (p1 / p10 / p50 / p90 / p99) against −4.8 / −3.2 / 0.8 / 4.7 / 6.5 on his head.
- Not from Adam's other parts:
  - The same with `?gpuskinnear=0` and with `?hair=ts`.
  - The same in his own viewer at LOD 3.
  - LOD 2 and LOD 0 are clean.
- Options for Kobina, none taken:
  1. Near grows his LOD 2: a one-line change in lod.ts, 2.7 to 4.9 times the near hair's triangles (cornrows 1,426 to
     6,920; about +60 to 90k triangles at 16 near people, in the hair pass and its shadow; the frame cost is to be
     queued if he wants it).
  2. He changes LOD 3's stand-ins in his project.
  3. Leave it: at the near level's own sizes a flake is 1 to 3 px; it shows when a cap pushes a close person to L2.
- Found on the way, and Adam's own: posed, the near hair slides 1.5 to 6 mm on the scalp.
  - The hair is carried by the street rig's head (spawn.ts, posed.ts headMatrix), but at the levels skinned by the full
    rig the scalp follows the full rig's head. pose.rs splits the neck's and the spine's turns over more bones, so the
    full rig's head stands a few mm elsewhere.
  - The gap is one translation for the whole cranium: 2.33, 5.85 and 1.49 mm on three women.
  - The cause confirmed (job 20261214T032715, no timing; one fresh worker pose each, the cranium's skin against each
    map): with the street head's map the skin is 0.98 (long locs), 2.6 (box braids) and 1.87 mm (cornrows) off at the
    median, p99 2.37 / 3.44 / 2.55; with the full rig's head's map 0 mm at the median, p99 2.28 / 1.15 / 0.94.
  - The fix (2baa2e5): Human.pose_hair_head (api.rs) makes the full rig's head bone's matrix of the last
    pose after the street head's map from the rest, both found once when the rig loads (rig.rs Rig.hair_head). The
    body worker sends it with every full-rig pose and with the GPU path's bones (Posed.hairHead, 12 floats); the figure
    carries the hair by it (StagePose.hairHead, followHair) and keeps the street head for the expressions. The street
    skin's levels are as before. `?hairhead=street` in the playground keeps the old way (figure.ts HAIR_HEAD).
  - Proved in Node, timing nothing (tools/human/scale/hairheadproof.mjs): against the formula the check above used, over
    12 bodies and 60 random street poses each, after pose_bones and after a whole pose: 1,440 checks, the largest
    difference 3e-8 (floats against doubles); street_from_rest, rewritten round the same helper, the same bits as the
    build before it on all 12 bodies.
  - Cost: a 3 × 4 by 3 × 4 product in the worker a pose, 48 bytes sent, and one Matrix4 a pose on the page (as the
    street head's beside it; the pose holds both, so no shared scratch). Not timed.
  - Its look (job 20261214T040927-adam-open-items-hairfix-look, three women at near, 57 poses each, 15 views, the fix
    on the workers' path and the GPU's, and the street head as before; `.cache/human-scale/fault-hair/fix/`):
    - The map the hair rides against the full head's: 1.7e-9 to 1.3e-8 with the fix on both paths (5.5e-4 to 7.9e-3
      before).
    - The cranium's skin (the top 15 cm) to the hair's map, p10 / p50 / p90 / p99 mm: woman 516 (box braids) 7.95 /
      7.95 / 7.95 / 8.19 before, 0 / 0 / 0 / 5.29 after; woman 88 (long locs) 2.28 / 2.28 / 2.28 / 2.62 before, 0 / 0 /
      0 / 1.74 after; older-woman-1 910 (cornrows) 0.78 / 0.78 / 0.78 / 1.21 before, 0 / 0 / 0 / 1.14 after.
    - The 1% tail is skin a rigid hair group cannot follow (the top 15 cm takes in the brows, the lids and the temples,
      which the face's own bones move). Not traced vertex by vertex: a Node try failed to line the posed vertices up
      with the weights file's order.
    - The shots, side by side (before, workers' fix, GPU fix; six views each): woman 516's box braids, whose scalp cards
      were half buried before, cover the head in every view after; woman 88's and 910's move a hair's width; the
      workers' path and the GPU's alike; no card off the scalp in any view.
  - ```
    Perf: the hair carried by the full rig's head (2baa2e5)
    Scales with: the people posed on the full rig (L2, L3's upper part), the ladder's caps a preset
    Per pose: one 3 × 4 product in the body worker, 48 bytes sent, one Matrix4 on the page; nothing a frame otherwise
    Frame, before -> after: not timed
    Not measured: the frame (one small product a pose is under what the queue can see); other hardware
    ```

### 6. Grey between the lips: written down for Kobina

The mouth helper's notes are in the scratch folder (mouth.md); the sheets are in `.cache/human-scale/fault-mouth/`.
The fault is the near level (L2), every person, not the face code.

- **Closed mouth.**
  - tools/human/levels.py keeps 22 of the lip seal's 146 vertices at near (close keeps 91). That leaves 64 triangles at
    the lips against 218 at close.
  - The lower lip's top becomes one wide triangle whose corners carry the editor's normals, pointing up at the crest.
    Only the far level makes its own normals (OWN_NORMALS), and NMIN 0.3 allows up to about 72° between a triangle and
    its corners' normals.
  - So a 2 to 3 mm band facing the camera is lit like a flat top: the pale strip. The kept columns of the two lips do
    not meet, so the seal cannot shut the slit: the slivers at the corners and the gap seen from below.
  - Proof: the level's own normals put on the 15 worst vertices in the page took the strip away.
- **Open mouth.** The near level has no teeth and no tongue (levels.py PART_LEVELS), and nothing darkens the mouth's
  lining: only the teeth and tongue get the depth darkening (eyes.ts patchMouth). So the inside reads flat pale grey.
- **Why it is seen full size:** Low's caps put the nearest people at L2 at any size, and Medium's put all but the
  nearest two there.
- **Ruled out:** the face code (the same weights shut the lips at L0 and L1), GPU skinning (the same with CPU skin) and
  the materials.
- **Not fixed tonight.** Every fix of the closed mouth changes levels.bin's near body. Each garment's hide mask is baked
  by body triangle index, so the whole wardrobe would have to be re-imported, and the packs are shared and in use. The
  open mouth's fixes are a draw-call trade (teeth and tongue at near: up to +8 draws on Low, +16 Medium, +32 High, +48
  Ultra) or a change to every level's mouth.
- **Options, cheapest first:**
  1. Near keeps the seal band and uses its own normals at the lips, then the packs are rebuilt.
  2. Teeth and tongue kept at near, or the lining darkened by the existing uTtMouth.
  3. More L1 people on Medium.
- The look (job 20261214T032638, `.cache/human-scale/fault-mouth/`): the shadow twins are ruled out (L2 with them on
  and off shows the same pale strip on the lower lip, the same slit from below, the same flat pale inside an open
  mouth); L1 seals the lips and has its teeth and tongue. At the game's sizes the strip and the pale inside read clearly
  at 1 m and 2 m (the person 3,300 and 1,650 px tall) and faintly at 3 m. On Low the nearest people are L2 at any size,
  so this is seen.
- Seen besides at L2, not at L1: hair cards inside an open mouth from below; scalp patches at an afro puff's parting
  (his LOD 3 hair); a grey jagged line across a white one-shoulder top's chest (not checked: possibly a layer under it,
  as 8b); the top's strap a coarse flap at the shoulder.

### 7 and 8b. A stiff chain; a pale pocket patch (4dcd3fc, 814610f)

Both fixed in Adam's code, proved in Node, looked at through the queue and committed (the pocket first: the chain's
spawn.ts uses view.ts garmentPush). The chain helper's notes are in the scratch folder (chain-pocket.md); the shots are
in `.cache/human-scale/fault-chain/`.

- **The stiff chain (seed 7, 19-crowd #8, older-man 278: a herringbone over a polo, not a zip-up).**
  - Cause: the chain's rest was found against the bare body's skin only (placed.ts bodyOf, jewel.ts / chain.rs
    chainSkin). It hugged the neck under the collar, and its rigid front, sized to the bare neck, cut out through the
    shirt.
  - Fix: jewel.ts dressedSkin and its Rust twin chain.rs dress move the neck's, torso's and upper arms' skin out along
    its normal past the garments over it, plus each garment's stand-off as drawn and 2 mm. The rest is found on that
    skin as before; without clothes, the skin is used as it was. The jewels are told the fit's garments (spawn.ts,
    driver.ts), and rests are keyed by the clothes too.
  - Also fixed: the one rest worker kept only the last person's skin, so another person's next rest failed with "no
    skin for this body".
  - Proved (Node, five people's dumps, four stand-offs):
    - the dressed skins of TypeScript and Rust differ by 0 floats, and the rests are the same to every number;
    - with no clothes, the rests are the same as before the change.
  - At close, the herringbone rises 14 mm and the cuban link 29 mm.
  - Still wrong:
    - the chain stays rigid on the chest bone;
    - at the middle level, a collar over about 18 mm out leaves the chain no rest, so it falls back to its default place.
  - Cost: the rest worker only, once per body, clothes and level. Its 'skin' message now carries about 1 MB.
- **The pale pocket patch (seed 7, 12-crowd #7, man-1 168).**
  - It is not a pocket: the grey chino shorts come through the untucked plaid shirt at the near and middle levels.
    Woman 516 (a skirt under a tank) and woman 88 (trousers under a tank) have the same.
  - Cause: every garment stood off the body by the same amount (view.ts LEVEL_PUSH), so a coarse top cut up to 6 to
    8 mm into the bottom under it.
  - Fix:
    - fitter.ts writes each garment's `under` (the body garments fitted before it);
    - view.ts gives each its own stand-off, LEVEL_PUSH + LAYER_PUSH × under, with LAYER_PUSH near 8 mm, middle 6 mm,
      far 20 mm (not measured).
    - Kobina's LEVEL_PUSH is unchanged; the editor and close levels are unchanged.
  - Cost: a uniform value set at a fit or a level switch, the same program, nothing a frame.
  - Not checked: whether tops look fuller at near; a 2 cm fold on woman 88 in one held pose at middle.
- The looks (jobs 20261214T033604 to -033607, no timing; looked at full size):
  - The herringbone over the polo, close and near, 18 views each, against the same pose rested on the skin alone
    (`after-p8-pairs.jpg`, `after-p8-near-pairs.jpg`). Before, the chain went into the shirt: its front half under the
    placket at close, nearly all of it hidden at near. After, it lies on the shirt all round at both levels; at the back
    it rides on the collar's top.
  - Four more wearers at close: the cuban link over the plaid shirt (before into it, after on it), two rope chains and a
    long-link chain over tanks and a V-neck (the same both ways: they already lay on skin). Seen in passing, in the
    before too: the plaid shirt shows skin through holes at both shoulders.
  - The pocket, at near and middle, ten views at the hips each, against LEVEL_PUSH alone (`poke-after-*-pairs.jpg`):
    the before shows the grey shorts and trousers through the plaid shirt and the tanks in patches (up to a hand's
    size on woman 88's tank); the after shows none, at both levels, on all three. The pink on woman 88's tank is its
    own side panels (the same with the trousers hidden).
  - But not every outfit: the near check of the 12-person crowd (job 033608, `nearcheck-after-near/near-all-*.png`)
    shows a grey skirt through a red top's lower back in large patches with the push in, on the workers' path and the
    GPU's alike (most likely older-woman-2 562, a one-shoulder blouse over a bodycon skirt; the mouth job saw a grey
    jagged line across the same top's chest). So 814610f's title says more than is so: the three outfits the probe
    measured are clean, this one is not.
  - Not 562 (job 20261214T041724, her garments dumped at near and middle for the Node probe): her bodycon skirt never
    comes through her one-shoulder blouse, 0 of 103 points at near and 0 of 21 at middle, at rest and posed, even with no
    push. In the crowd shot she is the woman at the left in a one-shoulder top over a tan skirt, clean. The fault is on
    the woman at the right, in a maroon long-sleeved top over a long grey skirt. The four women the list for seed 7 names
    (88, 562, 516, 74) do not wear that, and the chain job's 74 is in a blue sleeveless dress with long grey hair, so the
    list I took her from does not match that page.
  - Who she is (job 20261214T044130 listed the near check's own crowd and where each stands in its view; their DNA
    saved, garments in `dna.wardrobe`): woman 714, `women-hoodie` over `women-skirt-midi`, two puffs, beside man-1 752
    in a bomber jacket, jersey shorts and sneakers, at 0.80 across the view, where the shot has them.
  - Her garments in the Node probe (job 20261214T044515; points of the skirt outside the hoodie's drawn triangles, how
    many and how deep, with the hoodie stood off that much more than the skirt):

    | Who, level | +0 mm | +8 mm | +12 mm | +18 mm | +25 mm |
    |---|---|---|---|---|---|
    | woman 714 near, rest | 16/84, to 19.6 mm | 4/84, 11.6 | 3/84, 7.6 | 2/84, 1.7 | 0/84 |
    | woman 714 near, posed | 16/84, 19.8 | 4/84, 11.9 | 4/84, 7.9 | 2/84, 1.9 | 0/84 |
    | woman 714 middle, posed | 7/24, 11.8 | 3/24, 26.2 | 3/24, 22.3 | 1/24, 16.6 | 1/24, 9.9 |
    | woman 717 (hoodie over a maxi skirt) near, posed | 15/96, 20.5 | 6/96, 12.5 | 4/96, 8.5 | 2/96, 2.6 | 0/96 |
    | woman 717 middle, rest | 2/20, 29.7 | 2/20, 20.8 | 2/20, 16.4 | 4/20, 29.3 | 5/20, 22.5 |
    | woman 283 (polo over a flared skirt) near | 6/80, 4.5 | 0/80 | 0 | 0 | 0 |

    The layer push 8b put in is 8 mm at near and 6 mm at middle (view.ts LAYER_PUSH). It clears the polo over the
    flared skirt, as it cleared the three outfits before. It does not clear a hoodie over a skirt: at near 4 of 84
    points stay out by up to 12 mm, and only 25 mm clears them; at middle some never clear. Pushing every garment fitted
    over another 25 mm out would make every such top stand off and leave the chains no rest (over 18 mm a cuban link
    finds none), so the push is not the way. The hoodie's hem is fitted to the body where the skirt's waistband stands
    out from it: the fix belongs in the fit, an outer garment fitted over the inner one's surface where it covers it
    (in Rust with the clothes' loops, once a fit). Not built: it changes how every layered outfit sits, so it is
    written down for Kobina and the main session.
  - The `?jewel=ts` twin in the page (job 033606) is not usable as an A/B. Its placements look 13.6 mm apart (the same
    turn, the TypeScript one higher and 3.9 mm forward), but the Rust run's info was written after its skin-only
    "before" shots (shoot.mjs `--both=1` rests the chain on the bare skin again before writing info.json), so it holds the
    skin rest and the TypeScript run the dressed one: the 13.6 mm is the clothes' lift, not a disagreement. The views
    differ over the whole frame (sky and ground too) between the two page loads. The Node proof (0 floats differ, five
    people, four stand-offs) is the evidence that Rust and TypeScript agree.


### 9. The hair keep at 16 MB (Low) and 32 MB (Medium) (4e68afd for Low)

The near, middle and far levels grow the same cards (`hair/lod.ts` hairOrderAt). So a person asks for its hair again
only on a switch to or from L0 or L1, and Low draws neither. Low's crowd of 60 (tools/human/scale/hairwatch.mjs, the
crowd's own seconds counted, `--sim`):
- keep 16 MB: 60 grows at the start, then none in 98 s, no copy ever used, 57.6 MB held over the four workers;
- keep 0: the same 60, then none in 97 s.

So Low's keep is 0 now (4e68afd), and the workers give the 58 MB back.

Medium and High went through the queue (jobs 20261214T032511 and -032512, hairwatch.mjs, the crowd of 60):
- Medium, keep 32 MB: 25 of 199 asks answered from the keep (13%), 174 grown, 113 MB held; keep 0: 182 grown. So
  Medium's keep is 0 too (bee5a69).
- High, keep 16 MB: 7 of about 341 answered (2%), 48 MB held; 32 MB: 18 of about 335 (5%), 82 MB held; 64 MB answered 30%
  on 13 Dec. The answered share climbs steeply with the size, so High stays at 64.
- High asks about 3.7 grows a second (its L0 and L1 caps are 1 and 6): about 1.9 worker-seconds a second, the hair
  workers half busy. The churn of switches to and from L0 and L1 is the real cost, not the keep. A person's LOD 3 hair
  is the same from L2 to L4, so holding it while the person is at L0 or L1 would make leaving those levels ask nothing.
  Not built.

```
Perf: Quality.humanHairKeep on Low 16 -> 0, Medium 32 -> 0
Scales with: nothing per frame; the hair workers' memory (up to the keep a worker)
Frame: unchanged (nothing on the page)
Worker memory: Low 57.6 MB -> 0; Medium 113 MB -> 0 (13% of its asks answered); High 64 kept (30%)
Per preset: low 0 (was 16), medium 0 (was 32), high 64, ultra 96
Not measured: the hair workers' time both ways on one crowd (the two runs' crowds switch at different times)
```

### 10. The shadow twins again

Taken before the order (03:00, under the lock, load 48 to 90, 60 people on High with small shadows, alternated blocks
in one page). The twins save 120 draws. Render medians 25.795 ms with them against 27.360 without (−1.565 ms). But the
median of the block pairs' differences is only −0.22 ms, and at that load the frame was 26 ms.

Again through the queue (job 20261214T032510, load 8.4 to 13.6, 60 people on High with small shadows, alternated
blocks): render 8.635 ms with the twins against 9.180 without, −0.545 ms by the blocks' medians and −0.485 ms by the
pairs' median; 107 draws fewer (about 5 µs a draw). They are on for every preset already; nothing changed.

### What is still wrong

- Ankle (3), the first fault: the two hides draw the same (0 pixels apart by 16/255 in 48 collar pairs on the three
  people most apart, and 990's 32 views alike); 34d2b76 keeps the data right and changes nothing visible.
- Ankle (3): the skin over the shoes' walls at the collar shows on both paths (the throat's push limit and the press
  height set by laces and facing edges); two candidates tried in Node, neither better on every shoe. The GPU path's
  collar skin, half foot and half shin, drifts 5 to 22 mm against the rigid shoe as the ankle bends.
- Hair (5, 8a): his LOD 3 stand-ins at near (the flakes, the temple cards), Kobina's choice of the three options. The
  slide on the scalp: fixed (2baa2e5), looked at on three women on both paths.
- Lips (6): the near level's cut and its missing teeth and tongue, Kobina's choice (the packs must be rebuilt).
- Pocket (8b): clean on the four outfits measured (a polo over a flared skirt the fourth), but a skirt still comes
  through a hoodie's lower back at near on woman 714 (a hoodie over a midi skirt) and woman 717 (a hoodie over a
  maxi skirt): at near up to 12 mm of skirt out through the hoodie past the 8 mm push, at middle more; only 25 mm would
  clear them, too much for the chains and the look. The fix is a fit of the outer garment over the inner's surface; not built.
- Chain (7): it rests on the clothes now, but stays rigid on the chest bone, and at the middle level a collar over about
  18 mm out leaves it no rest (its default place).
- Seen in passing and not looked into: the plaid shirt shows skin through holes at both shoulders (close); a grey jagged
  line across a white one-shoulder top's chest at L2; L3 people up to 891 px tall are faceted (the caps, Kobina's).
- The hair churn on High: about 3.7 grows a second from switches to and from L0 and L1, the hair workers half busy.
  Holding a person's LOD 3 hair while it is at L0 or L1 would end it; not built.

## Adam's hottest loops in wasm SIMD (14 Dec 2026, night; plan item 4)

By the SIMD side session of the Adam at scale session. Commits: **28ef742** (the SIMD loops, their proof tool, the
new SIMD build), **f98c120** (a scalar build for a browser without wasm SIMD, picked at load; `?simd=0` for the A/B),
**be7a380** (the proof tool made to load the build under proof even where the worker picks its own module).

### What the profile put on top

A profile at 60 people (street-life, pool 4, the ladder; Chrome's profiler on a machine at load 100 to 178, so a
ranking, not costs). Seconds of each function's own time over the same recording:
- the body worker, busy 30% of the time: Baker::finish 4.59 s, Layer::limit 3.27, matq 2.23, Poser::dqs 2.08,
  alloc_zeroed 1.82;
- the clothes worker, busy 51%: Walk::anchors 5.47, Surface::closest 3.50, Csr::mul 3.01, Baker::finish 2.86,
  Poser::lbs 2.15;
- the hair worker, busy 67%: mostly the vendored hair code; the page: mostly WebGL calls.

### What changed

Hand-written wasm `simd128` twins (`core::arch::wasm32`) for the loops that work four numbers at a time:
- `bake_simd.rs`: the bake's finish: face normals, each corner's sum, the tangents. The pose's hash stays scalar,
  because it is one chain where each step needs the one before.
- `pose_simd.rs`: the poser's three skinnings (linear blend, dual quaternion, the street rig's). Each bone's matrix is
  held as four columns, so moving a vertex by one bone is three multiplies and three adds on four lanes.
- `wardrobe/skin/blend_simd.rs`: a garment's blend by its weights, in the clothes worker.
- `simd.rs`: the helpers (loads and stores of three floats, cross and dot products, the affine step), and the switch:
  `set_simd(on)`, on by default. `simd_built()` says whether the module has the SIMD paths.

The bits stay the same because each lane does exactly what the scalar code does, in the same order:
`((a·x + b·y) + c·z) + d`, with no fused multiply-add (wasm has none outside relaxed SIMD, which is not used).
Three-wide sums carry −0.0 in the fourth lane (x + −0.0 is x, even for −0.0), and sums across lanes are taken left to
right. The scalar code stays beside each twin and runs when the switch is off, and in the scalar build.

Loading: `src/human/simdPick.ts` validates a 31-byte module that uses SIMD. Where it is valid (every current major
browser) the SIMD build loads. Where not (Safari before 16.4, for one), `src/wasm/human-scalar`'s module loads: the
same source built without `simd128`, through the same glue. `tools/build-wasm.mjs human` now builds both and stops if
the two glues ever differ. `?simd=0` on the page turns the SIMD paths off in every body and clothes worker. Each worker
asks the page on a BroadcastChannel once it has started, and `setSimd` changes it live.

### Proved (recorded inputs; every number compared bit for bit, SIMD off against on)

- Body worker (`tools/human/scale/simdproof.mjs`, the recording in the main session's `adam/finishport/rec.jsonl`,
  workers 0 to 3, every 4th request): 17,734 poses (9,519 in skinning mode 1, 8,215 in mode 2) and 20 preparations
  with their correctives, 2,275,390,750 numbers, **0 differ**. This used a proof build: the same source with
  `--features simdproof` (which adds `shapes_bits`, to read the correctives), no LTO and 16 codegen units. Neither
  changes how floats are computed.
- Clothes worker (`clothesmem.mjs --simd=0 --save=simd-off`, then `--against=simd-off`; 60 people's recording): 748
  answers, **0 differ**. The scalar build against the SIMD build: 748, **0 differ**.
- The shipping build (the one committed): 150 poses and 5 preparations, 0 differ; then, in the queue's Node A/B, 8,866
  poses and 20 preparations' answers, 1,137,073,366 numbers, 0 differ.
- The harness sees a difference when there is one. A build with two sums taken in another order
  (`--features simdbreak`: the affine step and the three-wide dot product) differs in 405 of 405 body answers (pose
  hash, positions, normals, correctives) and in 180 of 748 clothes answers. Through `--pkg`, after be7a380's fix, it
  differs in 155 of 155.
- The scalar module has no SIMD instruction (wasm-dis: 0 v128 operations; the SIMD build has 7,718, most of them the
  compiler's own, as before). Its JS glue and its .d.ts are byte-identical to the SIMD build's.

### Perf

Kobina's order, 14 Dec 03:22: no session measures; the main Adam session runs each job from its queue. Queued:
- `20261214T033024-adam-simd-browser-ab60`: one street-life page, 60 people, switched live, 12 blocks of 8 s alternated
  (on/off, then off/on): each worker job's ms, the frame's p50 and p99. Also the smoke test of the landed code: errors
  on the page and in the workers, and which module each fetch took. It runs on an export of f98c120.
- `20261214T033025-adam-simd-node-ab`: the shipping build in Node on the body worker's recorded poses and preparations,
  each run both ways in alternating order, every number compared again.
- `20261214T032225-adam-simd-quant-upload`: the quantised pose upload. Done, below.

**The browser A/B** (`20261214T033024-adam-simd-browser-ab60`, run by the queue 04:00 to 04:04 UTC, load 7.6 at the
start and 11.5 at the end): one street-life page, 60 people, pool 4, the ladder, on an export of f98c120. SIMD was
switched live; 12 pairs of 8-second blocks, alternated on/off then off/on. The page was ready in 24 s, loaded the SIMD
module (`{"human":1}`, probe valid), and had **0 errors** on the page and in its workers. Each worker job's ms, off →
on, with how many of the 12 pairs had it lower with SIMD on:

| Job (worker) | Uses the SIMD loops | ms a job, off → on | Lower with SIMD in |
|---|---|---|---|
| body.streetRest | yes (street skinning, bake finish) | 30.43 → 26.72 (−12%) | 12 of 12 pairs |
| clothes.pose | yes (the garments' blend) | 3.50 → 2.96 (−16%) | 12 of 12 |
| clothes.warm | yes, in part | 36.64 → 34.22 (−7%) | 6 of 12: noise |
| clothes.fit | no | 3.61 → 3.79 | 6 of 12: noise (0.66 to 7.30 ms across blocks) |
| body.bones | no | 0.032 → 0.030 | 9 of 12 |
| live.frame | no: the live worker runs accra-live, which does not follow `?simd` | 11.35 → 9.99 (−12%) | 9 of 12 |

How to read it: the two jobs built on the SIMD loops got cheaper in every pair, by 12% and 16%. Jobs that do not run
them moved too (live.frame −12% in 9 of 12 pairs, body.bones −6%). On this loaded machine, when the body and clothes
workers finish sooner, the other workers get the cores sooner. So part of the 12 to 16% is the machine being less
busy, not the loops alone. The Node A/B on the shipping build gives the loops' own number. The frame: p50 12.43 →
12.38 ms, unchanged. The page's frame is spent on the main thread and the GPU, not in these workers. The p99 went
55.9 → 50.4 ms, but p99 over 8-second blocks on this machine is too noisy to claim. Against 16.7 ms (60 Hz) and 8.3 ms
(120 Hz): this page at 60 people stays at 12.4 ms either way. What SIMD buys is workers that are free sooner, so
people get their next pose or level sooner.

**The Node A/B on the shipping build** (`20261214T033025-adam-simd-node-ab`, run by the queue 04:04:50 to 04:05:02
UTC, load 10.7 at the start and 10.2 at the end): f98c120's `src/wasm/human` (LTO, wasm-opt) on the body worker's
recorded requests, workers 0 to 3, every 8th. Each pose and preparation was run both ways in alternating order, and
every output number compared: 8,866 poses (4,798 in mode 1, 4,068 in mode 2) and 20 preparations, 1,137,073,366
numbers, **0 differ**. The correctives themselves are read only by the proof build, so they were compared in the
proof above, not here. Each one's own cost, with nothing else competing for the cores:

| | SIMD off | SIMD on | Change |
|---|---|---|---|
| a pose | 1.512 ms | 1.253 ms | −17% |
| a pose, skinning mode 1 | 1.493 ms | 1.239 ms | −17% |
| a pose, skinning mode 2 | 1.533 ms | 1.269 ms | −17% |
| a preparation (a person's correctives) | 19.94 ms | 16.97 ms | −15% |

These match the browser's 12 to 16% on the jobs built on these loops, so most of that was the loops themselves.
Superseded: the numbers I took in Node before the order (a pose 29.27 → 24.11 ms, a preparation 303.16 → 234.81)
were on the proof build without LTO, with the CPU starved at load 50 to 100. Their ratio held, but their
milliseconds are about twenty times the shipping build's and mean nothing about the game.

In plain words: these are worker milliseconds, not frame milliseconds. The frame's 8.3 ms (120 Hz) and 16.7 ms
(60 Hz) are not spent here. What changes is how soon a worker is free for the next person, so more people move up
the ladder sooner. The page does no SIMD work of accra-human's (its PoseFinish has no SIMD twin), so the main thread
is unchanged.

### Quantised pose data: not landed

`quant/upload.mjs` in my scratch: WebGL2, 13 people × 21,049 vertices, each person's positions and normals sent each
frame in four forms. The queue's run (`20261214T032225-adam-simd-quant-upload`, 03:32 UTC, load 11 at the start and 8.5
at the end; 24 blocks a form, alternated; log in the main session's `measure/done/`, JSON in my scratch's
`quant/upload-job.json`):

| Form | Bytes a frame | Frame interval (median of the blocks) | Upload calls | Blocks: min / mean / max |
|---|---|---|---|---|
| A, f32, two calls (today's) | 6.26 MB | 1.4 ms | 1.3 ms | 0.8 / 1.271 / 1.4 |
| B, int16×4 + int8×4 | 3.13 MB | 1.3 ms | 1.3 ms | 0.5 / 1.187 / 1.4 |
| C, int16×4 + int16×4 | 4.18 MB | 1.3 ms | 1.3 ms | 0.7 / 1.267 / 1.5 |
| D, f32 interleaved, one call | 6.26 MB | 1.3 ms | 1.3 ms | 1.0 / 1.279 / 1.4 |

Quantising costs 0.318 ms a pose. In plain words: all four forms are within 0.1 ms of each other, which is the
timer's own step. Halving the bytes (B) saved about 0.08 ms a frame on the blocks' mean: under 1% of the 8.3 ms a
frame has at 120 Hz. Making those bytes would cost 0.318 ms a pose in the worker, about 4 ms a frame of worker time for
13 people. On this M3 the bytes are nearly free and the calls are not, as the ANGLE note found. So nothing was landed,
and the pose data stays f32. A smaller form would also need Adam's shader to read it, which is made in Adam. Other
hardware, where bandwidth is dearer, was not measured.

### Not done this pass, and why

- Walk::anchors and Surface::closest (the clothes worker's top two): a walk over the cage's triangles by a heap, and a
  BVH query. Both are branches and pointer chasing, with no four numbers side by side to work on. Their SIMD form is a
  four-wide BVH (four boxes tested at once): a change of the tree's layout, where the closest point must stay the
  same, ties included. That is a pass of its own.
- Csr::mul: each row a short sum in order over scattered columns. Four rows at once means gathers, which wasm SIMD
  does not have, and each row's order kept. No gain without a new layout.
- Layer::limit: double precision sums over a varying number of neighbours, gathered, behind a test per vertex. Two
  lanes at most, and the gathers cost what the lanes save.
- matq and the correctives' work in a preparation: plan item 5 (the adam-webgpu session) moves the correctives' keys to
  the GPU. Their per-vertex dual quaternion skinning is in SIMD meanwhile.
- The other Adam crates (accra-rig, accra-figure, accra-look, accra-shoes, accra-jewel and the rest) were already built
  with `simd128` (the compiler's own vectorising) and have no scalar build. A browser without wasm SIMD fails them as
  it did before this change. Only accra-human has the fallback.

### The TypeScript left in what this touched, and why

- `simdPick.ts`: `WebAssembly.validate`, the modules' URLs, the BroadcastChannel. These are browser calls: there is
  nothing for wasm to compute there.
- The lines in `worker.ts`, `wardrobe/runtime/worker.ts` and `figureWasm.ts`: starting the module and following the
  switch. Glue.
- `spawn.ts` was not touched (it holds another session's uncommitted lines). It still compiles the SIMD build for the
  kit's workers. On a browser without SIMD that compile fails and is caught, and each worker then starts from the
  scalar module itself: one compile per worker instead of one for all. Follow-up: take `HUMAN_WASM_URL` from
  simdPick.ts there.
- The editor's garment importer worker loads the SIMD build only (dev only).
- `simdproof.mjs` and `clothesmem.mjs`: Node harnesses that compare numbers. Proof tools, not game code.

### Look

The output is the same to the bit with the SIMD paths on or off, and in the scalar build, so nothing on the screen can
change. No look check was shot, for that reason. The queue's browser job loaded the landed code (an export of
f98c120) at 60 people: the SIMD module was fetched, and there were 0 errors on the page and in its workers.

### For the other sessions

- A new hot loop in accra-human with a SIMD twin: behind `crate::simd::on()`, with the scalar kept. Prove it with
  `simdproof.mjs --pkg=<a build with --features simdproof>`, and show that a `simdbreak` build differs.
- `npm run wasm -- human` now writes `src/wasm/human` and `src/wasm/human-scalar`. Commit both together.
- adam-webgpu: my hooks are the first lines of `Poser::lbs` (before the blend loop), `dqs` and `street_lbs`. Your
  `pose_keys`/`api_keys` lines in pose.rs and api.rs were left as they are in the working copy.

```
Perf: accra-human's hottest loops in wasm SIMD (the bake's finish, the three skinnings, the clothes' blend)
Scales with: vertices baked and skinned a second in the body and clothes workers (people on the ladder × their
  levels); nothing new per frame on the main thread
Frame, before -> after (the queue's browser A/B, street-life 60 people, 12 pairs of 8 s blocks, M3 Pro, 1280x720):
  p50 12.43 -> 12.38 ms (unchanged); p99 55.9 -> 50.4 ms (noise at this block length)
Worker jobs, same run: body.streetRest 30.43 -> 26.72 ms (12 of 12 pairs lower), clothes.pose 3.50 -> 2.96 ms (12 of
  12); untouched jobs also moved (live.frame -12%, 9 of 12), so part of it is a less busy machine
Draws / triangles / GPU MB / heap MB: unchanged (the same output to the bit; no new buffers)
Main thread: unchanged (one 31-byte validate at load)
Worker (the queue's Node A/B on the shipping build, 8,866 recorded poses, alternated): a pose 1.512 -> 1.253 ms
  (-17%), a preparation 19.94 -> 16.97 ms (-15%)
Download: accra_human_bg.wasm 1,531,339 -> 1,539,783 bytes (+8.4 KB); the scalar module (1,516,939 bytes) only
  where wasm has no SIMD
Per preset: the same on all four (a code path with identical output, not a quality value); ?simd=0 turns it off
Bench flight: not run (Adam's people are not on it); the street A/B is queued
Quantised pose upload (queue, 13 people): 6.26 -> 3.13 MB a frame saved ~0.08 ms a frame for 0.318 ms a pose of
  quantising: not landed
Not measured: a browser without wasm SIMD (the scalar module is proved in Node only); other hardware; the street
  bench at 19 people
```

## The WebGPU kernel: the correctives' skinning on a worker's own device (plan item 5, 14 Dec 2026)

The plan's item 5: find the one job of Adam's workers where WebGPU compute would win most, prototype it in a worker on
a device of its own, time it against the wasm on the same inputs with the frame's own GPU work alongside, and land it
only if it clearly wins. The game draws with WebGL2, whose buffers a WebGPU device cannot share, and the frame loop
never reads back from a GPU, so a kernel can only pay as an offload inside a worker: inputs written to its own device,
the answer read back with `mapAsync` and handed on as the workers' answers are.

### Which job (tools/human/scale/jobprof.mjs)

`jobprof.mjs` runs the street-life playground with N people, traces every thread in Chrome, sorts the threads into
the page and each pool by the files they run, and counts each pool's requests and answers by type in the window
(a wrapper round `Worker` on the page). 60 people, `pool=4`, High, seed 7, 20 s sampled; the machine was under heavy
load from other sessions throughout (load average 65 to 120 on 12 cores), so the milliseconds are inflated several
times and only the shares are meant.

| Window | hair | clothes | body | live | page |
|---|---|---|---|---|---|
| spawning (8 s after the 60 were ready) | 5.09 cores | 4.20 | 2.27 | 0.88 | 0.54 |
| steady (60 s after) | 3.28 | 1.70 | 1.97 | 1.88 | 0.28 |

Steady, by request (the workers' own ms, inflated by the load): `body.pose` 3,242 a 20 s at 8.7 ms, `clothes.pose`
3,242 at 8.3 ms, `body.streetRest` 106 at 90 ms, `clothes.warm` 138 at 71 ms, `live.frame` 389 at 24 ms, `hair.grow`
50 (60.5 s of grow, mostly Kobina's vendored HairSystem: `applyScalp` 35.6 s, `setStyle` 33.9 s, the scalp map's bake
16.6 s). In the body pool, `prepare` (bake_street then prepare_pose) is 8.6 s of 39.4 s, of which `prepare_pose`
7.2 s: the 34 corrective keys, every one of the 21,049 render vertices skinned twice a key.

The candidates the plan named, and why the correctives were tried first:
- **Live cloth** (wasm/accra-live): 0.5 to 1.9 cores, but its step is a sequential Gauss-Seidel solve over each
  garment (a vertex's correction feeds the next's), so a GPU version is a different solver (Jacobi or graph-coloured),
  not this one; the cloth would move differently. Not a port.
- **Clothes fit at a level switch** (clothfit.rs bind, transfer_skin): searches, votes and ties per garment vertex,
  branchy and serial in parts; the Rust is already the port. Not a clean kernel.
- **Hair grow** (the biggest at both windows): mostly Kobina's vendored TypeScript (src/hair/vendor), which stays
  byte-identical; its loops go to Rust on our side first (the Rust rule), and the scalp field per texel is the
  style's whole field (settings, braids, scalp outline), a re-implementation in WGSL, not a kernel.
- **The body's bake** (morphs over 21,049 vertices): 2 to 6 ms a person, once a spawn.
- **The correctives** (`make_shapes`, pose.rs): 34 keys x 21,049 vertices x 8 bones, the same few lines each, Adam's
  own Rust, about 40 ms a job on an idle core (Node, below) and 70 to 90 ms in the loaded workers. The one data
  parallel job of any size. Tried.

### Question 1 before any kernel: who reads the correctives

`prepare_pose` is `Poser::new` (the full rig on the street bake) and `make_shapes` (the 34 keys' correctives: every
vertex skinned twice a key). The worker runs it in `prepare` for `rig`, `farFit` (and each variant), `streetRest`,
`bones`, `restPress` and `pose`. Only one thing reads the correctives: `Human.pose` in mode 2, `corrected`
(`lbs(.., correct = true, ..)`), which the ladder asks for at L0 (`editor`) and L1 (`close`) only. L2 and L3's
upper part pose `full` (mode 1, no correctives), L3's lower part and L4 `street`, GPU-skinned people ask `bones`
(`pose_bones`, no skinning at all), `restPress` poses `full`, and `streetRest`/`farFit` read only the street bake's
positions. So the correctives are needed for at most humanLadder's L0 + L1 people: none on Low ([0, 0, ...]), 2 on
Medium, 7 on High, 10 on Ultra; and in the steady 60-person window above, every one of the 106 `streetRest` jobs made
all 34 keys' shapes (7.2 s of the body pool's 39.4 s) for people who were going onto the GPU's skinning.

In Node (the kernel's build of the crate, called directly; taken at 03:10 before the queue, load 75 to 108, so the
ratio is what is meant): `prepare_pose` 40.0 ms at best (p50 88.7, 24 runs), its first half alone (`prepare_keys`
below: the full rig and the 34 keys' poses, no skinning) 0.69 ms at best (p50 1.39). The skinning is 98% of the job.

### The kernel (apps/sandbox/gpukernel; wasm/accra-human src/pose_keys.rs, src/api_keys.rs)

- **Rust's half.** `Human.prepare_keys` makes the full rig on the street bake (`Poser::new`) and poses each key's bones
  (`Poser::make_keys`: make_shapes' key loop head, copied, make_shapes itself untouched), and leaves the poser where
  prepare_pose leaves it but with no shapes. `keys_bones` gives each key's bones as 20 floats (matrix rows,
  translation, and the dual quaternion made by `matq`/`qmul` as `dqs` makes it), `keys_strength` the keys'
  strengths, `keys_skin` the skin the keys blend (8 bones and weights a vertex, short ones padded with their first
  bone at no weight, which adds nothing to either blend and keeps dqs' sign reference). `set_key_shapes` takes the
  kernel's entries back, sorts each key's by vertex as make_shapes lists them, and gives the poser its shapes. Both
  new files are children of pose.rs and api.rs by `#[path]` (one hook line each), so the poser's own code is not
  touched.
- **The GPU's half** (keysKernel.ts, WGSL): one invocation a (vertex, key), 329 x 34 workgroups of 64; linear
  blending, dual-quaternion blending, their difference, the 0.1 mm cut, the blended turn's inverse by inv3's
  cofactors and the key's strength, each written as make_shapes writes it (checked term by term). A vertex that moves
  takes a slot by an atomic counter and writes its key, vertex and offset (5 words). The skin goes up once a worker;
  each job sends the street rest (252 KB, read in place from the wasm's memory), the keys' bones (443 KB) and reads
  back the count and about 12,400 entries (248 KB) by `mapAsync`, handed to Rust straight from the mapped range.
- **The device**: the worker's own (`requestAdapter({ powerPreference: 'high-performance' })`), null where WebGPU is
  missing, in which case the CPU makes them.

The floor under any such job (floor.worker.ts: a trivial pass, copy, mapAsync, copy out; bench page alone, 60 reps,
under the lock at 02:22 before the queue, load 72 to 102): the device 170 ms to open; warm round trips p50 1.1 ms at
4 B, 1.1 ms at 64 KB, 1.5 ms at 252 KB, 1.8 ms at 860 KB, 3.2 ms at 4 MB, p90 5 to 8 ms (the load).

### Timed (the main session's queue, job 20261214T032144-adam-gpukernel-keys-alone; bench page alone, load 9)

6 DNAs, 24 reps, the two ways alternated each rep (CPU first on even reps, GPU first on odd), the Rust way on the
shipped src/wasm/human as of 28ef742 (its skinnings in SIMD), the GPU way's Rust half on the kernel's build (`.cache/gpukernel/human`, the same crate plus
the two files, built without LTO):

| | first | p50 | p90 | max |
|---|---|---|---|---|
| Rust prepare_pose | 17.61 ms | 14.37 ms | 14.55 ms | 14.61 ms |
| GPU, in all | 6.82 ms (+ 177.5 ms to open the device) | 2.51 ms | 2.65 ms | 2.71 ms |
| of which Rust's half (prepare_keys and the inputs) | 0.92 | 0.64 | 0.68 | |
| writing the buffers | 1.99 | 0.20 | 0.22 | |
| the GPU and the read-back (the worker idle) | 3.27 | 1.44 | 1.58 | |
| set_key_shapes | 0.65 | 0.21 | 0.23 | |

The worker's own time a job: 1.05 ms against 14.37 (14x less); the job's wall time 2.51 ms against 14.37 (5.7x).

The shapes, both ways, per DNA: 12,306 to 12,362 entries in common, worst difference on them 0.00065 to 0.00093 mm;
one DNA (4) with 2 entries the CPU keeps and the GPU does not, each 0.10024 mm: vertices on make_shapes' cut
(|dw|² < 1e-8 m², 0.1 mm), where the GPU's fused multiply-adds round to the other side (WGSL has no switch for
them). So not bit for bit: the largest difference is the cut itself, 0.1 mm at a key fully on, and under 0.001 mm
everywhere else.

### Beside the frame (queue job 20261214T032145-adam-gpukernel-keys-p60; load 8 at the start, 12 at the end)

street-life, 60 people (`level=ladder`, `pool=4`, seed 7, the crowd's own 60 DNAs), then a fifth worker making one
person's correctives every 100 ms (about 10 jobs a second, twice the steady crowd's 5 `streetRest` a second) by Rust,
by the kernel, or not at all: blocks none, cpu, gpu, gpu, cpu, none, 3 rounds, 240 frames each after 30 let pass; the
frame interval, and the frame's own GPU time by a timer query round its one render. Medians of each way's 6 blocks:

| | frame p50 | p90 | p99 | worst | frame's GPU p50 | GPU p90 | the job | jobs |
|---|---|---|---|---|---|---|---|---|
| no job | 12.57 ms | 15.95 | 30.72 | 34.59 | 12.24 | 14.37 | | 0 |
| Rust | 12.87 | 18.54 | 49.78 | 127.32 | 13.43 | 17.30 | 23.08 | 189 |
| GPU kernel | 12.74 | 21.15 | 59.49 | 100.13 | 14.72 | 24.83 | 3.79 | 209 |

The blocks are noisy (one way's GPU p50 ranges 9 to 18 ms between blocks), but the frame's p90 rose in every one of
the GPU's six blocks (16.2 to 33.7 ms, against 14.9 to 16.6 with no job; Rust's 15.5 to 29.9). At 60 people on High the
frame is the GPU's (12.2 of 12.6 ms), so the kernel's dispatches come out of it. Inside the crowd the bench gave Rust
19.1 ms p50 against the kernel's 3.0 (cold 9.5, the device 25 ms to open); the shapes as above (3 of 12 DNAs with an
entry or two on one side only, each at the 0.1 mm cut; the rest under 0.001 mm).

### Decision: not landed

The kernel wins the worker's time (23 ms -> 3.8 ms a job, the worker itself busy about 1 ms of it) and loses the frame:
the GPU it uses is the frame's limit with a crowd, and the frame's p90 and p99 were worse beside it than beside the
Rust job. And question 1 decides it before that: the job it speeds up is 98% work nobody reads. The correctives are
read by `pose` in `corrected` mode only, at L0 and L1 (0 people on Low, 2 on Medium, 7 on High, 10 on Ultra); every
other `prepare` (`streetRest`, `bones`, `rig`, `farFit`, `restPress`, the `full` and `street` poses) needs only the
rig, which is 0.64 ms of the 14.4. Making the 34 keys' shapes only when a `corrected` pose first needs them takes
about 13.7 ms off nearly every `prepare` on every preset, with nothing on the GPU, the same bits (the same make_shapes,
run later) and no WebGPU. That is the change to make; it is not made here (a change to the body worker and api.rs,
outside this item), and is offered to the main session.

What is kept, none of it in the game: the bench (apps/sandbox/gpu-kernel.html, gpukernel/: floor.worker.ts,
keys.worker.ts, keysKernel.ts), its driver tools/human/scale/gpukernel.mjs, the job profiler jobprof.mjs, and the two
Rust files behind accra-human's new `gpukernel` feature (`#[cfg(feature = "gpukernel")]` on their one hook line each in
api.rs and pose.rs), so the shipped module has none of it. `prepare_keys` is the rig-only half the lazy change needs.
No Quality field and no `?gpukernel` switch: nothing landed to switch.

TypeScript left in what this touched: keysKernel.ts and the two workers are WebGPU calls, buffers and messages (what
wasm cannot do); the de-interleave of the kernel's entries and the shapes' sort are in Rust (set_key_shapes). The
bench's shape comparison (keys.worker.ts `compare`) is TypeScript: a check over two outputs, not game code.

For the other sessions: my two lines in api.rs and pose.rs are the `#[cfg(feature = "gpukernel")]` hooks; leave them
or move them with the files. Building the kernel's module: the header of gpukernel.mjs.

```
Perf: the body's correctives (prepare_pose's 34 keys) as a WebGPU compute kernel in a worker (plan item 5): NOT LANDED
Scales with: people prepared a second (5 a second at 60 people steady; every streetRest, rig, farFit, bones, pose
  after a level or DNA change); the kernel: 34 x 21,049 invocations a job
Frame, no job -> Rust job -> GPU job (60 people, High ladder, pool 4, 1280 x 720, median of 6 blocks x 240 frames,
  the main session's queue, load 8 to 12):
  p50 12.57 -> 12.87 -> 12.74 ms, p90 15.95 -> 18.54 -> 21.15, p99 30.72 -> 49.78 -> 59.49
  the frame's GPU time p50 12.24 -> 13.43 -> 14.72 ms, p90 14.37 -> 17.30 -> 24.83
Worker: a job 14.37 ms (Rust, alone) -> 2.51 ms (GPU, of which ~1.05 ms the worker's own); in the crowd 19.1 -> 3.0
GPU memory (had it landed): ~4.6 MB a body worker (skin 1.35 MB, entries 1.3 MB twice, rest and bones 0.7 MB), a
  device a worker (25 to 177 ms to open)
Shapes: not bit for bit; the largest difference 0.1 mm (entries on make_shapes' 0.1 mm cut), 0.001 mm elsewhere
Per preset: nothing landed. The lazy correctives (not made): Low saves every prepare's 13.7 ms (no L0/L1), Medium,
  High and Ultra all but their 2 / 7 / 10 nearest people's
Bench flight: not run (nothing landed)
Not measured: other GPUs (a discrete GPU with spare compute might come out differently); the lazy change itself
```

## The correctives made when first read (lazy keys, 14 Dec 2026)

The WebGPU kernel's question 1 (above) found that the body worker's `prepare` made the 34 corrective keys' shapes for
everyone and that only the `corrected` skin reads them, at L0 and L1. The main session asked for the change here.

### What changed

- **api.rs `Human.prepare_rig`:** `prepare_pose` without `make_shapes`: the full rig on the last street bake
  (`Poser::new`; under 0.64 ms, the kernel bench's `prepare_keys`, which is the rig and the keys' poses, against
  prepare_pose's 14.4 in the same queued job), the posed buffers made as before.
- **api.rs `Human.pose`:** in mode 2 (`corrected`), when the poser has fewer shapes than keys, `make_shapes` first.
  Nothing else reads the shapes in the body worker: `pose` in modes 0, 1 and 3, `pose_bones`, `pose_extra` and
  `pose_keys` (the readers' weights, which `solve` makes) don't. `make_shapes` takes the poser's finger turns and extra
  turns off while it works, solves each key's pose from the identity, and puts them back, and a street bake drops the
  poser, so the shapes depend only on the street rest and the rig, and are the same to the bit whenever they are made.
  The clothes worker's own Human keeps `prepare_pose` (the wardrobe reads `shapes` and `shapes_of` for the garments'
  correctives).
- **worker.ts `prepare`:** `prepare_rig` unless the page says `?lazykeys=0` (then `prepare_pose`, as before).
- **src/human/lazyKeys.ts:** the switch (7272933, with all of the above). A body worker asks the page on a BroadcastChannel when it starts (as
  simdPick.ts does for `?simd`); the page side is loaded with client.ts, so every page with Adam's people answers it.
  On by default. No `Quality` field: the output is the same either way, so there is nothing for a preset to trade.
- **src/wasm/human, src/wasm/human-scalar:** rebuilt (`npm run wasm -- human`).

The cost moves, it does not vanish, for the people who need it: an L0 or L1 person's first corrected pose after each
prepare carries the 14 ms the prepare used to. A person stepping up to L1 has that pose a frame or so later than before
(its prepare had made the shapes already). Everyone else never pays it.

### The proof (tools/human/scale/lazykeysproof.mjs; times nothing)

Recorded body-worker requests (the main session's two recordings of 13 Dec, four pooled workers each) replayed
through worker.ts as it is, each worker twice in its own thread, once eager (`prepare_pose`) and once lazy
(`prepare_rig`), on a build with the `simdproof` feature so the shapes themselves can be read (`shapes_bits`). Every
reply is digested whole but for its timings (each typed array by its bytes), and the shapes are compared at the first
corrected pose after each prepare:

| Recording | Replies compared | Corrected poses among them | Replies that differ | Shape sets compared | Differ |
|---|---|---|---|---|---|
| rec2 (37k poses) | 59,034 | 53,659 | 0 | 6 | 0 |
| rec (25k poses) | 71,522 | 33,038 | 0 | 14 | 0 |
| rec2 with `--mix=25` | 63,742 | 53,659 | 0 | 2,354 | 0 |

The recordings were made before the ladder asked for `streetRest` and `bones`, so `--mix=25` slips a `streetRest`
(the body prepared anew) and a `bones` (the rig alone) for the same person before every 25th pose: 2,354 of each, and a
fresh set of shapes made lazily at each corrected pose after them. `--break` (the lazy way's first corrected pose after
each prepare moved 0.1 mm at the hips) is seen and its fields named (`posed.bones`, `posed.finished`, ...), so the
harness does see a difference when there is one. Equal shapes and equal posed buffers, to the bit, everywhere.

### Measured (the main session's queue)

Job `20261214T034913-adam-gpukernel-lazykeys-ab` (7272933 exported, its own ports 4335/4336; run 04:22 to 04:31 UTC,
load 6.0 at the start, 15.6 at most, 13.7 at the end). Results: the job's log in the queue's `done/`, the files in my
scratch `lk/results/`.

The body workers' requests over 20 s, 30 s after 60 people on High's ladder were made (jobprof, `pool=4`, A B B A; the
workers' own ms, as each reply gives it):

| Run | lazykeys | streetRest: a call (calls, ms in all) | pose: a call (calls) | the body pool's own ms in all | body cores (sampled) | ready |
|---|---|---|---|---|---|---|
| 1 | 0 | 31.12 ms (112, 3,486) | 3.36 ms (9,062) | 34,383 | 1.06 | 20.8 s |
| 2 | 1 | 4.22 ms (102, 430) | 3.10 ms (8,603) | 27,515 | 1.11 | 20.4 s |
| 3 | 1 | 4.31 ms (107, 461) | 3.19 ms (8,106) | 26,664 | 1.07 | 18.4 s |
| 4 | 0 | 24.82 ms (122, 3,028) | 3.05 ms (8,053) | 28,003 | 1.21 | 19.6 s |

A street rest is 6 to 7 times cheaper (about 28 ms to 4.3 ms a call, 2.8 s less in 20 s), and its answer no longer
waits 25 to 30 ms for shapes nobody reads. A pose costs the same a call both ways (3.05 to 3.36 ms eager, 3.10 to
3.19 lazy): no sign of the shapes' making moving into the poses in numbers that show, as expected when few people
prepared anew step up to L0 or L1 right after. The body pool's whole time is within the runs' spread (1.135 cores
eager, 1.09 lazy by the sampler, -4%; its own ms summed 31.2 s against 27.1 s, the eager runs 34.4 and 28.0 s apart),
because poses, not prepares, are most of it at a steady 60 people (9,000 a 20 s). The sampler's inclusive time
under `Human.pose` read 9.4 and 11.5 s eager, 12.4 and 12.0 s lazy: noisier than the replies' own ms, which do not
rise.

The frame (street_bench, High's ladder, 1280 x 720, two pages a variant, interleaved in order and reverse; ms):

| People | lazykeys | p50 | p99 | worst | main thread | page drift |
|---|---|---|---|---|---|---|
| 19 | 0 | 7.63 | 24.92 | 151.33 | 6.38 | 0.46 |
| 19 | 1 | 7.90 | 48.58 | 87.66 | 6.70 | 0.24 |
| 60 | 0 | 11.05 | 31.02 | 118.32 | 9.68 | 1.40 |
| 60 | 1 | 10.35 | 23.61 | 147.07 | 9.28 | 0.37 |

No measurable change to the frame: the work saved is in the workers, and the two pages of one variant differ by more
than the variants do (60 eager: 1.4 ms apart at p50; the 19-person lazy p99 is one page's 62.0 against the other's
35.1). People ready in 9.0 to 10.2 s at 19 and 17.8 to 20.6 s at 60, both ways.

TypeScript left in what this touched: lazyKeys.ts is a BroadcastChannel and a query string (browser calls); worker.ts's
`prepare` is the call into wasm. The proof is a Node tool.

```
Perf: the body's correctives made at the first corrected pose, not at every prepare (?lazykeys=0|1, on by default)
Scales with: prepares a second (every streetRest, rig, farFit, bones and pose after a DNA change); the correctives' cost
  now with the L0/L1 people prepared (0 on Low, 2 on Medium, 7 on High, 10 on Ultra at most)
Frame, eager -> lazy (street_bench, High's ladder, 1280 x 720, median of 2 pages x 3 rounds x 240 frames, M3 Pro,
  the main session's queue, load 6 to 16):
  19 people: p50 7.63 -> 7.90 ms, p99 24.92 -> 48.58 (one page's 62.0), main thread 6.38 -> 6.70: within the pages' drift
  60 people: p50 11.05 -> 10.35 ms, p99 31.02 -> 23.61, main thread 9.68 -> 9.28: within the pages' drift (1.4 ms)
Worker: a streetRest 31.1 / 24.8 -> 4.2 / 4.3 ms (A B B A, 60 people); a pose 3.36 / 3.05 -> 3.10 / 3.19 ms; the body
  pool 1.135 -> 1.09 cores (-4%, inside the spread)
Per preset: the same code on all four; the people it saves on are all but the 0 / 2 / 7 / 10 nearest
Output: the same to the bit (the proof above)
Bench flight: not run (Adam's people are not in the flight)
Not measured: other hardware; a crowd while it is being made (the jobprof window is steady, 30 s after ready)
```


## An outer garment clears the one under it: the clearance from below (item 8b's rest, 14 Dec 2026)

Kobina's go, through the main session: "Yes, build it here". Commit **56b9953**. The skirt that still came through a hoodie
on woman 714 and woman 717 at near (the last 8b section) is gone at near and middle, in the page's own fits.

### Why the stack's fit missed it (Node: fitter/repro.mjs runs the street's Fitter and matched the page to the vertex)

The stack's fit sees the cloth under a garment through a field of cells, 4 × 4 a cage triangle, filled from the lower
garment's *vertices*; the push-outs then move the upper garment's *vertices*. On the street's coarse levels neither is
enough. Woman 714's midi skirt has 184 vertices at near and 24 at middle. Two faults came from that:

- The hoodie's back at y ≈ 0.92 stood up to 17 mm inside a skirt triangle whose few corners left the cells under it
  empty.
- At the skirt's waistband (y ≈ 1.045), the hoodie's triangles cut the skirt between corners that were each clear: a
  chord, up to 5 mm.

### What changed (wasm/accra-human: src/wardrobe/layers/mod.rs, src/wardrobe/mod.rs)

Two steps after the push-outs in `WardrobeGarment::fit_under`'s stacked branch:

1. **The lines' push-out at every vertex**, not the seams' alone (`push_out_lines_by`, passes 0: each vertex by its own
   need).
2. **The clearance from below** (`layers::clear_below`):
   - Each drawn vertex of each lower garment casts its own skin line outward through the garment's BVH. The lines are
     made only in the regions the garment over them covers (`Part::lines_in`, each the first time it is asked for: a
     tank over trousers makes none of the legs'). The fits are byte-identical to making them all, 48 of 48 files.
   - The first crossing short of that vertex's height + 3 mm is carried out past it, by reach − t, together with the
     crossings within 8 mm behind it (the lining keeps its thickness).
   - Each corner moves by d·b/Σb², by the most it is asked for, along its lines.
   - Every line is measured again each round, for PUSH_ROUNDS rounds. I tried measuring again only the lines that met
     the garment's cloth in the first round: 15 of the test's 2716 lines meet it only after the first round's moves,
     and a second pass then still moved 7 mm. Dropped.

Other limits on the two steps:

- **Neither step is relaxed over the garment.** I tried that first. Three passes carried a 20 mm need across whole
  panels: 717's hoodie hem stood 44 mm past what cleared her skirt.

  | variant (near + middle, 12 outfits) | lower through | upper inside | moved > 5 mm past need |
  |---|---|---|---|
  | off | 89, worst 29.7 mm | 87, worst 25.8 | – |
  | clearance alone, relaxed 3 | 0 | 41, 25.8 | 112 of 331, worst 35.5 |
  | lines at every vertex alone, relaxed 3 | 76, 29 | 2, 1.4 | 56 of 243, 29.6 |
  | both, relaxed 3 | 4, 0.5 | 0 | 133 of 406, 44.5 |
  | **both, neither relaxed (landed)** | **6, 2.6** | **0** | **44 of 226, 34.1** |

  The 34 mm is one place: 717's hoodie hem front at middle, over a maxi skirt of 24 vertices. That is about 2 px on
  someone 110 px tall.
- **Body garments only.** Not shoes, hats or glasses, which sit by the body's own parts.
- **Near, middle and far only.** `WardrobeGarment::set_level` is set by the fitter as it makes a garment ready. At the
  editor's level the two steps took a four-layer outfit in the Phase E check from 37.7 ms to 126.2 ms. That was outside
  the queue, so it is not a measurement, but the plain one-garment fit read 2.8 ms both ways. The editor's and close
  level's cloth is fine enough for the field: close had 3 vertices through, up to 1.4 mm.
- **GEN_VERSION** goes from 0 to 1.
- **Switch:** the street's `?overclear=0|1|2|3`: 0 off, 1 the clearance alone, 2 the lines alone, 3 both, the default.
  It runs through `CLEARANCE` in spawn.ts, the clothes worker's `load` message and wasm `wardrobe_set_clearance`.

### Proved (Node, times nothing)

- **The near crowd's 12 outfits (seed 7) at all four levels, off against on:**
  - Editor and close: 24 of 24 fits byte-identical.
  - Near: lower through 80 → 4 (worst 20.4 → 2.6 mm); upper inside 63 → 0.
  - Middle: 9 → 2 (worst 29.7 → under 0.1 mm); 24 → 0.
  - The lower garments never move.
- **The crate's tests:** a new test, `the_clearance_from_below_clears_every_lower_vertex_and_keeps_the_cloth_whole`,
  and the nine layer tests pass.
- **Phase E's check** (tools/human/wardrobe/checks/e.mjs, written to the scratch folder): results identical to the
  switch off (push-out 1097 vertices / 50.9 mm; street rest 1285 / 87.3 mm). The editor level, which it fits, does not
  run the two steps.
- **Phase I's check** fails I1 and I2 and stops on a null cloth, the same with the switch off: not this change.

### The page (the main session's queue)

- **Probe** (job 20261214T053523-adam-open-items-overclear-probe; garmdump and layers.mjs): the page's own fits of
  714, 717 and 283, spawned alone at near and middle. With `?overclear=0` they match the earlier probe exactly (714 near:
  16 of 84 through, up to 19.6 mm). With the default, at the draw-time push of 8 mm, 0 are through, at rest and posed;
  with no push, at most 1.4 mm (714 near, posed).
- **Look** (jobs overclear-look, the crowd, and overclear-look2, one person each; spinlook.mjs: 8 views round the
  hips, above and below, at near and middle, off against on):
  - **714 at near:** without it her grey skirt comes through the maroon hoodie's back in large patches; with it the
    back is whole. The front, sides, above and below are the same both ways.
  - **717 at near:** the same as 714.
  - **717 at middle:** off, a grey band across her back and slits at the sides; on, clear but for a sliver at the hem
    in one side view.
  - **714 at middle:** better, not done. One grey triangle is left on her back, and a small one at a side.
  - **752 (sweatshirt over shorts), 516, 88:** the same both ways, nothing through.
  - The coarse levels' boxy, flared shapes (Kobina's item 3) look the same either way.
- **Cost** (Node, the 12 outfits, fitbench.mjs: one untimed fit of the person, then off, on, on, off, the cache
  emptied before each fit, 6 quartets an outfit and level; the median of the paired differences):
  - The first two jobs were not usable. Cost, at load 9.8, had close, the control, at +26 %. Cost2 had the body set up
    in each quartet's first fit only, so "on" read 85 % cheaper even at close. Cost3 fixed that with the untimed fit.
  - Cost3, the clearance as first built: close −0.05 ms (the control), near +1.14 ms an outfit (+59 %), middle +0.20.
  - The split (overclear-split): the clearance alone near +0.69 ms, the lines at every vertex alone near +0.29 ms. The
    clearance cost most where nothing needed clearing (88 +1.19 ms), so the cost was its lines and rays.
  - Cost4, with the lines made by region (landed): close −0.02 ms, **near 1.77 → 2.46 ms an outfit (+0.62, +32 %),
    middle 0.87 → 0.97 ms (+0.10, +10 %)**.

### Perf

```
Perf: the clearance from below and the lines at every vertex (WardrobeGarment::fit_under, item 8b)
Scales with: a refit's garments at near, middle and far: each lower garment's drawn vertices in the regions the one
  over it covers (rays through that garment's BVH, PUSH_ROUNDS rounds at most), and the upper garment's vertices in
  the regions worn under it (a closest point on the skin and a ray each). Nothing per frame.
Frame: no change (it runs in the clothes worker at a fit).
Worker (Node, the 12 outfits of the near crowd, paired off/on/on/off, 6 quartets, M3 Pro, loaded machine):
  close 5.94 -> 6.08 ms an outfit, paired median -0.02 (the control: it does not run there)
  near  1.77 -> 2.46 ms an outfit (+0.62, +32 %)
  middle 0.87 -> 0.97 ms an outfit (+0.10, +10 %)
Memory: a lower garment's lines (32 bytes a drawn vertex asked for), kept with the stack's fit.
Per preset: the same on all (gameplay-free, the picture only); ?overclear=0 turns it off.
Bench flight: not run (the street's people are not in it).
Not measured: the page's own fit times (only Node's); other hardware.
```

### TypeScript left in what this touched

- worker.ts: one `wardrobe_set_clearance` call on `load` (the worker's message).
- spawn.ts: `CLEARANCE` and the `load` message's field.
- street-life.ts: reading `?overclear=`.
- fitter.ts: `X.set_level`.

All of it is glue. The two steps are Rust.

## A switch of the body's level, and the ladder's lines and caps (14 Dec 2026, early morning)

Kobina, relayed: "1. the distanced for switching seem too short; 2. switching takes a while and while it's about the
happen the char at the current LOD stop the movement anim and glides". His second picture: a man labelled L3 filling the
view.

### Why a person glided

A switch of a person's body level (`Human.refitAt`) fits the outfit again at the new level in the clothes' worker. That
fit becomes the worker's posed fit (`Fitter.fit` sets `last`). So that no pose would land on the wrong fit, `update()`
stepped no rig and `afterStep()` asked no pose from the switch's start until its first pose was shown, through the fit,
the layer in the body's worker and the programs made ahead. The root was still carried on at its last rate
(`carryRoot`), so a walker slid along in its last pose for the whole switch. At L0 and L1 (poses every frame) the rig
stepped but `afterStep` returned at once, with the same result. Every person and every level did this, the rig pool
on or off.

### The fix

- **The clothes' worker sets a switch's fit aside** (`Fitter.stage`, `worker.ts` 'fit' with `stage`). The fit is made
  with the one posed held through it, as the 'warm' fits already were. It is kept under the switch's number, and the
  fit posed before is put back. The switch's first pose takes it (`'pose'` with `take`, `Fitter.take`). The newest two
  are kept, and are never let go while set aside. A take asked again is harmless.
- **The level shown keeps posing through the switch**, on its own fit and its own skinning (`skinShown`: the GPU's
  street or full palette where it was on one; the new level's skinning only from the switch's first pose).
  `update()` and `afterStep()` no longer stop for a switch, except for a person coming back into view, which is not
  drawn until its switch is shown.
- A switch waits only for another switch's first pose under way (`swapping`), not for any pose.
- A switch whose first pose fails is fitted again, not left at the old level with another one asked.
- Each switch is timed (`Human.switchLog`, `SwitchTimes`): the fit (and its worker's own time), the layer, the
  programs, the wait for its first pose, that pose, and the page's own time showing it. Each person counts the poses it
  draws (`posesShown`).
- `?switchpose=0` (`SWITCH_POSE`): as before, for the A/B.

TypeScript left: all of it is orchestration across the workers (which fit is posed, when a pose is asked) and the
page's switch bookkeeping. Nothing loops over vertices or people.

### The ladder: people seen by their shadow alone

`Human.see` counts a person as in view when its body is out of the frustum but its shadow falls into view. The ladder
ranked those people with the rest by their height on the screen, from their distance. So the people just behind and
beside the camera, the nearest, took the few finer slots (High: L0 1, L1 6, L2 16) from the people on the screen. Now
they are ranked after everyone whose body is on the screen (`LADDER_RANK`, `Human.byShadow`). The levels that cast
(L3: 52 to 220 a preset) still hold them all, so their shadows stay. `?shadowrank=0` gives the old ranking.

### What the lines mean in metres

A person of 1.7 m, `d = 1.7 × H / (2 tan(fov / 2) × px)`, H the drawn height:

| where | px | playground (39.6°, H 1700: Kobina's screen at DPR 2) | game (62°, H 1964) | headless bench (39.6°, H 720) |
|---|---|---|---|---|
| L0 to L1 | 400 | 10 m | 6.9 m | 4.3 m |
| L1 to L2 | 200 | 20 m | 14 m | 8.5 m |
| L2 to L3 | 110 | 36 m | 25 m | 15 m |
| L3's upper part to its lower | 60 | 67 m | 46 m | 28 m |
| L3 to L4 | 35 | 115 m | 79 m | 49 m |
| L4's upper part to its lower | 18 | 223 m | 154 m | 94 m |
| L4 to hidden | 8 | 500 m | 347 m | 213 m |

(The heights are estimates of his windows, not measured. Each line has 12 % room above and 10 % below it.)

So with few people the lines keep a person fine well out. In a crowd the caps decide: on High the 24th nearest person
is at L3 at any distance.

### Measured: the glide (14 Dec 2026, 05:52 to 05:56 UTC)

`tools/human/switch_bench.mjs --people=40 --pages=2 --seconds=40 --variants='switchpose=1;switchpose=0'`: the street
playground at 40 people on High's ladder, the camera swept along the plaza's axis from 2.5 to 70 m and back (log-even,
a period of 20 s), pages A B B A of one snapshot (HEAD 383f181 plus the working tree), headless Chromium, 1280×720,
capped at 60 Hz, M3 Pro, load 3 to 8. For every person in view and drawn, the stretches between two poses drawn
(`posesShown`) while it was carried on 2 cm or more; "over" is a stretch longer than its level's own pose interval plus
two frames plus 100 ms.

| | before (switchpose=0), two pages | after (switchpose=1), two pages |
|---|---|---|
| stretches standing still, all: p99 / longest | 2,866 / 6,266 ms; 3,050 / 8,883 ms | 200 / 367 ms; 183 / 567 ms |
| of them in a switch: count, p50 / p99 | 327, 1,367 / 5,716 ms; 314, 1,383 / 6,066 ms | 5,855, 50 / 217 ms; 5,374, 50 / 217 ms |
| "over": count (in a switch), time in all | 272 (218), 535 s; 260 (208), 518 s | 88 (52), 20 s; 94 (40), 22 s |
| out of a switch: p99 / longest | 183 / 333 ms; 183 / 283 ms | 183 / 367 ms; 183 / 333 ms |
| frame p50 / p99 / worst | 16.7 / 83.3 / 167; 16.7 / 83.3 / 217 ms | 16.7 / 83.3 / 150; 16.7 / 100 / 167 ms |
| switches (finer, coarser): total p50 | 369 (170, 135): 1,128, 1,574 ms; 369: 1,172, 1,479 ms | 368 (166, 143): 709, 1,139 ms; 371 (163, 137): 282, 1,332 ms |
| errors | 0, 0 | 0, 0 |

So a person no longer stands still through a switch: the time spent standing still while carried, unexplained by its
level's rate, went from 518 to 535 s a page to 20 to 22 s, and what is left is the same out of a switch as in one (the
frame's own hitches: p99 83 to 100 ms on this loaded machine, with or without the fix). The frames did not change.

What a switch waits on (after, p50 / p90 ms, both pages): the fit 7.5 to 8.4 / 53 to 73 (its worker's own time 0.1 /
0.4: the rest is its turn behind the other people's work); the layer 3.3 to 4.5 / 19 to 51; **the programs' warm 759 to
1,030 / 2,991 to 3,012** (3,000 is the most it is waited for); till its first pose is asked 21 to 27 / 77 to 98; that
pose 11 to 17 / 93 to 94; the page's own time showing it 0.9 / 2.1 (most 12). The warm is nearly all of it. The few
switches of 4 to 9 s are people the sweep took out of view after their warm (`next` 2 to 7 s): a person out of view is
not posed, so its switch shows when it is seen again.

The look (`switchlook.mjs`, three walkers caught as a switch starts, a shot every 90 ms for 1.6 s; the poses drawn
counted at each shot): before, one walker drew pose 187 in all eighteen shots, another 321 in the first nine, another
184 in two then on; after, the poses went on through the switch in all three (238, 251, 261 ... 343 while switching).

### The switch made fast: the programs' warm (14 Dec 2026, 06:03 to 06:30 UTC)

The warm (`ProgramWarmer.warm`, warmPrograms.ts) waits on shader programs only: no pictures, no hair, no timer. It
compiles a stand-in a material the new level draws with (main pass and shadow), waits until the GPU process reports all
its programs linked, then makes each one's first use. The warms were one queue: the first asked, alone, a frame's
2 ms share; the next waited for it. Each warm was small (p50 2 to 3 compiles, 3 to 4 programs, 1 first use, 2 frames),
but a first use was made one a frame for every program its look draws with, used or not, and a warm waiting on the
GPU's linking held all the others: a switch sat behind 13 to 16 others' warms, 1.0 to 1.6 s at the median.

`WARM.fast` (`?warmfast=0` the old way): a program first used by a warm is never first used again, and first uses go as
many a frame as the 2 ms share holds. After the first few switches every program has been used, so a warm is done in
its first frame and nobody queues (0 to 1 ahead, 0.1 ms). `SWITCH_POSE.soon` (`?switchsoon=0`): a switch made ready is
posed at the next frame, not at its level's next pose.

`switch_bench`, as above, the switch's parts (p50 / p90, ms):

| run | pages | the warm behind others | warm | total | in a switch, gaps p50 / p99 |
|---|---|---|---|---|---|
| speed, both off (load 11, then 4) | 2 | 1,582 / 2,984; 1,032 / 2,983 | 1,418 / 2,960; 1,097 / 3,006 | 2,027 / 3,468; 1,216 / 3,108 | 83 / 833; 50 / 183 |
| speed, warmfast (load 11 to 25) | 2 | 0.1 / 1.8; 0.1 / 2.4 | 0 / 0 | 164 / 689; 296 / 1,934 | 83 / 983; 67 / 1,450 |
| speed, both on (load 11 to 25) | 2 | 0.1 / 4.8; 0.1 / 4.4 | 0 / 0 | 189 / 1,031; 72 / 786 | 83 / 1,000; 67 / 1,200 |
| together run, both on (load 5 to 9) | 4 | 0.1 / 1 | 0 / 0 | 58 to 62 / 198 to 254 | 50 to 67 / 300 to 383 |

`next` (ready to its first pose asked) with `soon`: 19.5 to 21 / 28 to 59 ms against 32 / 90 to 119 without it, every
page of the loaded run. The longest switches left (0.4 to 6.4 s) are a slow fit or first pose behind the other people's
work in the workers (fit p90 49 to 73 ms, its worker's own time 0 to 1), or a person the sweep took out of view between
its warm and its first pose (`next` 6.2 s on one; no person in view stood still longer than 600 ms on that page).

Every warm given a share of the frame at once (`together`, the first asked not alone) was tried the same day: a tie
(p50 58 / 58 against 62 / 59, p90 230 / 237 against 254 / 198), since with `fast` nothing waits behind another. Taken
out.

### Committed, and what is still open

5406700: the glide fix, the fast warm, `soon`, the shadow ranking, the switch log and `switch_bench`, `street_bench`'s
ladder part. Open, queued: the quiet A/B of both off against both on (the pose gaps inside a switch: p99 183 ms off on
a quiet page, 300 to 383 on at load 5 to 9: the switch's first pose goes through the workers behind the other people's
work, and switches come faster now, 518 to 548 in 40 s against 315 to 380); the ladder with the line scale fixed
(the first run multiplied the lines, so its x1.5 rows measured shorter distances); the look at L2 to L3 switches with
each shot marked in view or not (the look so far: L1 and L2 switches at 320 to 460 px, the walk carried straight through,
the garments whole at both levels; person 17's count that stood at 279 was a walker off the screen's left edge).

### The ladder's lines and caps, priced (Kobina's item 1; 14 Dec 2026, 07:03 to 07:16 UTC)

`street_bench --people=60 --levels=ladder`, High, shadow ranking on (5406700), headless Chromium 1280×720 uncapped, M3
Pro, load 2 then about 10 (twin pages within 0.07 to 0.7 ms, 3.6 for the last edge row); medians of two pages.
`?linescale=1.5` keeps every level out to 1.5 times as far (the lines divided by it; the first run of 06:15 multiplied
them, so its ×1.5 rows were shorter distances, set aside). "Below": people on the screen at a coarser level than their
height alone asks for, an average frame.

| view | variant | frame p50 / p99 | main | tris | levels | below |
|---|---|---|---|---|---|---|
| the plaza's edge | caps 1/6/16 (High's), lines ×1 | 12.73 / 78.65 | 11.05 | 2.43 M | L0 1, L1 6, L2 16, L3 37 | 8.0 to 11.0 of 47 |
| the plaza's edge | caps 2/10/24 | 15.57 / 80.66 | 12.93 | 3.83 M | L0 3, L1 8, L2 30, L3 19 | 0.05 to 0.8 |
| the plaza's edge | lines ×1.5 | 11.79 / 50.54 | 10.18 | 2.95 M | L0 1, L1 6, L2 16, L3 37 | 36 to 38 of 42 (capped) |
| the plaza's edge | both | 18.00 / 115.05 | 14.43 | 3.69 M | L0 2, L1 10, L2 24, L3 24 | 11 to 15 |
| 20 m | lines ×1 | 7.99 / 9.5 | 7.58 | 1.50 M | L2 5, L3 55 | 0 |
| 20 m | lines ×1.5 | 11.33 / 28.5 | 10.40 | 2.93 M | L1 6, L2 16, L3 38 | 12 to 14 (capped) |
| 45 m | lines ×1 | 6.13 / 6.9 | 5.89 | 0.54 M | L3 54, L4 6 | 0 |
| 45 m | lines ×1.5 | 6.85 / 7.88 | 6.55 | 0.87 M | L3 60 | 0 |

So in a crowd the caps decide, not the lines: with High's caps the 24th nearest person on the screen is at L3 whatever
its height (Kobina's L3 man), and longer lines change nothing at the edge because every finer slot is already taken.
The longer lines cost where they act: +3.3 ms a frame at 20 m (p99 9.5 to 28.5), +0.7 ms at 45 m. High's caps raised to
2/10/24 cost +2.8 ms at the edge (+1.9 ms of the main thread, +1.4 M triangles). Every row of the edge is already over
High's gate (p50 7.0): this is 60 people within a few metres, the playground's worst case, not the bench flight.

What fits where (Kobina's trade; nothing changed by default):
- Ultra (p50 14 / p99 16.7): its caps are already 2/8/24, close to the 2/10/24 row; lines ×1.5 add 0.7 to 3.3 ms. Fits.
- High (7.0 / 8.3): neither fits at these crowds; a smaller step (×1.2, caps 1/8/20) is not measured yet.
- Medium and Low: as they are.
If he picks, the scale becomes a Quality field (`humanLineScale`, one value a preset) in place of the playground's
`?linescale=`.

### The look through a switch, L2 to L3 and L1 to L2 (switchlook3, 14 Dec 2026, 07:16 UTC)

Six people shot through a switch, 24 shots each (asked 40 ms apart; each screenshot adds its own time), the camera held,
each shot marked in view: persons 2 and 35 middle to near at 136 to 150 px, 22 near to middle at 134 px, 32 and 12 near
to close at 336 to 420 px, 8 near to close and back to close at 281 to 396 px. Every person's poses drawn rose in every
shot, through the switch and after it (8's second switch too), and each switch showed within one shot. The walk carried
straight through in every crop: no still pose, no slide, the clothes whole at both levels.

Wrong in them: person 22's hair at near to middle. At near its twists stand up black on top of the head; from the first
shot at middle the head is round and brown with a few dark lines (the scalp map, `HAIR_AT.middle`: the twists' footprint
painted with the skin between them, and their height gone), at 134 px, about 25 m in the game at its field of view.
Persons 2 and 35's short curls read the same at both levels. Hair is Adam's and another session's (Kobina's items 3 to
6); told to the coordinator, not changed here.

Rates in the shots, poses a shot: close 7 to 8, near 2.4, middle 1.2: in the table's order (every frame, 30, 20 a
second). A level's rate is met at whole frames (`rigOwed` taken whole), so 20 a second at 60 frames is 15 to 20.

### A switch's first pose ahead of the others' poses: tried, taken out (14 Dec 2026, 07:43 UTC)

With the switch made in about 60 ms, its first pose (through the body's and the clothes' workers, behind the other
people's poses) was what it waited on in view. Marked `first`, it went with the making of someone in the workers' lanes
(slotQueue.ts). `switch_bench`, 40 people, A B B A, load 3.4 to 8.1: switch p90 192 / 248 ms in line, 261 / 280 first;
the first pose p90 122 / 140 against 156 / 162; the poses' gaps in a switch p99 250 / 300 against 317 / 383. A tie at
best (twin pages differ as much): putting one pose ahead puts the others' behind. Taken out.

Kept (5406700's switch log): each switch's wait for its first pose split into the time its person was out of view
(`away`, not posed, so not shown) and the rest (`nextSeen`). In view the wait was 20 to 22 ms at the median and 26 to 27
at the 90th percentile on every page, at most 139 to 678 ms; every long one (6.5 and 8.0 s) was out of view. The long
switches are people the camera turned from, and a person comes back into view at its new level, posed first.

### High's middle steps, and the proposal per preset (Kobina's item 1; 14 Dec 2026, about 07:50 UTC)

As the table before, load 5 to 13.6, twin pages within 0.8 ms: caps 1/8/20 and lines ×1.2 on High.

| view | variant | frame p50 / p99 | main | tris | levels | below |
|---|---|---|---|---|---|---|
| the plaza's edge | High as it is (1/6/16, ×1) | 12.08 / 34.58 | 10.38 | 3.1 to 3.4 M | L0 1, L1 6, L2 16, L3 37 | 14.3 to 14.8 of about 45 |
| the plaza's edge | caps 1/8/20 | 13.24 / 54.13 | 11.51 | 3.3 to 3.4 M | L0 1, L1 8, L2 20, L3 31 | 2.6 to 2.9 |
| the plaza's edge | caps 1/8/20, lines ×1.2 | 13.88 / 58.82 | 12.20 | 3.3 to 3.4 M | L0 1, L1 8, L2 20, L3 31 | 15.6 to 17.0 (capped) |
| 20 m | High as it is | 7.71 / 9.87 | 7.31 | 1.5 M | L2 8, L3 52 | 0 |
| 20 m | lines ×1.2 | 8.59 / 12.17 | 8.09 | 1.8 to 2.1 M | L2 16, L3 44 | 0.2 |
| 20 m | both | 8.50 / 12.54 | 8.06 | 1.8 to 2.0 M | L2 13, L3 47 | 0 |

Workers stay small in all of them (the body's 0.02 to 0.94 ms a person's pose, the clothes' 0 to 0.92, the rig pool
0.2 to 0.9 ms a frame busy). The cost is the page's: the main thread and the draws.

The proposal, for Kobina to choose (nothing changed by default; numbers above are 60 people, the playground's worst
case, not the bench flight, which has not been run with any of them):
- Ultra: lines ×1.5 (`humanLineScale` 1.5) with its own caps (2/8/24): +0.7 ms at 45 m, +3.3 at 20 m, the edge about
  +5 ms at most; within Ultra's 14 / 16.7.
- High: caps 1/8/20 (from 1/6/16): the people below their level in a crowd 14.5 to 2.7, +1.2 ms p50 and a longer p99
  (34.6 to 54.1); lines ×1.2 only if he wants people finer from 20 m too, +0.8 to 0.9 ms. High is already over its
  120 Hz gate at 20 m with 60 people (7.7 / 9.9); the 60 Hz floor holds every way (8.5 / 12.5).
- Medium and Low: as they are (not measured with these changes).
The edge's p99 (34 to 59 ms with every variant, the current one too) is 60 people within a few metres at High; it is a
crowd-size limit to look at on its own, not this choice's.
If he picks, the line scale becomes a `Quality` field (`humanLineScale`, one value a preset) and the caps go into
`humanLadder`; the playground's `?linescale=` stays for A/B.

## Jewellery worn and fitted, hair kept out of the clothes and the body (Kobina's items 5 and 6, 14 Dec 2026)

Kobina, on the street playground: "rings and jewelry will need a fitting by me maybe to place and size them well. rings
aren't being worn. chains kindof hang not sitting on the wearers body or cloths" and "hair goes though the clothing and
body". Session local_dab7f635 (adam-gpukernel), after the main session's go. Commits: 85a725b (rings and the other pieces carried by the full rig's bones, the chain's larger sizes, the fit for everyone, the hair laid on the clothes as drawn and turned with the shoulders), e57e56b (the chain's drape, the hair 12 mm further off the clothes at near, the turn kept to close) and the worklog's commit (with the turn gate's comment put right by turnlevels).

### Rings not worn: each piece rode the street skeleton over a body skinned by the full rig

Every piece was carried by its place's street bone (placed.ts `place`, `boneMap`). Wherever the ladder draws jewellery
(L0 to L3) the body is skinned by the full rig, whose bones stand millimetres from the street's. The hair's slide off
the scalp (2baa2e5) had the same cause. `tools/human/scale/jewelslide.mjs` (Node, times nothing) poses 8 crowd bodies
through 2,469 of the crowd's recorded poses (rec2.jsonl) and compares the middle of the skin band under each piece
with where each map carries it:

| Piece | By the street bone (before): p50 / p95 / max mm | By the full rig's bone (now): p50 / max mm |
|---|---|---|
| ring (thumb, index, middle, ring, little) | 6.7-7.3 / 12.5-13.7 / 19.2 | 0 / 0 (finger1-2 … finger5-2) |
| bracelet | 6.9-7.6 / 11.9-13.7 / 18.5 | 0.5 / 2.0 (lowerarm02) |
| earring (lobe) | 3.9-4.0 / 6.5 / 11.2 | 0.1 / 0.15 (head) |
| chain | 4.2 / 6.7 / 12.1 | 1.1 / 2.6 (spine01) |
| navel | 9.2 / 16.1 / 20.8 | 2.4 / 5.1 (spine04) |

A ring has 0.4 mm of room on its finger: at 7 mm it is off the finger or sunk in it.

**What changed:**
- `jewel.ts fullBoneOf(place)`: the full rig bone each place's band weighs on most (the probe's pick, checked per body).
- placed.ts finds that bone's index in the body's rig once a wear (`Drawn.full`) and carries the piece by
  `bones[full]·fromRest[street bone]` (shoe.ts `fullMap`, as the shoes and the hair) wherever the pose has the full
  rig's bones (`StagePose.bones`); the street map where it has none.
- The Rust: `accra-jewel` JewelPoser `set_full`, `bones_ptr`, `place_full` (lib.rs); `jewelWasm.ts placeFull`.
- Switch: the street's `?jewelcarry=street` carries by the street bone as before (`JEWEL_CARRY` in placed.ts).

**Proved** (`jewelslide.mjs --proof`, 8 bodies, 300 poses each): 2,469 poses, 27,159 placings by a full rig bone,
869,088 numbers of the Rust's `place` and `placeFull` against placed.ts's TypeScript, 0 differ.

### Chains hanging off: no rest found over the middle level's thicker clothes

Over man-1 168's check shirt at the middle level's own fit, with the drawn stand-off (view.ts `garmentPush`), the
cuban link found a rest only at its largest size (1.45 × its own). With 6 mm more it found none and fell back to the
default place, off the body: Kobina's picture. `CHAIN_SIZES` (jewel.ts and chain.rs alike) now runs on to 1.6, 1.8, 2.0 and 2.25.

- **Proved** (scratch `jw/chainproof.mjs`, the open-items session's dumps: 5 people, close, near and middle, +0, +6 and
  +12 mm): 27 rests, TypeScript = Rust in all to the bit, none without a rest. Man-1 168 at middle +6 now rests at
  size 2.02.
- spawn.ts `applyStep`: a person whose jewellery comes back on show is told the clothes as drawn at its level now.
  Before, it kept the rest of the level it last showed them at.

### Kobina's fit, per piece, for everyone who wears it

The window's Jewellery tab had Size, Move and Turn per character (the DNA's `WornJewel`). Kobina's fit is per piece
and spot, for everyone. It is `jewel.ts SEAT`'s fields (at, turn, tilt, size, skin), laid over SEAT field by field
(`seatOf`).

- **The data:** `fits.json` in the jewellery pack (`public/data/v1/npc/jewellery/`, copied by import.mjs from the
  source copy `tools/human/wardrobe/jewellery/fits.json`). Empty now: `{"version": 1, "pieces": {}}`.
- **Where it is read:** placed.ts loads it once with the pieces. `placement` (TS) and `writePiece` (the Rust's glue)
  both take `seatOf`, so place.rs is unchanged and the two agree to the bit. The chain's rest worker is handed the seat
  (rest.ts), and its cache key carries it. Read at a wear: nothing a frame.
- **The window** (src/editor/human/wardrobe/JewelleryPanel.tsx, jewellery.ts): each worn place's row has "Fit for
  everyone", in the Shoe fit section's style:
  - Move / Turn / Size tools on Clay's gizmo (`makeGizmo`, as ShoeGizmo);
  - Size (0.3 to 3 ×), three moves in mm (side, along, out on a finger or wrist; across, up, out elsewhere), three
    turns in degrees;
  - "As coded" (drops the fit at that spot), "As saved" and Save.
  - A fit is per spot, so both sides take it. The gizmo sits on the left one: the right side's frame is mirrored and
    its drag would turn the wrong way. A piece worn on the right alone is fitted with the fields.
- **Save:** POST `/__jewelfit` (tools/sandbox-server.mjs) checks every piece id, spot and field and writes both copies.
- **Selection:** one place at a time, no multi-select, so the Ctrl/⌘ rule has nothing to apply to.
- **Driven in the window** (jewelfitwindow2, human.html from a snapshot, a real pointer): the chain worn, the Wardrobe
  opened by its rail button, Jewellery, the Neck row's Fit for everyone; Size dragged 1.113 → 2.594 × (the fit 2.33 ×
  the wearer's own 1.113); the Move gizmo on the chain; Save wrote `{"cuban-link":{"neck":{"size":2.33}}}` to the
  source and the pack alike; As coded put it back at 1.113 and Save wrote `{"pieces":{}}`; the ring's fit and its
  Turn gizmo round the slim band on the ring finger. The pack's fits.json put back byte for byte. All 9 steps ok.
- **Open:** the chain's gizmo stands at its own origin, the loop's top on the neck's axis: at a large size that is up
  at the chin, off the links.

### Hair through the clothes: the cards lay on the garment as fitted, not as drawn

fit.ts `restCards` lays a card 3 mm (CLOTH_GAP) over each garment as fitted. The drawn garment stands off by view.ts
`garmentPush`: near 4 mm, middle 9 mm, far 20 mm, and 8 / 6 / 20 mm more for each garment under it. So the hair lay 1
to 12 mm under the drawn cloth at near and middle. The chain had the same fault (4dcd3fc).

- **What changed:** each garment's push is handed to the hair's clothes shell (`ShellGarment.push`, fit.ts
  `ClothesShell`, and its Rust twin accra-hair `shell.rs`), which lays it over the clothes' height there.
  `hair.setClothes(garments, pushOf)` sends it through grow.ts's 'place' message to `PlacingWasm.garment_add`. spawn.ts
  passes `garmentPush(level, g)` at dress and at each level switch. The window passes none: its levels draw no push.
- **Switch:** `?hairpush=0` (`HAIR_BODY.push` in runtime.ts).
- **Proved** (scratch `hp/hairpush.mjs`, the parent's recorded crowd replayed through the TypeScript and the Rust,
  plain, with hats, and pushed): 1,887 placings, 960,855,015 numbers, 0 differ. Without a push the bytes are as before
  (3,948 browser hashes, 0 differ). Pushed: 556 garments, 3,922,594 card vertices rested against 3,807,843 plain.

### Hair through the body: the head turns on the shoulders, the hair did not answer

In the crowd's recorded poses the head turns on the chest by a yaw of 3.6° (median; 7.8° the most), a pitch of −3 to
−16° and a roll of 2° (7.6° the most). The hair is fitted at rest and carried by the head, so hair lying on the
shoulders turned with the head, into them.

Kobina's swing shader (vendor render/swing.ts, unchanged) already answers to this with `uTurn`:
- hair on the shoulders and from the neck stays with them, turned back round the neck by the turn;
- loose hair follows the turn on his spring (HairSystem.ts `swingTo`).

Adam's runtime.ts `update` had ported his gravity spring, but never set `uTurn`. Now:
- figure.ts `neckYaw` reads the head's yaw on the chest from each street pose (chest⁻¹·head, about up), and the yaw the
  hair was fitted at;
- runtime.ts `update` takes their difference and runs his spring (rate 9, damping 0.5, 1/120 s steps, trail held to a
  quarter turn).
- **Switch:** `?hairturn=0` (`HAIR_BODY.turn`).
- **Not covered:** pitch and roll. His model has no nod or tilt on the shoulders.
- **Its cost** (turndrapeab2: scratch `jw/turnab.mjs`, the street playground on High's ladder, seed 7, the crowd held
  where it stands so every block draws the same people (draws and triangles equal on and off), 24 pairs of 40-frame
  blocks, HAIR_BODY.turn flipped in the page, each frame's GPU time by timer queries round every render):

  | People (by level editor/close/near/middle) | Cards turned, on / off | GPU a frame, on − off (median of pairs) | Main-thread render, on / off |
  |---|---|---|---|
  | 19 (1/6/10/2) | 17 / 0 | +0.244 ms | 8.000 / 7.785 ms |
  | 60 (1/6/16/37) | 23 / 0 (45 / 22 counted: 22 middle people's uniforms kept from before, no cards drawn) | +0.656 ms | 12.790 / 12.320 ms |

  The turn showed only at close (the hair look: with it off the hair on the shoulder goes in at close; at near the
  same either way). **Kept where it shows:** runtime.ts `HAIR_TURN_AT` (editor and close; near, middle, far off),
  figure.ts hands the hair no turn at the others. `?hairturnat=near` for the A/B. Committed e57e56b.
- **Where the cost is:** per draw of each turned person's hair. His swing shader (vendor render/swing.ts `neckPlace`)
  walks NECK_STEPS samples of the turned field at every card vertex below the neck while that person's uTurn is not
  zero; nothing is paid for a person whose uTurn is zero, and nothing on the body or the skin (no other shader of ours
  reads uTurn). So it follows the people turned and their cards' vertices: the close level's cards (his LOD 0) are many
  times the near level's (the street's LOD 3).
- **The gate's saving:** turngate (load 2.7 then 9): 60 gated +0.44 ms, 60 not gated +0.41, 19 gated
  +0.54 (turndrapeab2's 19 not gated: +0.24). Its count of people "turned" took in people whose hair is not drawn (a
  hidden person's update does not run, so its uniform keeps its last value): 16 / 9 were 7 live (the 1 + 6 at the
  ladder's first two levels) and 9 stale. turnlevels then priced each level's share on one page (60 people, the turn
  on, one level's flipped alone, 24 pairs of 40-frame blocks, load 3 then 9 to 10, draws and triangles the same on
  and off in every part):

  | Flipped | People turned, on → off (cards' triangles) | GPU a frame, on − off (median of pairs), twice |
  |---|---|---|
  | near alone (what the gate takes away) | near 16 + close 6 + editor 1 → close 6 + editor 1 (310k → 269k; 342k → 296k) | +0.073, −0.094 ms |
  | close and editor (what it keeps) | close 6 + editor 1 → none (280k; 275k → 0) | +0.265, +0.346 ms |

  So the turn's whole cost is the close people's: about 0.3 ms of GPU (and about 0.25 ms of main-thread render) for 7
  people, about 0.04 ms a person, capped by the close people a preset allows (humanLadder: Low 0, Medium 2, High 7,
  Ultra 10; so about 0, 0.1, 0.3 and 0.4 ms, worked out from 0.04 ms a person, measured on High's ladder alone). Near's cards are a sixth of close's, and their turn measured nothing:
  **the gate saves nothing measurable.** It stays because the turn did not show at near (hairgaplook), so near loses
  nothing by it; runtime.ts's comment says so now. The earlier "+0.66 ms with 23" (turndrapeab2) was the same cost
  in a noisier run: near's 16 add nothing to it.

### Chains still standing off the chest after the first look: draped

The first look (jewelhairlook: four people, close, near and middle, 405 shots each way) showed the rings worn and the
chain's back on the collar, but its front 1 to 8 cm off the chest, before and after. A rigid loop made for a flat
chest cannot lie on a sloping one: wider tilts in its rest did not help (scratch `jw/chaintilt.mjs`: man-1 168's front
gap, median 26 mm at close, 40 mm at middle, p90 81 mm).

- **The drape** (wasm/accra-jewel chain.rs `chain_drape`, JewelChainSkin `drape`): after the rest, the chain is cut
  into 32 parts by the angle round its own axis (the loop goes once round it). Each part moves toward the nearest point
  of the dressed skin from its middle (the TriIndex, 5 rings of 2 cm), in 2 mm steps up to 10 cm, until any of its
  points would go in by more than the rest's 0.6 mm, then 8 halvings, then 1 mm back (between two parts' middles the
  moves are mixed, and the skin bends away there). Empty parts take their neighbours' moves. The moves go back into the
  chain's own frame (the inverse of its placement's 3×3).
- **Where it runs:** in the rest's worker, after the rest (rest.ts, `drape: true` in the ask; ChainRest.drape). Nothing
  a frame on the CPU.
- **The vertex shader** (placed.ts `DRAPE_MAIN`): the vertex's angle picks its two parts, and their moves are mixed
  (a uniform of 32 vec3 a chain). One program for every chain (`jewel-drape-1`), its shadow's depth the same patch
  (a MeshDepthMaterial of its own). Warmed with the person's other programs (spawn.ts warmLevel walks the figure,
  the jewellery's group under it).
- **Switch:** `?jeweldrape=0` (`JEWEL_DRAPE.on`): drawn whole at its rest, as before.
- **Checked in Node** (scratch `jw/drapecheck.mjs`, times nothing: the open-items session's dumps, 9 chains at close,
  near and middle, each point moved as the shader moves it): the front's median gap to what it rests on 17.7 → 5.0 mm
  (the median over chains), its p90 26.7 → 8.6 mm, the back's 8.8 → 4.4 mm; points more than 1 mm in: 4 → 14 of
  5,807 (none more than 3 mm but man-1 168 at middle, below).
- **Looked at** (drapelook, the remeshed clothes: man-1 168, woman 88, woman 23 and older-woman-2 74 at close, near and
  middle, eight views round the neck, above and below, draped and whole; 288 shots): whole, the chain's sides stand
  off the shoulder into the air (man-1 168 at every level, the older woman at near and middle: seen from the side, a
  loop hanging beside the neck); draped, they lie along the collar and the neck and the front on the shirt. The
  women's fine chains on a vest or a tee lie the same both ways, draped a little nearer. No link seen through the
  cloth in the crops at full size.
- **Its cost in the worker** (drapenode: scratch `jw/chaintime.mjs --drape=0|1`, the 9 dumps' rests each 20 times,
  A B B A, load 3.9): a rest 144.3 ms alone (the median of the two runs), 146.3 ms with its drape: +1.6 ms (+1.1%), +4
  ms at the most. Once a rest (a wear, a level's clothes), in the jewellery's worker; nothing a frame.
- **Its cost on the GPU** (turndrapeab2, as for the hair's turn below: each draped chain's materials and shadow depth
  swapped for plain copies between blocks): 60 people, 25 chains worn, 13 drawn: GPU 18.675 / 18.672 ms, the pairs'
  median +0.104 ms (about ±0.5); 19 people, 7 drawn: +0.033 ms (about ±0.7). Main-thread render the same. Inside the
  pairs' spread: nothing measurable.
- **Over the rule, from before:** the rest alone is about 145 ms a chain, past the 50 ms a worker job may take
  (.claude/rules/perf-cpu.md). It was so before this work (the old sizes timed the same, jewelhairnode). Listed as a
  follow-up: fewer drops (the slides coarse to fine, the halvings fewer) or the rest kept a person across levels.
- **Seen, not the chain's:** man-1 168's close shirt shows skin through it at the shoulder seam (both ways); at the
  middle level the women's hair is gone (HAIR_AT: the scalp's paint alone), so woman 88's long braids at near are a
  bald head at middle.
- **Not fixed (before the remesh):** man-1 168's check shirt at the middle level is dressed 46 mm off his chest, so the chain's rest is
  14 cm up at 1.83 × its size, and 7 of its points stand more than 3 mm inside the dressed skin there, whole and draped
  alike.

### Hair through the clothes at near: patches

At near the hair below the collar had been inside the shirt; with the push it lies on the shirt, but in broken
patches: the near level's coarse cards (LOD 3) over a coarse tee drawn 12 mm out (4 + 8 for the layer under it), with
3 mm between them at the cards' corners and their middles nearer. `HAIR_CLOTH_GAP` (runtime.ts, a gap a garment level
over CLOTH_GAP; spawn.ts passes `hairOnClothes(level, garmentPush(level, g))`), `?hairgap=near,middle,far` (m) for the
A/B.

- **Looked at** (hairgaplook: woman 88, woman 23 and older-woman-2 74, close and near, seven views round the head each,
  at 0, 4, 8 and 12 mm and with the turn off; 210 shots, the remeshed near clothes): the patches on the back fewer at
  each step and fewest at 12 mm, a few still low on the shoulder blade of woman 23's long braids. Close the same at
  every gap (its gap is 0: the control). Turn off: at close the hair on the shoulder goes into it (the turn's use
  seen); at near no change. **Near: 12 mm** (`HAIR_CLOTH_GAP[2]`); middle and far draw no cards.
- **Still wrong:** the patches left at 12 mm, low on long hair; the swing (gravity) moving the cards' ends after the
  fit is the suspect, not checked (no page switch for it).

### The chain at chin height at the middle level (Kobina's picture): the old middle tee

Before the remesh the middle levels were coarse: man-1 168's check shirt had 110 vertices, 144 triangles (near 856 /
1,408), its shoulders rising like a roof to 60 mm above the neck's base (near 34 mm). Between 40 and 60 mm up the
dressed skin reached 143 to 181 mm out to the sides; the body 72 to 84 (scratch `jw/neckshape.mjs`). The chain could
rest only on that roof's peak: at 1.83 × its size, up the neck to the jaw at the sides (the first look's shots), and
in the white tee hidden in the collar's box at the chin (the open-items session's spin2-was, p1 above). The jewellery
followed the shirt as drawn. With the open-items session's remeshed levels (live since about 07:00), the same tee and
chain at middle (spin2-new, eight sides and above): the chain round the neck, its front on the tee, its back at the
collar's line. Nothing changed in the chain for it.

### Looked at, measured (the main session's queue)

All through the main session's queue, one job at a time; the shots stay out of git.

- **jewelhairnode** (Node): a pose's jewellery placed by the full rig's bone +123 ns against the street bone's; the
  hair's placing with the push +0.2 %. Nothing a frame on the main thread either way.
- **jewelhaircost** (street_bench at 19 and 60 people, three variants interleaved): could not tell. Each page drew
  another crowd, and twin pages drifted 1 to 3 ms apart. That is why the turn and the drape were priced on one page
  with the crowd held (turndrapeab2, turngate, turnlevels).
- **jewelfitwindow2**: the fit for everyone driven in the window, all 9 steps ok (above).
- **jewelhairlook, drapelook, hairgaplook** (above): 405, 288 and 210 shots.
- **drapenode**: the drape +1.6 ms on a rest of 144 ms, in the worker.
- **turndrapeab2**: the drape on the GPU +0.10 ms at 60 people, +0.03 at 19 (inside the noise); the turn as above.
- **turngate**: the gate priced against no gate at load 9, which could not tell them apart. Its look on tree4 (the
  code of e57e56b): woman 88, woman 23 and older-woman-2 74 at close and near, seven views round the head each
  (42 shots, sheets look/final/sheet-*-{close,near}.jpg):
  - close: the hair on the shoulders and the back over the clothes, mostly; woman 23's braids cut by the shirt in a
    few places on the back and the shoulder, a few thin stray cards, one braid kinked off the right shoulder; the older
    woman's ends meet the tank top's collar at the back.
  - near: fewer patches than before, not none. Woman 23: the shirt through the hair at the shoulders in patches, a
    flecked scalp (the coarse cards), thin stray lines. Woman 88: black card shards on the bare shoulder and back, a
    spike off the right shoulder, a flecked scalp.
- **turnlevels**: the turn's cost by level (above).

**Item 6 is reduced, not fixed, at near.** What is left is the near level's coarse cards (his LOD 3 for the street):
their shards, spikes and flecks show with the clothes or without. The middle level has no hair cards (HAIR_AT: the
scalp's paint), so long hair is gone there.

### TypeScript left in what this touched

- placed.ts: finding the full bone's index (an `indexOf` over 163 names once a wear), the fits table's load, and the
  hand-over to the Rust. The TS `fullMap` fallback is kept for `?jewel=ts`, the A/B.
- The fitting tool (jewellery.ts, JewelleryPanel.tsx): UI and the gizmo's drag (a few matrices a pointer move). That is
  browser glue.
- runtime.ts `setClothes`: a map over the person's garments at a dress or level switch.
- runtime.ts `update`: the turn spring, a few scalar operations a person a frame. It belongs with the gravity spring
  beside it, which is TypeScript too. A crowd-wide Rust hair update (every person's two springs in one call) is the
  port, listed as a follow-up.
- placed.ts's drape: the shader text, a uniform of 96 numbers set once a rest (`drapeTo`), the materials patched at
  their making. Glue; the drape's loops are the Rust's (chain.rs), its per-vertex work the shader's.
- figure.ts: `HAIR_TURN_AT[this.level]`, a lookup a person a frame, beside the hair's update call.
- rest.ts / jewelWasm.ts: the ask and the answer's copy (96 numbers) for the drape.
- figure.ts `neckYaw`: two 3×4 → quaternion decompositions a person a pose. It moves into the Rust pose finish (which
  has both bones) with the hair's update.


## The street levels made again by Kobina's remesh (items 3 and 4, 14 Dec 2026)

Kobina: "clothing is broken mostly on lower LODs the clothing look balloony and unnecessarily bulged. can't we just use
re-mesher to remesh them?" and "even though clothing is broken on llower LODs like LOD3 footware looks good." His two
pictures: a green maxi dress at a far level, with spiky shoulders and a cone for a skirt, and a man at L3 in a boxy white
tee with flared sleeves, the gold chain standing off his neck.

### Why the levels were balloons

Bespoke made each street level on its own, from the recipe, outer surface only, at a spacing of 4 to 18 cm. A tee's
middle and far levels were 80 and 64 triangles, a box with cones for sleeves: 22 to 25 mm off its editor level on
average and 64 mm at most. Some skirts were 16-triangle tubes at middle and far. The shoes looked right at L3 because
their levels were made by his remesher from the full shoe (worklog: "Shoe levels"), a step at a time, the shape checked.

### What changed

The garments' near, middle and far levels are made the way the shoes' are, from each garment's own editor level in the
live pack (Bespoke's code has moved on since the packs were made, so a repack would not give the same garments):

1. **The editor level's outer surface.** Its soft triangles are split into pieces at the openings' loops. The main piece
   is the one bordering half the loops' edges or more that lies farthest from the body: the inside and the rim lie
   under it. Rigid parts (buttons, drawstrings) are left out, as the street levels always left them.
2. **The extras.** The soft triangles more than 3 mm off the main piece that can be seen from outside the person: 2 of
   48 rays from the triangle escape past the garment and the body. That takes a hood's shell, a collar's top and a
   pocket's face along, and leaves their linings and undersides. They are grouped in pieces; a piece under 0.5 % of the
   main piece's area is a scrap (a zip's teeth: 1.3 % of a jacket in 330 pieces) and left out. A piece seen on a
   closed part (every edge of it shared by two of its triangles: a hood made as a ring of shell, rim and lining, a hem's
   band, a pocket's box) takes the part whole, and pieces seen on one part become one: taken by what is seen alone, a
   hood's edge was ragged where its shell turns into its lining, and the remesh carried that as a crown of flaps at the
   back of the neck at every street level (717's hoodie, the first look check). A level takes an extra piece only where
   leaving it out would break that level's bound (a hood at every level), and never a layer: a piece lying within 9 mm
   of the main surface all over (a hem's rib band, a cuff, a pocket) is left out at every level, the main surface
   running under it. Then each piece is turned to face away from the body (eight skirts and dresses had the shell
   wound toward it). Both below, under the look check's faults.
3. **Taken down by his remesher's Keep UVs** (`reduce.ts reduceKeepUvBy`, crease 40°: UVs, seams, openings and
   materials kept), a step at a time from the step before: 70 %, 50 %, 35 % ... 0.4 % of the surface. Each step's shape
   is measured both ways against the surface (Rust `wardrobe_shape_distance`: every vertex and triangle middle of one to
   the other surface).
4. **Each level's choice:** the first step at or under its target (the skin it hides, at least 24 triangles, as compute
   sets it) whose shape is within the level's bound; where that one is past it, the last step within it. The bounds are
   half a pixel at the 99th centile and one pixel at most, at the level's tallest (ladder.ts, on a person 1.75 m tall):
   near 4 / 9 mm (200 px), middle 8 / 16 mm (110 px), far 25 / 50 mm (35 px).
5. **Bound and written by compute's own steps.** `pipeline.ts` now has `bindLevel`, the steps of `compute` from the
   openings to the repose, moved out unchanged: the tee repacked with `pack.mjs` before and after is byte-identical in
   every file but the report's timings. Then `X.lod`, with the live level's body hide mask kept as it was, and the
   openings found as the importer finds them (`levelOpenings`). The remeshed levels are bound with no two-scale
   detail (`detail: 0` in the level's entry; below).

The level's earlier file stays beside the new one: `garment.json`'s level names the new file
(`<id>.<level>.remesh.hgld`) and keeps the old entry as `was`. The clothes worker reads `was` with the street's
`?remesh=0` (spawn.ts `REMESH`, the worker's `load` message). The old `garment.json`s are backed up in
`.cache/garments-before-remesh/`. When Kobina has judged the A/B, the old files and `was` can go.

`node tools/human/wardrobe/remesh_levels.mjs [<band>/<id> …] [--all] [--check] [--only near,middle,far] [--js]`

### In Rust

The tool's loops over the editor level's triangles are Rust (`wardrobe/import/outer.rs`, wasm `WardrobeOuter`,
`WardrobeSubMesh`, `WardrobeLevelCloth`; the distances and rays are `wardrobe_shape_distance`,
`wardrobe_point_distances`, `wardrobe_seen_from_outside`). `--js` runs the JavaScript they were ported from. On all 240
garments both give the same 720 files (sha1 of each) and the same report, with the closed-part rule (08:31) and again
with the final rules (09:29, compare.py: 240 identical; no detail, faced out, the layers left out; the facing is Rust alone,
`wardrobe_face_out`, called both ways). Adam's module, against HEAD's: 1,489 → 1,570 KB scalar, 1,511 → 1,592 KB with
SIMD (+81 KB: `outer.rs`, the exports, the distances and the facing; the closed parts' walk is 5 KB of it): hash maps
cost 61 KB, sorts with closures 85 KB; plain sorts of tuples and dense arrays took it to 59. It is an offline tool's code in the game's module: moving the importer's exports to a module of
their own would take it out of the download.

The bench (the queue's `remesh-port`, 14 Dec 07:42, load 3.4, the 24 adult garments with `--check`, run Rust, JS, JS,
Rust, sums of 24):

| | Rust (mean of 2) | JS (mean of 2) | |
|---|---|---|---|
| the outer surface and its extras | 1,230.6 ms | 2,392.9 ms | 1.94x |
| the remeshed meshes made a level's cloth | 8.9 ms | 63.2 ms | 7.1x |
| a garment's whole remesh | 4,057 ms | 5,232.5 ms | 1.29x |

The two runs each way agree to 2 %. The rest of the remesh (about 2.8 s both ways) is his remesher's own wasm and the
shape distances (Rust) that this port did not touch.

### The levels, before and after (all 240 Bespoke garments)

| level | triangles | render vertices | files | shape (p99, median of garments; most, worst) |
|---|---|---|---|---|
| near | 214,188 → 158,014 (−26 %) | 137,162 → 109,146 | 27.76 → 23.75 MB | 3.0 mm; 8.7 mm |
| middle | 22,910 → 76,435 (×3.3) | 19,013 → 59,375 | 11.24 → 16.69 MB | 6.5 mm; 15.9 mm |
| far | 15,934 → 28,224 (×1.8) | 14,630 → 25,468 | 10.60 → 12.04 MB | 19.5 mm; 41.5 mm |

The files in all: 49.60 → 52.48 MB (the old files stay beside the new until Kobina's yes, so the pack on disk holds
both for now). These are the final levels (09:28 run); leaving the thin layers out took near from 166,446 to 158,014
and middle from 76,860 to 76,435 (the bounds had left them out at far already).

Every opening was found at all 720 levels. 73 levels have loops left over: the rims of extras that are open pieces
(a polo's collar, a police shirt's epaulettes), not openings. At near 111 garments landed on their target and 129
took the last step within the bound (a fewer-triangle step broke it). At middle and far every garment took the last
step within the bound: the targets (the skin hidden, 24 at least) are far below what holds the shape to a pixel.

Kobina's two pictures' garments: the green maxi dress near 528 → 430 triangles, middle 64 → 212, far 64 → 106; the
white crew tee near 848 → 427, middle 80 → 214, far 64 → 76 (its jeans 1,424 → 1,103, 144 → 284, 80 → 100). The
middle and far levels were too few triangles to hold a shape (a tee's 80 a box with cones for sleeves); they take more
now, the near levels fewer.

### Through the body and the garment under it (Node, the 12 near-crowd people, at rest)

The body at a street level standing outside its clothes fitted at that level (`bodypoke.mjs`: each visible body
triangle's corners and middle, cast inward along the body's normal; a garment's drawn triangle within 3 cm means the
body is outside it there). Points outside by more than each stand-off:

| level | points | old: 0 / today's push / 20 mm | new: 0 / today's push / 20 mm |
|---|---|---|---|
| near (4 mm) | 109,206 | 52 / 0 / 0 (most 3.4 mm) | 8 / 0 / 0 (most 2.4 mm) |
| middle (9 mm) | 29,277 | 71 / 29 / 10 (most 28.4 mm) | 15 / 2 / 0 (most 15.9 mm) |
| far (30 mm) | 7,379 | 30 / 1 / 1 (most 21.8 mm) | 108 / 0 / 0 (most 18.9 mm) |

(The new column is the levels as committed: bound with no detail, turned to face out, the thin layers left out.) Middle's 2 are one person
(516: the one-shoulder tank over the high-waist skirt), there at any stand-off up to 12 mm. At far, 10 points are
between 12 and 20 mm: the far levels hug the body now, so they need the push more at small values, and none is past
20 mm.

Thrown points: each garment fitted at middle and far against the same garment fitted at near (`spikes.mjs`, the 12
people, at rest), a point more than 4 cm off the near fit's surface. Old levels: 33 garments (up to 10.6 cm: 752's
bomber at far, 446's v-neck tee 6.5 cm at middle and far, 714's skirt 6.5 cm); remeshed and bound as before: 2;
remeshed and bound with no detail: none.

One garment through the one over it (`chain/layers.mjs` on the 12 people's fits, each level): at rest two points, one
each: 714's midi skirt through her hoodie at middle (3.9 mm, cleared by middle's 6 mm), 752's jersey shorts through his
bomber at far (5.8 mm, cleared by far's 30 mm).

### The stand-off

The far level's two stand-offs (view.ts `LEVEL_PUSH`, `LAYER_PUSH`) go from 2 to 3 cm. The levels hug the body now,
and held in the idle clip's first pose the body and the garment under came through at 2 cm where they did not at
rest (the probe: five far faults shot at 2, 3 and 4 cm and with the old levels, `?levelpush=`/`?layerpush=`):

| far fault (each found by hiding the scene's meshes in turn) | old levels | 2 cm | 3 cm | 4 cm |
|---|---|---|---|---|
| 910: the body through her shorts' seat (a dark triangle) | none | there | gone | gone |
| 990: a slit in his corduroy trousers | a pale speck | a slit | gone | gone |
| 446: his jeans' waistband through his tee's back | none | a patch | smaller | a sliver |
| 283: her pants (the adults' grey base layer) over her skirt's top: the skirt sunk into the hips | none | a band | a band | a band |
| 717: the hood, crumpled | no hood | crumpled | crumpled | crumpled |

(That table is probe3, 08:38, before the skirts were turned to face out.) At the level's size on the screen (25 px,
enlarged) the extra centimetre adds nothing to be seen. The final levels at 3 cm (probe7, 09:33, `chain/look7-vs3.jpg`
against probe3's): 910's triangle and 990's slit gone; 446's patch down to a sliver; **283's band gone**: it was her
flared skirt, wound to face the hips (below), pushed into them by the stand-off, not her pants; and 717's hood still a
crumple. The hood is not a stand-off's to clear, and stays open:
- **717's hood at far.** A hood is a closed ring of shell, rim and lining; taken down to the far level's few dozen
  triangles (the hoodie's far level is 272), the shell and the lining pass through each other. A fold count (each
  triangle facing against every fine triangle within 3 mm of it) and a crossing count (the step's own triangles
  through each other: the fine hoodie already crosses itself where the hood's lining runs under the neckline, 484 of
  4,196) do not tell it from a good step, so the step choice cannot see it yet. At 25 px it is not seen; larger, it is
  a lump of a few pixels at the back of the neck. Open.


### Two faults the look found under the balloons, fixed at the source

**The levels' two-scale detail.** The fitter binds a garment's cloth by its smoothed self (§7.3: S, the cloth
smoothed along its normals ten times; D = cloth − S, its folds, carried in S's frames). The ten steps are the close
level's; on a coarse level each step moves its broad triangles much further, so S shrank inside the cloth, and the fit
turned that gap with S's frames on another body. The gap, |D|, over every garment the near crowd wears:

| level | old levels: median / p99 / most | remeshed, bound as before | remeshed, bound at 0 |
|---|---|---|---|
| close (not remeshed) | 5.1 / 33 / 69 mm | same | same |
| near | 34 / 140 / 218 mm | 14 / 45 / 55 | 0 |
| middle | 82 / 215 / 269 mm | 24 / 70 / 102 | 0 |
| far | 88 / 218 / 269 mm | 39 / 123 / 178 | 0 |

This is what ballooned the old levels: fitted on the near crowd's twelve people at rest, 33 garments had a point more
than 4 cm off the same garment fitted at near (up to 10.6 cm, 752's bomber at far); the remesh left 2 (910's zip
jacket's back hem thrown 16.3 cm, 283's flared skirt's hem 6.4 cm), and binding the remeshed levels at 0 leaves none.
A level of a few hundred triangles has no folds for D to carry, so the remeshed levels are bound with the cloth itself
on the cage: `WardrobeGarment.set_detail(0)` (Rust), the level's `detail: 0` in garment.json (schema, types), read by
the street's fitter before its own bind (fitter.ts makeRs and makeTs; the runtime binds again on the reference rather
than reading HGLD's binding). The old levels (`?remesh=0`) are bound as before.

**Eight skirts and dresses faced the hips.** The flared, A-line and high-waisted skirts (adult and teen), and the
cinched and sun dresses (teen), are made with the shell wound to face the body and the lining to face out; the
double-sided cloth hides it at the full levels. Remeshed from the shell alone, their street levels faced the body over
79 to 100 % of their area, so the shader's stand-off (along the normals) pushed them into the hips: woman 283's waist
showed more of her skin and pants the larger the stand-off (4/9, 6/12, 8/16 mm at near/middle). The remesh's input
now has its pieces turned to face out (outer.rs `face_out`, `wardrobe_face_out`): an open piece by the body (its area
facing away from the body's nearest point against its area facing it), a closed piece (a collar, a band, a pocket, a
hood's ring, half of which faces the body whichever way it is wound) by its signed volume. It turned the eight skirts'
shells and one closed part of the women's hoodie (wound inward, -18 cm³), and nothing of the zip jacket.

**Thin closed parts were shards at near; the far hood a crumple.** The ring after those two fixes (seven people, 13
views each at near, middle, middle's lower part and far, old and new side by side) showed the near level's hem bands
broken into shards on the bomber, the zip jacket, the sweatshirts and the hoodie, and the hoodie's pocket with spikes;
at far the hood was a crumple of shell and lining. Each is a closed part (every edge two of its triangles') a few
millimetres thick: the bomber's rib hem is 720 triangles lying 5.5 mm off the shell at the 99th centile and 6.4 at
most, just past near's 4 mm, so the bound kept it; reduced with the rest to a quarter, its two sides crossed. The shape
check cannot see a crossing: it stays within the part's own few millimetres. The rule now (remesh_levels.mjs):
an extra lying within 9 mm of the main surface all over (`LAYER`: a hem's band, a cuff, a pocket, a placket; the main
surface runs under it) is a layer over it and left out at every level (at middle and far the bounds had left them out
already). The bomber's near level went from 909 triangles to 729, the women's hoodie's from 1,315 to 1,048. The next
ring (look6) showed the bands and pockets gone and the hems clean at near on all four tops. Tried
with it and taken out: a closed part kept (a hood, a standing collar) taken by its outside alone (the triangles facing
away from the body's nearest point), for the far hood's crumple. The cut ran ragged through the hood's rim and
wrinkles, and the hood was torn flaps at near and middle, the far one no better; hoods and collars are kept whole
again.

**The near and middle stand-offs stay at 4 and 9 mm.** With the skirts facing out, woman 283's waist is clean from
behind at near and middle at 4 and 9 mm, as at 6 and 12 (`probe5-waist`); larger pushes had made it worse only while the
skirt faced the hips. The far level's 3 cm stays: at 2 cm a speck through 990's cords and a triangle through 910's
shorts still showed, gone at 3 (`probe5-20`, `probe5-30`); 446's jeans' waistband through his tee at far is down to a
sliver at 3 cm (under a pixel at the far level's 35 px).

### The look, level by level (look7: the final levels)

The queue's look job (`spinlook2.mjs`, the street page at :4586, 14 Dec 09:28): seven people, each at near, middle,
middle's lower half and far, 13 views each (eight round the hips, one from above, four at the level's true size on
the screen), the old levels (`?remesh=0`, spin2-was) beside the new; sheets `chain/look7-p0..6.jpg` (front, side, back
old and new) and `chain/look7o-p0..6.jpg` (the other six views, new). Kobina's two pictures' outfits are the first two.

- **714, the green maxi dress (Kobina's first picture).** No shoulder flaps or cone at any level; the bodice and the
  skirt follow the body as the full dress does, the back clean. The straps: from the side at middle a thin loop off the
  back of the shoulder, at far a larger one and a tab over the shoulder from the front three-quarter views. That is
  the far stand-off (3 cm along the normals: a thin strap is lifted off the shoulder by it); the level itself is within
  12.6 mm of the full dress (17.4 mm at most), and at far's largest (35 px for 1.75 m) 3 cm is about 0.6 px. Old: a
  flap standing off each shoulder at middle and far (his picture's spikes).
- **446, the white crew tee and the chain (Kobina's second picture).** The tee hugs at every level (old: boxy, the
  sleeves flared); the chain lies on the neck at near and middle (old middle: standing off the neck). Far: the sleeves
  are flat flaps (76 triangles) and the jeans' waistband shows through the back as a sliver (`probe7-30`), under a
  pixel at far.
- **717, the hoodie over the maxi skirt with a slit.** Near: the rib hem and the pocket no longer shards, the hood
  whole and in its place (old levels had no hood at all). Middle: the hood's top a little lumpy from above. Far: the
  hood is a crumple of shell and lining at the back of the neck (from above a ring round the head), a lump of 2 to
  3 px at far's largest.
- **752, the bomber over jersey shorts.** Near: the rib hem clean. Middle: a pale speck at the front hem by the left
  hip (one pixel at middle); its cause not found yet. The bomber is wide at every level, as the full one is.
- **910, the zip jacket over bermudas.** Near: the hem clean, the standing collar whole, the chain on the neck at
  near and middle (old middle: the chain floating off the chest). A pale dot on the chest at middle (the zip's
  pull, one pixel).
- **283, the polo over the flared skirt.** Near clean. Middle: small teeth at the polo's hem by the side vents and at
  the collar's points (old middle had notches at the hem too and no collar). The waist is clean from behind at near
  and middle (`probe7-waist`), and her pants' band at far is gone (`probe7-30`).
- **990, the sweatshirt over corduroy trousers.** Near: the rib hem clean (no shards). Middle clean. Far: a pale
  sliver at the sleeve's end by the hip from the side (the cuff's inside, one pixel); the old far level's pale speck
  on the seat is gone.

The new levels hug the body where the old ballooned (every top's sleeves and shoulders at middle and far, the dress's
shoulders, the tee); at their true size on the screen (the `size` views) old and new read alike at far, the new
slimmer at middle and near.

What is still wrong, all smaller than a pixel or two at the level's size on the screen unless said:
- 717's hood at far: a crumple of shell and lining (2 to 3 px at far's largest). Taking the hood by its outside alone
  tore it at near and middle (above); a cut along the rim, not by each triangle's facing, may do it.
- 714's straps at middle and far stand off the shoulder by the stand-off (under a pixel at far).
- 446's jeans' waistband through his tee's back at far (under a pixel).
- 752's pale speck at the bomber's front hem at middle, 910's at the jacket's chest, 990's at the cuff at far: one pixel
  each, causes not found.
- 283's polo: small teeth at the hem's side vents and the collar's points at middle.
- teen/women-hoodie faces out over 69 % of its far level's area (every other level of every garment 70 % or more).
- Not looked at: the other garments in the game (the look covers 7 outfits, 13 garments; the Node checks cover the
  facing of all 236 garments with street levels, and thrown points, the body through each level and one garment
  through another on the 12 near-crowd outfits), posed poke-through beyond the probe's
  first idle pose, the teen and child bands.


### What it costs

The fit (the queue's `remesh-cost3`, 14 Dec 09:34, load 3.0, the final levels; Node, the street's Fitter, the 12
near-crowd outfits, 6 quartets old new new old an outfit and level, the fit cache emptied before each), ms an outfit:

| level | old | new | new − old, median (quartiles) |
|---|---|---|---|
| close (the control: not remeshed) | 5.90 | 5.92 | −0.02 (−0.07 .. 0.03) |
| near | 1.91 | 1.87 | −0.03 (−0.06 .. 0.00) |
| middle | 1.41 | 1.37 | −0.03 (−0.05 .. −0.01) |
| far | 1.02 | 1.00 | −0.01 (−0.03 .. 0.02) |

A tie at every level: the control reads −0.02, the levels −0.01 to −0.03 (the earlier run, before the layers were
left out, read the same).

The page (the same job, `tools/human/street_bench.mjs`, tag `remesh3`, `docs/perf/2026-12-14-street40-remesh3.json`:
headless Chromium on ANGLE Metal, uncapped, 1280x720, 40 people all held at one level, `?remesh=0` against
`?remesh=1`, each case a page loaded in order and again in reverse, 3 rounds x 240 frames a page; load 3.0 at the start
and 11.5 at the end, other work on the machine rising through the run), medians of the two pages, ms:

| level | p50 old | p50 new | new − old | p99 old → new | main thread's render old → new | drift between the two pages (old, new) |
|---|---|---|---|---|---|---|
| empty (control) | 1.92 | | | 2.99 | 1.77 | 0.27 |
| near | 11.99 | 12.18 | +0.19 | 34.02 → 34.41 | 8.93 → 9.45 | 1.4, 0.49 |
| middle | 7.48 | 6.57 | −0.91 (−12 %) | 16.82 → 13.64 | 5.56 → 5.14 | 0.09, 0.14 |
| far | 6.18 | 6.05 | −0.13 | 22.38 → 15.34 | 4.64 → 4.56 | 1.3, 0.8 |

- Near: a tie (+0.19 against a drift of 1.4 between the old's two pages). The first page run's −3.1 ms at near (taken
  on the levels before the layers were left out) did not repeat: `remesh-cost2` read −0.57, this run +0.19, both
  within their drift.
- Middle: −0.91 here (drift 0.09 and 0.14), −0.87 in `remesh-cost2` (p99 15.68 → 13.31 then, 16.82 → 13.64 now) and
  −1.26 in the first run: the one gain that repeats, in all three runs. Its cause is not pinned: the new middle levels have more triangles, not fewer; the
  main thread's render share falls 0.4 ms, while the draws a person in view do not fall (14.7 and 14.9 old, 16.4 and 14.2 new).
- Far: a tie (−0.13 against drifts of 0.8 and 1.3); the old's p99 is raised by one page's hitch (31.52).
- Draws and triangles move with who is in view on each page (35 to 40 people) more than with the garments: per person
  in view, draws 12.3 to 13.6 at far old and new alike, triangles 42 to 46 thousand at far and 43 to 50 thousand at
  middle in both (the body, hair and shoes are most of them; the garments' own change at middle, a few hundred
  triangles an outfit, is about 1 % of them). At near the new pages drew fewer (2.32 and 2.30 M against 2.64 and
  3.11 M; 59 to 61 thousand a person in view against 70 to 80), more than the garments' own change (a few hundred an
  outfit) can make; not pinned, and not seen in the frame.
- The worker's clothes time a person reads 1.8 to 2.5 ms in both, as the fit's own Node run says (a tie).

### TypeScript left in what this touched

- `remesh_levels.mjs`: the driver, offline. It reads and writes files, calls the remesher's reduce (`reduce.ts`, which
  drives his remesher's own wasm), the binding (`pipeline.ts bindLevel`, which calls the wardrobe's wasm), and packs the
  results into JSON. Its loops over triangles are Rust; what is left is glue.
- `pipeline.ts boundaryLoops` (the importer's open-loop walk) is still TypeScript, used by compute; the Rust
  `open_loops` walks the same way and could replace it in the importer.
- `worker.ts levelsAsAsked`: maps a manifest's few levels once a garment, glue.
- `bodypoke.mjs`, `layers.mjs`, `spinlook2.mjs`: scratch probes, not shipped.


## The ring at the base of the finger, its hole round the finger (Kobina, 14 Dec 2026)

Kobina, with a picture of a slim gold band on the second knuckle: "move the ring to the topmost part of the finger.
that's where people wear rings. also scale is down so it circles the finger not exist around it". The main session's
reading: the coded rest (not one wearer's fit), every ring on every finger of both hands at the base of the finger's
first bone, just past the knuckle, sized to that wearer's finger there so it hugs at every body size; Kobina's fits
for everyone (fits.json, none on a finger yet) still go over it. Session local_dab7f635 (adam-gpukernel). Commits:
62bcd08 (the ring) and 91d5ec9 (the hair's warning).

### Where it sits

The ring's frame is found on the finger's first bone now (finger{n}-1; the thumb's finger1-2), not the second:

- **The web.** The finger's skin where it meets its neighbour: hand vertices within ±30 mm along the finger's axis
  whose distances to this finger's axis and to the neighbour's are both 0.4 to 0.6 of the axes' spacing and within 0.1
  of each other. The furthest along the finger over the neighbours (`BESIDE`: the middle finger's index and ring, the
  ring finger's middle and little, one each for the others).
- **The near edge** 3 mm past the web (`RING_EDGE`). At 1 mm the finger's flare into the hand stood the hole 1.3 to
  2 mm off the index finger; at 3 mm 0.3 to 0.5 mm.
- **The middle** from the hand's true cut 2 mm on (`cutMiddle`: 256 rays from the axis to the triangles the plane
  cuts, the box middle of the nearest crossings, three rounds). The vertex middle missed by 7 mm on one body's left
  middle finger (its section took in the neighbours' vertices), which stood a ring 5.6 mm off on that side.
- **Carried** by finger{n}-1: `jewelslide --proof` (4 bodies, 487 poses): the skin under the band moves with that bone
  by 0 mm at p50, p95 and max on every finger; by the street bone it moved 6.1 to 6.3 mm at p50, 9.5 to 10.1 at max.
  Kept at the second bone, a curled finger floated or sank the ring 3 to 8 mm (ringfit).

### Sized to the finger

A ring's hole is the finger's own shape now, not a circle. A circle at the cut's mean let the skin through by 1 to
3.7 mm on the thumb and the index finger (the finger is not round); a circle at its widest stood 0.7 to 2.7 mm off.

- **The hole** (`holeOf`, frame.rs `hole_of`): 12 planes 1 mm apart from the near edge, 32 ways round in each, each way
  the furthest of its 8 rays to the skin and its neighbours' (each way the furthest over ±1 way): single rays between
  ways let the mesh's corners through by 0.2 to 0.9 mm; the sector's furthest by 0.03.
- **Its grow** (`ringGrow`, place.rs `grow`): each of the ring's 32 ways round its own y, the hole's furthest over the
  planes the band covers, less the band's own move, as a grow of the hole (in the ring's made size). The band keeps its
  thickness, width and stone; only its hole changes.
- **Rigid** (`ringRound`, place.rs `ring_round`): following that outline way by way, the band was the low finger's own
  polygon (about eight sides at its base) and read as bent wire in the offline look. The outline is made its convex
  hull, then the hull's smooth form (its mean and its first four turns round the axis), moved out until no way of the
  hull is outside it. Thin bands' middles off the skin over 6 bodies: the outline 0.27 to 0.59 mm (faceted), two turns
  (an oval) 0.64 to 1.40, four 0.39 to 1.12, six 0.35 to 1.06; drawn, four is as round as two.
- **Drawn** by the ring's vertex shader (placed.ts `RING_MAIN`): each vertex moved out from the ring's axis by the grow
  at its angle, between two of the 32 ways. One program for every ring (`jewel-ring-1`), its shadow's depth the same
  patch; 32 numbers a ring, set at its placing. The offline look (look.mjs) grows it the same way.
- **Size** in the window is the band's now (bigger or smaller, the hole still round the finger); a bracelet's is as
  before.

`ringship.mjs` (Node, times nothing; 6 bodies, the shipped placing and grow, the skin cut at 9 planes over the band,
128 rays, the shader's own mixing) at the clip's rest, every finger, slim, court, signet and pave bands:

| | p50 | max |
|---|---|---|
| skin through the band | none | none (0.03 mm clear at the closest) |
| room at the band's middle, thin bands | index, ring, little 0.39 to 0.53 mm; middle 0.75 to 0.79; thumb 1.06 to 1.12 | |
| room at the band's middle, wide bands | 0.50 to 1.61 mm (the thumb's signet) | |
| room anywhere round the band | | 0.8 to 3.7 mm (the thumb most) |

Curled (the grip: 45/30 and 92/55 degrees, the only curl the game has; Clay's clips have no fingers):

- thin bands up to 0.8 mm through at the palm side where the knuckle's skin folds (the thumb 0.85 at 45; p50 over
  the rows 0.36 at 45, 0.34 at 92);
- wide bands reaching toward the middle knuckle on short fingers much more: the little finger's court band 3.3 / 8.5 mm
  at 45 / 92, its signet 5 to 12, the ring finger's signet 9 at 92, the index's signet 9.8 at 92;
- in a fist the palm side stands 6 to 13 mm off, inside the fist.

**Proved** (`ringproof.mjs`, 8 bodies, 5 wearers with moves, turns and sizes): 192 frames (33,792 numbers, the holes
included), 9,400 placings (300,800 numbers) and 9,400 grows (7,200 of them rings, 32 each) of the Rust against the
TypeScript, 0 differ. `jewelslide --proof`: 5,357 placings by a full rig bone, 171,424 numbers, 0 differ.

### Looked at, measured (the main session's queue)

**In the game** (`look/ringlook.mjs`, the queue's job 20261214T094407, :4593, 09:44-09:49Z): the HEAD before this
change and the change itself, each in its own copy of the tree, 3 wearers (a man 1.68 m, two women) with rings on
fingers of both hands (slim, court, ridged, wave, signet, pave, beaded, crown cocktail), at the close and near
levels, the hand flat and in the grip (92/55 degrees), 12 views a ring round the finger (back, palm, both sides, the
tip, the knuckle, the palm-side web, four obliques, the whole hand) and the whole person front and back: 456 shots a
tree. Sheets before above after, one a ring, level and hand.

- **Where**: every ring now sits just past the web on the finger's first bone, on both hands, every finger. Before, it
  sat on the middle of the first bone or past it, 5 to 25 mm further out.
- **Size**: every band hugs its finger round the whole way, the palm side and between the fingers included. Before,
  the bands stood off the fingers by millimetres and, curled, hung off them. No band is through the web or the skin
  beside it with the hand flat, on any finger, at close or near; the near level's coarser fingers are hugged as well.
- **Curled**: the band stays on the folded finger; its palm half goes into the crease where the finger folds onto the
  palm, as a real ring is pressed there. From the palm side, between the curled fingers, a short piece of the band
  shows in that crease (the index's wave band). Wide signets on short fingers go in deepest (ringship: 9 to 12 mm at
  92 degrees); not fixed (see below).
- **The thumb**: from its tip, a gap of about a millimetre on the palm side (ringship: 1.06 to 1.12 mm). It reads as
  a slightly loose ring; left.
- **At near**: the rings read in every close view of the hand and are drawn at the near level. In views of the whole
  person they are a pixel or less, as before.
- **Not the ring's**: Adam's hand in the grip shows thin flaps of skin at the thumb's web and at the fist's creases,
  in both trees. The before tree's people had no hair (its copy lacked the hair's strand pictures, and the hair
  logged "[object Event]"); the hands, which are what was judged, are not affected. That warning now names the
  picture and the event (91d5ec9).

Views blocked by the wearer's own clothes or legs, or with the camera inside a neighbouring finger, were judged from
the other views of the same ring.

**Cost** (`turnab.mjs --part=ring`, the queue's job 20261214T094408, :4592, 09:49-09:52Z, High, the hands' rings drawn
with and without their grow, 24 pairs of 40-frame blocks alternated): 60 people (13 rings shown) GPU -0.07 ms a frame
(on 18.07, off 18.11), main thread 12.00 / 11.89 ms; 19 people (4 rings shown) -0.10 ms (21.71 / 21.74), load 9.4 by
then. No cost seen: the same draws and triangles on and off, the grow is a few instructions a vertex of a ring.

**Open, for Kobina**: a curled finger's ring goes into the palm crease (thin bands up to 0.8 mm, wide signets on short
fingers 9 to 12 mm at the full grip). The ring is rigid on the finger's first bone and the crease's skin follows the
palm as it folds; making the band give with the skin there (its palm side following the skin's own weights) would
close it, at the cost of skinning the ring's vertices.

### TypeScript left in what this touched

- placed.ts: the ring's shader text and its patch at the materials' making (as the drape's), the 32 grows copied into
  the uniform at a placing, `placeOf` choosing the Rust or the TypeScript (`?jewel=ts`). Glue.
- jewelWasm.ts: the hole's 384 numbers and the piece's hole width written to the Rust's memory, the 16 + 32 numbers
  read back. The hand-over.
- jewel.ts: the TypeScript frame, hole and grow are the `?jewel=ts` A/B and the offline tools' (look.mjs, jewelslide);
  the game runs the Rust.
- look.mjs `grown`: the shader's move on the CPU for the offline pictures (a tool, not the game).
- JewelleryPanel.tsx: the Size hint's words.
- hair/runtime.ts: the strand pictures' load failure named in the warning; the browser's loader, glue.

### Handover: session adam-gpukernel's work (14 Dec 2026, Kobina hands the work to another account)

Session local_dab7f635 (queue name adam-gpukernel), started by the Adam performance session. Its sections in this
file: the WebGPU kernel (plan item 5), the correctives made when first read, jewellery and hair (Kobina's items 5 and
6), and the ring above.

**Committed** (on main, nothing pushed):
- cfe170b, 844d964: the WebGPU kernel's bench and its worklog. Not landed (the decision is in its section).
- 7272933, 2484f2f, 012cfaf: the correctives made at the first corrected pose (`?lazykeys=0|1`, on), the proof, the
  queue's numbers (the speed table's rows on it: 78c503e, c515d9b, 709cf4e).
- 85a725b, e57e56b, 231ed7c: jewellery worn, fitted and draped; hair kept out of the clothes and the body.
- 62bcd08, 91d5ec9, 752ec07: the ring at the base of the finger; the hair's failed picture named in its warning; the
  worklog.
- This handover.

**Uncommitted:** nothing of this session's. The working tree's placed.ts has another session's PictureLoader lines
(3 in, 1 out), left as they are. The tools that are not in git live in this session's scratch folder
(`/private/tmp/claude-501/s/623739398480/scratchpad/jw/`, gone at a reboot): `ringproof.mjs` (the ring's TypeScript
against the Rust, bit for bit), `ringship.mjs` (the skin through the band and the gap round it, flat and curled),
`look/ringlook.mjs` (the in-game ring look, 456 shots a tree), `turnab.mjs` (the GPU A/B, `--part=ring`),
`chainproof.mjs`, `drapecheck.mjs`, `chaintime.mjs`, and `mycommit.sh` (adamcommit.sh that refuses only type errors HEAD
does not have). Bring ringship and ringlook into `tools/human/wardrobe/jewellery/` before taking up open item 1. In
git: jewelslide.mjs, look.mjs, gpukernel.mjs, jobprof.mjs, lazykeysproof.mjs.

**Open**, most visible first:
1. **A ring in a closed fist sinks into the palm crease**: thin bands up to 0.8 mm, wide signets on short fingers 9 to
   12 mm at the full grip (ringship curled, the middle of the gap 0.36 mm at 45 degrees and 0.34 at 92). The ring is
   rigid on the finger's first bone and the crease's skin follows the palm. The fix proposed, waiting for Kobina's
   word: the band's palm side skinned with the skin's own weights there, so it gives with the fold. Not built, not
   priced.
2. **Person 22's twists go flat from near to middle** (L2 to L3; switchlook3, in the switch section above). The middle
   level draws no hair cards (`HAIR_AT.middle`: the scalp's paint, the twists' footprint with skin between them and no
   height), so twists, braids and long hair read flat or bald there (woman 88's braids too, in the items 5 and 6
   look). It needs a middle-level hair form with height; not designed or priced, and it is the hair owner's to decide
   with Kobina.
3. **Hair through the clothes at near**: patches left at 12 mm, low on long hair (woman 23's braids). The suspect, not
   checked: the gravity swing moving the cards' ends after the fit (no page switch for it yet). The near level's
   coarse cards (his LOD 3) show shards, spikes and a flecked scalp with or without clothes. Item 6 is reduced at
   near, not fixed.
4. The thumb's ring is about 1 mm loose on the palm side.
5. Adam's grip pose shows skin flaps at the thumb's web and the fist's creases (in the before tree too, not the
   ring's): for whoever owns the poses.
6. A chain's rest takes about 145 ms in the worker, past the 50 ms a job may take (as before this work). Fewer drops
   (the slides coarse to fine, fewer halvings), or a person's rest kept across levels.
7. The chain's gizmo in the fitting window stands at the chain's own origin: at a large size that is up at the chin,
   off the links.
8. TypeScript listed for a port: a crowd-wide Rust hair update (the turn and gravity springs in one call), with
   figure.ts `neckYaw` moved into the Rust pose finish.
9. The WebGPU kernel: nothing left to land. The lazy correctives took the job's cost away without the GPU. Its bench
   stays (apps/sandbox/gpu-kernel.html; accra-human's `gpukernel` feature, off in the shipped module), worth running
   again only on a discrete GPU with compute to spare. Not measured: the lazy correctives on other hardware, and a
   crowd while it is being made.

**Next, in order:** Kobina's word on item 1, then built and checked with ringship (curled) and ringlook (close, the hand
curled, the palm side and between the fingers); item 3's swing checked with a switch; item 6; item 8's port. Item 2 goes
to the hair's owner. Measuring, as it was: one job at a time through the main session's queue, no timing from a side
session, no pictures in git, each session committing only its own lines.

## No one walks through anyone in the street playground (Kobina, 14 Dec 2026)

Kobina, through the main session: "also people walk through other people". On the street playground
(`apps/sandbox/street-life.ts`), two bodies must never be inside each other. A walker with no free way slows its clip,
stops and idles if it must, goes round standers and pairs, and gives way by a fixed rule so that two never wait on each
other for ever. No zig-zag: the 8 Dec lessons kept. Done by the SIMD side session (started by local_b5c14091).
Commit fcdecd6.

### How a walker picks its way (apps/sandbox/crowdWalk.ts, wasm/accra-crowd/src/walk.rs)

Each walker keeps its circle round the playground (its radius, its angle, its direction), and an offset across it
between 1.5 m and 2.5 m from the middle. Every frame, for each walker:

1. **Who is near.** Everyone within 4 m ahead and 0.6 m behind (4 m behind when it is standing or giving way), as
   distance along its circle and across it, with their rates.
2. **The ways.** 17 ways forward (straight on, then 8, 16, 25, 35, 47, 60, 75 and 90 degrees to each side) and 4
   backward (120 and 150 degrees each side). The backward ways are used only to give way. For each way it works out
   the free length: how far it can go that way before touching someone (0.6 m between middles, so two bodies of 0.3 m),
   at most 4 m, and never off its band.
3. **The cost of each way** (Moussaïd, Helbing and Theraulaz 2011): how far the way leaves it from where it is going
   (back to its line in 4 m), plus a cost for passing anyone closer than Clear (0.85 m, the panel's), plus a small
   cost for the left side (it keeps right), plus a cost for turning from the way it took last frame. It takes the
   cheapest way. The free way is to touching and Clear is only a cost: a free way measured to Clear stopped walkers
   just outside it, and one that shrank as they came closer let them creep into a pair's gap.
4. **Its pace.** The free length over 0.8 s of walking, at most its full pace and never under 0.45 of it while it walks,
   changed by at most 2 a second down and 1 up. Its clip is slowed by the same amount, so the feet stay planted.
5. **Stop and go.** When the way allows under a quarter of its pace and it is already at its slowest, or under 0.15 m
   is free, it stops and plays an idle. It walks on once the way has allowed 0.6 of its pace for 0.4 s.
6. **Giving way.** After a second stood, it gives way if what blocks it is a stander, a held walker or a walker made
   before it, or anyone at all after 3 s, and there is at least 0.3 m of room. It steps to the side with more room, and
   takes the way on that side with the most free length (backward if that is all there is) for up to 2 s, or until
   1.5 m ahead is clear. If that side shuts, it stands again; it never swaps sides.
7. **The hard rule.** A move is tried whole, then half forward, then only sideways, then only forward, then not at all.
   No walker is ever left closer than 0.6 m to anyone, nor closer than it was before the move.
8. **Turning.** Its heading follows the way at 6 a second, and at most 4 radians a second (3.8° a frame at 60 fps).
   A walker made where someone already is moves round its circle until it has 1.5 m of room, or else to the spot with
   the most room.

The page's side (`crowdStep` in street-life.ts) works out each walker's pace from its clip (stride over length, at the
body's height), passes the kernel one row a person (a walker's travel this frame, or a stander's or pair's position),
makes one call a frame, and reads positions, headings, paces and idle/go switches back through a view on the wasm
memory. `?walk=rust` (the default), `?walk=ts` (the TypeScript twin) or `?walk=old` (the old `walk()`, kept for the
A/B). `window.__walkMs` holds the walking's main-thread ms for each of the last 240 frames.

### Before and after (tools/human/walk_sim.mjs)

Offline, 600 s at 60 fps, the crowd that `?people=N` makes (a third standing in pairs), seeds 7 and 11. A pair-frame
counts one pair in one frame.

| People | Pair-frames under 0.6 m, before | After | Closest before | After |
|---|---|---|---|---|
| 19 | 2,916 / 3,273 | 0 / 0 | 13 mm / 20 mm | 600 mm |
| 40 | 26,354 / 32,403 | 0 / 0 | 3.3 mm / 1.9 mm | 600 mm |
| 60 | 83,456 / 122,299 | 0 / 0 | 0.6 mm / 0.07 mm | 600 mm |

After, by Rust (the same numbers as the TypeScript's), seeds 7 / 11:

| People | Walkers | Stops a minute | Mean stood (s of 600) | Most stood | Longest at once | Pace of its clip's |
|---|---|---|---|---|---|---|
| 19 | 13 | 0.05 / 0.07 | 0.3 / 0.7 | 2.6 / 4.9 | 1.1 / 1.0 | 0.999 / 0.998 |
| 40 | 28 | 0.14 / 0.47 | 1.2 / 4.8 | 7.0 / 25.8 | 1.6 / 3.9 | 0.996 / 0.985 |
| 60 | 48 | 0.42 / 0.58 | 4.0 / 6.7 | 26.8 / 48.1 | 2.8 / 12.6 | 0.988 / 0.98 |

- No turn over 3.8° a frame in any run.
- Jittered frame times (1/120 to 1/30 s, about 750 s each): also 0 under 0.6 m. Stops 0.03 to 0.54 a minute, longest
  at once 4.8 s, pace 0.98 to 1.0, worst turn 7.6° (on a 1/30 s frame).
- The walker stood longest at 60 people (seed 11) stood 48 s of the 600 in all, the longest at once 12.6 s.

**TypeScript against Rust, bit for bit** (`walk_sim.mjs --prove 600`): 0 differ out of 102,530,848 numbers. That is
every walker's 8 outputs, every frame of 600 s, at 19, 40 and 60 people, seeds 7 and 11, at 60 fps and at jittered frame
times. A run with one walker's travel a billionth off differs in 3,299 numbers from frame 101, so the proof does see a
difference.

### Not yet measured (queued, not run by this session)

- The look check, queue job `20261214T142311-adam-simd-walklook` (`tools/human/walk_look.mjs --look`):
  - pages `?walk=old` at 40 people, then `?walk=rust` at 40 and at 60, each for 70 s, with two walkers held as lone
    standers;
  - pair-frames under 0.6 m counted from where the page puts everyone;
  - strips of two meeting head on, an overtake, a walker passing a lone stander and one passing a pair (and, on
    `old`, two passing through each other), five shots 0.35 s apart from beside and one from above.
- The main-thread timing, queue job `20261214T142322-adam-simd-walktime` (`walk_look.mjs --time`, then
  `walk_sim.mjs --bench 7`):
  - 60 people, uncapped, `old`, `rust` and `ts` pages in the order old, rust, ts, ts, rust, old;
  - the walking's ms a frame, the people's update ms and the frame;
  - the step alone in Node, TypeScript against Rust.

```
Perf: the street playground's walking (CrowdWalk)
Scales with: walkers x people in the playground (each walker reads every row, an atan2 each), capped by the
  playground's 120 walkers and 512 slots; not in the game, which has its own crowd (wasm/accra-sim)
Frame, before -> after: not measured yet (queued: 20261214T142322-adam-simd-walktime)
Main thread: one wasm call a frame; ms not measured yet   Worker: none   Download: accra-crowd's wasm 31 -> 49 KB
Per preset: the same on every preset (it decides where people walk, not how they look)
Bench flight: not run (the playground is not in the game's frame)
Not measured: the main thread's ms on and off and the look in the page (both queued); other machines
```

### The game's walkers (wasm/accra-sim): yes, they can pass through each other

Report only, nothing changed. The game's people are kept apart by a soft push, not a hard rule:

- `crowd.rs`: each walker looks 2.4 m ahead and steps aside by up to 0.75 m from anyone in its way (`AHEAD`, `ROOM`,
  `MOST`, 36-38). Two closer than 0.6 m are eased apart by half the overlap a step (`SPACE`, 171-175). That push is
  then held to the sidewalk's width across the road and cut to 30% along it (327), and eased at 1.2 m/s (337).
- `ped.rs` `step_peds` (2211): a walker's place along its path moves on at its pace whoever is ahead (2355-2357), and
  the same on a crossing (2752-2753). No walker slows, stops or gives way for another walker. Spawns are not tested
  against anyone (1280-1300).
- The last count (citylife-session.md 1195, Makola, 25 Oct, crowdcheck: under 0.45 m, 600 people, 300 s): 757 samples
  inside each other, down from 7,462. It was not counted again after the street-manners work.
- docs/worklog/physics-engine-session.md 470: "two kinematic walkers pass through each other: keeping people apart is
  the host's steering".

Bringing CrowdWalk's way-picking and hard rule there is its own task (a grid for neighbours, the sidewalk's band, the
crossings). Kobina decides whether to do it.

### The crash in the page, and its fix (5b0dcbb)

The rig-pool session's ladderab job (a snapshot with the working copy's src and apps) crashed twice: "memory access out
of bounds" in CrowdWalk's `step`, then in its `add`, and street_bench waited 900 s for 60 people with 2 made. The cause
was not the walking: two callers started accra-crowd's glue together, the walkers (crowdWalk.ts, at the page's start)
and the far crowd (farBatch.ts's `loadCrowd`, which the working copy's spawn.ts calls while the kit is made).
wasm-bindgen's init returns early only once one has finished, so the two made two instances. When the second finished
after the walkers' CrowdWalk was made in the first, the glue went on with the second, and the CrowdWalk's pointer meant
nothing there. At HEAD alone nothing else started accra-crowd, so HEAD's playground did not race.

- `tools/build-wasm.mjs` `initOnce`: each wasm-bindgen glue's init is made once a page (a second call while the first is
  in flight waits for it), for every crate it builds from now on. src/wasm/crowd's glue patched by the same code; its
  module is unchanged.
- `tools/human/crowd_init_race.mjs` (Node, nothing timed): three orders of the two inits. The old glue made two
  instances in all three and trapped in the first with the page's error; the patched glue made one instance and stepped
  40 walkers 600 frames in all three. `walk_sim --prove` still 0 differ.
- In the browser: queue job `20261214T151204-adam-simd-walksmoke` (`walk_look.mjs --smoke`, c304049): 20, 40 and 60
  people at street_bench's three cameras, on a snapshot like the one that crashed (twice round) and on HEAD alone. Each
  page's errors must be 0 and accra-crowd's module fetched once. Not run yet.

### TypeScript left in what this touched

- crowdWalk.ts `CrowdWalkTs`: the twin of the Rust for `?walk=ts` and for the bit-for-bit proof. The page runs the Rust.
- crowdWalk.ts `CrowdWalkWasm`, `makeWalkKernel`: the hand-over (views over the wasm memory, made again when it grows).
- street-life.ts `crowdStep`: filling the rows from the people and putting the results on them (three.js objects, the
  rigs' `play` and `setSpeed`, the clips' data). Glue that wasm cannot do.
- street-life.ts `walk()`: the old walking, kept only for `?walk=old`.
- tools/human/walk_sim.mjs, walk_look.mjs: offline tools, not the game.

### Handover (14 Dec 2026, about 15:30 UTC; Kobina is handing the work to another account)

Done and committed by this session, never pushed: plan item 4's SIMD (28ef742 … 5d697d8, its own section above), then
CrowdWalk (fcdecd6), its worklog (3fbac19), the crash fix (5b0dcbb), the smoke mode (c304049), the crash's worklog
(0d948eb) and d30f758 (another session's lines that 0d948eb took, put back out of HEAD; they are uncommitted in the
working copy, as before).

**Where things stand**

- **CrowdWalk** is the playground's default (`?walk=rust`). It is proved offline (0 pairs under 0.6 m at 19, 40 and
  60 people; TypeScript and Rust identical bit for bit). It has not been looked at in the page and its main-thread cost
  has not been measured.
- **The crash fix (5b0dcbb)** is proved in Node only (`tools/human/crowd_init_race.mjs`: old glue two instances and the
  trap, patched glue one instance and no trap). It is **not yet proved in a browser**.
- **Other crates' glue.** `initOnce` is in `tools/build-wasm.mjs`, so each crate's glue gets it only when that crate is
  next built. Until then any wasm-bindgen module that two callers start on one page can make two instances and trap the
  same way. Only `src/wasm/crowd` is patched now. Rebuilding a crate, or running `initOnce` on its glue (the code is in
  the tool), fixes it; check each glue for `__wbg_init_once`.
- **SIMD and the quantised upload.** Nothing unfinished. The SIMD is landed and measured. The quantised upload was
  measured and not landed (four forms within 0.1 ms; int16/int8 saved about 0.08 ms a frame and cost 0.318 ms a pose to
  quantise). Open, not mine: `src/human/spawn.ts` could take `HUMAN_WASM_URL` from `simdPick.ts`, so a browser without
  wasm SIMD compiles one module, not two.

**The three held jobs** (in the main session's queue, `measure/held/`; all mine, none run):

- `20261214T151204-adam-simd-walksmoke`: the browser proof of 5b0dcbb, `walk_look.mjs --smoke` at c304049, 20, 40
  and 60 people at street_bench's three cameras, on a working-copy snapshot (where it crashed) twice round and on HEAD
  once. Each page's errors must be 0 and `accra_crowd_bg.wasm` fetched once.
- `20261214T142311-adam-simd-walklook`: the look check at c304049, `?walk=old` at 40 and `?walk=rust` at 40 and 60 for
  70 s: overlaps counted in the page, and strips of head-on meetings, overtakes, and walkers passing a stander and a pair.
  Shots go to the scratch folder `walk/look1`, never git.
- `20261214T142322-adam-simd-walktime`: the walking's main-thread ms a frame at 60 people, old against Rust against
  TypeScript, uncapped, and `walk_sim.mjs --bench 7`.

They load the playground from a tree that may have moved on. Check that their commit (c304049) is still what you want
before putting them back.

**Next steps, in order**

1. Run walksmoke. If any page has an error, or fetched the module twice, the fix is not complete. Look first at what
   else starts `accra_crowd.js` on the page.
2. Run walklook. Look at every shot at full size by the look-check skill: people inside each other, sliding feet when
   the clip is slowed, idles that pop, walkers wedged beside the pairs. Then list what is wrong. Only then call it done,
   and send Kobina the strips.
3. Run walktime and write the perf-gate report in the CrowdWalk section above (its Perf block says "not measured yet").
4. Rebuild, or run `initOnce` on, every other crate's glue that more than one caller starts on one page.
5. Kobina's call, not started: whether the game's walkers (`wasm/accra-sim`) get CrowdWalk's hard rule. Today they can
   pass through each other (see "The game's walkers" above).

## The ladder's L0 changing hands under a still camera, item 1's distances, and the pick in Rust (14 Dec 2026)

Kobina: "one character keeps going from LOD 0 to LOD 1 even they're standing still and the camera hasn't moved.
causing a constant toggle between live cloth and normal map wrinkle (and the legs tear through her dress when live
cloth is off)". The dress tearing at L1 is the clothes' fault and went to the open-items session; not touched here.
Item 1 (the switch distances), handed to the coordinator by Kobina ("make the best decision and fix the distance"):
Ultra's lines x1.5 (`Quality.humanLineScale`, new), High's caps 1/8/20/160/1300 (from 1/6/16), Medium and Low as
they were.

### The cause, from recordings replayed in Node

The queue's job 20261214T133643 (`ladderrec.mjs`, scratch): the playground on High, the camera held still, 60 s a
scene, every pick's inputs (camera, each person's place, stature, in view, by its shadow, level) and outputs recorded:
the playground's own camera with 20, 40 and 60 people (def20/40/60), and a camera 4.5 m from a standing woman with 40
people walking round (her40). `ladderplay.mjs` replays them. The places, views and shadows do not depend on the levels,
so any pick can be run on them; the page's own pick, replayed, gives the page's levels exactly (def20: 0 differ from
2 s on; def40: 4 of 82,880, the start's state). (The job's snapshot took the working tree, so the page itself ran an
early form of the new rule; the replay runs HEAD's pick on the same inputs.)

HEAD's pick on her40: 66.6 changes into or out of L0 a minute (54.5 of them on people in sight), and she lost hers 5
times in the minute. High has one L0 seat, and the pick gave it, the frame it happened, to whoever was 1.12 times
taller on the screen (KEEP); the holder dropped at once. The first: at 0.46 s, to a walker at 1014 px against her
903. Every L0 holder that lost its seat while its own height still asked for L0 lost it to the cap (her40 21 a minute,
def60 27); none left by its height falling under the line, and she was in view, and not by her shadow alone, every
frame (902.6 px throughout). The lines' room (UP 1.12, DOWN 0.9, 0.4 s hold) is not involved and is unchanged.

### The rule (ladder.ts CAP, the same in accra-ladder)

- A person holding the level its own height asks for keeps it against the caps. One asking for that same level takes
  it only after being twice as tall on the screen for 4 s on end (`CAP.keep` 2, `CAP.takeS` 4).
- One asking for a finer level, kept from it by that level's holders, takes a seat a level down at once if it is twice
  as tall as the least holder there (`CAP.below` 2): no one tall sits two levels under its height for a holder's sake.
- A seat whose holder has left the view, or whose height no longer asks for it, is taken at once, as before.
- `CAP.takeS` 0 is HEAD's pick exactly (the proof runs it). Street-life's `?captake=`, `?capkeep=`, `?capbelow=`.

Why 4 s and not the 1.5 to 2 s first asked for: the walkers crossing between the camera and her were twice her height
for up to 3.67 s (16 crossings in the minute, 10 longer than 2 s, 3 longer than 3 s). At 1.5 or 2 s she lost L0 two to
six times a minute at every ratio tried (1.25 to 3); at 2x she kept it from 3.5 s on.

Why the bound (`CAP.below`): with every level held the same way (keep and take only), people over 800 px on the
screen sat two or more levels under their height's level 51 to 120 s a minute (summed over people; HEAD 0 to 1.3),
and an ousted L0 holder dropped to L3. Taking a seat a level down by height alone (1.12) brought that back to HEAD's
but left still people one level under theirs swapping again (two far standers in her40 11 and 24 times a minute);
twice as tall at once is between the two.

Replayed on the recorded crowds, a minute each, HEAD's pick on High's old caps 1/6/16 against the new pick on the new
caps 1/8/20:

| scene | L0 changes a min | of them in sight | her | any level a min | standers' changes, summed | over 800 px, 2+ levels under (s a min) |
|---|---|---|---|---|---|---|
| def20 | 44.6 -> 18.2 | 36.5 -> 12.2 | | 121.6 -> 93.2 | 28 -> 24 | 0.0 -> 0.0 |
| def40 | 48.4 -> 18.1 | 41.3 -> 11.1 | | 414.1 -> 212.6 | 59 -> 12 | 0.4 -> 2.0 |
| def60 | 74.5 -> 29.0 | 64.1 -> 17.6 | | 644.3 -> 328.9 | 124 -> 5 | 1.3 -> 7.1 |
| her40 | 66.6 -> 0.0 | 54.5 -> 0.0 | 5 -> 0 | 441.2 -> 221.1 | 29 -> 4 | 0.0 -> 3.2 |

The L0 changes left at the playground's own camera are walkers: into L0 as a seat frees, out of it as they walk out
of the view (def20 after, a minute: 9.1 in (8.1 walkers, 1 a stander), 6.1 out by walking out of the view, 3 by the
cap to someone over twice as tall for 4 s).

Still people under a still camera still change where a walker twice their height wants a finer level and their seat
is the least one there (def20's two far standers at 318 and 322 px, L1 to L2 and back, 9 times a minute each; HEAD's
pick on the same caps 13 and 11). People over 800 px two levels under their height's level: 2 to 7 s a minute in 40
and 60 people (HEAD 0.5), the price of the holders' seats; `?capbelow=1.12` takes it back to HEAD's.

### The pick in Rust (wasm/accra-ladder)

A crate of its own (accra-crowd's glue keeps one instance per module, and farBatch.ts instantiates accra-crowd), 34 KB,
built by `tools/build-wasm.mjs` (`ladder`). One call a frame: the page writes 7 numbers a person into its memory
(place, stature, level, flags), `pick` sorts and seats them, writes each one's height on the screen back and lists the
changes (person, level and lower part), which the page hands to each Human in the pick's order. The people's state
(since, press, seat) lives in Rust; the views over its memory are made once and again only when it grows; nothing is
allocated in `pick`. `?ladder=ts` runs the TypeScript (the A/B).

Proof (`ladderplay.mjs proof`, Node, times nothing): the TypeScript and the Rust, each on its own levels, every frame
of the four recordings (CAP as set, CAP 1.25/1.5 s/1.12, CAP off) and 24 seeded random crowds (17 to 178 people, lines
x1 and x1.5, shadows ranked last or not, levels set from outside now and then, CAP on and off): every level, lower part,
height on the screen (the same bits: the TypeScript's `Math.hypot` became `Math.sqrt` of the sum, which the Rust
matches), change, count, and the state at the end, the same. A 2% wrong `keep` or `below` fed to the Rust alone is
caught.

### Measured

**Old against new, from 20 m** (the queue's job 20261214T141520, street_bench, 60 people, one snapshot, pages A B C D
D C B A, 5 rounds of 240 frames a page; old = `?captake=0&ladder=ts`, High's caps 1/6/16, lines x1; the walkers
stepped by CrowdWalk, fcdecd6's default), ms, both pages averaged:

| Variant | p50 / p99 / worst | Main thread | Level changes a minute | Below their height's level |
|---|---|---|---|---|
| High old | 7.72 / 10.82 / 43.0 | 7.33 | 77.9 | 0 |
| High new | 7.81 / 11.18 / 30.8 | 7.42 | 62.0 | 0 |
| Ultra old | 7.50 / 10.20 / 46.0 | 7.19 | 60.8 | 0 |
| Ultra new | 10.09 / 15.64 / 48.5 | 9.40 | 89.1 | 12.5 |

The twin pages drifted 0.36 / 0.57 ms on High, 0.14 / 0.30 on Ultra. No one went into or out of L0 from 20 m. High's
new side is a tie (+0.09 ms p50, inside the drift) with a fifth fewer level changes: the caps do not bind at 20 m.
Ultra's lines x1.5 cost +2.6 ms p50 and +5.4 p99 here (laddercaps3's estimate was +3.3), inside Ultra's 14 / 16.7, and
12.5 people now sit below their height's level: the longer lines meet the same caps. The edge and 45 m parts died in
CrowdWalk ("memory access out of bounds" in add/step, not this work), so they are run again with `&walk=old` on every
page (20261214T150542; the 20 m numbers above walked by CrowdWalk, the edge's and 45 m's by the walk before it, the same
on both sides of each pair).

**Not measured yet** (work paused by Kobina, 14 Dec 2026 15:1x): the edge and 45 m old against new, and the look.
Their jobs are written and held in the queue's `held/` (see the handover below). The one edge page that ran before the
crash, old High only: p50 12.31, p99 34.6, worst 104.4 ms, 41 on screen, 12.5 below their height's level, 414 level
changes a minute, 55.7 into or out of L0 a minute. No new side to set against it.

**µs a pick** (the queue's job 20261214T135314, `ladderplay.mjs bench`, Node, 14:22Z at load 4.3, the committed rule):
the TypeScript and accra-ladder each replaying a recording on its own levels, the glue's packing and the setLevel
calls included, 10 blocks each in alternation after one to warm, median (p99): 20 people 1.47 (3.2) against 0.58
(2.6), 40 people 3.25 (4.1) against 1.19 (1.8), 60 people 5.09 (6.4) against 1.75 (2.5). The Rust is 2.5 to 2.9 times
as fast, every block (TypeScript 1.3 to 2.3, 3.2 to 3.3, 4.9 to 5.2; Rust 0.5 to 1.0, 1.1 to 1.2, 1.7 to 1.8): 3.3 µs
a frame saved at 60 people. The TypeScript stays behind `?ladder=ts` only.

### TypeScript left in what this touched

- ladder.ts `pickTs`: the `?ladder=ts` A/B and the proof's twin; the game runs accra-ladder. `pickRs`: writing the
  people's numbers into the Rust's memory and the changes back into each Human (`setLevel`, three.js objects). Glue.
- ladder.ts `Ladder.pick`: the camera's tangent and the dispatch. Glue.
- street-life.ts: the query switches and `linesOf` (the preset's `humanLineScale` into `LINES.scale`). Glue.

### Handover (14 Dec 2026, work paused by Kobina for another account)

**Committed** (main, never pushed): the rule, accra-ladder and item 1's distances in 26c8ef2 (`src/human/ladder.ts`
CAP and `pickRs`, `wasm/accra-ladder`, `src/wasm/ladder/*`, the `ladder` entry in `tools/build-wasm.mjs`, the
`?captake/?capkeep/?capbelow/?ladder=ts` switches and `linesOf` in `apps/sandbox/street-life.ts`,
`Quality.humanLineScale` and High's caps 1/8/20/160/1300 in `src/core/quality.ts`, `tools/human/street_bench.mjs`'s
level changes a minute); the level switches and their pricing before it (5406700, bea96f8, and the worklog's
008ad52, 70ee631, c0a3543, 22b12fb); this section. **Uncommitted of mine in the repo: nothing.** The other
sessions' uncommitted lines in street-life.ts, quality.ts, build-wasm.mjs and this worklog are theirs and were left as
they were.

**Scratch** (`/private/tmp/claude-501/s/705226106435/scratchpad/rig/ladder/`, copied for safety to the shared notes
folder,
`~/Library/Application Support/Claude/side-session-notes/local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8/adam-rig-pool-ladder/`):
`ladderrec.mjs` (records a page's picks: copied into a snapshot's `tools/human/` by the jobs), `ladderplay.mjs` (check,
trace, sweep, standers, bench, proof; it imports `ladder.head.ts`, HEAD's ladder.ts before 26c8ef2, from its own
folder), `runs.mjs` (walkers' runs over k times her height), `rec1/` (def20, def40, def60, her40: the recordings
every number above was replayed from).

**Held in the queue** (`/private/tmp/claude-501/s/377065659050/scratchpad/measure/held/`), both with `&walk=old` on
every page (fcdecd6's CrowdWalk crashed the first run with "memory access out of bounds" in add/step; the old walk is
the same on both sides of each pair):

- `20261214T150542-adam-rig-pool-ladderab2.sh` (port 4432): the edge and 45 m, old High (`captake=0&ladder=ts`, caps
  1/6/16, lines x1) against new High, old Ultra (lines x1) against new Ultra (x1.5), 60 people, A B C D D C B A, 5
  rounds of 240 frames. Its snapshot will also hold e3bae33 (the skirts held off the legs, on by default) on both
  sides, so its frames are not to be set against the 20 m run's.
- `20261214T150543-adam-rig-pool-ladderlook2.sh` (port 4433): her40, her40b, her40u, def40 recorded 60 s each into
  `rec2/`, then shots (5 a scene) of old and new at the playground's camera, 20 m and 45 m into `look2/`. It reads
  `ladderrec.mjs` from the scratch folder above (or the copy in the notes folder).

**What they must show, and what follows from each:**

1. **High at the edge, p99 against laddercaps4's 54.1 ms** (old pick, caps 1/8/20) and the old side's 34.6 (old pick,
   1/6/16). If the new rule on 1/8/20 does not bring the edge's p99 back near the old side's, say so plainly with the
   numbers: Kobina is to be told. The choices then are High's caps back to 1/6/16 with the new rule (the toggle fix
   does not need 1/8/20), or a middle step such as 1/8/16, each A/B'd the same way.
2. **Ultra at 45 m and the edge**: x1.5 cost +2.6 ms p50 and +5.4 ms p99 at 20 m, p99 15.64 against the 16.7 gate,
   with 12.5 people below their height's level. If the edge or 45 m puts Ultra's p99 over 16.7, or the people below
   their level climb, A/B x1.25 against x1.5 (`?linescale=1.25`, the same three cameras), then set
   `humanLineScale.ultra` and write its measured cost into the field's comment (it still quotes laddercaps3's +3.3 ms
   estimate).
3. **The look job's recordings**: her level changes in her40, her40b and her40u must be 0 (the task's own test). Then
   L0/L1 changes a minute, before (HEAD's pick replayed: `node ladderplay.mjs trace rec2 her40 ...`) and after (the
   page), for the report.
4. **The look check** of `look2/`, by the look-check skill: every shot at full size, old against new at the new
   distances, every defect written down. No picture goes into git.

**Next steps, in order:** release the two held jobs (the coordinator's queue runs them; never take the browser lock or
time anything outside it); fill the edge, 45 m and look results into this section; decide High's caps and Ultra's
lines from them, telling Kobina any regression with the numbers; commit only your own hunks with a type-checked staged
tree, and never push.

**Open, not mine to fix here:** the dress tearing at L1 (the open-items session; e3bae33 holds skirts off the legs);
`src/rail/flagmen.ts` (untracked, another session's) makes its own Ladder and should set `LINES.scale` from
`humanLineScale` as street-life's `linesOf` does, or Ultra's flagmen keep x1 lines; the trade-offs above (tall people
two levels under 2 to 7 s a minute against HEAD's 0.5, def20's far standers at L1 still changing 9 times a minute;
`?capbelow=1.12` is the alternative).

## Skirts and dresses held off the legs at L0 and L1 (Kobina, 14 Dec 2026)

Kobina: "for LOD1 people there're seems o be a tear through their garments for some garments", and of a woman whose
level flips between L0 and L1: "the legs tear through her dress when live cloth is off". At L1 (and at L0 with live
cloth off) the clothes are skinned on the CPU in the clothes worker (`Fitter.pose`, `WardrobeGarment::pose`, skin 2:
the correctives on). The flipping is the ladder's (the rig-pool session has it); the tears are the skinned hang's.

### Which garments, which clips (Node, untimed)

`scratchpad/tear/crowd.mjs`: each person fitted by the worker's own `Fitter` and wasm at a level, posed by
`Fitter.pose` through the street's clips at 8 frames each, each visible body vertex cast inward along its normal against
the garments: a garment triangle facing the same way met within 30 mm means the skin stands outside the cloth there.
Every dress and skirt (49 hang garments, adult and teen) on a thin, an average and a heavy body, 147 people:

- **88 of 147 people** had skin through the cloth by more than 5 mm in some frame (the clips' worst frames summed:
  5261 points). Walks only, never standing: walk, walkF, walkBrisk, walkHurry, walkStroll, walkFQuick, walkPhone;
  walkOld much less; idle, idleShift, talk and the rest pose clean but for two garments.
- The shins far more than the thighs, and the back of the calf in a stride: up to 172 points of the right shin 30 mm out
  (the cast's reach) on Kobina's green maxi woman.
- Worst: the maxi dresses and skirts, the maxi-slit skirt, the bodycon skirts, the full-length bodycon dress.

### Why

1. **The hang's own correctives are junk** (ADR-0030, from the pack, `set_own_correctives`). For "knee L 90" the maxi
   dress's hem vertex 3295 moves 510 mm while its neighbour 59 mm away moves 108 mm: the steepest edge's two moves
   differed by 17 times its length. In a stride the hem's triangles were stretched from 59 mm to half a metre and lay
   across the calf, every corner outside it, so the calf showed through the middle. They come from the import's per-key
   fits (pipeline.ts ownCorrectives) despite its smoothing.
2. **Below the hip line the hang is weighted only to the root and the thighs** (hang.rs), nothing below the knee. Without
   the correctives (skin 1) it is worse: the calf swings back through cloth that follows the thigh.
3. **8b's clearance does not reach L1**: it is for the near, middle and far levels only (fit_under, level 2 and up).
   That answers the question whether it applied; the clearance is against the garment under, not the legs, and would
   not have helped here.

### What changed (Rust, `wasm/accra-human/src/wardrobe/skin/hold.rs`, committed e3bae33)

For a hang (a garment with `hang_share`) at the editor and close levels only, on behind one switch:

1. **The own correctives strain-limited, once, as a garment level is made ready** (`hold::limit` in
   `set_own_correctives`): no edge's two moves may differ by more than half the edge's length. A worklist of vertices;
   an edge over it has its two ends met halfway (the shape's sum kept), at most 400 visits a vertex. A shape within the
   limit is left bit for bit. The maxi dress: 33 of 34 limited, the steepest edge 17 -> 0.50 of its length.
2. **The hold, built at the repose** (`hold::build`): each hang vertex below the hip line takes the closest point of the
   skin of each leg (thigh and shin of a side) within 25 cm, in the fitted rest, kept as a body triangle and its
   barycentrics, with the vertex's rest distance off it (2 mm at most) as the gap to keep.
3. **Applied after each skinned pose** (`hold::apply`, skin 0, 1 and the editor's 4): against the body as posed
   (`Human::posed_body`, the same pose's), a vertex nearer the skin than its gap and within 20 cm of the point sideways
   is pushed out along the face's normal. Not where both legs push it opposite ways (between the knees), nor where the
   push would be deeper than 12 cm (past the leg, not into it). The push is spread over three rings of the cloth round
   it at 0.6 a ring, so a hem pushed off a calf takes its neighbours along and turns no triangle over. Scratch kept on
   the garment: no allocation a pose.
4. **The switch**: `wardrobe_set_leg_hold` (wasm, off by default so the Node tools are as they were), set by the clothes
   worker at 'load' from `legHold` (spawn.ts `LEG_HOLD`, on), the street playground's `?leghold=0` for the A/B.
   `wardrobe_set_leg_hold_shape(reach, side, gap)` for trials.

The remeshed street levels (near, middle, far) are untouched: the limit and the hold run below level 2 only.

### Before and after (Node, untimed, L1 skin 2)

| | before | after |
|---|---|---|
| people of 147 with skin through by more than 5 mm | 88 | 39 |
| the clips' worst frames, points over 5 mm, summed | 5261 | 2941 |
| the same without the full-length bodycon | 2405 | 557 |
| Kobina's maxi woman: walk / walkF / walkBrisk / walkHurry / walkStroll / walkFQuick / walkPhone | 16 / 18 / 9 / 20 / 14 / 13 / 10 | 2 / 0 / 3 / 1 / 0 / 1 / 0 |
| her deepest: right shin, left shin | 172 pts at 30 mm, 128 at 29.7 | 10 pts at 8.9 mm, 3 at 7.1 |
| at rest, the hold's move | | 0.00 mm (every garment but the full bodycon) |

Tried and left: the hold alone at 8 cm reach (nothing moved), the hold alone at 25 cm (walk 6, walkHurry 5: the
stretched triangles' corners lay too far off the calf), the strain limit at 0.2, 0.3 and 1.0 of an edge (0.5 best), a
tube push round each leg bone with the limit (`legtube.mjs`: maxi skirt walk / walkF / walkHurry 7 / 14 / 19 against
the hold's 10 / 3 / 4, the sheath and the white bodycon in walkOld 5 and 10 against 0 and 4).

### What is still wrong

- **The full-length bodycon dress** (adult and teen, every body): the shins show through at L0 too, live and skinned. A
  tube from hip to ankle narrower than a stride; standing, its back runs straight from calf to calf through both calves
  (the cross-section). The garment against the walk, not the skinning: it needs a slit or a wider hem in Bespoke, or
  the walkers in it a shorter step. Left for Kobina.
- **The maxi-slit skirt**: about half gone (sums 116 -> 80); what is left is the slit's edges crumpling round the shin
  as the leg comes out through the slit.
- **Arms and hands into the skirt's sides** in the walks, and some lower garments through the upper at L1 (the layer
  cast): not the legs, not changed here.
- **The import's junk own correctives** are made by the pipeline (`ownCorrectives`): baking the limit there would make
  the load-time limit free. Not done (the packs are Bespoke's).
- **L2 and below**: the legs through the skirts at near are the street rig's, untouched here.

### Look check and cost

Queued in the measurement queue: `adam-open-items-tearlook` (every dress and skirt at L1 in a stride and standing, 14
views each: 8 round at the hips, 4 low round the shins, 2 from below between the legs), `adam-open-items-tearab` (seven
of them with `?leghold=0`, and Kobina's woman at L0 and L1 side by side, with and without), `adam-open-items-holdcost`
(Node: a garment level made ready, the fit and first pose, a pose, off on on off; the page at close, `?leghold=0`
against the default). `tearlook` ran (14 Dec, 15:22 UTC, 1372 shots); `holdcost` and `tearab` were held (the
playground crashed at HEAD with the new walker) and are superseded by the next section's jobs.

TypeScript left: the switch's glue only (spawn.ts `LEG_HOLD` and the two 'load' asks, protocol.ts, worker.ts's one call,
street-life.ts's query); the hold, the limit and the pose are Rust.

## Skirts and dresses untangled after their skinning at L0 and L1 (Kobina, 14 Dec 2026, afternoon)

Kobina, with four pictures (a green maxi dress from behind, the slit and hem at the back of the shins broken into
jagged shards; a red polka mini skirt from the front, its front panel folded over itself with a flap and jagged holes):
"my biggest gripe is with the clothes tearing it's so consistent". Both women were at L1 (the polka skirt drawn with
4224 triangles; its L2 has 165). His pictures were taken at 13:46 UTC, before the hold above was built (14:29).

### The cause (Node, untimed)

`scratchpad/tear/fold.mjs` counts the drawn triangles whose posed normal points away from their fitted rest normal
(turned over: their back faces show), per garment, level and clip, the worst frame of each clip. Slivers under 4 mm
high (a hem's edge band) are not counted.

- **The polka skirt's lap.** The hang's rule (hang.rs) puts the cloth below the hip line on the pelvis and the two
  thighs, the lap all on the thighs 35% of the way to the knee. Skinned linearly, a thigh turns that cloth about the hip
  joint, and each stride lifts the cloth below the crotch line above the cloth over it: the front's middle line at
  walk 5/8, rest 0.699 m posed at 0.740 while rest 0.744 posed at 0.737; cowering, rest 0.68 at 0.64 while 0.74 at
  0.53. The band between folds through itself, front and middle, 0.72 to 0.77 m up. The own correctives about double
  it (skin 1 against skin 2, walkF 17 and 43).
- **The maxi dress's back hem** at the shins: 80 turned with skin 1, 163 to 214 with skin 2. The own correctives'
  steps (limited since e3bae33) and a hem that follows only the thighs.
- Clips: walking about 40 of 4224 on the polka skirt, walkOld, run, jog and cower 180 to 310; standing 0 to 14.

### What changed (Rust, `wasm/accra-human/src/wardrobe/skin/untangle.rs`)

At the editor and close levels (skinned on the CPU in the clothes worker), after the skinning and the hold off the
legs, for a hang:

1. **Turned, against the bones' own turn.** A triangle is turned when its posed normal points away from its rest normal
   turned by its corners' skinning (each corner's weights' rotations, the 3 x 3s of the pose's matrices): a fold made
   by the weights' change across it or by the correctives, not a bend its bones make (a lap along a raised thigh is not
   turned). Every triangle of the garment is looked at but slivers.
2. **The region**: the turned triangles' corners and two rings round them.
3. **The fill**: the cloth's displacement off its rest as the root (the pelvis) carries it, filled in from the region's
   edge by 20 Gauss-Seidel sweeps (each vertex the mean of its neighbours), so the patch takes its rest shape carried
   between the moves at its edge.
4. **Kept off the legs** (a projected Gauss-Seidel): with the hold on, each vertex filled is kept off its legs' skin
   planes as the hold keeps it (`hold::planes`, `hold::keep`: the same reach, side, depth and gap; two legs pushing
   apart leave it). Without this the fill laid the lap through raised thighs: skin through the cloth by more than 5 mm
   went from 2941 points to 9452 at L1 (walkOld 465 to 4755).
5. **Again**: the triangles round the region looked at again; any still turned add their corners and two rings, and the
   whole region one ring more, 3 rounds at most.
6. **The switch**: `wardrobe_set_untangle` (wasm, off by default so the tools are as they were), set by the clothes
   worker at 'load' from `untangle` (spawn.ts `UNTANGLE`, on), the street playground's `?untangle=0` for the A/B;
   `wardrobe_set_untangle_shape(rings, rounds, sweeps, grow)` for trials. Scratch kept on the garment: nothing is
   allocated a pose once the first has sized it.

Tried and left: filling the blended matrices instead of the displacement (worse), the untangle before the hold (the
hold's pushes folded the lap again: polka walkOld 88, cower 153), rings 2 to 3, rounds 3 to 6, sweeps 20 to 40 (no
better), the region grown by nothing after the first round (mixed: the maxi's walk 50 against 60, cower 65 against
51), the fill without the legs' planes (skin through at L1 2941 -> 9452, as above).

### Before and after (Node, untimed; 147 people: every skirt and dress, adult and teen, thin, average, heavy)

`fold.mjs` (turned triangles, the worst frame of each of 8 clips: walk, walkF, walkBrisk, walkHurry, walkOld, idle,
idleShift, talk, 8 frames each) and `crowd.mjs` (skin through the cloth by more than 5 mm), every person at L0 and L1
with skin 2 (the correctives on), as the clothes worker poses them.

| summed over the 147 people | before | the hold (e3bae33) | the hold and the untangle |
|---|---|---|---|
| turned triangles, L0 and L1 | 140363 | 114045 | 8529 |
| the same, L1 walk / walkOld / idle | 5872 / 36883 / 870 | 2823 / 29376 / 783 | 1148 / 2764 / 783 |
| skin through, L1: points (people) | 5261 (88) | 2941 (39) | 1675 (30) |
| skin through, L0: points (people) | | 1436 (31) | 349 (13) |

What the standing clips count is unchanged by the untangle: the dresses' armholes and upper backs, 1.1 to 1.3 m up
(arms down from the rest pose), not the hang; the skirts show none standing.

Kobina's two at L1, before -> after: the polka skirt walk 37 -> 6, walkF 43 -> 2, walkOld 213 -> 10, run 183 -> 33,
cower 290 -> 21, idle 0 -> 0; his maxi walk 113 -> 12, walkF 151 -> 11, walkOld 421 -> 19, run 466 -> 39, cower 490 ->
56, idle 9 -> 5. Skin through for both, walk / walkF / walkOld / walkHurry: as with the hold alone (0 to 3 points).

Per garment, turned triangles summed over its people (the worst frame of each clip's worst; L2 to L4 skin 0, the
street rig, not untangled):

| garment | people | L1 before | L1 hold | L1 untangled | L0 before | L0 untangled | L2 | L3 | L4 |
|---|---|---|---|---|---|---|---|---|---|
| dress-maxi | 6 | 2405 | 1787 | 210 | 6187 | 390 | 246 | 130 | 68 |
| dress-bodycon | 8 | 2212 | 1946 | 226 | 6873 | 270 | 354 | 191 | 126 |
| dress-bodycon-full | 6 | 2104 | 1761 | 383 | 5579 | 591 | 369 | 210 | 106 |
| skirt-maxi | 6 | 2038 | 1477 | 220 | 3921 | 465 | 254 | 89 | 27 |
| dress-empire | 6 | 1773 | 1334 | 100 | 6536 | 277 | 350 | 162 | 33 |
| skirt-corduroy | 6 | 1652 | 1021 | 50 | 3878 | 91 | 236 | 149 | 21 |
| skirt-midi | 6 | 1620 | 1125 | 51 | 3957 | 84 | 235 | 105 | 22 |
| dress-sheath | 6 | 1616 | 1499 | 164 | 4947 | 229 | 262 | 152 | 56 |
| dress-midi | 6 | 1579 | 1128 | 103 | 4705 | 217 | 314 | 130 | 74 |
| dress-knee | 6 | 1546 | 1085 | 122 | 5097 | 229 | 299 | 138 | 53 |
| dress-dropwaist | 6 | 1453 | 1007 | 120 | 5568 | 264 | 350 | 206 | 33 |
| dress-bodycon-knee | 6 | 1413 | 1359 | 345 | 4052 | 386 | 363 | 198 | 74 |
| skirt-aline | 6 | 1364 | 904 | 70 | 2932 | 115 | 210 | 133 | 44 |
| dress-cinched | 6 | 1361 | 1036 | 97 | 4221 | 184 | 298 | 212 | 70 |
| dress-sun | 6 | 1189 | 871 | 74 | 4529 | 198 | 307 | 191 | 103 |
| skirt-denim | 6 | 1170 | 1016 | 104 | 2477 | 152 | 263 | 79 | 41 |
| skirt-highwaist | 6 | 1114 | 633 | 62 | 2415 | 101 | 189 | 92 | 51 |
| skirt-flared | 6 | 1078 | 560 | 16 | 2556 | 33 | 245 | 170 | 49 |
| skirt-straight | 6 | 1074 | 978 | 156 | 2526 | 172 | 179 | 87 | 38 |
| skirt-maxi-slit | 6 | 1070 | 853 | 107 | 2533 | 197 | 228 | 102 | 49 |
| skirt-bodycon-leather | 3 | 981 | 1012 | 21 | 2200 | 47 | 192 | 75 | 47 |
| skirt-bodycon-white | 3 | 981 | 1012 | 21 | 2200 | 47 | 192 | 75 | 47 |
| dress-bodycon-hip | 3 | 828 | 850 | 171 | 1899 | 104 | 137 | 57 | 12 |
| skirt-velvet | 6 | 828 | 604 | 53 | 3422 | 81 | 277 | 173 | 17 |
| dress-oneshoulder | 3 | 719 | 642 | 48 | 3104 | 95 | 128 | 98 | 17 |
| skirt-polka | 3 | 636 | 643 | 29 | 1487 | 133 | 126 | 69 | 22 |
| skirt-mini | 3 | 578 | 688 | 29 | 1171 | 109 | 119 | 80 | 11 |
| dress-mini | 3 | 501 | 545 | 43 | 2508 | 73 | 80 | 47 | 22 |

What is left at L0 and L1, by the worst: the long skirts' and maxi dresses' back hem at the shins in walkHurry (L0 up
to 143, 18 to 30 cm up at the back: the untangle's own test finds nothing turned there, so the bones turn it: the hem
follows only the thighs, and the back leg's shin kicks up behind it), the full-length bodycon dress everywhere (a tube
narrower than a stride, as above), the bodycon-knee's upper back in walkOld (1.0 to 1.25 m up).

### The street levels (L2 to L4, skinned on the GPU): counted, not fixed

The near, middle and far levels are skinned on the GPU from the street rest (the 18-bone rig, no correctives), so the
untangle cannot run there. They fold the same way: at L2 (367 triangles a garment on average) the worst frame of a
person turns 17 in a walk and 46 in walkOld, summed over the 149 people walk 2538, walkOld 6802; L3 1455 and 3599; L4
552 and 1333 (the polka skirt at L2: 16 of 165 in walk, 43 in walkOld, the front 0.6 to 0.7 m up). On Low (humanLadder
[0, 0, 4, ...]) and Medium ([0, 2, 8, ...]) the nearest people are L2, so there the folds are seen close. A look at
L2 is queued (`tearL2`). The cure there is in the weights (a gentler lap ramp for the street levels only, against the
thighs through the skirt's front at near) or in posing L2's skirts on the CPU; not done here.

### Look check and cost

Queued in the measurement queue (not yet run when this was written):

- `tearkob`: Kobina's two women at his own framings (the polka skirt close from the front and three quarters, hands in
  view; the maxi from behind at 2.4 m and low at the shins; from below), standing (idle, idleShift) and walking (walk
  2/8 and 5/8, walkOld 6/8), at L1: the untangle (default), the hold alone (`?untangle=0`), before both
  (`?untangle=0&leghold=0`); and the maxi woman at L0 and L1 side by side, new against before.
- `tearring`: every skirt and dress (49, the skirts with a top) at L1, walking, bent and standing, 14 views each.
- `tearL2`: Kobina's two at L2, his framings and the hips ring.
- `untanglecost`: Node, the clothes worker's Fitter (a pose at 16 frames of walk and 8 of walkOld, the fit with its
  first pose, off on on off) at L1 and L0; the page at 40 people all at close, `?untangle=0` against the default.

The earlier `tearab` (held) is superseded by `tearkob`; `holdcost` by `untanglecost`.

TypeScript left: the switch's glue only (spawn.ts `UNTANGLE` and the two 'load' asks, protocol.ts, worker.ts's one
call, street-life.ts's query). The finding, the fill, the planes and the counting are Rust.

### Handover: session adam-open-items (Kobina hands the work to another account, 14 Dec 2026, 15:55 UTC)

**Committed (none pushed).** Items 3 and 4, the street levels made again by Kobina's remesh: 97104cf, 01b92ac (a hunk
placement fix), 87f0c2d. The leg hold and the correctives' strain limit: e3bae33. The untangle, kept off the legs:
989c03f. This worklog: 50d29ae and this section. Earlier items of the same session (ankle 34d2b76 and 9675da6, pocket
814610f, chain 4dcd3fc, faces 0ab609f, hair slide 2baa2e5, worklogs a163d9b and 383f181) are in the notes file below.

**Uncommitted of mine: nothing in the repo.** The garment data the remesh made (all 240 garments' street levels) is
live in `public/data` and not in git, as before. The old levels stay readable by `?remesh=0` until Kobina says yes.

**The queue** (`/private/tmp/claude-501/s/377065659050/scratchpad/measure/`), stopped for the pause:

- `tearlook` ran, 15:22 UTC, exit 0, 1372 shots in `scratchpad/tear/look-on` (every skirt and dress at L1, walk 2/8 and
  idle, 14 views each). It shows the hold (e3bae33) **without** the untangle. Not yet looked at full size: one sheet
  only (the polka skirt and the maxi, walk 2/8). In it the maxi carries dark diagonal stripes across the fabric in
  every view, strongest from below (`p8-walk2-under4.png`); not examined: shadow acne, the fabric's wrinkle map, or the
  folds themselves.
- `tearab` is held: superseded by `tearkob`; drop it. `holdcost` was dropped (in `dropped/`).
- Pending, not run, written for port 4586 with `&walk=old` on every page (the new walker crashed the playground at
  HEAD): `tearkob` (Kobina's two women at his framings, L1, untangle / hold alone / before both, and the maxi woman at
  L0 and L1 side by side), `tearring` (every skirt and dress at L1 with the untangle, walk, walkOld and idle, 14
  views), `untanglecost` (Node Fitter pose and fit, off against on, L1 and L0; the street page at 40 people at close,
  `?untangle=0` against the default), `tearL2` (Kobina's two at L2). Their reply lines say where the shots go
  (`scratchpad/tear/kob-*`, `kpair-*`, `ring-new`, `kobL2-*`).

**Next steps for the tears**, in order:

1. Run `tearkob` and `tearring`, and look at every shot at full size (the look-check skill): Kobina's framings first
   (the polka skirt close from the front, standing and walking, hands down; the maxi from behind at the shins). Write
   down every fault; compare with his pictures (`/private/tmp/claude-501/s/377065659050/scratchpad/kobina/14dec-tears/`,
   4.webp, 5.webp, 6.webp; PNG copies in `scratchpad/tear/kob/`). Nothing here has been seen in the game yet: the
   numbers above are offline only.
2. Run `untanglecost` and report the pose's added ms at L1 and L0 and the page's frame at close. If the pose costs too
   much for High's 8 people at L1: the turned test runs on every triangle each pose (each vertex's blended rotation,
   then each triangle); cheaper forms are the test on the hang's triangles only below the waist, or once every few
   frames with the region kept.
3. Decide the street levels (L2 to L4, skinned on the GPU, not untangled; numbers above). On Low and Medium the nearest
   people are L2. Two ways: a gentler lap ramp in hang.rs for the levels from 2 up (FRONT_REACH larger; the price is the
   thighs through the skirt's front at near, where there is no hold), or posing L2's skirts on the CPU with the
   untangle (L2 is 165 to 430 triangles a garment). `tearL2` shows whether the folds are seen. Kobina's call.
4. The long hems' back at the shins in walkHurry (L0 up to 143 turned, L1 62): the bones turn it, not a fold the
   untangle sees (the hem follows only the thighs and the back shin kicks up behind it). A share of the shins for a
   long hem's back below the knee in hang.rs is the likely cure; untried.
5. The full-length bodycon dress (a tube narrower than a stride) and the maxi-slit's edges: the garment, not the
   skinning; Kobina's to decide (a slit, a wider hem, or a shorter step for the walkers in it).

**The far faults** (items 3 and 4, open, from `remesh-look7`): the far hood crumples, straps stand off at far, 1 px
specks, the polo's collar teeth at middle, the teen hoodie at 69 %, the collar's skin over the shoes' walls (ankle
item), and the grey of a skirt through a hoodie over it (714, 717: fit the outer garment over the inner's surface, in
Rust, once a fit; written down, not built).

**Open questions for Kobina**: the street levels' folds (step 3); the old remesh levels kept behind `?remesh=0` until
his yes; the full-length bodycon.

**Scratch a successor needs** (copied, with the census results, to the side-session notes folder
`~/Library/Application Support/Claude/side-session-notes/local_b5c14091-2c03-49eb-8b5e-2f0daa8c88e8/adam-open-items-tools/`,
because the scratchpad can be cleared; the scripts name scratch paths inside them, which a successor must change):

- `fold.mjs`: turned triangles per garment, level, clip (`--dna --who --levels --skin --hold --rut --clips --n --byclip
  --hist --dump --out`; `--skin=0` for L2 and up; `--us=rings,rounds,sweeps,grow` sets the untangle's shape).
- `crowd.mjs`: skin and layers through the cloth (`--dna --part --level --clips --n --hold --rut --out`).
- `census2.sh`, `census-sum.mjs`, `bodycen.sh`: the census above and its sums. `census/`: the results (`cen-before`,
  `cen-hold`, `cen-new`, `cen-street`, `bc-hold`, `bc-new`).
- `tearlook.mjs`: the look driver (`--dna --set=kob|ring --rung --poses --q --pair --out --port`).
- `fitbench-untangle.mjs`: the cost bench the queue job runs.
- `plotfold.py` (a dump's turned triangles drawn front and side), `untangle-trial.mjs` (the JS trial the Rust came
  from), crowds `hang-all.json` (147), `hang-look.json` (49), `hang-look-top.json` (the skirts with a top),
  `two.json`, `kob-two.json`, `kobina1.json`.
- `commit/`: the hunk committer (`commit2.sh`, `stage_hunks.py`: my hunks of a shared file, the tree type-checked).
- The shared notes file `adam-open-items.md` in the same folder has the session's whole history.

## A skirt's or dress's two faces held together at L0 and L1: the shell (Adam at scale, successor session, 14 Dec 2026, evening)

Kobina's handover brief: "My biggest gripe: skirts and dresses tear at L1 (the red polka skirt and the green maxi
dress) ... look-check them standing and walking, close up from the front, between the legs, from below."

### What the hold and the untangle left (the look, `tearkob`, his two women at his framings, L1)

The untangle (989c03f) took the big torn flaps away: standing clean, walking far better than before both. Walking
still showed small dark shards and slits on the polka skirt's front and the maxi's back hem. Counted offline (fold.mjs
`--isect`, self-crossing triangle pairs that are not crossed in the fitted rest): the polka skirt at L1 after the
hold and the untangle still crossed itself 257 pairs a frame in a walk and 549 in walkOld, and all of them were
between two pieces of the cloth, none in one piece.

### The cause

Every skirt and dress is a thick shell: an outer face and an inner face 1.5 to 2.5 mm under it (its winding reversed),
joined only at the hem (the polka skirt: one cloth piece of 3344 triangles plus the waistband's 880; drawn, six
pieces). The skinning, the hold and the untangle move each vertex on its own, so wherever the cloth bends the inner
face passes through the outer one and shows as a dark shard. The waistband laid over the skirt's top 0.3 to 0.8 mm
crosses it the same way.

### What changed (Rust, `wasm/accra-human/src/wardrobe/skin/shell.rs`, new)

At each repose (editor and close levels, a hang only): the garment's own upright axis; the triangles facing out from
it in a grid of 12 mm cells; then two passes. Pass 0: a vertex of an outer face lying over another piece's outer face
facing the same way (the waistband over the skirt) is bound to the triangle under it. Pass 1: a vertex facing in is
bound to the nearest outer triangle over it within 12 mm facing the other way. A binding is the triangle, the
barycentrics and the offset in the triangle's smooth frame (the corners' area-weighted normals mixed by the
barycentrics). At each pose, after the skinning, the hold and the untangle, each bound vertex is put back at its
offset from its triangle as posed: the inner face rides under the outer one and cannot pass through it. A few
multiplies a bound vertex.

Only vertices under a cut about the waist are bound (`below_waist`: the waist landmarks plus 0.3 of the waist's height
over the hips). Binding a dress's bodice turned the bodycon dresses' busts over in a stride (bodycon-knee in walkOld,
turned triangles summed over the frames 762 with it against 222 with the cut).

Switches: `wardrobe_set_shell` (the street's `?shell=0`, spawn.ts `SHELL`, on), `wardrobe_set_shell_scope` (0 binds
every vertex, for trials). Tests: a tube's inner face follows its outer face when the outer one sways; a single face
binds nothing.

Tried and taken out: the hold off the hips as a third plane (the torso's skin, 4 mm). It did not remove the white
patches (below) and opened a gap at the polka skirt's lap in walkOld 2/8.

### Before and after (Node, untimed)

The 49 skirts and dresses (adult and teen, average build, `hang-look.json`), each at 4 frames of walk, walkOld and
idle (fold.mjs `--isect`, `--skin=2`). Crossings: triangle pairs of a garment crossing each other that do not cross
in its fitted rest, a frame, summed over the garments. Turned: triangles facing the other way from their rest,
summed over the frames.

| Level | Measure | Before the hold and the untangle | Hold and untangle (e3bae33, 989c03f) | And the shell |
|---|---|---|---|---|
| L1 | crossings a frame, walk | 16,000 | 12,922 | 2,145 |
| L1 | crossings a frame, walkOld | 37,672 | 22,982 | 3,550 |
| L1 | turned, walk / walkOld / idle | 4,516 / 35,197 / 1,189 | 1,002 / 2,460 / (not run) | 1,004 / 2,473 / 1,085 |
| L0 | crossings a frame, walk | 32,541 | 23,964 | 3,454 |
| L0 | crossings a frame, walkOld | 75,736 | 38,019 | 6,696 |
| L0 | turned, walk / walkOld / idle | 11,842 / 103,238 / 1,666 | 1,991 / 4,151 / 1,613 | 2,111 / 4,350 / 1,613 |

The shell takes the crossings to about a sixth and leaves the turned triangles as they were (+0.2 to +6 %). By
garment at L1 (walk, a frame, hold and untangle -> shell): most go from 250 to 750 to 5 to 55 (the polka skirt 249 ->
9, the maxi dress 753 -> 31). Left high: the three bodycon dresses (bodycon-full 467 to 518, -hip 563, -knee 444 to
578), their bodices crossing at the bust, the garments' own fit (378 new crossings a frame standing, plain skinning).
The street levels were counted before (above): the shell does not run there.

### Look check (in the page, :4586, `tearlook.mjs`, L1)

- `tearkob2` (his two women at his own framings, L1, walk 2/8 and 5/8, walkOld 6/8, idle, idleShift; shell on
  against `?shell=0`, 120 shots each way): the dark shards and slits that were left after the untangle are gone from
  the polka skirt's side and the old walk's front; standing is clean both ways. Left on the polka skirt: a white patch
  of 1 to 2 cm at the lap's crease in walk 5/8 (front and three quarters) and a smaller one in walkOld 6/8, the same
  with the shell off. The maxi: two white patches at the buttocks from behind in walkOld 6/8, the same with the shell
  off; the hem from low behind clean but for a small notch in walk 2/8.
- `hiplook` (the hips hold, tried and taken out): the patches stayed, and walkOld 2/8 opened a gap at the lap.
- `tearring` (all 49 skirts and dresses, L1, walk 2/8, walkOld 6/8, idle, 14 views each: 8 round the hips, 4 low
  round the shins, 2 from below between the legs; 2,058 shots, judged in sheets of the walking and bent views, the
  bad ones opened whole): most are clean walking and standing. Wrong, worst first:
  - the white base layer through the back at the buttocks in the old walk: the adults' bodycon-knee, drop-waist,
    empire and maxi dresses, the corduroy, denim, high-waist, maxi, maxi-slit, midi, polka and velvet skirts (two
    patches each, 1 to 3 cm). The teens' are clean there but for the empire dress: their garments are fitted over the
    base layer (fitter.ts `overLayer`), the adults' over the skin;
  - bodycon-full (adult and teen): the calves through the back below the knee, standing too, before the shell as
    well (the hold-only shots from the morning): the garment's fit at L1;
  - small marks at the front hem of three dresses in the old walk, and the maxi skirts' back hem notched at the calf
    in a stride (the teen maxi dress, the teen maxi and maxi-slit skirts);
  - the teens' bodices in the old walk show the white vest through at the chest (bodycon-full, bodycon-knee, cinched):
    not bound by the shell (the waist cut), the same as before it.
  Not shot: L0 in the page (the census covers it), the run and the cower, night light.

### Still wrong

- **White patches of the base layer** through the polka skirt's front at the lap in a stride (walk 5/8, walkOld 2/8
  and 6/8, a patch of 1 to 2 cm) and through the maxi's back at the buttocks in walkOld (two patches). Not the shell's:
  the same with `?shell=0`. Adults' garments are fitted over the bare skin (fitter.ts `overLayer`: the base layer's
  shape only under 18), the base layer is drawn 1.8 mm out from the skin and skinned with the body, the skirt with the
  hang's weights, so in a stride the briefs pass through the cloth. Kobina's choice: fit adults over the base layer as
  the minors are, or skin the base layer under a hang with the hang's weights.
- **The street levels (L2 to L4)**: `tearL2`, his two women at L2: the polka skirt walking shows large holes with
  the base layer and skin through them (walk 2/8 and 5/8, walkOld 6/8, from the front and three quarters); the maxi's
  back has slits. Standing is clean. The hold, the untangle and the shell run on the CPU at L0 and L1 only; L2 is
  skinned on the GPU from the 18-bone rig. On Low and Medium the nearest people are L2.
- The maxi dress's wavy wrinkle stripes all over it, walking and standing: the garment's own look, not a tear.
- The bodycon dresses cross themselves at the bust (1.15 to 1.35 m) even with plain skinning standing (378 new
  crossings a frame idle): the garment's own fit.

### Cost (the queue's `shellcost`, 17:21-17:31Z)

Node, the clothes worker's Fitter (fitbench-untangle.mjs `--toggle=shell`), the 49 people, quartets off on on off, 3
rounds:

| Level | A pose (a person, each frame the worker poses them) | A fit and its first pose (once a person at a level) | A garment level made ready |
|---|---|---|---|
| L1 (close) | 1.424 -> 1.463 ms, +0.038 (quartiles +0.028 to +0.048), +2.7 % | 21.1 -> 26.9 ms, +5.6 | tie (-0.05) |
| L0 (editor) | 1.780 -> 1.868 ms, +0.077 (+0.064 to +0.091), +4.3 % | 38.6 -> 49.0 ms, +10.3 | tie (-0.05) |

All of it is in the clothes worker; nothing on the page's main thread or the GPU. The page (street_bench, 40 people
all at close, 1280x720, High, two pages a case, off on on off) read p50 28.89 -> 29.98 ms, but its own pages drifted
0.69 and 1.37 ms and the machine's load went from 4 to 41 by the end (another session): no page number is claimed.
A fit at L0 is now 49 ms, at the worker's 50 ms a job: the shell's binding search (a grid of the outer triangles,
then each vertex's cells) is the next thing to make cheaper if L0 fits are to stay under it.

Per preset (the ladder's caps at L0 and L1, `Quality.humanLadder`; worker time a frame at the caps): Low 0 and 0,
nothing; Medium 0 and 2, +0.08 ms; High 1 and 8, +0.38 ms; Ultra 2 and 8, +0.46 ms. Spread over the clothes workers,
off the page.

TypeScript left in what this touched: the switch's glue (spawn.ts `SHELL` and its two 'load' asks, protocol.ts,
worker.ts's one call, street-life.ts's query). The binding, the frames and the placing are Rust.

Committed: 637d7e2 (the Rust, the build, the switch).

### The untangle's cost (the queue's `untanglecost`, 17:33-17:42Z; the section above's open item)

Node, the same bench, `--toggle=untangle`: a pose at L1 1.255 -> 1.398 ms (+0.114 median, quartiles +0.080 to +0.387,
the worst tenth +0.82: bodycon-full +0.38, the teen maxi dress +0.30); at L0 1.429 -> 1.755 ms (+0.285, the worst tenth
+1.88). A fit and its first pose: a tie at both levels (+0.09, +0.21 ms). The page, 40 people all at close: p50
27.23 -> 27.11 ms, p99 67.85 -> 65.41, a tie (the pages of a case drifted 1.3 to 1.5 ms). Worker time a frame at the
caps: Medium +0.23 ms, High +1.2 ms, Ultra +1.5 ms, in the clothes workers.
