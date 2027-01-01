# The model editor

This chapter covers the model editor: how a model is opened, everything on screen while it is in hand, every key, and
what Save writes. It was written from the code on 26 Dec 2026, not from the running editor.

The frame itself (the top bar, how the toolbox folds and moves, dock groups, Settings) has its own chapter. Here you
find only what the model editor puts in each place.

**Keys in this chapter.** `Ctrl/⌘` means ⌘ on a Mac and Ctrl elsewhere. `Alt` is Option on a Mac. Screen labels are in
**bold** and spelled as they appear.

**Words.** A *model* is one file made of *objects*. An object is made of *triangles*. A *face* is a flat patch: the
joined triangles in one plane with one material. *Vertices* are corners and *edges* are the lines between them.

Contents: [Opening](#opening-a-model) · [Tab and closing](#the-tab-and-closing) · [Top bar](#top-bar) ·
[Options bar](#options-bar) · [Objects list](#objects-list-left) · [Toolbox](#toolbox) ·
[Camera and views](#camera-and-views) · [Selecting](#selecting) · [On the canvas](#on-the-canvas) ·
[Tools one by one](#tools-one-by-one) · [Right-click menu](#right-click-menu-on-the-canvas) · [Edit tab](#dock-edit) ·
[Material tab](#dock-material) · [Remesh tab](#dock-remesh) · [Model tab](#dock-model) · [Status bar](#status-bar) ·
[Keys](#keys) · [Windows](#windows) · [Saving and files](#saving-importing-and-exporting) ·
[Kept in the browser](#what-is-kept-in-the-browser) · [Messages](#messages) · [Found while writing](#found-while-writing-not-fixed)

---

## Opening a model

![The model editor](img/now-model.jpg)

One model is in hand at a time. It shows in one of two places, and it is the same editor in both:

- **Studio**: the model alone, on a floor grid of 1 m and 10 m squares.
- **In the game**: the model where it stands, drawn by the game's own materials and light, with only its blocks of the
  city round it. The game's own copy is hidden while you edit.

| Where you are | What to press | What opens |
|---|---|---|
| Properties of a hand-built model, section **Hand-built model** | **Edit in the game** | The model where it stands |
| Same | **Edit alone** | The model in the studio |
| Right-click a hand-built model in the city | **Edit (name) in the game**, **Edit (name) alone** | Same two |
| Right-click a placed asset in the city | **Edit (name) in the game** | Its library model, where this placement stands. The placement is held out of the picture meanwhile |
| Same | **Edit (name) alone** | Its library model in the studio |
| Top bar, **+** (New or open), Make or edit | **New model** | An empty model in the studio |
| Same | **New model, in the city** | An empty model on the ground in the middle of the view |
| Same | **Open a model file** | Asks for a `.glb` and opens it in the studio |
| Asset library | Double-click a card | That model in the studio |
| Asset library, foot of the window | **New model**, **New model in the game**, **Open a .glb to edit…** | As the top bar's three |
| Wardrobe (people), **Edit the pieces** | | The same editor lent to a garment. See [Garments](#garments-the-same-editor-lent-out) |

Things to know:

- The right-click items on a placed asset show only when its file is a `.glb` that is kept with the world. A model
  imported for this session only has no edit items.
- Properties of a placed asset has no edit button. Use the right-click menu.
- A model made in code, or an arrangement of several pieces, has no file to edit: "(name): no model file to open (made
  in code, or an arrangement)".
- A `.glb` from disk brings its shapes and each material's colour, roughness and metalness. **Its textures are not
  carried over.** A material more than half metal becomes the Metal finish; the rest become Render.
- If the model you ask for is already open in the same place, its tab comes to the front as it was.
- If another model has unsaved changes, you are asked about them first.

While it loads the view says "Opening (title)…". If it fails: "It could not be opened: (reason)". A new model starts
with: "A new model: draw a shape on the ground (Rectangle, Ellipse, Line) or add one (G), then Save adds it to the
assets".

### Which file of a hand-built model

A hand-built model can have up to three files. The Model tab's **File** picks one. Each is edited and saved on its own.

| File | What it is |
|---|---|
| **Model** | The full model |
| **Far version** | The lighter one, used on Low and Medium and from far away |
| **What cars hit** | The collision shape |

Where one file does two jobs it is listed once, as **Far version, and what cars hit** or **Model, and what cars hit**.

### Garments: the same editor, lent out

The Wardrobe opens the pieces of a garment in this editor, on the body. The toolbox, the Objects list, undo and the keys
are the same. The differences:

- The dock has **Garment**, **Edit**, **Remesh** above and **Fabric**, **Stitches**, **Paths**, **Reference** below. The
  Material and Model tabs are not there. Those garment tabs belong to the people chapter.
- The status bar has no **Studio / In the game** switch.
- The Objects list has a row for the human at the top, with an eye to hide it. It cannot be selected.
- **Offset** can have more choices under **Drop as**.
- **Add a model** offers other garments' pieces, with the search box saying "Search the pieces".

---

## The tab and closing

- The tab shows the model's name. A dot means changes are not saved, and its tooltip says "(title): changes not saved".
- Close with the tab's ×, a middle-click on the tab, or `Esc` when nothing is in hand or selected and the Select tool is
  in hand.
- Going to another tab keeps the model, its selection and its undo. In the studio the camera is kept too.
- **Reloading the page loses unsaved work and all undo.** They are held in memory only.

If something is not saved, closing or opening another model asks:

> **Save the changes?**
> (title) has changes that are not saved: the game does not have them yet.

| Button | What it does |
|---|---|
| **Save** | Saves, then goes on. If saving fails the question stays |
| **Leave without saving** | Drops the changes |
| **Cancel** | Stays. `Esc` or a click outside does the same |

If the editor breaks, it says "The model editor stopped: (error)" with a **Close** button.

---

## Top bar

| Button | What it does |
|---|---|
| **Undo**, **Redo** | One step. The tooltip names it, for example "Undo: Box added (2 m) (⌘Z)". With none: "Nothing to undo" |
| Either one held down | A list of up to 40 steps. Click one to go back or forward to it. 80 steps are kept |
| **Add to the assets** | Opens the [window](#add-to-the-assets) that puts a copy in the asset library. Not shown for a library model, which Save writes |
| **Save**, **Saved**, **Saving…** | Writes the model. Grey when there is nothing new |

Not undo steps: hiding and showing, opacity, folding a group, and every tool setting.

---

## Options bar

The bar shows the tool in hand, its options, a grey line on what to do next, and the keys group at the right end.

### Always at the right end

| Control | Choices | What it does |
|---|---|---|
| **Clay**, **Blender** | Clay by default | Whose [keys](#keys) are used |
| **Proportional** | Off by default | In a move by the keys, what is round the selection follows and fades out. It works on faces, vertices and edges, not on whole objects |
| **Reach** | 1 to 2000 mm, starts at 50 | How far that goes. Shown while Proportional is on |
| A list with no label | **Smooth** (default), **Sphere**, **Root**, **Linear**, **Sharp**, **Constant** | How the move fades over the reach. Shown while Proportional is on |

### Groups several tools share

| Group | Choices | What it does |
|---|---|---|
| What a click selects | **Object**, **Face** (default), **Triangle**, **Joined**, **Material** | See [Selecting](#selecting) |
| Vertices and edges | **Both** (default), **Vertices**, **Edges** | What the vertex tool, or an Alt-click with Move or Turn, takes |
| **Lock** | **X** (east-west), **Y** (up and down), **Z** (north-south) | Keeps moves to one axis. Press the same one again to let go |
| **Grid** | **Off** (default), **1 cm**, **5 cm**, **10 cm**, **25 cm**, **50 cm**, **1 m** | Moves, drawn shapes, pushes and cuts stop on the grid. With any grid on, turns stop every 15° |
| **Lift off** | Off by default | Off: what joins the faces you move stretches after them. On: they come away |

### Per tool

| Tool | In the bar |
|---|---|
| Select | What a click selects |
| Move | **Lock**, **Lift off**, **Grid**, what a click selects, and "Alt: Both" (what an Alt-click takes). While Alt is held the vertices and edges group takes its place |
| Turn | As Move, plus "Origin: middle", which becomes the button **Origin: reset** once the origin is moved |
| Stretch | **Lock**, **Lift off**, **Grid**, what a click selects, "Alt: from the middle" |
| Distort | What a click selects, "Drag a corner, an edge or a face · Alt: about the middle · Shift: one way" |
| Skew | The same, "Drag a corner, an edge or a face along the box · …" |
| Select Vertices and Edges | **Both**, **Vertices**, **Edges** |
| Line | **Lock**, and how to use it |
| Rectangle | **Corners**, **By**, the measurement, **Grid** |
| Ellipse, Arc, Spline | **Sides** 3 to 96 (starts at 24), the measurement, **Grid** |
| Polygon | **Sides** 3 to 32 (starts at 6), **Corners**, **By**, the measurement, **Grid** |
| Push/Pull | "Distance" (the measurement), **Grid** |
| Offset | "How far", **Drop as**: **Cut into it** (default) or **Lines**, **Grid** |
| Follow Me | How to use it |
| Slice | **Level** (default), **Facing east**, **Facing north**, "Where", **Grid** |
| Add a shape | "(shape): click where it stands, then stretch it", **Sides** 3 to 96 for the cylinder, cone and ball, **Grid** |
| Sculpt | **Brush**, **Size** 0.02 to 50 m (starts at 1), **Strength** 0.05 to 5 (starts at 1), **More detail** |
| Paint | The material in hand, "Alt-click picks one up" |
| Eraser | "Click an edge, a vertex or a face · hold Shift and move: everything in its path" |
| Measure | "Click two points", then the distance |
| Align | **Height** (default), **East–west**, **North–south**; **Lowest**, **Middle**, **Highest**, **Flat**; "or click a point: its level" |
| Remesh | **Remesh** (or **Remesh again**), **Apply to the model**, **Preview** switch, what it is doing |
| Orbit, Pan, Zoom | One line on what a drag does |

**Corners** is **Sharp** (default), **Rounded**, **Scooped** or **Cut**. **By** (0.01 to 20 m, starts at 0.5) appears when it
is not Sharp. Right after you draw a shape the bar says "shapes the one just drawn": changing Corners or By then
changes that shape, in the same undo step.

**The measurement** shows the size as you draw. Type a size and press `Enter` to use it. See [Typed sizes](#typed-sizes).

---

## Objects list (left)

A search at the top finds objects by name.

Titled **Objects**. The top row is the top layer.

### Buttons over the list

| Button | What it does | Greyed when |
|---|---|---|
| **Scroll to selected** | Brings the selected row into sight | Nothing selected |
| **View** | Frames the camera on the selection, and shows it if hidden | Nothing selected |
| **Isolate** | Hides every other object. Reads **Isolate: on** while it is so; press again to show all | Nothing selected |
| **Hide** or **Show** | In this editor only. The game still draws it | Nothing selected |
| **Show all** | Shows every hidden object | "every object is shown" |
| **Group** | Makes the selected objects one group | "select the objects first (rows)" |
| **Sit on the layer below** or **Let go** | See [Layers](#groups-and-layers) | "select a layer first (a row)", or "nothing under it to sit on (drag a layer under it)" |
| **Add a model** | Opens the [Add a model](#add-a-model) window | Never |
| **Duplicate** | A copy, then Move in hand | No row selected |
| **Join** | Makes the selected objects one | "select two objects or more (Ctrl or Shift on the rows)" |
| **Delete** | Takes them out of the model. Undo brings them back | No row selected |

The first four work on the object you are in when no row is selected.

**Opacity** (5 to 100%, in steps of 5) draws the selected objects see-through so you can see behind them. **Solid** appears
when any object is faded and puts them all back. Neither is saved.

### A row

From left to right:

| Part | What it means |
|---|---|
| A small down arrow | It sits on another layer. The tooltip names it |
| Fold arrow and folder | It is a group. Click the arrow to fold it |
| Name | Double-click to rename. `Enter` or clicking away keeps it, `Esc` drops it |
| A percentage | It is drawn see-through |
| **+** or **•** | **Made here**, or **Edited by hand** (the Blender script no longer changes it) |
| A number | Its triangles. For a group: how many objects, then triangles. "12 × 40" is one shape drawn 40 times |
| Lock | Click to lock or unlock. A locked object is passed through by clicks in the picture, but its row still selects it |
| Eye | Hides or shows it, in this editor only |

### Mouse on the rows

| Do this | To |
|---|---|
| Click | Select that object, or every object of a group. With Select in hand the pick becomes **Object** |
| `Ctrl/⌘`-click | Add a row, or take it out |
| `Shift`-click | Select the run of rows from the one clicked before |
| Drag | Reorder. The top half of a row drops before it, the lower half after it, and the lower half of an open group drops into it |
| Right-click | The menu below |

### Right-click menu on a row

A row that is not selected is selected first.

| Item | Notes |
|---|---|
| **View** (F), **Isolate** or **Show all again**, **Hide** or **Show**, **Show all** | As the buttons |
| **Opacity** › | **Solid**, **75%**, **50%**, **25%**, **10%** |
| **Group**, **Ungroup** | Ungroup shows only for something in a group |
| **Sit on the layer below: (name)** | |
| **Sit on** › | Any layer lower in the list |
| **Let go of (name)** | When it sits on something |
| **Lock (not taken in the picture)** or **Unlock**, **Unlock all (n)** | Unlock all shows when something is locked |
| **Rename** | Off for several at once: "One at a time" |
| **Duplicate**, **Transform** › (**Move**, **Turn**, **Stretch**, **Distort**, **Skew**), **Join into one object**, **Delete** | |

### Groups and layers

- A **group** is taken and moved as one. A click on a member in the picture takes the group; a second click takes that
  member alone. New groups are called "Group 1", "Group 2" and so on.
- **Sitting on a layer** keeps an object or group on the surface of one below it in the list. When it is first sat it is
  laid on that surface, its lowest point 1 mm above it. Move or reshape either one and it follows. Move the sitting
  layer and it slides over the surface.

---

## Toolbox

From the top. The key in the third column is for the Clay keys.

| Tool | Icon button or family | Key |
|---|---|---|
| **Select** | Button | V |
| **Move** | Button | M |
| **Turn** | Button | R |
| **Stretch** | Button | S |
| *line* | | |
| **Select Vertices and Edges** | Button | A (not in the game) |
| **Line** | Button | L |
| **Shapes** | Family. Shapes: **Rectangle** ⇧R, **Ellipse** C, **Polygon** N. Curves: **Arc** ⇧A, **Spline** ⇧S | |
| **Push/Pull** | Button | P |
| **Offset** | Button | I |
| **Follow Me** | Button | U |
| **Slice** | Button | K |
| *line* | | |
| **Add a shape (G)** | Family: **Box**, **Cylinder**, **Cone**, **Ball**, **Plane**, **Roof**, **Steps** | G |
| **Sculpt (Q)** | Family: sixteen brushes, [below](#sculpt-q) | Q |
| **Paint** | Button | B |
| **Eraser** | Button | E |
| **Measure** | Button | T |
| *line* | | |
| **Align** | Button | J |
| **Remesh** | Button | Y |

- A family's button is the tool of it used last: a click takes it and opens the rest beside it. With one open, the pointer over
  another opens that one. The button lights up while one of its tools is in hand.
- **Distort** (D) and **Skew** (D again) are not in the toolbox. They are in the **Transform** part of the right-click
  menus and on their key.
- While the remesh preview is open the toolbox waits: "The tools wait while the remesh preview is open: close it (its ×,
  the Preview switch, or Esc) to use them".

---

## Camera and views

### Camera bar (top right of the view)

| Button | Key | What it does |
|---|---|---|
| **Orbit Camera** | O | Left drag turns the view |
| **Pan Camera** | H | Left drag moves across |
| **Zoom Camera** | Z | Drag up to come closer, down to go back |
| **Frame the selection** | F | The selection in view, or the whole model when nothing is selected |
| **The whole model** | 0 | Back to how it opened. Studio only |

The bar is hidden while the remesh preview is open.

### View gizmo

Three coloured axes: X red, Y green, Z blue.

| Do this | To |
|---|---|
| Drag it | Turn the view |
| Click a ball | Look along that axis. Studio: **From the east**, **From the west**, **From above**, **From below**, **From the south**, **From the north** |
| Click the middle | Studio: **The whole model**. In the game: reset the view to north, 35° down |
| `Alt`-click a ball | Lock moves to that axis, or let go. The locked ball is ringed |

In the game it is the city's own gizmo: its tooltips are longer, and it cannot look from below.

### Mouse, studio

| Do this | To |
|---|---|
| Left drag with Move, Turn, Stretch, Distort or Skew, off the handles | Turn the view |
| Right drag | Turn the view. With Move or Turn in hand: move across |
| Middle drag | Move across |
| Wheel | Zoom towards what is under the pointer |
| Right click without moving | The [menu](#right-click-menu-on-the-canvas) |

### Mouse, in the game

Right drag and the wheel are the city camera's own. With the Clay keys, W, A, D, X and Space fly the
camera there and do nothing in the model editor. A left drag with the transform tools still turns the view about what was under the pointer.

### How the model is drawn

All of these are in the [status bar](#status-bar).

| Control | Key | What it does |
|---|---|---|
| Textured ball (default) | | The materials. In the studio: colour, roughness, metal and glass only. The finishes' patterns show in the game |
| Clay ball | | The bare shape |
| Normals ball | | Coloured by which way each surface faces |
| Each object in a colour | | Every object a colour of its own |
| Mesh (on by default) | W | Every triangle's edges on the object worked in |
| See through | X | Edges and vertices behind the front faces too |
| Only the object worked in | / | Draws that object alone |
| **Game** (in the game) | | Fades the city from 100% to 0%, and draws the model over it |

---

## Selecting

There are two ways to select: whole objects or their faces, and vertices and edges.

### Objects and faces

With Select (and with a still click in Move, Turn, Stretch, Distort and Skew) a click takes what the options bar says:

| Pick | Key | A click takes |
|---|---|---|
| **Object** | 1 | The whole object, or its group |
| **Face** | 2 | The flat face under it |
| **Triangle** | 3 | One triangle |
| **Joined** | 4 | Everything joined to it |
| **Material** | 5 | Every face of the object with that material |

`V` again goes to the next one. `Tab` with Select in hand goes between Object and Face.

| Do this | To |
|---|---|
| Click | Select that, and let go of the rest |
| `Ctrl/⌘`-click | Add it, or take it out |
| `Alt`-click, with Select | Take it out |
| Drag a box, with Select | Select what is in it |
| `Ctrl/⌘`-drag a box | Add it. With the Object pick, a box in which everything is already selected takes it out |
| `Alt`-drag a box, with Select | Take out what is in it |
| Double-click, with Select | Everything joined |
| Click on nothing | Let go of everything |

Faces are selected in one object at a time. A click on a face of another object moves to that object and starts again,
even with `Ctrl/⌘` held. To take several objects use the **Object** pick or the list.

### Vertices and edges

Take **Select Vertices and Edges** (A), or hold `Alt` with Move or Turn in hand.

| Do this | To |
|---|---|
| Click near one | Take the nearest vertex or edge |
| Drag a box | Take what is in it. An edge counts only when both its ends are inside |
| `Ctrl/⌘` with either | Add, or take out |
| `A` again, or `1` `2` `3` | **Both**, **Vertices**, **Edges** |

With Move or Turn, let go of `Alt` and the gizmo moves what you took. `Alt+1`, `Alt+2`, `Alt+3` pick Both, Vertices or
Edges there. `Shift` also adds while `Alt` is held (see [Found](#found-while-writing-not-fixed)).

### What cannot be selected

- A **locked** object: clicks and boxes pass through it.
- An object that is **one shape drawn many times** can only be taken whole. It cannot be moved or reshaped here.
- A hidden object.

---

## On the canvas

### The gizmo

| Tool | Handles |
|---|---|
| **Move** | Three arrows, and squares between them for two ways at once |
| **Turn** | Three rings, and the rotation origin in the middle |
| **Stretch** | A handle on each axis, and a yellow cube for all three ways at once |

- Axis colours are X red, Y green, Z blue.
- A ring in hand shows a mark every 15°, the turn so far filled in, and its degrees. `Shift` turns in steps of 15°.
- **Stretch** works from one side: the side opposite the handle stays. Hold `Alt` to stretch from the middle. The yellow
  cube always works from the middle: drag up or right for larger, down or left for smaller.
- Moving faces takes their corners along, so the walls round them stretch. Turn on **Lift off** to pull them away.

### Axis lock

Press X, Y or Z in **Lock**, or `Alt+X`, `Alt+Y`, `Alt+Z`, or `Alt`-click a ball of the view gizmo. The other handles turn
grey and cannot be taken. The lock also holds moves by the keys, the Line tool and the rotation origin. It is off each
time the page loads.

### Rotation origin (the pivot)

With Turn in hand there is a handle in the middle of the rings. The selection turns about it.

| Do this | To |
|---|---|
| Drag it | Move it across the view |
| `Ctrl/⌘`-drag | Move it along the axis the drag follows most |
| Drag with the axis lock on | Move it along that axis |
| Double-click, or **Origin: reset** | Put it back in the middle of the selection |

It follows the grid. Selecting something else puts it back too.

### The Distort and Skew box

A box round the selection with a yellow cube at each corner, a cube in the middle of each edge and a square on each
face. A flat selection gets a frame with no faces. The handle under the pointer turns yellow.

| | Corner | Edge | Face |
|---|---|---|---|
| **Distort** | Goes anywhere | Moves its two corners | Moves its four corners |
| **Skew** | Goes along one of its edges | Slides along itself | Slides along itself |

`Alt`: the opposite one goes the other way. `Shift`: one way only. `Esc`: put it back.

### Snapping

Within about 10 pixels of a vertex, or 7 of an edge, drawing tools take that point. The word by the pointer tells you
which:

| Word | You are on |
|---|---|
| **Endpoint** | A vertex, or the end of a line |
| **Midpoint** | The middle of an edge |
| **On Edge** | An edge |

The Line tool also says **On Face**, **In the air**, **On the ground**, and **On Red Axis**, **On Blue Axis** or **On Green
Axis**. For the Line tool only, red is east-west, green is north-south and **blue is up**, as in SketchUp. The gizmos use
green for up and blue for north-south.

### Typed sizes

Type while a shape, line, push, offset or rounding is in hand, then press `Enter`.

| Type | You get |
|---|---|
| `2.4` or `2.4m` | 2.4 metres |
| `30cm`, `250mm` | Centimetres, millimetres |
| `0.4,1.2` | A rectangle or ellipse, one side then the other |
| `32s` | 32 sides (3 to 96, or 3 to 32 for a polygon) |
| `4s` while rounding edges | 4 segments (2 to 32) |
| `Backspace` | Takes back the last figure |

### Colours you will see

Orange is selected. Dark lines are edges, faint ones are the triangles inside a flat face. Light blue lines are lines
drawn here that belong to no face.

---

## Tools one by one

### Line (L)

Click point after point, on vertices, edges, faces or in the air. Each click starts the next line. A closed flat loop
becomes a face and the line ends. A line across a face splits it. Lines drawn on nothing make an object called "lines".
End with `Esc`, `Enter` or a double click.

### Rectangle, Ellipse, Polygon

- On a face, a shape that fits is cut into it. One that does not fit stands on it. On open ground it makes a new object.
- `Ctrl/⌘`: a square, a circle, an upright polygon.
- Click twice, or press and drag.

### Arc and Spline

- **Arc**: its two ends, then how far it bows.
- **Spline**: point after point. Close it by clicking the first point again, or with `Enter` or a double click.

### Push/Pull (P)

Press on a face and move. Walls grow from its old edge. If you press on selected triangles, they all go.

- Walls that already run the way you pull are stretched, with no new edges.
- `Ctrl/⌘` leaves a face where it was.
- A double click repeats the last distance.

### Offset (I)

- **On a face**: move in to draw its edge again inside (a frame round a panel), or out for a border.
- **With edges selected**: press, then move. Copies of the edges run over the surface. `Alt` slides them. A click drops them
  as **Drop as** says: cut into the surface, or an object of lines.

### Follow Me (U)

Carries a face along a path. Click the face, then the face whose edge it should go round. Or select the path's edges
first, then click the face.

### Slice (K)

Cuts all the way round at the pointer: **Level**, **Facing east** or **Facing north**. `Tab` turns it. Only the selection is
cut when there is one.

### Add a shape (G)

| Shape | For |
|---|---|
| **Box** | Walls, slabs, plinths |
| **Cylinder** | A column, a tank, a drum |
| **Cone** | A spire, or a pyramid with few sides (24 sides at most) |
| **Ball** | A dome, a finial |
| **Plane** | A flat sheet: paving, a sign, a canopy |
| **Roof** | A pitched roof with a ridge along its length |
| **Steps** | A flight of steps |

Click where it stands. It is made at a size that reads well from where you are, as a new object with the material in
hand. Then Stretch is in hand and the pick is **Object**.

### Sculpt (Q)

Press and drag on an object. With faces selected, only those move. A brush moves vertices, so a flat wall needs **More
detail** first: each triangle becomes four, up to 600,000 in one object.

`Alt`: the other way. `Shift`: smooth, with any brush. `[` and `]`: smaller and larger.

| Brush | Key | What it does | With Alt |
|---|---|---|---|
| **Raise** | ⇧H | Lifts straight up | Lowers |
| **Lower** | ⇧J | Presses straight down | Raises |
| **Draw** (default) | ⇧D | Pushes the surface out | In |
| **Clay** | ⇧C | Builds up to a level, hollows first | Cuts down |
| **Layer** | ⇧L | One even step, however often you pass | Lowers |
| **Inflate** | ⇧I | Each vertex out along its own direction | In |
| **Crease** | ⇧E | A sharp valley | A ridge |
| **Pinch** | ⇧P | Draws vertices to the middle | Away |
| **Smooth** | ⇧M | Evens out bumps | |
| **Flatten** | ⇧F | Towards a flat | |
| **Fill** | ⇧U | Brings hollows up | |
| **Scrape** | ⇧X | Takes bumps down | |
| **Grab** | ⇧G | Carries what was under the press | |
| **Snake hook** | ⇧K | Drags it out, the brush going along: horns, spouts | |
| **Nudge** | ⇧N | Slides the surface along the stroke | |
| **Twist** | ⇧T | Turns about the brush's middle | The other way |

### Paint (B)

A click gives a face the material in hand. A drag paints every face it passes. With the **Triangle** pick it paints one
triangle at a time. `Alt`-click takes a face's material in hand.

### Eraser (E)

Click an edge, a vertex or a face. An edge between two flat faces joins them. A vertex takes its edges with it. Hold
`Shift` and move to erase everything in the way, as one undo step. **With `Shift` held it erases even with no button
pressed.**

### Measure (T)

Click two points for the distance, along the ground and up.

### Align (J)

Brings the selection to one level along the way chosen: **Lowest**, **Middle**, **Highest**. **Flat** puts it on the flat
through its middle. Or click a point on the model and the selection takes its level.

### Remesh (Y)

See the [Remesh tab](#dock-remesh).

### Moving with the keys

With Move, Turn or Stretch in hand, press its key again (Clay keys), or press G, R or S (Blender keys). The selection
follows the pointer with no handle.

| While it moves | What it does |
|---|---|
| `X`, `Y`, `Z` | Lock to that axis. Again: the selection's own axis. A third time: free |
| `Shift` with one of them | The flat of the other two |
| Figures, `m`, `cm`, `mm` | An exact amount: metres, degrees for a turn, times for a stretch |
| `-` | The other way |
| `Ctrl/⌘` held | In steps: the grid (or 1 cm), 5°, or 0.1 |
| `O` | Proportional on or off |
| Wheel, `Page Up`, `Page Down` | Its reach, 2 mm to 2 m |
| Click, `Enter`, `Space` | Keep it |
| `Esc`, right click | Put it back |

It starts on the axis in **Lock**, if one is set.

---

## Right-click menu on the canvas

Right-clicking something that is not selected selects it first (not with the vertex tool).

### With vertices or edges selected

| Item | Greyed when |
|---|---|
| **Erase** | |
| **Merge at their middle** | "Select two vertices or an edge" |
| **Close into a triangle** | "Select two edges that meet, or three corners", or why they cannot close |
| **Select their faces** | |
| **Duplicate as lines** | "Select edges" |
| **Offset over the surface (I)** | "Select edges" |
| **Round, bevel or scallop (⌘B)** | "Select edges" |
| **Transform** › **Move**, **Turn**, **Stretch**, **Distort**, **Skew** | |

### Otherwise

Most are greyed with "Select something first" when nothing is selected.

| Item | What it does |
|---|---|
| **Duplicate** | A copy, then Move in hand. For faces it also turns **Lift off** on |
| **Mirror** › | **East to west**, **North to south**, **Top to bottom**, **East to west, keeping the original**, **North to south, keeping the original** |
| **Transform** › | The five transform tools |
| **Flip to face the other way** | Turns faces that look inwards |
| **Give them a back (two-sided)** | Seen from behind too |
| **Merge into flat faces (fewer triangles)** | Makes each flat face again with as few triangles as it takes |
| **Split each in four** | More triangles, same shape |
| **Make it an object of its own (⇧⌘G)** | With faces selected |
| **Join into one object** | With two or more objects selected |
| **Cut lines into** | Cuts drawn lines into a surface. Select an object of lines and the object to cut, or one object with lines drawn on it |
| **Hide** | With objects selected |
| **Delete** | |

### Below that, always

| Menu | Items |
|---|---|
| **Material** › (with a selection) | **In hand: (name)**, then up to 24 materials of the object |
| **Select** › | **A click takes: Object (1)** and the other four, **All**, **None (Esc)**, **Invert** |
| **Objects** › | **Scroll to it in the list**, **View (F)**, **Isolate** or **Show all again**, **Hide** or **Show**, **Show all**, **Opacity** ›, **Add a model…**, then the layer items of the [row menu](#right-click-menu-on-a-row) |
| **View** › | **Materials**, **Objects in colours**, **Plain**, **Mesh (W)**, **See through (X)**, **Only the object worked in**, **Frame the selection (F)** |

---

## Dock: Edit

What is here depends on the tool and the selection. By default the dock has **Material** above, and **Edit**, **Remesh** and
**Model** below.

### Sculpt (with Sculpt in hand)

| Control | Range or choices | What it does |
|---|---|---|
| **Brush** | The sixteen brushes | |
| **Size (m)** | 0.02 to 20 | How far it reaches |
| **Strength** | 0.05 to 5 | How much each pass does |
| **Falloff** | **Soft** (default), **Sharp**, **None: the same all over** | How it fades to its edge |
| **Mirror** | **Off** (default), **East to west**, **North to south** | Works on the other side of the object too |
| **More detail** | | Each triangle into four |

### Align (with Align in hand)

**Along** (**Height**, **East to west**, **North to south**), then **Lowest**, **Middle**, **Highest**, **Flat**. As in the options bar.

### The selection

Its heading says what is selected: "2 objects", **Selection**, **Vertices and edges** or **Nothing selected**.

**What it is**

| Row | Shows |
|---|---|
| **Triangles** | How many |
| **Size** | East-west × north-south × height |
| Material buttons | Up to six, with each one's share, then "+n". Click one to take it in hand |

**Change it**

| Button | What it does |
|---|---|
| **Duplicate**, **Flip**, **Two-sided**, **Split**, **Merge flat** | As in the right-click menu |
| **Mirror E–W**, **N–S** | Mirrored about its middle |
| **E–W copy**, **N–S copy** | A mirrored copy beside it |
| **Make an object** | With faces selected |
| **Join** | With two or more objects |
| **Delete** | |
| **Cut lines into**, **Add a model** | |

**Vertices and edges** (when some are selected)

| Button | What it does |
|---|---|
| **Erase** | A vertex takes its edges; an edge between flat faces joins them |
| **Merge** | They meet at their middle |
| **Close** | Two edges that meet, or three corners, become a triangle |
| **Their faces** | Selects the faces on them |
| **Duplicate** | The edges copied as an object of lines |
| **Offset over surface** | Takes the Offset tool for them |
| **Cut lines in** | As Cut lines into |

**Round edges** (when edges are selected, or right after rounding some)

| Control | Range or choices | What it does |
|---|---|---|
| **Shape** | **Round (a fillet)** (default), **Bevel (flat)**, **Scallop (scooped)** | |
| **By** | 0.002 to 2 m, starts at 0.02 | How far back from the edge it is cut |
| **Segments** | 2 to 32, starts at 4 | Steps across the round. Not for a bevel |
| **Round them** | | Does it with these settings |
| **With the pointer (⌘B)** | | Move away for more, wheel for segments, or type. Click or `Enter` keeps it, `Esc` puts it back |

Right after rounding, these three still change the edges just made, in the same undo step.

**Clean up** (with vertices, edges or faces selected)

| Button | What it does |
|---|---|
| **Straighten** | Onto the straight line between the two ends |
| **Make round** | Onto the circle that fits best |
| **Even out** | Evenly spaced along their line |
| **Relax** | Smooths the line, ends kept |
| **Flatten** | Onto the flat that fits best |
| **Fill (Alt+F)** | Two edges, three corners or a ring, filled with a face |
| **Extrude (Alt+E)** | Draws open edges out into a strip, then moves it |
| **Merge by distance** | Joins vertices within 1 mm of each other |
| **Grow**, **Shrink** | The selection larger or smaller by one ring |

With the Blender keys the two buttons read **Fill (F)** and **Extrude (E)**.

### The object

A shut group with the object's name.

| Control | Shows or does |
|---|---|
| **Triangles** | With "× n" when one shape is drawn many times |
| **Stands** | "At the model's own ground level", "On the ground under its group …", "Draped: it follows the ground, vertex by vertex", or "One shape drawn n times" |
| **Made by** | "The Blender script", "The script, then edited by hand" or "You, here" |
| **Hidden here** | Hides it in this editor only |
| **Rename** | Asks for a name in a browser box. **The game reads how an object stands from its name** (`drape…`, `ground-<group>-…`), so take care |

---

## Dock: Material

It shows the selection's material when it has just one, else the material in hand. The first material in hand is a white
render.

A change goes to the selection. With nothing selected it only changes the material in hand, for Paint, new shapes and
the next click. Changes made within about a second are one undo step.

At the top are a sample, the material's name and what it is. Three tabs follow: **Color**, **Material**, **Finish**. The last
is off for glass: "Glass has no texture".

### Color

| Control | What it does |
|---|---|
| Forty swatches | A click sets the colour |
| **Recent** | The last eight you used |
| **Your own** | A square for strength and brightness, a strip for hue, and a box for a code such as `#c41e25` |
| **Pick a colour from the screen** | An eyedropper, in browsers that have one |

### Material

Sections you can fold, each with a count:

| Section | Holds |
|---|---|
| **In (object)** | The object's own materials |
| **In the model** | The model's other materials |
| **New** | **White render**, **Cream render**, **Grey concrete**, **Dark concrete**, **Red brick**, **Sandstone**, **Roof tile**, **Roofing sheet**, **Zinc roof**, **Thatch roof**, **Bamboo**, **Steel**, **Black metal**, **Timber**, **Lawn**, **Blue glass**, **Green glass**, **Dark glass**, **Clear glass**, **Lamp** |
| **Materials** | The shared library, from **Standard** and **Car paint** to **Hammered metal** and **Lit strip**. Only the colour, roughness and metalness are taken; the finish stays as it was |
| **Glass** | **Glass**, **Clear glass**, **Tinted**, **Privacy**, **Green tint**, **Blue tint**, **Bronze tint**, **Mirrored**, **Frosted**. Each becomes clear glass, unless you are on mirror glass already |

**Advanced settings**

| For | Sliders |
|---|---|
| Solid | **Roughness** 0 to 1, **Metalness** 0 to 1 (not for thatch) |
| Glass | **Opacity (%)** 0 to 100, **Reflections** 0 to 2, **Smoothness** 0 to 1 |

Mirror glass uses only Reflections, up to 1. Clear glass uses only Opacity, from 2 to 90%.

### Finish

What the surface is made of, as the game draws it. Picking one keeps the colour and wear, and goes back to that finish's
own roughness and metalness.

| Finish | For |
|---|---|
| **Render** | Painted plaster: most walls |
| **Concrete** | Cast concrete, weathered |
| **Precast** | Precast panels and kerbs |
| **Stone** | Dressed stone, cladding |
| **Tile** | Glazed or roof tiles |
| **Brick** | Brickwork |
| **Panel** | Flat cladding boards |
| **Aluminium panel** | Composite panels, glossy |
| **Metal** | Steel, rails, frames |
| **Ribbed sheet** | Corrugated roofing |
| **Zinc** | Corrugated zinc, its ridges running up the slope |
| **Thatch** | Straw in courses, on a sloping face. Straw in the game, plain in the studio |
| **Bamboo** | Canes side by side, up the face |
| **Louvres** | Slatted screens |
| **Glazing (solid)** | Windows drawn solid: curtains, frosted glass |
| **Timber** | Planks and boards |
| **Stone pitching** | Rubble set in a bank |
| **Crushed rock** | Loose stones on a bank |
| **Bare earth** | Ground with its grass off |
| **Turf**, **Lawn** | Rough grass, mown grass |
| **Lamp** | Lit at night |
| **Floodlit** | A monument lit by floodlights at night |

There is no relief control for these models, and no tab for laying out texture coordinates (UVs).

### Under the tabs

| Control | Range or choices | Shown for |
|---|---|---|
| **Kind** | **Solid**, **Mirror glass**, **Clear glass**, **Mural** | Always |
| **Wear** | 0 to 100%, 30 when not set | Solid |
| **Mirror** | 0 to 100% | Mirror glass |
| **Rooms** | On or off: lit rooms behind it at night | Mirror glass |
| **Solid** | 2 to 90%: how solid it is face on | Clear glass |
| **Tile** | 1 to 16, in the murals' picture | Mural |
| **Change it everywhere the model has it** | Off by default | Always. On: a change goes to every object with this material |

The last line is the material's name in the file. The game reads the look from it.

---

## Dock: Remesh

Makes the selection again with fewer triangles, or as even quads. It works on the objects selected, else the faces
selected, else the whole model. Hidden objects are left out. Taking the tool (Y) brings this tab up.

### Reduce

| Control | Range or choices | What it does |
|---|---|---|
| **Kind** | **Quads**, **Triangles** | Quads suit round shapes. Triangles keep hard edges, for walls and machines. Picked for you when the model is read: many open edges gives Triangles |
| **Count** | From 100 to the model's own triangles (at least 4,000, at most 500,000) | How many faces you want. Below it: the share of the original |
| **Relax** | 0 to 8, starts at 2 | Evens the quads out. Quads only |
| **Hard edges (°)** | 20 to 180. 40 for triangles, 180 (off) for quads | Edges sharper than this stay sharp |
| **Remesh** or **Remesh again** | | Runs it. Off while it says "Reading…" |

### Bake (shut)

| Control | Range or choices |
|---|---|
| **Texture size** | **512**, **1K** (default), **2K**, **4K** |
| **Chart angle (°)** | 30 to 75, starts at 50. Lower: more and flatter pieces |
| **Four samples a texel** | Off or on. Smoother, four times the time |

The baked pictures are for the preview and for saving. The game does not use them: it draws the model by its materials.

### Result (shut)

"Nothing remeshed yet.", or: **Faces**, **Triangles drawn**, **Vertices**, **Distance from original**, **Open edges**, **UV charts**,
**Time**, and three small pictures: **Base colour**, **Normal**, **AO · rough · metal**.

### Save

These download files. They do not change the model.

| Button | File |
|---|---|
| **GLB** | `(name)_remeshed.glb`, with the baked textures. Off until the bake is done |
| **OBJ (quads)** | `(name)_remeshed.obj` |
| **Textures** | One PNG for each baked picture |

### Model

What was read in: **Name**, **Triangles**, **Vertices**, **Open edges**.

### Putting it into the model

**Apply to the model**, in the options bar. It is one undo step. Each new face takes the object and material of the old
face nearest it. When only some faces were remeshed they are sewn back into the rest. Texture coordinates are not
carried. If the model changed in between: "Not applied: the model changed since it was remeshed. Remesh again".

### The preview window

Opens over the view with the tool. The **Preview** switch turns it off and on.

| Control | What it does |
|---|---|
| **Compare**, **Original**, **Remeshed** | Side by side with a line you drag, or one alone. The two others wait for a result |
| **Wireframe** (on) | The faces' edges |
| **Baked normals** (on) | The result with its baked detail |
| Three balls | Textured, Clay, Normals |
| × or `Esc` | Close it |

While it is open only undo, redo, Save, Help and `Esc` work from the keyboard.

---

## Dock: Model

### A hand-built model

| Control | Shows or does |
|---|---|
| **Shown** | **Alone, in a studio** or **In its blocks of the city** |
| **File** | [Which file](#which-file-of-a-hand-built-model) is in hand |
| **Objects** | How many |
| **Triangles** | How many, and how many more or fewer since it opened |
| **By hand** | How many objects you changed, and how many you took away |
| **Grid** | The same grid as in the options bar |
| **Add to the assets…** | Opens the window |

**Shown** and **File** open the file again, so you are asked about unsaved changes first.

### A library model, or a new one

| Control | Shows or does |
|---|---|
| **Name** | Its name in the library |
| **Shown** | **Alone, in a studio** or **In the game**. The model goes along as it is, saved or not |
| **In the assets** | "Yes (…)" or "Not yet: Save adds it" |
| **Stands at** | East, north and height, in the game |
| **Objects**, **Triangles**, **Grid** | |
| **Add to the assets**, **Save to the assets** or **Saved in the assets** | The same as Save |

**A new name saves a new library model.** The one under the old name stays in the library.

---

## Status bar

From left to right:

| Item | What it is |
|---|---|
| **Studio**, **In the game** (chips over the view) | Where the model is shown |
| Triangles | The count, then + or − since it opened |
| Objects | The count |
| File name | The file in hand |
| Selected | How many objects, or triangles, vertices and edges |
| History | Steps undo can take back |
| **not saved** | When there are changes |
| The message | What just happened, or why something did not. Hover to read it whole |
| **Game** (in the game) | 0 to 100% in steps of 5. Fades the city so you can see under the ground and inside walls. Back to 100% each time the page loads |
| Mesh, See through, Only the object worked in, Each object in a colour | See [How the model is drawn](#how-the-model-is-drawn) |
| Three balls | Textured, Clay, Normals |
| Help | The help window (`?`) |

---

## Keys

Keys do nothing in the model while you type in a box; `Esc` leaves the box. The frame's own keys, such as `Ctrl/⌘+\` for
the list and `Ctrl/⌘+,` for Settings, come first.

### Clay keys (the default)

**Tools**

| Key | Tool | Key | Tool |
|---|---|---|---|
| V | Select; again: next pick | P | Push/Pull |
| M | Move; again: move with the pointer | I | Offset |
| R | Turn; again: turn with the pointer | U | Follow Me |
| S | Stretch; again: stretch with the pointer | K | Slice |
| D | Distort; again: Skew | G | Add a shape; again: next shape |
| A | Select Vertices and Edges; again: next | Q | Sculpt; again: next brush |
| L | Line | B | Paint |
| ⇧R | Rectangle | E | Eraser |
| C | Ellipse | T | Measure |
| N | Polygon | J | Align |
| ⇧A | Arc | Y | Remesh |
| ⇧S | Spline | O, H, Z | Orbit, Pan, Zoom |
| ⇧ and a letter | A [brush](#sculpt-q) | | |

**Selecting and editing**

| Key | What it does |
|---|---|
| 1 to 5 | What a click takes. With the vertex tool, 1 to 3: Both, Vertices, Edges |
| Alt+1, 2, 3 | Both, Vertices, Edges, with Move, Turn or the vertex tool |
| Alt+X, Y, Z | Axis lock |
| Ctrl/⌘+A, Ctrl/⌘+I, Alt+A | All, invert, none |
| Ctrl/⌘+L | Everything joined to the selection |
| Alt+L | Everything joined to what is under the pointer |
| Ctrl/⌘+=, Ctrl/⌘+- | Grow, shrink |
| Delete, Backspace | Delete. With vertices or edges: erase |
| Ctrl/⌘+D | Duplicate |
| Ctrl/⌘+G, Ctrl/⌘+U | Group, ungroup |
| Ctrl/⌘+Shift+G | Make the selection its own object |
| Ctrl/⌘+Alt+G | Sit on the layer below, or let go |
| Ctrl/⌘+J | Join objects |
| Ctrl/⌘+Shift+L, with Alt too | Lock or unlock; unlock all |
| Ctrl/⌘+B | Round edges with the pointer |
| Ctrl/⌘+M, then X, Y or Z | Mirror |
| Alt+S | Shrink/Fatten: along each vertex's own direction. Not for whole objects |
| Alt+E, Alt+F | Extrude, Fill |
| Alt+M, Alt+Shift+M | Merge at the middle; merge within 1 mm |
| Shift+O | Proportional |
| Alt+H | Hide the selected objects. None selected: show all |
| Alt+Shift+H | Hide the others |
| [ and ] | Brush smaller, larger (up to 50 m) |

**View and file**

| Key | What it does |
|---|---|
| F, or Num . | Frame the selection |
| 0, or Num 0 | The whole model (studio) |
| Num 1, 3, 7 | From the south, east, above. With Ctrl/⌘: the opposite side (studio) |
| W, X, / | Mesh, See through, Only the object worked in |
| Tab | With Select: Object or Face. With Slice: turn the cut |
| Ctrl/⌘+Z | Undo |
| Ctrl/⌘+Shift+Z, Ctrl/⌘+Y | Redo |
| Ctrl/⌘+S | Save |
| ? | Help |
| Esc | Let go of what is in hand; then clear the selection; then back to Select; then close |

**In the game** these do not reach the editor, because they fly the camera: A, D, W, X and Space, with or without Shift.
So use the toolbox for Select Vertices and Edges, Arc, and the Draw and Scrape brushes, the right-click menu for
Distort, and the status bar for Mesh and See through. With the Blender keys, A and X are taken by the editor there too.

### Blender keys

Press **Blender** at the right of the options bar. These change:

| Key | What it does |
|---|---|
| G, R, S | Move, turn, stretch [with the pointer](#moving-with-the-keys) |
| X, Delete | Delete |
| E, F | Extrude, Fill |
| M, Alt+M | Merge at the middle; merge within 1 mm |
| A, Alt+A | All, none |
| L | Everything joined to what is under the pointer |
| H, Alt+H, Shift+H | Hide the selected objects, show all, hide the others |
| O | Proportional |
| P | Make the selection its own object |
| I, K | Offset, Slice |
| Shift+D | Duplicate, then move |
| 1, 2 | Vertices, edges |
| 3 | Select with the Triangle pick |
| Tab | Select, going between Object and Triangle |
| Alt+S | Shrink/Fatten |
| Ctrl/⌘ with I, L, =, -, M, J | Invert, linked, grow, shrink, mirror, join |
| Num 1, 3, 7, 0, . | Views, as in Clay |

Every other key stays as in Clay: V, B, C, N, U, Q, T, J, Y, W, Z, D, Shift+R, Shift+A and the rest.

These tools have **no key** under Blender keys, because their letter is taken: Move and Turn and Stretch as tools with a
gizmo, Push/Pull, Line, Eraser, Add a shape, Pan, Orbit, the vertex tool set to Both, and the Draw and Raise brushes.
Use the toolbox. `F` no longer frames (use Num .), and `X` no longer turns on See through.

---

## Windows

### Add to the assets

> A copy of the model as it is now, every object, goes into the asset library (Imported), to place anywhere. The model
> in hand is not changed (its own Save still writes the landmark).

One box, **Its name in the library**. **Add** (off with no name, or while it says "Adding…") and **Cancel**. `Enter` adds,
`Esc` or a click outside closes. **A name already used there is written over, without asking.**

### Add a model

> Its objects come in where they stand in their own model, grouped, selected, with Move in hand.

- **A .glb file: drop it here, or click to choose one**.
- **Search the models**, over a list of the city's hand-built models (300 shown at most).
- **Close**, or `Esc`.

It says "Adding (name)…", "Nothing matches", or "(name): nothing in it to add". Shapes drawn many times are left out.

### Help

"Model editor: help", from `?` or the status bar. `Esc`, `?`, × or a click outside closes it.

---

## Saving, importing and exporting

**Saving needs the dev server.** In a built editor: "Saving needs the dev server (it writes the model's file)".

| In hand | Save writes | Then |
|---|---|---|
| A hand-built model | Only the objects you changed, and the names of those you took away | The game draws the new model at once, except for the collision file |
| A library or new model | The whole model as one `.glb` in the library | **Save the city too**, or the library's list in `world.json` does not have it |
| A garment | Its own file, through the Wardrobe | |

**A hand-built model.**

- Your changes are kept beside the Blender scripts, in `blender/landmarks/edits/(id).web.glb` and `(id).web.json`. They are
  laid over the script's own model into the file the game loads, `public/data/v1/landmarks/(id).glb`.
- An object you change is yours from then on. When the script runs again it makes the others, and yours go on top.
- The script's own model is kept in `models/model-source`. If you save with nothing changed by hand any more, that one is
  put back.
- A model with near parts of its own (the beaches) is packed again as it is saved.
- The message: "(title) saved: 3 objects by hand, 1 taken away, the file 2.40 MB".

**A library model.**

- It goes to `public/edits/assets/(name).glb`, under **Imported**.
- A new model made in the game is also placed where you made it, the first time you save.
- One of Clay's own models is never written over: Save adds a copy.
- Every copy of it already placed in the game changes at once. A renamed one keeps its name and its place.

**Out of the editor.** There is no plain export of the model. The Remesh tab's **GLB**, **OBJ (quads)** and **Textures** download
the remeshed result. To keep a whole copy as a file, use **Add to the assets**.

---

## What is kept in the browser

| Kept | Not kept |
|---|---|
| What a click takes, sides, corners, grid, **Lift off** | The model, its undo and its selection |
| The material in hand, the brush and its settings | The tool in hand (it starts on Select) |
| How the model is drawn, Mesh, See through, Only the object worked in | The axis lock and **Game** |
| Rounding, Align and Offset choices | Opacity, which objects are hidden |
| Clay or Blender keys, Proportional and its reach | The way Slice cuts, and the Remesh settings |
| Dock layout, one for models and one for garments | The studio's camera |
| The Material tab: which tab, which sections are folded, recent colours | |

---

## Messages

The status bar says why something did not happen. The ones you are likely to meet:

| Message | What to do |
|---|---|
| "Push/Pull: press on a face", "Offset: press on a face" | Press on the model |
| "Offset: that face is not flat" | Offset flat faces only |
| "Offset in …: the face has no room for it (or has a hole in it)" | Try less |
| "The (shape) crosses itself: not made" | Draw it again without crossing |
| "The corners do not fit the face that way: left as they were" | Make **By** smaller |
| "Round edges: select edges first …" | Take edges with A, or Alt with Move |
| "Round edges: too wide for the faces there …: try less" | Make **By** smaller |
| "Round edges: too small to shape (a millimetre and a half at least)" | Make **By** larger |
| "Follow Me: click the face to carry (its profile)" | Click the face first |
| "Follow Me: the edges selected are not one path (they branch, or are apart)" | Select one unbroken run |
| "Follow Me: the profile lies along the path there …" | Stand the face square to the path |
| "Slice: the cut crosses nothing there" | Move the cut |
| "Align: they are level already …" | Nothing to do |
| "Merge: nothing to gain there …" | It has as few triangles as it can |
| "Not closed: …" | Take two edges that meet, or three corners |
| "Fill: select two edges, three corners, or a ring of edges or vertices" | As it says |
| "Extrude: select open edges …" | Take edges with a face on one side only |
| "Shrink/Fatten: select vertices or faces of an object" | It does not work on whole objects |
| "(object) has no vertex under the brush there …" | Larger brush, or **More detail** |
| "(object) would have n triangles: select the part to sculpt, and split that" | Select fewer faces first |
| "Skew: nothing to take …", "Distort: nothing to take …" | One shape drawn many times is not reshaped here |
| "(object) is locked: its vertices and edges are not taken …" | Unlock it |
| "Another object is called (name)" | Pick another name |
| "In the game: no ground in the middle of the view to stand it on" | Turn the city view to the ground first |
| "Nothing to add yet: draw or add a shape first" | A new model is empty |
| "Not saved: (reason)", "Not added to the assets: (reason)" | The reason comes from the dev server |

---

## Found while writing (not fixed)

Found by reading the code, not by trying them in the running editor. Paths are under `src/editor/`.

**Breaks the rule that Ctrl/⌘ adds and Shift only picks a range**

1. `model/session.ts:423`: with `Alt` held in Move or Turn, `Shift` adds vertices and edges. The tooltips
   (`model/ModelEditor.tsx:862`, `:894`) and Help (`:1898`) say so too.
2. `model/ModelEditor.tsx:1532` and `model/session.ts:1165`: "Shift-click both" to pick the lines and the object to cut.
   In the picture Shift adds nothing. It has to be a Ctrl/⌘-click.
3. `model/session.ts:556`: a Ctrl/⌘-click on a face of another object replaces the selection.
4. `model/session.ts:592`: a Ctrl/⌘ box over faces already selected does not take them out, though a click, a box of objects
   and a box of vertices all do.

**Does nothing, or not what it says**

5. `model/looks.ts:146`: in the Material tab, a material from the **Materials** section keeps only colour, roughness and
   metalness. **Carbon fibre** has no weave and **Lit strip** does not glow, though their samples show both.
6. `model/looks.ts:148`: for mirror glass the **Opacity (%)** and **Smoothness** sliders do nothing, and **Reflections** stops
   at 1 of 2. For clear glass **Reflections** and **Smoothness** do nothing.
7. `model/session.ts:2048`: in the game A, D, W and X go to the camera, with Shift too. So ⇧A (Arc), ⇧D (Draw), ⇧X (Scrape)
   and D (Distort) do not work there, but the toolbox, the menus and Help still show them. `:2061`: G again does not go to
   the next shape there either.
8. `model/blender.ts:162` to `:189`: with the Blender keys the toolbox still shows Clay's letters. P, L, E, G, H, O, M and A
   then do something else, and ⇧D and ⇧H take the Draw and Raise brushes' keys.
9. `model/ModelEditor.tsx:409` to `:440`: the key handler stands aside for Help and the save question, but not for **Add to
   the assets** or **Add a model**. If the text box has lost focus, `Esc` does not close the window and `Delete` deletes the
   selection behind it.
10. `modules/placedAssets.tsx:424`, `:427`: a library card made from a `.gltf` file offers "double-click to edit it in the model
    editor". The editor only opens `.glb`, and answers "no model file to open (made in code, or an arrangement)".
11. `model/doc.ts:183`, `:191`, `:201`: the settings `shape`, `lib`, `ctl` and `remesh` are stored but nothing in
    `src/editor/model` reads them.

**Could lose work**

12. `tools/vite.world.ts:308` (from the project's root): adding to the assets under a name already used writes over that model
    without asking.

**Labels that are wrong, missing or do not agree**

13. `model/ModelEditor.tsx:835`: the falloff list has no visible label, though Help calls it "the Falloff". Help also calls
    Clay/Blender "the Keys switch", and no "Keys" is on screen.
14. `model/ModelEditor.tsx:1203`, `:1894`: a message and Help speak of an Objects *tab* at the window's edge. Objects is the
    list on the left now.
15. `model/ModelEditor.tsx:1931`, `:1939`: Help says to hold the button for the list. A click opens it (`frame/Toolbox.tsx`).
16. `model/ModelEditor.tsx:1939`: Help's list of brushes leaves out Raise and Lower.
17. `model/ModelEditor.tsx:1495` and `:943`: the brush's size goes to 20 m in the Edit tab and 50 m in the options bar.
18. `model/ModelEditor.tsx:567`: the same view is **Plain** in the menu and Clay in the status bar. The menu has no Normals.
19. The same place is **In the game** in the status bar and **In its blocks of the city** in the Model tab.
20. `model/ModelEditor.tsx:1968`: Help says Blender's 3 is "faces". It picks single triangles (`model/blender.ts:186`), and so
    does Tab (`:183`).
21. `model/ModelEditor.tsx:1302`, `:1356`: "Ctrl or Shift on the rows" is shown on a Mac too. `model/session.ts:1189`, `:1216`:
    "⌘B" is shown on Windows too.
22. `model/blender.ts:177`, `:588`: "point at the cloth to take" and "the cloth's edge: a hem …" show for buildings as well.
23. The Save button's hint, "The model's file is written, and the game draws it", also shows for a library model, whose
    placed copies change only after a reload.
24. `ui/look/LookPanel.tsx`: the tab is spelled **Color** while the rest of the panel says "colour".

**Uneven**

25. The Edit tab has no top to bottom mirror; the right-click menu does (`model/ModelEditor.tsx:528`).
26. Properties of a placed asset has no edit button, though a hand-built model's has two (`panels/asset.tsx`).
27. The object's **Rename** uses the browser's own prompt box (`model/ModelEditor.tsx:1573`); the list renames in place.
28. The Line tool calls up "Blue" and north-south "Green". Every gizmo in the same view has them the other way round.
