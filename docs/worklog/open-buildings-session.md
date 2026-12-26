# Buildings open at the ground are solid as they are drawn (25 Dec 2026)

The solids are committed (3fe41771). Low and Medium: Kobina chose "Draw them open", then "Near the player": built the same evening and committed
(44f9232c; "Low and Medium" and "Files, second part" below). What the pictures still showed after that commit, and the remesher, are in "After the second commit".

## What was wrong

Every building was solid as its footprint pulled straight up. A building on columns was therefore shut by a wall nobody could see: at
the stands of Independence Square the player could not walk under, and a bullet stopped in the open air and left its mark there. Two
more kinds of the same fault turned up on the way:

- **Footprints with nothing drawn on them.** A hand-built model replaces the map's footprints round it, and where it draws nothing, the
  footprint was still pulled up: thirteen boxes in the middle of the parade ground at Independence Square, 5,554 and 4,921 m2 at Kotoka,
  two dozen on the National Cathedral's site.
- **Petrol stations.** Their canopies stood as solid blocks from the ground up.

## What is solid now

| | |
|---|---|
| Open buildings (columns, walls, floors, steps, the slab over them) | their own drawn triangles, thinned by Kobina's remesher to within 4 cm in reach of somebody on foot and 5 cm over 5 m |
| over a ground floor that is closed above it | the outline pulled up as before, from the ceiling (`cut`) to the top |
| a footprint walked over as drawn (over 45 % of it) | only what is drawn there, which may be nothing |
| petrol stations | canopy, columns, islands with their pumps, sign, laid from the station's numbers |
| every other building | its footprint, as before, bit for bit |

The same on Low, Medium, High and Ultra: the preset is never asked.

## How it is made

`tools/solids` and `wasm/accra-solids` (tools only, never shipped):

```
node tools/solids/dump.mjs                                  # every authored building as High draws it -> pipeline/cache/solids
accra-solids plans <cache> landmark <folder for pictures>   # walks whole models: open-landmark.tsv, trod-landmark.tsv
accra-solids pick  <cache> spec|landmark                    # which are open, and which of their triangles are met
node tools/solids/bake.mjs                                  # thinned -> public/data/v1/solids/<chunk>.bin, src/gen/solids.gen.ts
                                                            # (runs accra-solids close on them at its end: the hairline gaps)
accra-solids paint <cache> public/data/v1 src/gen/opens.gen.ts   # their colours for Low and Medium -> solids/<chunk>.rgb, opens.gen.ts (after every bake)
                                                            # (reads manifest.json and water.json of that folder too)
uv run --no-project --with numpy --with pillow python tools/solids/fromabove.py [--sides]    # those colours against the models', from above; from the sides
uv run --no-project --with numpy --with pillow python tools/solids/straighton.py             # the glass on closed walls against the models'
accra-solids prove <cache> spec|landmark public/data/v1/solids   # walked as drawn against walked in the solids, m2
node tools/solids/world.mjs <with> <cache>/pick-landmark.json <cache>/pick-spec.json --near=60          # the city's collision round each
node tools/solids/world.mjs <bare> <cache>/pick-landmark.json <cache>/pick-spec.json --near=60 --bare   # without the open buildings
accra-solids met   <cache> spec|landmark <with> <bare>      # drawn and not solid on the real ground -> met-<kind>.json: then pick, bake,
                                                            # world and met again until it finds nothing
node tools/solids/world.mjs <out> <cache>/routes-landmark.json <cache>/routes-spec.json
cargo run --release --example under -- <out> ...            # wasm/accra-phys: the player walks into each one
node tools/solids/world.mjs <land> <every footprint's place>.json --ground
accra-solids real  <cache> spec|landmark <land>             # closed footprints somebody gets into on the ground they really stand on
accra-solids ways <out> <cache>/routes-*.json               # reached from the street by any way, or only over a yard wall, or not
node tools/solids/collidecheck.mjs <old src> [--part=k/n] [--time]    # the chunk job before and after
node tools/solids/collidecheck.mjs --presets                # the city's collision as Low makes it against High's
node tools/solids/shellcheck.mjs <old src> [--part=k/n] [--time]    # the closed blocks and the occluders against the TypeScript they were ported from
node tools/solids/nearcount.mjs                             # every near mesh of Low and Medium: triangles, draws, memory, corners on the collision
node tools/solids/lowcount.mjs                              # triangles, were they drawn so on Low and Medium
tools/look/turn.sh run solids node tools/solids/look.mjs --q=high --run=<job>    # pictures in the game, without a window
```

Run them again when a model or a street spec with an open ground floor changes: the solids do not follow it by themselves.
Choices made by eye are in `tools/solids/choices.json` (`leave`, `whole`, `also`, `bare`: only what is drawn there,
`porch`: a closed building open at one porch, `block`: closed, but no higher than drawn), each with its reason.

In the game the chunk's collision job (`src/workers/gen.worker.ts`) fetches the chunk's file, only where there is one, and Rust
(`wasm/accra-gen/src/solids.rs`, `stations.rs`) puts the parts on their ground and pulls the outlines up. A building moved in the editor
takes its solids with it; one given another outline or other storeys goes back to its footprint.

## Found while checking, and put right

- Hollow models had been filled inside so nobody would walk behind a face drawn from outside only. Shot in the game, that filling was
  itself an invisible wall wherever the hollow is open to view (a bare frame on Busia Highway, a shop on the N1, the stair passages of
  the UG Stadium). It is gone.
- Steps that go down further than 2.5 m from the outline had been left out: the raised walk round Parliament House could not be reached.
  They are followed out to the ground now (Parliament House, Action Chapel, UG Stadium).
- Black Star Gate's legs, and the Qodesh hall whose outline lay across the way into the porch beside it.
- An end of the same kind the other way: footprints with nothing on them (above). `plans` measures how much of a landmark's footprint is
  walked over as drawn; over 45 % (`TROD` in `pick`) the footprint is not pulled up. With less than that but 15 m2 and more (`PAST`) its
  ground floor is as drawn too, unless it is a hollow model with a shell five times the size of that ground (Kotoka T3, T1 and T2).
- What stood outside every footprint was drawn and not solid: Parliament's forecourt (the player sank to the thighs), Action Chapel's south
  wings, Ussher Fort's courtyard, La Palm's huts. `pick` now walks each hand-built model as a whole, as drawn and in the solids, and takes what
  is missing until the two agree. Left over in all 38 models: 80 m2 (La Palm 70, the tops of low walls; Sandbox 6; UG Stadium 3; Kotoka 1).
- **A model on a slope.** `pick` walks every model on flat ground at the model's own level. Sandbox Beach Club stands on the beach with the
  road 9 m over it: the back wall of its hall, met from the road, was taken for out of reach, and with its outline switched off nothing
  was solid there. Seen in the pictures, not in the numbers. `met` looks at every open building on the ground it really stands on: it walks
  the city round each as drawn (and stands wherever a climber comes down), sends rays out all round from every other metre at two heights,
  and whatever a ray ends on that the solids have not goes back to `pick`.
  Five rounds, roofs (below) with them: 42,846 triangles, then none.
- **Roofs.** Where an outline is not pulled up, only what is met from the ground had been taken: 3,012 m2 of roof could be fallen through by
  somebody coming down from the air (the Kempinski 1,274, the Cathedral 54, the Mosque 34, Job 600 31). `met` looks from straight above too. And where an outline is
  pulled up over an open ground floor, it ends at the roof as drawn (the highest level face over most of the footprint, or the eaves where they are lower), and everything
  drawn over that is solid too.
  Buildings closed at the ground keep the height on record, as they were (Kotoka T3's main hall: solid to 8.6 m, drawn to 26 m).
- **Towers ended at 28 m** (found and put right in the second part, 25 Dec 22:00, after the first commit). `pick` looks at what is under 30 m only, and
  measured the roof there too: KASS Towers (61 m), Number One Oxford Street (49) and a tower by the airport (ob@3582.1,-1111.5, 40) were solid to 28 m and a
  bullet or a helicopter met nothing over that. The Law Courts, with their one porch, had the height on record instead: solid to 43 m, drawn to 26. And over a roof
  only the pieces a test ray had met were taken: of the National Mosque's minarets the balcony and the tip, not the shaft between them.
  Now the roof is measured on the whole model (`roof` in `pick`), and what is drawn over it is taken whole. Ended at the middle of a pitched roof, the
  walls of Achimota School's wings, the Accra Academy's and the STEM Academy's stood 0.5 to 1.5 m over their eaves (seen on Low as a white parapet with the
  eaves sticking out of it): they end at the eaves now. Solid over the drawn roof: 12,147 -> 1,683 m2, half of it open courts. The National Mosque, Perez Dome
  and Holy Trinity, a third of whose footprint is drawn far under their roof, are solid as drawn all the way up (`whole` in `choices.json`).
- **Thin rails.** A rail 4 cm thick costs the simplifier nothing to fold away: rails 3 to 6 m long at the Sandbox were gone. `bake.mjs` keeps a
  piece as drawn if it came out shorter.
- A part further than 327 m from its model's origin (Accra Academy's paving) did not fit the file's 16 bits: it has its own origin.
- **Ways in that are only there on the real ground.** `plans` and `pick` walk each model on flat ground. The Conference Centre's grand stair
  starts on land 2 m higher than the model's own level, so its foot was out of reach there, the building was taken for closed, and an
  invisible wall stood across the stair. `real` walks every footprint still closed (1,416 street models, 40 hand-built) on its real ground.
  It found, and `choices.json` now opens: the Conference Centre's grand stair and canopy; ten boxes on the Bank Square's forecourt; the Law
  Courts' porch, 9 m deep; the Sports Stadium's ways in and rows; two gazebos on La Palm's lawn; boxes in Ussher Fort's yard, on the
  Cathedral's steps and round the Mausoleum's pool. On the streets it found only La Beach Towers (faults, below).
- **State Banquet Hall was 1.8 m too high.** Its hall and red stair stood on the mean of the ground at the corners of their box, and the far
  corners reach up a bank: the lowest step hung 1.5 m over the lawn. It is one word in the model's script (`pavilion("banq", ...)`
  in place of `"midbanq"`): the group now stands on its lowest ground, and the stair's foot is in the grass. Nothing was remodelled.
  Live since 18:40: the group's name was changed inside `banquet-hall.glb` itself (four places; its geometry is byte for byte the old one), not
  exported again from Blender; the script says the same, so the next export gives the same. Seen at the new height from the air on four
  sides and straight down, at eye level on four sides and at the west and south corners, and on the stair at three heights: the walls meet the
  ground all round, the basement's windows are clear of it everywhere, the roof's edge passes over the wing at the east corner. The
  views at the north and east corners stood against neighbours' walls and show nothing.
- **To bake again** after a model changes: `pipeline/cache/solids` holds only what cannot be made again quickly, `met-landmark.json` and
  `met-spec.json` (all rounds' finds, as numbers of the model's triangles), and the last `pick-*`. `dump.mjs` makes the rest. Take a changed model's entry out of
  them first: its numbers no longer mean the same triangles.

## Which buildings

- **Hand-built (229 footprints of 39 models since the second part's closed wings, 185 before;  some with nothing drawn on them):** Independence Square's stands, arch and Black Star
  Gate; Accra Sports Stadium; UG Stadium; Kotoka T1, T2 and T3; Jubilee House; Parliament House; State Banquet Hall; Law Courts and
  Supreme Court; Kaneshie Market; Number One Oxford Street; Accra Academy; Achimota School; Accra STEM Academy; Holy Spirit and Holy Trinity
  Cathedrals; National Cathedral's site; National Mosque; the Bank Square; NPA; MultiChoice; StanChart; SU Tower; University of Ghana main gate; Action
  Chapel; Perez Dome; the Qodesh; ICGC Christ Temple; Okaiman Kingdom Hall; National Museum; Nkrumah Mausoleum; Ussher Fort; Kempinski;
  La Palm; Sandbox Beach Club; the Conference Centre; Job 600; N1 Green.
- **On the streets (131 footprints):** by street, Nsawam Road 35, Kwame Nkrumah Avenue, Winneba Road and the N1 15 each, Busia Highway
  12, Airport City 9, Airport north 9, Korle Bu 7, Cantonments 6 and a few more. The walk test and `prove` name each one.
- **Every petrol station** (628).

Left closed on purpose, each open for a strip or a few square metres only: Kotoka's T3 hall and T1 and T2, the Movenpick, the Kempinski's
main block, the National Theatre, Accra Academy's hall, ICGC Christ Temple's main hall, Bank Square's two towers (a strip 0.9 m deep behind
their columns), La Palm's gate (eaves 1.1 m), MultiChoice's annexe (7 m2).

## Checked (the bake of 25 Dec, 19:05: 316 buildings, 467,357 triangles, 105 files; the later ones under "Last checks" and "After the second commit" below)

- **Drawn against solid, on the real ground** (`met`): 372 million rays round the 294 buildings of the bake before (17:53), and 85 million round the nine
  sites changed since: nothing left that `pick` has not. What still ends on something drawn and not solid (97,136 rays, 1,544 m2 from above)
  is the UG Stadium's seats over 5 m, left out by size: solid they are 25,000 triangles more in one chunk (50,900 -> 75,900).
- **Walked as drawn against walked in the solids** (`prove`, each building alone): 35,559 m2 under cover, 1 m2 of it shut. 675 m2 open that is
  drawn shut: 11 at Ussher Fort (none when its model is walked as a whole), and 664 under a stand of the UG Stadium, which is this
  check's own fault: with the seats left out its walker climbs the rows and slips under a tread between two of its columns. Rays at
  the risers and at the passage walls there meet them within 1 cm of the drawn ones.
- **From the street, by any way** (`ways`: the whole street's collision, yard walls and neighbours in it), with the player's own walk where a
  step is higher than `ways` takes. Of the 226 with something over the ground, 204 are walked into from the street, 15 only over or
  through a yard wall or gate, and in 7 the place tried is not reached:
  - two frames at Airport City north (ob@4783.7,-849.6 and ob@4791.5,-828.3): a hoarding all round; in the second the player walks once inside;
  - ob@3582.1,-1111.5 and ob@-8590.5,-5682.5: the bay tried is on the downhill side, over a drawn plinth 0.6 to 1.1 m high; the bays
    uphill are open;
  - Global Office Complex (w644481274): the ground slopes, the level model is sunk in it, 1.56 m of headroom;
  - the Qodesh's south porch (ob@-1033.2,-2527.5): its side walls are drawn shut all along, so rightly not;
  - a beach gazebo at La Palm (ob@8594.4,-5366.8): the place tried was worked out on flat ground; walked at on its real ground, he goes in.
- **The player sent into each in a straight line** (`examples/under.rs`): 178 of 226 walked in, 177 stood on the floor drawn there, 166 of 167 that
  walked at something drawn were stopped by it (the one is that gazebo). 1,233 rays at what is drawn, 11 more than 15 cm out (Supreme Court 5: the
  ground rises 3 m under the level model, so they start higher than the drawn ones; that gazebo 2; Kotoka T1; a building site; two that graze a
  post's corner). The sites opened last were walked by hand-laid ways as well: all in, but the Mausoleum's pool (a rim to climb).
- **The chunk job, old code against new, every chunk of the city** (`collidecheck`): 5,392 chunks, 4,860 the same bit for bit, 530
  changed as meant, 2 that differ by 10 triangles (26_22 and 30_8: a station whose middle is over the chunk line).
- **In the game** (High, `look.mjs`: from the air both ways, at eye level round it, each with the solids drawn over it in green, and the player
  walked in and seen from four sides): Independence Square's stands and arch (Ultra too), UG Stadium, the Kaneshie arcade, Parliament House,
  the Prudential building, a petrol station, Accra Academy, the Conference Centre, Banquet Hall, the Qodesh, the Supreme Court, Holy Trinity, NPA,
  Action Chapel, Ussher Fort, La Palm, Kotoka T3, the National Cathedral, Sandbox Beach Club, the Kempinski, Jubilee House, El Wak, the
  University's main gate. The Cathedral's first step from the side tried is too high for a walk and has to be climbed.
- **In the game, the last round** (19:11 to 19:26): the player on the stair at its foot, half way and at the top at the Conference Centre, State Banquet
  Hall and Sandbox Beach Club (sand 0.8 m to terrace 6.4 m); on Sandbox's terraces, walked to from the sand in one
  go: the bar's floor and the big pergola's (both 6.40 m), the lounge deck (4.00) and the pool terrace (2.80); its upper terrace over the cabanas is
  railed all round in the model, and what looked like a low deck before the east wing is the beach itself; in the Law Courts' porch; on the Bank Square's forecourt; in the
  Sports Stadium's way in beside the main stand; in the Mausoleum's pool; under a gazebo on La Palm's lawn. La Palm's round huts have no door in the
  model (`HUTS`, plain walls all round), so nobody goes in; its gazebos are what is open.
- Not seen in the game: the 131 street buildings one by one (a few of them were), and the stadium's rows with somebody on them.
- **The game lost pieces of a chunk on the way in** (`src/workers/game.worker.ts`, since 29 Oct). At the Sandbox the player once walked through
  the beach steps, which were solid in the file and in the native physics. When the signals, signs, power poles, advert stands, masts or
  market stands had loaded, the worker emptied its list of wanted chunks and filled it again up to 250 ms later; every tick between,
  `insert` threw away the pieces still waiting to go in, while the chunk counted as held. Walls and steps were then missing until the chunk
  was left. `again()` takes out only the part that changed. Proved in the page with the market
  stands' message sent 12 ms after the square: with the old file he walks through the steps at 0.8 m, with the new one he climbs them to
  6.4 m; and the square is no longer built twice (`look.mjs --swap=<file>=<older copy>` runs one file as it was).
- A `solids` file that does not load is asked for once more, and said in the console.

## Known faults, not put right here

- UG Stadium: the seats over 5 m are not solid (above).
- Sandbox Beach Club: behind the hall the player can stand in a narrow trench under the road. That is the terrain, as it was: the bluff falls from
  11.3 m at the road to 0.8 m on the beach within 15 m, behind the hall's back wall (`terrain.bin` of 16 Oct, `grade.bin` of 18 Dec; nothing here touches them).
  In the terrace floor, beside the wall between the bar and the big pergola (about 6516,-6137), a triangle of floor is not drawn: he falls
  through it from 6.4 m to the sand. That is the model's own hole.
- Pools: the water is a flat sheet in the models and is solid like the rest, so at Sandbox he walks on the pool (2.68 m; its floor is drawn 1.3 m
  below). Taking the sheet out would stand him to the chest in a surface with no water in it: a pool has to become water he can swim in, which
  is a task of its own. Seen at Sandbox only; other pools drawn as a sheet in an open building will be the same.
- Nkrumah Mausoleum: the pool's water is a flat sheet of the model, the ground's grass grows through it, and he stands on the ground in it.
- Jamestown's keeper's house: its south walls hang over the bluff (the ground falls from 12 to 3.3 m under it); La Beach Towers (w380585207): the beach
  falls away under a corner of its wall. Both kept closed.
- Closed hand-built buildings whose record is lower than what is drawn were solid to the height on record. Beside an open building they are as drawn since the
  second part (Kotoka T3's hall among them, below), those less than 2 m short left as they were; so are those with a record too high (38, below). In a model
  with no open building they all still have the record's height (the National Cathedral's, drawn to 59 m and solid to 6, is as drawn since 26 Dec, below).
- Hand-built sites with no open building still have raised paving, planters, gates and walls that are drawn and not solid: Dimples' cutting 28,667 m2,
  Tetteh Quarshie's 3,745, Laboma 3,323, Circle 2,438, Alajo's 2,280, Legon's 1,823. A task of its own.

## Low and Medium

Both drew every footprint as a closed block and no petrol station, while the physics has them open, so the player walked through drawn walls.
Kobina, 25 Dec: "Draw them open", and of the two ways to do it, "Near the player". Built:

- **What is seen.** Within `Quality.openNear` of the camera (Low 260 m, Medium 350, High and Ultra 0: they draw the models themselves) an open
  building is drawn as its own solids, in the colours of its model, with the outline over it where the solids stop at a ceiling; a petrol station
  as its canopy, columns, islands, pumps and signs in its brand's colours. Further off it is the closed block, as before. Between 62 and 90 % of
  that distance the one is dithered into the other, each building as a whole, by how far the camera is from its box: faded pixel by pixel, a deep
  building's front was open while its back was still closed, with the sky between them.
- **How it is made.** `paint` finds the colour of each of the solids' triangles on the model High draws (537,969 of them) and the wall and roof
  colour of its closed block, as they are seen from its four sides and from above: `solids/<chunk>.rgb` (1,372 KB in all, one small file as a chunk comes near) and `src/gen/opens.gen.ts` (386 buildings,
  534 chunks). A worker job of its own (`opens`, `src/gen/opens.ts`) hands them to Rust (`wasm/accra-gen/src/shells.rs`; the stations by the same
  `stations.rs` the collision uses). `src/stream/openLayer.ts` holds a chunk's near mesh and, while it is in, leaves those blocks out of the chunk's
  own mesh by its draw range (they are first in its index), so nothing is uploaded twice and no building is drawn twice.
- **Faces laid on faces.** The solids are thinned to 4 cm near the ground and 5 cm above, which presses a stripe and the beam it is painted on
  into one plane, and the two flickered (the stand's red band). `paint` writes with each triangle how many layers lie right under it (two bits;
  69,622 triangles are lifted so), and the shader draws those nearer the eye by that much, the more the further off. Two faces of a model in the very same plane
  (the arch's roof finish and its slab, both at 21.60 m) both get the colour of the one laid last; where they only partly cover each other the smaller lies on
  the larger (a band of windows in the plane of its wall at Parliament, MultiChoice's grey part): on High such two flicker.
- **Windows on the closed block** only where glass is 6 % or more of what is seen of the model from its four sides (two in three have less, and their blocks
  are plain: the arch, the stands, the cathedrals).
- **Windows near the camera are the model's own.** A pane is thinner than what the thinning keeps, so the solids had lost the windows of 38
  buildings, and their plain walls stood a few centimetres before the block's made-up ones: Achimota School's upper floors were blank from near.
  `paint` puts them back, drawn and not solid, in two ways. On the walls the solids have: the model's panes as they are seen from eight sides,
  those a mullion apart as one, each 3 cm before the wall it is in. On the outline pulled up over an open ground floor: the model is looked at
  straight before each of its walls (10 cm a step) and the glass seen up to 6 m behind it is laid on it as boxes, so a gallery's windows (Accra
  Academy) and a round tower's in a square outline (KASS Towers) show too; a wall of many small ones (the lattice of Standard Chartered's
  podium) is joined over wider gaps. A model with little glass has its big patches of other colours laid there instead (Kaneshie Market's
  screens, two rows of bays). Fourteen numbers a pane after the colours in the `.rgb`; 13,734 triangles in the whole city. Each building is looked at again with them on: all show 60 % or more of their model's glass from the four sides.
- **One chunk was drawn from everywhere.** A part of a stand at Independence Square that the simplifier left nothing of had a box without end, so on Low and
  Medium the open forms of the arch and the stands (9,899 triangles) were loaded and drawn wherever the camera was. `paint` stops at such a box now.
  With it gone the worst place was 72,707 triangles, windows and all, where it had been 79,732 without them.
- **Closed wings of an open building.** Seen in the first full round of pictures: a model with one open part has closed ones beside it, and those stayed
  the block of the map's record. STEM Academy's long wing stood 36 m tall through its own roof at 17.7, and grey blocks with made-up windows stuck out of the
  eaves of the University gate's two wings. `pick` now takes every closed footprint of such a model whose record is more than 0.5 m over the roof as drawn
  (`tall`, `OVER`): 38 of them (La Palm 15, Accra Academy 6, Kotoka 7, the Qodesh 5, the University's gate 2, STEM, Black Star Gate, ICGC), and the Kempinski's
  two wings with the ones already open. Two wings of the Law Courts are closed blocks at their drawn height (`block` in `choices.json`): as drawn they would have
  been 7,000 triangles more at the worst place, over the 80,000 promised. The collision has the same heights, on every preset.
- **Closed halls taller than their record** (`UNDER`): Kotoka Terminal 3's hall is 9.8 m on record and 20 to 26 as drawn, so near the camera on Low and Medium it had
  no roof, and bullets and the camera went through what High draws of it. Ten of them more than 2 m short (two of T3, the UG Stadium's main stand,
  the Qodesh's hall, ICGC's, two of the Accra Academy, two of Action Chapel, the NPA) are closed up to their eaves where they are drawn shut up to them, else to the record, and solid as drawn over that.
- **La Palm's round huts had lost their walls** in the first bake with the closed wings in it (23:33, never committed): `pick` left out what stands behind the
  low wall round them, where nobody walks. `met` had found it (110 thousand rays a hut); its list was not read. Its triangles are in now.
- **A wall drawn inside out**: the north side of the Qodesh's hall, its round windows and its wall, looks inward in the model, so the wall counted as the face laid on the
  windows and was drawn over them. Which way a face looks is now taken from where it is seen from, eight sides and above (`turn` in `paint.rs`).
- **Panes laid over whole fronts**: the Standard Chartered tower's north side was one dark sheet, its white grid under it; SU Tower, the Kempinski, Job 600,
  Kotoka's Terminal 3 and the airport's car-park shades had such sheets too (some 10,000 m2). The bake leaves a large face a few centimetres out of true, and
  the painter missed such a face when it asked whether the glass was there already. It now takes the distance to the face itself (`front` in `paint.rs`), and
  of a large pane lays only the boxes where the model shows glass and the solids do not (`missing`), each just before the wall it hides and so behind the bars
  that stand out from it. Terminal 3's band of glass, 375 m long, took four goes: single precision was centimetres out over that length, half of the glass is on the
  solids of the footprint next to it, and the hall's outline on the map, pulled up to 9.8 m, lies 1 cm behind the glass for 250 m of it: near enough to be taken for
  the same face, so a plain pane was laid over the bars of the lower row. The hall (`w598559575`, `leave` before) is solid and drawn as built now (`whole`): its walls
  are drawn shut to 15.8 m, it takes 39 triangles fewer, and the 14 m2 under its canopy that were shut are open. Laid beside the model face on, 190 m of it differ by 0.2 %.
- **The National Cathedral**: its hall, 31,000 m2 and 59 m high, stands up to 69 m from any of its 27 footprints (the houses that stood there before it, on the map
  still), so what was solid, and drawn on Low and Medium, was what lies near those: a torn corner of the red roof over the paving, and no hall. `all` in
  `choices.json` names a model like that, and `pick` takes all of it, in one piece (12,246 triangles; the whole bake grew from 514,827 to 520,243). It is solid on every preset now, on
  High and Ultra too, where bullets and the player went through it. The first try lost 72 triangles of steps and slabs that lie at the model's floor or
  under it where the land falls away; `met` showed it (33,964 rays), and they are in.
- **Stripes**: the red, white and grey cladding of the UG Stadium was folded into wider faces, each one mixed colour. Faces beside each other in one plane whose colours
  are far apart are left as they are (`STRIPE` in `pick.rs`, `pick-<kind>.keep`): 4,671 triangles.
- **Torn paving and lawns.** The solids take of a paving or a lawn laid on the terrain only what somebody walking at the building reaches, which drawn was a ragged
  corner of it (Perez Dome, STEM, Jubilee House). One that lies over 15 cm up, or is taken for 40 % and more, is taken whole now, and with it whatever is laid
  on it (Jubilee House's lawns on the paving of its court). What is taken of the others stays solid and is not drawn (1,842
  triangles, colour 0 in the `.rgb`), as Low and Medium have none of the rest. And Low's coarser terrain came up through a paving between its far apart
  corners (a brown hole in the Perez Dome's forecourt): a paving laid on the terrain is drawn two layers nearer the eye (`shells.rs`, `how == 4`).
- **Standard Chartered's podium**: the glass behind its lattice was left torn in the middle of the wall by a white strip with teeth and a row of white squares.
  Small panes that joined cover 85 % or more of the box round them (`LATTICE`) are that box now.
- **All in Rust.** The closed blocks of Low and Medium were made in TypeScript (`src/gen/buildings.ts`) and so were the occlusion worker's walls
  (`src/gen/occluders.ts`): both ported, the whole city bit for bit the same (`shellcheck`: 4,435 chunks, 1,417,776 buildings, the occluders with them).
- **Found on the way: the collision was not the same on every preset.** Yard walls and the kiosks placed by rule kept off petrol forecourts and off
  the grounds of hand-built landmarks on High and Ultra only; on Low and Medium they stood there, solid, and mostly not drawn. 54 chunk
  jobs differed. Now every preset clears them: 10,736 jobs of the whole city as Low makes them and as High does, not one number different
  (`collidecheck --presets`); High's own collision is what it was.
- **Where the solids do not follow by themselves:** a building recoloured in the editor keeps its model's colours near the camera; a station moved
  in the editor is drawn where it stands, but is loaded by its old place until `paint` is run again (one is moved now, by 3 m).

| at the worst place | Low | Medium |
|---|---|---|
| closed blocks | 345,000 triangles | 459,000 |
| added near the camera | 76,985 (within 260 m, at the Supreme Court) | 77,131 (within 350 m, there too) |
| draws added | 5 | 6 |
| held in memory | 3.1 MB | 3.1 MB |

### Looked at in the game (25 Dec, the full game without a window, 1280 x 800)

| | Low | Medium | High, the same views to compare |
|---|---|---|---|
| Independence Square: the arch and the stands | from above, at eye level all round, from under, far, coming in from 400 m | above, under, coming in | yes |
| Job 600, Parliament | above, under the eave, on the steps, coming in | the same | yes |
| petrol stations: Goil, Shell, Total, Star, one with no brand | all round, from above, under the canopy, coming in | Goil, under it | yes |
| twenty-four hand-built ones: the National Cathedral, SU Tower, the Conference Centre, the Bank Square, STEM, Standard Chartered, UG's gate and stadium, Perez Dome, Jubilee House, Accra Academy, the Law Courts and their wings, the Kempinski, Kotoka's three terminals, the Qodesh, Black Star Gate, La Palm's huts, Kaneshie, Achimota, Holy Trinity, ICGC, the NPA, Action Chapel | from the air on four sides and straight down, close up at four corners, two under or beside, one from the middle distance | all but Kaneshie, Holy Trinity, the NPA and Action Chapel, the same views | yes |
| Number One Oxford Street, KASS Towers, the tower by the airport, Neoplan, the National Mosque, the Supreme Court, the Mausoleum, Heritage Tower, La Palm's hotel | the same views | Number One Oxford Street and the mosque | yes |
| the player walked in | the arch, a stand, the Goil canopy, Kaneshie Market's arcade | the same four | (part one) |

Wrong in the first pictures, and put right: the stations' colours were washed out (the liveries' sRGB taken for linear: Goil's red was peach); the
stand's red band and the arch's roof flickered (faces in one plane, above); the arch's far block was the orange of its legs and Job 600's grey
(the colour is now what is seen from outside, not what has the most area inside too); the arch's far block had 14 rows of windows.

In the models themselves, so on High and Ultra, not touched here (proposed as tasks of their own):

- **Parts of models that stand over no footprint** and out of reach of one, not solid on any preset and not drawn on Low and Medium: 1,270 m2 of Kotoka's Terminal 3
  up to 14 m, 633 of the Accra Academy, 485 of the UG Stadium, 264 of La Palm; the rest under 200 each. Low paving, lawns and pools the same way: Accra Academy
  50,000 m2, La Palm 43,000, Bank Square 12,000. The National Cathedral was the one whose building it was (above).
- **Faces of two colours in one plane** on 67 of these buildings, where chance decides which is seen: the arch's roof is striped cream and tan on High.
  By area: Jubilee House 2,139 m2, a construction site at Airport City north 1,884, Standard Chartered 983, the Supreme Court 967, the arch 905,
  La-Palm 742. `paint` prints them all.
- **Parliament House** has no underside where its glass stands out over the wall below: from the pavement a gap of a few centimetres shows the inside.
- **Kaneshie Market**: the floor slab at 15.4 m is filled straight across the notches of its outline, so sheets of it hang in the air on the north and west sides.

Simpler than High near the camera, and left so: the lawn round La Palm's huts shows in patches; the UG Stadium's seats look grey from the track (green from above); some narrow windows
(the NPA's three beside its glass bridge show as one); Achimota School's ledge shows as a few thin triangles; the Accra Academy's upper galleries are closed
walls with windows on them; KASS Towers is a square form, not a round one; the
unfinished tower by the airport has grey bays for its open floors; Standard Chartered's lattice is plain dark glass, and its lower floors run straight across
in front of the tower where the model steps back; Terminal 3's clear canopy over the drop-off is dark and its long glass band lacks one upright; Kaneshie's bays are
flat grey; the University's gate has no lettering.

Left as it is on Low and Medium: further off than the open form reaches, the closed block keeps the height on record, as before, and for some that
is far from the drawn roof (Law Courts 43 m against 26, Jubilee House 31 against 7.5 with its tower over that, Number One Oxford Street 73 against 49, Kaneshie 21 against 17). It
fades into the drawn form 160 to 230 m away on Low and 215 to 315 m on Medium, and changes height there.

## Perf

```
Perf: open buildings drawn open near the camera on Low and Medium
Scales with: the open buildings within Quality.openNear of the camera (Low 260 m, Medium 350, High and Ultra 0 = none of it runs)
Triangles at the worst place (the Supreme Court): Low +76,985, Medium +77,131, on 345,000 and 459,000 of closed blocks; at most 5 and 6 draws more
  no new pass, no texture; one program more on Low and Medium (building-m0-open), made at load
Main thread: the layer's own distance test for the few chunks near the camera; nothing for the city
Worker: 0.06 ms a job, the longest 2.8 to 8.2 ms (which chunk differs from run to run). The closed blocks, now in Rust: 1.63 -> 0.66 ms in the densest of five chunks timed, 2 to 2.7 times faster
Memory: at most 3.1 MB. Download: one .rgb of a few KB (107 files, 1,372 KB for the whole city) and the solids file the collision loads anyway
  accra_gen_bg.wasm 1,316,527 -> 1,399,869 bytes; the table 35 KB
Not measured: the frame (side sessions do not time frames), and a real phone
```

TypeScript left in this part, and why: `src/stream/openLayer.ts` (three.js objects and streaming), `src/gen/opens.ts` (hands the table, the file and the
brands' livery tables over), `src/gen/buildings.ts` (glue over the kernel). Everything that loops over corners or triangles is Rust.

```
Perf: buildings open at the ground solid as drawn
Scales with: nothing a frame. Once a chunk, the open buildings in it (at most 11); the same on every preset
Frame: no pass, draw or per-frame code added; not run (side sessions do not measure frames)
Collision of the whole city: 167,208,266 -> 167,874,989 triangles (+0.4 %), 6,169.0 -> 6,188.2 MB if it were all loaded at once
  the 532 chunks touched: 25,549,444 -> 26,163,777 triangles, 913.9 -> 931.8 MB; heaviest: UG Stadium 50,933 and the Supreme Court
  49,914 triangles of open buildings in one chunk
Worker: summed over the city 18,671 -> 17,635 ms (3.5 and 3.3 ms a chunk, three at once with other sessions running: no slower, not a clean timing)
  on an earlier bake, 25 rounds: Accra Academy 2.46 -> 2.64 ms, Independence Square 0.92 -> 0.93, UG Stadium 0.99 -> 1.97
Download: 105 files, 6.0 MB for the whole city (3.2 packed by the server before the last bake, 0.2 less), one of 1 to 672 KB as a chunk's collision loads, only in the game; none before flying
  accra_gen_bg.wasm 1,270,608 -> 1,316,527 bytes
Draws / triangles drawn / GPU MB: none
Not measured: the frame; how long the physics takes to take in the two heaviest chunks
```

TypeScript left, and why: `src/gen/solids.ts` fetches the file and hands columns over; `stationRows` flattens the brands' liveries, which are
TypeScript tables; `furniture` and `trunks` in `src/gen/collide.ts` are as they were (placement tables read there; next to be ported when that
file is next touched). `tools/solids/*.mjs` run on this machine only; the thinning is Kobina's remesher's (Rust, `thin.mjs`).
`src/wasm/pkg/accra_gen*` was built last at 19:28 on 25 Dec, from the sources as they stand: `accra-ground` had changed since the build before
(51 bytes, line numbers only; every sixth chunk checked again with it, the 530 changed ones among them: the same totals).

## Files

To commit, all of it mine unless said:

blender/landmarks/banquet_hall.py (one call and its comment)
docs/worklog/open-buildings-session.md (new)
src/fuel/index.ts
src/gen/collide.ts
src/gen/solids.gen.ts (new, written by tools/solids/bake.mjs)
src/gen/solids.ts (new)
src/wasm/pkg/accra_gen.d.ts (built)
src/wasm/pkg/accra_gen.js (built)
src/wasm/pkg/accra_gen_bg.wasm (built)
src/wasm/pkg/accra_gen_bg.wasm.d.ts (built)
src/workers/game.worker.ts (all that is uncommitted in it now: `afresh`, `again()` and its two calls)
src/workers/gen.worker.ts
tools/solids/bake.mjs (new)
tools/solids/choices.json (new)
tools/solids/collidecheck.mjs (new)
tools/solids/dump.mjs (new)
tools/solids/look.mjs (new)
tools/solids/lowcount.mjs (new)
tools/solids/world.mjs (new)
wasm/accra-gen/src/lib.rs (two lines: the modules)
wasm/accra-gen/src/roads/collide.rs
wasm/accra-gen/src/solids.rs (new)
wasm/accra-gen/src/stations.rs (new)
wasm/accra-phys/examples/under.rs (new)
wasm/accra-solids/Cargo.lock (new)
wasm/accra-solids/Cargo.toml (new)
wasm/accra-solids/src/bin/met.rs (new)
wasm/accra-solids/src/bin/pick.rs (new)
wasm/accra-solids/src/bin/plans.rs (new)
wasm/accra-solids/src/bin/prove.rs (new)
wasm/accra-solids/src/bin/real.rs (new)
wasm/accra-solids/src/bin/survey.rs (new)
wasm/accra-solids/src/bin/ways.rs (new)
wasm/accra-solids/src/city.rs (new)
wasm/accra-solids/src/items.rs (new)
wasm/accra-solids/src/lib.rs (new)
wasm/accra-solids/src/reach.rs (new)

Nothing was deleted. Nothing under public/ is to be committed (all of public/data is ignored by git). Live on this machine, needed by the game:

public/data/v1/solids/*.bin (107 files, 6,412 KB, new). Without them the open buildings have no walls at all at the ground. To make them again: `dump.mjs`,
  `plans`, `pick` for both kinds, `bake.mjs` (above). They must match `src/gen/solids.gen.ts`, which `bake.mjs` writes with them
public/data/v1/landmarks/banquet-hall.glb (the name of its group; or export it again from blender/landmarks/banquet_hall.py)
pipeline/cache/solids/met-landmark.json, met-spec.json (kept for the next bake; without them the `met` rounds have to be run again)

The picture jobs (docs/screens/look/solids-*.js, Sandbox's steps among them) and the pictures are ignored by git and are not needed by the game;
nothing was put into the game for them.

Last checks of the first part, 25 Dec: `npx tsc --noEmit` clean; tests: accra-gen 65 passed, accra-phys 14 passed; accra-solids has no tests of its own, `prove`, `met`,
`ways` and `collidecheck` are its checks.

## Files, second part (Low and Medium)

To commit, all of it mine unless said:

docs/worklog/open-buildings-session.md
src/core/quality.ts (only `openNear`: its comment and field, and its value in the four presets' lines; the drinks comment is another session's)
src/editor/modules/buildings.tsx
src/editor/modules/fuel.tsx
src/editor/modules/sculpt.tsx
src/fuel/index.ts
src/gen/buildings.ts
src/gen/occluders.ts
src/gen/opens.gen.ts (new, written by accra-solids paint)
src/gen/opens.ts (new)
src/gen/placedBuildings.ts
src/gen/plainThatch.ts
src/gen/solids.gen.ts (written by bake.mjs)
src/gen/solids.ts
src/main.ts (only four places: the `openLayer` import, `openNear` in `pool.init`, the `openLayer(...)` line after `buildingLayer(...)`, `.add('opens')`;
  the first draws and the loading screen are another session's)
src/render/materials.ts
src/stream/cityLayers.ts
src/stream/layers.ts
src/stream/openLayer.ts (new)
src/wasm/pkg/accra_gen.d.ts, accra_gen.js, accra_gen_bg.wasm, accra_gen_bg.wasm.d.ts (built)
src/workers/gen.worker.ts
src/workers/protocol.ts
tools/solids/bake.mjs
tools/solids/choices.json
tools/solids/collidecheck.mjs
tools/solids/dump.mjs
tools/solids/look.mjs
tools/solids/nearcount.mjs (new)
tools/solids/shellcheck.mjs (new)
wasm/accra-gen/src/lib.rs
wasm/accra-gen/src/occluders.rs (new)
wasm/accra-gen/src/shells.rs (new)
wasm/accra-gen/src/solids.rs
wasm/accra-gen/src/stations.rs
wasm/accra-solids/src/bin/paint.rs (new)
wasm/accra-solids/src/bin/pick.rs
wasm/accra-solids/src/bin/prove.rs
wasm/accra-solids/src/items.rs
wasm/accra-solids/src/reach.rs

Last checks before the commit 44f9232c, 26 Dec, 01:22 to 01:40, on that bake and paint (370 buildings, 520,205 triangles, 107 files, 6,242 KB) and the last kernel (25 Dec, 23:33). `prove`,
`met` and `collidecheck --all` were run on the very last bake (01:33, one face of Terminal 3 more), the others on the one before it (01:22):

- `met` (498 million rays at what is drawn): 107,121 end on something drawn and not solid (UG Stadium's seats over 5 m, on purpose, and 6 at the
  Supreme Court and the Law Courts); 0 triangles left to add. None at the street buildings.
- `prove`: 39,362 m2 walked under what is drawn, 1 m2 of it shut (15 before: Terminal 3's strip under a canopy's edge is open now).
- `under`, the player sent into each: 188 of 235 walked in and stood on the floor, 174 of 175 stopped by what is drawn, 11 of 1,306 rays more than 15 cm off.
- `ways`: 213 of 235 walked into from the street, 15 only over or through a yard wall or its gate, 7 not reached.
- `collidecheck --presets`: 10,736 jobs, Low's collision equal to High's in each. `collidecheck --all` against the first part's code on the same
  files: 5,384 chunks the same, 8 with the same triangles in other places: the eight that hold the twelve closed parts now standing from the
  lowest ground under them (34_11, 37_7, 37_14, 44_6, 45_21, 48_26, 50_18, 52_23). None other changed.
- `shellcheck`: 4,435 chunks and 1,417,776 closed blocks bit for bit with the TypeScript.
- `nearcount`: 534 near meshes, one with a box 3 m off (the Goil station moved in the editor).
- `npx tsc --noEmit` clean; accra-gen 66 tests passed.
- `src/wasm/pkg/accra_gen*` was built last at 23:33 from the tree as it stands, with another session's uncommitted
  `wasm/accra-ground/src/seen.rs` in it (its own function, not called here): build it again if that is committed later.
- That build was started with the crate's folder name (`accra-gen`; the script wants `gen`) and so rebuilt nine other crates before it was stopped. Eight
  came out byte for byte as committed; `src/wasm/sim/*` was built from the street session's own saved sources (21:58), and is theirs to commit.

Not in git, live on this machine and needed by the game: public/data/v1/solids/*.rgb (107 files, 1,372 KB, new). Without them the open forms are drawn
in one grey.

## After the second commit (26 Dec, 02:00 on)

44f9232c went in before two faults its own pictures showed had been seen: blue gaps across the University's practice pitch and pale patches on Jubilee
House's terrace. They led to more of the same kinds, and to two checks that find them without a picture:

- `prove` writes `tops-<kind>.tsv`: what stands higher or lower in the solids than drawn, seen from above.
- `tools/solids/fromabove.py` (run it after every bake and paint, nine seconds): the colours of the solids against the model's from straight above. On
  what was committed 6,135 of 422,290 m2 differed, on this bake 910 of 446,706 (612 of them Terminal 3's clear canopy, not drawn: below).
- `tools/solids/straighton.py` (new, two seconds): the glass on the closed walls over open ground floors, against the model's seen straight on.

What was wrong and is put right:

- **Closed blocks over buildings opened by a choice.** `pick` brought a model's closed blocks to the height they are drawn at only where `plans` had found
  an open building, not where `choices.json` had opened one. Holy Spirit Cathedral's wing stood solid 15.8 m over its roof (1,783 m2), the Bank Square's four
  blocks up to 2 m, Sal Heights' two 8.2 and 3.1 m, on every preset. The Bank Square's tower is `whole` as well: 105 m2 of its entrance is walked in under it.
- **Jubilee House's terrace**: the closed block over its open floor stood 0.5 m over the terrace (876 m2), so the player stood half a metre above it, on
  every preset. `whole` now.
- **Sheets taken for torn that were not**, and so not drawn on Low and Medium: a sheet the model draws twice counted twice (the practice pitch's dark
  stripes), and the match between the model's corners and the bake's was exact where the bake welds and rounds them (Jubilee House's lawns, the Supreme Court's,
  La Palm's pool, the lanes of the University's practice track). Corners within 2 cm are the same now, and a sheet drawn twice counts once.
- **Two pavings in one plane** were folded into wedges of a mixed colour (the Conference Centre's terrace, the Kempinski's pool deck): kept apart as the
  stripes on walls are, and painted lines no wider than 20 cm on a floor are kept as they are.
- **Two of the four roundabouts at Jubilee House's corners** were left out, being mostly off its court: a sheet over 15 cm up goes with one a tenth of it lies on.

Seen by `fromabove.py` and left: the stands' arch at Independence Square (444 m2: two colours in one plane at 21.6 m in the model itself), La Palm's paths round the
huts, STEM's red court, and under 80 m2 anywhere else.

- **Half of a light stripe** at the north end of the University's pitch was missing (55 m2): the model lays it on its own level, not on the terrain, and only the
  half in one building's reach was taken. A sheet on the model's own level that is mostly taken is taken whole now (66 triangles in the city).
- **The Bank Square's tower** ended 16.4 m under its roof, solid and drawn, on every preset (80 m on record, 96.4 in the model). `whole` alone did nothing for it
  and kept the height rule off it: it is in `also` too now, solid as drawn, its entrance (105 m2) open.

**Thinned by Kobina's remesher, not meshoptimizer** (Kobina, 26 Dec: "let's build it into ours and not use meshoptimizer again"). It could do it already:
`decimate_keep_uv` in its core, which keeps openings and separate pieces. `tools/solids/thin.mjs` halves its way down to the fewest triangles that leave no face
further off than 4 cm in reach and 5 cm over 5 m, then measures each loose piece the other way, from the source: one further off than 2.5 times that stays as
it was (177 of about 41,000). Its `decimate` is for closed shapes: an open stand lost two thirds of itself in it.

| All open buildings | meshoptimizer, 4 and 12 cm | The remesher, 4 and 12 cm | The remesher, 4 and 5 cm, colours' borders kept (what is live) |
|---|---|---|---|
| Triangles kept | 537,130 | 508,721 | 537,969 |
| Faces tilted over 6 degrees from the model's (of 1.5 million m2) | 5,700 m2 and more | not measured | 2,532 m2 |
| Added near the player, Low / Medium | 73,443 / 73,589 | 70,587 / 70,733 | 76,985 / 77,131 |

12 cm let the flat roof of the Kempinski's stair tower come out tilted, half of it under the slab below (59 m2, `fromabove.py`); at 5 cm it is as drawn.
And the first pictures showed the edge of the grey foot of the stadium's walls slid a metre down and a window beside it crumpled: the wall is flat over that edge, so
moving it costs nothing by shape. `pick` writes each triangle's colour into the `.keep` now, and the remesher gets one material a colour, whose borders it keeps. (The last two columns have the Bank Square's tower in them, which the first had not.)

**Thin lines.** A dark line ran across Jubilee House's ceiling between two lamps, a light one along the foot of the stadium's wall, another down a wall of the University's
gate. Two causes:

- A pane is drawn up to 4.5 cm nearer the eye, so that no wall behind it comes through: one that stands on a slab came through the slab, seen from under it. `paint` keeps
  a pane's edge 5 cm off a slab, a floor or a side wall it touches. The faces laid on others are drawn nearer in the same way: now only where the solids have pressed the two within
  2.5 cm of each other (and what lies over such a one, below: 69,622 of them, 124,887 before).
- In the models a corner of one face often lies on the middle of another's edge. Rounded to the centimetre it lay some millimetres short of it, or before or behind it, and what is
  behind showed between. `accra-solids close`, run by `bake.mjs` on what it wrote (6 s), moves such a corner a centimetre (two at most) to where the two overlap: 21,213 such places,
  873 left, no triangle more and no face tilted by it (faces over 6 degrees 2,532 -> 2,580 m2). What is laid on the terrain is left out of it.

At one and the same count (a stand of the University's stadium, 5,446 triangles) the furthest any point is off: 8 cm against under 1 mm.

The University's stadium is the one model of the 39 that came from outside (`models/bhim/stadium.glb`, 30 Oct; the others have Blender scripts of our own), so it was
brought down step by step, each step from the source:

| Stand | Source | 90 % | 75 % | 56 % |
|---|---|---|---|---|
| `w1273337670` | 8,026 | 6 cm off at most | 8 cm | 29 cm |
| `w1273337671` | 7,475 | 0 | 0 | 10 m2 lost |
| `w1273337672` | 20,924 | 0.2 m2 lost | rows of seats crumpled, 620 m2 | gone, 6,143 m2 |
| `w1273337673` | 21,319 | 0.2 m2 lost | 700 m2 | 6,334 m2 |

(Counts after the small pieces and the doubled faces are out.) What is live of the four: 5,929 of 8,387 triangles picked, 5,283 of 12,314, 21,517 of 33,128, 29,514 of 41,742; no face
further off than 4 cm in reach and 5 cm above. The sheet of the steps: `docs/screens/look/stadium-steps.jpg` (not in git).

**The last round** (04:00 to 06:00: every open building on Low and Medium beside High, twice). Each fault was in the pictures before it was in a number:

- **The University's pitch was torn, seen from the air**: its dark base came through its own light stripes, 2 cm over it. This was the cure for the thin lines, not the first commit: a face
  laid on another is drawn nearer the eye by more the further off it is (16 cm at 200 m), and only the base, pressed on the track, was still lifted. What lies on a lifted face is lifted as much now, in the
  order they really lie in at that place, over a whole model at once (the stripes and the base are of two footprints on the map), a large triangle compared every 2.5 m. `fromabove.py` had passed it: it
  drew the lift as 2 cm at any distance. It looks from beside and from 300 m up now, and `--sides` from twelve sides: 1,015 m2 lost far off before, 8 at most now.
- **Windows missing.** Seven of the NPA's (its wing stands outside every outline of the map), halves of windows at the Supreme Court and others, KASS Towers' blank rounded ends and a bare stripe 1.5 m
  wide up its whole height; the two unfinished towers by the airport had an uneven grid. `straighton.py` counts them: of 18,049 m2 of glass on such walls 300 are missing (the Qodesh 71 in a wall set back, Kotoka
  68, STEM 58, KASS Towers 20, NPA 19), 2,144 of 17,086 before. It also finds 10,493 m2 of glass where the model has bars and lattices: those are drawn plain, on purpose.
- **Windows too many**: 101 panes behind other walls, and one window alone on the Bank Square's blank side.
- **The Law Courts' front porch** is open to 24.4 m, not to 5: on Low and Medium a blank wall hung over it, and on High an invisible one stopped bullets there, from the first part on (3fe41771). Solid and drawn as
  the model now (`from` in `choices.json`). The first cure of it was wrong in its turn: the box was drawn too narrow, and the glass fronts either side of the porch lost all their white uprights.
- **One colour a triangle.** The colour was the mean of seven places on it: one half of a wall came out a shade darker than the other where one place fell on a window (the Law Courts, Standard Chartered),
  and a window that the thinning had moved to within 3 mm of its wall took the wall's colour, half of it. A triangle that is still the model's own (471,136 of 537,969) takes that face's colour outright; a large
  one the colour most of its places have; only a small one the mean. The roof of the stand opposite the arch (443 m2) has its colour with it, and the ribs of the National Museum's dome are there.
- **Raised sheets cut off at the reach of the footprints**: a corner of the covered way behind the Law Courts was not there, and a piece of Terminal 3's canopies, Sal Heights' and others', 24 models. `pick` takes a
  canopy, a flat roof or a ramp whole now where a piece of it is taken (`sheets`: 446 triangles), so they are solid there on every preset too.
- **White through a green roof**: a terrace of Jubilee House was lifted for its white neighbour's sake and came through the roof half a metre over it, from 150 m off. Two faces of one colour are not ordered any more, and two that
  cross are lifted alike.
- **Dark bands that High does not have**: clear balustrades were painted as dark glass (the Kempinski's along the foot of a white wall, Number One Oxford Street's, the University's stands, Terminal 3's canopy). They
  are as good as invisible on High, so they are not drawn; still solid (1,043 triangles). And a white stripe on Standard Chartered's leaning glass is glass again.
- **The Mausoleum's lake** was half blue, half dark grey: the model's own sheet of water and the city's. The model's is not drawn where the city has water (`paint` reads `water.json` for it).

Of all glass of these 386 buildings 3,845 m2 is not seen from its four sides: 1,427 at the Bank Square (inner faces), 1,170 at KASS (its bands are painted on the square outline), 587 inside Jubilee House's tower,
500 of the Accra Academy's galleries.

Left on Low and Medium besides the list above: the Supreme Court's raised colonnade on the long side is a flat wall with windows; Number One Oxford Street's fronts are darker than High's white balconies; the grey
map houses under the National Cathedral's hall can be seen from inside it, where only the free camera gets; from over 180 m a dark strip 1.6 m high behind a wall of the University's stand shows through it (19 m2).

**Stopped here at Kobina's word** (26 Dec, "don't worry about how those look. wrap it up"): on Low and Medium about a quarter of the upright fins on two sides of Parliament House are behind dark window panes. The
panes are laid as far out as the furthest thing `paint` finds within 0.70 m before the model's glass; the fins stand 0.70 m out themselves, so some are seen and some are missed. A longer look (0.85 m) for that one
test in `paint.rs` was written and taken out again before its result was seen. Looked at in the game on the build that is live: 29 of the 41 places on Low, beside High. The last 12 on Low were shot and not looked at, and Medium was not looked at on this build.

Checked on this version: `prove` (0 m2 shut of 20,725 and 20,862 walked under; 1,811 m2 solid over what is drawn), `met` (519 million rays: 107,376 end on something drawn and not solid, all out of reach; 0 triangles left to
add), `under` (190 of 237 walked in and stood, 176 of 177 stopped by what is drawn), `ways` (214 of 237 from the street), `collidecheck --presets` (10,736 jobs, none different), `nearcount`, `fromabove.py`, `straighton.py`.
The solids and their colours are both of 05:07: 694,731 triangles picked, 537,969 kept.

Files of this commit: this worklog, `src/gen/opens.gen.ts`, `tools/solids/bake.mjs`, `tools/solids/thin.mjs` (new), `tools/solids/fromabove.py` (new), `tools/solids/straighton.py` (new),
`tools/solids/choices.json`, `wasm/accra-solids/src/bin/close.rs` (new), `wasm/accra-solids/src/bin/{paint,pick,prove}.rs`, `wasm/accra-solids/src/items.rs`. No code the game runs changed: only the data it reads.
