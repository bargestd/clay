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
