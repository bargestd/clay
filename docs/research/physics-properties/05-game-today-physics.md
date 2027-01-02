# The game today: where physical properties are decided

A read-only survey of the code as it stood on 27 Dec 2026. Nothing was changed, built or run, so every statement about
behaviour comes from reading. "Not checked" marks what was not read. Sounds and the editor are the subject of
`06-game-today-sound-and-editor.md`; they are touched here only where a physics event reaches them.

Short paths: `phys/` = `wasm/accra-phys/src/`, `gen/` = `wasm/accra-gen/src/`, `engine/` = `engine/physics/crate/src/`,
`rapier/` = `engine/physics/vendor/rapier3d/src/`.

## The short version

- **There is no material in the game's physics.** Each thing has numbers typed where its collider or its break rule is
  written. The one real material table (`engine/material.rs:37`) belongs to a separate engine the game does not link.
- **A hit knows a prop's type number, or a compound wall's material, or nothing.** Road, sand, rock, building, bridge pier
  and glass front are the same to a hit.
- **Only the game's own vehicles break fixed things.** People, bullets, flying pieces and street traffic do not.
- **Two kinds of break rule exist side by side**: energy (walls, poles, rails, jersey units) and plain speed (everything
  else, where a bicycle and a bus need the same speed).
- **Rapier's soft bodies (cloth, rope, jelly, tearing, plastic bending) are already in the game's Rapier**, unused.
- **The smallest seam is one byte**: 14 bits are free on every tagged prop, and walls already carry a material byte per
  triangle from the generator to the hit. The event record is what has no room.

## 1. Where each property is set

### 1.1 The material table the game does not use

`engine/material.rs:37-54`: 16 rows of name, density, friction, restitution.

| Row | kg/m3 | Friction | Restitution | Row | kg/m3 | Friction | Restitution |
|---|---|---|---|---|---|---|---|
| default | 1000 | 0.6 | 0.2 | flesh | 1050 | 0.7 | 0.05 |
| concrete | 2400 | 0.8 | 0.15 | foam | 60 | 0.9 | 0.1 |
| wood | 700 | 0.5 | 0.35 | asphalt | 2300 | 0.9 | 0.1 |
| steel | 7850 | 0.45 | 0.3 | mud | 1800 | 0.35 | 0 |
| rubber | 1100 | 1.0 | 0.8 | tyre | 1100 | 1.0 | 0.3 |
| glass | 2500 | 0.4 | 0.25 | crush | 600 | 0.5 | 0 |
| plastic | 950 | 0.35 | 0.45 | sole | 1100 | 1.1 | 0.02 |
| ice | 917 | 0.03 | 0.1 | bearing | 7850 | 0.15 | 0.95 |

- Used by the creature and playground engine: `engine/world.rs:605`, `engine/vehicle.rs:122`, `engine/creature/human.rs:100`.
- `wasm/accra-phys/Cargo.toml:19` takes `rapier3d =0.36.1` from crates.io and does not depend on that engine.
- The table cannot simply be copied. That engine combines a pair by the **lower friction and the higher restitution**
  (`engine/world.rs:608,610`). accra-phys sets no combine rule, so a pair takes Rapier's default, the **average**
  (`rapier/dynamics/coefficient_combine_rule.rs:15`).

### 1.2 Friction, restitution, density, mass, damping in accra-phys

All are one-off literals except where "tunable" is written.

| Thing | Property and value | Where |
|---|---|---|
| Terrain heightfield | friction 1.0 | `phys/statics.rs:254` |
| Ground meshes (roads, decks) | friction 1.0 | `phys/statics.rs:300` |
| Buildings, compound walls, landmark solids | friction 0.6 | `phys/statics.rs:300` |
| Every prop primitive (poles, trees, signs, kiosks, stands, masts, rails, jersey units) | friction 0.6 | `phys/statics.rs:354` |
| All of the above | restitution never set, so Rapier's 0 | as above |
| Boulders in the sea | friction 1.0 | `phys/water/boulder.rs:61` |
| Furniture knocked loose, crash pieces | mass given by the caller, friction 0.7, restitution 0.15 | `phys/props.rs:212,223` |
| Their turning | angular damping 0.4 for crash pieces, passed in for the rest | `phys/props.rs:221,209` |
| Test boxes and balls | density 300, friction 0.7, restitution 0.25 | `phys/props.rs:174` |
| Test wall | friction 0.8, restitution 0.1 | `phys/props.rs:187` |
| Game vehicle bodies | friction 0.4, restitution 0.1, the cabin hull's density 0 | `phys/vehicle.rs:266,305` |
| Street car near the player | one box, 4.4 x 1.2 x 1.8 m, friction 0.5 | `phys/traffic.rs:264` |
| Boats | friction 0.45, restitution 0.05, density 0 plus a set mass | `phys/boat.rs:295,314,324` |
| Ragdolls | friction tunable, restitution 0.05, mass by body part times a tunable | `phys/ragdoll.rs:158` |
| Gravity | 9.81, tunable | `phys/tune.rs:119` |

Vehicle masses (kg, `phys/vehicle.rs:60-71`): saloon 1,300; hatchback 1,100; 4x4 1,900; pickup 1,850; trotro 2,400; truck
8,000; bus 11,000; okada 260; bicycle 90; quad 330. Boats (`wasm/accra-sea/src/craft_table.rs:512-574`): jet ski 385; small
canoe 130; canoe 3,780; large canoe 5,400; fishing boat 4,200; purse-seine canoe 9,900.

Tyres: grip 1.05 on everything, tunable (`phys/tune.rs:62`). Only a **quad** loses grip on soft ground
(`phys/vehicle.rs:97-100`). A saloon has the same grip on tarmac, sand and grass, wet or dry.

### 1.3 The one table that can already be edited live

`phys/tune.rs:50-192`: about 130 numbers, each with key, group, unit and range, shown in the editor's Playground and readable
from graphs. It covers vehicles, ragdolls, dents and traffic. It has no wall, pole, tree or prop strengths. It is the pattern
nearest to what a property table would need.

### 1.4 Density in the crash pieces

| Piece | kg/m3 | Where |
|---|---|---|
| Block wall | 1500 | `src/destruct/blows.ts:55`, `gen/crash.rs:390` |
| Precast panel | 2300 | `src/destruct/blows.ts:55`, `gen/crash.rs:390` |
| Jersey unit, large pieces | 2400 | `src/destruct/blows.ts:91` |
| Jersey unit, its rubble | 2300 | `gen/crash.rs:390` |

Lifetime of loose things: 45 s; new crash pieces pass through fixed props for 0.25 s (`phys/props.rs:27-42`). Lamp and window
shards are drawn only, for 60 s, and are not physics (`src/game/shards.ts:18`).

### 1.5 Collision groups

`phys/world.rs:12-25`: ground 1, building 2, prop 4, vehicle 8, character 16, ragdoll 32, sensor 64, debris 128, traffic 256,
street people 512. Six more bits are free within the 16 used.

## 2. How a collider is tagged

`user_data` is 128 bits (`phys/statics.rs:66-87`).

| Bits | Holds |
|---|---|
| 0-7 | type number |
| 8-15 | variant |
| 16-31 | heading |
| 32-47, 48-79, 80-111 | a tree's look, scale and height; for a market stand, its foot; zero for the rest |
| **112-125** | **free on every collider: 14 bits** |
| 126 | `WALLS_TAG`, a compound-wall mesh |
| 127 | `TAG`, any prop primitive |

| Collider | Tag | What a hit learns |
|---|---|---|
| Prop primitive | type, variant, heading (`phys/statics.rs:354-355`) | what model it is, not what it is made of |
| Compound wall mesh | `WALLS_TAG`, and one material byte a triangle (`phys/statics.rs:299-307`) | `WALL_MAT`, by searching every triangle for the nearest (`phys/statics.rs:406-422`) |
| Buildings, ground meshes, landmarks | 0 (`phys/statics.rs:301`) | only its group |
| Terrain | none | only its group |
| Loose pieces, vehicles, ragdolls, street cars | none | only its group and owner |

- `WALL_MAT` (`src/gen/wallStyles.ts:14`): panel 0, render 1, block 2, sheet 3, hoarding 4, balustrade 5, railing 6,
  staggered 7, old 8, median 9, guard rail 10, barrier 11, chain-link 12, welded mesh 13; 255 for a gate or anything else.
- The step's `Hit` holds two colliders, force, point and normal, and **no triangle number** (`phys/world.rs:34-41`).
- The `EV_HIT` sent out reduces "what" to four values: world, vehicle, person, loose (`phys/lib.rs:864-869`).
- Soft ground is one bit per 2 m square: "off every carriageway" (`phys/surface.rs:1-14`). Sand, grass, mud, rock and a
  concrete yard are the same. The game's worklog notes that dirt roads count as road (`docs/worklog/game-session.md:1499`).
- **The page knows more than the physics.** It has a ground class every 10 m, the painted look and the rain, and turns them
  into "how dusty, how wet" for tyre marks (`src/main.ts:1117-1141`). None of it reaches the physics.

## 3. What breaks, and by what rule

### 3.1 By energy (half the mass times the speed squared, in joules)

| Thing | Threshold | Result | Where |
|---|---|---|---|
| Rendered, block, staggered walls | 6k / 22k / 45k | crack / hole / breach | `phys/lib.rs:266-268` |
| Old walls | 4.2k / 15k / 32k | same | `phys/lib.rs:269` |
| Precast panel | 12k / 50k / 90k | same | `phys/lib.rs:270` |
| Sheet, hoarding | 3k / 14k | crack / down | `phys/lib.rs:271` |
| Balustrade | 5k / 18k / 35k | same as walls | `phys/lib.rs:272` |
| Railing | 4k / 30k | crack / down | `phys/lib.rs:273` |
| Chain-link, welded mesh, barrier, gates | none | never break | `phys/lib.rs:274` |
| Jersey unit | 8k / 20k / 150k | crack / chip / large piece; never moves | `phys/lib.rs:240` |
| Guard rail | from 6k, 1 m per 100k, at most 0.9 m | bends for good | `phys/lib.rs:232-233` |
| Timber utility pole | 18k / 100k | leans / falls | `phys/lib.rs:210` |
| Concrete utility pole | 30k / 170k | leans / falls | `phys/lib.rs:211` |

Walls vary by 25 % either way per blow (`phys/lib.rs:1136-1137`). The energy for a wall uses the speed **into** it
(`:1130-1131`); a pole's uses the whole speed (`:1357`).

### 3.2 By speed alone (`phys/lib.rs:1222-1265`)

| Thing | m/s | Mass once loose, kg |
|---|---|---|
| Tree, trunk radius under 0.12 / 0.2 / 0.3 m | 5 / 8 / 12 | 150 / 400 / 900 |
| Tree, thicker | never | |
| Palm | 9 | 400 |
| Street light | 5 | 180 |
| Signal mast / corner post | 10 / 5 | 450 / 90 |
| Road sign | 2 | 25 |
| Bus shelter | 9 | 500 |
| Medium billboard | 9 | 600 |
| Container kiosk / small kiosk / umbrella stall | 6 / 2.5 / 1.5 | 900 / 200 / 40 |
| Bollard | 3 | 60 |
| Advert lightbox / chalk board | 5 / 1 | 140 / 14 |
| Market stand | 1.2 + 0.16 x box volume, at most 6.5 | 25 + 26 x volume, at most 950 |
| Any other type, large billboards and telecom masts included | never | |

A market stand's strength and weight come from the box around it, so a glass display case and a loaded wooden table of one size
are the same. Telecom masts are given the large billboard's number, 12, to make them immovable
(`wasm/accra-masts/src/lib.rs:32`).

### 3.3 Vehicles

- **Dents**: depth `0.035 x dv^1.25`, from 1 to 32 cm; radius `0.28 + 0.07 x dv` (`phys/damage.rs:91-92`). They start above a
  tunable speed change (`phys/lib.rs:912`). At most 24 a car (`phys/damage.rs:33`). A bus, an okada and a saloon dent by one
  formula, and what was struck does not matter.
- **Glass and lamps** break when their vertices are pushed far enough, both tunable (`phys/tune.rs:169-170`). The windscreen
  never breaks (`phys/damage.rs:69-78`).
- **Boats** are never dented (`phys/lib.rs:910-912`).
- A **street car** becomes a real body only when struck hard enough (`phys/lib.rs:898-899`). Until then it is a moving box that
  does not meet walls or poles (`phys/traffic.rs:264`).

### 3.4 People

Knocked down and staggered by speed (`phys/tune.rs:121-122`). Death is a chance that rises with speed, centred on 50 km/h
(`phys/tune.rs:148-151`, `phys/injury.rs:35`). Being run over is separate (`phys/injury.rs:71,105`). The player is never killed
(`phys/injury.rs:36`). Fists, bats and guns use their own "hurts" tables (`phys/hands.rs:88-115`).

### 3.5 What cannot be broken, or is not there at all

| Thing | State today | Where |
|---|---|---|
| Buildings, roofs, doors, windows, bridges, piers, roads | solid, unbreakable, no property | `phys/statics.rs:300-301` |
| Bins, skips, litter, yard tanks, air conditioners, dishes, aerials, carports | no collider from the props list | `src/gen/collide.ts:105` (default: none) |
| Speed bumps and ramps | no collider; the comment says "later" | `src/gen/collide.ts:105` |
| Shrubs, and trees with a trunk under 5 cm radius | no collider | `src/gen/collide.ts:117-120` |
| Animals and horse riders | the word does not occur in `accra-phys`; drawn by `src/animals` and `wasm/accra-animals` | `src/main.ts:1922-1931` |
| Dogs | not among the people handed to the physics | `wasm/accra-sim/src/game.rs:482` |
| Power lines, washing lines, awning cloth, flags | nothing found in the physics | - |

Colliders for the waste bins and home bins: none found in `src/gen/collide.ts` or `src/workers/game.worker.ts`; other routes not
checked.

A punch or a bullet pushes loose bodies and leaves a mark, but breaks nothing. It sorts what it met by group and by "over
300 kg", not by material (`phys/hands.rs:582-597`).

## 4. From a hit to the page

- A record is 8 floats: the kind, then 7 numbers (`phys/layout.rs:120`). At most 64 a step; more are dropped
  (`phys/lib.rs:277`).
- Before that, a step keeps at most 64 contacts (`phys/world.rs:51`), 16 prop breaks (`phys/lib.rs:876`), 8 wall hits (`:870`)
  and 8 dents (`:919`).
- The snapshot still reserves 16 event records (`phys/layout.rs:119-121`). I found no reader or writer of that space; events
  travel by their own pointer.

| Event | Numbers | Consumer on the page |
|---|---|---|
| 1 hit | vehicle, force, what (0-3), x, y, z, speed change | crash sound (`src/game/sound.ts:283-296`); parts hanging loose from 4 m/s (`src/workers/game.worker.ts:304`) |
| 6 break | type, variant, x, y, z, speed, vehicle | the model hidden, stand removed (`src/game/game.ts:361-364`) |
| 7 dent | vehicle, model | new vertices and shards |
| 8 shake | place, way, strength | tree sway |
| 13 blood | place, amount, dead | decals |
| 14 lean | place, way, angle | pole redrawn (`src/game/game.ts:373`) |
| 15 bend | place, way, depth, reach | rail redrawn (`src/game/game.ts:369`); at most 128 kept (`src/game/barriers.ts:14`) |
| 16 damage | place, way, code, kJ | wall fractured in the worker (`src/game/game.ts:365`); at most 256 kept |
| 23 hands | what, place, three more | marks, sparks (`src/game/held.ts`) |
| 24 splash | place, speed, mass | water sound |

The rest: 2 down, 3 up, 4 enter, 5 leave, 9 near miss, 10 bump, 11 door, 12 killed, 20-21 craft, 22 rod.

- **Walls are the only place where a material reaches the page**: event 16 packs `level + 100 x WALL_MAT`
  (`phys/lib.rs:1167,1174`).
- Events 1 and 6 use all 7 numbers, so a material does not fit without packing or a longer record.
- Event 1 plays one crash sound for every fixed thing struck. Event 16 has no sound of its own.

## 5. Liquids

| Liquid | Does the physics know it? | Where |
|---|---|---|
| Sea | yes: level, bed, slope, flow, breaking, as drawn | `phys/water.rs:1-10` |
| Lakes, ponds, lagoons, rivers | yes: flat, rivers run at 0.45 m/s | `phys/water/inland.rs:1-16` |
| Streams only painted on the terrain | no, stated in the file | `phys/water/inland.rs:5-6` |
| Rain | no, it does not change grip; the page uses it for tyre marks | `src/main.ts:1131` |
| Mud | drawn tracks and clots only | `src/game/tyres.ts:11-20` |
| Fountains and their jets | no mention in the physics or its worker | `src/render/fountain/` |
| Drinks | drawn only | `src/render/heldDrinks.ts:1-12` |
| Fuel | stations are solid; the liquid does not exist | `src/gen/solids.ts:32` |
| Puddles, swimming pools, water in drains | nothing found in the physics; the renderers were not read | - |

Density is 1,025 kg/m3 (sea water) for all of them, rivers included, written twice: `phys/water/cars.rs:19` and
`phys/boat.rs:25`. Users are swimmers, cars, boats, splashes and the fishing rod. Loose things do splash
(`phys/touch.rs:169-170`); whether they float was not checked.

## 6. Soft bodies in Rapier

**Yes, and they are already in the game's build.** They are part of plain Rapier 0.36.1, not a local addition.
A file-by-file comparison of the vendored copy with the crates.io copy shows no difference in `dynamics/soft_body/`; the
local patches concern joints and the solver (`engine/physics/vendor/VENDORED.md`).

| Question | Answer |
|---|---|
| Ready shapes | cloth, cloth tube, rope, cuboid, sphere, volume from a mesh (`rapier/dynamics/soft_body/soft_body_builder/soft_body_builder_shapes.rs:66-509`) |
| Its own material | stiffness, bending, volume, Young's modulus, Poisson's ratio, **permanent bending** (yield, creep, limit), **tearing** (by strain or by force) (`soft_body_material.rs:14-98`) |
| Tear events | yes: `handle_soft_body_tear_event` |
| Works with rigid bodies | yes; the tests rest boxes on cloth and pin cloth to bodies (`engine/physics/vendor/rapier3d/tests/soft_bodies.rs:758,1348`); ropes collide (`tests/soft_wires.rs`) |
| A finer solver (FEM) | behind the `fem` feature, not switched on (`wasm/accra-phys/Cargo.toml:19`) |
| In the game's wasm? | yes: `accra_phys_bg.wasm` contains the source paths of the soft-body solver, plasticity and contacts |
| Used? | no. The game's and the engine's tear handlers are empty (`phys/world.rs:95`, `engine/world.rs:226`), and no soft body is made in either crate |
| Cost at 120 Hz | **not measured** |

The separate engine also has joints that break past a force or a torque (`engine/body.rs:170-173`, `engine/world.rs:436-447`).
accra-phys does not have that code. That engine's own notes list crumple zones and breaking glass as not done
(`engine/vehicle.rs:15`).

## 7. Clock, caps, and what is simulated

| Item | Value | Where |
|---|---|---|
| Step | 120 a second, fixed | `phys/world.rs:7` |
| Steps a tick | at most 24; stops early after 6 ms | `src/workers/game.worker.ts:35,41` |
| Time it may fall behind | 250 ms | `src/workers/game.worker.ts:38` |
| Collision held | 300 m round the focus, and 5 s ahead | `src/game/shared.ts:157-158` |
| Game vehicles | 16 | `phys/layout.rs:91` |
| Characters (ragdolls) | 8 | `phys/layout.rs:115` |
| Loose bodies of every kind | 128 | `phys/layout.rs:118` |
| Street cars / people near the player | 32 / 24 | `phys/traffic.rs:37,39` |
| Wrecks kept | 8, within 150 m | `phys/traffic.rs:108,110` |
| Bent rail spans / leaning poles remembered | 512 / 4,096 | `phys/lib.rs:1058`, `:1387` |

The 128 loose bodies are shared by furniture, wall pieces, helmets and test boxes, so one large crash can use up much of the
pool. Everything outside the collision radius has no physics.

## 8. Contradictions and gaps

1. **A breach is cut one width and drawn another.** Physics: `1.4 + 0.4 x min(e/breach - 1, 2)` (`phys/lib.rs:1145`). Drawing:
   `1.4 + min(kJ/150, 0.8)` (`gen/crash.rs:43`, `src/destruct/blows.ts:27`). Both drawing files say the physics "cuts its
   collision the same". At 45 kJ on a block wall, before the dice, that is 1.4 m against 1.7 m each side.
2. **Likely bug: bent guard rails are moved twice.** After posing the spans, a second loop adds `(n0, n1, 0)`, which holds the
   two ends' bend depths, as if it were a movement (`phys/lib.rs:1076-1082`; the pair is stored at `:1054`). That shifts the
   collider east and up by up to 0.9 m. Found by reading; not run.
3. **Speed against energy.** A 90 kg bicycle and an 11,000 kg bus need the same speed to fell a tree or a street light, but not a
   utility pole.
4. **One stuff, several values.** Concrete is 0.6 as a wall, 0.7 as a loose piece, 1.0 as a deck and 0.8 in the unused table.
   Jersey concrete is 2,400 in pieces and 2,300 in rubble. A game car's friction is 0.4, a street car's 0.5.
5. **A person's weight** is about 77 kg as a ragdoll (`phys/ragdoll.rs:34`) and 72 kg in a boat (`phys/boat.rs:37`).
6. **Wall pieces are thrown as if a 1,300 kg car struck**, whatever did (`src/destruct/pieces.ts:106`).
7. **A leaning pole always sounds of wood**, concrete ones too (`src/game/sound.ts:354-356`).
8. **A signal's pole has two sizes**: 0.14 m and 5 m (`src/gen/collide.ts:89`), or 0.16 m and 7 m
   (`src/workers/game.worker.ts:493`).
9. **Two number lists share the type byte.** The physics' 40-44 are tree, road sign, jersey, rail and debris
   (`phys/lib.rs:215-257`); the renderer's `PROP` 40-44 are aerial, bin, skip, litter and lamp sign
   (`src/render/props.ts:23-47`). It is harmless only because those props get no collider. **Giving bins a collider under their
   own number would make them road signs.**
10. **Things borrow a number to get a behaviour**: masts and ad masts use 12 (`wasm/accra-masts/src/lib.rs:32`,
    `src/workers/game.worker.ts:550`), a ramp sign is a speed sign (`src/gen/collide.ts:92`).
11. **Things are sorted by number or name**: `strength(mat)`, `knock_loose`'s list, the sound lists, and a vehicle's role found by
    name, a saloon when unknown (`src/workers/game.worker.ts:131-133`).
12. **Separate vocabularies**: `WALL_MAT`, `PROP`, the physics types, vehicle roles, car part bytes, ground classes, the debris
    variants and `material.rs`.

## 9. The smallest seam for a material id

### The path

| Step | Props | Meshes (walls, buildings, ground) | Terrain |
|---|---|---|---|
| Generator | look up type + variant in one Rust table; no generator change | walls already write a byte a triangle (`gen/walls.rs:480-498`); buildings and roads would have to | ground classes exist on the page only |
| Chunk | unchanged | `m?: Uint8Array` is already there (`src/game/shared.ts:305`) | a byte grid in place of the soft bit |
| Collider | `user_data` bits 112-119 | per-triangle bytes in `Statics.mats` (`phys/statics.rs:303-307`) | looked up by place, as `surface.rs` does now |
| Hit | read the tag | needs the triangle | read the grid |
| Event | a spare slot is needed | same | same |

**Suggested first step:** a Rust table from type and variant to a material id, written into bits 112-119 when the primitive is
made (`phys/statics.rs:354-355`), with walls mapped from `WALL_MAT`. No pack, generator or page format changes. Then carry the
id out in the event, and only after that give buildings and ground their bytes.

### What makes it hard

1. **"Has material bytes" means "is a compound wall"** (`phys/statics.rs:299`). Bytes on a building would make it breakable as
   a wall. The two meanings have to be split first.
2. **Clearing walls compares the tag exactly** (`user_data == WALLS_TAG`, `phys/statics.rs:395`). Any extra bit on a wall stops
   it from being cleared and put back. The hit test uses a mask and is fine (`phys/lib.rs:870`).
3. **A hit has no triangle number**, so the wall lookup searches the whole piece, up to about 1,500 triangles
   (`gen/walls.rs:481`). That is fine for 8 wall hits a step and not for every contact.
4. **The hit and break events are full.** Packing the id into `what` costs nothing but is one more hidden code. A longer record
   means changing the 8 in the Rust and in the worker, sound and playground readers.
5. **Primitives are written in at least seven places**, 14 floats each, most by hand: `src/gen/collide.ts:71-124`,
   `src/workers/game.worker.ts:493,504,523-555`, `gen/walls.rs:550-564`, `wasm/accra-masts/src/lib.rs:178`,
   `wasm/accra-trade/src/lib.rs:1740`. A tree uses all 14.
6. **Loose bodies, vehicles and ragdolls carry no tag**, so a piece loses what it was made of the moment it breaks off, unless
   its type is looked up again.
7. **Buildings arrive as one merged mesh** with no roof, glass or wall in it. Whether the solids files could supply that was not
   checked.

## Not checked

- Whether loose things float; the cost of soft bodies; anything by running the game.
- The market packs' own data, the editor's settings for placed assets, and the graph files' use of events.
- How the simulation (`accra-sim`) reacts when a car meets a dog, a bird or an animal.
