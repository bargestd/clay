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

## The five things, 24 Dec 2026, 21:30 to 23:55 (Kobina: "things in our plan I'm yet to see or experience fully")

His words and who does which: `docs/research/sea-shore/CONTRACT.md`, "five things he has not seen". All of it is on **one page, `playground/shore.html`** (:5403, the hub's Shore card), with no address settings. A group for
each, plus Time (pause, half, a quarter, a tenth). **Uncommitted, not timed, and 0 in the live game on all four presets.**

| | What is there | `Quality` field | Where |
|---|---|---|---|
| 1 Rain on what it lands on | Single spots that join, dark all over, a film, water in the hollows; beads that sit and run on boats, goods and cars; crowns where drops strike a thing and drips off its edges; dries again. By `Weather`'s two numbers | `rainWet` 0 to 2 | `src/render/rainWet.ts` (through `wetPatch`), `src/render/shore/rainOn.ts`, `thing.rs` |
| 2 Drop and lift | A coconut, stone, jerrycan, sack of coal or car: crown, jet, round drops that bend the scene, the water that domes and hangs off it as it is lifted, drips and their rings; the water round it moves | `shoreDrops` | `plunge.rs`, `pool.rs`, `src/render/shore/{plunge,pools}.ts` |
| 3 Canoe | Holes that can go under the waterline, by button or by a click with an axe, a rock or a bullet; how she is said in words; water seen pouring in and lying in her | `floodBodies` (as before) | `boats.rs`, `src/render/shore/boats.ts`, `src/shore/boats.ts` |
| 4 Boats under way | The sea session's boats and wakes; here a button to send one past, and the eye behind, above, beside or on the beach | the sea's | `src/playground/shoreFive.ts` |
| 5 Sand and water | The real sea on the new sand; feet and wheels stir up clouds of it that spread and thin in ten seconds; Low's sand gets wet too | `shoreCloud` | `src/render/shore/clouds.ts`, `sandWindow.ts`, `sandGlsl.ts` (`SAND_CLOUD`, `sandWashed`), `washRibbon.ts` (`WashReach`) |

Two choices of 23 Dec changed with it: near drops bend the scene, and there is a web as a thing leaves the water.

**Found and mended in the look check** (`docs/screens/look/five/`: `drops`, `rain`, `holes`, `boats`, `sand`.jpg)

- Low's sand never got wet: the same pale colour down to the water. It now has a dark, smooth, shining band as far up as the waves come (`sandWashed`, the same sum High uses past its window; two noise lookups a pixel, on the beach only).
- After the eye jumped along the beach the wet sand had a ruled step across it: the sea's block still lay at the old place. The guess is drawn again when the block moves on.
- Clouds of sand were clean discs, then hidden by the sea bed's colour under half a metre of water, then too pale on Medium.
- "From behind" looked at a jet ski from the front: her model's axis is not the canoe's. The way she goes now comes from the run (`sentAt`). "From the beach" showed an empty sea once she was past: the eye now turns with her.

- A boarded canoe could not be baled, and read "Wallowing, filled to the sea outside" with 39% in her: a bucket is now refused only once the sea comes over her sides, and she wallows only with an open hole
  under water (`boats.rs`, a test for it).
- "Hole her under the water" measured from the wave passing just then, so on a crest the hole came out dry. From her own waterline now: six of six leaked at 14 to 18 litres a second, four of four "just above it" stayed dry.
- The lagoon behind the beach took no rain rings, and on High and Ultra it was a bare dark bed: the page never laid its water. Rings on it now on Medium and High (`setRain`, by the page's own clock), and gpuocean's inland
  water is laid the first time the eye is up or far enough back to see it (`src/playground/shoreSea.ts`, `shore.tsx`; page only). From above its edge is straight-sided with a pale rim: the inland water's own look.
- On Low and Medium a line of sea came and went along the planks inside a dry canoe. The page's fault, found by the sea session: she was drawn by the shore's clock and cut out of the sea by the sea's own, so the two rocked
  out of step once the page had stuttered or been in the background (the shore's clock runs on through a stutter, the sea's takes at most 0.1 s of it). All that floats has the one clock now, as in the game (`src/playground/shoreSea.ts`). Looked at from inside her, whole: Medium 6 frames over 9 s and once from above, Low 4 frames, High 3; holed and filling on High and Medium.

**Still wrong or not looked at**

- Not looked at: any of it in the full game; the sea's side at night. (Ultra has been since: next section.)
- Drops: a thin jet is dull; a sack's loose coal comes up with it. A car's rims are too pale. Rain: beads on a car only within a couple of metres; streams down steep sides not looked at close up.
- Canoe: no chips of wood fly; rain gathering in her was not looked at (a bullet's hole is too small to see from the page's views; it lets in under a tenth of a litre a second).
- Sand and water: ruts look flat from far off and start square; prints under standing water are flat; on Low and Medium the shallows are so clear that shoes look nearly dry standing in them (the sea session's sheet).
- **The game's player and his car have no shadow**, on dry sand too, so he looks a little afloat; the horse, the canoe and dropped things have theirs. Nothing in `src/game` draws one (`src/game/draw.ts`; the street's people
  have theirs from `src/npc/materials.ts` `castMaterial`). Not the shore's to mend: read in the code and seen on this page, not looked at in the full game.
- Nobody is on the jet ski or in the canoe (people come from Adam alone). At Labadi the waves still reach the front tables.

**TypeScript in it, and why**: `plunge.ts`, `pools.ts`, `rainOn.ts`, `clouds.ts`, `rainWet.ts` are shader text, GPU buffers and one copy out of the wasm; `clock.ts` holds the page's time; `shoreFive.ts`, `shoreThings.ts` are the
page's buttons and its loading of models. `WashReach` hands the sea's block to Rust and three uniforms back. What is thrown, falls, floats, strikes and is stirred up is worked out in `accra-shore` (35 tests pass).

    Perf: the five things
    Scales with: drops in the air, things in the water, clouds spreading (each capped by its field), pixels of wet ground; never the city
    Per preset, on trial (SHORE_TRIAL): shoreCloud 12 / 32 / 64 / 96, shoreDrops 150 / 400 / 900 / 1,400, rainWet 1 / 1 / 2 / 2. Live: 0, 0, 0, 0
    accra_shore_bg.wasm 247 KB, loaded only with one of the shore's fields on
    Not measured: everything timed (Kobina: no benchmarks until he says)

## The five looked at from the buttons, 24 Dec 23:45 to 25 Dec 2026, 00:25 (the main session's list of faults, in CONTRACT.md)

On the page only, all four presets. **Uncommitted, not timed, 0 in the live game.** Before beside after: `docs/screens/look/five/mended.jpg`.

| Fault | Cause | Now |
|---|---|---|
| A holed canoe taken away left the water that was in her standing in the sea | `Floods.frame` returned early with no boat left and never hid its sheets (`src/render/shore/boats.ts`) | Nothing left, on all four |
| "Close to the water" left the waves at 10 cm | Nothing put them back | They go back to what they were on leaving the drop views, unless the slider was moved; a line under Time says so |
| Wet concrete and road blue under a grey sky; wet sand white from the air | The environment is made once from the clear sky, and the sun kept its image in wet things | Under the rain's cloud (`uRainAt.w`) the light from all round and what is mirrored go to the haze's grey, and the sun's image goes (`GREY` in `rainWet.ts`). Lamps keep theirs |
| Puddles flat pale cut-outs, no rings | One flat colour, a hard threshold | Soft dark margin, depth, the cloud's own dark and pale, rings, and on High and Ultra what stands about mirrored (`src/render/poolMirror.ts`) |
| No beads on the canoe | Too small and too faint at that range | Beads and runs on her side, on all four |
| Sand soaked for a quarter of an hour dark and dull | It shone only where water stood | A film over all of it but its ridges, broken by its grain, coming on from 90 to 420 s of rain and gone when the rain stops (`kH` in `sandGlsl.ts`) |
| Shoes dry, on the water | The sea was drawn under whatever stands in it | Where the wash stands on a leg, a wheel or a hoof is worked out in Rust (`wade.rs`) and given to the sea's pass; High and Ultra |
| "Drop it" facing inland; "Walk through the wash" with nothing to see | | The eye turns to the water; the page says he is coming, and goes to him only once he stands there |

**Still wrong**

- Low: sand soaked by rain stays dull close to (its shine shows only at a low angle). Low and Medium: no mirrored things in puddles, by design, and shoes are only a little tinted in the water.
- His shoes and trousers do not turn darker when wet: that is Adam's (`src/human/wet.ts`), not to be imitated here.
- The rain's 44 m curtain draws a hard curved line across the beach (the sea session's; told).
- Low in the rain, from 30 m up: a brown curved band in the ground; faint in the dry too.
- Once, right after the waves were brought down from 0.8 m, a dying crest stood as a hard edge at the lower right of "Close to the water"; not seen again.

**To join to the game when it is switched on**: `src/main.ts` needs two lines, `mirrorPools(composer, camera)` and the `Waders` as `wade()` in `src/playground/shore.tsx` has it. Not done: another session has that file open.

    Perf: the faults mended
    Scales with: pixels of wet ground and of standing water within 50 m; who is in the water (4 at most); never the city
    Per preset, on trial: rainWet 1 / 1 / 2 / 2 (the mirror pass from 2), waders High and Ultra. Live: 0, 0, 0, 0
    The film on wet sand: no texture read, some ten sums a pixel of beach sand, only in programs with rainWet over 0
    accra_shore_bg.wasm 249 KB (was 247)
    Not measured: everything timed (Kobina: no benchmarks until he says). Counted only.

## Three rain faults, 25 Dec 2026, 00:58 to 01:50 (the main session's second look, in CONTRACT.md)

On the page only: nothing in the live game changed, nothing committed, nothing timed. Pictures `docs/screens/look/shore/again2-*`, `again3-*`, `again4-*`, `again5-*` to `again7-*`, `lap*`, `hlap*`, `ulap*`, the sheets `docs/screens/look/five/mended2.jpg` and `mended3.jpg`.

| Fault | What it was | What was done |
|---|---|---|
| Brown patches with hard edges on the sand the waves have wet | Not the pools: where thin water stood, the shine was set to 1.0 inside a rain film that shines at 1.9, so standing water was duller than the wet sand round it | Standing water shines no less than the film (`sandGlsl.ts`, `kM`, `kG`); no pools and no rim on what the waves wet: there the water runs off (`sdRun`, `rwRuns` on Low) |
| Puddles read as dark stains from 30 m, and on Low from eye level | A puddle's depth and its soaked rim were darkened alike at every distance | The darkening is about half what it was and gone some 10 m off (`rwNear` in `rainWet.ts`, the same in `sandGlsl.ts`) |
| Sun glitter on wet sand under the cloud | The greying took the sky's blue, not the sun's own image | The sun's direct shine goes with the cloud, on lacquer too (`rainWet.ts` GREY) |
| Hard sun shadow under the horse in the rain | The shape laid on the ground is shared code, the shadow session's | They added `castSun` (`src/npc/materials.ts`, 1 = as before); `shore.tsx` sets it from `weather.sunShare` |
| Blocky edges in what a puddle mirrors | The ray's crossing was found by halves alone; at an outline the colour and the depth came from the one pixel on the line, which goes in steps | `poolMirror.ts`: the crossing by a straight line between the last two halves; over an outline four colours from inside it and three depths, with a wide fade |
| Found on the way: who stood on the wash was mirrored from the waist up | The pools alone were a mirror, the wave-wet sand beside them was not | In the rain that sand is one sheet of water and mirrors too, High and Ultra |
| Found on the way: the horse's image ended in a ruled line on the sand | The mirror stopped with the waves' wet, which ends within half a metre, while the rain's shine went on up the beach | It fades over some 8 m above that line (`sdMir` in `sandGlsl.ts`) |
| Found on the way: a pale tongue with a cut edge in the wet sand at "Wet edge", there for 25 s and more | The line the last waves came to, a metre wide, on sand the rain had soaked on both sides of it. Not the sand's window: it stayed with the window off | After some minutes of rain that line is up to 6 m softer (`sandWashed(up, blur)`), Medium, High and Ultra; dry sand and Low as before |
| Found on the way: one frame with a white bar under a splash | A streak of falling rain in front of the sand. The mirror could have drawn one too, so a thing that ends before the ray passes it now counts as passed (`in3` in `poolMirror.ts`) | |

**Looked at** after 18 minutes of rain at 60%, by the buttons: "The sea", "The jerrycans", "Oblique 30 m" and "Eye level" on all four; "The sand", "Close to the sand", "Earth, concrete, road", "All of her", "The jet ski", "The car", 25 m and
60 m up, "Wet edge", "Seaward", walking in the wash, and the horse beside the water on some of them. Dried on High and Medium: shadows and glitter come back (before the last two mends, which do nothing without rain). After those: "Eye level", "Wet edge" twice, "The sea", "Oblique 30 m" and "The jerrycans" on all four, the horse's lap past "The sea" on High and Ultra (the last mend: High only), and "Show today's sand" on High; no errors logged.

**Still not right:**

- The mirror, High and Ultra: a trace of stripes in the puddles right under the canoe and a line of dots along her mirrored bow, seen when enlarged. What is off the picture is not mirrored: her name fades out at the screen's edge.
- The mirror again: the horse's legs and tail stand in it with stepped edges, seen at full size. The ray's steps grow with its way, and a thin slanting thing falls between two of them. Finer steps would mend it and cost more looks a pixel: not done while nothing may be timed.
- The horse's underside is lit too pale in some poses, a flat grey patch with a hard edge under the belly. That is the animals' shading (`src/animals`), not looked into.
- Where the trodden sand meets what the waves have planed, the edge is still sharp, wet or dry.
- Dry, after a view button jumps far: for one wave a straight-edged wedge can lie on the sand, seen twice, once plainly. I took it for the sand window's guess (`sandWindow.ts` `wetted`); not proven, and the like of it in the rain was the waves' own line.
- Low: rain-soaked sand has little shine close to; no mirror on Low and Medium (as designed).
- The sea's: its own glints under the cloud; the rain curtain's hard line.
- Not looked at: night, heavier rain than 60%, the full game.

**The sand without the game's sea, 25 Dec** (found by the shadow session: `shore.html?wash=0` or `1` on High, the ground's shader failed): the stirred-up sand asked for the tide (`uTide`), which is declared only where the sea's bed is drawn
(`SEA_BED`). It takes the mean water there now (`SAND_CLOUD` in `sandGlsl.ts`). It would have broken the ground in the live game on any preset given the new sand without the new surf (`sandKinds` over 0, `surf` 0). No other use of it is unguarded. Looked at on High with `wash=0`, `1` and the default, and on Medium with `wash=0`: the sand draws, no shader errors (Low has no such code; Ultra not opened). Pictures `wash-*`.

**A boat view that would not let go, 25 Dec, 01:58** (found by the main session): with "From behind", "From the side", "From the beach" or "From above" on, `ride` put the eye back each frame and no view button moved it. `free` (called by every
sending of the eye: `look`, `eye`, `seeHer`) now ends the following too; `riding` marks `ride`'s own moves so that it does not end itself. Beside it: a boat view, or a canoe's view, that had to wait for its boat pulled the eye away from whatever was
pressed meanwhile; `sends` counts the sendings and only the last one counts. Page code only (`src/playground/shoreFive.ts`, `shore.tsx`), nothing of the game's. Tried on High by the page's buttons (`docs/screens/look/five/eyes.js`, sheet `eyes.jpg`):
33 views after each of 4 boat views, 132 of 132; the walker's three views after each, 12 of 12; "Walk through the wash" from a boat view and back; a view pressed while the boat or the canoe is still coming; each boat view goes on following, one after
another; a drag still lets go; no console errors. Not tried: "Drive through it" from a boat view (the same code as walking), the other presets.

**To join to the game when it is switched on**, added to the two lines above: `castSun.value = ...` beside `weather.overcastLight` in `src/main.ts`, as `shore.tsx` has it.

```
Perf: three rain faults
Scales with: pixels. The mirror: puddle pixels within 50 m, High and Ultra (rainWet 2)
Per pixel: at most 33 looks at the depth (was 31) and 4 at the half-size copy over an outline (was 1); wave-wet sand in the rain, and some 8 m above it, is now mirrored too, so more pixels do it. The rest is a few sums in shaders that ran already
No new pass, texture, memory, draw or download; nothing in Rust to add (shader code alone, and one number a frame)
Off (rainWet 0, the live game on all four presets): nothing
Not measured: everything. No timings until Kobina says so
```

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

**Third part, not committed** (the five things, 24 Dec, late; on Kobina's word only). New: `src/playground/{shoreFive,shoreThings}.ts`, `src/render/{rainWet,poolMirror}.ts`, `src/render/shore/{clouds,plunge,pools,rainOn,waders}.ts`, `src/shore/clock.ts`,
`wasm/accra-shore/src/{plunge,pool,thing,wade}.rs`. Changed, the shore's alone: `src/render/shore/{beach,boats,printMarks,prints,ripples,sandGlsl,sandWindow,splash,washRibbon}.ts`, `src/shore/{boats,client,settings}.ts`, `src/workers/shore.worker.ts`,
`src/playground/{shore.tsx,shoreLife.ts,shoreSea.ts,hub.ts}`, `src/editor/panels/hullHoles.tsx`, `wasm/accra-shore/src/{boats,lib,splash,touches}.rs`, `src/wasm/shore/*`, this worklog. Shared, only the shore's lines: `src/core/quality.ts` (`shoreDrops`,
`rainWet`, `shoreCloud`), `src/main.ts` (`rainFrame`, `setRainWet`), `src/render/{terrain,materials}.ts`, `src/render/kit/material.ts`. The page needs the sea session's uncommitted files too (`weather.ts`, `rain.ts`, `water/*`, `src/wasm/sea`): commit together.

**Second part, the same day** (Kobina: "commit your specific file"): every other file that is the shore's alone: `beach.ts`, `boats.ts`, `prints.ts`, the editor's sand, wrack, track, splash and hull tools
with their Inspect, the playground with its server, all of `tools/shore/`, and the marks' `src/touch.rs`
in `accra-phys`, `accra-sim` and `accra-animals` (nothing names them there yet; the two `examples/touchcheck.rs` wait for those crates' lines, or their tests would not build). Several import the sea session's uncommitted files (`src/sea`, `src/render/water/{floats,boatSpray,hullGlsl,plainSea,plainSurf,seaParts}.ts`,
`gpuocean/sea.ts`, `src/editor/inspect.tsx`), the animals' (`src/animals`) or lines of shared files that are not in, so **a clean checkout does not type-check until those are committed**; the game itself does not load them.

**Last part, the same day**: the shore's lines in the shared files (`terrain.ts` and what is mixed with the sea in `db7fcaef`, the rest in `8a28d2a5`), both committed by the beaches session.
**Nothing of the shore is left out of git**, and a clean checkout of main type-checks again. The lists below are kept as the record of which lines are the shore's; "uncommitted" in them is as it was on 23 Dec.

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

## Live (25 Dec 2026)

Kobina: "turn the new sea on as default for the game and commit". The main session switched the sea and the shore on together, all eighteen fields on all four presets (`src/core/quality.ts`; the `*_DESIGN` values of the
playground are the game's now), joined the last pieces to `main.ts` (`Waders`, the puddles' mirror, `castSun`), and looked at the full game at Labadi and Laboma. What only the full game showed, and what was done:

- **People stood to the chest in the sea at high tide.** The crowd is told the sea's level and does not go where the water is over 0.3 m deep (`ped.rs`; `examples/tidecheck.rs`: deepest 0.33 m, 1.36 without; with no sea told `crowdcheck` is unchanged).
- **Models white in the rain's haze** (`weather.ts`), **the soaked beach white as snow**: the wet shine of 1.9 gave back up to twice the sky at low angles (`rainWet.ts`, `specularF90` held to 1).
- **The foam's edge in dots and steps, square pale gaps in tracks**: what the wash left was copied from a wider square to a finer with the card's own smoothing, which mixes "never" with a time (`sandWindow.ts` `handDown`, `TAKEN_FS`).
- **Low: the wet sand's edge in steps** where an older wave had come higher (`sandGlsl.ts` `SAND_LOW`).
- **Tyre tracks ended square**: the game's own marks asked the 10 m ground classes how wet it is, dry in one cell and water in the next (`main.ts` `soilAt`, `tyres.ts` `lastMk`: eased over 1.5 m, on every ground).
- **Tyre tracks in dashes when frames are slow** (seen on Ultra in a hidden pane): a piece longer than 3 m was dropped as a car that had been moved; now 3 m and what it goes in 0.4 s (`tyres.ts`).
- **Under water all white, the far rocks cut out in flat blue**: the city's sea has its fog at 0.1 (`world.json`, set in October against gpuocean's own murk), the playground 1. The new water's fog runs from 0.6 to 1 by that setting, and the bed gets
  less of the day than what stands on it (`composite.ts`). His setting is as it was.
- "Sea extent" was told before there was ground (`shoreP`).

Looked at in the full game (`tools/look/run.html?game=1`), Labadi, each preset: along, back, out to sea and at the feet at eye level; 12, 25, 30, 60, 150 m up; straight down from 25, 60, 150 m; from the sea; the canoes; long rain from eight sides; high water in the evening;
wading; a car through the wash; night. High also: Laboma from nine sides, the open sea from 8 to 2,500 m, under water from nine. Ultra under water too.

Under water on Low and Medium the camera stays over the surface, as it did (`underwater` is High's and Ultra's); a man set down on the bed there stands in clear air over a dark, bare floor, the same with the old sea. Tyre tracks after
their last fix: High, Low and Ultra; not Medium.

Clouds and rain now take the flattened shadows of everyone in the street away too (`castSun`, set in `main.ts` with `rainWet`), as on the test page.

The player's own shadow (`gameShadows`, `docs/worklog/game-shadows-session.md`) is another session's work in some of the same files. It was in the pictures above and is not in this commit; `castSun` alone was taken from it.

Still open: no boat is under way in the live world (a run is drawn in the editor), so no wake is seen there yet; at high tide waves run about 14 m up at Labadi and the front tables stand at 12 to 13; clothes and shoes do not darken when wet (Adam's); (a horse's legs stepped in the wet sand's
mirror: "The faults that were left" below); nobody but the player and his car stirs the water by wading; one `GL_INVALID_OPERATION: glDrawArrays: Mismatch between texture format and sampler type` a page load on High, cause not looked for (not seen since: the same part). Four heavy page loads in one tab run it out of wasm memory (models then lack their
textures): a fresh tab for each preset.

TypeScript left in what was touched: handing the game's numbers to the workers and shaders (`main.ts`, `live.ts`, `life.ts`, `game.ts` `where`), GL calls and shader text. The tyres' marks (`tyres.ts`) are a small loop over at most sixteen vehicles that writes into three.js buffers, older than this work and not ported here.

```
Perf: the new sea and shore, live
Scales with: the preset's caps (quality.ts), pixels of water and sand
Frame, before -> after: NOT TIMED in the full game (Kobina has not taken it up). Known from the test page, sea alone, High, before the last 0.5 to 1.1 ms saved: beside the sea 6.8 -> 9.8 ms, from 30 m 8.0 -> 12.8 ms. Shore, rain and puddles never timed.
Per preset: surf 1/1/2/3 and the rest in quality.ts, a value of its own for each
Bench flight: not run
```

## The wash's edge on Low and Medium (25 Dec 2026)

Asked: the wet edge of the wash was drawn in steps on Low and had a hard straight edge on Medium. Neither preset to be made dearer. Then, from the riding session: a body falling in a few centimetres of water stood in a crown over a metre high.

**Causes and fixes**

- **Steps, Low and Medium.** The card mixes a texture's four texels by 1/256ths, which over a cell of the coast field is about 6 cm; all the wash does within a stride hung on that, so its edge was a stair of straight bands. The four texels are now
  read and mixed exactly near the waterline, by the sheet (`plainSurf.ts`) and by the ground (`terrain.ts`).
- **A brown strip between the wet sand's shine and the water, Low and Medium.** The flat sheet lies 0.36 m over the sand, so a low eye saw some metres of dull sea bed past its edge. It keeps its shine there now (`sandGlsl.ts`, `sdSub`).
- **A ruled line with a sharp corner, worst on Medium.** Each time the eye goes an eighth of the widest square (1.92 m on Medium) a strip of it is cleared and filled with a guess of how far water came; the guess met the kept record in a straight cut.
  The kept record's wet and foam are now carried on over the join and give way to the guess in patches (`sandWindow.ts` `JOIN_FS`, `joined`). High and Ultra had it too, farther off.
- **A body in shallow water** (`splash.rs` `hit`): the crown's height and the drops are held by the depth for what is much wider than the water is deep. 75 kg at 6 m/s in 6 cm: a crown of about 0.45 m where it was 1.29 m. In deep water, and for feet
  and hooves, as before.

**Looked at.** The full game at Labadi: along the edge and out to sea at eye level, 3 m straight down and 25 m up, six moments each, on Low, Medium, High and Ultra; a walk along the edge on Low, Medium and High. The steps and the brown strip are gone. The
window's own record was read back before and after on Medium (in one page load) and High: no straight cut is left in it.
The main session went through the game's shots and passed them; the fainter edge below was found after that, in the same shots with the contrast raised.

**Not looked at.** The walk on Ultra; the body's splash in shallow water, which has only its Rust test; night and rain with these changes.

**Still wrong**

- **A fainter edge was left on Medium**, about 4.5 m from the eye, where the sand stopped asking the window what is wet and went by one number for the whole beach. Mended the same evening: the next part.
- A strip newly come in was a guess of where the water had been. Now it is known: the next part.
- From before: the legs and tail of a horse stepped in the wet sand's mirror; faint stripes under the canoe in it; the line between trodden and planed sand along the last wave's reach is sharp; Low's wet sand shines little; Medium's sand is a little
  yellow for the first seconds; faint shoe prints with square corners in High's and Ultra's wet sand from 3 m. (All but the yellow worked on since: "The faults that were left" below.)

**TypeScript left, and why.** `sandWindow.ts` and `washRibbon.ts`: GL calls (two copies and a draw when the square moves) and shader text. The splash is Rust. `cargo test` of the crate: 39 passed; `tsc` clean.

```
Perf: the wash's edge, the window's join, the splash held by the depth
Scales with: pixels of the beach within some metres of the waterline; the join with how far the eye goes, one eighth of the widest square a time
Frame, before -> after: NOT TIMED (no timings until Kobina says so). By count:
  sheet (Low, Medium): +4 unfiltered reads a pixel from 9 m seaward to 4 m up the sand; less 1 to 2 ripple reads on dry sand and 2 foam reads on the wash's seaward part
  ground (all presets): +4 unfiltered reads within 30 m of the eye, 2 m seaward to 24 m up the sand; less one noise farther up
  join (Medium, High, Ultra): nothing while the eye is still; two copies of 512 kB and 65,536 texels drawn every 1.92 m (Medium), 6.4 m (High), about 10 m (Ultra)
  splash: fewer drops in shallow water, no new draw
Draws / programs: +1 program where there is a window, warmed at load; no draw more in a still frame
GPU memory: +1 MB on Medium, High and Ultra; none on Low
Module: accra_shore_bg.wasm 266,441 -> 266,514 bytes with the splash
Per preset: no new Quality field; follows surf and shoreSand (low 0, medium 1, high 3, ultra 4 squares)
Bench flight: not run
```

## How far the waves came, place by place (25 Dec 2026)

Asked ("Mend it"): the edge left in the sand about 4.5 m from the eye on Medium.

**Cause.** Near the eye the sand is as wet as the window recorded it; from 2.9 to 6.2 m out on Medium (farther on High and Ultra) it went by one set of numbers for the whole beach, a mean of the columns within 30 m. Waves do not run alike along a beach:
where one had run 2 m farther than the mean, the wet sand stopped in an arc round the eye. On Low, all of whose wash is those numbers, it was a step in the wet sand and an edge that had nothing to do with where the water had been.

**What was built**

- `wasm/accra-shore/src/runs.rs` `Along`: how wet the sand is, every quarter of a metre up the beach (6 m below the tide's waterline to 18 m above it, and it goes with the tide) at every column of the sea's block, 80 m to either side of the eye. Wetted and dried by the window's own
  rule (`washRibbon.ts` `WIPE_FS`): 1 under the film, the 1.15 m the sand drinks past it, less by a third in 30 s. The columns are handed along with the eye, the wet stays where it lies. With it a straight line along the shore at the eye, and for every metre
  of that how far off the shore lies and which column is there, so that a place is found in one read on a shore that bends.
- It lies in the coast field's texture, in 160 rows added before its own (`terrainMaps.ts` `REACH`): the ground's shader is at the 16 textures it may have, and reads that one anyway. Sent when the sea's block has moved on, 32 times a second at most, 42 kB.
- `sandGlsl.ts` `sandReach`: two reads. The sand past the window, and all of Low's wash, go by it, and by the old numbers only from about 60 m along, where it gives way over 20 m; in long rain as before.
- `sandWindow.ts` `KNOWN_FS`, `fill`: a strip or a square newly come onto is filled from the same record, no longer from a guess of the waves' high mark.

**Looked at.** The same moment as it was and as it is, contrast raised, no page, shader or GL error in any run:
the full game at Labadi on all four presets (along the shore, out to sea, 3 m straight down, 25 m up, three moments each; a walk along the water's edge); the shore's own page on all four, on Medium also set down 150 m along the beach, walked, with a low sun, at night, and
in rain just begun, two minutes old and ten. On Medium the dry tongue round the eye is gone; on Low the step in the wet sand and its ragged edge; on High and Ultra a dry or wet tongue 10 to 20 m off. Long rain looks as it did.

**Still wrong** (then; see the next part). Beyond about 60 to 80 m along the shore the one number for the whole beach still holds, giving way over 20 m; no edge was seen there. After a hitch the sand is a frame behind a climbing wave: a pale strip under the water's edge, about 0.3 m wide after 0.3 s at 1.5 m/s, gone
in a frame or two; in steps of 1/60 s only a few centimetres. Two of the game's shots (Low, Medium) show it 2 m wide. That fits the page standing still while its picture is taken, but it was not looked at in the game at a running frame rate. Not timed, and the terrain's texture count
was not counted again (none was added). Seen in the pictures as it was too, and left: on Medium a walker's shadow cut off straight at its far end from 3 m above; the older ones listed further up.

**TypeScript left, and why.** `washRibbon.ts`, `sandWindow.ts`: GL calls and shader text. `cargo test` of the crate: 43 passed, four of them new (each place its own reach on a shore bending either way, read back as the shader reads it: the wet ends within
0.3 m of where it should; the wet stays where it lies as the eye goes by; it dries, and a stretch unseen is filled; it goes down the beach with the tide and up again). `tsc` clean.

```
Perf: how far the waves came, place by place
Scales with: 128 columns (Low, Medium) or 160 (High, Ultra), whatever the city; in the shader with the pixels of beach the waves come near
Frame, before -> after: NOT TIMED (no timings until Kobina says so). By count:
  main thread: one call into wasm where there was one, 32 times a second at most, over 12,416 floats (Low, Medium) or 15,520 (High, Ultra), and one texSubImage2D of 42 kB
  ground, sand near the waves: +2 filtered reads a pixel; on Low less 2 noises and the old sums within 60 m, on the others less the old sums
  a strip newly come onto: a full-screen triangle in it where the ribbon's mesh was drawn
Draws: none more in a still frame. Programs: +1 where there is a window (KNOWN_FS), warmed at load
GPU memory: +132 kB (160 rows of 103 texels at 8 bytes in the coast field's texture, now 103 by 3600)
Module: accra_shore_bg.wasm 266,514 -> 277,571 bytes
Per preset: no new Quality field; there with shorePrints and the sea (all four), nothing sent without them
Bench flight: not run
```

## The faults that were left (25 Dec 2026)

Kobina, 25 Dec: "fix the remaining faults you listed". One by one, what it was and what was done:

- **A pale strip under a climbing wave after a hitch.** The sand was wetted from the waves of the frame before: `Beach.update` ran before the sea's own frame. The part that goes by the waves (`Beach.wash`: the reach, the window, the prints) is now called after it, in `main.ts` and on the shore's page. Same work, later in the frame.
- **Shadows cut off straight on a slope.** The street people's and dogs' shadows were laid level at their feet, so on any rise the uphill end lay under the ground; on the beach, where the sun is over the sea, that was nearly all of it. `wasm/accra-sim/src/tilt.rs` now gives each person near the eye the slope they stand on, as whole turns added to the two headings of their record (no room of its own, no byte more a snapshot), and `materials.ts` lays the shape and the patch along it. On roads it is the road's own height; off them the worker is asked for four heights once every 0.7 m walked, 96 heights a step at most. A quad's rider has the quad's climb.
- **The ruled line between trodden and planed sand.** Two kinds of sand were swapped in a quarter of the stretch where both are read. It takes all of it now, about a metre.
- **Low's wet sand shone little**: its roughness stopped at 0.22 and only began to fall where the sand was nearly soaked. Now 0.14, from half wet.
- **Square-cornered shoe prints a few metres off**: a print's picture that far away is four texels across, and what was left of it was cut to its square. A foot's print now fades inside a round as its picture gets coarse; tyres and hooves as they were.
- **The far shore.** Past the 80 m the reach map covers, Low's wet edge broke into teeth a metre or two long: a second, finer noise used only there, gone now (one noise read less a pixel). The two answers now meet over 8 m, 68 to 76 m off, and not over 20. (The soft dark lobes in the dry sand 60 to 75 m off are not from that: they lie in the same place in every picture, the damp's own patches, and are as they were.)
- **The horse's legs and tail stepped in the wet sand's mirror, stripes under the canoe.** Every pixel's ray took the same steps, and what is thinner than a step was met in one band of rows and missed in the next (`src/render/poolMirror.ts`). Each pixel's now begins at a place of its own; not a look more.
- **The mismatched texture on High**: not seen in any run on the shore's page now, before these changes or after, with a trap set for it. The full game was not looked at.

**Looked at.** The shore's page before and after, on Medium and High: along the wet edge, from 3 m, after a stutter, 60 to 110 m along the shore from 6 and 25 m up, the player walking (from behind, 3 and 6 m up), the horse and the canoe in rain. The strip, the ruled line, the boxes round the prints and the ruled patches under the canoe are gone.
**Not looked at when this was committed** (Kobina: "commit your specific files now"): Low and Ultra after the changes, so Low's shine and its far edge are not seen yet; the horse's mirror on High, which stood in water in the pictures taken; the people's shadows on a slope; the full game on any preset.

**Still wrong**

- (The yellow sand after loading: found and mended, next section.)
- The player's shadow that was seen cut off on Medium: whole in every picture taken now, before and after. Either it was one of the street people's, or it shows somewhere else.
- (The small pale patch in shallow water on Medium: most likely the stirred sand, next section.)
- New: on Medium, some 74 m along, the wave's water can end in a corner where it steps about 1.5 m up the sand. That is where two stretches of one wave meet: looked for in the sea's own sum over 200 m of shore and 100 s at three swells, the front never jumps, it turns by at most 20 cm in 25 cm there, and the shader's two waves are the sum's to the centimetre. As swash does; not changed.

**TypeScript left, and why.** `beach.ts`, `sandGlsl.ts`, `sandWindow.ts`, `materials.ts`, `driver.ts`: GL calls and shader text. `sim.worker.ts` `tilts`: at most 96 heights a step handed from the ground's sampler (one wasm module, `accra-ground`) to the simulation's (another), one call into wasm each; the choosing and the sums are Rust. `cargo test` of `accra-sim`: 12 passed, one of them new (the slope is read back as it was sent, whatever the heading). `tsc` clean.

```
Perf: the faults that were left
Scales with: people within 70 m of the eye, 24 of them asked a step; pixels of near sand
Frame, before -> after: NOT TIMED (no timings until Kobina says so). By count:
  main thread: nothing more (the same calls in another order); snapshot: not a byte more
  simulation's worker, a step (20 a second): an eighth of those on the roads, four height sums each; 96 heights of the ground at most, 0 while nobody off the roads moves
  the wet sand's mirror (High, Ultra): the same looks a pixel, a few sums more
  shapes and patches of people: about ten more sums a vertex, no fetch
  ground on Low past 60 m: one noise read less; on the others the same reads; a foot's print as it is pressed: a few sums a texel, once
Draws, programs, GPU memory: none more
Module: accra_sim_bg.wasm 758,278 -> 762,512 bytes
Per preset: no new Quality field; the people's by Quality.gameShadows' and the street's own shadows, nothing where those are off
Bench flight: not run
```

## What the full game showed (25 Dec 2026, evening)

After 13c5bb12 the full game was opened at Labadi on all four presets (along the wet edge, from 3 m, from 25 m up, far off from 25 and 6 m, three people from above and beside). High and Ultra were right in every view, people's and dogs' shadows lie whole along the sand on all four, and no graphics error was logged on High or Ultra. Three things were mended:

- **The sand yellow for the first seconds.** Not the light: `new THREE.Vector4()` begins with its fourth number at 1, and the fourth of `uRainAt` (`src/render/rainWet.ts`) is how far the sky has gone to the rain's grey. Every material began under a rain sky and eased out of it over some three seconds. Both of its vectors now begin at nought.
- **On Low and Medium a wave's water lay on dry, trodden sand for up to two metres.** The sheet draws its front where the coast's field says it is so far up the beach; the sand was wetted that many metres along a straight way up. The field does not rise a metre a metre: measured at Labadi from 80 m one way to 120 m the other it rises 0.73 to 0.95, so ten metres up the two were 0.5 to 2.7 m apart (`wash` in `wasm/accra-sea`, its columns in `plain.rs`). Each column's edge is now put where the field has what the wash runs up, and the block says how steep the field is near the eye (header 9, `read.rs STEEP`) for the numbers the ground reads by the field itself (`wasm/accra-shore runs.rs`). The columns are told 12 m up and not 10. High and Ultra draw the water and wet the sand from the same columns; nothing changed for them.
- **Pale streaks with a straight side in the shallows** (Ultra, where the horse had trotted; most likely the small pale patch seen once on Medium too). They are the clouds of sand feet stir up. The window keeps the thickest a cloud has been at a place until it has thinned out, and a cloud carried off by the backwash took its billows along, so they were combed into streaks. The billows and the torn rim now lie still on the ground and the cloud goes over them (`sandWindow.ts CLOUD_VS`, one sum moved). Low draws a cloud afresh each frame and is as it was.

Looked at (25 Dec, late evening):
- Shore page, Low and Ultra: the first seconds, the edge, after a stall, far, a walk's prints, rain and the canoe's mirror. The sand
  keeps one colour from the first picture on.
- Full game at Labadi, Medium and Low, 16 pictures each while waves climb and draw back: no water on the dry, printed sand, the edge
  smooth near and far, shadows on the slope.
- Stirred sand: the window's own map read back on High, before and after, four ages a second apart: combed streaks before, ragged
  clouds that spread and thin after. Eight Ultra views of the shallows with the horse in them show no streaks, but the sea was at
  another moment than in the views that had shown them, so the map is the proof.

Not checked: the stirred sand in the full game, and on Medium and Ultra by the map (the same code draws it). Nothing timed.

```
Perf: the edge of the wash on Low and Medium
Scales with: 128 columns a frame, whatever the coast; nothing on High and Ultra (their block is chain.rs)
Frame, before -> after: NOT TIMED (no timings until Kobina says so). By count:
  main thread, a frame: at most 7 readings of the coast field more a column (it stops within 2 cm), beside the 20 waves already summed for it; nothing allocated
  GPU: nothing more
Draws, programs, GPU memory: none more
Module: accra_sea_bg.wasm 958,820 -> 959,272 bytes; accra_shore_bg.wasm 277,571 -> 277,642
Per preset: no new Quality field; goes with Quality.surf over 0
Bench flight: not run
```

`cargo test`: accra-sea 89 passed (one new: the edge handed out lies within 2 cm of the sheet's for fields that rise 0.73 to 1.1; it was up to 3.5 m off), accra-shore 43 passed. `tsc` clean.

## Files

Since b71f6328. Where others changed a file too, only the part named is this session's.

src/render/shore/sandWindow.ts
src/render/shore/washRibbon.ts
src/render/shore/sandGlsl.ts
src/render/water/plainSurf.ts (mine: the shader text; not `coastIn`, `surfState`, `shoreWindow`)
src/render/terrain.ts (mine: `uCoast` mixed exactly near the waterline, the waterline's colour noise only below 8 m; not `BED_SAND`, `uCaust`)
wasm/accra-shore/src/splash.rs (mine: `held` in `hit` and the test `a_body_throws_no_more_than_the_water_there_is`)
src/wasm/shore/accra_shore_bg.wasm (built 25 Dec, 17:26, with every session's shore work in it up to then)
src/wasm/shore/accra_shore.js (written by the same build; what changed in them is the others' calls)
src/wasm/shore/accra_shore.d.ts (the same)
src/wasm/shore/accra_shore_bg.wasm.d.ts (the same)
docs/worklog/shore-session.md

Since 0fa2a3b9 (how far the waves came, place by place). All of it this session's:

wasm/accra-shore/src/runs.rs
src/gen/terrainMaps.ts
src/render/shore/washRibbon.ts
src/render/shore/sandGlsl.ts
src/render/shore/sandWindow.ts
src/render/shore/prints.ts
src/wasm/shore/accra_shore_bg.wasm (built 25 Dec, 21:17)
src/wasm/shore/accra_shore.js
src/wasm/shore/accra_shore.d.ts
src/wasm/shore/accra_shore_bg.wasm.d.ts
docs/worklog/shore-session.md

Since 25e076e7 (the faults that were left). Where others changed a file too, only the part named is this session's:

wasm/accra-sim/src/tilt.rs (new)
wasm/accra-sim/src/lib.rs
wasm/accra-sim/src/out.rs
src/wasm/sim/accra_sim_bg.wasm (built 25 Dec, 22:00)
src/wasm/sim/accra_sim.js
src/wasm/sim/accra_sim.d.ts
src/wasm/sim/accra_sim_bg.wasm.d.ts
src/workers/sim.worker.ts
src/npc/materials.ts
src/npc/driver.ts
src/render/shore/beach.ts
src/render/shore/sandGlsl.ts
src/render/shore/sandWindow.ts
src/render/poolMirror.ts
src/playground/shore.tsx
src/main.ts (mine: the two lines that call `beach.update` and `beach.wash`)
docs/worklog/shore-session.md

Since 13c5bb12 (what the full game showed). All of it this session's:

src/render/rainWet.ts
src/render/shore/sandWindow.ts
wasm/accra-sea/src/plain.rs
wasm/accra-sea/src/read.rs
wasm/accra-shore/src/runs.rs
src/wasm/sea/accra_sea_bg.wasm
src/wasm/shore/accra_shore_bg.wasm
docs/research/sea-shore/CONTRACT.md (header 9, and the run-up of the plain block)
docs/worklog/shore-session.md
