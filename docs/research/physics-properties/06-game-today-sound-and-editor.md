# The game today: sound, surfaces and editor data (27 Dec 2026)

A survey of the code, for one way to define what every thing is physically: solid, liquid or soft, how it bends, how it
breaks, what it sounds like. Read from the code and the data files only. Nothing was run, built, heard or timed.
Physics, colliders and breaking are in the companion report. "Not checked" means exactly that.

## In short

1. **No sound is chosen by material.** A hit's sound is picked by the kind of event and by the type of thing, in one
   function (`src/game/sound.ts:280`). A car into a block wall, a zinc fence or another car plays the same crash.
2. **There is no list of physical materials.** There are more than 20 separate lists that say what something looks like
   or is made of (section 2). None carries density, grip, strength or sound.
3. **The material library was designed, not built.** Its proposed record already has a `"surface": "concrete"` field
   meant for sound, grip, footsteps, impact and dust (`docs/research/surfaces-editor/02-material-library.md`, section 8).
   That is the natural hook.
4. **A copy owns its settings.** Only the library model's id is shared. There is nowhere to keep "every bin of this kind
   is like this"; that home has to be made.
5. **Properties edits one thing at a time.** With several picked it shows, and changes, only the first
   (`src/editor/vendor/sculptor/ui/Inspector.tsx:32`).
6. **Street people, traffic cars, animals and loose pieces have no saved identity.** They can take properties only from
   their model or kind.
7. **There are no footsteps, and no scrape, slide or roll sounds.**

## 1. Sound

### 1.1 Five separate sound makers

| What | Where | Made from |
|---|---|---|
| Recorded hits, voices, doors, splashes, and engines | `src/sound/mixer.ts`, `mixer.worklet.ts`, `wasm/accra-audio` | Recordings: `public/data/v1/sound/bank.mp3` (2.05 MB, 32 kHz, mono) and `bank.json`, made by `tools/sound/bank.py` |
| Ambience: wind, rain, surf, traffic, markets, placed sounds | `src/sound/ambience.ts` | Mostly synthesised; flies and bar music (`src/sound/barMusic.ts`) are files |
| The player's tyre screech | `src/game/tyres.ts:382` (`Screech`) | Synthesised: a noise band at 2.4 kHz and a 980 Hz tone |
| A synthesised horn | `src/npc/horn.ts:8` | Two notes. A fallback for street cars' horns when there is no shared sound bus (`src/npc/life.ts:802`) |
| The editor's preview | `src/editor/vendor/sculptor/modules/sound/soundPreview.ts` | Clay's catalogue |

Only the first can play a hit. Workers write into a shared buffer (the "bus") and the mixer reads it
(`src/sound/bus.ts:12-34`).

### 1.2 The recordings and how many of each

Counts read from `bank.json`. Set A and set B are two banks for one kind; the last column is what picks between them.

| Kind | Set A | Set B | What picks the set |
|---|---|---|---|
| crash | 2 light | 2 heavy | strength 0.4 and over (`wasm/accra-audio/src/shot.rs:73`) |
| clang (metal street furniture) | 1 light | 1 heavy | `param` |
| wood | 2 | | |
| glass | 2 | | |
| leaves | 2 | | |
| body (person hit) | 1 | | |
| fall | 2 | | |
| shove (a punch) | 2 | | |
| scuffle / bump | 3, shared | | |
| grunt / gasp | 8, shared | | |
| shout | 16 | 5, a woman's | the speaker |
| argue | 9 | | |
| door | 4 slams | 3 openings | `param` |
| starter | 1 car | 1 diesel | the vehicle |
| horn | 2 | | |
| plop | 3 | | |
| splash | 7 | 5 plunges | `param` |
| flop / cast / snap (fishing) | 4 / 3 / 3 | | |

Loops: car, diesel, van, minibus, lorry, bus and motorbike engines, an air brake, and three for the fishing reel.

**How full it is** (`wasm/accra-audio/src/bank.rs:7-19`, copied at `src/sound/mixer.ts:24`): 110 of 128 clips used, 22
of 24 kinds used. There are only two sets per kind. A bank by material does not fit without raising these limits.

### 1.3 How a hit gets its sound today

The physics sends events of 8 numbers, at most 16 a tick (`wasm/accra-phys/src/layout.rs:119-121`). **No event has a
material in it.** `src/game/sound.ts:280-373` turns each into a sound:

| Event | Sound | How it is picked |
|---|---|---|
| Vehicle hits something (1), `:283-296` | crash; body if a person; wood or fall if the vehicle is a boat | by *what* was hit: world, vehicle, person, loose |
| Guard rail bent (15), `:297-299` | crash | always |
| Person down (2), up (3), `:300-312` | fall, grunt, scuffle | always |
| Street furniture broken (6), `:336-353` | leaves and wood, wood, or clang; glass after 0.7 s if it had a lamp | by a typed-in list of furniture types (`:16-19`) |
| Pole leaning (14), tree struck (8) | wood; leaves | always. A concrete pole that leans also sounds of wood (`:354-356`) |
| Person walked into (10) | bump | always |
| Hands (23), `:375-386` | body, wood, scuffle, clang | by what is held. A gunshot is silent: there is no recording |
| Splash (24), `:223-228` | plop, splash or plunge | by size |
| Vehicle's lamps and glass, `:388-394` | glass | how many broke |

Worth knowing:

- A crash is told whether the world or a vehicle was hit (`:296`), but the mixer ignores it for crashes (`shot.rs:73`,
  and there is no crash case in the pitch rules).
- Falling furniture sounds once, when it breaks. No event was found for it landing or being hit again.
- Walls and jersey barriers cracking (`src/destruct`) make no sound of their own; only the car's crash is heard.
- Physics events with no sound here: 7 (dent), 9 (near miss), 12 (killed), 13 (blood), 16 (damage), 20 and 21 (craft).

### 1.4 Loudness, pitch, limits

- **Too soft to hear:** a speed change under 0.8 m/s, or a second hit by the same vehicle within 0.12 s
  (`sound.ts:286-287`). One crash per 0.15 s within 4 m (`:294`).
- **Strength:** speed change / 12 for a crash (`:288`), / 8 for a person (`:289`); speed / 14, never under 0.35, for
  furniture (`:338`).
- **Loudness:** distance x the kind's level x (0.35 + 0.65 x strength); water 0.05 + 0.95 x strength
  (`shot.rs:113-127`). So the softest hit is still about a third as loud as the hardest.
- **Pitch:** 5% at random (`shot.rs:92`). It does **not** follow how hard the hit was or how heavy the thing is. Only
  splashes go lower when bigger (`shot.rs:101-102`).
- **Distance:** high notes are dulled by the air (`shot.rs:131`); nothing past 250 m (`sound.ts:246`). No echo and no
  muffling by walls (`docs/research/engine-gaps/README.md`, stage 5).

Limits by preset (`src/core/quality.ts:867-888`, values at `:1897`, `:1916`, `:1935`, `:1954`):

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Hit voices at once (`sfxVoices`) | 4 | 6 | 10 | 16 |
| Splashes a second (`splashSounds`) | 6 | 10 | 16 | 24 |
| Engines at once (`engineVoices`) | 3 | 5 | 8 | 12 |
| Engine reach, m (`engineReach`) | 70 | 90 | 120 | 150 |
| Ambience voices (`sounds`) | 4 | 6 | 8 | 12 |

When all voices are busy, the one with the least left to play is cut (`wasm/accra-audio/src/lib.rs:79-96`).

### 1.5 Tyres and footsteps

- **Rolling:** a band of noise under the engine, by speed and vehicle kind (`engine.rs:270-271`, `:304-306`). It does
  not know the ground.
- **Screech:** the player's own tyres only, sliding on a road only (`src/game/tyres.ts:19`). Not in the mixer, so it
  counts against no limit. No sound for sliding on earth, sand or grass.
- **Footsteps: none**, for people or animals, on any ground. The moments a foot lands are already worked out for prints
  (`wasm/accra-touch/src/steps/mod.rs:1`, `wasm/accra-sim/src/touch.rs:2`, `wasm/accra-animals/src/touch.rs:3`), but are
  not sent to the sound.
- **Animals:** no recorded voices or impacts in the bank.

### 1.6 Materials with no sound of their own

| Has something | Has nothing |
|---|---|
| wood, metal furniture (clang), car body (crash), glass, leaves, water, a person's body | concrete, block, render, brick, tile, stone, thatch, bamboo, zinc and roofing sheet, wire mesh, guard rail (borrows the crash), plastic, rubber, cloth, paper, rubbish bags, earth, sand, grass, mud, gravel, tarmac |

### 1.7 The editor's sounds

- The Sounds window lists Clay's 11 synthesised ambiences only (`src/editor/frame/Sounds.tsx:42`,
  `soundCatalogue.ts:97`): wind, rain, thunder, river, waterfall, ocean, birdsong, crickets, traffic, crowd, machinery.
  **The recorded hits cannot be heard or picked in the editor.**
- A placed sound: record `src/editor/modules/sound.tsx:36-44`, pane `src/editor/panels/sound.tsx:43-82`.
- The sound view (⇧L, `src/editor/frame/soundView.ts:5-38`, drawn by `src/editor/modules/soundDomes.ts`) shows reach as
  domes, with mute, solo and a listener to drag. It is the best model for a view of physics.

## 2. Surfaces

### 2.1 What exists

- `src/surface/library.ts:11` is a **concrete** library: 11 layers, loaded on High and Ultra only.
- `src/surface/look.ts:23` has the pattern to copy: a record keeps only what was changed, and the rest comes from that
  kind of object's own default.
- The general library in `docs/research/surfaces-editor` is a proposal; its README says nothing was changed. The
  editor's new frame was built from that research on 26 Dec; the library was not. No single material id exists in code.

### 2.2 Every material-like list found

**Buildings and walls**

| List | Where | Values |
|---|---|---|
| `WALL_MAT` / `WALL_MATS` | `src/gen/wallStyles.ts:14`, `src/data/worldEdits.ts:407` | 0 white panel, 1 cement render, 2 bare block, 3 metal sheet, 4 site hoarding, 5 balustrade, 6 piers and railings, 7 staggered rough render, 8 old render with spikes, 9 jersey barrier, 10 steel guard rail, 11 metal barrier, 12 chain link, 13 welded mesh |
| `WALL_FINISH` | `src/gen/wallStyles.ts:55` | rough 1, old 2, mesh 3, galv 4, paint 5, brick 6, precast 7 |
| `wallMat` | `src/editor/panels/building.tsx:33` | render, block, concrete, glass, metal |
| `roofMat` | `building.tsx:32` | sheet, tile, concrete (a placed building also thatch, `:154`) |
| `RK` / `roofKind` | `src/gen/typology.ts:159`, `building.tsx:29` | zinc, ibr, step, seam, stone, clay, shingle, asbestos, thatch |
| `CLS` | `src/gen/typology.ts:21` | wall, block, glass, metal, gable, parapet, sheet, tile, concrete, underside, fence, trim |
| Openings | `src/gen/openings.ts:56-63` | names of finishes as **colours** (walnut, bronze, silver...), not materials |
| `SHOP_GATES` | `src/data/worldEdits.ts:392` | perforated roller grille, roller shutter, glass doors, steel bar grille, ribbed steel doors |
| `CONC_KINDS` | `src/surface/look.ts:23` | fence, barrier, formwork, precast, panel |

**Models and vehicles**

| List | Where | Values |
|---|---|---|
| `FINISHES` / `FIN` | `src/editor/model/looks.ts:32`, `src/gen/landmark.ts:25` | render, concrete, precast, stone, tile, brick, panel, acp, metal, ribbed, zinc, thatch, bamboo, louvre, glassy, wood, pitch, gravel, soil, turf, lawn, lamp, lit; and glass, clear glass and murals by name |
| `MATERIALS` | `src/render/surfaceMaterial.ts:52` | 26: car, metallic and matte paint, chrome, aluminium, steel, gunmetal, brass, bronze, copper, gold, plastics, powder coat, rubber, carbon fibre, leathers, suede, fabric, wood, tread plate, grille, hammered metal, lit strip, standard |
| `GLASSES` | `surfaceMaterial.ts:85` | 9 glasses |
| `MAT_SLOTS` | `src/npc/vehicleLook.ts:65` | 16 slots a car model, filled from `MATERIALS` |
| `PANEL_KINDS` | `src/editor/carPanels.ts:12` | car panels (values not listed here) |

**Ground, roads, bridges, water**

| List | Where | Values |
|---|---|---|
| `L` (road layers) | `src/gen/roadKinds.ts:5` | asphalt, worn, light, concrete, old concrete, pavers, laterite, gravel, clean concrete, retaining panel, kerb, turf, pitching, rough laterite, tactile, ballast, riprap, timber |
| `ROAD_MATERIALS` | `src/roads/look.ts:10` | asphalt, asphaltWorn, asphaltDusty, concrete, concreteOld, pavers, laterite, gravel |
| `SURFACE_MATS` | `src/data/worldEdits.ts:326` | 11 of the road layers, with grass |
| `PAINT_CLASSES` | `src/gen/groundPaint.ts:9` | laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete; 9 is water |
| `LOOK_CLASSES` | `src/gen/groundPaint.ts:26` | wet, leaves, dust, bumps |
| `SAND_KINDS` | `src/shore/settings.ts:76` | trodden, loose, rippled, crusted, damp, wash, wrack, shells, stained |
| Bridges | `src/bridges/types.ts:89`, `:102`, `:131` | rails: fshape, parapet, wbeam, wall, none. Walls: panel, concrete, riprap, grass, earth, pitching. Decks: box, girders, slab |
| `STONE_KINDS` | `src/surface/stone.ts:52` | pitch, riprap |
| `FOOTWAY_MATERIALS`, `SURFACES` | `src/roads/sides.ts:29`, `src/roads/ways.ts:26` | values not listed here |

**Things, people, plants**

| List | Where | Values |
|---|---|---|
| `PROP` | `src/render/props.ts:23` | 43 types of street furniture and building parts (a type, not a material) |
| `POLE_KINDS` | `src/data/powerLines.ts:22` | wood, concrete, city, pylon |
| `DRAIN_KINDS` | `src/data/worldEdits.ts:419` | u, v, storm, closed |
| `HELD` | `src/game/shared.ts:123` | none, phone, wood, baton, pistol, rifle |
| `GARMENT` | `src/npc/clothLook.ts:28` | garment kinds (values not listed) |
| Adam's cloth | `src/human/wardrobe/bespoke/cloth.ts:31`, `parts.ts:41`, `:331` | how cloth hangs (weight, stiffness, friction), thickness, and parts: main, rigid button, rigid metal, metal, satin metal. **The only real physical numbers in any of these lists** |
| Plants | `src/veg/shrubs.ts:16`, `src/veg/eden.gen.ts:205`, `src/veg/fallen.ts:11`, `src/grass/settings.ts:115` | species. A tree model has a bark number (`eden.gen.ts:83`): a picture, not a kind of wood |

### 2.3 What the ground tells the physics and the tyres

- The physics knows one thing: road or soft, in 2 m cells (`wasm/accra-phys/src/surface.rs:1-20`).
- The page knows more. `soilAt` (`src/main.ts:1121-1135`) gives how dusty and how wet the ground is, from the 10 m
  ground classes, the painted look and the rain, in constant time. Tyre tracks, dust and mud use it
  (`src/game/tyres.ts:13`). It is the nearest thing today to a physical table by ground kind, and it is on the page, not
  in the physics.

### 2.4 A suggestion

One short list of physical materials (about 25 to 30), and one mapping table from each list above to it. The looks stay
as they are; each only gains a "this is physically X". `FINISHES` is the closest in shape to that list: it already
covers walls, roofs, wood, metal, earth and grass. It lacks asphalt, sand, mud, plastic, rubber, cloth, flesh, leaves
and water.

## 3. Entity data

### 3.1 The file

`public/edits/world.json`, 3.47 MB, type `WorldEditsData` (`src/data/worldEdits.ts:654`). Keys in it now:

| Key | Records | One record, trimmed |
|---|---|---|
| settings | 5 | `cars`, `sea`, `sky`, `hero`, `sun` |
| blocks | 229 | per city block: walls, plants, kerbs, surfaces, drains, gates, markings, buildings, furniture, drops |
| bridges | 709 | `{id:"city-1444277566", name, nodes:[{x,y,z,...}], settings, road, ways, walls}` |
| assets | 70 | `{id:"ad-n4-1", asset:"accra/ads/lightbox", x, y, dz, turn, scale, name, ad:{pics}}` (18 adverts, 52 masts) |
| drains | 32 | `{id, pts, kind:"v", w, d, h, stone, litter}` |
| boards | 23 | `"102665939:2:b": {x, y, hd}` |
| grass | 13 settings | the city's grass |
| grassPatches | 12 | not sampled |
| hedges | 6 | not sampled |
| powerLines | 5 | `{id, x, y, turn, poles, height, pts, pole:"wood", arrange, wires, lamps}` |
| heads | 5 | `"102665939:7": {hidden:true}` |
| bins | 3 | `"41:-4224.31,-686.81": {waste:{trash:true}}` |
| landmarks, waterFeatures | 2 each | not sampled |
| roads, fuel, sculpt, vegAreas, paint, cityWater | 1 each | fuel is keyed by its map id, `n6314366981` |

In blocks: a building `"ob@-8621.2,-228.9": {dx, dy, turn}`; a wall edit `"247": {hidden:true}`; a drawn wall
`{id:"wall_carried_22_19_297", pts, h:2, mat:1, name}`; a plant `{id:"3098,2482", x, y, sp, k, w, h, tone}`; a drawn
surface `{id, rings, mat, name}`. The type allows more keys that the file does not hold now (lights, tunnels, poles, flags,
signs, stands, sounds, fx and others).

Totals inside blocks: 225 wall edits and 124 drawn walls; 102 buildings; 107 drain edits; 82 surface edits and 98 drawn;
109 kerb edits and 26 drawn; 43 marking edits and 15 drawn; 29 gate edits and 3 drawn.

### 3.2 How safe each id is

| Kind of id | Things | Safe to hang properties on? |
|---|---|---|
| Its own id | anything placed or drawn, bridges (`city-<map id>`), landmarks, fuel stations | Yes |
| Building id | buildings | Yes |
| By position | bins (`type:x,y`), stands (`recipe:x,y`), plants (`qx,qy`) | Until the source data moves it |
| **By number in the road or wall data** | city walls, kerbs, drains, surfaces, markings, gates, street furniture (`src/data/worldEdits.ts:252`) | Only through the carry step: a road bake renumbers them and `src/editor/carry.ts` moves the edits over (`src/editor/bake.ts:16-26`). **A new field must be carried too; how carry treats unknown fields was not checked** |
| By model | cars: `settings.cars` keyed `<model>:<letter>` (`src/npc/carEdits.ts:81`) | For the model, never for one car |

### 3.3 Copies and instances

- Duplicate makes a full copy with a new id, "Copy" in its name, 4 m away
  (`src/editor/vendor/sculptor/state/store.ts:317-355`). **A copy owns its settings**; changing one does not change the
  other. They share only the library model's id.
- Can be copied: placed assets, sounds, poles, flags, signs, lights, effects, text, tunnels, dropped kerbs, bridges,
  rivers, water features, hedges, power lines, and *placed* buildings (`src/editor/modules/buildings.tsx:387`).
- Cannot: city buildings, landmarks (`landmarks.tsx:112`), fuel stations (`:337`), grass, sculpting, paint.
- A placed asset (`AssetPlace`, `src/data/worldEdits.ts:125`) already has optional parts for one kind of thing (`ad`,
  `waste`, `mast`, `trade`, `boat`), each holding "only what is not as it comes". **An optional `phys` part fits this
  exactly.**

### 3.4 Where a kind's own default could live

| Kind | Its library today | Holds | Physical data now |
|---|---|---|---|
| Assets | `assetStore`, `KIT_DEFS` (`src/editor/modules/placedAssets.tsx:72`) | id, name, category, icon, tags, model | none here |
| Hand-made models | `src/editor/model` | parts, each named by its finish (`op_zinc_a5bfcb_r55`) | none; **the finish is known per part**, so a material can be worked out |
| Traffic cars | `public/data/v1/npc/vehicles.json`, 44 models | size, wheels, cabin, lamps, material slots | size and wheels; mass is the physics report's |
| Cars to place | `cars.json` (`src/editor/carLibrary.ts:22`) | title, make, role, size, levels, credits | size; `weight` is how common it is in traffic, **not kilograms** (`tools/models/publish.py:25`) |
| Animals | `public/data/v1/animals/animals.json`, 25 models | kind, coat, plan, bones, belly, size | size only |
| People (Adam) | `src/human/archetypes.ts:13` | sex, age band, shape, height and build | build; no mass field. Its `weight` is a share of the population |

`src/editor/frame/kinds.ts:27-42` is a list of tool variants (deck types, building types), not of entity kinds.

## 4. The editor

### 4.1 How it works

- **A pane is a list.** `(e) => Items` returns sliders, switches, choices, colours, buttons, notes and tabs
  (`src/editor/ui/panel/items.ts:79-101`). It is attached by module id in `PANES` (`src/editor/panels/index.ts:59-126`).
- **Tabs** (`items.ts:62-67`) are used by buildings (`panels/building.tsx:81`, `:185`) and footbridges
  (`panels/structures.tsx:50`).
- **A dock tab across kinds exists:** Materials (`src/editor/panels/materials.tsx:17-24`), registered at
  `src/editor/vendor/sculptor/ui/dockTabs.ts:44`. A table by module id gives its items; the same settings also show in
  Properties.
- **Several picked:** the head says "3 picked, Showing X" (`src/editor/frame/Picked.tsx:36-37`), and only show, hide,
  lock and fly act on all. **Mixed values across entities do not exist.** A `mixed` state exists on switches alone
  (`items.ts:47`), used inside one road.
- **Inherited values:** left empty means "as generated"; a set value shows " •"; a button puts it back
  (`panels/building.tsx:57-58`). Grass goes one step further: city settings, then a patch's own. There is no general
  "kind's default, then this one's change".
- **Live or bake:** nearly everything shows at once. The exceptions are road edits (a bake), and cars' parts and wheels
  (a pack, about 12 s, and a reload) (`docs/editor/03-properties.md:104-112`). Physical properties need neither, if the
  game worker is told of a change. That message does not exist yet.
- **Save** writes the whole file through `/__world`; a body over 8 MB is refused (`tools/vite.world.ts:680-697`). The
  file is 3.47 MB, so store differences only, never a full record per wall.
- The shipped game has no editor and only reads these files.

### 4.2 Seeing it

- No view of colliders exists. `docs/game/plan.md:71` lists it as not done, and `docs/research/engine-gaps/README.md`
  says the same.
- Debug sections are added with `addDebugSection` (`src/editor/extensions.ts:56`).
- **Try-out page:** `playground/crash.html` (cars into cars, walls and motorbikes; `src/playground/subjects.ts:157`), on
  the flat ground of `src/playground/arena.ts`. It drives the real game worker. In `src/playground`, only the shore page
  was seen to start the sound mixer (`shoreLife.ts:93`), so hits on the crash page are probably silent until that is added.

### 4.3 Where Physics should go

1. **One builder, `physicsItems(e)`**, shown as a dock tab beside Materials, using its table by module id. It covers every
   kind at once, and can say "nothing to set here" where that is true.
2. **The best single pane to extend first is the placed asset's** (`src/editor/panels/asset.tsx:23`): it already covers
   furniture, cars, boats, masts, bins and stands, and already adds a section per kind. Then a tab in the building's.
3. **The library window:** `Browser` (`src/editor/frame/Browser.tsx:99`) with items shaped as in
   `src/editor/frame/browse.ts:9-28`, as Assets and Sounds use it. It needs a third id beside `'assets' | 'sound'`
   (`src/editor/frame/prefs.ts:8`). The preview can hit, scrape and break the picked material aloud.
4. **Several picked** needs building first: read a value from all, show Mixed, write to all as one undo step.
   `updateEntities` exists (used at `Picked.tsx:30`), but it sets the same fields on all; merging into each one's `data`
   has to be added.

## 5. Gaps

### 5.1 Nothing to hang a property on

| Thing | What it has | What can carry its properties |
|---|---|---|
| One street car, one street person, one animal, bird or fish | a slot in a simulation, gone when it leaves | its model, archetype or species |
| Broken pieces, ragdolls, dropped things | made as they are needed | what they came from |
| Doors, window glass, roof parts, balconies, tanks, AC units | part of the building's record, no id | the building, by part name |
| Grass, litter, fallen leaves | an area or a rule | the kind |
| City trees | a position and a species | the species |
| Water | a body has settings | the body; no density or thickness field was found, not checked in full |
| A landmark's parts | a finish per part | the finish |

### 5.2 No Properties pane in `PANES`

Tunnels, street paths, city layers, and the modules for people's faces, hair, clothing and rig. Several have windows of
their own. Whether tunnels get a pane from Clay's own module was not checked.

### 5.3 To settle in the design

1. A type-level home for defaults (kind, then model, then this one). It does not exist for anything but cars and grass.
2. A material in the physics' hit event: both sides, and how hard. Without it no sound can follow the material.
3. The sound bank's limits: 128 clips, 24 kinds, two sets.
4. Sounds that go on while two things touch (scrape, slide, roll). The bus has the shape for it in the fishing reel's
   running sounds (`src/sound/bus.ts:34`), but nothing for contacts.
5. Things numbered by the road and wall data must keep their properties through a bake.
6. Editing several things at once.

## Not checked

How anything sounds; frame cost; how `carry.ts` treats new fields; the meaning of `soft` in the
sand kinds; every value of the lists marked "not listed"; whether any landing or second-hit event exists for loose
things beyond event 1 (the physics report should say).
