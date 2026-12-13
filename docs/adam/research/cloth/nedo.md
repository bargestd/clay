# NeDO (Neural Deformable Optimizer) against Adam's live cloth

7 and 8 Dec 2026. Kobina asked: there is a new paper on cloth physics, NeDO, that looks fast and might fix the cloth tears
and other clothing problems; set it up and test it against ours. This is research only. Nothing in Adam or the
game was changed: the test harness lives in `~/WebstormProjects/nedo-eval/`, outside this repository, and reads Adam's code without editing it.

Sources: the project page <https://zhoujingyu.com/nedo/>, the paper <https://zhoujingyu.com/nedo.pdf>, the code
<https://github.com/zhojyu/nedo> (the 6 Dec 2026 release).

## In short

**Not worth bringing in. It does not fix the tears or the legs, it brings new faults, and it costs about 40 to 55 times
Adam's cloth.** Tested on this Mac on 7 and 8 Dec 2026: three outfits on Adam's walk, with Adam's own
garments, bodies and code.

- **On Adam's garments as they are, NeDO tears them to rags.** Each garment is a closed two-sided shell 2.5 mm
  thick. Run whole, NeDO stretches edges of the cloth 20 to 60 times their length on a typical frame (up to 150 times
  at worst) and leaves 120 to 300 points inside the body each frame. By frame 180 the tee and shorts are shredded
  (the `k5` sheets). NeDO only works when it is given one sheet of cloth, so the comparison below gives it the single
  layer Adam simulates.
- **On that single layer it does what the paper claims, on the layer only.** Started from rest, it has no cloth
  through cloth at all; Adam's layer has 123 to 155 crossings a frame, of which 77 to 100 are already in the
  pose it starts from. Started from that same pose, NeDO keeps those 77 to 100 and adds none. It has almost no cloth
  inside the body (under 1 point a frame from rest, under 3 from the pose) against Adam's 20 to 29.
- **In the finished garment the gain mostly goes away.** Adam's own code places the rest of each garment (the
  shell's inside, the rims and the rigid pieces) on the layer. Counted there, the crossings you can see are about
  the same for both: Adam 37, 25 and 22 a frame, NeDO 30, 36 and 24. Hidden between the two sides of a shell,
  NeDO has 156 to 235 a frame against Adam's 13 to 17.
- **New faults:**
  - The maxi skirt clings to the legs, and the calf pokes through it (pictures: skin through the back of the skirt
    at frame 180). Counted as body edges through the outer cloth, that is 187 a frame against Adam's 73. Bending
    10 and 40 times stiffer only brings it to 162 to 167.
  - Hems are wavy and flap at the corners. A thin spike sticks out of the maxi's hem.
  - It needs a clean start. From the pose Adam starts in, it keeps every crossing it starts with (77 to 100
    a frame here), because it cannot undo one. Spawned people would need a run-in from rest first.
- **Speed.** Adam's cloth: about 6.5 to 8 ms a frame for a whole outfit on one CPU core. NeDO on the same core:
  260 to 420 ms a frame for the single layer, 3,700 to 4,600 ms for the whole garments. A frame is 16.7 ms at 60 Hz
  and 8.3 ms at 120 Hz, for the whole game. On the paper's RTX 4090 its smallest scene (2,500 points, about the
  size of one of these outfits) takes 7 ms a frame for one person. It cannot run in a browser as released (CUDA,
  Triton and Warp): the whole solver would have to be rewritten for WebGPU, and the paper's own GPU time for one person
  already takes most of a 120 Hz frame.
- **What is worth taking from it is an idea, not the code:** its truncation step (DAT) shortens any move that would
  carry a point through a triangle. That is what keeps the layer free of crossings. A cheap form of it could be tried
  in Adam's own solver, by Adam, if Kobina wants. Nothing in Adam was changed for this test.

## What NeDO is

A cloth (and soft-body) solver that keeps the physics of a normal implicit solver but replaces the hand-written
iteration with a small learned one.

- Each time step it minimises the usual implicit-Euler energy: inertia, stretching, bending, gravity, contact with the
  body, contact between cloth, friction. The same equations as a classical solver, the same physical parameters.
- The step is taken in a few iterations. Each iteration a graph neural network (113,574 weights) looks at each point's
  energy gradient and its last move and proposes the next move. The network is trained once, unsupervised (its loss is
  the energy itself), and the same weights are used for every garment, body and motion: no training per garment.
- After every iteration DAT ("distance-aware truncation") shortens any move that would carry a point through a
  triangle or an edge through an edge. If the cloth starts with no intersections, it never gets one. That is the
  guarantee the paper is built on: zero cloth-through-cloth and cloth-through-body intersections in every run it
  completes.
- The cost: DAT needs a collision search every iteration, and the paper's own breakdown puts 53.5 % of the time in
  collision detection, 15.8 % in the network, 11.4 % in DAT, 8.5 % in the energy gradients.

Its limits, in the paper's own words or tables:
- It assumes an intersection-free start. It does nothing to undo an intersection already there: DAT freezes it.
- It was trained on single-layer garments (15 garments, 56 AMASS motions, 98 minutes on one RTX 4090). Multi-layer
  outfits work in its examples, but each layer is a sheet with no thickness.
- Every test uses 1/300 s steps: five steps a 60 Hz frame.
- Fast or upside-down motion needs more iterations: its breakdancing example fails at 5 and needs 20; its examples
  with garments held at the waist use 15 to 40.
- "Collision detection and truncation, not the network, dominate the running time, and when truncation blocks the
  prescribed body motion, the body departs from its animation" (its limitations section).

## What it needs

- **Hardware and system**: the README says "Linux with an NVIDIA GPU (CUDA 12)". The release runs the network as a
  fused FP16 Triton kernel, captures each step's iterations in a CUDA graph, and searches for contacts with a Triton
  spatial hash. Its physics kernels are NVIDIA Warp.
- **Software**: Python, PyTorch 2.5 or later, Warp 1.10 or later, NumPy, SciPy, PyYAML, trimesh.
- **Weights**: one checkpoint of 462 KB, in the repository. No training code in this "simplified" release.
- **Data**: the paper's example sequences are on Dropbox. They were not downloaded; this test uses Adam's own
  garments, body and walk.
- **Training per garment**: none. Garments are plain triangle meshes; seams are "stitches"; points can be attached to
  the body.

## What the paper reports (one RTX 4090)

Table 4, milliseconds per 1/300 s step (a 60 Hz frame is five steps):

| Scene | Points | Iterations | ms a step | ms a 60 Hz frame |
|---|---|---|---|---|
| Twist | 2.5 K | 5 | 1.39 | 7.0 |
| Jump | 8.4 K | 5 | 1.53 | 7.7 |
| Two layers (an outfit) | 23.1 K | 5 | 3.08 (worst 4.74) | 15.4 |
| Two layers | 23.1 K | 20 | 7.04 | 35.2 |
| Breakdancing | 14 K | 20 (5 fails) | 9.28 | 46.4 |
| Basketball | | 15 | 10.36 | 51.8 |
| Kick | 30.5 K | 15 | 14.68 | 73.4 |

So on the fastest desktop GPU there is, even a 2,500-point scene costs about 7 ms of every 60 Hz frame, for one
person, before anything else in the game. The paper also reports it several times faster than VBD at the same time
step and about a hundred times faster than GIPC.

## Licence

Apache 2.0 (code and weights): free to use, change and ship, with the licence and notices kept.

## How it was set up on this Mac

The release needs Linux and an NVIDIA GPU. This Mac (M3 Pro, no CUDA) runs it on the CPU through a small module,
`~/WebstormProjects/nedo-eval/mac/nedo_mac.py`. It leaves NeDO's own files as they are and swaps in, at import time,
the CPU form of what needs NVIDIA:

1. the device check returns the CPU;
2. the network runs as NeDO's own plain PyTorch optimiser: the same weights, in 32-bit floats instead of its fused
   16-bit Triton kernel;
3. the iteration loop runs as written instead of as a captured CUDA graph;
4. the cloth-cloth contact search (a Triton spatial hash) is replaced by one that returns the same pairs by the same
   rules, using Warp's BVHs and Warp CPU kernels;
5. a fix found on the way: NeDO sizes one launch by the GPU's multiprocessor count, which Warp gives as 0 on the CPU,
   so without the fix the cloth-cloth contact force never ran at all. The first round of results (cloth crossing
   itself) came from that and was thrown away; every number here is from after the fix.

Everything else (its solver, energies, body contact, friction, DAT truncation, network weights) is NeDO's own code.
The paper's own scenes and the Dropbox data were not downloaded; nothing was needed beyond the repository (462 KB of
weights) and the Python packages.

## How it was tested

- **The same people, garments and walk.** Three outfits from Adam, as the game would dress them: a man in a
  crew tee and chino shorts, the same man in loose trousers, a woman in a tee and a maxi skirt; Adam's walk;
  300 frames (5 s). The recording comes from Adam's own page: the body, the skinned garments and Adam's
  live cloth at every frame, as its worker made them.
- **Only the solver differs.** Adam's live cloth simulates one layer of each garment (the outer side of its
  2.5 mm shell, about 2,400 to 2,800 points an outfit) and places the rest (the shell's inside, the rims, the rigid
  pieces) on it with its own code. NeDO was given that same layer, and its result was handed back to Adam's own
  code (`LiveOutfit.place` and `render`, read from `src/human/wardrobe/runtime/live.ts`, not changed) to make the
  finished garment. Fed Adam's own layer, that path gives back Adam's cloth to 0.000 mm on every point
  of every frame, so the comparison is exact.
- **Runs:**
  - `k5`: Adam's whole garments as they are (both sides of each shell, about 4,700 to 5,600 points), from the
    pose Adam starts in, NeDO's own settings;
  - `r5t3`: the single layer, from rest with a 0.5 s run-in into the walk (NeDO needs a start with no crossings),
    3 mm kept between cloth;
  - `s5t3`: the single layer from the pose Adam starts in, 3 mm between cloth;
  - also tried: 2 mm between cloth (worse: 149 to 419 crossings you can see a frame), bending 10 and 40 times
    stiffer on the maxi (barely better, below).
  - All at NeDO's settings from the paper: 1/300 s steps (five a 60 Hz frame), 5 iterations a step.
- **Measured** each frame: crossings (cloth through cloth, split into those you can see and those hidden between
  the two sides of a shell), cloth inside the body, body edges through the outer cloth (a calf poking between cloth
  points), stretch, and jitter. Then pictures in nine views at frames 90, 180 and 270, from Adam's own page.

## Speed

Milliseconds of work for each 1/60 s of cloth, one person, on one CPU core of this Mac (M3 Pro). A frame is 16.7 ms
at 60 Hz and 8.3 ms at 120 Hz, for the whole game.

| | Adam's cloth | NeDO, single layer | NeDO, whole garments |
|---|---|---|---|
| Shorts outfit, the two taking turns (3 rounds each, median) | 6.5 ms | 270 ms | |
| Shorts outfit, the full runs | 7.7 ms | 317 ms | 4,176 ms |
| Trousers outfit, the full runs | 7.9 ms | 419 ms | 4,566 ms |
| Maxi outfit, the full runs | 6.7 ms | 367 ms | 3,704 ms |

The first row is the fair one: both on one core of the same machine, one after the other, three times
(`harness/quiet_timing.sh`; Adam's code replayed in Node from the recording: 6.5, 6.5 and 7.6 ms; NeDO 818, 260
and 270 ms, the first round slowed by the machine). The other rows: Adam's as its worker timed itself in the
browser while recording; NeDO's from the 5.5 s runs, six at once on one core each. Other sessions were using the
machine throughout (load 9 to 14), so read every number as plus or minus a fifth.

So NeDO costs about 40 to 55 times Adam's cloth on the same core, for the single layer, and about 550 times for
the whole garments.

Where NeDO's time goes (shorts, single layer, the 270 ms round): the network 120 ms, the contact search 68, the body
contact 31, the forces 27, the truncation 20. On the whole garments the contact search is 3,154 of 4,176 ms.

On a GPU the paper gives, for one RTX 4090 (the fastest desktop card): 7.0 ms a 60 Hz frame for a 2,500-point
garment, 15.4 ms for a 23,000-point two-layer outfit. That is for one person, with nothing else on the card. No
number for an Apple GPU or for a browser exists; none is estimated here.

## Quality

Means per frame over the 5 s walk.

**On the simulated layer only** (the part both solvers compute; Adam starts from its pose, NeDO's `r5t3` from
rest, `s5t3` from Adam's pose):

| | Shorts | | | Trousers | | | Maxi | | |
|---|---|---|---|---|---|---|---|---|---|
| | Clay | NeDO r5 | NeDO s5 | Clay | NeDO r5 | NeDO s5 | Clay | NeDO r5 | NeDO s5 |
| Cloth through cloth | 155 | 0 | 90 (start 90) | 123 | 0 | 77 (start 77) | 131 | 0 | 100 (start 100) |
| Points inside the body | 29 | 0.5 | 0.6 | 28 | 0.5 | 0.6 | 20 | 0.7 | 2.9 |
| Stretch, 99th percentile | 1.29 | 1.19 | 1.23 | 1.29 | 1.20 | 1.23 | 1.25 | 1.29 | 1.51 |
| Edges stretched over 1.5x | 8.6 | 5.0 | 10.9 | 8.1 | 9.1 | 13.3 | 5.1 | 27.7 | 79.0 |
| Jitter, 99th percentile | 10.6 mm | 9.2 | 9.8 | 12.6 | 12.8 | 13.2 | 12.9 | 14.2 | 29.8 |

**On the finished garment** (the layer plus everything Adam's code places on it):

| | Shorts | | | | Trousers | | | | Maxi | | | |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | Clay | r5 | s5 | whole | Clay | r5 | s5 | whole | Clay | r5 | s5 | whole |
| Crossings between garments you can see | 37 | 30 | 47 | 12 | 25 | 36 | 55 | 12 | 22 | 24 | 43 | 11 |
| Crossings hidden inside a shell | 17 | 187 | 207 | 0 | 13 | 156 | 179 | 0 | 13 | 235 | 212 | 2 |
| Body edges through the outer cloth (start: 68, 68, 57) | 104 | 19 | 21 | 497 | 101 | 64 | 61 | 748 | 73 | 187 | 281 | 576 |
| Points inside the body | 51 | 2.7 | 1.4 | 299 | 48 | 2.6 | 1.3 | 256 | 37 | 4.0 | 8.1 | 118 |
| Most-stretched edge, typical frame (times its length) | 2.9 | 1.8 | 2.1 | 59 | 2.8 | 1.9 | 2.0 | 50 | 5.2 | 3.6 | 5.7 | 21 |
| Jitter, 99th percentile | 9.9 mm | 9.0 | 9.6 | 41 | 12.3 | 12.4 | 12.8 | 51 | 12.1 | 14.0 | 30.0 | 57 |

Where the body pokes through: Adam's 100 or so a frame on the men are almost all the upper arm through the
underside of the tee's sleeve; from the side views they do not show (at most a thin pale edge at the back of the
sleeve), and the armpit was not shot. NeDO's on the maxi are the calves through the lower skirt, and they show.

Maxi with NeDO's bending made stiffer (single layer, from rest): body edges through the outer cloth 167 (10 times) and
162 (40 times), against 187 at NeDO's setting and Adam's 73.

## What the pictures show

Sheets: Adam above, NeDO below, the same frame and camera; frames 90, 180 and 270; views front, back, right,
legs from the front, back and right. Pairs at full size for the views called out.

- **Shorts.** Adam: the right leg's hem splits at the side seam with the pale inside showing (frame 270);
  dark ragged stitch lines at the seams. NeDO from rest: softer, more creased; the hem is wavy, with a corner flap at
  the right leg's inseam and a pale corner at the left hem; the tee's front hem is ragged. NeDO from the pose: the
  right leg's hem is cut on a slant at the back, with a flap inside the right leg.
- **Trousers.** Adam: dark lines along the side seams, a pale pocket edge. NeDO: fuller legs, slightly ragged
  hems; from the pose, the right hem crumples and twists at the ankle and there are pale specks on the back pocket.
- **Maxi.** Adam: a flap with a pale corner on the right side, a pale half-disc at the waist at frame 180.
  NeDO: the skirt narrower and clinging, the calves poking through the back and side of the skirt at frame 180,
  pale specks on the skirt's back, a flap on the tee's back, flapping hem corners, and from the pose a thin spike
  sticking straight out of the hem.
- **Whole garments (`k5`).** Shredded by frame 90: the tee's neck and chest torn open, the shorts and skirt in
  jagged strips, a loose piece floating in the air beside the man.

## Could it run in the browser?

Not as released: it is CUDA, Triton and Warp, none of which runs in a browser. It would have to be rewritten for
WebGPU: the energy forces, the contact search, the truncation and the network (113,574 weights, run five times a
step, five steps a frame). The network is the easy part. The contact search and the truncation are the paper's own
bottleneck (65 % of its time on the 4090) and would be the hard part, with the read-backs and waits that WebGPU
makes dear. Even on the 4090 it is 7 ms a frame for one person, nearly the whole 8.3 ms a 120 Hz frame has for the
game. Adam's cloth does an outfit in about 7 ms on one core of a worker, off the main thread and off the GPU.

## What it would buy, what it would cost

- Buys: no cloth through cloth on the layer it simulates, and almost no cloth inside the body, from a clean start.
- Costs:
  - Adam's garments would have to be remade as single sheets for it: run as they are, they tear apart.
  - In the finished garment the crossings you can see are about the same as Adam's; the hidden ones go up.
  - The calf pokes through the maxi skirt, the hems flap, and the skirt and shorts look softer and more crumpled.
  - Every person needs a clean start: a run-in from rest at spawn, since it cannot undo a crossing.
  - About 40 to 55 times the CPU time of Adam's cloth on this Mac, and no browser version.

## Caveats

- One walk, three outfits, 5 s each. No runs, turns, sitting or fast motion; the paper says those need more
  iterations (15 to 40), which costs more again.
- CPU only. NeDO's own GPU speed is the paper's; its quality on the CPU port is NeDO's own code in 32-bit floats,
  so it should match the GPU's up to rounding.
- NeDO's material values were set to sensible cloth values, not tuned per garment; only the bending was tried
  stiffer. A cloth expert might do better on the maxi.
- Adam's cloth replayed in Node drifts from the browser's after about 40 frames (a last-digit difference that
  grows, as cloth does). The comparison uses the recording made in the browser, not the replay.

## Where everything is

- The harness, the runs and all pictures: `~/WebstormProjects/nedo-eval/` (outside this repository). `harness/`
  holds the scripts; `data/<case>/` the recordings, runs, measures (`quality-*.json`, `crossings-split.json`,
  `body-through.json`) and pictures (`sheet-*`, `pair-*`).
- Nothing in Adam or the game was changed.
