# 9. How the game's editor looks today

The editor in the game now has the look of [chapter 8](08-visual-style.md): Properties, the list, the options bar, menus, windows, the other dock
tabs and the other editors were all rebuilt to it on 26 Dec 2026.

Its pictures, taken in the city on 27 Dec 2026, are in the chapters: most in [1. The frame](01-frame.md), each other editor's in its
own chapter. `node tools/editor/docpics.mjs` takes them all again (`img/now-*.jpg`).

## Where it still differs from the design

| Part | Design | Game |
|---|---|---|
| Notes in Properties | Not drawn | A section keeps its small (i) or sparkle, which holds the notes the panels have |
| Open, beside a picked thing's name | On everything | Only on hand-built models: nothing else has an editor to open |
| The quick buttons in Properties | 26 px, on a row of their own | 20 px, at the right of the name, with the panel's tip beside them (Kobina, 26 Dec 2026) |
| The keymap's keyboard | Four layers | A fifth, ⌥, as the model editor uses it a lot |
| Adam's options bar | Not drawn | Framing, lens and level are there, not over the view: the age ruler needs that room |

## Windows that ask or tell, and lists that open

All in one sheet, `frame/windows.css`, whichever editor they open over.

| Part | Look |
|---|---|
| Help (`?`) in the model editor, Vehicles, Adam and Graphs | `#1f1f1f`, 16 corners, up to 1120 wide. Title 17 at 600, stays while it scrolls. Columns of keys 300 wide: section names 13 at 600, keys on 9% tiles, a hairline between rows; no cards, no capitals |
| New vehicle, Add a model, New character, Save as, Save the changes? | Same grey; title 16; fields 30 high, 5% white, no line, a grey ring when typing. Buttons 32 high at the bottom right, the main one light and last. Remove is red |
| Copyright and map data | 760 wide, scrolls inside |
| Node search, Fly to, pick-lists with pictures, the list's filter | `#262626`, 10 corners; rows 28; the row in hand 9% white; found letters white and bold |
| Adam's Wet, Dirt, Wind, Speed | As menus; the choice taken is 14% white |
| Inspect's bar over the view | As the camera bar; Done is the light button |
| A graph's JSON | Beside the toolbox and under the chips, on `#181818` |
| Locked | A small line lock, in lists, over the view and on the map (it was an emoji) |

**New character** opens over the whole editor. It was squeezed into the list's column.

## How it looked before

Kept to compare with. **Everything below, its pictures too, is the editor before the rebuild**
(but for Assets, whose picture was taken after it).

What runs in the game now. Colours and sizes come from the stylesheets
(`src/editor/frame/frame.css`, `frame/docs.css`, `editor.css`, `vendor/sculptor/styles.css`), and the main parts were
measured in the running editor on 26 Dec 2026 at 1600 × 960. Where the editor breaks its own rules, see
[Where it is not consistent](#where-it-is-not-consistent).

The pictures are in `docs/editor/img/`, on Kobina's Mac only (no screenshots in git). Without them the links are empty.

![The whole editor](img/frame.jpg)

## The idea

- **Dark, quiet, flat.** The city is the only colourful thing on screen. The frame round it is near-black grey.
- **Three greys, one thin line, one orange.** Parts are told apart by space and tone, not by a box inside a box.
- **Orange means "in hand" or "on".** The tool you hold, a switch that is on, what is picked. Never decoration.
- **Icons first.** Toolbox, camera and dock tabs are icons only; the name and key show on hover.
- **Things appear when needed.** The toolbox's handle, a row's grip, eye and lock all come with the pointer.

### Kobina's decisions

| Decision | What it changed |
|---|---|
| "lacks class and cleanliness and clarity in path" | The first drawing was dropped for this one |
| Toolbox at the top left of the view, no labels | Icons only, names on hover |
| Toolbox tools 30 × 30 | One button size for tools, camera and dock tabs |
| Handle only when the toolbox's top is hovered | It takes no room otherwise |
| Selected dock tabs not orange: "it's too loud" | Grey tile, white icon |
| Short lines between dock groups | The lines stop short of the rail's edges |
| Debug groups closed at first, with a search | A short list of names |
| Folder with a box for Assets, a waveform for Sounds, an icon of its own for Erosion | New icons |
| A nested count only on a closed row under the pointer | A calmer list |

## Colour

### Greys

| Name | Value | Where |
|---|---|---|
| `--sunken` | `#151515` | Fields, slider tracks: cut into the surface |
| `--bg` | `#1b1b1b` | Every bar, the list, the dock, the rail |
| (window) | `#1f1f1f` | Settings, Assets, Sounds, Find. Toolbox, camera bar and trays use it at 97% |
| `--panel` | `#232323` | Menus, pop-ups from the status bar |
| `--panel-2` | `#2b2b2b` | Hover names, asset cards, pop-up headings |
| `--raised` | `#363636` | Buttons in a panel; a menu row under the pointer |

States are white laid thinly over whatever is below:

| Name | White | Where |
|---|---|---|
| `--fr-f` | 4.7% | A list row under the pointer, the ground of a choice strip |
| `--fr-f2` | 9% | A button under the pointer, the tab in front |
| `--fr-f3` | 14% | The dock tab showing, an open family, the chosen part of a strip |
| `--fr-ln` | 6.3% | The thin line between parts |
| `--border` | 8.5% | The edge of fields, cards and menus |

### Text

| Name | Value | On `#1b1b1b` | Where |
|---|---|---|---|
| `--text-strong` | `#ededed` | 14.7 : 1 | Titles, names, values |
| `--text` | `#d6d6d6` | 11.9 : 1 | Ordinary text |
| `--fr-t2` | `#a6a6a6` | 7.1 : 1 | Icons at rest, list rows, tabs behind |
| `--muted` | `#969696` | 5.8 : 1 | Labels in panels, the status bar |
| `--fr-t3` | `#868686` | 4.7 : 1 | Hints, headings in trays, "Saved" |

4.5 : 1 is the usual minimum for small text; all five pass.

### Orange

| Name | Value | Where |
|---|---|---|
| `--accent` | `#f06808` | The tool in hand, a switch that is on, the line where something will drop |
| `--accent-hover` | `#d85c06` | Orange under the pointer: deeper, not brighter |
| `--accent-text` | `#ff9147` | Orange as text or an icon |
| `--accent-tint` | 10% | A picked row |
| `--accent-tint-strong` | 26% | A picked chip, button or tray item |
| `--accent-line` | 34% | The edge of a picked chip or button |
| (focus) | `#ffb27d` | The 2 px ring in the new frame when moving by keyboard |

White on the orange is 3.1 : 1, under the usual minimum. It was kept on purpose for its look; the reason is written in
`styles.css`.

### Meaning

| Colour | Value | Means |
|---|---|---|
| Green | `#6fbf73` | Fine |
| Amber | `#e0a03a` | Not saved (the dot on a tab), a warning |
| Red | `#d9523f` | Deletes something |
| Blue-grey | `#7fa8c9` | The weak end of a brush's strength |

**In the view**: the X, Y and Z axes are red, green and blue; a line being shaped is yellow with blue nodes, and picked nodes are green
([Tools](02-tools.md#nodes-reshaping-a-line-or-an-area)). How loud a sound is runs blue, green, yellow, red.

## Text

The font asked for is **Inter**, then the system's own. Inter is not shipped with the editor and is not on this Mac, so what is
seen here is Apple's system font.

| Size | Weight | Where |
|---|---|---|
| 16 | 600 | A window's title; what is typed in Find (400) |
| 14 | 650 | "Clay" |
| 14 | 600 | A Settings page's heading |
| 13 | 600 | Titles of the list and dock panels, Play |
| 13 | 550 | Tabs at the top |
| 13 | 400 | Settings rows, Find's results |
| 12 | 400 | The workhorse: list rows, options bar, menus, trays, buttons, fields |
| 11 | 400 | Panel labels, section headings (capitals), status bar, keys |
| 9 | 400 | A band's name in a panel (capitals, letters spaced out) |

Numbers that change use digits of equal width, so they do not jiggle. Names too long for their place end in "…".
Capitals are only for headings inside panels, menus and Debug.

## Sizes and spacing

| Part | Size |
|---|---|
| Top bar | 46 high |
| Options bar | 38 high at least |
| Status bar | 32 high |
| List | 240 wide at first |
| Dock | 300 wide at first |
| Dock's rail | 39 wide |
| Heading of the list or a dock panel | 38 high |
| List row | 28 high |
| Tool, camera and dock buttons | 30 × 30; Settings has 26, 30 and 36 |
| Icon in them | 16, line 1.6 |
| Toolbox and camera bar | 12 from the view's edges, 4 inside, 2 between buttons |
| Tray | 9 beside the toolbox, columns of 172, rows 30 high |
| Settings | 900 × 680, page list 196 wide |
| Assets, Sounds | 1120 × 720 at first, pulled from 680 × 380 up to the screen less 24 a side; or a pane along the bottom |
| Find | 560 wide, 11% down from the top |
| A panel's flow into columns | from 560 wide |

**Corners grow with the thing**: 5 for menu rows and small buttons · 6 cards · 7 buttons, tabs and menus · 8 hover names
and switches in a strip · 10 toolbox · 12 trays · 14 Find and popped-out panels · 16 windows. Bars and docks are square.

**Shadows** are only for what floats. Toolbox and trays: 10 down, 40 soft, 60% black, and a 1 px light edge. Menus: 8 down,
24 soft, 45%. Windows: 30 down, 90 soft, 80%, with the work behind darkened by 55% (30% behind Find).

**Movement** is small: 0.12 s for a switch or an arrow turning. "Less motion" in Settings turns it off.

## Icons

Line icons on a 24 grid, round ends, one colour, no fill. Most are Lucide's. The new frame adds 57 of its own, in the same
manner, for buildings, bridges, footbridges, interchanges, sound, erosion and assets (`frame/glyphs.ts`). Play is the only filled
one. A small corner triangle means a family: a click opens its tray.

![The frame's own icons](img/icons.jpg)

## The parts

### Top bar

![Saved](img/top-bar.jpg)
![Not saved](img/top-bar-unsaved.jpg)

Play is the one light button (`#ededed`, dark text), so it is found at once. "Saved" is dim grey; with changes it becomes
"Save" in near-white. The tab in front has a 9% tile, the others none.

### Toolbox, tray, hover name

![At rest](img/toolbox.jpg) ![A tool in hand](img/toolbox-tool-in-hand.jpg) ![Hover](img/tooltip.jpg) ![Camera bar](img/camera-bar.jpg)

| State | Look |
|---|---|
| At rest | Grey icon, no tile |
| Pointer on it | 9% tile, white icon |
| Its tray open | 14% tile, white icon. The pointer over another family opens that one |
| In hand | Orange tile, white icon |
| Not available | 35% strength, no hover |
| Reached by keyboard | Pale orange ring, 2 px |

![The Water tray](img/tray.jpg)

A family's button shows the tool of it used last. A tray has quiet headings (11, not capitals) over columns of icon and name.

### Options bar

![A tool's options](img/tool-in-hand.jpg)

Left: the tool's icon in orange and its name. Middle: its settings. Right, in dim grey: what to do next.

### The list

![A row under the pointer](img/list-row-hover.jpg) ![A picked row](img/list-picked.jpg)

| State | Look |
|---|---|
| At rest | Grey icon and name, nothing else |
| Pointer on it | 4.7% tone, white name, grip at the left, eye and lock at the right |
| Picked | 10% orange tone, white name, orange icon |
| Hidden | Name and icon at 42%; the eye stays |
| Locked | The lock stays |
| Being dragged | An orange line where it will land |

### Dock and rail

![Something picked](img/picked.jpg)

![Properties](img/properties.jpg) ![Rail](img/rail.jpg)

The tab showing is a grey tile with a white icon. Heading: icon, name, then pop out, minimise and menu. Inside, a band is a
softly edged block with a tiny heading; its sections have small capitals and an arrow. Lines inside a panel stop 14 short of its
edges, so they are not taken for the lines between groups.

**Controls**

| Control | Look |
|---|---|
| Button | `#363636`, 5 corner; lighter under the pointer |
| Button that is on | 26% orange, orange words, orange edge |
| Field, drop-down | `#151515` with a thin edge; the edge turns orange when typing |
| Slider | Dark track, grey fill; the fill turns orange under the pointer |
| Number you drag | 24 high, label at the left taking 42% of the row |
| Switch | 30 × 16 in panels, 34 × 20 in Settings; orange when on |
| Compact tabs | 20 high; the one showing has an orange line under it |
| Changed from the look it came with (sky) | A 2 px orange line at its left |

### Menus

![Right-click](img/menu.jpg) ![Clay menu](img/clay-menu.jpg)

Row: icon, name, key at the right. Groups are parted by a thin line. What cannot be done now is dim but stays in its place.
What deletes is red.

### Windows

![Settings](img/settings.jpg)
![Keyboard](img/settings-keys.jpg)
![Assets](img/assets.jpg)
![Find](img/find.jpg)

One look: `#1f1f1f`, 16 corner, title at the top left, close at the top right. Settings rows: name, a grey line of explanation,
the control at the right, a thin line under. Keys sit on small 9% tiles.

A dock panel popped out is different: see-through glass with a blur, 14 corner.

### Status bar and Debug

![Status bar](img/status-bar.jpg)
![Debug](img/debug.jpg)

Everything small and grey, 11 text; numbers brighter than their icons. The three little balls are the ways to see the city:
as painted, plain white, and by the slope of its faces.

### The other tabs

The same bars, list, toolbox, dock and rail; only the middle differs.

![Graphs](img/tab-graphs.jpg)
![Vehicles](img/tab-vehicles.jpg)
![Blocks](img/tab-blocks.jpg)
![Street people](img/tab-people.jpg)
![Adam](img/tab-adam.jpg)
![The model editor](img/tab-models.jpg)

## Where it is not consistent

Seen in the running editor on 26 Dec 2026 unless marked. Nothing here has been changed.

1. **Menu icons are orange.** `frame.css` asks for grey ("the accent is for the tool in hand"), but Clay's older rule wins.
2. **Two fonts.** Menu rows and buttons in panels show in Arial, because buttons do not take the page's font by themselves and
   these are not told to. Everything round them is the system font.
3. **Inter is named but never loaded**, so the editor looks different on a machine that has it.
4. **Bright cyan arrows** (`#3fd0ff`) on panel bands and beside Undo and Redo. It is in no palette and belongs to no meaning.
5. **Assets had its own manner**: put right on 26 Dec 2026 (a picture on every card, line icons).
   The Properties of a picked thing also sit in an edged box, against "never a box in a box".
6. **Two kinds of list row**: a picked entity is a flat 10% tone; a picked graph or character is an orange-edged box.
7. **Picked choices differ**: a strip in the new frame marks its choice in grey; the camera buttons in Vehicles, Blocks and Adam
   mark theirs in orange.
8. **Two kinds of slider** in one panel (a track with its ends written beside it, and a number to drag), and two switch sizes.
9. **Two floating looks**: solid windows, and glass for popped-out panels.
10. **Too many near-equal sizes** (from the code): text at 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5 and 13; corners at every step from 1 to 10.
11. **Stray oranges** (from the code): `#ff7a1a`, `#ff8a2a` and `#e3a857` typed in beside the palette's own, in the
    vehicle, model, wardrobe and field styles.
12. **Very small text**: band names in panels are 9.

## Rules for anything new

1. Take colours from the names above; type in no new one.
2. Orange only for in hand, on, or picked.
3. Bars and docks `#1b1b1b`, windows `#1f1f1f`, fields `#151515`.
4. Text 12; labels 11; titles 13. Nothing under 11.
5. Icon buttons 30 × 30 with a 16 icon, line 1.6, 7 corner.
6. Every control has all its states: rest, pointer, on, not available (with the reason), keyboard ring.
7. Separate with space first, a thin line second, a box last.
8. An icon without a word has its name and key on hover.
9. Give buttons the page's font (`font: inherit`).
