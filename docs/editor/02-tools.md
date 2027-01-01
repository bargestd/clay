# 2. Tools

Every tool in the toolbox, in its order: what it is for, how to use it, what its options are. A tool's options are in the bar
at the top while it is in your hand. What a finished thing can still change is in [3. Properties](03-properties.md).

Contents: [Working with any tool](#working-with-any-tool) · [Drawing](#drawing-a-line-or-an-area) ·
[Nodes](#nodes-reshaping-a-line-or-an-area) · [Select, Move, Turn, Stretch](#select-move-turn-stretch) · [Ground](#ground) ·
[Plants](#plants) · [Build](#build) · [Water](#water) · [Roads](#roads) · [Bridges](#bridges) · [Scene](#scene) ·
[Assets and sounds](#place-asset-and-sound-emitter) · [Blocks and Zoom](#city-blocks-and-zoom) · [When a tool is greyed](#when-a-tool-is-greyed)

## Working with any tool

- Take a tool from the toolbox, by its key, or through ⌘K. **V** goes back to Select; **Esc** lets go of everything.
- The camera still works: right-drag pans and the wheel zooms with any tool. A plain drag orbits unless the tool uses it.
- What you make appears in the list and is picked, so Properties shows it. Nothing is written until you save.

There are four ways a tool works:

| Way | How | Which |
|---|---|---|
| **Place** | Click the ground | Lights, signs, plants, assets, buildings, effects… |
| **Draw a line** | Click along it | Walls, kerbs, drains, rivers, power lines… |
| **Draw an area** | Click round it | Lakes, planted areas, car parks, pavements… |
| **Brush** | Drag on the ground | Sculpting, Paint Ground, Paint Plants |

## Drawing a line or an area

| | |
|---|---|
| Add a point | Click |
| Finish | Enter, a double-click, or **✓** in the options bar |
| Take back the last point | Backspace, or **↶** |
| Abandon it | Esc, or **✕ Drop** |

A line needs two points and an area three. While you draw, the line is cyan.

## Nodes: reshaping a line or an area

Pick a finished line or area with Select, Move, Turn or Stretch, and its nodes show.

| To do this | Do this |
|---|---|
| Move a node | Drag it. Picked nodes move with it |
| Pick a node | Click it |
| Add or take out one | Ctrl/⌘-click |
| Pick a run along the line | Shift-click |
| Box several | Ctrl/⌘-drag, starting off the nodes |
| Add a node | Double-click the line |
| Take a node out | Double-click it, or pick and Del |
| Let go of the nodes | Esc |
| Join two ends | Pick both, **J** |
| Break the line there | Pick, **⌘K** (kerbs, walls, drains) |
| Raise or lower a **bridge's** node | Ctrl/⌘-drag it. A plain drag keeps it at its level |

**Right-click a node**: Delete · Add to or take out of the selection · Round corner ▸ 0.5, 1, 2, 3, 5 or 8 m · Break apart here ·
Join · Break away this part · Join across this gap · Add a node here · Delete this stretch · Select all nodes · Clear node
selection. Only what applies is offered.

**Colours**: the line yellow, nodes blue, picked nodes green and larger. An end beside a gap is white with a blue rim, and the
gap is a grey line.

## Select, Move, Turn, Stretch

| Tool | Key | What it does |
|---|---|---|
| Select | V | Click picks; Ctrl/⌘-click adds or takes out |
| Move | M | Drag the arrows |
| Turn | R | Drag the ring: the thing follows the pointer round, with the degrees beside it. `Shift` turns in steps of 15°. About the upright only |
| Stretch | S | Drag a handle; the yellow cube does all three ways |

Move, Turn and Stretch pick too, so there is no need to go back to Select. With something picked, the options bar has its
**Position**, **Rotation** or **Scale** as numbers. Rotation there is in radians (3.14 is half a turn).

## Ground

### Shape

| Tool | Key | What it does |
|---|---|---|
| Raise | P | Lifts the ground under the brush |
| Raise to Road | | Lifts the ground under a road that stands above it, until they meet |
| Lower | L | Pushes it down |
| Flatten | F | Levels it to the height where the stroke began |
| Smooth | E | Evens it out |
| Noise | | Roughens it |
| Erosion | | Wears it as water would |

**Options**: Radius (from 0.5 m; **[** and **]**), Strength 0.01 to 3, Feather 0 to 1 (how soft the edge is), Smoothness 0 to 1
(it softens the edge too, so 0 and 0 is the sharpest). **Held while dragging**: Shift doubles the strength, Ctrl halves it, Alt does
the opposite. With Flatten, Shift only fills up to the level and Alt only cuts down to it.

The strokes of one brush join into one row under **Sculpted ground**, which can be hidden or deleted as a whole.

### Paint

**Paint Ground** (B). Pick a ground: Laterite, Earth, Grass, Leaves, Sparse, Sand, Mud, Rock, Concrete. Or a look laid over
whatever is there: Wet, Leaves, Dust, Bumps. **Options**: Radius, Strength. **Shift** takes back the one picked. Strokes
of one ground join one row under **Painted ground**.

### Mark an area

Rectangular, Elliptical and Polygonal Select mark a piece of ground. While one is marked, the shape and paint brushes work only
inside it.

- Rectangle and ellipse: drag. Shift keeps it square or round; Alt during the drag draws from the middle. A plain click lets it go.
- Polygon: click its corners; a double-click closes it.
- **Ctrl/⌘ as you start adds; Alt as you start takes away.** The three buttons in the bar (replace, add, subtract) do the same.
- **Feather** 0 to 40 m fades strokes out across the edge. **Invert** (⇧⌘I) turns it inside out. **⌘D** lets it go.

## Plants

| Tool | How | Options |
|---|---|---|
| Plant Area | Draw an area. Trees and shrubs are scattered inside, off water, buildings and roads | Species, density and sizes in Properties |
| Place Plant | Click | Species, Size, Trunk bend |
| Hedge | Draw a line | Plant, Shape, Height 0.3 to 4 m, Width 0.3 to 3 m |
| Paint Plants | Drag; Shift-drag takes plants out | Species (or Mixed, as the city's), Size, Radius 2 to 60 m, Density 5 to 100% |

**Species**: Street tree (neem), Park tree, Umbrella crown (flamboyant), Small tree (mango), Casuarina, Shrub, Coconut palm, Royal
palm. More are on Assets' cards.
**Hedge plants**: Duranta (golden), Ficus (dark green), Ixora (red flowers), Bougainvillea (magenta), Acalypha (copper leaf),
Hibiscus (red flowers), Croton (variegated). **Shapes**: Box, Rounded, Tapered.

## Build

| Tool | How | Options |
|---|---|---|
| Wall/Fence | Draw a line. A point snaps to another wall's corner | Height 0.5 to 6 m, Type |
| Gate | Click a wall. The gate stands in it, faces out of the compound and cuts its own opening | In Properties |
| Place Building | Click. Assets opens at Buildings. It is built like the city's own | Kind |
| Settlement | Draw an area. Lanes, plots and houses are laid out in one of the city's patterns | In Properties |
| Adam | Opens the people maker → [5](05-adam.md) | |

**Wall types**: White panel, Cement render, Bare block, Metal sheet, Site hoarding, Balustrade, Piers and railings, Staggered rough
render, Old render with spikes, Jersey barrier, Steel guard rail, Metal barrier, Chain-link fence, Welded mesh fence.
**Building kinds**: House, Cabin, Barn, Farm building, Warehouse, Shop, Industrial, City block, Skyscraper, Compound
house, Bungalow, Villa, Block of flats, Shops and flats. Each is listed with its size and floors. **Off** puts the tool down.

## Water

### Inland

| Tool | How |
|---|---|
| Lake | Draw its shore. The level fills to the lowest point of that shore |
| River | Draw its course from the source down. The banks are cut into the ground |
| Water Feature | Pick a kind in the bar. **Tiered, Floating Pond, Dry Deck, Laminar Jet, Bubbler, Geyser, Crown, Tulip** are clicked into place; a **Wall** is drawn along its foot, and has a Style |

### Shore

| Tool | How |
|---|---|
| Fishing Beach | Draw round the beach **and the water off it**. Canoes drawn up and afloat, fish smokers, umbrellas |
| Sand Patch | Draw round it. Its kind of sand, dampness, ripples, sparkle and edge |
| Wrack Line | Draw along the beach. Weed, shells and rubbish the tide left |
| Track | Draw the way they went. Prints or tyre marks that stay; whose, how many, how old |
| Splash Point | Click the rock, wall or water. Spray, over and over or with the surf |
| Hull Hole | Click the side of a canoe. A hole that lets the sea in |

### On the sea

| Tool | How |
|---|---|
| Surf | Draw along the shore. The waves that come in there |
| Rip Current | Draw from the shore out to sea |
| Boat Run | Draw the way they go. Boats go out along its right and back on the other side; if it ends near its start they go round it |
| Water Look | Draw round it. Water with its own colour, clearness, foam and calm |
| Sea Life | Draw round it over water. Plants on the bed, shoals over it |

### Sea bed

| Tool | How |
|---|---|
| Sandbar | Draw along it, about 35 m off the shore: where bigger waves break first. Break its line where a rip runs out |
| Beach Bed | Draw from the sand to past the bar: the slope and terrace under the water's edge |
| Rock Shelf | Draw round it at the water's edge: flat rock with cracks and pools |
| Harbour Water | Draw along the quays: a dredged floor and no surf |

Only Water Feature has options in the bar. The rest are set in Properties once drawn.

## Roads

### Roads

| Tool | How | Options |
|---|---|---|
| Road | Click a road to pick and edit it, or add one with the bar's buttons | Class (Motorway, Arterial, Residential, Lane, Track, Trail) · Add road, Add roundabout, Add car park, Add traffic signals |
| | With a drawn road picked | Type, Width 2 to 24 m, Closed loop, ＋Pt, －Pt, ✂ Split, 〰 Smooth, ⌁ Simplify |
| Paint Road | Drag along the ground. The stroke becomes a road with a few clean points. Ctrl/⌘ keeps it straight | Spacing 2 to 30 m, Smoothing 0 to 1, Spline |
| Car Park | Draw its corners. Bays are laid out inside | Bays 90°, 60° or 45° |
| Road surface | Pick a brush, then click streets | None (select), Asphalt (as the city's), New asphalt, Dusty asphalt, Concrete, Old concrete, Block paving, Laterite, Gravel, Auto. Shows at once; the next road bake makes it part of the city |

### Edges and paint

| Tool | How | Options |
|---|---|---|
| Kerb | Draw along the road's edge, with **the road on your left**. A point snaps to a kerb's corner. Properties can turn it round | |
| Dropped Kerb (K) | Click a kerb. It drops to the road there, with a ramp and blister paving | |
| Pavement | Draw its corners (they snap within 1 m). A raised pavement of block paving | |
| Surface | Draw its corners. A flat surface that takes the city's away under it | |
| Marking | Draw along the road; a hatched area is drawn round | Style, Colour (white, yellow), or the arrow's type |
| Drain | Draw a line | Kind (Open U, Open V, Storm drain, Covered), Width 0.3 to 6 m (storm: to 40), Depth 0.2 to 3 m (storm: to 8) |

**Marking styles**: Solid line, Centre dashes (3 m in 9 m), Lane dashes (3 m in 12 m), Dashes (your lengths), Double solid, Dashed
beside solid, Solid beside dashed, Edge line, Stop line, Zebra crossing, Give-way triangles, Hatched area, Arrow.

### Beside the road

| Tool | How |
|---|---|
| Street Light | Click beside the road, then turn it so its arm reaches over |
| Road Sign | Click beside the road. It faces the traffic on that side. Which sign, its posts and its lettering in Properties |
| Traffic Light | Click at a junction or crossing. It joins the signals there, or makes that junction a signalled one. Vehicles stop for it |

### Paths

What street life follows. Debug ▸ Street paths shows the paths already there.

| Tool | How |
|---|---|
| Street Path | Draw along the road from end to end. Vehicles drive it, one lane each way. An end on a junction or a road joins it |
| Walking Path | The same, for people only |
| Walking Spots | Click places where people go, away from roads. Each links to the one before; a click on an existing spot links to it |

## Bridges

The tray has every kind with its icon: drawn along a line (box girder, I-girders, flat slab), placed with a click (beam, arch, truss, suspension,
cable-stayed), the six footbridges, the three interchanges, the tunnel. The options bar changes the kind before you place one, or of the one picked.

Behind them are three things, and they are different:

| Tool | What it is | How | Options |
|---|---|---|---|
| **Bridge** | The city's own kind: a line of nodes, each a pier with a deck height | Draw a line. An end on a road or another bridge takes its height. Ctrl/⌘-drag a node raises or lowers it | Deck, Width 3 to 30 m, Lanes 1 to 8, Clearance 2 to 20 m |
| **Clay Bridge** | One solid bridge of a chosen structure, for drawn roads | Click, or ＋ Add Bridge. Its pillars drop to the ground. Its Properties give it a road to carry | Type, Length 20 to 600 m, Width 4 to 28 m, Deck height −10 to 80 m, Rotation |
| **Footbridge** | A footbridge of a real design | Click a road; it spans it | Steel arch, Steel truss, Steel beams, Concrete girders, Slim concrete with curved ramps, Concrete box girder |

**Tunnel**: click, or ＋ Add Tunnel; place it through a hill, then **Carve Approach**. The cut is a row under Sculpted ground.
Options: Type, Length 20 to 300 m, Width 6 to 28 m, Height 6 to 24 m, Floor height ±30 m, Rotation.

## Scene

| Tool | How | Options |
|---|---|---|
| Trigger Area | Draw round a place. The game's graphs are told who comes in and who goes out | In Properties |
| Light | Click. It stands 3 m up. A bulb, a lamp, a flood, a fire, neon | In Properties |
| Power Line | Draw a line: the city's utility poles and cables | In Properties |
| Effect | Click | Smoke (fish smoker, cooking fire), Smoke, thick (burning rubbish, tyres), Fire, Dust (laterite, a building site), Fountain spray, Steam |
| Text Label | Click. Words standing in the city | In Properties |
| Name an Area | Draw it. It becomes a label, a Fly-to entry and the "where you are" line | In Properties |
| Flag | Click. It flies with the wind | In Properties |

## Place Asset and Sound Emitter

**Place Asset** places the card picked in [Assets](01-frame.md#assets); its bar has the same choice as a list. **Sound Emitter**
places one of the eleven sounds; its bar has the sound. Both open their window as you take them.

## City Blocks and Zoom

**City Blocks** (G) opens the map of 500 m blocks as a tab → [6](06-vehicles-people-graphs-blocks.md). With the blocks tool in
hand: click a block; Ctrl/⌘-click adds or takes out; Shift-click a range; Ctrl/⌘-drag a rectangle. The bar has how many are picked and isolated,
**⌖ Isolate**, **Show all** and **Clear**.

**Zoom** (Z): Speed, **⤢ Selection** (fit what is picked), **⌂ World** (fit everything).

## When a tool is greyed

Some things are not drawn on the lighter quality presets, so their tools are off there. The tooltip gives the reason.

| Tools | Need |
|---|---|
| Wall/Fence, Gate, Road Sign, Flag, Water Feature | High or Ultra |
| Light | Medium or above |
| Place Plant, Paint Plants, Plant Area | Trees on |
| Street Path, Walking Path, Walking Spots | Street life on, and loaded |
| Sound Emitter | Sounds on |
| Shore and sea tools, Hedge, Drain, Bridge, Power Line, Effect, Tunnel, assets, drawn roads | Their layer on. All four presets have them; a test address can turn one off |

Checked on Low on 26 Dec 2026: exactly six tools were greyed (Road Sign, Wall/Fence, Gate, Water Feature, Flag, Light).

The tools are listed in `src/editor/frame/tools.ts`, their options in `src/editor/ui/ToolOptions.tsx`, the reasons in
`src/editor/toolAvailability.ts`.
