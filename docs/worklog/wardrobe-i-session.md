# Wardrobe Phase I session (21–22 Nov 2026)

Phase I (I1–I4) puts the Wardrobe in the Adam window. It is a dock tab in the bottom-left group, beside Presets
(Kobina's placement), with:

- the outfit's pickers, colours, prints, tuck and rings;
- the fit's overlays;
- the importer.

The fit runs in a worker shared with Phase J's runtime. ADR-0025 records the decisions. No dependency was added. Clay
was only read, and the drive's files were only parsed. The phases run on without a stop.

Midway, Kobina looked at the library on the body and found the artist garments broken ("practically all the clothing
shapes have been decimated"). He asked for:

- rotation on every ring;
- entry, exit and hem width and depth;
- collapsible sections;
- a colour count and prints;
- handles in the picture;
- hats and eyewear each one size.

Both the fixes and the additions are in this phase.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `editor/human/wardrobe/WardrobePanel.tsx` | I1–I3 | The tab has three views: Outfit, Fit and Import. Outfit has a picker for each slot, and each worn garment has collapsible sections: Colours, Print, Tucked in, Whole garment, and each opening group (Neck, Hem (bottom edge), Cuffs, Sleeve ends or Armholes, Waist (entry), Leg openings (exit), Entry (rim), Collars). Width and Depth come first, then Size, Height, Across, Forward, Tilt, Turn and Roll. A pair shares width, depth, size and height and keeps its own place and turn. It also holds the Presets tab's Clothing. |
| `editor/human/wardrobe/gizmo.ts` | I1 | Handles in the picture (`stage.panelTool`): move, width, depth, size, and turn/tilt/roll. A drag shows live and is kept on release. |
| `editor/human/wardrobe/paint.ts` | I1 | Colour zones read off the fitted garment (main, trims, limbs, band) and painted as vertex colours. Six drawn prints, or an image of the user's own (256 px). The print is projected in the shader from the rest's positions and normals, on the front or back only. |
| `editor/human/wardrobe/driver.ts`, `view.ts`, `library.ts` | I1–I2 | The outfit in the DNA, fitted in the worker and drawn. The looks: tints, zones and prints. The overlays: strain, dots inside the skin, rigid groups, hidden regions. The presets: casual, smart, outdoors. |
| `editor/human/wardrobe/ImporterPanel.tsx` | I3 | The importer's steps in the editor: the file, what it is, detect (rigid groups painted with a brush), the levels, the try-on grid, the package. |
| `human/wardrobe/runtime/*` | I1–I2, J1 | `fitter.ts` (the outfit fitted in layer order, its rings applied), `cloth.ts` (the cloth under a level, and the rings: their places, shares and edits), `worker.ts`, `client.ts` (lanes: only the newest request waits), `protocol.ts` |
| `human/wardrobe/import/qa.ts` | H6, I3 | The QA shared by the Node tool and the editor's try-on. |
| `human/contract.ts` | I1 | `OutfitItem.colours` and `.art` (`GarmentColours`, `GarmentArt`). |
| `import/pipeline.ts` | review | The limbs unposed (`seatLimbs`, `unposeArms` over `street_weights`), the girth step, hats sized on the head (`hatSize`, `restOn`), eyewear by the temples, shoes' rigid shells, a bottom's openings checked by shape (`bandOpenings`). |
| `wardrobe/mod.rs` | review | `WardrobeRig::street_weights`: the body's weights on the 18 street bones, for the unposing. |
| `tools/human/wardrobe/footwear.mjs` | review | Every imported shoe a rigid shell, centred on its foot and widened to clear it. A solid shoe levelled on its underside and enlarged to enclose the foot. |
| `tools/human/wardrobe/library.mjs`, `library_files.mjs`, `samples.mjs` | I1 | The library built: 44 fixtures in four bands, 25 artist garments, each through the real QA. The index and attribution are shared with the editor's packager. |
| `tools/human/wardrobe/checks/i.mjs`, `i_flows.mjs` | I4 | The check in Node, and the Playwright flows. |

## The check (`docs/adam/wardrobe/phase-i/check.json`): 16 of 16

| | Result |
| --- | --- |
| I1 the library | 69 garments (25 artist, 44 fixture) read back; none unreadable |
| I1 licences | every artist garment credited in `ATTRIBUTION.md` |
| I1 the presets | casual, then smart, then outdoors; none traditional |
| I1 adult casual and smart | casual: MH basic tee, MH classic jeans, shoes. Smart: MH shirt and tie (tucked), trousers, shoes |
| I1 a child | dressed from the child's garments only |
| I2 penetration at rest | the worst 0.03 % over 3 face-loaded characters |
| I2 the face | moves the base up to 18.3 mm; 9 fits less inside with it, 0 more |
| I2 tucking | 3 tucked fits |
| I2 the worker's pose | the street rest reposed exactly (0.00 mm) |
| I2 the ROM | arms up 1.49 %, elbows 0.28 %, squat 2.25 % (Phase D's open bend), sprint 0.24 % |
| I3 under 18 | the base layer put back, an adult's tee refused, the base slot locked |
| I3 over the base layer | the worst 0.00 % inside it |
| I4 the hats unturned | Bucket Hat pass, Hats Pack 4 warn (both failed in Phase H) |

## The flows (`phase-i/flows.json`, `phase-i/flows/`)

Playwright drives the window as a person would:

1. imports the Bucket Hat (read, detect, five levels, the try-on's PASS, the package byte for byte the tool's) and
   wears it;
2. dresses the adult in the casual preset;
3. chooses three colours on the tee and puts a star print on its front;
4. drags the hem's width handle in the picture (125 %);
5. dresses the adult in the smart preset (the shirt tucked) and turns on the overlays;
6. dresses a child over the base layer;
7. puts the child in the T pose, the garments following.

The results are below.

**17 of 17 steps pass**, with no page errors and no failed requests:

- **Import:** model_0.obj read (1,843 vertices). Five levels, 2,973 down to 384 triangles. The try-on passes on 6
  bodies in 0.4 s.
- **Wear:** the package is the tool's byte for byte.
- **Casual:** the MH basic tee, the MH classic jeans and shoes.
- **Colours and print:** three colours (`{count: 3, trim, limbs}`) and `print:star` on the front.
- **The hem's handle:** `RingGizmo`, width 125 %.
- **Smart:** the MH shirt and tie tucked, trousers and shoes; the strain overlay drawn.
- **The child:** fixture/child tee, trousers and shoes.
- **The T pose:** the tee's vertices moved up to 108 mm.

The flow check itself first failed in four places, none of them in the window:

- a dock rail tab clicked when its group already showed it, which collapses the group;
- the overlays' and the T pose's buttons looked up by their tooltips, not their names;
- the smart preset expected the fixture shirt, but the library's best long-sleeved shirt is now the MakeHuman one.

## Kobina's review: what was broken, and why

Rendered front, side and back, almost every artist garment was visibly wrong on the body. The QA had reported
fail or warn, which Phase H already showed for most, so the pictures were never looked at.

1. **Sleeves made at another angle were crushed** into the reference's arms by the ICP, and shirts rode up. The arms'
   angle is now searched, and the cloth is taken back through the body's own skinning, inverted, with the weights
   filled in over the cloth where the skin disagrees.
2. **Cargo pants were wrecked** when the legs were unposed at −11° (inward), and without the unposing the ICP rode
   them up to the chest. Now:
   - legs are searched only between 0° and 30° out;
   - a bottom or top the body passes through is widened to clear it (the girth step, at most ×1.35).
3. **The girth step first widened the fixtures by 9 %.** It now acts only when the body is through the garment (the
   median ratio over 24 directions).
4. **Hats differed in size by 2×.** Each is now sized on the head at the hat line, rested on the crown at each trial
   scale. Scaling about the head's top made Cap 5 float, and scaling about the hat's top with the top set on the
   crown failed for a tall hat.
5. **The sunglasses failed "no temples found".** The pack's first copy is the 793k-triangle one. The light copy is
   now picked. Eyewear is now one width at the temples.
6. **Shoes crumpled or were crushed:**
   - the Airmax is a solid shell whose insole was misread, pitched 18°;
   - the MakeHuman sneakers crumpled in the fit;
   - the oxford and the heels were misclassed as solid along the way.

   Now every imported shoe is a rigid shell, centred and widened on its own foot only (measured within 8 cm across
   and 3.5 cm up, so not the other foot or the ankle bones). A solid shoe needs two crossings in the toe box and no
   open edges.
7. **The jeans and cargo pants had one leg opening.** The jeans' unwelded inseam joined both hems into one loop, and
   the cargo pants' fly was taken for the waist. A bottom's openings are now checked by their shape and replaced by
   the garment's own bands where they run up it.
8. **Rings' width and depth meant different things on different garments.** The frame came from the loop's spread.
   It is now fixed by the world (width side to side, depth front to back), so "entry width" means the same on every
   pair of trousers.

The library was rebuilt with the real QA: 69 of 69 packed. Of the 25 artist garments, 1 passes (the Bucket Hat), 5
warn (Cap 5, Hats Pack 4, the MakeHuman basic tee, shirt and tie and fishing hat) and 19 fail. The fails are on
strain at the body extremes, Phase D's bends and shoe linings inside wide feet. The pictures now match the numbers.

## Open

- **QA fails on artist garments:**
  - strain on the heavy man and the thin woman, from the fit's detail transfer on dense, loose garments (Phase K);
  - the zip-up hoodie;
  - the cargo pants' squat (5.5 %).
- **Shoes:** a shell's lining sits inside a wide foot, so penetration fails at rest. A solid shoe has no collar
  openings, so it has only the whole garment's ring.
- **The colour count and prints** are kept in the outfit and drawn in the editor; the street doesn't read them yet
  (Phase J, if wanted).
- **An image print** costs up to about 100 KB of DNA.
- **Handles at a small opening** (an ankle seen whole-body) are close together: zoom in to use them.
- **The skin material is at the 16-texture-unit limit.** The flows' headless browser warns of 17; this predates the
  Wardrobe.
