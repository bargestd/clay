# The high-voltage grid: lattice towers and substations

Short research, 27 Dec 2026 (Kobina: "Yes, short notes", the real place only). It leads into the playground
(`playground/grid.html`); game and editor come after he has seen it there. "Unverified" marks what no source settles.

## What there is today

The Power Line tool has a "Steel lattice pylon" pole already (36 m, one every 330 m, 6 wires: `src/data/powerLines.ts`).
None of the five lines saved in the city uses it. It is one plain tower for every line, 1,200 to 2,600 triangles, its
members three-sided tubes; there is no substation of any kind.

## What stands in Accra

From OpenStreetMap (extract of 6 Oct 2026, [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)), inside the detailed city:

- **887 towers** on lines. Spans: middle value 314 m, one in ten under 163 m, one in ten over 431 m.
- 161 kV: 94.5 km with three cables, 102.8 km with six. 330 kV: 67.2 km with three, 8.5 km with six.
- Tower shapes where mapped: three-level 172, triangle 142, delta 76, H-frame 2; 495 have none, so a shape is picked from the line's voltage and cables.
- 25 substations. The main ones: [Achimota](https://www.openstreetmap.org/way/663822817), [Mallam](https://www.openstreetmap.org/way/672647718), [Pokuase 330 kV](https://www.openstreetmap.org/way/1531194408), Tema's Volta yards.

From Street View (looked at in the browser, 27 Dec 2026; heights worked out from the picture's angles, good to a metre or two at best):

| Shape | Seen at | Height |
|---|---|---|
| Triangle: one circuit, slim, one arm one side and two the other | motorway by Achimota, 5.617728, -0.193853 | about 35 m |
| Three-level: two circuits, three arm pairs, two short "ears" for the earth wires | N1 at Mallam 5.584859, -0.27362; Winneba Road 5.549235, -0.351682 | 32 to 41 m |
| Delta: one 330 kV circuit, the three phases level, a waist and two peaks | Spintex 5.678939, -0.040837; Kwabenya 5.688042, -0.270852 | about 39 m |
| Cable end: heavy, about six levels, the cables coming down it in conduit | Kwabenya, the same spot | not measured |

All dull dark grey galvanised steel, feet on concrete stubs, stalls and farms right up to the legs.

From [JICA's 2015 survey for Accra Central](https://openjicareport.jica.go.jp/pdf/12247920_01.pdf) (pages 2-51 and 2-52, GRIDCo's own standards):
towers of three types (suspension 0 to 2 degrees, tension 0 to 20, termination); two ACSR Tern conductors to a phase;
18 spans in 3 km; sag taken as 3%; an earth wire with fibre in it, shielding angle 15 degrees or less; brown porcelain
discs, 17 to a string.

Substations:

- Achimota: four 66 MVA 161/34.5 kV transformers in JICA's load data, [five in a report of a fire there](https://www.graphic.com.gh/news/general-news/gridco-needs-1million-to-replace-burnt-transformer.html). Unresolved.
- Pokuase: [six transformers, of 145 and 39 MVA](https://www.myjoyonline.com/transformers-for-pokuase-bsp-project-arrive-in-ghana/).
- **Tabora No. 2, found** (Kobina gave the street, 27 Dec 2026: 5.605393, -0.262061). Between Flower Street and Nii Amarkai Street, middle about 5.60507, -0.26085; not on OpenStreetMap, no label on Google Maps. Its sign reads "Station 'S' Kwashieman, ECG 33/11 kV substation". A 33 kV station: a low terminal tower at each end (Flower Street gate about 5.60540, -0.26058; the other by the Nii Amarkai Street gate), about 19 m, three short arms a side, one peak, brown cable ends slanting in from the arms and black cables down the legs into the ground. Two transformers in a pen by the Flower Street wall with a tall cream fire wall between them, a busbar yard about 22 m square on grey gravel, a cream control building with a hipped red roof about 16 by 14 m, flat LED floodlights on tapered poles, a cream block wall about 2.4 m high, pink gate pillars, brown steel gates, block paving at the gate, a gatehouse with a red pyramid roof. Street View, Sept 2024: 5.605527,-0.260471 heading 205; 5.604725,-0.261008 heading 335; 5.604760,-0.260729 heading 340.
- Its lines come, by Kobina, from Mile 7 through High Tension and New Market.
- From the satellite: grey gravel yards, bays in rows under lattice gantries, sandy or concrete lanes between them, red-roofed control buildings, a separate walled 33 kV yard with long tube busbars at Mallam, a block wall round it all.

## His models

Three zips on the drive. No material files in them, so what each part is made of is ours to assign. **Who made them and
under what licence is not in the zips.**

| File | What is in it | Use |
|---|---|---|
| Electrical Substation 3d Model | 256 m compound in feet: two transformer types (281,000 to 294,000 triangles each), gantries, supports, bushings, a 41 m tower | transformers |
| 3d Substation | 33 x 51 m yard, upside down, in mm | little that the others do not have |
| Disconnectors and Busbar Arrangement | switches, breakers, instrument transformers, tube busbar on plinths, textured | switchgear |

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | The tower shapes extend the Power Line tool's pylon: same record, same tool | One tool for all lines; a node is a tower already | A second line tool |
| 2 | Towers are made by our Rust from a short description (levels, arms, waist, foot, extension) | 887 stand, in four shapes and several heights; any height or shape costs no download; steel angles are exact | Reducing the 41 m tower in his model: one height, one shape |
| 3 | Foot extensions in 3 m steps | As real towers are made, and few models are shared by all | A stretched tower, whose steel thickens |
| 4 | Strings of discs, wires and spacers stand apart from the tower | On a corner each side's string points along its own wire | Strings built into the tower |
| 5 | Near: true angle sections. Middle: each member a strip as covered as the member is wide. Far: a few strips for the whole tower, every tower in the city in one draw | What the telecom masts proved, less the pictures: a tower is lines at any distance | A picture card per tower |
| 6 | Wires worked out in the shader from two ends and a sag | 32 bytes a wire | Points along each wire |
| 7 | Equipment from his models through his remesher, one of each, placed by a layout | The standing rule for outside models | Whole yards as one model |
| 8 | A substation is an object: outline, direction, voltage, bays, transformers; every piece can be moved, hidden or removed | Everything is editable | A fixed yard |

| 9 | In the game a yard's walls, gates and ground are the game's own, filed under it | They get what the game's have: collision, styles, editing, no second system | Walls of the grid's own |
| 10 | Tabora's plot is graded: 1.4 % along the switchyard, 1.2 % across, up to 1.5 m of cut or fill, blended out within 6 m | The natural ground falls 4 m across the plot. **The levels are an estimate** | Everything on the raw slope |
| 11 | Its real footprints (control building, gatehouse) replaced by the yard's own; four compound walls the city's data had made up taken out (two across the plot, two across the open ground before the gate); one neighbour's house moved 1.8 m back over the wall | They stood in the switchyard | |
| 12 | Order (Kobina, 27 Dec 2026): Tabora in the playground, the cost cut, then the game: towers and wires, then substations | His call | |

## What it costs in the game (27 Dec 2026)

Tabora's yard shown and not shown in turns on one page, uncapped, 1920 x 1080, 60 frames a turn, median of 5 to 11 rounds, Apple M3 Pro, no cars or
people, other programs running (`tools/gridprof.mjs --only`). The yard's walls, gravel and gates are the game's own and are not in the difference.

| Preset | In the aisle | At the gate | From above, 40 m |
|---|---|---|---|
| Low | 2.4 -> 3.6 ms (+1.2) | 2.8 -> 3.6 (+0.8) | 3.5 -> 3.9 (+0.4) |
| Medium | 5.9 -> 6.9 (+0.9) | 5.2 -> 5.8 (+0.6) | 9.5 -> 9.8 (+0.3) |
| High | 7.8 -> 8.2 (+0.45) | 10.5 -> 9.9 (none seen) | 13.1 -> 13.3 (+0.2) |
| Ultra | 17.3 -> 21.1 (+3.4) | 18.9 -> 18.3 (none seen) | 22.3 -> 22.7 (+0.4) |

16 to 36 draws, 13,000 to 120,000 triangles. Ultra's 3.4 ms is the ambient occlusion's 64 samples a pixel over what was open sky: with 16 samples
(`--qset=aoSamples:16`) the yard adds 0.96 ms and the whole frame there goes 21.1 -> 14.9 ms. Kobina's call, 27 Dec 2026: Ultra now takes 17
(16 switches to a wider blur, with bands along walls); the Ultra row above was taken at 64.

## What the remesher did (27 Dec 2026)

`tools/models/stepdown.mjs`, each step from the source; the insulators were taken off first (their sheds go first) and are made in Rust.

| Body | Source | Near | Middle | Where it breaks |
|---|---|---|---|---|
| Transformer with fins | 87,278 | 14,937 (0.08 mm off) | 3,592 (0.69 mm) | 1,793 |
| Transformer with fans | 189,674 | 21,000 (0.17 mm) | none: boxes of our own | 14,889, ragged grilles |

The `off` is the average distance from the source's surface. Both together: `public/grid/gear.bin`, 850 KB before compression.
Everything else in a yard (breakers, disconnectors, current transformers, arresters, busbar posts, gantries, the 33/11 kV transformer,
cable ends, wooden H-poles, floodlights, trench, control building, fire wall) is made in `wasm/accra-grid/src/gear.rs`, none of it from his files.

## The line from Tabora No. 2 towards Mile 7, traced so far (Street View and OpenStreetMap)

From the Flower Street terminal tower the wires go up Flower Street (about 52 to 57 degrees); a tower with three levels and two circuits, about 20 m (measured again 27 Dec 2026), stands
right of the road 80 to 100 m from 5.609138, -0.256452 (heading 62 to 65), by Chantan New Market; on past Nii Okaiman Avenue
(5.612650, -0.252497, heading about 52); the tower mapped at 5.61689, -0.24758; then north-east. The towers are about 150 m apart, the line's heading about 48.5. Past the last mapped tower (5.6189, -0.2454) the wires
are seen carrying on by 5.6200, -0.2440, 5.6209, -0.2430 and 5.6230, -0.2408. **Not traced: from there to Mile 7**, and which
station feeds it (Achimota likely, unverified).

## His calls

1. The licences of the three models. Until they are known `public/grid/gear.bin` (the two big transformers) stays out of git, as the repository is public: without it a 161 kV yard is drawn with those two left out.
2. (Answered: the Tabora No. 2 station is on Flower Street.)
3. The game: Tabora No. 2 and its line are in (27 Dec 2026). The other 887 towers follow line by line, each checked against Street View, unless he says otherwise.
