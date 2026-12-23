# The beaches: Labadi (La Pleasure) and Laboma (22 Dec 2026)

Kobina: "let's build the Labadi, la pleasure, Laboma beaches", from ten pictures. La Pleasure Beach is Labadi Beach's
official name, so there are two sites. The animals and the horse riders are the animals session's
(animals-session.md); the bars and tents and the quad bikes were made by helpers of this session. Committed on
23 Dec: what stands alone (the Blender scripts and sites, the pipeline, the tools, the new surfaces and Rust modules). Not
committed: the wiring in shared files (`src/render`, `src/npc`, `src/gen`, `src/workers`, `src/main.ts`, `src/core/quality.ts`, the
crates' `lib.rs` and the wasm), and the new files that need it, since it calls the drinks', street people's, houses' and
stone sessions' uncommitted code: it goes in with or after theirs.

## What is where

| Piece | Where |
|---|---|
| Canopies (alternate, rings, stripes, Ghana, shut), benches, tables, loungers, tents, tyres | `tools/trade/beach/beach.py`, the kinds in `recipes.py` (24), packed by `tools/trade/pack.py` with the trade pieces' own textures: no new texture layer |
| Layout: umbrella blocks a vendor, singles, the hotel's loungers | `pipeline/accra_pipeline/beach.py`; `trade.py` calls its `splice` |
| Heights | the game's own ground, not the pipeline's (up to 3 m apart here): `tools/trade/beach/ground.mjs` writes `pipeline/cache/trade/beach/ground.json` |
| Buildings' places kept free | `blender/sites/beach-keep.json` (the buildings helper writes it) |
| People by the water | `beach.py people()`: wander points of kind 1 in `traffic.bin`, and the activity map at 2.0 there; `traffic.py` calls `with_people` |
| Who stands at the tables | `accra-trade` `crowd`: a long-reach kind with customers and no seller counts too |
| Palms on the sand | 98 of 6,346 plants out of `veg/v_14_2.bin` (`beach.py --fell`); `vegetation.py` leaves them out from now on |
| Horses | `public/data/v1/animals/beach.json` (`beach.py --horses`) in the animals session's format |
| Colours a stand is given by the city's file | the `LOOK` table at the end of `stands.bin`; an edited stand keeps them, the editor's Properties show them |
| How far the umbrellas are drawn | `Quality.tradeLong` 350 / 500 / 800 / 1,200 m (the far mesh only) |

Run again after the footprints or the ground change:

    cd pipeline && uv run python -m accra_pipeline.beach --people

It writes the same bytes when nothing changed. `--dry` writes nothing. What the live files were before is in
`pipeline/cache/beach-backup/` (trade pack, stands.bin, traffic.bin, the plants' chunk).

## The bars (Kobina: "build the bars to be usable ... drinks and food and people, music (occasionally), ability to climb their stairs")

53 bars. The buildings (rooms, floors, counters, bare shelves, kitchens, stairs, bulbs) are `blender/lib/beach.py` with the
two landmark scripts; they write `blender/sites/beach-bars.json`, and everything in them is laid from that list, so it follows
a re-export: `cd pipeline && uv run python -m accra_pipeline.beach`.

| Piece | Where |
|---|---|
| Stock and furniture: shelves, counters, kitchens, tables, loudspeakers | kinds `bar-*` at the end of `tools/trade/beach/recipes.py`; laid by `beach.py bars()`; one new piece, `speaker-stack` |
| Standing on a bar's floor, not the ground | the `HIGH` table at the end of `stands.bin` (row, height); the editor and its edits keep that height |
| Sitting, drinking, dancing | twelve Rocketbox takes (MIT) baked by `tools/npc/mocap/bake.mjs --set=bar` (hips 8.5 cm down, for 42 cm seats), put on Adam's skeletons by `tools/npc/people/bar.py` -> `npc/bar.bin` (1.49 MB); added after the people's own clips by `src/npc/barClips.ts`; `Quality.barLife` (1 on Low, the sitting clips alone, `bar.low.bin` 99 KB; 2 above). Run bar.py again after any `pack_models.py --people` |
| What a customer does | a recipe's `customers`: `[x, z, 'sit' / 'lounge' / 'drink' / 'dance' / 'stand', degrees]`; `accra-trade crowd()` -> `accra-sim hawk.rs`. Dancers 17:00 to 03:00 |
| Bulbs as real lights | `beach.py write_lamps()` -> `landmarks/<site>-beach.lights.json` -> `src/render/lights/bars.ts` (bulbs within 5 m of their shared middle on one floor shine as one: 110 lights at Labadi, 81 at Laboma, from 554 bulbs) |
| Music | `src/sound/barMusic.ts`; the five bars with loudspeakers in `sound/bars.json`; volume is the graphs' `music.volume` |

**Kobina's songs:** `node tools/sound/music.mjs <folder of songs>` (made to one loudness, MP3 128 kbit/s, into
`public/data/v1/sound/music/`). Until then the bars are silent and one small request is made. 17:00 to 03:00 all five play; by day each in
about three hours in ten. `node tools/sound/musiccheck.mjs` tries the player alone.

Drinks were black at night, here and on every stall (High and Ultra): `src/render/tradeClose.ts` worked out its own light and
took only the shine from the local lights. It now takes their light on a white card too; the day picture has nothing added.

Frame cost: `node tools/trade/beachprof.mjs [--night] [--q=]` (goods, buildings and bulbs switched off in turns on one page).

## The bars again (Kobina, 22 Dec: "I don't like the quality of the beach bars ... they all look alike and lack character ... I'm not impressed with where they serve or the bar counters")

"visual quality first, then high performance tuning"; "no benchmarks until we're ready"; "make a playground to test things in
isolation first". So this round was built and looked at, not measured: **the frame costs below are from before it.**

Every bar is dressed from a kit of parts, one look a bar: its counter, back bar, stools, lamps, signs, walls, floor, posts,
kitchen, outside and what it sells. Nothing is shared by two bars but the parts.

| Piece | Where |
|---|---|
| The kit: planks cut from a scan's own boards, canes and lashings, ropes, tubes, slabs, tiles, turned pieces, pictures | `blender/lib/barkit.py` |
| Counters, back bars, taps, awnings, stools, neon | `blender/lib/bar_parts.py`, `bar_looks.py` |
| All 53 looks, kitchens, the store, the big hall's walls, plain buildings' shut doors | `blender/lib/bar_styles.py` (`LOOKS`, `OUT`, `kitchen_in`, `store_fit`, `hall_walls`, `plain_wall`) |
| The scans (21 CC0 sets, in the cache only) | `pipeline/accra_pipeline/barscans.py` |
| Signs, name boards, posters, chalk menus, murals, tiles, cloths, the rice bags' print (109 pictures) | `barart.py`, `barpaint.py`, `bartv.py` (`python -m accra_pipeline.barart <name>` draws one again) |
| What the game reads: `public/textures/bar*` (High and Ultra 4.06 MB, Medium 2.08, Low 1.00) | `bartex.py`; `src/surface/bar.ts`, `src/render/heroMaterial.ts` `loadBar`, `Quality.barTex` 512 / 768 / 1,024 / 1,024 |
| The mirrors behind the shelves | `BAR_MIRROR` in `src/surface/bar.ts`: the sky and the room's probe, no second drawing |
| Straw roofs with depth (parallax), two scans, no repeat | `src/surface/thatch.ts`, `blender/lib/thatch.py`, `pipeline/accra_pipeline/thatch.py`, `Quality.thatch`, `thatchRelief`, `thatchFar`; also a roof type for houses |
| Umbrella cloth lets the light through | `CLOTH_LIGHT` in `src/render/trade.ts` |
| Bamboo and zinc walls | `beachFin` in `src/surface/beach.ts`; the canes' gaps and roundness fade before they beat against the pixels |
| Brighter insides by day | `src/render/eye.ts`, `Quality.eye`: the picture opens up a little under a beach roof (`landmarks/*-beach.shade.bin`) |

**What each bar sells** is a line a bar in `pipeline/accra_pipeline/beach.py` (`RANGE`: three boards and a counter, letters for
spirits, bitters, beers, soft drinks in glass, plastic, home-made, mixed, cans, glasses). The bottles are the drinks session's
kinds `drinks-*`. `stands.bin` is now TRD3 (two bytes a kind: a kind number passed 127); 734 stands in the bars became 2,053,
336.6 -> 392.7 KB. `beach.splice` reads TRD2 and TRD3 and writes TRD3.

**The playground**: `/playground/bar.html?bar=<labadi-|laboma-><id>` (one bar, `&night=1`, `&model=` a trial build). In
the game: `node tools/trade/city.mjs <folder> '<name>@x,y,z<height>,heading,pitch;...' --q=high`.

    ACCRA_LANDMARK_OUT=<folder> blender -b --factory-startup --python blender/landmarks/labadi_beach.py   # BEACH_LOW=1: the low model
    cd pipeline && uv run --with pillow --with scipy python -m accra_pipeline.bartex
    cd pipeline && uv run --with matplotlib python -m accra_pipeline.beach                                 # after a change to the bars' records

### What ships, and how it is made live

A build gives one whole file a beach (25 to 27 MB). It never goes into the game: `tools/hero/nearpack.mjs` cuts it into the
shell (`labadi-beach.glb`, `laboma-beach.glb`), a small file a bar for its fittings (`near/`, 80 of them, fetched within
`Quality.barKit` 0 / 0 / 70 / 110 m of the bar), the low model and the collision, all zipped, quantised and read by Rust
(`wasm/accra-gen` landmark.rs, nearkit.rs; `src/render/nearKits.ts`). The whole files stay in `models/model-full/`.

    zsh: the two builds with ACCRA_LANDMARK_OUT=pipeline/cache/barkit/out, again with BEACH_LOW=1
    node tools/hero/nearpack.mjs labadi laboma --live
    cd pipeline && uv run --with matplotlib python -m accra_pipeline.beach      # if a bar's record, lamps or floors changed

**Running the beaches' Blender scripts plainly, or saving them from Blender, puts the whole file live: every fitting is then
drawn twice until nearpack runs.** Shells 1.25 + 1.30 MB, fittings 2.10 + 2.01 MB, low models 1.28 + 1.29 MB, collision 0.14 +
0.20 MB: 7.0 MB for both beaches on High (43.9 before the packing; the yard and the poles are in it). Large plain pieces (rails, posts, signs) stay in the shell
as `fittings_large` and are drawn to four times barKit. `?landmark=ts` brings the TypeScript builder back for the A/B.

Found and fixed on the way: a city house standing in the blue round bar (its own roof's outline, 5 m off: `ob@9233.2,-5167.8`
cleared); name boards hung at head height under eleven low eaves (they stand on the roof's edge now); store rooms and
changing rooms with open doors to nothing (shut, solid).

### Who sits where, and what they wear

Guests are the street crowd's own people, sent to a seat (`wasm/accra-sim/src/hawk.rs`): sellers first (`SELLERS` 100 m), then
seats to 70 m, about two thirds of the crowd's places; a table seen is filled, one is taken ahead of the eye, nobody appears in
view. `spawn_at_stand` dresses a guest again if another within 2.4 m has a like strong colour on, or one within 9 m has the
same outfit with a colour of its own (`twin`, `alike`): three at one table wore the same green shirt. To look at it without the
game: `node tools/trade/beach/crowdlists.mjs <out.bin> <hour> <reach m> '<x,y;x,y>'`, then the example `seatcheck`.

The clips sit on 42 cm seats with their feet on the floor (`hold_feet`, tools/npc/people/bar.py). Low has the sitting clips
alone. Chairs take their colour from their bar (`SEATS` in beach.py), and each bar deals from its own seed: a change to one
moves nothing in the others. The five music floors have small tables down both sides and the front, 4.8 x 4.8 m kept clear.

### Night

- By the camera the bars' lamps are real lights (`lights/bars.ts`, to `Quality.lightsRadius` 0 / 70 / 140 / 200 m). Past that,
  and everywhere on Low, the light is worked in: pools on the sand in the city's painted night light (`landmarks/pools.json`,
  `src/gen/nightPainter.ts`), and in the buildings a byte a corner, worked out as the model loads
  (`wasm/accra-gen/src/lamplight.rs`, the third byte of `aPbr`, the shader's `BEACH_FIN`).
- A light known only at the corners says nothing of a long wall, so faces near a lamp are cut: short by it, longer farther off
  (`Lamp::edge2`; Low and Medium's model to 7% of true, High and Ultra's to 25%, seen there only past 140 m). Triangles:
  Labadi 76,581 -> 105,335 (low 85,586 -> 122,992), Laboma 71,151 -> 100,430 (low 84,191 -> 128,434). Cut every 2.4 m it was
  196,843 / 151,013 / 159,448 / 149,428 with the same picture. *A rule that decides an edge by the light at its middle never
  ends*: an edge left whole can keep the ones beside it being cut for ever (it took the landmark worker down for ten minutes).
- Which side of a face its light is on is decided once for a flat piece, not triangle by triangle. A face with another looking the
  other way within 0.8 m behind it (nine places tried) is a side of something solid, and only its own side counts: nothing comes
  through a wall or a floor, and a post or a beam keeps what comes off the room. A true sheet (a roof, an awning) takes the side with
  more. Before, a wall or a name board with lamps on both sides had black triangles in it (`Backs` in `lamplight.rs`, four tests).
- Paving in the open takes the city's painted night light as the ground beside it does (`paver` in `heroMaterial.ts`, `streetLight`):
  it was black next to lit earth where its own lamps did not reach.
- Floodlights over fifteen name boards; neon at the White Box, Anchor House, The Lattice and the hall.
- A white marble top burnt out under the same bulbs a dark one needs: each counter's record says how much light its top throws back
  (`pale`, from its own tint, `beach.py` counter), and the bulbs over it are weaker by that (`write_lamps`, PALE 0.42).
- The sea at night: `nightGain` 0.018 (foam was 23 of 255 beside sand at 3 to 8), eased in at dusk.
- Hair: a lamp right behind a head shone through it (hair lets light through, and a lamp has no shadow to stop it), so black
  hair in a lit bar was white. The far side's light now stops at the hair's edge, and a lamp gives hair half its light (its
  strands shade one another, and a lamp throws no shadow to say so): `LL_HAIR` in Adam's own `src/human/hair/draw.ts` and in
  `src/hair/street.ts`, set by the lamps' loop in `src/render/lights/glsl.ts`. The sun and the sky are as they were.

### The nine upper floors, the floors, the boards

`UP` and `upstairs` in `bar_styles.py`: a room a bar (they had been one grey floor and one plain wall). Tiles, checks and slabs run
on one grid through the four pieces round a stair.
Boards have no sides in their joints. A lamp throws no shadow, so a board's hidden side caught the lamp in the kitchen behind the
wall, or the one behind the camera, as a hairline of pure white (at a glancing angle even a rough, dark face mirrors it). Walls
(`Kit.wall_boards`) and floors (`lay_floor`) have one dark face behind all their joints instead, counters' tops dark sides
(`Kit.board(joined=, backed=)`): Labadi's whole model 27.1 -> 24.1 MB, Laboma's 25.1 -> 22.9 MB.
Name boards' letters are traced from the finished picture (`pipeline/accra_pipeline/barletters.py`, contour lines to
`letters.json`, 59 boards) and laid as real shapes 2 mm proud, gilt ones 9 mm with sides (`Kit.words`): sharp at arm's length
with a 1,024 texture. After a change to a board: barart, bartex, barletters, build, nearpack.

### The signs on the counters

Every counter's goods had the same "ICE COLD" board (a piece of the kind `bar-counter`). Now each bar has its own: thirteen
pictures `card-*` (`barart.py`, "the signs on the counters"), dealt by `CARDS` in `bar_styles.py`, no two neighbours alike at the
till. Where they stand goes with where the goods are put, so `beach.py` writes the places to `blender/sites/beach-signs.json` and
says when they changed; the beaches are then built again.

### The pools and their terraces

- **Water**: `src/surface/pool.ts`, finish 93 (`op_93_<tiles' colour>`). One flat face a pool, its uv 0 to 1 over the rectangle, its mean
  depth in the wear byte. The shader bends the ray at the ripples, walks it to the bottom or a side, lays 15 cm tiles and two dark
  courses there, takes the light out with the depth (red first), and at night lights it from lamps under the water. The moving net of
  light on the bottom is for High and Ultra only (`BAR_TEX > 768`). No texture, no pass, no extra draw.
- **Terraces**: `pool`, `terrace_with(..., slabs=)`, `paved` in `blender/lib/beach.py`, and `Kit.paving` in `barkit.py`: slabs cut from the
  scanned stone, each turned its own way in five tones. The low model has one `paver` face a rectangle (its wear 0): slabs of the same
  size drawn along the terrace's own sides, in the scan's middle tone.
- **Furniture**: `K.deck(rec, f, r, pools, what, keep, m, rim)` hands a terrace to a bar's record (`beach-bars.json`, `decks`);
  `pipeline/accra_pipeline/beach.py` fills it with "tables" or "loungers" clear of the water and the ways, and puts a light half a
  metre under the edge for every 7 m of pool (`write_lamps`). `beachcheck` walks these terraces too.
- **Picture 10** (Laboma's pool terrace): its camera was worked out from the terrace's own straight lines: 34.8 degrees high, 12.5 m
  over the terrace, at 9844.77, -5122.30, looking 337.8 and 17.2 down. Seen from there the pools run away from the sand, so the
  terrace was laid out again to that plan, and the umbrellas, benches, canopies, booth and counter before it stand where the picture
  has them. What differs: the buildings and the car park behind (ours stand where the satellite picture has them), the tables' white
  tops, the glass food case, and two umbrellas at the front that our high water would reach.
- The one-pixel net on surfaces near other things was not the ambient occlusion (it stayed with that off): it was three's sun shadow
  filter, which turns its five taps by a noise of the pixel, made for a temporal anti-aliasing the game does not have. `sunShadow.ts`
  now sets five fixed taps (a turned square and its middle, 0.9 of `shadow.radius`): every soft shadow edge in the game is smooth, and
  ten sines a lookup are saved. Not timed.
- The club's pool stood on bare red earth: `court` (`blender/lib/beach.py`) lays slabs on the plane nearest to the ground between
  buildings, 7 cm over its highest bump, solid to walk on, its open edges down into the earth. The loungers on a narrow strip lie head
  to foot, 2.25 m apart (they had been set side by side there, one inside the next).
- Laboma's terrace is grey, as in picture 10 (`#b0ab9f`), the slabs' scan at a little over half its contrast.
- The floors are paving slabs (finish `paver`, 94: `src/surface/bar.ts` BAR_PAVE, `Kit.paving`): the slab scan, a joint drawn round each
  by its width (the finish's wear, in 2 m), spread over the pixel where it is narrower than one, sand blown over it; laid in bond.

### Drinks in people's hands

- Who drinks at a bar (clips `drink`, `drinkF`) holds one of sixteen drinks for good (nine glasses and cups, seven bottles), fingers closed
  round it, its rim at the lips at the top of the motion, the liquid level as it tips: `src/render/heldDrinks.ts`.
- The fingers are Adam's own: `tools/human/wardrobe/street_fingers.mjs` writes each body's hand with its finger bones (they had been
  folded into the hand for the street pack), `street_holds.mjs` closes each body's hand round a glass and a bottle in both motions and turns the
  wrist until the rim meets that body's lips (men and women in their own motion 0.5 to 6 mm off), `tools/npc/people/fingers.py` puts
  both into the packs as they are. `adam.py` and `pack_models.py` do the same in a whole pack run (not run whole since).
- The table: `src/npc/fingers.ts` (HOLDS rows after the hand shapes, 183 kB). The lists: `wasm/accra-sim/src/out.rs` H_HELD, by distance.
- Between two sips they keep it low for 6 to 15 s, swaying (`out.rs` sip): the clip over and over had them drink without a pause.
- Medium's nearest people have no finger bones: the glass sits beside a flat hand there. Low has nobody who drinks.
- The page to look at it by itself: `playground/hold.html?who=man-2,woman&pick=0..15&t=<s>&q=`; `&clip=walkPhone` (or any of the
  pack's motions) shows what the same hands do there.

### The counters' own signs

- 94 small signs on counters (price cards, chalk cards, "cold coconut", pay by phone, …), 53 bars, no two bars the same set:
  `blender/sites/beach-signs.json`, `bar_styles.py` CARDS / `counter_signs`, live since 22 Dec.

### The beer taps' own place

A tap used to be set on its counter by the model while the goods were dealt by their widths, so on eleven counters bottles stood in
it. A tap is now one of the things dealt: half a metre of counter of its own with poured beers before it (`pipeline/accra_pipeline/beach.py`
GROUP "p"; "s" is a group of glasses). The bar's look says it has taps (`bar_parts.py` taps), the pipeline deals them a place and writes it to
`blender/sites/beach-signs.json` "taps", and the model sets them there (`bar_styles.py` counter_signs). **So a change to who has taps takes two
builds: build, `python -m accra_pipeline.beach`, build.** The pipeline stops if a tap is dealt to a counter that has none.

### Glass racks, ice buckets, clean mugs

The drinks session made them (kinds 153 `drinks-rack`, 157 `drinks-ice-bucket`, 156 `drinks-mugs-clean`); here is where they stand. 64 racks of
sixteen wine glasses hang over the barman's edge at the fifteen bars that would have them (`blender/lib/bar_styles.py` RACKS, `racks()`): on straps
and rods from the roof, or on arms out from the steel frame where the look has one (`frame=`), beside what is written over the bottles and never
before it. The model writes where they hang into the counter's record (`racks` in `blender/sites/beach-bars.json`), the pipeline lays the stands.
A bucket and glasses stand with the bitters (GROUP "g", "s" in `pipeline/accra_pipeline/beach.py`), clean mugs beside a tap where the counter has
the room ("P"). At seventeen counters glasses had stood two centimetres into the bitters beside them: `tools/look/countercheck.py` finds that now.
In all 64 racks, 18 buckets, 110 half trays of glasses and 12 mats of mugs: 2,293 stands in the bars (2,199 before), `stands.bin` 398.6 to
400.3 KB, no new model or texture beside the drinks session's. Frame cost not measured.

### Beams, rafters and rails

They were the city's plain wood, whose grain stands upright on a wall: a beam read as short planks side by side. A stick is now a metre of
scanned wood (old boards; bamboo for the canes) with its grain along it, a strip of its own on each side (`blender/lib/beach.py` STICKS, stick()),
and the packer runs the scan on by each copy's own length (`wasm/accra-gen/src/nearkit.rs` LONG, tested; set by the mesh's name, `stick_…`). As many
triangles as before (12 a stick); no texture added.

### Posts that carried nothing, posts in scanned wood

About 80 of the 677 posts ended in the air under a roof that rises (gables, one-way slopes, the inner rows, the big hall's columns between
its trusses). A side post now goes up to a rafter laid over it, an inner row to a purlin from gable to gable, side posts under level eaves
have a wall plate over their heads; the big thatch has a ring beam, the hall's columns stand under every other truss, the white sail's masts
meet the cloth (`side_posts`, `inner_posts` in `blender/lib/beach.py`, `labadi_beach.py`). Two bars' posts had come through their roofs
(The Canoe's canopy, Golden Hour's thick ones): shortened. `tools/look/postcheck.py` finds a post with nothing on it: 11 of 360 left at
Labadi, all looked at (the marquee's ends, the mast, two under a slab), none of 317 at Laboma.

A wooden post at arm's length was a soft six-sided stick. It is a scanned pole now, one mesh of 24 triangles a wood, drawn out to each post
as the sticks are (`pole()`, `stick_post_timber`, `stick_post_cane`; 305 of them, 7,320 triangles for both beaches, no texture, 0.01 MB); the
old prism inside it is what is left from afar and what the plain model has.

### The shelters between the bars

Anchor House's porch and fourteen small shelters at Laboma belong to no bar, so nothing was known of them: their 25 bulbs lit nothing and
they stood empty. `beach-bars.json` has them beside the bars now (`shelters`: bulbs, floor, free ground). Their bulbs make 10 lights and 10
painted pools of light (362 lights, 84 pools on both beaches), and 28 tables stand under them in the colours of the bar nearest by, one at
least under each. The first layout put a table at the foot of Anchor House's steps and the player stuck on it (the walk check had only ever
walked empty floors): the landing is kept clear (`bar(clear=)`), the player goes all the way round with tables and guests in place, and
`beachcheck.py --stands` now walks all 53 bars between the furniture: 0 faults.

### Small things put right on the way

- Rafters end 9 cm behind their fascias (`frame_under(fascia=)`, `hip`); the Pavilion's eaves are boarded in; Net Loft's gable mats
  follow the slope of the roof (`Kit.sheet`); no golden trees beside the beaches.
- The steps between the hotel's terrace and the bar over it are only built where the sand really drops (they had been two handrails
  standing on level sand).

### Sand, sea, trees

- A steep bank of the beach's own is sand, not rock (`terrain.ts`: `rk *= 1.0 - cBeach * bLab`): the terrain drew every steep place as rock,
  and a strip of it, pink and stretched, stood under the Stilt Bar.
- `beach.py --floors`: the lots' ground classes (sand, earth, shore cells); `--fell`: the woods behind Labadi's wall and the bare
  strip by the bars. **Both have to run again after a full ground stage (`--floors`) or `vegetation.py` (`--fell`).**
- `src/render/terrain.ts`: the beach's own sand (`rk`, `bLab`), damp and wet bands; `ocean.wgsl` has two marked seams (`accraBedCol`,
  `ownSand`); soft shadows of people on sand (`shadowMaterial`).
- La Palm's beach and huts were re-laid with the same thatch and sand (`blender/landmarks/la_palm.py`).

- The city's far shrubs, near-black balls over the lagoon and every open field, are pictures of their own plants now (22 Dec, evening:
  `tools/veg/shrubfar.py`, docs/worklog/shrubs-session.md, "The far shrubs"). Some shrubs still stand in the lagoon's water (the packs').

### The bars in the Fly-to search

`tools/hero/name_index.py` `bars()`: 49 names ("Golden Hour, Labadi Beach"), the four kiosks left out. Only these rows were put into
`src/hero/names.gen.ts`: a full run would also add 88 other names that are not mine to add.

### Lamps behind a board

Medium keeps four lamps a pixel. A name board had the four bulbs behind it counted against it, so its floodlights went dark from one pixel to the
next: a hard line across the board. A lamp behind the face is no longer counted (`src/render/lights/glsl.ts` LL_FRONT, defined only for the
hand-built sites). Hair, leaves and glass must not have it: light comes through them. Roads and city walls could.

### Lamps under an upper floor, and the rooms above

A lamp throws no shadow, so the bulbs over a ground-floor counter lit the guests upstairs from under their chins (burnt white on Medium). A lamp
under an upper floor now says how far above it that floor stops its light: the tenth number of its row in `landmarks/<site>-beach.lights.json`
(`write_lamps()`), the record's 16 (`wasm/accra-lights`, `LightSpec.under`), and the shader skips every point higher up, before it counts against
the lamps a pixel may have. 20 of the 346 lights carry it; the soffit and the beams below stay lit. Any lamp of the game may set it.
The rooms upstairs then showed what the leak had hidden: one light stood between the bulbs over the tables and the string under the eaves, 5 m
from the back wall. Each row shines for itself upstairs now (`row` in `write_lamps()`), 16 lights in nine rooms became 24. A pale counter
downstairs no longer dims the bulbs above it.
Seen: all nine rooms at night on all four presets (Ultra with its reflection probes), `canoe` and Moonrise from below, two streets, a field and
the Alajo interchange at night (the kernel and the shader are every lamp's).

### The thatch, looked at from above and on every preset

Kobina's scanned thatch (`src/surface/thatch.ts`, `blender/lib/thatch.py`) had faults that only showed from straight above or close:

- A cone's and a hip's straw now runs down its own slope everywhere (`Cone.way`, `Hip.way`); the thin slivers at a hip took their
  neighbours' direction and read as dark blots.
- The ridge ends are shut with a fringe (`_cap`): one could look into the roof from the gable side.
- The walls stop just under the straw (`ztop + 0.12`): at the rounded corners they stood through it.
- Low and Medium have ragged courses too (the shader, no geometry). `#ifndef THATCH` guards the switch: an undefined name in `#if` is an
  error in GLSL ES, and a failed program shows as nothing but a line in the console.
- The third byte of a hand-built vertex's `extra` is the lamps' light on it, never shade: thatch that read it as shade went dark by day.
- La Palm was built again with the same straw, ten gazebos included. It has no plain model, so on Low and Medium the city's ordinary
  houses still stand in its place, as before.

Seen: thirteen roofs from above on High, the same on Low; on Medium and Ultra the round bar, ROUND THE CORNER, La Palm's huts and the hotel's
straw parasols from outside and at eye level under one.

### The car park and the yard behind Laboma (picture 10)

| Piece | Where |
|---|---|
| The parked cars: rows of places, how full | `PARKS` and `cars()` in `pipeline/accra_pipeline/beach.py`; written into `traffic.bin`'s parking list (`with_cars`, called by `traffic.py` too) |
| How full a car park of its own is kept | byte 10 of the 12-byte parking record (of 255; 0: a street's verge): `graph.rs` `kown`, `klots` |
| Its share of the preset's cars | `park.rs` `step_parked`: the street's places in range take at most half the cap, the car park what is left. The caps are the old ones (72 / 132 / 228 / 360) |
| Open dirt under the cars, green trees at the far side | `OPEN`, `LOTS` "BARE" (`--floors`), `WOODS` (`--fell`) |
| The unfinished block with its stair, wing, planked shed, two containers | "the yard behind the car park" in `blender/landmarks/laboma_beach.py` |
| Three light poles, two floods each | `lightpole()` there; real lights near, painted pools far and on Low, as the bars' |

200 of 236 places can take a car (the others are too near a trunk, a pole or a wall). **Order:** `beach --fell --floors` first, `beach --people`
after it: the cars keep off the trunks that are left. `blender/sites/laboma-beach-heights.json` has 131 rows now (the yard's ground);
1,083 points of the old rows differ from today's terrain by 2 to 10 cm, and nobody has looked at where.

Seen by day and night on High, by day on Low, Medium and Ultra; twelve views round the block, one from its top floor. The block's stair
was shut by its upper flights' end faces (`rawstair(..., over=False)` leaves them out); the player has walked it to the top since.

### The pop-up gazebo and the glass food case (picture 10)

Two kinds anyone can place in the editor, at the end of `tools/trade/beach/recipes.py`: 158 `beach-tent-pop` (3 m, straight cloth over a folding steel
frame, six colours) and 159 `food-case` (a painted angle frame with glass on four sides, eggs, bofrot, fish, tubs and sauces on three shelves, a light
tube under its lid, a seller and a buyer). Their pieces are `gazebo()` and `foodcase()` in `beach.py`. Packed with `pack.py --geo`: `trade.bin` 7,852 ->
7,937 KB with the drinks session's last pieces in it; triangles near / middle / far: 620 / 36 / 8 and 3,265 / 644 / 20. In picture 10's view: the magenta
gazebo stands 5 m before the picture's place (the satellite's kiosks are there), a table for four under it; the case is where the picture has it, with
the grill and the dark bench. The pool of the terrace is greener and the board wall behind it browner, both measured off the picture.

### Scallops on the walls: the sun's shadow, not the plaster

Plaster walls lit at a slant showed rows of small scallops. They were called a repeating texture first and that was wrong: switching the
relief off changed nothing. The soft shadow's five fixed taps (22 Dec) reach a texel and a half into a wall that the sun passes at a
slant, so the wall shaded itself. `src/render/lighting/sunShadow.ts` moves the point it asks about further out on upright faces (2.1 times
the offset on a wall, as before on the ground, so feet keep their shadows). It is the whole city's shadow: six places compared, only
people, clouds and leaves had moved. `antiTile.ts` and `surfaces.ts` are as they were.

### Light along the tops of walls under a roof

A saw-tooth band of sun, up to a foot high, lay along the top of every wall under a thin roof. The lookup is pulled 1.5 shadow texels towards the
sun (leaves and people need that), 20 cm on High, which put the wall's top above the sheet over it. Materials whose normals are their faces' own
(landmarks and buildings, `SUN_FLAT` in `heroMaterial.ts`) are now moved across the light instead, by what the filter needs at their slant, and
pulled by 0.4 texel; everything else keeps its lookup. With three or four cascades the first is a third shorter (`lambda` 0.8): 9 cm texels
near by on High in place of 13, for as many texels drawn. Seen before and after at five places by day and under a low sun.

### White dots in short hair on Ultra, streaks at the foot of the sea

Ultra's reflections find glass by the picture's alpha channel, and hair wrote its strands' coverage there: half-covered pixels were taken for
glass and mirrored the bright room. `solidCutOuts()` in `src/render/lighting/post.ts`: without samples in the scene buffer (every preset) a
cut-out's pixel is solid and writes 1. The marks for inland water and for what floats stand in the same channel, so High gains by it too.
The sea's bed, looked at through shallow water, was held at the frame's edge where the look-through runs past it, which drew its last row out in
streaks along the bottom of the picture: taken mirrored now (one marked line in `ocean.wgsl`).

### Brown bands in the shallows, the sea that went out when looked down at

Two faults of the sea's, both older than the beaches and seen while checking them.

**Bands of bare sand** a metre or so wide lay along the shore, 7 to 8 m out, and came and went with the swell. The sea there is two sheets: the open
sea's grid, which dives under over the last 4 m, and the ribbon that carries the wash, which should cover it. The ribbon was placed by distance along
the shore's normals, the grid by the shore's distance field, and that field runs slow (at the seam 0.79 m short on average at Labadi, 1.78 m at worst;
0.50 and 0.94 m at Laboma), so the grid was going under before the ribbon began. The ribbon's sea side now stands where the field has it
(`ribbonVertex` in `ocean.wgsl`, one marked step; the wash itself is untouched). A first guess, that the swell's troughs reached the bed, was wrong
and is undone.

**The sea was switched off** in views of nothing but the water's edge (straight down from under 30 m, or a walker looking at their own feet): what tells
whether any sea is in view read the outer heightmap alone, whose cells are 62.5 m wide. The shore counts now, by its own distance field, to 12 m up the beach.
That test ran in TypeScript every frame, for the sea and for the inland water; it is Rust now (`wasm/accra-ground/src/seen.rs`, the page's module 156 -> 162 KB),
the TypeScript gone. `node tools/terrain/seencheck.mjs`: 20,000 cameras, the same answers and the same shares of each inland look as the TypeScript with
the shore added; 101 of them saw no sea before. Its time is not measured (no benchmarks yet).

Seen on High: Labadi from 16, 25 and 60 m straight down, at eye level in the wash, from the sea; Laboma's shore; Korle lagoon from the air and
straight down. On Ultra: Labadi from 16 m straight down and at eye level. (Low and Medium draw their sea as a plane and never asked.)

### Thick posts

The Big Thatch's king post (34 cm) and its ring posts had one board of the weathered scan stretched round them, and an arm's length away its colours came
out as green and pink blocks. Two causes, two cures: a post thicker than 21 cm has two neighbouring boards of the scan round it (`stick_post_*_thick` in
`blender/lib/beach.py`, one mesh more at Labadi); and the shader takes the weathered wood's light and dark as they are and 40% of its own colours
(`src/surface/bar.ts`, one line, that scan only), for the blocks are the texture format's coarse colour steps: pressing it less hard, or evening its colours
before pressing, changed little and was not kept. Seen: the king post from the spot it was found at, the ring posts, the stilts under the terrace, tables and
beams in Golden Hour and The Canoe, on High.

### The umbrellas' caps and hoops

Every canopy has the small sewn cap over its vent, and the ringed one seven thin hoops, a yellow hem and a cap with an orange brim, as in
picture 10 (`HOOPS`, `CAPS`, `cap()` in `tools/trade/beach/beach.py`; the third colour, "Cap's brim", in `recipes.py`). Packed with
`pack.py --geo`: `trade.bin` 7,353 -> 7,380 KB, only the eight canopy pieces changed. Triangles near 330 / 426 / 642 / 586 (alternate, rings,
stripes, Ghana), middle 54 / 158 / 174 / 214. Seen on all four presets. The third colour was not tried in the editor.

### Bright dashes under a canopy at night

The laths under a thatch showed as rows of bright dashes: a lamp behind a thin round pole shines along its edge at full strength
whatever its roughness, in a line thinner than a pixel. `src/render/lights/glsl.ts` takes that shine away the rougher the surface and the
more from behind the lamp is (LL_FRONT materials only: the hand-built sites). Nine night views and the canopy: nothing else changed.

### Nobody in trousers of their own skin's colour

A customer at Net Loft looked as if they had no trousers on: tight ones in a brown close to their skin. `ped.rs` `like_skin` steps on to the
palette's next colour when a cloth is of the skin's hue and not twice as light or half as dark (tops, bottoms, shoes, jackets; uniforms are
left). Four palettes have such browns; no palette runs out. One test. The dressing of the older people (`dress`) is not changed.

### The fridges behind the counters (22 Dec, night)

Kobina said yes in the drinks session to rows of real bottles for the glass-door fridges. That session made them (kinds 160 to 167,
`fridge-*`, half a metre wide, four bottles deep, one behind each door on each board); they are laid by `cold()` in
`pipeline/accra_pipeline/beach.py`: `FRIDGES` (the six counters that have tall fridges and which drink's name is over each), `COLD` (what
stands on each board under that name, two sets), `LOW` and `LOW_BOARDS` (the low chillers at Night Heron and The Lattice). They are city
stands like the counters' things: picked, moved, changed and deleted by a click. A bar whose fridges change has to change there too: the
rows do not follow the model.

The fridges themselves (`cold_box` in `blender/lib/bar_parts.py`):
- The two low chillers were solid boxes with a picture of bottles. They are hollow now, two boards each, two glass doors a unit.
- Inside is white, lit in its own light and not the room's: the back, the sides, the ceiling and the boards are lit parts (a warm bar lamp
  made the boards look sandy at night); a lamp down each side and down both sides of the middle post.
- A lit face can say how much of its light shows by day (`day` of `lit()` and `pic()`, carried as the material's metal number, `barDay` in
  `src/surface/bar.ts`): a fridge's back is lit at noon, a painted name board is not. The low model's lights are weaker: on Low white on
  white was one white sheet, the boards gone.
- The doors' glass mirrored the whole sky under a roof and the bottles were seen through milk. `cg_<colour>_<opacity>_<mirror>`
  (`Site.pane()`) carries how much of the sky it may show in `aPbr`'s last byte: under a roof what is over it and the floor below it are
  dark in it, and its lamps are small glints, not flares. Every other landmark's clear glass has 0 there and is drawn as before.
- Clear landmark glass is drawn at 5.5 for models with bar parts: after the bottles (5), before the glasses on the counters (6).

2,333 stands at the two beaches (2,293 before); stands.bin 400.4 to 401.1 KB. Not timed (no benchmarks until Kobina says so): the panes are
the same count as before but for the seven low units; the clear glass's shader has about ten more instructions.

### Checks to run after every build

    uv run --no-project --with numpy python tools/look/beachcheck.py --only=labadi --walks=<walks.json>     # and laboma, both at once
    uv run --no-project --with numpy python tools/look/beachcheck.py --only=laboma- --stands     # between the tables, after accra_pipeline.beach
    python3 tools/look/countercheck.py                                    # what stands on the counters and hangs over them, after accra_pipeline.beach
    uv run --no-project --with numpy python tools/look/postcheck.py pipeline/cache/barkit/out/labadi-beach.glb 8993,-5256      # laboma 9714,-5050
    uv run --no-project --with numpy python tools/look/strawcheck.py pipeline/cache/barkit/out/labadi-beach.glb 8993,-5256 --roof=thatch   # and zinc
    node tools/hero/landmark_parity.mjs                                   # the Rust builder against the TypeScript, bit for bit

`postcheck` names every post with nothing on it and the lines that laid it; `strawcheck` everything that comes out over a roof (read against
the list before the change: name boards, barge boards and a neighbour's sheets are on it by right). A way through something that is no bar is
laid by hand in the walks file, its name starting with its site's (`laboma-block`): `beachsolids.py` takes it.

A change to a shared helper in `blender/lib/beach.py` once folded all nine stairs flat without an error: beachcheck finds it, a
glance at the fronts does not. `tools/look/nanfind.mjs` finds which pass a black frame comes from.

## Checked

- stands.bin: 30,912 rows of the city kept, 775 added at first, all on the two beaches.
- traffic.bin: every other wander point, link and byte as it was; 158 old beach points out, 842 in; 6 activity cells raised.
- accra-trade: 17 tests pass. Type check clean. `editcheck`: everything passes but one thing (below).
- Looked at in the game on High (day, night) and Low.

- 22 Dec, evening: `beachcheck` 53 bars, 0 faults on the live build; `seatcheck` at both beaches at 16:00, at Labadi at 21:00 and after a
  jump of six seconds: no faults; hawkcheck, crowdcheck, gamecheck, ridecheck pass. The shadow filter seen on two streets and under
  trees: right.
- 22 Dec, night, after the car park, the poles and the caps: `beachcheck` 53 bars, 0 faults; accra-sim 11 tests pass; `seatcheck` at both
  beaches at 16:00, at Labadi at 21:00 and after a jump: 0 faults; `crowdcheck` round the car park: nobody inside a vehicle; gamecheck,
  ridecheck, hawkcheck pass; type check clean.
- 22 Dec, late, after the roofs' carpentry, the scanned posts and the shelters: `beachcheck` 53 bars, 0 faults; `postcheck` and `strawcheck`
  as above; `barwalk` 474 of 477 (the three at the Net Loft: the test cuts a corner into the ramp's closed side); `seatcheck` at Labadi at
  16:00 and at Laboma at 16:00 and 21:00: 0 faults. Seen on High by day and night (twelve roofs from inside, posts at arm's length, the
  shelters) and on Medium by day; not on Low or Ultra.
- 22 Dec, very last: `seencheck` 20,000 cameras the same; `countercheck` 53 bars, 64 racks, 0 faults; `beachcheck` 53 bars, 0 faults; `postcheck` Labadi 360 posts, the same 11 as before; `tsc` clean. Ultra by day: gazebo, food case, shore, an office's glass front. Medium by day and at night: gazebo, food case, Anchor House's porch, Sea Breeze's hall, shore. The editor: the beach's gazebo and food case each picked, sold as another, moved, turned, deleted, undone and put back, a new one of each placed by a click, picked and deleted. The search box: "Golden Hour", "Laboma" find the bars and fly there; "Anchor House" alone goes to a neighbourhood of that name first, the bar is the second row. The animals session's coat fix looked at in its playground: whole on Low, Medium and High; the bay's saddle flap is ragged on Low.
- 22 Dec, last: both `beachcheck`s (empty and with every table) 53 bars, 0 faults; `countercheck` 53 bars, 64 racks, 0 faults; `postcheck` 317 and
  360 posts (11 at Labadi end under nothing, looked at: they are meant to); `seatcheck` at Laboma at 16:00: 0 faults; type check clean. Seen: full
  circles of both beaches from the air and the middle distance, straight down from 25, 60 and 150 m, racks and counters on all four presets by day
  and on High at night, the gazebo and the food case on High by day and night and on Low by day.
- 22 Dec, night, the fridges: `beachcheck` (empty and with every table) 53 bars, 0 faults; `countercheck` 53 bars, 64 racks, 0 faults; type
  check clean. Seen: Sea Breeze's three counters, Cold Water, the pool bar, Night Heron and The Lattice by day on High; Sea Breeze, Cold Water
  and both low chillers at night on High; Cold Water and Night Heron on Low and Medium by day and night, on Ultra at night; Sea Breeze on
  Ultra by day; Number One Oxford's balconies (their clear glass: as before). The thick posts on Low and Medium. Still off, the drinks
  session's: the plain bottles at the back have labels without print (beside a door's middle post from under a metre; on Low whole rows from
  about 1.2 m); the big water bottles are white low down.
- The bars: accra-trade's 17 tests and accra-sim's 8; hawkcheck at three places (its default place had lost its signals to
  road edits: now 3411, -1626), ridecheck, gamecheck and crowdcheck; musiccheck; `editcheck --only=city:bar-table` (picked, changed, deleted, moved, still on
  its floor). The physics never reads a street person's clip, so clips 39 to 47 cannot be misread there.

### The ramps that caught the player

The player sometimes stopped dead at the head of a bar's ramp (first seen at Anchor House). Ramps, stairs and floors were painted
as ground in the colliders; the game evens out a ground mesh's inner edges (Rapier's FIX_INTERNAL_EDGES, for wheels), and at a
ramp's top, where its edge meets the middle of the floor's, that made a lip. They are solid now (`col_slope`, `blender/lib/accra.py`).
Splitting the floor's edge at the ramp's corners did not help (worse), nor did a flat lip over it.

`wasm/accra-phys/examples/barwalk.rs` walks every bar's whole way (in, counter, behind it, kitchen, stair, balcony, upper room) with
the game's character at three paces and three offsets, over the colliders and the terrain as the game sorts them. Before: 144 of
477 walks stopped, at 38 of 53 bars. Now 4, all of them the test cutting a corner into a ramp's closed side (clubnorth, net-loft).

    uv run --no-project --with numpy python tools/look/beachcheck.py --walks=<walks.json>
    uv run --no-project --with numpy python tools/look/beachsolids.py <walks.json> <folder>
    cd wasm/accra-phys && cargo run --release --example barwalk -- <folder>

## Open

- `editcheck` city:vegetables: a click on the stand at 4516.7, -2312.9 picks nothing, every run. The core's own pick finds
  it (3.26 m); moca-counter and timber-mercy pick and edit well. Not known whether it was so before this session.
- `hitcheck` cannot reach the beach: its car starts on a road, and there is none on the sand. A crash into a beach set is
  not tested.
- Against picture 10: the second unfinished building at the far right with its green roof, and the white building before it, are missing; two
  umbrellas by the water are left out (our high water reaches there); the terrace stands 2.3 m over our sand where the picture has about 1 m, so its
  stairs are longer. The picture is from dusk, ours from the afternoon.
- Against the drone pictures: fewer people and horses at the water (the presets' caps); the tyres stand in rows, not scattered; white
  foam lies flatter.
- Tall grass grows through a few stands' tables on the road's verge. The name boards' paint shows blocks from 3 m. The round bar, the
  pavilion and the blue round bar have no kitchen.
- A woman in a long dress who sits has a skirt like a drum (Anchor House's porch at night): Adam's clothes, as the flap behind a walking knee.
- Frame times: Low and Medium measured steady, High and Ultra not yet (their references drifted). All of it from before the bars were
  remade: to measure again when Kobina says benchmarks are fine.
