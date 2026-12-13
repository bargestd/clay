# Bespoke Phase 1 session (23 Nov 2026)

Phase 1 (P1.1–P1.7) is Bespoke's tube core and its unisex line. It reads the body, builds tubes through its sections,
and makes two blocks from them: the bodice and the trouser. They are made into a tee (crew and V) and trousers (tight
and loose) on the child, teen and adult references. Each level is made at its own density and goes into the importer's
`compute` with no reducer. Each garment is packed with its recipe. The street's tee and trousers fixtures are remade
from these recipes and the street repacked. No dependency was added. Clay was only read.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/body.ts` | P1.1 | A band's reference at a sex as the blocks read it: regions (the rig's), landmarks, smoothed normals, sections by a plane per region, a region's border, the nearest and deepest point, signed distance |
| `src/human/wardrobe/bespoke/tube.ts` | P1.2 | Rings: a section's hull grown by its width and depth ease and the clearance, clipped, held, resampled by angle between fixed meridians (the seams); hulls, offsets, Coons patches, polylines |
| `src/human/wardrobe/bespoke/mesh.ts` | P1.2 | The sheet (rows, runs, panels, openings) made a garment. It pushes the surface out of the skin at points and across faces (coarse levels), takes UVs in metres per panel (relaxed by shape matching), and adds the inner surface and a rim round every opening. A coarse level gets a facing inside each opening, or the outer surface alone |
| `src/human/wardrobe/bespoke/make.ts` | P1.3, P1.4 | The bodice: the torso tube, hung and bridged at the front and back; the armholes; the crew neckline (on a smoothed neck base, lifted off the trapezius) and the V (its sides laid on the chest); the shoulder seams on the skin; the yokes; the sleeves with their caps. The trouser: the waist tube and the seat; the crotch bridge; the legs with their ease grown to the knee and held by the calf; the patch from the legs to the waist. The five levels and their targets; the cloth as `compute` takes it |
| `src/human/wardrobe/import/pipeline.ts` | P1.4 | `ImportOptions.made`: the levels taken as made, each one's target from the street's own hide (`STREET_HIDE`); `line` and `recipe` on the manifest |
| `src/human/wardrobe/bespoke/recipe.ts` | P1.6 | A loose bottom bound as `regular` (the `loose` cage's thighs cross under the crotch, and the cloth there was bound to the other leg) |
| `tools/human/bespoke/lib.mjs` | P1.4 | `makeGarment`: a recipe made on a band's reference at its line's sex, its levels refitted to compute's targets, imported (it stands for the work order's `make.mjs`) |
| `tools/human/bespoke/pack.mjs` | P1.5 | Each recipe on each of its bands, tried on by the QA and packed as any garment, `bespoke/<band>/<id>` with `recipe.json` beside it |
| `tools/human/bespoke/recipes/unisex-{tee-crew,tee-v,trousers-tight,trousers-loose}.json` | P1.5 | The four recipes (the tee: hip hem, regular ease, shaped cut; the trousers: full length, mid rise; tight is slim and fitted, loose straight and loose) |
| `tools/human/bespoke/look.mjs` | P1.6 | Every Bespoke garment, fitted by the runtime's Fitter from the packed library, on every §14 body of its band from four sides and close up front and back; the fixture beside it; the four street levels; the outfit with its partner |
| `tools/human/bespoke/checks/1.mjs` | all | The phase's check |
| `tools/human/wardrobe/street_pack.mjs` | P1.7 | The adults' trousers and the minors' tee, jeans and trousers from the recipes |
| `tools/human/wardrobe/lib.mjs` (`png`) | P1.6 | Each row filtered as libpng chooses: the look sheets about a third of their unfiltered size |
| `ATTRIBUTION.md` | P1.5 | The twelve garments, CC0, ours |

## The check (`docs/adam/bespoke/phase-1/check.json`)

`node tools/human/bespoke/checks/1.mjs`: **15 of 15**.

- **P1.4:** all 12 garments (4 recipes × 3 bands) made through `compute` with their own levels and no reducer. The
  editor level is within the category's budget: tees 6,000–10,816 of 12,000, trousers 9,536–9,792 of 10,000. The close
  and near levels are within the street's targets (what the body hides there), 12 of 12 each. Near: the tees 496–848
  against 737–907, the trousers 1,088–1,488 against 1,467–1,640.
- **P1.6, the matrix:** 10 adult bodies, 2 teens and 1 child, at rest and in 8 poses, against the fixtures' rows from
  Phase K. **52 of 52 rows whole, none worse.**

  | Recipe | Child | Teen | Adult |
  | --- | --- | --- | --- |
  | tee, crew | 1 of 1 (fixture 1) | 2 of 2 (2) | 10 of 10 (10) |
  | tee, V | 1 of 1 (1) | 2 of 2 (2) | 10 of 10 (10) |
  | trousers, loose | 1 of 1 (1) | 2 of 2 (1) | 10 of 10 (5) |
  | trousers, tight | 1 of 1 (1) | 2 of 2 (1) | 10 of 10 (5) |

  The worst: at rest 0.00 %; over the poses 1.88 % (the loose trousers on the muscular man, squatting); strain past 0.5
  on 0.44 % of the area at most (the heavy woman in the loose trousers).
- **UVs in metres:** each garment's median scale by area is 1.007–1.013. At least 99.74 % of the area is within
  0.8–1.25 (the child's V tee). For comparison, the artists' MH garments score 81–85 % on the same measure.
- **Clean hems:** 12 of 12 closed and manifold; 42 of 42 openings simple loops of the outer surface. No corner is past
  36.9° except the V's point (112.5–118.3°, with ≤ 36.5° next to it).
- **P1.5:** 12 of 12 packed and read back the same by both sides, with `recipe.json` beside each.

The middle and far levels are over their targets (the tee's far 80 against 24–36, the trousers' 112 against 88–102).
The check notes this but doesn't count it. The street never draws them: it paints both levels onto the body, as it did
with the fixtures (`street_pack.mjs`: "the garments' own middle and far levels … are too coarse to cover the body").

## Found on the way

- **UVs:** shear in the yokes left 95.25 % of the area within range. Each panel's UVs are now relaxed by shape
  matching (a 2D Procrustes fit per quad, averaged per grid cell, 40 rounds): 99.74 % at the least.
- **The crew neckline** turned 47° behind the shoulder seam: the push-out moved points there by up to 8.8 mm where the
  trapezius stands out. Two fixes: the neck's base is a 4-harmonic fit round the neck, and the neckline is lifted off
  the skin along the normal (smoothed round the neck). A radial lift widened the neck by 2 cm, so it isn't used.
- **The child's V** turned 49° where its straight sides cut through the chest. Each side is now laid on the skin at the
  clearance.
- **Under the bust,** the rings followed the body in and a shelf stood there on every woman, the oldest worst. The
  front and back now fall no faster than 0.35 going down, and are closed over hollows tighter than a 10 cm parabola. The
  waist, a wide hollow, is kept. All 26 tee rows are whole.
- **The coarse levels** showed skin through their faces. A face is now pushed out at nine points, not only at its
  corners.
- **The seat:** a dip taken point by point left a column of facets where the seat turns to the hip. Smoothing it down
  to no more than each point's own let a heavy woman's strain reach 0.60. Each point now takes the larger of its own and
  the smoothed dip: the heavy woman's strain is 0.44 loose and 0.33 tight, and the muscular man's squat 1.88 % and 1.76 %.
- **The knee:** a loose leg's back stepped in 3 cm behind the knee. The calf's hold is now blended in from 12 cm above
  the knee to 5 cm below it.
- **A loose bottom's cage:** inflated 2 cm, its thighs crossed under the crotch. It is now bound as `regular`.

## The look (`docs/adam/bespoke/phase-1/look/<recipe>.png`)

`node tools/human/bespoke/look.mjs` draws each recipe on the runtime's own fit, from the packed library. Each sheet
has 25 rows: every §14 body of each band (10 adults, 2 teens, 1 child) from the front, left, back and right, plus
close up front and back. A top is shown at its neckline, a bottom at its seat and crotch. Then the fixture on the
band's first body, the close, near, middle and far levels front and back-left, and the outfit worn with its partner.
All four sheets were looked at in full, crop by crop.

Seen, and none of it is breakage at the levels the game draws (editor, close, near):

- No skin through the cloth on any body or band at the editor, close or near level. The necklines (crew and V) and
  the hems are clean all round. The V shows the base layer inside it on the minors, as it should.
- The child's crew neck sits a little wider than the fixture's, which hugs the neck. It reads as a crew, not a boat
  neck.
- Under the bust, the cloth bridges from the bust down. A soft shadow marks where it meets the body again, deepest on
  the elderly woman.
- The sleeves' caps stand a little proud at the shoulder point.
- The loose seat shows 1–2 mm ring steps on its sides under flat shading, and the crotch a small front fold.
- The loose trousers' waist sits higher than the fixture's at mid rise.
- **The middle and far levels** are boxy and let skin through: the trousers' far level at the front of the crotch, the
  middle level at the back of the waist, and a block stands out at the seat. The street never draws them (it paints
  those levels). If they are ever drawn, they need making again.

The street's pictures (`docs/adam/wardrobe/phase-j/street-<variant>.png`, by `street_sheet.mjs`) were drawn
again and all ten looked at. At the near level the girl, boy, teens and women wear the Bespoke tee and trousers whole.
The loose seat is faceted in profile at the near level's ring count, as the fixtures' near levels were. The middle
level's painted ankles show the same wedges as before.

## The street (P1.7, `docs/adam/wardrobe/phase-j/street.json`)

`node tools/human/wardrobe/street_pack.mjs`: 34 dressed variants, none over budget, the middle and far levels painted
on all 34 as before. **The same draws:** no level changed mode. **Near triangles: 1,267 fewer in all** (the middle
and far levels are painted, so they are the same).

| Variants | Near triangles, before → after |
| --- | --- |
| the adults' 14 with the trousers (women's top-and-trousers, men's chinos, polo, office, suit) | 42–257 fewer each |
| the adults' 9 in the artists' tee and jeans | the same |
| the minors' 11 (girl, teen girl, boy, teen boy) | **16–171 more each** (girl top-and-trousers 5,819 → 5,963; teen girl 5,997 → 6,168; boy tee-and-jeans 5,905 → 5,921) |

So "no more triangles" holds in total and for every adult, but **not for each child or teen.** Every variant is still
within the 7,000 budget: the most is 6,336, the teen boy in a tee and shorts. There are two causes:

- **The body hidden under the clothes:** a loose leg's hem stands off the ankle, so the skin there is drawn. The child's
  crew neck also hides a little less than the fixture's. The body loses 35–182 fewer triangles to the hide.
- **The tee's near level** is a little denser than the fixture's: child 640 against 556, teen 848 against 754.

Two other levers were tried and dropped. A coarser near spacing (4.5 cm) made the child's near level denser (792), not
lighter. A facing in place of the near level's inner surface added 907 triangles in all. In both cases the near level's
count is set by its target, "what the body hides there", not by its spacing. Bringing the minors under the fixtures
would mean a near target lower than P1.4's. That is left for Phase 7, where the street is drawn from recipes under
§11.1's budgets.

## The bench (`docs/perf/2026-11-23-bespoke1-{before-,}crowd-dressed.json`)

```
Perf: the street's tee and trousers made by Bespoke (P1.7)
Scales with: the dressed variants at the near level (34; one draw a variant a level, as before); the crowd's people by preset, as before
Dressed crowd, before (the fixtures) -> after (Bespoke), the GPU's time a frame (crowd_bench.mjs --dressed, 3 rounds x 180 frames, Apple M3 Pro, headless Chromium, uncapped):
  high 1280 x 720: 0.940 -> 0.933 ms      high 160 x 90: 1.162 -> 1.156 ms
  ultra 1280 x 720: 0.917 -> 0.810 ms     ultra 160 x 90: 1.089 -> 1.096 ms
  low 0.775 -> 0.757 ms, medium 0.903 -> 0.906 ms (1280 x 720; neither draws the near garments' change)
Draws: the same at every preset (12, 19, 24, 23). Dressed triangles: high 465,029 -> 463,603, ultra 607,503 -> 606,835, low and medium the same
Dressed over undressed, after (K2's measure, Phase 7's gate): high 1280 x 720 +0.061 ms (noise 0.535), ultra 160 x 90 +0.529 ms (noise 0.101)
Main thread, worker: unchanged (the clothes are made at pack time). Download: the street pack 9,657 -> 9,786 KB (+129 KB, the minors' variants)
Bench flight: not run. The change is the street pack's data and the crowd page draws it; the crowd bench is its measure, as in Phases J and K
Not measured: phones and the Low and Medium hardware; the before and after ran one after the other, not alternated
```

The two runs differ by less than their noise at every preset. The dressed crowd costs no more with Bespoke's clothes.

## Open

- The minors' near triangles, above (Phase 7).
- The middle and far levels, if they are ever drawn.
- The straight cut's hang and the wide leg are written but not checked here (Phase 5's).
- `tools/human/bespoke/lib.mjs` stands for the work order's `make.mjs`.
- `runtime/fitter.ts` `prepare` maps a level's `loopVertexIds` through that level's `cloth.of`. Below level 0 that may
  pick the wrong vertices for a made garment (seen in a scratch coverage script; the street pack takes its loops at
  level 0 and is unaffected). Worth a look.
