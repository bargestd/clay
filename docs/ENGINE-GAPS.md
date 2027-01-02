# What the engine still needs, and the order to build it

26 Dec 2026. The research, the links and Kobina's open choices are in
[`docs/research/engine-gaps/README.md`](research/engine-gaps/README.md), with a page to answer on
([`page/index.html`](research/engine-gaps/page/index.html)). This is the short form; the README is the one to change first.

30 already here (grouped), 15 half there, 15 missing. Those marked **done** were built on 27 Dec 2026 and 2 Jan 2027; how to use each is in
[`docs/game/kit.md`](game/kit.md). Sizes are guesses by the pace of the sessions so far: S is days, M a week or two, L several weeks.

| Stage | Feature | State | Size |
|---|---|---|---|
| 1 | Saving by itself, and getting work back after a crash | **done** | S |
| 1 | Stopping an old tab from saving over newer work | **done** | S |
| 1 | Coming back when the graphics card resets | half | M |
| 1 | Error reports | **done** | S |
| 1 | Checks that run by themselves | half | M |
| 2 | Old saves that still open after a change | half | S |
| 2 | Areas that notice who enters | **done** | S |
| 2 | Saved games | **done** | M |
| 2 | Missions | missing | L |
| 2 | A maker for on-screen panels and menus | **done** | M |
| 2 | Pause menu and settings | **done** | S |
| 2 | Changing the keys, and a gamepad that shakes | **done** | S |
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
| 5 | Camera shake and camera areas | **done** | S |
| 6 | Access | missing | M |
| 6 | Languages | missing | M |
| 6 | Choosing the right quality by itself | **done, 2 Jan 2027** (`docs/game/kit.md`, 15) | S |
| 6 | Photo mode | **done** | S |
| 6 | Replay of the last minute | missing | L |
| 6 | Help and first steps | missing | S |
| 6 | Playing without a connection | missing | M |
| 7 | Two people editing at once ([planned](research/studio/README.md)) | missing | L |
| 7 | Phones | half | L |
| 7 | Playing together | missing | L |
| 7 | Players making their own | missing | L |

## Next: small wins first

27 Dec 2026, looked for again in the code after the eleven were built. All are small (days), the most useful first. The first three of that list
are built since: work kept by itself, the guard against old tabs, and one command for the checks (`npm run check`; running it unasked is left).

| | Feature | Why now |
|---|---|---|
| 1 | Camera shake and camera areas, **done** 2 Jan 2027 | Crashes, blasts and hard landings felt; the gamepad shakes with them. Trigger areas now exist, so an area can also set the camera. With a switch in Settings. |
| 2 | Changing the keys, and a gamepad that shakes, **done** 2 Jan 2027 | Settings, Keys and buttons: every key and gamepad button can be changed, clashes are named, and prompts show the key as it is. Exported games have it too, with a pause menu. |
| 3 | Photo mode, **done** 2 Jan 2027 | From the pause menu: the game stands still, the camera flies up to 30 or 40 m, and the picture is saved. Exported games have it too. Not aboard a jet, and walls do not stop the camera. |
| 4 | Choosing the right quality by itself, **done** 2 Jan 2027 | At the first start a test of a tenth of a second picks among all four; what a player chooses is never changed, and Settings has a button to test again. Exported games have it too. Tried on one Mac only: what other devices get is a sum. |
| 5 | A check for broken links between things | Tables, panels, areas and graphs now name one another, so a renamed one can break another quietly. A list of what points nowhere. |
| 6 | Subtitles | Panels can draw them now. Worth it once someone speaks a line. |
| 7 | Help and first steps | A few panels and areas: how to walk, drive and pause. Can be made in the editor with no code. |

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
