# 8. The visual language of the new editor

Taken from the approved design, `docs/research/surfaces-editor/page/editor.html` (its styles: `editor.css`), on 26 Dec 2026.
Main parts were measured in the browser at 1600 × 960; the rest is read from the stylesheet. Sizes are in pixels.

This is the look to build to. The editor in the game has it since 26 Dec 2026; the few differences left are in
[chapter 9](09-game-editor-today.md).

The pictures stay on Kobina's Mac, out of git.

![The whole editor](img/design-city.jpg)

## The idea

1. **Three greys, one hairline, one accent.** Those are the only ingredients.
2. **Space and tone tell parts apart**, never a box inside a box.
3. **The city is the colourful thing.** The frame round it stays near-black and quiet.
4. **Orange is rare**: the tool in hand, what is picked in the world, where a drop will land, the keyboard's place. Nothing that is merely on or chosen is orange
   (Kobina, 2 Jan 2027: "we rarely use it, for very important highlights; the UI is not loud"): switches, tick boxes, sliders, segments, tabs of a
   dock, rows and cards chosen in a window are white or a lighter grey (`--ui-on`, `--ui-seg`, `--ui-ring` in `frame/frame.css`).
5. **White is for doing.** Play and "Place" are the only solid white buttons.
6. **Icons first, words on hover**, for tools, camera and dock tabs.
7. **Extras wait for the pointer**: a row's grip, eye and lock, a closed folder's count, the toolbox's handle.
8. **One row, one job**: the name on the left, one control on the right.

## Colour

### Surfaces, dark to light

| Name | Value | Where |
|---|---|---|
| `--bg` | `#141414` | Behind everything |
| `--p` | `#1b1b1b` | Every bar, the list, the dock, the rail, the bottom pane, floating panels |
| (window) | `#1f1f1f` | Assets, Sounds, Settings. At 97% (`#1f1f1ff7`): toolbox, camera bar, trays, chips over the view |
| `--card` | `#232323` | Graph nodes, a drop-down's choices |
| (menu) | `#262626` | Menus, Fly to's results, Debug |
| (picture) | `#29292b` | Behind an icon tile or an asset with no picture; `#323234` under the pointer |
| (hover name) | `#333333` | The name and key beside a button |

### White laid over a surface

| Name | Value | How strong | Where |
|---|---|---|---|
| `--f` | `#ffffff0c` | 5% | Fields, buttons and search at rest; a row under the pointer |
| `--f2` | `#ffffff17` | 9% | A field or icon button under the pointer; the open tab; the chosen category |
| `--f3` | `#ffffff24` | 14% | The showing dock tab; the chosen part of a strip; a button under the pointer; an open tool family |
| `--ln` | `#ffffff10` | 6% | The hairline between parts |

### Text

| Name | Value | Contrast on `#1b1b1b` | Where |
|---|---|---|---|
| `--t1` | `#ededed` | 14.7 : 1 | Titles, folders, values, button words |
| `--t2` | `#a6a6a6` | 7.1 : 1 | Labels, rows inside a folder, icons at rest |
| `--t3` | `#868686` | 4.7 : 1 | Hints, counts, keys, small arrows, "Saved" |
| (picked) | `#ffffff` | | Words and icons on something picked or in hand |

### Orange

| Value | Where |
|---|---|
| `#f06808` (`--ac`) | The tool in hand, the line under an open panel tab, the ring round a picked asset or graph node, drop lines, a panel's edge while it is resized |
| `#f0680829` (`--tint`, 16%) | The ground of a picked row or tray item |
| `#ff9a55` | Orange as an icon: the tool's icon in the options bar, a picked row's icon, the big icon in Properties, a filter that is on |
| `#ffab70` | The letters that match in Fly to |
| `#ffc196` | Words on the orange tint: a route, a key being recorded |
| `#ffb27d` | The 2 px ring when moving by keyboard |

White on `#f06808` is 3.1 : 1. That passes for icons, not for small words, so keep words off solid orange.

### White as a control

| Value | Where |
|---|---|
| `#ededed` with `#141414` words, `#ffffff` under the pointer | Play, "Place" |
| `#e4e4e4` with a `#1b1b1b` knob | A switch that is on. Off: 15% white with a `#bbbbbb` knob |
| `#ffffff`, a 1 px ring after a 2 px gap | A picked picture tile or colour in a panel |

### In the view

The X, Y and Z ends are red, green and blue. Map names are white with a dark edge.
Sounds take a colour by kind: weather `#9fb8d8`, water `#4fb3ff`, wildlife `#8fe07a`, city `#ffa24d`, machinery `#c9a0ff`; or, if
chosen in Debug, by loudness, from blue through sand to orange. A picked sound's button is solid orange, with white handles.

## Text

**Inter**, then the system's font. Loaded in weights 400, 500, 550, 600 and 650. Line height 1.35.
In the game the font comes with the editor (`src/editor/frame/font.css`, `frame/fonts/`): latin and extended latin, so ɔ, ɛ and ŋ
are Inter too. Only a graph's JSON is in a fixed-width font.

| Size | Weight | Where |
|---|---|---|
| 17 | 600 | A window's title |
| 16 | 600 | The name of the picked asset in a window |
| 14 | 650 | "Clay" |
| 14 | 600 | The picked thing's name in Properties |
| 13 | 600 | Titles: Properties, the bottom pane. The list has 11 px tabs instead |
| 13 | 550 | The open tab at the top; the chosen category in a window |
| 13 | 400 | Tabs behind, a window's categories, setting names |
| 12 | 600 | Section titles, Play, the tool's name in the options bar |
| 12 | 500 | Folders in the list |
| 12 | 400 | Everything else: rows, labels, fields, buttons, menus |
| 11 | 400 | Panel tabs, group headings, counts, keys, the line under a name |
| 10 | 600 | The S and M buttons in "Heard here" |

- **No capitals and no spaced letters.** Headings are ordinary words, told apart by weight or grey.
- The three biggest titles are pulled slightly tight (0.01 em).
- Numbers in fields use digits of equal width. Units are grey, after the value.
- A name too long for its place ends in "…".

## Sizes

| Part | Size |
|---|---|
| Top bar · options bar · status bar | 46 · 38 · 32 high |
| List | 248 wide (220 on a window under 1340) |
| Dock | 300 wide (280 under 1340) |
| Rail | 40 wide |
| Bottom pane | 252 high at first, 150 at least |
| A panel's heading, a section's heading | 38 high |
| List row | 28 high, 20 further in for each level |
| Settings row in a panel | 28 high; the label takes 40% |
| Field, button, drop-down, strip | 26 high |
| Main button | 32 high (28 in the bottom pane) |
| Menu row, tray row | 30 high |
| Fly to's result | 32 high |
| Panel tabs | 20 high |
| Tool, camera button, dock tab | 30 × 30, icon 16 |
| Small icon buttons in panels | 26 × 26, icon 14 |
| Switch · tick box | 28 × 16 · 15 × 15 |

**Spacing**: 18 from a panel's edge to its contents · 12 from the view's edge to anything floating on it · 6 to 8 between
an icon and its word · 4 between buttons in a grid · 2 between tools.

**Corners**: 4 tiny marks and keys · 5 status buttons, parts of a strip · 6 fields and buttons · 7 tools, tabs, rows in
menus, search · 9 hints, graph nodes · 10 toolbox, camera bar, asset pictures · 12 menus, trays, floating panels ·
16 windows. Bars, list and dock are square.

**Shadows** only under what floats: `0 10px 40px #0009` with a 1 px light edge (`#ffffff12`). Windows have a deeper one:
`0 30px 90px #000c` with `#ffffff14`. A window dims what is behind it by 60%, Settings by 47%.

## Movement

Small and quick: it says what changed, and is over before the next click. All of it is in `src/editor/frame/motion.ts` and
`motion.css`, which look after every part of the editor by themselves; a new part needs nothing of its own.

| What | How long |
|---|---|
| A strip of choices, tabs, the toolbox, the rail: the lit ground slides from the old choice to the new | 0.17 to 0.26 s, longer the further |
| A button coming under the pointer, and leaving it | 0.07 s in, 0.14 s out |
| A button pressed, and let go | 0.04 s down, 0.2 s back with a slight spring |
| A tray beside the toolbox | 0.17 s, 8 px out from the toolbox; one after another, 0.15 s from the side the last one was on |
| Menus and what opens over the status bar | 0.13 to 0.16 s, from the button they belong to |
| Windows and the bottom pane | 0.19 s, 8 and 14 px up |
| A section opened | 0.16 s, 5 px down |
| A menu, tray, window or bottom pane shut | fades, 0.1 s |
| A switch's knob | 0.2 s; it goes long while pressed |
| A hover name set to "After a moment" | waits 0.7 s, then 0.1 s |
| A new row's orange flash | 1.8 s |
| Work still going on: a turning ring | 0.8 s a turn |
| Sound waves in the view | 1.4 s |

All of it stops with "Less movement" in Settings, or when the computer asks for less motion. The view never changes size bit by bit:
the bottom pane takes its room at once, and only what is in it moves.

### The four states of a button

| State | Look |
|---|---|
| Default | Its own ground, or none; grey icon |
| Hovered | 9% white ground (or a step lighter), white icon and words. Orange and white buttons go a little lighter |
| Pressed | Lighter again (orange and white buttons darker) and smaller: icons to 88%, words to 96%. A wide row only lights |
| Active | 14% white ground, or orange for the tool in hand; it still answers the pointer and a press |

Not available: 35% strength, and no answer. `tools/editor/motioncheck.mjs` holds every kind of button to this.

## Icons

- Line icons on a 24 grid, round ends and corners, drawn at 16 with a 1.6 line. No filled icons except Play.
- **The drawn ones** (`src/editor/frame/drawn.tsx`, 31 Dec 2026) are Clay's own family, with a thinner line, 1.15: how a car is shown, its parts and panels,
  mesh, see through, pack preview, rig, pose, motion, hand, foot, what a click takes, Frame (four corners round a square) and Properties.
  **Properties is two lines with a knob on each** (`fr.props`), on the tab that holds a thing's settings in every editor: Properties, Edit, Details. One may have a single thing in colour: what it is about.
- 14 in list rows and panel buttons, 11 to 13 for arrows and small marks, 21 for the big one in Properties, 26 to 30 on tiles.
- They take the colour of the words beside them; never a colour of their own, but for the drawn ones above.
- Ordinary ones come from Lucide. 61 were drawn for Clay (`editor-icons.js`): building kinds, bridges, interchanges, the
  sound waveform, erosion, the assets folder.
- **Each kind of thing has its own icon**, the same in the list, Properties, the options bar and menus.

## The parts

### Top bar
![](img/design-top.jpg)

Left: Clay's mark and menu, then the open tabs, then ＋. Right: search, undo, redo, Saved, Play. The open tab is a 9% white
tile; tabs behind are plain grey words. "Saved" is grey and turns bright when there is something to save.

### Options bar
![](img/design-options.jpg)

The tool's icon in orange and its name, what is picked, a short upright line, then its main settings in one row. Fields are
62 wide, 72 with an X, Y or Z in them. What does not fit goes behind one button at the end. With a tool in hand, a grey line
says what to do next: [picture](img/design-tool.jpg).

### Toolbox and camera bar
![](img/design-toolbox.jpg) ![](img/design-camera.jpg)

No words, no corner marks. Short lines split the tools into three groups.

| State | Look |
|---|---|
| Rest | Grey icon, no ground |
| Pointer | 9% white tile, white icon, its name and key beside it |
| Family open | Solid orange, white icon: the orange slides to whichever family is open. The tool in hand keeps an orange tint meanwhile, and gets the orange back if the tray shuts with nothing taken |
| In hand | Solid orange, white icon |

A family's button shows the tool of it used last. The handle, eight grey dots on the toolbox's own grey, appears only when the top
edge is pointed at; the two are then one shape, with no gap and no notch at the corners.

### Tray (a family's tools)
![](img/design-tray.jpg)

Opens 6 beside the toolbox. Columns 158 wide, each under a small grey heading; an icon and a name per row. The one in hand has the orange tint.

### The list
![](img/design-list.jpg) ![](img/design-row.jpg)

Title and count, search with its filter, the rows, then small actions along the bottom with "1 picked" at the right.

| Row | Look |
|---|---|
| Folder | Bright, weight 500, arrow and icon |
| Thing | Grey |
| Pointer | Bright on 5% white; grip on the left; alone, hide and lock on the right |
| Picked | White on the orange tint, orange icon |
| Hidden | Its name at 40% |
| Closed folder, pointer | Shows how many it holds |
| Being dragged | 45%; an orange line where it lands, a white ring round a folder that takes it |

### Properties and every dock panel
![](img/design-properties.jpg)

Top to bottom:
1. **Heading**: icon, title; pop out, fold and more on the right.
2. **What is picked**: a 38 × 38 tile with its orange icon, its name, its folder under it.
   At the right of the name, very small (20 px, 12 px icons): bring into view, alone, hide, lock, and the panel's tip.
3. **Open**, where there is an editor for it.
4. **Tabs**: small words, a 2 px orange line under the open one. Arrows only when they do not all fit.
5. **Sections**: a bold title and a small grey arrow, a hairline above. No box, no capitals.
6. **Rows**: grey label on the left, control on the right.

### Controls

| Control | Look |
|---|---|
| Number | The value sits in the field; a faint fill (7% white) behind it shows where it is in its range. Drag sideways to change it. No separate slider, no end numbers |
| Drop-down | A field with a small arrow |
| Button | 5% white, no edge; 14% under the pointer; 17% when on |
| Main button | Light, dark words; one to a window |
| Strip of choices | 5% white ground; the chosen part 14% white, white words. It slides from one to the next. New ones use `src/editor/frame/Strip.tsx` |
| Switch | White when on |
| Tick box | White when on, with a dark tick |
| Picture tile | Icon or texture at 4 : 3, name under it; picked has a white ring and an orange icon |
| Kind tile (bridges) | A line icon on `#29292b`, name under it, two or three to a row; the chosen one has a white ring |
| View buttons (Assets, Sounds) | Icons in a strip of choices, before Import |
| Size slider (Assets, Sounds) | A 3 px line and an upright block, 6 × 14 with 2 px corners, `#d9d9db`, white under the pointer. Between a small and a large picture icon in the foot of Assets. Every slider in every editor is this one (`frame.css`) |
| Where a dock tab will land | A straight orange line between two tabs, never bent round a corner |
| Colour | A 20 px round dot; picked has a white ring |
| Not available | 35% strength |

### Rail
![](img/design-rail.jpg)

Icons only. The showing tab is a 14% white tile with a white icon, never orange. Groups are parted by a short hairline that
stops 7 short of both edges. While a tab is dragged, dashed boxes show where it can go: [the Dock tabs menu](img/design-dock-menu.jpg),
[a panel as a window](img/design-window.jpg), [the list in the dock](img/design-list-dock.jpg).

### Menus
![](img/design-menu.jpg) ![](img/design-row-menu.jpg)

6 inside, rows with 7 px corners, keys in grey at the right, small grey headings, one hairline between groups. Icons are grey. The
row under the pointer is 9% white, never orange. A right-click menu starts with the thing's name.

### Fly to and the status bar
![](img/design-status.jpg)
![](img/design-fly.jpg)

At the left a magnifier opens Fly to above it: 430 wide, the results on top, the field and its keys along the bottom, the field ready
to type in. Place and camera are an icon and a name, and open menus of their own. Everything is quiet grey. Three balls choose how the city is painted; the chosen one has a
white ring. In the results the matching letters are orange, and the row's button draws the road there.

### Windows and the bottom pane
![](img/design-assets.jpg)
![](img/design-settings.jpg)

| | Size | Inside |
|---|---|---|
| Assets, Sounds | 1120 × 720 | Categories 176, cards, the picked one 268 |
| Settings, Keymap | 920 × 680 | Pages 196, then the settings |
| The same along the bottom | 252 high | Categories 168, cards, the picked one 220 |

A picked asset has a 2 px orange ring. An asset's picture is the thing alone on `#29292b`, seen from its front left and a little above, all lit alike. The
lines between the parts are orange only while under the pointer or pulled. Assets with no picture show a line icon on `#29292b`, never an emoji. Settings that
move things show a small drawing of the screen, with the choice in white.
[The keymap](img/design-keymap.jpg) · [Assets along the bottom](img/design-assets-low.jpg) ·
[Sounds along the bottom](img/design-sounds-low.jpg)

### Debug
![](img/design-debug.jpg)

A menu 310 wide with search on top. Every group starts closed.

### Sound
![](img/design-sound.jpg)

A dome shows how far a sound reaches, orange in the middle where it is at full volume; two white handles set both. Its curve is in
Properties. [What I hear](img/design-hear.jpg) lists what is heard from the ear, each with its own only-this and mute.

### The other tabs

The same frame, list, toolbox and dock; only the contents change. Choices about the view sit in chips at the top left of it.

| | |
|---|---|
| Models | ![](img/design-model.jpg) |
| Vehicles | ![](img/design-vehicle.jpg) |
| Adam | ![](img/design-person.jpg) |
| Adam, moving: the time bar along the bottom | ![](img/design-person-anim.jpg) |
| City blocks | ![](img/design-blocks.jpg) |
| Graphs: dotted ground, plain cards, an orange ring on the picked one | ![](img/design-graph.jpg) |

[Materials](img/design-materials.jpg) · [Bridges](img/design-bridges.jpg)

## Rules for anything new

1. Use the greys, whites and oranges above. No new colour without a new meaning.
2. No box round a section. A hairline and a bold title.
3. One line per setting: label left, control right.
4. Orange only for the one in hand or picked. Hover is always white.
5. One solid white button to a window, for what it is there to do.
6. 12 px words; 11 for small notes; bigger only for titles.
7. 26 high for controls, 28 for rows, 30 for tools and menus.
8. No capitals, no emoji, no coloured icons.
9. If it is only useful on the thing under the pointer, show it only then.
10. One of a few choices is lit with the class `on` (or `aria-selected`), and nothing else is: that is what slides. A button is a real `button`.

## Loose ends in the design itself

- **The Assets tool** in the toolbox still has the old cube. Kobina chose the folder with a box, which the bottom pane already has.
- **Two rings for "picked"**: orange round assets and graph nodes, white round tiles and colours in panels.
- **A solid orange S or M** in "Heard here" carries a small white letter, the one place that breaks the rule on words.
- **Materials ▸ Library** has its section arrows right after the title; everywhere else they are at the right edge.
