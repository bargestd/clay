# The train and its ballast (from 29 Dec 2026)

Research, decisions and Kobina's answers: `docs/research/train/README.md`. Page: `playground/train.html` (server `accra-train`, :5419).

## 29 Dec: step 1, the ballast (in the playground; the game still draws the old one, `Quality.ballast` [0, 0, 0] everywhere)

- **Bank** (Rust): `accra-ground/src/ballast.rs` finds where the 1:1.5 slope meets the ground (at most 3.8 m out); `accra-gen` `rail.rs` lays it so with
  `shape_ballast`, the foot ragged by up to 15 cm. Same triangles as before. Its test caught a first version that did not settle on steep falls.
- **Depth** (`roadMaterial.ts`, define `BALLAST`): the view stepped through the scan on any slope, 3.5 cm deep, tile 2.3 m; hollows darkened; earth in
  the gaps at the foot; 12 steps and up also shade stone on stone. 5.5 cm (the research page's figure) smeared at these step counts.
- **Loose stones**: `accra-train/src/stones.rs`, one piece's worth drawn by `src/rail/track.ts` in its own instances, each placed by the piece's dice in the
  vertex shader; the feet come from the track worker (`TerrainSampler.feet`) in a second texture.
- **Turned down**: cutting the foot out with `discard` (the road shader has none; it would slow every road).

Perf: ballast, playground only (open ground, no city), 1600x900, M3 Pro, medians of 7 x 20 frames, pages in turn in one browser
| | was | High 8 steps, stones to 12 m | was | Ultra 16 steps, 25 m, stones 30 m |
|---|---|---|---|---|
| Looking down | 6.79 | 7.06 (+0.27) | 9.19 | 9.42 (+0.23) |
| Kneeling | 5.04 | 5.14 (+0.10) | 7.45 | 7.60 (+0.15) |
| From 30 m | 5.06 | 5.09 (+0.03) | 6.54 | 6.60 (+0.06) |

(Depth alone, no stones: +0.12 looking down.) Main thread: a second texture row a new stretch of track. Low and Medium: off.
Not measured: in the city, the bench flight, other machines.

Open:
- Wire in: `Quality.ballast` values, `setBallastShaped` in the generation worker, `uBalast` and tile 2.3 in `main.ts`, the stones' argument to `Track`.
  Then the look check in the city (crossings, bridges, banks, the real ground's colours at the foot).
- Up on a bank or bridge the foot is as before.
- `src/rail/trackPick.ts` is still TypeScript (its loops could be Rust): port it when wiring in. With stones off the pick still hands over two empty batches.
- The page on Low and Medium shows no rails: those come from the road detail, which it does not host.
- A page once hung at load while the whole city loaded beside it; not seen again, cause not found.

## 29 Dec: step 2, 002's outside (in the playground)

- **Shape** (`wasm/accra-train/src/pesa.rs`): the body is one surface, its paint, panes and doors cut into it, so no line repeats or swims. The nose was
  measured, not drawn by eye: the 2024 photograph's camera found from windows and door of known place, then profile, plan and crown fitted to its outline
  (1 to 4 pixels of 1000), and every shape on the nose read off the photograph on that surface. View `002 as in the photograph` is that camera.
- **Levels**, triangles: green car 101,724 / 51,495 / 12,345 / 9,763; red 99,082 / 47,047 / 11,459 / 8,231; end bogie 15,256 / 8,576 / 348 / 292; joint
  18,080 / 10,128 / 364 / 308. Reach a preset: `REACH` in `src/playground/train.tsx` (a `Quality` field at wiring). Made once in a worker, 2.5 s.
- **Drawing** (`src/rail/pesa.ts`): two programs, one 2048 x 1024 picture (`pesaMarks.ts`), doors and wheels moved in the vertex shader, a plain shell a car
  for shadows. It reflects the place through the game's probe where there is one (High, Ultra).
- **Reused**: the elevation's sizes in `blender/trains/pesa_link.py`, the reflection probe, the wear noise, the memory book, the solids of
  `accra-train`. New: the body, for the old one is a box with a painted front and has no levels, openings or doors.
- **Caught by the look check**: Low and Medium drew no train at all (it was put on the probe's layer, which their camera does not draw); a pane broken at the
  farthest level; the saloon's light showing under the joint at night; slivers of skin facing in (test `faces`).

Perf: Pesa Link 002, playground only (open ground, no city), 1600x900, M3 Pro, medians of 9 x 20 frames, train off and on in turn in one browser, ms
| | Low | Medium* | High | Ultra* |
|---|---|---|---|---|
| Close by its lamps | 1.36 -> 1.58 | 3.05 -> 4.22 | 5.27 -> 6.34 | 17.16 -> 19.50 |
| By its side | 1.22 -> 1.49 | 2.70 -> 3.77 | 4.68 -> 5.43 | 16.83 -> 18.00 |
| All of it, 37 m | 1.63 -> 1.67 | 2.95 -> 3.26 | 4.70 -> 4.83 | 6.08 -> 6.23 |
| From 150 m | 1.85 -> 1.94 | 3.21 -> 3.37 | 4.55 -> 4.65 | 6.29 -> 6.47 |

\* Taken with the machine busier (load 6 to 8) and before the two farthest levels were last changed: High read 8.45 -> 10.16 by the lamps in that run.
Draws: 13 more close by on High, 5 or 6 on Low. Scales with trains near, not with the city. Not measured: in the city, the bench flight, several trains, other machines.

Open:
- By eye, not measured: the joint bogie's axle spacing (2.6 m), the roof's kit, the bogies' small parts, what is in the coupler's opening (the real one has far more
  hoses and cable). The data line's "KE-R-A-Mg-H" is unit 001's.
- The saloon and the cab are stand-ins until step 3; the head lamps glow but light nothing yet (step 4).
- The two farthest levels are too alike (12,000 and 10,000 triangles): the last could be far lighter.
- TypeScript left: `pesa.ts` (GL objects, uniforms, two cars and three bogies placed a frame), `pesaMarks.ts` (canvas), the page.
- Seen on the way: on the far track from the air (about 60 m) most sleepers are missing at one level of detail. (Fixed in step 3.)

Kobina, 29 Dec: "outside is good, build the driving physics and the desk".

## 29 Dec: step 3, first part: the driving and the desk (in the playground)

- **Driving** (`wasm/accra-train/src/drive.rs`, 120 steps a second, no allocation in a step): one equation along the line; two engines, six gears, retarder, disc brakes by
  cylinder and brake pipe, track brake, parking and holding brakes, main reservoir and compressor, grip by weather with slipping and sliding, doors and the traction lock,
  vigilance (30 / 32.5 / 35 s), braking curve to the next limit and stop. The game's worker is to import this crate as it is.
  Tests: best start 0.74 m/s2 (published 0.74); 30, 60, 80, 100 km/h at 13.9, 31.4, 50.7, 78.9 s; from 100 km/h full service 404 m, emergency 302 m (the research's own sums: about
  440 and 340); starts on 3 % without rolling back; the automatic driver stops within 0.9 m at eight of eight marks, both ways, at most 1.5 km/h over a limit.
- **Helps** (his call 1, each a switch): vigilance answered, grip kept, braked when 10 km/h over (these three on at first), drives itself (off).
- **Desk** (`desk.rs`): 20,550 triangles near, 2,325 plain; 43 parts, each with what moves and lights it. Layout from `link-632-cab-14`, `-15` and `link-sa139-002-cab`.
  Which button does what is ours; what each does is the class 640 manual's. The left small lever is made a speed hold: ours.
- **Screens** (`screen.rs`): plates and letters listed in Rust, drawn into one 1920 x 640 picture (half that on Low and Medium) at most 12 times a second. Their layouts are ours.
- **Hands and seat** (`src/rail/cab.ts`): mouse on every control, and keys. **Drawing** `src/rail/pesaDesk.ts`: two programs, one state texture.
- **Wipers** swing over the glass (`pesa.ts`; the windscreen's surface fitted within 7 mm). The car's shadow shell has no panes now, so the sun comes in.
- **A fault in the game's own track, fixed** (`src/rail/track.ts`): the ballast is drawn nearer than it lies (polygonOffset, `main.ts:420`) and swallowed the sleepers from about 40 m along
  the line. The track is drawn nearer still. This one is live in the game on High and Ultra and has been looked at only in the playground.
- **Looked for first**: a dashboard, a gauge or a screen already in the game: none. Reused: `solid.rs`, the paint format, the probe, the wear noise, the shadow shells, the page.
- **Checked**: 18 things done with a real mouse and keys (cold start to emergency stop); about 30 views (both cabs, day, night, lamp test, dead desk, slip, outside; Ultra in one view, from the seat).

Perf: the desk, playground only, 1600x900, M3 Pro, medians of 9 x 20 frames, off and on by turns on one page, load 6 to 12 (busy: differences under about 0.3 ms are noise)
| ms | Low | Medium | High | Ultra |
|---|---|---|---|---|
| In the seat, at the desk | 1.23 -> 1.54 | 7.28 -> 7.04 | 10.08 -> 10.18 | 10.32 -> 10.14 |
| In the seat, down the line | 1.23 -> 1.38 | 5.39 -> 5.28 | 9.07 -> 9.39 | 7.84 -> 8.32 |
| Outside, by the nose | 1.77 -> 1.75 | 9.22 -> 8.28 | 9.48 -> 9.72 | 10.82 -> 11.03 |

Main thread: a step of the driving 0.11 us, the desk's own work 2 to 3 us a frame. Two draws a desk in reach. wasm 148 -> 269 KB. Scales with cabs in reach (`DESK` in train.tsx: a
`Quality` field at wiring). Not measured: a quiet machine, the city, the bench flight, other machines.

Open:
- (The cab round the desk: built, next section.)
- Buttons that only show or count until step 4: horn, announcement, wash (it swings the wipers once), heating. Head lamps light no track, so night driving is blind.
- Steps beyond the last stop, crossings, signals, hits: at wiring. The stops here are the real line's names at made-up places; no platform or marker stands there.
- Vigilance, gauges' ranges, brake build times and the retarder's power: typical values, none found for the Link.
- TypeScript left: `pesaDesk.ts` (GL, the canvas of words and signs), `cab.ts` (mouse, keys, camera), the page. All sums are Rust. In the playground the driving runs on the page's own thread; in
  the game it goes in the worker.

## 29 Dec: step 3, second part: the cab round the desk (in the playground)

Kobina: "desk is good, build the cab around it". `wasm/accra-train/src/cab.rs`, laid into the desk's own two models: no draw or material of its own.
- **Lining**: the body's own surface moved in 7.5 to 29 cm, cut by the same window and door curves (`pesa::shield`, `cab_window`), reveals out to the glass, ceiling at 3.45 m, a dark back where it is seen past the display.
- **In it**: driver's seat, both outer doors from inside, step with its marked edge, back wall with the saloon's door, switch cabinet, cupboards, folding seat, extinguisher, locker, air outlets, two lamps, roller blind.
- **Sun blind works**: control 28 (`ctl::BLIND`), key B or its bar with the mouse; a third kind of moving part (drawn out along its line). It darkens the view only: it does not shade the cab.
- **Light**: each corner carries the share of sky its windows show it and the ceiling lamps' light (Rust, at load). The sun is worked out per pixel through the windows' outlines (`dkSun`), not from the shadow map.
- **The desk's light changed with it**: it had been lit by sun leaking through the coarse shadow shell. Its level was set again by eye toward the approved look; it is not the same picture.
- **Two traps**: the lit presets' sun is three's `SunLight` (`NUM_SUN_LIGHTS`), so `#if NUM_DIR_LIGHTS > 0` never runs there. And :5419 can serve an old copy of a file for seconds after an edit: check what is served before a shot.
- **Looked for first**: a driver's chair, a cab, an extinguisher in the game's packs and on his drive: none. Four seat models are on the drive (28 and 29 Dec), none a driver's: `Train seats.zip` (double bench,
  4,700 triangles) and `Modern Bus Seat.zip` (7,600) for the saloon; `Public Seat.zip`, `Public Bench 001.zip` for platforms. No licence file in any. They go through the remesher.
- **Checked**: 11 Rust tests; the train's files type-check; 21 things by real mouse and keys (Low; before the display's backing was added); views from the seat all round, both cabs, day, two low suns, night with the lamp, outside; Low, Medium, Ultra in three views each.

Perf: the desk and cab together, playground only, 1600x900, M3 Pro, medians of 9 x 20 frames, off -> on by turns on one page, load 2.4 to 4.8 (taken before the display's backing, about 700 triangles)
| ms | Low | Medium | High | Ultra |
|---|---|---|---|---|
| In the seat, at the desk | 1.30 -> 1.92 | 5.45 -> 5.77 | 6.75 -> 7.97 | 11.30 -> 11.60 |
| In the seat, down the line | 1.09 -> 1.48 | 3.98 -> 4.17 | 5.56 -> 6.30 | 8.38 -> 9.09 |
| Outside, by the nose | 1.76 -> 1.96 | 6.40 -> 6.45 | 7.75 -> 8.50 | 10.74 -> 11.78 |

Triangles: desk and cab 52,000 near, 5,900 at the next level (aim had been 40,000). Main thread 2 to 3 us a frame. wasm 269 -> 350 KB. Scales with cabs in reach. Not measured: the city, the bench flight, other machines, p99.

Open:
- The cabinet's switches, meters and gauge, the cupboards, doors and folding seat do not work. The saloon door is black glass: the saloon is not built.
- The cab's depth, the step, the folding seat and the locker are ours: no photograph shows them. The door-camera screen of the SA139 is not built.
- No driver in the seat (from Adam, later).
- TypeScript left as before; the new part of it is GLSL.

## 29 Dec: step 3, third part: the saloon, with Kobina's seats (in the playground)

Kobina: "cab is good, build the saloon with my seats". `wasm/accra-train/src/saloon.rs`, drawn by `src/rail/pesaSaloon.ts`, both cars, 100 seats: 44 double benches and 12 singles.
- **Built**: lining, ceiling with ducts and lamps, racks, floor and steps, door surrounds, screens, rails and straps, tables and bins, toilet (red car), open gangway, end doors with a lit destination, signs.
- **Light**: each corner carries its share of sky and lamps (Rust, at load), every seat's own corners too. The sun comes in per pixel through the windows' outlines and past a height map of what stands inside.
- **From outside by day** the inside is drawn at about a third of its light, so the panes read dark; whole again within 0.1 m of the car.
- **His seats, through the remesher** (`tools/train/seats.py`, `tools/models/source.py`, `stepdown.mjs`, packed by `tools/train/seatpack.py` into `public/textures/seats*`):

| Triangles | Source | Near (mean / most off) | Middle | Far |
|---|---|---|---|---|
| Double bench | 4,700 | 1,000 (0.15 / 1.6 mm) | 450 (0.8 / 6.8) | 240 (1.79 / 10.6) |
| Single | 7,620 | 1,382 (0.29 / 2.5 mm) | 575 (0.77 / 6.6) | 265 (1.83 / 16.4) |

  Sheets: `bench_steps.jpg`, `bus_steps.jpg` in the git-ignored work folder.
- **Changed in his models**: the bench is 30 % narrower (1.465 to 1.03 m) and 12 % shallower (0.813 to 0.716 m) to fit the car; the single's blue cushion was inside-out in the file and is turned round.
- **Reused**: the cab's builders, extinguisher and paints, the marks picture, the wear noise. **Looked for first**: see the cab's list; his seats are the only ones that suit.
- **Where the seats stand is ours**: no seat plan of the Link was found. The plan to use unit 001's charcoal seats is replaced by his own.
- **From inside, the seats and lining are drawn before the skin and the ground**, so what they hide is not shaded; a short sun ray takes fewer steps. Pictures before and after: at most 0.06 % of pixels differ visibly.
- **Checked**: 13 Rust tests; the train's files type-check; 20 of 20 controls by real mouse and keys (Low); no GL errors on High. Looked at on High: both cars end to end, doors open and shut, day, low sun, night, from outside.
  Low, Medium and Ultra: two to four views each, by day only.

Perf: the saloon, playground only, 1920x1080, M3 Pro, medians of 12 short turns off and on on one page (`scost2.mjs` in the work folder), 29 Dec 15:51 to 15:54, load 4 to 5, Photo Booth open
| ms | Low | Medium | High | Ultra |
|---|---|---|---|---|
| In the saloon | 1.20 -> 2.03 | 3.95 -> 4.59 | 5.59 -> 6.02 | 9.21 -> 9.71 |
| In the saloon, by the doors | 1.10 -> 1.83 | 4.64 -> 5.78 | 6.21 -> 6.90 | 9.78 -> 10.07 |
| Beside the train | 1.36 -> 1.55 | 2.75 -> 2.91 | 5.02 -> 5.06 | 7.16 -> 7.25 |
| At the desk | 1.28 -> 1.28 | 3.34 -> 3.32 | 5.34 -> 5.33 | 7.78 -> 7.78 |

(Times taken from 14:49 to 14:58 and at 15:32, up to 16.7 ms on High, were spoiled by other work on the GPU: not to be used.) Not measured: the city, the bench flight, p99, other machines.
Draws from inside on High 44 -> 51, triangles 724k -> 807k. Seats' pictures 2.8 MB to download (0.83 MB on Low and Medium). wasm 350 -> 441 KB. Scales with cars in reach (`SALOON` in train.tsx: a `Quality` field at wiring).

Open:
- By the doors on High is 6.9 ms with only the train and its track drawn: the city round it is still to be paid for at wiring.
- Not laid beside photographs of the real saloon: the layout is ours and the seats are his. Night, low sun and open doors on Low, Medium and Ultra not looked at.
- By day the panes on Low and Medium read pale pink from outside: the copper glass mirroring a pale sky. The same with the saloon off.
- The toilet's door does not open; heating, alarm and door buttons in the saloon do nothing. No passengers (from Adam, later).
- His seat files carry no licence: where they came from is still to be answered before a push, the repo is public.
- TypeScript left: `pesaSaloon.ts` (GL, the canvas of signs, GLSL). What is in view and at which level is picked in Rust.


## 29 Dec: step 4, first part: doors, lights, sounds, and the remesh (in the playground)

Kobina: "saloon is good, build the doors, lights and sounds then let's remesh, i think Our tri count it too high and if we can instance the seats that will be nice".
- **Doors** (`doors.rs`, `drive.rs`, `pesa.rs`): the four sliding doorways, the cab's outer doors and the door from the saloon. Released from the desk, opened by a click or a key, no pull with one open.
- **Lights** (`lamps.rs`, `src/rail/pesaLamps.ts`, `LocalLights.moving`): head lamps dipped and full, tail lamps, light on the ground from the windows and open doorways. Medium, High and Ultra; Low has no local lights in the game, so there only the lamps and the saloon glow. Head lamps are about four times a real one's strength, by eye, as the game's night is very dark.
- **Sounds** (`sounds.rs`, `src/rail/pesaSounds.ts`, the ninth engine and kit 23 in the bank): starter, two engines through six gears, brake air, compressor's air, doors, latches. All from recordings the game already had. The horn, wheels, squeal and warnings came later the same day (below).
- **The remesh** (`tools/train/bake.mjs`, `remesh.mjs`, his remesher): 593,252 -> 365,095 triangles over every piece and level. Off the source by at most: near 1 mm (cars), 1.5 (bogies), 0.6 (desk and cab), 0.8 (saloon); second level 6 to 10 mm; far 20 to 60; shadows 16. Four times these allowances broke the gauges and grip rings, twice showed corners on lamp discs, so near ships at the first step.
  Ships as `public/models/train/pesa.bin` and `pesa-saloon.bin` (5.02 + 2.41 MB, 1.91 + 0.70 MB with brotli), read in about 10 ms where building took 3 to 4 s in the worker. **Bake again after any change to the train's Rust**; `?pack=0` shows the source.
- **The seats were already instanced**: 100 from two models, at most six draws.
- **Reused**: the lights of the lights session, the sound bank and mixer, `tools/solids/thin.mjs`, the bus engine's idle, the kit's air and door recordings. No outside model.
- **Found and fixed**: daylight in dashes round the shut cab door (it had no stop), window lights that cost 2 ms beside the train (halved: two a side, none on the hidden side), pinholes in the remeshed grip rings.

| Triangles | Near | 2nd | 3rd | Far |
|---|---|---|---|---|
| Green car | 96,873 -> 56,001 | 50,814 -> 23,464 | 12,349 -> 7,200 | 9,763 -> 3,674 |
| Red car | 95,275 -> 55,065 | 46,642 -> 18,336 | 11,463 -> 6,316 | 8,231 -> 2,933 |

Perf: remesh and lamps, playground only, 1920x1080, M3 Pro, uncapped, medians of 10 turns (`pcost.mjs` in the work folder)
Scales with: trains in reach; at most 16 lights a train.
| ms, source -> remeshed | Low | Medium | High | Ultra |
|---|---|---|---|---|
| In the saloon | 1.90 -> 1.80 | 4.27 -> 4.14 | 5.67 -> 5.63 | 9.34 -> 9.29 |
| By the doors | 1.77 -> 1.66 | 5.31 -> 5.19 | 6.54 -> 6.51 | 9.83 -> 9.68 |
| Beside the train | 1.49 -> 1.47 | 2.74 -> 2.70 | 4.85 -> 4.84 | 6.87 -> 6.84 |
| At the desk | 1.24 -> 1.21 | 3.13 -> 3.11 | 5.15 -> 5.05 | 7.51 -> 7.54 |

| ms at night, lamps off -> on | Medium | High | Ultra |
|---|---|---|---|
| Down the track | 3.04 -> 3.63 | 5.18 -> 5.92 | 7.00 -> 7.79 |
| Beside the train | 2.82 -> 3.75 | 5.35 -> 6.36 | 7.39 -> 8.47 |
| At the nose | 2.95 -> 3.96 | 6.07 -> 7.20 | 8.95 -> 10.31 |

Main thread: sounds 0.07 us, lamps 0.11 us a frame in Rust, the browser's part not timed. Triangles drawn by the doors on High 784k -> 646k, draws 53 both. wasm: train 512 KB, audio 46 KB.
Not measured: the city, the bench flight, p99, other machines, memory.

Checked: 18 Rust tests (train), 4 (audio), real mouse on the doors, 20 of 20 cab controls, no page or GL errors. Looked at: source beside remeshed in eight views on High; doors open and shut; night; two to three views each on Low, Medium, Ultra. The sounds were judged from their waveforms, not heard.

Open:
- After opening the cab door by click, a second click in the same place goes through the open doorway: it is shut by clicking the leaf.
- Grip rings and the small gauge are slightly more angular than the source, close up.
- Toilet door, heating, announcements, cupboards and folding seat do nothing. No driver or passengers.
- TypeScript left: `pesaLamps.ts`, `pesaSounds.ts` (hand-over to the renderer and the sound bus), the workers.

## 29 Dec: the missing recordings

Kobina: "yes, download the recordings and wire them in". Nine fetched from Freesound's public previews (`tools/sound/fetch.mjs`), six used:
| Heard | Recording | Licence |
|---|---|---|
| Horn, two notes (E, G): the high one as recorded, the low one the same at 0.84 | 316689, AMBIOSIS | CC BY 4.0 |
| Doors' closing beeps | 346572, InspectorJ | CC BY 4.0 |
| Each axle over a rail joint | 720609, Rok_e | CC BY 4.0 |
| Driver's buzzer; the sliding doors' thuds | 510932, wlabarron | CC0 |
| Brakes' squeal under 32 km/h | 250516, launemax | CC0 |
| Wheels on the rail | 438770, craigsmith | CC0 |

Not used, and not in the bank: 381706 (too quiet under its rumble), 237939 and 769890 (other trains' noise all through them). The three CC BY ones are in ATTRIBUTION.md and the Credits.
- **Joints**: the new line's rail is welded, so 002 makes no beat there. "Rail joints" under Driving puts it on the old line's bolted 18.3 m rails: six axles, each its own click. At wiring the line under the train decides.
- **The bank's room**: 120 clips became 135 and the mixer's table held 128, so the last seven were silent without a word. Room is now 192 (`bank.rs`, `mixer.ts`, `mix.mjs`) and `bank.py` stops if it is passed.
- Bank 176.7 -> 195.2 s, `bank.mp3` 2.29 MB (about 0.22 MB of it new, at 96 kbps); wasm train 514 KB, audio 46 KB. Mixing cost not timed: at most four run-on loops, as before.
- **Checked**: 18 and 4 Rust tests, mouse and cab checks, the table's check, and in the real page the mixer's own output: horn 732 and 618 Hz, beeps 2,616 Hz. Levels were set by measurement (at 40 m the horn is 13 to 16 dB over the idling engines): **nobody has listened yet**.

## 29 Dec: driven with the arrows, the sounds to try, and the TypeScript to Rust

Kobina: "add the sounds to the panel for me to test also I'm yet to be able to drive the train and somethings are in ts instead of rust. let's fix 'em one by one", "i want to be able to use arrow keys. it's easier", then, having driven to the end of the line and heard the sounds ("they works nicely"): "only that I can't reverse".

- **Why he could not drive**: the page opened outside, where no key did anything; in the seat, holding W only let the brake off and stopped there. Nothing said so.
- **Driving now** (`wasm/accra-train/src/hands.rs`): up goes, down stops; stopped, down again goes back and up then stops it. Left and right turn the head in the seat. From outside and from the seat. W and S stay the lever itself, R the direction, T changes ends. "Sets itself ready when asked to go" (`drive.rs make_ready`, a switch): desk, engines, doors, brakes, each taking its own time. A bar over the view: speed, limit, lever, next stop, what to do now, Go and Stop to press.
- **Sounds in the panel**: 18 buttons, each alone from 6 m, and a level for each of five kinds (`sounds.rs TESTS, LEVELS`).
- **Reused**: the mixer, the bank, the panel's items, the ground module already in the page and the simulation's worker. New: `train.css` (the bar; no page had one over its view).

| Ported | To | Proof | Before -> after |
|---|---|---|---|
| Hands and eye (`cab.ts`) | `accra-train/hands.rs` | 4 tests, 20 of 20 in the page (it was changed as well, so not number for number) | 0.33 -> 0.34 us a frame (the same) |
| Cars, bogies, levels, door under the mouse (`pesa.ts`, `train.tsx`) | `accra-train/stand.rs` | `tools/train/standcheck.mjs`: 2.24 million numbers the same (the door by mouse in the page) | 0.55 -> 0.16 us a train |
| Track picker (`trackPick.ts`) | `accra-ground/track.rs` | `tools/rail/pickcheck.mjs`, both workers on the city's track: 2.0 million the same | 0.020 -> 0.007 ms a pick |
| Timetable and crossings (`timetable.ts`) | `accra-ground/timetable.rs` | `tools/rail/timecheck.mjs`: 80,000 places, 7.6 million flags the same | 8.3 -> 5.4 us for 190 crossings |
| Rails, sleepers, clips (`track.ts`) | `accra-ground/pieces.rs` | `tools/rail/piececheck.mjs`: 422,472 the same | 2.7 -> 0.6 ms once at load |

Perf: these ports. Scales with: trains, crossings and pieces in reach, as before. Draws, triangles and pictures: unchanged. wasm: train 514 -> 550 KB, ground 382 KB (346 before the timetable and the pieces), gen 1,369 KB.
Not measured: whole frames, the bench flight, p99, other machines, download compressed.
The picker, the timetable and the pieces run in the game already; seen at Avenor Road and Pascal Gaye Lane on High: train on its rails, and with `?qset=flagmen:2` the flagman out with his flag as it comes.

- **TypeScript left**: `flagmen.ts` (his walk and post; Adam's people), `trains.ts` (the old trains, gone at wiring), small layouts in `crossings.ts`; the rest hands over to WebGL, the canvas, the sound bus or the workers.
- **Trap**: the playground's ground is accra-gen's own copy, without the `track` feature: `track.ts` loads the small ground module itself.

## 29 Dec: engines stopped by hand, off the rails, saving, and the line's editor (in the playground)

Kobina: "reverse works, build saving and the editor next"; "i don't think we reall need to edit the train itself, just the rail line tracks for now. adding vehivle crossings and other infra";
"i should be able to stop the engine. also the train should be able to get derailed".

- **Engines**: I, or the button, stops and starts them (`drive.rs ignition`).
- **Off the rails** (`drive.rs off`): too fast in a bend, off the end or through the buffers, where rails are taken up, or when asked. Two bodies in the game's own Rapier
  (`wasm/accra-phys/src/wreck.rs`), furrows and dust by `src/game/tyres.ts`, host `src/rail/pesaOff.ts`. N puts it back. "Brakes when over the limit" is off by default so it can happen.
- **Kept**: ride, railway, light and view every few seconds and on leaving; opened again it goes on from there (`&fresh=1` does not). Named saves with Cmd+S. `src/game/kit/saves.ts` reused.
- **Line** (tab): `src/rail/book.ts` (the document and an agent's calls), `laid.ts` (into the track's, the roads' and the crossings' own forms), `side.ts` (what stands by it), `src/playground/trainLine.tsx`
  (mouse and panel). Shapes, pieces, platforms, crossings' working and sorting: `wasm/accra-train` `way.rs`, `side.rs`. A road laid over a second track crosses it too, gates outside both.
- **Reused**: track, ballast, crossings' surfaces, drawn roads and markings, tyre marks, saves, panel items, tabs, the grid page's mouse. New: barriers, lamps, signals, boards, buffers, platforms (nothing
  in `src/traffic`, `src/render/signs` or the kits is a railway piece).
- **Found and fixed while looking**: every flat sign showed its back; a rebuild opened the barriers and moved the train; a road ran under a second track's ballast; the smashed buffer stayed standing.

Perf: what stands by the line, playground only. Scales with: sorts in reach (two draws each at most) and pieces within `SIDE` (250, 450, 900, 1600 m)
1920x1080, M3 Pro, medians of 5 x 40 frames, with and without turn about in one page (load about 5; High run twice, within 0.1)
| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| A crossing | 2.25 -> 2.35 | 4.22 -> 4.57 | 6.04 -> 6.08 | 8.26 -> 8.34 |
| On a platform | 1.93 -> 2.05 | 3.47 -> 4.35 | 5.73 -> 6.51 | 8.06 -> 9.18 |
| 25 m up | 2.29 -> 2.30 | 4.55 -> 4.57 | 6.79 -> 6.78 | 8.91 -> 8.91 |

Draws +4 to +23, triangles +14,000 to +27,000. Main thread: 0.1 to 0.4 us still, 0.7 to 5.3 us moving. An edit: 6 to 16 ms, at most about 11 a second. Off the rails: 0.2 ms a frame (worst 1.5),
but 34 ms in the frame it comes off (its ground and bodies made): to be spread or done in the game's worker at wiring. wasm: train 650 KB, phys 3,449 KB (fetched when it first goes over 8 km/h).
Not measured: the city, the bench flight, p99, other machines, GPU memory.

Open: a line lies on the ground as it is (no cuttings or banks: the drawn one climbed 25 % on a slope); no points or junctions; barriers and signals work for the line the train is on only; tubes and lamps light
nothing round them; the wreck does not dent; sleepers shimmer in a bend from about 60 m up; the old platform's shaded wall is dark. A road's gates are set beyond tracks up to 30 m apart.
- **TypeScript left**: `book.ts` (document), `laid.ts` (hand-over; its search for other tracks under a road runs on a change only and could be Rust), `side.ts`, `pesaOff.ts`, `trainLine.tsx` (GL, canvas, DOM).

## 29 Dec: Afienya station, a modern one (in the playground)

Kobina: "pls build a nice, functional train station model will all the facilities before putting into the game. the one I saw is an eyesore. use the thing we have in the game to build it"; then "you don't have to
copy the Afienya style 1:1 let's modrenise it ... very classy, state of the Art". Four generated pictures were the aim (`docs/screens/rail/refs/station-modern/`, not in git).

- **Model**: `wasm/accra-train/src/station.rs` (building), `stage.rs` (the platform, along its line), `stationwork.rs` (walking, doors, gates, plants' beds). Light baked by `tools/train/station.mjs --rays=144`
  (68 s) into `public/models/train/station.bin` (1.84 MB) and `station_light.webp` (0.28 MB). **Run it after any change to station.rs.** Look `src/rail/stationLook.ts`, signs `stationSigns.ts`, host `station.ts`,
  the page's part `src/playground/trainStation.tsx`.
- **In it**: hall, two ticket windows, two machines, two cash machines, Sankofa Cafe, waiting room, women's, men's and accessible toilets, first aid, staff room, control room, stationmaster's office, gates (four and a wide one),
  boards and clock on the line's own timetable, steps, ramp, bays, cycle hoops, beds and palms.
- **Works**: walk (arrows or WASD, E), buy (5 cedis), gates by ticket, cafe, cash, seats, water, doors, board, ride, get off. `docs/screens/look/train/work/play.js` does the whole trip; all 74 places to use can be reached.
- **Reused**: the mall's finishes (`mallMaterial`), furniture, goods, popcorn machine, cash machine, office chair; the plant layer; the light system; panel items. **New, none existed**: toilet pans, basins, urinals,
  ticket gates, ticket machines, tree columns, slatted benches, the laterite, terrazzo, slat and pierced block finishes.
- **Light system**: `F_BAKED` (records.ts) and `LL_BAKED`, `LL_ASK` (glsl.ts): a surface with baked light skips the lamps already in it, and the whole loop unless `Station.lampsAbout`. In the game that must also be
  true for cars and torches near it.
- **Traps**: a page terrain rise covered the bays; the leaves' matrices are in metres and the shells' in mm; a frame round a wall panel must stop inside the wall.

Perf: the station, playground only. Scales with: the station in reach (`STATION`: whole 90, 130, 220, 380 m; rooms 45, 60, 100, 160 m); past that one mesh of 2,120 triangles and the platform
1920x1080, M3 Pro, medians of 4 x 24 frames, without -> with, turn about in one page (load 4 to 12)
| | Low | Medium | High | Ultra | High, night | Ultra, night |
|---|---|---|---|---|---|---|
| Forecourt | 1.72 -> 1.98 | 3.18 -> 4.17 | 5.20 -> 5.53 | 7.63 -> 7.90 | 6.15 -> 6.76 | 8.58 -> 9.31 |
| Hall | 1.64 -> 2.65 | 3.07 -> 5.90 | 5.54 -> 5.67 | 7.75 -> 8.97 | 6.02 -> 6.48 | 8.21 -> 9.92 |
| Platform | 1.86 -> 2.42 | 3.51 -> 6.15 | 5.71 -> 6.74 | 8.24 -> 10.73 | 6.42 -> 8.37 | 9.33 -> 12.48 |

Its depth drawn first and the lamps skipped took the hall on High from 8.5 to 5.7 by day and 13.1 to 6.5 at night. Draws +35 to +60, triangles +140,000 to +300,000. Main thread 2 us a frame. Programs flat.
At night, timed again later (forecourt, hall, platform): Low 1.86 -> 2.27, 1.72 -> 2.54, 1.84 -> 2.63; Medium 3.24 -> 5.39, 3.54 -> 6.84, 3.54 -> 7.23; High 5.70 -> 6.38, 5.85 -> 6.20, 6.21 -> 8.03.
Not measured: the city, the bench flight, p99, other machines, GPU memory. Medium's 2.6 to 2.8 ms is the dearest for what is left there.

Open: one platform, no people (Adam), no station sounds or announcements; mirrors show no room; the office cupboards and control panel do nothing; Low and Medium are paler than High; the lamps under the roof cast no shadows.
- **TypeScript left**: `station.ts`, `stationLook.ts`, `stationSigns.ts` (GL, canvas), `trainStation.tsx` (keys, panel, money; the next trains' list, a few numbers once a second, could be Rust).

## 30 Dec 2026: Kobina's eight points on the station, and the city's bananas and ferns

- **Gates**: his model's cabinet (`tools/train/gate.py` -> `wasm/accra-train/src/gate.bin`, 2,472 -> 360 triangles through his remesher, 0.4 mm off at most), brushed steel, glass, and what it lacked: a screen and pad on top, a code
  reader, a card pad, a go or stop sign, a light up the post, glass wings with a printed band. Wings swing away from the walker; a ticket or 5 cedis on the card opens, else a red cross.
- **Doors**: all 35 leaves open to a click (2.4 m walking, 14 m flying), E, or by walking into them; `docs/screens/look/train/work/doors.js` clicks each one, `every_door_opens` in Rust. E at a gate used to say "Hands washed".
- **Ticket windows** framed, with mullions, a tray and a speaking grille; the bird off the waiting room's door; clay panels carved 3 cm (they were holes, black from the side); boards wait for the train's clock.
- **Seats** (the mall's too): black pierced steel, chrome frame. `src/mall/home.ts` PIERCED; `stationLook.ts` CHROME, a painted room to mirror, since the station has no picture of its own.
- **Plants, the whole city**: `tools/veg/shrubphoto.py` lays photographed leaves in the shrubs' atlas over two layers each; `shrubs.mjs` `plantain`, `fern`, `strelitzia`. Three plantains, three bananas, three ferns, two birds of paradise;
  the shape comes from the plant's seed (`wasm/accra-veg` `shape`), so nothing stored changes. A heliconia of the last two colours is a bird of paradise. Painted atlas kept in `pipeline/cache/veg/photo`; **run shrubphoto.py, not
  shrubtex.mjs, last**, then shrubs.mjs, then shrubfar.py.
- Open: at night a plant under a lamp is pale on its lit side and black on the other (all plants, from before).

Perf: the station after the eight points (playground, 1920x1080, M3 Pro, medians of 4 x 24 frames, without -> with, turn about in one page). The chip's clock swung about twofold between runs: judge each pair, not one row by another.
| | Forecourt | Hall | Platform |
|---|---|---|---|
| Low, day | 2.59 -> 3.15 | 2.42 -> 3.69 | 2.45 -> 3.62 |
| Medium, day | 4.77 -> 6.76 | 4.75 -> 8.23 | 4.82 -> 8.80 |
| High, day | 5.50 -> 5.84 | 6.65 -> 5.96 (clock moved) | 14.97 -> 15.78 (slow clock) |
| Ultra, day (slow clock) | 16.07 -> 15.93 | 14.49 -> 16.59 | 16.77 -> 19.62 |
| Low, night | 2.71 -> 3.45 | 2.46 -> 3.77 | 2.48 -> 3.46 |
| Medium, night | 3.85 -> 6.11 | 3.84 -> 7.87 | 3.60 -> 7.28 |
| High, night | 5.83 -> 6.43 | 5.95 -> 7.10 | 7.49 -> 9.78 |
| Ultra, night | 8.13 -> 8.96 | 7.96 -> 10.13 | 17.68 -> 23.00 (slow clock) |
Main thread 3 us a frame. Plants: the near models 624 to 1,824 triangles, far 24 to 148; 16 more shrub draw lists, drawn only when filled; download +0.44 MB (shrubs.bin and the three pictures).
Not measured: the plants' own cost in the city, the bench flight, p99, GPU memory, other machines. Medium is the dearest for what is left there and is the one to cut first.


## 30 Dec 2026, later: toilets' fittings, one machine of each, the remesh pass, the name, the maps, the car park

- **Remesh pass** over all that is made here: `examples/parts/thin.rs` sets each loose shape of 24 triangles or more down once, `tools/train/thin.mjs` brings it down with his remesher (4 mm outside, 3 mm in the rooms, 2 mm the doors), the
  light is baked on what is left. Outside 30,413 -> 21,768, rooms 27,702 -> 18,731, cubicle door 1,796 -> 435. `station.mjs` does both.
- **Shelves are pictures**: the shop's four racks and the vending machine (`src/rail/shelves.ts`, `tools/train/shelfshot.mjs`, the supermarket's own `src/mall/racks.ts`): 55,632 -> 40 triangles, one draw. Run shelfshot after any change to the shelves.
- **The name**: a field in the Station panel; `Station.named` writes only the boards again. The stop a station covers takes the station's name (`laid.stops`), so maps, tickets, trains and boards agree. Tried with KWAME NKRUMAH CIRCLE.
- **Maps**: the last stop's name ran off the board; the stationmaster's map hung across his door. Both fixed.
- **The back-to-front name in the hall** was the front's letters seen through the glass (three.js draws double-sided glass twice and turns the second go): `forceSinglePass`.
- **Cash machines**: the model is a front alone; the two stand in a cabinet with doors and louvres behind.
- **Car park** in the city's road markings (`station.rs` `marks`, kinds of `src/gen/markings.ts`, `createDecalMaterial`): bays, zebra (its bars ran the wrong way before), stop lines, middle dashes, arrows. Only the wheelchair sign is still ours: the system has none.
- A leaf of the bed came through the control room's wall: beds stand 90 cm off the walls.
- Checked: 41 Rust tests, 35 of 35 doors, a passenger's trip, all four presets, High by day, Ultra by night, the mall's racks (their shader is shared).

Perf: the station after the remesh and the shelves' pictures (playground, 1920x1080, M3 Pro, uncapped, medians, without -> with, turn about in one page; GPU to ourselves but Kobina's mall tab may have been drawing; the clock swung).
| | Forecourt | Hall | Platform |
|---|---|---|---|
| Low, day | 2.63 -> 3.27 | 2.49 -> 3.75 | 2.58 -> 3.68 |
| Medium, day (4 runs) | 3.7-4.5 -> 4.9-5.6 | 3.7-3.9 -> 6.8-7.4 | 3.9-4.8 -> 7.3-7.9 |
| High, day (slow clock, 2 runs) | 13.29 -> 13.01, 9.76 -> 10.24 | 12.58 -> 12.84, 9.75 -> 10.40 | 14.34 -> 15.67, second run void |
| Ultra, day (slow clock) | 15.08 -> 15.55 | 13.68 -> 16.29 | 14.87 -> 18.64 |
| Medium, night | 4.96 -> 8.46 | 4.93 -> 10.12 | 5.41 -> 11.04 |
| High, night (slow clock) | 13.63 -> 14.81 | 14.66 -> 15.36 | 14.63 -> 17.75 |
Main thread 4 us a frame; 42 to 67 draws; 109,000 to 224,000 triangles over all passes, plants with it. About as before the change. **Medium's hall and platform are over its 6.5 ms**: about 2 ms of it is the walls' and floors' own shading
(stpart.mjs: a flat grey in their place saves that); the tiles' relief is 0.2 ms at most. To cut before the game wiring. Not measured: the city, the bench flight, p99, GPU memory, other machines.


## 30 Dec 2026, evening: into the game and the world editor

**The hall's cost was not the walls** (the entry above is wrong there): it was the light system's loop, run by every wall for a train's lamps that were not there. The station has baked light of its own, so only what stands outside asks the lamps,
and only by night with a train near. Medium's hall and platform went from +4.2 / +4.0 ms to +1.9 / +1.8, Ultra from +3.8 / +3.6 to +1.6 / +2.2 (playground). The materials that do ask are compiled while the station loads (`Station.warm`).

**In the game** (`src/rail/city.ts`, `world.json` `rail`): the Pesa train on the city's two routes in place of the old one (`src/rail/trains.ts`, `Quality.trainNear`, `pool.model` taken out; its GLBs in `public/data/v1/rail` are git-ignored and still
on the disk, unused); Afienya station at 17,937 m on the Tema - Afienya line, walked into, its gates and doors, its boards on the trains' clock; a cab got into on foot (F), driven, seen from outside (C), derailed and lifted back (N). The map's plants, grass,
walls and kiosks keep off a station's plot and off the tracks (`accra-veg` `set_clear`, `gen.worker` `railPlots`).

**In the editor** (`src/editor/modules/rail.tsx`, `panels/rail.tsx`): rows under Railway (Lines, Crossings, Beside the line). Railway Line draws a line; Railway puts a crossing or a thing by the nearest line, on the side clicked; both are in Roads. Properties come from
the document's own tables (`src/rail/book.ts`), so the playground, an agent and the editor have the same fields. A crossing's own road reaches the city's workers as drawn surfaces and markings (`RailMade.roads`). The city's own lines keep the map's course
(top speed only); its stops move, its crossings hide.

**Checked**: `tools/editor/railcheck.mjs` (21 steps, by mouse and keys, everything undone); a walk from the car park to the platform and a drive (High); a train through the line's end and back; the station from above, four sides, both platform ends (Ultra), and inside and out by night (High);
Rust: train 43, ground 20, gen 67, veg 7.

**Open**: the car park has no drive to the dirt road; the driveable line ends at Afienya (18,072 m) where the map's rails go on, so a train sent past it derails on rails that look whole; street cars and flagmen know a new crossing after a reload; trains run the two city routes only,
not a line drawn by hand; a station does not take out the buildings it is put on; a plant from the bed shows through the platform's railing; plants under lamps are pale at night; no people in the station, no riding as a passenger in the city, its tills are not wired; no cuttings, banks or points.

**Reused**: the hedges' path editing, the substations' tool, `settings` panels, the road tool's surfaces and markings, the block regeneration of the editor. New: nothing drawn; the two editor files and the check. **TypeScript left**: the editor's rows and panels (UI), the merge of a crossing's one road into a block (one list append).

Perf: the station in the city (1920x1080, M3 Pro, uncapped, medians of 4 turns x 82 frames, hidden -> shown in one page; GPU to ourselves)
Scales with: stations in reach (`STATION`), one stage of detail each.
| ms | Forecourt | Hall | Platform |
|---|---|---|---|
| Low | 2.77 -> 2.89 | 2.75 -> 3.11 | 2.72 -> 3.01 |
| Medium | 4.82 -> 5.38 | 5.75 -> 6.05 | 5.90 -> 6.12 |
| High | 8.92 -> 6.67 | 11.09 -> 9.22 | 11.15 -> 9.89 |
| Ultra | 15.16 -> 12.47 | 15.27 -> 14.83 | 16.80 -> 16.02 |
High and Ultra are quicker with it because it stands before grass and city that cost more (not proved by a separate test). Those views were over their budget (7 and 14 ms) without it. Low's hall is 0.1 over its 3.0.
Draws +42 (Low, Medium), +56 to 60 (High, Ultra); triangles +0.1 to 0.2 M. Download, when near: shelves' pictures 6.3 -> 2.1 MB on High (the full size on Ultra only).
Not measured: the city before the whole change, the bench flight, night, main thread in the city, GPU memory, other machines.

`npm run check`: 17 of 20 pass, and the railway's own editor check. The three that fail are not from this work: `trade` (`accra-trade` bottles.rs) and `blank-tools` (`mallShops.tsx`) are the mall session's files; `play` fails the same with the railway off (the click lands on a 30 m roof and the player is set down 5 m beside it).
The commit alone does not type-check until the mall's `src/mall` and the lights' `src/render/lights` are committed: the station uses both. Its gen and phys modules were built from the commit's own tree.


## 30 Dec 2026, night: the crossings, the drive, passengers, drawn lines

Kobina: "yes, heavy lorries only. fix the car park drive next ... Trains don't run on lines you draw. fix it. Street cars only notice a new crossing after a reload ... In the city's station there are no people, and you can't buy tickets or ride as a passenger. add that. A new station doesn't clear the buildings it's placed on (handle the ones you place by yourself ...) ... move all that can be moved to rust to rust now!"

- **A heavy lorry or bus on a crossing throws the train** (`drive.rs` `struck`, 6 t and over, met at 4 m/s and over); a car is pushed aside. Trains are solid to the game (`accra-phys` `train.rs`). Tried: a sports car (the train runs on at 13.9 m/s), the rubbish truck (off the rails, stopped in about 5 s, the truck shoved up the line). Only while the game runs.
- **The drive** from the car park to the dirt road (`approach.rs`): paved, kerbed, over the roadside drain, open at the road; two fields in the Station panel, "Drive, out to the road" and "Drive, along" (0: none, the default). Walked end to end with no step. The station's palms keep off it; by night only its car park end is lit.
- **Afienya's own plot**: one shed hidden and two walls cut back in `world.json` (block 89,57). A station he puts down clears plants and kiosks, not buildings: that is his to do.
- **Trains on drawn lines** (`timetable.rs`, `city.ts`): one train each way on every drawn line that is long enough and has two stops or its two ends. **New crossings live**: the street's cars, the flagmen and the barriers take the change without a reload. Tried on a line drawn over Numawose Road: the cars crossed freely with no train about, stood 15 m off with one coming, and went on behind it.
- **Passengers** (`play.ts`, `station.screen.json`, `station-goods.table.json`): F at the machine, the windows, the cash machine, the cafe, the vending machine; a gate opens to a ticket and is shut without; F at an open door boards, F at a stop gets off. Tried from the hall to Ashaiman.
- **People**: Adam's street people as clerks, seller, seated and waiting (`stationwork.rs` `crowd`, the market's own stands), by the hour.
- Found and fixed on the way: the gates' lanes (62 cm, as real) were narrower than the game's walker (60 cm and its skin): the cabinets are 10 cm thick to the physics; the boards said 06:00 whatever the hour: they follow the city's sun now; getting off left the camera in the train.
- **Moved to Rust**: `RailLaid`'s geometry (`laid.rs`), the flagmen (`accra-ground` `flagman.rs`), the wreck's marks (`wreck.rs` `drags`). Old against new: 60 documents alike to 6e-14 m, 347 -> 289 ms; flagmen 36 walks alike to 2e-16, 5.1 -> 4.1 ms; marks 3,600 frames alike to 1 mm, 3.2 -> 0.7 us a frame.
- **TypeScript left in `src/rail`**: copying Rust's matrices into three.js buffers, canvas drawing (signs, marks), shaders, the DOM, the document's rules (`book.ts`), ground heights asked across two wasm modules, and sums over the two to four trains there are.
- **Reused**: the mall's till panel and purse, the engine kit's panels and tables, the market's stands, the lift's moving boxes (for the gates), the car park's paving and kerbs. **New**: the drive's shape (no path kind of ours joins a level slab to the ground); no new model or texture.

Perf: the station in the city (1920x1080, M3 Pro, uncapped, medians, hidden -> shown in one page; load average 8, WhatsApp and WebStorm busy)
Scales with: stations in reach (`station`), their people (`stationPeople`, new: 0.8 / 0.8 / 0.5 / 0.5; 0 is none).
| ms | Forecourt | Hall | Platform |
|---|---|---|---|
| Low | 2.70 -> 2.83 | 2.73 -> 2.98 | 2.65 -> 2.96 |
| Medium | 5.41 -> 5.61 | 5.71 -> 6.51 | 6.40 -> 6.52 |
| High | 13.04 -> 10.31 | 12.36 -> 10.49 | 11.95 -> 10.79 |
| Ultra | 16.84 -> 14.88 | 17.84 -> 17.36 | 17.17 -> 16.55 |
Its people alone, off -> on (hall, platform): Low and Medium +0.1 at most; High 9.24 -> 9.98, 9.91 -> 10.03; Ultra 15.08 -> 16.31, 15.40 -> 15.92 (before they were thinned: High +1.1 and +0.8, Ultra +2.5 and +1.2).
**High and Ultra are over their 7 and 14 ms at the station, with it and without it.** Medium's hall and platform sit on their 6.5. This table was taken with the people still at full on High and Ultra.
Not measured: drawn lines' trains, the drive alone, main thread, GPU memory, night, the bench flight, other machines.

**Checked**: train 49, ground 20, phys 56 Rust tests; the editor's railway check (21 steps); `npm run check`'s types, editor and game steps. **Open**: people wait but do not go through the gates or board; no seat for the player in the station, no passengers aboard; one train at a time off its timetable; the drivable line ends at Afienya; a new crossing's own road is not in the street's lanes until a road bake; no cuttings, banks or points; the old "truck" and "bus" models are solid but not drawn when a script puts one down; the clerks show little more than their heads over the counter.

## 30 Dec, later: the station's speed, and passengers aboard

Kobina: "fix the station speed on high and ultra, then passengers boarding".

**Speed (mine)**: the station's beds were drawn at full cost behind one another. `Quality.vegPrepass` 2 (High, Ultra) draws shrubs' depth first, then shades only what shows (`shrubs.ts`, `vegetation.ts`); the terrazzo looks its chips up once (`stationLook.ts`), the small ones only where a pixel is under 8 mm. 1920x1080, M3 Pro, uncapped, street life off, two pages in turns:
| ms | Hall | Platform | Beds |
|---|---|---|---|
| High | 8.65 -> 8.69 | 9.56 -> 9.06 | 8.99 -> 8.84 |
| Ultra | not taken | 15.26 -> 14.44 | not taken |

**High is still 1.5 to 2 ms over its 7 ms in the hall and on the platform; Ultra stands about on its 14.** What is left is the city's (plants 1.4 ms, terrain 0.9, chunks 0.75, far plants 0.7, grass 0.55), about half of it not from pixels; the core session has those.

**Passengers** (`Quality.passengers`, 16 / 24 / 28 / 32 at most):
- `wasm/accra-train/src/boarding.rs`: the 88 seats, and a station's plan on a 25 cm grid (what is blocked, how high the floor is, gates, sliding doors).
- `wasm/accra-sim/src/board.rs`: from the street through a gate and the hall to the platform, let those getting off out first, in at a door, along the aisle to a seat, sat; up at the stop, out and away. All get off at the end of a line. Nobody appears or goes in view.
- They ride in the car's own axes: the simulation gives a place in the car, the shaders (`materials.ts` `LIFE_RIDE`, hair, drinks) put it in the city with this frame's car, so nobody slides in a seat at speed.
- Seats in a row: poses with the arms wide or behind are not theirs (`accra-clips` `look.rs` `wide`, found from the poses at load).
- `cargo run --release --example boardcheck` plays a stop, 16 to 48 passengers; `END=1` the end of a line, where the doors open twice; `EARLY=1` a driver who leaves too soon: no fault (nobody through a wall, a closed gate or a moving train), longest step 7.5 cm, about 0.02 ms a step, a new way 2 to 4 ms once, in the simulation's worker.
- **Reused**: Adam's street people and their seated poses, the station's gates and doors, `accra-sim`'s walk. No new model, texture or clip.
- **Seen in the game** (`docs/screens/look/train/work/bd.city.mjs`): a stop on High and Low by day, the saloon standing and moving, by day and night. Found there and fixed: arms through the next seat, a face on the little table, a phone through the window; those who had just got on got off again when the doors opened a second time; people black in a lit saloon at night (they take its light now, `RIDE_AT`'s spare number); those still on their way out of a train that leaves go back to a seat; tree crowns through the carriage (`accra-veg` `edits.rs`: a crown stays out of a train's way, not the trunk alone).

Perf: passengers. Afienya's platform, a train in, 1920x1080, M3 Pro, uncapped, two pages in turns, traffic off
| ms | Off | On |
|---|---|---|
| Low (16) | 2.86 | 2.94 |
| Medium (24) | 3.60 | 3.71 |
| High (28) | 9.98 | 9.94 |
| Ultra (32) | 15.13 | 15.61 |
At 36 and 48 they were High 9.51 -> 9.85 and Ultra 14.13 -> 15.44, so there are fewer. High and Ultra stand over their 7 and 14 ms there with nobody aboard too.
Not measured: the hall with passengers, the bench flight, GPU memory, other machines. Not looked at: Medium and Ultra's pictures, a derailed train's passengers, a train the player drives with passengers in it, stations other than Afienya.
