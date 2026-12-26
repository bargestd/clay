# What the engine still needs, and the order to build it

26 Dec 2026. Asked for by Kobina: "make me a list of feature a game engine needs that we don't have and a plan to
execute it". Checked against the code that day: each line under "Missing" was searched for in `src` and `wasm`. A search can
miss something that goes by another name; the first job of each piece is to look again.

## Already here, so not on the list

A streamed city with levels of detail and culling, WebGL2 and WebGPU drawing, physics with ragdolls and vehicles,
crowds, traffic, a node-graph system (events, branches, delays), recorded and placed sound, day and night, weather, destruction,
animals, boats and swimming, minimap and waypoints, GLB import and export, a remesher, a model editor, a people editor, undo with history,
a frame-time overlay and benchmark flights, a gamepad for playing.

## Missing

Size: S is days, M a week or two, L several weeks, by the pace of the sessions so far (a guess, not measured).

### A. So work and players are not lost

| | What | Today | Size |
|---|---|---|---|
| A1 | **Autosave and recovery** | Save is by hand; the browser warns before closing and that is all | S |
| A2 | **Recovery when the graphics card resets** | Nothing listens for a lost WebGL context: the picture stays black until a reload | M |
| A3 | **Error reports** | A crash leaves only the browser's console | S |
| A4 | **Tests that run by themselves** | Many check tools, each run by hand; nothing runs them all on a commit | M |

### B. To make a game out of the city

| | What | Today | Size |
|---|---|---|---|
| B1 | **Saved games** | Every start is a new one | M |
| B2 | **Trigger areas and markers** | Graphs start from hits, people and vehicles, not from entering a place | S |
| B3 | **Missions** | No objectives, steps, success, failure or rewards | L |
| B4 | **Money, belongings, a wanted level** | None as rules; police exist only as vehicles and people | M |
| B5 | **Dialogue and subtitles** | Voices play; nobody can hold a conversation | M |
| B6 | **Cutscenes** | A timeline exists for one person's poses only: none for cameras, several people, sound and events | L |
| B7 | **People finding their way anywhere** | Walkers follow drawn paths; there is no map of walkable ground for chases, fleeing or going round things | L |
| B8 | **Behaviour editor** | What people decide is in Rust; it cannot be seen or changed in the editor | M |

### C. To make things faster in the editor

| | What | Today | Size |
|---|---|---|---|
| C1 | **Prefabs** | A group can be copied, but a change to one does not reach the others | M |
| C2 | **Material editor** | Materials are picked and tuned in panes, not made; the research for one library is done (`docs/research/surfaces-editor`) | L |
| C3 | **Effects editor** | Effects are chosen from ready kinds | M |
| C4 | **Animation graph** | Which clip plays, and the blends between, are in code | L |
| C5 | **Debugging graphs while playing** | No stopping at a node and stepping | M |
| C6 | **Play from here, and keep changes made while playing** | Play starts at the player's spawn; what is moved while playing is not kept | S |
| C7 | **Versions of the world** | One saved world, with git behind it; no named versions, no picture of what changed | M |
| C8 | **Two people editing at once** | The last save wins | L |

### D. For players

| | What | Today | Size |
|---|---|---|---|
| D1 | **Pause menu and settings** | Quality sits in the developer's bar | S |
| D2 | **Changing the keys, and a gamepad that shakes** | Keys and buttons are fixed | S |
| D3 | **Access** | No larger text, colour-blind signs, hold-or-press choice, or less camera shake | M |
| D4 | **Languages** | English in the code. Twi, Ga, Ewe, Hausa and French need the words taken out first | M |
| D5 | **Photo mode and replay** | Freeze frame and a free camera are there; no recording of the last minute | M |
| D6 | **Playing without a connection** | Nothing is kept for offline | M |
| D7 | **Phones: touch controls** | None; whether a phone can carry Low is not known | L |
| D8 | **Playing together** | None. The physics and street would have to give the same result on every machine | L |

## The order

Each stage ends with something that can be used, and goes through the performance gate like any feature.

1. **Safe** (A1, A2, A3, A4). First, because everything after it is made in this editor and any session can break any other's work.
   Autosave goes into the new editor's Saving settings. *Done when* a browser killed in the middle of an edit gives it back, a forced
   context loss comes back without a reload, and one command runs every check.
2. **One small mission, end to end** (B1, B2, B3's first half, D1, D2). Drive a passenger from Kotoka to Osu, with a start, a goal, a way
   to fail and a saved result, made with graph nodes in the editor and no new code for the mission itself. *Done when* a second mission
   can be made without a programmer.
3. **Build faster** (C1, C6, C5, C7). Prefabs first: missions and street scenes repeat the same groups.
4. **A living story** (B5, B6, B7, B4, B8). Walkable ground is made in Rust from the terrain, roads and solids the game already
   has, by chunk. Cutscenes grow out of the people editor's timeline.
5. **Making looks** (C2, C3, C4). The material library's open choices (his calls, on the research page) come before C2.
6. **Out to players** (D3, D4, D5, D6). D4's words are taken out of the code as each screen is made from stage 2 on, which is cheaper than at the end.
7. **Only if wanted** (C8, D7, D8). Each changes how the engine works underneath. Playing together should be decided before stage 4 ends.

Each new system starts by asking Kobina whether to research first (`CLAUDE.md`).
