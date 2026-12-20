# Markets and selling points (19 Dec 2026)

Kobina, 19 Dec 2026: "make the markets and selling points in the city AAA level". Umbrella stands (roasted corn, popcorn,
juice), kiosks (MoCa, the city's mobile money; food), shops filled with goods (provisions, clothes, shoes), roadside and
market sellers (foodstuff, smoked fish, fruit), hawkers (bofrot, nkate cake, water, drinks). Placeable and editable by
hand, Rust/wasm, few triangles, POM, PBR, levels of detail. His models and pictures:
`/Users/kobina/Documents/models and refs` (read only, never written). Findings: `docs/research/markets/README.md`.

Later the same day: every umbrella is the one of his `new_york_hot_dog_cart.glb`, an asset of its own too (for the
beach); the juice stand uses the dispenser of his `espresso_machine__juice_dispenser_low_poly.glb`.

This file is the shared design. One session owns each part; the main session owns the shared base and brings it together.

## What is there today

`pipeline/accra_pipeline/roads.py` 5250-5265 tries a spot every 14 m of a built-up road, its side by a coin toss and its
type by dice: 14,018 kiosks (PROP 15), 18,694 umbrella stalls (16), no container shops (14). Boxes of flat colour, one
level of detail, customers at the kiosks and nobody selling. Ordinary buildings' shopfronts are painted on a flat wall
(`src/render/materials.ts`), the authored ones have a real recess 1.2 m deep with nothing in it. No hawkers.

## The pieces

**A stand is a recipe of shared pieces.** A piece (an umbrella, a table, a basin, a heap of oranges) is made once and
instanced wherever a stand uses it. A stand placed in the city is a record of a few bytes; `wasm/accra-trade` expands it.

Three levels: near (the pieces), mid (the recipe's pieces' mid meshes merged into one mesh by the pack tool, 250 to 500
triangles a stand), far (the recipe's few boxes, 24 triangles at most).

### Who owns what

| Part | Owner | Files it may write |
|---|---|---|
| base | main session | `wasm/accra-trade`, `src/render/trade.ts`, `tools/trade/pack.py`, `tools/trade/common.py`, `tools/trade/umbrella/`, `playground/trade*`, and every shared file (below) |
| stands | session | `tools/trade/stands/`: corn grill, popcorn machine, juice dispenser, their tables, cups, bags |
| market | session | `tools/trade/market/`: produce, smoked fish, foodstuff (gari, rice, beans, pepper), basins, baskets, crates, sacks, tables, sheds |
| booths | session | `tools/trade/booths/`: MoCa booths, food kiosks, provisions kiosks, container shop |
| shops | session | `tools/trade/shops/`, `src/render/shopStock.ts`: goods in shops (provisions, clothes, shoes), the ray-cast room |
| hawkers | session | `tools/trade/hawkers/`: the carried goods; then the sim's hawkers, vendors and customers |
| placement | main session | `pipeline/accra_pipeline/trade.py` |

The shops' room is written as a chunk of its own (`src/render/shopStock.ts`) and looked at in a small page of its own
(`playground/shops.html`); the main session puts it into `materials.ts`.

**Shared files are edited by the main session only**: `src/main.ts`, `src/core/quality.ts`, `src/render/props.ts`,
`src/render/gameProps.ts`, `src/render/materials.ts`, `src/gen/*`, `src/editor/*`, `src/data/worldEdits.ts`,
`tools/build-wasm.mjs`, `ATTRIBUTION.md`. A session that needs a change there writes the exact change in its own worklog
under "For the main session". Exception: *hawkers* owns
`wasm/accra-sim/src/{ped,graph}.rs` and what it must touch in `src/npc`.

Each session keeps its own worklog: `docs/worklog/markets-<part>.md`.

## The format a family hands over

Sources in git: `tools/trade/<family>/` (the scripts and `recipes.json`). Made files, not in git:
`pipeline/cache/trade/<family>/`.

Frame: metres, three.js axes (x right, y up), **the front, where the customer stands, towards -Z**, foot at y 0, centred on
x 0, z 0. Turned, never mirrored.

`pieces.json`: a list of

```json
{ "name": "corn-grill", "near": "corn-grill_near.bin", "mid": "corn-grill_mid.bin",
  "size": [1.34, 0.9, 0.4], "shadow": true, "source": "Roasted Corn 001.zip" }
```

`*.bin`, `TRP1`: the 4 bytes `TRP1`, u32 vertices, u32 indices, float32 positions xyz, normals xyz, uvs (v down the
image), then 8 bytes a vertex, then u32 indices. The 8 bytes:

| byte | |
|---|---|
| 0 | layer, counted in the family from 0 (the pack tool renumbers it) |
| 1 | kind: 0 textured, 1 plain colour, 2 clear (glass, clear plastic: drawn in its own pass), 3 cloth (textured, lit through from behind), 4 textured bed with parallax (a flat top of grain, beans, fish), 5 glows at night (a bulb, a lit panel; its colour) |
| 2 | occlusion, 255 open |
| 3 | gloss, 255 mirror (kinds 1, 2, 5) |
| 4-6 | colour, sRGB (kinds 1, 2, 5; on the textured kinds a tint, 255 none) |
| 7 | paint: 0 its own colour, 1 the stand's colour A, 2 its B, 3 its C |

`layer<k>_albedo.png` 1024 x 1024 RGBA sRGB, alpha the paint mask (painted parts kept as grey detail at linear 0.214, as
`tools/houses/bintex.py`); `layer<k>_normal.png` 512 x 512, RG the normal (OpenGL, y up), **B the height** (255 high, for
kind 4); `layer<k>_orm.png` 512 x 512 occlusion, roughness, metal. 8 px of gutter round every chart.

`tools/trade/common.py` has the writer (`trp1`), the reader of the remesher's `ACM1`, and the checks. Remesh with
Kobina's remesher as the bins do (`tools/houses/binremesh`, built already; `nice -n 19`), triangles, the look baked.

`recipes.json`, in git:

```json
{ "id": "corn", "name": "Roasted corn stand", "icon": "🌽", "tags": "corn maize grill roasted",
  "colours": { "a": ["#c8342c", "#1f5fae"], "b": ["#f2efe6"], "c": [] },
  "pieces": [
    { "piece": "umbrella", "at": [0.2, 0, 0.3], "turn": 0, "scale": 1 },
    { "piece": "corn-cobs", "at": [0, 0.82, -0.1], "stock": 0.3, "jitter": [0.02, 10] },
    { "any": ["stool-blue", "stool-red"], "at": [0.5, 0, 0.6], "chance": 0.8 } ],
  "seller": { "at": [0, 0, 0.7], "pose": "stand" }, "customers": [[-0.3, -0.9], [0.5, -1.0]],
  "solid": [[0, 0.45, 0, 1.4, 0.9, 0.7]],
  "lamp": [0.2, 1.9, 0], "far": [{ "box": [0, 0.45, 0, 1.4, 0.9, 0.7], "colour": "#6b5844" }] }
```

`stock`: drawn only when the stand is at least this full (0..1). `jitter`: metres, degrees. `any`: one by its seed.
`solid`: boxes (middle, size) for collision.

More keys the pack tool takes (19 Dec, all optional). On a piece: `"tilt": [x, z]` degrees, `"scale"` a number or three,
`"paint": { "a": "#hex" or "A", "B", "C" }` (what the piece's own paint slots take: a stool in the stand's B). On a recipe:
`"open": [6, 22]` the hours it trades (each stand opens and shuts up to 40 minutes off them), `"shut": "<recipe id>"` what
stands there out of hours (the same booth with its shutter down; none: nothing stands there), `"level": true` a booth or
kiosk that stands level on its blocks where a table leans with the ground, `"hidden": true` no card in the editor (a shut
form), `"colourNames": ["Canopy", "Table", "Chairs"]` for its Properties. A `far` entry is a box or
`"cone": [x, y, z, radius, height]`, its `colour` "#hex" or "A", "B", "C".

Every recipe is a card in the editor's library by itself (Accra markets, `accra/trade/<id>`), with its colours, its goods
left (when a piece has `stock`), its age and its hours in Properties. The number a recipe has in the table never changes:
a new one goes to the end. Look at one with `node tools/trade/shots.mjs <outdir> <ids>` (ten views) or
`playground/trade.html?show=<ids>` on the `accra-trade` server.

Any family may use any other's pieces by name: the umbrella is `umbrella`
(colours A and B its panels), and its pole stands at the piece's origin.

## Budgets (per stand, High)

| | near | mid | far |
|---|---|---|---|
| a piece | 60 to 900 triangles; a hero piece (popcorn machine, dispenser, grill) 1,500 | 1/6 of near | |
| a stand | 4,000 | 500 | 24 |
| a booth or kiosk with its goods | 5,000 | 600 | 24 |

Heaps are one mesh of a heap with its top layer modelled (an orange: 20 to 32 triangles, a hemisphere; nothing under it),
never loose fruit. A flat bed of grain is one quad with kind 4. Print, lettering and edges are in the texture. Layers: 16
in all: umbrella 1, stands 3, market 4, booths 4, shops 3, hawkers 1.

Presets: Low and Medium draw mid and far only; High near to 28 m, mid to 110 m, far to 280 m; Ultra 45, 170, 400. To be
settled by measuring.

## Shared pieces, by name

One mesh serves every stand. Each is made by the family named here and used by the others by name (a recipe may name a piece
that is not made yet):

| Family | Pieces |
|---|---|
| umbrella (made) | `umbrella`, `umbrella-foot` (a tin of concrete) |
| market | `table` (rough planks, 1.2 x 0.6 x 0.75), `table-small`, `stool` (plastic, paint A), `chair` (plastic, paint A), `tray` (aluminium), `basin` (aluminium), `basin-plastic` (paint A), `basket`, `crate` (slatted), `sack`, `sack-open`, `bucket` (paint A), `olonka`, `tyre-foot` |
| stands | `ice-chest` (paint A), `bottle-row` (kind 2 with the drink's colour), `cup-stack`, `drum-grill`, `coal-pot`, `glass-box` (the showcase: bofrot, nkate cake, pies) |
| booths | `gas-cylinder`, `wok-stove`, `fridge` (glass door, paint A), `water-bags` (a stack of 30-sachet bags), `moca-counter` |
| shops | `shelf-*` (a stocked panel 1.2 x 2.4), `sachet-strips`, `clothes-rail`, `shoe-board`, `mannequin`, `bale` |
| hawkers | `head-ring`, `load-*` (a whole carried load in one mesh: water bottles, sachets, plantain chips, bread, bofrot box, nkate tray) |

The bofrot and nkate cake heaps are the hawkers' family's; a stand that sells them uses them by name.

## What the research settled (docs/research/markets/README.md)

- Small heaps on round aluminium trays, the trays on plastic stools or an upturned basin. Grain in cones above the basin's
  rim with the olonka tin set in it.
- **Smoked fish stands on end or leans out in a ring, like a bouquet**, in a wide basin (his picture and Jamestown).
- Oranges for eating now are peeled of the green skin, pale yellow, in a pyramid.
- Corn on mesh over a half drum, 8 to 15 cobs; roasted plantain with groundnuts on the same grill, at least as common.
- The juice dispenser needs power: it stands against a shop or kiosk. The street form is bottles on ice.
- Every stand belongs to an anchor within 40 m. Like sells beside like.
- **People with sacks on the head are porters (kayayei), at markets, stations and wholesale streets only.** On other roads
  that is wrong, and it goes.
- MoCa: deep teal `#0d5557` all over, lettering cream `#f3ead2`, one simple mark in coral `#ee6a4d`. None of the real
  operators' colours. Kobina may change them: they are the stand's colours A, B, C, not baked in.

## Rules

- Load `perf-gate`, then the skill for the work, before building. Load `look-check` before calling anything done.
- **Nothing generic, nothing cartoon.** Photo or scan textures. Correct to Accra by the research file and his pictures.
- **No real brand**: no MTN, Coca-Cola, Milo, Indomie, Gino, Peak or any other name, logo or pack design that copies one.
  The model keeps its shape and gets an invented label. The telco is MoCa ("mobile cash"), part of Chale City.
- People come from Adam only (CLAUDE.md). Nobody models a person.
- Licences: note every source. CC BY goes to the main session for `ATTRIBUTION.md`. `old_soviet_railway_station_kiosk.glb`
  is CC BY-SA: none of it ships. The zips carry no licence: use them, list them in the worklog, Kobina is being asked.
- **No measuring and no game page in a side session.** Look at pieces in `playground/trade.html` (one small page), or in
  Blender. The main session looks in the game and measures, one job at a time.
- The Mac has 18 GB and 11 cores for everyone: **every heavy command (Blender, the remesher, cargo, basisu) goes through
  `python3 tools/trade/slot.py <command>`**, two at a time on the whole machine; `cargo -j 4`. Stop your own servers when you
  finish.
- See a piece with `tools/trade/render.py` (Blender, noon sun); check the files with `tools/trade/common.py check <family>`.
- Commit nothing. Touch only your own files. Never copy `public/`.

## Log

(19 Dec) The design above. Umbrella and dispenser checked: the umbrella is 60 triangles a canopy with a 300 px picture that
carries hot dog and "Grunch" prints, so the cloth's picture is made again from its clean panels; the dispenser is 1,864
triangles, CC BY 4.0 (Renend Studio), no clear tanks in it, so the tanks are cut to kind 2 with the juice inside.

(19 Dec, later) What is in the game, and where. Nothing below has been measured yet.

- **The city's stands**: `pipeline/accra_pipeline/trade.py` lays them (anchors, street frontage, what is solid) into
  `public/data/v1/stands.bin`, with the trotro stations' records in its tail (162). `wasm/accra-trade` holds, culls and draws them
  (`src/render/trade.ts`); `Quality.trade`. The old kiosks and stalls (road furniture types 14 to 16) are no longer laid.
- **Market sheds**: in markets 45% of the vegetable, fruit and fish runs stand under `market-shed`s at 3 m; elsewhere 18% of
  single ones stand under a tarpaulin. Their goods are the `-bare` recipes (no umbrella, no lamp) that `pack.py` derives.
- **Solid**: a stand is kind STAND 47 in `accra-phys`; a car knocks it. Knocked and closed stands are the same in both cores.
- **Lamps**: up to 96 stands within 90 m give a real light after dark (`set_lamps`).
- **Shops' insides**: `Quality.shopRoom` (0, 0, 2, 2), `src/render/shopStock.ts` in the facades' shader and, since today, in the
  hand-built buildings' glass (`src/gen/hero/build.ts` shopRoomPane, `heroMaterial.ts` gOpen): one quad an opening in place of
  the empty recess, what it sells by the same sum as the city's shops. Glass doors are see-through (`shopGates.ts`).
- **Goods in front of shops**: two open bays in three of the city's shops (gates that do not swing out) put out their own kind's
  goods (`front-*`), kept off porches, other things in the yard and stands in the way.
- **Editor**: stands placed as assets, the city's own picked, changed, deleted (`src/editor/modules/cityStands.tsx`); a
  building's Properties set what its shops sell and how full they are.
- **People**: sellers, customers, hawkers and porters are the simulation's (`wasm/accra-sim`, hawkers session), what they carry and
  the hawkers' stores by the lights are drawn by this core (`src/render/tradeLoads.ts`, `hawker-base`).
- The street signs' "Mobile money" board is "MoCa mobile cash".

(19 Dec, later still) Looked at in the game (Makola, Nima), and what that changed.

- **Placement** (`trade.py`): nothing with a wall or a building between it and its street; a kiosk's opening clear of poles;
  0.7 m beside a kiosk; 0.6 m between an umbrella and a shed's or a sheet's posts, across anchors too; clear of the yards' water
  tanks (`yards.py`'s own spots, read back by `yardplants.read_tanks`) and 0.5 m more off parked cars.
- **Yards keep clear of the stands**: a building-detail job is sent the outlines of the stands in its chunk
  (`Trade.outlines`, `Streaming.standsOf`), and `accra-gen` yard.rs `stands` puts them in the way of porches, carports and
  bins (not of balconies over them). The first building-detail jobs wait for `stands.bin` (8 s at most).
- **Grass** is pressed flat under the stands (`press_boxes`, `grassPress.ts`).
- **Low and Medium drew every picture black**: `trade_small.ktx2` was made by resizing colour and paint mask as one, which
  multiplies the colour by the mask. `pack.py` resizes each channel on its own; each layer's mean is within 0.2 of 255 of the
  full one.
- **Sellers**: a stand in reach has its seller 95 times in 100 (it was 60 to 100 by how busy, and read as abandoned). Until Adam
  has a seated clip, `pack.py` stands a seated seller beside the stool, in the freest place within a step (`seat` keeps the
  stool's place). Traders wear any everyday outfit of those in the window, not only the ones made for a head load (a whole
  market had one red skirt), and three in ten are older.
- The grey post before `container-grace-sons` is its own awning's.

(19 Dec, later again) The people and the shadows.

- **Sellers missing from stands close by**: the room for people at stands (45% of the preset's: 144 on High) was given out in the
  order of the stands' keys over the whole 280 m, sellers and customers together, so near stands went without while far ones
  had a crowd. `accra-trade` gives the list nearest first, and `accra-sim` hawk.rs `spawn_stands` fills in that order: a seller
  each at as many stands as three fifths of the room, customers only with what is left over. Somebody at a stand further out
  than that leaves when nobody sees it (out of view or over 130 m). `hawkcheck` has a market of 400 stands for it: of the 60
  nearest, 59 have somebody after a jump of the camera and 57 after 120 m on foot, at all eight junctions.
- **Shadows of goods a stand does not have** (three side sessions found it): the middle mesh, the only shadow caster, held every
  optional piece whether the stand has it or not. Each such piece now has a slot (1 to 11) over its vertices' kind, the
  instance's fourth number a bit a slot for what this stand is without (`look`), and both the picture's and the shadow's vertex
  shader fold those away. The same gives the middle form the stand's own choice among a group's goods, and its rarer pieces,
  while the mesh stays under 600 triangles. The number is 24 bits: age 6, seed 6, shadow only 1, slots 11.
- Dust from the ground goes lightly on dark goods: charcoal on its sheet was brown.
- Stands keep 6.4 x 3.6 m clear round a parked car (it was 5.8 x 3.2: a car's bonnet stood under a canopy).

(19 Dec, the same evening) Footing, short jumps, lamps.

- **Every open stand has its seller**: one in twenty had none by design, always the same ones, and read as a fault.
- **A jump of 60 m or more** (it was 400) fills the streets and the stands at once (`accra-sim` lib.rs): nothing flies that far
  between two steps, and a short fly-to left the stands round it empty. `hawkcheck` jumps 150 m for it: 60 of the nearest 60.
- **Everybody stands on their own ground**: customers stood at the stand's height, so one on a footway beside a stand on the
  soil was 13 cm in the pavers. `stands.bin` is now "TRD2" with a u16 a stand more (`trade.py` `feet_of`): which customers and
  whether the seller are on another level than the stand, and which customers have no place (an open drain, the road), who
  are left out. `accra-trade` `crowd` adds the ground's slope and gives each their height; `STAND_F` is 23.
- **Stands on a drain's slabs** stood at the soil's height, 12 cm into the slab; they stand on it, whole, or not there.
- **No pole where a stand's seller stands** (half a metre behind it).
- **A roof whose goods are packed away is dark** at night, its bulb too, but for one in five (`dark`, `roofs`): every empty
  shed of a closed market was lit. Below 0, an instance's fourth number says its lamp is out.
- `hitcheck.mjs` drove by the first vehicle in the snapshot, any car of the street's: it goes by the player's own (flag 4).
