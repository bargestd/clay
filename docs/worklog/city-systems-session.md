# The city's systems in any project, as packs

From 31 Dec 2026. The larger systems made for the city (sky, water, plants, cars, people), each a pack that a project turns on in Settings, Packs. A pack that is off
is not fetched, and is not in an exported game.

## How a pack is put together

| What | Where |
|---|---|
| Its name, and whether a project has it on (`packs` in `clay.project.json`) | `src/data/packs.ts` |
| What it draws, for the editor and an exported game alike, fetched only where it is on | `src/player/packs/<id>.ts`, and its line in `index.ts` there |
| Its rows, tools and panes: the city's own modules | `src/editor/blank/packs.ts` |
| The switch | `src/editor/project/packs.tsx`; `POST /__projects/<id>/packs` on both servers |
| What of the player's code only packs need (`packs.json`, worked out as it is built) | `tools/vite.player.config.ts` |
| What an export takes: a pack that is on and used, its code and its files of `public/` | `PACKS` in `wasm/clay-host/src/export.rs` |
| The check, the whole way for each pack | `tools/host/packscheck.mjs` (`npm run check -- packs`) |

A new pack is a line or a file in each of these.

## Sky and weather (31 Dec 2026)

**Works**: clouds, sun, moon, stars, backdrop, rain, storm, dust, overcast, wind and lightning, set in the rows, saved, opened again, exported. High and Ultra have the volumetric sky and
the cascaded shadows; Low and Medium the plain dome with the weather. The floor gets wet.

**Reused, as it is**: `src/render/lighting`, `src/sky`, `weather.ts`, `rainWet.ts`, `poolMirror.ts`, `viewCull`, `src/core/scene`, and the rows of `src/editor/panels/sky.tsx`. What the rows do moved out of
the editor into `src/render/skyLook.ts`, unchanged, so that a game without an editor does the same. New: `src/player/packs/sky.ts`, which drives them in the order `src/main.ts` does, and
one draw of haze below the horizon (the city has land there; a project has a floor that ends).

**Cost** (exported game, 1920x1080, uncapped, one pixel read back a frame, median of 240 frames x 2, off and on turn about, M3 Pro, machine not idle: load 8 to 9):

| | off | on | on, in rain |
|---|---|---|---|
| Low | 2.8 ms | 2.4 | 3.5 |
| Medium | 1.9 | 2.0 | 2.6 |
| High | 2.9 | 4.8 | 5.1 |
| Ultra | 2.0 | 6.6 | 6.4 |

Off and on differ by less than the noise on Low and Medium when dry. No new `Quality` field: `light`, `sky`, `skyScale`, `rain`, `rainLook`, `rainWet` hold it. Not measured: other hardware, a full scene.

**Looked at**: 13 views on High, 5 to 6 on each other preset, a lamp at night on High and Low, and the city on High with the same settings.

**Open**
- (done 1 Jan 2027, at Kobina's word) Midday rain on High and Ultra had a nearly black sky, in the city too: its look `stormyEvening` is authored with the sun below
  the horizon. `applySun` (`src/sky/volumetricSky.ts`) brings such a look's sun and cloud light up with the sun, full at 42 degrees; at dusk and at night it is as it was.
- The sun's shadow has a toothed edge within 3 m on High and Ultra (the first cascade's own fineness).
- With the pack on, a change by somebody else in a shared project is seen when the project is opened again.

TypeScript left: calls to three.js and the browser, and settings; nothing in it loops over things.

## Water (31 Dec 2026)

**Works**: lakes drawn round their shore, rivers along a line, fountains and ponds, a sea round the floor; each with its rows and settings, saved, opened again, exported. High and Ultra have
the simulated rivers, fountains and (where the browser has WebGPU) sea; Low and Medium have still water in the same places and colours. A kind of water a world has none of is not fetched.

**Reused, as it is**: the river tool and the fountains (`src/render/fountain`), gpuocean (`src/render/gpuocean`), `plainSea.ts`, the post chain, and the city's rows for rivers and water
features. What tied them to the city is now handed in: the ground's height, the sea's height at a river's mouth, the cut in the ground (`src/render/riverCut.ts`, moved out of the terrain),
the foam's folder. **New**, as nothing we had lets a lake into a flat floor: its bed, hole and sheet in Rust (`wasm/accra-ground/src/pond.rs`), a still water shader
(`src/render/water/still.ts`; the city's plain water reads its terrain and depth maps), and three foam plates made by our own script (`tools/water/foam_plates.py`, `public/water/own`):
nobody knows the licence of the photographs in `public/water`, so those stay with the city.

**Cost** (exported game, 1920x1080, uncapped, one pixel read back a frame, 240 frames x 2, the slower of the two, M3 Pro; other sessions running, load 7 to 20):

| | off | a lake, a river and a fountain | beside the sea |
|---|---|---|---|
| Low | 2.5 ms | 3.4 | 2.5 |
| Medium | 2.6 | 3.6 | 3.6 |
| High | 2.5 | 7.2 | 7.7 |
| Ultra | 5.2 | 8.0 | 10.2 |

High is a little over its 7 ms, in a nearly empty scene; the river and the sea are the cost, as in the city. The sea took 12.8 ms at first: `surf` (breakers and the wash on a beach) is now left out
of it on every preset, as a project's sea has no beach, and held beside the other it looks as good. With the sea out of view High took 5.9 against 4.1, machine busy. No new `Quality` field: `fountains`,
`ocean`, `oceanScale`, `waterEnv`, `seaLod`, `seaPlain` hold it. Not measured: other hardware, a full scene.

**Looked at**: every kind from above, all round, close and at the water's edge, on the four presets with the sky and on Low and High without; the panes; the exported game. The city, with these files and
with those before them: ten views on High (streets, a fountain, the air, Labadi's sea near, far and from above), the same but for what moves.

**Open**
- There is no beach: the floor stands in the sea as a quay does. A shore needs ground that is not flat.
- Low and Medium: the water does not flow and fountains have no jets.
- No plants, fish or rubbish in a project's rivers: their models are the city's.
- A river's banks are grass green whatever colour the floor is, and at High its water shows faint dashed rectangles from some sides (in the fountain project's own code).
- With the pack on, a change by somebody else in a shared project is seen when the project is opened again.

TypeScript left: calls to three.js and the browser, settings, and short loops when something is edited (the quay's walls, the sea's 512 x 512 bed); none in a frame.

## Trees and plants (31 Dec 2026)

**Works**: the ready trees (fourteen and two palms) and 30 shrubs placed one by one or painted; each plant's kind, tone, size, crown and facing changed in its pane; trees of the project's own, made with Eden Tree's
settings from the scene list ("My trees") or from any ready one ("Make my own from it"), grown again in about 12 ms at every change and shown on every plant of that tree. Saved in the project's `world.json`
(a tree of one's own is its settings, not a model), opened again, exported. None of the city's `v_*.bin` is read. An exported game with plants carries 14 MB more; one with none carries nothing of it.

**Reused, as it is**: `src/render/vegetation.ts` (levels, wind, shadows, culling, far pictures), the dealer in `wasm/accra-veg`, Eden Tree (`wasm/accra-trees`), `eden.bin`, `shrubs.bin`, and the city's plant tool,
brush and pane (`src/editor/ext/plants`, `src/editor/panels/plant.tsx`). What tied them to the city is handed in: the pictures' folder and far-picture table, the ground's height, the kinds offered, and rows for trees that are not
in `eden.bin`. **New**: `src/player/packs/plants.ts` and its worker; `grow_eden` in Rust, which grows a tree, cuts its leaf cards and makes its shadow shape and far levels as `tools/veg/treebake.mjs` does; the panes for one's own trees.
A tree of one's own borrows the far picture of the ready one it is nearest to.

**Licences**: the pictures are a copy of the game's with everything taken out that nobody cleared (`tools/veg/ownpack.py` → `public/veg/own`): coloured-leaf trees, flower heads, the orange, bananas, the coconut's second bark.
What is left is CC BY 4.0, MIT or CC0; `CREDITS.md` goes out with every game that has them.

**Cost** (exported game, 1920x1080, uncapped, one pixel read back a frame, 240 frames x 2, M3 Pro, other sessions running, load 5 to 9; the spread is about 1 ms):

| | off | 40 trees | 1,200 trees in view | the same, looking away |
|---|---|---|---|---|
| Low | 3.0 ms | 2.1 | 3.2 | 3.1 |
| Medium | 3.0 | 2.5 | 5.3 | 3.2 |
| High | 3.8 | 4.3 | 6.7 | 2.7 |
| Ultra | 2.2 | 4.0 | 8.0 | 2.1 |
| High, with the sky | 7.0 | 7.9 | 9.8 | 6.9 |
| Ultra, with the sky | 8.9 | 10.3 | 14.2 | 9.0 |

On High a wood of 1,200 with the full sky is over the 7 ms gate and inside a 60 Hz frame. No new `Quality` field: the city's plant fields hold it. Not measured: other hardware.

**Looked at**: all kinds on the four presets, with and without the sky: from above, all round, close, under the crowns, bark, far; a wood of 1,200 straight down from 25, 60 and 150 m and slantwise from 30 m (no repeat seen);
the panes; the exported game. The city, with these files and with those before them: eight views on High, the same but for wind, clouds and trains. The dealing of the city's 5.7 million plants: 0 differ.

**Open**
- (done 1 Jan 2027, at Kobina's word) Low drew trees as round crowns on a stick, in the city too. They are the far trees' pictures now (`vegImpostor: 2`, the lean own set,
  `VegetationField.pictures`, `IMP_NEAR` in `treeImpostor.ts`); a kind with no picture takes the nearest shape's, a tree of somebody's own the ready one's it came from.
  Uncapped interval, balls to pictures, median of 3 or 4 x 240 frames in turns, M3 Pro, a phone's 1082 x 2402, Low (`tools/veg/lowpics.mjs`, run twice): street 2.05 to 2.10 ms,
  airport-res-eye 2.25 to 2.34, achimota-air 2.70 to 2.68, achimota-eye (crowns over the lens, the worst) 2.32 to 2.53, 2.21 to 2.71 in the first run.
  Download 4 MB, 8 MB on the card. Left: soft and blotchy within about 10 m (64 px a view), a view from right under a crown is one from the side, bright
  flowering crowns are flat in colour close by. Not measured: a real phone, the bench flight.
- Shadows near a low tree show its simple shadow shape, as in the city; shrubs throw none.
- Ash is in its yellow autumn leaves: the only picture we have of it.
- The first plants show 3 to 6 s after a project is opened on High (unpacking the pictures), 0.4 s on Low.
- No fallen leaves, hedges, grass or planted areas in a project.
- With the pack on, a change by somebody else in a shared project is seen when the project is opened again.

TypeScript left: calls to three.js and the browser, settings, and the short loops that hand rows to Rust when something is edited; none in a frame.

## Cars (1 Jan 2027)

**Works**: six vehicles to place (saloon, hatchback, SUV, pickup, minibus, motorbike), each turned, moved, painted, its lamps lit; roads drawn as paths, one way or both, with lanes, width and a speed; traffic that
fills them, keeps its lanes, gives way where roads cross, turns at corners and goes round a car parked in the road; how full the roads are and how common each vehicle is. Saved in `world.json` (`cars`, `paths`,
`settings.traffic`), opened again, exported. Roads may cross, meet or close on themselves: they are cut and joined when they are laid.

**Does not, yet**
- **The car editor cannot be opened from a project**: it makes its models through the development server's packer, which a shipped Clay does not have, and another session is changing it now. So no cars of one's own; only the paint is.
- Nobody is seen at the wheel; the motorbike is placed only, with no rider. Traffic drives on the right. The player cannot drive one. No horns or engine sounds.
- On Low a lamp lights no ground.

**Reused, as it is**: `src/npc/life.ts` and all it draws with, the simulation (`wasm/accra-sim`) in its worker, the road edits that lay paths into the lane graph (`edits.rs`), the path tools, and the city's own six built
models. **New**: `wasm/accra-sim/src/own.rs` (parked cars, the traffic of a project, cutting roads where they cross), `src/player/packs/cars.ts`, the rows and panes (`src/editor/modules/ownCars.tsx`, `src/editor/panels/ownCars.tsx`).
Cars from outside were looked at and left out: their makers allow use in our game, not all of them passing on. The number plates are new: the city's picture has a police crest, a flag and pictures nobody cleared.

**In the city nothing changed**: `own.rs` is used only when a project asks. `trafficcheck` at two places gives the same numbers from the code before and after.
Found on the way: on a small network, cars at a crossing could wait for each other for ever. It is put right for projects only; the city may have it too.

**Cost** (exported game, 1920x1080, uncapped, one pixel read back a frame, 240 frames x 2, M3 Pro, other sessions open, load about 6; the spread is 1 to 2 ms, so a figure below "off" is noise):

| | off | on, nothing placed | 30 parked | 30 parked and 14 roads of traffic | the same, looking away |
|---|---|---|---|---|---|
| Low | 3.5 ms | 3.1 | 3.3 | 3.5 | 2.7 |
| Medium | 2.5 | 2.3 | 3.0 | 2.6 | 2.2 |
| High | 2.1 | 2.3 | 3.6 | 4.8 | 4.6 |
| Ultra | 6.7 | 4.0 | 4.8 | 5.1 | 2.3 |

120 vehicles out on Low, 220 on Medium, 247 on High and Ultra, in 6, 16 and 26 draws; the simulation's step is 0.3 to 0.6 ms in its worker, the page's part under 0.01 ms. With nothing placed neither the worker nor the models are fetched. Capped by the
city's own field (`Quality.traffic`: 120, 220, 380, 600), so no new one. Download: 0.9 MB of models, 0.9 MB of wasm. Not measured: other hardware.

**Looked at**: all six on the four presets from the front, back, sides, close, above and wheel height; the roads from straight above, slantwise and at eye level, by day, and by night on Low and High; the panes; the exported game.

### The roads' surface (1 Jan 2027)

**Works**: a road drawn in a project has asphalt (or another of the city's surfaces), kerbs, footways, lines, grates and manholes, and proper junctions: the kerb turns the corner at a radius of its own, the lines stop, the side road
gets its stop bar. Properties has Road (width, speed, corners), Surface, Markings (middle line, edge lines, paint) and Sides (kerb, footway, paving, each side its own). Saved with the road in `world.json`
(`paths.added[]`: `look`, `sides`, `lines`, `corner`, each only where something is set), opened again, exported. Tried on `playground/roads.html`; the check: `node tools/host/packscheck.mjs --only=cars`.

**Reused**: the city's road mesher (`src/roads/cityMesh.ts`, `sideMeshes.ts`, `drawn.ts`), its materials, paint, decals and settings panes, made to take what they need instead of asking the city for it. **New**: `wasm/clay-roads`
(the rounded line, where roads meet, the corners and the ground between them: the traffic drives by the same, `own.rs`), `src/roads/own/` and its worker, `src/editor/panels/ownRoad.ts` and `sideItems.tsx`.
In a project the concrete and paving are without the city's laterite, damp and patches (`PLACE_CLEAN` in `roadMaterial.ts`, never set in the city).

**The city is the same**: its road builder gives the same bytes before and after in six cases. Its shader is the same text once its switches are read. Not flown through again.

**TypeScript left**: `src/roads/own/lay.ts` and the mesher it calls. It is the city's own; a second one in Rust would be a copy. It runs in a worker, when a road changes: 11 to 56 ms for up to seven streets.

Perf: the roads' surface
Scales with: the length of road drawn in the project (11,857 triangles for the playground's streets), in 5 draws whatever their number; nothing when no road is drawn.
Frame, without -> with (the playground's streets, 1920x1080, uncapped, one pixel read back a frame, the fastest tenth of 50 frames, the middle of 6 rounds taken in turns, M3 Pro, other sessions busy, load 19 to 37):

| | eye level | over a junction | looking away |
|---|---|---|---|
| Low | 3.2 -> 4.5 ms (+1.3) | 3.2 -> 4.8 (+1.6) | +0.2 |
| Medium | 3.1 -> 4.4 (+1.3) | 3.0 -> 4.6 (+1.7) | +0.6 |
| High | 3.0 -> 4.6 (+1.8) | 3.0 -> 5.2 (+2.1) | +0.3 |
| Ultra | 1.8 -> 3.4 (+1.5) | 2.1 -> 4.3 (+2.3) | +0.2 |

Main thread: under 0.001 ms a frame. Download, only with a road: 5.9 MB of textures, 13.4 on Ultra; an export carries both, 15.6 MB. Fields: the city's own (`drawnRoads` 1, 2, 2, 2; `roadWear` 0, 0, 1, 2; `groundDetail` 0, 1, 2, 2).
Not measured: other hardware, a quiet machine, a project with kilometres of road, the city's benchmark flight.

**Does not, yet**
- Two junctions nearer than about 10 m run into each other. The inside of a very tight bend folds.
- On High and Ultra the worn lanes stop in a faint straight edge where a junction's surface begins.
- The paths people walk are not joined to the roads: no crossings, and people do not step up onto a footway.
- **Now and then a car clips the corner of one parked in the road** (by 0.2 to 0.4 m; `owncheck`, which fails on it in its first case now, and did before in 2 of 6 others): a long one swings its tail back too soon after going round.
  The rule is the city's too (`veh.rs`, `game.rs game_round`), so it is left as it was.
  **Put off by Kobina, 1 Jan 2027: to be fixed once everything has moved to the new editor.** Start there: when `game_round` says it is past, the tail of a 5.3 m pickup is still beside the parked car. Show it with
  `owncheck` (12 a km at y -1.5, and 30 at 1.5), then run `trafficcheck` before and after, as the city's traffic changes with it.

## People (1 Jan 2027)

**Works**: people to place (a woman, a man, an older woman, an older man; standing, sitting or dancing), each turned and moved, told apart by skin, face, hair and clothes; paths drawn for people to walk, with a width, how
many are on them, and whether they close on themselves: they keep to their side, out and back, step round each other and go on where two paths cross; characters of one's own, made in Adam's window, which opens in a project,
kept in the project's `world.json` (`settings.humans`) and then placed like the others. Saved (`people`, `walks`), opened again, exported. The check: `node tools/host/packscheck.mjs --only=people`.

**Does not, yet**
- **The people's files are not in the repository** (`public/people/own`, 126 MB, git-ignored; `node tools/human/ownpack.mjs` makes them from Adam's packs on this machine). Without them the pack says so, and the check
  skips it. Adam's packs have not been published, and putting them in a public repository is Kobina's call. `public/people/own/CREDITS.md` names every source: all CC0, MIT, Apache 2.0, CC BY 4.0 or CMU's.
- An exported game with one person in it carries all 126 MB.
- Adults only. No children, jewellery or uniforms, and two kinds of shoe. In a project Adam's Levels, Make, Import, Jewellery and Uniforms are left out: they need this repository's own tools.
- The first people show some seconds after a project is opened, made one after another: 33 took 9 to 12 s on High here.
- Walkers do not stop for cars, nor cars for them; they do not go round trees, walls or water; they do not talk, run or look at the player.
- A character keeps the body and clothes Adam gives it; what each person placed wears is not set one by one.

**Reused, as it is**: Adam (`src/human`: `HumanKit`, its rig, its clothes' material, its hair, its levels), its window (`src/editor/human`), its module for a project's characters, the path tools, and the bar's baked motions.
**The thin wrapper round Adam** (the rule in `CLAUDE.md`): `src/player/packs/people.ts` asks `HumanKit` for people, says where they stand and which clip plays, and keeps the nearest within the preset's numbers. It has nothing of a
person's look. `src/human/roots.ts` says where Adam's files are fetched from; in the city the addresses are what they were. `src/human/pack.ts` asks a second time, past the browser's store, when a file could not be kept there:
four workers asking for the 27 MB of shapes at once failed in a private window, and nobody came.
**New**: `wasm/accra-crowd/src/paths.rs` (walking the paths: where each is, who waits, who steps aside; the city's `crowd` walks its own lane graph, which a project does not have), the rows and panes
(`src/editor/modules/ownPeople.tsx`, `src/editor/panels/ownPeople.tsx`), `tools/human/ownpack.mjs`, and seven motions that may be passed on with a game (CMU, Microsoft Rocketbox) in place of the city's Mixamo ones.

**Found on the way and put right**: walkers stood still for ever once the motion's own travel drove them, as it says 0 for the first frames and they took that for being held up. A test now covers it.

**Cost** (exported game with people alone in it, 33 there, 1920x1080, uncapped, one pixel read back a frame, 240 frames x 2, M3 Pro). **Rough**: another session ran its own browsers meanwhile (load 5 to 15). To be taken
again on a quiet machine before anybody relies on it:

| | made at most, how near | made, in view | off | on | draws | triangles |
|---|---|---|---|---|---|---|
| Low | 12, 60 m | 12, 8 to 10 | 2.6 ms | 4.8 | 10 to 103 | 107,000 |
| Medium | 24, 90 m | 24, 15 | 3.8 | 7.5 | 10 to 142 | 122,000 |
| High | 40, 130 m | 33, 21 | 2.4 | no figure that can be trusted (5.4 to 10.6) | 10 to 179 | 137,000 |
| Ultra | 60, 180 m | 33, 21 | 2.2 | 10.0 | 10 to 211 | 214,000 |

Draws and triangles do not hang on the load. A person is about 9 draws and 10,000 triangles on Low. Low and Medium are over their gates (3.0 and 6.5 ms) by these figures, and inside a 60 Hz frame. Bounded by a new field, `Quality.ownPeople`
(how many are made, how near), beside the city's own for Adam (`humanLadder` and the rest). With the pack off nothing is fetched or run: no kernel, no kit, and since 1 Jan Adam's window neither.

**Looked at**: one project with all five packs on (trees, lake, river, fountain, parked cars, traffic, 28 walkers, five placed), on Low, High and Ultra: from above, along the paths, at eye level near two who stand and two who dance, and
by the fountain; Adam's window in a project; the exported game. Not looked at closely: faces, sitting, Medium, night, rain.

TypeScript left: calls to three.js and Adam's kit, settings, and the short loops that hand paths to Rust when they are edited.

**Also put right**: the editor on nothing (`playground/editor.html`) stopped opening with the sky pack's commit (`b587f402`): the sun's height asked its stand-in for a length. `sunAt` works it out itself now.

**Checks run on the commit's own tree**: types, `corecheck`, `borders`, `packscheck --only=people` (Low, High), `hostcheck`, `hostcheck --as-app` (the city opened and saved), `exportcheck`, `blankprojectcheck`, `blankcheck` (both parts), the
tests of `accra-crowd` and `clay-host`. Not run: the city's pictures before and after (its people fetch the same files from the same addresses; nothing else of theirs was touched).
