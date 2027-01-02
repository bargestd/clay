# What things are made of: physical properties for everything in the city

Research and plan, 27 Dec 2026. Kobina: "i want a way to define the physics properties of entities in the game world.
including for people, animals, vehicles, placed/instanced or copied assets, insutu built things. whether they are solid,
liquid, their deformation, destruction properties, sounds they make in different situations etc ... let's do thorough
research into this and start work on it after my go ahead." Sources he picked: all of them.

**27 Dec 2026: he answered all ten calls with the recommendations, and said to fix the three faults first.** The faults are
fixed in the game; the playground is built (`playground/physics.html`, port 5415) and waits for him to see it before anything
is wired into the game or the editor. Worklog: `docs/worklog/physics-properties-session.md`. The page he answered:
[page/index.html](page/index.html).

| Report | Holds |
|---|---|
| [01-engines.md](01-engines.md) | Unreal, Unity, Godot, O3DE, Roblox, Source, CryEngine, GTA V; the authoring experience |
| [02-games.md](02-games.md) | what shipped games did, their limits and regrets |
| [03-techniques.md](03-techniques.md) | papers, open source, Rapier 0.36.1; the full field list |
| [04-real-materials.md](04-real-materials.md) | measured numbers for Accra's materials ([data](materials-measured.json)) |
| [05-game-today-physics.md](05-game-today-physics.md) | where the game decides these things now, and the seam |
| [06-game-today-sound-and-editor.md](06-game-today-sound-and-editor.md) | the sound bank, every material-like list, entity data, the editor |
| `page/standalone.html` | the page in one file, to send (`python3 page/standalone.py`; not in git) |
| [softbench/](softbench/) | the small timing test of Rapier's soft bodies, outside the game |

## What was found

**Checked by driving** (a saloon at things placed on the motorway, a temporary world file, nothing saved): a full skip at
43 km/h and a wheelie bin at 50 are driven through; a mobile money booth at 60 is pushed along whole; a container shop at 60
and a telecom mast at 70 stop the car dead, with no mark on either.

**Read from the code:**

1. No material exists in the game's physics. Numbers are typed where each collider or break rule is written.
2. A hit knows a prop's type, or a compound wall's material, or nothing. No sound is chosen by material.
3. Walls, poles, rails and jersey units break by energy; everything else by speed alone.
4. Only the game's own vehicles break fixed things. Buildings, roofs and gates never break.
5. Animals, bins, skips, yard tanks and air conditioners have no body. No footsteps, scrapes, slides or rolls.
6. Grip is the same on tarmac, sand and grass, wet or dry (a quad on soft ground is the one exception).
7. The seam is small: 14 bits are free on every tagged collider, and walls already carry a byte per triangle to the hit.

**From outside:**

1. Every engine splits this into a material, an effects or sound table, a breaking recipe on the object and a special solver.
   None puts them in one place, and users complain about that.
2. Source (Half-Life 2) is the closest model: a few numbers a surface, a parent, and a comparison of hardness and speed in
   place of a table of pairs.
3. Two limits, where it gives and where it breaks, cover brittle, tough and soft.
4. Every game whose limits could be read caps the result: Control 200 live bodies, Half-Life 2 four scrapes.
5. Rapier 0.36.1, which the game already has, does cloth, rope, soft volumes, permanent bending and tearing.

6. Measured numbers for 71 materials, each with its source or marked as a stand-in. Blocks as sold are very weak (Kano factories
   averaged 0.43 MPa against 20 to 40 for concrete); how long a thing rings tells its material best. **Not found:** any test from
   Accra of block strength, roofing sheet or road grip, and the energy that breaks a block wall or a fixed pole. Those stay as
   the game has them and are tuned by eye.

Checked at source by the main session: Valve's sound rule, Control's 200 bodies, Teardown's 7 materials, the Kano figure, the
tyre table, the pedestrian study, and the ring times (steel's 0.98 s is where the paper cut its recordings, now said so in 04).

**Timed here** (`softbench`, wasm with SIMD on the M3 Pro, one 1/120 s step, machine busy, so rough): a moving 2 m tarpaulin
0.15 to 0.5 ms; a bag of 42 points about 0.2 ms, of 162 points 0.65 ms; a mattress 0.2 to 0.5 ms while it lands and about zero
once settled; 60 loose boxes 0.05 ms. To be timed again in the playground.

## What was decided

Each with what was turned down.

1. **One Physics tab over layers.** Material → sound set → the object's card → what moves it. *Not one long form on every object.*
2. **It extends the editor's material library** (`docs/research/surfaces-editor/02-material-library.md`, section 8): that record's
   `surface` field names the physical material. *Not a second library.*
3. **About 40 materials with a parent, about 20 sound sets.** Children store what differs.
4. **The nearest setting wins: this one, its model or kind, the material, its parent.** Each value shows where it came from and
   can be put back. Only differences are saved (`phys` on the record in `world.json`; materials and kinds in a file of their own).
5. **Settings on parts**, from the finish each part already names. *Not one material per object; no painted masks.*
6. **Three separate questions in place of one "type":** what moves it (solid, sheet that dents, cloth, soft, loose ground,
   liquid, creature, vehicle), how it is held (nothing to bump into, fixed, fixed until hit hard, loose), how it goes (holds,
   dents, cracks, crumbles, shatters, splinters, tears, leans and falls).
7. **A blow is energy worked out from both weights** (½ · m₁m₂/(m₁+m₂) · v²; for something fixed, ½mv², as walls and poles do now).
   Below the first limit nothing happens. *Not speed alone, not health points.*
8. **Weight is worked out** (density × solid volume, with a sheet thickness), shown in kilograms, and can be typed over.
9. **Plain words first**: weak, normal, tough, never, and "a saloon at 14 km/h". Real units under Advanced.
10. **Friction: one number a material, dry and wet, one rule for the game (geometric mean), and a short list of special pairs**
    (tyre on wet asphalt and the like). Reports 01 and 02 say no pair table, report 03 says a 24 × 24 one; the short list gives
    both what they are after. The contact hook's cost has to be timed; without it, tyres still read the list themselves.
11. **Sound from both sides**: soft or hard by hardness and speed, lower for heavier things, louder with the blow, merged by
    material every 50 ms. Recordings only.
12. **Wet, burning and live are states on the thing**, not materials. The fields are reserved; fire is his call.
13. **Breaking in three sizes** (pieces, crumbs, dust and a mark), under caps for each preset. *Not whole-building stress, not
    spring-built cars, no simulated drops of liquid.* A spill is a stain that grows.
14. **Rust does the work**: the table, lookup, sums, sound choice, breaking and weights. TypeScript keeps the tab, the window,
    the drawing calls and the messages, since those touch the page.

15. **A hit is judged by its pair, both sides** (added 27 Dec 2026, after his "what happens on impact with what?"; reports 07 to 09).
    Both sides are pushed by the same force, and the softer goes in further. Welded steel folds as one and never comes apart at its
    corners; a nailed frame leans, then its posts snap; mortar fails block by block. *Not each part breaking by itself, which is
    what made a container fall to pieces.* By hand: a vehicle's side is 0.7 of its front's stiffness (its front is from crash
    tests, report 07), and what a block wall takes (nothing published).
16. **A step cuts no more pieces than the preset keeps**: the hardest hit blocks shatter, the next go in three, the rest come out
    whole. **One crushed vehicle's model is bent a step**, and only when its dent has grown 4 mm.

### How each kind of thing gets its settings

| Kind | Where | Note |
|---|---|---|
| Placed and copied | model, then this one | a copy today owns all its settings; `phys` alone follows the model until changed |
| Built in place | kind, then this one | mapped from the lists the generators already have; numbered things (walls, kerbs) must go through `carry.ts` |
| Repeated street things | kind | looked up from type and variant when hit |
| People | Adam | weight from Adam's body; anything missing is added in Adam, never in the game |
| Animals | species | first bodies they have had |
| Vehicles | model, by part | today's values are the defaults, so nothing changes until he changes it |
| Liquids | the liquid | density and thickness |
| Pieces | what they broke from | needs the tag passed on when a piece is made |

### Caps for each preset (the first, second and last rows timed in the playground on 27 Dec 2026 and kept; see the worklog)

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Loose things and pieces moving (128 on all today) | 32 | 64 | 96 | 128 |
| Pieces from one break | 4 | 8 | 14 | 20 |
| Hit voices (as today) | 4 | 6 | 10 | 16 |
| Scrapes and rolls | 1 | 2 | 3 | 4 |
| Others heard walking, besides the player | 0 | 3 | 6 | 10 |
| Live cloth or soft things near the player | 0 | 0 | 2 | 4 |

The table itself is about 4 KB. New recordings: about 160 short ones, about 1.5 MB (estimates).

## Order of work, after his go-ahead

1. `playground/physics.html`, running the real module: every material dropped, hit, dragged, sunk.
2. The table in Rust; a material on every collider; both materials and the energy in the hit event; sounds follow. Known
   obstacles are in report 05, section 9: "has material bytes" means "is a wall", walls are cleared by an exact tag, the event
   record is full, the type numbers clash.
3. The Physics tab, the Materials window, colour by material with missing ones loud, editing several at once.
4. Bodies for what has none; everything breaks by energy.
5. Glass, roofing sheets, gates, container dents, booths that come apart.
6. Grip by ground and rain; footsteps; scrapes and rolls.
7. Spills, drains, tarpaulins, bags.

## His answers (27 Dec 2026)

1. **How far buildings break**: glass, doors, roof sheets, gates and marks; the building stands. Kiosks, booths and container
   shops come apart.
2. **What breaks things**: anything heavy and fast enough near the player: traffic, thrown things, people.
3. **Broken things** come back once he has left the area.
4. **Weights** are real, then adjusted where it plays badly.
5. **Rain and soft ground** change grip, gently, with a slider.
6. **A car hits an animal**: the same rules as people today.
7. **Recordings**: Freesound first, and he records some in Accra.
8. **Cloth and soft things** truly bend on High and Ultra only.
9. **Fire and electricity**: later; a place is kept.
10. **Start**: yes, the three faults first.

## The sounds table

`playground/sounds.html` (27 Dec 2026, his ask): every thing, impact, drop, step and the city's other sounds, what each should be,
what plays now and what is silent. Made from the engine by `tools/sound/table.py`, held to the code by `tools/sound/tablecheck.mjs`.

## Faults

Fixed on 27 Dec 2026 (tests in `wasm/accra-phys/src/faults.rs`):

1. **Bent guard rails** were moved a second time by their bend, up to 0.89 m off the drawn rail; now within 0.04 m. A car at
   80 km/h and 20 degrees leaves at 39 km/h where it left at 31; at 100 and 15 degrees it was stopped dead and now leaves at 70.
2. **A wall breach** was narrower than drawn (3.40 m against 3.62 at 35 km/h); now the same at 35, 45, 60 and 80 km/h.
3. **Type numbers 40 to 44** were used twice; now once each.

Noticed, not fixed: a leaning concrete pole sounds of wood (`src/game/sound.ts:354`); the roadside guard rails the road
maker lays never bend, and stop a car dead at 90 km/h and 30 degrees.
