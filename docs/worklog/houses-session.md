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
