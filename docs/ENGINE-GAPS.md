# What the engine still needs, and the order to build it

26 Dec 2026. The research, the links and Kobina's open choices are in
[`docs/research/engine-gaps/README.md`](research/engine-gaps/README.md), with a page to answer on
([`page/index.html`](research/engine-gaps/page/index.html)). This is the short form; the README is the one to change first.

28 already here (grouped), 15 half there, 17 missing. The eleven marked **done** were built on 27 Dec 2026; how to use each is in
[`docs/game/kit.md`](game/kit.md). Sizes are guesses by the pace of the sessions so far: S is days, M a week or two, L several weeks.

| Stage | Feature | State | Size |
|---|---|---|---|
| 1 | Saving by itself, and getting work back after a crash | missing | S |
| 1 | Stopping an old tab from saving over newer work | missing | S |
| 1 | Coming back when the graphics card resets | half | M |
| 1 | Error reports | **done** | S |
| 1 | Checks that run by themselves | half | M |
| 2 | Old saves that still open after a change | half | S |
| 2 | Areas that notice who enters | **done** | S |
| 2 | Saved games | **done** | M |
| 2 | Missions | missing | L |
| 2 | A maker for on-screen panels and menus | **done** | M |
| 2 | Pause menu and settings | **done** | S |
| 2 | Changing the keys, and a gamepad that shakes | half | S |
| 2 | Subtitles | missing | S |
| 3 | Named versions of the world, with what changed | missing | M |
| 3 | A check for broken links between things | missing | S |
| 3 | Prefabs: change one, change all | missing | M |
| 3 | Play from here, and keep what was changed | **done** | S |
| 3 | Watching a graph while it runs | **done** | M |
| 3 | Tables of values | **done** | S |
| 3 | A command line for testing | **done** | S |
| 3 | Showing physics shapes | **done** | S |
| 4 | Money, belongings and a wanted level | half | M |
| 4 | Conversations | half | M |
| 4 | Cutscenes | missing | L |
| 4 | People finding their way anywhere | half | L |
| 4 | Seeing and changing how people decide | half | M |
| 4 | Places people use, and daily routines | half | M |
| 5 | A material maker | half | L |
| 5 | An effects maker | half | M |
| 5 | Control over which movement plays | half | L |
| 5 | Sound indoors and behind walls | **done** | M |
| 5 | Camera shake and camera areas | missing | S |
| 6 | Access | missing | M |
| 6 | Languages | missing | M |
| 6 | Choosing the right quality by itself | half | S |
| 6 | Photo mode | half | S |
| 6 | Replay of the last minute | missing | L |
| 6 | Help and first steps | missing | S |
| 6 | Playing without a connection | missing | M |
| 7 | Two people editing at once | missing | L |
| 7 | Phones | half | L |
| 7 | Playing together | missing | L |
| 7 | Players making their own | missing | L |

## Next: small wins first

27 Dec 2026, looked for again in the code after the eleven were built. All are small (days). The most useful first; the first two protect everybody's work.

| | Feature | Why now |
|---|---|---|
| 1 | Saving by itself, and getting work back after a crash | Edits go only into the page until Save. Closing the tab or a crash loses them, with no word. |
| 2 | Stopping an old tab from saving over newer work | A Save writes the whole world file without looking whether it is newer than the tab. Several sessions share that file every day. |
| 3 | Checks that run by themselves | About 40 check scripts and no one command. First part only: one command that runs them, two browsers at a time, and prints pass or fail. |
| 4 | Camera shake and camera areas | Crashes, blasts and hard landings felt; the gamepad shakes with them. Trigger areas now exist, so an area can also set the camera. With a switch in Settings. |
| 5 | Changing the keys, and a gamepad that shakes | The keys are fixed in `src/game/input.ts`. The Settings panel and the editor's key window are there to build on. |
| 6 | Photo mode | Freezing and the free camera exist. Missing: a way in from the pause menu, and saving the picture. |
| 7 | Choosing the right quality by itself | Today a touch screen gets Low and everything else High. A short test at the first start would choose among all four. |
| 8 | A check for broken links between things | Tables, panels, areas and graphs now name one another, so a renamed one can break another quietly. A list of what points nowhere. |
| 9 | Subtitles | Panels can draw them now. Worth it once someone speaks a line. |
| 10 | Help and first steps | A few panels and areas: how to walk, drive and pause. Can be made in the editor with no code. |

After these, the larger ones worth most: **the city back after a graphics reset** (M; nothing watches for it), **prefabs** (M), then **missions** (L), whose
parts (areas, saves, panels, tables) are now there.

## The order

As planned on 26 Dec; what is marked **done** above is behind us.

1. **Safe** (M). Edits kept in the browser every few seconds and offered back; a warning on closing; an old tab stopped before it saves over newer work; faults written to one list; the city back after a graphics reset; one command for every check. *Done when:* Kill the browser mid-edit and the work is offered back. Force a reset and the view returns. One command prints pass or fail.
2. **One small mission, start to end** (L). Carry a passenger from Kotoka to Osu: a start, a goal, a way to fail, a saved result. With it, the pause menu, volumes, changeable keys and subtitles, all drawn with one set of screen parts. All words go in one table from the first day. *Done when:* A second mission is made in the editor with no new code.
3. **Build faster** (L). Prefabs first, since missions repeat the same groups. Then watching graphs run, tables, keeping changes from play, named versions, the link check. *Done when:* Change one stall group and every copy follows. A stopped graph shows why.
4. **A living story** (L). A map of walkable ground, places people use, conversations, cutscenes, then money and police who respond. *Done when:* Someone runs from you round a building, not into it. A scene with two people and three cameras is made in the editor.
5. **Looks, movement and sound** (L). One material library, an effects maker, rules for movement drawn in the editor, sound behind walls, camera shake. *Done when:* A new material, a new effect and a new movement rule, each made without code.
6. **Out to players** (L). Pick the quality by a short test, access, languages, help, photo mode, offline play, then replay. *Done when:* Someone who has never seen it starts, understands and plays in Twi, on a machine we did not choose.
7. **Only if wanted** (L each). Two people editing, phones, playing together, players making their own. *Done when:* Set when chosen.

Each new system starts by asking Kobina whether to research first (`CLAUDE.md`).
