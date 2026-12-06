# One path definition, lane markings merged, Ghana speed ramps (5 Dec 2026)

Kobina, 5 Dec 2026, with two Street View pictures of a speed ramp on Nii Asere Ayite Road by Cocoa Clinic:

1. "just like we're are able to merge walls and curbs etc, let's make it possible to merge lane markings."
2. "the speed ramp looks different from Ghana speed ramps. let's add the Ghana speed ramp (style in attachment). and
   make it a part of road furniture that you can add to node. also all speed ramps should come with signage."
3. "since a number of entities use this path (open/closed), nodes style to make them editable. why not assess all of
   them, list out all their features and create a single definition like a parent class ... I'm tired of telling you
   to add support for things I expect we already have."
4. Mid-way: "I should be able to set ramp height and width and slop steepness btw".

Nothing is committed or staged.

## 1 and 3: the path base

Written up for Kobina in `docs/editor-paths.md`, with the table of the 17 kinds and what each has (`docs/editor-paths.json`
is the live table, `__pathKinds()` in the editor). `src/editor/pathKind.ts` `definePath(spec)` gives every kind the
features nodes, bodyAdd, round, parts, merge, draw, snap, move, flip, back, stats, copy and raise; a kind leaves one out
only with a reason (`off: { feature: reason }`). Lane markings merge through it. Checks: `tools/editor/pathscheck.mjs`
(table, markings, hedges, areas, panel, snap), `mergecheck.mjs`, `partscheck.mjs`: all pass on :5302.

## 2 and 4: Ghana's speed ramp

From the pictures: a table across the road, kerb to kerb, its top grey concrete pavers in a herringbone, a weathered,
dusty concrete ramp up to it on each side, about 9 cm high, no paint.

- **The city's ramps** (pack type 17, OSM `traffic_calming` and the editor's) are built by the road worker at run time
  (`src/gen/roads.ts` speedTable → layTable): no pack change, every ramp in the city is the new one at once. The top is
  the road shader's pavers (`L.pavers`, `paverParams` herringbone, scheme grey), the ramps the kerbs' clean concrete
  (`L.concreteClean`) with a dusty tint, ends closed at the kerbs (see Round 3 for why not the road's concrete layers). In the street detail mesh: no draw, material or texture of its own.
- **The asphalt hump** (the 3 Dec model) is kept as a style of its own: pack type 33, `style: 'hump'` on an editor bump
  (pipeline `roads.py` F["speed_hump"]).
- **Signs on every ramp**: a red-bordered triangle with the ramp drawn in it over a SPEED RAMP plate, 15 m before the
  ramp on the traffic's right, past the road's edge, facing the traffic (`rampSignSpots`). A row of ramps is signed once:
  a sign is left out where another ramp is within 45 m before it on the same road (the ramps of the chunk and its
  neighbours, each read about its own chunk's centre). High and Ultra draw them with the road signs (`SIGN.warning`, the
  'ramp' design in `src/render/signs/faces.ts`); Low and Medium as a plain model in the props' instanced draw. Knocked
  down as a speed sign (physics type 8, variant 254, `RAMP_SIGN_VAR`: the wasm is not rebuilt). `Quality.rampSigns`, on
  for every preset.
- **Added at a node**: city roads, Properties → "Bus stops and speed ramps" → Ramp style (paved, asphalt hump) →
  "Speed ramp at the node picked"; drawn roads, the node's right-click menu "Speed ramp at this point" or Properties →
  Furniture → Speed ramps. Drawn roads' ramps are laid by the drawn roads' worker in the city's look
  (`src/workers/drawnRoads.ts` speedRamps), in two where a raised median parts the road; their signs go to the props
  under their own key (`DRAWN_RAMPS_KEY`).
- **Each ramp's own look**: Height (cm), Top width (m, the paved top along the road; a hump's length), Steepness (%,
  each ramp's length is height over steepness), Width across (m, 0 is kerb to kerb), and "Usual size". One builder for
  both panels (`src/editor/panels/speedRamp.ts`). City ramps keep it on their edit's bump (`high`, `top`, `slope`,
  `across`); the stage only places the ramp, and the road workers read the look at run time (`GenRamps`,
  `setRampLooks`, a 16 m grid), so a slider needs no bake: main.ts sends the looks when the city edits change and
  rebuilds the street detail 30 m round each ramp whose look changed.

The reference place has no ramp in the city: OSM maps none on Nii Asere Ayite Road (118 traffic-calming nodes in all,
the nearest 3.5 km away). The look check was done on the mapped ramps of Chief Chamba Street (five in 160 m).

## Look check

(below, as it went)

Round 1, `docs/screens/look/ramp-chamba-1` (41 views: aerials, the driver's eye both ways at 30, 15 and 7 m, on top,
walkers each side, the kerb ends, the reference's camera, the two signs from the traffic, close and behind):

- From above and at the kerb ends the table reads as it should: herringbone top, a concrete ramp each side, kerb to
  kerb, ends closed. The signs stand 15 m before the row, on the traffic's right, face to it; from behind, a plain back.
- A thin dark bar on the asphalt at the west ramp's foot. Layers hidden one at a time: not the decals, props or lines;
  with the street detail hidden the ramp goes and a square outline shows under it: the road shader's own repair patch
  (roadMaterial.ts patchAt, 9 m cells), whose edge falls at the ramp's foot. Not the ramp's geometry. Left as it is (a
  patch's edge at a ramp's foot is what a worn road has; hiding it would mean telling the road shader where ramps are).
- Against Street View (colours sampled, ref1/ref2 against ref_sv): the reference's pavers are as light as its concrete
  ramps and its asphalt (all about 170, 155, 136 in its warm light); ours were darker than the ramps (124 against 148)
  and the ramps beige. Fixed in layTable: the pavers' tone 0.85 to 1.0 (was 0.35 to 0.6), the concrete's tint near
  neutral grey (242, 238, 230 times 0.82 to 1.0; was 255, 240, 222, warmer).

Round 2, `ramp-chamba-2` (the same 41 views in a fresh tab, the air and far ring, straight down from 25, 60 and 150 m
and an oblique from 30 m for the no-repeat rule, two views beside a car standing on the table):

- In the sun the pavers are now as light as the reference's, the concrete grey; in the shade both go blue-grey with the
  rest of the street. No tile repeats in the 25, 60 or 150 m views (a 3 m top and 1.5 m ramps; each paver takes its own
  patch of the scan).
- **Street cars sink into the table**: a car standing on it has its tyres cut by the pavers, 9 cm (15 cm with the
  slider at 15). The street sim (`wasm/accra-sim`) takes the road's height and knows no ramps; the game's collision
  leaves ramps out too (`src/gen/collide.ts`: "speed bumps (later, as low ramps)"). The asphalt hump of 3 Dec had the
  same. Open: for Kobina.
- Cars queue over the ramp on Chief Chamba Street in both rounds (a car standing on it, the rest behind). Not from the
  ramp (the sim does not know it); not chased.

Sliders live (`ramp-chamba-slider`; the city edits changed in the page through `__accra.host.cityEdits.setRoad`, as
the editor does): 15 cm, a 5 m top and 12 % made the table longer and higher at once; Width across 3 m left a 3 m
table in the middle with its side faces in the ramps' profile; taking the edit out brought the usual table back. Each
change rebuilt only the street detail round the ramp.

Drawn roads (`ramp-drawn-1`, `-2`: the first drawn road given a node at its middle and a ramp on it, in the page):

- The ramps came out brown as earth, (101, 86, 70) from the top against the pavers' (148, 143, 134). Moving them from
  the flat mesh (the road chunks' material) to the raised one (the street detail's, as the city's) changed nothing; the
  cause was the old concrete layer's own brown-grey scan with the road shader's damp over it. Both the city's and the
  drawn roads' tables were moved to `L.concrete` (layer 3); see Round 3 for where they ended.
- The centre dashes showed through the table: the road's markings are decals, laid at the road's level, and their
  depth offset lets them through 9 cm of ramp. The paint now stops at a ramp: city roads clip each line to the ramps'
  boxes (`offRamps`, the ramps of the chunk and its neighbours, with the chunk's edits; a dash keeps its rhythm after
  the gap through `along0`); drawn roads leave out the marking triangles on a ramp (`markingDecals`' `off`, a dash goes
  whole). Stop lines and zebras are left as they are. A ramp moved or reshaped in the editor rebuilds the roads round
  it as well as the street detail (`sendRamps`).

Round 3, in a fresh tab (`ramp-drawn-3`, 29 views; `ramp-city-marked`, 31 views of a city table on a road with a
centre line, -138, 318, heading 256):

- Drawn: the ramps grey with a little warmth from the top, (145, 132, 114) in the sun, against the reference's
  (170, 155, 136): the same balance, ours a little darker. The dash that fell on the table is gone, the next one ends
  short of the ramp's foot (walk_r_across). Signs stand before the ramp each way (air_ahead, drive_fwd_30).
- City, first pass: the paint stops at the table (centre dashes and both edge lines, air_top, drive_fwd_7), but the
  ramps came out tan, (138, 114, 92) from the top and (107, 93, 78) at the walker's eye: the road shader lays patches
  of the old pour (layer 4, brown) into the concrete layer (`lo = li == 3 ? 4 : 3`, over about half its area), so half
  the ramps in the city would be brown. Moved the ramps to the kerbs' clean concrete (`L.concreteClean`, layer 8: its
  other pour is the clean concrete, its age 0.3, less damp and dust), the vertex colour set from the kerbs' (196, 194,
  188 shows as 195, 195, 192): then (159, 147, 129) at the city ramp, as light as its pavers (149, 144, 134), and the
  balance of the reference's (170, 155, 136); but (177, 173, 162) at the drawn one, where the shader's dust is light,
  paler than its pavers (147, 142, 133). Taken down 8 % (156, 148, 135 times 0.82 to 1.0) so both sit about the pavers.

Round 4, fresh tab, the whole ring again at the three sites (`ramp-city-marked-3` 31 views, `ramp-chamba-4` 31,
`ramp-drawn-5` 31), and Low (`ramp-low`, 14 views with the signs):

- City ramp (159, 147, 129) → (155, 141, 124) from the top, its pavers (150, 145, 135); drawn (172, 168, 157), its
  pavers (148, 143, 134): the drawn site's shader dust is light, so its ramps stay a little paler than the pavers.
  Weathered grey concrete with dust in it at the walker's eye at all three; at Chief Chamba Street dusty in the sun,
  blue-grey in the shade with the street.
- Paint: centre dashes and both edge lines stop at the city table and start again past it; the drawn road's dashes the
  same. No tile repeats in the 25, 60 and 150 m views or the 30 m oblique.
- Still wrong: a walker standing on a table has her foot in the pavers (Chamba walk_l_across), cars stand in it, as
  before (the sim and collision know no ramps). On Low, at the city ramp, the plain tree's canopy hangs over the east
  sign and hides it from 25 m back (sign1_traffic); on High the same sign is clear (drive_fwd_30): the trees' Low form,
  not the ramp. The road's repair-patch outline still crosses near some ramps (Chamba walk_l_across, a thin pale line).
- Not checked again: the signs at Chamba and the drawn road from behind and close (unchanged since rounds 1 and 2), the
  hump style (no editor bump exists to show it without a bake).
- The editor checks could not be run again: the editor page now throws at src/editor/panels/ground.tsx:16 (it reads
  the terrain's uSplatFar, which src/render/terrain.ts no longer has: the terrain session's work, 03:44) and draws only
  sky, so the click tests fail; ui=0 pages are fine. Not touched.

## Perf

```
Perf: Ghana speed ramps (tables), their signs, the paint stopped at ramps
Scales with: ramps in the chunks being built (each a 60-triangle piece of the street detail mesh, no draw or material
  of its own); signs: 2 a row of ramps, in the road signs' instanced draw (High, Ultra) or the props' (Low, Medium)
Frame (uncapped interval, median of 240 frames, M3 Pro, Chromium, tools/profile.mjs viewport, street pose facing the
  city ramp at -138, 318 with a sign in view):
  High, rampSigns on/off/on/off, one page load each: 10.50 / 10.13 / 9.98 / 9.95 ms (the first load had 439 draws, the
    rest about 400: traffic), no difference beyond the loads' own spread
  Low, one load each, 5 + 5: on median 2.52, off 1.24 ms, but off ranged 0.85 to 2.82: load to load
  Low, one page, switched live (props.rampSigns), 6 rounds each at 1600x900: on 3.13, off 3.23 ms: no cost
Draws: unchanged (the signs ride in existing instanced draws; 12 more prop instances in view on Low)
Worker: a ramp 2.7 us to build (64 vertices, 60 triangles); the paint clip 27 us a chunk with 9 ramps near and 300
  lines, 3 us with none (microbenches in node, scratchpad clipbench.ts, rampbench.ts)
Main thread: none per frame; a ramp's look changed in the editor rebuilds the street detail and roads 30 m round it
Download: none (no pack change)
Per preset: Quality.rampSigns on for all four; the tables have no switch (they replace the pack's table, as before)
Bench flight: not run (no change to what the flight draws beyond the tables and signs, measured above)
Not measured: other hardware; Medium and Ultra (same draws as Low and High)
```

The street pose itself is over the target with or without ramps: about 10 ms on High (target 8.3) and about 3.1 ms on
Low at 1600x900, where the main thread's draw submission is 2.9 ms. Not from this work.

## 5 Dec, later: the markings' close look to 40 m

Kobina: "the lane marking appearance upgrade you made is only visible from looking straight down and on shows on the
closest marking like in a 1 meter radius but the fidelity should be visible from about 40 metres away at any angle,
util lower fidelity starts showing".

Cause: the 3 Dec paint look (src/render/roadMaterial.ts, the decal shader: paintOn's stones through worn paint and its
grime, the edge towards the eye, the rounded sides) was switched by the pixel's size, both of its sides added
(`fwidth(x) + fwidth(z)`): the stones' look between 4 and 14 mm a pixel, the edges between 3 and 9 cm. A line seen
along the road is long on the screen's vertical, so at a 1.7 m eye it went flat 3 to 6 m off; straight down it held.

Now:
- A row in the one fade table, `markings` in src/render/fade.ts (near 40 m, far 60, its line moved by the world's mask;
  scaled by Quality.fade: Medium 36 m, High 40, Ultra 48; Low has no close look, GROUND_DETAIL 0, unchanged).
  `paintNear()` in the decal shader reads it.
- Within it each part is drawn by what the pixels can show, not cut off: the stones by the asphalt scan's mip (the
  pixel's footprint with the anisotropic samples taken into account, in texels of the 1K scan: specks to about 2
  texels, the expected share of paint past about 11), the threshold softened with the mip; the edge towards the eye
  takes its share of a pixel (the ribbon's edge there was a hard step: smoothed over the pixel across it); the rounded
  sides are a pixel and a half wide across the line (the screen's footprint across it, not the pixel's longest side),
  and fade where that is most of the line's half.
- Derivatives the shapes need (`fwidth(across)`, the hatch's) are taken once at the top of the marking's branch
  (`gFwC`, `gFwQ`); the slopes along and across the ribbon too. They were taken inside `if (a > 0)` branches.
- The worn paint's pattern reads the scan from every hex cell that shows (`roadNh3`, cells under AT_MIN skipped, the
  height's contrast kept where two blend): from the strongest cell alone it broke along the cells' borders, a straight
  diagonal seam across the yellow lines (there before, close up; with the reach it would have shown to 40 m).
- WEAR_NOISE is compiled into the decal shader on Medium too (GROUND_DETAIL 1, roadWear 0), for the fade's mask.

Look check (docs/screens/look/paint-far-views.js, git-ignored; the grounds session's test lines at jn_a laid in memory
by gd-marks-views.js lay(), never saved): 26 views on High (driver's and walker's eye down the lines at 0, 20 and 40 m
back, the arrow from 3 to 40 m, across from 6, 15 and 30 m, at 45 degrees, the give-way and hatch from 8 and 20 m,
close ups, straight down from 25, 60, 150 m, the 30 m oblique, and two views moved a few centimetres to look for
crawl), the before (old shader, traffic on) and after twice (paint-far-1, then paint-far-2 with the cells blended),
then 9 on Medium, 6 on Low, 6 on Ultra. Sheets: docs/screens/look/paint-far-report/.
- Worn paint, chips and grime now hold along the lines to 15 to 25 m at a driver's eye on High's pixel ratio (past
  that a line is a few pixels across and its stones are finer than the pixels: the same as the asphalt beside it),
  and to the fade's 40 m looking down or across. The speckle does not move between the two nudged views.
- Fixed on the way: the cell seam (paint-far-2 close_double against paint-far-1).
- No repeat in the paint from 25, 60 or 150 m down or the 30 m oblique.
- Low: plain lines as before. Medium: the same look, its wear noise coarser (chipped more), to 36 m.
- Not checked: night, low sun, rain; the drawn roads' markings (same material and code path); a place with a zebra.

```
Perf: the markings' close look to 40 m (fade.ts markings, roadMaterial.ts paintOn, edge, sides, roadNh3)
Scales with: paint pixels within the fade's reach (36 m Medium, 40 High, 48 Ultra; Low none): one scan read a pixel
  in a cell's middle, two or three along the cells' borders, plus a few dozen instructions; nothing per frame on the CPU
Frame (uncapped interval, median of 240 frames, M3 Pro, Chromium, 1600x900 at 1.75 (High's ratio on his screen),
  High, traffic and people off, tools/paintprof.mjs: one page, the look switched live by its fade row, 8 rounds each
  interleaved; "off" is no close look at all, so on - off is the whole look's cost, not only this change's):
  The machine was shared (another session's Playwright browser at 110 to 130 % CPU, photoanalysisd, a leftover pane
  renderer I was not allowed to stop): rounds fall in a quiet cluster and a loaded one 10 to 20 ms higher. Quiet rounds:
  driver down the lines: on 22.61 to 22.86, off 22.63 to 23.14 ms: no difference
  walker:                on 22.89 to 23.25, off 22.90 to 23.25: none
  6 m up, 60 deg down:   on 27.93 to 28.68, off 27.88 to 28.65: none
  hatch from a car:      on 19.83 to 19.88, off 19.69 to 20.07: none
  stress (in the hatch, 35 deg down, paint over much of the screen): on 25.11 to 25.67, off 24.96 to 25.12: +0.1
  (A first run at 6 rounds during heavier load: differences of -0.3 to +0.5 ms both ways, noise.)
Draws / triangles / programs / GPU MB: unchanged (a shader change in an existing material, same program key)
Main thread: none   Worker: none   Download: none
Per preset: Quality.fade scales the row (Low 0.75 but no close look on Low; Medium 0.9, High 1, Ultra 1.2)
Bench flight: not run (the flight is mostly aerial, where this changes nothing; poses above)
Not measured: other hardware; Medium and Ultra frame cost (compiled and looked at, not timed)
```

These poses are over the 8.3 ms target with or without the look: about 20 to 28 ms at 4.4 million pixels, which is the
4 Dec bisect's 4.2 ms + 3.4 ms a million pixels (memory: frame-bisect-4-dec). Not from this work.
