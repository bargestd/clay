# What the engine still needs (26 Dec 2026)

Kobina, 26 Dec 2026: "research and make a list of features a game engine needs that we don't have and a plan to execute it".

The page to look at and answer on: [`page/index.html`](page/index.html). It opens straight from the disk.
This replaces the first list in `docs/ENGINE-GAPS.md`, which was made from a search of our code alone.

**28 already here, 15 half there, 17 missing.** Eleven were built on 27 Dec 2026, at Kobina's word and in Kobina's order; they are marked **done** below, and
[`docs/game/kit.md`](../../game/kit.md) says how to use each. (On 26 Dec it was 17, 21 and 22.) The "already here" ones are grouped, so that number only says what is not on the list.

How it was checked: each line was looked for in `src`, `wasm` and `tools` on 26 Dec by search and by reading the files named.
Nothing was run. "Missing" means not found; a thing under an odd name could have been passed over.
Links marked **(s)** come from a search result: the page itself was not opened. The others were read, though a talk's page is only its summary.

## Found

### What the first list got wrong

- It said the browser warns before closing. It does not: unsaved edits are lost silently.
- It said play starts at a fixed spawn. It starts on the road nearest to where you look.
- It said touch is not there. The free camera has it; playing does not.
- It said keys are fixed and settings sit in the developer's bar. The editor has both now; players have neither.
- It said nothing survives a graphics reset. The sea does; the city does not.
- It said people only follow paths. Routes along roads are there as well.

It also left out 13: stopping an old tab from saving over newer work; old saves that still open after a change; a check for broken links between things; a maker for on-screen panels and menus; places people use, and daily routines; tables of values; a command line for testing; showing physics shapes; choosing the right quality by itself; help and first steps; players making their own; sound indoors and behind walls; camera shake and camera areas.

### Half there or missing

| Stage | Feature | State | Size | What we have | What others do |
|---|---|---|---|---|---|
| 1 | **Saving by itself, and getting work back after a crash** | **done** | S | What is not saved goes into the browser's own store a moment after each edit, as the list of what changed (`src/editor/unsaved.tsx`, `src/data/kept.ts`). After a crash the next editor offers it, thing by thing; a page that loads itself again brings it back by itself; closing a tab with something unsaved asks first. Not covered: tables, panels, graphs and models being edited, which only get the question on closing. | [Unreal can record each change and offer it back after a crash (beta, off at first)](https://dev.epicgames.com/documentation/en-us/unreal-engine/recovery-hub-in-unreal-engine); [Browsers can hold large files for a page, but may clear them when the disk is full unless asked to keep them](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) |
| 1 | **Stopping an old tab from saving over newer work** | **done** | S | A Save goes in only onto the version of the file the tab read (`tools/guard.mjs`). When somebody saved since, both people's work goes in together, and where both changed one thing a window asks whose (`src/data/editFile.ts`, `src/data/changes.ts`). It covers the world file and the city edits; tables, panels, graphs and models still have the last one to save win. | [Unreal can keep each placed thing in its own file, so two people do not collide](https://dev.epicgames.com/documentation/en-us/unreal-engine/one-file-per-actor-in-unreal-engine) (s) |
| 1 | **Coming back when the graphics card resets** | half | M | Here: the sea starts itself again (`src/main.ts`, `src/render/gpuocean/host.ts`). Missing: the city, which nothing watches. | [After a reset every picture and shape must be sent to the card again](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextrestored_event); [A reset can be forced, to test it](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_lose_context) (s) |
| 1 | **Error reports** | **done** | S | Every error on the page or in a worker is listed with where and what was done just before (`src/core/faults.ts`, ＋ ▸ Errors). | [A page can send its own faults to one place](https://developer.mozilla.org/en-US/docs/Web/API/Window/reportError) (s); [Some browsers also report a crashed page](https://developer.mozilla.org/en-US/docs/Web/API/CrashReport) (s) |
| 1 | **Checks that run by themselves** | half | M | Here: about 590 Rust tests, and one command for them and the check scripts, `npm run check`: two browsers at a time, pass or fail for each (`tools/check.mjs`). Missing: anything that runs it unasked. | [Sea of Thieves was built with automatic play tests from the start](https://www.gdcvault.com/play/1026366/Automated-Testing-of-Gameplay-Features); [Assassin's Creed Origins tested its world data daily](https://gdcvault.com/play/1025054/-Assassin-s-Creed-Origins) (s) |
| 2 | **Old saves that still open after a change** | half | S | Here: a proper upgrade path for people (`src/human/migrate.ts`). Missing: the world file, whose fixes are done ad hoc on load (`src/data/worldEdits.ts`), and saved games, which do not exist. | unverified: no outside page checked for this one |
| 2 | **Areas that notice who enters** | **done** | S | Drawn with the Trigger Area tool; graphs hear who enters and leaves (`src/editor/modules/triggers.tsx`, `wasm/accra-phys/src/areas.rs`). The street crowd does not set them off. | [Unreal has areas that raise an event when something enters](https://dev.epicgames.com/documentation/en-us/unreal-engine/trigger-volume-actors-in-unreal-engine) (s) |
| 2 | **Saved games** | **done** | M | Player, vehicles, time, rain and graph variables marked to be saved, in slots and by itself (`src/game/kit/saves.ts`). Dents, broken things and paint are not kept. | [Unreal saves in the background so the picture does not stop](https://dev.epicgames.com/documentation/en-us/unreal-engine/saving-and-loading-your-game-in-unreal-engine) (s) |
| 2 | **Missions** | missing | L | None; `docs/game/plan.md` leaves them for later. Graphs already do events, branches, delays and values (`src/game/graph/nodes.ts`). | [GTA Online gives players a mission maker of its own](https://support.rockstargames.com/en-US/articles/1lmcf3ZEFlNIYlOhwDpY6z/grand-theft-auto-online-mission-creator-unavailable) (s); [Cyberpunk's quest editor was shown as its own talk (title only)](https://schedule.gdconf.com/session/where-story-and-tech-meet-cyberpunks-quest-editor-in-action/898814) (s) |
| 2 | **A maker for on-screen panels and menus** | **done** | M | ＋ ▸ Panels makes them from parts; graphs show, fill and hear them (`src/game/kit/screens.ts`, `src/ui/screens.ts`). | [Unreal has a screen designer](https://dev.epicgames.com/documentation/unreal-engine/umg-editor-reference-for-unreal-engine) (s); [Godot has a full set of screen parts](https://docs.godotengine.org/en/stable/about/list_of_features.html) |
| 2 | **Pause menu and settings** | **done** | S | Esc opens it: save, load, volumes, looking round, quality (`src/game/screens`, `src/game/kit/settings.ts`). | [Xbox asks for separate volumes](https://learn.microsoft.com/en-us/gaming/accessibility/guidelines) (s) |
| 2 | **Changing the keys, and a gamepad that shakes** | half | S | Here: a gamepad works in play, and the editor's keys can be changed (`src/editor/frame/Keymap.tsx`). Missing: the game's own keys (`src/game/input.ts`), and shaking. | [Unreal has keys a player can change](https://dev.epicgames.com/documentation/unreal-engine/enhanced-input-in-unreal-engine) (s); [A browser can shake a gamepad; not all do](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect) (s) |
| 2 | **Subtitles** | missing | S | None. Cheapest if the first spoken line already has them. | [Xbox's access guide covers them](https://learn.microsoft.com/en-us/gaming/accessibility/guidelines) (s) |
| 3 | **Named versions of the world, with what changed** | missing | M | One world file with git behind it. A second file can be opened by address (`?worldEdits=`, `src/data/worldEdits.ts`). No names, no list, no picture of changes. | [Unreal compares a thing with an older version of itself](https://dev.epicgames.com/documentation/unreal-engine/ue-diff-tool-in-unreal-engine) (s) |
| 3 | **A check for broken links between things** | missing | S | Licences are checked (`tools/credits.mjs`) and graphs are checked as drawn. Nothing says what uses a thing, or which links point nowhere. | [Unreal runs rules over its files and lists what fails](https://dev.epicgames.com/documentation/en-us/unreal-engine/data-validation-in-unreal-engine) (s) |
| 3 | **Prefabs: change one, change all** | missing | M | Groups and arrangements can be placed (`src/editor/modules/placedAssets.tsx`). Each copy is on its own afterwards. | [Unity: one master, many copies, each with its own differences](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs); [Unreal has the same for parts of a level](https://dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine) (s) |
| 3 | **Play from here, and keep what was changed** | **done** | S | Right-click ▸ Play from here; as the game stops, a list of values changed by hand to keep (`src/editor/engine/Play.tsx`). | [Unreal plays from a chosen spot](https://dev.epicgames.com/documentation/unreal-engine/ineditor-testing-play-and-simulate-in-unreal-engine) (s); [and can keep changes made while running](https://docs.unrealengine.com/4.27/BuildingWorlds/LevelEditor/InEditorTesting/KeepSimulationChanges) (s) |
| 3 | **Watching a graph while it runs** | **done** | M | Nodes light with counts and values; stop at a node, go on, or one node at a time (`src/editor/engine/watch.tsx`). | [Unreal can stop at a node and show its values](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-debugger-in-unreal-engine) (s) |
| 3 | **Tables of values** | **done** | S | ＋ ▸ Tables, with paste, CSV and typed columns, read by graph nodes (`src/game/kit/tables.ts`). | [Unreal reads them from spreadsheets](https://dev.epicgames.com/documentation/en-us/unreal-engine/data-driven-gameplay-elements-in-unreal-engine) (s) |
| 3 | **A command line for testing** | **done** | S | The key left of 1 while playing; `help` lists the commands (`src/game/kit/builtin.ts`). | [Unreal's console commands](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-commands-reference) (s) |
| 3 | **Showing physics shapes** | **done** | S | Debug ▸ Physics shapes, by kind and reach (`wasm/accra-phys/src/shapes.rs`). | unverified: no outside page checked for this one |
| 4 | **Money, belongings and a wanted level** | half | M | Here: things held in the hand (`src/game/held.ts`), stocked stalls (`wasm/accra-trade`), police people and cars (`tools/npc/police.py`), injury. Missing: money, a bag, prices, and police who respond. | [Cyberpunk 2077 plans road blocks and picks police start points in the background](https://gdcvault.com/play/1035509/Heat-MaxTac-and-Blockades-Expanding); [In Red Dead Redemption 2 witnesses matter (from an interview)](https://gamesbeat.com/?p=339048) (s) |
| 4 | **Conversations** | half | M | Here: faces that form speech and expressions (`src/editor/human/ExprPanel.tsx`), recorded voices (`wasm/accra-audio`). Missing: lines, choices, turns. | [Valve picks a line by matching facts about the moment](https://gdcvault.com/play/1015528/AI-driven-Dynamic-Dialog-through) (s); [Mafia III did much of its talk by rules](https://gdcvault.com/play/1024428) (s) |
| 4 | **Cutscenes** | missing | L | A timeline plays one person's clip in the people editor (`src/editor/human/AnimBar.tsx`). It has no cameras, no second person, no sound. | [Unreal's Sequencer](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-sequencer-movie-tool-overview) (s); [Unity's Timeline: lanes for people, sound and things shown](https://docs.unity3d.com/Packages/com.unity.timeline@1.8/manual/trk-list-overview.html) (s) |
| 4 | **People finding their way anywhere** | half | L | Here: routes along roads (`wasm/accra-map/src/route.rs`), walkers on paths who dodge and run (`wasm/accra-sim/src/ped.rs`). Missing: any way across open ground. | [Unreal builds that map piece by piece for big worlds](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partitioned-navigation-mesh) (s); [Recast makes one from plain shapes, and is open source](https://github.com/recastnavigation/recastnavigation) (s); [Horizon Zero Dawn rebuilt how its characters get about](https://www.guerrilla-games.com/read/beyond-killzone-creating-new-ai-systems-for-horizon-zero-dawn) |
| 4 | **Seeing and changing how people decide** | half | M | Here: natures, moods and decisions (`wasm/accra-sim/src/mind.rs`, `docs/game/street-mind.md`). Missing: any sight of them in the editor. | [Unreal has StateTree for this](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine) (s) |
| 4 | **Places people use, and daily routines** | half | M | Here: seats (`wasm/accra-sim/src/sit.rs`) and sellers at stands, written in code. Missing: making such a place in the editor, and a day with hours in it. | [Unreal marks things people can use, and who has claimed them](https://dev.epicgames.com/documentation/en-us/unreal-engine/smart-objects-in-unreal-engine---overview) (s); [Assassin's Creed Origins gave thousands of people and things needs of their own](https://gdcvault.com/play/1025296/Virtual-Insanity-Meta-AI-on) |
| 5 | **A material maker** | half | L | Here: pickers, sliders and a concrete library (`src/surface/library.ts`). Missing: one library for all; it is researched in `docs/research/surfaces-editor`, not built. | [Unreal: one parent material, many cheap variations](https://dev.epicgames.com/documentation/en-us/unreal-engine/instanced-materials-in-unreal-engine) (s) |
| 5 | **An effects maker** | half | M | Here: smoke, fire, dust, spray and steam to place (`src/render/fx.ts`). Missing: making a kind of your own. | [Unreal's Niagara](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-niagara-effects-for-unreal-engine) (s) |
| 5 | **Control over which movement plays** | half | L | Here: a shared store of clips and blending in Rust (`wasm/accra-clips`). Missing: an editor for the rules, and small movements layered on top. | [Unreal draws it as states](https://dev.epicgames.com/documentation/en-us/unreal-engine/state-machines-in-unreal-engine) (s); [or picks the closest pose from many recordings](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-matching-in-unreal-engine) (s) |
| 5 | **Sound indoors and behind walls** | **done** | M | Rays find walls between a sound and the ear, and how shut in the ear is (`wasm/accra-phys/src/hearing.rs`, `wasm/accra-audio/src/room.rs`). Street engines are dulled only by the second. | [Wwise models rooms and the doors between them](https://audiokinetic.com/en/blog/rooms-and-portals-with-wwise-spatial-audio) (s) |
| 5 | **Camera shake and camera areas** | missing | S | A chase and an orbit camera (`wasm/accra-phys/src/camera.rs`). No shake. It must come with a switch to turn it off. | [Unity's Cinemachine shakes by impulse](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineImpulse.html) (s) |
| 6 | **Access** | missing | M | The editor has a Less movement setting. The game has nothing. | [Xbox's access guide](https://learn.microsoft.com/en-us/gaming/accessibility/guidelines) |
| 6 | **Languages** | missing | M | English, written into the code. | [Godot reads its words from a table](https://docs.godotengine.org/en/stable/about/list_of_features.html); [Unreal gathers the words out of a project](https://dev.epicgames.com/documentation/en-us/unreal-engine/localization-tools-in-unreal-engine) (s) |
| 6 | **Choosing the right quality by itself** | half | S | Here: touch screens get Low, all others High (`src/core/quality.ts`), and sharpness drops to hold the rate (`src/core/frameHold.ts`). Missing: a short test that picks among all four. | unverified: no outside page checked for this one |
| 6 | **Photo mode** | half | S | Here: freeze frame and a free camera, for developers (`src/core/freeze.ts`, `src/camera/freecam.ts`). Missing: saving a picture, and a way in for players. | [GTA V has an editor for clips](https://support.rockstargames.com/articles/4gZPiqdUZD8ZhaJ81IPDJr/how-to-record-clips-and-access-the-rockstar-editor-in-gtav-on-pc) (s) |
| 6 | **Replay of the last minute** | missing | L | None. | [Unreal records and plays back a game](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-the-replay-system-in-unreal-engine) (s) |
| 6 | **Help and first steps** | missing | S | None in play. | unverified: no outside page checked for this one |
| 6 | **Playing without a connection** | missing | M | Nothing is kept beyond the browser's own short memory (`public/_headers`). | [A page can keep its files on the machine](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) (s) |
| 7 | **Two people editing at once** | missing | L | None. The guard against old tabs (stage 1) covers one person with several sessions. | [Unreal's shared editing sessions](https://dev.epicgames.com/documentation/en-us/unreal-engine/multi-user-editing-overview-for-unreal-engine) (s) |
| 7 | **Phones** | half | L | Here: touch moves the free camera (`src/camera/mouseNav.ts`, `index.html`). Missing: walking and driving by touch. Whether a phone can carry Low is not known. | unverified: no outside page checked for this one |
| 7 | **Playing together** | missing | L | None. Our own build of the physics has not been tested for it, and graphs use plain chance (`src/game/graph/runtime.ts`). | [Our physics library can give the same result on every machine, under strict conditions](https://rapier.rs/docs/user_guides/javascript/determinism) |
| 7 | **Players making their own** | missing | L | None. Graphs are plain files, but only the developer's build can turn them into running code. | [GTA Online's mission maker](https://support.rockstargames.com/en-US/articles/1lmcf3ZEFlNIYlOhwDpY6z/grand-theft-auto-online-mission-creator-unavailable) (s) |

### Already here

| Feature | Where |
|---|---|
| The city streamed in, with detail by distance | `src/stream`, `src/gen`, `wasm/accra-vis` |
| Physics, ragdolls, driving | `wasm/accra-phys`, `engine/physics` |
| Crowds and traffic | `wasm/accra-sim` |
| Game logic drawn as graphs | `src/game/graph`, `docs/game/graphs.md` |
| Undo with named steps | `src/editor/ui/HistoryMenu.tsx` |
| Frame-time display and benchmark flights | `src/ui/perf.ts`, `src/debug/bench.ts` |
| Minimap, waypoint and road route | `src/ui/minimap.ts`, `wasm/accra-map/src/route.rs` |
| Assets window, model import and export | `src/editor/modules/assets.tsx`, `src/editor/exportGlb.ts` |
| Model editor and remesher | `src/editor/model`, `src/wasm/remesh` |
| People editor | `src/human`, `src/editor/human` |
| Day, night and weather | `src/sky`, `src/render/weather.ts` |
| Things that break | `src/destruct` |
| Recorded and placed sound | `wasm/accra-audio`, `src/sound` |
| Animals, boats, swimming, fishing | `src/animals`, `wasm/accra-phys` |
| Editor settings and changeable editor keys | `src/editor/frame/Settings.tsx`, `src/editor/frame/Keymap.tsx` |
| Building and publishing the site | `package.json`, `tools/deploy.mjs` |
| Loading screen | `index.html` |

Flying itself is not built either (`docs/PROGRESS.md` puts it last, at Kobina's request). It is a part of the game, not of the engine, so it is not counted.

## Decided

| Decision | Why | Turned down |
|---|---|---|
| Safety comes first | One world file, many sessions, no guard between them | Starting with the mission |
| One real mission shapes stage 2 | It shows which tools are needed | Building a mission editor with nothing to make in it |
| Missions are made with the graphs we have | They already run compiled and are drawn in the editor | A second system beside them |
| Words sit in one table from the first screen | Cheaper than taking them out at the end | Languages as a late job |
| Our own map of walkable ground, in Rust, by chunk | The ground and solids are already made that way | Ready-made Recast as it is: it is C++. Its method is still worth following |
| Recovery is a reload in place first, a full rebuild later | Small, and it gives the work back | Rebuilding every picture and shape on day one |

## Next: small wins first

27 Dec 2026, looked for again in the code after the eleven were built. All are small (days), the most useful first. The first three of that list
are built since: work kept by itself, the guard against old tabs, and one command for the checks (`npm run check`; running it unasked is left).

| | Feature | Why now |
|---|---|---|
| 1 | Camera shake and camera areas | Crashes, blasts and hard landings felt; the gamepad shakes with them. Trigger areas now exist, so an area can also set the camera. With a switch in Settings. |
| 2 | Changing the keys, and a gamepad that shakes | The keys are fixed in `src/game/input.ts`. The Settings panel and the editor's key window are there to build on. |
| 3 | Photo mode | Freezing and the free camera exist. Missing: a way in from the pause menu, and saving the picture. |
| 4 | Choosing the right quality by itself | Today a touch screen gets Low and everything else High. A short test at the first start would choose among all four. |
| 5 | A check for broken links between things | Tables, panels, areas and graphs now name one another, so a renamed one can break another quietly. A list of what points nowhere. |
| 6 | Subtitles | Panels can draw them now. Worth it once someone speaks a line. |
| 7 | Help and first steps | A few panels and areas: how to walk, drive and pause. Can be made in the editor with no code. |

After these, the larger ones worth most: **the city back after a graphics reset** (M; nothing watches for it), **prefabs** (M), then **missions** (L), whose
parts (areas, saves, panels, tables) are now there.

## The plan

As planned on 26 Dec; what is marked **done** above is behind us.

Sizes are guesses by the pace of the sessions so far: S is days, M a week or two, L several weeks. Each new system still asks Kobina about research first, and goes through the speed gate.

### 1. Safe (M)

Edits kept in the browser every few seconds and offered back; a warning on closing; an old tab stopped before it saves over newer work; faults written to one list; the city back after a graphics reset; one command for every check.

- **Pieces:** Saving by itself, and getting work back after a crash; Stopping an old tab from saving over newer work; Error reports; Coming back when the graphics card resets; Checks that run by themselves
- **Where:** `src/data/worldEdits.ts`, `tools/vite.world.ts`, `src/editor/frame/Settings.tsx`, a new `src/core/recover.ts`, `tools/check.mjs`
- **Needs:** Nothing
- **Done when:** Kill the browser mid-edit and the work is offered back. Force a reset and the view returns. One command prints pass or fail.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** 0 ms on all four. Autosave writes when the editor is idle, and does not exist in play.
- **In Rust:** None: browser calls and files only. Packing a large copy goes in Rust if it ever shows.

### 2. One small mission, start to end (L)

Carry a passenger from Kotoka to Osu: a start, a goal, a way to fail, a saved result. With it, the pause menu, volumes, changeable keys and subtitles, all drawn with one set of screen parts. All words go in one table from the first day.

- **Pieces:** Areas that notice who enters; Saved games; Old saves that still open after a change; Missions; A maker for on-screen panels and menus; Pause menu and settings; Changing the keys, and a gamepad that shakes; Subtitles
- **Where:** Areas and mission state in `wasm/accra-phys`; new nodes in `src/game/graph`; screens in a new `src/ui/screens`
- **Needs:** Stage 1
- **Done when:** A second mission is made in the editor with no new code.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** About 0.05 ms on all four, the same on each. 0 with no mission running.
- **In Rust:** Who is in which area, mission steps, timers, packing of saves

### 3. Build faster (L)

Prefabs first, since missions repeat the same groups. Then watching graphs run, tables, keeping changes from play, named versions, the link check.

- **Pieces:** Prefabs: change one, change all; Play from here, and keep what was changed; Watching a graph while it runs; Tables of values; A check for broken links between things; Named versions of the world, with what changed; A command line for testing; Showing physics shapes
- **Where:** `src/editor`, `src/data/worldEdits.ts`, `src/game/graph`
- **Needs:** Stage 1; stage 2 shows what repeats
- **Done when:** Change one stall group and every copy follows. A stopped graph shows why.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** 0 ms on all four: editor only. Prefabs are unpacked on load.
- **In Rust:** Unpacking prefabs, comparing versions, physics lines

### 4. A living story (L)

A map of walkable ground, places people use, conversations, cutscenes, then money and police who respond.

- **Pieces:** People finding their way anywhere; Places people use, and daily routines; Seeing and changing how people decide; Conversations; Cutscenes; Money, belongings and a wanted level
- **Where:** A new `wasm/accra-nav`, made by chunk in the workers; `wasm/accra-sim`; people only from Adam
- **Needs:** Stages 2 and 3; his calls on playing together and on police
- **Done when:** Someone runs from you round a building, not into it. A scene with two people and three cameras is made in the editor.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** About 0.1 ms on Low and Medium, 0.2 on High and Ultra; the search itself is in a worker. How many people think at once is capped by preset.
- **In Rust:** Nearly all: the ground map, routes, choices, line picking

### 5. Looks, movement and sound (L)

One material library, an effects maker, rules for movement drawn in the editor, sound behind walls, camera shake.

- **Pieces:** A material maker; An effects maker; Control over which movement plays; Sound indoors and behind walls; Camera shake and camera areas
- **Where:** `src/surface`, `src/render/fx.ts`, `wasm/accra-clips`, `wasm/accra-audio`
- **Needs:** The open choices in `docs/research/surfaces-editor`
- **Done when:** A new material, a new effect and a new movement rule, each made without code.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** Up to 0.1 ms on Low, 0.2 on Medium, 0.3 on High, 0.5 on Ultra, inside what effects cost now, not on top.
- **In Rust:** Movement rules, sound paths; drawing stays on the graphics card

### 6. Out to players (L)

Pick the quality by a short test, access, languages, help, photo mode, offline play, then replay.

- **Pieces:** Choosing the right quality by itself; Access; Languages; Help and first steps; Photo mode; Playing without a connection; Replay of the last minute
- **Where:** `src/core/quality.ts`, `src/ui/screens`, a new service worker
- **Needs:** Stage 2's screens and word table
- **Done when:** Someone who has never seen it starts, understands and plays in Twi, on a machine we did not choose.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** 0 ms on all four, but for replay: about 0.05 ms and a set amount of memory; off on Low.
- **In Rust:** Recording and packing for replay

### 7. Only if wanted (L each)

Two people editing, phones, playing together, players making their own.

- **Pieces:** Two people editing at once; Phones; Playing together; Players making their own
- **Where:** Everywhere
- **Needs:** His calls
- **Done when:** Set when chosen.
- **Cost a frame (Low, Medium, High, Ultra; a design estimate, not measured):** Not estimated.
- **In Rust:** Set when chosen

The costs are targets to design to. Each is measured before and after when it is built.

## Still his call

1. **What comes first.** Recommended: Safe, then the mission. Every later stage is made in this editor, by several sessions at once. (Other choices: The mission straight away.)
2. **The first mission.** Recommended: Kotoka to Osu with a passenger. It uses roads, cars, people and the map, which all work. (Other choices: A market delivery; Something else.)
3. **Playing together, one day.** Recommended: No, but do not block it. Decided late, it means rebuilding stage 4. (Other choices: Yes, plan for it before stage 4; Never.)
4. **How police learn of a crime.** Recommended: Someone must see and report it. It fits a street that already notices things. (Other choices: At once, as stars.)
5. **First languages.** Recommended: English and Twi. One real translation proves the system; the rest is then words. (Other choices: English, Twi, Ga, Ewe, Hausa and French at once; English only for now.)
6. **Phones.** Recommended: Measure Low on one phone first. Nobody knows yet whether a phone can carry it. (Other choices: Plan for them now; Leave them out.)
7. **Error reports from players.** Recommended: Keep them on the player's machine until we publish. Nothing to run and nothing private sent. (Other choices: Send them to us, with a yes from the player.)

## Not verified

- Every link marked (s): 41 pages known from search results only. 11 were read.
- Lines that say "unverified": no outside page was looked up.
- Xbox's guide is kept as an archive at the address linked; the current one is on docs.xbox.com. Its lines on volumes and subtitles were seen in a search result, not on the page read.
- Whether our own build of the physics gives the same result on every machine. The library's page speaks of its own browser build.
- Sizes and frame costs are estimates. Nothing was measured.
