# Buildings open at the ground are solid as they are drawn (25 Dec 2026)

Nothing is committed. Low and Medium: Kobina chose "Draw them open"; not built yet, the numbers first (below).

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
| Open buildings (columns, walls, floors, steps, the slab over them) | their own drawn triangles, simplified to 4 cm in reach of somebody on foot and 12 cm over 5 m |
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
node tools/solids/bake.mjs                                  # simplified -> public/data/v1/solids/<chunk>.bin, src/gen/solids.gen.ts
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
node tools/solids/lowcount.mjs                              # triangles, were they drawn so on Low and Medium
tools/look/turn.sh run solids node tools/solids/look.mjs --q=high --run=<job>    # pictures in the game, without a window
```

Run them again when a model or a street spec with an open ground floor changes: the solids do not follow it by themselves.
Choices made by eye are in `tools/solids/choices.json` (`leave`, `whole`, `also`, `bare`: only what is drawn there,
`porch`: a closed building open at one porch), each with its reason.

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
  pulled up, its height is the one on record, which can be far under the model's roof (the Mosque's dome, Jubilee House, Perez Dome, Number One Oxford Street, the
  Achimota School block, Standard Chartered: 1 to 20 m): the roof and upper walls more than 1 m over it are taken as drawn too. Buildings
  closed at the ground keep the height on record, as they were (Kotoka T3's main hall: solid to 8.6 m, drawn to 26 m).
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
  `met-spec.json` (the five rounds' finds, as numbers of the model's triangles). `dump.mjs` makes the rest. Take a changed model's entry out of
  them first: its numbers no longer mean the same triangles.

## Which buildings

- **Hand-built (185 footprints of 39 models, some with nothing drawn on them):** Independence Square's stands, arch and Black Star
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

## Checked (the last bake, 25 Dec, 19:05: 316 buildings, 467,357 triangles, 105 files)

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
- Closed hand-built buildings are solid to the height on record: too low at Kotoka T3's hall (drawn 20 to 26 m, solid 8.6 to 9.2), and in parts of
  the Qodesh (422 m2), Accra Academy (260) and Ussher Fort (134); too high over parts of Jubilee House, the Cathedral, Accra Academy and the Kempinski.
- Hand-built sites with no open building still have raised paving, planters, gates and walls that are drawn and not solid: Dimples' cutting 28,667 m2,
  Tetteh Quarshie's 3,745, Laboma 3,323, Circle 2,438, Alajo's 2,280, Legon's 1,823. A task of its own.

## Low and Medium

Both draw every footprint as a closed block and no petrol station. The player walks through those walls there, since collision does not
depend on the preset. Kobina, 25 Dec: "Draw them open": the solids drawn in plain colours in place of the closed block. Not built; what it would
add, counted (`lowcount.mjs`), not measured as a frame:

| | Low | Medium |
|---|---|---|
| closed blocks drawn now, at the worst place | 345,000 triangles (1,800 m) | 459,000 (2,000 m) |
| added, open near the ground only, the closed block further off | at most 80,000 (within 260 m) | at most 80,000 (within 350 m) |
| added, open as far as blocks are drawn | at most 199,000 | at most 220,000 |
| the budget for a frame's main pass | 1,000,000 | none set |

The worst place near is the Supreme Court; the whole city holds 467,000 triangles of open buildings and 159,000 of the 628 stations. Merged into
the chunk's own mesh they add no draw call. Recommended: near the ground only.

## Perf

```
Perf: buildings open at the ground solid as drawn
Scales with: nothing a frame. Once a chunk, the open buildings in it (at most 11); the same on every preset
Frame: no pass, draw or per-frame code added; not run (side sessions do not measure frames)
Collision of the whole city: 167,208,266 -> 167,822,579 triangles (+0.4 %), 6,169.0 -> 6,186.9 MB if it were all loaded at once
  the 532 chunks touched: 25,549,444 -> 26,163,777 triangles, 913.9 -> 931.8 MB; heaviest: UG Stadium 50,933 and the Supreme Court
  49,914 triangles of open buildings in one chunk
Worker: summed over the city 18,671 -> 17,635 ms (3.5 and 3.3 ms a chunk, three at once with other sessions running: no slower, not a clean timing)
  on an earlier bake, 25 rounds: Accra Academy 2.46 -> 2.64 ms, Independence Square 0.92 -> 0.93, UG Stadium 0.99 -> 1.97
Download: 105 files, 5.8 MB for the whole city (3.2 packed by the server), one of 1 to 672 KB as a chunk's collision loads, only in the game; none before flying
  accra_gen_bg.wasm 1,270,608 -> 1,316,527 bytes
Draws / triangles drawn / GPU MB: none
Not measured: the frame; how long the physics takes to take in the two heaviest chunks
```

TypeScript left, and why: `src/gen/solids.ts` fetches the file and hands columns over; `stationRows` flattens the brands' liveries, which are
TypeScript tables; `furniture` and `trunks` in `src/gen/collide.ts` are as they were (placement tables read there; next to be ported when that
file is next touched). `tools/solids/*.mjs` run on this machine only; `bake.mjs` uses meshoptimizer's simplifier.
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

public/data/v1/solids/*.bin (105 files, new). Without them the open buildings have no walls at all at the ground. To make them again: `dump.mjs`,
  `plans`, `pick` for both kinds, `bake.mjs` (above). They must match `src/gen/solids.gen.ts`, which `bake.mjs` writes with them
public/data/v1/landmarks/banquet-hall.glb (the name of its group; or export it again from blender/landmarks/banquet_hall.py)
pipeline/cache/solids/met-landmark.json, met-spec.json (kept for the next bake; without them the `met` rounds have to be run again)

The picture jobs (docs/screens/look/solids-*.js, Sandbox's steps among them) and the pictures are ignored by git and are not needed by the game;
nothing was put into the game for them.

Last checks, 25 Dec: `npx tsc --noEmit` clean; tests: accra-gen 65 passed, accra-phys 14 passed; accra-solids has no tests of its own, `prove`, `met`,
`ways` and `collidecheck` are its checks.
