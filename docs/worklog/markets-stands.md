# Market stands: corn, plantain, popcorn, juice, ice-chest drinks (session market-stands, 19 Dec 2026)

A side session of [markets-session.md](markets-session.md). It owns `tools/trade/stands/` and
`pipeline/cache/trade/stands/`. Nothing committed, no game page opened, nothing measured: those are the main session's.

## How it is made

| File | What it does |
|---|---|
| `tools/trade/stands/source.py` | his models read, cut, remeshed and baked once (corn, coals, dispenser, popcorn machine, photo crops) |
| `tools/trade/stands/glb.py` | a small GLB reader, loose parts |
| `tools/trade/stands/bake/` | Rust: his remesher's own `BakeJob` (`wasm/remesh-core`, unmodified) baking a dense source onto a low mesh that keeps its own uvs |
| `tools/trade/stands/pictures.py` | the three layers |
| `tools/trade/stands/pieces.py` | every piece, near and mid, `pieces.json` |
| `tools/trade/stands/kit.py` | copy of the market family's `kit.py`, its folder changed |
| `tools/trade/stands/recipes.json` | the eight stands |
| `tools/trade/stands/look.py`, `assemble.py` | pictures of pieces in one Blender; whole stands laid out with the other families' pieces (not shipped) |

```bash
CARGO_TARGET_DIR=<dir> python3 tools/trade/slot.py cargo build --release -j 4 --manifest-path tools/trade/stands/bake/Cargo.toml
```

```bash
uv run --no-project --with numpy --with pillow python tools/trade/stands/source.py "<his models>" <dir>/release
```

```bash
uv run --no-project --with numpy --with pillow --with scipy python tools/trade/stands/pictures.py
```

```bash
uv run --no-project --with numpy --with pillow --with scipy python tools/trade/stands/pieces.py
```

All of it is offline. It adds no TypeScript and no run-time code.

## Why a bake of our own

His corn is 1,110,832 triangles: each cob is a core with about 630 separate kernels. Edge collapse cannot make one skin
out of 630 loose shells, so `binremesh` is the wrong tool for it. The low cob is built from the kernels' measured outline
(8 sides, 0.215 m with its stalk) and the kernels are baked onto it by his own bake. The kernels' colours are set one by
one: his pictures for them are smooth gradients, and Accra's roasted corn is pale with brown and black patches.

## Pieces

| Piece | Near | Mid | From |
|---|---|---|---|
| `corn-roast` | 328 | 36 | his Roasted Corn 001 (4 cobs) |
| `corn-roast-2` | 328 | 36 | the same, other cobs up |
| `corn-raw` | 552 | 90 | the same cobs, raw colours |
| `corn-husk` | 763 | 56 | the same, husks and silk made |
| `plantain-roast` | 292 | 60 | made; flesh from Poly Haven teak_veneer's grain recoloured (since 25 Dec 2026), burns laid on |
| `groundnut-twists` | 346 | 54 | made; nuts thrown in and baked |
| `drum-grill` | 529 | 44 | made 0.88 x 0.58; metal scans, embers from his charcoal |
| `coal-pot` | 409 | 49 | made; metal scans, the same embers |
| `charcoal-bag` | 445 | 30 | made; Fabric030, his charcoal |
| `hand-fan` | 84 | 16 | made; weave of his Straw Sun Hat |
| `popcorn-machine` | 1220 | 120 | popcorn_machine.glb remeshed and baked, popcorn and sign ours |
| `popcorn-cart` | 748 | 38 | made after vintage_popcorn_cart.glb, its wheel picture |
| `popcorn-bags` | 732 | 96 | made; popcorn from the same photograph |
| `dispenser` | 873 | 92 | his dispenser (Object_6) remeshed and baked, tanks clear |
| `juice-berry` | 232 | 30 | juice in the tanks: purple, red, yellow |
| `juice-orange` | 232 | 30 | orange, pineapple, sobolo |
| `juice-sobolo` | 230 | 30 | sobolo, ginger, green |
| `juice-tiger` | 230 | 30 | pineapple, tiger nut, red |
| `cup-stack` | 170 | 36 | made |
| `ice-chest` | 285 | 38 | made; Plastic010 |
| `bottle-row` | 882 | 114 | made, six refilled bottles |
| `bottle-row-sobolo` | 882 | 114 | the same |
| `bottle-row-water` | 896 | 114 | the same |
| `drinks-board` | 26 | 4 | own lettering; PaintedWood007A, Planks023A |
| `glass-box` | 182 | 76 | made after his bofrot seller's picture; Planks023A |

Whole stands, full stock, three seeds (triangles, the umbrella and the other families' pieces in them). Budget: near 4,000 (pack.py flags 5,000), mid 500 (flags 650).

| Recipe | Near | Mid |
|---|---|---|
| `corn` | 4282, 4282, 3191 | 485, 485, 393 |
| `plantain` | 4511, 4053, 2877 | 633, 579, 429 |
| `corn-plantain` | 4689, 4689, 4605 | 621, 621, 605 |
| `corn-pot` | 3412, 2649, 2204 | 396, 340, 310 |
| `popcorn` | 4029, 4029, 4029 | 455, 455, 455 |
| `popcorn-table` | 3623, 3623, 3293 | 447, 447, 417 |
| `juice` | 3393, 2499, 2778 | 445, 331, 377 |
| `ice-drinks` | 2827, 2542, 2542 | 387, 349, 349 |

## Layers (3, the family's limit)

- 0 (food and fire): corn and husk, drum steel and soot, embers (a kind 4 bed with its height; the hottest lumps on it are kind 5), cold charcoal, pot, plantain,
  groundnuts, a charcoal lump, sacking, the fan's weave and stick.
- 1 (popcorn): the machine, its sign, the cart's front, paint, wheel and steel, popcorn heaped and bagged, pine.
- 2 (drinks): dispenser, ice chest and lid, drinks board, cups.

The popcorn is heaped the way the coals are: every popped kernel a cluster of puffs, dropped in and read from above, its
colours taken from the photograph. The photograph itself is a small mirrored one and turned to mush on the heap.

## Sources and licences

| Source | By | Licence | Used for |
|---|---|---|---|
| popcorn_machine.glb, "Popcorn Machine" | Georgiy_Liahov | CC BY 4.0 (sketchfab popcorn-machine-e6069f4abfb14c7abb2937d0744a70ce) | popcorn-machine |
| vintage_popcorn_cart.glb, "Vintage Popcorn Cart" | Nikki_Maru (NK690) | CC BY 4.0 (sketchfab fe965e332307450e8f998227f3d15643) | wheel and popcorn colours, the cart's measures |
| espresso_machine__juice_dispenser_low_poly.glb | Renend Studio | CC BY 4.0 (sketchfab c10abc296e324c64821ccb497c807aac) | dispenser |
| popcorn_machine__boxes_psx.glb | Bonvikt | CC BY 4.0 | looked at, not used |
| Roasted Corn 001.zip | not given | **none in the zip** | corn, charcoal, embers |
| Straw Sun Hat | not given | **none in the zip** | the fan's weave |
| Poly Haven teak_veneer (since 25 Dec 2026, in place of the smoked fish scan, which had no licence) | Poly Haven | CC0 | plantain flesh |
| ambientCG PaintedMetal004, PaintedMetal006, Metal041B, PaintedWood007A, Planks023A, Fabric030, Plastic010 | ambientCG | CC0 | metal, wood, sacking, plastic |

No brand is on anything: the signs read POPCORN, "Fresh popcorn, hot & crispy" and "Ice cold, sobolo, pineapple, ginger, water".

## Looked at

Blender pictures first (`look.py`, 1100 x 750), each at full size; then the stands in the game's own renderer on its look
page (below). Never in the city itself.

- **Pieces, near:** front, side, back, high and below for all but the alike ones: `corn-roast-2`, `bottle-row-sobolo`,
  `bottle-row-water` and the four juices were seen beside their like, `drinks-board` from front and back.
  After the last fixes only the views a fix touched were taken again, not the whole ring.
- **Pieces, mid:** all the hard ones front and back, the food front.
- **Stands:** the eight recipes at seed 0 from front and back, seed 1 from high, seed 2 from the front.
- **Against his pictures:** `glass-box` beside the bofrot seller's (pale pine, battened lid, tall panes, short legs) and the
  dispenser beside the 9 L x 3 photograph (three clear tanks over a steel box, purple, red and yellow). Two differences
  left: his has fruit stickers on the taps and one shared drip tray, ours has plain black taps and a tray each, as the
  model has.

Faults found this way and fixed: the popcorn like gravel, the juice washed out behind its pane, red across the machine
mid's window, the dispenser mid's lids adrift, the grill mid's cobs in the air, pale strips behind the machine's back sign,
cobs open underneath (now closed all round), plantains open at their tips, the coal pot's handle short of its wall, the popcorn bags mirrored
down the middle, a fallen groundnut bag open at the bottom.

Left as they are: popcorn and groundnuts go soft closer than about 0.3 m; the corn silk is flat brown blades; a small gap
in the machine's lead at its plug; the mids of raw corn, plantain and groundnuts are rough up close (3 to 5 sides); the
raw cobs are six-sided.

### In the game's renderer (19 Dec, later)

`tools/trade/pack.py`, then `tools/trade/shots.mjs` for the eight recipes: 80 pictures (front, both sides, back, above, under,
close, mid, far, night), each looked at full size. The pack is within its limits (near 2,813 to 4,689, mid 387 to 621, far 28,
where the design's aim is 24). The only error on the page is the browser's own favicon (404).

Faults of this family found and fixed:
- the dispenser mid's lids hung in the air: the pack tool drops clear panes from a middle mesh. Its case is plain and pale now;
- neighbouring juices overlapped by 2 cm in one plane and flickered through each other, near and mid: each now keeps to its tank;
- the grill's embers hardly showed at night: the lumps glow higher up their sides, in a deeper orange. No triangles added.

After the fixes the five recipes they touch were shot again (50 pictures). All ten of `juice` and 11 of the grills' and the coal
pot's were looked at full size; the other 29 were compared with the first round by pixel: only small patches differ, up to 90
pixels a picture, most of them on the embers, the rest on goods of other families packed again in between. `popcorn`,
`popcorn-table` and `ice-drinks` had no change and were not shot again.

Not seen: the stands in the city (its light, ground and slope), the stands' lamps at night (the look page has none), the swaps
at their true distances, and any cost in the frame.

## For the main session

1. **ATTRIBUTION.md** needs three CC BY 4.0 entries: "Popcorn Machine" by Georgiy_Liahov, "Vintage Popcorn Cart" by
   Nikki_Maru (NK690), "Espresso Machine + Juice Dispenser (Low Poly)" by Renend Studio (links in the table above). The
   two zips (corn, sun hat) carry no licence (a third, the smoked fish, is no longer used: 25 Dec 2026): whether they may ship is Kobina's to say.
2. **Hours and names** (19 Dec, later): each recipe has `open` (corn and plantain 10 to 22, the coal pot 12 to 22, popcorn
   11 to 21, juice and the ice chest 9 to 20, after the research file's table of hours; the last two groups are my guess,
   it has no row for them) and `colourNames`. None has a `shut` form: the stand is packed up and gone. The seated sellers
   (`corn-pot`, `ice-drinks`) are supported.
3. **The juice is a piece of its own** (`juice-berry`, `-orange`, `-sobolo`, `-tiger`), picked with `any` and laid at
   exactly the dispenser's place, with no jitter on either. It stands 1.5 mm proud of the clear tank so that its colour
   does not wash out behind the pane. If the pane and the juice flicker far off in the game, that gap is the number to
   raise (`fills` in `pieces.py`).
4. **Power**: the popcorn machine and the dispenser are electric and no lead is modelled. They belong by a shop or a pole.
5. **`glass-box`** is for the hawkers' and food heaps: 0.52 x 0.40 outside, floor at y 0.085, glass up to 0.44, so about
   0.46 x 0.34 x 0.35 m inside. `bofrot-heap` (0.41 x 0.24 x 0.29) fits. No recipe of this family uses it.
6. **Mids of the machine and the dispenser are made by hand**, not remeshed: at that count the remesher closed the
   machine's window and smeared the picture. The dispenser's mid has four plain pale panes, or its lids hang in the air.
   The grill's mid has no mesh; its embers come up to just under the cobs instead.
7. The embers are kind 5 (glow) in the lumps and kind 4 (bed, with height) in the bed itself. At night the lumps glow
   orange between the bars; the bed's own red cracks do not, as kind 4 gives no light of its own.
8. **Ghost shadows** (the renderer's, every family's). A near stand's shadow is cast by its middle mesh, and `pack.py` puts every
   piece with `chance` 0.5 or more and `stock` 0.7 or less in it, whether this stand has the piece or not. So a stand throws the
   shadow of things it does not have, and they appear at the swap to mid. Seen here: `plantain` at the look page's first seed (a
   plantain bunch's shadow on bare ground), `ice-drinks` (a second chest's), `juice` (bottles' on the table). Seven of this
   family's eight recipes can do it, all but `popcorn`; by the same rule 18 of the booths', 6 of the market's, 5 of the shops'.
   A stand low on stock does the same with its goods. A proposal, not built: the middle mesh's vertices carry their piece's
   number, the instance a mask of the pieces it has, and the vertex shader folds the others away in both passes. The recipes
   were left alone: `chance` 1 would hide it, at the price of the variety, and would not cure the stock's case.
9. TypeScript added: none.

## A market as busy as Kaneshie: what holds and what does not (20 Dec)

Kobina: "I want us to make a market like kaneshi market look busy. let's see how it holds up". `tools/trade/stands/busytest.mjs`
lays 2,200 stands (a stand each 3.2 m on both sides of lanes 5.2 m apart) at (-1796, -4872) in a test page; nothing is saved.
Item 8 above (ghost shadows) has since been fixed by the main session.

High, 1920 x 1080, uncapped, M3 Pro, street front, medians of 4 rounds. **Another session's job ran on the machine during it**
(load 6 to 18): differences inside one page are usable, the totals are too high, and the `humanClose:0` page is thrown out.

| Page | neither | stands | stands, near to 12 m | stands and people |
|---|---|---|---|---|
| as set | 19.7 | 24.8 | 23.4 | 59.8 (54.6 to 67.9) |
| `lifeDetail:1` (no near people) | 19.3 | 24.8 | 23.1 | 34.5 |
| as set, again | 19.1 | 24.8 | 22.7 | 49.2 |

Triangles of the people, as set, 172 drawn: hair 4.91 M (134 heads), near bodies 2.77 M (110), all the rest 0.14 M. The stands 2.3 to 2.7 M.

- **Hair** has one level, his LOD 0 trial: 7,400 to 63,400 triangles a head, to 25 m (`Quality.hairCards`' comment still says 616 to 5,692).
- **Near people have no cap** (`accra-sim` out.rs), and `Cam::sees` says yes to everybody within 30 m, behind the camera too.
- **Sellers**: High's 86 reach 15 m here, Ultra's 135 20 m, Medium's 40 10 m, Low's 16 7 m. Past that, goods and nobody.
- `accra-trade` `select`: 0.16 ms a refresh on High for about 1,200 stands kept (node), not a frame. Nothing to win in porting.
- Stands are not tested for occlusion (`occlusion.ts` PREFIXES).

Proposed, in this order, all in Rust in the simulation's worker: a cap on near people, nearest first, and none behind the camera;
a coarser hair level past the nearest few (`tools/hair/bake.ts` LOD 3, his LOD 0 kept close up); a standing crowd at the far stands
(far level, no mind); the near stands capped the same way. Built the same day, next section.

## About 200 sellers, and the nearest-first limits (20 Dec, later)

Kobina: "I want you to only make about 200 sellers". (The spot of the test above turned out to be inside the market building's
model; the new one is the open ground round its south-east corner, where its traders sell.)

Built, uncommitted:
- **People** (`accra-sim` out.rs `rank_people`): those ahead of the camera, nearest first. `Quality.lifeFull` (0 / 0 / 8 / 16) have
  Adam's LOD 0, the next `lifeNear` (0 / 0 / 44 / 88) his near level, which High and Ultra had skipped; then middle and far. Behind
  the camera (0.6 rad past the view's edge) nobody is past the far level. Whoever has a place keeps it until another is clearly nearer.
- **Hair**: his level 2 in a pack of its own (`hair2.bin`, 2.7 MB; 1,532 to 8,324 triangles a head) for all but the nearest
  `Quality.hairFull` (0 / 0 / 4 / 8), who keep his LOD 0. Low and Medium no longer fetch `hair.bin` (20 MB).
  `tools/hair/bake.ts` writes both (`--light-only`); with no `--lod` it now bakes level 0 as the full one (was 3).
- **Sellers**: `tradePeople` 60 / 140 / 260 / 270 (was 27 / 67 / 144 / 225), three quarters of them sellers, on top of `people`, so a
  market no longer takes the pavements' people. No standing crowd was needed.
- **Stands**: `Quality.tradeNearCap` (0 / 0 / 60 / 110), the nearest in view (`accra-trade` `near_reach`).
- `life.setNearLimits`, `trade.setNearCap`: the same changed while running, for the A/B.

Scales with: the caps above, no longer with the crowd. `busytest.mjs time`, 1920 x 1080, uncapped, M3 Pro, both ways in one page
seconds apart, medians, with the first limits (High 12 full, 6 full hair; Ultra 24 and 12). ms a picture:

| Preset, where | no market | old way | new way |
|---|---|---|---|
| High, in the lane (8 rounds) | 13.3 | 19.5 | 17.3 |
| High, from the road (8) | 13.7 | 20.7 | 18.0 |
| Medium, lane / road (5) | 5.5 / 5.5 | | 6.0 / 6.7 |
| Low, lane / road (5) | 2.9 / 2.7 | | 3.0 / 2.9 |
| Ultra, lane / road (5) | 25.0 / 26.0 | 35.1 / 36.5 | 33.4 / 33.6 |

The final limits (High 8 full, 44 near, 4 full hair; Ultra 16, 88, 8), 6 rounds, taken later with nothing else heavy running but the
machine about 18% slower (the same empty street 15.7 ms against 13.3), so only the differences inside this table count:

| Preset, where | no market | old way | new way | old less new |
|---|---|---|---|---|
| High, lane | 15.7 | 22.5 | 19.3 | 3.3 |
| High, road | 16.2 | 24.4 | 21.8 | 2.9 |
| Ultra, lane | 27.0 | 39.2 | 35.7 | 3.5 |
| Ultra, road | 28.9 | 42.1 | 37.2 | 5.1 |

**The gate is not met on High or Ultra here**: High misses 16.7 ms in the market in both runs, and the street alone takes 13 to 16 ms.
Halving the limits again buys 0.3 to 0.4 ms on High: they are no longer where the time is. Bench flight not run. Low and Medium
hold 60 (2.9 to 6.7 ms on this machine); phones and weaker laptops were not measured.

Triangles on High 8.8 -> 7.4 M (lane), 7.8 -> 5.9 M (road). The stands are 0.7 to 1.4 ms of what is left on High, the people 2.9 to
3.5. Halving the full ones took 0.4 to 1.0 ms more (noisier run), so High went to 8 and 4 and Ultra to 16 and 8. Halving
`tradeNearCap` bought nothing.

Worker: simulation step about 0.9 to 1.0 ms on High with 544 people. Download: Low and Medium about 18 MB less, High and Ultra 2.7 MB
more and a near level a slot.

Checked: `hawkcheck` at 3411 -1626 (its default spot has no lights in today's traffic.bin), `simcheck`, `crowdcheck`,
`outfitcheck`, the trade crate's 16 tests, `tsc`. Looked at: 15 views on High, pairs old and new at 4 places, night, Low, Medium,
Ultra, a half turn at once (right within two frames), play mode on foot and in a car
(the person the game takes over as the car moves is drawn at the full level, 27,342 triangles; no errors). That play test laid the market on a
hillside (a fall of up to 2.3 m over 2 m, against 5 cm at Kaneshie), where sellers stand in the slope: a stand's people take the stand's height.

Seen, not from this change (the old way shows them too): long hair cuts through the clothes on the back; past about 15 m a shirt's
colour runs into the trousers' (Adam's middle level); the laid stands have no lamps at night. Low and Medium people close by are coarse.

TypeScript added: the two switches and the second hair pack's loading (fetch and three.js objects), no loops over people.
