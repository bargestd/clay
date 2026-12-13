# The Wardrobe verified (Phase K, 22 Nov 2026)

Phase K checks the Wardrobe whole. It ran the §14 matrix (K1), the bench before and after (K2), the look-check from
every side (K3), and an adversarial review (K4). Each gate is as §14 sets it: what fails is listed with its number, and
no gate was loosened. ADR-0027 has the decisions, and `docs/worklog/wardrobe-k-session.md` the work.

The phases' checks with this code:

| Check | Result |
| --- | --- |
| Phase H (`checks/h.mjs`) | 29 of 31. H6 and H8's QA: 8 of 25 artist garments pass or warn (6 at Phase J) |
| Phase I (`checks/i.mjs`) | 16 of 16 |
| Phase J (`checks/j.mjs`) | 28 of 28, with J1's new check of the hide under a ring edit |
| Phase K (`checks/k.mjs`) | 7 of 14: the seven fails are the matrix's gates below |
| The crate | `cargo test`: 157 of 157 (108 unit, 49 in the integration suites). `cargo clippy`: no errors; its warnings are earlier phases' |
| Clay (`npm run check-clay`) | Unchanged since 21 Nov, its overrides intact: nothing of Clay's written |

## K1: the §14 matrix

`tools/human/wardrobe/checks/k.mjs` fits each garment on each §14 body of its bands, at rest and in eight poses, as
the runtime fits it. The poses are arms up, elbows bent, a squat, a sprint, arms up 170°, arms forward, arms crossed
and sitting. It covers 40 garments: each category's fixture in every band, and one artist's garment a category on the
adults. That makes 192 garment-body rows, in 43 s. Every row, pose by pose, is in `phase-k/matrix.md`, the raw
numbers in `phase-k/check.json`, and the QA's pictures of each adult garment in `phase-k/k1/`.

| Check | Result |
| --- | --- |
| Every category twice, imported and tried on | 40 of 40 garments, 192 rows |
| Fixtures: penetration at rest ≤ 0.5 % | 111 of 112 rows |
| Fixtures: penetration over the poses ≤ 2 % | 90 of 112 |
| Fixtures: strain past 0.5 on ≤ 0.5 % of the area | 105 of 112 |
| Fixtures: rigid groups ≤ 0.5 mm RMS | 112 of 112 |
| Artists': penetration at rest ≤ 0.5 % | 70 of 80 |
| Artists': penetration over the poses ≤ 2 % | 49 of 80 |
| Artists': strain past 0.5 ≤ 0.5 % | 66 of 80 |
| Artists': rigid groups ≤ 0.5 mm RMS | 80 of 80 |
| The adults' outfits through the game's 39 clips, each at three moments, in the shoes' stance: ≤ 2 % | Fails: 70 of 80 rows hold; the 10 over are the MH sneakers, 2.86–3.59 % (the worst of the rest 1.67 %) |
| The game's levels' weights sum to 1 ± 1e-5 with ≤ 4 influences | Pass: 1.3e-7 off at most |
| The fit is deterministic: the same hash in a fresh fitter and as the last run's | Pass: `be073c8085cd3` |
| §13.1: the binding ≤ 64 bytes a vertex | Pass: 62 |
| §13.1: every editor level within its category's budget | Pass |

By garment. Penetration is the share of cloth vertices inside the skin. A row passes when it holds every gate. In the
last column, *rest* is penetration at rest, *rom* is penetration in a pose (the range of motion), and *strain* is the
strain.

| Garment | Category | Bodies passing | Worst at rest | Worst in a pose | Worst strain past 0.5 | Fails on |
| --- | --- | --- | --- | --- | --- | --- |
| fixture/infant/vest | top.sleeveless | 0 of 1 | 0.00 % | 2.24 % (infant 1y, arms up 170) | 0.00 % | rom |
| fixture/child/vest | top.sleeveless | 1 of 1 | 0.00 % | 1.85 % (child 6y, arms up) | 0.00 % | — |
| fixture/teen/vest | top.sleeveless | 1 of 2 | 0.00 % | 2.23 % (teen 14y M, arms up) | 0.01 % | rom |
| fixture/adult/vest | top.sleeveless | 8 of 10 | 0.00 % | 2.12 % (adult thin F, arms up) | 0.32 % | rom |
| artist/mh-keyhole-tank | top.sleeveless | 0 of 10 | 0.00 % | 5.92 % (adult heavy F, arms forward) | 4.44 % | rom, strain |
| fixture/infant/tee | top.shortSleeve | 0 of 1 | 0.00 % | 2.03 % (infant 1y, arms up 170) | 0.09 % | rom |
| fixture/child/tee | top.shortSleeve | 1 of 1 | 0.00 % | 1.54 % (child 6y, arms up 170) | 0.00 % | — |
| fixture/teen/tee | top.shortSleeve | 2 of 2 | 0.00 % | 1.64 % (teen 14y M, arms up 170) | 0.07 % | — |
| fixture/adult/tee | top.shortSleeve | 10 of 10 | 0.00 % | 1.95 % (adult muscular F, arms up 170) | 0.35 % | — |
| artist/mh-basic-tee | top.shortSleeve | 9 of 10 | 0.00 % | 1.80 % (adult thin M, crossed arms) | 0.64 % | strain |
| fixture/infant/shirt | top.longSleeve | 1 of 1 | 0.00 % | 1.73 % (infant 1y, arms up 170) | 0.04 % | — |
| fixture/child/shirt | top.longSleeve | 1 of 1 | 0.00 % | 1.06 % (child 6y, arms up 170) | 0.00 % | — |
| fixture/teen/shirt | top.longSleeve | 2 of 2 | 0.00 % | 1.07 % (teen 14y M, crossed arms) | 0.05 % | — |
| fixture/adult/shirt | top.longSleeve | 10 of 10 | 0.00 % | 1.30 % (adult heavy F, elbows) | 0.24 % | — |
| artist/mh-shirt-and-tie | top.longSleeve | 10 of 10 | 0.00 % | 0.74 % (adult heavy M, arms up 170) | 0.33 % | — |
| fixture/infant/shorts | bottom.shorts | 0 of 1 | 0.00 % | 2.91 % (infant 1y, squat) | 0.00 % | rom |
| fixture/child/shorts | bottom.shorts | 0 of 1 | 0.00 % | 3.13 % (child 6y, squat) | 0.00 % | rom |
| fixture/teen/shorts | bottom.shorts | 1 of 2 | 0.00 % | 3.84 % (teen 14y M, squat) | 0.07 % | rom |
| fixture/adult/shorts | bottom.shorts | 3 of 10 | 0.05 % | 3.94 % (adult heavy M, sitting) | 0.38 % | rom |
| artist/mh-jean-shorts | bottom.shorts | 0 of 10 | 0.00 % | 13.68 % (adult heavy F, squat) | 0.13 % | rom |
| fixture/infant/trousers | bottom.trousers | 0 of 1 | 0.00 % | 2.12 % (infant 1y, squat) | 0.00 % | rom |
| fixture/child/trousers | bottom.trousers | 1 of 1 | 0.00 % | 1.99 % (child 6y, squat) | 0.00 % | — |
| fixture/teen/trousers | bottom.trousers | 1 of 2 | 0.00 % | 2.63 % (teen 14y M, squat) | 0.03 % | rom |
| fixture/adult/trousers | bottom.trousers | 5 of 10 | 0.06 % | 2.72 % (adult average M, squat) | 0.21 % | rom |
| artist/mh-classic-jeans | bottom.trousers | 7 of 10 | 0.00 % | 2.06 % (adult muscular F, sitting) | 0.69 % | strain, rom |
| fixture/infant/cap | headwear.hat | 1 of 1 | 0.00 % | — | 0.00 % | — |
| fixture/child/cap | headwear.hat | 1 of 1 | 0.00 % | — | 0.00 % | — |
| fixture/teen/cap | headwear.hat | 2 of 2 | 0.00 % | — | 0.00 % | — |
| fixture/adult/cap | headwear.hat | 10 of 10 | 0.00 % | — | 0.00 % | — |
| artist/bucket-hat | headwear.hat | 9 of 10 | 0.00 % | — | 1.12 % | strain |
| fixture/infant/glasses | eyewear | 1 of 1 | — | — | — | — |
| fixture/child/glasses | eyewear | 1 of 1 | — | — | — | — |
| fixture/teen/glasses | eyewear | 2 of 2 | — | — | — | — |
| fixture/adult/glasses | eyewear | 10 of 10 | — | — | — | — |
| artist/mh-sagerfrog-glasses | eyewear | 10 of 10 | — | — | — | — |
| fixture/infant/shoes | footwear | 1 of 1 | 0.00 % | — | 0.00 % | — |
| fixture/child/shoes | footwear | 1 of 1 | 0.00 % | — | 0.00 % | — |
| fixture/teen/shoes | footwear | 1 of 2 | 0.00 % | 0.05 % (teen 14y F, squat) | 0.66 % | strain |
| fixture/adult/shoes | footwear | 4 of 10 | 1.30 % | 1.16 % (elderly 80y F, arms up) | 1.52 % | strain, rest |
| artist/mh-sneakers | footwear | 0 of 10 | 3.77 % | 3.73 % (adult muscular F, squat) | 0.05 % | rest, rom |
Whole rows: the fixtures 83 of 112, the artists' 45 of 80.

What the fails are:

- **The arms raised:** the vests just over 2 % on some bodies (2.12–2.24 %), at the armholes.
- **The squat and sitting:** the shorts and trousers at the crotch and the seat, up to 3.94 % for the fixture shorts
  and 13.68 % for the MH jean shorts on the heavy woman.
- **The shoes:** the adult fixture shoes are strained past 0.5 on 0.54–1.52 % of their area on the women and the
  elderly man, and 1.30 % inside the elderly woman's foot at rest. The MH sneakers are 3.53–3.77 % inside every foot
  at rest. In the clips, the sneakers are the only garment past 2 %.
- **The keyhole tank:** strained on 0.90–4.44 % of its area and 2–6 % inside the skin in the poses, on every adult.
  Like the oxford, its `.mhclo` binds to MakeHuman helper vertices our base dropped. It is placed in MakeHuman's frame,
  on MakeHuman's default body rather than ours.

The library's full QA (`library.mjs`, Phase H's): 69 of 69 garments packed. Of the 25 artist garments, only the MH
Sagerfrog glasses pass; Bucket Hat, Hats Pack 4, Cap 5, the sunglasses, the MH basic tee, the MH shirt and tie and the
MH fishing hat warn. The other 17 fail on §14's strain or penetration, most of them on the muscular, heavy or elderly
bodies. Two MakeHuman garments (the keyhole tank and the oxford) are placed in MakeHuman's frame, as above.

## K2: the bench

### The street and the flight

`npm run bench` builds the sandbox for production and serves it. It flies Clay's benchmark flight (the CBD ring to
the airport), then stands at three street poses (the kerb, Makola, the junction's eye) with the people on and off, two
rounds each, uncapped, at each preset. Run in headless Chromium on the M3 Pro.

- **Before:** the commit before the Wardrobe's first (18c415e), in a worktree beside this one, with the same Clay and
  data. The street's people are Adam's crowd as it was before the Wardrobe.
- **After:** this commit, with the street's people dressed by the Wardrobe (`humanWardrobe` on at every preset).

Nothing else was built or benched while they ran. The results are `docs/perf/2026-11-22-k-*.json`: the first pair
(`k-before`, `k-after`), each build again (`-ab`), and the two alternated pairs (`-il1`, `-il2`); the dressed crowd
`k-crowd-dressed.json`, with its picture in `phase-k/crowd.png`.

**The flight, run by run.** Each run is a fresh browser on a cold cache. The order is the order they ran in.

| Preset | Run | Build | p50 | p99 | GPU ms | Draws avg (max) | Triangles avg (max) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| low | 1 | before | 2.48 | 7.56 | 2.39 | 46 (59) | 0.36 (0.54) M |
| low | 2 | after | 2.35 | 4.60 | 2.24 | 46 (59) | 0.35 (0.53) M |
| medium | 1 | before | 3.77 | 13.18 | 6.29 | 129 (154) | 1.01 (1.34) M |
| medium | 2 | after | 3.93 | 8.84 | 6.54 | 129 (153) | 1.01 (1.40) M |
| high | 1 | before | 9.59 | 20.09 | 32.55 | 417 (738) | 4.19 (7.27) M |
| high | 2 | after | 10.44 | 23.28 | 35.95 | 418 (738) | 4.19 (7.25) M |
| high | 3 | after | 10.02 | 37.29 | 36.61 | 418 (704) | 4.19 (7.02) M |
| high | 4 | before | 9.81 | 25.02 | 34.27 | 417 (689) | 4.17 (6.97) M |
| high | 5 | before | 9.97 | 43.65 | 37.23 | 416 (688) | 4.19 (6.85) M |
| high | 6 | after | 9.66 | 21.63 | 33.93 | 416 (690) | 4.18 (7.13) M |
| high | 7 | before | 9.57 | 20.08 | 32.51 | 417 (690) | 4.19 (6.89) M |
| high | 8 | after | 9.59 | 20.00 | 32.46 | 417 (740) | 4.19 (7.26) M |
| ultra | 1 | before | 23.40 | 51.78 | 100.19 | 517 (893) | 5.88 (9.24) M |
| ultra | 2 | after | 25.19 | 67.59 | 111.09 | 516 (932) | 5.88 (9.85) M |
| ultra | 3 | after | 24.47 | 114.15 | 113.10 | 517 (931) | 5.88 (9.74) M |
| ultra | 4 | before | 23.59 | 52.54 | 100.42 | 516 (883) | 5.88 (10.02) M |
| ultra | 5 | before | 23.99 | 121.01 | 113.18 | 518 (884) | 5.90 (9.99) M |
| ultra | 6 | after | 24.05 | 130.09 | 113.28 | 518 (873) | 5.91 (9.85) M |
| ultra | 7 | before | 23.96 | 127.87 | 112.07 | 517 (880) | 5.89 (9.91) M |
| ultra | 8 | after | 24.02 | 123.68 | 112.82 | 519 (895) | 5.91 (9.76) M |

**The street poses** (the first before and after runs, two rounds each). People on: the frame's p50, its draws and triangles.

| Preset | Pose | ms, before → after | Draws | Triangles |
| --- | --- | --- | --- | --- |
| low | kerb | 2.33 → 2.36 | 61 → 60 | 0.40 → 0.40 M |
| low | makola | 2.42 → 2.41 | 63 → 61 | 0.44 → 0.45 M |
| low | junction-eye | 2.03 → 2.15 | 57 → 57 | 0.31 → 0.31 M |
| medium | kerb | 3.09 → 2.99 | 134 → 135 | 1.02 → 1.02 M |
| medium | makola | 2.88 → 2.79 | 88 → 89 | 0.80 → 0.79 M |
| medium | junction-eye | 2.98 → 2.86 | 128 → 128 | 0.87 → 0.89 M |
| high | kerb | 9.89 → 10.26 | 506 → 541 | 4.04 → 4.30 M |
| high | makola | 8.16 → 8.38 | 313 → 306 | 3.03 → 3.04 M |
| high | junction-eye | 7.74 → 8.13 | 398 → 338 | 2.71 → 2.33 M |
| ultra | kerb | 33.47 → 34.09 | 558 → 555 | 4.74 → 4.79 M |
| ultra | makola | 23.84 → 24.18 | 328 → 357 | 3.84 → 4.08 M |
| ultra | junction-eye | 26.96 → 27.58 | 481 → 472 | 4.09 → 3.85 M |

**The Wardrobe's own cost on the street** (`tools/human/crowd_bench.mjs --dressed`): Adam's crowd at each preset's people cap, undressed and dressed on the same build, interleaved over three rounds. The GPU's time a frame, at Clay's bench view and at 160 × 90, where the vertex stage is most of the frame.

| Preset | View | Undressed → dressed | Added | Noise | Draws | Triangles |
| --- | --- | --- | --- | --- | --- | --- |
| low | 1280x720 | 0.625 → 0.769 ms | +0.144 | 0.327 | 12 → 12 | 59700 → 59700 |
| low | 160x90 | 0.204 → 0.135 ms | -0.069 | 0.511 | 12 → 12 | 59700 → 59700 |
| medium | 1280x720 | 0.792 → 0.905 ms | +0.113 | 0.261 | 19 → 19 | 151510 → 151510 |
| medium | 160x90 | 0.339 → 0.336 ms | -0.003 | 0.715 | 19 → 19 | 151510 → 151510 |
| high | 1280x720 | 0.865 → 0.961 ms | +0.096 | 0.080 | 24 → 24 | 490940 → 465029 |
| high | 160x90 | 0.684 → 0.382 ms | -0.302 | 0.934 | 24 → 24 | 490940 → 465029 |
| ultra | 1280x720 | 0.877 → 0.922 ms | +0.045 | 0.189 | 23 → 23 | 625710 → 607503 |
| ultra | 160x90 | 0.670 → 1.021 ms | +0.351 | 0.602 | 23 → 23 | 625710 → 607503 |

What the gate says, and what it measures:

- **The first pair:** at low and medium the after is the same as the before or better on every measure. At high and
  ultra the gate called its p50 and p99 worse: high +8.9 % and +15.9 %, ultra +7.6 % and +30.5 %.
- **That was the machine, not the build.** Clay's perf-gate skill says to confirm a flight difference with a
  same-build A/B.
  - Each build run again (runs 3 and 4) stayed where it had been, so the order the runs went in was what differed.
  - Run alternately (runs 5–8), the two builds are level. At ultra the p50 is 23.99 and 23.96 ms before against
    24.05 and 24.02 after, and the GPU time 113.2 and 112.1 ms against 113.3 and 112.8. The gate calls both alternated
    pairs at ultra the same on every measure.
  - At high, one alternated pair is better (p50 −3.1 %). The other is the same in time, but one frame's maxima are
    over the gate's margin (740 draws, 7.26 M triangles). The before's own first run reached the same (738, 7.27 M).
    The averages are the same in every run of both builds.
- **What the flight and the poses can't show:** the sandbox's street page is Clay's game with Clay's people, drawn by
  Clay's code. Adam's people join it at integration (Phase 12). So these runs measure what the Wardrobe's code
  costs by being in the page, not its clothes. That cost is nothing at run time: its workers start when its window
  opens, and the page downloads 0.03–0.04 MB more. The poses' draws and triangles vary with where Clay's people stand.
- **The absolute gates fail in every run of both builds.** For example, the before at high has a p50 of 9.59 ms against
  a gate of 7, and 7.27 M triangles against 6. At every preset the worst frame and the download to flyable are over.
  That is Clay's city in the sandbox on this machine, the same before and after.
- **The Wardrobe's own cost** is the last table, its clothes on Adam's crowd:
  - the same draws at every preset, and the same or fewer triangles;
  - the time within noise except for two additions that came back in Phase J's run at the same size: +0.096 ms at
    high's 1280 × 720 and +0.35 ms at ultra's 160 × 90, each over its noise in one of the two runs;
  - about 1 % of a high frame. It stays recorded as the dressed crowd's cost, for Kobina.

### §13.1's offline budgets

| Operation | Budget | Measured |
| --- | --- | --- |
| Fit one garment at the editor level, in the worker | ≤ 8 ms median | 4.4 ms (J1, Node, one thread) |
| Fit an outfit of six at the editor level | ≤ 40 ms median | 25.15 ms |
| Fit at the near level | ≤ 1.5 ms a garment | 1.08 ms |
| Import a 20k-vertex garment, the QA apart | ≤ 10 s | 1.17 s for 19,096 vertices (H) |
| Binding data a vertex | ≤ 64 bytes | 62 (K1) |
| Per-frame cost | skinning only; no extra draws on the street | Skinning only: no fit runs per frame. The street's draws are in the table above |
| Triangles at the editor level | top 12k, bottom 10k, footwear 8k, hat 4k, eyewear 3k | every garment within (K1) |
| A street variant, body and outfit | near ≤ 7k, middle ≤ 1.6k, far ≤ 450 | 34 variants: near 5272–6988, middle 1560, far 430 (J6) |
| The game at each preset's people cap | passes `gate.mjs` against the before | The table above. The game's own run waits for integration |

The editor also measures the outfit's overlays (the hidden regions and the strain) after each fit. With them, an
outfit of six takes 99.56 ms. They run only when the editor asks and are not part of §13.1's fit.

## K3: the look-check

### Offline, every garment from every side

`tools/human/wardrobe/look_check.mjs` fits each garment with the runtime's Fitter, as the worker does, on each §14
body of its bands. It draws the fit from the front, the left, the back and the right. There are 46 sheets in
`phase-k/look/`:

- one for each adult fixture and each artist garment, on the ten adult bodies;
- one for each minors' fixture kind, with its teen F, teen M, child and infant rows, the base layer under each (W12);
- `outfits.png`: the fixture outfit and an artist outfit (the basic tee, the classic jeans, the sneakers, the Bucket
  Hat and the Sagerfrog glasses), each on four bodies.

Every sheet was looked at. The QA passed or understated each of the first four faults below; they were found only
by looking.

**Fixed, then shot again:**

| Garment | What the look-check found | The fix |
| --- | --- | --- |
| Sunglasses Pack 0 | The arms pointed forward, out in front of the face | The editor level's cut had removed the hinges and tips, which fell to vertex 0 on the front; each is now the nearest kept vertex of its own part |
| Sunglasses Pack 0, MH Sagerfrog | The temples ran into the head (10 mm and 1 mm) | Each temple swings out about its hinge until it clears, at most 25° |
| Zip-up hoodie | A web of cloth from each arm to the hem | Its sleeves and side panels are read by their own UV panels when it is unposed: no stretched triangles left |
| Infant shirt (and tee, three-quarter-sleeve top, vest) | The shirt ballooned round the infant | The chest band as a share of the armpit's height over the waist, the body's band centred on its box: no longer widened |
| The street's office and suit men | The MH oxford sits 24–31 % inside every adult foot, the forefoot bare | They wear the fixture shoes; the oxford stays in the library, failing |
| The look-check's own frames | Hats, glasses and shoes off the picture's middle from the side; Cap 5's visor cut off | Each framed on the head or the feet, centred in depth |
| Fixture shoes | Both collars named on the left shoe | The rims found piece by piece at smaller folds, and a side's opening never across the midline |

**Seen and left, as made or minor:**

| Garment | What shows |
| --- | --- |
| MH keyhole tank | Made on a woman: on the men its cups stand off the chest |
| T-shirt zip | A ragged hem, with specks of skin through it |
| V-neck long sleeve | Oversized as made; the sleeves reach over the hands on every body |
| Woven pant | A pale line down the side seams |
| MH classic jeans | A fold at the heavy woman's knees |
| Zip-up hoodie | Specks at the seams and a fold down the front |
| High heels | On the men, the toe tips and heel backs show through |
| MH sneakers | Specks of skin at the eyelets, and on the men at the back of the heel |
| Bucket Hat | Sits low on the women |
| Cargo pants | The waistband stands off the waist |
| Fixture shorts (every band) | Jagged hems at the back: the fixture's hem follows the skin's triangles |
| Fixture shoes (every band) | A thin gap above the sole from the side, as built |
| Infant jacket and jumper | Ragged hems, and the body bunches |
| Eyewear (every pair) | The temples and their hooks stand a little wide of the head: the cost of clearing it |

**Right on every body, from every side:**

- the MH basic tee, jean shorts and shirt and tie;
- the sporty tee, tank top, tie-dye tee, colour-block tee and cargo shorts;
- Hats Pack 4, the MH fishing hat and Cap 5 (its visor is there from the side; the earlier note was the frame);
- the adult fixtures: the tee, trousers, jumper, vest, shirt, jacket, cap and glasses;
- the minors' fixtures: the vest, tee, shirt, trousers, jumper, cap, shoes and glasses, the teens' and child's jacket.

### In the browser

The editor window (`human.html`, the Wardrobe dock) and the sandbox's street people (`crowd-bench.html?dressed=1&show=<variant>`), shot in the browser. The shots are in `phase-k/browser/`.

- **The editor:** the MH basic tee, classic jeans and sneakers on the default man, from the front, the side, the back and the other side (`editor-outfit-*`). Each sits as the offline sheets show it.
- **The editor, the review's 4a:** the jeans' whole Length at 70 %. They end at mid-calf, with the skin whole below the hems and between the tee and the waist. With the hidden-regions overlay, the hidden skin stops near the knees at 70 % and runs to the ankles at 100 % (`editor-jeans-*`).
- **The street:** man-1 undressed and dressed at the near, middle and far levels, from the front, the left, the back and the right (`street-man-1-*`). The girl, with the base layer on her undressed levels and her top and trousers over it, from the front and the back (`street-girl-*`). At the far level (430 triangles) a shoe's colour runs up the shin, a few pixels at that distance.
- **Found and fixed:** no ring edit could be made from the keyboard. The editor window's shortcuts ran first and caught a focused slider's keys: Home sent the camera home, a digit framed the body, and the arrows changed the character. A focused slider now keeps its own keys (`HumanWindow.tsx`). The 70 % shots above were made with it.
- **Found and left:** the skin material declares 17 samplers where this GPU allows 16, and three.js warns on each draw. It has done so since the hair's scalp map (Adam Phase 8, before the Wardrobe), with or without garments.

## K4: the adversarial review

A separate agent that hadn't written the code reviewed it against the PROMPT, the ADRs and Clay's rules. It was
given the code and the spec, not my conclusions, and changed nothing. Each finding was checked against the code
before it was fixed.

| # | Severity | Finding | Fixed |
| --- | --- | --- | --- |
| 1 | High | The street's 1-in-40 print went on every top, casual and formal included (W15, ADR-0015) | The print is a print outfit's own; `kindShares` gives the print kinds 1 in 40 of each sex. None is packed yet |
| 2 | High/medium | A garment with no openings (eyewear, the Air Max) took its whole edit twice: 110 % showed as 121 % | It takes its whole edit once |
| 3 | Medium | Cloth no opening reaches (a shoe's sole, most of the hoodie) was bound wholly to opening 0 | It takes the rings of the nearest reached vertex, as the comment said |
| 4a | Medium | The body's hide never saw the rings: a hem moved up left the skin under the old extent hidden, a hole | A garment's mask takes its rings' change: F1's rays from the cloth as fitted and as edited, the difference applied to the mask; a drag's previews keep the mask (J1's new check: 492 triangles shown at 70 %, in 67 ms) |
| 4b | Medium | The layers over a ring-edited garment fitted over it as made: a widened hem went through the jacket | Each layer's key carries the edits under it, and an edited layer goes on the stack as edited |
| 5 | Medium | A stance that threw was remembered as measured: the next calls returned flat feet and no error | Marked reposed only once the stance is measured |
| 6 | Low | The layer cache's bytes drifted up on a replaced entry, and the eviction could stop early | The old bytes taken off; the newest entry goes last |
| 7 | Low | The QA counted the binding at 50 bytes a vertex; it is 62 at K = 4, and eyewear has none | 62, read as the format packs it; none for eyewear |
| 8 | Low | An untrusted glTF could ask for a 25 GB array, or a shared node chain be walked exponentially | The accessor's count checked first (at most 2^24 numbers); a node reached twice refused |
| 9 | Low | A ring's drag ignored the whole's edit, so with the whole edited the drag jumped | The pointer taken back through the whole's edit first |
| – | Latent | The tuck used the top's band reference with the bottom's cloth | A top and a bottom on different bands' references are worn untucked, with an issue |
| – | Minor | A failed hat volume after the fit left the driver and worker out of step | The hair is left as grown, with an issue; the fit's reply is whole |
| – | Minor | The Fitter kept every garment it had bound | At most 48, the least recently worn freed first, never one worn |
| – | Minor | `hero.ts` ignored a garment's default tuck | An item that doesn't say takes its garment's default (Q7) |

The reviewer checked and found right: W11 and W12 in the outfit's rules and the panel, the minors' street meshes over
the base layer, no extra street draws, the street's 18 bones a prefix of the 48, the zip's and the garment server's
path checks, HGLD's bounds, the worker's transfers and the driver's race guards. It didn't review the importer's align,
detect and settle, or the Rust fit, skin and hide internals; the matrix and the look-check cover those by their
results.

## Open

- **The QA's fails above**, most of them on the extreme bodies in the deep poses: the bottoms in the squat, the shoes,
  and the artists' garments made loose or on one body. Each is a garment's or the fit's work, not hidden by a gate.
- **The MH oxford and keyhole tank:** their `.mhclo` files bind to MakeHuman helper vertices our base dropped. The
  oxford sits 24–31 % inside every foot, and the street's men wear the fixture shoes until it is remade.
- **The skin's 17th sampler** (Adam's, since Phase 8): over the 16 this GPU allows.
- **Integration** (Adam Phase 12, on Kobina's go-ahead): Clay's own bench, gate and look-check in the game.
