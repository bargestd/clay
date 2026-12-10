# Road patches on Low and Medium (10 Dec 2026)

Started from the lights session (`lights-session.md`, around line 197): on Medium, at night, a dark rectangle on the Ring
Road's carriageway near local (1105, -4316), seen looking west; High did not draw it; it was there with the local lights
off too.

## What drew it

Shot on Medium at night over the spot (`docs/screens/look/ringrect/`, git-ignored), then every top-level group of the
scene hidden in turn at the 25 m top-down view (a scratch Playwright script, one page). Only hiding `decals_*` took it
away (the lane dashes went with it): a road decal.

It was a **repair patch**, decal kind 9 (`DK.patch`), laid by `scatterBlobs` in `src/gen/roads.ts`. On Low and Medium
(`Quality.roadWear` 0) the generator scatters patches, potholes and oil stains over asphalt as decals. On High and Ultra
the road wear shader draws its own (`roadMaterial.ts patchAt`) and the asphalt gets none of these decals (`worn` in
`roads.ts`), which is why High showed nothing at that spot. The patch at (1098.9, -4311.5) had:

- a random turn (`rnd() * PI`): about 45 degrees to the lanes, a diamond across them;
- a size up to 1.9 m half across and 2.7 m half along (up to 5 by 4 m);
- a soft edge (8 % of its size, about 0.3 m) and one flat near-black (0.022) at 30 to 45 % over the road, no seam:
  from any distance a smudge of shadow, not a cut in the asphalt. By day too (`cmp/top8-med-day`).

## The fix

The patch now draws as High's wear draws its patches:

- `src/gen/roads.ts scatterBlobs`: a patch is turned along the carriageway's nearest edge (`nearestEdge`: the edge of
  the polygon's rings nearest the patch, once a patch at chunk build) and sized as `patchAt`'s: 0.45 to 3.5 m half
  along (most of them short), 0.35 to 1.6 m half across. Its quad reaches `PATCH_M` (0.18 m) past its outline, the
  uv's 0..1, for the ragged edge, seam and tar. The whole quad stays on the polygon: `nearestEdge` also gives the
  distance to that edge and how far the polygon reaches along it both ways, and the patch is cut narrower or shorter
  to fit, or left out where less than 0.2 m by 0.3 m half would be left (the first look check found a patch on Low
  reaching over the edge line to the kerb). Potholes and oil stains are as they were (the random numbers are drawn in
  the same order, and a patch left out is skipped only after its numbers are drawn, so every other blob keeps its
  place, size and turn).
- `src/render/roadMaterial.ts`, the decal shader's kind 9: the outline in metres from the screen's derivatives (as the
  gully grate's), crisp at the pixel, ragged on two in five (hand-laid); the road under it at `patchAt`'s tones
  (fresh 0.56 to 0.68 of the road, old 0.8 to 1.2) through the alpha, so the road's own scan shows through; a thin dark
  seam round it and on three in ten a band of tar. `cutLine` is the wear's `lineCov`, there on every preset.

<!-- results below -->

## Look check

All shots in the game (`:5271`, Playwright, uncapped, 1280 by 800, sounds off), git-ignored, under
`docs/screens/look/ringrect/`:

- **The ring round the patch** (`ring1`, then `ring2` after the edge fix), each on Medium and High by night and by day
  and on Low by day: straight down from 25, 60 and 150 m, an oblique from 30 m, the driver's eye looking west from
  25 m and 60 m off, looking east, from the north and south sides across the carriageway, and 3 m up beside it.
- **Every kind of patch the shader draws** (`var1`, `edge1`), found from the decals themselves (kind 9 and their
  seed): fresh and old, ragged and straight, with tar and without, each from 5 m straight down and from 3 m up at a
  slant, on Medium by day and night and on Low by day; and the densest 100 m of patches, potholes and stains in the
  city (Black Star Square's paving, (2250, -5750)) from 25, 60 and 150 m down and a 30 m oblique.

What they show:

- The Ring Road patch is now a lane-wide rectangle square to the lanes, inside the lane lines: about 2.4 by 2.0 m, a
  fresh patch (0.62 of the road's tone) with the road's own grain through it and a thin seam. From the driver's eye at
  25 m it reads as a darker repair, not a shadow; from 150 m it is under a pixel. By night under the street lights it
  is the same darker repair.
- Old patches are near the road's tone (0.8 to 1.2) and show mostly by their seam, as High's do; the ragged ones have
  a hand-cut edge; three in ten have a band of tar round them.
- Found and fixed in the first pass: on Low a long patch beside a kerb reached over the edge line into the gutter.
  Patches are now cut to the polygon (above). In the second pass the same patch stops in the gutter, inside the
  asphalt, with the edge line drawn over it.
- High and Ultra draw no decal patches (their wear shader draws its own), and every High shot is as it was before
  the change.
- No texture repeats: the patch is the road's own scan, tinted, so there is no tile of its own to repeat; seen from
  25, 60 and 150 m straight down and a 30 m oblique.

Still showing, not this change's work:

- Two patches that overlap make one outline of two rectangles (Black Star Square). That is how two repairs look,
  and High's wear can do the same.
- On High, a thick black wandering line on the Ring Road west of the patch (`w-far-high-*`, by day and night), drawn
  by the wear shader (High only; it was there before this change). It reads as a cable lying on the road more than a
  sealed crack. Not judged against a reference here; the wear shader is another session's.
- The shader errors in the console on these pages are another session's `#if STONE > 0` with `STONE` undefined
  (`heroMaterial.ts`, `lines.ts`, the road's solid program). The decal program compiles.

## Perf

`scratchpad/decalprof.mjs` (a scratch copy of the `tools/profile.mjs` pattern): `:5271` `?harness=1&q=medium&night=1`,
`life=0` (no traffic, so the poses hold still), sounds off. Uncapped Playwright Chromium, 1280 by 800, Apple M3 Pro.
At each pose the `decals_*` layer on and off, 240 frames each, 7 interleaved rounds; a reference pose before and after
the run. Before = the pre-change `roads.ts` and `roadMaterial.ts` put back for one run on the same server, then my
versions restored (nobody else had touched the two files in between). An earlier before run (`before3`) was noisy
(reference 7.52 then 6.17 ms) and is not used.

```
Perf: road repair patches on Low and Medium (decal kind 9 shader, patch shape at chunk build)
Scales with: decal pixels a patch covers on screen (a few dozen patches a chunk on worn asphalt); patches per chunk at build
Frame, before -> after (uncapped interval, median of 7 x 240 frames, M3 Pro, 1280x800, Medium, night):
  ring-back  (1089.9, -4328.8), 1.7 m up, heading 257, down the road: 6.11 -> 6.17 ms; the decals' share 0.12 -> 0.13 ms
  patch-3m   (1101.5, -4314.5), 3 m straight down, the patch filling the view: 8.45 -> 8.37 ms; the decals' share 0.11 -> 0.06 ms
  patch-eye  (1120, -4312), 1.7 m up, 21 m east of it looking at it: 6.50 -> 6.45 ms; the decals' share 0.30 -> 0.21 ms
  references: before 6.13 / 6.14 ms, after 6.15 / 6.13 ms (quiet both times)
Draws: 110/91, 34/30, 109/93 (decals on/off) before and after, unchanged. Triangles: a patch is still one quad
Main thread: none added   Worker: two passes over the polygon's ring points a patch, at chunk build (not timed)
Download: none (no new data; the decals are built in the gen worker as before)
Per preset: low and medium draw the new patch (cost above, Medium measured, Low not); high and ultra draw no decal
  patches (their wear shader draws its own): the decal program carries the new code but no pixel runs it
Bench flight: not run: a decal kind's look on two presets, with no change in draws, triangles or data, and the
  per-pose A/B at its worst case shows no change beyond the frame-to-frame spread
Not measured: Low's frame; the gen worker's chunk time (the edge search is two loops over the rings' points for a
  few dozen patches a chunk); other machines
```
