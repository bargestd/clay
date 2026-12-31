# Chale City Mall, inside (27 Dec 2026)

Research and decisions: `docs/research/accra-mall`. Playground only: `playground/mall.html`; not in the game or the editor.

- **Made by**: `tools/mall/plan.py` (rooms, walls, lamps, shops.json) -> `wasm/accra-mall` (shell `lib.rs`, fit-outs and goods `fit.rs`, food and supermarkets `food.rs`, walking `step`) -> `src/mall`.
- **Light**: `tools/mall/bake.mjs` traces the whole mall natively (`wasm/accra-bounce/src/volume.rs`, about 35 s) into `public/data/v1/mall/light.bin`
  (212 x 12 x 234 points a metre apart, 19 MB, 5 MB or more gzipped). `RoomLight.setBaked` reads it as one room. Run it after any change to walls, colours or lamps.
- **Shops**: 64 on the ground floor can be entered; 33 are stocked: 19 clothes, phones and computers; 2 supermarkets (TrolleyMax, Komkom); 11 food places; the bottle shop. The court has 29 tables under parasols. Whole in 12 m (`Quality.mallShops` 2/4/6/8), plain to 35 m, then a picture painted at load.
- **Supermarkets**: goods stand in runs (0.6 m of one product is one copy); each is cut into lots of 7 m (other large shops 14 m), drawn whole near and as one box a run further off.
- **Lamps are all baked (evening)**: straight light and bounced, none live. Live they were 6 to 13 ms of a High frame (`no lamps` in the timer). Medium reads the volume too. What is given up: the crisp pool under each lamp.
- **Menus, posters, aisle signs**: `src/mall/boards.ts`, one picture (about 27 MB on the GPU on High and Ultra, a quarter of it on Low and Medium).
- **Perf** (M3 Pro, 1080p, median, six frames and a one-pixel read back; before -> after baking the lamps, High): main door 9.7 -> 4.2 ms, west door 11.3 -> 4.2, court 7.2 -> 3.4, Slimfitti 17.2 -> 3.9,
  Senor Shito 13.3 -> 4.3, TrolleyMax aisle 4.2 -> 4.2. Worst place on each preset: Low 2.1, Medium 3.2, High 4.3, Ultra 8.6 (gates 3.0, 6.5, 7.0, 14.0). Draws up to 239, triangles up to 795,000.
  The mall alone: no city, people or sound. The older frame-interval figures were bursts and are void.
- **Checks**: `tools/mall/shots.mjs`, `tools/mall/time.mjs`. Three Rust tests.

## Open
- No lower row, people, sound, shutters or hours. (Shops, upstairs, cinema and kiosks: built 28 Dec, below.)
- No sun falls in the court, nothing is reflected in the glass or tiles. The hall is a little dim and uneven.
- light.bin: smaller form before it ships (the sky's block only where the court is; half the height outside the hall).
- Low has sky light only.
- Goods can not be taken or bought yet. Ultra is a little over 8.3 ms (120 fps) in TrolleyMax and Senor Shito.
- A lamp changed in an editor would need the bake again.
- Sign letters use this Mac's fonts: bake the atlas before shipping. TypeScript left: canvas signs, three.js objects, the picture painting (GPU calls).
- A mall set beside other lit rooms: `setBaked` and rooms share one texture and cannot run together yet.

## 28 Dec 2026: bottles, African Star, the supermarket's fittings
- **Bottles**: the city's own (`src/mall/drinks.ts`, `Quality.mallDrinks`), placed from the shelves in Rust. True glass within 3 m on High and 5 m on Ultra: Kobina, 28 Dec, "high and ultra keep their graphics", so the reach is not a knob for speed.
- **Cheaper glass, same picture** (`BOTTLE_SHUT` in `src/render/tradeBottles.ts`, the mall's shelves only): what only open or mixed drinks need (ice, straws, foam, handles) is left out before the compiler; the room round a bottle is worked out only where the picture behind it has none; its noise only where it shows. At a fridge, old and new in turns: High 8.8 -> 7.85 ms, Ultra 12.7 -> 11.7. At most 1,143 of 2.07 M pixels differ, 19 by more than 4 of 255; the drinks page's default bottle is identical. Left in it: the ray through the glass about 1.3 ms, the copy of the screen 0.55, light lookups 0.3.
- **Phones**: 10,836 triangles as they came, 682 near (was 1,030; 431 loses its corners) and 300 far, through his remesher. Dummies with a still picture on the screen, as he wants; the working phone stays out of the shops.
- **African Star Engineering** phones and laptops, its shiny mark on both. Wall screens show the laptops' pictures. Phone and computer shops' lamps 2200 -> 1250 lm; light baked again.
- **Supermarket**: our own fridges, freezers and tills (`wasm/accra-mall/src/market.rs`), price tickets on the shelves. Trolleys (2,483 / 1,315 triangles) and baskets (838 / 329) from dasy444's "Super market for free", through the remesher; credited, as is Nicholas-3D's MacBook (CC BY).
- **Not used**: hknoblauch's supermarket model (the maker does not allow downloads, no licence), KangaroOz 3D's MacBook Pro (non-commercial), the earbuds (no licence).
- **Fault found**: shops past 35 m were not swapped for their pictures since the lamps were baked (the painting waited for a live lamp), so the whole mall was drawn: main door 1.21 M -> 0.43 M triangles, 469 -> 178 draws on Medium.
- **Perf** (`tools/mall/time.mjs`, M3 Pro, 1080p, median; the empty mall itself read 2.9 to 7.3 ms on High between runs, so small differences mean nothing): with the full reach back and the cheaper glass, Low 3.1 at the fridges and 4.0 face to a fridge (gate 3.0; that one spread 2.7 to 4.5), Medium 5.2 and 6.0 (6.5), High 6.0 and 7.9 (7.0), Ultra 13.7 and 11.7 (14.0).
- **Checked**: 67,778 goods, none outside a shop; the 14 checked shops can be walked; 5 Rust tests; types clean. Supermarket seen on all four presets, phone and computer shops on High (hall views on Low too).
- **Open then, closed since** (below): face to a fridge over the gate on High (7.9) and Low; blank yoghurt pots and price cards.

## 28 Dec 2026, later: the rest of the shops, the fronts, upstairs, the cinema, the kiosks
- **All 66 units** are fitted (`shops.rs`, a recipe a trade; `food.rs`; `wares.rs` for the pieces). Fronts, aluminium profiles and doors after photographs of the real mall's shops (`front.rs`); doors slide or swing by themselves, or by hand with E (`doors.rs`). The photographs stay out of the game and out of git.
- **Monitors**: his two models, remeshed; the heavy one's textures taken off and painted black, as he asked.
- **Upstairs** (`cinema.rs`): a stair with red risers, a lift (E), a gallery over the hall, Burger Queenmother with its tables, Golden Fowl Cinemas: arch, posters, lobby, snack counter, five halls, 1 seat model instanced, E sits down. Walking takes the level (`step(x, y, z, ...)`).
- **Films**: five trailers of 20 s made from our own city by `tools/mall/films.mjs` (Jollof Wars, Dumsor, Fast & Fufu, The Last Tro-tro, Love at Kaneshie), 960 x 402, about 17 MB together, one fetched and played at a time, for the hall one is in. The screen lights the seats by the film's own colour, worked out beforehand (`src/mall/films.json`). No sound yet. `Quality.mallFilm` 0/1/1/1: Low shows posters only.
- **Light**: two volumes now, the whole mall (19 MB) and upstairs (1.5 MB). `bake.mjs --only-up` for the second alone. Deep in a hall with its door shut nothing of the mall outside is drawn (`shut_in`): Hall 3 from its back row on High 5.90 -> 5.34 ms.
- **Kiosks** (`kiosk.rs`), where they were filmed in the real mall: Beat Face, Case Closed, African Star, Eau My, Quiet Please, Loud & Wrong.
- **Fault found**: a room with nothing for sale was never drawn (Opening Soon stood as a white box).
- **Mirrors**: 14 shops with one have a stored picture of their own room (`shine.rs` `mirrors`; 112 places, 7.3 MB, was 98 and 6.4). Only what is as clear as a mirror looks in it, so the rest of the shop is as it was.
- **Restaurant models from the drive**: only the high table with stools (cjpcpc, Sketchfab Free Standard) is in, remeshed: table 108 -> 90 and 46 triangles, stool 124 -> 110 and 54; credited. Zeps3D's "Restaurant" and "Gas Station Convenience Store Interior" and Eddie Ataberk's "Restaurant Booth" were first left out for want of a licence; Kobina said on 28 Dec that he has all three. They are in since: see below.

- **Perf** (`tools/mall/time.mjs --only=goods`, M3 Pro, 1920 x 1080, median ms, other game tabs paused; the mall alone, no city, people or sound). Gates: Low 3.0, Medium 6.5, High 7.0, Ultra 14.0.

| Place | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Main door | 2.48 | 5.09 | 5.20 | 6.74 |
| Hall, with kiosks | 1.74 | 3.67 | 4.67 | 6.21 |
| African Star kiosk | 2.10 | 4.62 | 5.36 | 7.14 |
| Cinema hall 3, back row | 1.71 | 4.54 | 5.42 | 7.08 |
| Slimfitti | 1.37 | 3.31 | 4.28 | 6.08 |
| Senor Shito | 1.63 | 4.77 | 5.05 | 6.67 |
| Computer shop | 1.92 | 4.50 | 5.06 | 6.90 |
| TrolleyMax fridges | 1.91 | 3.84 | 5.84 | 9.00 |
| Face to a fridge | 2.20 | 4.04 | 6.99 | 10.81 |
| Bottle shop | 2.14 | 4.00 | 5.50 | 8.17 |
| Wig Republic, at the mirror | 2.04 | 5.27 | 5.67 | 7.89 |
| Smudge, at the mirror | 1.95 | 6.16 | 6.70 | 9.98 |

  Draws up to 410, triangles up to 1.8 M. The last two rows were taken after the mirrors went in, the others just before; main door and African Star kiosk read the same again after (5.22 and 5.41 on High). The bench flight was not run: the mall is not in the game.
- **Looked at**: upstairs, all five halls and the six kiosks on High; upstairs and some hall views on Low. Not looked at: upstairs on Medium and Ultra, the kiosks from behind.
- **Open**: people, sound, hours and shutters; shop mirrors are soft and bend a little up close, show nobody, and stay plain on Low; the lower row of banks; light.bin to shrink before it ships; the corridors' long light slots do not show; the near edge of a sliding door's rail is saw-toothed close up; the supermarket till has no customer display or drawer; names not checked against real businesses; `setBaked` cannot run beside other lit rooms; nothing can be taken or bought. Not in the game or the editor.

## 28 Dec 2026, midday: the packs, whole racks as pictures, the remesh

- **The three packs** (Kobina has them): remeshed from their sources, stepped down, near/far triangles: booth 259/120, slab 84/42, diner chair 302/146, table 56/36, sofa 800/300, lounge table 170/69, caddy 460/184, bowl 200/119, plates 480/180, coffee machine 593/188, microwave 306/96, sauce bottle 140/50, doughnuts 230/80, danish 48/30, swirl 64/44, salad bar 511/291 (of 3,081), hot-dog roller 523/284 (of 7,796), sandwich press 957/386 (of 5,354). Sheets: `pipeline/cache/mall/packs/<name>_steps.jpg`. No real brand on any. Prices in cedis, written ₵. The court's umbrellas are the beach's.
- **Racks** (`racks.rs`, `src/mall/racks.ts`): the supermarkets' shelves, freezers and fridges and the bottle shop's walls are 2,281 copies of 50 designs, out of the shop's one big mesh (143,762 triangles -> 20,562). What a rack stands in is geometry at every distance, one mesh a kind; its goods are real near the eye and one box of 8 triangles past that, which looks into pictures of them from nine sides (`node tools/mall/racks.mjs`, after any change to goods or racks). Not an even octahedron: a rack stands against another and is only seen from in front, so all the pictures go there. `Quality.mallRacks` [near m, picture height]: [2.4, 208] / [3, 208] / [6, 416] / [8, 416]; bottle bays 2.5 times as far (`HOLD`), a picture of clear, thin-necked bottles breaks up at 3 m.
- **What went wrong on the way**: frames in the pictures broke up at their edges (so they are geometry); and the pictures were SLOWER than what they replaced (High, aisle 4.75 -> 6.82 ms, with a quarter of the triangles), since writing a pixel's own depth stops the GPU leaving out what is hidden. `EXT_conservative_depth` gives that back (5.2). Triangles are not what costs here: pixels are.
- **Remesh of our own racks** (Kobina: "pls remesh as well"): his remesher holds every triangle to within 2 mm, and gives up only 1 to 3 at 4 mm; past 8 mm the round edges go. What could go was what nobody sees and the freezers' wires: aisle 80 -> 66, freezer 226 -> 190, fridge 256 -> 226, bottle bay 120 -> 96. Cushions (`puff`) followed its counts: clinic 68,784 -> 43,264, bank 39,778 -> 28,178, Snorewell 71,214 -> 62,166.
- **Fault found**: real bottles in the mall read the upstairs light and drew black at the supermarket's fridges (`tradeBottles.ts`, since the second volume went in that morning). Fixed.
- **Found in the look check and fixed**: brick streaks through the plaster inside the bottle shop (the head's back stood proud of the wall); spray cans and drums drawn as bare metal on every preset (taken for a tin's lid); bottle bays open at one end; solid black blocks for shelf brackets in the food shops; a scribble for a price card on the beds; narrow cans ragged between 4 and 6 m (so High 4 -> 6 m, Ultra 5 -> 8 m, no cost that shows).
- **Light** baked again with the racks' stands and the court's parasols in it (1,002,406 triangles; 77 s and 11 s), reflections after it.

Perf (`tools/mall/time.mjs --only=goods`, M3 Pro, 1920 x 1080, median ms; before = the same morning, far shelves flat repeated boxes, no packs). The mall alone: no city, people or sound.

| Place | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Main door | 2.66 -> 2.50 | 5.18 -> 5.10 | 5.52 -> 5.56 | 7.20 -> 7.19 |
| Court | 1.25 -> 1.15 | 2.83 -> 2.97 | 4.09 -> 4.01 | 5.49 -> 5.49 |
| TrolleyMax tills | 1.44 -> 1.36 | 2.81 -> 2.68 | 4.07 -> 4.28 | 5.80 -> 6.40 |
| TrolleyMax aisle | 1.58 -> 1.92 | 3.67 -> 3.60 | 4.75 -> 5.08 | 6.69 -> 7.71 |
| TrolleyMax fridges | 2.19 -> 1.72 | 3.95 -> 3.69 | 6.26 -> 6.46 | 9.37 -> 8.71 |
| Bottle shop, at the door | 2.42 | 4.24 | 6.12 | 9.40 |

  Every rack's goods for real, High: tills 8.07, aisle 7.93, 6.4 M triangles against 262,000 and 306,000. Low swung by up to 1.5 ms between rounds (the Mac was indexing photographs), so its figures are the settled rounds'.
  **Over the 7.0 gate**: High, inside the bottle shop looking along its walls, about 7.8 ms (gate 7.0; it was 7.7 to 7.9 with pictures or without). 2 ms of it is the real bottles, whose reach is not cut by Kobina's call.
  Close goods with their backs left out: not done. All near goods together cost 0.4 ms and the round ones already draw only their front half.
- **Not looked at**: Medium and Ultra beyond three views each, upstairs on both, the kiosks from behind, the hot-dog roller and adverts close up. Goods in pictures are soft from 3 m on Low and Medium (half-size pictures).

## 28 Dec 2026, evening: goods closed from the side, and what we already have used first

Kobina: "the products we halved don't turn to face the camera like the bottles cans and glass cups do so looking at their side exposes the trick. worse for box items. I also saw some drinks in can and they were not using the cans we desinged before. why do I always have to tell you to re-use things we already have?" New rule in CLAUDE.md: "What we already have is used first".

- **Sides** (`stock.rs` `piece`, `goods.ts` `ROW_AT`): round goods, cans and pouches are still part shells, but the vertex shader turns the made part to the eye (and to the camera of the rack pictures). A box is its front, its top and the one side that faces the eye, in all three rows back; before, the second row had no sides and the third was a card. A box's side carries its front's print small, with the small print under it.
- **Reused**: our designed cans (own outline) and nineteen more of our bottles and jars from `tradeBottles.json` (ketchup, mayo, hot sauce, oils, minerals, bitters, palm wine, akpeteshie) for six plain ones the mall had made; the street stalls' popcorn machine and bags (`stands`) for the cinema's own popcorn cases and for buckets that were the chicken shop's, drumsticks and all; the market's woven basket for the home shops' own. Noodles are now standing packets with a printed front.
- **Compared and kept as the mall's own**: figures (ours in `shops` have open sleeves and square feet, made for a stall at a distance), the soda taps (ours is a three-juice machine for a stall), striped cups with straws (ours are plain white). Not compared: bags, hats, vases, lamps, toys, pots, burgers, chairs.
- **Looked at**: 14 rack designs from two sides on High, 6 on Low, Medium and Ultra; cinema counter from three spots; ten shops from the door; after the bake, the pharmacy, phone shop, tills, a food counter and the bottle shop from one or two spots each. Not looked at: food counters from behind, islands from above.
- Pictures of the racks, light and reflections made again. 11 tests, types clean.

Perf (same tool and places as midday, before -> after, ms):

| Place | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Main door | 2.50 -> 2.53 | 5.10 -> 5.15 | 5.56 -> 5.55 | 7.19 -> 7.14 |
| Court | 1.15 -> 1.14 | 2.97 -> 2.85 | 4.01 -> 4.11 | 5.49 -> 5.46 |
| TrolleyMax tills | 1.36 -> 1.39 | 2.68 -> 2.74 | 4.28 -> 4.40 | 6.40 -> 5.46 |
| TrolleyMax aisle | 1.92 -> 1.91 | 3.60 -> 3.70 | 5.08 -> 4.47 | 7.71 -> 6.57 |
| TrolleyMax fridges | 1.72 -> 1.73 | 3.69 -> 3.51 | 6.46 -> 5.67 | 8.71 -> 8.93 |
| Bottle shop, at the door | 2.42 -> 2.39 | 4.24 -> 4.11 | 6.12 -> 6.49 | 9.40 -> 8.42 |

  Low's main door read 3.55 in one round of five and 2.5 in the settled ones. **Still over the 7.0 gate**: High, inside the bottle shop along its walls, 7.93 (7.83 before). Bench flight not run: the mall is not in the game. Timed before the last light bake, which changes no geometry.

## 29 Dec 2026: his models in place of the hand-made goods

Kobina: "i have the following models in the external drive, that we should use in place of the toy-ish one we currently have. passing them through the remesher ... (when remeshing do we bake the normals and textures, if no why not ...). for the electronic ones, we can rebrand them with African star product branding", and "most of our other things have things in the other shops like clothing and and all other need remeshing as well."

- **Baking**: the remesher always baked colour, normals, occlusion, roughness and metal; `goods.py` kept the colour alone and threw the rest away. The new pack (`tools/mall/home.py` prepares, `home.mjs` steps, `homepicks.py` holds the picks, `homepack.py` packs) carries colour, normals and shine, read by `src/mall/home.ts` (`Quality.mallFit`).
- **93 meshes** (11 kinds of shoe, 21 clothes, hats and folded piles, 61 others): `mall_home.bin` 7.4 MB, pictures 3.2 + 17.8 + 0.7 MB whole, 1.0 + 5.1 + 0.3 MB half size. Steps and distance off the source: `pipeline/cache/mall/home/<name>_steps.json`; nearly all near picks are .01 to 1.7 mm off, boots 2.2, clogs 1.9.
- **African Star** on fridge, washer, cooker, range, ovens, wine cooler, microwaves and hobs. JBL, Casio, Ambassador, EPAL and the rest taken off.
- **Placed**: beds, bedside tables, dressers, kitchens, hobs, cookers, ovens, microwaves, pots, watches, shoes, clothes, folded piles, speakers, cinema seats, benches (clinic, bank, walkways), keyboards, pallets, automatic doors, lift. The old `fridge()`, `washer()`, `cooker()`, `seat()` are gone.
- **Not used**: `drum_washing_machine` (non-commercial licence), `kitchen-test` (dark, light painted in, loose parts), the .avif (a picture only), the automatic doors' header (7.68 m wide; our own stays), the vase (compressed in a way the remesher's reader does not open). The kitchen model lost its plant's leaves in remeshing. The zips carry no maker or licence: in the credits as unknown.
- **Still made by hand**: handbags, vases, table lamps, cushions, bears, shop dummies, balls, cameras.
- **Front to back** (`fitout.ts` `inside`): three.js sorts by material before depth, so a shop's walls were lit and then painted over. The shop one stands in now draws goods, room, mall. Shops of 160 to 600 m2 are lots of 10 m, culled and levelled one by one (`fit.rs` `mid`). Low draws the new models' lighter level throughout, Medium's near distance is 9 m (12).
- Light and reflections baked again after the placements.

Perf: uncapped, 1920 x 1080, M3 Pro, `tools/mall/time.mjs --rounds=2 --frames=8`, ms. No "before" was taken in the changed shops.

| Place | Low (3.0) | Medium (6.5) | High (7.0) | Ultra (14.0) |
|---|---|---|---|---|
| Main door | 2.55 | 6.06 | 5.58 | 8.27 |
| Appliances | 1.84 | 5.17 | 5.43 | 8.98 |
| Beds | 1.97 | 5.08 | 5.19 | 6.72 |
| Shoes | 2.34 | 6.46 | 5.81 | 8.51 |
| Clothes | 2.60 | 5.96 | 6.88 | 12.44 |
| Watches | 2.13 | 6.14 | 6.39 | 12.35 |

  Main door on 28 Dec: 2.53 / 5.15 / 5.55 / 7.14, so Medium is 0.9 dearer there. Ultra's last two rows were taken with something else on the GPU (8.30 and 8.54 in a quieter run before the drawing-order change). Drawing order, on and off in turns on one page: Appliances, Beds and Watches 0.3 to 1.1 ms cheaper on Medium and High, the main door and Clothes the same within the noise. Low at the main door makes 351 draws (337 before; the flight's limit is 350). GPU memory of the pack 14 / 28 / 89 / 89 MB. High along the bottle shop's walls (7.93 on 28 Dec, over) was not timed again.
- **Trap**: a tab of the Lights playground, opened by the server's restart, was drawing in the pane and added a third to every number. `ioreg -r -d 1 -c IOAccelerator` shows the GPU's use: near 0 before a run is trusted.
- **Looked at** on High: some 30 shops and places, most from one spot; four shops on Low, Medium and Ultra. Not looked at: every model from behind, food counters from behind, upstairs on Medium and Ultra.

### Later on 29 Dec: the blurry cooker out, the wide hob out, the gilt bed at 1,098

Kobina: "the stove+oven in the attached image has very low res textures. can you upgrade it? if not let's remove it"; "remove the wide hob"; "for the gilt bed, even 1100 for near with baked normal and textures looks ok"; "fix the rest". The pack is 91 meshes now (the counts above are from before this).

- **Cooker removed**: its whole oven door was about 90 px of a 1024 px picture shared with a fridge, a washer and warehouse parts. In its place `shops.rs` `cooker()` sets the sharp African Star oven under the hob in a white housing. The fridge and washer come from the same small picture and are kept.
- **Wide hob removed** ("Gas stove" by Francesco Coldesina, off the credits too); two ordinary hobs on that worktop.
- **Gilt bed** 1,848 / 861 -> 1,098 / 688. Why it would not come down: the cushions were sewn with hundreds of scraps of two triangles, so four triangles met at every seam edge, and the remesher never closes such an edge: the seams kept their triangles and the rest of the bed was crushed. `home.py` `walls()` takes the scraps out. Also `proud()` (board pads stood out) and `sunk()` (sheet lowered under the quilt).
  The same edges, not fixed: watch-strap 933, oven-small 320, seats 295, oven 235, sub 128, speaker 90, and a few on others.
- **White-duvet bed** 4,139 / 1,800 -> 2,790 / 1,799. It showed black in blocks on High and Medium: the underside's shading map is black where it lies face to face, and was baked onto the top in patches. Sheet and frame are `tucked()` in under the duvet.
- **A copy with no colour (`BARE`, 0 0 0) was dyed black** by `home.ts` where a model takes its copy's colour; it is now left as painted.
- **Wrong level packed**: `homepack.py` matched the count asked for, not the one made. The gilt bed, the hob's far, the small oven's near and both dressers were not what had been picked. It now takes only a step with the exact count, made after the present source, with a picture at least as large as picked, and stops otherwise.
- `node tools/mall/home.mjs` with no names now asks for `--all`. A stray run of it had put 512 px bakes over the washer's, fridge's and small oven's 1024 px ones: re-baked. Every model not named here was compared with the previous pack: same shape, same pictures.
- Light and reflections baked again after the appliances moved; not again after the beds' new meshes (same places and sizes).

Perf: same tool and way as above, `--only=goods --at="Main door,Appliances,Beds"`, ms. "Before" is the table above (an earlier run, not taken in turns with this one).

| Place | Low (3.0) | Medium (6.5) | High (7.0) | Ultra (14.0) |
|---|---|---|---|---|
| Main door | 2.58 | 5.32 | 5.59 | 7.12 |
| Appliances | 1.70 | 4.65 | 5.43 | 7.96 |
| Beds | 2.10 | 4.68 | 4.97 | 6.97 |

Looked at: Appliances from seven spots and Beds from about ten on High; two or three spots on Low and Medium. Not looked at: Ultra, the beds' undersides, the dressers close up.

### 29 Dec, last: storage, dumbbells, cameras

Kobina: "free the storage u're using that u no longer need"; dumbbells from the drive with "silver bar colors ... differe wight color ... different the weights, scaling the weight sides to reduce tri count and maybe instancing the weight sides"; "not all the camera models get used though. make the best choice"; "if you can rebrand to african star that will be nice".

- **Storage**: about 7.8 GB freed, then 0.45 GB more: steps nobody picked, copies of drive files (each compared with its original first), one Rust build folder, scratch. The picked steps stay (`pipeline/cache/mall/home`, 768 MB); the pack was rebuilt without the deleted files and is byte for byte the same.
- **Dumbbells** ("Dumb Bell", maker and licence unknown): one bar mesh and one side mesh, the side scaled by the cube root of the weight into 2, 5, 10 and 20 kg, all instanced. One dumbbell is 56 + 2 x 58 = 172 triangles near, 84 far. Weight and African Star on each end. `shops.rs` `bell()`, `BELLS`; steel or dark bars; heads in six bright colours, black, dark red and grey.
- **Cameras**: Canon EOS 400D by santy (8,447 -> 949 / 178), FED-1 by Denys6 (5,834 -> 1,392 / 275), the lens alone of "α style DSLR Camera" by tuma_youzyo/T_Y (3,168 -> 1,149 / 200); all CC BY 4.0. Makers' names off, African Star on. Their pictures called plastic half metal and its edges mirrored the hall: only the lens ring is metal now. The loose lens's glass was white: painted dark.
- **Left out**: Fujifilm X70 (hundreds of loose pieces, wants ~1,900 and its far level falls apart), Sony (Sketchfab Standard licence, its name all over), Leica M6 (came apart), the untextured DSLR, the α body, the loose white lens.
- **Heels** were patchy where they are dyed (the leather's shading leaked into the dye mask): `home.ts` `hOwn` has a margin now. Posters show the real shoes, watch, pots, hat and dumbbell, painted again after it.

Perf: `tools/mall/time.mjs --rounds=2 --frames=8 --only=goods`, uncapped, 1920 x 1080, M3 Pro, ms; GPU at 0 before. No "before" was taken in Sports, Photo and Electronics.

| Place | Low (3.0) | Medium (6.5) | High (7.0) | Ultra (14.0) |
|---|---|---|---|---|
| Main door | 2.55 | 5.38 | 5.60 | 6.98 |
| Sports | 1.95 | 4.45 | 4.62 | 6.44 |
| Photo | 1.98 | 3.96 | 4.61 | 6.33 |
| Electronics | 2.14 | 5.47 | 5.80 | 8.27 |
| Shoes | 2.34 | 5.69 | 5.72 | 7.59 |

Looked at: the three shops from the front and inside on all four presets; racks from four sides, shelves and case close up on High. On Low the dark cameras are nearly lost on their black shelves. Not looked at: undersides, the cameras' backs beyond the window pair. `CAMERA` and `WEIGHT` in `wares.rs` are drawn nowhere now; their numbers are still keys.

### 29 Dec, night: every shop its own posters

Kobina: "all these posters look alike for every shop and it doesn't make sense. use nano banana to make some, supplying it the needed input".

- **56 posters, one picture each**, in place of the one template (object on a gradient, name over it, slogan under it). Briefs: `tools/mall/ads.py` -> `ads.json`, each with its own art direction. Input to Nano Banana Pro: our own signs and goods, shot in the game's materials by `tools/mall/ads.mjs`. 150 credits, retakes included.
- **The pictures made lie in `pipeline/cache/mall/ads/out/<board>.webp` (13 MB, not in git, paid for: do not clear).** `boards.mjs` packs them. Done by hand on them: the real Bling & Itch logo (430), a 6 turned into a 5 (434), two wrong captions off the magnets (503). Trimmed in `boards.page.ts` `TRIM`: 447, 451, 501, 538.
- `boards.page.ts`: the template and its studio are out (the studio is in `ads.page.ts`); poster cells 512 x 682, were 256 x 341.
- **Window posters stood behind the low wall of timber fronts**, logo hidden: 0.6 m higher there (`shops.rs`).
- **Seven fronts had another lettering than the shop's logo** (Blue Genes, Last Season, Uncle Reduce, Tailor Never, Nothing to Wear, Kente & Magnets, Two Left): `letters.py` `OWN` lets them be.
- New: `tools/mall/posters.mjs`, every poster from two metres.

Cost: sheets 6 -> 9; download 1,673 -> 4,144 KB (High, Ultra), 610 -> 1,288 KB (Low, Medium); GPU 33.6 -> 50.3 MB and 8.4 -> 12.6 MB (the first of each worked out from the sheets). No more draws or triangles.
Frame, ms, same tool and way as above ("before" is the table above; the GPU was in use by other programs at the start of this one):

| Place | Low (3.0) | Medium (6.5) | High (7.0) | Ultra (14.0) |
|---|---|---|---|---|
| Main door | 2.62 | 5.33 | 5.61 | 6.98 |
| Sports | 1.94 | 4.41 | 4.63 | 6.35 |
| Photo | 1.95 | 3.95 | 4.60 | 6.33 |
| Electronics | 2.13 | 5.47 | 5.82 | 8.26 |
| Shoes | 2.33 | 5.69 | 5.74 | 7.59 |

Looked at: all 56 on High from about two metres, the 33 fronts, the four large ones in the upper gallery; four posters on Low, Medium and Ultra. Known: the Signor Bossu logo on "The wedding was at two" is dark on dark; tiny captions stay on some magnets. Download time not measured.

## 29 Dec 2026, last: in the game and the editor

Kobina: "wire the mall into the game". The playground's own code runs in the city (`src/mall`, `wasm/accra-mall`); nothing was written twice.

- **`src/mall/city.ts` (`CityMall`)**: fetched within 250 m, made a little a frame, sent within `uploadMB`, drawn within 60 m, let go 480 m off. `Quality.mall` 0: nothing at all. `?qset=mall:0`.
- **The building opens**: what shuts it (doors, court glazing) is a model of its own, `accra-mall-doors`, hidden while the inside is drawn. The dark outside windows stay (the cut line in `plan.py` had swallowed them: blank cream walls all round); they have a sill and a head now.
- **Lit**: baked room light and reflections through `src/render/lights/bounce.ts`; the player and what he holds take the same light (`guests.ts`, a thin wrapper round his own materials). No sun shadow under the roof.
- **Walked**: floors, stairs, walls and fittings are in `accra-mall-doors-col.glb` (`tools/mall/col.mjs`, after any change to the plan or the fittings). `kit.place` puts one on the floor under a roof (`accra-phys` `floor_under`).
- **Done in it** (`play.ts`): F at a door, at the lift, at a till. Tills open `src/game/screens/till.screen.json`; what a trade sells and for how much is `src/game/tables/mall-goods.table.json` (the Tables window). The player starts with ₵500: my number.
- **Hours**: 9:00 to 21:00, then shutters, solid; whoever is inside a shop is not shut in.
- **Rain** stops at the roof: `Rain` takes a map of ceilings (`roof_map` in Rust, 1 m a cell); it still falls in the court.
- **Editor**: `src/editor/modules/mallShops.tsx`, a row for the mall and one a shop. A click through a window picks the shop (`look` in Rust), on a floor or ceiling the building. Properties: Shut, Go to it, Prices, the hours. Kept in world.json `settings.mall`, read by the game itself, so the shipped build has them.
- **Checks**: `tools/mall/walk.mjs` (way in, door, buying, lift, walls, shutters), `tools/mall/pick.mjs` (the editor), `tools/mall/city.mjs` (pictures and times).
- **Found on the way**: the drinks' glass did not compile on Ultra indoors (`aR` twice, `tradeBottles.ts`); `shine_map` 67 -> 14 ms and `rack_most` 22-58 -> 3.5 ms, same bytes.

Not in it: people, sound, sitting in the cinema, taking goods home (they are only counted), the bank row. Moving, turning or hiding the building in the editor leaves the inside out. A shop's name and front are baked (`letters.py`, `shops.json`). TypeScript left: three.js objects, fetches, uniforms, the editor's rows.

Perf: the mall in the city (`Quality.mall`). Scales with: what of the mall is in view; its rooms, goods and racks are capped by the `mall*` fields.
Uncapped interval, p50 / p99 ms, 1920 x 1080, M3 Pro, `tools/mall/city.mjs --time`, one page at a time. "On, late" and "off" were taken in one sitting (on, off, on: the two "on" agree within 0.3), before the mall was drawn first indoors; "now" is after that, another sitting, with Photo Booth holding the GPU near 90 %.

| | place | off | on, late | now | goal |
|---|---|---|---|---|---|
| Low | front / court / main door / hall | | | 3.31 / 2.63 / 3.16 / 2.89 | 3.0 |
| Medium | the same | 7.70 / 6.55 / 6.48 / 6.69 | 7.94 / 8.93 / 10.15 / 9.88 | 7.91 / 7.47 / 9.18 / 8.42 | 6.5 |
| High | the same | 11.21 / 10.60 / 9.27 / 11.44 | 11.89 / 15.10 / 13.14 / 15.38 | 13.53 / 14.33 / 13.05 / 14.59 | 7.0 |
| Ultra | the same | 18.97 / 19.15 / 16.28 / 19.30 | 19.41 / 23.01 / 19.93 / 23.21 | 17.28 / 17.16 / 15.83 / 17.84 | 14.0 |

- **Drawn first indoors** (`FIRST` in `city.ts`), so the city behind its walls is not shaded: four rounds in turns on one High page, court 17.2 -> 14.4, main door 14.9 -> 13.1. Same picture.
- Draws at those places: Low 217-411, Medium 354-538, High 679-798, Ultra 732-1011. GPU memory: Low 102 MB, Medium 118, High 279 (given back 480 m off, seen). Longest frame while loading: 44 ms on Low, 35-45 on High by day; once 709 ms on High at start-up at night, with the city still streaming in.
- Not measured: the bench flight, other machines, High without other programs on the GPU.

Traps: two game pages at once push this Mac into swap and double every time (one page at a time, on, off, on); the train session was timing at the same hour: agree on turns first.

**Taken again at 15:55 to 16:07 with the final code, one sitting, on / off / on (p50 ms; front, court, main door, hall). These replace the table above:**

| | off | on (first, second) | the mall's own cost | goal |
|---|---|---|---|---|
| Low | 2.79 / 2.71 / 2.52 / 3.02 | 2.97, 3.10 / 2.39, 2.53 / 2.98, 3.05 / 3.09, 2.91 | -0.3 to +0.5 | 3.0 |
| Medium | 7.02 / 5.91 / 5.88 / 6.02 | 7.55, 7.59 / 6.99, 6.87 / 8.66, 8.69 / 8.03, 8.02 | +0.5 to +2.8 | 6.5 |
| High | 11.23 / 10.62 / 9.15 / 11.73 | 11.98, 12.04 / 12.63, 12.69 / 11.59, 11.58 / 13.23, 13.05 | +0.8 to +2.4 | 7.0 |
| Ultra | 18.84 / 19.30 / 30.36 / 22.43 | 19.24, 20.30 / 19.17, 21.66 / 18.12, 17.74 / 25.91, 19.73 | not to be read: the runs do not agree | 14.0 |

p99: Low 3.7-5.8, Medium 8.9-10.7, High 13.7-15.8.

## 29 Dec, evening: the banking hall made again (Last National Bank, unit 66/67)

Kobina: "the banking hall look toy-ish with unrealistic seating and teller counters plus stand-in ATMs, office chairs and rope barriers"; POP ceiling with dropped parts and LED strips; one cash machine only; our own rope barriers polished, not his; one office chair.

- **`wasm/accra-mall/src/bank.rs`** lays out the hall (`shops::is_hall`: a bank of four sides over 150 m2; the forex keeps the old recipe): panelled walls, six tellers' places behind glass (four open, two shut with blinds), a queue of three rows, three cash machines in a surround, a lounge, two service desks, the manager's glass office, a writing table, "Now serving".
- **Ceiling**: a dropped border, a slab above it washed by a hidden strip (finish 30), a hung raft with a line of light let into it, a box over the counter. The strips and the cash machines' lamps are in the light bake (`hall_lamps`: 0 downlight, 1 strip, 2 cash machine).
- **Remeshed** (his remesher, source -> near / far triangles, mm off): cash machine 29,000 (15,152 with hidden parts off) -> 1,827 / 535 (0.2, 0.62); office chair 2,779 -> 539 / 270 (0.8, 1.6); water dispenser 632 -> 417 / 109 (0.13, 0.77); bottle 138,112 -> 2,030 / 597 (0.9, 3.16).
- **Reused**: sofa, round table, monitor, keyboard, the bank's own posters, our queue post. **Not used**: his rope barriers, the chair with arms, two cash machines without a licence, the newspaper rack.
- **Pink light**: the tracer read finish 30's strength (its red) as a colour, so the plaster bounced red over the whole hall. `Mall.scene()` now gives it the plaster's own colour. Any finish whose tint is not a colour needs the same.
- **Dots along the brass**: box sides 8 mm deep with the chrome finish catch a streak and are thinner than a pixel. The lines are flat now. The dashes on the glass office are gaps between posts one behind another, with the bright hall behind: FXAA cannot hold them. Not a reflection (taking the glancing shine off changed nothing, and was taken out).
- **Test**: `bank::tests` walks from the door to each open teller and cash machine, and checks nobody can get behind the counter.

Perf: the new hall. Scales with: nothing (one room, fixed). Playground, 1920 x 1080, M3 Pro, `tools/mall/time.mjs`, new / old / new in one sitting (`is_hall` switched off for the old), ms at door / middle / back:

| | old | new (first, second) | goal |
|---|---|---|---|
| Medium | 3.19 / 3.11 / 4.46 | 3.83, 4.33 / 3.79, 3.77 / 5.11, 5.08 | 6.5 |
| High | 4.35 / 4.73 / 4.89 | 4.60, 4.71 / 4.73, 4.79 / 5.26, 5.42 | 7.0 |

New only: Low 2.38 / 1.64 / 2.33, Ultra 6.22 / 6.76 / 7.01. Draws +5 to +10, triangles -5,600 to +2,600. The first "before" (High 11.2 at the door) was taken on a busy machine and is not to be compared with.
Not measured: the hall inside the city, the bench flight, other machines. No photograph of a real hall was looked at: it is built from ordinary bank fittings and sizes.

## 29 Dec, night: go to a shop, things that move, what is heard (playground only)

Kobina: "add a way to go-a selected shop without having to walk first in the playground. then let's add the sounds and physics. etc".

- **Go to a shop**: a list to type in, `?shop=`; `Mall.arrive` sets one inside the door looking in. Check: `tools/mall/jump.mjs`.
- **Things that move**: 23,456 pieces (chairs, trolleys, baskets, shoes, pans, plates, vases, bags). Walking pushes them; left button held takes one up, let go puts it down, right button throws; clay and china break. "Put everything back" in the panel. Tables, sofas, beds, and goods in shelf rows and racks stay fixed.
  - `wasm/accra-mall/src/loose.rs` (which pieces, what of, those near), `src/mall/loose.ts` (hand-over, one a frame), `src/workers/matter.worker.ts`.
  - **Reused**: the matter engine of the physics playground (`wasm/accra-phys/src/matter`). Added to it: `own.rs` (a model that is not the engine's own; held still until something comes at it; nested trolleys), a cut across for tall round things in `shatter.rs`, `own` in the frame message, `uFloor`, `warm()` and a smaller buffer share in `draw.ts`. Its own kinds behave as before (50 tests pass).
  - What breaks at all breaks when let fall from the hand (3 J a kilogram), whatever the table has for a wall as thick.
  - **First break stood still for 76 to 420 ms** (High): compiling the shaders was not enough, their first draw waits too. `MatterDraw.warm` draws them once at load: longest frame now 5 to 7 ms.
  - **Seen from below**: 40 of 60 loose pieces were open or wound inside out somewhere, unseen while they stood. `whole.rs` turns faces and closes feet of what is made here; 36 that are open by nature (or come so from outside) are drawn from both sides. `tools/mall/under.mjs` asks rays: 24 of 24 of the rest are whole.
- **What is heard**: `src/mall/sound.ts` + `wasm/accra-mall/src/hear.rs`. Going on by place and hour: people, food court, air, fridges, tills, fryers. Once: steps on tile, wood and carpet, doors, the lift; now and then with the hour's custom a scanner, a drawer and receipt, a cash machine, the bank's bell; what is knocked, slid or broken, by what the thing is (`loose.rs` `knock_as`: a shoe is not heard as a ball), the rest from the game's own bank.
  - **Recordings**: 35 from Freesound, downloaded on Kobina's word (29 Dec) by the sound session's own `tools/sound/fetch.mjs` (now takes another list); 30 used. `tools/mall/sounds/cuts.py` says which stretch of which, `tools/mall/sounds.py` makes `public/data/v1/sound/mall.mp3` (2.2 MB, fetched on walking in; git-ignored like all of public/data) and `mall.json`. Credits in all three places.
  - **Not used**: 470826 (notes, not popcorn: **the popcorn machine is silent**), 481075 (too quiet), 548243 and 461692 (cans, until one can be taken from its shelf). The fridge is a home freezer standing in.
  - **Decoded at the file's rate**: at this Mac's 96 kHz the browser took 70 MB for it, now 23.
  - The shutters' two sounds are there, but nothing shuts in the playground: they are for the city (`city.ts` `close()`), as is a till when one buys (`play.ts`).
  - Checks: `heard.mjs` (takes the sound off just before the loudspeakers: 53 hits begin within 11 ms of the list, six shops, nothing clips; `--wav=` keeps a walk), `move.mjs` (a chair, vase, casserole and trolley each told as itself). 0.6 us of the main thread a frame. **Judged by waveform and level only: nobody has listened yet.**

Checks: `move.mjs` (all ok on Low, Medium, High, Ultra), `moveprof.mjs`, `under.mjs`, `tipped.mjs` (pictures of things lying about), `jump.mjs`, `walk.mjs`, `pick.mjs`; accra-mall 24 tests, accra-phys 50.

Perf: loose things and hearing (`Quality.matter`, `Quality.mallSounds`)
Scales with: pieces near the player, capped at 24 / 40 / 64 / 96 handed to the engine (Low to Ultra), never with the mall.
Frame, off -> on standing -> on while chairs are knocked about (uncapped, median of 3 x 240 frames, M3 Pro, 1920 x 1080, the chairs standing closest together):

| | p50 | p99 | goal p50 / p99 |
|---|---|---|---|
| Low | 1.72 -> 1.72 -> 1.82 | 2.85 -> 2.88 -> 3.02 | 3.0 / 5.0 |
| Medium | 3.51 -> 3.52 -> 3.54 | 4.38 -> 4.23 -> 4.78 | 6.5 / 8.3 |
| High | 4.90 -> 4.94 -> 4.89 | 6.11 -> 6.14 -> 5.94 | 7.0 / 8.3 |
| Ultra | 7.04 -> 7.06 -> 6.28 | 8.11 -> 7.95 -> 12.57 | 14.0 / 16.7 |

Main thread 0.02-0.03 ms a frame, longest 0.13; entering a shop, worst 0.75. Worker 0.06-0.13 ms a step. mall wasm 811 KB, phys 3,479 KB.
Not measured: in the city (not wired there), the bench flight, other machines, draws and GPU memory of the breaking pieces.
Not looked at: at night; some dropped kinds only by rays, not in a picture. Frame times above were taken before the recordings came.
TypeScript left: `loose.ts`, `sound.ts` (worker messages, three.js instances, WebAudio), nothing that loops over the mall.

## 29-30 Dec, night: the bottle, Cedi Later, the lift, the last stand-ins (playground)

Kobina: "the dispenser bottle up close must look like the bottled water bottle up close", "half it like the drinks bottle to save tri cost", "the cedi later has stand-ins", "it appears there are still stand-in models in places", "make the elevator usable ... go, up and down the supported levels only. Editing the interior buttons which are broken". Left as they are at his word: the wigs, the clothing shops and their dummies.

- **Water bottle**: two rows in the drinks table (`tools/trade/bottles/drinks.py` `water-keg`, `water-keg-turned`), so it is drawn by the bottles' own glass, water and label, half of it, turned to the eye. **Reused**: the 1.5 l bottle's plastic, cap and label. The old model stays for the physics only. The 82 rows before it are the same bytes.
- **Cedi Later** (39A): `bank::forex`. **Reused**: the bank's counter, glass, monitor, keyboard, task chair, cash machine, guest chairs and poster frame. **New**: the rates board and three counter signs (`boards.page.ts`, ids 1220 to 1223). No "New in" or sale on its window (`front.rs` `BUREAU`). Its own lamps on both sides of the counter (`bureau_lamps`): the shops' usual row hung inside the box over it, and the room baked dark.
- **Lift**: `wasm/accra-mall/src/lift.rs`. One cabin between the ground and 4.7 m, 1.15 m/s; its own doors and the landing's, open only where it stands, held while someone is between them; board with 1, G, open, close and alarm; a call button a floor; displays over the doors and inside. Why the buttons were broken: the outside model's board was a photograph of six floors and parking, and its rings had melted in the remesher. That board is out; ours is made in Rust. In the playground: E or a click on a button.
  - **In the city it still sets one down on the other floor** (F): the ride needs a moving floor in accra-phys, and waits until Kobina has tried it here.
  - **Its doors' ids clashed with the cinema's** (halls are -3 and down): the inside buttons could not be looked at, and three halls' doors were worked by the lift. The lift has -20 to -22 now (`lift.rs`, `fronts.ts` `CAR`), and the build stops if the two meet again.
  - Check: `tools/mall/lift.mjs [--out=<folder>]` (called, walked into, every button looked at, held doors, no way into the empty shaft, both rides; 17 pictures).
  - The hall's floor is cut out of the shaft (`cinema.rs` `round_the_lift`): it lay over the cabin's own. The steel inside takes its shine from six sides, blended (`shine.ts`): one place's picture showed the hall bent, and its folds as edges on the ceiling and the mirror. **So the cabin's mirror shows tone, not a face or a room.** The sky that showed over the gallery's far wall is closed (`cinema.rs`).
- **Eleven models in place of stand-ins**: bear, football, two handbags, table lamp, two scent bottles, four fired pots (CC0, from his drive). Bear, ball, bags, lamp and scents are our own shapes (`tools/mall/soft.py`), stepped down in his remesher like the rest.

Triangles, source -> near / far (off by, mm, near): bear 166,740 -> 1,114 / 358 (1.96); football 266,412 -> 372 / 120 (3.12); tote 114,296 -> 829 / 414 (1.26); flap bag 113,540 -> 836 / 206 (1.28); lamp 154,324 -> 1,768 / 806 (0.86); square scent 140,520 -> 180 / 90 (1.67); round scent 70,760 -> 278 / 90 (3.03); jug 35,312 -> 631 / 276 (2.18); beaker 35,366 -> 434 / 140 (2.0); violet vase 30,162 -> 434 / 140 (1.59); green beaker 28,213 -> 433 / 139 (1.74); lift 1,906 -> 370 / 179 (0.11; it was 800 / 398).

**Behind the walls** (`fit.rs` `gaps`, `in_sight`): standing in a shop, the places its own walls hide are left out; only what lies in the light of its open sides is drawn, with 4 m to spare for the counters upstairs that stand out before their shop. Asked only when the shops are picked anew (every 0.4 m walked). Found because Cedi Later drew 2.5 million triangles, most of them behind its walls. Check: `tools/mall/walls.mjs [--part=0/2] [--shop=15]`, the same picture with and without, 64 shops, 8 views each: 512 views, no difference left.

```
Perf: the stand-ins replaced, the lift, the bottle, and shops behind walls left out
Scales with: shops in sight; the lift is one cabin; the bottle rides in the drinks' own draws
Frame, all drawn -> hidden shops left out (uncapped, GPU waited for, median of 3 x 6 frames, M3 Pro, one build, in turns), first run / second run:
  Cedi Later   low 3.39 -> 2.40 / 3.37 -> 2.40   medium 8.04 -> 6.76 / 9.59 -> 7.95   high 7.22 -> 6.67 / 9.25 -> 8.73   ultra 10.02 -> 9.43 / 10.23 -> 9.52
  toy shop     low 2.92 -> 2.20 / 3.09 -> 2.39   medium 6.91 -> 5.52 / 7.32 -> 5.60   high 6.66 -> 6.07 / 8.33 -> 7.81   ultra 9.25 -> 8.73 / 9.51 -> 9.13
  bank bottle  low 2.33 -> 2.02 / 2.97 -> 2.60   medium 6.21 -> 5.11 / 7.63 -> 6.15   high 6.98 -> 6.71 / 7.15 -> 8.90 (not steady: 6.90 to 9.20)   ultra 10.1 -> 9.84 / 12.94 -> 12.54
  by the lift  (nothing hidden there)            low 1.95 / 1.78   medium 6.94 / 8.92   high 6.67 / 9.29   ultra 8.33 / 8.87
Triangles in Cedi Later 2,533,409 -> 1,287,199, draws 259 -> 208; toy shop 1,818,773 -> 572,907
Gate (p50 3.0 / 6.5 / 7.0 / 14.0): Low and Ultra pass. Medium is over by the lift and in Cedi Later in both runs; High passes in the first run and is over in the second, when the chip ran slower (the lift view is the same picture in both).
Main thread: the sounds 0.6 us a frame; the physics 0.23 ms a step in its worker. mall wasm 848 KB
Not measured: the bench flight, frame times in the city tonight, other machines, GPU memory.
```

Checks after the last build: 30 Rust tests, `lift`, `move`, `under`, `jump`, `heard`, `walls`, and `walk` in the city, all pass. `city.mjs` pictures: front, main door, hall, court, deep, no errors (it no longer waits for the mall from 260 m up, where it is not loaded). `tipped.mjs` and `shots.mjs` now refuse to run without a folder (they had made one called `undefined`).
Next for speed: the view by the lift, 1.3 million triangles on Medium and High.

## 30 Dec: the food court from Kobina's video, stacked stone outside and in, depth in the tiles, and everything into the city

Kobina, with a video of the real court: "let's upgrade the food court. it's too occupied. the real one doesn't have the umbrellas but I want us to keep the umbrellas but only about 4. them look at the pavement of ground, the water feature, the wall cladding and pillar protruding stone cladding (We can use POM for this) which in fact is also on the outside but was not done"; "some shops like Nom & Regret have tiling but not depth. let's add the POM there as well"; "pls use eden tree"; "make eded tree models that match the accra mall one if we don't have"; "put all there" (the lift ride, what can be moved, the sounds).

- **Court** (`wasm/accra-mall/src/court.rs`, `src/mall/jets.ts`): four parasols, block paving with its dark bands, the tiled square with the jets, planters and benches in stacked stone. **Reused**: the beach parasols, the fountain system (`src/render/fountain`; the jets are set in the mall's code, not with the editor's water tool; High and Ultra only), CC0 scans.
- **Stacked stone** (`src/surface/ledge.ts`, finish `ledge`): in the thatch scans' own arrays and march, so no new texture unit. On the court's pillars and planters and on the pillars outside (`blender/landmarks/accra_mall.py`).
- **Depth in tiles, paving and slats** (`src/mall/relief.ts`, `Quality.mallRelief` 0 / 1 / 6 / 10).
- **Clipped figs from Eden Tree** (`tools/mall/trees.mjs`, `trees.py` -> `public/mall/trees.bin`): looked for first among Eden Tree's kinds in the game, the extra small ones too: none is clipped or flat-topped. Three new ones are grown by the same generator with its palmate leaf and platanus bark (both already ours) and the crown laid into the clipped shape. Near 4,600 to 5,200 triangles, middle about 2,400 (Low). The trees I had made by hand in `court.rs` are gone.
- **Into the city** (`src/mall/alive.ts`, `city.ts`, `play.ts`): the lift is ridden, not a jump between floors: `wasm/accra-phys/src/movers.rs` takes the cabin and its six door leaves as moving solids. F calls it, sends it, takes a loose thing up and puts it down; the left button throws. Sounds and knocks as in the playground; the city outside is dulled indoors.
  - **A bar stood across the lift's lower door** in the baked solids, from when the lift only set one down on the other floor. It is now only in the physics of things (`solid.rs`, `bare`), so a chair cannot fall into the shaft.
  - **The camera went over the shaft's walls upstairs**: they were as high as a rail for the physics. 2.9 m now (`cinema::of_shaft`).
  - **A shut lift door held the player fast**: the character controller cancels movement along a contact with a kinematic body both ways. The lift's boxes are fixed bodies set in place each step (`movers.rs`, test `a_shut_door_lets_go`).
  - **A game saved in the lift came back on the roof**: the floor is looked for 7 m down (`src/workers/kit.ts`). Only for a saved game: anywhere else within 1 m, or "Play from here" on a building's wall puts the player inside it (`tools/playcheck.mjs` found that).
- **The ground outside, not drawn from inside** (`accra-mall/src/city.rs` `sees`, `ways_in_view`; `src/mall/city.ts`; `src/render/mainCull.ts` `indoors`, `way`, `cut`; `src/render/terrain.ts`): the terrain lies under the mall's floor and cost Medium 2 ms a picture there. With no way out in sight, what lies on the ground is left out; with one in the picture, the terrain is drawn only in the doorway's part of it. A shop that opens on the street and no walkway (71) counts as a way out (`outs`). First checked on four views only, which said "the same": `tools/mall/ground.mjs` (both floors, 96 views a preset, with and without) then found 12 that differed, for the two faults below, which had been there before.
  - **No upright under many shop windows**: the walkways slope, a shop's floor is level, and nothing closed the step between them (35 of 66 shops, up to 1.17 m at 68B): `lib.rs` `step_face`, test `no_step_along_a_front_is_open`.
  - **A slit of 3 cm between a walkway and about 170 fronts**: `tools/mall/plan.py` runs the walkways on under the frames.
  - Left of the 96: one view with the eye inside a wall.
  Medium, one run each before the chip's load was known: hall 9.1 to 6.9 ms, court 8.8 to 6.7.
- **A trap**: a check of ours (`walls.mjs --part=0/2`) had outlived its `kill` and kept a browser open for over two hours. Timings of 30 Dec between 01:18 and 03:40 UTC were taken beside it. Look for leftovers (`ps -Ao pid,etime,command | grep tools/mall`) before timing.
- **Benches square** (Kobina, 30 Dec: the outer corners square, then "to save tris we can even saqure out the inner part of the bench"): `court.rs` `bench`, 24 triangles each for about 200.
- **The drain round the jets in depth** (Kobina: "make this type of rain drain cover, flat sheet but with depth perception using the same techniques we used for the road drains and the gulleys"): `src/surface/grate.ts`, finish 34 `GRATE`. **Reused**: the way of `gullyGrate` (`src/render/roadMaterial.ts`); it could not be taken as it is, being written for one gully's size in the road's decal with flat bars. A flat ring of 8 triangles where about 500 loose strips lay (1,000 triangles). Low has it as seen from straight above. A ternary on a struct does not compile in WebGL: a bake run with the broken shader went on without a word, so look for "Shader Error" in a bake's log before trusting its pictures.
- **Sounds in the city**: `tools/mall/cityheard.mjs` (they start inside after a key, nothing clips, they stop outside). Not listened to by anyone.
- **The mall's own read of its baked light** (`src/render/lights/bounce.ts` `BAKED_GLSL`, `RoomLight.own`; `src/mall/place.ts`): its materials read the two baked volumes from their own uniforms, and are made without the city's lamp loop (`LL_NONE`, the train session's find) while no placed light stands in the mall (`lamps`, `CityMall.lampsHere`, looked for every other second). The lights' block, the room loop and the lamp loop together were 4 ms of Medium's 8 at the main door, though no lamp was lit; either alone out saved 0.7 to 1.7. Pictures old against new inside: under 0.01 % of the pixels differ, day and night. Lost: at night a strip of wall beside the main door no longer takes the street lamp outside. `tools/mall/lamp.mjs`: a lamp placed in the mall lights it, and taken away the picture is as it was.
- **Timings, 30 Dec, in the city, 1920x1080 uncapped, M3 Pro, 3 rounds, the GPU to itself** (p50/p99 ms). Medium: main door 8.13/10.0 -> 4.89/6.5, hall 6.95/8.5 -> 4.42/6.2, court 6.3/7.7 -> 3.58/5.3, outside the front 7.76/9.9 -> 6.96/8.9. High: main door 15.2/20.1 -> 13.2/16.7, hall 13.9/18.8 -> 12.1/14.4, court 12.3/16.8 -> 11.9/16.0, front 13.0/15.8 -> 12.4/15.2. Ultra after: 16.7/27.0, 16.7/19.6, 15.4/19.5, 17.8/21.7. Low: 2.6/3.8, 2.5/3.8, 1.9/3.7, 2.7/4.2 (before; its materials are not changed). Gates: Low 3.0/5.0, Medium 6.5/8.3, High 7.0/8.3, Ultra 14.0/16.7. **High and Ultra are over**, outside the mall as in it; of High's 11.4 at the main door the mall's inside is 4.5.
- **A trap**: `city.mjs --ab` keeps both pages open and each draws all the time: its two numbers are both about double. One page a version (`cityprof.mjs --qset`), the first run again at the end.
- **The court from the air**: over 45 m up, or off to the side of a way in, the inside was not drawn and the closed model's bare slab lay where the court is (found in the straight-down views, 30 Dec). Now it is drawn while its floor can be seen over the parapet, to 220 m (`court_seen` in Rust), and from up there only the building, the far fronts and the court's own things (`Fitout.over`, `Fronts.frame(c, over)`): 108 draws, not 495. Over the cinema's roof the eye was taken to be in the cinema and the rest was hidden: fixed (`cinema.ts`). Beyond 220 m the bare slab is still what is seen. Checked: Low, Medium, High from 50, 100, 150 m and slantwise; up and back down into the mall gives the same picture.
- Floors after the last bake (`ground.mjs`, Medium): 96 views, 0 wrong. Paving and stone from 25, 60, 150 m and slantwise: no repeat seen.
- From the air, timed only while other programs held the GPU at 60 to 98 %: the court about 0.4 to 1.1 ms on Medium, up to about 1.2 on High. To be taken again on a quiet machine. `npm run check` passed whole before the from-the-air change; after it: type-check, 35 crate tests, walk on Medium (`--only=way,door,till,lift,wall,shut`).
- Later the same night: no other session drawing, though something outside them still held the GPU at over 90 %. The court from the air, by hiding it: Medium 0.3 to 0.5 ms, High 0.6 to 0.8. `npm run check` whole again after the from-the-air change: 20 of 20 pass.


## 30 Dec: made cheaper, and what belongs in the core

Kobina asked for the unseen to cost nothing, then for it to be built into the core and not into the mall alone. The map and the order: `docs/core/README.md`.

- **What is drawn in there now**: the city through the ways out only as far as it is seen; no sky, sea, or sun shadows where none can be seen; what stands
  behind the walls of the shop one is in; plants, grass and ground chosen for the opening one looks through (`src/mall/city.ts`, `src/render/mainCull.ts`,
  `wasm/accra-mall/src/sight.rs`).
- **Pictures of shops in their windows** (`src/mall/panes.ts`, three views a window): from 36 m on, on every preset. From 18 and 26 m they showed wrong
  things (a wall of wood, striped shelves), for 0 to 0.4 ms; plain forms there look the same as whole ones. In the hall on High that costs about 0.5 ms
  against the nearer pictures (8.75 to 9.3 ms, two runs on different builds).
- **Found by the checks and fixed**: a patch of sun on the bank's floor where the sun's shadow map was no longer drawn. Now: no map, no sun
  (`lighting/index.ts`), for every place.
- **In the core already**: by night the sun's shadows are not drawn (287 draws, 3.2 million triangles, about 1.0 ms a frame at a street on High); when the day
  comes back they are whole again (`viewCull.ts`).

Frame, uncapped, median / 99th, 1920x1080, `tools/mall/city.mjs --time --rounds=2` (before: the same day, before any of it):

| | Low | Medium before | Medium | High before | High | Ultra before | Ultra |
|---|---|---|---|---|---|---|---|
| In front | 3.3 / 4.5 | 7.0 / 8.9 | 6.4 / 8.0 | 12.4 / 15.2 | 11.3 / 13.2 | 17.8 / 21.7 | 16.8 / 20.0 |
| Walkway | 2.9 / 4.3 | 4.9 / 6.5 | 3.2 / 4.4 | 13.2 / 16.7 | 6.2 / 7.5 | 16.7 / 27 | 8.2 / 10.2 |
| Main hall | 3.0 / 3.9 | 4.4 / 6.2 | 3.9 / 6.2 | 12.1 / 14.4 | 9.3 / 12.4 | 16.7 / 19.6 | 13.0 / 22.5 |
| Food court | 2.8 / 3.6 | 3.6 / 5.3 | 3.4 / 4.6 | 11.9 / 16.0 | 7.3 / 8.8 | 15.4 / 19.5 | 10.4 / 12.3 |

High's gate is 7.0 / 8.3: the walkway passes, the court just misses, the hall and the front do not.

**Checks**: floors on High 96 views, 93 the same; the 3 that differ are one spot inside the liquor shop's shelf, where nobody can stand (`core.step` knows
walls, not furniture). From outside, Medium, 60 views, 0 wrong. Behind the walls, all nine parts, in the playground: 12 of about
500 views differ. Seven are looked at in the pictures: which bottles near one are drawn whole (One for the Road), a shop seen through the back of a wall that the
city's building covers (OK Honolulu: the same both ways in the city), a sliver of skirting (TrolleyMax, 0.1 % of the picture in the city). The rest are the same
shops' other sides, 17 to 33 of 129,600 pixels at the wig shop and Café Faux not looked into. Walk, lamps, movement, `npm run check` (19 of 19): all ok.
The court and the walkways after the bake: looked at from six places, nothing wrong seen.

**Seen on the way, open**: OK Honolulu's street door opens on a bare, dim, walled space in the city, with dirt for a floor.
