# What is wrong today

30 Dec 2026. From the game's own near level, drawn in the editor's vehicle stage with the game's programs (`shoot.mjs`), and from
counting the pack (`count.py`). Pictures named `-lit` have their shadows lifted (times 3.2, then a square root) so that shapes can be judged;
the others are as drawn. The stage's light is not the street's.

## The count

Triangles of the inside (trim, seats, dash, wheel, the doors' inner faces) in the level the game draws near:

| Model | Role, weight | All | Inside | Inside, m² | Mean grey, 0 to 255 |
|---|---|---|---|---|---|
| Sprinter minibus | every trotro on the road | 6,779 | 176 | 0.9 | 37 |
| Sprinter panel van | truck role, 1 | 6,873 | 129 | 0.7 | 40 |
| Ambulance, police minibus, police van | truck role, 0.2 each | 7,305 to 10,484 | 164 to 557 | 0.8 to 1.6 | 24 to 37 |
| Ural 4320 | truck role, 0.3 | 16,313 | 214 | 0.7 | 57 |
| Armoured police | SUV role, 0.05 | 6,740 | 30 | 0.5 | 28 |
| Pickup, police pickup | 2 and 0.25 | 8,233, 8,655 | 387, 412 | 5.7, 6.0 | 1 |
| BMW 4, DB11 | saloon, 0.5 and 0.1 | 8,903, 8,776 | 554, 591 | 5.3, 7.2 | 79, 36 |
| Golf, Focus, Mini | hatch and every taxi | 17,739 to 20,121 | 1,877 to 2,278 | 12.3 to 20.8 | 31 to 44 |
| M3, C63, GT86 | saloon | 17,573 to 18,815 | 1,781 to 1,921 | 11.6 to 15.9 | 32 to 33 |
| Range Rover, G63, Escalade, Cayenne, Urus | SUV | 18,587 to 22,281 | 2,554 to 3,278 | 19.6 to 25.6 | 31 to 42 |
| Filled in by our packer (`tools/npc/cabin.py`): police saloon, G-class, Cybertruck, and the seven built models | | 2,424 to 11,690 | 460 to 2,438 | 14.9 to 139 | 164 to 238 before the seat colour |

A cabin of an ordinary car has about 16 to 25 m² of surface, so a minibus with 0.9 m² has none.

## What the pictures show

1. **The Sprinter family is empty**: no seats, no dashboard, no steering wheel. From the driver's place one sees the front wheels and the ground
   (`lp-sprinter-minibus-dash`). It is the only trotro in the traffic, and also the panel van, the ambulance and the police vans.
2. **The filled-in style is slabs**: a box for a dashboard, a wheel on a stick, seats of rounded blocks, flat door sheets; no gauges, screen, vents,
   handles, stitching or seams (`lp-police-saloon-dash`, `hatch-dash`, `mercedes-benz-g-class-w263-door`).
3. **The cars that came with an inside are nearly black** (about 31 of 255), so their shapes do not show. All of it is one part, trim: the seats are not
   marked as seats, so the seat colours the game gives each car never reach them (`lp-vw-golf-gti-dash`, with `-lit` beside it).
4. **Holes**: triangles missing in the Range Rover's dash and the floor open each side of its console (`lp-range-rover-sport-dash-lit`); the GT86's boot lid
   and shelf (`lp-toyota-gt86-boot-lit`); boot sides torn into spikes (`lp-vw-golf-gti-boot-lit`).
5. **Nothing under any bonnet**: an empty tub with a slab in it, the same on every car (`lp-vw-golf-gti-bonnet`, `lp-range-rover-sport-bonnet`).
   The Sprinters', the G-class's and the built models' bonnets do not open at all.
6. **No texture anywhere inside**: every surface is one flat colour a triangle.

## How far off an inside shows (`far.mjs`)

One car seen from 1.65 m high at the game's 62 degrees on a 1080-line screen, the cabin behind clear glass against today's closed dark glass. Pixels that
differ by more than 12 of 255:

| Distance | 3 m | 5 m | 8 m | 12 m | 18 m | 25 m | 35 m | 42 m | 65 m |
|---|---|---|---|---|---|---|---|---|---|
| Police saloon (pale seats) | 80,722 | 23,303 | 8,144 | 3,422 | 1,519 | 805 | 444 | 303 | 152 |
| Golf (black inside) | 81,877 | 23,994 | 8,483 | 3,667 | 1,603 | 841 | 430 | 306 | 127 |

To about 12 m seats and wheel read as shapes. By 25 m what is left is how light or dark the glass is, which a pane of the right colour gives.
Today the cabin is drawn to 42 m on High and 65 m on Ultra (`Quality.lifeGlass`).

Not shown: a moving car, sun straight through the glass, the sky's reflection on it, a person inside.

## Traffic, for sharing out the twenty (`wasm/accra-sim/src/veh.rs`, `spawn_at`)

On through roads: taxis 20%, trotros 17%, motorbikes 10%, saloons 15%, hatchbacks 11%, SUVs 14%, pickups 8%, lorries 3.5%, buses 1.5%. On small roads
trotros fall to 7% and motorbikes rise to 20%, and the last 5% are SUVs. Every taxi is a hatchback body. Leaving the motorbikes out and
taking the two kinds of road equally: hatchbacks and taxis 37%, SUVs 20%, saloons 18%, trotros 14%, pickups 9%, lorries 2%, buses 1%.

With two at least for each type and the rest by share, that gives hatchbacks and taxis 5, SUVs 3, saloons 3, trotros 3, pickups 2, vans and lorries 2,
buses 2.
