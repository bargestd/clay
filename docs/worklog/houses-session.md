# Houses session (10 Dec 2026 on)

Kobina, 10 Dec 2026: the rendered buildings "are mostly basic (like boxes and roofs and windows only)"; more
properties that ground a building in a real Ghanaian house, roofs first: real roofing surfaces with depth (normal maps,
parallax), joint covers, gutters and downpipes, tanks (his two Sketchfab models), parapets and secret roofs, solar
panels; then porches, balconies, front doors; house styles with settings exposed. "PLEASE don't cut corners and make
shitty looking things".

Research and the interactive page: `docs/research/houses/` (README, `page/` published as a private artifact "Accra
houses: roofs first"). The page's pictures (`page/img/`) are git-ignored. He said "let's cook" to the plan as laid out
(roofs first: surfaces, then parts, then parapets and tanks; doors; porches and balconies; styles).

## Step 1: roof surfaces (Quality.roofKit, roofDepth, roofShadow)

- Kinds (`src/gen/typology.ts` RK): 1 corrugated zinc, 2 long-span IBR, 3 step tile, 4 standing seam, 5 stone-coated,
  6 clay, 7 shingle, 8 asbestos-cement. Picked per pitched roof in the generation worker (`planRoofKind`) by district
  rates from the research (census + what is sold), with an age (0 new to 1 old) and the kind's colours.
  `buildingsM5.ts` puts kind | age << 4 into the kernel's twelfth byte; `roof.rs` writes it onto the roof slopes'
  aWall bytes as [kind, age 0..255, 0, 0] (walls keep their own). Tile kinds keep CLS.tile, the rest CLS.sheet, so the
  clutter and other class readers see what they saw.
- Shader (`src/render/materials.ts` ROOF_GLSL, ROOF_BODY): each kind a height h(u, v) from the profile's dimensions;
  normal from h, parallax by marching h (High 8 steps + 3 refine within 20 m, Ultra 16 + 4 within 35 m), self-shadow
  toward the sun (Ultra, 8 steps within 25 m, applied to the directional light only by a patched light loop). Narrow
  parts (seams, ribs' sides, course steps) are widened to a pixel instead of dropped, and fade only when their period
  is under about three pixels; the lost slope goes into the roughness. Weathering by kind and age (rust by sheet and
  lap, chalking, dust in the troughs, algae, lichen) from one band-limited fbm (`rkFbm` drops octaves under two
  pixels). Past about 0.3 m a pixel a far form gives the near look's average for a few multiplies.
- Ranges through the generic fade (`fade.ts` roofDepth, roofShadow), the building's seed as the mask.
- Editor: Roof > Surface (as generated or one of the eight) and Age on a building's Properties (High and Ultra);
  BuildingEdit `roofKind`, `roofAge`; ProceduralOverride the same.
- Low and Medium: M0 shells, no kinds (roofKit 0). Bringing the kinds to them is open.
- Measuring: `node tools/looks/roofprof.mjs --q=high|ultra` switches the kinds against the same roofs as before
  (uRoofKit.z) live on one page, interleaved, with each round's own difference ("paired").

### Measurements (Apple M3 Pro, Chromium uncapped, 1920x1080, another session's test browser also drawing)

Live A/B, kinds against the same roofs drawn as before them:

| Pose | Ultra | High (first) | High (after octave cut) | High (after far form) |
|---|---|---|---|---|
| Nima drone 8 m | +0.99 | noise | | |
| Nima drone 22 m | +0.78 | +0.29 | +0.38 | |
| Nima drone 60 m | +0.22 | +0.41 | +0.14 | +0.15 |
| Nima street | +0.38 | +0.11 | | |
| City from 300 m | noise | +0.84 | +0.49 | +0.22 |

Frame times themselves were 13 to 26 ms under the other load: not comparable with the gates.

After the far form, on a quieter machine (paired = the median of each round's own difference):

| Pose | High | Ultra (kinds against before) | Ultra parallax alone | Ultra self-shadow alone |
|---|---|---|---|---|
| Nima drone 8 m | | +0.51 | +0.63 | noise (-0.46) |
| Nima drone 22 m | +0.29 | +0.88 | +0.57 | noise (-0.28) |
| Nima street | | +0.14 | | |
| City from 300 m | +0.11 | noise (-0.45) | | |

The parallax's steps now follow how far the ray runs through the relief (from 0.35 of RK_STEPS looking straight
down to all of them at a grazing look, fewer as it fades); its cost after that was not measured cleanly (another
session's browser was drawing; to repeat: `roofprof.mjs --q=ultra --a=x=0 --b=`).

### Look check, ring 1 (Ultra, six districts: straight down from 25, 60, 150 m, four 30 m obliques, 300 m, street)

- Rib and course directions: the shots looked skewed, so checked in the game itself: of 4,000 roof triangles round
  Nima, every one has u level along its own eave and v square to it up the slope (and a kernel test,
  `roof_uv_follows_each_slope`, holds it for hip, gable and mono-pitch plans at 0, 24 and 61 degrees). The skew is the
  lens: 57 degrees of view, so the frame's edges are 30 degrees off straight down. `roofring.mjs --uv=1|2` draws u or
  v as bands for the next look.
- Zinc: every other sheet fully rust-brown, a candy stripe (each sheet's age spread +-45% about the roof's). Now the
  roof weathers together in patches a few metres across, a tenth of the sheets replaced and bright.
- Asbestos-cement: half-metre orange "lichen" blobs over a quarter of the roof, read as camouflage. Now black mould in
  streaks down the corrugations and small sparse rosettes of lichen.
- Painted sheet: rib edges caught the sun as hard white lines; roughness 0.32 -> 0.42 new (0.36 bare metal).
- The mix: measured roof area by kind round each district in the game (scratch tool, reads the loaded meshes):
  Nima, Chorkor, Osu, Madina had 10-13% corrugated zinc and ~40% painted, because the pipeline calls a district
  informal only where buildings cover more than about half the ground. A one- or two-storey house under 300 m2 in a
  planned district now takes the informal row: Nima 56% zinc, Chorkor 58, Osu 64, Madina 42, Jamestown 38, Legon 25;
  painted 10-31%. The rates themselves are as in the research page.
- Small capped hips (kiosk size) show a dark flat square with a cross at the top: the kernel's flat cap, open.

### Ring 2 and 3, and the close-ups (`tools/looks/roofkinds.mjs`: one slope of each kind from 7 m)

- Zinc close up: the rust was a flat tan with no grain. Now darker red-brown with blooms, pits and a dark front where
  it meets the zinc; weathered zinc dulls (metalness 0.6 -> 0.25, roughness up with age) instead of mirroring the sky.
- Asbestos close up: at age 0.73 it read clean white; the mould was there (debug view 4) but at albedo ~0.28, which
  the midday exposure shows as near white. Age now darkens the sheet itself (to 0.6) and the mould is near black.
- Ring 3 (Ultra, kinds against roofKit 0, Nima, Chorkor, Osu, Madina, Legon; High at Nima, Legon): the city reads as
  weathered corrugated sheet with the odd tiled and painted roof, where before it was all terracotta; nothing repeats
  in the 150 m top-downs (each roof its own seed); the uv is right on every face.
- Still open: a faint stipple in asbestos corrugation at ~30 m (about two pixels a wave, just before it fades);
  kiosk-sized capped hips show the kernel's dark flat cap; Jamestown not shot (my point was a park); no low sun or
  night shots yet; Low and Medium have no kinds (M0 shells).

### Final A/B (quiet machine, load 2.8 to 3.7, paired median of 5 rounds x 240 frames, 1920x1080, M3 Pro)

```
Perf: roof surfaces (Quality.roofKit / roofDepth / roofShadow)
Scales with: roof pixels within 20 m (High) / 35 m (Ultra) for parallax, 25 m for self-shadow (Ultra); beyond 0.3 m a
  pixel a few multiplies (the far form)
Frame, kinds against the same roofs drawn as before (uncapped interval):
  High   drone 8 m 12.54 -> +0.20, 22 m 13.96 -> +0.11, 60 m 15.28 -> noise, street 12.64 -> noise, 300 m 14.18 -> +0.06
  Ultra  drone 8 m 18.82 -> +0.25, 22 m 22.00 -> noise, 60 m 21.22 -> noise, street 25.78 -> noise, 300 m 21.31 -> noise
Draws / triangles: unchanged (the same meshes; the kinds ride in aWall bytes the roofs already had)
Main thread: none   Worker: planRoofKind per pitched roof (a few hashes)   Download: none
Per preset: low 0 (no cost), medium 0 (no cost), high 1 (8+3 steps, 20 m), ultra 2 (16+4 steps, 35 m, shadow 25 m)
Bench flight: not run
Not measured: other hardware; High and Ultra were over their gates at these poses before the roofs (12.5-15 and
  19-26 ms against 7 and 14)
```

## 11 Dec: the roofs' parts (Quality.roofParts)

Ridge and hip caps (bent sheet in the roof's kind) or half-round ridge tiles on tile roofs, valley flashing, fascia and
barge boards, gutters (half-round PVC in white, black or grey, or galvanised box gutters) and downpipes with swan necks,
built from the roof kernel's own skeleton.

- Kernel: `wasm/accra-gen/src/roofparts.rs`. `Roofer.parts_mode` runs the same roofs again and emits the parts in place
  of the shells (hips, gables, L-shapes, skillions). Fascia and gutters stop at party walls: the roof kernel ignores
  party edges, so its eaves overhang into the neighbour, and a fascia there ran into the next house's wall (a dark
  spike at Legon's joined houses). Tests: `cargo test` in wasm/accra-gen (21, four of them the parts').
- Plan: `typology.ts planRoofParts`. Rates by row (fascia / gutter / galvanised): informal .4/.07/.35, estate
  .75/.25/.25, planned .85/.35/.15, upscale .95/.6/.05, commercial .7/.25/.3, industrial .5/.4/.7. Two to four pipes
  by perimeter.
- Layer `rparts` (`layers.ts roofPartsLayer`): the gen worker builds a chunk's parts cut in 4x4 tiles of 125 m
  (`buildingsM5.ts PART_TILES`), one mesh each. The layer shows a tile while its near edge is within
  Quality.roofParts (3D, 10% hysteresis, at the 4 Hz streaming update). Shading: `materials.ts TRIM_BODY` (CLS.trim 11,
  aWall [kind, age, part, finish]).
- Shots: `tools/looks/roofparts.mjs`. It finds houses by their downpipes, or by caps and fascia where none have
  pipes, and shoots each from clear-sight spots: eye x3, under the eave, above, at the ridge x2, and down from 25, 60
  and 150 m. Options: --partcol (parts coloured by kind), --solo, --off=1, --pick. Sets: docs/screens/looks/roofs/
  parts1, parts2 (Legon, before and after the party-wall fix), parts3l (Legon after tiling) and parts3n (Nima).
- Cost: `tools/looks/roofprof.mjs --layer=rparts_` hides the layer through `layers.mask`, because its own update owns
  `.visible`. `--what=shadow` toggles only the shadow casting, which measured as nothing.

What the A/B found: on Ultra, with chunks whole and a 250 m reach, Nima at 22 m cost +1.67 ms. That cost was pixels
(a quarter of the pixels gave +0.27 ms), and it came from parts far off. A gutter 0.12 m wide is under a pixel past
~110 m at 1080p, and thin triangles shade whole 2x2 quads. So: tiles of 125 m, and 150 m reach on both presets.

```
Perf: roof parts (Quality.roofParts)
Scales with: houses with pitched kinded roofs in the tiles within 150 m (High and Ultra); per-frame work is the 4 Hz
  tile check over the attached tiles (16 a chunk, a handful of chunks)
Frame, parts hidden -> shown (uncapped interval, paired median of 6 x 240 frames, M3 Pro, 1920x1080):
  High  Legon 8 m 10.15 +0.32, Legon 30 m 10.86 +0.16, Legon street 9.30 +0.10, Nima 22 m 13.68 +0.28, 300 m +0.09 (none drawn)
  Ultra (150 m) Nima 22 m 21.61 +0.26, Legon 8 m 21.23 +0.42; (250 m, before) Nima 22 m +1.67
Draws: +11 to +37 on High (330 -> 355, 340 -> 377: +3 to +11%), +35 on Ultra; triangles +20 to +75 k drawn (main pass)
Main thread: the tile check at 4 Hz (a sphere distance per tile)   Worker: a second kernel pass per chunk in reach
Download: none
Per preset: low 0, medium 0 (no layer, no job), high 150 m, ultra 150 m
Bench flight: not run
Not measured: other hardware; High and Ultra were over their gates at these poses before the parts (9-14 and 17-22
  ms against 7 and 14); draws over the +5% default at two poses
```

Still open: parts appear tile by tile at 150 m, a line one or two pixels wide (no fade); no box gutter, skillion or
L-shape valley seen close up in the shot sets (the kernel tests cover their shapes); a downpipe can pass through a
lower neighbour's eave where houses stand 0.9 m apart; Osu and Madina not shot.

## 11 Dec: parapets and secret roofs (Quality.secretRoofs), copings, outlets, the tanks' deck

A secret roof is a low-pitched sheet roof hidden behind a raised parapet. The house reads as flat-roofed from the
street, and from the air the roof shows inside the parapet's box (his East Legon picture, ref3).

- Kernel (`wasm/accra-gen/src/roof.rs`) has styles 4 (secret, a hidden hip) and 5 (secretGable). How it builds them:
  - The parapet is at least 0.6 m. The deck is concrete slab (CLS 8, `DECK_RGB` greys). The parapet's inner face and
    cap are in the walls' colour.
  - The hidden roof stands on the footprint inset by the parapet (0.18 m) plus a deck margin of 0.3 to 0.65 m.
  - It sits on a block course 0.15 m high (no see-through gap under the sheet's edge; the first ring showed one).
  - Its ridge stays 0.1 m under the parapet's top. Pitch is 0.08 to 0.3.
  - A gable that fails falls back to a hip. Courtyard plans and plans too thin for the inset stay flat behind the
    parapet.
  - Over 913,895 footprints (roofcheck): 883,758 hidden roofs, 30,137 flat fallbacks, 0 bad indices or non-finite
    values. Downward-facing roof triangles: 14 of 1.54 M (17 of 1.77 M with decks). About 3.6 µs and 45 triangles a
    building.
- The tanks' deck (Kobina: "some parapets hosting secret roof have a roof cut out for water tanks"):
  - `notch_corner` cuts a square 2.6 to 3.6 m a side out of a back corner of the hidden roof. The corner must be
    convex and near-square, both edges at least the side plus 2 m, never on the street's edge.
  - The slab is open there. 45% of secret roofs have a deck.
  - `Roofer::tank_deck_of` / `BuildingMesher.tank_decks` report the same corner without building anything, so the
    tanks (`buildingDetail.ts tanksOnDecks`) stand in it.
- Parts pass (Quality.roofParts, `roofparts.rs parts_parapet`):
  - Copings (part 8, PF.coping 256): 40 mm proud of both faces, 60 mm deep, a 30 mm drip, painted with the walls.
    Shaded in `materials.ts TRIM_BODY`: grain, dirt by age on the top, a darker underside.
  - Outlets: 2 to 4 PVC spouts through the parapet on non-party edges, each into a downpipe with a shoe.
  - The hidden roof gets its caps and a galvanised box gutter.
  - Flat roofs get copings and outlets by row too.
- Plan (`typology.ts planSecret`, estimates):
  - Houses: upscale 24%, planned 12%, estate 7%, commercial 4%, informal 1.5%, industrial 0. These are scaled by type:
    villa and bungalow 1, compound and block 0.5, institutions 0.3 to 0.4.
  - Not on tagged shapes, tile or concrete roofs, over 12 m high or under 50 m².
  - Hidden gables 22%. Parapet 0.9 to 1.5 m.
  - The hidden roof's kind is a sheet: tiles, zinc and asbestos are mapped to seam, step tile or IBR.
- Editor (Building panel):
  - Roof shape "Secret roof (hidden hip / hidden gable)".
  - A Parapet section: height 0 to 1.8 m and "as generated", Coping (generated / on / off), Open deck for tanks.
  - Stored in BuildingEdit `parapet`, `coping`, `tankDeck`. On Low and Medium (M0 shells) a secret roof shows as flat.
- Quality.secretRoofs: Low 0, Medium 0, High 1, Ultra 1. It is a scale on the rates, read in the gen worker; 0 means no
  secret roofs and no cost.
- Tools:
  - `tools/looks/secretroofs.mjs` finds houses by their copings (--gable=1 for hidden gables, --flat=1) and shoots air
    x4, eye x4, over the coping x2, under, a pipe, and down 25/60/150 m.
  - `tools/looks/loadprof.mjs` is the A/B for a generation-time field: page loads A, B, A, B, paired medians, at fixed
    poses.
- Kobina, 11 Dec, mid-work: "tanks on roofs sit on some ugly platform or stand. which is not true to life. only tanks
  not on roofs stand on a platform." So the roof tank model (`props.ts waterTank`) now stands straight on the slab:
  1.1 m across, 1.23 m high. Every tank placed today is on a roof. Tanks off the roofs (towers, the ground) get their
  stand in the tanks step.

## 11 Dec: his tank model on the roofs (Quality.roofTanks)

Kobina: "use his tank model for the roof tanks".

- What is drawn: "Overhead Water tank" (Pixel_Monster, CC BY 4.0; ATTRIBUTION.md), via `tools/houses/tanks.py`
  (Blender). The script splits the file's two tanks and stands each on y 0 about its axis. In his file the white tank is
  the one west of x −5.5; the research note had it the other way, and the game shots showed the swap. Each tank is 254
  triangles, 1.14 m across and 1.29 m to the lid knob. The script writes `public/textures/tanks.bin` (22 KB) and his
  three textures as KTX2: colour 209 KB and metal-roughness 235 KB in ETC1S, the normal map 533 KB in UASTC with RDO
  and zstd. UASTC for all three was 2.5 MB.
- Renderer: `src/render/roofTanks.ts`, which takes the tanks from Props as the shop gates do.
  - It has three meshes: his black tank near (worn, or new through aLook), his white tank near, and the props'
    cylinder far, tinted by `TANK_FAR`.
  - His model is drawn within Quality.roofTanks (High and Ultra 150 m). Records are sorted when chunks change, the
    view changes, or the camera has moved 20 m.
  - It loads after `ready`. Until then, and with roofTanks 0, Props draws the cylinder in the look's colour.
  - The material is double-sided, as his file's is (`doubleSided: true`): 8 to 12 wall faces under the shoulder notches
    face inward. Drawn one-sided, the tank showed a hole beside each notch (shot t4 eye1).
- Looks (`buildingDetail.ts tankVariant`, estimates): worn black 70%, worn white 16%, new black 14%. Sizes run from
  his 1000 L tank up to 1.15 times as big.
- Placement: flat roofs as before (now straight on the slab), and secret roofs' open decks (`tanksOnDecks`): one to
  four tanks in rows 1.35 m apart in the kernel's square.
- Shots: `tools/looks/tanks.mjs`. It picks camera spots with a clear sight line both ways and at least 1.3 m from every
  tank. A camera beside a tank's wall had blown its ribs up into spikes across the frame (t1 to t3), and a camera below
  a slab looks up into the tank's open bottom (it has no bottom face).

### Next: tanks off the roof (design, 11 Dec, not built)

Kobina: "only tanks not on roofs stand on a platform". A house with a pitched roof and no tank house keeps its tanks in
the yard: on a steel angle stand, a block stand, a tall braced tower, or on the ground on a low plinth.

- Where they go is decided in the pipeline (`plots.py do_tile`), the only place that knows a compound's plot, its main
  house and its gate together. For each compound whose main house gets yard tanks, take the plot corner farthest from
  the gate, inset 0.4 m from the wall and at least 0.6 m from any footprint, where the stand's square (1.3 to 2.6 m)
  fits. Failing that, try the next corner; failing all four, the house has no yard tanks. Kind and count follow from
  the house's seed at run time.
- Pack: a list beside the gates in the walls container (x, y as the gates' int16, a heading byte). That is 5 bytes a
  compound, streamed with the walls, not before flyable. Wall and gate numbering is untouched (world.json keys edits by
  it).
- Runtime: the walls worker passes them on. The tank renderer (`roofTanks.ts`, to become `tanks.ts`) draws his tank on
  top and each stand kind as one instanced model, made once in code: angle-iron legs, braces and a plate deck; block
  piers and a slab; the tower's four legs and X-braces. Within Quality.roofTanks his model and the stands, beyond that
  the cylinder on a box. Low and Medium get the props' cylinder and box.
- Rates (estimates until his pictures say otherwise): pitched-roof houses 85% yard tanks; of those, steel stand 50%,
  block stand 25%, tower 10% (two-storey and up), ground 15%. One to three tanks.
- To settle first: a plots run on one bbox (PLOTS_BBOX) to check the corner pick against the walls, then the whole city
  once the A/B runs are done (it loads every core).

### Perf: roof tanks and secret roofs (11 Dec)

```
Perf: his tank model on roofs (Quality.roofTanks 150 m, High and Ultra)
Scales with: tanks within 150 m (3 to 10 near, up to 91 far at the poses); three draws at most, near ones shadow casters
Frame, hidden -> shown (median uncapped interval, 5 pairs x 240 frames, one page each, M3 Pro, 1920x1080):
  High:  nima-22m -0.03, legon-8m +0.00 (9 pairs), legon-30m -0.02, legon-60m +0.07, street-legon -0.15 (9 pairs),
         deck-tanks (6 near) +0.01 ms
  Ultra: nima-22m +0.02, legon-8m -0.24, legon-30m +0.00, legon-60m -0.00, street-legon -0.02, deck-tanks -0.11 ms
Draws: +3 and their shadow-pass draws; triangles +254 a near tank in each pass drawn
Main thread: refresh on chunk/view change or 20 m of travel, nothing a frame otherwise   Download: 22 KB + 977 KB KTX2
Per preset: low 0 (cylinder, as before), medium 0, high 150 m, ultra 150 m
Bench flight: not run (the feature measures under the noise; to run with the next houses step)
Not measured: GPU memory of the three textures (registered as 'rooftanks', not read out); other hardware
```

High's first in-page run, at machine load 28, read street-legon +3.63 ms (pairs -0.47 to +5.78); re-run with 9 pairs
at load 23: -0.15 ms, all pairs within 0.4 ms. Page-load A/Bs (loadprof) were not used for the tanks: Ultra's draw count
moved by hundreds between loads.

```
Perf: secret roofs (Quality.secretRoofs, generation only)
Frame, A off -> B on (page loads A, B paired, M3 Pro, 1920x1080):
  High (3 rounds): nima-22m +0.13, city-300m +0.27, legon-8m +0.06, legon-30m +0.13, legon-60m +0.02, street -0.01 ms
  Ultra (rounds 1-2 of two runs; the third of each spoiled by load): pairs -2.1 to +1.3 ms, no pattern: under the noise
Not measured: worker time a chunk (the kernel's extra plan); bench flight
```

Look check of the tanks (t7, t7f, Ultra): three tanks on decks and two on plain flat roofs, each from eye level all
round, obliques, foot, close, straight down from 25/60/150 m and at the 150 m swap. Fixed on the way: spikes (camera
beside a wall), holes at the notches (one-sided), black and white swapped. Left: cuts within 2 m of a camera on a roof
come from the camera's near plane (main.ts sets it from the height over the terrain: 2 m on a roof); proposed as its
own task. The swap at 150 m is 9 px a tank there and was not judged. Night not shot.

## 11 Dec: tanks in the yard on their stands (Quality.yardTanks)

Kobina: "yes commit and move on to the yard tanks" (secret roofs and roof tanks committed: b562ecf).

- **Where** (pipeline `accra_pipeline/yards.py`, `uv run --project pipeline python -m accra_pipeline.yards`, ~6 min
  for the city on 6 workers; `YARDS_PACKS=14_6` for one tile, 11 s): it reads what ships (the building packs and the
  walls packs), not the plots stage's 200 MB pickle, so its records follow the packs' own building order and nothing
  of the walls' or gates' numbering moves. For each house (types unknown, compound, bungalow, villa; 40 to 600 m2):
  candidates along each edge of its footprint, 0.8 m off the wall, square to it, a double stand (2.9 x 1.5 m) and a
  single (1.55 m); kept when clear of every house by 0.45 m, of every wall line by 0.25 m and of every gate by 3 m,
  with no wall between it and the house's middle, and seven of eight rays from it meeting a wall or a house within
  40 m (a yard, not open land); the best is the one farthest from the street edge (the pack's front edge), else from
  the nearest gate. `y_i_j.bin` per tile: y_b u16, y_q i16 x 2, y_head u8, y_fit u8 (6 bytes a house).
  Legon tile 14_6: 2,386 houses, 2,289 doubles, 66 singles, 31 with no spot.
- **What** (game, `src/gen/buildingDetail.ts yardTanks`, constants in `src/gen/stands.ts`): houses with a pitched roof
  or a secret roof with no open deck, `Quality.yardTanks` of them (0.85 on High and Ultra; Low and Medium have no
  building detail). Steel angle stand 50%, block piers and slab 25%, braced tower 10% (two storeys and up, else
  steel), concrete pad 15%; two tanks side by side on a double 55% where two fit. Stand heights 2.0 / 1.4 / 4.8 / 0.2 m
  x 0.85 to 1.15. Estimates until his pictures say otherwise. The stand stands on its deck's highest corner, legs and
  piers 0.5 m into the ground.
- **Drawn** (`src/render/props.ts standModel`, PROP 34 one tank / 35 two, variant kind | step << 2 | paint << 6): eight
  models made once, instanced with the props. Angle iron as its two flanges (each a strip drawn from both sides: 8
  triangles a member), flat-bar braces in the sides' planes, rails just inside the legs' flanges and braces just
  outside (no shared planes), timber boards with gaps on the top frame, a tower's crossed braces in three bays and a
  ladder; block piers 0.4 m painted (cement, white, cream) under a cast slab; a pad. The tanks are ordinary tank
  props on the deck, so his model draws them within Quality.roofTanks.

## 12 Dec: air conditioners' outdoor units (Quality.acUnits)

Kobina asked for AC outdoor units on homes and other buildings, from his models on the external drive (one with a
turning fan), made cheaper with his remesher, a cheaper one still made in code, materials right and aged. The research
for this and the other parts he asked for (balconies, doors, windows, porches, garages, plan shapes) is in
`docs/research/houses/parts-research.md`.

- His models: Rusty-exe's split condenser (the house unit, 757 triangles, its fan its own part) and HusarL's twin-fan
  top-discharge condenser (1,500 triangles, fans as two quads with the blades painted on). Credited in ATTRIBUTION.md.
- `tools/houses/acunits.py` (Blender): turned (never mirrored) to the props' frame, back at z 0, front -Z, foot at y 0;
  scaled to a 0.77 m split unit (LG 2 HP class) and a 1.4 m commercial one; fans found, pivot and axis from their own
  vertices. Out: `public/textures/acunits.bin` (107 KB), and each body without its fans for the remesher.
- `tools/houses/actex.py`: his textures as one 4-layer KTX2 array (albedo 1,024, normal and ORM 512); the LG logo
  inpainted out of the front. 1.2 MB.
- `tools/houses/acmid.py` + `tools/houses/acremesh` (a crate that runs his `wasm/remesh-core` as it is): 571 to 166 and
  1,496 to 226 triangles, deviation under 2% of the size, textures baked at 256 px. 190 KB in all.
- `tools/houses/acfar.py` + `acfarpack.py`: flat pictures of each side of his models (logo-free), a 512 px layer a
  model, for a 12-triangle box made in `src/render/acUnits.ts`. 98 KB.
- `src/render/acUnits.ts`: near (Quality.acUnits m: High 15, Ultra 25) his model, fans turned in the vertex shader by
  the shared clock (7.5 rad/s, each unit ±15%, one in four still; Kobina 12 Dec: the first 25 rad/s was too fast);
  middle to 3.5 times that; far box to 200 m; none beyond. Wall units stand 0.12 m off the wall on two angle-iron
  brackets (six boxes). Aged in the fragment shader by a per-unit age: yellowed plastic, grime and run-off streaks,
  harmattan dust on top, rust low down. Off (0, Low and Medium): the props' plain coded units, nothing downloaded.
- Placement (`src/gen/buildingDetail.ts`): the wall units as before; roof units now a row across a heading, the twin-fan
  condenser on the big buildings (variant 1), split units on the mixed ones.
- Faults found in the look check and fixed: the texture layer read one too high (`layer + 0.5` rounds up: every part
  wore its neighbour's picture); his alpha is meant (grille wires, the opening behind) once the layer was right; his
  commercial unit maps its mirrored half at u 1 to 2 (the near textures repeat); his galvanised panels at 0.8 metal
  read black with no reflection map (metal kept to 0.3 of his).
- Look shots: `docs/screens/looks/acunits/` (a1 to a6 Legon walls and roofs, c1 to c4 the CBD's commercial units),
  `tools/looks/acunits.mjs`. Not shot yet: night, High, the units in a low sun.

Perf: AC units (Quality.acUnits)
Scales with: units within 200 m of the camera (the building detail's M5 range); his full model only within 15 m (High)
  or 25 m (Ultra), a few units at a time.
Frame, hidden -> shown (uncapped interval, median of 9 paired rounds x 240 frames, M3 Pro, Chromium, 1920x1080,
  tools/looks/acprof.mjs, one page, load 3.6 to 6):
  Ultra: Legon yards 12 m +0.02, Legon walls eye level +0.07, CBD roof condensers +0.04 ms
  High:  Legon yards 12 m +0.14, Legon walls -0.03, CBD roof +0.04, bench pose -0.03 ms
  (a first run of 5 pairs, load 4.7 to 8.5, had single pairs of -3.5 to +9.4 ms: not usable, re-run)
Draws: +2 to +9 (one per model and level shown) and their shadow casters; triangles +3k at the walls pose (other swings
  in the table were streaming between sides). Main thread: a re-sort of the chunk records on change, view change or
  8 m of travel; nothing a frame otherwise. Download: 1.5 MB after ready. GPU memory: ~1.4 MB textures + buffers.
Per preset: Low 0, Medium 0 (the props' coded units, as before), High 15 m, Ultra 25 m.
Bench flight: not run (the units are under a draw call and 0.15 ms at their worst pose).
Not measured: night, other hardware, the bench flight.
