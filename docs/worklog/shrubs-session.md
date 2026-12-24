# Work log: shrubs remade

**Keep this file current.** It is written so a new session (possibly on another account) can continue without this
one's history. Read it top to bottom before touching anything.

Session: "Shrubs" (Claude Desktop), 28 Oct 2026, on Kobina's word: "the shrubs we have are basically trees you made to
appear short. hence even when trees take their full form, the shrubs in the same placed don't, looking like low poly
blobs up close. just like we made the hedges, let's completely remake the shrubs. find about 15 shrubs and let's make
them just like the trees and hedges but managed well, including but not limited to ferns and those in the attached
images. all shapes and colors."
His four reference pictures: (1) a row of Hawaiian ti / dracaena (Cordyline fruticosa): green-and-yellow striped,
purple-red, pink-red, strap leaves in tufts on thin canes; (2) a sword / Boston fern (Nephrolepis), arching fronds
from a centre; (3) a low mound of small dark leaves with large pink flowers (azalea / hibiscus kind); (4) a multi-stem
shrub with round glossy leaves, a few yellow (pittosporum / clusia kind).
Then: "log your progress in an md file as you go. I'll use another account to complete it when my tokens finish."

**State (28 Oct 2026, end of the first session): built and working in the game on every preset, NOT committed, not
yet reviewed by Kobina.** Sixteen original shrub kinds with their own ladder; packs rebuilt with kinds; editor picker;
measured on High (Cost below). Start at "Open, in order of worth" at the bottom.

Rules that hold here (CLAUDE.md): load `perf-gate` first, measure before and after, every feature a `Quality` field,
stage and commit only this session's files (the checkout is shared; `src/render/vegetation.ts` and
`src/gen/hedges.ts` carry other sessions' uncommitted hunks: the game session's tree hits in vegetation.ts).

## 4 Nov 2026: remade again, thirty kinds, painted (read this first)

Kobina, after seeing the sixteen: "now let's remake the shrubs. what you did was utter trash. how many did you make.
if < 30, make 30 of them. high quality and beautiful. then we can still lower quality ones". Looked at in the viewer,
the sixteen were dark leafy balls with leaf decals on a painted core, standing on bare sticks, untextured flat leaves,
and the open kinds sparse twig brooms.

**State (4 Nov, end of the session): thirty kinds live in the game (High, Ultra and Medium draw models; Low impostors),
NOT committed, not yet reviewed by Kobina in the game.** He saw a viewer contact sheet mid-way.

What changed:
- **A painted leaf atlas** (`tools/veg/shrubtex.ts`, page `tools/veg/shrubtex.html`, driver `node tools/veg/shrubtex.mjs
  --chrome`): 46 layers drawn in 2D in a browser from botanical descriptions (all original): every kind's leaves (with
  margins, stripes, bands, spots, veins at true angles for the leaf's proportions, dry tips, tears), sprays of small
  leaves on twigs (back leaves darker), fronds (fern, areca, sago, the bipinnate barbados leaf), flowers (hibiscus,
  bougainvillea bracts, ixora and lantana heads, allamanda trumpets, oleander pinwheels, barbados flames, heliconia
  bracts, canna, calotropis crowns), grass plumes, four stem skins. Out: `public/veg/shrub_col.webp` (256 px layers,
  sRGB, alpha the outline, 462 kB) and `shrub_nrm.webp` (128 px: normal x, y from a painted height, gloss, alpha 128 =
  tinted by the tone's flower colour), and `tools/veg/shrubtex.json` (layer names for the generator). Petals and bracts
  are painted pale and tinted per tone in the shader (palette slot 4).
- **The models** (`tools/veg/shrubs.mjs`, rewritten): habits instead of one mound builder. `canes` (ti plants,
  dracaenas: canes with spiralled tufts, old leaves drooping), `rosette` (fern, snake plant, agave, grasses with
  plumes, cocoyam and caladium on stalks, sago), `stalks` (canna, heliconia with upright paddles, elephant grass),
  `palm` (areca), `bush` (a frame of stems, twigs to points spread over the crown on a golden spiral, sprays on the
  outer twigs, shaded sprays inside, flowers among them; croton's big leaves one by one), `plantain`, `cassava`.
  Each leaf, spray, frond and flower is a bent, folded strip textured from its atlas layer (the strip follows the
  leaf's outline so little is cut away); stems are tubes with a skin. A far model from the same code with fewer,
  larger pieces and no twigs. `--stage` writes public/veg/next/shrubs.bin for the viewer only.
- **The kinds**: 0-15 as before (packs and edits keep their kinds), 16-29 new: allamanda, oleander, pride of Barbados,
  lantana, heliconia, canna, areca palm, sago palm, agave, caladium, corn plant, elephant grass, Siam weed, calotropis.
  Five bits now: the record's third byte bits 3-7 for a shrub (a tree keeps bend + seed bit; `vegThirdByte`). The
  pipeline still writes four bits (the first sixteen); `shrubKindDealt` (src/veg/shrubs.ts) deals the fourteen new
  among them by 30 m patch in the chunk generator (garden kinds 42% of patches, guinea grass / round-leaf 50% to the
  new wild kinds). Pipeline dealing of all thirty and a packs rebuild are open.
- **The material** (`src/render/shrubs.ts`, replaced): samples the atlas (alpha cut at a half, raised with the mip
  level so far leaves keep their coverage), the painted relief in the derivative tangent frame, gloss per texel,
  tinted petals, exposure darkening inside the crown, sprays lit as the crown's volume on both faces, leaves as
  leaves with the sun through them. The near rung's continuous LOD (rank, shrink onto attach point) kept.
- **The selector** (`wasm/accra-veg`): N_KIND 30 (88 lists), kinds read as five bits, the head's numbers moved up by
  32 (thr 96, shrubThr 99, visited 101, ms 102, bench 103, runs 107, plants 108, blocks 109; src/veg/wire.ts VEG_H).
  Built (`npm run wasm -- veg`), `cargo test --release` 4/4.
- **Wiring** (src/render/vegetation.ts): `basePart(..., 'shrub')` (aUv u16, aVol from the normal's w), the atlas
  through the worker (`shrub` in VegTexWant, 'shrubC' / 'shrubN' strips), kind decode `mod(.., 32)`.
- Viewer: `tools/veg/shrubview.html?rows=..&kinds=..` (now reads the bin's own kind list; `?next=1` the staged file).
- Found on the way: Playwright's own Chromium is gone from this machine; every tool here was run against the installed
  Google Chrome (`channel: 'chrome'`, same flags). `shrubtex.mjs --chrome` does that itself.

Perf: the thirty shrubs (models against impostors only, interleaved on one page; M3 Pro, Chrome (channel 'chrome',
  Playwright's Chromium being gone), ANGLE Metal, 1920 x 1080, High, 4 rounds x 240 frames, uncapped). The same run
  taken before the change on the sixteen, same tool, same poses:
  shrub-eye (densest scrub, eye level): before 5.50 -> 5.81 (+0.32), repeat 5.64 -> 6.03 (+0.39);
                                        after  5.68 -> 6.19 (+0.50), repeat 5.77 -> 6.00 (+0.23)
  shrub-low (12 m): before 5.95 -> 5.94 (0); after 5.97 -> 6.22 (+0.24)
  shrub-air (120 m): before 6.84 -> 6.89 (+0.05); after 6.70 -> 6.78 (+0.08)
  street (no shrub drawn either way): before -0.04, after +0.23 (noise: rounds 8.74-9.34 off, 8.92-9.46 on)
  The reference pose's "off" agreed with itself within 0.14 ms before and 0.09 after.
Draws: shrub-eye 208 -> 206 (as before); shrub-low +37 (before +9); shrub-air +49 (before +4): every kind in view has
  its far list's draw, 60 at most. Over the +5% draw ceiling from the air; the frame moved 0.08 ms there on this machine.
Triangles at shrub-eye: 1.14 -> 1.32 M (+16%; before +18%). GPU memory: textures 31.3 -> 50.5 MB (+19.2, the atlas),
  models and lists 4.0 -> 6.0 MB (+2.0): +21 MB on High (ceiling 50). Download: shrubs.bin 631 -> 834 kB, the atlas
  0.6 MB (Medium up, after flyable).
Main thread: the answer's apply 0.02 to 0.04 ms avg. Worker: select p50 0.09 ms at shrub-eye.
Per preset: Low impostors only (no models, no atlas); Medium 70 px / 40, 18 px / 450 (not measured; the atlas's 20 MB is
  most of Medium's 25 MB ceiling: halve its layers there if Medium is short); High as above; Ultra 36 px / 220,
  10 px / 2000 (not measured).
Bench flight: not run (Playwright's Chromium is missing, the bench launches it). Not measured: Medium, Ultra, other
  hardware, a garden pose with the ornamental kinds.

Not done: pipeline dealing the thirty (needs vegetation.py, which other sessions have uncommitted hunks in, and a packs
rebuild), better impostors for shrubs (still the shaded ellipsoid in the kind's colour: "dark balls" far off), the
canvas fallback in the worker loses colour under transparent texels (browsers without ImageDecoder: darker leaf edges),
Medium and Ultra measured, his review in the game.

## 4 Nov 2026, continued: Medium's atlas, leafy far stand-ins, the bananas' shadows

- `Quality.shrubTexPx` (Low 0, Medium 128, High and Ultra 256): the worker halves each atlas layer (a box filter,
  `halve` in src/workers/veg.worker.ts) that many times before it travels, so Medium holds the atlas at 128 px (relief
  64): about 5 MB instead of 20 against its 25 MB per feature. The material reads its layer size from the texture.
- `Quality.shrubFarLeaves` (on where the atlas loads): the far stand-in (farMaterial's impostor) of a kind whose near
  model is mostly sprays or fronds paints that tile over its crown, 1.7 times across from the plant's seed, solid in
  the middle and the painted leaves' outline at the rim (textureGrad from the unwrapped place, so no seams); its colour
  the tile's mixed with the palette's far colour. Fifteen kinds have a far layer (`farLayer` in SHRUB_MODEL_INFO,
  chosen in tools/veg/shrubs.mjs); the others (single big leaves, grasses, plantains) keep the plain shaded ball.
- The bananas cast shadows: a shadow-only mesh of the banana's far model (52 triangles) on each of its two lists,
  named `vegshadow_banana*` (the lighting module's casters, cascades 0 and 1), its count set inside the shadow pass only.
  The depth material no longer drops a shrub by its rung (`vgKind >= 0`: the rung is judged from the light's camera,
  where every plant is a speck); its lists already say which stand near.

Clean run, before these three (models against impostors on one page, M3 Pro, Chrome, the preset's viewport, 4 x 240
frames; the reference pose repeated within 0.02 ms on every preset):
  High (1920x1080): shrub-eye +0.43, repeat +0.49; airport-res-eye -0.13 and street -0.33 (noise: no difference)
  Medium (1600x900): shrub-eye +0.16, repeat +0.14; airport-res-eye, street 0; vegetation textures 14.3 MB in all
  Ultra (2560x1440): shrub-eye -0.12, repeat 0 (no cost to see); street +0.42 (noise, rounds 29.7-30.6)
  Seen on the way, not from the shrubs: Ultra's frame is 26 ms at shrub-eye and 30 ms on the street even with the
  shrubs' models off, far over its 14 ms gate.
Then the leafy stand-ins, A/B/A by page load (`?qset=shrubFarLeaves:0|1|0`), High, the same tool:
  shrub-low impostors only 6.06 / 6.09 / 6.06 (+0.03), models on 6.23 / 6.25 / 6.23 (+0.02)
  shrub-air impostors only 6.87 / 6.54 / 6.77, models on 6.75 / 6.66 / 6.76 (noise either way, about 0.2)
  So no cost to see. The bananas' shadows (no switch, so not a clean A/B): airport-res-eye 8.81 / 8.90 / 8.82 with
  them, 8.70 to 8.83 in the clean run just before them: within noise. Their casters: a 52-triangle far model each,
  two cascades, only the bananas within the shadows' reach.
Pictures checked: a banana's shadow on the ground (3745.3, -1896.5); shrub-low with the stand-ins off and on.


## 4 Nov 2026, later: the banana and the monstera (32 kinds)

Kobina: "let's add plantain or banana plants to the trees (very rare), and monstera to the shrubs". The kind's five
bits had room for exactly two more: kind 30 banana, 31 monstera (N_KIND 32 in wasm/accra-veg, 92 lists, still under
the head's numbers at 96).
- Atlas +2 layers (48): `monstera` (the heart leaf with splits from the margin and holes by the midrib, cut out of
  every plane) and `banana-bunch` (hands of green fingers curving back up, the bare stalk, the purple bud).
- Models: `banana` is the plantain habit taller and stouter (4.8 m stem, 6 m with leaves, 12 leaves), its bunch on a
  stalk arching out of the crown (two crossed cards), suckers at its foot; `monstera` a rosette of long stalks with
  the blades hanging out and down (1.3 m).
- The trees: in the chunk generator a street or small tree (species 0, 3) is a banana instead when its own hash says
  so: `BANANA_IN_1024` = 10 (src/veg/shrubs.ts), drawn 4.8 to 6.6 m. Counted with the real generator over the Airport
  Residential pack (v_11_4): 26 bananas among 3,070 street and small trees (0.85%). A banana is a shrub record, so it is
  on the shrubs' ladder and casts no shadow (shrubs are never on the shadow list).
- Monstera: a garden kind (SHRUB_GARDEN weight 5, and dealt among the garden patches by shrubKindDealt); the banana
  is also in the garden list at weight 2 (hand and road plantings).
- Checked: viewer pictures, a banana in the game at (3745.3, -1896.5) from two sides.
Perf (models against impostors, one page, High, 1920 x 1080, M3 Pro, Chrome): shrub-eye 5.74 -> 6.22 (+0.48), repeat
  5.67 -> 6.28 (+0.61) (thirty kinds, earlier: +0.50, +0.23); airport-res-eye (town trees, bananas among them; 1 near
  and 2 far shrubs drawn) +0.1 to +0.2 in its first two rounds, then the machine was loaded by something else (street
  22 ms against 9 in the run before; that run's last rounds and the street pose are not usable). GPU memory: textures
  +0.8 MB (two layers), models and lists +0.3 MB. Up to 4 more draws (two kinds, two rungs). A banana takes a tree's
  place one for one; its cost against the tree it replaces is not separable (no switch) and was not measured.

## What was wrong (found 28 Oct)

- Shrubs are species 5 (`src/veg/species.ts`), drawn with model 3, spiderbench's 'small' tree (7.6 m at scale 1),
  squashed by `VEG_SHAPE[5] = [1.6, 0.68]`. 194k of them, placed by `pipeline/accra_pipeline/vegetation.py` (scrub
  land, open grass, forest fringe; R 0.9 to 2.3 m) plus road sides (`src/roads/sides.ts` sp 5) and the editor.
- The leaf-card rung is shared by every plant and capped: `vegCardMax` High 60, Ultra 120, `vegCardPx` 110 / 80 px.
  The selector (`wasm/accra-veg/src/lib.rs`, `select`) gives the card rung to the tallest plants on screen first, so a
  1.5 m shrub never wins against the trees round it: it is drawn as the solid mid crown (240 to 400 triangles, a blob)
  even at a few metres. And its leaves would be the small tree's cards shrunk to a fifth anyway.

## Plan (28 Oct)

1. **Fifteen-plus shrub kinds, original models** (no spiderbench, so no licence question): made by a script like
   `tools/veg/palms.mjs`, leaves as real bent strips textured from an original, script-painted atlas.
   Candidate list (Accra gardens, compounds and scrub, plus his pictures):
   ti red, ti pink, song of India (green/yellow dracaena), sword fern, hibiscus (red flowers), bougainvillea mound
   (magenta), croton (red/yellow/green), ixora (red flower heads), round-leaf shrub (his picture 4), golden duranta
   (lime), copperleaf acalypha (bronze), plantain, cassava, cocoyam / elephant ear, snake plant, guinea-grass tussock
   (wild scrub), calotropis (grey-green wild scrub).
2. **Their own ladder in the same selector**: shrubs get their own lists, thresholds and caps (new `Quality` fields),
   so trees never take their slots; near = every leaf with continuous LOD by rank; mid = a reduced leaf set, never a
   blob; far = the existing impostor.
3. **Kind in the data without growing it**: the placement's x_hi / y_hi bytes have 4 spare bits each (positions are
   12 bits); the instance record's bend bits (prm[2] bits 3-6) are free for shrubs (they never bend).
4. Pipeline deals kinds by context: ornamentals in compounds and near buildings, wild scrub kinds on open land.
5. Measure before / after (`tools/veg/prof.mjs`), worklog, report.

## Design (decided 28 Oct, before building)

**The sixteen kinds** (kind 0..15, 4 bits), each an original model made in `tools/veg/shrubs.mjs`:

| k | kind | look | far form |
|---|---|---|---|
| 0 | ti red (Cordyline) | maroon strap leaves, pink-red margins, some green at the base, tufts on 2-4 canes | rosette |
| 1 | ti pink | maroon with bright pink margins and streaks | rosette |
| 2 | song of India (Dracaena) | green strap leaves, yellow margins, on canes | rosette |
| 3 | sword fern | 12-16 arching fronds, pinnae as blades | fronds |
| 4 | hibiscus | dark glossy leaves on a mound, big 5-petal flowers (tone: red, pink, orange, yellow) | mound |
| 5 | bougainvillea | dark leaves, papery bracts in sprays (tone: magenta, purple, orange, white) | mound |
| 6 | croton | thick leaves red / yellow / green with yellow veins | mound |
| 7 | ixora | small dark leaves, round red-orange flower heads | mound |
| 8 | round-leaf shrub (picture 4) | multi-stem, round glossy leaves, a few yellow | mound |
| 9 | golden duranta | small lime-yellow leaves, dense | mound |
| 10 | copperleaf (Acalypha) | bronze-red mottled broad leaves | mound |
| 11 | plantain | 2-3 m pseudostem, big paddle leaves, torn, a dry one hanging | paddle |
| 12 | cassava | thin knobbly stems, palmate leaves (5-7 lobes), red petioles | paddle |
| 13 | cocoyam / elephant ear | big heart leaves on long petioles from the ground | paddle |
| 14 | snake plant | upright sword leaves, banded, yellow edge | rosette |
| 15 | guinea grass | wild tussock, straw-green blades, dry tips | fronds |

**Geometry, not cut-out cards.** Every leaf is its own small mesh (a bent strip shaped to the leaf's outline, folded
on its midrib), opaque: no alpha test, no texture, early depth works. Colour is procedural in the fragment shader from
per-vertex bytes (how far along the leaf, where across it, element type, the leaf's own variation) and a palette by
kind and tone. This is how the palms' near crowns were done (`tools/veg/palms.mjs`), which Kobina accepted. No licence
question (all original), no texture memory.

**Ladder for shrubs, its own**, in the same selector (`wasm/accra-veg`), so trees never take shrubs' slots:
- near: the kind's model, every leaf; continuous LOD: a shrub shows the share of its leaves its height on screen calls
  for (by rank), the rest shrink onto their attach point, the kept ones widen. One instanced draw per kind in view.
- far: four shared far forms (rosette, mound, fronds, paddle) of a few dozen triangles, coloured by kind and tone
  from the palette and shaped by the kind's proportions. At most four draws, whatever the kinds.
- impostor: the existing block impostors, coloured by kind (a kind colour table in `farMaterial`).
- No shadows from shrubs (as now). No mid rung.

**Code layout** (to keep hunks in shared files small): shrub materials and tables in a new `src/render/shrubs.ts`;
kind tables in a new `src/veg/shrubs.ts`; models in `public/veg/shrubs.bin` (own container: no spiderbench rebake, no
conflict with palmpatch) + `src/veg/shrubs.gen.ts` (heights, crowns, generated). `src/render/vegetation.ts` only
wires them in. A viewer page `tools/veg/shrubview.html` (served by the veg Vite config on :5209) draws the sixteen in a
row with the game's own shrub material, for comparing against the reference pictures.

**Data**: kind in the placement's `x_hi` high nibble (pipeline), into the instance record's prm[2] bits 3-6 (the
bend's bits; shrubs never bend) in `src/gen/vegetation.ts`; `PlantEdit.kind`; road sides and plant areas pick a kind
by hash among the garden kinds. Packs without kinds (old) get a kind by hash.

**Quality fields** (proposed, to be tuned by measurement): `shrubPx` (near rung from this height on screen; 0 none),
`shrubMax` (near cap), `shrubFarPx`, `shrubFarMax`. Low: impostors only (no models, as the trees).

**Found on the way: a bug in the selector's head.** `N_LIST` = 7 models x 4 rungs = 28 counts at head[0..28], but
`H_THR` = 24 and `H_VISITED` = 27 overwrite counts 24 to 27, which are the royal palm's lists (added 17 Oct). The page
then draws `min(threshold, cap)` royal palms on those rungs, from stale records. To be fixed in the relayout (counts
first, the numbers after them).

## Progress

- 28 Oct: diagnosis above; plan and design written.
- 28 Oct, built (uncommitted), type check clean, `cargo test` 4/4 (new: `shrubs_have_their_own_ladder`):
  - `tools/veg/shrubs.mjs`: the sixteen models (near + far each) → `public/veg/shrubs.bin` (707 kB gz, too big:
    trim) and `src/veg/shrubs.gen.ts`. Run `node tools/veg/shrubs.mjs`; it prints triangles per kind. First run:
    near 196 (snake) to 6,398 (bougainvillea: too many), far 48 to 311.
  - `src/veg/shrubs.ts`: kinds, names, garden / wild lists and weights, `shrubKindOf`, the palettes (`LOOKS`, 8 tones
    a kind; `shrubPalette()` → 13 slots x 128 rows), `SHRUB_SCALE` 3.8 (see below).
  - `src/render/shrubs.ts`: `shrubMaterial` (procedural colour per part; continuous LOD on the near rung; wind) and
    `shrubPaletteTexture`.
  - `wasm/accra-veg/src/lib.rs`: shrub lists (N_LIST 60 = 28 tree + 16 x 2), `set_shrubs(heights)`, own histogram,
    thresholds (`thr_s`) and caps from `select` params 42..45 (near px, far px, near cap, far cap); shrubs never on
    tree lists or the shadow list; HEAD 128 with counts first (fixes the royal-palm overlap). Built:
    `npm run wasm -- veg`.
  - `src/veg/wire.ts` VEG_H relaid (thr 64, shrubThr 67, visited 69, ms 70, bench 71, runs 75, plants 76, blocks 77,
    run0 128), `VEG_HEAD_IN` 64 / `VEG_HEAD_OUT` 128; `init` carries `shrubH`. Worker copies 128 head floats.
  - `src/render/vegetation.ts` (small hunks): shader chunks exported for shrubs.ts; `vegInstance` decodes `vgKind`
    (species 5: bits 3-6 of prm[2]; bend 0), shrub height `uShrubH` and rungs `uShrubRungs`; `farMaterial` shapes and
    colours shrub impostors by kind (palette slots 11, 12) and drops their trunk strip; load() makes 16 x 2 lists after
    the trees' and a mesh per kind per rung from `shrubs.bin`; onLists sets `shrubRung` from `VEG_H.shrubThr`;
    request() writes params 42..45.
  - `src/core/quality.ts`: `shrubPx`, `shrubMax`, `shrubFarPx`, `shrubFarMax` (Low 0s; Medium 70/40/16/500; High
    40/160/10/1400; Ultra 30/280/8/2400; NOT measured yet).
  - Data: `src/gen/vegetation.ts` decodes the kind from x_hi's top nibble when the pack's meta has `shrubKinds`
    (positions masked to 12 bits), else a hash pick from `SHRUB_ANY`; `vegBendBits` / `shrubKindAt` helpers;
    `PlantEdit.kind` (`src/data/worldEdits.ts`), used by `src/gen/worldEditsPlants.ts` (bend ignored for shrubs).
  - **Size:** shrubs keep their old size classes (s 0.15..0.38 from R / 6.1 in the pipeline). The new models are at
    true size at scale 1, so a shrub is drawn at `SHRUB_SCALE` (3.8) times its record's scale: `uVegShape[5]` and
    `uShrubH` carry it (VEG_SHAPE in species.ts is untouched; the editor's pick boxes still use the old squashed small
    tree, which is about the right size).
- 28 Oct, look iterations in the viewer (`tools/veg/shrubview.html`, shots by
  `node tools/veg/shrubshot.mjs --out=<dir> --q="kinds=4,5,6,7|kinds=8,9,10,11"`, own server on :5209):
  - ti red / ti pink / dracaena, cocoyam, snake plant, guinea grass read right from the first build. Ti colours
    lightened (they rendered near black).
  - The mounded kinds were sparse twig brooms: ~500 small leaves cover ~12% of a 2 m dome. Fixed the way the hedges
    are made: a lumpy **core** (part 6) at 0.82-0.92 of the crown, painted in the shader with two offset layers of lit
    leaves the plant's own leaf size, each tilted its own way (derivative tangent frame), deep shade between; the
    geometry leaves lie over it in rosettes from points on its surface (`mound()` with `core:`). Rings by latitude
    angle (the top was a flat facet); the top painted by plan position (it streaked). Open kinds (round-leaf,
    picture 4) keep no core: twig sprays.
  - Duranta's kite leaves were zero-area lines (a blade of one segment with points at both ends): small leaves now
    use `kite()` (2 triangles). PART.leaflet is an alias of leaf (code 6 is the core now).
  - Plantain halves: midrib -> half-way -> edge (hanging more towards the edge), tears open towards the edge.
  - shrubs.bin is now 819 kB gz: still to trim (budget it against download; perhaps drop `card` to the leaf base and
    derive, or fewer leaves on hibiscus / bougainvillea / ixora).
- 28 Oct, later (after a usage-limit break):
  - **In the game** (High; poses `shrub-eye`, `shrub-low`, `shrub-air` added to `tools/veg/poses.json`, the densest
    scrub in the city, chunk 112,58 in the east): near shrubs show their models. The impostors were bright confetti
    balls from the air: their palette colour (slots 11, 12) is now darkened (x 0.62) and greyed a quarter, flowers a
    small share (`bloom`). Cassava and round-leaf read as bare sticks at eye level: fuller leaves, darker canes.
  - **Pipeline** (`pipeline/accra_pipeline/vegetation.py`): kinds dealt by context in 30 m patches, garden kinds
    within 25 m of a building in a built-up place, wild kinds elsewhere (`SHRUB_GARDEN` / `SHRUB_WILD`, mirrored in
    src/veg/shrubs.ts); shrub tones uniform over 0..7 (each kind's own eight); kind in x_hi's top nibble; meta
    `shrubKinds: true`. All 306 packs rebuilt (46 s, `cd pipeline && .venv/bin/python -m accra_pipeline.vegetation`;
    public/data is gitignored). Download 18.77 -> 19.82 MB (+1.05 MB, the random tones and kinds). Pack 28,14's
    shrubs: grass 9.9k, cassava 11k, round-leaf 8.1k, plantain 7.2k, fern 1.8k, cocoyam 0.4k.
  - **Editor**: `src/editor/panels/plant.tsx` has a Kind select for shrubs ("Its own" + the sixteen), tone labelled
    Colour 1-8, no trunk bend for shrubs; `src/editor/ext/plants/module.tsx` carries `kind` through Rec, entities,
    edits and the pick sphere (the kind's model, at SHRUB_SCALE). Not tried in the editor UI.
  - **Measured and reshaped** (below). Tried and dropped: one mesh of all sixteen far models drawn in one call, an
    instance keeping its own kind's vertices (the GPU walked 2 M vertices to save draws that cost ~4 us each: +0.1 ms
    worse). Far models trimmed to 48-234 triangles, the heavy near ones trimmed (hibiscus flowers to 2 segments a
    petal, cassava lobes, cluster counts), High's near rung from 50 px (was 40), far from 13 px (was 10).
  - `setShrubDetail(on)` on Vegetation and `tools/veg/prof.mjs --toggle=shrubs` (models against impostors only, one
    page); prof.mjs also prints the main thread's render and frame ms now.

## Cost (28 Oct 2026)

Perf: the shrubs' models (near and far rungs)
Scales with: shrubs on screen above `shrubFarPx`, capped: near `shrubMax` (Low 0, Medium 40, High 120, Ultra 220),
  far `shrubFarMax` (0 / 450 / 1200 / 2000); one draw per kind in view per rung (32 at most).
Frame, impostors only -> models (uncapped interval, median of 4 x 240 frames interleaved on one page, M3 Pro,
  Playwright Chromium, ANGLE Metal, 1920 x 1080, High), final shapes:
  shrub-eye (densest scrub, eye level, 88 near + 353 far): 5.64 -> 5.91 (+0.27); repeat at the end 5.38 -> 5.99
    (+0.62): the "off" baseline moved 0.26 ms with the grass blades' streaming (fields 3 -> 10), "on" held 5.9-6.0
  shrub-low (12 m): 5.89 -> 6.00 (+0.11)
  shrub-air (120 m): 6.30 -> 6.31 (0)
  street (tools/veg/poses.json street, no shrubs near): 8.70 -> 8.66 (noise)
Where it goes (one page, shrub-eye, earlier shapes): off 5.65, on 6.05, shrub meshes skipped but lists kept 5.83,
  each shrub draw cut to one instance 5.85. So ~0.2 ms is the models' own GPU work, ~0.18 the terrain and grass
  blades now seen between leaves the impostor discs used to cover, and submission is negligible. A flat-colour
  pixel shader with no discard cost the same, so it is neither shading nor the dither; it scales with the many small
  triangles (far models were cut for that).
Draws / triangles at shrub-eye: +11 draws, 1.12 -> 1.28 M triangles (+14%: over the +5% default ceiling at the
  densest point). GPU memory: vegModels 4.3 MB with the shrubs (models + lists; not split out). Main thread: the
  answer's apply 0.02 ms avg. Worker: select p50 0.08 ms at shrub-eye.
Download: public/veg/shrubs.bin 631 kB gzip (only where `shrubFarPx` > 0: Medium up); the packs +1.05 MB.
Per preset: Low impostors only (no models; cost 0); Medium 70 px / 40, 18 px / 450 (not measured); High as above;
  Ultra 36 px / 220, 10 px / 2000 (not measured).
Bench flight: not run (mostly aerial; the air pose shows 0).
Not measured: Medium and Ultra frame cost, other hardware, the editor's kind picker in use, a garden pose (few
  shrubs stand in compounds: the pipeline only places them on scrub and open grass).
Not measured either: the old shrubs' own cost. "Off" here is impostors only, cheaper than the old shrubs (the small
  tree's solid crowns on the trees' rungs), so the change against before is smaller than these deltas.

## Where things are now (for the next session)

| What | Where |
|---|---|
| The sixteen models | `tools/veg/shrubs.mjs` (`KINDS` at the bottom: builder + parameters each; `node tools/veg/shrubs.mjs`) -> `public/veg/shrubs.bin`, `src/veg/shrubs.gen.ts` |
| Kinds, names, palettes, garden / wild lists, SHRUB_SCALE | `src/veg/shrubs.ts` (`LOOKS`: colours and pattern numbers a kind, eight tones) |
| Shader | `src/render/shrubs.ts` (parts: 0 leaf, 1 stem, 2 petal, 3 eye, 4 flower head, 5 dry, 6 core, 7 blade) |
| Wiring | `src/render/vegetation.ts` (VERT_PARS vgKind / uShrubH / uShrubRungs, farMaterial, load lists, onLists, request, setShrubDetail) |
| Selector | `wasm/accra-veg/src/lib.rs` (N_KIND, N_TREE_LIST, set_shrubs, hist_s / thr_s, params 42..45); `npm run wasm -- veg` |
| Head layout | `src/veg/wire.ts` VEG_H / VEG_HEAD_IN / VEG_HEAD_OUT; worker copies 128 floats |
| Data | pipeline `vegetation.py` (pick_kind), `src/gen/vegetation.ts` (decode), `src/gen/worldEditsPlants.ts`, `PlantEdit.kind` |
| Editor | `src/editor/panels/plant.tsx`, `src/editor/ext/plants/module.tsx` |
| Viewer | `tools/veg/shrubview.html` / `.ts` (`?kinds=4,5&far=1&tone=2&px=60&view=high&dist=9`), `tools/veg/shrubshot.mjs` (own server :5209) |
| Measuring | `VEG_PORT=5209 node tools/veg/prof.mjs --q=high --toggle=shrubs --poses=shrub-eye,shrub-low,shrub-air,street` |

## Open, in order of worth

1. **His review of the look.** The contact sheet was made from the viewer (four rows of four). Known weak spots:
   the cored mounds (hibiscus, bougainvillea, ixora, duranta, copperleaf) read as leafy balls up close (the core
   shows between the leaves); they stand on bare stems (crowns high); the plantain's dry leaf is a stiff brown
   plank; ti leaves are dark in shade.
2. **Gardens.** Shrubs stand only where the pipeline puts them (scrub, open grass, forest fringe), so the garden kinds
   are rare in town. Adding compound shrubs by buildings in built areas (a new placement class, capped per chunk)
   would put ti, croton, hibiscus and bougainvillea where people look; it adds plants, so measure.
3. **Triangles at the densest point** +14% (ceiling +5%): if Kobina wants it inside, lower `shrubFarMax` / raise
   `shrubFarPx` on High, or trim the far models further.
4. Measure Medium and Ultra; run the bench and the gate when committing.
5. Not committed. Shared files with this session's hunks: src/render/vegetation.ts (also the game session's
   uncommitted hunks), src/core/quality.ts, src/data/worldEdits.ts, src/gen/vegetation.ts,
   src/gen/worldEditsPlants.ts, src/editor/*, src/veg/wire.ts, src/workers/veg.worker.ts, wasm/accra-veg,
   src/wasm/veg (built), pipeline vegetation.py, tools/veg/prof.mjs, tools/veg/poses.json. Stage only hunks of this
   work (git add -p) when committing.
6. Royal-palm head overlap fixed by the relayout (counts 24-27 were overwritten by thresholds since 17 Oct): worth a
   line in the commit message.

## The far shrubs (22 Dec 2026, by the beaches session)

Kobina was shown them as "far shrubs drawn as near-black balls". What was wrong, measured on one page (every shrub in view as its near model,
then every one as its stand-in, from the same four places, over the stand-ins' pixels): the stand-in was a solid ellipsoid where the plants are
mostly gaps (a cassava covers 7 to 9% of its square, a plantain about 15%), and it gave back 0.2 to 0.6 of the near model's green, least with the
sun beyond it: nothing of the sun came through its leaves.

Now each kind has two small pictures of its own near model (`tools/veg/shrubfar.py`: from 14 and from 52 degrees up, 64 px, drawn six times finer
and averaged; the painted atlas's colours, the crown's own shade, the first tone's petals) -> `public/veg/shrub_far.webp` (91 kB, 64 layers) and
`src/veg/shrubFar.gen.ts` (how far each reaches, what its cover asks a mip level, its leaves' mean colour). `farMaterial` draws the picture nearer
the way the plant is seen (the line between the two moved about by its seed), one way round or the other, in its tone's leaf tint; the share of a
texel that is petal is worked out from the two colours it was mixed from and turned to the tone's own flower colour. It is lit as a mass with the
sun through its leaves and the sky on their gloss, as close to. The ball stays only for a page whose pictures did not come.
`Quality.shrubFarLeaves`, on every preset now (Low too: 1.4 MB on the GPU, one texture read a pixel, which Medium and up paid before).

Far against near, linear, red / green / blue, over the same pixels: looking north 0.44/0.62/0.45 -> 1.06/1.30/1.00, east 0.37/0.55/0.37 ->
1.00/1.22/0.92, south 0.17/0.23/0.16 -> 0.87/1.05/0.80, west 0.24/0.35/0.22 -> 0.89/1.08/0.83 (the sun's share cut by a further 15% after that).
Seen on Low, Medium, High and Ultra over the open fields at (7300, 900), (-18300, -9900) and (21300, 14100) and
over the lagoon behind Labadi beach, from 14 to 150 m up.
**Run `shrubfar.py` again after `shrubs.mjs` or `shrubtex.ts`** (new kinds, shapes or colours).
Not measured: the frame (Kobina: no benchmarks until he says). It draws fewer pixels than the ball (about half of them are cut out) with one read each.
Low's trees are still balls on sticks (`vegImpostor` 0 there: the trees' pictures are 30 MB); the same small pictures would do for them.
