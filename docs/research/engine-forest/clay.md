# Clay as a general engine: audit from code

I read code and ran greps only. Nothing was built, run or changed. "Not found" = searched, no match. "Inferred" = my reading, not seen running. Paths are under `the repository`.

**In short.** A blank project can place models, lights, areas and prefabs on flat ground, attach scripts, and switch on five fixed packs (sky, water, plants, cars, people). It exports as a free camera flying through that. Physics, a player pawn, sounds, effects, graphs, tables and saves belong to the city. Plugins work in the editor only. No developer can replace an engine system without forking the source.

## World, things, data (1, 2)

| Area | Blank project: editor and export | Tied to the city, or missing | Make your own, no code | Replace from code |
|---|---|---|---|---|
| 1 World, levels | One `world.json` per project (src/data/project.ts:25-43). Square floor blocks can be added, named and locked (src/editor/blank/blocks.ts:64-83). Flat ground (src/player/scene.ts:27-35; src/editor/blank/bare.ts:75). | Terrain is null in blank (bare.ts:132-134), and picking hits a flat plane (bare.ts:98-105). Level list, sub-levels, streaming of a user world: not found. | Blocks only | None |
| 2 Things | Models, lights, areas and packs' things are rows (src/editor/blank/game.ts:35-49). Rows can be grouped; placement reads through groups (src/editor/accra.ts:131-135). Prefabs are in blank (game.ts:46), with settings a copy can set by name (src/prefab/lay.ts:19-20). | `AssetPlace` carries ad, waste, mast, trade and boat fields (src/data/worldEdits.ts:136-177). Free custom data, tags, layers: not found there; the nearest is per-script `props` (:162). Prefab pieces come from a fixed list (lay.ts:13). | Prefabs, yes. New thing types, no. | New row types need `AccraModule` (accra.ts:27-79) through the internal API (src/editor/plugins/builtin.ts:12-22). Not public. |

Scripts cannot create things (public/clay/scripts.md), and parent/child is not in public/clay/script.d.ts.

## Picture (3, 4, 5, 22)

| Area | Blank project | Tied to the city, or missing | Own, no code | From code |
|---|---|---|---|---|
| 3 Rendering | Gradient sky, fog 2.5-14 km, one sun with a 2048 shadow map over ±90 m (scene.ts:46-65), lights (:80). The Sky pack adds full lighting, clouds and weather (src/player/packs/sky.ts:40-77). Water and plants packs. | Frame and draw order fixed (scene.ts:100-130), pass order fixed (src/render/lighting/index.ts:180-182). Who casts shadows is decided by city object names, `chunk_`, `hero_`, `landmark_`, `walls_` (index.ts:36-46). | Sliders and fixed looks | Render-pass hook: not found |
| 4 Materials | The model editor paints with colour, finish, glass (src/editor/model/looks.ts:9-32). Textured .glb materials are kept; plain ones are folded into a shared material (src/render/assetGeo.ts:199-218). | A look's kinds and finishes are fixed (looks.ts:9,32). Shader or material graph: not found. | Looks, not shaders | None |
| 5 Effects | None: `fx: never` (bare.ts:131); no fx row in blank (game.ts:35-49). | The city's effects are branches on a kind number inside one vertex shader (src/render/fx.ts:28-67). | No | None |
| 22 Quality | Four presets in exports too, chosen by a speed test (src/player/main.ts:80; src/core/pick.ts). | Preset names fixed (src/core/quality.ts:4,2066), fields describe Accra (e.g. :243, :253, :347), costs measured "in a street of Accra" (pick.ts:20). | No | None; URL overrides only (quality.ts:2155) |

## Motion, physics, play (6, 7, 8, 9)

| Area | Blank project | Tied to the city, or missing | Own, no code | From code |
|---|---|---|---|---|
| 6 Animation | Only what the cars and people packs do themselves. Imported models lose skinning and morphs: "drawn as it rests" (assetGeo.ts:206-210). | `AnimationMixer`, `AnimationClip`: not found in src. People's clips, blending and IK are Adam's Rust (wasm/accra-rig, via src/human/rigPool.ts:3). Sequencer for game scenes: not found (docs/ENGINE-GAPS.md lists cutscenes missing). | Characters made in Adam, not clips | None |
| 7 Physics | None: no physics in src/player, src/plugin or src/editor/blank (grep). Scripts get ground height and "inside area" only (src/script/native.ts:31-50). | Rapier is a dependency of wasm/accra-phys alone (its Cargo.toml:24), described there as "Accra Flight game physics". | No | None |
| 8 Player, input | The "player" is the free camera (src/player/main.ts:73-74) plus camera areas and shakes (:102-103). Menu and photo keys can be rebound (src/game/kit/keys.ts:27,43). | Blank has `plays:false` (blank/game.ts:33) and a no-op `gameCamera` (bare.ts). Graph `ACTIONS` is a fixed list: horn, spawnCar, rage, paddle… (src/game/graph/nodes.ts:15). | No | `defineKeys` (keys.ts:43) is generic but reaches neither scripts nor plugins |
| 9 AI | Traffic on drawn roads, people on drawn paths (src/player/packs/cars.ts:1-5, people.ts:1-5). | The Cars pack is the city's own street life with parts switched off (cars.ts:30). Car kinds are a fixed list (src/editor/blank/packs.ts:65). Navmesh, behaviour trees: not found in src/player, src/script. | Paths, traffic mix, characters | None |

## Sound, screens, logic, state (10-14)

| Area | Blank project | Tied to the city, or missing | Own, no code | From code |
|---|---|---|---|---|
| 10 Audio | None: `ambience: null` (bare.ts:127). The exported stage passes no sound player (player/main.ts:94-96). Script changes to a sound then do nothing, silently (src/script/kinds.ts:11-41). | Sound rows and mixing are the city's. | No | None |
| 11 Screens | The export has fixed pause, settings and keys panels (src/player/screens; src/player/menu.ts). Scripts can only `say`. | The panel maker is hidden unless `plays` (src/editor/frame/TopBar.tsx:100-102) and saves into the city's `src/game/screens`. | Not in blank | None |
| 12 Scripts, graphs | Scripts run in the editor and the export: JS, Rust, Zig, C++ (src/script/files.ts:13), hot reload, per-script properties. Events: timers, areas, blocks, messages (src/script/moments.ts:6-23). | **The graph editor is off in blank**, and `editor/game.ts:14-16` says why: those files are "the city's own files as yet". Graphs compile into the city (src/game/graphLoad.ts:7). Nodes, roles (incl. `trotro`), sounds and gestures are fixed (nodes.ts:15-21,35). Exported scripts get no `rain` (main.ts:94-96); the editor passes it (src/editor/scripts/play.ts:156). | Not in blank | `script.d.ts` lacks input, physics, spawn, camera, sound, saving, level load, materials, render |
| 13 Saves, settings | Player settings only. | `GameKit` needs the city's `GameMode` (src/game/kit/wire.ts:15-33). Keys are `accra.save.` (kit/saves.ts:21) and `accra.settings` (kit/settings.ts:14); radio settings built in (:57-60). Live game values are a fixed list incl. flies and bar music (src/game/graph/params.ts:29-46). | No | `defineSetting` (settings.ts:26), engine code only |
| 14 Multiplayer | Not found in the player. Live rooms are for editing together (src/editor/blank/open.ts:64). | Missing everywhere | No | None |

Storage trap: tables and panels are read and written at `/__engine`, mapped to the repo's `src/game/tables` and `src/game/screens` (src/editor/engine/files.ts:27-41; tools/vite.engine.ts:11; wasm/clay-host/src/routes.rs ~389-418), never the project folder.

## Pipeline, tools, extension (15-17)

| Area | Today | Gaps |
|---|---|---|
| 15 Assets | .glb/.gltf to 64 MB, embedded or linked, renamed, use-counted (src/editor/project/files.ts:23,43,122-126). | Plain `GLTFLoader` (assetGeo.ts:177): Draco, Meshopt and KTX2 decoders not found there, so compressed models likely fail (inferred). Texture or audio import: not found. |
| 16 Procedural | Built-in plant scattering and road drawing (src/editor/ext/plants; blank/packs.ts). Plugins can place things in bulk, 10,000 changes at most (src/editor/plugins/host.ts:28). | User generators that rerun with their settings: not found. |
| 17 Plugins | Public API (public/clay/plugin.d.ts): `tools.add`, `panels.add/renew`, `importers.add`, `world.things/thing/picked/pick/height/heights/edit`, `assets.list/add`, `net.fetch`, `keep.get/set`, `ui.*`, `on('pick'/'change')`, `say`. Permissions: world:read, world:edit, assets:add (src/plugin/files.ts:8). | Placed models only (host.ts:80-83,203-209). |

**Points kept from others.** Clay's own extensions also get `clay.internal`: module, blockGroup, assetSection, toolBar, strokeTool, statusControl, settingsField (builtin.ts:12-22, "given to no other" :1-4). They are found at build time in `src/editor/ext/*` (:26), where only `plants` exists.

**In an exported game: no plugin runs.** Export says plugins are never in the game (wasm/clay-host/src/export.rs:1-3); plugin start is called only from blank/open.ts:65.

**Versioning and sharing.** One number, `API = 1` (src/plugin/files.ts:7), with a version in the manifest (:21-34). Dependencies, version ranges, registry: not found. Sharing means handing over `plugin.json` and `main.js` (public/clay/plugins.md).

**Native wasm.** Fixed `clay_*` imports, six floats per thing (src/script/native.ts:31-50). No mesh, texture, sound or render call.

## Shipping and working together (18-21)

| Area | Today | Gaps |
|---|---|---|
| 18 Debug, test | Script console, values and time tabs (play.ts:149-176); an errors list (src/core/faults.ts:18, key `accra.faults`). `npm run check` tests the engine (package.json:21). | Graph watching, physics shapes and the console belong to the city's game. Tests for a user's project: not found. |
| 19 Export | Web, Mac, Windows; else 501 (export.rs:89-97). Consoles marked not ready (src/data/targets.ts:5-11). | Only known files are copied (export.rs ~112-162). Mac app is ad-hoc signed. Linux, mobile: not in targets.ts. |
| 20 Languages, access | Reduced motion respected (src/camera/shake.ts:16; src/player/player.css:43); rebindable keys. | Text tables, subtitles: not found; `lang="en"` fixed (play.html:2). |
| 21 Teamwork | Live rooms, block claims, roles, backups (src/editor/live; wasm/clay-host/src/live.rs, backups.rs). | Git support in the editor: not found in clay-host's files. Everything is in one `world.json`, so merges by hand look hard (inferred). |

**Accra facts in shared code** (beyond those above): start page link "Accra, the city" (src/editor/blank/start.ts:84); default project is the city (project.ts:28-30); default wind is Accra's sea breeze (src/core/wind.ts:27-28); `window.__accra` (bare.ts:154); sun tuned under "Airport City" and "light coastal haze" (src/render/sky.ts:10-18); `harmattan` weather and dust (src/render/skyLook.ts:131-137; src/render/weather.ts:29; src/editor/panels/sky.tsx:17-21,118); boat and fish-catch cases in general asset placement (assetGeo.ts:247-260).

## Sky and clouds, end to end

1. Without the Sky pack, a project has only the `Sky` dome: fixed day/night colours and inline GLSL (src/render/sky.ts:6-7,54-66), constructed directly (scene.ts:55).
2. With it, `packs/sky.ts:40` calls `createLighting`. That hard-imports and constructs `VolumetricSky` unless `q.sky` is off (lighting/index.ts:353-364). The option is typed as that class, not an interface (:11,30).
3. `VolumetricSky` wraps a vendored `SkySystem` holding the shaders (src/sky/volumetricSky.ts:126), with fixed looks and seed (:30-33,53). No shader hook found.
4. Lighting relies on its quad, layer, horizon, colours, `setSun`, `update`, `render` and readiness flags (index.ts:183-195,199-230,277-318). Clouds therefore also drive haze, ambient light and reflections.
5. The five cloud settings write straight into that class's state (skyLook.ts:36-84,162). The pane offers five sliders and seven fixed looks (panels/sky.tsx:17-21,78-88).
6. Low and Medium have no volumetric clouds (note in panels/sky.tsx:78-88).

**To replace clouds today, a developer must fork Clay:**
- Write a class with the same surface.
- Change lighting/index.ts:353-364, skyLook.ts and panels/sky.tsx.
- Rebuild the editor and player (`npm run build:player`, package.json:12).
- If it is a separate pack, also edit src/data/packs.ts:4-12, src/player/packs/index.ts:3-9, scene.ts:67-85, src/editor/blank/packs.ts:42-88 and export.rs:17-28. Export rejects unknown packs (~:241).

**Other routes:**
- **Plugin:** no. Editor only, no render API.
- **Native script:** no. No render import.
- **JS script:** hack only. It is `import()`ed into the page (files.ts:73), so an export's script can reach `window.__clay.scene` and `.sky()` (player/main.ts:121); the editor needs another handle, `__accra.editor.host` (src/editor/boot.tsx:64-80). Undocumented, and three.js is not supplied. Scripts also start only if at least one model is placed and `q.placedAssets > 0` (main.ts:91).

**Natural seam:** a `SkyProvider` interface (update, render, setSun, setSize, horizon and ambient colours, reflection render, settings schema, per-quality cost, dispose) in place of the class at `LightingOptions.vsky`. Choose it by name in `clay.project.json`, load it from the project folder, and have export copy it. Let it describe its own settings so the pane draws them.

## The 10 worst places, ranked

| # | Where the engine is really the city | Seam for a replaceable version |
|---|---|---|
| 1 | **Play itself**: physics, pawn, vehicles, game state only through the city's `GameOptions` (src/game/game.ts:56-140) and wasm/accra-phys | A game-host and physics service on `Stage` (src/script/run.ts:18-44), with a pawn the project chooses |
| 2 | **No runtime extension**: plugins stop at the editor, the best points are private (builtin.ts:12-22; export.rs:1-3) | Publish `module` and `settingsField`; add a runtime entry to the manifest (src/plugin/files.ts), loaded by player/main.ts and copied by export.rs |
| 3 | **Five systems hard-wired in five files** (data/packs.ts:4; player/packs/index.ts:3; scene.ts:67-85; blank/packs.ts:42; export.rs:17) | One system registry: id, rows, load, frame, draw, files, `used`. Clay's own packs register the same way |
| 4 | **Sky, clouds, lighting are concrete classes** (lighting/index.ts:353-364; sky.ts) | `SkyProvider` at `LightingOptions.vsky` |
| 5 | **Graphs, tables, panels live in the city's source**, off in blank (engine/files.ts:27-41; routes.rs ~389; graphLoad.ts:7) | Per-project paths on `Where` (project.ts:25); graphs compiled or interpreted per project; export copies them |
| 6 | **Fixed input actions and graph nodes** (nodes.ts:15-21,35; params.ts:29) | `defineKeys` (kit/keys.ts:43), plus `defineNode` and `defineParam` for scripts and plugins |
| 7 | **Sound and effects absent in blank** (bare.ts:127,131; main.ts:94-96) | `World {sounds, texts, fx}` (script/kinds.ts:11-41) already exists: give both blank and player real ones, then an effect-definition file instead of fx.ts branches |
| 8 | **World file shaped like Accra; no components** (worldEdits.ts:50-318) | A `components` map on each thing, schemas declared by systems or plugins, drawn by `AccraModule.panel` (accra.ts:76) |
| 9 | **Flat ground, one level; terrain is city data** (scene.ts:27-35) | Ground already goes through `TerrainData`/`TerrainSampler` (src/gen/terrainSampler.ts): make it a provider; add a level list to `ProjectFile` (project.ts:10-24) |
| 10 | **City names and numbers steer rendering and quality** (lighting/index.ts:36-46,180-182; quality.ts:4,2066; skyLook.ts:131) | Cast, probe and pass flags set by the thing that owns the object; quality fields, weathers and presets declared by each system |

**Order (my judgement):** 3 first, then 4 as its first test, since replaceable clouds prove the registry, project-folder loading, settings panes and export together. Then 2, and 1 on the same interface. Animated imports (area 6) missed the list because they are simply missing, not city-bound, but other teams will hit that gap early.
