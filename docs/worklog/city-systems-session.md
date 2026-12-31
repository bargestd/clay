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
- Midday rain on High and Ultra has a nearly black sky. The city has the same (its look `stormyEvening`), so it was left: a call for Kobina.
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
