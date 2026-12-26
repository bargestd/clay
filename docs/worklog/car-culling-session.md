# The street's cars nobody can see (25 and 26 Dec 2026)

Behind a beach bar's fridges the game drew about a million triangles of cars on High, and not one of them was in the picture (counted by the
drinks' session, `drinks-session.md`, "What is left in those views"). This session stops drawing the vehicles that cannot be seen: the moving
ones, the parked ones and the beaches' quads, with their windows, drivers and flattened shadows. In Rust, on all four presets, with nothing
missing and nothing late. Kobina, while it was being done: "also the the opportunity to move ts things there to rust".

**Nothing here is timed**, by Kobina's rule (no benchmarks until he says so). Every number is a count: triangles over every pass of one frame,
vehicles, bytes.

## How it was split

What each step alone would save was counted first (High, triangles of vehicles, their windows, drivers and shadows; "truth" is what the graphics
card says shows, asked vehicle by vehicle with occlusion queries):

| High | as it was | a true test of the view | and each far car its own model only | and the walls | truth |
|---|---|---|---|---|---|
| a1, a fridge at arm's length | 1,137 k | 916 k | 664 k | 0 | 0 |
| nh, behind a counter | 1,113 k | 0 | 0 | 0 | 0 |
| f3 | 187 k | 81 k | 11 k | 0 | 0 |
| cw | 127 k | 59 k | 8 k | 0 | 0 |
| Ring Road | 272 k | 136 k | 39 k | 37 k | 24 k |
| Oxford Street | 326 k | 173 k | 65 k | 53 k | 44 k |
| Kwame Nkrumah Avenue | 475 k | 257 k | 77 k | 55 k | 39 k |

(Ring Road's third and fourth columns are the build's own counts: the first count there was faulty. The walls' column is what the build draws
where a landmark's walls do the hiding, and the count with the city's outlines elsewhere.)

- Three quarters of it was never a matter of walls. The old test (`Cam::sees`) says yes to everything within 30 m and to a round cone out to the
  frame's corner; and a far car was drawn as **all eight roles' models over one another**, seven of them thrown away in the shader: a far car
  and its shadow cost eight times their triangles.
- At one kind of view only the walls help: close to a wall with a full car park behind it (a1: 184 parked cars beyond a bar's back wall).

So the view was built first, counted again, and the walls after.

## What was built

**The view** (`wasm/accra-sim/src/cull.rs`, `src/npc/life.ts` `cut`). The list of vehicles comes from a worker twenty times a second and is
drawn from until the next one arrives, 50 to 110 ms later. So nothing is left out of it: within its group every vehicle stands in the order in
which the camera could come to see it (five bins: a turn of 1, 4, 10, 22 and 45 degrees, each with a move of so many metres). The page works out
once a frame how far the camera has turned and gone since the list was made and draws so many from the front of each group; past the last bin it
draws the group whole. A quick turn draws more, never less. `Cam::sees` is as it was: it still decides where cars and people may appear and vanish.

**The shadows** have their own test, by where the sun throws them, and their own lists. At night and under full cloud the sun's shadows have no
strength, and are not drawn (they were drawn with an opacity of nought).

**A far car is its own model** (`Group`s of `life_vehfar` and `life_vehcast` a role at a time): the same pixels, an eighth of the triangles; up to
16 draws more.

**The walls** (`wasm/accra-sim/src/walls.rs`). The simulation draws the solid walls within 160 m of the camera into a small round depth picture
(2,048 directions by 32 slopes) with each list, and a vehicle wholly behind them, for every place the camera may get to before the next list, comes
last in its group. If the camera goes further than that, or a wall goes, it is drawn. The walls are:
- the buildings' outlines the occlusion worker has already (`src/gen/occluders.ts`; nothing was changed there);
- the upright walls of the hand-built models near by, found once as a model is made, in the generation worker, from its own opaque triangles
  (`wasm/accra-tops/src/uprights.rs`): a wall is claimed only where it is drawn without a gap, so an open side, a door or a window hides nothing.
  The 83 models have 55,350 of them.
`src/render/solidWalls.ts` hands both to the simulation's worker as they come and go.

Why not the occlusion worker, as first thought: its answer is for one camera place and a frame late, which is a car late at a turn; it leaves out
the landmarks; and the cars are in the simulation's worker already. Not used either: last frame's depth (late by a frame) and reading the graphics
card back (forbidden in the frame loop).

**`Quality.lifeCull`**: 2 on all four presets. 1 is the view alone, 0 is as before (the snapshot is then the old one bit for bit, below).

## TypeScript moved to Rust

Every loop met on the way, each held against the TypeScript on the same input; not timed.

| What | Was | Is | Held against the TypeScript |
|---|---|---|---|
| Which vehicles' lamps light the street | `src/npc/headlights.ts`, a loop over all records a snapshot, on the page | `wasm/accra-sim/src/lamps.rs`, in the worker | the same bits |
| Where those lamps are and how bright, a frame | `headlights.ts` | `wasm/accra-lights/src/lamps.rs`, straight into the lights' own buffer | the same bits, from the snapshot to the block the shaders read: 2,543 vehicles, 4,050 frames, 18,015 lights |
| The heights street life stands on: roads, bridges' decks, crossings, feet, shadows, stalls, parking, the far traffic | `src/workers/sim.worker.ts`, up to four calls a point | `wasm/accra-ground/src/street.rs`, a batch a call | the same bits: 78 M values |
| The horns' loudness and place | `sim.worker.ts` | `wasm/accra-sim/src/sound.rs` | the same bits |
| The cars' models made ready at load | `src/npc/assets.ts`, on the page (High: 760,000 vertices, 1.85 M corners) | `wasm/accra-cars` in a worker that lives as long as the load (`src/workers/cars.worker.ts`) | the same bits: 5,046 arrays, 158 M values; the car editor uses the same module |

Left in TypeScript, and why:
- `src/render/viewCull.ts` `keeps`: called in the list loops of 16 systems of the street (signals' heads and poles, street furniture, power
  lines, street lights, gates, shop gates, signs, flags, shelters, carports, roof tanks, AC units, yard plants, wall spikes, night lights). One
  call an instance across the boundary would be slower than the TypeScript; it pays only with each system's whole loop, as the billboards',
  aerials', stands', bins', masts' and balconies' were done. **Not done here**: proposed as a session of its own.
- `src/bridges/path.ts` (a bridge's line from its nodes): shared with the editor and the generation workers.
- `cut`'s loop over the groups (about 130, when the bin changes or a list comes), which sets three.js objects; `hideAt` (one event over at most
  a thousand records); the settings' tables; what talks to the browser.
- The car editor's own edits of a mesh.

## What was turned down

- Exact lists made on the page for every frame: the simulation has the vehicles in its worker, and the page is for drawing.
- Asking the graphics card (occlusion queries, reading the depth back, last frame's depth): late by a frame at the least, and forbidden in the loop.
- Guessing where the camera will be: a wrong guess is a car missing. The bins need no guess.
- The physics' solids, or the fridges and cabinets, as walls: what is solid to a body is not always closed to the eye.
- The authored buildings' own panels: their outlines are in already, less what is open.
- Finding the upright walls in the pipeline: they come from the model as it is drawn, at its level of detail, so they are found where it is made.
- Leaving out far shadows thinner than a pixel: they are cheap now, and a judgement of looks.

## What was checked, and how

Everything can be run again; the browser ones through `bash tools/look/turn.sh run <name> <command>`, one page at a time.

| Check | What it asks | Command |
|---|---|---|
| Counts | triangles by object name, vehicles in range / sent / showing, at the seven views | `node tools/occlusion/cars.mjs <folder> --q=high` (`--set=lifeCull:0` for as it was) |
| Every frame | is there a vehicle, window, driver or shadow that shows and was not drawn, frame by frame: turning, flying, walking, driving | `node tools/occlusion/carwatch.mjs --q=high --do=turn,fly,walk,drive --at=ring,mway` |
| Every side | the look check's ring round a place: a picture, and that same frame against itself with every vehicle drawn, pixel by pixel | `node tools/occlusion/carring.mjs <folder> --at=ring,carpark --q=high` |
| Room | does each model stay inside the box the tests take for it | `node tools/occlusion/carbounds.mjs` |
| The Rust alone | 24 s at three places on recorded traffic: each vehicle of each list asked with plain slow maths, for every turn and move the list is good for | `cargo run --release --example cullcheck -- <traffic.raw> 24 high` in `wasm/accra-sim` |
| Lamps | the old class against the new, whole | `node tools/occlusion/lampcheck.mjs <old folder> <recordings>` |
| Street heights | the simulation's worker, the old against the new, whole | `node tools/terrain/streetcheck.mjs <old folder>` |
| Loading | the cars' models as loaded, the old against the new | `node tools/npc/carload.mjs <old folder>` |

"Shows" is asked of the graphics card itself, with an occlusion query a vehicle a frame (`tools/occlusion/carcheck.js`; only in this checker: the
game reads nothing back).

### What they showed

**Frame by frame** (`carwatch.mjs`): every vehicle, window, driver, rider and shadow there is, asked of the graphics card in every frame while the
camera turned at 60 to 500 degrees a second, looked behind itself at once, went from an 18 to a 90 degree lens, flew at 8 to 90 m/s, walked, and
drove at 20 to 97 km/h looking about:

| | runs | frames | where, and what | missing |
|---|---|---|---|---|
| Low | 25 | 4,520 | the motorway: driving; Ring Road: turning, flying, walking, driving; Oxford Street: turning, flying | none |
| Medium | 22 | 2,177 | the motorway: driving; Ring Road: turning, flying, walking; behind the bars (a1): turning, flying | none |
| High | 66 | 5,489 | the motorway: walking, driving; Ring Road: turning, flying, walking, driving; Oxford Street: turning, flying; Kwame Nkrumah Avenue: turning; Ring Road at night: turning; the sand with its quads: turning, flying; behind the bars (a1): turning, flying | none |
| Ultra | 38 | 1,892 | Ring Road: turning, flying, walking, driving; the sand with its quads: turning, flying; behind the bars (a1): turning, flying; Oxford Street: turning, flying | none |

(151 runs, 14,078 frames in all.)

Told apart in those runs: 83 far shadows (60 to 640 m off) that used to shine through a wall and now do not ("Found on the way").

**From every side** (`carring.mjs`): at each view a picture, looked at, and the same frame drawn twice, as the game draws it and with every vehicle
there is, held against each other pixel by pixel:

| | views | the same to the last bit | a few pixels apart |
|---|---|---|---|
| Low, the car park | 22 | 22 | none |
| Low, Ring Road | 21 | 21 | none |
| Medium, the car park | 22 | 22 | none |
| Medium, Ring Road at night | 13 | 13 | none |
| High, the car park | 35 | 31 | 4: 18 pixels, by 2 of 255 at most |
| High, Ring Road | 37 | 37 | none |
| High, Ring Road at night | 16 | 11 | 5: 23 pixels, by 20.7 of 255 at most |
| High, Oxford Street | 22 | 22 | none |
| High, the interchange | 35 | 35 | none |
| Ultra, Ring Road | 24 | 22 | 2: 3 pixels, by 0.7 of 255 at most |

(247 views in all.)

**The few pixels are the graphics card's own, not a car that is missing.** They lie on near cars' windows and bodies, and what the card gives there
moves with how much was drawn before:
- the picture as the game draws it, drawn twice in one go, is the same to the last bit;
- what the game leaves out, drawn as well but with a depth test that never passes, so that it cannot touch a pixel, changes such pixels just the same
  (20 of them, by 31 of 255, at the view where they were the most: the car park, `eye_se`);
- everything left out, asked one by one, reaches none of them. That question was tried with faults put in on purpose (`--plant`: five shadows and
  three cars left out): each view with one of them in it was called wrong, and at the four where they changed more than fifty pixels all of the twelve
  that changed the most were named.
So the old build must do the same whenever a car comes or goes (not looked for there).

**With the switch off** (`lifeCull:0`) the snapshot is the old one: 0 of 41.5, 49.2, 61.4 and 76.8 million numbers differ (Low, Medium, High,
Ultra). **The Rust alone** (`cullcheck`, 24 s at three places on recorded traffic, every vehicle of every list asked again with plain slow maths): no
faults on any preset, on the checkout as it stands (with the footways' session's work in it). Tests there: accra-sim 25, accra-ground 19,
accra-lights 7, accra-cars 3, accra-tops 2 pass; `tsc --noEmit` clean. The shipped build (`vite build`) goes through, and was opened on High and Low (the game without its editor): nothing missing, no errors but for data files that are not in the folder and that this
change does not touch (`landmarks/*.flags.json`, some packs). **The pressed grass**
drawn from the near vehicles only is the same map, to the byte, as from all of them: High and Ultra, at five places on the street and from ten
heights between 60 and 330 m.

A far car drawn as its own model against the old way (all eight roles' models over one another), in the same frame: the same picture on Low at Ring Road and Oxford Street (where they cover 6,045 and 12,519 pixels) and on High at Oxford Street, and one pixel
apart, by 1.4 of 255, on High at Ring Road.

### Counts before and after

**Low** (triangles)

| | the whole of one frame, with the cars as they were → now | vehicles: before | the view alone | now | what shows | draws of vehicles | vehicles in range / sent / showing |
|---|---|---|---|---|---|---|---|
| a1, a fridge at arm's length | 0.75 → 0.62 M | 131 k | 18.8 k | **0** | 0 | 2 → 0 | 129 / 0 / 0 |
| nh, behind a counter | 0.51 → 0.37 M | 138 k | 0 | **0** | 0 | 2 → 0 | 136 / 0 / 0 |
| f3, a third fridge | 0.72 → 0.64 M | 74.0 k | 7.6 k | **0** | 0 | 2 → 0 | 80 / 0 / 0 |
| cw, a fourth | 0.60 → 0.58 M | 18.9 k | 2.7 k | **0** | 0 | 2 → 0 | 109 / 0 / 0 |
| Ring Road | 0.77 → 0.72 M | 59.5 k | 7.3 k | **8.0 k** | 2.2 k | 2 → 9 | 125 / 39 / 11 |
| Oxford Street | 0.54 → 0.48 M | 63.8 k | 7.7 k | **4.9 k** | 3.9 k | 2 → 7 | 88 / 24 / 19 |
| Kwame Nkrumah Avenue | 0.61 → 0.54 M | 79.8 k | 9.5 k | **3.6 k** | 2.9 k | 2 → 7 | 125 / 17 / 14 |

**Medium** (triangles)

| | the whole of one frame, with the cars as they were → now | vehicles: before | the view alone | now | what shows | draws of vehicles | vehicles in range / sent / showing |
|---|---|---|---|---|---|---|---|
| a1, a fridge at arm's length | 1.38 → 0.77 M | 603 k | 280 k | **0** | 0 | 18 → 0 | 213 / 0 / 0 |
| nh, behind a counter | 0.96 → 0.45 M | 505 k | 0 | **0** | 0 | 15 → 0 | 221 / 0 / 0 |
| f3, a third fridge | 0.99 → 0.85 M | 141 k | 14.2 k | **0** | 0 | 5 → 0 | 106 / 0 / 0 |
| cw, a fourth | 0.79 → 0.73 M | 57.2 k | 6.3 k | **0** | 0 | 4 → 0 | 195 / 0 / 0 |
| Ring Road | 1.04 → 0.89 M | 180 k | 42.6 k | **36.4 k** | 19.5 k | 7 → 18 | 225 / 49 / 8 |
| Oxford Street | 0.83 → 0.64 M | 219 k | 32.1 k | **25.4 k** | 14.8 k | 6 → 18 | 148 / 37 / 18 |
| Kwame Nkrumah Avenue | 0.97 → 0.73 M | 264 k | 42.1 k | **24.6 k** | 13.0 k | 7 → 21 | 225 / 28 / 21 |

**High** (triangles)

| | the whole of one frame, with the cars as they were → now | vehicles: before | the view alone | now | what shows | draws of vehicles | vehicles in range / sent / showing |
|---|---|---|---|---|---|---|---|
| a1, a fridge at arm's length | 3.29 → 2.15 M | 1,137 k | 664 k | **0** | 0 | 27 → 0 | 293 / 0 / 0 |
| nh, behind a counter | 2.93 → 1.82 M | 1,113 k | 0.9 k | **0** | 0 | 23 → 0 | 318 / 0 / 0 |
| f3, a third fridge | 2.82 → 2.63 M | 187 k | 34.2 k | **0** | 0 | 5 → 0 | 227 / 0 / 0 |
| cw, a fourth | 2.24 → 2.12 M | 127 k | 13.5 k | **0** | 0 | 4 → 0 | 312 / 0 / 0 |
| Ring Road | 4.48 → 4.27 M | 272 k | 39.0 k | **63.8 k** | 21.1 k | 9 → 25 | 385 / 64 / 10 |
| Oxford Street | 3.25 → 2.97 M | 326 k | 48.7 k | **51.0 k** | 28.8 k | 10 → 21 | 351 / 44 / 12 |
| Kwame Nkrumah Avenue | 5.04 → 4.65 M | 475 k | 85.7 k | **82.0 k** | 41.2 k | 14 → 28 | 385 / 88 / 31 |

**Ultra** (triangles)

| | the whole of one frame, with the cars as they were → now | vehicles: before | the view alone | now | what shows | draws of vehicles | vehicles in range / sent / showing |
|---|---|---|---|---|---|---|---|
| a1, a fridge at arm's length | 4.43 → 3.25 M | 1,182 k | 732 k | **0** | 0 | 25 → 0 | 484 / 0 / 0 |
| nh, behind a counter | 2.91 → 1.75 M | 1,156 k | 7.3 k | **0** | 0 | 24 → 0 | 543 / 0 / 0 |
| f3, a third fridge | 3.96 → 3.49 M | 466 k | 131 k | **0** | 0 | 15 → 0 | 443 / 0 / 0 |
| cw, a fourth | 3.38 → 3.06 M | 314 k | 62.5 k | **0** | 0 | 13 → 0 | 494 / 0 / 0 |
| Ring Road | 6.41 → 6.11 M | 398 k | 62.9 k | **91.6 k** | 53.8 k | 11 → 23 | 605 / 90 / 5 |
| Oxford Street | 4.70 → 4.17 M | 578 k | 97.5 k | **48.5 k** | 15.3 k | 14 → 22 | 604 / 62 / 12 |
| Kwame Nkrumah Avenue | 4.54 → 4.18 M | 418 k | 110 k | **61.6 k** | 26.6 k | 16 → 21 | 605 / 51 / 13 |

(The whole is one frame of now, over every pass, and the same frame with the vehicles' share of before put back: two frames cannot be held against
each other as wholes, since the nearest shadow map is drawn anew in every frame and the farther ones take turns, up to 0.8 M triangles between one
frame and the next. A street's traffic is another each time it is counted: its columns are of the same place, not of the same cars.)

By what draws it, High, before → now:

| | near and middle models | far model | cast shadows | soft patches | windows | drivers and riders |
|---|---|---|---|---|---|---|
| a1, a fridge at arm's length | 659 k → 0 | 123 k → 0 | 354 k → 0 | 0.5 k → 0 | 0.2 k → 0 | 0 |
| nh, behind a counter | 668 k → 0 | 101 k → 0 | 343 k → 0 | 0.5 k → 0 | 0 | 0 |
| f3, a third fridge | 7.1 k → 0 | 88.4 k → 0 | 91.3 k → 0 | 0.1 k → 0 | 0 | 0 |
| cw, a fourth | 3.6 k → 0 | 60.9 k → 0 | 62.3 k → 0 | 0.1 k → 0 | 0 | 0 |
| Ring Road | 41.5 k → 39.6 k | 110 k → 11.4 k | 120 k → 12.5 k | 0.2 k → 0.1 k | 0.2 k → 0.1 k | 0 |
| Oxford Street | 67.7 k → 34.5 k | 125 k → 7.8 k | 133 k → 8.5 k | 0.2 k → 0.1 k | 0.3 k → 0.1 k | 0 |
| Kwame Nkrumah Avenue | 51.7 k → 49.4 k | 204 k → 16.0 k | 219 k → 16.3 k | 0.3 k → 0.2 k | 0.1 k → 0.2 k | 0 |

showing and not drawn: none

## Found on the way

- **Far shadows shone through walls.** The flattened shadows are drawn with a depth offset that grows with the slant (`castMaterial`:
  `polygonOffsetFactor -2`), and hundreds of metres off, seen edge on, that brings a pixel or two of one in front of the wall it lies behind. Behind
  the solid walls near by they are gone now; elsewhere they still do it, as before. The checkers count them apart.
- **The people's shadows are drawn at night too**, at no strength, as the cars' were. Not touched (people are Adam's).
- **A bridge's lanes are level across nearly everywhere**: the TypeScript compared a rounded height with an unrounded one, so the rule meant for
  bridges ("the edges of a road on a deck take its middle's height") ran for nearly every lane. Ported as it was; the lanes' record is level
  across anyway.
- The pressed grass and the fallen leaves went through every vehicle in the snapshot; the list is longer now, so both stop at the near ones
  (`StreetLife.nearVehicles`), which come first, but only while no far one can touch them. "Near" is a straight line from the camera and the grass is
  pressed round the spot below it, so from about 140 m up the first form of this would have lost the marks under a car park. The look from above
  found it: each list now says where its far ones begin (`C.mid`), and from high up all are gone through, as before. The pressed map is the same to
  the byte at the street and from 60 to 330 m up; with the first form a whole car park's marks were gone from 200 m.
- **A quad's rider sits higher than the quad's model says** (1.93 m, with their hair; the walls' test took 1.70). A rider's head over a low wall
  could have been left out. Found by measuring every model against the room it is given (`carbounds.mjs`), put right (`cull.rs` `ridden`), and held by
  a test that fails without it (`a_rider_over_a_wall_shows`). Their hair and shadows are drawn only while one of the quads is needed.
- `tools/editor/vehcheck.mjs` (the car editor's check) stops at its last click: the vehicles' window has been restyled since it was written. Its eight
  pictures are taken before that and are right.

## What the same would give the people

Counted at the same views, not changed: how they are drawn is Adam's (`wasm/accra-sim/src/out.rs`, the people's part of `write_out`).

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| a1 | 17 / 1 / 0 k | 45 / 3 / 0 k | 176 / 7 / 0 k | 179 / 13 / 0 k |
| nh | 16 / 5 / 3 k | 39 / 5 / 3 k | 216 / 77 / 52 k | 336 / 74 / 50 k |
| f3 | 24 / 2 / 0 k | 58 / 4 / 0 k | 241 / 37 / 0 k | 286 / 44 / 0 k |
| cw | 16 / 2 / 0 k | 36 / 8 / 0 k | 181 / 33 / 0 k | 249 / 33 / 0 k |
| Ring Road | 8 / 8 / 4 k | 19 / 16 / 5 k | 42 / 33 / 6 k | 68 / 56 / 13 k |
| Oxford Street | 17 / 14 / 10 k | 32 / 26 / 15 k | 108 / 97 / 70 k | 210 / 166 / 100 k |
| Kwame Nkrumah Avenue | 13 / 12 / 6 k | 30 / 21 / 15 k | 17 / 11 / 6 k | 125 / 110 / 58 k |

(Triangles of their bodies alone, without hair; drawn / of those in the picture / of those showing.) The bins of `cull.rs` and the walls would do for
them as they are: at the beach more than nine tenths of what is drawn of them is out of the picture or behind walls; on a street about half.

## Costs

- The simulation's worker: a class for each vehicle and shadow in range, and the walls' round picture, with each list (20 times a second). Not timed.
- The page: `cut` once a frame over about 130 groups, one number each; no loop over vehicles. Up to 16 draws more (a far car's role at a time).
- The snapshot: +4 kB on Low, +8 on Medium, +12 on High and Ultra (28.7 → 32.8, 45.1 → 53.2, 81.9 → 94.2, 122.9 → 135.2 kB), twenty times a second.
- Memory: 0.3 to 2 MB of walls in the simulation's worker, 4 MB in a generation worker once every hand-built model has been gone through.
- Modules (bytes, before → after): sim 771,139 → 810,566; ground 317,155 → 330,297; tops 29,354 → 47,440; lights 42,178 → 56,588; cars, new,
  22,942. No pack changed.

## Files

New: `wasm/accra-sim/src/{cull,walls,lamps,stand}.rs`, `examples/cullcheck.rs`; `wasm/accra-tops/src/uprights.rs`, `examples/uprights.rs`;
`wasm/accra-ground/src/street.rs`; `wasm/accra-lights/src/lamps.rs`; `wasm/accra-cars` (built to `src/wasm/cars`, key `cars` in
`tools/build-wasm.mjs`); `src/render/solidWalls.ts`; `src/npc/{carLevels,streetGround}.ts`; `src/workers/cars.worker.ts`; the checks
`tools/occlusion/{carcheck.js,cars.mjs,carwatch.mjs,carring.mjs,carbounds.mjs,lampcheck.mjs}`, `tools/terrain/streetcheck.mjs`,
`tools/npc/carload.mjs`.

Changed: `src/npc/{life,layout,materials,assets,headlights,rider}.ts`, `src/core/quality.ts` (`lifeCull`), `src/workers/{sim.worker,gen.worker,protocol}.ts`,
`src/gen/{tops,groundKernel}.ts`, `src/render/{occlusion,landmarks,grassPress,leaves}.ts`, `src/render/lights/{index,records}.ts`, `src/main.ts`,
`src/editor/vehiclePreview.ts`, and two callers of what was replaced: `src/playground/shoreThings.ts` (the car on the shore's own page) and
`tools/npc/jamprof.mjs`; `wasm/accra-sim/src/{lib,out,rides,sound}.rs`, `wasm/accra-tops/src/lib.rs`, `wasm/accra-ground/src/{lib,crossings}.rs`,
`wasm/accra-lights/src/lib.rs`; and the built modules `src/wasm/{sim,ground,tops,lights,cars}`.

## Open

- **People and their shadows** are still drawn out of the picture, behind walls and, at night, with no strength (above). The bins and the walls would
  do for them as they are.
- **`viewCull.keeps` in 16 systems' loops** is still TypeScript: proposed as a session of its own.
- The authored buildings' windows and doors count as open, and so do the open-sided bars: a car behind glass is drawn, always.
- On Low a car's soft shadow lies a little beside it (the old build draws the same): not touched.
- Not seen: Ultra from every side at more than one place, Low and Ultra at night, any preset in the rain, Safari, a phone.

## Performance report

```
Perf: the street's vehicles that cannot be seen are not drawn (Quality.lifeCull)
Scales with: vehicles in range (traffic + parked: at most 192 / 352 / 608 / 960 on Low / Medium / High / Ultra), in the simulation's worker, a list
  (20 a second); on the page, the groups they are drawn by (about 130)
Frame, before -> after: not timed, by Kobina's rule (no benchmarks until he says so)
Triangles, before -> after (the whole of one frame, High): a1 3.29 -> 2.15 M, nh 2.93 -> 1.82 M, f3 2.82 -> 2.63 M, cw 2.24 -> 2.12 M; vehicles
  1,137 k, 1,113 k, 187 k, 127 k -> 0 at all four; the streets above
Draws of vehicles: 27, 23, 5, 4 -> 0 at the fridges; 9 to 14 -> 21 to 28 at the streets on High (a far car's role at a time)
GPU / heap MB: the packs are as they were; +0.3 to 2 MB in the simulation's worker, +4 MB in a generation worker
Main thread: one count a group a frame, no loop over vehicles   Worker: a class a vehicle and the walls' picture, a list   Download: +0.1 MB of wasm
Per preset: 2 (view and walls) on all four; 1 the view alone; 0 as before, bit for bit
Bench flight: not run, by the same rule
Not measured: every time above; any machine but this one
```
