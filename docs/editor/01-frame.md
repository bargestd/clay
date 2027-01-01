# 1. The frame

Everything around the city: the bars, the list, the dock, the windows and the menus. The same frame holds every editor.
What each tool does is in [2. Tools](02-tools.md); what the dock shows for a picked thing is in [3. Properties](03-properties.md).

Contents: [Opening and closing](#opening-and-closing) · [The screen](#the-screen) · [Top bar](#top-bar) ·
[Clay menu](#clay-menu) · [Tabs](#tabs) · [Undo and history](#undo-and-history) · [Save](#save) ·
[Options bar](#options-bar) · [Toolbox](#toolbox) · [Camera bar](#camera-bar) · [The list](#the-list) ·
[The dock](#the-dock) · [Assets](#assets) · [Sounds](#sounds) · [Find any tool](#find-any-tool) ·
[Settings](#settings) · [Keyboard](#keyboard) · [Status bar](#status-bar) · [Debug](#debug) · [The view](#the-view) ·
[Right-click menus](#right-click-menus) · [Inspecting one thing](#inspecting-one-thing) · [What is remembered](#what-is-remembered)

## Opening and closing

- **T** opens Clay and closes it. When it is closed, the status bar has an **Edit** button that opens it too.
- **Play** (top right) closes Clay and puts you on foot where the camera is looking. **T** closes it and leaves you flying.
- The editor is only in the development version of the game. A shipped build does not contain it.
- If the page reloads while you are editing, Clay opens again at the same view with the same tool (for up to 12 hours,
  in the same browser tab).
- While a document covers the city, the city is held still underneath it.

## The screen

![The whole editor](img/now-editor.jpg)
![Something picked](img/now-picked.jpg)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ Clay ▾ │ City │ other tabs … │ ＋        find  undo  redo   Save    ▶ Play    │ top bar
├───────────────────────────────────────────────────────────────────────────────┤
│ tool │ its options …                                    what to do next (grey) │ options bar
├──────────┬──────────────────────────────────────────────────┬──────────────┬──┤
│ The list │ ▮ toolbox                            camera bar ▬ │ Properties   │▫ │
│ (the     │                                                  │ Materials    │▫ │
│  list)   │                 the view                         │ Bridges      │▫ │
│          │                                        axes gizmo │ Graphs …     │▫ │
│ search ⛛ │                                                  │ (the dock)   │  │ rail
├──────────┴──────────────────────────────────────────────────┴──────────────┴──┤
│ ⌕   place   fps      selected  history       blocks  view modes … quality  ⚙ │ status bar
└───────────────────────────────────────────────────────────────────────────────┘
```

Hold the pointer on any button for its name, its key and a line on what it does. If a button is greyed, the tooltip says
why ("Not available: …").

## Top bar

![Top bar](img/now-top-bar.jpg)

Left to right:

| Control | What it does |
|---|---|
| **Clay ▾** | The [Clay menu](#clay-menu) |
| **City**, then other tabs | What is open. See [Tabs](#tabs) |
| **＋** New or open | Make a model, or open another editor |
| Note | "Reloading the city…" while that runs |
| **Magnifier** | [Find any tool](#find-any-tool), ⌘K. City only |
| Document's own buttons | Shown when a tab brings its own (the model editor, Adam) |
| **Undo / Redo** | A click: one step. Held down: the list of steps. See [Undo and history](#undo-and-history) |
| **Save** / **Saved** | "Save" when something is unsaved; "Saved" and quiet when nothing is |
| **▶ Play** | Closes Clay and plays on foot |

## Projects

`project.html` lists the projects in `projects/`, and the city. **New project** makes one from its name and opens it: a sky, a sun and a floor of one block. **Built for** under it says what the project is for: Web (ticked), Mac, Windows, Xbox, PlayStation 5; Settings, Builds changes it later. Its tab in the top bar has its name.

| In a project | |
|---|---|
| Tools | Select, move, turn, stretch, zoom, lights, Assets |
| Floor ▸ Look | Its colour, and the lines every 10 m |
| Floor ▸ Blocks | A small map, north up. **+** adds the block there; a block with nothing in it is taken out with a click |
| Assets | The engine's own library, and what you import |
| Save | Into the project's own folder |
| Not there yet | Play, sounds, graphs, tables, panels, trigger areas, roads, walls, plants, water |

**In the desktop app** the top bar is the window's own: any part of it that is not a button moves the window. With the editor shut, a strip 30 px high along the top does.

**A right-click on the bar**: Minimise, Zoom and Full screen (desktop app only), New or open, Dock tabs, Find any tool, Projects, Settings, Keyboard shortcuts. On a tab: Close, Close the others, Close those to the right; a tab with unsaved changes stays open. On **Clay ▾**: its menu.

## Clay menu

![Clay menu](img/now-clay-menu.jpg)

| Item | Key | Notes |
|---|---|---|
| Save, Undo, Redo | ⌘S, ⌘Z, ⇧⌘Z | Missing in a tab that keeps its own history (its buttons are in the bar) |
| Duplicate, Delete | ⌘D, Del | City only; greyed until something is picked |
| List | ⌘\ | Ticked when the list is showing |
| Dock tabs ▸ | | Every dock tab, ticked when it is there. Then **New group (n of 5)**, **Dock every window back**, **Put every tab back where it began** |
| Assets, Sounds | | Open their windows |
| Files ▸ Download the edit files | | Saves copies of the edit files to your downloads |
| Files ▸ Open a world file | | **Replaces the edits** with the file's and loads the page again |
| Files ▸ Export the block as a GLB | | The isolated blocks, or the block in the middle of the view. Brought back through Assets, it stands where it came from |
| Throw away unsaved changes | | Loads the page again as last saved, after asking. Grey when everything is saved |
| Reload the city from its files | | Remakes the city in place, without reloading the page. See below. In a project: loads the page again |
| Projects | | The start page: [projects of your own](#projects) |
| Builds | | In a project of your own: Settings, on its Builds page |
| Settings | ⌘, | [Settings](#settings) |
| Keyboard shortcuts | | Settings, at the Keyboard page |
| Copyright and map data | | Credits, model licences and the map's licence. Esc, × or a click outside closes it |

**Reload the city** fetches the packed city again and remakes each chunk, under a cover that counts the chunks left. Keys and
pointer are blocked meanwhile; it can take up to two minutes. It does **not** read again: terrain, sky, water or the
hand-written building specs. Those need a page reload. A road bake that finishes while you work swaps itself in with no
cover and says so in the status bar.

## Tabs

**City** is always first and cannot be closed. Every other editor opens as a tab beside it, with its own list, tools,
dock and undo.

- Click brings a tab forward. **×** or a middle-click closes it. A dot means changes that are not saved.
- Opening something already open brings its tab forward.

**＋** offers:

| Under | Item | Opens |
|---|---|---|
| Make or edit | New model | An empty model in its own tab → [4. Models](04-models.md) |
| | New model, in the city | An empty model made in place in the city |
| | Open a model file | A model file from the computer |
| Open | People (Adam) | → [5. Adam](05-adam.md) |
| | People library | → [6. Vehicles, people, graphs, blocks](06-vehicles-people-graphs-blocks.md) |
| | Vehicles | → the same chapter |
| | City blocks (G) | → the same chapter |
| | Graphs | → the same chapter |
| | Tables | Rows and columns of values the game reads → [10](10-engine-windows.md) |
| | Panels | On-screen panels and menus → [10](10-engine-windows.md) |
| | Errors | What went wrong while the game ran → [10](10-engine-windows.md) |

The small arrow beside **Play**: Play from the middle of the view, Play a saved game, Keep what you changed, Stop the game. A right-click in
the view has **Play from here**.

Over the view of a tab stand small **chips**: what you are looking at (View or Edit, Studio or In the game, Graph or JSON). Its list has a
search at the top and a count beside its title.

While another tab is in front, the only city keys that work are save, undo, redo, the list and settings. The rest belong
to that editor.

## Undo and history

- ⌘Z and ⇧⌘Z (or ⌘Y) go one step. **Hold the button down** (or right-click it) for its list, nearest step first, numbered.
- Resting on a step marks every step before it as well: a click takes them all, and the bottom line says how many.
- ↑ ↓ Home End move, Enter takes, Esc or a click outside closes.
- **Clear undo history**, **Clear redo history** and **Clear all** ask for a second click. They empty the list only; what
  you made stays.
- A slider drag is one step, not one per movement.

## Save

⌘S writes the city's edits into two files, `public/edits/city-edits.json` and `public/edits/world.json`. The status bar
answers "Saved to public/edits…", or "Not saved: …" with the reason. On a static build, with nowhere to write, it says
"Saved in this browser". Only Save changes the files; the count of unsaved edits is in the status bar.

**What is not saved is kept.** A moment after each edit, what you changed goes into the browser's own store. Nothing to switch on.

| What happens | What you see |
|---|---|
| The browser or the machine stops | The next time Clay opens: **Bring back unsaved work?**, with a list of what it is. Untick what you do not want. **Later** asks again next time, **Throw away** asks for a second click |
| Something of it was changed in the file since | It says "changed since" and starts unticked |
| The page loads again | It comes back by itself: "Your unsaved work is back" |
| You close the tab | The browser asks first. Leave all the same, and it is offered next time |
| You want none of it | Clay's menu ▸ **Throw away unsaved changes** |

**Somebody else saved while you worked** (another tab, another session): your Save does not write over theirs. Both go in together, and the status
bar says so. Theirs shows when you load the page again. Where both changed the same thing, **Somebody else changed these too** lists only those:
ticked is yours, unticked is theirs. **Do not save** leaves the file alone.

Tables, panels, graphs and models have no such keeping yet: closing the tab asks, and that is all.

Models, vehicles, Adam and graphs save to their own files, each described in its chapter.

## Options bar

![Raise in hand](img/now-options.jpg)

Left: the tool in your hand. Then its options, from the brush radius to the kind of wall. An ⓘ holds longer notes.
Right, in grey: what to do next. The grey line can be switched off in Settings.

With ground selected, a **Deselect** button (⌘D) joins the bar. For drawing tools it shows **✓** (end or close it),
**↶** (take back the last point) and **✕ Drop** (abandon it). Every tool's options: [2. Tools](02-tools.md).

## Toolbox

![Toolbox](img/now-toolbox.jpg)
![The Roads tray](img/now-tray.jpg)

The upright strip at the top left of the view. In order: Select, Move, Turn, Stretch · **Ground, Plants, Build, Water,
Roads, Bridges, Scene** · Place Asset, Sound Emitter.

- A button with a small corner mark is a family, and shows **the tool of it you used last** (kept when you come back; its own icon
  until you have used one). A click takes that tool in hand and opens the tray with the rest, grouped under headings.
- **With one tray open, the pointer over another family opens that one**: at once going up or down the toolbox, after a short
  rest going across, so crossing a button on the way to an open tray does not change it.
- **To move the toolbox**, bring the pointer to its top edge. A dotted handle grows out of it; drag it. Double-click puts the toolbox back.
- Where the view is too short, it folds into two to four columns.
- **Place Asset** opens and closes Assets, **Sound Emitter** opens and closes Sounds. Place Building opens Assets at Buildings.
- A tool that cannot work now is greyed, and the tooltip says why.

## Camera bar

Top right of the view.

| Tool | Key | What a drag does |
|---|---|---|
| Orbit Camera | O | Turns about the ground in the middle of the view |
| Pan Camera | H | Slides the view. Up and down moves the camera up and down, never nearer |
| Fly Camera | none | Looks round. W A X D fly, Space goes up, Q down, Shift is faster |
| Zoom | Z | Right or up zooms in. Click steps in, ⌥-click steps out |

The mouse also works with any tool in hand; see [The view](#the-view).

## The list

Three small tabs in one pane (since 31 Dec 2026). It stands on the left. In Settings it can be a dock tab instead. ⌘\ shows and hides it.
Its menu (⋮, at the end of the tabs): open or close every folder, put the list in the dock or back, hide it.

| Tab | Holds |
|---|---|
| **Scene entities** | What stands in this world, and how many |
| **Drive** | Folders on this computer, to take models from. Nothing in them is part of the project until it is imported |
| **Project** | The files the project owns, used or not, and what of the library stands in it |

### Scene entities

![The list](img/now-list.jpg)

Everything in the city that can be edited, in folders: Sounds, Road signs, Bridges, Rivers, Water features, Flags, Street
lights and signals, Effects, Grass, Beach sand, Fishing beaches, Settlements, Planted areas, Hedges, Drains, Dropped
kerbs, Drawn surfaces, Drawn markings, Drawn kerbs, Placed gates, Drawn walls and fences, Lights, Text, Tunnels, Power
lines, Placed assets, Placed buildings, Hand-built models, Road edits, Named areas, Road structures, Street life, City,
Water bodies, Sea, Ground, Painted ground, Sculpted ground, Sky, Placed plants.

**A row**

| Part | What it does |
|---|---|
| Grip (on hover) | Drag to reorder, or into a folder |
| ▸ | Opens and shuts a folder |
| Icon, name | Click picks. A shut folder shows its count while the pointer is on it |
| Inspect | Shows it alone. A double-click on the row does the same |
| Eye | Hides and shows. On a folder: everything inside |
| Lock | A locked thing cannot be picked in the view or moved. On a folder: everything inside |
| Bin | Deletes it |

**Picking**: click one; **Shift-click a range**; **Ctrl/⌘-click adds or takes out**. Ctrl/⌘ with + or − opens or
shuts the picked folders, and with Shift every folder.

**Right-click a row**: View, Inspect, Hide or Show, Lock or Unlock, Duplicate, Delete. What cannot be done is greyed,
with the reason.

**Along the foot**: Scroll to selected, Group, Ungroup, Merge, Duplicate, Delete.

**At the top**: a search, and in it a funnel: Show all, Hide all, and which kinds and groups to list.

### Drive

**Open a folder…** uses the browser's own window (Chrome and Edge; Safari and Firefox cannot, and say so). A folder stays on the list until × takes it
off; on a new day the browser may ask again: **Allow it**. A click goes into a folder, ‹ goes back.

- Only `.glb` and `.gltf` can be imported so far, up to 64 MB. Other files are greyed.
- A click picks, Ctrl/⌘ adds or takes out, Shift picks a range. The foot says the file's size and date.
- **Import** (or a double-click, or a drag into the view, which also places it): embedded. **Link**: linked.
- A file that is broken or half written is refused, and the status bar says why.

### Project

| | Embed (default) | Link |
|---|---|---|
| What the project holds | its own copy | its own copy, which follows the file |
| The original changes | *Newer version*; **Update** takes it | it reloads by itself, within about 3 s |
| The original is gone | nothing | *Missing*; the last good copy is drawn; **Find it…** |

In the foot, for the row picked: **Place** (or a double-click, or a drag into the view), select what uses it, rename (F2), embed or link, take out of the
project (only when nothing uses it; the file on the drive is never touched, and the project's copy is deleted at the next Save).
With nothing picked: **Embed all links**. Two files of one name from two folders are two files; the same file again replaces itself.
Undo does not take back an import, a rename or a change of link. Save writes them.

## The dock

The right side: panels, and a narrow **rail** of tabs at the edge.

In the city the tabs are **Properties**, **Materials** and **Graphs**. (There is no Bridges tab since 26 Dec 2026: the toolbox makes bridges and
interchanges, Scene entities lists them, their settings are in Properties, and a drawn road's Properties has its crossings.) **Scene entities** joins them, with Drive and Project, when the list is
set to be a dock tab. Assets and Sounds are never dock tabs.

| To do this | Do this |
|---|---|
| Show or shut a tab | Click it on the rail. The tab showing is grey |
| Reorder a tab | Drag it along the rail |
| Put it in another group | Drag it to that group. The **＋** at the foot makes a new group |
| Make it a window | Drag it out into the view, or press **Pop out** on its panel. It leaves the rail |
| Dock a window again | Drop it on a group, double-click its head, or **Dock it back** in its menu |
| Change your mind while dragging | Esc |
| Make the dock wider | Drag its left edge |
| Share the height between two groups | Drag the line between them. Double-click evens them |
| Minimise | **−** on the panel, or double-click its head |

There are one to five groups; each shows one tab at a time. A window is sized from any edge or corner, 280 × 180 px at the smallest.

**⋮ on a panel**: Pop out into a window / Dock it back · Move to (or Dock it into) a group · A new group · Minimise · Fill the
work area / Restore its size · Back to its first size in the middle · Dismiss it · Dismiss this group · the dock's own items.

A dismissed tab stays away until you tick it in **Clay ▸ Dock tabs**.

**What each tab holds**

- **Properties**: what is picked. All of it: [3. Properties](03-properties.md). It opens by itself on a pick (Settings can stop that).
- **Materials**: the material of a building, a jersey barrier (kind, age and weathering), a bridge made of nodes, or a
  footbridge. For anything else it says that the thing has no material of its own to set there.
- **Graphs**: the node graph of what is picked → [6](06-vehicles-people-graphs-blocks.md).

## Assets

![Assets](img/now-assets.jpg)

![Assets along the bottom](img/now-assets-low.jpg)

A window over the view, or a pane along the bottom (the button beside ✕, or Settings). The window closes once something is taken.

**Every card has a picture** of the thing itself. What has no picture (the ones coming next) has an icon of what it is.

**Arrangement**, the buttons before Import: **Grid** or **List**; the preview **at the side** or **on top**. On top, the items run sideways under it
(the wheel goes along them) and the line between is pulled up and down. The slider under the items sets the cell size in the grid, the row
height in the list; a double-click puts it back. The window and the bottom pane each keep their own, and so does Sounds.

**Sizes.** Pull any edge or corner of the window: it stays in the middle. Pull the line between the categories and the cards, or
between the cards and the preview; the arrow keys move a line too. The bottom pane is pulled by its top edge and has the same two lines.
A double-click gives back the first size. Every size is kept. Sounds shares them.

**Left**: the categories, each with its count, and **All**. **Starred** and **Placed lately** come after All once there is something in them. **Middle**: the cards. **Right**, or on top: the picked one. Its picture
fills the room there is, and what it is stands at the very bottom (on one line in the bottom pane when on top).
**Along the foot**: the count, the size slider, and the buttons. The search at the top looks through every category; several words narrow it.

**To place something**: click a card, press **Place**, then click the ground. Quicker: double-click the card, or drag it into
the view. A click alone only picks the card. (Before 26 Dec 2026 one click placed it.)

**The preview at the right** has the picture, a star, the size in metres and the triangles (where known). What can be done with it is in the foot, after the
size slider: **Place**, and before it small icons, named on hover, each there only when it can be used.

| Button | What it does |
|---|---|
| **Place** | Puts the tool in hand: click the ground |
| Swap the picked one for this | It takes the place, turn and size of what is picked in the city; several at once too. One undo. The old one's own settings (goods, paint, pictures) go with it. Not for arrangements |
| Edit its model, Open in Blender | Imported models only |

| Under the categories | What is there |
|---|---|
| Things to place | Buildings, the library's own categories (trade, events, utilities, signs, coast, adverts, markets, telecom masts, groups, nature, beach, props, placeholders), Plants, Footbridges |
| Coming next | Not built yet: greyed, with the reason |
| People, Vehicles, Cars, below the line | Pages of their own. **People** and **Vehicles** open those editors. **Cars** are the city's cars by role, with author and licence; **View** puts one down and flies to it, **Levels side by side** lines up its levels of detail |

A model you added yourself has more buttons at the right (rename, edit, remove): see [4](04-models.md).

## Sounds

![Sounds](img/now-sounds.jpg)

A window or a bottom pane, as Assets, with the same three parts.

- **Categories**: Weather, Water, Wildlife, Urban, Machinery.
- **A row**: a button to hear it, its name, a drawing of its loudness, how far it carries. In the grid, the drawing is the card's picture.
- **At the right**: what it is. **Place**, in the foot, puts the Sound Emitter tool in hand: click the ground. A double-click on a
  row does the same.

What a placed sound is set to is in its Properties: [3](03-properties.md#123-placed-sound).

To see how far sounds carry: [Debug ▸ Sound](#debug), or ⇧L.

## Find any tool

![Find any tool](img/now-find.jpg)

⌘K, or the magnifier. With nothing typed it lists what you took from here last, then every tool by family.

- **Type** part of a name, a family or another word for it ("lamp" finds Streetlight). One wrong letter is allowed: "brige" finds bridges.
- It also finds the kinds: "cable" gives the cable-stayed bridge, ready to place.
- ↑ ↓ choose, Enter takes it, Esc clears and then closes. The foot says how the marked one is used, or why it cannot work now.
- The last row looks for the same words in Assets.

It does not find places (that is **Fly to**) or things in the city (that is **Search entities**).

## Settings

![Settings](img/now-settings.jpg)
![The keymap](img/now-keyboard.jpg)

⌘, · **Clay ▸ Settings**. Five pages, and a search over all of them and every key. A setting you have changed shows a small arrow that puts
it back.

**Interface**

| Setting | Choices | At first |
|---|---|---|
| The list | A pane on the left · A tab in the dock (small pictures) | Left |
| Assets open as | Window · Bottom pane (small pictures) | Window |
| Sounds open as | Window · Bottom pane (small pictures) | Window |
| Graphs open | In the dock · A window · Along the bottom · A tab (small pictures) | In the dock |
| Tool, camera and tab buttons | Small 26 px · Normal 30 px · Large 36 px | Normal |
| Name and key on hover | At once · After a moment · Never | At once |
| Say what to do next | the grey line in the options bar | On |
| Open Properties when something is picked | | On |
| Less motion | no fades and no sliding | Off |

The button at the foot of the page list starts the layout again: dock groups, windows, toolbox place and this whole page.

**Keymap**, for every editor:

![](img/design-keymap.jpg)

| Part | What it does |
|---|---|
| Clay, Blender | The set the keys start from. What you set yourself stays. In the model editor it is the same choice as in its options bar |
| "As it came", "3 changed" | How many you have changed. **Reset all** puts them all back |
| Import…, Export | Your keys as a small file, to take to another browser or computer |
| City, Model, Vehicle, Person, City blocks, Graph | Which editor's keys show. It opens on the one you are in |
| The keyboard | Lit keys are taken. Click one to see only what it does; again for all. **Alone, ⇧, ⌘, ⇧⌘, ⌥**: the same keys with those held |
| The list | Every action and its key. **Click the key, then press the new one.** Del: no key. Esc, or a click elsewhere: leave it |

If the new key belongs to something else, the row says to what: **Give it to this one** or **Leave it**. A key the browser or the
flight keeps is refused: **Try again**. A changed key has its own way back. The keys that never change are at the end.
The search at the top finds an action in any editor, by its name or its key.

**Camera**: Zoom speed (the wheel, the Zoom tool and the zoom keys), and the camera's keys.

**Picture and speed**: Quality (Low, Medium, High, Ultra), Hold the screen's rate (draws the city a little smaller when a frame would be
late), the performance overlay. **Changing Quality reloads the page: save first.**

**Sound**: The game's sound, and Show sound in the view.

**Builds** (in a project of your own, not the city): a switch for each thing the project is for, with what each needs. Each one that can be built has an **Export** row of
its own. It saves the project and makes the game in the project's folder: for the web in `builds/web`, to put on any web server; for the Mac in `builds/mac`, an app
that opens by itself (made on a Mac only, and signed by nobody yet); for Windows in `builds/windows`, a folder with a program in it (the first time, Clay fetches 159 MB of Electron's files from GitHub).
The game starts from the view you have when you press it. The consoles can be chosen, and cannot be built yet.

## Keyboard

These are the city's keys at first. All but the last table can be changed in Settings.

| Work | | Getting about | |
|---|---|---|---|
| Save | ⌘S | Find any tool | ⌘K |
| Undo | ⌘Z | Show or hide the list | ⌘\ |
| Redo | ⇧⌘Z (⌘Y too) | Settings | ⌘, |
| Duplicate | ⌘D | Assets, Sounds | none |
| Delete | Del (Backspace too) | | |

| Tools | | Ground | | City and camera | |
|---|---|---|---|---|---|
| Select | V | Raise | P | City blocks | G |
| Move | M | Lower | L | Isolate the picked blocks | I |
| Turn | R | Flatten | F | Smaller, bigger brush | [ ] |
| Stretch | S | Smooth | E | Show sound | ⇧L |
| Zoom | Z | Paint Ground | B | Orbit | O |
| | | Dropped Kerb | K | Pan | H |

Every other tool has no key until you give it one.

| Cannot be changed | |
|---|---|
| Fly forward, left, back, right | W A X D |
| Fly up, down | Space, Q |
| Fly to a place | / |
| Join the picked nodes | J |
| Break a line at the picked nodes | ⌘K, with nodes picked |
| Zoom in, out, all | ⌘+ ⌘− ⌘0 |
| Frame what is picked | ⇧⌘0 |
| Let go of everything | Esc |
| Night or day | N |
| Open or close Clay | T |

- On Windows, Ctrl stands for ⌘.
- With ground selected, ⌘D lets the selection go instead of duplicating, and ⇧⌘I turns it inside out.
- The browser keeps ⌘W, ⌘T, ⌘N, ⌘Q, ⌘R, ⌘L, ⇧⌘T, ⇧⌘N and ⇧⌘W for itself; they cannot be given to a tool.
- Single letters do nothing while you type in a box or a window is open over the editor.

**Picking more than one thing, everywhere**: Ctrl/⌘ adds or takes out. Shift picks a range, and only where things have an
order (rows, nodes along a line, blocks). Shift never adds.

## Status bar

![Status bar](img/now-status.jpg)
![Fly to](img/now-fly.jpg)
![Where you are](img/now-location.jpg)
![Camera](img/now-camera.jpg)

Left to right:

| Item | What it does |
|---|---|
| Magnifier (/) | Opens **Fly to** above it, ready to type. Type a place, a company ("BoilMax"), or an area and what is wanted there ("Tabora fuel station"); a place that was renamed answers to its old name too, shown beside the new one. ↑ ↓ and Enter flies there. ⇧Enter, or the road button on a result, draws a route. Esc closes |
| Pin and a name | The place under the view. A click opens the rest: place, height, flying speed, latitude, longitude, buildings loaded, the streets near |
| Speed | Frames a second: green from 110, grey from 58, amber below |
| Arrow and number | How many things are picked |
| Triangle and number | How many steps undo can take back |
| Amber number | Edits not saved. Hidden at zero |
| Work and messages | What is being built; what was just done or why it was not |
| **Blocks** (G) | The map of 500 m blocks |
| Isolate (I) | Only the picked blocks stay; again shows the whole city |
| Three balls | **Textured** (as the game), **White box** (plain, faster), **Normals** (coloured by which way faces point) |
| Camera and a name | Whose camera it is, **Editor** or **Game**; a click opens the two. Game is greyed until Play |
| Speaker | The game's sound, on and off |
| Freeze | Nothing moves; the camera still flies |
| Graphs | Shows the graphs where they were last: the dock, a window, along the bottom or their own tab. Along the bottom, a second click shuts them |
| Quality | Low, Medium, High, Ultra. **Reloads the page** |
| Bug | [Debug](#debug) |

## Debug

![Debug](img/now-debug.jpg)

The bug at the bottom right. All groups are shut at first; the search box finds an option in any of them.

| Group | What is in it |
|---|---|
| (top) | Copyright and map data |
| World | Trees on and off. Extra switches some layers add |
| Labels | Labels as a whole; Districts, Neighbourhoods and localities, Estates, Landmarks, Junctions, Trotro stops, Public places, Street names, Areas named in the editor, Text placed in the editor |
| Frame rate | Hold the screen's rate, and what it is doing now |
| Overlays | Performance overlay; Block grid (while editing); Street life |
| Sound | See below |
| Physics shapes | What the physics has, drawn as lines by kind → [10](10-engine-windows.md#physics-shapes) |
| Street paths | Lanes vehicles drive · Turns through junctions · Where people walk · Where people cross · Where a few cross anywhere · Stop lines (as their lights are) · Walking spots and their links. All off at first |
| Terrain | Relief × (a look only; roads and buildings keep their true heights), Earth curvature, Wireframe, Terrain LOD (CDLOD or Clipmap) |
| City layers | Buildings, Roads, Road markings, Street detail, Props, Overhead cables |
| Drawn roads | A read-out of the drawn network, and Copy road graph JSON |
| Scene Info | The preset and how many things the editor holds |

**Debug ▸ Sound**

- **Show how far sounds carry** (⇧L).
- **Which**: every sound near · what the listener hears · the one picked. **Drawn as**: domes · rings on the ground.
  **Coloured by**: how loud it is · what it is.
- **Listen from**: the camera, or a spot in the city. The spot is a white ball: drag it along the ground, or press **Bring
  the listener here**.
- **Heard**: the loudest eight there, with how far and how loud. A click picks one. Each can be muted, or be the only
  one heard. **Hear everything again** undoes both.

## The view

| Mouse | What it does |
|---|---|
| Click | The tool's work. With Select: picks what is under the pointer |
| Ctrl/⌘-click | Adds it or takes it out |
| Alt-click | Picks the road's surface under whatever lies on it |
| Drag | Orbits, unless the tool uses the drag (a brush, an arrow, a node) |
| Right-drag | Pans |
| Wheel | Zooms |
| Double-click | Flies there; on a line being drawn or edited it is the line's |

A hidden, locked or not-isolated thing is not picked; the status bar says why.

**The coloured handles**: Move has an arrow for each way, and a ring to turn things that float. Turn is about the upright only.
Stretch has a handle for each way and a **yellow cube** for all three together: 150 px of drag doubles or halves.

**The axes** (bottom right): X red, Y green, Z blue. Drag it to orbit. Click an end to look along it: +Y is straight down;
−Y (from under the ground) does nothing. The middle goes back to north, 35° down.

**Brushes** show their size as a ring on the ground.

## Right-click menus

What you get depends on what is under the pointer.

| Where | Items |
|---|---|
| Something picked | Duplicate, Group…, Ungroup, Merge · Hidden, Locked, Rename… · Frame · Delete |
| An asset or a hand-built model | Also: Edit it in the game, Edit it alone, Open in Blender |
| A street path, a water wall, a laminar jet, a bridge | Also: turn it round |
| A node of a line | [Its own menu](02-tools.md#nodes-reshaping-a-line-or-an-area) |
| Any ground | The block's name and number: Select block, Add to the selected blocks, Take out, Isolate block, Isolate it too, Stop isolating, Isolate the n selected, Show the whole city |
| | Place … here, when a placing tool is in hand (greyed otherwise) |
| | Frame all ⌘0 · Camera ▸ Orbit, Pan, Fly, Zoom in, Zoom out |

**The quick row**: a few icon buttons in one line, over a right-click menu or alone beside what was just selected, for what is done again and again. Each has
its name on hover; what is so now is lit. Alone it takes no keys, and goes with the next click, the wheel or Esc. First in the vehicles' Panels view
([Vehicles](06-vehicles-people-graphs-blocks.md)). Any window can have one: `openQuick`, or `quickAbove` as `openMenuAt`'s last argument (`src/editor/ui/QuickMenu.tsx`).

## Inspecting one thing

**Inspect** on a row, or a double-click on it, shows that thing alone on grey. The bar above has its name, its group, which of
how many, its levels of detail, **Previous**, **Next** and **Done** (Esc). It turns slowly by itself; drag turns it, the wheel
zooms. It is for looking: nothing is changed or saved.

To keep part of the city instead, pick blocks and press I.

## What is remembered

In this browser, not in the project: the settings, the keys, the dock's groups and windows (each editor has its own), the
toolbox's place, the Debug choices for sound and street paths. Another browser starts fresh. **Settings ▸ Start the layout again**
clears the layout; **Put every key back** clears the keys. Neither touches your edits.

| Kept under | What |
|---|---|
| `accra.frame.v1` | The Interface page and the toolbox's place |
| `accra.keys.v1` | Keys you changed |
| `accra.dock.v2`, `accra.dockFloat.v1` | The city's dock and windows |
| `accra.dock.<editor>`, `accra.dockFloat.<editor>` | Each other editor's |
| `accra.soundView.v1`, `accra.streetPaths.layers` | Debug's sound and street path choices |
| `accra.editorResume` | The view and tool to come back to after a reload (this tab only) |

The code is in `src/editor/frame/` (bars, toolbox, dock, settings, keys, documents) and `src/editor/ui/` (panels, menus, windows).
