# The engine's kit: how to wire each piece in

27 Dec 2026. Eleven pieces a game on this engine can use. None of them knows about this game. Each is reached three ways:

- **in a graph** (＋ ▸ Graphs): nodes, no code. Every node is in [`nodes.md`](nodes.md);
- **in the editor**: a window, a tool or a menu;
- **in code**: `game.kit` (`src/game/kit/index.ts`) and the small files beside it.

A new game calls `wireKit` once (`src/game/kit/wire.ts`; `src/main.ts` shows it) and has all of them.

| Piece | In the editor | In a graph | In code |
|---|---|---|---|
| Saved games | Play's arrow ▸ Play a saved game | Save the game, Load a game, When a saved game is loaded | `kit.save(slot)`, `kit.load(slot)` |
| Physics shapes | Bug button ▸ Physics shapes | | `kit.showShapes(on, kinds, reach)` |
| Tables of values | ＋ ▸ Tables | Table cell, has row, rows, row | `cell(table, row, column)` |
| Error reports | ＋ ▸ Errors, and the red count in the status bar | | `fault()`, `did()` in `src/core/faults.ts` |
| Areas | Toolbox ▸ Trigger Area | When someone enters an area, leaves an area | `kit.onArea(f)` |
| Play from here, keep changes | Right-click ▸ Play from here; Play's arrow | | `kit.place({x, y, z, heading})`, `kit.touched` |
| Watching a graph | The eye in Graphs | any graph | `kit.watch(graph, stops, f)` |
| Panels and menus | ＋ ▸ Panels | Show panel, Hide panel, Set panel text, Set panel number, When a panel's button is pressed | `kit.show(id)`, `kit.hide(id)`, `kit.set(id, name, value)` |
| Pause menu and settings | ＋ ▸ Panels ▸ Paused, Settings | as any panel | `defineSetting(…)`, `onSetting(key, f)` |
| Command line | ` while playing | | `command({name, args, help, run})` |
| Camera shake, and areas that set the camera | a trigger area's Properties ▸ The camera in it | Shake the camera | `kit.shake(0 .. 1, where?)`; in a script `this.world.shake(0 .. 1)` |
| Keys and buttons the player can change | ＋ ▸ Panels ▸ a part **Keys and buttons** | `{key:use}` in any text | `defineKeys([…])`, `isDown(keys, id)`, `keyText('{key:use}: get in')` |
| A question while the game goes on | | | `game.ask.put({ title, choices: [{ label, more?, do }] })`, `game.ask.away()` |
| Photo mode | ＋ ▸ Panels ▸ a button that **Opens photo mode** | | `kit.photo()` |
| Picking the quality | ＋ ▸ Panels ▸ a choice of **Picture quality**, a button that **Tests this device** | | `pickQuality`, `qualitySetting`, `watchPick` in `src/core/pick.ts` |
| Sound behind walls | | | `Quality.hearing` |

## 1. Saved games

What is kept: the player and where they stand, what they hold, the game's vehicles, the time, the rain, and **every graph variable marked
to be saved** (`"save": true` on the variable). They sit in the player's browser.

- Keep something of your own: mark the variable in the graph. From code on the page: `savesToo('name', take, put)`.
- A graph that must set itself right afterwards starts from **When a saved game is loaded**.
- The game also saves itself, every five minutes unless the player's setting says otherwise.
- Not kept: dents, broken things, a vehicle's paint.

## 2. Physics shapes

Coloured lines over the world, by kind: ground, buildings, props, vehicles, people and so on. Only what is near the player (10 to 120 m) and only
while the game runs. A new kind is a name and a colour in `src/game/kit/shapes.ts` and its number in `wasm/accra-phys/src/shapes.rs`.

## 3. Tables of values

A table is one file, `src/game/tables/<id>.table.json`. A column holds a number, a whole number, yes or no, text, or one of a list; a cell
that does not fit is refused. Rows paste in from a spreadsheet and a CSV goes out and comes back. In a graph, **Table cell** takes the table, the
row's name and the column's. A cell that is not there gives 0, no or nothing, never an error. There are no tables yet: this game has nothing in one.

## 4. Error reports

An error on the page or in a worker is kept once, with how often, when, where in the world, and the last things that were done. **Copy this
one** gives text to send. Nothing is sent anywhere by itself. Code adds a line to "what had just been done" with `did('…')`.

## 5. Areas that notice who enters

Draw round a place; Properties says who it notices (the player, the game's people, its vehicles) and from what depth to what height. In a graph,
**When someone enters an area** takes the area's name. An area renamed must be renamed in the graph too; Properties shows which graphs name it.
Looked at ten times a second. People and cars of the street crowd do not set areas off, only the game's own.

## 6. Play from here, and keep what was changed

**Play from here** stands the player where you right-clicked, facing the way you look. While you play, values changed **by hand** are remembered:
the game's values, the physics' numbers, a graph's variables (from Graphs, a settings slider or the command line). What a graph changes is not.
When the game stops, a list asks which to keep. They are written into the graphs: the "Set game value" or "Set physics value" node that has
the value already, or a new one at the end of **The world's values** or **The physics' numbers**.

## 7. Watching a graph while it runs

Press the eye. Nodes light as the game reaches them, with how many times, and each wired input shows what it was given last. The dot at a node's
corner stops the game there; **Go on** runs to the next stop, **One node on** goes one. What runs is the graph as it was when the game loaded,
not what has been drawn since. Stopping needs a page that may share memory with its workers; the dev server's pages may.

## 8. Panels and menus

A panel is one file, `src/game/screens/<id>.screen.json`, made of parts: box, text, button, bar, slider, switch, choice, picture, line, space,
saved games, list, scroll, tabs, text box, ring or dial, piece. The look they share is `theme.json` (the **Look** tab). Tried and proved on `/playground/panels.html`, with six
panels that are files alone (an inventory, a shop, a talk, a quest log, a race, its results); open them in the window at `/playground/editor.html?panels=samples`.

- **Layout**: a part pinned to a corner or stretched along an edge of the screen, or in a box: down, across, wrapped, a grid, one over another. Each part is as wide and high as
  what is in it, a share of the room left, or so many pixels, with a least and a most. What differs on a narrow screen is kept apart (`narrow`).
- **Looks**: a part's own, over a named style, over the theme. Pointed at, pressed, focused, chosen and greyed out keep only what differs, and so does **If** (`health < 0.25`: red).
- **Values**: `game.` (what code and graphs gave; the plain name does too), `table.`, `setting.`, `panel.` (the panel's own), `item.` (the row), `in.` (a piece's setting). In braces they
  may be a sum: `{item.price * panel.amount | money}`, with `+ - * /`, comparisons, `and or not`, `if min max round sum count`. After the bar is the way it is written.
- **Ways of writing** are the game's own, made in the **Look** tab: a sign before or after, how many places. The one called `money` is what prices use; with none, money is a plain number.
- **Lists** repeat what is in them for each row of a table, or of a list a graph or code gave (`kit.list`): filtered, sorted, the first so many, one chosen, something else when empty.
  Of more than 50 rows only those in view are made.
- **Rules**, on any part and on the panel: **When** (pressed, pointed at, left, changed, opened, closed, every so often, becomes true), **Only if**, **Do** in order, with If and Else: set a
  value, open, close, show, hide, a menu sound, wait, tell the game, ask the game. A panel never changes the game's money: it asks, and the game answers (`kit.on`, or the graph
  nodes **When a panel asks** and **Answer the panel**).
- **Pieces** (`<id>.piece.json`): a part kept once and placed in many panels, each copy given its own settings and keeping only what differs. **Keep as a piece** makes one of a part.
- **Moves**: how a part comes, goes and changes (fade, slide, grow, count up), made and named in the **Look** tab. None where the player's computer asks for less movement.

- **Text that changes**: write `{name}`. The engine fills in `speed`, `hour`, `place`, `energy`, `driving`. Any other name is given by a graph
  (**Set panel text**) or `kit.set`.
- **A button** can do one thing by itself (close, open another panel, save, load, leave) and always tells the graphs too.
- **A menu** (the switch on the Panel tab) holds the game still and takes the mouse, the keys and the gamepad; each of the three can be had alone. The arrows or the stick go to the
  nearest part that way, the shoulders (Page Up and Page Down) turn the page of tabs.
- Two names mean something: `pause` opens on Esc, `start` opens as the game starts.
- **Its sounds** come with it: a step, a press, a switch, a slider, opening and shutting (`src/sound/menu.ts`; the player's "Menus" slider sets how loud).

## 9. Settings

`defineSetting({ key, label, doc, kind, def, … }, apply)` makes one; a slider, switch or choice in any panel then sets it
(`"bind": "set:<key>"`), and it is kept for the player. `"bind": "value:<key>"` sets one of the game's values instead, which is not kept.

## 10. The command line

The key left of 1. `help` lists everything; Tab finishes a word. `go Osu`, `time 18:30`, `weather rain`, `spawn`, `set world.gravity 3`, `slow 0.2`,
`shapes`, `table`, `panel`, `save`, `load`, `vars`, `errors`, `stats`. A system adds its own with `command(…)` (`src/game/kit/commands.ts`). It is
not in the game that ships.

## 11. Sound indoors and behind walls

Nothing to wire: every sound of the game goes through it. Rays from the ear find how shut in the listener is and what stands before each sound.
A sound behind a wall is quieter and duller; a room gives its own echo. `Quality.hearing` is the number of rays a tick: 1, 1, 2, 4 from Low to
Ultra, 0 for off. Street cars' engines are dulled only by how shut in the ear is, not each by its own wall.

## 12. Camera shake, and areas that set the camera

**Shaken by itself**: the player's crashes, hard landings and blasts near them, in a vehicle, on foot and in a jet. Nothing to wire.

**Your own kinds** (2 Jan 2027): select **Camera shakes** in Scene entities. New shake, then its name, how far and how fast, how long, and the
gamepad's two motors; Try it shows it at once. Under **What sets them off** a crash, a blast and a shaking area each take one of yours, the plain
shake, or nothing. A script names one: `this.world.shake(0.6, 'Quake')`. Not yet: a kind named in the graph node, in Rust, Zig or C++, or by one
area alone. Kept in world.json `shakes`; the numbers are `src/camera/shakeKinds.ts`.

- **Shaken when you say so**: the graph node **Shake the camera**, or `this.world.shake(0.6)` in a script (Rust: `me.shake(0.6)`, the same in Zig
  and C++). 0.3 is a knock, 1 a blast. From the engine's own code: `shaking.add(strength, metresOff, reach)` (`src/camera/shake.ts`).
- **The gamepad shakes with it**, where the browser can (Chrome and Edge with most gamepads; Safari and Firefox often cannot, and nothing happens).
- **The player's two switches**: Settings, "Camera shake" and "Gamepad shakes". Somebody whose computer asks for less motion starts with the
  first one off.
- **An area can set the camera**: draw a trigger area, and in Properties turn on **Sets the camera**. Sees wider or closer, shakes all the while,
  farther back, higher, tipped, or **Stand where I look from now**: it stays there and turns after the player, as a fixed camera in a room. How
  long it takes to get there and back is set there too. Of two areas at once, the one come into last has it.
- **Where whoever plays is the camera itself** (a game made from an empty project, and its exports), an area can make it see wider and shake it. The
  rest needs somebody to follow.
- `Quality.cameraShake` is how strong it is, 1 on every preset; 0 and none of it is fetched.

## 13. Keys and buttons the player can change

**In Settings** of every game, exported ones too: Keys and buttons. Press one, then the new key, mouse button or gamepad button. What is on it
already at the same moment is named, to swap or to leave; Delete takes a key away, Esc leaves it as it was, and one button puts all back.

- **Say what your game does**, once, where its code starts (`src/game/kit/keys.ts`):
  `defineKeys([{ id: 'jump', label: 'Jump', group: 'On foot', where: 'foot', keys: ['Space'], pad: 0 }])`. It is then in the list. Keys are by their
  place on the board (`KeyW`), two at most; `pad` is the button's number. `where` says when it can be done: two things clash only where they share a word.
- **Ask for it by name**: `isDown(held, 'jump')` with the keys that are down, `isKey(e.code, 'jump')` for one just pressed, `boundPad('jump')` for the button.
  Code written for fixed keys keeps them: what was pressed goes through `asKey(e.code, 'jet')` once, and comes out as the key it knows.
- **Name it on the screen**: `{key:jump}` in a panel's text or a line said in play becomes the key as it is now, or the button while a gamepad is played with.
- **The list itself** is a part for any panel (`keys`); Accra's is `src/game/screens/keys.screen.json`, an exported game's `src/player/screens/keys.screen.json`.
- Esc, F5, F11 and F12 stay the browser's. Kept in the player's browser (`clay.keys`).

**An exported game has a pause menu** since then: Esc, or the button at the top left. Its panels are in `src/player/screens`, fetched the first time.

## 14. Photo mode

**In the pause menu**, exported games too. The game stands still, the panels go, and the camera flies free: the free camera's own keys, a drag to look, the
wheel for the lens, a tilt, a gamepad's sticks. Enter (or A) saves the picture to the player's machine as a PNG named after the game, the day and the time. Esc
goes back to the pause menu, and the view is where it was.

- **To offer it somewhere else**: a button in any panel with **Opens photo mode**, shown only while it can be used if its "only while" is `photo`. From code, `kit.photo()`.
- **For a page of your own on the engine**: give the game `photo()` (`src/game/kit/menus.ts` MenuHost) with its canvas, its camera, a `FreeCamera` and a `MouseNav`, and call
  `kit.drawn(dt)` last in the frame, after the picture is drawn. A view that is not free has to let go of the camera when it is told `free(true)`.
- **How far it flies** is `Quality.photoReach` (30 m on Low and Medium, 40 m on High and Ultra; 0: no photo mode). It stays above the ground; walls do not stop it.
- It is drawn at the preset's full sharpness, whatever the frame rate had it at.

## 15. The quality picked by itself

**At the first start** a game gives the graphics card a little work, for about a tenth of a second, and starts on the best of Low, Medium, High and Ultra that should hold
60 pictures a second on that screen. It is kept in the browser and not made again, unless the screen is another one. Nothing to wire: exported games have it.

- **The player comes first.** A quality chosen in Settings is kept and never changed by the test. **Pick the quality for me** in Settings forgets it and tests again. `?q=high` in the
  address comes before both.
- **Together with the sharpness that holds the frame rate** (`src/core/frameHold.ts`): that answers a heavy moment inside a quality. If it has to stay at its softest for
  half a minute and is still late (the first minute, while the world comes in, does not count), the next start is one quality lower, where the test had picked. Nothing changes in the middle of a game. (Accra; an exported game has no such scale yet.)
- **Phones and tablets, and machines with four cores or fewer, get Medium at most**: for their memory and loading, which the test does not see. A player can still choose more.
- **For a page of your own**: `getQuality(params, pickQuality(params))` at the start, `qualitySetting(q.preset, reload)` once, and `watchPick(…)` where there is a frame hold.
- What each quality costs is the table `COST` there, measured in Accra. A much lighter game gets less than it could: put its own numbers in.
- To try it: `/playground/quality.html`.

## What it costs

Nothing in the frame for any piece that is not in use. Areas: a look ten times a second, none with no areas. Shapes and watching: only while
switched on. Camera: 27 KB fetched once; under 0.01 ms a frame while it shakes, nothing while it does not. Panels: what the engine fills in is looked at ten times a second while a panel that shows it is open, the rest wakes only what reads it; no frame is asked for but by a dial or a move on its way. Numbers: [the worklog](../worklog/2026-12-27-engine-kit.md).

## Checks

`node tools/kitcheck.mjs` (the kit in a playground), `node tools/panelcheck.mjs` (panels and their window, and the old ones to the pixel), `node tools/playcheck.mjs` (playing from the editor in the city),
`node tools/editor/enginecheck.mjs` (the windows), `node tools/game/cameracheck.mjs` (the camera), `node tools/game/keyscheck.mjs`
(the keys), `node tools/game/photocheck.mjs` (photo mode), `node tools/game/qualitycheck.mjs`
(the quality picked by itself). Each about a minute or less, against the dev server.
