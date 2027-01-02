# Car interiors session

**30 Dec 2026.** Research and designs for the street vehicles' insides: `docs/research/car-interiors/` (README, three reports, page, 145 prompts). Nothing in the
game was changed. The 145 pictures were made free in Kobina's Claude chat (17:25 to about 22:05, 0 credits), fetched by
22:52 and all looked at: none needs making again, the small faults are listed in the README. His verdicts the same evening: 17 kept, Pebble (moss to black) and Trail (black, no ornaments) rewritten and
asked for again free, Mate not judged, the seven questions not answered (the page's first choices stand until he says otherwise). The vehicles' shader has room for the two
new textures (7 of 16 read). How depth is made without triangles: the README. Next: `playground/interiors.html`, Loom and Mate first, on his word.

Found on the way: the Sprinter minibus, van, ambulance and police vans have no inside at all (176 triangles or fewer in the minibus, van and ambulance); the converted cars' insides are
one near-black part, so the seat colours never reach them.

**31 Dec 2026.** "keep and start building": Loom in the Golf (`lp-vw-golf-gti`) and Mate in the trotro (`lp-sprinter-minibus`) on `playground/interiors.html`. New: the kit of parts in Rust (`wasm/accra-cabin`), its surfaces cut from the
approved pictures (`tools/npc/cabinpack.py`, `cabinsheet.py`), its shader (`src/npc/cabinShader.ts`), `src/npc/cabin.ts`, `Quality.carInside`, the shots (`tools/npc/insideshots.mjs`).

Put off by Kobina the same day, planned in the README under "For later": the bodies' door and panel cuts, the raw back of the bonnet, and the bonnet and boot gaps that look flat. The body cuts are not touched in this work.

Perf: nothing runs in the game yet; the page's numbers come here once timed.

- The door cover checked (his "pls check it"): eight faults, numbered with their causes in the research README; nothing of it changed yet.
- The trotro's roof: the measuring rays ran exactly down the body's middle seam and slipped between its halves, so the middle of the lining was guessed 27 cm
  too high and stood out of the roof with the mirror and the cloth. Rays now start 2 mm off the line (`fit.rs OFF`). The lining's ends are evened by drawing
  back only, the mirror's stalk ends in the lining, the dash's top stays inside the skin. `interiors.tsx`: `info` no longer carries the textures (64 MB of log).
- Seen after: both cars from outside and through the windscreen. Typecheck clean. Not done: timing, night, the light form, Low, Medium, Ultra, look-check, the driver.

**31 Dec 2026, the 14 pictures made again.** Pebble (green to black) and Trail (black, ornaments gone): all made free (balance 2,549 before and after), fetched, looked at one by one and accepted. They replace the
old ones on the page; `jobs.json` has the new ids. Small faults are in the README's list. Kobina has not judged them yet.

**31 Dec 2026, under the bonnet made flat** (his call: flat, PBR and parallax, drawn only when open). `kit.rs bay()`: two flat sheets fitted to the bonnet's own outline (`fit.rs panel()`), 78 triangles in the Golf (1,184 before), 38 in the
trotro (1,674). What stands in the bay and the bonnet's pressed back are height maps in the relief sheet's last channel (`cabinsheet.py Tall, engine, lid`), marched by `cabinShader.ts bayPaint`, a program of its own (`bayOf`) used by the
bonnet's draw alone. The light form (Low, Medium) has it too: it had an empty hole. The dash's far edge dips under the bay (it stood up through it).
Reused: his approved engine pictures, the way the masts' cabinets are marched (`src/render/masts.ts`), the vehicles' own vertex (its colour bytes carry the depth, width and length), panels and program. New: the height maps (nothing had them).

Perf: under the bonnet
- Scales with: pixels of an open bonnet, and nothing else. Shut: no draw, no triangle (High 15 calls shut, 16 open).
- The worst case, 1920 x 1080, the bonnet filling the picture, M3 Pro, uncapped, 4 interleaved rounds, median; the bay by its own program against the same two sheets by the vehicles' plain program:
  Golf: Low +0.02 ms, Medium +0.53, High +0.47 (7.09 the frame), Ultra +0.52. Trotro: Medium +0.11, High +0.10.
- As first written (24 steps by `textureGrad`, 8 shadow reads) High was +0.70: now one level of detail for the whole march, and as many steps as the view needs.
- Sheets: `cabin-n1.ktx2` 891 to 1,108 KB, `cabin-n05` 240 to 299 KB (the height maps); the memory on the card is the same.
- Not timed: the old block bay by the clock (triangles counted only), the whole cabins on the four presets, any other machine.

Looked at: 10 views of each car on High, 4 to 5 on Low, Medium and Ultra, High at night, and the dash from inside. Still wrong: the edges of what stands in the bay are ragged within about half a metre (the height map is 4 mm a dot); a faint smear down
their sides; the mat's edge is toothed on Low and Medium; on Low it reads as a picture from the side. The bodies' own faults, for later: the wipers pass through the open bonnet, the trotro's opens a thin strip.
Checks: `npm run check` 13 of 13 (before the march was made cheaper), typecheck and corecheck after it.
TypeScript left: `cabinShader.ts` and `interiors.tsx`, shader text and page glue.

**31 Dec 2026, his corrections, and the rules.** Sharper sheets and drawn screens, worked-out grain, no door knobs, no bags or tyres, rounder seats, the picture laid by the surface's own length, and last the Golf's steering wheel ("the top of
the steering wheel look awkward"): the hub is a closed cushion with its cloth folded round the edge. All of it is written as rules for the other eighteen: `docs/research/car-interiors/RULES.md`.

Fixed on the way: the shelf beside the Golf's back seat (smeared), the seats' top corners (ears) and specks along their edge, the lining under the aerial's foot, spokes that took the hub's cloth. In the light form, which is also what Low
and Medium show: a black slab stood before the trotro's dash (the foot well's side had two lines, now five).

Tools: `tools/npc/insideclose.mjs` (23 close views; `--holes`), `cabinstretch.py`, `insidecost.mjs`, `insideshots.mjs`. Contact shading's reach shrinks near the camera (`src/render/lighting/closeReach.ts`), on in the playground only.

Perf: the insides of the Golf and the trotro, against today's
- Scales with: pixels of the inside, and near cars. Own or open car 9,390 and 11,940 triangles, other near cars 1,765 and 2,491; one more draw. Low and Medium have the light form.
- Frame, today -> new (1920 x 1080, M3 Pro, uncapped, medians, ms), driver's eye: Golf Low 1.27 -> 1.30, Medium 1.62 -> 1.77, High 5.46 -> 5.78 (again 6.24 -> 5.95), Ultra 9.54 -> 9.97. Trotro Low +0.28, Medium -0.01, High 5.79 -> 6.33
  (again 5.61 -> 6.74), Ultra 9.41 -> 10.52. Outside: -0.16 to +0.55. Twelve cars: High Golf +0.03, trotro +0.58, light form -0.40 and -0.30; Medium +0.09, +0.23.
- The machine was not quiet (load 4.7 to 8): under about 0.3 ms is noise. Taken before the last shape changes (the triangle counts moved by 24 at most, the program not at all); not timed again.
- An own program and a shadow lookup only where the sun can reach save 0.50 (Golf) and 0.66 ms (trotro) on High.
- Card: 11.2 MB a design at 2,048, 2.8 at 1,024. Fetched: about 5.3, 1.4 or 0.9 MB. To be streamed per design in the game.
- Not measured: the game itself (nothing runs there yet), the bench flight, other machines.

Checked last: every view of the trotro on High, both cars in the light form and on Low, Medium (Golf), and at night; 0 dots through in all 8 hole views; stretch at most 0.34 m2 a region. `npm run check` 48 of 49, `rail` failed on a dropped
network (ERR_NETWORK_CHANGED) and passed alone. Ultra was not looked at again after the last shape changes.
Still wrong, mine: thin pale slivers on the trotro's ceiling at the front side posts; the lower end of its console is a thin flap from foot level; the Golf's armrest tops are pulled 3 to 4 times. The Golf dash's far end, seen from the
passenger's corner, shows its layers with a gap between them; the headrests' cloth is soft at 30 cm. The bodies' own: a white line across the trotro's
cabin at the belt, dotted belt lines, black flaps at the Golf's tailgate corners, a black shard under its open door.

Reused: the approved pictures, the vehicles' own vertex, panels and shader hooks, the masts' marching, Adam's man and woman at the wheel. New: the kit and its sheets (nothing had parts for an inside).
TypeScript left: `cabinShader.ts` (shader text), `cabin.ts` and `interiors.tsx` (GPU and page glue).
Core: the shadow test (a face turned from the sun asks for none) is local for now: it could serve every material, but touches every program in the game and cannot be proved from the playground.

A mistake, undone: `build-wasm.mjs accra-cabin` (the name is `cabin`) began rebuilding every crate and wrote over 13 other systems' built files. Stopped, their sources compared with the last commit (equal), and the committed files put back.

## 31 Dec 2026, the faults put off, the Ahenfie badges, the seats

Kobina: "can we work on the fixes for the faults we put off", the gap over the door's inner panel and a path for it, "rebrand the vehicles with the city's car company name. Ahenfie motors", "always opt for normal map and POM to save on
tris", seats good close up before the remesher, badges well centred, and tooling to move them. "let's fish fast and continue with the core work ASAP."

- **Panels by triangle designation only** (`tools/npc/paneltris.py` -> `src/npc/paneltris.json`; the editor's Outline is retired). His own marks changed, 133 in `public/edits/world.json`: Escalade 20, police pickup 28, pickup 25, M3 12,
  G63 2, Mini 2, Cybertruck 2, Golf 42. The guesses changed where he had marked nothing: Cayenne, Focus, DB11, the Sprinters' sliding and back doors, police saloon, fire engine, C63, GT86, Urus, Range Rover, Golf, BMW 4, Ural, rubbish truck,
  flatbed, armoured car; inside pieces taken off the doors on most; bonnets and lids of G63, Cayenne, Mini, police saloon and police van.
- **The mend pass** (`wasm/accra-cabin/src/mend.rs`, class `BodyFront`): door edges, lids' backs and gaps, plates rounded in a frame, badges on the middle of the grille. All 28 noses seen straight on. It runs in the playground; the game
  gets it with the wiring. The plate's artwork, the sending back of light (`Quality.retro` 0/0/1/1) and the badge's shader are already in the vehicles' own program.
- **Badges are shader relief** (`src/npc/badge.ts`), front and wheel. Tools on the page: "Emblem" and "Door's inner panel" (`src/playground/handles.ts`, `carTools.ts`), saved by `tools/vite.cars.ts` at `/__insides`. (It was `/__cars`, which
  the car catalogue has: every save would have said 404. The tests had a stand-in for the server. Tried for real since.)
- **Seats**: full forms `examples/seat/form.rs`, down through his remesher `tools/npc/seats.mjs` (own 340/160/190, other cars 170/84/96, light 40/18/16 triangles for back, cushion, head rest) into `src/seats.bin`, 33 KB.
- **Names**: `src/npc/names.json`, 28 vehicles; ids and the models' credits keep the real makes. (Ghanaian rivers, hills and parks until 2 Jan 2027, other names since: the last section.)

Perf: the table in RULES.md section 8, taken today. `npm run check`: 19 of 20 the first time, `project` failed under load and passed on its own run after.

Still wrong: Range Rover's tailgate is designated only below the window; the bonnet and boot lines on Escalade, M3, Urus, Ural and DB11 step along whole triangles; Cayenne's rear door reaches into the front one at the handle and its boot
glass has a ragged edge; Mini has no boot in the base; spoiler shards on Mini, Focus and Cayenne; chrome badges are faint on bare silver bonnets; Golf: light triangular holes in the boot's side lining, black strips on the sill; trotro: dark
rear window post, a white line across the cabin at the belt, wipers through the open bonnet, ceiling slivers. Not looked at: the plates by night, all 28 again after the last edits.

## 31 Dec 2026, evening: the other designs, and all of it in the game

"let's fish fast and continue with the core work ASAP." Eighteen designs are on 28 vehicles (the table is in `docs/research/car-interiors/README.md`, "Built"); Daily, Shift and Volt are made and have no vehicle; the two buses' designs are
not made, for there is no bus body.

- **In the game** on High and Ultra: near street vehicles have the light form (to 42 and 65 m, parked ones to 30), the player's car the full one with its own 2,048 sheets. Bodies, mended, and insides are packed by `tools/npc/insidepack.mjs`
  into `public/data/v1/npc/cars/` (git-ignored, like the sheets); `src/npc/cabin.ts` `InsidePool`, `cabinShader.ts`, `life.ts`, `src/game/draw.ts` `whole`; `Quality.carInside`. Low and Medium keep closed dark glass.
- **Street cars had had no drivers since Adam's pack**: the picker in `life.ts` left out every outfit marked `load`, and all of that pack's are. It no longer asks. The same test is in `src/npc/outfits.ts` `bodies()`, which
  `src/game/game.ts` uses for riders and drivers thrown out: not changed, their lists come out empty.
- **Mended after the first look in the game** (each a rule in RULES.md section 10): the band under the windscreen was measured against the old dash, which then went (Cayenne open by a hand; police van's leak 8,331 to 2,902 cm2); trucks, vans and police
  cars have no paint part, so their skin was never put right (fire engine's roof edge) and the bands ran out over it; windows' strips tucked to pieces (Golf); the wall at the dash's foot; an engine cover in cabs over their engine.
- **One set of texture workers for the whole game** (`src/render/ktx2.ts`): each batch started its own. The loader's warnings (about 25 at the start) are gone.
- **`vehshots.mjs --freeze`**: the street held still while each model is shot.

Perf: car interiors and mended bodies
Scales with: the vehicles inside the near level's reach, whose number `Quality` caps as before; one design's sheet pair is fetched when its first car comes near
Frame, without (`carInside:0`) -> with (uncapped, median of 4 x 200 frames in turns, this M3 Pro, 1920x1080, other apps open):
  High street 10.48 -> 10.38, Makola 11.25 -> 11.21; Ultra street 15.91 -> 15.91, Makola 16.29 -> 15.92; Medium Makola 4.53 -> 4.52; Low Makola 3.03 -> 3.03 ms: nothing outside the noise
  One vehicle filling the picture, playground, full inside, from the driver's seat / outside: tow truck High +0.46 / +0.11, Cayenne High +0.17 / +0.06, trotro Low +0.10 / +0.13 ms
  The drivers that are back: Makola High 11.15 -> 11.24 ms
  Driving 8 s from Makola, High: 13.41 -> 13.32 and 13.44 ms (p99 24 both ways); one frame of 63 ms in one of three runs with it, 27 and 32 in the others, 26 to 27 without
Draws / triangles: Makola High 450 / 2.63M -> 456 / 2.69M (another traffic on each page)
First cars seen near: longest frame 20.3 and 20.9 ms with, 18.8 without, over the 9 s after a jump into Makola; no program built late (244 before and after)
Download, High and Ultra: near bodies with light insides 7.21 MB (6.39 before), full insides 4.04 MB, of which only your car's is fetched; sheets 1.3 MB a design as it is met, 5 MB for your own car's
Drawn for nothing (`waste.mjs`, High, Makola), without -> with: main view 255 of 320 -> 252 of 316 draws; shadows 91 of 165 both ways: the insides add nothing to it
Bench flight: not run
Not measured: any other machine
The frame itself is over High's 7.0 ms with or without this work: 10 to 11 ms at the street, nearly all the page's own drawing.

Not run: `pack_models.py --vehicles` as a whole. The live packs are newer than what it would write.

Still wrong after this evening: the rubbish truck's wheel arch cuts a corner of the driver's cushion; pale chassis pieces under the tow truck's seats, seen only looking straight down; the rest as listed above and in the helpers' notes
(glass roofs painted, wheel and seat openings painted dark, back rows always benches, ceiling lights painted). The ambulance and the police van were not met in the street, only seen on the page. Pebble and Trail in black: not judged yet.

## 31 Dec 2026, "Fix the wrong stuff", and three requests

Kobina: "Fix the wrong stuff"; then "1. add the parts and cutting out tools to the playground. 2. the panel inner lining rubber is a great idea but I don't like the implementation. they appear line double lines or mesh. make them flat
meshes we add depth to with [our] tricks. 3. I want to now be able to designate parts as side mirrors since I want us to implement them breaking off like in real life later."

**His three.**
- **The tools on the page**: "Parts, doors and cuts" on `playground/interiors.html` opens the editor's own vehicle window (`src/playground/carEditor.tsx`, `EditorHost.saveAlone`), not a copy. Save sends this vehicle's marks alone to
  `POST /__carmarks` (`tools/vite.cars.ts`), refused (409) if they were changed elsewhere since, and cuts the vehicle again.
- **The rubber**: one flat band round every door, lid and window (`mend.rs` `strip`, `open_up`, `seals`), its round back, lip and groove from `src/npc/rubber.ts` as normal and relief. Golf body 18,819 -> 18,891 triangles: it now goes all the way
  round, so it did not save any.
- **Side mirrors**: a mark of their own (8, `SIDE_MIRROR` in `carpack.py` and `src/editor/carPanels.ts`), on every converted vehicle that has any (27 of 28), his own marks turned to it. They swing with the door. The breaking off is not built.

**The wrong stuff.** Glass roofs seen through (Golf, Urus), wheels and seats open where they are open, back rows as single seats where the car has them; bonnet and boot lines along whole edges; Cayenne's rear door, Mini's boot; the bus has its inside
(B1); dashes whole at the windscreen's foot (Ural, Escalade); posts between doors not black; doors' panels held to their own door (Range Rover's stood 25 to 36 cm in, Escalade's, Urus's and the fire engine's rear ones less); old painted tunnels and linings out;
clear glass no longer smeared with the street's low picture.

**The long frame when a car is taken** (one of 63 ms was seen): it was two things. 239 ms at the first key press was the browser's sound device being opened (`src/npc/horn.ts`): now opened asleep at load and woken by the key. Then 44 to 94 ms: the full
inside's program built in that frame and its sheets sent whole. Now one material for every full inside, built as the game starts (`cabin.ts` `oneInside`, `life.ts` `LifeKit.compile`, `draw.ts` `ahead`), and the sheets sent in strips of 512 KB, one a frame
(`src/render/ktx2.ts` `sendInStrips`: there was no such thing for compressed arrays). Longest frame after, five runs on High at Makola: 26, 52, 29, 30, 26 ms.

**Seen in the game**: ambulance, police van, bus from both sides, a pulled driver thrown out as a person (`outfits.ts` `bodies()` no longer leaves out Adam's pack). An okada rider thrown off uses the same list and was not seen.

Marks changed, beside those above. His own: Mini about 243 (its tail was marked body by hand, now a tailgate), GT86 8, M3 3, G63 1; turned to side mirror: older G-class 367, BMW 4 247, tow truck 164, Ural 133, police van 92, rubbish truck 80. Found ones:
bonnets of Escalade, Ural, G63, Urus, M3; tailgates of Mini, Range Rover, Cayenne; BMW 4's boot and mirrors; Cayenne's front door at the handle; passenger's doors made from the driver's on G63, older G-class, Cybertruck, BMW 4, Urus, Escalade,
Range Rover, GT86, M3, Mini, both pickups; wipers taken off fifteen bonnets; side mirrors on every vehicle but the Cybertruck, which has none, and the bus.

Perf: rubber, door panels, clear glass, one full-inside material, sheets in strips
Scales with: the vehicles inside the near level's reach, capped by `Quality.carInside` (0, 0, 42, 65 m); one full inside, your own car's
Frame, without (`carInside:0`) -> with (uncapped, median of 4 x 200 frames in turns, this M3 Pro, 1920x1080, other apps open; `tools/perf/ab.mjs`):
  High street 10.81 -> 10.72, Makola 11.68 -> 11.46; Ultra street 15.85 -> 15.75, Makola 16.24 -> 15.88; Medium 3.42 -> 3.39, 4.73 -> 4.74; Low 2.80 -> 2.79, 3.33 -> 3.28 ms: nothing outside the noise
  p99: High street 12.7 -> 29.2, Makola 18.0 -> 16.4; Ultra 34.1 -> 34.6, 34.6 -> 35.8. The 29.2 was looked into: 12 s at the street on one page each, 10 frames over 18 ms with (longest 20.2), 6 without (longest 40.9), nothing sent
  or built in any of them, so they are not the insides'
Taking a car: longest frame 239 -> 26 to 30 ms (52 in one of five runs), High, Makola
Drawn for nothing (`waste.mjs`, High), without -> with: street 108 of 231 -> 106 of 231 draws, Makola 249 of 314 -> 247 of 311; shadows the same
Packed: 37 vehicles, 19.7 MB of near bodies with light insides and 7.8 MB of full ones before compression
Bench flight: not run. Not measured: any other machine. High and Ultra are over their gates (7.0 and 14.0 ms) with or without this work.

Reused: the editor's own window and its saving; the vehicles' edge strip of `mend.rs`; the plates' and badges' way of drawing relief; the pack's texture reader. Looked for and not there: anything that sends a compressed array a strip at a time.
TypeScript left: `rubber.ts`, `vehicleLook.ts`, `cabinShader.ts` (shader text); `cabin.ts`, `ktx2.ts`, `draw.ts` (GPU calls); `carEditor.tsx`, `carPanels.ts` (the window; its loops over a vehicle's triangles run once a click). `tools/npc/*.py` are the
pipeline's.
Core: the strips serve any compressed array sent late, not only cars. The material built ahead is the vehicles' own: nothing in the core knows yet what the game will draw in a minute.

Still wrong: the bus's light inside is 4,211 triangles, over the 2,500 limit; the older G-class's back and the armoured car's back doors do not open; a small dark scrap in the G63's open front doorway; two beige brackets at the rubbish truck's back
wall; black strip on the police van's side toothed beside the door; seats of the light form faceted; steering column over a part of the display (Escalade, G-class, pickups); trucks' lockers and shelf only a picture; vans' back leaves
show the front door's panel and their sliding door is a dark board from outside; ceiling lights painted; spoiler shards on Mini, Focus, Cayenne; jagged red tail lamps on the Range Rover (the model's own); chrome badges faint on bare
silver bonnets; fire engine: a red triangle at its inside back wall, ragged inner frame. The far levels and the editor's own copy of the vehicles were not packed again (the marks lie over them). `closeReach` waits for his eye.

`npm run check`: 28 of 29, `backups` (another session's) timed out while other things ran and passed alone; `host` the same the time before. Typecheck clean.

## 31 Dec 2026: the Vehicles window's bars and icons

Kobina, over a picture of the View | Edit and light chips: mesh and see through to the status bar, a line before Pack preview, the chips into the options bar, another Frame icon, minimise as in the rest
of the new UI, and Edit's tab with the main editor's Properties icon, that icon to be "a two line control panel icon".

- **Options bar**: tool, View | Edit, then the tool's own (or View's). The bar is 39 px in both modes (it was 1 px taller in Edit, so the picture moved). (The light sat here for an hour: see the next section.)
- **The diamonds** on Frame and minimise were the "no such icon" mark: a window opened outside the main editor (the playground) never loaded the frame's icons. `DocShell.tsx` loads them now, so every window has them.
- **Icons**: `g:props` and `g:frame` in `drawn.tsx`. `fr.props` is on Properties (city, People, Blocks), Edit and Details (Vehicles, Model, Graph); `g:frame` on Frame in Vehicles, Model and Adam, and in the keys' list.
- Reused: the model editor's place and buttons for Mesh and See through; the dash the other panels minimise with. Settings (Clay's menu) already has a two-line icon of Lucide's, nearly the same: left.
- Looked at: both modes at eight widths from 1,100 to 1,920, four tools, the toggles on; and in the main editor the city, Vehicles, People, Graphs, Adam, Model and Blocks.
- `npm run check`: 30 of 31; `blank-project` ran out of its minute while the rest ran, and passed alone (16 s). Typecheck clean. Editor only: nothing in the game's frame.

## 31 Dec 2026: the same window on the new controls

Kobina: car, parts and panels as a segmented control; the light and near, middle, far in the status bar; the Taxi to Glass toggles in a tab; and "i see 2 segmented controls that are not animated. is this page using the new UI controls?"

- **It was only partly.** The sliding (`frame/motion.ts`) was started by the main editor's boot, so no window opened on a playground page moved. `DocShell.tsx` starts it now, once a page: every window has it. The bars still had
  three range sliders, a number box, six tick boxes and four strips written by hand; the page's own side panel was in the old glass look throughout.
- **One strip**: `src/editor/frame/Strip.tsx` (View | Edit, Near | Middle | Far, Car | Parts | Panels, what a click selects, vertices | edges). New, since every window had its own markup for the same look and none could be imported. The model editor,
  Adam, People and Graphs still have theirs: they look the same and slide.
- **Where things are**: status bar: light, Bright, Turn, level. Options bar: paint, finish, Steer. Look tab in View: the six switches. Panels no longer goes back to Parts on a second click.
- **Number fields in every window's bars** have the look of the panes' (`frame/props.css`: `.tool-options` and `.statusbar` joined its list): the model editor's Sides changed with it.
- **The playground page's panel** is `src/playground/SidePane.tsx`: the editor's own pane. Only Car interiors uses it; the other playground pages still have the glass panel (`playground.css`).
- Reused: `ScrubField`, the panes' switches and `Panel`, `motion.ts`. Editor only: nothing in the game's frame.
- Tried by script on the playground page and in the main editor: every strip slides, every switch turns, both bars fit at 1,600, 1,280 and 1,100 px. `quickcheck.mjs` all right.
- `npm run check`: 29 of 31 in the full run. `host` (a built file gone mid-run) and `mac` (two-minute limit) failed there and passed alone (20 s, 9 s). Typecheck clean.

## 31 Dec 2026, evening: "clean up junk and deal with the wrong things"

Kobina's answer to a list of what was open. All 28 vehicles and the bus were gone through; what shows of an inside past the windows (`insideleaks.py`, all bodies) went from 146,461 to 89,348 cm².

**Mended**
- Doors and lids: the older G-class has rear doors and a bonnet that open; the armoured car's two back leaves; the vans' leaves and the panel van's sliding doorway; wedges of paint in the vans' and DB11's openings; the Urus's whole back window
  goes with its boot; the fire engine's door no longer takes six pieces of the wheel arch's lining with it.
- Bodies: holes in the roofs of the fire engine and the tow truck; the truck cabs' back walls; the Range Rover's tail lamp; shards on the spoilers; the pickups' beds; BMW 4's, M3's, DB11's, Cayenne's, Mini's and Urus's loose lines and scraps;
  the black of the windscreen's foot; badges on bare silver.
- Insides: the wheel no longer hides the displays; the bus's light inside is 3,243 triangles, from 4,211 (its own limit, 3,300, is in RULES).
- Splinters and stubs on open doors (Golf, G63, M3, Range Rover, DB11, Cayenne, Escalade, Cybertruck).
- Drivers: the GT86's sat 22 cm too high, from the place saved on 15 Nov in `public/edits/world.json` (`settings.cars["lp-toyota-gt86:d"]`, was `[-0.158,0.628,-0.441,20,0,0,55]`, now the car's own seat). No caps under low roofs.

**Taken out**: `cowork-run.md` and `cowork-fix.md` (`prompts.mjs` writes them again), 21 empty `src_*` files and an empty folder at the root, this work's own test pictures.

**Still wrong**: M3 a thin black strip on its open door's glass, Cayenne a short one at the front corner; Urus two beige scraps at the mirror and a faint broken light line at the ceiling's edge; G63 a pale scrap at the left pillar; armoured car
two fold lines in the ceiling; DB11 a clip at the left pillar and teeth at the spoiler's end; Golf a beige line at the windscreen's foot; Focus a black clip at the left pillar; Ural a dark flap at the open door's lower corner; Cayenne two slits over the back window; Cybertruck a strip at the back of its glass roof; fire engine a
5 cm slit between the wheel arch's lining and the door's corner, seen from over the passenger seat; rubbish truck's wheel arch through a corner of the driver's cushion, pale chassis under the tow and rubbish trucks' seats; gaps over the wheel
boxes in the vans' holds; trucks' lockers and shelf only a picture; faceted seats in the light form; ceiling lights painted. Most left by `insideleaks.py`: tow truck 13,815, Escalade 9,984, bus 7,711, fire engine 7,406, rubbish truck 6,570,
Cybertruck 6,134 cm². The far levels and the editor's copy of the vehicles were not made again.

**Seen**: every vehicle from five views on the last packing, open doors of nineteen close up, nine cars by night in the game before the last changes and one by day after them. Trucks were not met in the game.

Reused: `mend.rs`'s own steps, `paneltris.py`'s table of marks put right by hand, the vehicles' rubber. New: `strays`, `frames`, `coversToRoof`; nothing like them was there. TypeScript left: `coversToRoof` (six lines over a body's corners, once when it
is packed or opened on the page, never in the game), `driver.ts` and `vehicleLook.ts` (uniforms). Core: nothing drawn is added.

Perf: a few triangles fewer a vehicle, one comparison in the drivers' shader. Not measured again (other sessions were building all evening, load 8 to 19); last measured the same day, above: within the noise on every preset. High and Ultra are over
their gates with or without this work.

`npm run check`, run before the last small mends: 35 of 40. `jail`, `packs` and `mac` passed when run again alone (15, 83, 30 s). `engine` and `blank-tools` fail, and `quickcheck.mjs` with them, on `d.length is not a function` (`dayTime.ts` `sunAt`,
called by `skyLook.ts` `sunNow`): the sky settings of another session, in main. Typecheck clean.

## 1 Jan 2027: highlights, the driver's eyes, lids, mirrors, large screens, the speed meter

Kobina, six points "in this order", over a red Ferrari with hard white reflections and a sailing game's dial: real highlights on the paint; "a driver's-eye camera in the game"; "bonnets and boots that open in the game"; "side mirrors that
break off"; "modern dashboards with large screens", the minimap "to on foot movement" and "rectangular wider and slightly taller in chase camera mode", "in driver's-eye camera mode, we use the instruments on the vehicle"; and a meter "for all the
vehicles we have ... for the bottom right of the screen". Then, over a shot of it: "remove this in game play. it debug info" (the card at the top left).

- **Paint** (`src/render/lighting/street.ts`, `src/sky/volumetricSky.ts`, `vehicleLook.ts`): the street and its sky are taken from where the eye is into a small cube, one face a turn and only after moving 4 m; the coat, chrome, glass and door mirrors
  read it, bright parts lifted. `Quality.carMirror`: 0, 0, 256, 384. Low and Medium have no gloss on the street at all.
- **Driver's eyes** (`wasm/accra-phys/src/camera.rs`, `S.eyes`): every vehicle, motorbikes, bicycles, the quad and the craft; the head leads into a turn a little. Astride (bikes, the quad,
  the jet ski) the eye sees 13 degrees wider and looks further down, or the bars and the hands on them are under the picture; further back it sees its own eyeballs and the neck's end.
- **Lids** (`lids.rs`, `LIDS_OFF`): bonnet and boot open on foot beside them and spring in a crash; what is behind is drawn only while one is open.
- **Mirrors** (`lids.rs` `mirror_swept`, `mend.rs` `glasses`, `aimed`): what sweeps past one takes it off; it falls as a thing of its own, in its car's colour, with its glass in pieces. Looked at: Golf against BMW 4 at 45 km/h: both off, both lying on the
  ground, no hole left in either door. Against a street container at 36 km/h: off. **Not looked at**: a wall, a pole, a blow, the sound.
- **Large screens**: the three designs that had none or only small ones were painted again: Redline (Focus RS) two wide screens for two small square ones; Apex (M3, C63, GT86) one glass from the driver to past the middle for the round dials, the
  upright one in the spine now the drive modes and the air; Mate (Sprinter minibus) two screens for dials, radio and a phone on a stand.
- **Live** (`src/workers/instruments.ts`, `src/ui/instruments.ts`, `live` in each `src/npc/cabins/*.json`): on all 20 designs speed, revs, gear, heading, trip, clock and the city's real map are drawn over the painted screens, in the map's own worker; the
  page sends it 24 numbers. What the game has no system for (fuel, temperatures, the radio) stays as painted. `Quality.instruments`.
- **Meter** (`#meter`): one drawing, nine kinds: car, lorry (hundreds), motorbike, bicycle and quad, motor boat, jet ski, canoe (compass, knots, heel, drift, engine or water). Font: Plus Jakarta Sans, cut down (`public/fonts/Instruments.woff2`).
- **Map**: round on foot, wide at any wheel, gone where the vehicle's own screen has it. 
- **The debug card** never shows in play now (`#hud.inplay`); the game's own numbers are in the performance panel (P).
- **From the driver's seat**: a sheet joins the roof's lining to the windscreen (`kit.rs` `reveals`), where a black gap was; the Golf's glass 3 cm lower, clear of the wheel's rim. The inside mirror shows the street behind from the paint's own cube: true, but
  coarse so near the eye.
- **Low and Medium from the seat** (`src/npc/life.ts` `seatKit`, `draw.ts` `sat`): the street's cars have no inside there, so the seat looked through an empty shell. Now the one car that is looked out of has its whole inside, its live screens and its
  body's far side in black, over the middle level's body. Fetched at the first look (its sheets at 1,024), hidden the moment the view is another, nothing at all before: `Quality.carInside`'s fourth is 1 on all four.
- **Seen from every driver's seat on High, and mended** (`wasm/accra-cabin`): red and black spikes at the window seals (`seals` takes the outward side from the outline's own way round); scraps of trim and paint shut inside the glass (`scraps`); the C63's
  black mirror, its glass 3 mm behind its housing (`tuck` moves the two together); the Escalade's and others' mirror glass not found whole (`glasses`); the bus's display on a stalk, clear of the wheel; lorries read N only when they stand.
- **Lids looked at, open and shut**: panel van's back doors, Golf's bonnet, the Ural's, the police pickup's tailgate, the rubbish truck's back. The one working it steps back as it comes out; with a pole at his back he cannot, and it goes through his legs.

**Changed in his designations**: both pickups' tailgates (43 triangles below 0.60 m go to the bumper; none of them his own marks); eight vehicles' mirrors reach further (on the BMW 4, 11 of his own marks, the mirror's lamp, went from the door to the mirror).

Reused: the map's worker and its drawing for the cars' maps, `U2.Drawn` for the screens, the probes' way of taking a cube, the physics' loose bodies for mirrors. New: the meter (nothing like one was there), one font (the signs' Overpass reads as a road
sign, the editor's Inter is not in the game). TypeScript left: drawing on a canvas (wasm has none) and handing 24 numbers on.

**Speed** (M3 Pro, 1920 x 1080, uncapped, medians of six rounds of 200 frames taken in turns; other sessions were building, so to about 0.3 ms):

- The reflections standing still: street 10.68 against 10.75 ms without, Makola 11.63 against 11.68: nothing. **At 25 m/s: street 13.36 against 12.82 (+0.54), Makola 11.71 against 11.60 (+0.11)**, some 10 draws and 0.1 to 0.2 M triangles a frame. They were +0.76 before
  three cuts found by counting what a face draws (57 M triangles over one drive, 22 M after): at most every 0.4 s, 350 m of street and not 600, and the sea's 157,000 triangles of test boxes (`seaSeen`), which every reflection's face drew, the
  city's probe's too, now the main view's alone.
- The driver's eyes against the chase view, standing (BMW M3): High 13.9 against 13.2, Ultra 20.2 against 18.6 (before the next line), Medium 4.6 against 5.6, Low 3.4 against 3.8. The car looked out of is drawn before the street: 0.44 ms saved on High.
- In the map's worker: the map 0.09 ms a drawing, the meter 0.2 ms and only when a figure changes, a picture of the live screens 0.65 ms, none while nothing moves.
- Not measured: the lids open, the mirrors, the benchmark flight, other machines. High and Ultra are over their gates in the street with or without any of this (31 Dec: 10.7 and 15.8).

**Checks**: 45 of 46 of `npm run check` (`jail` and `engine` timed out under load and pass alone); `airport` fails in another session's new crate. 56 physics tests pass. All 66 packed vehicle files are byte for byte the same from the project's own build.

**Still wrong**: a black clip at the DB11's left post; two arms and a thin red sliver by the G63's inside mirror; the rubbish truck's step plate hangs free when its back is up; for about a second after getting in, the meter and the wide map still show in the driver's
eyes, until the inside is here; the inside mirror is coarse.

## 1 Jan 2027, later: a vehicle's life (paint, radio, fuel, damage, fire, alarms, respray, dirt, rust)

Kobina's nine points for the vehicles. His choices: a research page for the paint only, the other eight built straight away; songs found for him **and** a
player's own songs from the game's settings; refuelling, repair and respray at **places**, free for now. What each part may touch and the record they meet
in: `docs/game/vehicle-life.md`. Nothing is committed.

| Asked | Where it is |
|---|---|
| Reflections, finish | `src/npc/vehicleLook.ts`, `docs/research/car-paint/` (README, `page/index.html` with his five calls) |
| Radio | `wasm/accra-radio`, `src/sound/radio/*`, keys `,` `.` `/`, Shift for softer and louder; the cars that pass (`Quality.radioPassing`). **No songs in it yet**: the list is `docs/research/car-radio/candidates.md` |
| Fuel, filling up | `wasm/accra-yard`, `src/services/*`, `tools/services`: 3,219 pumps at the city's own stations, E held to fill |
| Health, wheels, lids, blasts, alarms | `wasm/accra-phys/src/health.rs`; `src/game/draw.ts` (what came off), `src/npc/materials.ts` (wheels flat, bent, gone) |
| Fire, smoke, explosions, soot | `wasm/accra-ground/src/blaze.rs`, `src/game/blaze.ts`, pictures from our own fluid simulation (`tools/fire`), `docs/research/vehicle-fire/` |
| Repair, wash, respray | twenty workshops in the city (`src/services`): drive in, a panel opens |
| Dirt, rust, age, burnt paint | `src/npc/wear.ts` (`Quality.carWear`) |

**Found by looking in the game, and mended:**

- Fire and smoke went missing in the player's own view. Each frame the flying camera puts its own last turn back before the game runs, and the fire was told
  its view then. It is told after the player's camera is set (`game.ts`). Every earlier picture had been from the free camera. **Look at an effect through the
  game's own camera too.**
- The first explosion of a game had no fireball for half a second: its pictures were fetched at the first fire. They come when the page is idle.
- Medium drew no dust: it has no finish (`lifeGloss` 0) and the dust was in the finish's branch. Low drew a burnt car in its old red.
- A respray changed a car's number plate (the plate is picked by the paint's number), and could have made it a diplomat's. It keeps its own (`draw.ts` `plated`).
- A workshop taking the pointer opened the pause menu (`game.lent`); its panel lay over the meter.
- Menus ran off a small window (`src/ui/screens.css`).
- A saved game did not keep a vehicle's damage, fuel, dirt or colour: it does now, tried in the page.

**Traps:** `service(slot, 'alarm', s)` is the delay before it rings, not how long. A car set down at a pump or a workshop lands on the roof: drive it in. The
first number of a test on a fresh page includes loading.

**The physics part** (`wasm/accra-phys/src/health.rs`; 77 tests pass, 9 set aside):

- Hitting a wall at 12, 30, 60 and 90 km/h leaves the engine at 0.98, 0.73, 0.36 and 0. A wheel goes flat, bends or comes off; top speed is 117 km/h whole, 96 on a flat,
  91 on a bent wheel, 56 with no front left and 50 with no rear left.
- Whoever is in a vehicle when it blows up is thrown out: the player badly hurt and never killed (as `injury.rs` has it), a street driver killed. **Passengers are not**: the page alone
  draws them, so the physics has nobody to throw. Somebody of the street in a burning car stays at the wheel until it goes.
- A lost wheel starts clear of the body and a lid goes up and off it; each was tried on the 35 four-wheeled models.
- Cost a physics step, in Rust outside the browser: 16 vehicles standing 0.0215 ms with it and 0.0217 without; the worst step, a blast, 0.14 ms. Download: physics 3,581 to 3,685 KB.
- All numbers to set are in the tuning table's "Condition" group (`hl.*`); `hl.on` 0 turns it all off.

**Pumps and workshops** (`src/services`, `tools/services`): `public/data/v1/services.json` is not in git: a fresh checkout has no pumps and no workshops until
`node tools/services/places.mjs` is run or the data is published (`--check` says whether it is up to date). Driven with the keys to three stations: 28 of 38 ways in
stopped at the pump and all 28 were offered fuel; the others were blocked by things that are drawn there. Filled up at Total Liberia Road: 21.9 litres, 54 % to full.

**Last look, and mended on it:**

- A workshop's own view came after the smoke was laid out in the picture, so a smoking engine's smoke was cut off in straight lines there. The camera is now settled first:
  `game.update(dt, last)`, `atWorkshop` in `main.ts`.
- Specks along the foot of every dashboard screen: a rounded box shared its edge points between the face with the picture and the plain sides, so the rounding swept over the whole
  sheet of pictures (`wasm/accra-cabin/src/mesh.rs` `rbox`, its rounding has points of its own). **A change of the kit needs `node tools/npc/insidepack.mjs`**: the game draws packed insides.
- Dirt, rust and ash broke off in a hard line where the body turns from side to back or top: the two directions it is laid on from run into each other there. The ash was too white.
- A shader compiled ahead still waited for the driver at its first use (0.06 to 0.09 s on Ultra, in the middle of an explosion). In the core now: `src/render/firstDraws.ts` asks for it in
  a quiet frame, for everything compiled ahead. The fire compiles its own once its pictures are there.

**Time** (Apple M3 Pro, 1920 x 1080, uncapped, median of 5 rounds of 200 frames in turns, 1 Jan 2027, machine load 3 to 4; `tools/perf/ab.mjs`), finish, wear, fire and services on and all off:

| Preset | Street | Makola | Gate p50 |
|---|---|---|---|
| Low | 2.99 / 2.97 ms | 2.93 / 2.95 | 3.0 |
| Medium | 4.47 / 4.46 | 4.49 / 4.43 | 6.5 |
| High | 12.51 / 12.50 | 12.63 / 12.60 | 7.0: **over, with all of this off too** |
| Ultra | 17.44 / 17.14 | 17.26 / 17.19 | 14.0: **over, with all of this off too** |

Five cars filling the picture: the finish 1.4 ms on High (10.6 against 9.2) and 1.2 on Ultra (14.8 against 13.6), dust and rust on all five 0.4 more. A row of five blown up, at 60 Hz,
over nine seconds: Low's longest frame 20 ms, Medium's 20, High's 24, Ultra's 61 (one, and one of 41). Not run: the bench flight; other hardware.

**Still wrong, or not looked at:** the rubbish truck's boarding step is marked as part of its front wheel and flies off with it (needs the vehicle pack made again); cars sink 3 to 7 cm into a
workshop's slab, 10 at Tema; the blast's first instant is a round pale flash by day; smoke meets a wall in a straight line on Low and Medium; a tight row of cars may land upside down
(`hl.blastPush`); the waypoint's pin covers the sign under it; no sound of its own for the pump, the spray, the fire or the alarm (the horn, crash and glass stand in); the radio has no gamepad
keys; boats are not filled; the editor cannot move a workshop. For the core: `src/core/scene/copies.ts` throws on a mesh whose `geometry` is null (worked round in `src/services/draw.ts`).

**When this is committed:** `wasm/accra-phys/src/camera.rs` and the `rudder` lines in `boat.rs` are another session's, compiled into the same wasm.

## 2 Jan 2027: new names, and the shape on the Densu's dash

Kobina: "where from this weird shape in the Densu. before you check, let's rename the vehicles. I don't like the Ghana sounding name."

- **Names** (`src/npc/names.json`), his pick of groups: cars are jokes (Golf **Putter**, Mini **Big Deal**, Focus **Blur**, GT86 **Almost GT**, BMW 4 **For Serious**, C63 **Midlife Coupé**, M3 **Old Flame**, DB11
  **Second Mortgage**), SUVs and pickups plain words (G-class **Anvil**, G63 **Anvil Sport**, armoured **Anvil Guard**, Escalade **Manor**, Range Rover **Ridge**, Cayenne **Ember**, Urus **Fang**, Cybertruck **Wedge**, pickup
  **Haul**, police pickup **Haul Patrol**), vans and trucks numbers (90 the vans, 110 tow truck, 120 rubbish truck, 130 fire engine, 140 army truck, 150 bus). The company is still Ahenfie.
- **Names on the backs** were made and taken off again the same day ("i don't like how the names appear. remove them for now"). One copy: `pipeline/cache/back-names/`.
- **The shape** was the dash's own end. `tuck` (`lib.rs`), which keeps an inside from standing out of its body, asked straight ahead first; at the dash's outer corners that ray met the front door's window frame, and
  pulled them back 23 to 30 cm, as a flap over the door's top at each end. With the door open it stood up as a fin. Also on the Focus, C63, Urus, G63, M3, GT86 and the armoured car. Now the shorter way is taken.
- **The ends were torn besides**, found while looking: each corner went in by its own need. Three things, all in Rust: the dash's corners move together (`within.rs` `eased`: one that has to move takes its neighbours
  along, less the further off); the lines of its top stay behind one another where the windscreen's foot sweeps back (`kit.rs` `dash`: they came out ahead of it and the top lay folded on itself, in loose pieces on the
  BMW 4, C63, Mini and Cayenne); the strip along the windscreen's foot stays where it is laid (a black spike across the police van's dash). The measuring is a piece of its own now, `wasm/accra-cabin/src/within.rs`; moved
  there alone it made every one of the 66 files the same to the byte.
- **Checked**: all 28 and the bus from both ends with the doors open and from the driver's seat, near and light form, before and after. `insideleaks.py`: 89,974 -> 89,564 cm2 (light form), 125,307 -> 125,792 (full): the
  rubbish truck shows 375 more and the tow truck 270 more over 36 views, of the strip at the glass's edge; no other more than 30. Triangles of all together: 10 more (light), 26 more (full). Made by the packer, so nothing of it runs in the game.
- **Still there**: a small dark shelf where the top is narrower than the face (M3, GT86), a jagged dark corner by the G63's pillar, a thin black strip at the foot of the Range Rover's pillar (it was there before), a small
  pale piece by the Mini's pillar.
