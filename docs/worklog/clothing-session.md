# Clothing session: what Accra wears (31 Oct 2026)

Kobina, to the game session that started this one: "I don't like the clothing of the men. In Accra most men wear t
shirts and jeans, khakis of different colors. some wear shorts, beach shirt and shorts, suits, kaftan. rarely the funny
African prints. that for women. even the women like to wear casual, non African print clothing too. The african prints
you made too seem very close to some I've seen you make in other AI made games (not great)." Then, to me: "I said most
men wear t shirts and jeans / khakhi. did you get that?"

## What was wrong

- High and Ultra draw only his Sketchfab people (`Quality.peopleBuilt` 0, `peopleOwn` 4): one man (`lp_m_tee`, his
  own tee and trousers) and two town women. `lp_m_tee` was flagged `print`, so `ped.rs dress()` put about half the men
  in a wax print. The sex came from the variant pick: one man's variant against two women's, so men were a third.
- The prints were seven procedural motifs (rings, diamonds, leaves, chevrons, strips, eyes, fans) coloured from the
  garment's own colour: the generic look he means.

## Live (31 Oct, his word: "Yes, make it live")

The staged pack copied into `public/data/v1/npc` (people.json version 7, people.bin, people0.bin, people00.bin; the
faces sheets were byte-identical and stay). The live pack it replaced is kept in `models/clothes-stage/live-backup` (copy
it back to undo). Checked on the live-public dev server (:5207): a woman in a blouse with sleeves and a skirt below the
knee, a man in a tee and jeans behind her. Committed on his word ("Yes, commit it"), this session's files and hunks only.

Then, on his "Yes, remove it": the fork that kept the old pack's clothes is gone. The seven old prints (materials.ts
PRINT_INKS/PRINT_GLSL, `PeopleLook.clothes`), the by-variant dressing (ped.rs var_w/var_print, `set_outfits`, the
`wardrobe` switch; `set_wardrobe(weights, men, beach)` now carries the beach's share too), the drivers' switch, and the
Clothing tab's per-body "How common" and "Prints" sliders (the tab's cards are the street's bodies, `clothing.ts BODIES`;
each body's panel keeps the beach's share and the dress's skirt length). A pack without the garments (the old city's,
`?data=v1-first`, version 4) is dressed by the outfits that need none. Checked: the outfit sheet is pixel-identical
before and after (0 of 6.15 M pixels differ), outfitcheck gives the same mix, the game loads with no console error and
the same person wears the same dress.

## What is built (staged first, live since the same morning)

- **Garments switched per person, inside the existing variants** (`tools/npc/people/lowpoly.py`, "garments some wear and
  others do not"): a piece's kind (the high byte of `aHair`) is `K_GARMENT` 32 + 2 x its switch + 1 where worn with the
  switch on; the record's look2 bits 10-15 are the person's switches (`ped.rs G_*`). The shader leaves out what a person
  does not wear (`materials.ts`; a left-out vertex skips its skinning, as the eight hairstyles in one mesh always have).
  So **no draw call is added**. Nothing most people wear is cut for the few: the long trousers are whole, the shorts a
  piece of their own.
  - The man: shorts (and calves under them, his trousers' legs drawn in), long sleeves (over his tee's own sleeves and
    down to the wrist, one surface), a shirt collar (stand and fall, both sides drawn), a tunic hanging straight from
    the hips (a shirt worn out, a smock, a kaftan: one set of rings drawn up per person to 0.26 / 0.44 / 0.75 / 1 of its
    length, `people.json lengths`), a suit's jacket (his tee 12 mm out, open in a V from the button, sleeves to above
    the shirt cuff, a skirt to the seat with its fronts parting).
  - The dress: its skirt made to the ankle in the bottom's colour (a blouse and skirt is two colours, a dress one),
    drawn up per person (knee, below it, mid-calf, ankle), short sleeves for some, her legs whole for each length from
    inside its hem down (kind 48 + length: the forward leg came through the front of a longer skirt).
  - `_skirt` fixed: its ease was added ring over ring (a bell); `hang` keeps a tunic round one middle, never narrower.
- **Outfits** (`ped.rs OUTFITS`, `clothing.ts OUTFIT_KINDS`, the same order): sex first (`men_share` 0.5), then an outfit
  of that sex by share, then a body of the preset's that can wear it (a Sketchfab body with the garments it needs, or a
  built one of the shape it needs). Suits and office shirts more where vehicles outweigh people on foot round the camera
  (the activity map: offices, not homes or markets), shorts and beach shirts at the beach. Men: tee and jeans 31, tee
  and chinos/khakis 25, polo 8, tee and shorts 8, office shirt 8, kaftan 6, beach shirt and shorts 5, suit 4, African
  print shirt 3, smock 2. Women: top and jeans 24, top and trousers 14, top and skirt 16, dress 24, print dress 8, kaba
  and slit 7, print top 4. New palettes: jeans, chinos and khakis, kaftans.
- **Cloth looks** (`src/npc/clothLook.ts`, per pixel, no texture, each faded to its mean): tee graphics of our own
  (badge, lines of print, a number, bands), stripes, checks, football shirts (trim, a number on the back), shirt
  buttons, a tie, a suit's lapels/buttons/pockets (pinstripe on some), a kaftan's embroidered neck, front and cuffs,
  jeans (twill, the wash on thighs and knees, back pockets' stitching), chinos (crease, welts), a beach shirt's leaves and
  flowers; and Ghana's cloth built as the real thing is: wax prints in the wax's language (a dark key outline, fills
  printed a little off it, the cracks the dye seeps through, dots between), motifs of our own in the stall families
  (ripples in a well, fronds, strings of beads, a tortoise's shell), adinkra cloth (a combed grid, one stamp in rows a
  field: Adinkrahene, Nsoromma, Akoma, Eban, Nkyinkyim), kente (strips a hand wide, warp stripes and weft blocks in a
  checkerboard), a northern smock (narrow strips of thin stripes, few colours). Their colours are authored schemes.
- **Drivers** (`driver.ts`): the same idea in their shader (tees, polos, office shirts, a few suits and kaftan tops).
- **Old pack**: while staged, a v6 pack kept the old dressing and prints; that fork was removed once the pack was live
  (above).
- **Editor**: the Clothing tab has "What the street wears": a share slider an outfit, the men's share, the African-print
  share shown per sex; saved in settings.clothing (`o_<outfit>`, `men`).

## Tools

- Stage: `cd pipeline && uv run python ../tools/npc/pack_models.py --people --out=models/clothes-stage/npc` (2 min), then
  `node tools/npc/clothes_stage.mjs` (links `models/clothes-stage/public`; `--live` for the live pack). Dev server
  `accra-clothes` :5214 (`.claude/launch.json`).
- Sheet: `node tools/npc/outfitsheet.mjs <out.jpg> [tools/npc/outfits.json]` (the editor's people viewer, the game's
  people program, no game; about 30 s).
- Mix, natively: `gunzip -c public/data/v1/traffic.bin > /tmp/traffic.raw; cd wasm/accra-sim && cargo run --release
  --example outfitcheck -- /tmp/traffic.raw`. High/Ultra: 52% men; tee+jeans 28, tee+chinos 22, polo 9, office 10,
  shorts 8, kaftan 7, suit 7 (the office boost round Makola), beach shirt 4, print shirt 3, smock 2; women in African
  print 18%.
- Garment shapes without a browser: a numpy rasteriser over `lowpoly.outfit()` (scratch `gview.py`, 2 s).

## Cost

A/B on one build, the live pack (A, old clothes) against the staged one (B, the outfits), run in turn: street life's
cost (`lifeprof`, on minus off, median of 3 x 240 uncapped frames, M3 Pro, Chromium; the machine shared with other
sessions, load 3 to 4.8):

```
Perf: the outfits (garments switched per person, outfit table, cloth looks)
Scales with: people drawn at the near and middle levels (the preset's caps: High 320 within 280 m, Ultra 500 within 340 m)
station-eye (busiest: 320 people, ~440 drawn), High 1920x1080:
  A +0.47, +0.44, +1.27 (off spread 1.0), +0.21 ms    B +1.10 (off spread 0.96), +0.60, +0.77, -0.22 ms
  -> no difference outside the noise; at most about +0.2 ms
art-people (people close), High: A +0.31, +0.15   B +0.20, +0.10 ms   -> none
station-eye, Ultra 2560x1440: A -0.23   B +0.05 ms (off spread 5.75 / 1.67: Ultra already fails its gate here)
station-eye, Low 412x915: A +0.17   B -0.05 ms
Street life's draws: unchanged (High 33-36, Ultra 43, Low 8). Programs: unchanged (the same materials).
Triangles in the mesh (hidden ones skip their skinning): his near 8,472 -> 10,488, middle 2,633 -> 3,108, far 624 -> 775,
  close 32,956 -> 41,020; the dress near 8,148 -> 8,812, close 38,240 -> 40,896.
GPU MB (life): High 42.77 -> 43.14, Ultra 43.02 -> 43.39, Low 2.03 -> 2.05.
Download: people.bin 2.35 -> 2.38 MB, people0.bin 2.66 -> 2.74, people00.bin 3.53 -> 3.79 (High/Ultra +0.37 MB, Low +0.03).
Textures: none added (every look is worked out per pixel).
Worker: a step 0.76 to 0.93 ms both ways (dress() runs per spawn: a few outfits and variants tested, O(variants)).
Main thread: unchanged (0.006 to 0.02 ms a frame).
Bench flight: not run (the change is people only; lifeprof measures it where people are).
Not measured: Medium; phones; the close level alone (a handful of people within 5 to 7 m).
```

Per pixel the cloth looks return their mean at once where a pixel is coarser than the pattern (most middle-level
people), which is what brought the busiest pose from about +0.15 ms down into the noise.
