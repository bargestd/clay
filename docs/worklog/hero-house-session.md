# The hero's house (1 Jan 2027)

Kobina: "our hero needs a house. where the game starts from, I don't like it ... let's repurpose the building with id w879750057 into a nice 2 storey house with interior and furnished for our
hero." Then: "Since it's a beach house, he should have his own boat docked and a Jet ski." Then: "remove the walls other and gate the house should just face the sea". Research: "No, build straight
away"; sources: "The real place".

## What there is

- `wasm/accra-home`: `make/house.rs` (the building), `make/things.rs` (furniture), `make/dock.rs` (stair, jetty, landings), `examples/house.rs` (light traced once, packed), `src/` (what runs in the
  game: doors, walking, solids). `cargo test --release` walks every room from the road, and the dock from the bluff to both landings.
- `tools/home/house.mjs [--rays=128]` bakes; `tools/home/shots.mjs` shoots the house's page, `tools/home/coast.mjs` house and dock on the real coast, `tools/home/peek.mjs` any one view.
- `src/home/house.ts`, `dock.ts`, `place.ts` (where it stands), `house.json`; `public/models/home/`. `Quality.heroHouse`.
- Pages (server `accra-home`, port 5423): `playground/house.html` (walk it), `playground/surf.html?home=1` (on the real coast, with boat and jet ski).

## Where things are (m, before the house's middle)

Bluff top 117 (5.4 high), foot 126, water's edge about 165, jetty 136 to 206, its landings at 184 to 200 over 1.5 to 2.8 m of water. The land between rises to 6 m, so from the terrace little sea shows:
to be graded down gently (docs: landmark `ground`) when it goes into the city, with a paver path from the terrace to the stair.

## Reused

Station: its wall, window, lamp and fitting makers, light tracer, material (`stationMaterial`), `Planting`. Mall: furniture, kitchen goods, clothes (`Goods`, `Home`). City: palms and shrubs, the fishing
boat and the jet ski (`src/render/craft.ts`), the light system. His remesher thins it. New, because nothing we had would do: the building itself, kitchen units, stairs, wardrobes, loungers, and the
jetty (looked for: the sea page's test jetty is a plain box on posts; `accra-structs` makes concrete footbridges only). No outside model, nothing downloaded.

## Found on the way

- The station's wall maker (`accra-train` station.rs `wall`) makes the inner sides of doors and windows facing into the wall, so they are not drawn. Turned here (`House::turn`); the station has the same
  fault and needs a fix and a new bake.
- **The checks can write into the real city** (1 Jan 2027). `clay-host` remembers the last game opened (`~/.clay/game.txt`) and `Places::city` puts it before `--root`. `tools/host/samecheck.mjs` gives no
  `--home`, so my `npm run check` at 20:12 wrote its test files into this checkout: `src/game/screens/theme.json` replaced, `src/game/tables/c.table.json` and five 5-byte models in `public/edits/assets` added.
  The table broke the editor's built page for the checks after it. All taken out again and the theme put back from HEAD (nobody had changed it since 27 Dec). `world.json` and `city-edits.json` were refused by
  their version guard. Until the checks give a home of their own, run them as `CLAY_HOME=<an empty folder> npm run check`. `hostcheck`, `livecheck` and `manycheck` give none either.

## In the city (wired after Kobina's "Yes" to "Shall I put the house and dock into the city and start the game there?")

- `src/home/city.ts` (`CityHome`): fetched when within reach, drawn by `Quality.heroHouse` [whole, rooms, furniture, full furniture, far]; its floors and walls go to the physics as the game's `rail` solids
  (`besides`), its doors as the mall's do (`doorsToo`), its lamps into the light book. Solid and walked the same on every preset.
- `tools/home/plot.mjs [--save]` writes the plot's records into `public/edits/world.json`: the block `w879750057` hidden, the bluff graded, drive, path, slabs, hedge, palms, lamps, boat and jet ski. Without
  `--save` nothing is written.
- `beginAtHome` (main.ts): Play and a new game put him in his room, dark until he stands on its floor. An address with a place in it, a saved game, Play from here and key 3 begin where they say.
- In Clay: kind `home` (`src/editor/modules/home.tsx`, `src/editor/panels/home.tsx`): the house and the dock move and turn, each part shows or hides, with undo. The dock follows the house until it is moved by
  hand. **One piece of furniture cannot be moved by itself**: it is placed in `make/things.rs` and its shade is baked; a part is shown or hidden whole.
- The boat: F from the landing puts him on her deck, F at her wheel takes her (as every fishing boat here). The jet ski: F, and off.
- The game's camera now stops at anything broad two ways (`camera.rs` `thin`): before, walls sent as `rail` solids were let through and he was lost behind them indoors.

## Checks (each leaves the real city alone: writes to `/__world` are refused)

| Command | What it does |
|---|---|
| `node tools/home/walk.mjs --part=rooms` / `--part=out` | the game's own player through every room; out by the front door to the road, round, and down to the dock's end |
| `node tools/home/rides.mjs --only=craft` / `--only=starts` | the boat and the jet ski taken and driven off; the other ways a game can begin |
| `node tools/home/edit.mjs` | found, picked, moved, undone and a part hidden in the editor |
| `node tools/home/city.mjs DIR --q=.. --only=.. [--night]` | pictures of every side and room in the game |

## What it costs (1 Jan 2027, M3 Pro, 1920 x 1080, uncapped; `tools/perf/ab.mjs --set=heroHouse:0/0/0/0/0`, 4 turns of 160 frames, one browser)

| Frame, house off -> on | Low | Medium |
|---|---|---|
| garden, looking at it | 2.97 -> 3.55 ms, 48 -> 59 draws | 4.72 -> 5.29 ms, 78 -> 159 draws |
| living room | 2.86 -> 3.15 ms, 42 -> 87 draws | 4.29 -> 3.63 ms, 76 -> 139 draws |
| his bedroom, to the sea | 3.89 -> 4.04 ms, 18 -> 32 draws | 5.42 -> 5.54 ms, 33 -> 65 draws |
| a street across the city | 3.00 -> 2.99 ms | 4.01 -> 3.96 ms |

High and Ultra are **not timed**: in each of three runs the first turn read 3.5 to 4.1 ms on High with the house and 2.7 to 3.9 without, then every frame, house or not, went to 12 and 23 ms. Why is not known
(mains power, no thermal warning, other apps quiet in the third run). Draws there: High 262 -> 417 in the garden, 238 -> 387 in the living room, 144 -> 257 in his room, nothing in the street; Ultra 273 -> 412,
249 -> 375, 150 -> 243. Triangles on High: 3.50 -> 4.08 M, 3.20 -> 4.09 M, 3.96 -> 4.82 M. Fetched only when near: 2.6 MB. `tools/perf/waste.mjs` and the bench flight were not run for it.

The desktop app carries its own copy of the game: a house wired in here shows in Clay.app only after `npm run electron:pack` (apps/desktop) and putting the new app in the place of the old.

`npm run check` (1 Jan, with a home of its own): all 50 pass. On the way `day` found that lights placed in the editor did not tell the saved document they had changed (nothing was lost on a Save; the undo of
several people went by it): `GameLights` now says so (`told`). The lamps on the way to the dock are the first lights ever saved in the city, which is why it had not shown.

## Still wrong

- Mirrors show a plain room, not the room they hang in, and not him.
- Some fronds of the indoor plants are dark from one side at night; some wall pieces beside windows and over doors are a shade off their neighbours.
- No sound of its own for its doors.

