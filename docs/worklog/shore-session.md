# Shore session

The shore half of the sea-and-shore work (docs/research/sea-shore/README.md, CONTRACT.md, 06-editable.md). Kobina, 22 Dec
2026: "the beach sand is can use a lot of improvement. walking in it does nothing. there's no depth, not real PBR beach
sand texture, sand sparkles. I want sand varieties". His answers: prints about 15 minutes; Labadi's sand colour as now;
the free and cheap parts first; everything an object that can be made, edited and deleted; no benchmarks until he says.

Steps: 1 the page, the sand and its kinds, Sand patch and Sand kind · 2 who touches the sand · 3 the sand map (prints,
ruts) · 4 the wash, pools, ripples, splashes · 5 floating, holes, flooding. **All five are written** (Kobina, 23 Dec 2026: "do all
the steps don't wait for me"). All of it is off in the live game (its `Quality` fields are 0 on every preset: `sandKinds`, `sandSparkle`,
`sandRelief`, `shorePrints`, `shoreSand`, `shoreSplash`, `shoreWater`, `shoreRain`, `shoreLitter`, `floodBodies`) until he has seen it; what they are on
trial is `SHORE_TRIAL` in `src/shore/settings.ts`.

## Step 1, 22 to 23 Dec 2026: the sand's kinds, patches and page

### What there is

- **The page**: `playground/shore.html` (:5403, `accra-shore` in .claude/launch.json, `tools/vite.shore.config.ts`): the game's own
  terrain on Labadi's real beach, the sky, a still sheet of water, nothing else. `?hold=1&ui=0` draws only when asked
  (`__shore.look`, `draw`, `shot`), so the machine is idle between shots.
- **The scans** (`pipeline/accra_pipeline/sands.py` -> `public/textures/ground_normal_sand.ktx2`, 4.55 MB, git-ignored): the ground's 12
  layers and five for sand: trodden (ambientCG Ground080), loose (Poly Haven sand_03), damp (damp_beach_sand_02), packed and
  wash (the ground's own). Each layer holds slope, light and height. Black specks, stains and holes that would show as a
  repeat are taken out first. No new texture unit (the terrain has 16 of 16 in use): they ride in the ground's normal array.
- **The sand in the ground's shader** (`src/render/shore/sandGlsl.ts`, hooks marked `SAND_*` in `src/render/terrain.ts`): nine kinds laid by where the
  beach lies (loose and trodden high up, crusted and rippled in places, damp, washed, wrack, shell drifts); one dampness
  number from dry through dark to a film of water, in the order real sand goes (dark first, then gloss in the hollows,
  then the film); a matt light for dry sand (Oren-Nayar); the look into the prints at an angle; wind ripples 12 cm apart
  that bend, fork and stop; the rare grain that flashes, a grain at a time, only in sun and only on dry sand.
- **The old sand's cost taken out where the new is on**: its loop of drawn quad-bike ruts, its trampled dips, its cosine
  ripples and its wet lines are not compiled.
- **Patches**: `src/render/shore/sandMap.ts`, a map of 256 x 256 texels at 0.25, 1 and 8 m round the camera, drawn in Rust
  (`wasm/accra-shore`, 26 KB) in a worker of its own when the camera has moved or a patch changed; it lies in the unused corner of the
  ground classes' texture (0.8 MB of texels that were there already). No mesh and no draw call. With no patch: no
  worker, no message, not in the shader.
- **The editor**: `src/editor/modules/sand.tsx`, `src/editor/panels/sand.tsx` (its settings shared with the page: `panels/sandSettings.ts`), the Sand
  Patch tool beside Fishing Beach, world.json `sandPatches` and `sandKinds`. A **Sand patch** is a path kind
  (`definePath`): drawn, picked, nodes, corners rounded, merged, moved, turned, scaled, duplicated, hidden, deleted. A **Sand
  kind** is a row: changed, copied, renamed, deleted (its patches take the kind it was copied from); the nine the beach
  is laid with can be changed and put back, not deleted.

### Found on the way

- **The thin dark lines along the dry beach** were the old shader's own drawn quad-bike ruts: a loop laid along lines of
  equal distance to the water, so from above they read as contours. Gone with the new sand; real ruts come in step 3. A
  second broken line was the wrack strand, drawn too thin because its width came from a smoothed slope; it uses the
  ground's true slope now.
- **Faint diagonal streaks** came from `ghash` in terrain.ts (`123.34, 456.21`): it repeats every 50 by 100 cells and lines up.
  The sand uses a sound hash; the rest of the city still has the old one (the roads', grass's and materials' copies, and
  `wasm/accra-grass/src/lib.rs`): changing it would move every grass border, so it is Kobina's call.
- **The wrack's weed** was barely there at Labadi for the same reason (its noise breaks down 9 km from the city's middle, into
  faint straight stripes). It is the photographed dry litter scan now, in strands, dark and dull when wet.
- **Sand behind the beach** (the sand ground class outside the coast's strip) came out much darker than today's in my
  first version: only the 10 m photograph coloured it. Up close it has the dry sand's colour again.

### Seen (23 Dec, on the page only; the full game has not been opened for this)

High unless said. The bare beach from nine views; every kind dry and wet, near, at the feet and from 25, 60 and 150 m and
at a slant from 30 m; Medium, Low and Ultra: the beach from five views and the kinds in a row (Medium: each kind near
as well); a low sun (9 degrees); the whole beach 60, 90 and 100% wet; the ground behind the beach. Shots:
`docs/screens/look/shore/` (git-ignored), sheets in `sheets/`, made by `tools/shore/shots.ts`.

- No tile grid in any kind from any of those heights.
- The colour beside today's: red over green and blue over green within 0.02 at the feet, at eye level and from 60 and 150 m;
  lightness within 5% on the screen, 11% at eye level (lighter). Behind the beach within 15% of the light.
- `tools/shore/sandcheck.ts`: 53 lines on the editor's own module, all pass (draw, pick, nodes, every setting moves the
  picture, undo, move, turn, scale, hide, duplicate, merge, delete, kinds made, renamed and deleted, save and load the
  same picture). With the mouse, on the page: click picks, a node drags, Ctrl/⌘ toggles, Shift takes a run, a
  double-click on the outline adds a node, Delete takes it out.

### Still wrong after step 1, and what became of it (23 Dec, his word: "fix any issue you saw previousl as well")

- Loose, damp and wash hard to tell apart when dry; the sand smooth in the distance; the hard ragged edge of the wet shine; wrack
  evenly scattered; grass through a patch; Low showing no patches; Medium without its ripples and wrack line; the order of patches in
  Layers taking effect late: **each worked on in step 2**; what is left of them is under "Still wrong" below.
- From 150 m the diagonal streaks still show on ground that is not beach (`ghash`): left, his call.

### Not checked

The full game (main.ts is wired and type-checks, never run); the editor's own panel and tool by mouse in the game; night;
other beaches than Labadi; sand under the water (still one flat colour: agreed with the sea session first); any timing.

### TypeScript left, and why

`sandMap.ts` and `client.ts` (texture uploads, worker messages), `sandGlsl.ts` (shader text), `settings.ts` (the records and a
table of 9 to 32 kinds packed when one changes), the editor's module and panels (UI). The map itself is Rust.

### Perf: the beach's sand and its patches

    Scales with: pixels of sand on the screen (one scan read a pixel, two where kinds meet; one more for the look into the
                 prints near the feet, one for weed where it lies); patches only in the worker's map, at most 255
    Per preset, on trial (settings.ts SHORE_TRIAL): low 0 / 0, medium 1 / 8 m, high 2 / 14 m, ultra 2 / 22 m
    Live: 0 / 0 on all four, no shader code, no worker, today's texture
    Draws: none added. Download with it on: 26 KB of wasm; the ground's normals 4.55 MB in place of today's
    Not measured: everything timed, before and after (Kobina: no benchmarks until he says)

### For later

- The existing ground scans' normals are lit back to front north to south (their green channel): all the city's ground.
- `ghash` city-wide, above.

## Depth in the sand (Kobina, 23 Dec 2026: "I hope we're doing POM to give the shore sand the depth look it deserves")

It was not: step 1 read the scan twice and moved it once. Now it is real parallax occlusion mapping: a march down through the
sand, up to 4 steps on Medium, 10 on High, 18 on Ultra (`Quality.sandRelief`, none on Low), with a last step between the two reads that
cross. The scans' own slopes give the depths: 4.1 cm in the trodden sand, 3.3 in the loose, 0.8 in the crust. Prints, ruts and
hooves are in the same march, and their walls shade themselves from the sun on High and Ultra. It fades out by 8 m (Medium), 10, 14.

## Step 2: who touches the sand

- **One record** (`wasm/accra-touch`, 32 bytes: where, when, which way, what, whose, how hard, how far): a shoe, bare foot, hoof, cloven
  hoof, paw, claw, wheel, or a thing dropped. Written by the physics (`accra-phys/src/touch.rs`: the player, ragdolls that walk, every wheel),
  the street (`accra-sim/src/touch.rs`: walkers' drawn feet) and the animals (`accra-animals/src/touch.rs`), in their own workers, only within the
  window the camera sets; no window, one compare a step. Each hands its list straight to the shore's worker, never through the page.
- **A foot marks where the drawn foot stands**: the checks compare the mark with the drawn sole (0.0 mm and 0.0 degrees for the player,
  333 of the street's stands with 6 unmarked).
- **On trial**: Low the player's own marks alone; Medium 24 marks a list, High 64, Ultra 128, and 10 to 30 m round the camera for the rest.

## Step 3: the sand map, tracks and print shapes

- **The map** (`src/render/shore/sandWindow.ts`): how deep, the pushed-up rim, turned sand, and when it was last wet, in squares round the
  camera that move by eighths: Medium one of 15 m (1.5 cm a texel), High 5, 15 and 51 m (from half a centimetre), Ultra 4, 10, 26 and 82 m.
  Each mark is drawn once, from a picture of a real sole, hoof, paw or tyre's shape (`tools/shore/printbake.py` -> `prints.bin`), and kept in
  Rust (`accra-shore/src/prints.rs`) so that coming back finds it again. They fade over about 15 minutes.
- **Track**, **Print shape**, **Wrack line**: objects of the editor (`src/editor/modules/shoreLines.tsx`), drawn, picked, reshaped, broken apart,
  merged, copied, hidden, deleted, saved. A wrack line is weed, shells and the city's own rubbish (`src/render/shore/strewn.ts`).

## Step 4: the wash, pools, splashes, ripples, rain

- **The wash** (`accra-shore/src/wash.rs`, `src/render/shore/washRibbon.ts`) reads the sea's block: it takes prints away as it runs over them, wets
  the sand, leaves lace of foam that goes in 15 to 20 s, and a pool in a fresh print for about half a minute. With no sea it runs a stand-in.
- **Splashes** (`accra-shore/src/splash.rs`, `src/render/shore/splash.ts`): drops from a seed and the clock, crowns, rings, spray, dark spots on dry sand;
  sized by speed, mass and width; what comes out of the water drips. **Splash point** is an object (`src/editor/modules/splashPoints.tsx`).
- **Rain**: pits the wet sand, rings the film, splashes round the camera.
- **Ripples on the water** (`src/render/shore/ripples.ts`, `ripples.wgsl`): a height field on the sea's own WebGPU device round the camera, 26 m (High) and
  32 m (Ultra), pushed by whoever wades and whatever falls in, slowed by the real depth; asleep 6 s after the last. Medium and Low: ring quads.
- **Under the shallow water** the sand has its kinds, its patches and wave ripples 17 cm apart (`uSdW`, `sdSub` in `sandGlsl.ts`).
- **What falls in** (23 Dec): the physics tells of anything that goes down through the sea's level (`touch_sea`); a car let fall from
  4 m in the native check: once, 1,300 kg at 9.1 m/s.

## Step 5: floating, holes, flooding

- **`accra-shore/src/boats.rs`**: each canoe with something about her (a hole, a load, water in her, an engine gone) as 28 slices of the very hull
  that is drawn. Water comes in by each hole's size and how far under it lies, over the side once that is under; it lies level in
  her and runs to the low side; the wood's own lift, less for age and damage, against engine, load and water says whether she floats,
  wallows or goes down. No chance in it anywhere.
- **What the tests say** (6 of them): sound, she floats exactly as drawn; a 10 cm hole lets in 6.8 litres a second and a bucket (12) beats
  it; a 40 cm one 68. With that one: empty she wallows 9 cm lower; with 400 kg 33 cm; the same soaked with age 55 cm; 2.5 t of load goes
  down in about two minutes. (The report's sketch had 110 to 170 litres for the same hole and four and a half minutes for the same load: a rougher hull.)
- **Drawn** (`src/render/shore/boats.ts`): the hole cut out of her sides in her own program, a ragged raw edge or boards over it, the water standing in her
  with foam where it pours, water spouting in, the sea drawn in her again once she is under; her shadow, flags and picking go with her.
- **Hull hole** is an object filed under its boat (`src/editor/modules/hullHoles.tsx`): clicked on the hull, dragged along it, sized, boarded up, copied, hidden,
  deleted. **Boat** is a section of a canoe's Properties: load, age, engine, water in her, baling, and how she is now.
- **What holes a boat**: one call for a crash, a rock, a bullet, a blow (`Floods.strike`). **Nothing in the game calls it yet**: there are no guns, and placed
  boats have no body in the physics to run into.

## Added while waiting for the shared lock (23 Dec, after 04:00)

- **Inspect** for the shore's rows (`src/editor/shoreInspect.ts`): a sand patch, wrack line, track or splash point alone, the rest of what is laid on the beach out of the
  picture for the while; a sand kind by its nearest patch; a hull hole seen square on. Print shapes have none: a shape is seen through a track that uses it.
- **Rust in place of TypeScript**: what is laid on the ripples (`laid.rs`), a hole's edges and the water in a boat in the layout that is drawn (`boats.rs`).
- **The coconut husk** is a shape of its own now (18 sides, torn rim, brown fibre inside): it was an eight-sided white bowl.
- **A splash's crown** is higher ahead of what threw it, broken in one or two places, its lip in fingers: it was an even bowl.
- `tools/shore/boatcheck.ts`, `linecheck.ts`: the editor's checks for Boat, Hull hole, lines, prints and splash points.
- **Three slips with the shared rules**: native `cargo` tests and builds were run from about 03:36 to 03:50 while the sea session held the lock, which covers `cargo` too (4 jobs, `nice -n 15`); the shore's page stayed open in the pane while the sea session held the lock, up to 04:11 (how long is not known; closed when found, and the
  tab is left blank from now on); and `preview_start` had opened the whole game once, left at once (its front page now goes to the sand page).

## Finished, 23 Dec 2026, 05:13 to 06:50 (paused from 04:23 on Kobina's word, taken up again under "do all the steps don't wait for me")

Everything on the page (`tools/shore/{ring,trackshots,rest,boatshots,splashshots,shots}.ts`), High, Medium, Ultra and Low one after another; the GL error
was 0 on every ring. The full game was not opened.

### Put right

- **One word for how wet the sand is.** The sand map's squares disagreed on it, which drew straight steps where they meet. The line the waves mostly
  come up to now always holds (it goes up and down with the tide), and what the map knows goes on top.
- **Two straight edges in the wet sand** (High). Past about 15 m the sand's window hands over to a rule by height alone, which said much less wet than the window did: from a standing
  eye the shine ended in a ruled line. And the ground's tiles outside the window knew only the tide, so the damp band stepped at the tile's edge, 33 m ahead. Now the rule has the last
  three waves' furthest places and how wet the sand is there yet (`wasm/accra-shore/src/runs.rs`, `uSwC`, `uSwH`, `uSwV`), and every tile of the ground has it. The step at the tile's edge
  was looked for on all four presets after the last change.
- **`src/editor/beachRows.ts`**: an editor module that is not loaded has nothing laid (it threw with the sand's module alone, on the test page; the game loads them all).
- **Splashes** stand on the water as it is drawn: the waves' height on High and Ultra, the plain sheet's on Medium and Low, which lies 36 cm over the
  tide (their rings lay under it). They are drawn after the sea is laid on, not before it.
- **Ruts and hoof prints**: overlapping stretches of tread no longer dig deeper where they meet; a print seen from above is its own shape, not its picture's
  square; a print goes softly at its picture's edge. Medium's single square fades out between 6 and 12 m up, where it left one lone dash of a rut.
- **Weed**: torn scraps on Low, where it was dark blobs. In a weed patch on the other presets, more loose clumps and more broken lines: a patch of some 10 m
  could fall between two tide lines and lie bare, and a whole beach of it was ruled like a map from 60 m up.
- **Boats**: water pours through a hole as a torn fall with foam at its foot, not a glassy pipe; the plugs are sawn boards; the water inside is no longer painted
  over by the sea. **A click or a blow finds her where the waves hold her**: it looked where she would lie on a flat sea and missed her side on a swell, and it
  took the air over her for her side (`boats.ts hit(at, drawn)`).
- **A clock that stands** (paused, or a picture drawn twice) made a holed boat's flow nothing over nothing, for good (`boats.rs`, with a test).

### Seen

- Sand: nine kinds dry and wet at the feet and near; loose, damp and wash are three different sands when dry (deep soft pits; flat with pores; smooth with drag
  lines). Weed and litter from the eye to 150 m. Low sun, noon and night. A patch carried on under the wash.
- Prints and ruts from 3, 6, 14 and 25 m, at the eye, along them and at a slant; horse and dog; the wash taking prints (there at first, gone after the second
  sheet); prints set to go in 0.6 minutes gone at 40 s.
- Walking, running and driving through the shallows (5, 18 and 57 splashes), a big drop, rings, spray, foam behind the wheels.
- Boats: a crash, a rock, a bullet and an axe; taking on water, wallowing, going down, on the bottom; from inside and outside.

### Checked

- On the page: `sandcheck` 48 checks, `linecheck` 26 (wrack), 38 (track and print shape), 8 (splash point), run again after the last change; `boatcheck` 19, run before it (the boats' code has
  not moved since). 0 failed in each. `sandcheck` and `linecheck` want the bare page (`?hold=1&ui=0`): with the waves and animals on, its "same picture" checks cannot hold. (`linecheck` looked for a copied
  print shape by an id it no longer has: the check was put right, not the editor.)
- By mouse on the page: the Canoe pane, all of it (put in, go to, crash by a click, board up, bale, mend, take away).
- `npx tsc` over the whole project: clean, after the last change.
- `runs.rs` against the TypeScript it replaced, on 494 recorded blocks of the sea: the same to 1e-16. Its rule for which columns count was then changed on purpose (it now tells the beach's state
  from further off too), so that comparison is of the version before.
- Native: `accra-shore` 22 tests, `accra-touch` 9; the street's `touchcheck`; `simcheck` (none stuck), `ridecheck` OK, `gaitcheck`; `barwalk` 474 of 477, the same three at the Net
  Loft as in the beaches session's own log (its test cuts a corner there).

### Still wrong

- Where a foot crosses a rut, its shallower print stands up in it as a small pale pad.
- Close up the walls of prints in dry sand are slightly toothed. A rut's end stops fairly short.
- Just after a wave, at a low sun, the top edge of the wet sand is a crisp dark rim in scallops of much the same size (High, 12 m up).
- Low: the sand the waves run over is no darker than dry sand.
- Soaked sand on the slope catches the sun as bright lines from straight above.
- A wrack line that crosses a patch's edge: that edge steps at 25 cm under it. Past about 128 m a thin line cannot be told.
- A small weed patch can still show little. The Wrack line is the tool for weed in one place.
- Low: a big drop makes a ring and a small puff, no crown (by design); the sand with weed on it has flat prints.
- A track is not laid again when the ground under it is sculpted. Merged outlines have no "break apart".
- The first pictures after loading are greener than the later ones.

### The sea's, seen on this page (told to the sea session)

- Foam is drawn over the flat parts of whatever stands in the wash: a car's boot lid and back window, a person's shoulders. `composite.ts`: between the sea's level and
  the top of the swash only a steep surface counts as standing (`stands`, `steepAt`), so a level one takes the film.
- A dark soft band between the wash's grey film and the pale turquoise, from 7 to 12 m up (at the eye it reads right), and one wedge of bare sand there as the next wave arrives
  (`sh_top_2`, `sh_top_5`); the pale, dry-looking bed and the foam in 4 m blocks of before are gone. A hard straight edge in an arriving sheet's foam; the near face of a breaking wave
  see-through with a hard edge; stair steps in the foam's edge on Medium and Low; the foam's
  lace stops at a straight edge across the beach where the block's columns end, 81 m ahead of the camera (plain on High and Ultra from 12 m up).

### Not checked

- The full game (checked since, see "In the full game" below); any timing; beaches other than Labadi; the street's people on the page (native check only); the editor in the game
  by mouse.
- By mouse on the page: Ctrl/⌘ and Shift on a line's nodes, a print shape's settings, Clear prints, a track's maker, Inspect.
- Coming to a beach from far off on a fresh load: until the camera has been near, the wet band goes by the tide alone.
- A horse or dog in the water, hens' prints, the new husk, pools in fresh prints on Medium and Ultra, grass under a patch.

## In the full game, 23 Dec 2026, 10:06 to 11:00 (Kobina: "Check it in game")

(The shots named in this log, `docs/screens/look/shore/` and `shoregame/`, were deleted on 23 Dec on Kobina's word; `shoregame-views.js` beside them takes the game's again.)

`tools/look/run.html?game=1&bm=labadi-beach` on :5271, the shore and the sea's `surf` switched on through the address only (`qset`); **still 0 in the live game**. All four presets: a ring of 15 views from
the eye to 150 m up, prints in dry and washed sand, a car through the wash, a weed line, three canoes (two holed), a drop in the water; High and Ultra also rain, low sun and night. Nothing timed.

### Put right

- **The city did not come up at all** (0 buildings, drawn roads): `src/wasm/pkg` was older than `accra-ground`, `k.beach is not a function`. Rebuilt. Any new export in `accra-ground` needs accra-gen built too.
- **Four faults that were in the live game too, with the shore off:**
  - the `grass-ground` shader did not compile (no `SEA_BED`): `src/render/grass.ts`;
  - `vegetation.ts` set GL's unpack state behind three's back, so three skipped a call it needed and the next narrow upload was refused (here: the weed line gone after a while on Medium). It goes
    through `renderer.state` now, and the sand map's table is 8 texels a row, right under any alignment;
  - **a car's tyres left no marks in the grass**: `grassWear.ts` gave three one range over several rows of a one-byte map; three counts four to a texel and sends one row a range, so GL refused every
    one. A range a row now, the whole 64 kB past 16 rows. Seen on the grass by the Labadi road, with the shore off;
  - canoes black in the game's own pictures on Low and Medium (`kit/material.ts`: the alpha mark only where a later pass reads it).
- Sand planed by the wave that really ran, not by a rule; the damp edge follows it (`runs.rs`, `washRibbon.ts`, `sandWindow.ts`, `sandGlsl.ts`).
- Splashes glowed at night (`splash.ts`, `uWhite`). Canoes sat 36 cm too deep on Low and Medium with the new sea on (`buoyLift`, `hull.rs`, `floats.ts`).
- Low and Medium's sea (`plainSurf.ts`, the sea session's file): a solid white sheet of foam is lace now, its stepped edge and the rows of dashes by the eye are gone, the wash's front is uneven. (Two more
  reads of the coast field, only where a wave is on the sand; not timed.) Low's weed is finer.

### Still wrong

- High with waves: shot again on 24 Dec, below.
- **The waves reach the tables at Labadi**: at a tide of +0.34 m (of 0.5) they run 19 m up the sand on High and 22 m on Ultra; the front tables stand at 12 to 13 m. Kobina's call: less run-up there, or the
  front rows moved back.
- Medium: people far out in thick foam are cut off, their shadow lying on the foam. Dust from the tyres hangs over the wash as an orange haze. A rut on dry sand far from the player is a flat dark strip.
- What was already listed above under "Still wrong" is as it was.
- One "Mismatch between texture format and sampler type" a load, only where the GPU sea runs with `surf` on (told to the sea session).
- Not the shore's: canoes in the live game on Low and Medium (`surf` 0) sit 36 cm deep; blood is bright red at night; walkers' shadows are hard-edged on High beside the umbrellas' soft ones.

### Not checked

Any timing. Other beaches than Labadi. The editor's shore tools in the game by mouse. Horses and dogs in the water.

## High with the new wave, 24 Dec 2026, 03:45 to 04:12 (Kobina: "take the lock and finish your work")

Same page and views as above, `q=high`, `surf` 2, `hulls` 8, `wakes` and `wakeSpray` 0. Three whole sets of 41 pictures, every one looked at; the third is on the code as it is now. 0 programs that do not link.
**Still 0 in the live game, nothing timed.**

### Put right

- **The canoes were not drawn on High** (only their flags): the sea session's `aWave` took the program to 17 vertex attributes of 16. `aHole` is gone, the boat's row is packed in `aLean.w` (share + 2 x row): `kit/material.ts`,
  `shore/boats.ts`. 16 of 16 are used: one more there will not link.
- People in the wash looked pale behind a car: its tyres' slide dust hung over the water. No dust from sand the waves have washed (`main.ts` `soilAt`, `game/tyres.ts`).
- Thrown water looked like cotton balls close by and white petals from afar: longer, torn clumps, and past the distance where drops are finer than a pixel the picture of torn water the boats' spray has (`splash.ts`,
  `boatSpray.ts` `torn`, one for both, 1.4 MB with its smaller copies).
- **Foam and wet sand ended in ruled lines after a hitch** (`washRibbon.ts`): when a frame took long just as a wave turned, nobody saw how high it had come, and the next step soaked and laid foam from its lower edge only. After a
  step of a quarter of a second or more both go up to the wave's own high mark; both sides of the foam are ragged; a new wave eats into old lace by a noise. Read back from the window's texture and seen in 5 low-sun shots.

### Still wrong, the shore's

- **The highest waves still come to the front tables**: most turn at 9 to 12 m, the highest seen left the sand planed to 14 m (19 before the new wave); the tables stand at 12 to 13 m. Kobina's call, as before.
- A car's rut is crisp and dead straight, starts in a square end where the car was put down, and has a step in its brightness where two squares of the window meet. A straight step about a metre long in the wet shine, seen once from
  above (`wt_0`). Prints under standing water read as flat pads.

### The sea's (told to the sea session with pictures, kept in `docs/screens/look/shoregame/`)

A broken wave's foam runs up the sand as a streaked sheet with a straight cut end (`n_x_splash`, `w_eye_land`, `w_up30`); the film on the sand ends now and then in a straight line (`wf_0`, not in `wf_0off`); bluish dashes left on the damp
sand (`o_on0b`, not in `o_off0`); an unbroken wave from above is a short dark bar with cut ends (`w_up30`). To hide the sea in a test, redefine `enabled` on `gpuSea.pass`: `main.ts` sets it every frame.

### Not checked

Low, Medium and Ultra again after these changes (`washRibbon.ts` runs on Medium and Ultra too, `splash.ts` on all four; last seen 23 Dec). Low and Medium can be judged since 24 Dec, 05:02: the sea session has built the plain sheet's module. Ultra: Kobina, 24 Dec,
"Not now". **High is to be looked at again where the wash meets the sand**: after the run above the sea session gave the wash's edge lobes some metres wide and began its wave table 12 m up the beach, which
it says cures the ruled wash edge. The shore's code fits those changes on paper (types clean, `read.rs` untouched, the hull rows' size read from the module, no new vertex attribute); not seen drawn. Any timing. Other beaches. The boats' spray and wakes. The editor's shore tools by mouse.

## TypeScript left in steps 2 to 5, and why

- `src/shore/client.ts`, `touch.ts`, `prints.ts`, `splash.ts`, `boats.ts`, `lines.ts`, `settings.ts`: worker messages, records, and the tables of what a
  setting may be. `near.ts`: is there sand near, at most nine looks into the ground's class map, asked again each few metres.
- `src/shore/kernel.ts`: loads the Rust on the page itself (the boats, what goes into the ripples, and how far the waves came: `washRibbon.ts` hands it the sea's block, at most 32 times a second).
- `src/render/shore/sandWindow.ts`, `printMarks.ts`, `prints.ts`, `washRibbon.ts`, `sandMap.ts`: render targets, passes and uploads; the marks, the ribbon and the
  map come from Rust ready to draw.
- `src/render/shore/splash.ts`, `strewn.ts`, `beach.ts`, `sandGlsl.ts`: meshes, one copy into the instance buffer, and shader text.
- `src/render/shore/ripples.ts`: WebGPU calls. What is laid where was TypeScript until 23 Dec; now `accra-shore/src/laid.rs`.
- `src/render/shore/boats.ts`: finding the boats in the batches, and copying a matrix into its row. The edges of a hole and the water in her came as numbers that
  TypeScript took apart until 23 Dec; now they come in the layout that is drawn. `hit` and `spot` (a click on a hull) stay: they read the canoe's own outline, which
  is TypeScript (`src/render/kit/models.ts canoeSection`).
- The editor's modules and panels: UI.
- **None of these ports has been timed** (no timings until he says): the TypeScript they replace is gone, as the project's rule has it.

## Perf: steps 2 to 5

    Scales with: marks a step (capped by shorePrints), texels of the sand's window that a mark or the wash covers, drops in the air,
                 cells of the ripples' square, boats with something about them; never the city or the length of the session
    Per preset, on trial (src/shore/settings.ts SHORE_TRIAL):
      low     8 marks a list (the player's own), 128 drops, 16 ring quads, 2 boats; no sand window, no rain splashes, no strewn rubbish
      medium  24, one window of 1024 x 1024, 400 drops, 48 ring quads, 150 rain, 4 boats
      high    64, three windows, 1,500 drops, 96 rings (256 x 256 cells on the sea's device), 400 rain, 6 boats
      ultra   128, four windows, 4,000 drops, 192 rings (512 x 512 cells), 900 rain, 8 boats
    Live: 0 for every one of them on all four presets: no worker, no wasm, no pass, no draw, no shader code
    GPU memory with them on: 8 MB a window of sand (0, 1, 3, 4 of them), ripples 1.6 or 6.5 MB, splashes under 0.3 MB
    How far the waves came: one small call to Rust when the sea's block has moved on (32 a second at most); a few sums a pixel of beach sand, no texture read
    Asleep: the sand's window draws nothing with no mark and no wash in it; the ripples stop 6 s after the last thing went in
    Not measured: everything timed (Kobina: no benchmarks until he says). Counted only.

## Not done (so nobody looks for it)

- **Nothing in the game holes a boat yet.** `Floods.strike` is there for a crash, a rock, a bullet or a blow; there are no guns, and placed boats have no body to
  run into. The editor and the page can hole them.
- Boats stay where they are moored: a holed one does not drift, and none breaks in two.
- The canoes a fishing beach lays out by itself have no row of their own, so the Hull hole tool cannot hole them.
- Feet do not sink into the sand; the mark is made under them.
- Sounds (03, 4.8): they need recordings, and downloads need his yes.
- Low: animals and the street leave no marks, by design (the player's own only).
- The bar people of the beaches session's `bar.low` pack leave no marks on Low and Medium.
- No wake behind a long hull. Whoever wades beyond the wash's reach is taken to stand on an even slope, not on the real deeper bed.
- A rider's feet, and a horse handler's, mark the sand only while their horse is in view.

## Choices made for Kobina (his answers first, the rest mine; each a setting or a number in one place)

**Settings of an object, in Properties**

- A new wrack line, track or splash point starts with the last one's settings. A wrack line lies over sand patches, wavers and narrows to its ends.
  Its rubbish is the city's own litter pictures, about three in four plastic.
- The beach's own weed line, shells and ripples under the water each have a strength on the Beach sand row (1: as built).
- A track laid by hand stays; one the wash takes comes back in about ten minutes.
- Splash point: 2 m high, about every 6 s, on its own time (or with the surf), on the ground; a small blue drop marks it in the editor only.
- Boat: 400 kg aboard, 40% aged, engine on, dry, baling on or off by hand. Hull hole: 12 cm by default; its presets: bullet 1 cm, axe 14 cm, rock, crash.
  A new hole starts as the last one in that boat; at most 7 a boat, near ones run together. Holes are filed under their boat: they go, copy, hide and
  are deleted with her.
- A boat with open holes is already at her end state when the world loads; one holed later fills before your eyes.

**Numbers in the code (`src/shore/settings.ts`, `prints.rs`, `wash.rs`, `splash.rs`, `boats.rs`)**

- Prints: fade with a time of 6 minutes, gone at about 15. Dry ones are soft and a fifth larger than the foot, damp ones crisp. A foot goes 4.5 cm into trodden
  sand, 5.5 into loose, 4 into rippled when dry. The rim is at most 2 cm dry and 1.4 damp. A print's floor is darker: damp sand from below.
- Low: his character's feet as flat marks only; tyres keep the game's own tracks; hand-laid tracks flat within 24 m. Low's beach takes the other presets'
  sand colour in place of grey earth.
- The wash: the shine goes in seconds, the damp in about a minute and a half; water takes a print by its speed; no print is kept under more than 12 cm of
  water; foam lace goes in 15 to 20 s; a washed print holds a pool for about half a minute; rain pits come with the wet and go as it dries.
- Splashes: at most 128 / 400 / 1,500 / 4,000 drops, 0 / 2 / 6 / 12 crowns, 16 / 48 / 96 / 192 rings (Low to Ultra); rain splashes 0 / 150 / 400 / 900 within
  12 m, mostly ahead. Dripping: skin 8 s, cloth and fur 25 s, paint 5 s. What falls slower than 0.8 m/s makes none.
- Ripples: on 26 m (High) and 32 m (Ultra) round the camera, asleep 6 s after the last. Under the water the sand's own are 17 cm apart, from a hand's depth
  to about 1.5 m, in patches; hand-drawn sand patches show under the sea to 2 to 5 m.
- Boats: the nearest 2 / 4 / 6 / 8 worked each frame; a load keeps 70% of its weight under water; a bucket takes 12 litres a second.
- My own shader for the drops, not Salmon Run's (theirs is WGSL; the drops are drawn on every preset).
- Flooding lives in `accra-shore`, not `accra-phys`: the physics has no boats or water.

**Left for him to say**

- The city's own noise (`ghash`): faint diagonal streaks on ground that is not beach. Sound noise would move every grass border.
- The city's other ground scans have their light back to front north to south.
- Switching any of this on in the live game, and the timings before and after.

## For the commit (the beaches session makes it, on Kobina's word; as of all five steps, 23 Dec 2026)

**First part committed on 24 Dec 2026** (Kobina: "commit"), the pieces that build without other sessions' uncommitted work: `wasm/accra-touch`, `wasm/accra-shore` and its build
`src/wasm/shore`, `src/shore/`, `src/workers/shore.worker.ts`, `src/render/shore/` less `beach.ts`, `boats.ts` and `prints.ts`, `src/editor/localRing.ts`, `sands.py`, `tools/shore/printbake.py`,
this worklog; and in shared files the ten `Quality` fields (0 on every preset), the shore's rows of `worldEdits.ts`, the sand scans' credit, and three fixes: `grassWear.ts`, `vegetation.ts` (`onFar`), `tyres.ts`.
Nothing in the committed game calls the shore's code yet. `accra-shore` is not in the committed `build-wasm.mjs`: it compiles in the sea session's `wasm/accra-sea/src/read.rs`, which is not in git, so
from a clean checkout it does not build until the sea's crate is in.

**Second part, the same day** (Kobina: "commit your specific file"): every other file that is the shore's alone: `beach.ts`, `boats.ts`, `prints.ts`, the editor's sand, wrack, track, splash and hull tools
with their Inspect, the playground with its server, all of `tools/shore/`, and the marks' `src/touch.rs`
in `accra-phys`, `accra-sim` and `accra-animals` (nothing names them there yet; the two `examples/touchcheck.rs` wait for those crates' lines, or their tests would not build). Several import the sea session's uncommitted files (`src/sea`, `src/render/water/{floats,boatSpray,hullGlsl,plainSea,plainSurf,seaParts}.ts`,
`gpuocean/sea.ts`, `src/editor/inspect.tsx`), the animals' (`src/animals`) or lines of shared files that are not in, so **a clean checkout does not type-check until those are committed**; the game itself does not load them.

**Still uncommitted**: the shore's lines in files other sessions are changing too, which switch it on: `terrain.ts`, `grass.ts`, `main.ts`, the boats' files, the editor's `host.ts`, `accra.ts`, `sync.ts`, icons and
indexes, `docs/editor-paths.md`, `build-wasm.mjs`, the marks in the simulations' crates and workers with their builds. The lists below are the whole; what is named here as committed is done.

**Made here, whole files:**

- `docs/worklog/shore-session.md`, `pipeline/accra_pipeline/sands.py`, `playground/shore.html`, `tools/vite.shore.config.ts`, `tools/shore/` (all; `wrackbake.py` imports `tools/houses/refuse.py`
  as another session has it, uncommitted)
- `wasm/accra-shore/`, `wasm/accra-touch/` (their `target/` ignored), and the build `src/wasm/shore/`. `accra-shore` compiles in `wasm/accra-sea/src/read.rs` and
  `wasm/accra-grass/src/turf.rs`: the sea session's crate has to be in the same commit or before.
- `src/shore/` (all), `src/workers/shore.worker.ts`, `src/render/shore/` (all), `src/playground/{shore.tsx,shoreLife.ts,shoreSea.ts}`
- `src/editor/{localRing.ts,beachRows.ts,shoreInspect.ts}`, `src/editor/modules/{sand,shoreLines,splashPoints,hullHoles}.tsx`, `src/editor/panels/{sand.tsx,sandSettings.ts,shoreLines.tsx,shoreLineSettings.ts,splashPoints.tsx,hullHoles.tsx}`
- `wasm/accra-phys/src/touch.rs`, `wasm/accra-sim/src/touch.rs`, `wasm/accra-animals/src/touch.rs`, and an `examples/touchcheck.rs` in the first two

**Shared files with lines of mine among other sessions' (only these hunks are the shore's):**

- `src/render/terrain.ts`: everything under `SAND_*` or a `sand...` hook, the import of `./shore/sandGlsl`, `setSandMap()`, `splat0`, `f3` moved, the old under-water web (`uCaust`) taken
  out, one block inside the sea session's `SEA_BED`. `src/render/grass.ts`: no blades in a sand patch.
- `src/main.ts`: the lines naming `sand`, `beach`/`Beach`, `Touchers`, `floods`, `splashes`, `ripples`; `paintGround()`'s extra rows.
- `src/core/quality.ts` (the ten fields named at the top), `src/data/worldEdits.ts` (`sandPatches`, `sandKinds`, `wracks`, `tracks`, `printShapes`, `sandBeach`, `splashPoints`, `hullHoles`,
  `AssetPlace.boat`).
- Boats, in files the sea and other sessions also changed: `src/render/kit/{material,models}.ts` (`LEAN_*`, `KIT_HOLES`, `boatHoles`, `CANOE_LENGTH`), `src/render/{assetGeo,placedAssets}.ts` (`holed`, `boatHook`,
  `BoatBatch`), `src/workers/place.worker.ts` (`holed`), `src/render/flags/flags.ts` (`moved`), `src/main.ts` (`level:` given to Beach), `src/render/water/floats.ts` and `wasm/accra-sea/src/{hull,lib}.rs` (`place`), `src/editor/modules/placedAssets.tsx`,
  `src/editor/panels/asset.tsx`.
- Marks: `wasm/accra-phys` (Cargo.toml, `character.rs`, `vehicle.rs`, `lib.rs`), `wasm/accra-sim` (Cargo.toml, `lib.rs`, `ped.rs`), `wasm/accra-animals` (Cargo.toml, `lib.rs`, `riders.rs`, `tests.rs`), their
  locks and builds; `src/workers/{game,sim,animals}.worker.ts`, `src/game/{shared,game}.ts`, `src/npc/{layout,life}.ts`, `src/animals/{wire,animals}.ts` (the lines naming `touch`).
- `src/editor/{host,sync,accra,icons,pathCursor,toolAvailability}`, `src/editor/{modules,panels}/index.ts`, `src/editor/vendor/sculptor/{core/types.ts,modules/placement.ts,ui/Toolbar.tsx,ui/ToolOptions.tsx}`
- `src/playground/hub.ts`, `tools/build-wasm.mjs`, `.claude/launch.json`, `ATTRIBUTION.md`, `docs/editor-paths.md`, `docs/research/sea-shore/*` (with the sea session's)

- From the check in the full game: `src/render/grass.ts` (`SEA_BED: 0`), `src/render/grassWear.ts` (whole change), `src/render/vegetation.ts` (`onFar`: three `r.state.pixelStorei` and their comment),
  `src/render/water/plainSurf.ts` (named under "Put right"), `src/render/kit/material.ts` (`buoyLift`, `TONE_MAPPING`), `src/render/water/floats.ts`, `src/playground/surf.ts`, `src/main.ts` (`level`), and the builds
  `src/wasm/{pkg,sea}` with `wasm/accra-gen/Cargo.lock`.

- From the run on High, 24 Dec: `src/game/tyres.ts` (whole change: the `Soil` comment and `&& dusty >= 0`), `src/main.ts` (the import of `winU` and the last line of `soilAt`), `src/render/kit/material.ts`
  (`LEAN_PARS`, `LEAN_NORMAL`: a boat's row packed in `aLean.w`, `aHole` gone), `src/render/water/boatSpray.ts` (`torn` exported and kept: the sea session's file).

They belong together: terrain.ts and main.ts import the new files, so a commit with those hunks and without the files does not build.

**Stays out of git:** `public/textures/{ground_normal_sand.ktx2,prints.bin,wrack.bin}` (the whole folder is ignored; made again by `sands.py`, `printbake.py`, `wrackbake.py`; needed
only once their `Quality` fields are over 0), the scans the pipeline reads, `docs/screens/look/shore/`. Nothing of mine is staged.
