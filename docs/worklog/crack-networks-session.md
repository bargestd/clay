# Crack networks (10 Dec 2026)

Kobina, 10 Dec 2026, on the road cracks: "i don't want you using voronoi for the cracks. it's not realistic and looks
ugly. pause and let's do research and find out ways we can make realistic looking cracks without the tacky looking
voronoi or cell patterns", then "not that making these crack has to be performant", "record the resech finding in an
interactive document I can review later" (published: https://claude.ai/artifact/3iopFjFiGZb5ou6fZvDo2Q), and of its
options "Build B", "grown then baked", "widest crack at 13mm".

This session began on the brake and tail lamps that lit a crack like a neon line (`roadCracks.ts`). That was a repair
patch's glossy tar seam, not a crack. Kobina paused that fix; it is still open (below).

## What was built

- **`wasm/accra-cracks`** (a crate of its own, 85 KB, `npm run wasm -- cracks`): crack networks grown the way real
  ones form. It works by successive division:
  1. A piece is picked by its area squared.
  2. A crack starts on the piece's edge near the middle of a long side (never in a corner).
  3. It wanders (Gaussian), is drawn towards the nearest crack ahead, and stops when it meets one.
  4. Its generation is one more than the cracks it joins (at most 7), so each generation is narrower than the one
     before.
  5. A crack is rejected if it is too short, curls back, loops, or runs beside another.

  Each tile is then baked into RGBA8:
  - rg: the vector to the nearest crack (±2 texels), so a thin crack filters cleanly instead of dotting;
  - b: the crack's generation (255 means none within 1.5 texels);
  - a: the piece's number.

  Growth runs in slices bounded by a work budget, so the worker is never held.
- **`src/render/crackNet.ts`** and **`src/workers/cracks.worker.ts`**: one atlas a preset, holding only the tiles that
  preset draws. A worker of its own grows and bakes them after the road textures are in, and sends the texture back
  once, transferred. Until it arrives a 1×1 "no crack" texture is bound. It is registered with `memory.add`
  (`crackNet`).

  | Tile | Texels | Texel | Covers | Drawn on |
  |---|---|---|---|---|
  | fatigue | 2048×128 | 16 mm | 32.8 × 2.05 m, wraps along | a wheel path's band, along the road |
  | block | 640² | 25 mm | 16 m square | off-axis fatigue; Low and Medium's old lanes |
  | yard | 768² | 21 mm | 16 m square | concrete yards (groundDetail 2) |
  | mud | 512² | the decal | one dried puddle | the puddle decal's crust (groundDetail 1+) |

  The 16 m tiles divide the floating origin's 512 m step. In each cracked place the tile is turned (one of the eight
  turns and mirrors) and moved by the place's hash, so no two places show the same draw.
- **`src/render/roadMaterial.ts`**: the four cell patterns (`cellEdge`, `cellCrack`) are gone. Each place that used one
  now makes one filtered fetch of the network, and only inside a cracked place:
  - **Fatigue (High, Ultra)**: in a wheel path the first crack runs down the track, open where the old single line was
    drawn. The later generations grow off it as the zone deepens, and the finest only where the zone is deepest, so a
    patch is unfinished round its edges. The groove's slope comes from the crack's direction, and the pieces' tone and
    tilt from their numbers.
  - **Low and Medium**: the block tile, in the same round places as before.
  - **Yard**: its network, 3 to 10 mm wide by age.
  - **Mud**: the crust's plates.

  **Widths**: the first generation is **13 mm × the editor's Width** (`uCrackLook.y`), each later one 60% less at most.
  Yard cracks are 3 to 10 mm; the mud's are 2% of a plate.
- **`Quality.crackNet`**: 1 on every preset. 0 means no worker, no texture, and the shaders compile without the
  network.
- `src/main.ts`: `createRoadUniforms(..., q.crackNet)`; the bake starts after `roadTextures`; `timings.crackNet` and
  `timings.crackNetSlice` record it.

## Look check

Every road stretch was forced to be a cracked place (`uCrackSite` (20, 1, 60, 0), `uCrackLook` (1, 1, 1, 1)), the
worst case. Shots were taken in the game (`?harness=1`, 1920×1080) on High and Medium, by day and at night, with the
network on and with `crackNet:0`.

The views:
- **Ring Road Central, at the eye**: the four headings, plus 30° and 45° down inside a patch.
- **Straight down** from 25, 60 and 150 m, and a 30 m oblique.
- **A concrete yard** at (3048, -6809): from 3 m straight down and at the eye.
- **The laterite road** at (1541, -5810): six puddles, each forced dry for one shot to see the crust.
- **At night**: behind a minibus at the Independence Avenue junction, and down Ring Road.

What was wrong, and fixed:
- **The yard's cracks came out beaded.** There were three causes:
  - the crumbling of a crack's edge was held for each one-texel step and jumped at the next (the bake now carries it
    smoothly along the crack, for every kind);
  - its 3 to 10 mm cracks sat on 42 mm texels (the yard tile is now 768², 21 mm);
  - its relief was taken from the pixels' differences of a crack under a pixel wide, which made a stair of light and
    dark (now only where the crack is a few pixels wide). The crack is drawn by coverage, as the road's are.
- **The pieces' tone and tilt made a checker** of light and dark pieces from 25 m up: halved.

What is seen now:
- **Fatigue**: a long crack down the wheel path, the network grown off it, narrowing generation by generation; the
  patch is unfinished at its edges.
- **No repeat**: from 25, 60 or 150 m, every place shows its own draw.
- **Medium**: block cracking on the worn lanes. Ring Road's fresh lanes stay uncracked on Medium, as before.
- **The dried crust**: curved plates meeting at T-junctions.
- **At night**: nothing lights up along a crack behind the brake lamps.

Not checked:
- Low (it draws the same block tile as Medium).
- Ultra (the same code as High).
- A wet road.

## Perf

How it was taken:
- `crackprof3.mjs` (scratch), on the session's dev server, `?harness=1&night=1`, at 1920×1080, uncapped. The machine
  is an Apple M3 Pro, in Playwright's Chromium.
- The worst case: every road stretch is made a cracked place (`uCrackSite` (40, 1, 60, 0)). That is then switched live
  in the same page against no cracked place at all (`uCrackSite.y` 1 against 0).
- Interleaved, the median of 6 rounds × 240 frames, with a reference pose (600 m up, no road detail) first and last.
- The old cells were measured the same way: the old shader swapped in for one page load, then this one. These are the
  "2nd window" runs below.

Separate page loads differ here by half a millisecond or more, so each cost is the on − off within one page. The first
runs this afternoon were spoilt by another browser loading the GPU (the reference pose at 15 to 26 ms instead of 10),
and are left out.

```
Perf: road crack networks (Quality.crackNet)
Scales with: pixels of road inside a cracked place near the camera (one filtered fetch each); nothing else.
Cost on High (worst case: every stretch cracked, night, on - off in one page, ms):
                     old cells   networks (2nd window)   networks (1st window, ref 10.8 -> 10.7)
  ring, at the eye     +0.23          +0.27                    +0.55
  junction             +0.30          +0.29                    +0.47
  ringdown (road fills +0.34          +0.27                    +0.29
   the frame)
  yard (worn lane)     +0.51          +0.30                    +0.39
  -> the same as the cells within the noise (+-0.25 between windows). In the game, few stretches are cracked
     (uCrackSite (320, 0.35, 14, 0.3)), so the cost in play is a fraction of this.
Cost on Medium (same way, one window each): networks ring +0.01, jn -0.02, ringdown -0.10, yard 0.00;
  old cells ring +0.39 (noisy), jn +0.02, ringdown -0.11, yard +0.26. Medium's Ring Road poses have no cracked
  lanes (its fresh lanes are uncracked on Medium): these say little more than "nothing where there are none".
Draws / triangles / programs: unchanged (no new draw; one define a material, fixed by the preset).
GPU memory (memory.add 'crackNet'): Low 1.6 MB (block), Medium 2.8 (block, mud), High and Ultra 7.0
  (fatigue, block, yard, mud: 2050 x 900 RGBA8, no mips).
Main thread: nothing a frame; once, the atlas sent with renderer.initTexture: UPLOAD_PLACEHOLDER.
Worker (its own, ended when done): High grows and bakes in 1.1 s of wall clock after the road textures are in,
  slices of 400 000 cells looked at; the longest slice 41 ms on a quiet machine, 59 ms on this afternoon's
  (in its own worker: nothing waits on it). Natively (cnex, 600 000 a slice): fatigue 169 + 16 ms bake,
  block 138 + 20, yard 85 + 4, mud 71 + 11.
Download: the crate's wasm, 85 KB.
Bench flight: not run (the flight is mostly in the air, where no road detail is drawn).
Not measured: Low, Ultra; other machines; the upload on a slower GPU.
```

Both network columns above already have the first crack looked up only within 30 cm of the band's middle
(`abs(dwB) < 0.3`, was 0.9). Measured on the baked fatigue tile, its first crack's texels lie at most 18 cm
(11.5 texels) from the middle. The close views were shot again after the change; the crack is unchanged.

## Open

- The paused fix: a repair patch's tar seam is glossy and catches a car's brake and tail lamps as a neon line.
- Other sessions' shaders report an undefined `STONE` in an `#if` (`heroMaterial.ts`, `lines.ts`). Not touched here.
