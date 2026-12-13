# Wardrobe Phase K session (22 Nov 2026)

Phase K (K1–K4) is the Wardrobe's verification:

- K1, the §14 matrix run and its numbers recorded;
- K2, the bench before and after at every preset, gated;
- K3, the look-check from every side, offline and in the browser;
- K4, an adversarial review by an agent that didn't write the code.

ADR-0027 records the decisions, and `docs/adam/wardrobe/verification.md` the results. No dependency was added.
Clay was only read. Phase K is the last phase: there is no Phase L. Integration (Adam Phase 12) waits for
Kobina's go-ahead.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `tools/human/wardrobe/checks/k.mjs` | K1 | The §14 matrix: every garment on each body of its bands, at rest and in eight poses (the crossed arms new), then the weights, the determinism hash, the binding and the budgets |
| `tools/human/wardrobe/look_check.mjs`, `lib.mjs` | K3 | Every fixture and artist garment on each §14 body of its bands from four sides; the head's and the feet's frames centred in depth |
| `wardrobe/fit/rigid.rs`, `mod.rs` (`shape_shell`), `runtime/heel.ts` (`footAtBall`, `shellScales`) | K1 | A shoe worn as one shell grown to the foot's length, width and height over its own sole |
| `import/pipeline.ts` (`rimLoops`), `categories/openings.rs` | K1 | The rims found piece by piece at smaller folds; a side's opening never takes a loop across the midline |
| `runtime/fitter.ts`, `cloth.ts` (`ringEdits`), `mod.rs` (`fit_under`) | K4 | The layers over a ring-edited garment fit over it as edited; the cache's bytes; the stance; the tuck by default and across bands; the garments made ready capped at 48 |
| `runtime/cloth.ts` (`ringsOf`, `applyRings`) | K4 | A garment with no openings takes its whole edit once; the pieces no opening reaches take the nearest reached vertex's rings |
| `runtime/streetPalette.ts` (`kindShares`), `apps/sandbox/crowd-bench.ts`, `checks/j.mjs` | K4 | The print only on a print outfit; the print outfits 1 in 40 of each sex |
| `import/read.ts` | K4 | An accessor's count checked before it allocates; a glTF node reached twice refused |
| `import/qa.ts` | K1, K4 | The binding counted at 62 bytes a vertex; none for eyewear; the shells shaped as the runtime shapes them |
| `editor/human/wardrobe/gizmo.ts` | K4 | A ring's drag measured back through the whole's edit |
| `runtime/worker.ts` | K4 | The hat's inside for the hair failing leaves the fit's reply whole |
| `import/pipeline.ts` (`keptOf`) | K3 | An eyewear landmark the editor level's cut removed goes to the nearest kept vertex of its own part |
| `import/pipeline.ts` (the frame) | K3 | A pair of glasses facing −z turned 180° before it is framed |
| `categories/eyewear.rs`, `mod.rs`, `import/qa.ts` | K3 | A temple still in the head swung out about its hinge, at most 25°, and reported; the front pushed six rounds |
| `import/pipeline.ts` (`unposeArms`, `clothReach`, `nearestAlong`) | K3 | A garment's sleeves and legs read by their own UV panels when it is unposed; pockets kept with the torso |
| `import/pipeline.ts` (`girthCentre`, `widen`) | K3 | A top's chest band as a share of the armpit's height over the waist; the body's band centred on its box's middle |
| `tools/human/wardrobe/street_pack.mjs` | K3 | The office and suit men's leather shoes are the fixture shoes |
| `runtime/fitter.ts`, `protocol.ts`, `worker.ts` | K4 | A ring-edited garment's hide takes its rings' change: F1's rays as fitted and as edited, the difference applied to its mask, the last twelve kept; a drag's previews keep the mask (`quickHide`) |
| `editor/human/wardrobe/driver.ts` | K4 | A drag's preview asks for the quick hide, under its own key, apart from the fit when the drag ends |
| `editor/human/HumanWindow.tsx` | K3 | A focused slider keeps its own keys from the window's shortcuts |
| `tools/human/wardrobe/checks/j.mjs` | K4 | J1's hide under a ring edit; J7's collars and its refit of the layers over an edit |
| `docs/adam/wardrobe/verification.md` | K1–K4 | The record: the matrix, the bench, the look-check, the review |

## The bench (K2)

| Run | What | Result |
| --- | --- | --- |
| `npm run bench -- k-before` (18c415e) and `k-after`, every preset | the flight and the street poses | low and medium the same or better; high and ultra worse on the first pair |
| each build again at high and ultra (`-ab`), then alternated (`-il1`, `-il2`) | the flight | level: ultra p50 +0.3 %, the gate's "same"; high one pair better, one the same but a frame's maxima |
| `crowd_bench.mjs --dressed` | the dressed crowd on one build | the same draws, the same or fewer triangles; +0.096 ms at high 1280 × 720 (noise 0.08), +0.35 ms at ultra 160 × 90 (noise 0.60), as at Phase J |
| `npm run gate` on each build alone | Clay's absolute gates | both builds fail the same ones (Clay's city in the sandbox) |

## The check (`docs/adam/wardrobe/phase-k/check.json`)

| Task | Check | Result |
| --- | --- | --- |
| K1 | every category twice (a fixture in every band, an artist's on the adults) imported and tried on | pass: 40 of 40 garments, 192 rows |
| K1 §14 | the fixtures' penetration at rest ≤ 0.5 % | fail: 111 of 112 |
| K1 §14 | the fixtures' penetration over the poses ≤ 2 % | fail: 90 of 112 |
| K1 §14 | the fixtures' strain past 0.5 on ≤ 0.5 % of the area | fail: 105 of 112 |
| K1 §14 | the fixtures' rigid groups ≤ 0.5 mm RMS | pass: 112 of 112 |
| K1 §14 | the artists' penetration at rest ≤ 0.5 % | fail: 70 of 80 |
| K1 §14 | the artists' penetration over the poses ≤ 2 % | fail: 49 of 80 |
| K1 §14 | the artists' strain past 0.5 on ≤ 0.5 % of the area | fail: 66 of 80 |
| K1 §14 | the artists' rigid groups ≤ 0.5 mm RMS | pass: 80 of 80 |
| K1 §14 | the adults' outfits through the game's 39 clips, at three moments each, ≤ 2 % | fail: 10 of 80 rows over, all the MH sneakers |
| K1 §14 | the game's levels' weights sum to 1 ± 1e-5 with ≤ 4 influences | pass |
| K1 §14 | the fit is deterministic | pass |
| K1 §13.1 | the binding ≤ 64 bytes a vertex | pass: 62 |
| K1 §13.1 | every garment's editor level within its category's budget | pass |

7 of 14. The seven fails are §14's gates on the extreme bodies and the deep poses, each with its rows in
`phase-k/matrix.md` and summed in `verification.md`. No gate was loosened. Re-run with this phase's code: Phase H 29 of
31 (H6 and H8, its QA: 8 of 25 artist garments now pass or warn, 6 at Phase J), Phase I 16 of 16, Phase J 28 of 28.

## Found on the way

1. **The sunglasses' arms stood out in front of the face.** The editor level's cut had removed the hinges and the
   temple tips, and a removed landmark fell to vertex 0, on the front. The QA fits the whole cloth, so it passed them.
   Each landmark is now the nearest kept vertex of its own part.
2. **The temples ran into the head**, the sunglasses' by 10 mm and the Sagerfrog pair's by 1 mm. A temple aimed at
   its ear still crossed the head on the way. It now swings out about its hinge until it clears, at most 25°.
3. **The zip-up hoodie had a web from each arm to its hem.** Unposed, its side panels took the arm's weights, since a
   loose sleeve hangs against the side. Its panels are now read by their UV islands.
4. **The infant's shirt ballooned.** The chest band was 3–12 cm under the armpit on every body, which on the infant
   is its belly, and the belly's mean sat 18 mm behind its box's middle. The band is now a share of the armpit's height
   over the waist, centred on the box.
5. **The MH oxford is 24–31 % inside every adult foot.** Its `.mhclo` binds to MakeHuman helper vertices our base
   dropped. Growing the shell barely moved it. Placing it by its own alignment deformed both MakeHuman shoes, and was
   reverted. The street's office and suit men wear the fixture shoes.
6. **Both fixture shoes' collars were named on the left shoe.** The rims are now found piece by piece, and a side's
   opening never takes a loop across the midline.
7. **Cap 5's visor looked cut off from the side.** That was the sheet's frame, not the cap. The head's and the feet's
   frames are now centred in depth.
8. **The K4 review's findings** (`verification.md` has the table): prints on every top, a whole edit taken twice,
   cloth no opening reaches bound to opening 0, the hide blind to the rings (4a), the layers over an edit fitted over
   it as made (4b), a thrown stance remembered as measured, the cache's bytes, the binding's count, the glTF reader's
   bounds, the drag through the whole's edit, and four minor ones. Each was checked against the code, then fixed.
9. **4a's first try replaced the mask with F1's rays.** Cast from the cloth, the rays and the import's mask differ in
   many triangles, so skin showed through where nothing was edited. Only the difference the edit made is applied.
10. **No ring edit could be made from the keyboard.** The editor window's shortcuts took a focused slider's keys (Home
    sent the camera home, a digit framed the body). Found making the 70 % shots in the browser.
11. **three.js warns that the skin's material has 17 samplers**, where this GPU allows 16. It has done so since the
    hair's scalp map (Adam Phase 8), dressed or not. Left open.
12. **The bench's first pair called high and ultra worse** (p50 +8.9 % and +7.6 %, the GPU +10 %), with the same
    draws and triangles on average. Nothing of the Wardrobe draws in the sandbox's flight, and the city's workers
    were slower in those runs too. Each build run again held its number, and run alternately the two were level
    (ultra 23.99 and 23.96 ms before, 24.05 and 24.02 after). It was the machine's state when each ran.
13. **J7 failed twice with this phase's changes.** The collars are found piece by piece, and the layers over an edit
    now refit. Both were intended, and the check was updated to say so.

## Open

- The §14 fails, most of them on the extreme bodies in the deep poses: the bottoms in the squat and sitting, the
  shoes, the vests' armholes with the arms raised, and the artists' garments made loose or on one body.
- The MH oxford and keyhole tank, bound to MakeHuman helper vertices our base dropped, until they are remade on it.
- The far level's shoe colour runs a few pixels up the shin.
- The cosmetic items the look-check left (`verification.md`, "Seen and left").
- The skin's 17th sampler.
- Integration into Clay (Adam Phase 12), on Kobina's go-ahead.
