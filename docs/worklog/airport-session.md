# Airport session

## 31 Dec 2026: the plane, in its playground
Kobina: "i've added a plane model to the ext drive. start with it. it lacks interior though". Page: `playground/plane.html` (dev server `npx vite --config tools/vite.airport.config.ts --port 5431`). Not in the game or the editor: he sees it first.

**From outside**: the CRJ-900 off his drive (`Airplane CRJ-900 Cityjet.zip`, 13,687 triangles). Its page: "Airplane CRJ-900 Cityjet" by artoud on Sketchfab, CC BY (same name, 8,254 triangles; the earliest of several copies); credited in ATTRIBUTION.md and public/credits.html. The real airline's paint was taken out of its picture. Only the shell is used (hull, wings, fin, engines); wheels, legs, painted fans and the glass laid over the cockpit are left out.
**Made here** (`wasm/accra-airport`, nothing like it in the packs or on the drive): 86 seats, cabin, pantry, flight deck, wheels and legs, fans, stairs; the light inside, worked out once (`accra-bounce`). **Reused**: the mall's mesh and finishes (moved word for word to `wasm/accra-rooms`; 41 mall tests pass), `CopyStore` for the seats, the wear noise, the game's sky, light and post.

Shell, his remesher, each step from the source: 3,400 triangles (0.01 mm off on average, 0.2 mm at most), 1,899, 1,000 (0.31 / 4.7 mm). The step below 1,000 broke the engines.

**Order**: `planehull.py split`, `keepuv.mjs`, `planehull.py sheet`, `planehull.py pack <dir> 3400 1900 1000` (the counts ASKED for, not reached), then `cargo build --release --example planepack` and `planepack <shell> <inside>` (`--quick` for a rough bake). Checks: `planepoke.py` (nothing of the inside through the hull), `planewalk.mjs`, `planeshots.mjs`, `planecost.mjs`.

Perf: plane (`Quality.plane`), M3 Pro, 1600 x 900, the same page with and without it, ms a frame
| | low | medium | high | ultra |
|---|---|---|---|---|
| on the stand | 0.16 | 0.28 | 0.17 | 0.17 |
| at the stairs | 0.60 | 0.62 | 0.53 | 1.45 |
| aboard, the middle | 0.59 | 0.63 | 0.78 | 2.89 |
| aboard, from the back | 0.70 | 0.78 | 0.89 | 3.04 |

One plane, an empty apron. Download 3.8 MB (inside 3.1, sheet 0.57, shell 0.14). Not measured: several at once, in the city, other machines; no bench flight (it is not in the game).

**Learnt**: a part's label comes from the finished piece's own box, not from the nearest triangle of the source. A turned profile's outside is on its left as it runs (dishes were inside out). The lighting's `flag` clears `castShadow` on what is in the scene, or a direct child of it, unless its name is on the list: what casts goes inside a group.

**Open**: lavatories have doors and no inside; the nose wheel's doors are plain and boxy; the engine's lip shows corners close to; the flight deck is dark by day; no lamps of its own outside at night; Low and Medium have no sun shadow, so it looks light on its feet there; not yet objects with named parts in the editor. The plane is 1.6 m narrower across the wings than the real one (the maker's).
`npm run check -- types plain`: 25 of 26; `homewaste` fails on `insts_ptr` missing from the houses' module, which this session has not touched.

**The jumbo** (his drive's `airplane_jet_lowpoly.glb`, a 747 at true size, by 00amza on Sketchfab, CC BY). Kobina, told that its part names look like another game's: "use abeg", so it is used. Neither plane is pushed: `public/models/planes/` is ignored by git; they go to an asset folder kept offline with a backup online (where: his to say).
`tools/airport/jumbohull.py` (split, sheet, pack), `src/airport/jumbo.ts`, `livery.ts` `jumbo` for each airline. Remesher steps, looked at side by side: 5,715, 4,400 (the same), 3,300 (engines begin to corner), 2,500 (nose and engines break, though it says 3.8 mm off: that figure is not to be trusted alone), 1,900 (ruin). With the wheels out: 3,999 near, 2,999 far. Its painted fans and eight-sided wheels are left out; the regional jet's fan (x 2.3) and wheel (740 / 444 / 296 triangles, 18) stand there.
Added ms (1600 x 900, M3 Pro, with and without by turns), worst of three views: low .24, medium .19, high .42, ultra .59. 3 draws. Not measured: several at once, in the city, the bench flight. Weak: the engines' outline has 12 sides close to; no inside and no open door; legs plain; no lamps outside at night.

Trotro Air is **Sky Trotro**, its tail in kente (his words, 31 Dec 2026): drawn in `livery.ts`; the only kente we had is the brick wall of Terminal 1 (`kotoka_t1t2.py`: three brown bricks in a stepped check), not a cloth one could use. The first cloth, of many small figures, was "too noisy" (Kobina); it is now big blocks and wide stripes laid out after a pattern he put on his drive (`images (13).jpeg`, a watermarked stock picture: looked at only, nothing of it used), in the airline's blue, gold, red and a green.

## The check-in hall (31 Dec 2026), `playground/airport.html` on :5431

Kobina: "you can see more interior in videos and other pics online". Followed most closely: a walk through the terminal at night (youtube.com/watch?v=tXD9Ys4cIuY; at 262, 275, 293 and 310 s the hall from the gallery and its end wall). Also B4YNxGtnesU (airside), UCJM2KDdlA8 (arrivals, immigration), XRRodE5dyx4 (roof, a gate). Links only: no picture is in git.

**Made**: `wasm/accra-airport/src/hall.rs` (shell, roof, islands, booths, furniture, signs' and lamps' places, what is solid, walking), `src/airport/{hall,hallShader,hallBoards,floorMirror}.ts`, `src/playground/airport.tsx`. Own axes: x along the building, y from the passport wall (0) to the glass front (52.8).
**Reused**: the mall's material (`More`: finishes and reflections of another building, the mall's own programs unchanged), its noise, its way of taking reflections, the baked light and its tracer, `accra-rooms`' shapes, the core's plan of the frame, his drive's check-in desk (through the remesher; it stops at 3,038). New because nothing we had would do: the floor's true mirror (the puddles' one only sees what is on the screen), hedge, trolley, machines, booths.
**After a change** to walls, colours or lamps: `node tools/build-wasm.mjs airport`, `node tools/airport/bake.mjs --paths=192` (about 30 s), `node tools/airport/hallshots.mjs <dir>`.

Perf: the whole page, not an A/B (1600 x 900, M3 Pro, ms a frame, a read-back each), worst of three views, still / turning: low 1.9 / 2.0, medium 3.4 / 3.4, high 4.9 / 5.6, ultra 6.6 / 7.7. 21 to 31 draws, 0.43 to 0.95 million triangles in all passes. `Quality.airport`, `airportMirror` (off on Low and Medium; rests while nothing moves). Download: desk 0.26 MB, light 3.4 MB, reflections 3.1 MB, module 0.17 MB. Taken before the last colour changes. Not measured: with people, in the city, bench flight, other machines.

**Open**: nobody in it; no security cameras yet; doors, belts and boards do not move; not yet editable parts; the rope lanes cross the dark band and are not a proper maze; nothing outside the glass; the passport lobby and the food court are plain rooms behind; no gallery; the eaves of the outside model are about 2.5 m lower at the glass front than this roof, to be settled when it goes in the city.

## The baggage belts are Kobina's model (31 Dec 2026)

Kobina: "why are you not using the baggage belt model I supplied?" A belt had been drawn here instead, to its shape, without telling him. It is out; the belts are his model: "Baggage carousel bend" by Horrd (CC BY 4.0), one 90 degree bend, 29,924 triangles.
`tools/airport/beltsplit.py` takes it apart (one plate, the bend's frame, a foot, a bolt, and the frame's section as numbers); `tools/models/stepdown.mjs` brings each down; `tools/airport/beltpack.py` packs two levels (100 KB, `public/models/airport/belt.bin`, not in git). `moves.rs` `carousel` stands the bend at the four corners, draws the section out between them, and moves the plates.

| piece | as it came | High, Ultra | Low, Medium | what gave at the next step |
|---|---|---|---|---|
| plate | 656 | 150 | 70 | its round corners |
| bend's frame | 6,020 | 1,500 | 520 | bands on the curve |
| foot | 680 | 220 | 100 | its stem |
| bolt | 288 | 120 | 44 | its round rim |

**Ours still**: the straight sides (its section), the colours and the grain (its two pictures were plain rubber and steel: no picture is sent), the number box and the pots inside the loop (the gallery's pots).
**Learnt**: marks drawn from a plate's own place repeat on every plate, a row of spots down the belt: finishes from 40 up now know which copy they are on (`mOwn.w`, `src/mall/material.ts`). The cameras' own view test went: the renderer says whether a screen was drawn.
**The cameras' pictures were lit wrongly** (hard diagonal, washed out), and so were the floor's mirror and the reflections taken for the polish: the lamps' table is made for one eye and one picture size. `LocalLights.frame` now takes a smaller picture's size, and each of these asks for its own. All three places' reflections were taken again. The mall's page passes its size too, but the mall's own reflections have NOT been taken again.
Each belt has plates of its own ("plate 1" to "plate 4"): out of sight not drawn, standing not sent again.

Perf: belts. Scales with: belts in view (4), 340 plates each. By turns on one page (`tools/airport/hallcost.mjs`), 1600 x 900, M3 Pro, the machine busy (load 14 to 20):
all four belts, ms: high 0.50, low 0.15 (0.58 before the split), medium 0.53 and ultra 0.81 (both before the split). Whole page at "A belt" before the split: low 3.2, medium 5.2, high 8.5, ultra 10.0. High is over its 7.0 and Low over its 3.0, but the untouched check-in hall read 8.2 to 8.5 on High in the same hour against 4.9 earlier in the day: to be measured again on a quiet machine before anything is concluded.
Checks: airport's 6, mall's 41, types, core, scripts, host, export, packs, windows (the app), google, together pass. Failing: `homewaste` (houses), `engine` (a page that does not open in 5 s), `jail` (webview silent), `mac` (not done in two minutes), `motion-windows`; not shown to be this session's or not.
**Open**: a second, quiet measurement; the same with people; named parts in the editor; people, last.

## 1 Jan 2027: it is three places, not one building

Kobina: "most things are missing, no way to go from arrival to departure, stairs and elevator missing. elevator to gallery missing. no connection between parts which appear to be in isolation. why?" He is right. Why: each place was built as a scene of its own (`?place=`), on the plan's axes but with no common heights; the report said "positions of stairs and lifts not known" and that was left standing, never told to him as a hole in the building.
The operator's two plans were opened again (guide, pages 14 and 15): **no stair or lift is marked on either**. Their places have to come from Kobina, a video, or be chosen.

Held against `rooms.json` (x = s - 188, y = -d - 56.6). **Missing**: every lift; any way between arrivals and departures; all toilets (2 blocks on departures, 6 on arrivals); pre-screening at the doors (x -25 to 25, y 42 to 53); the pier past x = +-88 (the plan goes to +-188), and the shops and gates out there; the jet bridges and the way off a plane to the upper arrivals level; bus lounges, business lounge level, clinic, prayer, baby care and play rooms; the CIP rooms. Lost and found is not built as a room (only a shut "Baggage Services" front). **Twice**: departures' passport control, as the hall's lobby and again airside.
**Heights that do not agree**: our outside model has departures 7.5 m over the forecourt; the inside's arrivals hall is 8.4 m tall under it, and the apron lies 5.2 m below the gates.

Quiet machine, whole page, 1600 x 900, M3 Pro, ms, worst of three views in each of the three places: low 2.8, medium 3.8, high 6.0, ultra 8.0 (gates 3.0, 6.5, 7.0, 14.0). All four belts on High: 0.44. The figures over the gates on 31 Dec were the busy machine.
Found, not mended: `wasm/accra-airport/src/holes.rs` (`cargo test --release whole -- --ignored`) looks all round from everywhere one can walk: walls drawn from one side and seen from the other (over the way from security to the gates; the passport wall from behind; the escalators' sides in arrivals), and one can walk inside the ends of the check-in islands and the camera room's wall. "Chale Duty Free" is stretched to twice its width.

### The same day: joined, and the mall's shops in it

**Joined.** One walkable building: aircraft, bridge, upper arrivals, passport hall, claim, customs, greeters, kerb, and up by stairs, escalator or lift to departures, the gallery, security and the gates. `cargo test --release` in `wasm/accra-airport` walks all of it (15 tests): the whole way from the aircraft to departures, every room from the kerb, every lift, no place inside a solid thing, nothing seen through from behind.

**Reused, in place of what had been drawn here**
| was | is now | from |
|---|---|---|
| shop fronts, shelves, goods (gallery, duty free, gates, claim, greeters) | branches of Chale City Mall's own shops | `src/mall/branch.ts`: the mall's crate, fronts, fittings, goods, drinks, racks, boards |
| forex at the claim and outside | the mall's bureau, with its cash machine | the same |
| hedges | the food court's | `src/mall/green.ts` |
| plants in pots | strelitzias, fern, monstera | `public/veg/shrubs.bin`, `src/airport/plants.ts` |
| lounge armchairs and tables | the mall's sofa and low table (`pack-sofa`, `pack-lounge`) | `Branches.pieces` |
| slatted benches | the gates' seats | |

**Looked at and kept as ours**: bins (the game's are 240 L wheelies, skips and drums for the street: `wasm/accra-bins`; the mall has none), pots, the counters in the hall's wall (forex, mobile money, left luggage: an open counter, where the mall's bureau is a whole shop), the lounge's bar.

**Mended**: walls seen from behind (`BACKS`, 4 mm behind, so a wall is a slab and the light bake is not confused), black strip over the gallery's windows, gaps at the toilets' front, slit and torn reflections at the gates, black smudges on the bridges (light kept every 0.5 m up, `bleed=3` in `wasm/accra-bounce`: a point in the dark just outside a narrow room takes the light beside it; points shut in a gap are left out), the pier's reflections on the bridges' walls, chairs inside out (the mall's too), the island ends 1.1 m out of place.

**Drawn for nothing, put right in the mall's code**: a branch's inside is drawn only from before its front or within it, and where the picture reaches (`sight.rs`; before, every shop of a part that was in view), and past `Quality.mallPanes` it is the mall's picture in the window, painted at load. In from the kerb: Low 419 to 124 draws, 1.51 to 0.67 million triangles; High 897 to 307 draws, 4.20 to 2.50 million. `tools/airport/hallparts.mjs` says what each part costs.

**Perf: not settled.** The quiet figures above (2.8, 3.8, 6.0, 8.0 ms) are from before the joining and the shops. With the shops, before the cut, at load 14: Low 6.8, Medium 7.8, High 11.5, Ultra 13.7 (over the gates of 3.0, 6.5 and 7.0 on the first three). After the cut only a run at load 36 to 41, which says nothing. To be taken again on a quiet machine before anything goes in the game.

**Open**: that timing; one dark corner by the aircraft's door; the pier past x = +-88, bus lounges, clinic, prayer room, lost and found; named parts in the editor; people, last. The undersides of the bridges take some of the light from inside (`bleed`).


### 1 Jan 2027, night: bridges, check-in machines, doors, bins, the monstera

- **Bridges** (`wasm/accra-airport/src/bridges.rs`): mine are gone; the links, rotundas, jet bridges and towers are laid from the outside model's own table (`blender/landmarks/kotoka_t3.py`), six links and seven bridges,
  about 9,000 triangles. The leaning steel is true cuboids (8 triangles, no ends), by Kobina's word. The links' glass is held in a frame: a rail under and over it from wall to wall, an upright at every post and halfway.
- **Gate doors**: hung in a steel frame that fills the opening (`moves.rs` `jambs`), handles at the middle on both leaves, the way behind bent to meet the askew black block, a lamp in it. The camera room's door too.
- **Stairs** (all of them, `moves.rs`): the top step had no tread, and the landing was open underneath. Closed.
- **Check-in machines** (`machines.rs` `kiosk`): Kotoka's own, from the picture of its first day (CitiNewsroom, Dec 2023, seen only): lime cabinet, blue hoop, silver door with the mark, passport ledge. Under 360 triangles, hoop corners
  by three flats (he allows 1 to 3 levels of chamfer). Approved: "great job".
- **Bins**: both of the airport's own are gone; the train station's green bin stands everywhere (`accra-train` `station.rs` `bin`, its outline copied into `hall.rs`).
- **Monstera**: his drive's "Monstera Deliciosa Potted Mid-Century plant" (Giora, CC BY 4.0; not in git), in its own pot and stand, in place of ours in the vases (every second one). His remesher, a part at a time with the maker's
  places kept: 9,310 -> 2,759 (leaves 1,300, stems 1,000, stand 140, pot 320) and 1,506. The stems give first (fat from 700). `tools/airport/monsterapack.py`; 106 KB and 1.5 MB. The albo of his drive (1.98 million triangles, no
  pictures, its splits partly painted) was looked at and left.
- **Tunnel walls**: corrugated siding of their own (finish 57), in place of the escalator's comb, which shimmered.
- **Not done yet**: levels by distance and the cutting of desks, posts, nozzles, trolleys, seats and belt feet; the timing on a quiet machine; the full ring of pictures after the new light.

### 1 Jan 2027, later that night: toilets as the station's, levels by distance

- **Toilets** (`wasm/accra-airport/src/toilets.rs`; Kobina: "the toilets have no doors. the toilets equipments have to match the train station one. the toilet cubicle as well, maybe except the color"): the fittings are
  the station's own files (`wasm/accra-train/src/fix/*.bin`, nothing copied, `include_bytes!`), put together as its `fixes` does; its cubicles to its measures (board, pilasters, feet, rail, lock with the green dial, hinges,
  hook) in teal and plum; its timber door on every way in. Every leaf opens for whoever comes near (`Build::hinged`, one leaf; `Door::one`). Where the ceiling is under 2.9 m the Men and Women boards stand beside the doors.
- **The core's store** (`CopyStore`) draws all that rests in the three halls: only what is in the picture, near or from farther off. `Hall::fars` gives each part its light form (what the lowest preset draws; his fittings'
  `_far` files; the desk's and belt's own steps of the remesher). Steps and belts that run stay as they were. The light's bake still sees every copy (`Hall.still`).
- **Light forms drawn for it**: seats, trolley, rope post, air nozzle. The seats' arms and feet are flat bars close up too.
- **Slits found by `holes.rs` and closed**: 2 cm between the shops on the arrivals kerb, 6 to 16 mm behind the frames of the upper gate doors, 10 cm of floor missing where the hall meets the stairs to arrivals.
- **Traps**: `hallshots.mjs --stand` `up` is added to the eye's height (0 for a walker). In zsh a command kept in a variable is one word: use a function.
- **The desk** went through the remesher again (`stepdown.mjs`, sheet `pipeline/cache/airport/desk/desk_steps.jpg`): 37,688 as it came; 1,942 near (0.6 mm off on average, 3.1 at most) and 1,000 far (0.6, 4.6); at 496 its front gives. It was 4,500 and 3,038.
- **Mirrors** (finish 58 `MIRRORED`): the toilet worked out behind the glass, as the station's are; where on it and how large the room is ride in the pane's colour. **Panels** (finish 42): the dirt along the foot was measured from departures' floor, so arrivals was smudged all the way up; now from its own floor.
- Light and shine baked again for every hall (before the mirrors and the desk's new steps; the walls did not change after).

Perf: the halls' repeated things through the core's store (`node tools/airport/hallstore.mjs`, old and new by turns on one page, 9 rounds of 12 pictures, 1600 x 900, M3 Pro, load 3 to 6, ms a picture with a read-back)
| view | low | medium | high | ultra | triangles, high |
|---|---|---|---|---|---|
| In from the kerb | 2.7 to 2.2 | 4.0 to 3.4 | 8.0 to 6.8 | 9.5 to 8.4 | 3.67 to 1.35 M |
| Passport hall | 3.0 to 2.2 | 4.6 to 3.7 | 8.3 to 6.5 | 9.9 to 8.0 | 4.15 to 1.25 M |
| The whole claim | 3.5 to 2.9 | 5.6 to 4.8 | 9.6 to 7.9 | 10.8 to 9.3 | 4.50 to 1.81 M |
| In the toilets | 3.9 to 3.5 | 7.2 to 6.5 | 8.6 to 7.9 | 10.4 to 9.6 | 2.27 to 1.02 M |

Scales with what is in the picture, not with how much the terminal holds. wasm 1,026 KB (the fittings' files are 600 of it). Not measured: p99, other machines, the bench flight (not in the game yet).
Open: inside a shut toilet the hall outside is still drawn (about 300 draws): a room whose door is shut should hide the rest, in `terminal.rs` `seen`. A SALE window's poster stand stands partly in a shelf (the mall's fit-out).
Checks: `npm run check` 46 of 46; `cargo test` 19 of 19.

## 1 Jan 2027, next, in the order he gave

1. The still-to-do list. 2. Into the aircraft, off a bridge and up the boarding truck from his drive. 3. Everything remeshed; octahedral pictures for far things where they pay. 4. **The cockpit and flying it, as the train was done** (his word, while 1 was being built): the cabin and the flight deck joined to the terminal now are what it starts from.

### 1 Jan 2027, morning: the list done, aboard, the truck, what remeshing and far pictures are worth

- **Rooms** (`busway.rs`): two bus lounges under the pier's ends, clinic, prayer room, lost and found. Light baked for each.
- **Aboard**: the two docked jets are walked into off their bridges, the third stands away on its own folding stairs, the jumbo has Kobina's boarding truck at its door (`truckpack.py`, `truck.ts`; 46,510 triangles as modelled, 2,393 + 6 of glass;
  treads and cab glass are the source's own, since the remesher drops a triangle from every stacked box). The jumbo has no inside: its door stays shut. The truck is Sousinho's, from the Sketchfab Store (name and triangle count match); credited.
- **Editing** (`edit.rs`, `edit.ts`, `airportEdit.tsx`; `halledit.mjs`): things are picked, moved, turned, copied, deleted, undone; what blocks a walker goes with them. Kept in the browser until the airport is in the game; world.json then.
  A big thing that is moved leaves its baked light behind. Doors, steps, belts and bolts are fixed.
- **Blank black posters in shop windows** (the mall's too): 33 shops have no poster painted, and many others only one of the two. `Kit::bill` takes the other one, and no stand is put where there is neither.
- **The apron is drawn only where it can be seen** (`terminal.rs` `apron_seen`, by the lines of sight through the opening to passport control and past the shops' wall). `hallapron.mjs` holds 208 pictures with and without against each
  other, time stopped: all the same. A first, simpler rule failed it (a jet seen from the check-in floor), so the tool is to be run after any change there. It saves up to 48,000 triangles.
- **The clinic** counted as open because it has a window, so the hall was drawn behind it: frosted glass closes it. 1,441,000 to 193,000 triangles, 493 to 63 draws (High).
- **Night**: the apron was black and the cabin dim. Eight masts (`busway.rs` `MASTS`), the game's own `pitch_mast` at 18 m, lit by night only: none on Low (no lamps there), one head reaching 45 m on Medium, one of 70 m on High, two on Ultra
  (two heads cost Medium 2 to 3 ms a picture, noise about 1, load 25: `hallmasts.mjs`, which takes 'off' twice; a first run without that said 5 ms and was noise); the cabin's lamps follow the page's exposure. Floods on and off held side by side
  in the rotunda, a link and a lounge: nothing changes indoors but what is seen through the glass.
- **Cabin**: sky showed at both ends of the panel between the two ceilings; closed.

**Far pictures (octahedral impostors): not built.** `hallfar.mjs` leaves the far forms and the shops' goods out altogether, which is more than any picture could save. High, ms a picture, all / neither, load 8 to 17:
kerb 13.4 / 12.4, desks 14.0 / 13.2, gallery 15.3 / 14.9, passport hall 13.8 / 12.9, claim 16.1 / 16.1, along the shops 11.0 / 10.7, walk to the gates 12.1 / 10.7. At most 1.4 ms, mostly under 1, about what the runs
differ by, and the pictures themselves would cost some of it back. The far forms are already 62 to 328 triangles (the desk's 1,000). The time goes on pixels. Worth asking again for people, and for aircraft seen across the field.

**Remeshed**: desk 37,688 -> 1,942 / 1,000; truck 46,510 -> 2,393; monstera 9,310 -> 2,759 / 1,506; jet's shell 3,400 / 1,899 / 1,000; jumbo's shell; the mall's goods, furniture and machines. **Not**: what is drawn by our own code, flat and already at
its least (shell, roof, kiosks, gates). The jet's inside: done later the same day, below.

**People: not started.** They come as the station's did: a table of places in Rust for the city's own crowd of Adam's people, so with the wiring into the game and not in this playground, which has no crowd to draw them.
**Checks**: `accra-airport` 21 of 21, `accra-mall` 37; `hallapron` 208 of 208; `halledit`. `npm run check`, load 25 to 30: what failed is named in the last report; `phys` and `graphs` are another session's `accra-phys`, half written.

## 1 Jan 2027, later: the jet's inside remeshed, the jumbo's fake cabin, flying researched

- **Rule** (Kobina, CLAUDE.md "A room nobody can enter is a fake room"): a room no player can enter is a room box in the glass or an octahedral picture, never geometry. `no_shop_is_made_that_nobody_can_enter` holds the twelve shops to it.
- **The jumbo** cannot be boarded: a room box behind its windows (`src/airport/jumbo.ts` `cabin`): seats, ceiling lights, blinds. Perf, playground, 1600x900, M3 Pro, load 2.6, medians of 5 x 3 x 20 frames, its nose filling the view,
  plain glass -> room box: Low 0.55 -> 0.67, Medium 0.57 -> 0.68, High 2.96 -> 2.98, Ultra 4.19 -> 4.20 ms by day; at night Low 0.56 -> 0.65, Medium 0.52 -> 0.71, High +0.01, Ultra +0.01. No draw, texture or triangle of its own. Seen on all four, day and night, from its nose;
  close to the windows only on High by day.
- **The jet's inside** through the remesher (`tools/airport/planethin.mjs`; the full one is kept in `pipeline/cache/airport/plane/crj-inside-full.bin`). Triangles before -> after: cabin 50,080 -> 39,495; flight deck 7,486 -> 5,843; a pair of seats
  7,852 -> 6,038 near, 2,064 -> 1,534 middle; gear 14,544 -> 9,069 and 4,948 -> 2,435; fan 1,908 -> 386 and 1,028 -> 300; stairs 1,068 -> 618. File 3,130 -> 2,349 KB. How far off: cabin 1 mm, seats 2 and 8, deck 4, gear 7 and 14, fan 5 and 9, stairs 2.
  A coarser step was turned down: the door seams broke into dashes and gaps showed by the window panels. The cabin gives only a fifth because it is about 1,700 separate small flat pieces. The picked pack was seen beside the source in eight views: cabin (4), doorway, flight deck, main wheels, fan; its stairs and the middle and far levels were not.
- **The boarding truck** is Sousinho's on the Sketchfab Store: credited in ATTRIBUTION.md and public/credits.html. Its licence text was not read. The file stays out of git.
- **Flying**: `docs/research/flying/` (README, four reports). Five calls for Kobina in it. Next: the physics in `playground/plane.html`.
- Checks: accra-airport 22 of 22; no type errors in the airport's files.
- **The terminal timed on a quiet machine at last** (High, 1600x900, load 2.3 to 2.7, `hallfar.mjs`): kerb 6.5 ms, desks 7.5, gallery 10.0, passport hall 7.7, claim 9.0, along the shops 5.7, walk to the gates 5.7. The 12 to 19 ms noted before were the busy machine.
  High's gate is 7.0: the gallery (1.59 M triangles; the shops' goods are 1.4 ms of it), the claim, the passport hall and the desks are still over and come down before wiring in. Only High was timed.

## 1 Jan 2027, later still: the jet flies (docs/research/flying, step 1)

Kobina: "go": all five recommendations of the research taken.
- **`wasm/accra-flight`** (new crate, 73 KB): `fly.rs` a rigid body with the air on eight surfaces, two engines, three wheels on springs, 120 steps a second; `help.rs` the help, which only moves the same controls; `jet.rs` the numbers; `eye.rs` five cameras; `lamps.rs` a runway's lamps.
  The game's worker is to import `fly::Fly` as it is; the page uses `Flight`.
- **Page**: `playground/plane.html`: Enter or "From the runway", "Coming in to land", "Already in the air". `src/airport/fly.ts` (keys, pad, camera), `flyHud.ts` (the train's readout's look), `runwayLamps.ts` (points, one draw). The runway, grass and blocks are the page's own; the city has its own.
- **Tests, 14**: take-off 12.7 s, 405 m, 128 kt; held level within 3 m for 90 s through thrust from 20 to 100 %; 45 degrees of bank in 1.7 s and out again; cannot be stalled with help, stalls and is saved by hand; lands from 250 and 400 m beside the line at 1.4 m/s; in 17 kt across and rough air at 1.3; stops within 960 m of the
  threshold; flown into the ground it is wrecked; five minutes of random controls break nothing.
- **Seen**: take-off, climb, turn, level, approach, flare, roll-out, from five cameras, High by day; the approach also at night; Low in one picture. In real time with real keys: off the ground (1 m) at 13.6 s.
- **Found by looking**: the readout under the panel; the chase camera so low that the jet hid the runway; the window camera against a seat's back.
- **Seats** follow the jet (`Plane.move`): whole matrices in the core's store, set again only while one sees in.

Perf: flying, playground, 1600x900, M3 Pro, load 2.5 to 3, medians of 6 x 3 x 20 frames, same view standing still -> flown
| ms | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Seat | 1.66 -> 1.60 | 1.52 -> 1.56 | 3.03 -> 3.03 | 3.33 -> 3.46 |
| Behind | 0.69 -> 0.71 | 0.70 -> 0.74 | 2.43 -> 2.45 | 2.87 -> 2.90 |
| Runway's lamps, off -> on | 1.59 -> 1.60 | 1.59 -> 1.60 | 3.70 -> 3.72 | 4.95 -> 4.94 |

Main thread about 5 us a frame (physics, camera, matrices); a step 0.27 us native. Scales with jets flown: one. No `Quality` field yet: it comes at wiring, with the flight deck. Not measured: the city from the air at 100 m/s, other machines, p99.

Open:
- Flaps, spoilers, ailerons, elevator and rudder do not move on the model; the wheels slide up and vanish instead of folding (step 3). No sound. A wreck stops it, nothing breaks (step 4). The flight deck's screens are still painted (step 2, next).
- From the seat the whole cabin behind is drawn (129,000 triangles in all): the flight deck's door must shut it off when the deck is built.
- Touch controls: `Flying.stick` is there, nothing on the screen moves it. The pad's buttons were not tried on a real pad.
- TypeScript left: `fly.ts` (keys, pad, the camera object), `flyHud.ts` (the DOM), `runwayLamps.ts` (GL), the page.

## 1 Jan 2027, after Kobina tried it: the seat, and the wall

Kobina: "I can['t] even sit in the cockpit seat plus walking to the edge of the plane, you almost fall out".
- **On foot is Rust now** (`wasm/accra-flight/src/aboard.rs`), in the jet's own frame: it holds wherever the jet stands, and in the air. Before, a body was a point between flat walls, 1.13 m out by the door, where the hull at eye height is 0.95 m from the middle: one looked out through it.
  Now the head stays off the curved wall, stoops on the flight deck, in the door and under a wing, and nobody walks through the belly or the wheels. The page's `floorAt` is gone.
- **Seats**: E takes the captain's or the first officer's (whichever one looks at), E gets up: standing still, or in the air above 150 m while the help holds the jet level. The eye goes over in 0.8 s. The jet can be taxied from its stand. E at the door opens and shuts it; it shuts by itself when the jet moves.
- **The shut door had no inside** (one looked straight out): `leaf` in the pack, 392 triangles, drawn while it is shut. **Daylight round the flight deck's rear wall**: a seal to the hull. **The bins' ends came 14 cm through the roof** (there before today): trimmed.
- **The terminal's way into the same jet** (`busway.rs` aboard) had the same flat walls: brought in to 0.86 m, and not under the overhead panel. Tested by `one_gets_aboard`; not looked at in pictures.
- The jet stands level on its wheels (it sat 5 cm nose down).
- **Proof**: `wasm/accra-airport/tests/aboard.rs`: every place one can reach (4,623 with the door open, 4,119 shut) against the real cabin, deck and seats: the eye never nearer than 13 cm to anything. `tools/airport/planewalk.mjs` walks it with real keys. `planepoke.py`: nothing of the cabin outside the hull.
- Left: two corners of the flight deck's floor 4 mm outside, and a pale patch low by its right window: both go with the flight deck's rebuild. From the seat hardly any of the instruments show: the same. Passengers' seats cannot be sat in by E yet.

## 1 Jan 2027: boarded and flown from the terminal, and the flight deck alive

Kobina: "i want to enter and fly from the airport playground"; "check the cockpit, you put something in between the seats. how can someone walk and sit there".
- **The way**: gate, bridge, jet, E (from anywhere aboard), S is pushed back by a tug, Enter goes straight to the runway, W flies, Esc is back at the gate, out by the door. All three CRJs (C4, C6, the one on its own stairs). `src/airport/depart.ts`, outdoors shared with
  the jet's page in `src/airport/field.ts`, our own `kotoka-t3.glb` as the terminal seen from outside (`terminal.ts`). Buildings and parked jets are solid (`walls`, Rust).
- **Between the seats**: the pedestal ends at the front of the seats, the inner armrests are folded up, and one walks in to 2.74 m aft. The head stoops 11 cm more there (the overhead panel was 9 cm from the eye).
- **The deck**: live screens (PFD, MFD, engines, standby, FMS, radios), levers, yokes, keys and autopilot by mouse. Text and dials share the train desk's drawing (`src/render/plates.ts`, `wasm/accra-plates`).
- **Found by the pictures and fixed**: daylight in the jet differed 75 times between the two pages; indoor baked light glared outdoors at night; E just inside the door did nothing on the terminal's page; an empty number bar on foot; the jet blown out white on Low and Medium.
- **Proof**: Rust tests of airport, flight, cockpit, plates, train pass; `tools/airport/boardlook.mjs` (whole trip, real keys; run on Low, Medium, High by day, High by night), `boardall.mjs` (all three jets, Medium), `deckcheck.mjs` (13 controls, real mouse, Low), `planewalk.mjs`, corecheck.

```
Perf: boarding and flying from the terminal (1600 x 900, M3 Pro, medians of 5 x 20 frames, whole frame, 15:00; taken before the last light and refresh changes)
Medium: gate 5.5, seat at the stand 6.1, behind at the stand 4.0, runway behind 2.4, runway seat 3.3 ms
High:   gate 11.4, seat at the stand 15.6, behind at the stand 13.3, runway behind 9.1, runway seat 9.8 ms. OVER High's 7 ms everywhere
High, behind at the stand, left out one at a time: terminal -2.4, floodlights -3.3, the other jets -1.8 ms
Live screens (on/off, another run): Low 1.0, Medium 1.5, High 0.7, Ultra 0.4 ms. OVER the limits set in docs/research/flying
Low and Ultra whole frames (another run, 3 x 40, seat at the stand): Low 4.5, Ultra 25.3 ms (Ultra's gate is 14)
Not measured: a before for the outdoors (it is new), after the refresh change, other hardware, the city
```
- **TypeScript left**: `depart.ts`, `field.ts`, `terminal.ts`, `flyHands.ts`, `flightDeck.ts`, `flyHud.ts`: GL objects, the DOM, keys and the order of things.
- **Open**: dotted cloud rows by the horizon (the sky's own; the jet's page shows them too); the seat is dark by day on High and Ultra; switches without lights; passengers' seats; touch and a real pad; flaps, surfaces and folding gear do not move; sounds (ask before a download); damage.

## 1 Jan 2027: one camera key for everything that is driven

Kobina: "I want to switch cams with C. from drive/pilot cam to chase cam to cinematic cam ... should be used throughout the game".
- **C (pad Y)**: one's own eyes, from behind, cinematic, and round again; the view asked for stays from one vehicle to the next. Cars, bikes and craft (`wasm/accra-phys/src/camera.rs`), the jets on both pages (`eye.rs`; V still goes round the wing's window and the tower too),
  the trains for the driver and for a passenger (`src/rail/trainView.ts`, `TrainView` in `wasm/accra-train`). On foot C does nothing: the walk is steered by the view.
- **One director**, `wasm/accra-cine`, for all of them: eight shots (low by the way as it goes past, a far one through a long lens, off the nose, alongside, by the back wheel, rising behind, far ahead, round it when it stands). It takes only what can be seen now and in the next seconds, both the upper and the
  lower half (a low barrier hid half the car), cuts when the view is blocked, and where there is nowhere to film from the chase view stands in. Water is a floor (two shots stood on the sea's bed). Aiming a gun gives the chase view.
- A train's view from outside in the city was the free camera; it is now the chase view, turned by the mouse. The keys drive from there too (they did not in the city).
- **Checks**: seven tests in the crate; `tools/camcheck.mjs` (car, jet, train, real keys); `tools/camcity.mjs --kind=car|bike` (the real city). Craft on `shore.html`, a train in the city as driver and passenger: by scratch scripts, pictures looked at.
- **Perf**: native, 400 boxes: 0.3 to 0.5 us a physics step, a cut 3 to 29 us; nothing when the view is not asked for, nothing drawn, the same on every preset. No frame times taken: a shot shows other parts of the city than the chase view does, as far as 85 m from a car.
- **TypeScript left**: `trainView.ts` (pointer events and the camera object), the key handling.
- **Open**: street cars and people are not looked for, so one can pass before the lens; poles and trees too. For trains only heights are known, not walls.
- **Committed apart**: the director, the jets' and the trains' views. The cars', bikes' and boats' part (`accra-phys` `camera.rs`, `game.ts`, `shared.ts`, `input.ts`, `tools/camcity.mjs`, `examples/cinecost.rs`) edits the same lines as the vehicles' insides session's driver's eyes, not committed yet: it goes in with that, and until then `camcheck.mjs` is run with `--only=jet` or `--only=train`.

## 1 Jan 2027: the jets in the city

Kobina: "i want to play from clay desktop"; yes to the airport and its jets in the game. "if the planes are too short to meet the bridge, why not scale them up?": one walks in them, so doors and seats would grow along (the sill is 2.3 m up, the bridges' ends hang about 4 m over the apron); the bridges come down to them instead, with the terminal's inside.
- **On the apron** (`src/airport/cityJets.ts`): three regional jets between the bridges on their own stairs, the jumbo and its stairs truck. F at the foot of the stairs boards, E takes a seat, S has the tug push back, Enter goes to the runway's end, Esc in the seat is back on the stand, out by the door. Flown from the real 03/21, towards 21.
- **Reused as they are**: `plane.ts`, `jumbo.ts`, `truck.ts`, `fly.ts`, `flyHud.ts`, `flightDeck.ts`, `runwayLamps.ts`, the flight's Rust; the player is carried as on a train (`accra-phys` train.rs), and the jets near one are solid by the same.
- **New in `wasm/accra-flight`**: the walls may lie in a frame of their own (`lie`; not used in the city yet), and roofs under its nose, tips and tail wreck it (`roofs`, `reach`). 25 tests.
- **Found by playing it**: no shadows (the lighting keeps the flags only of what joins a group already in the scene); the ground of the apron used for a frame on the runway; a steady wind reads as moving, so there is none; Esc in the seat opened the pause menu as well.
- **Checked**: whole trip with real keys on Medium (take-off after 378 m), landing on High and Medium (0.12 m/s, 0.13 m off the middle), into a real tower on High (wrecked). Pictures: five on High by day, eight on Medium.
```
Perf: the jets in the city (1920 x 1080, M3 Pro, with / without, medians of 3 x 180 frames, other sessions idle but the machine not quiet: load 7)
At the stairs: Low 3.69 / 3.44, Medium 3.21 / 3.10, High 7.33 / 7.10 ms. Under a jet's tail, High: 9.08 / 8.85 (over High's 7 without them too)
Draws: +10 Low, +20 Medium, +36 High. Triangles +0.02, +0.11, +0.14 M
Scales with: nothing of the city; four aircraft, fetched within 700 / 1100 / 1800 / 2600 m (Quality.jets)
Not measured: Ultra, the cockpit over the city, flying low at speed while it streams, the bench flight, waste.mjs
```
- **TypeScript left**: `cityJets.ts` (GL objects, the DOM, the order of things; the seven roof heights asked of `surfaceTops`).
- **Open**: the bridges do not reach the jets yet.

## What was missing, put in (1 Jan 2027)

Kobina: "fix the missing thing and add the sounds".

- **The runway's paint** (`wasm/accra-flight/src/field.rs` `paint`): threshold bars, 21 and 03, aiming and touchdown bars, the middle line, both edges, in the city's own paint material. For the 45 m the city lays it at (12 bars an
  end). It and the lamps have a reach of their own, along the whole strip, not the jets'.
- **What stands stops a jet** (`wasm/accra-phys/src/train.rs` `jet_step`): trees, poles, walls and the stairs truck. The truck can be climbed to the jumbo's door (a half step under its lowest one, which hangs 38 cm up), not walked through.
- **The jets in the editor** (`src/editor/modules/jets.tsx`, `panels/jet.tsx`): picked by a click, moved, turned, given another airline, hidden, undone; kept in `settings.jets` of world.json; the truck goes with the jumbo.
- **Night**: the eight floodlight masts of the playground's apron (one table, `wasm/accra-airport/src/masts.rs`, read by both; the game's own `pitch_mast`), solid; the aircraft's own lamps (`lamps.rs` `craft`, `src/airport/jetLamps.ts`:
  red and green tips, white tail, beacons while the engines run, white flashes once it moves, landing lights with the wheels down); the landing lights' beam as one of the game's moving lights, as the train's are.
- **The jets take the city's haze** (`hazed`, `src/render/materials.ts`): they had three's fog, full at the streaming's edge, so one 2.4 km off at night was a flat grey cut-out.
- **Put right in the core** (`src/render/stillMatrices.ts`): a thing placed by its own `updateMatrixWorld` was never told of to `src/core/scene`, so its box stayed where it first stood and it was left out of the picture. Found by the lamps
  missing from the tower. Anything moved that way was open to it.
- **Reused**: the city's paint material, `LightBook` and `pitch_mast`, the runway lamps' way of drawing points, the train's moving lights and its way of meeting solid things.

```
Perf: the apron's floodlights, at night by the stands, on and off in turns (5 x 240 frames, uncapped, M3 Pro, 1280 x 720), p50 / p99
Medium 2.41 / 3.42 -> 2.46 / 3.42 ms   High 4.26 / 6.40 -> 4.19 / 6.65 (nothing to be told from noise)   Ultra 5.56 / 8.51 -> 6.06 / 9.90   Low: has no lamps, 0
```
Checked: flown, landed, stairs climbed, trees hit (in the game, Medium), picking (Low), `tools/core/seen.mjs` High at three places (36 views, none differ), night pictures on all four. Not measured: the jets' lamps alone, the cockpit over
the city, low flight while it streams, the bench flight, `waste.mjs`.

## The jets heard (1 Jan 2027)

Kobina: "add the sounds", then yes to the downloads. Real recordings, all CC0 (`ATTRIBUTION.md`): `tools/airport/sounds` (list and cuts), packed by the mall's own script (`tools/mall/sounds.py tools/airport/sounds jets`) to
`public/data/v1/sound/jets.mp3` (1 MB, fetched the first time somebody boards).

- **Going on**: the flight deck's hum, the fans' whine, the roar outside and another in the cabin, the runway under the wheels. How loud, how fast and how dull each is: `wasm/accra-flight/src/sound.rs` (by thrust, speed, inside or out,
  how far, ahead or behind, coming or going). `src/airport/jetSounds.ts` plays them.
- **Once**: the engines starting, the seat belt sign, flaps, landing gear, touchdown, a wreck (the game's own crash recording).
- **Turned down**: 788872, the fly-over (mostly wind under 50 Hz); the distance and the change of pitch are worked out instead.
- **Checked**: `tools/airport/heard.mjs`, Medium and High: a whole flight, the level measured at each stage. Never clipped. Nobody has listened yet: the balance is by measurement, for Kobina's ear.
- **Cost**: 0.007 ms a frame on the main thread, aboard only; five going nodes on the browser's audio thread. Off with Quality.sfxVoices 0.
- **Open**: only the jet one is in is heard; the playground page is silent.

