# Bespoke Phase 3 session (23 Nov 2026)

Phase 3 (P3.1–P3.4) is the men's line:
- the parts a shirt or a pair of trousers is built of;
- thirteen men's garments on the sex-1 teen and adult references;
- their look: fabrics at real scale, the seams in the texture, and folds blended by the joints' bend;
- the editor's Make section, where a garment is made and worn while its parameters are set.

All 26 garments pass §14's gates on all 78 matrix rows, none worse than the fixtures. The look is drawn in the editor
only; the street draws none of it.

The Make section runs in two workers. The importer's worker makes the editor level alone; the wardrobe's worker fits
and wears it; the seams and folds follow. The remake was measured, and its hottest JavaScript, the push-out's query,
was moved to Rust (`bespoke.rs`); the garments come out the same to the bit.

The remake is worn within the slider's 300 ms pause: the bottoms in 201–233 ms, the tops in 248–291 ms (Node, a fresh
process). At the whole budget the tops took 297–354 ms; the preview is now made within 70 % of it (`PREVIEW_SHARE`),
the packs at the whole.

No dependency was added, and Clay was only read.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/parts.ts` | P3.1 | The parts, placed by the block's rings and landmarks. Collars (a shirt's stand and fall, a camp collar), plackets, buttons (rigid, sized and counted by `BAND_DETAIL`), cuffs (one button each), waistbands, belt loops, the fly (one button), drawstrings, and pockets (chest, back, cargo; a slant pocket is the seams alone). Each part is a slab of its own, in an island of its own on the UVs |
| `src/human/wardrobe/bespoke/make.ts` | P3.2 | **Parts:** made on the editor and close levels (`PARTS_TO`). **Tops:** the camp collar's neck (`CAMP_DEPTH`); the boxy cut, hung from the chest all the way with `BOXY_EASE` (1.15) more depth ease; a long sleeve's end (`SLEEVE_LONG`). **Bottoms:** a hem ring that turns past `HEM_TURN` (40°) is rounded (`HEM_ROUND`); a full leg's last rows stand `HEM_CLEAR` (4 mm) further off; side vents; the dropped crotch. **Preview:** `makeEditorLevel`, `PREVIEW_SLACK` (1.1) and `PREVIEW_SHARE` (0.7). **Sleeves:** the armhole leaves out the border above the shoulder's tip |
| `src/human/wardrobe/bespoke/tube.ts` | P3.2 | `rounded2`: a convex ring's corners rounded and grown back until it holds the ring. `sharpest`: a loop's sharpest turn |
| `src/human/wardrobe/bespoke/mesh.ts` | P3.4 | The push-out batched: one `deepestAll` a pass, in Rust when the body has its grid. The UV relax on flat arrays (the same sums in the same order: the levels are the same to the bit) |
| `src/human/wardrobe/bespoke/body.ts` | P3.4 | `deepestAll`, `gridArrays` (the grid handed to Rust flat), `NativeGrid` |
| `wasm/accra-human/src/wardrobe/bespoke.rs` | P3.4 | `BespokeGrid`: body.ts `nearest` and `deepest` in Rust, the same visiting order, ties and f64 sums, so the same answers to the bit; zones as bit masks; `deepest_all` for a pass's points. One test |
| `src/wasm/human/*` | P3.4 | The wasm rebuilt (`npm run wasm`) |
| `src/human/wardrobe/bespoke/look.ts` | P3.3 | `detailOf`: the editor level's detail atlas (RGBA, `DETAIL.pxPerM` 800 texels a metre). **R:** the seams, as grooves and the stitch rows beside them; denim's thread is gold. **G and B:** the folds' slopes (±`FOLD_SLOPE`, 2). **A:** the fold region. The regions: the elbows of a long sleeve; the knees of a leg past them; a bottom's crotch and waist; the waist of a top hemmed below it; every hem. A joint's folds are a few sparse creases, seeded by the region's name; a hem's are a hanging wave |
| `tools/human/bespoke/fabric.mjs` | P3.3 | The shared fabric library (`public/data/v1/npc/fabrics/<name>/`, git-ignored, made from the approved Poly Haven CC0 sources): colour and normal at 512 px, roughness at 256. The colour is greyed to a mean of 0.8 so the tint gives it, unless the recipe's pattern is the fabric's own. `index.json` |
| `src/editor/human/wardrobe/detail.ts` | P3.3 | The editor's shader for a made garment's look: the fabric at real scale on the metre UVs; the atlas read through each island's place; the folds blended by each region's bend (0.1 at rest, the whole by 70°; a hem's 0.6) |
| `src/editor/human/wardrobe/view.ts` | P3.3 | A garment with a fabric or detail drawn with them; `setDetail` and `setDetailBytes` for the Make section. A fabric's maps are bound only once loaded: an empty roughness map read as 0, a mirror |
| `src/editor/human/wardrobe/MakePanel.tsx`, `WardrobePanel.tsx` | P3.4 | The Make section: a block or one of the repo's recipes to start from; its parameters, parts and fabric; each change remade (sliders after `SLIDER_PAUSE`, 300 ms; selects at once), worn, and timed |
| `src/editor/human/wardrobe/importer/{worker,protocol}.ts` | P3.4 | The worker's `make` (the editor level as a preview through `compute`, within `PREVIEW_SHARE` of the budget; its reference body, Rust grid and scale hint kept) and `look` (its atlas) messages |
| `src/editor/human/wardrobe/driver.ts` | P3.4 | `wearMade`, `setMadeLook`, `endMade`: the made garment put into the wardrobe's worker, refitted and worn, its look laid on after |
| `src/human/wardrobe/runtime/{worker,protocol}.ts` | P3.4 | `put`: a garment made in the editor, worn by its id until it is dropped |
| `src/human/wardrobe/import/pipeline.ts` | P3.4 | `preview`: the editor level alone, without its own correctives or the street's hide |
| `src/human/wardrobe/format/{types,manifest}.ts`, `garment.schema.json` | P3.3 | A material's `fabric` (a library name and a tile's metres) and the manifest's `detail` (its file, size, islands and at most 9 regions), checked by both |
| `tools/human/wardrobe/import_pack.mjs` | P3.3 | The detail atlas packed beside the garment |
| `tools/sandbox-server.mjs` | P3.3 | The fabric library served (it answered `index.html` for the maps) |
| `src/human/wardrobe/bespoke/blocks.json` | P3.2 | A three-quarter leg is `bottom.trousers`: it reaches the calf, and the shorts' category binds the torso and thighs alone (the trousers' binds the shins too). The bodice's buttons are the placket's part, not one of their own |
| `src/human/wardrobe/bespoke/recipe.ts` | P3.2 | `sexOfLine` |
| `tools/human/bespoke/recipes/men-*.json` | P3.2 | Thirteen recipes: the shirt (short, long), the beach shirt, the tee (crew, V), the tank, the shorts (jersey, chino, beach, three-quarter, baggy), the trousers (tight, loose); on the teen and adult |
| `tools/human/bespoke/lib.mjs` | all | `lookOf` (the fabric and the atlas on an import), `previewGarment` (the worker's remake in Node), the reference bodies cached with their Rust grid |
| `tools/human/bespoke/look.mjs` | P3.2 | A line's garments on its own bodies (the men's on the men), worn with its own line's partner; the shirt's fixture |
| `tools/human/bespoke/checks/3.mjs` | all | The phase's check |
| `tools/human/bespoke/checks/2.mjs` | P3.2 | A camp collar's point and a vent's arch counted as designed corners, as check 3 counts them |
| `ATTRIBUTION.md` | P3.2, P3.3 | The 26 garments, and the ten fabrics with their authors |

## The check (`docs/adam/bespoke/phase-3/check.json`)

`node tools/human/bespoke/checks/3.mjs`: **27 of 27.**

- **P3.2, made and levelled:** 26 garments from 13 recipes through `compute` with their own levels. The editor levels
  are within budget: the tops 9,408–11,760 of 12,000, the bottoms 8,976–9,820 of 10,000. The close and near levels
  are within the street's targets, 26 of 26 each.
- **The line:** every garment is `men`, cut on sex 1, and worn by its band's men alone. `wearable()` was checked at
  sex 0, 0.49, 0.5 and 1 on the child, teen and adult: 26 of 26.
- **P3.1, the parts:** each part is a piece of its own on the editor and close levels. The buttons are rigid groups,
  packed by name with their own material:

  | Garment | Pieces | Buttons |
  | --- | --- | --- |
  | the shirts | 10–15 | 5–8 (the placket's `BAND_DETAIL` count, and the cuffs') |
  | the beach shirt | 8–9 | 5–6 |
  | the trousers, chinos, baggy shorts | 11–14 | 1 (the fly) |
  | the jersey, beach, three-quarter shorts | 4 | |

  Every rigid group is within 0.5 mm RMS on every body: 42 rows, the worst 0 mm.
- **The matrix:** **78 of 78 rows whole under §14's gates, none worse than the fixtures.** Each category has at least
  as many rows whole as its fixture:

  | Category | Teen | Adult |
  | --- | --- | --- |
  | long-sleeve top | 1 of 1 (fixture 1) | 5 of 5 (fixture 5) |
  | short-sleeve tops | 4 of 4 (fixture 4) | 20 of 20 (fixture 20) |
  | sleeveless top | 1 of 1 (fixture 0) | 5 of 5 (fixture 4) |
  | trousers and three-quarters | 3 of 3 (fixture 0) | 15 of 15 (fixture 0) |
  | shorts | 4 of 4 (fixture 0) | 20 of 20 (fixture 0) |

  The worst rows:
  - at rest: 0.00 %;
  - over the poses: 1.14 % (the crew tee on the thin man);
  - strain past 0.5: 0.41 % of the area (the beach shirt on the muscular man).
- **ADR-0030:** every garment's own correctives were fitted (9–34 keys, 1,357–12,374 vertices), packed flagged, and
  read back the same by the runtime key by key: 26 of 26.
- **The mesh:**
  - 26 of 26 are closed and manifold, and 90 of 90 openings are simple loops of the outer surface.
  - No corner is past 45° except the designed ones: a V's point (116–117°), a camp collar's (122–124°), and the beach
    shorts' vents (114–141°).
  - No edge of the outer surface is folded past 160°; the sharpest is 147.6° (the adult beach shorts).
- **Packed:** 26 of 26 read back the same by both sides, with `recipe.json` beside each.
- **P3.3, the look:**
  - **Fabrics:** each garment's main material is in its fabric from the library (indexed, its three maps there), at
    its tile's size (0.26–0.29 m; the beach shirt's print 0.5 m), uvScale 1.
  - **The atlas:** packed beside each garment and read back at the manifest's size (512 × 920 to 2,048 × 716). Every
    island is placed: 2 (the tank) to 16 (the baggy shorts).
  - **Seams:** grooves on every garment (15,917–65,280 texels); the denim's gold thread on the tight trousers and the
    baggy shorts (8,884–12,374 texels).
  - **Fold regions:** every region the cut has, each with texels and a slope of 0.15 or more: 2 on a short-sleeved or
    sleeveless top, 4 on the long shirt, 5 on the shorts, 7 on the trousers and three-quarters.
- **P3.4, the remake:** worn within the slider's pause on the adult reference, as the workers do it (made, computed as
  a preview, prepared and fitted): 13 of 13. The bottoms 201–233 ms, the tops 248–291 ms; the slowest the long shirt
  (made 118, computed 102, fitted 75 ms). Its look comes 347–1,069 ms after (the trousers' the slowest).
- **P3.4, Rust against JavaScript:** the push-out's query in Rust makes the same garments as body.ts's, to the bit
  (positions, triangles, UVs), on the editor and near levels on every band: 52 of 52.

## Found on the way

- **A notch on every sleeve's shoulder** (found in the editor, close up; Phases 1 and 2 had it too). A sleeve's
  armhole is the hull of the border between the torso and the upper arm, seen in a plane through the armhole's foot
  and the shoulder's tip. That border climbs in over the trapezius: on the men's adult, 6 cm in from the tip and 2.5 cm
  above it. The loop's top, at the tip but as high as the border, stood 3.3 cm off the skin, and the shoulder seam
  beside it 0.9 cm. The shoulder's line rose 1.7 cm to a point at the seam and fell again to the sleeve (0.9 cm on the
  unisex reference). A sleeve's armhole now leaves out the border above the tip. The line falls evenly to the sleeve,
  1.1 cm off the skin at the tip. A sleeveless armhole keeps its own top (Phase 2's strap). The
  sleeved tops were repacked with it, the unisex tees too; the street's own tee is remade in Phase 7.
- **The fold regions' codes.** A region with no texels of its own was left out of the atlas, but the codes in its
  alpha still counted it: every region after it was blended by its neighbour's joint. The codes now count the regions
  kept.
- **The fabric's maps came back as `index.html`.** The sandbox server answered a missing file with the editor's page.
  It now serves the fabric library. A map bound before it loaded read as an empty roughness map: 0, a mirror. The
  editor binds a fabric's maps only once they're loaded.
- **The folds' slope.** A fold's flank at a bent knee is past 45°, a slope over 1. The atlas holds slopes to ±2
  (`FOLD_SLOPE`).
- **The boxy cut.** The beach shirt hangs from the chest all the way, with more depth ease. At 1.6 times the ease, a
  muscular man's back strained it past the gate (0.81 % of the shirt past 0.5). At 1.15 (`BOXY_EASE`) it's within
  the gate.
- **The hems of a slim leg.** On the men's reference a slim leg's hem turned 50–58° at the ankle's tendon. A hem
  ring that turns past 40° now has its corners rounded (`HEM_TURN`, `HEM_ROUND`). Where the leg broadens under the
  hem to the heel, the push-out stood two of the hem's points out on the tendon, a 62° corner. A full leg's last rows
  now stand 4 mm further off (`HEM_CLEAR`).
- **The cargo pockets** sit mid-thigh, their foot kept 2.5 cm over a short leg's hem and their height cut to fit.
- **The three-quarter leg is `bottom.trousers`.** The shorts' category binds only the torso and the thighs. A leg
  that reaches the calf needs the trousers' binding of the shins.
- **The remake** was made the editor level twice when a remake landed a few triangles over the budget. The preview
  may now sit 10 % over (`PREVIEW_SLACK`); the packs keep the strict budget.
- **The remake on the tops** took 297–354 ms at the whole budget: the make, the compute and the fit each grow with the
  triangles. The preview is now made within 70 % of the budget (`PREVIEW_SHARE`; at 80 % the long shirt took 309 ms):
  the tops are worn in 248–291 ms. The packs keep the whole budget.
- **Check 2's corners.** Check 2 makes the recipes on disk, Phase 3's among them, and counted a camp collar's point and
  a vent's arch as undesigned corners. It now allows them as check 3 does: 153 openings, none off. Phase 2's
  `check.json` is kept as Phase 2 left it.
- **The remake's hot JavaScript.** Profiled in Node, the push-out's nearest-and-deepest query was the largest share
  of the make. It is now Rust (`BespokeGrid`), the same to the bit (52 of 52). The UV relax went to flat arrays, the
  same sums in the same order.

## The look (`docs/adam/bespoke/phase-3/look/<recipe>.png`)

The 13 sheets (`tools/human/bespoke/look.mjs`) were drawn and every part looked at, the arms-up, squat and sitting
rows and the levels enlarged. The eight sheets of the bottoms and the tank draw the base layer's knit vest and shorts
on every body, the adults too; the five sleeved tops' were drawn again after their repack (above) with the adults
bare, as the street draws them, and the base layer on the teen alone (always on under 18). The pale grey in a V neck,
an armhole or a hem is that knit.

- **At rest, every body and band:** whole, nothing folded and no skin through. The collars, plackets, buttons,
  pockets, cuffs, waistbands, belt loops, drawstrings and the fly stand where they should on the teen and the five
  adults.
- **Arms up, the sleeved tops:** skin and the base layer show through under the arm at 170° on every body (the
  matrix: 0.4–1.1 % of the area, under the fixtures' 1.5–1.8 %). Phase 2's tee showed the same on the heavy and
  muscular men (its worklog named only the muscular). The tank: whole.
- **Squatting and sitting:** whole. The teen's tight trousers show a sliver of skin at each knee squatting (0.08 %;
  Phase 2's unisex trousers there 0.82 %). The heavy man's loose trousers show a grey poke of the base layer at the
  crotch squatting, as Phase 2's did.
- **The levels:** the close and near levels whole on every garment. The middle and far levels (80 triangles for a
  short-sleeved top) let skin through: the short shirt at the front of the left armhole, the beach shirt at the left
  shoulder, on the adult and the teen. As Phase 1 found, the street never draws them: it paints those levels.
- **In the editor**, on the adult man, front, side and back with fabric and seams, each garment worn with a partner:
  the tee (crew, V) with the tight and loose trousers and the baggy shorts; the tank with the jersey shorts; the short
  shirt with the chinos; the long shirt with the three-quarters; the beach shirt with the beach shorts. Each fabric at
  its scale (the beach shirt's check about 0.5 m), the seams as grooves with their stitching, denim's gold thread
  down the side seam, the pockets' outlines. The teen's short shirt and tight trousers spot-checked. The shoulder's
  notch was found here, and fixed (above).

## Perf

```
Perf: Bespoke Phase 3 (the men's line, its look, the Make section)
Scales with: nothing in the game's frame. The street draws none of these garments (Phase 7 makes its outfits from
  recipes); the look's shader and atlas are the editor's alone
Frame: not measured (no change to anything the game draws or runs a frame)
Editor, the Make section's remake (Node, a fresh process, the adult reference): the bottoms 201–233 ms, the tops
  248–291 ms, within the 300 ms pause; the preview made within 70 % of the budget (PREVIEW_SHARE)
Main thread: none (the make and its look in the importer's worker, the fit in the wardrobe's)
Download: the fabric library, 10 fabrics, colour and normal at 512 px and roughness at 256: the editor only
Not measured: the browser's remake beyond a few runs with the pane hidden (317–500 ms)
```

## Open

- **The remake's margin is thin** (the long shirt 291 ms of 300). What's left is Rust: compute's hide, bind and skin,
  then the Fitter's prepare, which binds and skins the same garment again in the other worker. Sharing that bind
  between the workers (some 40 ms) needs the Rust garment's bind state handed across.
- **The look after the remake** comes 0.4–1.2 s after it is worn (the atlas made in the worker, the trousers'
  slowest).
- **Under the arm at 170°** the sleeved tops show skin and the base layer (above). The own correctives are fitted
  over the keys' poses on the reference; they don't clear it there.
- **The middle and far levels** let skin through (above). They're never drawn.
- **The muscular man's close views** show crease bands across the chest in flat shading (the rings over the pecs).
- **The sheets' labels** overlap where a row's name is long (`FIXTURE AVERAGE M` over `LEFT`).
