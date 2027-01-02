# The craft: canoes, jet ski, fishing boat, rod (25 Dec 2026)

Session **craft** of the water play (`docs/research/water-play/PLAN.md`). Kobina said to plan it well and decide, so the two research
questions were not asked: every choice and why is here. Nothing is committed; nothing was timed (his word on the beach holds).

## What there is now

| Kind (number) | In the editor | Real measure | Near / middle / far triangles | Middle from, far from |
|---|---|---|---|---|
| Canoe, 14 m (0) | `accra/canoe#18..21` | 14 x 2.1 m, 40 hp | 4,531 / 1,806 / 595 | 16 m, 60 m |
| Dugout (5) | `accra/canoe-small#0..3` | 6.2 x 0.84 m, one or two paddlers, no motor | 1,766 / 740 / 282 | 16, 60 |
| Large canoe (6) | `accra/canoe-large#0..3` | 17 x 2.4 m (18.1 over her stem and stern heads), planked sides, floor boards, nets | 6,003 / 2,400 / 677 | 16, 60 |
| Purse-seiner (7) | `accra/canoe-largest#0..3` | 21 x 2.9 m (22.5 over all), broad thwarts, stem heads, a heap of net with corks | 7,309 / 2,812 / 737 | 16, 60 |
| Broken canoe: bow, stern, both (1, 2, 3) | as before | from the 14 m one | near 1,560, 1,556, 3,092; middle 806, 794, 1,584; far 244, 246, 486 | 16, 60 |
| Jet ski (4) | `accra/jetski#0..2` | 3.36 x 1.24 m, 385 kg | ridden 10,350; standing 5,849 / 2,576 / 362 (the hire number 305 to 356 near, 153 to 190 middle) | 9, 50; the player's own at least 9, 20 on every preset |
| Fishing boat (8) | `accra/fishing-boat` | 8.48 x 3.38 m (hull), 6.2 m to the mast's top, diesel, wheelhouse with its inside and wheel, a rod in its holder (2 Jan 2027) | 15,358 / 4,896 / 696 | 16, 70 |
| Paddle, steering oar (9, 10) | `accra/paddle`, `accra/oar` | 1.35 m, 5.15 m | 100 / 64 / 40, 44 / 28 / 12 | 6, 20 |
| Fishing rod (11) | `accra/fishing-rod` | 2.7 m, reel and crank | 4,196 / 1,029 / 688 (in the hand 5,182 / 1,099 / 730) | 5, 9 |

Counted from the build the game uses (`src/wasm/sea`, 25 Dec 13:17), the canoes with their flags in the model; where the flags are the game's own (High, Ultra) a canoe is 36 triangles less, the 21 m one 48.

| Kind | From outside: its source | Triangles, near / middle / far | On the GPU, KB near / middle / far |
|---|---|---|---|
| Jet ski standing | 25,178 | 5,804 to 5,855 / 2,552 to 2,589 / 362 | 222 / 117 / 30 |
| Jet ski ridden | 25,178 | 10,305 to 10,356 / as above | 365 / 117 / 30 |
| Fishing boat (counted again 2 Jan 2027) | 22,506 | 15,358 (6,199 outside, 5,910 inside, 1,500 wheel, 1,029 rod; the rest lettering, stripe and the rod's holder) / 4,896 / 696 | 663 / 337 / 62 |
| Fishing rod; in the hand | 23,276 | 4,196 / 1,029 / 688; 5,182 / 1,099 / 730 | 290 / 88 / 63; 322 / 90 / 65 |
| Outboard (in the canoes' counts) | 2,206 | 899 / 480 / 161 | in the canoes |
| Dugout | ours | 1,766 / 740 / 282 | 63 / 31 / 13 |
| Canoe 14 m | ours, the motor from outside | 4,531 / 1,806 / 595 | 199 / 95 / 35 |
| Canoe 17 m | the same | 6,003 / 2,400 / 677 | 265 / 126 / 40 |
| Canoe 21 m | the same | 7,309 / 2,812 / 737 | 307 / 142 / 43 |
| Broken canoe: bow; stern; both | the same | 1,560 / 806 / 244; 1,556 / 794 / 246; 3,092 / 1,584 / 486 | 57 / 34 / 11; 58 / 35 / 11; 121 / 70 / 23 |
| Paddle; steering oar | ours | 100 / 64 / 40; 44 / 28 / 12 | 8 / 6 / 3; 4 / 2 / 1 |

- **One table** (`wasm/accra-sea/src/craft_table.rs`, no wasm-bindgen, taken into `accra-phys` with `#[path]`): size, mass, where she is
  steered from, seats, draught moored and laden, how she lies on a slope, what fills when she is holed, the rod's bend and line.
- **One `section()`** for each hull: the drawing, the dry inside, the buoyancy, the holes and the physics read the same shape. The fishing
  boat is not round, so hers is measured on the model (nine points at 16 places, within 4 cm of her planks amidships, 7 at her ends).
- **What one stands on in a canoe** (asked for by the swimming session): her thwarts, boards and net are in the table too (`Stow`), drawn and trodden on from
  the same numbers; `tread(kind, x, z)` gives how high a foot stands there. Against the drawn mesh: 1 cm off on wood, 2 to 3 on the net on average (test
  `trodden`); 5 us a call, nothing allocated. The drawn models are the same to the byte (577,050 triangles hashed before and after).
- **Seats and thwarts of the three motor canoes** (found by the swimming session, then by looking at a person in every seat on every preset). Rows had the
  model's x in them, bow for stern; the 14 m one's helmsman sat on nothing; thighs went through planks and a leg through a floor beam. Now:
  - 14 m: five thwarts at 3.5, 1.4, -0.7, -2.8 and -4.67 m (ahead of her middle +), their tops no higher than 0.79 m (`Stow::high`, new: a thwart is that or so far under her
    rail, the lower), feet on her boards and the net. 17 and 21 m: one more thwart aft for the helm (-4.95, -6.5), feet hang by the plank's edge (`HANGS`: 0.53 ahead, 0.43 down).
  - Everybody but a dugout's paddlers sits: no paddling in a boat with a motor. Seat numbers and climbs are as they were.
  - Thwarts end inside her planks (they came out through the 14 m one's side), the steering oar lies on the left, clear of the helm's legs.
  - The fuel tank is 0.5 m further ahead and its hose goes along the floor, under the helm's thwart and up behind the helmsman, over the rail between the beams (16 points).
  - **Flagpoles** stand on what is under them, a thwart, the net or her planks (`craft.rs poles`, one list for the model and for the flag asset): they hung in the air from the height of her rail,
    one through a sitter's hand. The seat beside the 21 m one's pole is 15 cm further out.
  - Tests: `seats_have_wood_under_them` (seat within 5 mm of the wood, soles within 3 cm or hanging), `poles_stand`.
- **What turns** (the ski's bars, a motor but for its clamp, the boat's wheel, the rod's crank) is a range at the start of each level's
  triangles (`steers`) and a pivot, so a rider's hands and the model move together.
- **The rod**: `src/render/rod.ts` (`Rod`): bent in the vertex shader, line made in Rust (`rodLine`), crank turned: 2 draws, 312 bytes a frame.

## The remesher's steps (each step from the source; sheets in `pipeline/cache/craft2/*_steps.jpg`)

| Model | Source | Near | Middle | Far | What gave first below that |
|---|---|---|---|---|---|
| Jet ski | 25,178 | ridden 10,000 (0.03 mm off, 0.8 at most); standing 5,499 (0.15, 2.9) | 2,399 of the cut mesh (0.58, 6.8 at most) | 362 (2.61) | 7,500: the grips' ends; 4,000: the bow's bumper in flat facets; 1,900: the hood, the bumper and the saddle's edge break; 1,500: the mats and the bow are gone |
| Fishing boat | 22,506 | 6,199 outside (0.01), 5,910 inside since 2 Jan 2027 (3,499 had eaten the dashboard: below), both in her maker's own unwrap (`keepuv.mjs`), wheel 1,500 (0.52), names and stripe 1,176 | 3,516 (0.35, 5.5 at most), names and stripe 969 | 696 (1.48) | 4,600 outside: the bollards and the rope on them go angular, at 3,500 they are spikes; middle, from 8 m (Low): at 2,506 the fenders go five-sided and the rope's posts are gone |
| Outboard | 2,206 | 899 (0.51, 6.3 at most) | 480 (1.38) | 161 (3.75) | `pipeline/cache/craft/motor_steps.jpg` |
| Rod | 23,276 | 1,340 (0.07), reel 2,596 (1.28), crank 260 (2.68) | 437 (0.2), 592 (2.18) | 437, 251 (5.08) | the rings, the reel's round |

## Finer near by (later on 25 Dec, after the lead looked at the first ski at full size)

What gave from 2 to 5 m: the ski's bumper in flat facets, its grips and levers angular, its paint's edges ragged, its number smeared.

- **The paint is shapes now, not a picture** (`tools/models/skicut.mjs`): the source is cut along the paint's lines, each triangle says which
  of seven paints it has, and only then is it brought down, the lines held. One picture without any paint in it (the maker's shading, the
  saddle, the metal) does for all three skis, and the colours are a table in `craft.rs` (`JOBS`). Turned down: a 2,048 picture a ski, four
  times the memory for an edge that is still a texel wide.
- **The hire number is geometry** (`letters.mjs`), 3 mm off her side.
- **A level for the one the player rides**, 10,000 triangles: the template `accra/jetski#n~up` (`underPlayer` in `src/render/craft.ts`), and
  `craft.rs far_own` keeps it near to 9 m on every preset. 5,499 is for those standing about: the first step where the bumper still reads
  round. 2,895 is gone.
- **The fishing boat, judged the same way**: her bollards had gone to spikes (3,500 outside -> 6,199); her stripe had knees where her rail had
  been read (a smooth line through it now); her wood was a blur, for her own picture has 8 mm a texel and no more to give. **Her wood is the
  game's timber now**, stained the colour her picture has at each corner (`craftpack.mjs wooden`): rail, deck, planks inside, strakes, no
  picture and no draw more.
- **The canoes** held: their paint is over the kit's planks at 2 m a tile, their edges and lettering clean at 2 m.
- **She floats level**: her weight 42 cm aft and her line at 0.98 m (was 2.3 degrees bow down and 2 cm deep, told by the riding session):
  0.3 degrees and 1 cm now (`accra-phys` example `boat`).
- A fault found on the way: a boat whose motor is gone does not draw it by its picture's layer; the layers had moved and the line in
  `material.ts` (`hullCut`) had not: the fishing boat would have gone instead.

## Canoe research, and what was decided from it

- Sizes and crews: [Canoe Frame Survey 2016](https://www.crc.uri.edu/download/Final-2016-Canoe-Frame-Survey-Report.pdf),
  [FAO/IDAF working paper 37](http://www.fao.org/4/an076e/an076e.pdf), [working paper 35](https://www.fao.org/4/an074e/an074e.pdf), the
  [gear catalogue](https://www.fao.org/4/r0395e/R0395E02.htm), [Verrips on the paintings](https://www.marecentre.nl/mast/documents/JojadaVerrips.pdf),
  the 1968 rules for vessels' marks (regulation 5: letters 30 to 80 cm by length), the [FAO profile](https://www.fao.org/4/k7480b/k7480b03.pdf).
- One-man dugouts 4.5 to 4.8 m by 0.5 to 0.6; set-net 7.1 to 9.2 by 1.2 to 2.0; line about 15 by 2; ali, poli and watsa 13 to 20.5 by 1.6 to
  2.8, crews of 10 to 15, 25 to 40 hp. A 15.1 m poli measured at Chorkor (paper 37, GHA-1): beam 1.90, depth 1.10, draught 0.40, 2,800 kg light,
  about 8 knots; its steering oar 5.15 m, its three-pointed paddle about 1.3 m. Those are the drawn ones' proportions.
- Counted: James Town 279 canoes, 208 with motors; Chorkor 85, all but three purse-seiners; Teshie 72; Nungua 58; Osu 36; La 19.
- **Unverified**: how a registration is written; what the flags mean. The lettering is mine: the boat's "NYAME ADOM", "TEMA", "PSALM 23"; the
  skis' "CHALE 03, 05, 07".

## A fishing beach (`src/gen/place/aquatic.ts`, now `wasm/accra-sea/src/fleet.rs`)

- The editor's Fishing Beach lays out canoes of every size, in rows of one to five of a size (three of the largest), bows to the sea, the
  heavy ones nearest the water, paddles by two dugouts in five; those afloat lie to the swell in 2 m of water or more, clear of the breakers;
  fishing boats at anchor are a number of their own (0 to 8). **Which canoes**: every size, mostly big ones (a purse-seine landing like Chorkor),
  mostly small ones (a line and set-net one like La or Osu). The shares are my reading of the survey.
- There is no fishing beach in `world.json` today, so the city draws and pays nothing for this until Kobina lays one.
- **One model a size.** Four designs a size were four models and four draws. A size is now one model; its design is in its placement's colour
  (`KIT_CRAFT` in `src/render/kit/material.ts`), and the test `one_model_is_every_design` holds it to the four, corner by corner.

## Holes and flooding (`wasm/accra-shore/src/boats.rs`)

- Every kind floods by its own shape: rows of 25 numbers carry the kind, `hull(kind, data)` once a kind. `hit`, `along` and `spot` (the editor's
  click on a hull) moved from TypeScript to Rust with it.
- The fishing boat's holes: through her bulwark at the rail; **below her deck through her planks alone**, dark behind (the deck lies 10 to 40 cm over
  them: a hole in her bottom at first went through the wheelhouse's side and her deck).
- Two faults of the old one mended: water through a hole on her -z side was pushed upwards; a hole half out of the sea poured from about 0.3 m
  over it.
- Sinking times at the usual load, one 16 cm hole: dugout 54 s, 14 m 136 s, large 234 s, purse-seiner 426 s, fishing boat 784 s.
- **Names as shapes** (`tools/models/letters.mjs`): the boat's names and stripe are triangles laid 8 mm off her near level and 18 mm off her
  middle one. On Low the middle model begins 8 m off, and in its picture (5 cm a texel) her name was a smear.

## The quad looked at again (`tools/npc/quad.py`, `quadlod.mjs`)

- Its levels had been made with meshoptimizer, not Kobina's remesher, and the far one's racks came apart into slats. `quadlod.mjs` is the
  remesher now, every level from the source: **11,999 / 4,180 / 1,268** triangles (were 14,925 / 3,323 / 1,328).
- Near: 12,000 is clean (0.01 mm off, 1.2 at most); at 10,800 the fuel cap goes five-sided, at 9,500 the grips go flat. Middle: 3,200 for the
  body, and its wheels; at 2,300 the seat's edge goes. Far: 1,000 for the body: the racks hold together.
- The pack (`public/data/v1/npc/vehicles*.bin`, `.json`, not in git): `vehicles.bin` 4,898,248 -> 4,948,568 bytes, `vehicles0c.bin`
  19,399,068 -> 19,359,072, `vehicles0g.bin` 16,274,564 -> 16,234,568. Every other vehicle's bytes are the same, checked. The five files as they
  were: `pipeline/cache/quads-backup/dec25/`.

## Perf: the craft

```
Scales with: how many are placed within Quality.placedAssets of the eye. A size of canoe (any designs), a jet ski's paint and the
  fishing boat are each one draw a level in view
Draws, a mixed fishing beach of 55 things (shore page, Ultra): from the air 39 -> 28, along it 43 -> 33, from the land 41 -> 31, for the
  same triangles (39,890 / 117,620 / 53,554), and 4 for the flags
Geometry on the GPU, every canoe size ashore and afloat: 9,367 KB with a model a design -> 2,342 KB with a model a size
Textures: 12 layers of colour, 7 of normals (three skis share one near and middle), 1024 and 512 texels a side: 16.8 MB + 2.4 MB normals on
  High and Ultra, 4.2 MB on Low and Medium (9.2 and 2.3 before this session)
Download, only once one is placed: craft.bin 195 -> 1,953 kB; colours 2,750 -> 8,400 (High, Ultra) or 954 -> 2,491 (Low, Medium); normals
  460 -> 1,472
Triangles near by: the ridden ski 10,350 (one at a time), a standing one 5,849, the fishing boat 12,374, the largest canoe with her nets 7,309
Wasm: accra-sea 934 KB, accra-shore 261 KB (other sessions' work is in both)
Worker: a craft's three levels made in 0.7 ms (dugout), 5.3 (14 m), 2.7 (large), 2.5 (purse-seiner)
Rust against TypeScript: along 57 us / 409; hit 2.1 / 1.2 (kept in Rust: one source of the hull); a beach laid out 1.6 ms / 83 us (it lays
  out four sizes in rows and boats at anchor where the TypeScript laid out one; once an edit, in a worker)
Per preset, assetLods (how much further off the lower models begin): low 0.5, medium 0.7, high 1, ultra 1.5. On Low the sea keeps three
  hulls dry inside (Quality.hulls 3; 4, 8, 8 above): the fourth canoe in view has water drawn in her
Shadows ashore, Low and Medium (Quality.craftShade): a draw a size of craft ashore in a block, 282 to 737 triangles each (a ski 2,576: her far one's edge was ragged from 2 m), 80 bytes a craft; one program
  (made with the batch, before it shows); the sun's way asked every eighth frame. No pass, no texture
On High and Ultra the same for skis, dugouts, paddles and rods ashore: one draw more a size and block, and out of the shadow maps where all of a batch lie
  ashore (a ski was drawn there with up to her near level, 5,849 triangles a cascade)
Quad: near 14,925 -> 11,999 triangles, middle 3,323 -> 4,180, far 1,328 -> 1,268
Not measured: frame times (Kobina's word on the beach holds)
```

TypeScript left in what was touched: `craft.ts`, `rod.ts`, `placedAssets.ts` and the panels (three.js objects, the DOM, workers' messages, the
hand-over to and from wasm); `craftShade.ts` (a three.js mesh and its shader; three look-ups in the ground's sampler, itself Rust, a craft at each build); `craftshots.ts`, `boatshots.ts`, `tools/look/craft.ts` (the pages' cameras).


Credits: the jet ski and the outboard came with no name and no licence (**unknown**, to be cleared before publishing); the fishing boat is
["Fishing Ship game-ready asset"](https://sketchfab.com/3d-models/fishing-ship-game-ready-asset-f791868a8b5f4996a49a3c8cd99336f6), Dominik Biały,
CC BY 4.0; the rod ["Fishing Rod, Rigged and Animated"](https://sketchfab.com/3d-models/fishing-rod-rigged-and-animated-78991bf44cf54acb8660bef317d72c7a),
Ergin ERYILDIR, CC BY 4.0. In `src/credits/models.json` and `ATTRIBUTION.md`; the UNDERPOLY jet ski is out of both, nothing draws it.

## Looked at in the full game (25 Dec 2026: `tools/look/craft.ts`, the sheets in `docs/screens/look/craft/`, not in git; the single pictures were deleted on
25 Dec 2026 to free the disk, and that tool takes them again)

Every craft laid out at Labadi and in the lagoon behind it, near (1.5 to 5 m) and round it (11, 26 and 70 m, from above), dry and afloat.
What the first pictures showed, and what was done:

- **The red and the yellow ski were black near by**: `craft.rs hang` asked for the second and third picture, and there is one for all three
  since their paint is in the corners. Test `jet_paints` holds every paint at every level.
- **Small teeth along the wheelhouse roof and its windows**: the boat's pictures had been baked again on a new unwrap. She keeps her maker's own
  unwrap now (`tools/models/keepuv.mjs`: 6,199 triangles outside, 0.01 mm off; 3,499 inside, 0.14).
- **The nets were boulders**: lumps in one colour. A net is flaked down across the boat now, flake beside flake, its creases dark, its twine a
  picture worked out from a diamond mesh (`tools/models/netpic.py`, 0.9 m a tile), the head rope with its floats over it (`craft.rs Heap`).
  Its foot then stood out through the planks of the two largest: it lies against her side now and nowhere past it (test `nets_are_aboard`).
- **They stood on the sand as on a knife's edge**: a keel lay 3 cm in it. `craft_table.rs bed`: 4 cm a dugout, 6 the 14 m canoe, 11 the two
  larger, 12 a ski (the edges of her bottom touch), 20 the fishing boat; the slope she lies at is as it was.
- **The L of "PSALM 23" had no foot**: `letters.mjs` left out corners that lay on the line between their neighbours, and of two close together it
  left out both. Each is judged from the last one kept now; all the names were cut again.
- **The middle ski came apart at the saddle and its paint was in steps** (it is seen from 9 m on High and from 4.5 m on Low): it was 1,191 triangles with
  a picture a paint job. It is a step of the cut mesh now, 2,399, its paint shapes and its number laid on it like the near one's.
- That freed three quarters of a layer, so the boat's middle picture has a layer to itself: 2.5 cm a texel on High and Ultra, 5 on Low and Medium
  (was 5 and 10), for the same memory. And its step is 3,516 triangles, not 2,506: from eight metres the fenders were five-sided.
- **On Low and Medium they had no shadow and looked lifted off the sand**, the people and quads beside them with theirs: street furniture is in no
  shadow map there (`Quality.shadowProps`). `src/render/craftShade.ts` (`Quality.craftShade`, the height up to which: 99 / 99 / 1.25 / 1.25 m): her far model once more, laid flat along
  the sun's rays the way the vehicles' is (`Quality.lifeShadows`; the same material, so sunlit ground only and no pixel twice), in her own frame, where
  the ground she lies on is level: a slope cuts nothing off. For each one ashore; none for those afloat, none at night. Turned down: `shadowProps` on for these two presets, which would put all street furniture in the shadow passes.
- **The shadow gave another fault away: the dugout at the lagoon's mouth hung half a metre over the sand.** The land classes are cells of 10 m and still say
  water where the mouth was; `waterAt` then gives water at the ground's own height, and she rode its waves in the air. A craft floats only where the
  ground is under the water now (`src/render/assetGeo.ts batchesOf`); on a pond no water body was made for she lies on its ground instead.
- **On High and Ultra a ski's shadow was a smudge and a dugout's was not there** (Ultra pictures, 25 Dec): the first cascade's texels are 9 cm at street
  level, pulled 1.5 texels towards the sun and blurred over three, which a boat of three metres stands and one of half a metre does not. What is no higher
  than 1.25 m (skis, dugouts, paddles, rods) has the laid one there too, and leaves the shadow maps where a whole batch lies ashore. The laid one
  darkens by what the maps left lit, so under a palm nothing is dark twice.
  Its strength was the street's 0.44, right for Low's and Medium's sun; the shadow maps' own beside the fishing boat leave 0.30 of the sand's light at noon
  on High, so it takes 0.70 there (`craftShade.ts` SUNK). The street's quads and people keep 0.44 on every preset: `npc/materials.ts`, moves', in the shared notes.
- **Her shadow came up through her boards** (Low, both smaller canoes; faint on Ultra's dugout): a dark patch on her bottom. It was laid 4 cm over the highest of
  the ground under her, the boards are 2 to 3 cm over the sand. It follows the ground from bow to stern now, 1.5 cm over it (more from 14 m off, where the ground
  is drawn coarser), with no slope in its depth offset.
- **There was sand in the canoes**: the 14 m one bedded 11 cm and her planks are 4 thick, the dugout 6 cm, so a smooth tongue of beach lay between her
  thwarts. She beds less and has boards over her bottom (13.5 cm up, the dugout's thick wood 12.5; the two larger always had them: 42, 60), 20 triangles
  near by; test `no_sand_in_her`. The floors of the table and the feet of who sits in her go with it (`craft_table.rs`: in the physics' build of 09:04).

**The layers of the craft's pictures are 12 now** (the net's is the 7th): their numbers are in three places, `craftpack.mjs` PICS, `craft.rs`
BANDS and `material.ts` CRAFT_SIDES, so pack, wasm and page go together.

### Which pictures, on which preset (all looked at; the good ones in `docs/screens/look/craft/`, git-ignored)

| Preset | Craft | Quads | Beach of 55 | What they were taken with |
|---|---|---|---|---|
| Medium | 60, then 54 with everything in | 19 | 6, before the boards in the canoes | everything; `medium.jpg` |
| High | 195 of an earlier round, then 76 and 11 of the dugout afloat, one after another, then 30 of the skis and the two smaller canoes with everything in | 19, before that day's last changes of the craft (none are the quad's) | 6 | everything; in `high.jpg` the boat ashore is from the 76, the boat and the largest canoe afloat from the earlier round |
| Ultra | 105, then 47, then 22 of the ski and the dugout with everything in | 19 | 3 of 6: from above, the land and the sea (the turn was over) | everything; `ultra.jpg` |
| Low | 198, then 86 with everything but the shadow's last fix, then 52 with it | 19 | 3 of 6: from above, the land and the sea | everything; `low.jpg` |

### A person in every seat (Kobina, 25 Dec: "look at people sitting in the new seats, all presets")

Five seats each of the 14, 17 and 21 m canoes, on Low, Medium, High and Ultra: 60 sitters, eight pictures each (from ahead low and high, behind, both sides, over, at the feet, far), all looked at;
the sheets are `docs/screens/look/craft/seats-<preset>.jpg`. Taken with `tools/look/seats.mjs` (`--kind=0,6,7` a fresh browser each, tried again if the Mac's network changes under it; `--helm`: the helm only, and
six views close round the steering hand; `--wasm=<folder>` to look at a build before it is the shared one). The game itself seats only the player, at the helm; the other seats are reached by the tool's own word to the physics worker.

Those four sheets show the helms from before their hands were mended. After it the helms alone were taken again, 14 pictures each: the three motor canoes on all four presets (`helms-<preset>.jpg`), the
fishing boat on High and Low (`helms-fishing-boat-high-low.jpg`; not on Medium and Ultra since). The inner strut left out was seen on the 17 m canoe on High only (the other two are the same code; the
sheets show it still there).

| Found | Mended |
|---|---|
| thighs through a plank and a leg through a floor beam at two helms; oar across the helm's legs | thwarts' heights, helms moved aft, oar to the left |
| fuel hose through the helmsman's legs, tank against his feet | tank ahead, hose round behind |
| flagpoles hanging in the air, one through a hand | they stand on the wood (`poles`), seat moved 15 cm |
| on the two big ones the free hand 5 to 25 cm over the plank it is meant to lean on (the arm is too short, most when leaning to the tiller) | on the thigh where the plank is out of reach (`craft_ride.rs`, put in by the ride session, in the shared physics build of 25 Dec 15:21) |
| **the steering hand shut on nothing, 17 to 19 cm beside the tiller of all three canoes** (missed in the first three presets' pictures: from her right side it lines up; seen on Low from ahead and from above, then measured) | the model's tiller is out to one side of the motor: it is moved to the middle line (`craft.rs` `ACROSS`), raised on the 14 m one too (the ride session), and the hand put on it 7 cm from its end (`craft_table.rs` `GRIP`). `tiller_in_the_hand` holds every steering hand to what is drawn there, within 2 cm |
| the fishing boat's hands about 6 cm above and outside her wheel's rim and 5 cm in front of it | the table's two points are now the wheel's own width (`rim_hands` takes them so and puts the hands at ten and two); the same test holds the hands to the rim |
| her right hand still 3.3 cm short of the rim on High: the arms were nearly straight | the helm stands 18 cm nearer (x 0.80), elbows bent: 0 cm at rest, at most 4 under way and turning |
| the inner strut of the motor's frame went into the canoe's side, only its pointed tip was seen | left out (12 triangles fewer) |
| the fuel hose over the rail just under the steering arm, through the gunwale's strip on the two big ones and a little into the 14 m one's floor | over the rail behind the beams, a finger clear of the wood, into the side of the motor's cover; 31 cm from the hand |
| on the beach, the tilted motor's folded tiller through a strut | it tilts with the motor |

Seen and not the craft's: **far breakers drawn over a canoe's inner side** on High and Ultra, small white plumes at the horizon's height, seen from low in her (`src/render/gpuocean/composite.ts`, about line
595 to 624: spray in front of a floating thing's dry inside); rows of white specks in the clouds near the horizon on High and Ultra (the sky's); the main character's trousers open to the skin at the left hip.

### Still open

- **The ridden ski's finest level is in** (`src/render/water/driven.ts:152`, `wasm/accra-sea/src/driven.rs:201`, by the ride session, 25 Dec): seen here only as a placed
  one (`jetski0up`), not under the player.
- **A cream sliver beside a dugout afloat**, a few cm for a moment, when a wave stands over her low rail: the sea's dry form goes on above it nearly as wide as
  she is (`hullWide`, the sea's own files; cause and a way out in the shared notes, `craft-dugout-cream-edge.md`).
- **A quad's shadow is cut off on a slope, and too thin on High and Ultra** (`src/npc/materials.ts`, moves'; shared notes, `craft-vehicle-shadows-on-slopes.md`).
- **On Low and Medium a triangle of sea with foam lies inside the beach** between Labadi and Laboma (seen from above there on 25 Dec; the picture was deleted to free the disk): the shore's.
- On Low the sea keeps three hulls dry (`Quality.hulls`), the fourth in view has water drawn in her. The fishing boat's dry form is up to 25 cm narrower than she is above 1.2 m, the physics' hull with it: the step in over the rail is
  the jet ski's (the sea's own files; where and a way out in the shared notes, `craft-fishing-boat-over-rail.md`).
- **On the 14 m canoe the hand holds the tiller from below**, the wrist bent hard back and the elbow high over the beams (all presets; the arm's pose is the riding session's, who have been told).
- The feet at the fishing boat's wheel are 3 cm off their places (they stand on her floor). The main character's trousers show skin through a hole at the right thigh and the hip on Low, close by (his clothes').
- No fishing beach is in `world.json`: none is seen in the city till one is laid in the editor.
- The outboard's and the jet ski's licences are unknown. Frame times are not measured (Kobina's word on the beach).

## 2 Jan 2027: the fishing boat again

Kobina: "the boat has Nyame Adom on it remove it. leave the scripture. it's dashboard look decimated from remeshing. pls fix it. Also I didn't see the fishing rod in it."

- **Her name is off her**, both sides and the stern (`letters.mjs`, `shippaint.py`). The scripture stays, and TEMA on the stern, her home port.
- **The dashboard was eaten by the remesher**: her whole inside had been brought down as one piece to 3,499, and the small parts (throttle, gauges, switches, the shelf's edge) went first. What is within reach
  of the wheel is now kept in its maker's own triangles and the rest brought down round it (`keepuv.mjs --near=x0,y0,z0,x1,y1,z1,<margin> --out=`): 5,910. Middle and far are as they were.
- **A rod stands in a holder by the wheelhouse**: the rod we had (kind 11), its middle level near and its far one in the middle, in the boat's own draw, so no draw more. Taken by the player it goes from there
  (`BT.lent`, `Rod::shown`) and comes back when he puts it away.
- **Moored, she keeps within 0.40 m of her berth** on High and 0.49 on Ultra over 12 s (two lines and springs, `boat.rs`): she surged, and he who stepped for her missed.
- All of it is made again by `pipeline/cache/boat/ship.sh` (local; its sources are on the drive). `craft.bin` is 37 KB more.
- Still there: a jagged dark patch on her after deck on High by day is the sun's shadow, and was there before.

## Files

Uncommitted on 25 Dec 2026 and this session's (compared with the last commit; a file others changed too says which parts are these). Earlier parts of the same work, `wasm/accra-sea/src/levels.rs`,
`src/editor/panels/asset.tsx` and `tools/models/stepdown.mjs`, are committed already and unchanged since. Nothing tracked was deleted.

Added:

- docs/worklog/craft-models-session.md
- src/playground/shoreCraft.ts (nearly all)
- src/render/craftShade.ts
- src/render/rod.ts (made here; the fish session has changed it since)
- src/credits/models.json (the rows of the jet ski, the outboard, the fishing boat and the rod; the rest is others')
- tools/look/craft.ts
- tools/look/seats.mjs
- tools/look/seats.ts
- tools/models/keepuv.mjs
- tools/models/letters.mjs
- tools/models/netpic.py
- tools/models/rodmake.py
- tools/models/shippaint.py
- tools/models/shipsheet.py
- tools/models/skicut.mjs
- tools/models/skipaint.py
- tools/models/skisheet.py
- tools/shore/craftshots.ts
- tools/shore/floodcheck.mjs
- wasm/accra-sea/src/craft_table.rs (the riding session's: the 14 m canoe's raised tiller and clamp, `LEG`)
- wasm/accra-sea/src/fleet.rs

Changed:

- ATTRIBUTION.md (the rows of the jet ski, the outboard, the fishing boat, the rod and the quad's levels)
- docs/worklog/quads-session.md (two lines)
- src/core/quality.ts (`craftShade` with its four values, the comment of `assetLods`)
- src/data/worldEdits.ts (a beach's `boats` and `fleet`, the comment on `canFloat`)
- src/editor/modules/aquatic.tsx (the fishing beach's boats and fleet)
- src/editor/modules/placedAssets.tsx (`canFloat`)
- src/editor/panels/aquatic.tsx (the fishing beach's two new settings)
- src/editor/panels/hullHoles.tsx (each boat's own load and engine)
- src/gen/place/aquatic.ts (the layout is Rust's now, fleet.rs)
- src/gen/place/handlers.ts (the fishing beach only)
- src/main.ts (one line: `placedAssets.shadeBy`)
- src/playground/shore.tsx (the Craft group and which boat is holed)
- src/render/assetGeo.ts (the craft's part; the catch is the fish session's)
- src/render/craft.ts
- src/render/kit/material.ts (`KIT_CRAFT`, the holes in a hull)
- src/render/kit/models.ts (the canoe)
- src/render/placedAssets.ts (levels of detail, `CraftShade`; the player's craft leaving and coming back is the riding session's)
- src/render/shore/boats.ts
- src/render/water/boatRuns.ts (`craftData`, `DRY`; the rest is the riding session's)
- src/shore/boats.ts
- src/workers/place.worker.ts (a model's draft)
- tools/models/canoebands.py
- tools/models/craftpack.mjs
- tools/models/source.py
- tools/npc/quad.py
- tools/npc/quadlod.mjs
- tools/shore/boatshots.ts (one line)
- wasm/accra-phys/src/craft_ride.rs (only the free hand on the thigh, put in by the riding session, whose file it is)
- wasm/accra-sea/src/craft.rs (`motor_beams` is the riding session's)
- wasm/accra-sea/src/lib.rs (the lines on `craft`, `craft_table` and `fleet`)
- wasm/accra-shore/src/boats.rs

Built (everybody's sources are in them):

- src/wasm/sea/
- src/wasm/shore/
- src/wasm/phys/

Not in git, by .gitignore, and needed by the game: `public/textures/craft.bin`, `craft_albedo.ktx2`, `craft_albedo_half.ktx2`, `craft_normal.ktx2`; `public/data/v1/npc/vehicles.bin`, `vehicles0c.bin`, `vehicles0g.bin`
(the quad's levels in them). The pack's sources: `models/water-craft/`, `pipeline/cache/craft/`, `pipeline/cache/craft2/`.
