# Properties: every control for every kind of thing

What the city editor's **Properties** tab shows when something is picked. Written from the code as it stood on
26 December 2026 (`src/editor/panels/**`, `src/editor/ext/plants/**`, `src/editor/modules/**`). It was not checked
against the running editor.

Not here: the top bar, the toolbox, the dock, the settings window, the list of entities, right-click menus and the
tools' own options bar (the frame has its own page), and the other editors (models, vehicles, Adam, street people,
graphs). Where a control is in the options bar too, it is said.

How to read the tables:

- **Label** is the text on screen. **Values** gives the range and the step, then the default in brackets when the code
  has one ("0 to 5, step 0.1 (1)"). No default given means it comes from the thing itself or from the city's data.
- "Only when" means the control is not on screen otherwise.
- "As generated" and "As the city has it" mean: nothing set by hand, the game decides.

Contents: [1 How the panel works](#1-how-the-panel-works) · [2 Which section covers what](#2-which-section-covers-what) ·
[3 Parts many kinds share](#3-parts-many-kinds-share) · [4 Ground and nature](#4-ground-and-nature) ·
[5 Water and sea](#5-water-and-sea) · [6 Roads and paths](#6-roads-and-paths) · [7 Bridges and rail](#7-bridges-and-rail) ·
[8 Walls, gates and buildings](#8-walls-gates-and-buildings) · [9 Street furniture and power](#9-street-furniture-and-power) ·
[10 Life and traffic](#10-life-and-traffic) · [11 Sky and city-wide settings](#11-sky-and-city-wide-settings) ·
[12 Text, sound and effects](#12-text-sound-and-effects) · [13 Assets and models](#13-assets-and-models) ·
[14 Blocks and the City group](#14-blocks-and-the-city-group) · [15 The Materials tab](#15-the-materials-tab) ·
[16 Files covered](#16-files-covered) · [17 Found while writing](#17-found-while-writing-not-fixed)

---

## 1 How the panel works

![Properties of a building](img/now-properties.jpg)

### 1.1 What is at the top

- The tab itself is called **Properties**. The panel has no head of its own: no large icon and no type line. The first
  band carries the picked thing's name.
- **There is no Position, Rotation or Scale block in the panel.** With the Select, Move, Rotate or Scale tool, the
  options bar above the view has **Position**, **Rotation** and **Scale** (X, Y, Z each) for things that can be moved,
  turned or scaled. Rotation there is in radians. In the panel you find plain fields instead, on the kinds that need
  them: Facing, Scale, Lift, Deck level and so on.
- **Nothing picked:** "Select something in the view or in Scene entities to edit its properties."
- **A kind with no pane of its own** (a tunnel, most folders in the list) shows a shut section **Module Data**: its raw
  stored values, to read only.

### 1.2 Bands, sections and headings

| Part | How it looks | What it does |
|---|---|---|
| Band (group) | a full-width head with an arrow at the right | Click the head to shut or open it. Open or shut is remembered on this computer, also after a reload |
| Section | a smaller title with ▸ | Click to fold. It is not remembered: pick the thing again and it is back as it was |
| Inner heading | a title with no arrow | Only a heading, it does not fold |
| Tabs | a row of small tabs under the head | One part at a time. The open tab is remembered for each kind of pane. A tab with nothing in it is left out |

- **Ctrl/⌘ + Shift + "+"** opens every band in the panel, **Ctrl/⌘ + Shift + "−"** shuts them. The panel must have the
  focus: click in it first.
- **Changing the order.** With two or more bands, a grip shows at the far left of a band's head when the pointer is on
  it. Drag it; a line shows where the band will land, and the panel scrolls near its top and bottom edge. With the head
  in focus, **Alt + ↑ / ↓** moves it. **Double-click the grip** to put every band back in its own order. The order is
  kept for each kind of pane.

### 1.3 The Object band

Always last, shut to begin with.

| Label | What it is |
|---|---|
| Name | The name in the list. Type a new one; it is one undo step |
| Kind | The editor's name for the kind. To read only |
| ID | Its number in the saved file. To read only |

Some panes add lines of their own here, such as Area or Length.

### 1.4 The controls

| Control | How to use it |
|---|---|
| Number field (small ranges, 60 steps or fewer) | Drag on the field to change it. Drag on the label to nudge; with **Shift** it goes ten times as fast, with **Alt** a tenth. Click to type; sums work (`12*2`). The arrow keys go one step. The unit stands after the number |
| Slider (large ranges) | Drag the knob. The unit stands in brackets after the label |
| Switch | Label at the left, switch at the right. When several things are picked and differ, its tip says "on for some, off for others" (only on panes that work on many) |
| Tick box | The box stands before the label |
| List | The computer's own drop-down list |
| Colour | A swatch, which opens the computer's colour picker, and a box for the code. The box takes only a full code such as `#d8cfc0`; a half-typed one goes back when you leave the box |
| Text | Typed text is one undo step |
| Button | Does it at once |
| Read-out | A label and a value that cannot be changed |
| Note | A small sign on the section's title. Rest the pointer on it to read, click to keep it open. Some notes stand in the panel as plain lines |

One drag is one undo step. Rest the pointer on a label to read its tip, where it has one.

**Back to the default.** There is no reset sign on each field. A dot after a label (" •") means "set by hand"; it is used
on buildings, footbridges, yard plants, the kinds of sea life and the city-wide rows. To go back, use the pane's own
button: "As generated", "As the city has it", "Reset to…" and so on. (The field with a reset sign and a pin is used only
in Adam's panels.)

### 1.5 Several things picked

The panel shows **the first thing picked**, and for most kinds it changes only that one. These panes change all of the
picked things of the same kind, and say so or are made for it: sand patches, the sea's drawn things (surf, sandbars and
the rest), hull holes, fallen leaves on plants and planted areas. Picking several **nodes** of one path or bridge is another matter:
the node sections work on all of the picked nodes.

### 1.6 When a change shows

Nearly everything shows at once in the view, and is kept when you press Save. The exceptions:

| What | When it shows |
|---|---|
| A city road's lanes, width, kerb line, footway width, drains, lights, palms, bus stops, ramps, trade | After the road bake: Save, then the bake runs, or "Save and bake now". The road's look (surface material, wear, paint, kerb paint and section, footway paving) shows at once |
| Traffic on a newly drawn road | After a reload |
| How many vehicles, people and birds | After "Reload here" on Street life |
| Cars' parts and wheels | After "Save and pack the cars" and a reload |
| A minor road's baked surface | After `npm run data -- roads pack` |

Many things are drawn only on some quality presets. Where the code says so, it is noted.

---

## 2 Which section covers what

| Kind, as the list names it | Section |
|---|---|
| Ground | [4.1](#41-ground) |
| Sculpt layer | [4.2](#42-sculpt-layer) |
| Paint layer | [4.3](#43-paint-layer) |
| Grass, All grass, a grass patch, road grass | [4.4](#44-grass) |
| A plant, a tree, a shrub | [4.5](#45-a-plant) |
| Planted areas | [4.6](#46-planted-area) |
| Hedges | [4.7](#47-hedge) |
| Sand, Beach sand, a kind of sand | [4.8](#48-sand) |
| Wrack lines, tracks, print shapes | [4.9](#49-wrack-lines-tracks-and-print-shapes) |
| Sea | [5.1](#51-the-sea) |
| Surface, Water, Foam, Underwater, Sea animals and the rest under Sea | [5.2](#52-the-seas-parts) |
| Surf, rip current, boat run, water look, sandbar, beach bed, rock shelf, harbour water, wave styles | [5.3](#53-things-drawn-on-the-sea) |
| Sea life | [5.4](#54-sea-life-area) |
| Splash points | [5.5](#55-splash-point) |
| Water bodies, a lake, a lagoon, a mapped river | [5.6](#56-water-body) and [5.7](#57-water-bodies-the-whole-group) |
| Rivers | [5.8](#58-river) |
| Water features | [5.9](#59-water-features) |
| Fishing beaches | [5.10](#510-fishing-beach) |
| Hull hole | [5.11](#511-hull-hole-and-the-boat-it-is-in) |
| A drawn road, roundabout, car park, traffic signals | [6.1](#61-drawn-road) to [6.4](#64-traffic-signals-of-drawn-roads) |
| Road edits, a city road | [6.5](#65-city-road) |
| Kerbs | [6.6](#66-kerb) |
| Dropped kerbs | [6.7](#67-dropped-kerb) |
| Markings | [6.8](#68-marking) |
| Surfaces | [6.9](#69-surface) |
| Drains, road drains | [6.10](#610-drain) |
| Street paths | [6.11](#611-street-paths) |
| A picked street or a named area | [6.12](#612-named-area-and-picked-street) |
| Bridges | [7.1](#71-bridge) |
| A bridge from Place Bridge | [7.2](#72-placed-bridge) |
| Footbridges | [7.3](#73-footbridge) |
| Interchanges, rail and other deck structures | [7.4](#74-interchange) |
| Tunnels | [7.5](#75-tunnel) |
| Walls and fences | [8.1](#81-wall-fence-or-barrier) |
| Gates | [8.2](#82-gate) |
| Buildings | [8.3](#83-city-building) and [8.4](#84-placed-building) |
| Hand-built models | [8.5](#85-hand-built-model) |
| Fuel stations | [8.6](#86-fuel-station) |
| Settlements | [8.7](#87-settlement) |
| Trigger areas | [10. Engine windows](10-engine-windows.md#trigger-area) |
| Street furniture | [9.1](#91-street-furniture-of-the-city) |
| Street lights and signals | [9.2](#92-placed-street-light-or-traffic-light) |
| Road signs | [9.3](#93-road-sign) |
| Flags | [9.4](#94-flag) |
| Bins and dumpsters | [9.5](#95-the-citys-bins) |
| Selling points | [9.6](#96-the-citys-selling-points) |
| Power Lines | [9.7](#97-power-line) |
| Street life, Adam, Faces, Hair, Clothing, Main character's clothes, Rig and poses, Cars | [10](#10-life-and-traffic) |
| Sky, Weather, Clouds, Moon, Sun, Sky backdrop, Stars | [11](#11-sky-and-city-wide-settings) |
| Sound | [11.9](#119-sound) |
| Text | [12.1](#121-text) |
| Lights | [12.2](#122-light) |
| Sounds | [12.3](#123-placed-sound) |
| Effects | [12.4](#124-effect) |
| Assets: models, cars, adverts, masts, stands, bins, boats | [13](#13-assets-and-models) |
| Blocks, City and its rows | [14](#14-blocks-and-the-city-group) |

A folder that has no pane (Hedges, Planted areas, Settlements, Fishing beaches and the like) shows only its Object band.

---

## 3 Parts many kinds share

### 3.1 Path

On everything drawn as a line or an outline: walls, kerbs, markings, hedges, drains, surfaces, power lines, bridges, sand,
the sea's drawn things, street paths. Section **Path**.

| Label | What it does |
|---|---|
| Line, or Outline | Read-out: length, how many nodes, in how many parts, closed or not, and where it came from |
| Turn round (it runs the other way) | Swaps start and end. Only on lines where the direction matters. Some kinds have their own words for it |
| Back to where it was | Puts a city one back where the data has it. Only when it was moved or reshaped |
| Duplicate | A copy beside it. Only on ones made in the editor |

The note tells how to work on nodes in the view: drag to move; Ctrl/⌘ picks more, or boxes them; Shift picks a run;
double-click adds a node, or takes one out; right-click a node for Round this corner, Break apart, Join and Break away;
right-click a stretch for Delete this stretch. Move is M, Turn is R. Several of one kind can be merged.

### 3.2 Concrete: kind, age and weathering

On jersey barriers, concrete buildings, bridges and footbridges, and in the Materials tab. Drawn on High and Ultra; the
section says so on lower presets.

| Label | Values | What it does |
|---|---|---|
| (picture tiles) | Cast in place, Smooth precast, Formwork, Precast panel, Weathered wall | Which concrete it is made of |
| Age (years) | 0 to 40 | How old it is. Every amount below that is not set by hand follows the age |
| Tone | −1 to 1, step 0.05 | Darker or lighter |
| **Weathering** | | |
| Grime | 0 to 100% | Dirt in its pores |
| Rain runs | 0 to 100% | Dark streaks down from its top edges |
| Leaching | 0 to 100% | White lime washed out of it |
| Rust bleed | 0 to 100% | Rust run out of the steel |
| Splash | 0 to 100% | Red earth thrown up its foot by rain |
| **Algae and moss** | | |
| Algae and moss | 0 to 100% | How much has grown on it |
| Which | Algae, Moss, Mixed | What grows |
| Grows | From the foot, From the top, Both | Where it starts |
| Reach | 0.1 to 4 m, step 0.05 | How far it climbs or hangs |
| **Damage** | | |
| Cracks | 0 to 100% | How many |
| Spalls | 0 to 100% | Pieces broken off to the steel |
| Joints every | 0 to 12 m, step 0.25 | A joint every so many metres. 0 is none |
| Amounts as its age (button) | | Drops the amounts set by hand; they follow Age again |
| As drawn (button) | | Back to the concrete it was given |

### 3.3 Building outline

Section **Shape** (with " •" when changed), on city buildings and placed buildings.

| Label | What it does |
|---|---|
| Outline | Read-out: corners, area, width by depth |
| Corners of | Outer, or Courtyard 1, 2… Which ring the corners in the view belong to. Only with a courtyard |
| Rectangle, L, T, U, Courtyard | Gives it that plan |
| Square the corners | Makes near-square corners square |
| Turn 90°, Turn 180° | Turns the plan |
| Mirror | Flips it |
| Add a courtyard | Cuts a hole in the middle |
| Fill this courtyard | Only when a courtyard is chosen above |
| The data's outline, or Back to its rectangle | Undoes the reshaping. Only when reshaped |
| Snap corners (Alt: off while held) | A dragged corner lines up with others within 35 cm. Not saved |

"Reading the block's outlines…" shows while they load. When a shape cannot be done, the status line says why.

### 3.4 Road surface, paint and paving

On drawn roads, bridges, car parks and city roads.

| Label | Values | What it does |
|---|---|---|
| Material | New asphalt, Asphalt (as the city's), Dusty asphalt, Concrete, Old concrete, Block paving, Laterite, Gravel | The carriageway |
| Pattern | Herringbone, Zig-zag (uni), Stretcher bond, Herringbone 45° | Only with Block paving |
| Colours | Grey; Terracotta; Grey, red bands; Grey and charcoal; Red and grey squares; Grey and ochre | Only with Block paving |
| Tone | 0 to 1, step 0.05 | Light or dark paving. Only with Block paving |
| Shoulders | As the road, or a material (city roads: As built first) | The strips beside the lanes |
| ↺ As the city's roads, or ↺ As the road it carries | | Back to the starting look |
| **Age and traffic** | | |
| Wear | 0 to 1, step 0.05 | 0 new, 1 neglected: cracks, patches, potholes |
| Traffic | 0 to 1, step 0.05 | Polished wheel tracks and oil |
| Pattern | 0 to 255 | Which arrangement of cracks and patches |
| ↻ Another pattern | | Picks another at random |
| **Dust and details** | | |
| Dust | 0 to 2, step 0.125 | Over the whole road |
| Edge dust | | Along the edges |
| Gully grates, Manholes | on or off | Only on sealed roads |
| Wheel ruts | on or off | Only on laterite and gravel |
| **Median** | | |
| Island | Grass, Bare earth, Block paving, Concrete | Only where there is a raised median |
| **Paint** (Markings tab) | | |
| Condition | 0 to 1, step 0.05 | How worn the paint is |
| Line colours | As the road's class, All white | |

### 3.5 Kerb, footway, drain and plants beside a road

Tab **Sides**, with inner tabs **Both**, **Left** and **Right**, on drawn roads and bridges. When the two sides differ,
Both warns you and shows the right side; a change there goes to both.

| Label | Values | What it does |
|---|---|---|
| **Kerb** (switch) | | |
| Section | Half-battered, Bullnose, Square, Splayed (mountable) | The kerbstone's shape |
| Height (m) | 0.05 to 0.35, step 0.01 | Above the road |
| Paint | Bare concrete, Black and yellow, Black and white | |
| Gutter | on or off | A concrete strip in front of the kerb |
| **Footway** (switch) | | |
| Width (m) | 0.5 to 8, step 0.1 | |
| Paving | Block paving, Concrete, Old concrete, Dusty asphalt, Laterite, Gravel | With block paving: Pattern, Colours, Tone as in 3.4 |
| **Drain** (switch) | | |
| Kind | Open U, Open V, Storm drain, Covered | Then the sizes of 6.10 |
| **Plants** (switch; Verge on a bridge) | | |
| Tree | the city's tree species | |
| Size | 6 to 30 | Size class |
| Spacing (m) | 3 to 40, step 0.5 | |
| Verge width (m) | 0.6 to 6, step 0.1 | |
| Variation | 0 to 1, step 0.05 | How much trees differ |
| Ground | The ground as it is, Grass, Bare earth | |
| Order out from the road | drag list | What comes first from the road. Only with two or more switched on |

### 3.6 Speed ramp

On drawn roads and city roads, for the ramp at a node.

| Label | Values | What it does |
|---|---|---|
| Height (cm) | 2 to 30 (asphalt hump: 2 to 20), step 0.5 (9) | |
| Top width (m) | 0.5 to 20 (3) | The flat top of a paved ramp. On a hump this is Length (m), 0.6 to 6 |
| Steepness (%) | 2 to 50, step 0.5 | The slope up. Paved ramps |
| Width across (m) | 0 to 40, step 0.5 (0) | 0 is kerb to kerb |
| ↺ Usual size | | Back to the defaults |

### 3.7 Fallen leaves

On plants and planted areas. Changes go to every picked plant or area.

| Label | Values | What it does |
|---|---|---|
| Leaves under it, and falling | on or off | Everything below shows only when on |
| Leaf | The plant's own, Neem, Mango, Indian almond, Mahogany, Mast tree, Flamboyant, Fig, Bougainvillea | |
| On the ground | 0 to 0.4, step 0.01 (0.1) | How much of the ground is covered |
| Differ from plant to plant | 0 to 1 (0.7) | |
| Falling a minute, each plant | 0 to 15, step 0.5 (2) | |
| Spread (of the crown) | 0.5 to 2, step 0.05 (1.2) | How far out, in crown widths |
| Heaped up (m) | 0 to 0.2, step 0.01 (0) | |
| Green ones | 0 to 1, step 0.01 (0.08) | |
| Dry ones | 0 to 1, step 0.01 (0.55) | |
| Rotting ones | 0 to 1, step 0.01 (0.1) | |

### 3.8 Trash and pests

On bins and dumpsters, the city's and placed ones. A switch shows only where that bin has the thing.

| Label | What it does |
|---|---|
| Trash in it | Filled or empty |
| Trash around it | Litter on the ground |
| Trash lies | In front, or Behind. Only with Trash around it |
| Flies | With their buzzing. Close up, on High and Ultra |
| Roaches | Close up, on High and Ultra |

### 3.9 The settings of a selling point

On placed stands and the city's own.

| Label | Values | What it does |
|---|---|---|
| Colour, Second colour, Third colour | colours | Some stands have their own names for these |
| Its own colours (button) | | Back to the colours it picks itself. Only when one is set |
| Goods left | 0 to 1, step 0.05 | 1 full, 0 sold out. Only on stands that sell out |
| Chilled | By itself, Not chilled, Cool, Cold, wet with beads, Iced, frosted | Only on stands with drinks |
| Age | 0 to 1, step 0.05 (0.35 on placed ones) | How worn |
| Open all night | on or off | Only on stands that keep hours |

### 3.10 City-wide rows

Sky, Weather, Clouds, Moon, Sun, Sky backdrop, Stars, Ground, Sea, Water bodies, Street life and Sound are single rows
that cannot be deleted. They work alike:

- Only what you change is saved. A changed field gets " •" after its label.
- The numbers are read again every second, so they follow the game.
- A field whose system is not on this quality preset is not shown.
- The last button is **Reset <name> (N changed)**: "Take every change away: the game's own values come back".
- The eye in the list only hides it while editing. The Sea's eye is the exception: it is saved.
- Fields with no place of their own go in a shut band **More**.

---

## 4 Ground and nature

### 4.1 Ground

Row **Ground** (`ground.tsx`, a city-wide row: see 3.10).

| Label | Values | What it does |
|---|---|---|
| **Ground** | | |
| Relief (light on slopes) | 0 to 4 | How strongly slopes are shaded |
| Colour saturation | 0 to 2.5 | |
| Colour balance | a colour | Tints the ground's picture |
| Blue held under green (roofs) | 0.3 to 1.2 | Holds blue back in the far picture, so roofs do not turn blue |
| **Far city** | | |
| Built-up carpet height (m) | 0 to 12 | How high the far city's rough carpet stands |
| **Textures** | | |
| Ground blend distance (m) | 30 to 600 | Where close ground goes over into the far picture |
| Ground texture distance (m) | 100 to 3000 | How far off ground textures are drawn |
| Sky reflections | 0 to 2 | On wet and smooth ground |
| **Road cracks: where** | | |
| Metres between cracked places (at least) | 40 to 1500, step 10 (320) | A stretch this long has at most one cracked place |
| Share of stretches with one | 0 to 1 (0.35) | |
| Length of a cracked place (m) | 2 to 60, step 0.5 (14) | |
| Only on roads worn past | 0 to 1 (0.3) | Less worn roads have few or none |
| **Road cracks: look** | | |
| How far gone | 0 to 1 (0.6) | A hairline at 0, broken up at 1 |
| Width | 0.3 to 3, step 0.05 (1) | |
| Strength (dark, sunk) | 0 to 1.5 (1) | |
| Alligator cracking | 0 to 1 (0.45) | |
| Share of places with a pothole | 0 to 1 (0.25) | |
| **Grass** | | |
| Season (0 the rains … 1 harmattan) | 0 to 1, step 0.01 | How dry the city's grass is |

### 4.2 Sculpt layer

`sculpt.tsx`. Only read-outs: **Brush**, **Strokes**, **Blocks** (how many blocks it touches), **Peak** (its highest
change), and a note on how to go on sculpting.

### 4.3 Paint layer

`paint.tsx`.

| Label | Values | What it does |
|---|---|---|
| Class | Laterite, Earth, Grass, Leaves, Sparse, Sand, Mud, Rock, Concrete, "Erase (the ground as it was)" | What the strokes turn the ground into. On a layer that paints a class |
| Look | Wet, Leaves, Dust, Bumps, and "Less …" of each "(takes it back)" | On a layer that paints a look over the ground |
| Strokes, Ground | read-outs | How many strokes, how much ground |

### 4.4 Grass

`grass.tsx`, `grassSettings.ts`. On **All grass**, the Grass group, road grass and a drawn grass patch. Fields that wait
because of another setting stay on screen with a line saying why. A preset that draws less than you set says so in the
field's tip.

**Only on a patch**

| Label | Values | What it does |
|---|---|---|
| Fullness | 0 to 100%, step 5 | How much of the patch grows |
| Edge | read-out | Whether nodes have edges of their own |
| Sharpness | 0 to 100% | How crisp the outline is. With nodes picked, only at those nodes |
| Sharp, …; Natural, … (buttons) | | All round, or at the picked nodes |

**On every one**

| Label | Values | What it does |
|---|---|---|
| **Mown** | | |
| Mown | on or off | Cut grass. Height, New growth and Plants wait while it is on |
| Cut at | 10 to 150 mm, step 5 | |
| Pattern | Plain, Stripes, Squares, Rings | The mower's marks |
| Swath | 0.5 to 20 m | How wide a stripe is |
| Way | 0 to 180° | Which way the stripes run |
| Strength | | How strongly the pattern shows |
| Football pitch (button) | | 30 mm, swaths of 5.5 m |
| Kept lawn (button) | | 45 mm |
| **Blades** | | |
| Density | 0 to 3000 /m², step 10 | Blades a square metre |
| Reach | 2 to 800 m, step 5 | How far off blades stand. All grass only |
| Far fullness | 0.5 to 12 layers, step 0.5 | How full it is far off. All grass only |
| **Height and tufts** | | |
| Height | 0.05 to 3×, step 0.05 | Times each variety's own height |
| Bumpiness | 0 to 100%, step 5 | 0 one height, 100 tufts and tussocks |
| **Grows on** (All grass only) | | |
| Grass, Sparse grass, Forest floor, Wetland | 0 to 100%, step 5 | How much of each kind of ground grows blades |
| **Withering** | | |
| Dried | 0 to 100%, step 5 | Turned to straw. Colour only |
| Wilted | 0 to 100%, step 5 | Laid over, shorter and thinner |
| Patchiness | 0 to 100%, step 5 | Alike everywhere, or in patches |
| Patch size | 1 to 60 m | |
| **New growth** | | |
| Short new blades | on or off | Fresh blades round your feet |
| Density | 0 to 1500 /m², step 10 | |
| **Wind and season** | | |
| Wind | 0 to 3×, step 0.05 | |
| Own season | on or off | Off: the game's season |
| Dryness | 0 to 100%, step 5 (40) | Moving it switches Own season on |
| **Varieties** (shut) | | |
| Carpet grass, Couch grass, Guinea grass, Spear grass, Goosegrass, Elephant grass, Mission grass | 0 to 100%, step 5 (25, 35, 10, 15, 15, 0, 0) | Each one's share against the others |
| **Plants and flowers** | | |
| Plants in the grass | on or off | Small wild plants |
| Density | 0 to 200 /100 m² | |
| Flowers | | How many are in flower |
| **Plant kinds** (shut) | | |
| Coat buttons, Sensitive plant, Lantana, Siam weed, Blue snakeweed, Wireweed, Morning glory | 0 to 200% (100, 70, 45, 50, 45, 60, 40) | |
| Reset to defaults (button) | | |

The Object band adds **Ground** and **Area** (patches) and **In view at eye level**, about how many blades and plants
that is.

### 4.5 A plant

`plant.tsx`: the city's trees and shrubs, and planted ones. The options that Place Plant and Paint Plants offer before
planting (Species, Size, Trunk bend, Radius, Density) are in the options bar.

| Label | Values | What it does |
|---|---|---|
| From | read-out | The city's data, or placed in the editor |
| Species | Street tree (neem), Park tree, Umbrella crown (flamboyant), Small tree (mango), Casuarina, Shrub, Coconut palm, Royal palm | |
| Kind | Its own, or one of 32 shrubs (list below) | Only on a shrub |
| Tone | Green, Darker green, Lighter green, Yellow-green, Yellow flowers, Pink flowers, White flowers, Red flowers (flamboyant) | On trees and palms |
| Colour | Colour 1 to Colour 8 | On shrubs, in place of Tone |
| Hide or Show; Delete | | |
| **Size** | | |
| Size (x m tall) | 0 to 31 | The label tells the height in metres |
| Crown width | 0 to 7 | |
| Height | 0 to 3 | |
| **Trunk and facing** | | |
| Trunk bend (…°) | 0 upwards | The label tells the angle |
| Facing | 0 to 359°, from east | |
| **Fallen leaves** | see 3.7 | |

Shrubs: Ti plant, red; Ti plant, pink; Dracaena (song of India); Sword fern; Hibiscus; Bougainvillea; Croton; Ixora;
Round-leaf shrub; Golden duranta; Copperleaf; Plantain; Cassava; Cocoyam; Snake plant; Guinea grass; Allamanda; Oleander;
Pride of Barbados; Lantana; Heliconia; Canna lily; Areca palm; Sago palm; Agave; Caladium; Corn plant (dracaena);
Elephant grass; Siam weed; Sodom apple (calotropis); Banana; Monstera.

### 4.6 Planted area

`vegArea.tsx`.

| Label | Values | What it does |
|---|---|---|
| Area | read-out | |
| Take out what grows there first | on or off (off) | Removes the city's own plants inside it |
| Scatter again (button) | | The same settings, a new arrangement |
| **Planting** | | |
| City mix, Palm grove, Woodland, Mango orchard, Shrubs, Casuarina windbreak (buttons) | | Set the species, how many and the sizes at once |
| Plants a hectare | 10 to 1200, step 10 (120) | |
| Smallest (size class), Largest (size class) | 8 to 31 (16 and 22) | |
| **Species** | | |
| One slider for each of the 8 species | 0 to 1, step 0.05 | Its share of the mix |
| **Fallen leaves** | see 3.7 | |

It never plants on water, buildings or roads.

### 4.7 Hedge

`hedge.tsx`.

| Label | Values | What it does |
|---|---|---|
| Plant | Duranta, golden; Ficus, dark green; Ixora, red flowers; Bougainvillea, magenta; Acalypha, copper leaf; Hibiscus, red flowers; Croton, variegated (Duranta) | |
| In flower | 0 to 1 (0.5) | |
| Shape | Box, Rounded, Tapered (Rounded) | |
| Height (m) | 0.3 to 4 (1.2) | |
| Width (m) | 0.3 to 3 (0.8) | |
| Clipped (loose .. neat) | 0 to 1 (0.75) | |
| **Path** | see 3.1 | |

### 4.8 Sand

`sand.tsx`, `sandSettings.ts`. Three panes.

**A sand patch.** Changes go to all picked patches.

| Label | Values | What it does |
|---|---|---|
| Kind | the kinds of sand | |
| Edit this kind (button) | | Opens the kind; a change there reaches every patch of it |
| Cover | 0 to 100%, step 5 (100) | How much of the ground it covers |
| Dampness: its own | switch, then Dampness 0 to 100% | Off: as its kind |
| Trodden | switch, then 0 to 100% | How walked on it is |
| Wind ripples | switch, then 0 to 100% | |
| Sparkle | switch, then 0 to 10 grains/m², step 0.5 | |
| **Edge** | | |
| Edge | read-out | |
| Sharpness | 0 to 100% | |
| Natural, …; Sharp, … (buttons) | | All round, or at this node |
| **Underfoot** (shut) | | |
| Feet sink | 0 to 12 cm, step 0.5 | How deep feet go in |
| Prints last | 0 to 120 min | 0: no prints |
| Clear prints (button) | | Smooths the sand now |
| A kind of its own (button) | | Makes a new kind from this patch's, used only here |
| **Path** | see 3.1 | |

The Object band adds **Area**.

**A kind of sand.** Built-in kinds: Trodden, Loose, Wind-rippled, Crusted, Damp packed, The wash, Wrack line, Shell
drift, Stained.

| Label | Values | What it does |
|---|---|---|
| Name | text | |
| Scan | Trodden, all prints; Loose, dips and creases; Damp, packed; Dense, grainy; Washed smooth, streaks; Shells and shingle; None, bare grain | The scanned surface under it |
| Colour, dry | a colour | |
| Relief | 0 to 300% | How deep its bumps are |
| Size | 0.5 to 8 m | How large the scan is laid |
| Light and dark | 0 to 300% | How strong its grain is |
| Wind ripples; Weed and litter | 0 to 100% | |
| Sparkle | 0 to 10 grains/m² | |
| Holds water | 0 to 100% | How long it stays wet |
| Softness | 0 to 12 cm | How far feet sink |
| Used by | read-out | How many patches |
| Copy; As it was made, or Delete; Pick its patches (buttons) | | "As it was made" on built-in kinds, "Delete" on your own |

**The groups.** Read-outs **Patches** and **Kinds**; buttons **Draw a patch** and **A new kind**. **Beach sand** has more:

| Label | Values | What it does |
|---|---|---|
| The tide's own weed | 0 to 150% | Along every beach |
| Its own shells | 0 to 150% | |
| Ripples under water | 0 to 200% | |
| Clear prints (button) | | |

### 4.9 Wrack lines, tracks and print shapes

`shoreLines.tsx`, `shoreLineSettings.ts`.

**Wrack line** (what the tide leaves)

| Label | Values | What it does |
|---|---|---|
| Width | 0.3 to 8 m | |
| Weed; Shells | percent | How much of each |
| Rubbish | 0 to 6 pieces/m, step 0.25 | |
| Broken up | percent | Gaps in the line |
| Damp: its own | switch, then Dampness | |
| **Path** | see 3.1 | |

**Track** (prints on the sand)

| Label | Values | What it does |
|---|---|---|
| Whose | A person in trainers, in leather shoes, in sandals, barefoot; A horse; Cattle; A dog; A hen; A car; A quad bike; A motorbike; A canoe, pushed down | |
| Print shape | Their own, or any print shape. "Deleted: a plain dent" when the shape it used is gone | |
| Edit this shape (button) | | Opens that shape |
| How old | 0 to 95% | Older prints are fainter |
| How many | 1 to 20 | Side by side |
| How wide apart | 0 to 12 m | Only with more than one |
| Size | 50 to 200% | |
| How hard they trod | 20 to 300% | |
| Another way of walking it (button) | | A new arrangement |
| **Path** | see 3.1 | |

**Print shape**

| Label | Values | What it does |
|---|---|---|
| Name | text | |
| Outline | Trainer, Leather shoe, Flat sandal, Bare foot, Horse's hoof, Cattle's hoof, Dog's paw, Bird's foot, A drag, A dent, Car tyre, Quad bike tyre, Motorbike tyre, A drop's crater, Plain, no pattern, Soft hollow | |
| Length; Width | 30 to 300% | |
| Depth; Rim | 0 to 300% | How deep it is, and the raised edge round it |
| Used by | read-out | |
| Copy; As it was made, or Delete; Pick its tracks (buttons) | | |

**The groups** have a count and one button each: **Draw a wrack line**, **Draw a track**, **A new shape**.

---

## 5 Water and sea

### 5.1 The Sea

Row **Sea** (`sea.tsx`, a city-wide row, 3.10). Its eye is saved.

**Band Sea**

| Label | What it does |
|---|---|
| What is here | Read-outs of what the sea draws now: how many, triangles, draws, memory, and the button Inspect (5.2) |
| Tide now | The tide's level at this hour |
| Deleted | Parts that were deleted, with "Bring back …" buttons |

**Band The whole sea**

| Label | Values | What it does |
|---|---|---|
| **Drawing** | | |
| Drawn | on or off | |
| Brightness by day | 0.2 to 4, step 0.02 | |
| Brightness at night (share) | 0 to 1.5 | A share of the day's |
| **Look** | | |
| Preset | Accra's sea (the game's own), Sea, River, Lake, Lagoon | Sets the water's numbers at once |
| **Tide** | | |
| Tide | on or off (on) | Whether the level moves |
| High water (m) | −0.2 to 0.9, step 0.05 (0.5) | |
| Low water (m) | −0.9 to 0.2, step 0.05 (−0.5) | |
| High waters a day | 1 to 4 (2) | |
| First high water at (hour) | 0 to 24, step 0.25 (5) | |
| Hold it at a level | on or off (off) | To look at one state of the tide |
| Held at (m) | −0.9 to 0.9, step 0.05 (0) | Counts only while it is held |
| **Its parts** | buttons | Picks a part (5.2); "Drawn sea life areas" goes to those |

**Band Outline** (shut): read-out **Points**, and the button **Reshape the outline**, which picks the sea's outline
(5.6).

### 5.2 The sea's parts

The rows under Sea (`seaPart.tsx`). Every part has:

| Label | What it does |
|---|---|
| (a line of text) | What the part is |
| Drawn now | Yes, or why not: hidden, not on this quality, no sea in view, none near the camera |
| Model | Which model a fish uses |
| Near the camera, or How many | With a line for each kind on parts that hold several |
| Triangles, Draws, Memory | What it costs now |
| Inspect | Looks at it alone, with the camera brought to it. Reads "Inspecting" while on. A double-click on its row does the same |

While inspecting, a bar over the view has the part's name, "N of M", a button for each level of detail, **Previous**,
**Next** and **Done** (Esc). Drag to turn it, wheel to come closer. Nothing is saved.

| Part | What it is | What its pane adds |
|---|---|---|
| Surface | The top of the sea | Drawn here (counts and draw buttons for surf, rips, boat runs and water looks); the coast's own waves, Waves, Ripples, Seen from above, Close up, Shallows, Foam, Foam up close and Reflections, all shut; Its parts |
| Water | Waves, colour, the bed seen through it | Waves, Ripples, Seen from above, Close up, Shallows, Plain sea |
| Foam | White water | Foam, Foam up close |
| Reflections | What the surface mirrors | Reflections |
| Underwater | The view with the camera in the water | Underwater view, Seen from under, Above and under |
| Haze and colour, Sun shafts, Drifting specks | Parts of Underwater | A **Look** section with the fields that are its own, or a note that its look is with Underwater |
| Sea animals | Every fish and shark | Everywhere in the water |
| Each kind of fish | | This kind |
| Hunts | A hunter driving into small fish | Hunts at once, 0 to 3 |
| Sea plants | | Everywhere in the water |
| Seagrass, Sargassum, Sea lettuce, Sea fan, Sea whip, Sponge, Encrusting sponge, Tape grass | | This kind |
| Sea bed items | | Everywhere in the water |
| Reef rocks, Rock outcrops, Rock ledges, Boulder piles | | This kind |
| Sea bed | The ground under the water | Shape; Drawn here (sandbars, beach beds, rock shelves, harbour water) |

Kinds of fish: Round sardinella, Red pandora, Grey triggerfish, Blackchin tilapia, Madeiran sardinella, Chub mackerel
("tiger mackerel"), Yellowfin tuna, African red snapper, Silver catfish, Mudfish (mud catfish), Great white shark,
Scalloped hammerhead, Blue marlin, Anchovy (Keta schoolboys), Bonga shad, Horse mackerel, Crevalle jack, Skipjack tuna,
Barracuda, Cutlassfish (ribbonfish), Cassava fish (croaker), West African Spanish mackerel, Dolphinfish (dorado), Grey
mullet, Dusky grouper, Burrito (bigeye grunt), Greater amberjack, Halfbeak, Porcupinefish, Guinean parrotfish, Chromis.

**This kind**

| Label | Values | What it does |
|---|---|---|
| How many | 0 to 300%, step 5 (100) | |
| Size | 40 to 250%, step 5 (100) | |
| Lives from (m deep); Lives to (m deep) | | The depths it is found at |
| Colour | a colour | Plants only |
| As it was (button) | | |
| Delete this kind (button) | | Gone from the whole sea. "Deleted: Bring back …" returns it |

**Everywhere in the water**

| Label | Values | What it does |
|---|---|---|
| Animals, plants and rocks everywhere | on or off | |
| Density | 0 to 2, step 0.05 (1) | |
| Drawn areas (button) | | Goes to the Sea life areas (5.4) |

**The look sections** (all shut on Surface)

| Section | Label | Values |
|---|---|---|
| The coast's own waves | the Waves and Breaking fields of Surf (5.3) | |
| Waves | Wind speed | 0 to 4, step 0.05 (1) |
| | Wavelength | 1 to 60, step 0.5 (10) |
| | Amplitude | 0 to 2 (0.2) |
| | Choppiness | 0 to 3 (1.5) |
| | Layers | 1 to 8 (5) |
| | Spread | 0 to 90 (40) |
| | Wave dir | −180 to 180 (0): which way they run |
| | Dispersion | 0 to 2 (1) |
| | Lean | 0 to 3 (0.5) |
| Ripples | Ripple | 0 to 0.6 (0.2) |
| | Ripple scale | 0.05 to 2.5 (0.5) |
| | Ripple aniso | 0 to 1 (0.8): how stretched they are |
| | Ripple bias | 0 to 1 (0.8) |
| Seen from above | Caustics | 0 to 2 (1): the net of light on the bed |
| | Chlorophyll | 0 to 2 (1): greener |
| | Turbidity | 0 to 1 (0.12): cloudier |
| | Sss | 0 to 1.5 (1.5): light through the waves |
| | Depth | 0.5 to 40 (8) |
| Seen from under | Turbidity | (0.35) |
| | Fog | 0 to 3 (1) |
| | Caustics | 0 to 3 (1.2) |
| | God rays | 0 to 3 (1) |
| | Distortion strength | 0 to 2 (1) |
| | Distortion scale | 0.1 to 4 (1) |
| | Particle density | 0 to 2 (0.35) |
| | Ripple strength | 0 to 2 (0.6) |
| | Waterline thickness | 0 to 1 (0.3) |
| Above and under | Chlorophyll | 0 to 2 (0.4) |
| Foam | Plate | blend, sparse, mid, dense, procedural: which picture |
| | Foam | 0 to 1 (0.6) |
| | Foam life | 0.5 to 12 (4) |
| | Shore width | 0.2 to 4, step 0.05 (1) |
| | Lap overshoot | 0 to 2, step 0.05 (0.6) |
| | Noise scale; Noise speed | 0.2 to 4 (1); 0 to 3 (1) |
| | Lace low; Lace high | 0 to 1 (0.12; 0.35) |
| | Crest start; Crest full | 0 to 1 (0.72; 0.97) |
| | Opacity | 0 to 1 (1) |
| | Crest scale; Surge rate | 0.2 to 4 (1); 0 to 3 (1) |
| | Contact width | 0 to 2 (0.5) |
| | Streaks; Persistence | 0 to 1 (0.5); 0 to 2 (1) |
| Foam up close | Seen through, Thickness, Bubbles, Spray | 0 to 1 |
| Reflections | Sky; Sun glitter; Surroundings (city, land, boats) | switches, each with an amount |
| Close up | Ruffled patches; Shadows on the water | |
| Shallows | Sand in the wash | |
| Under the water | Underwater view | on or off |
| Shape | Depth (m) | 2 to 150, step 0.5 (85): the open sea's floor |
| | Edge (m) | 0 to 1500, step 5 (185): the shallow strip |
| | Falloff (m) | 10 to 6000, step 10 (1200): how long it takes to reach the depth |
| | Taper | 0 to 1 (0.3) |
| | Bars of its own | on or off: a bar all along the coast with rip gaps in it, where no sandbar is drawn |
| Plain sea | Colour (plain sea) | On presets with the simple sea |

Low and Medium have a simpler sea; fields it does not have are not shown.

### 5.3 Things drawn on the sea

`seaObjects.tsx`. All of them: a line telling what it is; "Changes go to the N … picked." when several are; the fields;
**As it starts** (button, back to its defaults); **Path** (3.1). Outlines have **Area** in the Object band. When one is
deleted the pane says what comes back in its place.

| Kind | Label | Values |
|---|---|---|
| **Surf** | Wave style | Its own, or a wave style |
| | Open the style; Keep as a wave style (buttons) | |
| | Height | 0 to 2 m, step 0.05 (0.8): out at sea, between sets |
| | Height in the sets | 0 to 2.2 m, step 0.05 (1.2) |
| | Time between waves | 5 to 20 s, step 0.5 (12) |
| | Waves from set to set | 6 to 40 (18) |
| | Waves in a set | 1 to 15 (6) |
| | Comes in at | −35 to 35° (0): 0 is square to the shore |
| | How it breaks | −100 to 100% (0): less spills, more crashes |
| | Foam left | 0 to 200% (100) |
| | How far the wash runs | 0 to 200% (100) |
| | Height here | 0 to 150% (100). Only with nodes picked |
| | Same height all along (button) | Drops the nodes' own heights |
| **Rip current** | Width | 4 to 60 m (16) |
| | Strength | 0 to 100% (100) |
| **Boat run** | They go | Read-out: there and back, or round a ring |
| | Kind of boat | Canoe with an outboard, Jet ski |
| | Speed | 3.6 to 57.6 km/h (21.6). A canoe does 43 at most |
| | Boats | 1 to 12 (1). 48 in the whole sea at most |
| | Wake | 0 to 300% (100) |
| | Room to turn | 3 to 80 m (14). Not on a ring |
| **Water look** | Colour | a colour |
| | Cloudiness | 0 to 100% (20) |
| | Foam | 0 to 200% (100) |
| | Calm | 0 to 100% (0): how much of the waves is taken out |
| | Light on the bed | 0 to 100% (0) |
| | Soft edge | 2 to 300 m (40) |
| **Sandbar** | Water over its top | 0.2 to 4 m (2.2) |
| | Height | 0.05 to 2.5 m (0.6) |
| | Width | 6 to 60 m (26) |
| **Beach bed** | Where it drops | 0.1 to 1.5 m (0.5) |
| | Steepness of the face | 4 to 60% (20) |
| | Depth of the terrace | 0.3 to 3 m (0.95) |
| | Width of the terrace | 0 to 30 m (9) |
| | Cusps | 0 to 5 (0) |
| | Cusp to cusp | 8 to 60 m (25) |
| | Join | 2 to 150 m (25) |
| **Rock shelf** | Height | −1.5 to 2 m (0.15) |
| | Ups and downs | 0 to 2 m (0.45) |
| | Cracks; Pools | 0 to 100% (60; 50) |
| **Harbour water** | Depth of the floor | 1 to 20 m (9) |
| | Steepness of the sides | 10 to 600% (600): 600 is a quay wall |
| | Soft edge | 1 to 100 m (6) |

**A wave style** has the read-out **Surf that has it**, the Waves and Breaking fields of Surf, and the buttons **Copy
it**, **Delete it** and **Pick its surf**. The **Wave styles** group has the count **Styles** and **A new style**.

### 5.4 Sea life area

`seaLife.tsx`. High and Ultra.

| Label | Values | What it does |
|---|---|---|
| Area; Now; Drawn | read-outs | Size, what it holds, what is drawn |
| Lay out again (button) | | A new arrangement |
| **Plants** | | |
| Plants per 100 m² | 0 to 600, step 5 (150) | |
| One slider for each plant | 0 to 1, step 0.05 | Its share |
| **Rock formations** | sliders for the rock kinds | |
| **Fish**: Small fish, Big fish, Fresh water | 0 to 12 for each kind | How many, or how many shoals |
| Sardinella in a shoal | 5 to 400, step 5 (120) | |
| Chases | 0 to 6 (0) | Hunters chasing shoals |

The **Sea life** group has **Everywhere under the water**: a switch, **Density** 0 to 2 (1) and **Chases** 0 to 3 (1).
They are the same settings as "Everywhere in the water" and "Hunts at once" in 5.2.

### 5.5 Splash point

`splashPoints.tsx`: where waves throw spray up a rock or wall.

| Label | Values | What it does |
|---|---|---|
| How high | 0.2 to 12 m, step 0.1 (2) | |
| Every; "At least" when it goes with the surf | 0.5 to 60 s, step 0.5 (6) | Time between splashes |
| With the surf | on or off (off) | Only when a wave comes in |
| Off the ground (m) | 0 to 10, step 0.1 (0) | |

The group has the count and **Place a splash point**.

### 5.6 Water body

`water.tsx`, `waterLook.tsx`: a mapped lake, lagoon or river, a drawn one, and the Sea's outline.

**The Sea's outline**: only **Back to the traced outline** and the read-out **Outline**.

| Label | Values | What it does |
|---|---|---|
| **City water** | | |
| Level (m) | 6 m either way of the mapped level, step 0.1 | |
| Back to as mapped (button) | | |
| **River** (a drawn one kept as a water body) | | |
| Width (m) | 12 to 120 | |
| Level at its source (m); Level at its mouth (m) | | |
| **Water body** (drawn) | | |
| Level (m) | | |
| Fill to its shore (button) | | Sets the level from its lowest shore |
| Kind | Lake, pond, reservoir; Lagoon; River, stream, drain | |
| **Look** | | |
| Preset | As its kind (…), Sea, River, Lake, Lagoon | |
| **Reflections** | | |
| Sky, Sun glitter, Surroundings | switches with amounts | |
| **Under the water** | | |
| Underwater view | on or off | |
| **Bed shape** | | Not on a body in several pieces |
| Depth (m) | 0.3 to 30 | |
| Edge (m) | 0 to 100 | |
| Falloff (m) | 1 to 300 | |
| Taper | 0 to 1 | |
| Back to its kind's bed (button) | | |
| **Water settings** (shut) | Edge (Edge offset, 0 to 20, step 0.25), then Waves, Ripples, Seen from above, Seen from under, Above and under, Foam | The fields of 5.2 |

The Object band adds **Mapped as**, **Length** and **Area**.

### 5.7 Water bodies, the whole group

`waterBodies.tsx` (3.10).

| Label | Values | What it does |
|---|---|---|
| Look | by the water in view, lake, river, lagoon | Which look inland water uses |
| Surroundings, and its amount | | Whether inland water mirrors the city |
| Lagoons, Lakes, Rivers (three shut bands) | the number fields of 5.2 | The numbers for every body of that kind. Only sliders: lists and switches are left out |

### 5.8 River

`river.tsx`. A river drawn with the river tool. High and Ultra draw it in full; the pane warns on lower presets.

**River**

| Label | Values | What it does |
|---|---|---|
| **Size** | | |
| Width | 0.6 to 120 m, step 0.05 (8) | |
| Depth | 0.05 to 15 m, step 0.05 (0.9) | |
| **Water level** | | |
| Level | Follows the ground, Evened out along the ground, Set at its ends (Evened out) | |
| Under the ground | −2 to 6 m, step 0.01 (0.28) | Not when Set at its ends |
| At its start; At its end | −10 to 400 m, step 0.01 | Only when Set at its ends. A warning shows if the end is higher |
| Start at the ground; End at the ground (buttons) | | Set that end 28 cm under the ground. Same condition |
| **Flow** | | |
| Flow speed | 0.02 to 15 m/s, step 0.01 (0.8) | |
| Rapids on slopes | 0 to 6 (1) | |
| Switch flow direction (button) | | |

**Nodes.** With none picked, a tip. With nodes picked, each field reads "(the river's)" until it is set there.

| Label | Values |
|---|---|
| Left bank; Right bank | 0.3 to 60 m, step 0.05. Then **Back to the river's width** |
| Left shore; Right shore | 0.2 to 40 m. Then **Back to the river's shore** |
| Depth | 0.05 to 15 m. Then **Back to the river's depth** |
| Flow here | 0.1 to 10× |
| Falls here | Where the ground drops away, Always, Never |
| Made of (the bed here) | The river's, or a bed kind |
| Level pinned | on or off; then Level, −10 to 400 m |

**Parts**: switches **Water surface**, **Under water**, **Bed**, **Rocks**, **Plants under the water**, **Plants out of the
water**, **Floating plants**, **Fish**, **Falls**, **Plume at sea**. All on to begin with.

**In the river** (shut)

| Label | Values |
|---|---|
| Rocks: How many | 0 to 60 /100 m (4) |
| Rocks: Size | 0.2 to 3 m (0.8) |
| Standing out of the water | 0 to 1 (0.3) |
| Tape grass; Size | 0 to 300 /100 m² (20); 0.3 to 3× (1) |
| Along each edge | 0 to 300 /100 m (40) |
| Which | Reeds, Papyrus, Reeds and papyrus (both) |
| Height | 0.5 to 5 m (2.2) |
| Water lilies; In flower | 0 to 100 /100 m² (6); 0 to 1 (0.25) |
| Fish: Groups | 0 to 20 /100 m (2) |
| Fish: Which | Blackchin tilapia, Silver catfish, Mudfish, All three (All three) |

**Dirty river** (open while it is on)

| Label | Values | What it does |
|---|---|---|
| Dirty river | on or off (off) | Floating rubbish |
| Layers | 0 to 4 | How many of the four below are used |
| 1 Scattered evenly; 2 Patches; 3 Heaps drifting; 4 Heaps caught | 0 to 4× (1) | How much of each |
| Size | 0.3 to 3× (1) | |

**Shore**

| Label | Values |
|---|---|
| Shore length | 0.2 to 40 m (3) |
| Bed: V to flat | 0 to 1 (0.55) |
| Bank over the water | 0 to 1 m (0.06) |
| Beach up the bank | 0 to 6 m (0.8) |
| Wet line | 0 to 0.6 m, step 0.005 (0.13) |
| Lapping; Foam along it | 0 to 4× (1) |

**Bed** (shut)

| Label | Values |
|---|---|
| Made of | gravel, sand, pebbles (rounded), cobbles (stones), bedrock, mud (silt), clay, weedy stones (mud) |
| Change between nodes | 0.03 to 1 (0.6) |
| Stone size | 0.3 to 3× (1) |
| Lumpiness | 0 to 3× (1) |

**Surface** (shut)

| Label | Values |
|---|---|
| Colour | mint, jade, blue, peat (tea), silt, murky brown, milky brown, brackish (murky brown) |
| Clarity | 0.1 to 15 m (1.2) |
| Milkiness | 0 to 4 (0.6) |
| Smoothness | 0 to 1 (0.55) |
| Glitter; Spark size | 0 to 6 (1); 0.3 to 5× (1) |
| Refraction; Reflection | 0 to 6 (1); 0 to 2 (1) |
| Leaves afloat | 0 to 4 (0.3) |
| Light on the bed | 0 to 6 (1) |

**Ripples** (shut), all starting at 1: **Ripple size** 0.2 to 6×; **Flat to choppy** 0 to 6; **Undulations**; **Riding the
flow**; **Fine wavelets** 0 to 10×; **Even to patchy** 0 to 4; **Rings at a fall's foot** 0 to 10×; **Rough water: waves**
0 to 10×.

**Foam** (shut), all starting at 1: **How much** 0 to 5; **Bubble size** 0.3 to 5×; **Froth between bubbles** 0 to 4; **How
long it lasts** 0.3 to 6×.

**Falls** (shut)

| Label | Values |
|---|---|
| Thickness | 0 to 3 m (0.35) |
| Smoothness | 0 to 1 (0.25) |
| Lip: cut to rock | 0 to 1 (0.8) |
| Mist | 0 to 5 (1) |
| Glass base; Glass opacity; Glass streaks | 0 to 1 (1); 0 to 1.5 (1); (1) |
| White amount; White opacity | (1); 0 to 2 (1) |
| Throw out | 0.1 to 3× (1) |
| Throw vs flow | 0 to 1 (1) |

**Plunge pools** (shut), all starting at 1: **Water thrown up** 0 to 8×; **Crests: round to folded** 0 to 8; **Sinks where
it lands**; **Stirring**; **Foam and air made** 0 to 8×.

**Sea** (shut)

| Label | Values |
|---|---|
| Joins the sea | Where its mouth is at the sea, Always, Never |
| Plume reach | 0 to 2000 m (120) |
| Plume spread | 0.5 to 12× (2.5) |
| Mixing; Plume colour | 0 to 1 (0.4; 0.8) |

### 5.9 Water features

`waterFeature.tsx`: fountains, ponds, decks, walls and jets. High and Ultra; the pane warns on lower presets.

**Fountain, pond, deck and wall**

| Label | Values | What it does |
|---|---|---|
| Kind | Tiered, Floating Pond, Dry Deck | A wall stays a wall: its list has only Wall |
| **Pool** (Tiered, Floating Pond) | | |
| Shape | Round, Rectangular (Round) | |
| Radius; or Across and Along | 1 to 60 m; 1.2 to 80 m | |
| Depth | 0.08 to 4 m (0.47 tiered, 0.95 pond) | |
| **Edge** | | |
| Raised, Seat wall, Low kerb, Flush (buttons) | | Set the three sizes below |
| Coping height | 0 to 1.5 m | |
| Coping width | 0.08 to 1.5 m | |
| Water under it | 0.02 to 1.5 m | How far the water is under the edge |
| Stone; Tiles | colours | |
| **Bowls**: Tiers | 0 to 3 (3) | Tiered only |
| **Pad**: Across; Along | 1 to 40 m, step 0.1 (8; 6) | Dry Deck |
| **Jets**: Columns; Rows | 1 to 10 (5); 1 to 8 (4) | Dry Deck |
| Height | 0.3 to 6 m, step 0.05 (2.2) | Dry Deck |
| Pattern | Wave, Chase, All together, At random (Wave) | Dry Deck |
| **Wall**: Style | Sheet (glass off a steel lip), Film (water down the stone), Sheet and film, Rain curtain (Sheet and film) | |
| Height | 1 to 12 m, step 0.05 (3.2) | |
| Trough width | 0.4 to 4 m, step 0.05 (1.6) | |
| Flip (button) | | The trough to the other side |
| **Water** | | |
| Pumps | 0.2 to 1.6 (1) | How hard they run |
| Program speed | 0.2 to 4 (1) | How fast the show loops |
| **Lights** | | |
| Lit at night | on or off (on) | |
| Colour | a colour | |

**Bubbler, geyser, crown, tulip**

| Label | Values | What it does |
|---|---|---|
| Kind | Laminar Jet, Bubbler, Geyser, Crown, Tulip | A note tells what it stands in, and warns when a floating one is on dry ground |
| How many | One, A ring of them, A row of them | |
| Count | 2 to 64 | Not with One |
| Ring radius, or Row length | 0.1 to 40 m | Not with One |
| Height; on a tulip Bell radius | 0.1 to 25 m; 0.1 to 2 m | |
| Lean | 0 to 70°, step 0.5 (0) | Bubbler and geyser |
| Leaning | One or a row: The way it faces, Away from the way it faces. A ring: To the middle, Away from the middle, Round the ring | Only when it leans |
| Direction | 0 to 360° (a ring: −180 to 180°) | Bubbler and geyser |
| Show | Steady, Rises and falls, On and off, A wave along them, One after another | |
| Pumps, Program speed, Lit at night, Colour | as above | |

**Laminar jet** (a rod of water from node to node). With nodes picked, first a section for them: **Height**, **Direction**,
**Lean** 2 to 80°, and **Back to the jet's height**. Then Kind, How many, Jet, Water and Lights as above, with **Turn round**.
Lean and Direction move the landing nodes. A warning tells which arcs are too long for their height.

### 5.10 Fishing beach

`aquatic.tsx`.

| Label | Values | What it does |
|---|---|---|
| Area; Now | read-outs | |
| Lay out again (button) | | |
| **Canoes and boats** | | |
| Which canoes | Every size; Mostly big ones, as at James Town; Mostly small ones, as at La | |
| Canoes drawn up | 0 to 60 | On the sand |
| Canoes afloat | 0 to 40 | |
| Fishing boats at anchor | 0 to 8 | |
| **On the sand** | | |
| Fish smokers; Umbrellas | 0 to 30 | |

### 5.11 Hull hole, and the boat it is in

`hullHoles.tsx`. A placed boat has a **Boat** section with holes and water; a hole has a pane of its own.

**On the boat**

| Label | Values | What it does |
|---|---|---|
| How she is | read-out | Whole; Taking on water; Wallowing, filled to the sea outside; Going down; On the bottom |
| Water in her; Coming in; Lower than she was | read-outs | |
| Load | kg, by the boat | What she carries |
| Age | 0 to 100%, step 5 | Old wood is soaked and floats less |
| Engine on | on or off | |
| Water already in her | up to 4 m³, step 0.05 | |
| Somebody baling | on or off | |
| Holes | read-out | 7 at most |
| Click a hole in her (button) | | Then click the hull |
| A hole under the water (button) | | Makes one at once |
| Board them all up (button) | | |

**The hole** (changes go to every picked hole)

| Label | Values | What it does |
|---|---|---|
| In; The boat | read-outs | Which boat, and how she is |
| Across | 0.8 to 100 cm, step 0.2 | Its size |
| Along the planks | 0.5 to 5×, step 0.1 | How much longer than wide |
| From the bow | 2 to 98% | |
| Round her | 0 to 180° | From one side round under the keel to the other |
| Boarded up | on or off | |
| Bullet, Axe, Rock, Crash (buttons) | | Give it that kind of hole's size |
| Torn otherwise (button) | | Another ragged edge |

---

## 6 Roads and paths

### 6.1 Drawn road

`roads.tsx`, `roadTabs.ts`. Tabs **Road**, **Surface**, **Markings**, **Sides**, **Furniture**. The open tab is shared by all
roads: pick another road and the same tab is open. The same bands are in the options bar's road tools only in part: with
a road picked, the bar shows **Type**, **Width**, **Closed loop** and the point buttons; with Edit Road and nothing picked, it
shows the Create controls (Class of road, and buttons for a road, roundabout, car park and traffic signals).

**Road**

| Label | Values | What it does |
|---|---|---|
| Class | Motorway, Arterial, Residential, Lane, Track, Trail | Sets lanes, widths and markings |
| Lanes | the class's own range: motorway 2 to 8 (4), arterial 2 to 6 (4), residential 1 to 4 (2), lane and track 1 to 2 (1) | |
| Lane width | 2 to 6, step 0.05, metres (3.65, 3.5, 3, 2.75, 2.5) | |
| Shoulder | 0 to 4, step 0.1, metres (2.5, 0.8, 0.4, 0.3, 0) | |
| One way | on or off | |
| Closed loop | on or off | Joins the end to the start |
| **Crossings**: Lift it over (road), Lift (road) over it (buttons) | up to 8 | Only where the road crosses another drawn road at one level. The junction goes, both roads run through and the upper one gets an overpass, picked. One undo |

A line gives the whole width.

**Surface**: see 3.4, and **Raised median** (switch). A warning says when the class has no median: "This class has no
median: switch to Motorway, or widen the class." Another says when this preset draws roads plainly.

**Markings**

| Label | Values | What it does |
|---|---|---|
| Default markings | on or off | The class's own lines |
| Section style | Lane default, Solid lines, Diagonal hatch, Chevrons | |
| ▮ Apply to nodes a–b (button) | | Paints that style between the two picked nodes. Reads "▮ Select two nodes first" until two are picked |
| ✕ a–b · style (buttons) | | Takes that painted section out |
| ✕ Clear all sections (button) | | |
| Condition; Line colours | see 3.4 | |

**Sides**: see 3.5. **Both** also has **Paving blocks**: Block length 0.2 to 1.5 m, Block width 0.15 to 1.2 m, Bond (Running
bond, Stack bond).

**Furniture**

| Label | Values | What it does |
|---|---|---|
| Stop side | Right, Left | For the next bus stop |
| ⏹ Bus stop at node N (button) | | "⏹ Select a node first" until one is picked |
| ✕ Stop · … (buttons) | | Takes that stop out |
| Bay depth | 1.5 to 6 m, step 0.1 | How far the bay cuts in |
| Bay length | 6 to 40 m, step 0.5 | |
| Bay taper | 2 to 25 m, step 0.5 | The slanting ends |
| Shelter | on or off | |
| ▬ Speed ramp at node N (button) | | "▬ Select a node first" until one is picked |
| Speed ramp · node N | see 3.6 | Each ramp's sizes, and **✕ Remove this ramp** |
| ✕ Remove all furniture (button) | | In the shut section **All of it** |

### 6.2 Roundabout

Drawn like a road. Its Road tab has **Radius** 8 to 48 m, step 0.5, and a note on the roads that meet it.

### 6.3 Car park

| Label | Values | What it does |
|---|---|---|
| Width; Depth | 10 to 160 m | |
| Bay width | 2.2 to 3.6 m, step 0.05 | |
| Bay depth | 4 to 7 m, step 0.1 | |
| Aisle | 4 to 12 m, step 0.1 | The lane between rows |
| Bay angle | 90, 60, 45 | |
| ⇥ Snap to nearest road (button) | | |
| Bays | read-out | How many fit |
| Surface, Block paving, Wear, Paint | see 3.4 | |

### 6.4 Traffic signals of drawn roads

| Label | Values | What it does |
|---|---|---|
| Enabled | on or off | |
| Min. junction arms | 3 to 6 | Junctions with fewer roads get no lights |
| Min. road class | 0 to 4 | 0 track, 4 motorway |
| Green | 5 to 90 s | |
| Amber | 1 to 8 s, step 0.5 | |
| All-red | 0 to 8 s, step 0.5 | |
| Pedestrian stage; Walk | on or off; 4 to 40 s | |
| Drive on right | on or off | |
| Preview at | 0 to one cycle, step 0.5 | Shows the lights at that moment |
| Network; Drawn; Furniture | read-outs | Counts for all drawn roads, and lines for what was skipped or capped |
| ⧉ Copy road graph JSON (button) | | Copies the drawn roads' network as data |

### 6.5 City road

`cityRoad.tsx`, under **Road edits**. Tabs **Node** (when a node is picked), **Road**, **Surface**, **Markings**, **Sides**,
**Furniture**, **Edits**. You edit either a **Stretch** or the whole road.

**Node**

| Label | Values | What it does |
|---|---|---|
| Node | read-out | Under "Junction picked" or "Node picked" |
| Traffic signals | As built, On, Off | Junctions only |
| Put the node back (button) | | Only when it was moved |
| ⇤ Break away from the junction (button) | | Also Ctrl/⌘ K |
| ✕ Take the node out (of this road) (button) | | |

**Road**

| Label | Values | What it does |
|---|---|---|
| Name; Kind; Length; Editing | read-outs | Editing tells: this stretch, or the whole road |
| Edit the whole road (button) | | |
| Lanes | 1 to 8 | |
| Width (m) | 2 to 40, step 0.1 | |
| As built (w m, n lanes) (button) | | |
| Direction | As built, One way, Two way | |
| Taken out | on or off | Removes the stretch |

**Surface**: 3.4, with **As built** or **As the rest of the road** to go back.

**Markings**

| Label | Values |
|---|---|
| Centre line | As built, None, Dashed, Solid |
| Lane lines; Edge lines | As built, On, Off |
| Condition; Line colours | see 3.4 |

**Sides** (both, left or right)

| Label | Values | What it does |
|---|---|---|
| ▤ Kerb & footway both sides (button) | | Adds a kerb and a 2.4 m footway |
| ✕ … as built (button) | | |
| **Kerb** | | |
| Kerb | None, Kerb, Painted kerb (and as built) | |
| Section | As the city's, Half-battered, Bullnose, Square, Splayed (mountable) | |
| Paint | Bare concrete, Black and yellow, Black and white | |
| **Footway** | | |
| Width (m) | 0 to 6, step 0.1 | |
| Paving | see 3.5 | |
| **Drain** | | |
| Kind | None, Covered (slabs), Open, Ditch | |
| Width (m) | 0.3 to 1.6, step 0.05 | |
| **Shoulder and guard rail** | | |
| Shoulder (m) | 0 to 3, step 0.1 | |
| Guard rail | As built, On, Off | |

**Furniture**

| Label | Values | What it does |
|---|---|---|
| **Street lights**: Lights | As built, None, Single arm, Solar, Double arm, Utility poles | |
| Side | Left, Right, Both, Alternating | |
| Spacing (m) | 12 to 80 (34; 38 for utility poles) | |
| **Palms** | As built (none), None, Left, Right, Both | |
| Spacing (m); Size | 5 to 40, step 0.5 (12); 0.8 to 1.2, step 0.05 | |
| **Roadside trade**: Stalls and kiosks; Billboards | As built, None | |
| **Bus stops and speed ramps** | | For the whole road only |
| Stop side; Shelter | | |
| ⏹ Bus stop at the node picked (button) | | |
| Ramp style | Speed ramp (paved), Asphalt hump | |
| ▬ Speed ramp at the node picked (button) | | |
| ✕ Bus stop N… (buttons) | | |
| Speed ramp N | see 3.6 | With **✕ Remove this ramp** |

**Edits**

| Label | What it does |
|---|---|
| Put this road's nodes back | Undoes all node moves on this road |
| Edits of this road (shut) | Every change, each with ✕ to undo it |
| Bake | The bake's state |
| Save and bake now | Saves and starts the bake |
| Finish now | Ends the wait for more changes |
| Reload | Loads the page again with the baked roads |

What shows at once and what waits for the bake is in 1.6. A single node move or signal change also has a row of its own
under Road edits; it has no controls.

### 6.6 Kerb

`kerb.tsx`.

| Label | Values | What it does |
|---|---|---|
| Paint | As the city has it (…), Bare concrete, Black and yellow, Black and white | |
| Inlets | read-out | Openings into the drain |
| Inlet at this node, or Inlets at the N nodes (button) | | |
| Take its inlet out (button) | | |
| **Path** | see 3.1 | |

### 6.7 Dropped kerb

`drop.tsx`.

| Label | Values | What it does |
|---|---|---|
| Flush for (m) | 0.6 to 8, step 0.1 (1.8) | Length level with the road |
| Tapers (m) | 0.3 to 3 (1.2) | Length of each slope back up |
| Tapers at | Both ends; Only the end behind it (square ahead); Only the end ahead (square behind) | |
| The whole pavement down (both sides) | on or off | For a crossing through a median |
| Ramp back (m); or Across (m) | 0.5 to 8 (1.6) | How far back it ramps, or how wide the lowered part is |
| **Blister paving**: Paving | None, Buff (an uncontrolled crossing), Red (a controlled crossing) (Buff) | For blind people |
| Deep (m) | 0.4 to 1.6 (0.8) | |
| **Where it stands**: Facing | degrees | |
| Turn round (the road on its other side) (button) | | |
| Onto the kerb nearest it (button) | | |

### 6.8 Marking

`marking.tsx`.

| Style | Drawn as |
|---|---|
| Solid line | One unbroken line |
| Centre dashes (3 m in 9 m) | 3 m of paint, 6 m of gap |
| Lane dashes (3 m in 12 m) | 3 m of paint, 9 m of gap |
| Dashes (your lengths) | The Dash and Gap below |
| Double solid | Width is both lines and the gap |
| Dashed beside solid; Solid beside dashed | |
| Edge line; Stop line | |
| Zebra crossing | Drawn across the road; Width is how deep it is along the road |
| Give-way triangles | Pointing to the left of the way it is drawn |
| Hatched area | A closed outline filled with stripes |
| Arrow | From tail to tip |

| Label | Values | What it does |
|---|---|---|
| Style | the list above | |
| Arrow | Straight, Left, Right, Straight and left, Straight and right, Left and right | Arrows only |
| Colour | White, Yellow | Not on arrows |
| Width, or Stripes | metres | "Stripes" on a hatched area |
| Wear | 0 to 1 | |
| Dash; Gap | 0.25 to 15.75 m; 0.25 to 60 m, step 0.25 | Only with Dashes (your lengths) |
| Paint as the city has it (…) (button) | | City markings with a change |
| **Path** | see 3.1 | |

### 6.9 Surface

`surface.tsx`: a pavement, forecourt or other paved area, the city's or drawn.

| Label | Values | What it does |
|---|---|---|
| Made of | As the city has it (…), Asphalt, Worn asphalt, Dusty asphalt, Concrete, Old concrete, Clean concrete, Block paving, Laterite, Rough laterite (stones, ruts), Gravel, Grass | |
| **Paving design** | | Only with block paving |
| Pattern | Herringbone, Zig-zag (uni), Stretcher bond, Herringbone 45°, Basketweave, Square slabs, Stack bond | |
| Colours | Grey; Faded terracotta; Grey, red bands; Grey and charcoal; Red and grey squares; Grey and ochre; Charcoal; Yellow and grey; Red, yellow and grey; Buff | |
| Tone | 0 to 1 | |
| Laid along its edges | on or off | |
| Direction (° from east) | 0 to 179 | Only when not laid along its edges |
| Paving as the city has it (button) | | |
| **How it lies** | | Drawn ones |
| Raised (a pavement) | on or off | A kerb's height up |
| Over the city's surfaces (keep them) | on or off | Off: the city's surfaces under it are cut away |
| Area | read-out | |
| **Path** | see 3.1 | |

### 6.10 Drain

`drain.tsx`.

**A drawn drain**

| Label | Values | What it does |
|---|---|---|
| Kind | Open U, Open V, Storm drain, Covered | Sets the usual sizes |
| Width (m) | 0.3 to 6; storm drain to 40 (U 0.6, V 2.2, storm 12, covered 0.6) | |
| Depth (m) | 0.2 to 3; storm drain to 8 (0.7, 0.55, 3.4, 0.7) | |
| Walls above ground (m); covered: Slabs above ground (m) | 0 to 0.6; storm drain to 1.5 | |
| Sloped sides (tapered) | on or off (on) | Storm drain |
| Floor width (m) | (6) | Storm drain with sloped sides |
| Lining | Concrete, Flat stones in mortar (stones) | Open V |
| Water (m deep) | 0 to 3, never over the depth | Open drains |
| Rubbish on it | 0 to 1 | Open drains |
| **Cover** (covered drains) | | |
| Whole drain; or Stretch(es) for picked nodes | Slabs between the walls (its own), Slabs between the walls, Slabs over the walls, Cast over, brushed; Mixed when they differ | |
| Stretches | read-out | |
| **Path** | see 3.1 | |

**A road drain of the city**

| Label | Values |
|---|---|
| Kind | As the city has it: …, Open (concrete U), Covered (slabs), Earth ditch |
| Width inside (m) | 0.4 to 2, step 0.05 |
| Cover; Path | as above |

### 6.11 Street paths

`modules/streetPaths.tsx`: the lines the traffic and the walkers use. They show when their layers are on in Debug ▸ Street
paths.

**The Street paths row**: a note on the colours, and the read-outs **Edits**, **Last apply** and **Drawing** (costs in
milliseconds).

**A section of road**

| Label | Values | What it does |
|---|---|---|
| Length | read-out | And whether it is the city's, edited or drawn |
| Taken out (nobody drives or walks it) | tick | |
| **Vehicles** | | |
| Lanes along its way; Lanes back | 0 to 4 | 0 and 0: no vehicle drives it |
| Standing where roads meet | Motorway, Trunk, Primary, Secondary, Tertiary, the five links, Unclassified, Residential, Living street, Service | Who gives way |
| Carriageway width (m) | 1 to 30, step 0.1 | |
| **People** | | |
| People walk its left side; People walk its right side | ticks | |
| Sidewalk left (m); Sidewalk right (m) | 0 to 8, step 0.1 | |
| Crossing N (m along) | 0 to its length | One for each marked crossing |
| Add a crossing; Take the last crossing out (buttons) | | |
| **Where people walk and cross** | | Only near the camera |
| Left, or Right: nearest to its middle (m); farthest from its middle (m) | 0 to 20, step 0.05 | The band walkers keep in |
| Left, or Right as the simulation finds it (button) | | Only when set |
| People cross at its first end's junction; … last end's junction | ticks | |
| A few people cross anywhere along it | tick | |
| **Lights** | | City sections with signals |
| Stop line along, or back (m along that way, … now) | 0.5 to its length | The label tells the light's colour now |

**The other lines**

| Row | Controls |
|---|---|
| A lane | Read-outs Lane and Its line; **Back to the line the simulation lays**; **Pick its section (lanes, width, sidewalks, lights)** |
| A walking band | Read-out Side; Nearest to its middle (m) and Farthest from its middle (m), 0 to 20; **Pick its section** |
| A turn | Read-out Turns; tick **Vehicles may take this turn**; **Pick the junction (every turn through it)** |
| A crossing | **People cross here**, or **A few people cross anywhere along this road**; on a marked one, **Where (m along its section)** and **Take this crossing out**; **Pick its section** |
| A walking spot | Read-out Where; **Kind** (Grass; Beach; Market or bus station; School, church or car park yard; Home compound yard); tick **Taken out (nobody goes there)**; one **Unlink from x, y** for each link |
| A junction | Read-outs Where (or Moved) and Roads; **Back where it was**; a tick for every turn through it |

### 6.12 Named area and picked street

`structures.tsx`.

| Kind | Controls |
|---|---|
| Named area | **Name**; **Kind** (Building, Stretch of road, Place); read-out **Corners** |
| Main road picked as a street | Read-outs **Name** and **Kind** |
| Minor road picked as a street | Read-outs **Street**, **Now**, **From**; **Surface** (Auto (OSM and the classifier), Asphalt (as the city's), New asphalt, Dusty asphalt, Concrete, Old concrete, Block paving, Laterite, Gravel). It shows at once as a ribbon and is baked by `npm run data -- roads pack` |

The street panes come up only while the road index is missing. Otherwise a click on a road opens 6.5.

---

## 7 Bridges and rail

### 7.1 Bridge

`bridgePath.tsx`: the city's bridges and those drawn with the Bridge tool. Tabs **Node** (when nodes are picked), **Road**,
**Surface**, **Markings**, **Sides**, **Furniture**, **Bridge**, **Rails**, **Piers**, **Walls**, **Concrete**.

**Node** (works on all picked nodes)

| Label | Values | What it does |
|---|---|---|
| Picked | read-out | |
| **Height**: Deck level | from 10 m under the ground to 60 m over it, step 0.01 | Height over the sea |
| Over the ground | −5 to 60 m, step 0.01 | The same height, from the ground |
| Even climb; Ease the climb (buttons) | | Several nodes: one even slope, or a smooth one |
| On the ground (button) | | |
| **Retaining wall**: Add retaining wall (N stretches), or Wall under all of them (button) | | Then the wall settings below |
| Remove the wall(s) (button) | | |
| **Guard rails**: Left; Right | Mixed (as each has it), The bridge's (…), and the rail kinds below | From this node to the next |
| Left height, Right height | 0.5 to 2, step 0.05 | Times the kind's own height |
| Left posts every, Right posts every | 1 to 8 m, step 0.5 | W-beam and railing |
| **Pier** (shut, inner nodes): Pier | The bridge's, Its own, None | Its own opens the pier settings |

A note tells the steepest climb.

**Bridge**

| Label | Values | What it does |
|---|---|---|
| Smooth curve | on or off | Off: straight from node to node |
| Fill in piers (button) | | Adds nodes so that no span is over 28 m |
| Ease the climb; Ends to the ground; Turn round (buttons) | | |
| Girder | Box girder, I-girders, Flat slab | Picture tiles |
| Depth | 0 to 4 m, step 0.05 | 0: worked out from the width |
| Abutments | on or off | The walls at its ends |

**Rails**

| Label | Values |
|---|---|
| Left; Right | Concrete barrier (F-shape), Parapet and steel railing, Steel guard rail (W-beam), Solid parapet wall, None |
| Height | 0.5 to 2 (1) |
| Posts every | 1 to 8 m (4) |
| Rail N · sides · nodes a–b · kind | A list of stretches with a rail of their own, each with ✕ |

**Pier settings** (for the whole bridge in **Piers**, or a node)

| Label | Values |
|---|---|
| Lowest | 0.5 to 8 m, step 0.1: no pier where the girder is lower than this. Whole bridge only |
| **Column**: Shape | Hammerhead (one column, a cap); Round column; Twin columns; Portal frame (columns, cross beam); Wall pier (blade); V pier |
| Width along; Thickness across | 0.4 to 4 m, step 0.05 |
| Columns | 2 to 4. Twin and portal |
| Reach across | 0.2 to 1: share of the deck's width |
| **Cap** (not on a V pier): Style | Flared (hammerhead), Square block (beam), None |
| Height | 0.3 to 3.5 m |
| Width along | 0 to 5 m. 0: the column's and 0.3 m more |
| Upright lip | 0.1 to 1.5 m. Flared caps |
| Bearings; Footing pad | on or off |
| Turn; Move across | −60 to 60°; −8 to 8 m. A node's own pier only |

**Wall settings** (for the whole bridge or a stretch)

| Label | Values |
|---|---|
| Left side; Right side | Wall: precast panels; Wall: cast concrete; Wall: grouted riprap; Slope: grass; Slope: bare earth; Slope: stone pitching (precast panels) |
| Both as the left; Both as the right (buttons) | |
| Slope (1 in) | 0.5 to 4 (1.5). Slopes only |
| Lean back | 0 to 20°, step 0.5 (0). Walls only |
| Coping | on or off (on) |
| Stones stand out | 0 to 0.25 m, step 0.005 (0.08). Riprap |
| Stone size | 0.2 to 1 m (0.45). Riprap |

**Walls** tab: **Its walls** (each with ✕), then **Where it is low** (shut) with **Lower than** 0.5 to 8 m (2.5) and the button
**Walls where it is low**, then **New walls look** (shut), the wall settings the next ones start with.

**The road on it**

| Tab | Label | Values |
|---|---|---|
| Road | Class; Lanes | as 6.1 |
| | Lane width | 1.5 to 6 m, step 0.05 |
| | Shoulder | 0 to 4 m, step 0.05 |
| | One way | |
| | The road off the bridge (button) | Goes to the road it carries on |
| Surface | see 3.4 | With Raised median when the class has one |
| Markings | Centre line | As the road's class, None, Dashed, Solid |
| | Lane lines; Edge lines; Paint | |
| Sides | see 3.5 | Plants are called Verge |
| Furniture | Stop side | Right, Left |
| | ⏹ Bus stop at node N; ✕ Stop · node N · left | A footway must be on, or a warning shows |
| | Bay depth; Bay length; Bay taper | 1 to 6 m; 4 to 40 m; 1 to 25 m |
| | Shelter | |
| | Street lights: Apart | 0 to 80 m (0: none) |
| | Side | Each side in turn, Left, Right |

**Concrete** tab: see 3.2, titled "Age and weathering".

### 7.2 Placed bridge

`bridges.tsx`: a bridge from Place Bridge or an interchange. Its **Type**, **Length**, **Width**, **Deck height** and
**Rotation** are in the options bar too while the Place Bridge tool is on.

| Label | Values | What it does |
|---|---|---|
| Structure | Beam, Arch, Truss, Suspension, Cable-stayed | Picture tiles |
| Material | Timber, Concrete, Steel, Stone: those that suit the structure | |
| Carries | "— nothing —", or a drawn road | |
| Clearance | 3 to 12 m, step 0.1 | Overpasses only |
| Max grade % | 2 to 12, step 0.5 (6) | Overpasses only. Decides how long it gets |
| ⇅ Swap which road goes over (button) | | Overpasses only |
| Length | 20 to 600 m, step 2 (60) | Not on overpasses |
| Deck width | 4 to 40 m, step 0.5 (10) | Only when it carries nothing |

The toolbox adds bridges and Scene entities lists them. To lift one drawn road over another, use **Crossings** in the road's Properties (6.1).

### 7.3 Footbridge

`structures.tsx`. Tabs **General**, **Stairs & ramps**, **Piers & rails**, **Concrete**. Dots mark what was set by hand.

| Label | Values | What it does |
|---|---|---|
| **General** | | |
| Site | read-out | |
| Name | text | |
| Design | Steel arch (Mallam, Tetteh Quarshie, Shiashie); Steel truss (Abeka-Lapaz, Tetegu); Steel beams (Kaneshie); Concrete girders (N1, Madina to Adenta); Slim concrete, curved ramps (Achimota to Ofankor); Concrete box girder (Tema interchange) | |
| Duplicate; Reset to its site; Delete, or Hide (buttons) | | |
| Deck above the road (m) | 4 to 14, step 0.1 (5.9 to 6.9 by design) | |
| Walkway width (m) | 1.8 to 6 (3 to 3.4 by design) | |
| Span × | 0.3 to 4 | |
| Width × | 0.5 to 3 | |
| **Stairs & ramps** | | |
| First end; Other end: Stairs, Ramp | As on the map, To the left, To the right, Both ways, Straight on (stairs), None | |
| Stairs width (m) | 1.4 to 5 | |
| Ramp width (m) | 1.6 to 4 | |
| Ramp folds into | 1 to 6 | How many runs |
| Ramp slope (%) | 5 to 12.5, step 0.5 | |
| As its design and the map have them (button) | | |
| **Piers & rails** | | |
| Piers | As its design, Concrete hammerhead, Round concrete column, Pair of concrete vases, Braced steel tower, Splayed steel legs, Steel box columns | |
| Rails | Upright bars, Rails along, Tall welded mesh | |
| Steel paint, or Rail paint | a colour | "Rail paint" on concrete ones |
| As its design has them (button) | | |
| **Concrete** | see 3.2 | |

### 7.4 Interchange

`structures.tsx`: a mapped interchange, a set of decks.

| Label | Values | What it does |
|---|---|---|
| Decks | read-out | How many |
| Name | text | |
| Levels × (every deck's height) | 0.3 to 2.5 | |
| Reset to its site; Delete, or Hide (buttons) | | |
| **Decks**, for each: Deck | read-out | |
| Raise / lower (m) | −12 to 12, step 0.25 (0) | |
| Built as | Span on piers, Between walls | |
| Hide deck, or Show deck (button) | | |

There is no pane for railway track or level crossings: no rail kind is in the panel's list.

### 7.5 Tunnel

No pane. Properties shows **Module Data** and the Object band. Its **Type**, **Length**, **Width**, **Height**, **Floor
height**, **Rotation** and **⛏ Carve Approach** are in the options bar while the Place Tunnel tool is on.

---

## 8 Walls, gates and buildings

### 8.1 Wall, fence or barrier

`wall.tsx`. The section is titled Compound wall, Fence or Jersey barrier, with "Drawn" before it for those made in the
editor.

| Label | Values | What it does |
|---|---|---|
| Height (m) | 0.5 to 6, step 0.05 | Not on a jersey barrier |
| Type | White panel, Cement render, Bare block, Metal sheet, Site hoarding, Balustrade, Piers and railings, Staggered rough render, Old render with spikes, Jersey barrier, Steel guard rail, Metal barrier, Chain-link fence, Welded mesh fence | A new type brings its own piers and spikes; rails and fences also their height |
| Colour | a colour | |
| Colour as its house's (button) | | Only when a colour is set |
| Stagger depth (m) | 0.02 to 0.3, step 0.01 (0.07) | Staggered rough render |
| **Piers** | | White panel, Cement render, Bare block, Old render |
| Piers | on or off | |
| Width (m) | 0.2 to 0.8, step 0.01 (0.36 on panels, else 0.34) | |
| Depth (m) | 0.02 to 0.25, step 0.01 (0.08 on panels, else 0.06) | How far they stand proud |
| Every (m) | 1.5 to 8, step 0.1 (4 on panels, else 3) | |
| **Mesh fence** | | Jersey barrier |
| Mesh fence on top | on or off | |
| Mesh top (m) | 1.2 to 3.5, step 0.05 (2.06) | Over the ground |
| **Ends** | | Jersey barrier |
| Taper the start; Taper the end | on or off | |
| Start taper (m); End taper (m) | 0.5 to 8, step 0.1 (3.8) | |
| **Low wall** | | Welded mesh fence |
| On a low brick wall | on or off (on) | |
| Wall height (m) | 0.25 to 1.2, step 0.05 (0.6) | |
| Top and middle rails | on or off (on) | Chain-link fence |
| **Gate** | | Chain-link fence |
| Gate | on or off | |
| Width (m) | 0.8 to 5, step 0.05 (1.2) | |
| Along the fence (m) | 0 to its length, step 0.1 (the middle) | |
| **Barbed wire** | | Both fences |
| Barbed wire | on or off | |
| Rows | 2 to 5 (3) | |
| Row spacing (m) | 0.08 to 0.3, step 0.01 (0.17) | |
| Leans | Left of its line, Right of its line, Straight up | |
| Lean (degrees) | 5 to 45 (25) | Not when straight up |
| Barb spacing (m) | 0.05 to 0.25, step 0.01 (0.1) | |
| Rust | 0 to 1, step 0.05 (0.1) | |
| Beams | Both faces (a median), Left of its line, Right of its line | Steel guard rail |
| Spikes on top | on or off | Not on balustrades, railings, barriers, guard rails or fences |
| **Concrete** | see 3.2 | Jersey barrier |
| **Path** | see 3.1 | |

Drawn fences show on every preset, near the ground. Other drawn walls show on High and Ultra only, and a note says so.

### 8.2 Gate

`gate.tsx`. The full look is drawn on High and Ultra.

| Label | Values | What it does |
|---|---|---|
| **Look** | | |
| Body | Bevel plates; Container, X plates; Container, hip plates; Container, diamonds; Fine ribs and bolster; Straps and rings; Louvres and motifs; Timber and scrolls; Curved sheet; Sheet panels; Bars over sheet; Spear bars; Ribbed sheet; Grille | |
| Top | Flat, Gable, Double gable, Arch, Double arch, Wave | |
| Crest | None, Rods, Spears, Crosses, Spikes, Curls | |
| Leaves | Two (a double gate), One (hinged) | |
| Opening | Hinged, Sliding | |
| Door for people | None; In the left leaf; In the right leaf; Beside, on the left; Beside, on the right | |
| **Size**: Width (m); Height (m) | 0.9 to 8; 1.2 to 3.4 | |
| **Colours**: Colourway | ready-made pairs | Sets both below |
| Paint; Trim | colours | |
| Piers | on or off | Placed gates |
| Lamps on the piers | on or off | |
| Facing; Turn round (button) | degrees | |
| **Its gap** | | City gates |
| Wall up the gap when it is taken out or moved | on or off | |
| Back as the city has it (button) | | |

### 8.3 City building

`building.tsx` with `balcony.tsx`, `openings.tsx`, `aerials.tsx`, `yardPlants.tsx`. Tabs **General**, **Roof**, **Walls**,
**Concrete**, **Doors & windows**, **Outside**, **Shops**. A dot marks what is set by hand. A field that is not set shows a
usual value, not the building's own.

**General**

| Label | Values |
|---|---|
| Id; In the data | read-outs |
| Hide, or Show; Reset to the data (buttons) | |
| Shape | see 3.3 |
| Floors | 1 to 40 |
| Storey height (m) | 2.6 to 5, step 0.05 (3.1) |

**Roof**

| Label | Values | What it does |
|---|---|---|
| Shape | Flat, Hip, Gable, Shed (skillion), Secret roof (hidden hip), Secret roof (hidden gable) | A secret roof hides behind its parapet |
| Material | Metal sheet, Tile, Concrete | |
| Surface | Corrugated zinc, Long-span (IBR), Step tile, Standing seam, Stone-coated tile, Clay tile, Asphalt shingle, Asbestos-cement, Thatch (straw) | |
| Age | 0 to 1, step 0.05 | Then **Age as generated** |
| Colour | a colour | |
| Height (m) (Parapet) | 0 to 1.8, step 0.05 (0.9; secret roofs 1.2) | Then **Height as generated** |
| Coping | as generated, Yes, No | The cap on the parapet |
| Open deck for tanks | as generated, Yes, No | Leaves room for water tanks |

**Walls**

| Label | Values |
|---|---|
| Walls | Render, Bare block, Concrete, Glass, Metal |
| Colour | a colour. On concrete walls the button **Its concrete…** opens the Concrete tab instead |

**Concrete**: 3.2, titled "Walls and roof slab" or "Roof slab". On other walls: **Make its walls concrete** (button).

**Doors & windows**

| Label | Values |
|---|---|
| Era | as generated, Colonial bungalow (to the 1950s), Post-independence modern (1960s to 80s), Storey house (1990s to 2000s), Contemporary (2010s on) |
| **Front door**: Kind | as generated; Timber, double panelled; Timber, single panelled; Pressed steel, single; Pressed steel, one and a half; Pressed steel, double; Aluminium and glass; Flush, painted; None |
| Colour; Own colour | walnut, cherry, teak, dark brown, mahogany, black, anthracite, bronze, white, cream, green, maroon, blue, grey; or any colour |
| Age | 0 to 1 |
| Wall | Front (the street), Back, Left side, Right side |
| Along the wall | 0 to 1, step 0.01 (0.5): moves it bay by bay |
| Grille gate; Fanlight | as generated, Yes, No |
| Age and place as generated (button) | |
| **Windows**: Kind | Aluminium sliders, Glass louvres (naco), Casements, Fixed picture glass, Timber shutters |
| Glass | Clear, Bronze tint, Grey tint, Blue reflective, Green tint, Silver reflective, Obscure (frosted) |
| Frame; Own frame colour | silver, bronze, white, black, charcoal, timber, green, cream; or any colour |
| Sills | None, Rendered concrete, Tile or granite |
| Over the window | None, Concrete sunshade, Raised surround, Arch and keystone |
| **Burglar bars**: Pattern | None, Verticals, Grid, Diamond lattice, Scrolls, Sunburst, Union Jack, Chevron band |
| Storeys | Ground floor, Every storey |
| Colour; Own colour | black, white, cream, brown, grey, green; or any colour |

Every list starts with "as generated".

**Outside: Balconies** (High and Ultra)

| Label | Values |
|---|---|
| Balconies | as generated, Yes, No |
| Walls | Front, Front and sides, All round, Front and back, Sides, Back |
| Round the corner | as generated, Yes, No |
| Storeys | Every upper storey, First floor, Top floor |
| Layout | Per bay, Whole wall, Staggered floor to floor |
| Per wall | 1 to 3 |
| Shape | Projecting; Semi-recessed (cheek walls, hood); Recessed loggia; Wrapped round the corner; Curved (bowed); Juliet; Verandah on columns |
| Rounded corner | as generated, Yes, No |
| Depth (m) | 0.2 to 3.5, step 0.05 (1.2) |
| Rail | Concrete balusters (turned); Square balusters; Solid parapet, coping; Steel bars; Ornamental burglar-proof; Frameless glass; Glass, posts and top rail; Horizontal bars; Perforated or laser-cut panel; Timber slats; Steel louvres; None |
| Rail height (m) | 0.5 to 1.4, step 0.05 (1) |
| Slab edge | Slim slab edge, Edge band, Picture frame |
| Held up by | None (cantilevered), Brackets, Round columns, Square columns |
| Planter | Yes, No |
| Slab; Rail colour; Trim, planter | colours |
| Age | 0 to 1, step 0.05 (0.3) |
| Balconies as generated (button) | |

**Outside: Porch** (High and Ultra)

| Label | Values |
|---|---|
| Porch | as generated, Yes, No |
| Kind | Slab on slim columns; Columned (a storey high); Columns to the eaves; Verandah, the front's length; Thin canopy on steel posts |
| Width | 1.6 to 14 m (4) |
| Depth | 0.8 to 5 m (2.6) |
| Columns | Round, Tuscan; Round, plain; Square; Slim steel posts |
| Columns across | 0 to 8 (2) |
| Rail | None, Low wall, Bottle balusters, Square balusters, Steel bars, Ornamental steel, Glass on posts, Timber slats |
| Screen | None, Left side, Right side, Both sides |
| Rail on its roof; Steps the whole width | as generated, Yes, No |
| Slab colour; Column colour, each with an Own colour | white, cream, grey, sand, terracotta, black; or any colour |
| Floor | terrazzo, red tiles, grey tiles, beige tiles, cement |
| Own rail colour | any colour |
| Age | 0 to 1, step 0.05 (0.3) |
| Porch as generated (button) | |

**Outside: Carport.** Carports are off on every preset now, and the pane says so: nothing here shows in the game.

| Label | Values |
|---|---|
| Carport | as generated, Yes, No |
| Kind | Cantilever, curved sheet; Arched polycarbonate on four posts; Flat, cantilevered from the back; Fabric shade on tube posts |
| Size | Single (3.2 m), Double (5.8 m) |
| Depth | 4.6 to 5.65 m, step 0.05 (5.5) |
| Roof colour; Own roof colour | aluminium, champagne, brown, charcoal, maroon, bronze, amber, smoked, blue tint, fabric blue, teal, green, white; or any colour |
| Age | 0 to 1, step 0.05 (0.3) |
| Carport as generated (button) | |

**Outside: TV aerials** (only on presets that draw them)

| Label | Values |
|---|---|
| Satellite dishes | 0 to 6. Then **Dishes as generated** |
| Dish turn ° | −55 to 55 |
| Dish tilt up ° | 0 to 40, step 0.5 |
| Turn and tilt at random (button) | |
| Yagi antenna | as generated, Yes, No |

**Outside: Yard plants** (only on presets that draw them)

| Label | Values |
|---|---|
| Planted | as generated, Yes, No |
| How thick | 0 to 2, step 0.05 (1). Then **Thickness as generated** |
| Garden | as generated, Yes, No |
| Kinds (ticks) | Mango; Orange; Coconut; Banana; Plantain; Hibiscus; Bougainvillea; Croton; Ixora, duranta; Ti plant, dracaena; Areca and sago palms; Snake plant, aloe; Pots. Then **Kinds as generated** |

Low draws only the yards' trees. Pots and garden ridges are on High and Ultra.

**Shops** (shop buildings only)

| Label | Values |
|---|---|
| Shop gates | its own (by its place), Perforated roller grille, Roller shutter, Glass doors, Steel bar grille, Ribbed steel doors |
| Open | 0 to 1 (0.45): the share of shops that are open. Then **Open as they are** |
| They sell | Each its own, Provisions, Phones, Cosmetics, Clothes, Shoes, Fabric |
| Shelves full | 0 to 1 (0.8). Then **Shelves as they are** |

### 8.4 Placed building

`building.tsx`. Tabs **General**, **Roof**, **Walls**, **Concrete**.

| Label | Values | What it does |
|---|---|---|
| Kind | House, Cabin, Barn, Farm building, Warehouse, Shop, Industrial, City block, Skyscraper (each with "(Clay)"); Compound house, Bungalow, Villa, Block of flats, Shops and flats, Office mid-rise, Tower, Hotel, Kiosk, Church, Mosque, School block, Market shed, Fuel station, Unfinished building | |
| Footprint | read-out | |
| Duplicate (button) | | |
| Width (m); Depth (m) | 2 to 120, step 0.5 | |
| Floors | 1 to 60 | |
| Shape | see 3.3 | |
| Hand-built model (Stands in for) | none: the generator builds it; or a hand-built model | Draws that model here |
| **Roof**: Roof | shapes as 8.3 | |
| Roof material | as its kind, or one of its own | |
| Roof colour | a colour | |
| Age, with **Its own age** (button) | 0 to 1 | Thatch only |
| **Walls**: Walls; Wall colour | | |
| **Concrete** | see 3.2 | |

### 8.5 Hand-built model

`landmark.tsx`.

| Label | What it does |
|---|---|
| Id; Replaces | Read-outs. Replaces: the mapped buildings it stands in for |
| Edit in the game | Opens it in the model editor, in its place |
| Edit alone | Opens it on its own |
| Moved; Turned | Read-outs |
| Hide, or Show | |
| Reset to its site | |

### 8.6 Fuel station

`fuel.tsx`. A station is found by its company's name in Fly-to. A click on its canopy picks the station; a click on its shop, ground, road
sign, entry or exit sign or a lowered kerb picks that part. Moving or turning the station takes every part along; a part moves on its own.

| Label | Values | What it does |
|---|---|---|
| Company | list of twelve | Its name, colours, signs and pumps |
| Worn | 0 to 1 | 0 just opened, 1 long neglected |
| Moved; Facing | read-outs | |
| Show the building it stood on | on or off | |
| Hide, or Show; Reset to the data (buttons) | | |
| Form (Canopy) | Flat; Curved, with portals over the islands | |
| Length (m); Depth (m); Height to the soffit (m) | 0 to 60; 0 to 30; 3.5 to 8, step 0.1 | Length 0: no canopy, only the pumps |
| Islands along it; Rows of islands | 1 to 8; 1 to 4 | |
| Pumps an island | As many as it has room for; One; Two | |
| Islands across the canopy | on or off | |
| Parts (buttons) | | Picks a part, or adds one: road sign, shop, ground, entry sign, exit sign, lowered kerb |
| Its name on the canopy; Lamps under the canopy; Signs hung under the canopy; Steel guards at the islands; Bins, oil, fire points, cones; Air and water post | on or off | |

A picked **part** has **Station** (read-out), **Select the station**, **Remove**, and its own:

| Part | Settings |
|---|---|
| Shop | Is (Open: one walks in; Lit and stocked, its door shut; A cashier's cabin; Its shutter down), Width (2 to 24 m), Depth (2 to 16 m) |
| Ground | Made of (the surfaces' materials); for paving its Pattern, Colours and Tone; its corners, as any path's |
| Road sign | Height (0 to 12 m; 0: as its company has it) |
| Entry or exit sign | Says (Entry, Exit) |
| Lowered kerb | Length (2 to 14 m), Ramp behind it (0.6 to 5 m) |

### 8.7 Settlement

`settlement.tsx`: an area filled with plots and houses.

| Label | Values | What it does |
|---|---|---|
| Area | read-out | |
| Pattern | Compound houses (Nima, Jamestown); Bungalows behind walls (Dzorwulu, Tesano); Estate villas (East Legon); Blocks of flats (state housing); Shops with flats over them (a high street); A growing edge (scattered, unfinished) | Sets everything below |
| Lay out again (button) | | |
| Plot width (m); Plot depth (m) | 8 to 60, step 0.5 | |
| Plots built | 0.1 to 1 | The rest stay empty |
| Lanes (m) | 2 to 24, step 0.5 | |
| Lanes' direction (°) | −180 to 180 | |
| Lanes along its longest side (button) | | |
| Floors, fewest; Floors, most | 1 to 12 | |
| Compound walls (High, Ultra) | on or off | |

| Pattern | Plot | Lanes | Built | Floors | Walls |
|---|---|---|---|---|---|
| Compound houses | 17 × 15 m | 4 m | 0.94 | 1 to 2 | no |
| Bungalows behind walls | 28 × 30 | 8 | 0.9 | 1 | yes |
| Estate villas | 36 × 40 | 10 | 0.85 | 2 | yes |
| Blocks of flats | 40 × 26 | 12 | 1 | 3 to 4 | no |
| Shops with flats | 16 × 18 | 14 | 0.95 | 2 to 4 | no |
| A growing edge | 30 × 30 | 6 | 0.45 | 1 to 2 | yes |

---

## 9 Street furniture and power

### 9.1 Street furniture of the city

`furniture.tsx` (being changed by another session when this was written). The title is Street light, Traffic light or
Street furniture.

| Label | Values | Only on |
|---|---|---|
| Bracket | Curved arms, Angled straight arms | street lights |
| Lights | One light, Two lights | street lights |
| Lamps | Orange (sodium), White (LED) | street lights |
| Solar panel | on or off | street lights |
| Sign | on or off | street lights |
| Picture | the adverts that suit a sign | with Sign on |
| Width (m); Height (m) | 0.3 to 2.5, step 0.05 (0.75; 1.33) | with Sign on |
| Fit board to picture (button) | sets the height from the width | with Sign on |
| Facing | degrees | all |
| Back as the city has it (button) | | when changed |

### 9.2 Placed street light or traffic light

`pole.tsx`. A street light has the controls of 9.1 without the sign.

| Label | Values |
|---|---|
| Kind | Over the road (a mast), Road corner (a post) |
| Heads | 2 to 4 on a mast, 1 to 4 on a post |
| Facing | degrees |
| Head N faces | Front, Right, Back, Left |

The **Signals** notes tell which junction the light joins.

### 9.3 Road sign

`sign.tsx` (being changed by another session when this was written).

| Label | Values | Only on |
|---|---|---|
| Sign | Stop sign, Give way sign, Speed limit, No entry sign, Bus stop sign, Street name plate, Direction board, Overhead direction board, Speed ramp sign, No parking, No stopping, Keep right, Roundabout ahead, Crossroads ahead, Bend to the left, Bend to the right, Pedestrian crossing | all |
| Limit (km/h) | 30, 50, 60, 80, 100 (50) | speed limit |
| Street | text | street name plate |
| Row 1 to 3 arrow | ← Left, ↖ Half left, ↑ Ahead, ↗ Half right, → Right, No arrow | both boards |
| Row 1 to 3 words | text | both boards |
| Route number | text | both boards |
| Green board | on or off | both boards |
| Faces (° from north) | 0 to 359 | all |
| Its own age | on or off (on) | all |
| Age and grime | 0 to 1 (0.45) | when Its own age is off |

A note tells what Low and Medium draw.

### 9.4 Flag

`flag.tsx`.

| Label | Values |
|---|---|
| Design | Ghana; White, blue, white (upright); Green, white, green (upright); Blue, yellow, blue; Yellow, blue, yellow (upright); White, sky blue, white; Sky blue; Red; Yellow; Green; Blue and white stripes; White with a red cross; Red with a white star; Green and yellow, halved; Black and white chequer |
| Length (m); Height (m) | 0.3 to 6; 0.2 to 4, step 0.05 |
| **Pole**: Height (m) | 1 to 40, step 0.1 |
| Diameter at the foot (m) | 0.02 to 0.6, step 0.005 |
| Finish | Galvanised steel, Painted white, Timber |
| On a plinth | on or off |
| Foot above the ground (m) | 0 to 80, step 0.1 |

### 9.5 The city's bins

`cityBin.tsx`. **Trash and pests** (3.8), then:

| Label | Values |
|---|---|
| Facing (° from north) | 0 to 359 |
| Scale | 0.2 to 5, step 0.05 |
| Lift (m) | −3 to 30, step 0.05 |
| Back as the city has it (button) | when changed |
| Paint; Its own paint (button) | a colour |

### 9.6 The city's selling points

`cityStand.tsx`. **What it sells** with the list **Stand**; the stand's settings (3.9); **Place and size** as 9.5; **Back as the
city has it**.

### 9.7 Power line

`powerLine.tsx`.

| Label | Values | What it does |
|---|---|---|
| Pole | Green treated timber; Concrete; As the city's here (green timber; concrete in places); Steel lattice pylon | Brings its own height, spacing and wires |
| Made of | Concrete, Timber | Only on the city kind |
| Height (m) | timber 6 to 13 (9); concrete 7 to 15 (11); city 6 to 18 (9.2); pylon 22 to 60 (36) | |
| Arrangement | Horizontal: side by side on cross-arms; Vertical: one above another down the pole; Both: a cross-arm over a vertical rack; Tower: arms either side, stacked | |
| Wires | 1 to 8; pylon to 12 (4, 3, 3, 6) | |
| **Street lamps**: Lamps on | No pole, Every pole on a node, Every second, Every third, "N poles, as they were" | Not on pylons |
| Reaching over | The left of the line as drawn, Its right | Only with lamps |
| **Poles** (second): Spacing (m) | timber 15 to 90 (40); concrete 15 to 120 (55); city 10 to 90 (38); pylon 120 to 480 (330) | |
| Fill in poles (button) | | Adds poles at that spacing |
| **Path** | see 3.1 | |

---

## 10 Life and traffic

### 10.1 Street life

`streetLife.ts`, a city-wide row (3.10).

| Label | Values | What it does |
|---|---|---|
| **Shown** | | |
| Street life | on or off | All of it |
| Vehicles; People; Dogs; Birds | on or off | One at a time |
| **How many (on reload)** | | |
| Vehicles ×; People ×; Birds × | 0 to 2, step 0.05 (1) | Times the preset's own number |
| Reload here (button) | | Loads the page again at the same spot |

### 10.2 The rows under Street life

These hold no settings of their own. Each has a note, picture cards, and buttons that open the right editor.

| Row | Buttons |
|---|---|
| Adam | A button that opens Adam's editor |
| Faces | Open the people library |
| Hair | Open the hair editor |
| Clothing | Open the people library |
| Main character's clothes | Size his clothes |
| Rig and poses | Open the People window |
| Cars | Open the vehicles' viewer; **Save and pack the cars** ("Packing…" while it runs, about 12 seconds, then the page reloads) |

Adam's own panels are not part of this page. For fishing beaches see 5.10; for street paths see 6.11.

---

## 11 Sky and city-wide settings

`sky.tsx`, `sound.tsx`. All of these rows work as in 3.10. The volumetric sky is on High and Ultra; a note on the row says
so on lower presets, and the fields it needs are left out there.

### 11.1 Sky

| Label | Values | What it does |
|---|---|---|
| Time of day | a slider with stops: Night, Blue Hour, Sunrise, Morning, Midday, Afternoon, Golden Hour, Sunset, Dusk | |
| Look | Partly cloudy (the game's day), Fluffy, Hazy (harmattan), Sunset, Thunderstorm, Stormy evening, Storybook | A ready-made sky |

### 11.2 Sun

| Label | Values |
|---|---|
| Sun bearing (° from north) | 0 to 360 |
| Sun height (°) | 2 to 90, step 0.5 |
| Sunlight × | 0.5 to 6, step 0.05 |

### 11.3 Sky backdrop

| Label | Values | What it does |
|---|---|---|
| Haze distance (km) | 4 to 120, step 0.5 | How far one can see |
| Exposure | 0.2 to 1.6 | Brightness of the whole picture |
| Sky fill × | 0.1 to 2 | Light from the sky in the shade |
| Reflections × | 0.2 to 2 | |

### 11.4 Clouds

Section **Clouds (volumetric sky)**.

| Label | Values |
|---|---|
| Cloud cover | 0 to 1 |
| Cloud density | 0.005 to 0.3 |
| Cloud base (m) | 300 to 4000 |
| Wind from (°) | degrees |
| Wind speed (m/s) | 0 to 40, step 0.5 |

### 11.5 Weather

| Weather | What it sets |
|---|---|
| Clear | Wind 3 m/s |
| Harmattan (dust, December to February) | Dust 0.75, wind 5 |
| Overcast | Wind 4 |
| Rain | Rain 0.55, wind 6 |
| Thunderstorm | Rain 1, wind 12, lightning |

Each also sets the cloud cover and, on High and Ultra, the sky's look.

| Label | Values |
|---|---|
| Weather | the list above |
| Rain; Harmattan dust | 0 to 1 |
| Wind (m/s) | 0 to 25, step 0.5 |
| Wind from (°) | degrees |
| Lightning (in rain) | on or off |

### 11.6 Moon

**Phase** 0 to 1; **Moonlight** 0 to 4, step 0.05.

### 11.7 Stars

**Star brightness** 0 to 4, step 0.05.

### 11.8 Ground, Sea and Water bodies

City-wide rows too: see 4.1, 5.1 and 5.7.

### 11.9 Sound

`ambience.tsx`.

| Label | Values | What it does |
|---|---|---|
| Sound on, or Sound off | switch | |
| Volume | 0 to 1.5, step 0.01 | |
| The city's own (surf, traffic, markets) | switch | The sounds the city makes by itself |

On a preset with no sound it says "No sound on this preset (Quality.sounds 0)."

---

## 12 Text, sound and effects

### 12.1 Text

`text.tsx`: words standing in the world.

| Label | Values | What it does |
|---|---|---|
| (a two-line box, no label) | text | The words. They also name its row in the list |
| Duplicate (button) | | |
| Size | Small, Sign, Large | |
| Colour | a colour | |
| Plate | on or off | A plate behind the words |
| Height (m) | 0 to 200, step 0.5 (6) | Over the ground |
| Seen within (m) | 100 to 8000, step 50 (1500) | |

### 12.2 Light

`lights.tsx`: a light of its own.

| Label | Values | What it does |
|---|---|---|
| Kind | Warm bulb, Fluorescent tube, Lantern or candle, Fire, Street lamp (sodium), Street lamp (LED), Floodlight, Down light, Neon; Custom when it fits none | Sets everything below |
| Shape | Point (all round), Spot (a beam) | |
| Duplicate (button) | | |
| **Light** | | |
| Colour of its own | on or off | On: Colour. Off: Temperature |
| Colour; or Temperature (K) | 1500 to 8000, step 50 (2700) | Low is warm, high is cold |
| Strength (log₁₀ cd) | 0 to 4.6, step 0.01 | Each whole step is ten times brighter |
| Strength | read-out, in cd | |
| Reach (m) | 1 to 80, step 0.5 (12) | |
| Bulb size (m) | 0.02 to 1 (0.06) | |
| **Beam** | | Spots only |
| Full to (°) | 1 to 89 (25) | |
| Gone at (°) | 2 to 90 (45) | |
| Bearing (° from north) | 0 to 360 | |
| Looks down (°) | −90 to 90 (90) | 90 is straight down |
| **Where and when** | | |
| Over the ground (m) | 0 to 60, step 0.05 | |
| Only at night | on or off (on) | |
| Glow at the lamp | on or off (on) | A small bright spot at the lamp |

### 12.3 Placed sound

`panels/sound.tsx`.

| Label | Values | What it does |
|---|---|---|
| Source | Wind, Rain, Distant Thunder, River, Waterfall, Ocean Surf, Birdsong, Crickets, Road Traffic, Crowd Murmur, Machinery | |
| Volume | 0 to 1 | |
| Pitch: x1.00 | 0.5 to 4 | The label tells the value |
| Loop (off: now and then) | on or off | |
| Reset to <name> (button) | | That source's own settings |
| **Reach** | | |
| Inner radius (m): full volume | 0 to 1500 | |
| Outer radius (m): silent beyond | 1 to 1500 | |
| Gain at N m (half-way out) | read-out | How loud it is half way |
| **Time of day** | | |
| Only during a time of day | on or off | |
| From hh:mm; Until hh:mm | quarter hours | Only when that is on |
| Heard at | read-out | |
| **Preview** | | |
| Muted while editing | on or off | |
| Only this one | on or off | Mutes all other placed sounds |
| ▶ Play preview, or ■ Stop preview (button) | | |

### 12.4 Effect

`fx.tsx`.

| Label | Values |
|---|---|
| Kind | Smoke (fish smoker, cooking fire); Smoke, thick (burning rubbish, tyres); Fire; Dust (laterite, a building site); Fountain spray; Steam |
| Strength | 0.25 to 2 |
| Size | 0.3 to 3 |
| Colour | a colour |
| Duplicate (button) | |
| Height above the ground (m) | 0 to 60, step 0.1 |

---

## 13 Assets and models

### 13.1 Placed asset

`asset.tsx`: any model placed from the library. Bands show in this order; the special ones only on the models they fit.

| Label | Values | What it does |
|---|---|---|
| **Placed asset** | | |
| Model | read-out | |
| Swap model | a list | Another model in the same place |
| Duplicate (button) | | |
| *(special band: 13.2 to 13.4, 3.8, 3.9 or 5.11)* | | Car, Advert, Mast, Trash and pests, Stand, Boat |
| **Size and lift** | | |
| Scale | 0.05 to 20, step 0.05 | |
| Floats | on or off | Rides the water |
| Lift (m) | −20 to 120, step 0.1 | Over the ground |
| Height on the water (m) | −3 to 3, step 0.01 | In place of Lift when it floats |
| Fit to world scale | on or off (on) | Models from a GLB file |
| **Paint** | | |
| Paint; Its own paint (button) | a colour | |
| **Stands in for** | | |
| Custom model | nothing: it is the model; Hand-built: …; a library model | Draws another model in its place |

### 13.2 Car

`car.tsx`.

| Label | What it does |
|---|---|
| Level of detail | Which level is drawn, to look at |
| Size; In traffic; Licence; Author; Source | Read-outs. "its page ↗" opens where the model came from |

### 13.3 Advert

`adStand.tsx`: billboards, lightboxes and A-frames.

| Label | Values | What it does |
|---|---|---|
| Stand | read-out | Billboard on a pole; on a pole (portrait); two faces back to back; three faces round a pole; lattice mast (two faces); on two legs; Median lightbox (poster); Chalk A-frame sign |
| Picture; or Front picture and Back picture; or First, Second and Third picture | none (blank), or a picture | One for each face |
| Width (m) | 0.3 to 20, step 0.05 | Not on an A-frame |
| Height (m) | 0.3 to 12, step 0.05 | Not on an A-frame |
| Clearance (m) | 0.5 to 15, step 0.1 | Under the board. On poles and legs |
| Pole thickness | 0.4 to 2, step 0.05 (1) | On poles and legs |
| Fit board to picture (button) | | The board takes the picture's shape |
| Fit picture to board (crop) (button) | | The picture is cut to the board |
| Stretch picture to board | on or off | |

### 13.4 Mast

`mast.tsx`: the 16 telecom masts of the library folder "Accra telecom masts".

| Label | Values | What it does |
|---|---|---|
| Height | read-out | |
| Paint | As the model, Aviation red and white, One colour | |
| Age | 0 to 1, step 0.05 (0.3) | |
| Red lamp at night | on or off | |
| Guy wires | on or off | Only on masts that can have them |
| Fenced compound | on or off | |
| Select its fence, or Add its fence (button) | | |

### 13.5 The model editor

The **Models** module has no pane in the city editor. Its own panels are described with that editor.

---

## 14 Blocks and the City group

### 14.1 Block

`block.tsx`: one 500 m square of the city.

| Label | What it does |
|---|---|
| Grid | Read-out: its number |
| Edited | Read-out: how many buildings and plants were changed in it |
| Stop isolating this block | Only while it is shown alone |

### 14.2 City

`city.tsx`. Read-outs, read again every second, for what the game draws of the city itself.

**The City group**: **Loaded now**, one line for each layer.

**A layer** (Buildings, Roads, Street detail, Trees and plants, Walls, Power lines, Traffic signals)

| Label | What it tells |
|---|---|
| What | What the layer holds |
| In the view | Shown, or hidden while editing |
| Chunks loaded | |
| Triangles | |
| Buildings, Plants, Walls or Signal heads in range | On the layer it fits |
| Props; Geometry | How many, and MB of memory |

---

## 15 The Materials tab

`materials.ts`: a dock tab beside Properties. It repeats the surfaces of the thing picked, with the same controls and the
same tabs' settings. Its bands have no grip.

| Picked | What it shows |
|---|---|
| A building | Walls, Roof, Concrete (8.3 or 8.4) |
| A bridge, footbridge or jersey barrier | Concrete, titled "Kind, age and weathering" (3.2) |
| Anything else | "<name> has no material of its own to set here." |
| Nothing | "Select a building, a bridge, a footbridge or a jersey barrier to see what it is made of." |

---

## 16 Files covered

In `src/editor/panels`:

| File | Section | File | Section |
|---|---|---|---|
| `adStand.tsx` | 13.3 | `plant.tsx` | 4.5 |
| `aerials.tsx` | 8.3 | `pole.tsx` | 9.2 |
| `ambience.tsx` | 11.9 | `powerLine.tsx` | 9.7 |
| `aquatic.tsx` | 5.10 | `river.tsx` | 5.8 |
| `asset.tsx` | 13.1 | `roadLook.ts` | 3.4 |
| `balcony.tsx` | 8.3 | `roadSides.tsx` | 3.5 |
| `block.tsx` | 14.1 | `roadTabs.ts` | 6.1 |
| `bridgePath.tsx` | 7.1 | `roads.tsx` | 6.1 to 6.4 |
| `bridges.tsx` | 7.2 | `sand.tsx` | 4.8 |
| `building.tsx` | 8.3, 8.4 | `sandSettings.ts` | 4.8 |
| `car.tsx` | 13.2 | `sculpt.tsx` | 4.2 |
| `city.tsx` | 14.2 | `sea.tsx` | 5.1 |
| `cityBin.tsx` | 9.5 | `seaLife.tsx` | 5.4 |
| `cityRoad.tsx` | 6.5 | `seaObjects.tsx` | 5.3 |
| `cityStand.tsx` | 9.6 | `seaPart.tsx` | 5.2 |
| `drain.tsx` | 6.10 | `settlement.tsx` | 8.7 |
| `drop.tsx` | 6.7 | `shoreLineSettings.ts` | 4.9 |
| `fallenLeaves.tsx` | 3.7 | `shoreLines.tsx` | 4.9 |
| `flag.tsx` | 9.4 | `sign.tsx` | 9.3 |
| `fuel.tsx` | 8.6 | `sky.tsx` | 11 |
| `furniture.tsx` | 9.1 | `sound.tsx` | 12.3 |
| `fx.tsx` | 12.4 | `speedRamp.ts` | 3.6 |
| `gate.tsx` | 8.2 | `splashPoints.tsx` | 5.5 |
| `grass.tsx` | 4.4 | `streetLife.tsx` | 10 |
| `grassSettings.ts` | 4.4 | `structures.tsx` | 6.12, 7.3, 7.4 |
| `ground.tsx` | 4.1 | `surface.tsx` | 6.9 |
| `hedge.tsx` | 4.7 | `text.tsx` | 12.1 |
| `hullHoles.tsx` | 5.11 | `trade.tsx` | 3.9 |
| `index.ts` | 2 (which pane goes with which kind) | `vegArea.tsx` | 4.6 |
| `kerb.tsx` | 6.6 | `wall.tsx` | 8.1 |
| `landmark.tsx` | 8.5 | `waste.tsx` | 3.8 |
| `lights.tsx` | 12.2 | `water.tsx` | 5.6 |
| `marking.tsx` | 6.8 | `waterBodies.tsx` | 5.7 |
| `mast.tsx` | 13.4 | `waterFeature.tsx` | 5.9 |
| `materials.tsx` | 15 | `waterLook.tsx` | 5.2, 5.6 |
| `openings.tsx` | 8.3 | `yardPlants.tsx` | 8.3 |
| `paint.tsx` | 4.3 |  |  |

In `src/editor/ext/plants`: `module.tsx` and `data.ts` (4.5, the kinds and sizes), `index.ts` (what the folder gives the
editor), `ui.tsx` and `paint.ts` (the options bar of Place Plant and Paint Plants, not repeated here).

Outside those folders, read for this page: `modules/streetPaths.tsx` (6.11), `modules/settings.tsx` (3.10), `pathKind.ts`
(3.1), `ui/panel/**`, `ui/props.tsx` and `vendor/sculptor/ui/Inspector.tsx` (1).

---

## 17 Found while writing (not fixed)

Paths are under `src/editor` unless they say otherwise. From reading the code; none was tried in the running editor.

**Does nothing, or cannot be reached**

| Where | What |
|---|---|
| `panels/openings.tsx:143` on | All Carport controls draw nothing: `carports: 0` on all four presets (`src/core/quality.ts:1893`, `1912`, `1931`, `1950`). The pane says so |
| Tunnels | No pane: Properties shows only raw "Module Data". The settings are only in the options bar, with the Place Tunnel tool on |
| Group rows of fishing beaches, drains, settlements and planted areas; node and signal rows of road edits | The pane is empty: only the Object band |
| `panels/structures.tsx`, the picked-street panes | Reached only while the road index is missing |
| `panels/waterFeature.tsx`, a wall's Kind | A list with one choice |

**Works in a way that surprises**

| Where | What |
|---|---|
| `vendor/sculptor/ui/Inspector.tsx:29` to `62` | With several picked, only the first is shown and, on most kinds, changed. Nothing says so. There is no head with an icon, and no Position, Rotation or Scale |
| `vendor/sculptor/ui/ToolOptions.tsx:230`, `310`, `323` | Rotation is in radians with no unit, while every pane uses degrees |
| `panels/furniture.tsx:34`, `35` | Dragging the Sign's Width or Height makes an undo step for every change, not one for the drag |
| `panels/text.tsx:16` | The words box makes no undo step of its own |
| `panels/lights.tsx:50` | Choosing a Kind writes over the name you gave the light |
| `panels/openings.tsx:137` | Own rail colour has no way back except "Porch as generated", which drops all the porch's settings |
| `panels/sky.tsx:253` | Weather reads Clear until one is picked, whatever the weather is. Moving Rain or Harmattan dust afterwards leaves the old name standing |
| `panels/sea.tsx:106` | "Held at (m)" shows even when the tide is not held, and does nothing then |

**Labels**

| Where | What |
|---|---|
| `panels/lights.tsx:63`, `64` | "Strength (log₁₀ cd)" is technical, and "Strength" stands twice |
| `panels/powerLine.tsx:80`, `105` | Two sections are both called "Poles" |
| `panels/plant.tsx:36` | A shrub's colours are only "Colour 1" to "Colour 8" |
| `panels/text.tsx:16` | The words box has no label |
| `panels/waterLook.tsx` | Developer names: "Sss", "Ripple aniso", "Wave dir", "Plate", "Lace low", "Lace high". "Turbidity", "Caustics" and "Chlorophyll" each stand in two sections |
| `panels/seaLife.tsx:62`, `panels/seaPart.tsx:119` | One setting with two names: "Chases" and "Hunts at once". Its switch has two names too: "Everywhere under the water" and "Everywhere in the water" |
| `panels/waterFeature.tsx:238` | "Flip" on a wall, "Turn round" on a jet and everywhere else |
| The kinds `bridgepath` and `bridge` | Two different things are both listed as "Bridges" |
| `panels/bridges.tsx`, `panels/roads.tsx` | Lengths and widths without a unit |
| `panels/cityRoad.tsx:200`, `panels/structures.tsx:182` | Notes tell the user to run a script in a terminal |
| `panels/sound.tsx:61` | The note says placed sounds are "synthesised, as Clay's library is". Whether that is still so was not checked |
| `modules/streetPaths.tsx` | The Drawing read-out is a row of milliseconds |
