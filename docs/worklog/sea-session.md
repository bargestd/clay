# Sea session

The sea half of the sea-and-shore work (docs/research/sea-shore/README.md, CONTRACT.md, 06-editable.md). The shore half is
docs/worklog/shore-session.md. Kobina, 22 Dec 2026: "in the new sea entity. I want to be able to hide the individiual parts
(top, underwater, animals, plants, bed items; all well names) and inspect"; "this is a game engine where things are
supposed to be creatable/editable/deletable"; "test in isolation so not load the machine".

Steps: 1 the Sea's named parts, eyes and Inspect · 2 the free and cheap parts (the wash and wave height in Rust, distortion,
weather and shadows on the sea, the close-up water, foam with a body) · 3 swell in sets, the new bed, the tide, the lip and the
crash · 4 harbour water, Water look, Korle's dark water, the sea kept out of hulls. In git since 24 Dec 2026 ("In git", below).

## Step 1, 22 to 23 Dec 2026: the Sea's parts

### What there is

- **Entities**: one Sea row in place of the Sea row and the Sea life group. In it: Surface (Water, Foam, Reflections), Underwater
  (Haze and colour, Sun shafts, Drifting specks), Sea animals (13 kinds and Hunts), Sea plants (8 kinds), Sea bed items (4 kinds
  of rock), Sea bed, and Drawn sea life areas (the old group, with its areas and settings). 39 rows can be inspected.
- **An eye on every one**, saved in world.json (`seaParts.hidden`), undone with undo, honoured in play. A hidden part has no draw and
  no pass; the water's frame on the second device is let go with the Surface (42.5 MB to 368 bytes) and made again when it comes back.
- **A kind** (an animal, a plant, a rock) has its own how many, size, depth range and colour (`seaParts.kinds`), can be deleted
  (`seaParts.gone`) and brought back from its group's pane or the Sea's.
- **Inspect** (`src/editor/inspect.tsx`, general: any module can give `inspect`): the row's button or a double-click. The part alone, the
  camera brought to it, Previous, Next, Done, Escape; a kind turns slowly, at each level of detail; a drag turns it, the wheel comes
  closer. No undo step, nothing saved; Done puts the camera and every eye back.
- **What is here**: drawn now, how many near the camera, triangles, draws, memory; read only while the pane is open.
- **Picking**: a click on the water picks Surface; with it hidden, or from inside the water, the fish, plant, rock or bed.
- Every setting of the old Sea pane (63) and Sea life group is still there, in the same record (`settings.sea`); the panes show them by part.

### Files

- New: `src/render/water/seaParts.ts` (the parts, what is shown), `src/gen/place/seaKinds.ts` (each kind's numbers in the place worker),
  `src/editor/inspect.tsx` + `.css`, `src/editor/modules/seaParts.tsx`, `src/editor/panels/seaPart.tsx`, `src/playground/surfEditor.tsx` + `.css`
  (the editor on the test page), `tools/vite.surf.config.ts` (:5401, `accra-surf`), `tools/sea/kindcheck.mjs` + `.ts` + `kindcheckWas.ts`,
  `src/render/water/plainSea.ts` (Low and Medium's sea out of `src/main.ts`, unchanged, so the test page draws it too).
- Changed: `src/data/worldEdits.ts`, `src/gen/place/{seaAmbient,seaLife,handlers}.ts`, `src/render/seaLife/index.ts`, `src/render/gpuocean/{host,composite,index}.ts`,
  `vendor/shaders/{wave_common,ocean}.wgsl` (at `ACCRA` marks), `src/render/water/{ocean,oceanShader}.ts`, `src/main.ts`, `src/playground/surf.ts`,
  `src/editor/{accra.ts,boot.tsx,layerMenu.ts,icons.tsx}`, `modules/{index,settings,seaLife}`, `panels/{index,sea}`, and the vendored sculptor at
  "Accra Flight" marks (`core/types.ts`, `ui/{hierarchyTree,LayerRow,Hierarchy}`, `state/mergeEntities.ts`).

### How a kind is changed without moving the others

The bed is always dealt as made, then only the changed kinds are gone over, each with random numbers of its own. The first way
(the numbers inside the deal) moved every other plant when one kind's count changed. `node tools/sea/kindcheck.mjs [commit]` (15 s) proves
it: nothing changed is the committed layout byte for byte (62,019 plants and rocks, 6,889 fish), changed and put back is the same, and each
kind's half, double, bigger and depth moves that kind alone. Marlin: none on the check's bed, so not checked there.

### TypeScript left, and why

- The layout in the place worker (`seaAmbient.ts`, `seaLife.ts`, `seaLayout.ts`), now with the changed-kind passes: it can be Rust. 04-rust-inventory.md plans it
  for the second wave, after the wash and wave height; not ported in this step.
- `SeaLife.pick` (three's ray test and `fishPose`): one click, not a frame. It goes with the layout.
- The rest is glue: the DOM, three.js objects, the GPU's calls, messages.

### Perf

Not timed after this step: no benchmarks until Kobina says. The run of 23 Dec 00:18 (README, "Timed") had these switches in it, all on.
Nothing is added to a frame with everything shown but a few tests of a flag; there is no new pass, draw, texture or program.
No new `Quality` field: the parts are what was already drawn, and the presets still decide.

### Open

- **The sea costs more after a dive** (README, "Timed": +0.4 ms on High, +1.0 on Ultra at the first view seen again). Cause not found.
  First thing in step 2, by reading what stays on, before any new timing.
- Hidden kinds let go of their draws but keep their models' memory (small: 266 KB for seagrass).
- Seen, older than this step, for steps 2 and 3: the hard saw-tooth line where the beach's sand meets the bed, and the bed's plain grey with no
  texture; the foam as flat white cut-outs, also from below; dark dashes on the water with reflections hidden; a woven pattern in the sun
  shafts; a thin grey ring round some boulder piles; a small gap between body and tail on some fish close up.

### Checked (all on `playground/surf.html`; shots in docs/screens/look/sea, git-ignored: `step1-eyes.jpg`, `step1-inspect.jpg`, `panel-*.jpg`, `sheet1` to `sheet13`)

- High: every part's eye off and on, above and under water; Inspect on all 39 rows, Escape puts the camera back, no undo step and nothing in the record;
  a kind hidden, deleted, brought back, undone; each number of a kind, and back to as made; a reload with a saved choice gives the same places;
  clicks against the picture on a 25 x 14 grid; Ctrl or ⌘ adds and takes out; double-click on a row.
- Ultra: the eyes above and under water, Inspect on one kind. Low and Medium: the plain sea's eyes and Inspect; the parts that preset does not
  draw say so (Foam and Reflections wrongly said "Yes" until 23 Dec).
- Last faults found and fixed: Inspect on Sea animals stood still while the shoal swam out of the picture (it goes with them now); a pane said "None near the
  camera" for half a second before it had looked; its button said "Inspecting" after Done.

**Not checked**: the live game's page (the code in `src/main.ts` is type-checked and mirrors the test page's, but has not been run there); night; the save to
disk from the real editor (the test page reads the world and saves nothing); a before-and-after picture against the old code; the frame's time;
the marlin's layout.

The preview tool opened the server's root once, which is the whole game: it had got as far as reading its manifest when the page was moved on.
`tools/vite.surf.config.ts` now sends the root to the small page.

## Step 2, 23 Dec 2026: the free and cheap parts, and the faults step 1 found

Kobina: "Start step 2"; "fix any issue you saw previousl as well". Everything new is behind `Quality.surf`, **0 on every preset in the live game**;
`SURF_DESIGN` (Low 1, Medium 1, High 2, Ultra 3) is what `playground/surf.html` takes, `?qset=surf:0` there is the sea as it was.

### Always on (faults, and the same picture for less)

- **The wash, the waves' height, the waterline's table, the grid's blocks in view, and what floats** in Rust (`wasm/accra-sea`, one call a frame a water;
  the glue `src/render/gpuocean/sea.ts`). `node tools/sea/washcheck.mjs` holds it against the JavaScript it came from.
- **Sun shafts** without the woven pattern (`composite.ts`), **dark dashes** gone from the water (`ocean.wgsl` `fsMain`: a normal turned away from the eye is
  leaned back to it), **fish tails** closed (`seaLife/models.ts`), **the grey ring** at the foot of boulders (`water/bedGlsl.ts`: one colour for the bed and the
  sand drifted on it), **hidden kinds** let go of their memory after four seconds (4.31 to 3.29 MB with the animals and seagrass hidden).
- **Dearer after a dive**: nothing stays switched on. One frame's calls on both devices are the same before and after (198 both times). What is left can only be
  the graphics chip's or driver's own state; a later timing has to go back to the first view between every two others to tell.
- The film's foam pass leaves out the 96 rows of 256 that were gpuocean's island's (`vendor/foam.js` `rows`).

### The new look (`Quality.surf`)

- **1, Low and Medium** (the plain sheet): rain and a heavy sky dull its mirror (`plainSeaWeather`); two numbers, nothing drawn.
- **2, High**: the ground, rocks, posts and plants under the shallows are the game's own, seen through the water and bent by it
  (`surfGlsl.ts` `seaBack`), in place of gpuocean's flat sand; its floor pass is not drawn any more. Finer ripples in patches the wind moves, rings of
  rain, sand stirred into the wash, foam with bubbles, thickness and gaps, the city's shadows on the water, a grey sea under a grey sky.
- **3, Ultra**: the same, seen deeper, with the game's real sky and clouds in the mirror.
- **The bed** (`terrain.ts` `SEA_BED`): the beach's own sand runs on under the water and gives way to the bed between half a metre and two metres down, along a
  line that wanders; the bed has the beach scan's grain, ripple marks and patches. `cBeach` past the waterline and the photograph's blue at the edge were the jagged line.
- **Settings** (Sea, Surface, Water and Foam panes; kept in `settings.sea`): Ruffled patches, Shadows on the water, Sand in the wash, Seen through, Thickness, Bubbles.

### Found, and left for step 3 (the new bed's shape)

- **The hard dark line under the horizon** is the bed, not the water: off Labadi (9002, -5301, heading 165) it lies 4.8 m down at 200 m out, 12.7 at 250,
  23 at 300, 43 at 400 and 79 at 800. The turquoise ends where that cliff begins, and from a standing eye those 100 m are two rows of pixels.

### The test page

`&cover=`, `&rain=`, `&night=1`, `&shade=1` (the game's sun shadows and a jetty to throw one); `__surf.sky(cover, rain)`, `__surf.night(on)`. It has the live beach's sand now.

### Checked in step 2 (on `playground/surf.html`; shots in docs/screens/look/sea: `step2-before-after.jpg`, `n4a`, `n4b`, `n5`, `n6`)

- **The port**: `cargo test` passes; `node tools/sea/washcheck.mjs 48` says "the same to the bit" (48 walks, 415 million wash numbers, 137 million waterline numbers, 10,139 frames
  with the wash, 6,661 without, 3,360 inland, 21,200 floaters).
- **Twenty views on High** by day, then a jetty and its shadow, heavy cloud, rain and night; four views each on Ultra, Medium and Low. No page or shader errors.
- **Found by looking and mended**: the first version had lost the turquoise (the beach's damp sand is five times darker than gpuocean's painted bed; the bed is now pale sand
  from 1.5 m down, and takes the water's own share of light); "sand in the wash" greyed the surf he wants clear (0.5 to 0.15); ruled pinstripes on the bed (ripple marks 1.1 m
  apart, all one way; now half a metre, broken, in patches, gone from 30 m up); foam drawn out in streaks up the beach (the film's pattern is taken at the two scales
  nearest its stretch, and between sea and film it rides on the junction); the wash's front one ribbon of one width (thick heaps and bare stretches now).
- **Settings**: each of five changes the picture, comes back exactly on undo and is in what Save writes; "Shadows on the water" undoes and saves, its picture was not compared.
- **Still wrong**: the dark line under the horizon (step 3's bed); Medium and Low are the flat navy sheet they were (step 3 gives them their own); at Korle's mouth the view shows bare
  ground with a dark sheen (step 4); full overcast leaves the water a strong turquoise.
- **Not checked**: the live game page, any time or frame rate, boulders in Inspect after the last change to their drift.

## Step 3, 23 Dec 2026: the waves, the bed, the tide, and the things that are drawn

Still behind `Quality.surf`, 0 in the live game. With it at 0 nothing of this is loaded, made or compiled (`src/sea/live.ts` is imported only over 0).

### How it works

- **Waves** (`wasm/accra-sea` `surf.rs`, `swell.rs`): a swell in sets, repeatable from the clock. For each bed one small table (256 distances off the shore by 16 heights) says how high a
  wave is at each distance, how broken, how far into its fall and whether it spills or crashes; made again only when the tide has moved 2 cm. The sea's shaders, the wash, the plain
  sheet, the ground's wetness and what floats all read that table. 20 waves are alive at a time; a frame sends their ages.
- **The bed** (`bed.rs`; the ground's kernel takes the same file): step, steep face, terrace, trough, bar, gaps in the bar, shelf. The shelf goes into the heightmaps once, in the
  water worker; the fine shape near the shore is a sum over distance, the same in Rust and in the terrain's shader (`beachGlsl.ts`).
- **The bed checked with this wave code** (a copy of the sums in a scratch script, 23 Dec; the same check is `cargo test beach_break`): my first shape crashed at the beach in only 4 of 20 mixes of
  tide and wave, because the water's edge runs at the game's 6% and not the research's 12%, and waves tripped on the flat terrace. The shape now: 0.5 m deep at 8 m, an 18% face to 1.25 m, a
  terrace of 1 m, a trough of 2.1 m, a bar at 33 m with 1.45 m over it, 1.9 m past it: 20 of 20 over the bar and 20 of 20 in the gaps (tides -0.5 to +0.5, waves 0.6 to 1.35 m). The crash is 2 to
  3 m from the water's edge at low tide, 10 m at mean tide, 17 m at high tide. Labadi's own bed 20 of 20, Laboma's (softer) 19; Glefe and Chorkor is meant to spill far out.
- **The map of places** (256 x 256 cells of 8 m round the camera, a few rows a frame): bars, rips, drawn beds, how much swell reaches a place, water looks.
- **The lip** (`surfMesh.wgsl`, High and Ultra): the breaking waves have strips of their own, up to ten, that follow the crest and curl over; the camera's grid stays under them. `sheet.rs` says which.
- **Spray**: drops thrown where a lip lands, each a function of the wave's own clock (nothing kept between frames). 3,000 on High, 8,000 on Ultra.
- **The tide** (`src/sea/shape.ts`): by the game's hour, half a metre up and half down, twice a day; the whole sea is drawn that much higher or lower. Moving the clock moves it at 12 cm a second.
- **Low and Medium** (`plainSurf.ts`): the plain sheet has the waves as bands of light and foam, the bed's colours, the wash and the tide. No lip, no spray.
- **In the game and on the page the same code** (`src/sea/live.ts`, `Shore`): laid before the terrain's renderer and the workers take the heightmaps.

### What is drawn, changed and deleted (`src/sea/objects.ts` says what each has; one table for records, rows, panes and kernels)

| Under | Kind | In `world.json` |
|---|---|---|
| Surface | Surf (a line along the shore; height at its nodes), Rip current, Water look | `surf`, `rips`, `waterLooks` |
| Surface, Wave styles | Wave style: a surf's numbers kept by name | `waveStyles` |
| Sea bed | Sandbar, Beach bed, Rock shelf, Harbour water | `seabars`, `seabeds`, `rockShelves`, `harbourWater` |
| the Sea's own row | The coast's own waves, bars and tide | `settings.sea` |

All seven are path kinds (`src/editor/pathKind.ts`): nodes, break apart, join, merge, copy, move, turn. `tools/sea/firstset.mjs` made the first set (`src/playground/surfFirst.json`), **in the
playground only**: Labadi, Laboma, Glefe and Chorkor, Jamestown with a rock shelf, Tema's harbour, Korle's mouth.

## Step 4, 23 Dec 2026: harbour water, water looks, boats

- **Harbour water**: a dredged floor with steep sides, no surf inside; the swell stops at its edge.
- **Water look**: colour, cloudiness, foam, calm, light on the bed, a soft edge. Two more layers of the map of places, sent only where one is drawn. Seen the same from under the water.
- **The sea kept out of hulls** (`Quality.hulls`, 0 in the live game; `HULLS_DESIGN` 3 / 4 / 8 / 8): `hull.rs` makes the block the contract describes, each frame, for the nearest boats
  within 260 m: 483 numbers. A pixel of water inside one is not drawn (`hull.wgsl`, `hullGlsl.ts` for the plain sheet): a circle a boat first, then its width, floor and side at that place.
  With no boat near it is one comparison a pixel; with the field at 0 it is not in the shader.
- **What floats rides the breakers and the tide** (`buoy.rs`, `swell.rs` `follow`: the place worker has the page's waves from eight numbers), and sits on the bed at low water.
  `src/render/water/floats.ts` is that part of the frame, moved out of `src/main.ts`.

### Found by looking, and mended (23 Dec, 03:30 on; High)

- **Two huge one-row sheets across the hollow of the breaking wave**, flickering and in brick steps: at the mesh's row 22 `1.0 - row / 22.0` came out a hair under 0 on this GPU and its power was not a
  number, so the row stood at the strip's other end. Every root and power in `surfMesh.wgsl` now has a floor of 0. All pictures of the lip before 04:00 have this fault in them.
- **The ribbon and the surf's mesh fought for every pixel** where they lay over each other; let down under each other they left a ditch along the shore (`s4a-side`). Both now end on one line at full
  height, 12 cm of the one over the other (`washFrom` in `ocean.wgsl`).
- The sea inside the canoes (the composite tinted the drowned part of the hull), foam in crumbs from 40 m up, a bare strip between bore and wash, streaks in the wash's foam, pale cyan clouds.

## The shore made again, 23 Dec 2026 (04:20 to 05:30)

Kobina on the first version: "the crashing waves and foam shore you're doing that I see is shit ... where are the 3d looking bubbles?", then, after a first pass: "just make the shore
crash and form and let's move on". So the swell far out was left as it is and everything went into the crash at the waterline and the foam it leaves.

### What it is now

- **Froth in three pictures made in Rust** (`wasm/accra-sea/src/froth.rs`, `src/render/gpuocean/froth.wgsl`): bubbles with a height each (512 a side; his river's, from his own fountain project), mats of
  lace that open as they age (1024 over 2.4 m), wind ripples (512). About 9.8 MB on the GPU, High and Ultra only.
- **The wash's foam lies in two sheets by turns** that ride on the water (after `foamLayer` of anywater's Strand, MIT, credited); as it goes it is a net that wears thin (`filmThin`), not scraps.
- **Foam lies by the place, and by height** (`foamXZ` in `ocean.wgsl`): by the ribbon's own squeezed measure it was drawn out into stripes ruled down the beach, and laid from straight above it ran
  down a wave's face in long teeth.
- **The shade under the foam has no edge** (`frothShade`: the wide net alone, a hand's breadth blurred) and goes with the foam: it was green stains with hard edges on the sand.
- **Waves pass the bar and crash at the shore**: the bed is deeper (bar's top 2.2 m under at 40 m off, trough 2.8, 3.5 past it). Only the highest of a set break farther out.
- **The lip goes over unevenly along the shore** (`rough` in `surfMesh.wgsl`), no wave of it shorter than six of the lattice's cells, or its edge has corners.
- **Splashes** are white water while young, then drops of two sizes that thin out from the middle (`sprayDrops`), and soft mist; no round outline, no sheets of lace in the air.
- **The water runs back faster than it came** (`SURF_BACK` 0.3 of the friction) and up less far (`SURF_RUN` 1.1); without the surf both are 1 and the wash is the old one to the bit.
- **Water full of air mirrors little** (`airy`), so no grey patches between the foam. **At night** white water has the night sky's colour and is the lightest thing on the sea (`nightWhite`).
- The wash's lace, and its front, thin out over the last 40 m of its columns (80 m along the shore each way). **Said to be fixed at 05:11 and was not**: that fade counted from the end of the ribbon
  (140 m), so it had not begun where the columns ran out, and from 12 m up the lace stopped in a straight line (the shore session's `su_z1.jpg`). It counts by the column now.
- **Foam lay on the level parts of what stands in the wash** (a car's boot and rear window, shoulders): only a steep surface counted as standing. The terrain marks its own pixels in the scene's alpha now
  (`GROUND_MARK` 0.9, `terrain.ts`, only with SEA_BED; kept by `ssr.ts` on Ultra), and in `composite.ts` what is solid without that mark stands in the water. The steepness test stays, for the ground
  itself and for what is blended over it. `surf` 0 compiles to the old test. Four depth reads fewer on solid pixels there; no new read.
- **A sliver of bare sand behind the white water** where the shore bends (seen from 60 m): the wash's ribbon ended before the line it and the surf's mesh are both cut on. Its last row now stands
  1.6 m farther out there (`beside` in `ribbonVertex`).
- **Seconds and distances are mixed in the shader** from whole texels (`surfWayTap`, `surfOff`): the GPU's own filter hands back half floats, and 110 s came back in sixteenths, folds down every face.

### Looked at (`playground/surf.html`; shots in docs/screens/look/sea, `v*`, `w*`, `r-*`, `x-*`, `y-*`)

High: from the sand toward the wave before, during and after the crash and as it drains; along the shore; at the feet; straight down from 16, 25, 60 and 150 m; oblique from 12 and 30 m; night; rain.
Ultra: the curl, the crash, 150 m, night. Medium, Low: the plain form, at eye level (Medium also from 30 m). `qset=surf:0`: the old sea still draws.

### Still wrong

- **Low and Medium have the plain form only**: flat white bands without lace or bubbles.
- The swell out on the bar is as it was (his word: move on). From 150 m the shaded face of a swell is a dark, soft band.
- The lip's edge is smooth: it does not tear into strands. Tried with `discard`: it opened onto the sand, and was taken out again.
- A dashed line under a canoe's waterline and a thin dark line at the horizon.
- From the shore session's list (23 Dec, 06:45): a dark brown strip between the wash and the turquoise; straight edges in an arriving or fading sheet's foam (also a sharp notch in its front where two
  parts of a wave come in at different times); the near face of a breaking wave see-through with a hard edge; stair steps in the foam's edge on Medium and Low.
- Its second list, from shots of 06:39 (High, low sun; before the 06:50 fixes): one soft wedge of bare sand between the wash's film and the sea while the water is drawn down and the next wave
  arrives (`shore/sh_top_2.jpg`), not seen in five later moments; the brown strip above is the same dark, soft band it sees from 7 to 12 m up (`sh_top_5.jpg`), right at eye level. Gone by its shots:
  the pale, dry-looking bed at the water's edge and the foam in 4 m blocks. The lace ending 81 m ahead, also on it, is the line fixed at 06:50.

### anywater and Water Pro, really looked at (23 Dec, 10:35)

Kobina: "i'm afraid this crashing waves are shit. did you check an water? and threejs water pro?" Before that, anywater's code had been read (04:18) and one thing taken, its foam in two sheets by turns; it
was never run or put beside ours. Of Water Pro only the words of its page had been read, by the research; none of its pictures had been opened.

- **anywater has no crashing wave.** Strand is water lapping on a 16 x 9.6 m patch, and its README says a height field cannot make a lip that turns over. Worth taking from it: the shore's edge, and drops
  off rocks (`shoreline/impact`), not used yet. No built copy is offered: seeing it move means installing its packages.
- **Water Pro v4** ($199, WebGPU only, three r187 or later, its shore demo only in the download; its film shows a boat; licence for a public game not found on the page). Two of its pictures show surf.
- **Against its shore picture ours is wrong in this** (`crash-waterpro-vs-ours.jpg`): the broken wave has no body, where theirs is a thick, lumpy white roller with its own shade; the crest is smooth, theirs
  ragged with water thrown up along it; foam is one net of round holes with cut-out edges printed on everything, the wave's face too, theirs torn patches with soft, grainy edges, of all sizes; the face
  glows like plastic; the water behind the break is clear, theirs clouded with air.

### The crashing wave rebuilt (Kobina, 23 Dec, 10:36: "Rebuild it")

Judged against `crash-waterpro-vs-ours.jpg`. Our own code; from Water Pro only what its picture shows. All behind `Quality.surf` (High, Ultra), off in the game.

- **Foam**: the net of round holes is out. `froth.rs` makes one picture in four layers (1024 a side, 22 MB on the GPU with its smaller copies; the old one was 5.6): *torn* foam (patches of every size,
  drawn out along the shore, frayed to flecks and pinholes; every value an even share of the plate, so a cover of 40% is 40% of the water), *heaps*, and two of *splashes*. Laid at 13.1 and 4.3 m,
  its amount varied over 53 and 19 m, so open water stands between the rafts.
- **The roller** is a heap with a body: round on top, steep at a foot that reaches 0.6 to 1.4 times its usual way (`Surf.toe`), its lumps moving the mesh itself (`heapsUp`) and shaded by the same
  heights (`churn`: the sun, and how much sky a hollow sees).
- **The crest** differs in height over 40 m as well as 150 m (`along` in `swell.rs`, the same line in `surf.wgsl` and `plainSurf.ts`), and has water thrown up all along it: short films of splashes
  (8 frames, 4 of them, each a few thousand drops that fly as thrown stones do), larger where the lip lands, small ones along the foot, single drops near the eye, a little mist.
- **The face** is dark water; daylight comes through its top hand's breadth only.
- **The water a wave has gone over** is cloudy from side to side until its bubbles are up (`milk` in `ocean.wgsl`), pale turquoise by his word on the colour.
- **The surf's mesh** has cells half as wide within 10 m of the camera (`sheet.rs`), for the lumps.
- **No folding lip.** It read as a sheet; the wave spills instead: torn white grows from the crest down the face (`S.roll` cut by the foam's own heights in `ocean.wgsl`).
- **No repeat**: the roller's pictures are taken at two places picked by a slow noise and blended by height (`castAt`, `plateCast`, `heapCast` in `froth.wgsl`); torn noises come from the world's
  place, not the wash's stretched one (`surfHere(xz, at, ...)`), which drew dark streaks behind a spent wave.
- **The wash spreads sideways** with the surf on (`SURF_ACROSS` 14 m²/s in `chain.rs`), so its front has no sharp corners. Without the surf the numbers are the same to the bit.
- **A wave hides a boat behind it** (`composite.ts`, `tWave`): opaque water of a wave more than 25 cm up and within 40 m writes how far off it is over 1 in its alpha. Flat water writes 1: when all
  of it wrote its distance, spray over it read as very near and cut holes in the boats (found and fixed 23 Dec, 11:41).
- **Low and Medium** keep the flat sheet; the rim of its white water is torn by the foam's picture (`tear` in `plainSurf.ts`), where it lay in smooth domes seen from the air.

Looked at after the last change: High, eight moments of one wave from the picture's own angle and fourteen views (`n14-*`, `ha-*`: beach, along, in front, water level, behind, 6, 12, 25, 60, 150 m,
30 m oblique, at the feet, after); Ultra, four moments and two views (`u2-*`, `hv-*`); Medium, eye level, 60 m down and 30 m oblique (`m2-*`). Before the last two changes: rain and a moonless
night on High (`nr-*`, `nt-*`), Low at eye level (`l1-*`; it runs Medium's shader).

Still wrong then (the notches were mended in the next section): two narrow notches in the wash's front seen from 60 m and up; right beside the camera the roller is an even white; no splash is drawn over a boat that stands behind it; on Ultra bits
of the boats' reflections float apart from them; on a moonless night the foam is hardly seen; Low and Medium have no roller that stands up, only the flat one.
Not timed: the roller's extra picture reads (each of its reads twice) above all.

### Seen from afar and from above (23 Dec, 12:00 to 13:10; Kobina: "look at what you've done from different angles and even from farm on ground and above")

Twenty far views on High before (`fb-*`) and after (`fg-*`), with the ring of fourteen; the two side by side: `far-before-after.jpg`. Found and mended:

- **A ruled cut across the wet sand** 170 m along the beach, where the wash's mesh ends: it runs down to nothing over its last 60 m (`ends` in `ribbonVertex`).
- **Bays with square corners in the wash's front.** Two causes. The wash ran 15 m up the sand along the shore's own normals, which turn at every small point of it: with the surf on its columns go
  the way the shore round them lies (`Coast::ways`, some 9 m each side, three times over). And a wave comes to one column a moment before the next: the columns' feet take their neighbours' height in
  (`DRIVE_SOFT` in `chain.rs`). Without the surf the numbers are the same to the bit.
- **The surf hardly white from above**: foam trails behind a broken wave, farther here than there (`trail` in `surf.wgsl`), and dies before the next one's front (else the picture jumped along a
  ruled line in the white, seen on Ultra from 25 m; a faint trace of it is left).
- **Foam like torn paper** was a net where it is old and thin (`frothNet`) and whitecaps stood in groups (both replaced since: his own foam is back, 23 Dec, below); the milky belt's outer edge wanders; the dark smears of waves farther out,
  the turquoise puddles in ankle-deep wash and the dark rim between turquoise and sand are gone.
- **Low and Medium**: the wash's edge was a white line of one width, as if drawn with a pen: thin lace now, wider here than there, in places none.

**A compiler fault, native builds only** (`froth.rs ripples`). The crate's test of the plates failed now and then with the same code. At -O3 on arm64, rustc 1.95 read the picture's side columns from outside
it (some 1,900 texels wrong, others each run). The wasm the page draws with was right: no texel wrong against an unoptimised build. The loop is written without the wrapped index, the page's picture is the
same to the bit, and the test now asks for the same picture twice and for no slope steeper than there can be. 100 runs of the suite, none failed.

Looked at after the last change: High, 20 far views and the ring; Ultra, the crash and straight down from 25 and 60 m; Medium, four views; Low, two. Before the last two changes: Ultra by night, in rain and
from 60 and 150 m. Checks: `cargo test` 16 of 16, `washcheck.mjs 48` the same to the bit, `seencheck.mjs` the same answers, `tsc` clean, the four shaders valid for High and Ultra.

Still wrong: where a wave comes late the wash's front has one S-shaped step of some 8 m; a strong white glare on the wet sand toward the sun; from 60 m back on the sand the surf is hardly seen
(the beach's own crest is in the way); on a moonless night the foam is not seen; beside the camera the roller is an even white; Low and Medium have no roller that stands up.
Not timed: some more picture reads for each pixel of foam.

### Not looked at since this change

Jamestown's rocks, Tema's harbour, Korle's dark water and the other water looks, a whole set of waves, the drawn objects in the editor
(`tools/sea/objcheck.js` was never run), anything in the live game. Nothing was timed.

### The tide in the sea block (found by the shore session, 23 Dec, 05:17)

`ask_block` made the block again at every asking, over the frame's own and with the tide at 0: whoever stands in the water read it 0.35 m too high, and the block was made twice a frame. It is
made there only at the first asking now, with the last frame's tide (`wasm/accra-sea/src/lib.rs`). `washcheck.mjs` asks twice and compares, and looks for the tide.

### The water's level at one place (asked for by the shore session, 23 Dec)

`Shore.level(sea, x, z)`: a splash stood on the tide's level, half a metre over its own patch of foam in a trough. The sum a floater rides on, at one point, in Rust (`Sea::level`); on Low and Medium
the flat sheet's own height. One call a splash, nothing a frame. `washcheck.mjs` holds it against the frame's own sum at the camera, with the surf on.

### Checks

`cargo test` 15 of 15 (two expect the deeper bed now: the shelf's depth, and where regular waves break: 8 to 19 m off the waterline). `washcheck.mjs 48`: the same to the bit. `seencheck.mjs`: the same
answers. `tsc` clean. The four shaders valid (naga). Again after the level, the tide and the 06:50 fixes: `washcheck.mjs 48` the same to the bit (400 levels at one place among them), `tsc` clean, the
shaders valid. The 06:50 fixes were looked at on High and Ultra over a whole wave, from 12 m (both) and 25 m (High), with a car and a person in the wash (`shore-foam-far-end.jpg`, `shore-car-in-foam.jpg`);
not at night, in rain, or with shells and weed lying in the wash, which now show through the foam where they lie. Not written: a check of the bubble picture against the river's TypeScript.

### Perf, by count (nothing timed)

```
Perf: the shore's crash and foam (part of Quality.surf: Low 1, Medium 1, High 2, Ultra 3 by design; 0 in the game)
Scales with: pixels of sea within the foam's reach; at most 3,000 (High) and 8,000 (Ultra) pieces of spray, none on Low and Medium
Passes: the spray's one draw on High and Ultra. No other pass, no read-back, nothing made in the frame loop
GPU memory: about 9.8 MB of foam pictures and 0.3 MB of wave table, High and Ultra
Download: accra_sea_bg.wasm 87 KB gzipped (26 KB at step 1, 76 KB before the froth)
Not measured: every frame time. It waits for Kobina's word
```

## 23 Dec 2026, 13:10 to 24 Dec: his water given back, the breaker and the wash made again, boats, jet skis

**Live state.** `Quality.surf`, `hulls`, `wakes` and `wakeSpray` are **0 on all four presets**: none of the new sea is in the live game. **On in the game already** (his to know): the canoes' new
motor, painted sides and levels of detail (`assetLods` 0.5 / 0.7 / 1 / 1.5), and the new sea bed rocks (High and Ultra, with the sea life).

His words that set it off: 23 Dec, about 14:20 ("from afar you can see repetition ... sticky water ... boats don't obey waves ... god rays now look like they're going from sea bed to outside the sea");
18:24, on the swell ("a certain sharp line below", "the point where the foam becomes full appears wrong", "there isn't a proper bend to hit the main water", "split so it comes from multiple angles",
"I no more see caustics", the canoe from under water in stair steps and without its shadow).

### What was done
- **The open sea** is his gpuocean with its foam, crisp surface and dark deep water back; the river's riffles and glitter; a wind sea by FFT on three turned tiles (spectrum in Rust, `windsea.rs`), laid in
  six-sided cells fixed to the world so that nothing repeats from afar (`cellsAt`, `sheetAt`); haze for waves over the horizon (`composite.ts`). `frothNet` and the whitecaps' flocks are gone.
- **The waterline and under water**: the line is taken from the drawn sea; rays run from the surface down, with the boats' shade in them.
- **Caustics** are back (`SEA_NET`: `sCaustics` 1, `uwCaustics` 1.2), where `surf` is over 1: on the open water's bed, in the shallows and on hulls, not where waves break or the wash runs. High and Ultra only.
- **The breaking wave**: two swells (the second half way between the first's waves, from the other side, 0.78 of its height), in stretches of 25 to 45 m at up to 20 degrees; it rears, throws a lip, lands and goes white
  from there; lit-through turquoise. A mesh of its own, a strip a wave, its columns worked out once a frame by a compute pass (`cs_columns`, `surfColumns.ts`).
- **The default bed**: `step 0.5, face 0.2, terrace 0.95, wide 9, trough 2.8, barAt 46, barTop 2.2, barWide 13, past 2.9, shelf 3.5`.
- **The wash** runs about 6 m, not 20.
- **24 Dec, the white block with parallel stripes and square ends on the beach at high tide**: the wave table began at the mean waterline, so the last 8 m of a high tide all read its first entry. It now begins 12 m up the
  beach (`IN` in `surf.rs`, `T_IN` in `surf.wgsl`, `plainSurf.ts`), and by the shore a crest's place comes from the table's "comes" row. Same moments at high tide before and after: gone (`hh0-*`, `hh1-*`).
  `RUNS_LEAST` 2.2 to 3.4 keeps a high tide's runs as long as they were (half to 1.0 m, nine in ten 2.4, the most 4.0). All 40 Rust tests passed after it.
- **Boats** ride the drawn waves; water inside a hull is not drawn, water behind one says so in the frame's alpha (`hull.wgsl hullSide`), the composite lays none of it over her.
- **Boats under way** (`boatrun`, world key `boatRuns`; `run.rs`, `boatRuns.ts`): lines drawn in the editor, canoes and jet skis run along them, with raised wakes (`wake.wgsl`, `wake.ts`) and thrown water
  (`spray.rs`, `boatSpray.ts`, through the shore session's `Splashes`).
- **Jet skis and outboard** through his remesher, in triangles, stepped (`tools/models/stepdown.mjs`): ski 3,710 to 989 near, 419 middle, 235 far; outboard 2,206 to 899, 480, 161. The canoe is made in Rust
  (`craft.rs`): 3,599, 1,550, 599. Levels picked in Rust (`levels.rs`). The rule on external models is in CLAUDE.md. Pack: about 3.4 MB, 4.4 MB with the half-size file.
- **Sea bed rocks** in Rust (`reefrock.rs`), four kinds, three levels, about 2.5 times the triangles near.
- **Low and Medium**: the plain sheet made again (one tile of wind waves from Rust in six-sided cells, `plainwind.rs`; torn white water) and the boats' wakes on it (`wakeRibbon.ts`, stencil bit 0x20), wired in on 24 Dec.

- **24 Dec, the wash's edge**: it ran up as one ruled line. It now comes in lobes some metres wide (`LOBE`, `share` in `chain.rs`, on what is drawn and told to the shore's code, not in the water's own sums), uneven
  from foot to foot (`ribbonVertex`), its cloudiness thins out towards the edge, its foam rim holds while it runs, and a broken wave's front wanders over the last metres (`wanders` in `surf.wgsl`). Scraps of foam
  on bare sand are no longer blue; the lip from above is no longer glass past `v.y` 0.72.
- **24 Dec, the last looks** (Kobina, about 05:00: "finish in 15 mins"; one round, not the full ring): High on the new bed (sea, his spot, 45 m, 155 m, open sea, canoe and ski under way), High on the live bed at high
  and mid tide, Medium at both beds, Low on the new bed, Ultra on the live bed at low tide, High at night in rain, and the old sea (`surf` 0). All loaded with no error in the console.
  - Good: no white block at high tide; no ruled ripples on Medium and Low; wakes on Medium and Low (the shaded arms were two dark strokes, now capped at a fifth).
  - Still wrong: a moonless night at the sea is all but black; on Ultra a small wave's foam still lies in a straight faint line across the shallows; the sun shows as one or two hard bright spots on the Medium and Low sheet
    (as before); an unbroken wave from above is still a short dark bar; tyre tracks of the beach show under the water at high tide.
- **Checks after the last change**: 46 of 46 Rust tests, 8 of 8 WGSL modules, `tsc` clean, `washcheck` (surf off: the same to the bit), `seencheck` (20,000 cameras, the same answers). The temporary test colours are out.

- The kit material used 17 of 16 vertex attributes with the shore's features on, and the canoes were not drawn on High; the shore session cured it. All 16 are used: not one more fits.
- 24 Dec: the Mac restarted about 03:20 and emptied `/private/tmp`; the test scripts now live in `docs/screens/look/sea/tools/` (git-ignored).
- 24 Dec, clean-up on his word: some 6,800 old look shots, the ten carport pictures, the test browser's shader cache. Of 19 pictures the notes name, 13 were already gone.

### Counted, not timed
- Breakers: up to ten strips of 18,915 vertices each on High (22,945 on Ultra), where about five were drawn; the columns pass takes the counted frames' table reads from 14.3 M to 6.0 M.
- By the shore: about five table reads more a pixel within 30 m of the water's edge; up to about ten more in the surf.
- Wind sea: up to three reads a sheet where cells meet (about 1.6 on average, an estimate).
- Under water: 9 shaft taps for 4, with 4 depth and 3 field reads a pixel. From above: one 256² field pass and 3 reads a pixel of shallow water, 3 for 2 in open water whose bed shows.
- Hulls: up to 8 x 3 fetches within 13 m of one.
- Low and Medium: mean reads a pixel 16.42 to 14.16 from 45 m over the beach, 12.73 to 12.03 from the sand, 5.96 to 4.92 over open sea. A wake there: 1 draw, 3,360 triangles, 3 reads a pixel, 1.3 KB a frame.
- The sea's wasm: 289 to 483 KB. The boats' spray picture: 1.4 MB of texture.

### Not measured
Every frame time, on every preset. No benchmark has been run; it waits for Kobina's word.

### Not looked at
- The live game with the new sea, but for High at Labadi (the shore session's shots, before 24 Dec's cure). Jamestown's rocks, Tema harbour, Korle, inland water and drawn water looks since the rebuild.
- The editor's page with the new objects (Boat run's button, pane and line); `tools/sea/objcheck.js` lacks the boat run.
- `washcheck.mjs` and `seencheck.mjs` since the breaker's rebuild; the old path (`surf` 0) since the caustics came back.
- The rocks from two metres, on slopes, with plants; the columns pass on Ultra.

### Still wrong
- No caustics and no standing breaking wave on Low and Medium. At night the sea is nearly black and the wash a pale sheet.
- A dark grey-navy band on the horizon; a plain step from turquoise to dark green 70 to 80 m out; a dark bar on an unbroken wave from above; from 1.7 m the surface is still smoother than Water Pro's.
- One graphics error (1282) at each load with the new sea on, cause unknown.
- Nobody sits in a moving boat or on a ski (people come from Adam); flags on moving canoes are the modelled ones; boats cut the corners of a drawn line by up to 25 m on large square rings.
- Thrown water starts up to 0.3 m off the drawn sea (`levelAt` lacks the wind's waves). Tyre tracks lie on under the water at high tide.
- Two faults of the plain sheet: with the swell's sliders at their ends white begins on a clean line some 5 m long; the first specks of a break are small white islands for half a second.

### For Kobina
- Switching the new sea on live, the timings.
- Licences: the outboard and `Jet Ski.zip` came with none. The jet ski in use is UNDERPOLY's, CC BY 4.0. The two skis' and motor's sizes: scaled to a real 750 SX and to about a 40 hp engine.
- `Girl 15 - Female Riding Jetski.zip` on his drive was left out unopened: its file list names sexual content on what may be a minor. Riders come from Adam.
- Two of his foam photographs (mid, dense) carry a small white star; it is covered in the game, the files are untouched.
- `floatDraft` 0.28 to 0.42 when hulls go on; whether the highest waves may reach the front tables at Labadi; a setting for the second swell.

### TypeScript left, and why
GPU and browser calls and the hand-over of numbers: `windsea.ts`, `foamSkin.ts`, `wake.ts`, `surfColumns.ts`, `wakeRibbon.ts`, `composite.ts`, `plainSurf.ts`, `boatRuns.ts`, `boatSpray.ts`, `craft.ts`, `levels.ts`,
`floats.ts`, `hullGlsl.ts`, `buoy.ts`. Records and panes: `src/sea/*`, `beach.ts`, `swell.ts`, `seaObjects.tsx`. Vendored: `noise.js`, `ocean.js`, `waveField.js`. **Could be Rust and is not yet**: sponges, plants and fish in
`seaLife/models.ts`; the kit models but the canoes (`kit/models.ts`, `kit/build.ts`, `assetGeo.ts`); `rockShelf.ts`; loops of `water.worker.ts`. Offline tools: `stepdown.mjs`, `craftpack.mjs`, `canoebands.py`.

## Choices made for Kobina

He was asked nothing in steps 2 to 4 ("do all the steps don't wait for me"); each of these is a setting or one number.

1. **The bed under the shallows is pale sand** (0.62, 0.55, 0.40), not Labadi's brown: that is what keeps the turquoise.
2. **Hardly any sand in the wash** (Sand in the wash 0.15 of 1): he chose no murk in the surf.
3. **The foam lets water show through** (Seen through 0.6, Thickness 0.8, Bubbles 0.6).
4. **Wave styles are rows with a pane of their own** (Sea, Surface, Wave styles), like the kinds of sand, not a window of their own.
5. **An eye on the Sea bed's part only hides what is drawn**; a bar's or a harbour's own eye takes it out of the ground and the waves.
6. **Deleting a wave style leaves the numbers** with the surf that had it.
7. **A bar keeps its mean distance off the shore** and bends with it.
8. **The tide**: half a metre over and under the mean sea, high at five in the morning and evening. When the clock is moved the sea goes to its new level at 12 cm a second.
9. **The coast's own waves, bars and tide** are settings of the Sea's row; a surf drawn on a stretch takes the place of the first.
10. **Kokrobite is outside the game's coast**, so its long, soft waves are on "Glefe and Chorkor".
11. **The first set is in the playground only** (`src/playground/surfFirst.json`), not in the world file.
12. **Pools stand level**, 7 cm under the rock round them, whatever the tide.
13. **Spray**: 3,000 drops on High, 8,000 on Ultra, none on Low and Medium; the Spray setting turns it up, down or off.
14. **A water look's net of light** (0 when drawn new) is on High and Ultra only. The open sea has one again since 23 Dec 2026 (Kobina: "I no more see caustics."), none at the breaking edge or in the wash.
15. **Canoes sit on the bed when the tide leaves them** less than 30 cm of water.
16. **The bed's colour under the shallows is fitted to the game's own ground** (factors 1.15, 0.85, 0.77), so the two meet without a line. Looked at along the water the sea stops being
    see-through, for there the picture behind it is of ground far beyond.
17. **Damp sand** reaches 0.05 to 0.6 m above the water, not farther.
18. **The small chop never goes under 0.3** in the surf: with less the water behind a wave was glass.
19. **Foam**: born right behind the bore, torn open within two seconds; no pits; its pattern larger from afar, and paling as a net instead of going to crumbs; its colour neutral; the glow of
    bubbles only where the surf's own foam is.
20. **The lip closes as it lands**; spray is soft puffs, not hard dots.
21. **The page's canoes sit 0.14 m deeper** (0.42 m of draught). For the live game `floatDraft` in `assetGeo.ts` is still 0.28: his call when hulls go on.
22. **The wash is drawn back no more than 2.4 m past the waterline.** Farther than that the sheet lay folded over itself and its foam ended on a ruled line.
23. **A deeper bar and trough** (23 Dec, 05:00), so that waves crash at the shore and not 60 m out.
24. **Breakers at the shore stand 1.0 to 1.3 m** from his 0.8 m of swell: waves rise over the shallows. Waves, Height in the Surf's Properties turns it down.
25. **A wave on a bar always plunges a little** (floor 0.72 of a full plunge), as its lip is what is seen.

## A mistake of mine with the lock (23 Dec, 02:09)

A command of mine ended in `; rmdir` although its `mkdir` had failed, and so took away the shore session's lock while it was working. I put the folder back within seconds and told it. Since
then every locked run of mine goes through one script that gives the lock back only if it took it.

## Hooks for the shore session (23 Dec, from 03:20)

- The sea block goes out: `GpuOcean.block(on)`; for Low and Medium the plain sheet's film as the same block, in Rust (`wasm/accra-sea/src/plain.rs`, test `surf_film_block`); `Shore.block` for both.
- A slot for the rings round whoever wades (`src/render/gpuocean/ripple.wgsl`, bindings 22 to 24, `GpuOcean.gpu`, `setRipples`): height in the near mesh, slope and foam in the pixel. One read a vertex of
  the grid and the ribbon and one a pixel inside the square, none at strength 0, no code without `ripples`. `naga` passes all four modules; not drawn yet, for there are no rings to draw.
- **A fault of my own found on the way** (never built, never seen): on Low and Medium the wash's edge went down the beach as the tide rose, and at low tide there was no film at all, because it was drawn
  only above the mean waterline. It now starts at the tide's own waterline.

- **For Kobina: two of the three foam pictures carry a four-pointed star** in their lower right corner (`public/water/foam_mid.jpg`, `foam_dense.jpg`; the shore session saw it). It is the mark Google's
  Gemini puts on pictures it makes, so they are probably generated, not photographs, and `ATTRIBUTION.md` has no source or licence for them. They came with gpuocean and are in the live game now, on High
  and Ultra; the star is about 25 cm across and comes back every 5 m in thick foam. Not painted out: it is a maker's mark on a picture whose licence nobody here knows. The mend is three foam photographs
  with a licence in the same places, which is a download and needs his word.

## A second mistake of mine: the live game page did not start, 02:37 to 03:17 on 23 Dec

While the lock was the shore session's I wrote TypeScript for Rust that was not built yet, and three places of it ran, or loaded, with everything switched off: `sea.ts` imported `PlainSurf`, which the
built module does not have (so `src/main.ts` could not load at all), `frame` wrote four numbers past the end of the old module's input block, and `buoyStep` called `off`. Found by reading, mended at
03:17: the new names are read through the module as a whole, and what is new is only touched with the surf on. `src/main.ts`, the place worker and the water worker were then linked (rolldown) without
a missing name. The game page itself was not opened. **Until the module is built, nothing in the shared checkout may need the new one.**

## In git (24 Dec 2026, on Kobina's "Commit the sea")

- **`db7fcaef`, made by the beaches session**: the sea, with the beaches session's lines in `terrain.ts` and gpuocean that are mixed with it, and the research. The shore's own part is `8a28d2a5` after it.
- **Checked from a checkout of `8a28d2a5` by itself**: no type errors; `accra-sea` 45 tests and 1 left out, `accra-ground` 15; `washcheck` the same to the bit, `seencheck` 20,000 cameras the same;
  `playground/surf.html` opened once on High, on Medium and with the new sea off, drawn with no shader or page error.
- **Three builds in it were behind their source**: ground and sea came in `8eddcf9b`, `src/wasm/pkg` (the city's kernel) in the commit after that. `src/wasm/ground` still had the beach's bed as it was before 23 Dec 19:26 (its bar 35 m out and 1.45 m under, not 46 m and
  2.2 m): **`wasm/accra-ground` takes `accra-sea`'s `bed.rs` in, and `accra-gen` takes accra-ground in, so a change there needs `npm run wasm -- sea ground gen`**, not `sea` alone (the city's had the bar 40 m out; the city it makes is the same to the bit, `tools/terrain/portcheck.mjs`, 700 chunks: nothing reads the bed with the new sea off). And `accra-ground` did not build at all for a
  while: `spray` in `accra-sea/src/lib.rs` had no `cfg(feature = "wasm")` over it.
- **Not in git and needed**: `public/textures/craft_albedo.ktx2`, `craft_albedo_half.ktx2`, `craft_normal.ktx2`, `craft.bin` (ignored like all of `public/textures`; `tools/models/craftpack.mjs` makes them).
- `tools/sea/kindcheck.mjs` compares with HEAD, which now has the sea. Against the commit before it, `2a004639`, its first line fails (61,495 plants and rocks, not 62,019): the sea bed rocks were made again on 23 Dec
  (`reefrock.rs`), and what grows on them moved with their shapes. With the old code given the new rocks it is the same to the byte, and every other line is right.

## His five faults (24 Dec 2026, 05:40 on; not committed, nothing timed)

Kobina, with a picture from under water: no real drops in the splashes; "an issue under water"; the water at the waterline looks as it does from straight above; "0 transluccency from above"; the shadow too strong.
All of it is under `Quality.surf` (0 in the game) but for two things in the sea bed's items, live today for an eye under water: rocks end two fifths of the depth under the surface (`seaLayout.ts` `pushFormation`),
and no sea grass on open sand shallower than about 3 m (`seaAmbient.ts` `dealCell`).

1. **Drops.** A boat's drops are round and seen into (`splash.ts`: they were drawn out along their way), with handfuls of them (`BEADS`, kind 9, `spray.rs`). The breakers throw their own (`surfMesh.wgsl` `bowlOf`, `dropOf`, `handOf`);
   on the outer bar they threw none, because the surf table's stage (seconds since it broke) jumped between two rows and was read half way: mended in all four readers (`surf.rs`, `swell.rs`, `surf.wgsl`, `plainSurf.ts`).
2. **Under water.** The slab with the saw's edge was the open sea's grid, let down 1.3 m under the surf's own mesh 110 m out and seen from below its edge. Both meshes now end at their own height, cut by the pixel.
3. **Along the water.** The normal was leaned to the eye so far (0.17) that the mirror never passed a third of the light. 0.07 now, and the water's own colour goes deeper and bluer the flatter one looks (`along`).
4. **Seen through.** The bed is seen to 6 m on High and 9.5 m on Ultra (`BED_SEEN`, was 4.4 and 6.4), and the grass, rocks and fish are drawn for an eye over the water too (`seaLife.update(…, through)`): they were off, so all one saw was bare sand.
5. **Shadow.** Half of the day is left a metre down (`hullShade1`; the ground's own sun shadows the same, `gSeaSoft` in `terrain.ts`), and the edge is wider with depth.

Found on the way: white outlines round every patch of foam on a breaker. `bits` in `surfOf` asked the TORN picture's red channel, which carries threads, so the wave counted as unbroken along every thread; it reads the smooth channel now,
and TORN is read the right way up (high = foam stays). The lip ended square: its kind tapers over three rows of the table. **Trap: four guesses were wrong before the values themselves were painted on the screen; paint first.**

**Looked at**, `playground/surf.html`: High from 25, 60 and 150 m, four views from above to low, six at the waterline, three under water, a jet ski and a canoe under way, the breaker from start to end; Ultra, Medium and Low a smaller set each;
High with the city's sun shadows and the jetty (`&shade=1`: a shader that had never been compiled; it compiles, the shadow is soft and seen into). No page error in the console.
**Checks:** `accra-sea` 45 tests and 1 left out, `tsc` clean, `washcheck.mjs 48` the same to the bit, `seencheck.mjs` 20,000 cameras the same, eight shaders valid.

**Still wrong or not looked at:** Medium and Low are a painted sheet that nothing is seen through (as designed; the hard white spot of sun is still on it); pale clouds in the water where a wave has broken, a little blotchy from 25 to 60 m;
with the eye right under a falling lip (1.4 m) its lower edge is a double line; from close by the older spray behind a jet ski still has brush-like patches between the drops; the sun's glints are hard-edged from above. The full game, night, rain, Korle and Tema harbour
were not looked at with these changes. Spray counts went up (`SPRAY` 4,500 and 12,000; `WAKE_SPRAY_DESIGN` 1,024, 4,096, 8,192), and sea life is now drawn over the water as well: **both cost something, and neither is timed.**

## Three more faults, the settings pane, and the time (24 Dec 2026, 07:00 to 11:20; not committed)

Kobina: "Pale, slightly blotchy clouds … its lower edge shows as a double line … some older spray still looks brushed"; then "check the perf agains the old one. and make this even faster … anything that can be rust should become rust.
LODs"; and gpuocean's settings pane on the surf page. Timings were allowed for this only.

**Looks.** The clouds, the double lip and the brushed spray are mended (High and Ultra). Medium: the white patch of sun straight above was the wet sand's own mirror seen up through the sheet; it is taken off the sand from above and kept at a
low angle (`terrain.ts`, the `else` of `uWaterOwn`, only with `SEA_BED`). `src/playground/oceanPane.ts`: gpuocean's pane, live, beside the surf page (`playground/surf.html?q=high&ui=0&view=sea`); every control was moved to both ends and changes the picture.

**Two reaches round the camera** (`coast.rs` `clear`, `room`; `lib.rs` `OUT` 36). Off the Jamestown jetty the bed lay bare: the open grid is let down off ANY shore, the wash and the waves' mesh are drawn along the ONE traced stretch. How far
round the camera only this stretch is about is worked out for each by itself (water within 10 m of any shore for the wash; all sea near the surf for the mesh), again every 4 m along the shore (22 microseconds). Shrinking the wash's own
radius instead left a toothed line at the spit, one radius for both left strips at the bend. `coast::tests::real` walks the real coast. And while a table is in the making every strip counts as one that may be drawn (`swell.rs` `spans`): the bed flashed for four frames
between two beaches.

**Faster.** Meshes by level of detail in Rust (`lod.rs`, `Quality.seaLod` 12 px on High, 10 on Ultra); grid blocks and strips out of view not drawn; foam, wind sheets, god rays and the wakes' picture only while something shows them; the pictures and noise
made in a worker and let go. Ported: noise, grid, the frame's blocks, view tests, splashes, what lives in the sea, inland waters (`noise, grid, frame, view, splashes, life .rs`, `accra-ground/src/waters.rs`).

Frame on `surf.html`, 1920 x 1080, M3 Pro, headless Chromium, uncapped, median of 4 x 60 frames in turns (`tools/seaab.mjs`), ms. He was on a call: compare across a row, not with other days.

| | sea | edge | oblique | air600 | under | offshore | sea's own MB |
|---|---|---|---|---|---|---|---|
| High, new, before | 19.04 | 18.51 | 28.14 | 17.23 | 13.84 | 8.55 | 112.0 |
| High, new, after | 11.09 | 10.96 | 14.66 | 6.64 | 9.92 | 5.79 | 87.5 |
| High, old sea, before / after | 7.32 / 6.92 | 8.16 / 7.74 | 8.77 / 8.24 | 6.01 / 5.70 | 5.97 / 5.56 | 4.38 / 3.99 | 54.6 / 44.9 |
| Ultra, new / old, after | 15.0 / 9.68 | 14.28 / 10.28 | 23.11 / 12.36 | 9.88 / 8.64 | 12.35 / 7.33 | 8.40 / 6.14 | 97.6 / 61.3 |
| Medium, new / old, after | 4.89 / 3.14 | 6.81 / 3.33 | | 3.12 / 1.78 | | 2.23 / 1.69 | 0 |
| Low, new / old, after | 3.92 / 2.59 | 5.29 / 2.59 | | 3.13 / 1.84 | | 2.22 / 1.63 | 0 |

- Main thread on High: 1.15 ms (old sea 0.69) by the water, 0.35 from 600 m; its kernel 431 to 245 microseconds a frame. No Ultra, Medium or Low "before" was taken.
- `docs/perf/2026-12-24-seaab-after-medium-busy.json` is a later Medium run on a loaded chip (the old sea read 55 % over): only its ratios are good, and they are the same. The quiet run's file was written over; its numbers are the ones above.
- **Low and Medium** (`tools/seaplain.mjs`, new: the sheet's parts and pieces of its shader). The old sheet is flat blue and hides the beach; without the ground both come to the same (1.57 and 1.52 ms). With the new one the ground is seen, and it is the ground's pixels
  (3.8 of 6.6 ms by the water's edge, 2.6 of 5.0 looking out). The sheet itself is 0.5 to 1.3 ms there and 1.6 of 3.3 from 600 m: ripples, waves, flashes of sun and light about a third of a millisecond each, no piece that is waste.
- **High's pixels** (`tools/seaparts.mjs`): spread evenly over its layers. Triangles finer than 12 px cost 1.4 to 4.9 ms more and show nothing.
- **Slower in Rust, kept:** `splash.ts put` 0.36 to 1.35 microseconds for ten groups, 0.74 to 10.2 for 45 (it packs as well). **Kept in TypeScript because it is faster there:** the wind sheets' sums (0.08 against 0.12).
- **TypeScript left**, none of it a frame's: `composite.ts` 65,536 half floats once at load; `boatRuns.ts water()`; `world.worker.ts slopeMips, nodeBounds`; `gen/place/water.ts`, `strokes.ts`; the old GLSL ocean's `noise.ts`; `seaLayout.ts buildGroup, ringBed`; `seaLife` `fishPose, pick, partCounts, models.ts`.

**Checks:** `accra-sea` 62 tests (3 left out), `accra-ground` 18, `tsc` clean, eight shaders valid; `washcheck 12` the same to the bit; `framecheck`, `boatcheck`, `lifecheck`, `waterscheck` the same (waterscheck but for the mended half-float carries); `seencheck` 20,000 cameras.
A second reader went through all of it; its findings are mended. `kindcheck` is gone: `lifecheck` does its work. The city's kernel needs no new build (`bed.rs` is as it was).

**Looked at:** Ultra nine views, High nine and the six tight spots of the coast, Medium nine, Low nine, High with the new sea off seven; twelve slow moves with the sea held still (climb 90 to 1,240 m, swim, rise off the bed, turn under water, a wake at 400 to 960 m): no step jumps.

**Still wrong or not looked at:** the full game with any of this; Korle and the rivers (not on this page), night, rain, Tema; a sliver at the far-east bend and a strip over the jetty's islet (ground data); two foam pictures with a maker's mark; no riders; the outboard's licence;
at the editor's highest tide about 1 in 70 made-up cameras may see a small bare place on a narrow spit. **Not mine, found:** `src/gen/terrainMaps.ts:74 toHalf` drops the rounding carry (`|` should be `+`): the live ground's slopes at load.

## 24 Dec, after "Start": the smallest program for each piece of sea

Uncommitted; new sea still 0 live. Numbers, what was tried and dropped, and what is open: `docs/research/sea-speed/README.md`, "Built and measured".

- `programs.ts` picks the pipeline by what is in the frame (`MAY`, wave_common.wgsl) and in the piece (boat 1, wake 2: `lod.rs Boats`, `run.rs` boxes). `MAY.own` (a drawn bed on the map) comes from `swell.rs own` as OUT 37. The whole program stands in till a small one is compiled, and always with a part of the sea hidden in the editor.
- A new thing in the surface's shader that is not always there: give it a `MAY` bit, or every pixel pays for it.
- Tools: `tools/sea/programscheck.mjs [high|ultra]` (same picture; `--where`, `--only=`), `tools/seaflip.mjs high --set=programs` (time). **Trap:** a view named for the sea may show none of it: look at the picture before trusting "the same".
- Checks: accra-sea 63 tests, `tsc` clean, `framecheck`, `washcheck` (its call given the new `wakes`), `boatcheck`, `lifecheck`, `waterscheck`, `programscheck` High and Ultra the same.
- Not looked at: the full game, Korle, rivers, Tema. Not timed: Ultra, a loaded city. Low and Medium do not use this.

## 24 Dec, "Build the wash": the wash in up to three parts

Uncommitted. Numbers and what is left: `docs/research/sea-speed/README.md`, "The wash in parts".

```
Perf: the wash in parts (within the new sea; live value 0)
Scales with: the wash's pieces in view (at most the shore 172 m either way), up to 3 draws a group of pieces instead of 1
Frame, wash in one -> in parts (uncapped, median of 14 and 16 rounds x 30 frames, M3 Pro, 1920 x 1080, high):
  sea: 10.34 -> 10.24, 10.46 -> 10.25 ms; oblique (30 m): 13.19 -> 13.27, 13.52 -> 13.47 ms (nothing clear)
Triangles, textures, download: the same (index lists laid row by row, no more of them); wasm 710 -> 721 KB
Main thread: 0.1 to 0.6 us a piece in native Rust (test no_wave_on_the_dry_part), not timed in wasm
Per preset: low, medium do not use this sea; high as above; ultra the same picture, not timed
Bench flight: not run (the sea is off in the game)
Not measured: the full city, Korle, rivers, Tema; draws and GPU memory not counted
```

- The part free of waves is by the vertex shader's own rule (`offNow`): change that and `Chain::dry` goes with it (the test holds only the Rust side).
- Checks: accra-sea 65 tests, `tsc`, `framecheck`, `washcheck`, `boatcheck`, `programscheck` High and Ultra (one High case, "nobed", had 48 values off once and none in three repeats; both sides use one program there), `washparts`.

## 24 Dec, "Try it": one device for the sea and the game

No game code changed, uncommitted: only two sets in `tools/seaflip.variants.mjs` (`hand`, `rows`). WebGPU and WebGL cannot share a texture in a browser, so it needs the whole game in WebGPU (151 files set or patch WebGL shaders). Limit measured: 0.7 to 1.0 ms beside the sea, 0.5 to 0.6 from 30 m. Cheaper hand-overs: nothing clear, or slower. Table: `docs/research/sea-speed/README.md`.

## 24 Dec, "Move it": the sea's processor work

Uncommitted. `Quality.seaWorker` (0, 0, 1, 1; only with `surf`). Numbers: `docs/research/sea-speed/README.md`, "The processor's work".

```
Perf: the sea's processor work, cheaper and partly in a worker (within the new sea; live value of surf 0)
Scales with: the grid's blocks in view (cap MOST), the wash's 160 columns; not with the city
Main thread, the sea's whole render(), before -> after (median, 2 runs each by turns x 120 frames, M3 Pro, High, test page):
  sea: 0.93 -> 0.61 ms; oblique (30 m): 1.18 -> 0.32; offshore: 0.23 -> 0.23
Worker: the wash, some 0.2 ms a frame (from the difference, not timed there)
Draws, triangles, textures: the same. wasm 721 -> 727 KB. The worker's module: 5.2 MB of memory
Per preset: low, medium 0 (not this sea); high, ultra 1
Bench flight: not run (the sea is off in the game)
Not measured: the frame rate, the full city, phones or slower machines; Ultra only by its Rust (0.36-0.5 -> 0.2-0.26 ms)
```

- `Sea.apart`: 0 whole, 1 the page's (takes the wash over, `wash_in`), 2 the worker's (only the wash). Both trace the shore by the same steps, so no frame may be left out; where no wash is drawn 16 frames go in one message. If the worker fails the page does the wash itself (not tried).
- The wash is one frame late, else the same to the bit. Tools that compare two draws of one moment load with `seaWorker:0` (`seaflip`, `programscheck`, `washparts`, `kernelsame`).
- Checks: accra-sea 65 tests, `tsc`, `kernelsame` High and Ultra, `washapart` High and Ultra, `framecheck`, `washcheck`, `boatcheck`, `lifecheck`, `waterscheck`; four views on High side by side, page and worker.
- TypeScript left: the hand-over to and from the worker and the card.

## 24 Dec, "do all the tasks till finish"

Uncommitted, new sea still 0 live. Numbers: `docs/research/sea-speed/README.md`, "The rest of group 1".

```
Perf: the sea left out behind the city (Quality.seaHide), cheaper block choosing
Scales with: the sea's boxes, some 13,000 for the whole coast (157,000 triangles, no colour, one draw at most a frame; none by the sea)
Frame, off -> on (High, M3 Pro, 1600x900, single runs): Jamestown yard 8.0 -> 7.5 ms; street with a sliver of sea 7.0 -> 7.0
Main thread: the sea's Rust and sending 0.475 -> 0.325 ms beside the sea, 0.325 -> 0.235 from 30 m, 0.165 -> 0.14 out at sea; the question under 0.001
Per preset: low, medium 0; high, ultra 1
Bench flight: not run (the sea is off in the game)
Not measured: slower machines and phones; GPU memory; how long the boxes take to make (once a load)
```

- Never wrongly left out: 84 views at six places (`tools/sea/seahide.mjs`), and six moving cameras against the same way with the sea always drawn (`--moving`): no frame short of water. Teshie's point lies in the sea, so its 16 views test nothing of the hiding.
- First tried with the occlusion worker: it knows buildings only, not yard walls and ground, and hid the sea in 1 view of 41. Put back.
- The wash's worker broken in three ways (`washcrash.mjs`): the page takes over in each.
- Full game looked at (`cityshot.mjs`): eighteen places by day on High, six by night, five on Ultra, two films along the beach. The dark outline in the water off Jamestown is a plot's wall standing on the bed; the old sea has it too.
- **Open, seen in the films, with and without the speed work:** now and then a thin run of wash is a patch with straight sides, or has a straight white bar in it. Mended the same day: "Fix the foam", below.
- `programscheck` was wrong in two ways, mended: it blamed the small programs for what the page changes from one draw to the next (the "nobed" case: the whole program differs from itself by the same 48 values), and could compare while a program was still compiling (then nothing is compared). The "none in three repeats" noted above for "nobed" is not to be relied on. Rain and under water still move by themselves, so there it only shows that the difference is no greater than the page's own.
- Checks: accra-sea 65 and accra-ground 18 tests, `tsc`, kernelsame, washapart, framecheck, washcheck, boatcheck, lifecheck, waterscheck, washparts, washcrash, programscheck High and Ultra.
- TypeScript left: `seaSeen.ts` (WebGL's query and three.js's mesh); the boxes are made in Rust.

## 24 Dec, "Fix the foam": no ruled sides on the beach

Uncommitted; the new sea still off in the live game. Shaders alone (`surf.wgsl`, `vendor/shaders/ocean.wgsl` at an ACCRA seam): the waves' shape and the Rust are as they were.

- **The straight-sided patch** was the wash's own foam: a step of water runs up the wash as far at one column as at the next. Its foam is now looked up a pace farther on here and back there, by a noise that lies on the beach.
- **The straight white bar** was a low wave's white as it died: its trail had one width all along the crest. The trail is now uneven from pace to pace, and under 0.36 m the white goes in tatters that run in with the wave (`surfKeeps`).
- Tried and turned down: eating the white from the crest forward (it left the bar standing by itself, which showed that the bar was the trail); tatters from 0.42 m (a strong wave fell into islands).
- A trail of no length divided by nothing at the crest: it has a least length now, and fades out where it would be shorter.
- Looked at: along the beach both ways, at low, middle and high tide, straight down from 25 m, obliquely from 30 m, High and Ultra, and in the full game along the beach on High and Ultra (the full game before the last two small changes to the trail). Not looked at: night, rain, 60 and 150 m straight down.
- Checks: `tsc`, framecheck, washcheck. programscheck High the same.
- **Open then, mended below ("Fix the boat edges"; the cause given here was a guess, and wrong):** with boats in view programscheck Ultra ("sea": 37 values, 12 pixels) and washparts High (one moment of 48: 101 values, the limit is 100) say "1 wrong". The pixels are at the boats' edges, where the boat's own line of foam is cut hard and two makings of the shader round differently; without boats both are the same (most 1). The check was not loosened.

```
Perf: foam without ruled sides
Scales with: pixels of the wash and of low waves by the shore; two to six small texture reads there, none elsewhere
Frame, before -> after (tools/seaflip.mjs --set=ruled, one page, by turns, M3 Pro, 1920x1080, High, water's edge, 10 rounds x 24 frames):
  10.77 -> 10.51 ms; by pairs -0.07 (the same shader made again: 0.16): under what can be told apart
Draws, triangles, memory, main thread, download: unchanged
Per preset: High and Ultra (with the surf); Low and Medium have not this shader
Not measured: Ultra after the last changes (before them too noisy to tell), the bench flight
```

## 24 Dec, "Fix the boat edges"

Uncommitted. `hull.wgsl` `hullSide` and its one call in `ocean.wgsl`: the water, the eye and the boats are measured from the local frame's zero, not the world's.

- The cause was not the boats' foam but their outline: some 7 to 9 km from the world's zero a 32-bit number holds half a millimetre at best, the water is cut at the hull by a plain yes or no, and two makings of the shader put edge pixels on either side.
- washparts High: moments with odd pixels 43 of 48 -> 7, the most in one 101 -> 32 values. washparts and programscheck pass on High and Ultra, boatcheck the same, `tsc` clean. The check's limits were not changed.
- Looked at: a canoe and three jet skis from six sides each, on High, before and after: 10 to 202 pixels of 1.44 million differ. Not looked at: Ultra by eye, night, boats under way.
- Speed (tools/seaflip.mjs --set=hullfar, High, 8 rounds): sea 10.60 -> 10.58 ms, oblique 14.76 -> 14.88; by pairs -0.04 and -0.02: nothing that can be told apart.

## 24 Dec, evening: the gains so far, and the commit

Everything from "Faster." on down was committed with this section ("Uncommitted" above is as it stood then). The new sea is still off in the live game.

`tools/seaab.mjs high`, as this morning's "before" (`docs/perf/2026-12-24-seaab-before-high.json` against `-final-high.json`), 1920x1080, M3 Pro, test page, ms a picture. "Water" is the picture less the same page without a sea.

| High | sea | edge | from 30 m | 600 m | under | out at sea |
|---|---|---|---|---|---|---|
| Whole picture | 19.04 -> 9.80 | 18.51 -> 10.02 | 28.14 -> 12.78 | 17.23 -> 5.20 | 13.84 -> 9.43 | 8.55 -> 4.52 |
| Water | 14.13 -> 5.12 | 12.68 -> 4.34 | 22.12 -> 7.42 | 12.73 -> 1.90 | 7.10 -> 3.08 | 4.82 -> 1.84 |
| Old sea, whole picture, both runs | 7.32, 6.76 | 8.16, 7.46 | 8.77, 8.03 | 6.01, 5.17 | 5.97, 5.30 | 4.38, 3.73 |

The old sea read 8 to 15 % faster in the second run, so some of each gain is a quieter machine. The page's thread 1.15 -> 0.74 ms beside the sea; the sea's own memory 112.0 -> 87.5 MB (old sea 44.9). No Ultra, Medium or Low "before" exists.

## 24 Dec, night: "do the simpler wash and far water"

Committed with this section. `Quality.seaPlain` (0, 0, 1, 0.5), to `GpuOcean.plain` and the shader's constant `PLAIN`. The triangles' part can be changed while the sea is drawn, the shader's is set when it is made.

- Triangles: `lod.rs` `Sight::down` and `ocean.wgsl` `lodDown`, line for line: seaLod x 1.33 seen along the water, up to x 2 looked down on. The frame's input block is 209 numbers for 208 (`washLink.ts` too).
- Shader: the foam's picture fades out between pixels of 8 and 14 cm, the wind's sheets between 2 and 4.5 % of their side a pixel; the old waves' foam is not worked out on the sheet on the sand, where nothing asked for it (every setting).
- Tried and taken out: the wash's noises read once in place of twice (foam in bent straight lines, 0 to 0.3 ms). Measured and not built, each 0 to 0.2 ms: plainer filtering, no net, clouds, glitter or milk far off, one cell of wind sheet, old waves' foam worked out in the corners.
- Triangles drawn, before -> after, High: sea 196k -> 173k, from 30 m 142k -> 69k, down from 25 m 134k -> 57k, 60 m 83k -> 39k. Ultra from 30 m 198k -> 146k.
- Checks: 65 Rust tests (no_cracks now with and without it), programscheck High (once 21 odd values in `oblique`, one over its limit, with the wash's cut that was taken out; the same since) and Ultra, washparts, washapart, boatcheck, `tsc`. kernelsame not run.
- Looked at, before and after: High from the beach at three moments, edge, along, knee, 30 m, straight down 25, 60, 150 m, 600 m, away; Ultra from the beach, 30 m, under. Climbing 2 to 60 m over still water: the change is even, no pop. What shows: on High a crest far along the water is a little smoother on top. Not looked at: night, rain, storm, a film of the camera moving, Ultra from above 30 m, the live game.

```
Perf: simpler far water (Quality.seaPlain)
Scales with: pixels and triangles of sea in view; caps unchanged
Frame, before -> after (uncapped, by pairs in turn, 6 or 8 rounds x 20 or 16 frames, M3 Pro, 1920x1080, tools/seaflip.mjs --set=plain):
  High: sea 10.04 -> 9.56 (-0.5), edge 9.95 -> 9.74 (by pairs nothing), oblique 13.06 -> 11.96 (-1.1), top60 11.47 -> 10.48 (-1.0), air600 5.25 -> 4.95 (-0.3), offshore and away nothing
  Ultra: sea 13.57 -> 13.33 (-0.3, within the scatter), oblique 19.45 -> 18.04 (by pairs -0.9 to -2.0), air600 7.33 -> 6.97 (-0.4)
Draws / GPU MB / heap: not compared. Main thread: not timed. Download: 0.4 KB of wasm
Per preset: low 0, medium 0 (no such sea there), high 1, ultra 0.5
Bench flight: not run (the new sea is off in the game)
```

## 24 Dec, late: "build the spray drops, boat bits and the small ones"

Committed with this section. No Quality field: the picture is the same and nothing is traded.

- Spray: `sprayDrops.ts` and `surfMesh.wgsl` `cs_drops`, `cs_dropList`: a drop is worked out once, the living ones are listed in order and drawn with `drawIndirect`.
- Boats: `lod.rs` gives each piece a bit for each boat that touches it (pieces are four numbers for three, stride 16); `hull.wgsl` steps through the bits.
- Wash: `chain.rs` `sent`, `rgba16uint`, 1/1024 m from -32 m; read by `wave_common.wgsl` `simAt`. Values seen: -5.0 to 9.5 m.
- `frame.rs` keeps the waves' constants until a setting changes (the same numbers); `js::root` for `hypot` but in `life.rs` and `blocks.rs`; `frontOut`, `graze`, `unpack4x8unorm`, `dropHash`.
- Taken out: wind waves sought from last frame's answer (no gain). Not done: wider SIMD.
- Checks: 66 Rust tests, framecheck, boatcheck, washcheck, washparts, washapart, lifecheck, waterscheck, programscheck High and Ultra, `tsc`. kernelsame to the bit over 270 frames, before the wash's table was halved.
- Tools: `tools/sea/oldnew.mjs` (the same moment by an older copy of the code and by today's), `older.mjs`, `seaab.mjs --old=1`, `seaflip.mjs --old=1 --rain=1`. The older copies go in `src/render/gpuocean0` and `src/wasm/sea0`; deleted after.
- Looked at, old beside new: High from the beach at two moments, foam at the knee, jet skis, spray, rain, night; Ultra foam at the knee. By numbers only: 30 m, edge, offshore, under water. Not looked at: rings of rain close up, a film of the wash's edge creeping, the live game.

```
Perf: spray drops, boat bits, small ones
Scales with: drops alive, boats a piece touches; caps unchanged
Frame, before -> after (uncapped, median of 6 rounds x 30 frames by turns, M3 Pro, 1920x1080, tools/seaab.mjs --old=1):
  High: sea 11.26 -> 11.19, edge 11.24 -> 11.19, oblique 14.02 -> 13.86; Ultra: sea 17.85 -> 17.64, oblique 21.09 -> 20.90
  High by the jet skis, boat bits alone (seaflip --set=boats): 0.25 less; second High run (8 rounds): +0.27 (scattered), -0.09, -0.08
Sea's GPU MB: High 87.5 -> 87.8, Ultra 97.6 -> 98.6. Draws / heap: not compared
Main thread: 0.65 to 0.75 High, unchanged. Download: 728 KB of wasm, about the same
Per preset: low and medium none (no such sea), high and ultra as above
Bench flight: not run (the new sea is off in the game)
Not measured: other hardware, the live game
```

## 24 Dec, night: the Λ behind boats, rain with depth, rings on every water

Not committed. All off in the live game: `Quality.wakes`, `rainLook` are 0 there; the playground has WAKES_DESIGN and RAIN_LOOK_DESIGN.

- Why the Λ went missing: `run.rs` drew the wakes of the nearest boats, in the picture or not, and High had room for two: a jet ski coming by put out the canoe's whole wake. Now the nearest of those in the picture (of twelve asked), and room for 2 / 3 / 4 / 4.
- Λ: `wake.wgsl` (High, Ultra), `wakeRibbon.ts` (Low, Medium); moored canoes rock on it (`buoy.rs`).
- Buttons: `src/playground/surfBar.ts`, on `playground/surf.html`: Send past, Watch, Rain, Go to Lagoon. `floats.runs.pass(craft, from, to, speed, into)`, `passed()`, `sentAt()`; `run.rs` `last`.
- Rain: `src/render/rain.ts` (streaks at three distances, mist, horizon veil). `weather.state.rain` is how hard, `weather.rained` how long.
- Rings: `ocean.wgsl` `rainRings` (sea and lagoons, High and Ultra), `src/render/water/rainRings.ts` (plain sheet and terrain's painted water). No sun mirrored under rain cloud.
- Waterline: a pixel with the eye in the air is no longer taken for under water before a breaking wave (`composite.ts`): the flat blue blocks. The line's corners stay: the mesh's rows are 0.35 m apart at the eye.
- Checks: 67 Rust tests, boatcheck (its camera part now compares with the old kernel's eight nearest; 221 wakes past those not compared), framecheck, waterscheck, programscheck High and Ultra (`under` and the rain cases differ from draw to draw by themselves), `tsc` outside the shore session's files.
- Looked at: Λ behind and above on four presets, calm; in 12 m/s wind on High; rain on High, Ultra, Low, drizzle and downpour; rings on High, Ultra, Medium, Low; lagoon High and Low.
- Wrong or missing: the slow canoe's Λ is faint; from the sand at eye level the Λ hardly reads; wakes do not run up the sand; at night the rain cannot be seen (the page has no lamps); rivers not looked at; the lagoon is green on High and dark blue on Low, as before.

```
Perf: Λ, rain with depth, rings
Scales with: wakes in the picture (2/3/4/4), streaks (1500/3500/7000/12000), pixels of water while it rains
Frame, before -> after: NOT TIMED. High draws up to 4 wakes where it drew 2: dearer when four are in the picture
Main thread / draws / GPU MB: not measured. Download: 733 KB of wasm (was 728)
Per preset: live game 0 on all four
Bench flight: not run (off in the game)
```

### After it: two reports from the shore session

- Rain drew a white line across a dune at eye level: the far veil was on the rain's tubes, 44 m off, and lay over land behind them. It is now a ring laid on the sea at the sea's own distance (`rain.ts`, one draw, 1,248 triangles, only while it rains; the tubes' shader does less for it). Looked at: High and Low at rain 0.6 inland, along the sand and out to sea; High, Low and Medium in a downpour. Not looked at: Ultra, night, `shore.html`. Not timed. Left: about one shade in 255 between the veil and the sky at the horizon from the air.
- Teal lines inside a canoe on `shore.html`, Medium: that page rocks her by two clocks (`shoreSea.ts`: `uGrass.x` is `shoreNow()`, `floats.frame` gets the sea's clock). Read from the code, not tried there; handed back to it. Dry on `surf.html`, Medium and Low.

### The sea lines in the canoe on `shore.html`: proved (24 Dec 2026, 23:40)

The shore session still saw them after its change. The cut (`hull.rs`) and the drawn hull (`FLOAT_NORMAL`) do the same sums, and the cut is wider than her inside planks all along, so it was not roll or
shape. Shot in a headless page of its own on Medium, from inside over a seat, with the page stopped for 0.9 s four times:

- `shoreSea.ts` with its old two clocks put back (only in the page served to the test): a line on the left after the third stop, on both sides after the fourth. Without stops: none.
- `shoreSea.ts` as saved at 23:26 (one clock): none after any of the four.

`shoreNow()` runs on through a stutter while the summed `clock` takes 0.1 s at most of it, so the two came apart only on a page that stutters or was in the background. That server has no hot reload: a tab
opened before 23:26 still has the old code. Also dry with the one clock: Medium 8 and Low 4 pictures running, slow motion, pause, rain. No file of the game changed. Not looked at: High and Ultra for this.

### Four faults seen from the shore page's own buttons (24 Dec 2026, 23:41 on)

Not committed; all still off in the live game.

- The Λ: the waves were there but only a few hundredths steep, and the foam came in gaps of fifty metres. `wake.wgsl`: they stand higher (jet ski 0.62 to 1.0, canoe 2.0 to 2.6), die more slowly, and a canoe's arms
  are now 9 m waves as a jet ski's are 8 (they were 15); the foam runs on between crests and is gone sooner (6 s). `ocean.wgsl`: the water's own colour takes a wake's light side and shade side (`6.5 *` its slope), and the
  noise tears the foam less. They are followed for 34 s or 200 m (26 s, 112 m), on a tile of 240 m with 768 texels (160 m, 512: the same 31 cm a texel), and run on over the bar and the wash. The picture is 1536 x 1536 on High
  and Ultra: 30 MB, was 13. `run.rs` `passing` and `wakeRibbon.ts` have the same sums.
- Rain: a near drop is as long as it falls in a hundredth of a second (was a fortieth), and all streaks only add what the picture behind them lacks of white (`CLEAR`, `rain.ts`): plain before a dark hull, hardly there before a pale sky.
- The sea in rain: grey-green and cloudy (`ocean.wgsl`, `accra.air.y`; `plainSurf.ts`); fair weather untouched. The far veil begins nearer (all grey at some 540 m at 60%) and its rim stands over the horizon, where far crests stayed as a dark line.
- Dry feet: `composite.ts` `stands` drew all that is solid above the mean sea level before the water. Whoever wades now says how high the wash is there: `sea.pass.waders` (x, level, z, radius; four of them). Writing them is the shore's half.

Finished 25 Dec 2026, looked at on `shore.html` (jet ski and canoe from above, from the beach, their waves coming in; rain at 60% and 100% from the sand, from 20 and 40 m up, over the water) on all four presets, the feet on High and Ultra, the jet ski's wake at night on High and in rain on Ultra. Beyond the above:

- Over pale sand a wake was only its foam: the light through the water to the bed is now gathered and spread by its waves too (`ocean.wgsl`, `lens`). Its outermost line faded in, no cut edge (`wake.wgsl` `fold`, `run.rs` the same).
- The pieces of the wash were drawn without the wake (`lod.rs` `parts` dropped its bit): given back. Found by `programscheck`.
- White scraps of a far breaker on a man's trousers: the spray, laid over the water by its share, also made the distance kept in the alpha smaller. `ocean.js`: the larger alpha is kept; `composite.ts` asks the four texels round a pixel, not the filtered one.
- A hard curve across the beach in rain from 15 to 60 m up: the mist on the far rain now comes on over the first 12 m that lie behind it (`rain.ts`).
- Checks: 67 Rust tests, boatcheck (wakes no longer held to the old kernel's numbers, changed on purpose; seen by a camera or not they agree), waterscheck, framecheck (before the `lod.rs` change), programscheck High; `tsc` clean. programscheck Ultra: `oblique deck` and `oblique rain` fail, `sea` too: 16 to 109 colour values differ in foam (rain differs from draw to draw by itself); cause not found, not known if older.
- Still wrong: from eye level on the sand a wake reads out at sea, but its last ripples on the wash can hardly be told from the wash's own; in a breaking sea the jet ski's Λ is lost from the beach; at night rain cannot be seen without lamps. `sea.pass.waders` is not in `main.ts`. Rivers, and wakes from under water, not looked at.

```
Perf: the Λ as waves, rain that takes the light, wet feet
Scales with: wakes in the picture (2/3/4/4), pixels of water
Frame, before -> after: NOT TIMED (no timing allowed yet)
GPU MB: the wakes' picture about 30, was 13 (High, Ultra; worked out, not measured). Draws: as before. Download: 733 KB of wasm, as before
Per preset: live game 0 on all four
Bench flight: not run (off in the game)
```

The feet on Low and Medium (25 Dec 2026, later): the wash there was all but clear, so shoes under it looked dry. It is now cloudy with sand and air (`plainSurf.ts` `murk`: up to 40% cover in water under half a metre, gone at two). Looked at on `shore.html`, both presets: at the feet, beside him, from 30 m up; fair weather only. Not looked at with it: rain, night, `surf.html`. Not timed (a few sums a pixel, no texture more). Left: on Medium the front of the wash close by shows faint straight edges.

Second round, 25 Dec 2026, 01:00 to 02:30, from the main session's look:
- Glitter in rain: the cloud's share of the sun was not nothing at 60%; where it rains harder than a third none is left (`ocean.wgsl`, `plainSurf.ts`). Seen on all four presets, two headings.
- "From the beach": 62 m behind the boat, over the water's edge, 25 m up, going along with her (`shoreFive.ts`, agreed with the shore session). Tried at 9 and 16 m: the far arm was weak. The wake is as it was.
- programscheck on Ultra: older than this work. The sea of d69857f8 run through the same five cases (sea, edge, oblique, oblique deck, oblique nofoam) fails one (33 colour values, 19 in another), today's fails one (45, and 15): a few pixels
  of foam, none with the foam off. Which case fails changes from run to run. Cause still not found. High passes all.

**Live in the game since 25 Dec 2026** (Kobina's word), with the shore: `docs/worklog/shore-session.md`, "Live". In the sea's own files that brought: under water its fog runs from 0.6 up and the bed is lit less than what stands on it (`composite.ts`), `Shore.stands` (`src/sea/live.ts`).

25 Dec 2026, 09:00 to 11:00, three reports from the fish session (`gpuocean/composite.ts`; the same moment drawn with and without each change; not timed):
- A rider's hips under water in a canoe: whoever is within her outline, to two hands over her rail (`hullOf`), is dry (`aboard`). High 6 of 6 moments mended, Ultra 4 of 4 (two more showed no fault either way), both sides, 1.1 m waves, the small canoe
  only. To the rail alone (`inHull`) was too little: they sit higher than she is deep.
- An upright step where the water's edge leaves the picture's top: the glow under the edge read the top row again for what lies over the picture. Now that counts as water. Seen gone at both ends of the edge in one Ultra picture; on High no
  picture had the edge there.
- Hard patches on a fish at 20 cm: the camera's near plane, not the sea (the fish session's mend). A wider step in `faceAt` changed nothing to be seen and was taken out.
- Open, cause not found: thin scraps of the sea's colour beside a hat's brim, Ultra. Looked into the same afternoon, below.
- 25 Dec, later: the net of light on a fish's flat triangles (`fromIn`, `up`), asked by the fish session. Five kinds at 3.6 m of water, High and Ultra, the same moment as it is, eased 0.7 towards 1, by a softer curve, and with no net on them:
  the triangles are there only with the difference made four times stronger. Left as it was. Sharks and a low sun not tried.

25 Dec 2026, 15:00 to 18:10, the scraps beside the hat (held moments of the shore's page, 1.1 m waves, the small canoe; not timed). **Not mended; the sea's code is as it was before.**
- What they are: straight strips on the water itself, 10 pixels wide and 20 to 60 long at some five metres, that mirror less of the sky than what lies round them. They are in the sea's own picture with nobody in it; the hat is only where they were noticed.
  Seen on Ultra in some of the moments. On High none was picked out in the pictures looked at (two views, 14 moments; six of them close), but they were not all gone through close; the swimming session's `g_high_tread_side2.jpg` has a small upright mark like them.
- Not the cause, each switched off in the same moment with the marks still there: the reflections' march (`envReflect`), the mesh's levels (`seaLod`), `seaPlain`, the waves' own sheet, the swell's slope, the slope of the wind's waves, the clouds in the
  mirror, the shade beside a hull, the wake. The rings round waders were switched off too, but whether there were any in the picture is not known: not ruled out.
- Trap: `ocean.wakes = null` in a test leaves the last wakes in the shader's numbers, and an early "no wake" picture still had one. Read as nothing in the shader (`wakeAt` times 0) the marks stay.
- What is left: the water's own colour (no mirror) has none of them, so it is how much it mirrors there. That goes by the normal and by the roughness of waves too small to see (`ns.lost`, from `sheetAt`'s variance, by the pixel's footprint `PF`), and the
  roughness was never switched off by itself. Not proved. Next to it the surf's slope (`surfEta`) and its heaps (`churn`).
- A drifting canoe's wake was tried as the cause (she drifts at 0.2 to 1.8 m/s; under 1.34 m/s her waves are shorter than the shortest that is drawn, `wake.wgsl` SHORTEST). Leaving those out took no mark away and was not put in.
- The edges asked about (hat, rod and line, canoe's rim, stand-ins for hair and an umbrella) were clean on Ultra in the pictures looked at close. High: hat, rod and rim seen in a few pictures only, hair and umbrella not at all.

Told by the swimming session, seen in its pictures, not looked into: pale patches under the trunks and along the bank of a lagoon (Ultra); a fishing boat's keel, propeller and rudder drawn as if no water stood before them (High). And, not checked here:
`wasm/accra-sea/src/waves.rs` reads the waves half a texel, 0.45 m, beside where the shaders draw them (3.8 cm rms); its physics takes that off in `host.ts` `tellWaves`, floats, the wash and the level at the eye do not. Mended 26 Dec, below.

**26 Dec 2026, night: one sky in the water, the straight marks, the lagoon's pale patches, the keel.** Not timed, not committed, not looked at in the full game.
- **The two sheets of ripples that changed fast** (Kobina's picture, 14 m over the open sea, High): the water mirrored the sky twice, once by its own shader (`accraSky`) and once more by the composite (`skyIn`, the game's picture of the sky read back), and on High
  the second went by waves a frame old every other frame. Kobina: "can't we combine the separate job into the cheap Sea's own sky". `skyIn` is gone; `accraSky` has the game's colours high up and at the horizon as before, and new: a wide orange glow to both
  sides of a low sun, and the moon's glow. Change from frame to frame, even / odd: 6.50 / 4.34 before, 4.41 / 4.39 now (14 m, High). What it costs: less than before, not measured (three reads of the game's picture and one of its depth a pixel are gone).
  Lost by it: the shapes of the game's own clouds in the water; the made-up ones (`cloudsIn`) stand there, softer the more a wave leans away.
- The surface's second picture (its slopes, for the bed bent under it) is drawn every frame on High, not every other, and not at all from 60 m up (`BEND_UP`).
- **The straight marks (scraps beside the hat), found**: they are in the roughness. A plate's variance is its mean square less the square of its mean; where a screen pixel is smaller than a texel, that is the difference of two texels blended, a dull strip along the
  edge between them. `froth.wgsl` `finer`: it counts only where a pixel holds more than a texel. (What the paragraph above says of the pixel's footprint was tried first, by holding it to what flat water would give: it was not that.)
- **The lagoon's pale patches, Ultra**: `lakeThings.ts` laid the water over a trunk's foot and the bank under the level without what the water mirrors there. `lakeEnv` gives it the same march as the terrain's own pixels have.
- **The fishing boat's keel, screw and rudder, High**: all water under the level of her floor counted as behind her. `hull.wgsl`: only past her keel, or through her. Eight sides looked at.
- **The waves' half texel**: `waves.rs` `height_in` and accra-phys `sideways.rs` read as the shaders do; `tellWaves` takes nothing off any more.

TypeScript added: none.

## Files

26 Dec 2026, this session's, uncommitted:

docs/worklog/sea-session.md
src/render/gpuocean/composite.ts
src/render/gpuocean/surfGlsl.ts
src/render/gpuocean/index.ts
src/render/gpuocean/lakeThings.ts
src/render/gpuocean/froth.wgsl
src/render/gpuocean/hull.wgsl
src/render/gpuocean/vendor/shaders/ocean.wgsl
src/render/gpuocean/host.ts (mine: `tellWaves`, `BEND_UP`; `PipesAhead` is another session's)
wasm/accra-sea/src/waves.rs, wasm/accra-phys/src/water/sideways.rs (`- half`)
src/wasm/sea, src/wasm/phys (rebuilt)

Before it:


Since b71f6328, this session's:

docs/worklog/sea-session.md
src/render/gpuocean/composite.ts (mine: `aboard` and the water's edge at the picture's top, both already in fe2710c2; what is uncommitted in it, `hullOf`'s `in_`, is another session's)
