# Physical properties session (27 Dec 2026): what every thing is made of

Kobina: "i want a way to define the physics properties of entities in the game world", then, after the research
(`docs/research/physics-properties/`): "Fix the three faults, then build the playground on all my recommendations".

## Status: faults fixed in the game, playground built, nothing committed

Not wired into the game or the editor: that waits until he has seen the playground.

- **Page**: `playground/physics.html` (dev server "accra-physics", 5415). `?q=low|medium|high|ultra`, `&fresh=1`, `&ui=0`.
- **Engine**: `wasm/accra-phys/src/matter/`: `table.rs` (58 materials with parents, 21 sound sets, 16 grip pairs), `kinds.rs`
  (39 things by part, 11 things to strike with), `mod.rs` (blows, holds, breaking, spills, coming back), `shatter.rs`,
  `mesh.rs`, `shell.rs` (what crushes as one), `coach.rs` (vehicles' models bent), `yard.rs` (the page's door), `tests.rs`.
- **Page side**: `src/matter/` (drawing, the look, settings with undo and save, caps), `src/workers/matter.worker.ts`,
  `src/playground/physics*.ts(x)`. `Quality.matter` picks the caps.
- **Sound**: rows 25 to 43 of `tools/sound/bank.py` SHOT_KITS. Many are stand-ins (`needs` in SETS says which).

## The three faults

`src/faults.rs` failed before and passes now. Bent rails: 0.89 m off the drawn rail, now 0.04 m. Wall gap: 3.40 m solid against
3.62 m drawn at 35 km/h, now equal at 35, 45, 60, 80. Types 40 to 44 used twice, now once. Seen in the game on High: a rail
hit at 90 km/h and 25 degrees; a wall driven through at 57 km/h (car leaves at 40). The type numbers were not looked at in the game.

## Found and fixed while proving the page

- The hung tarpaulin never slept (its corners rubbed its own poles): 0.57 ms a step at rest, now 0.01.
- Dented sheets were divided evenly: about 290,000 triangles after a pile-up, now about 70,000 (lines only round the dents).
- Gate posts could never go; now 38 kJ at the foot. Aluminium rusted; now its own look. The tank's floor flickered.
  The flat tarpaulin of Low and Medium had one face and no shade. The tab labels were cut.
- `bank.py` would have failed on the new rows at its next run (lists where it expected names).

## Every hit in the table (second half of the day)

He said a container "just disjointed" and every hit sounded like an empty box, and asked what happens on impact with what.
`shell.rs` (two-sided crush), `coach.rs` (vehicles' own models bent by it), wall by mortar, sounds by pair. Reports 07 to 09.
Faults found by shooting each pair on the page and fixed, each held by a test in `tests.rs`:

- **What slid over the join of two slabs of ground tripped on it** (a container went over on its back). Slabs level with each other
  are now one floor in the contact hook. My first tests had one big floor and missed it: `seamed()` is the floor to test on.
- **Past 0.7 m of dent two cars were taken as lying on one another** and slid through (1.3 m too far at 70 km/h).
- A tall truck prised the container up by its roof rail; a wheel on its floor edge stopped a truck dead; a car went out through the
  far wall. All in `a_container_holds_what_drives_into_it` (72 runs) and `two_cars_stop_at_their_dents` (20 runs).
- Vehicles were sent at the first part in the list, a gate's post for one; now at the middle, unless a part was picked.
- Tried and taken out: running a crash at load to warm the code up. It did not make the first crash cheaper on the page.

Stand-ins: the person, goat and cow are boxes (people come from Adam). Light things hit at 70 km/h fly 40 to 55 m (drum, chair,
goat): not judged. The hand-made values are in README, decision 15.

## Cost

Apple M3 Pro, headless Chromium, 1920 x 1080, uncapped, card read back after every 24 frames, on and off in turns, median of 7.
The yard alone, not the game. "Eight breaks": wall, kiosk, booth, shop glass, container shop, tank, gate and window at once.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Worker, at rest, median (ms a frame of two steps) | 0.01 | 0.01 | 0.02 | 0.03 |
| Worker, eight breaks, median / 99th / worst | 0.75 / 7.7 / 10.4 | 1.01 / 10.4 / 12.4 | 1.07 / 11.8 / 12.4 | 1.53 / 11.9 / 16.5 |
| Main thread, eight breaks, median / worst | 0.02 / 1.0 | 0.03 / 1.1 | 0.03 / 1.2 | 0.03 / 1.2 |
| Drawing the pile, all of it in view | 0.65 | 0.71 | 0.71 | 0.73 |
| Draw calls / triangles after | 13 / 59k | 13 / 72k | 17 / 70k | 21 / 63k |
| Loose pieces after | 31 | 63 | 95 | 127 |

Taken last thing on 27 Dec with other sessions running (load about 8 of 11 cores), so the worst frames read high: the same
eight crashes on High peaked at 8.3 ms in a quieter minute. Before the crush was written they were 4 to 5; the rest is bending
the vehicles' models (38,000 to 58,000 points, 2 to 5 ms each time). A truck through the 60-block wall by itself, natively: worst step 14.4 ms before
the bound on pieces, 3.2 after. The caps stay as proposed. Module: 3,431 KB, whole physics.
Not measured: inside the game with the city, the bench flight, other hardware, shadows of the pile in the game's own cascades.

## The sounds table (27 Dec, evening)

Kobina: "make a sounds table. where we have things and the sound they make and impacts and the sounds they make. as well as other
environmental sound effects. add any catergory I missed."

- Page: `playground/sounds.html` (port 5415), in the hub next to Materials. Things, impacts (what strikes across, what is struck
  down, three speeds), drops and drags, footsteps, then 268 other sounds in 20 groups. Each says what it should sound like and
  what plays now, and plays through the game's own mixer. Marks of right or wrong are kept in the browser and copied as text.
- Data: `src/sound/table/rows.ts` (by hand, each row names the line of code that plays it), `pairs.ts` (what each pair should be),
  `heard.json` and `clips.json` (made by `tools/sound/table.py` from the physics itself: 46 things x 11 strikers x 3 speeds, 84
  drops, 26 steps). `node tools/sound/tablecheck.mjs` holds it all to the code: run both after the physics, its materials or the
  bank change.
- Count of the 268: 49 play a recording of the thing itself, 26 a stand-in, 21 are made by the computer, 172 are silent.
- Of the 1,518 hits: 401 own recordings, 991 with a stand-in in them, 126 silent (nearly all a vehicle over, or a goat into,
  something small and loose: block, brick, kerb, tile, pot, bottle, fruit).
- Faults the sweep found in the new engine, fixed, each with a test: a torn tarpaulin stopped the physics, and its torn pieces were
  neither drawn nor taken away; a windscreen never sounded of glass (it cracks and is never "broken") and gave only at a blow far
  above a thrown stone's; what is thrown fast went through thin or small things between two steps (pane, bottle, pot, plank, chair,
  yam, tomato), so thrown things now look ahead (`set_soft_ccd_prediction`).
- Dragged: the engine is silent for tile, sheet, container, boards, glass, plastic, full containers, flesh and vehicles; the rest
  repeat a soft knock. No scrape has been recorded.

## Open

- Kobina to see the page; then README "Order of work", step 2 on.
- Sound was measured to play, all sets; nobody has listened. Plastic, sheet, container and a tap on glass have no fitting recording;
  candidates in report 09, section 5, need his yes before any download.
- Roadside guard rails (road maker) never bend. A leaning concrete pole sounds of wood (`src/game/sound.ts:354`).
- TypeScript left: buffers handed to three.js, the page, the settings' document. Loops over things and vertices are Rust, but
  for copying soft meshes' vertices in `src/matter/draw.ts`, which should be ported when the game takes it.

- `node tools/sound/tabletext.mjs` writes the table as text with a search prompt on top (`docs/research/physics-properties/sounds-to-find.txt`, 28 Dec): Kobina called the sounds bad across the board and is having other assistants look for free recordings. Answers come back by ID (HIT-01, CAR-03).
