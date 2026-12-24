# Sea and shore as things you make, edit and delete

Kobina, 22 Dec 2026: "you seem to be forgetting that beyond default values. this is a game engine where things are supposed to be
creatable/editable/deletable".

He is right. Reports 01 to 05 gave numbers for one coast. This one says what each of those numbers belongs to. **It comes before the
other reports**: where one of them has a constant for the shore, that constant is a field of one of the objects below.

## The rule

1. **Everything you can see or feel at the shore is an object in Entities.** It can be picked in the 3D view, has Properties, and can be
   drawn new, moved, reshaped, copied, merged, hidden and deleted, with undo.
2. **The default coast is made of the same objects.** The pipeline writes Accra's surf, bars, beds, sand and quays as rows, as the city's kerbs and
   walls are. Nothing is a special case in a shader. Delete the surf at Labadi and the water there goes flat.
3. **An object is where it is** (its shape is its place), keeps its settings when reshaped, and is its own kind.
4. **Kinds are editable too.** The nine sands and the wave styles are records. Copy one, rename it, change it, delete it.
5. **Editing costs nothing in play.** An edit is baked into small maps and tables, in Rust, in a worker, for the piece that changed. The frame reads
   the maps. It never walks the objects. A shipped build has no editor.

## The Sea in Entities: named parts, each hidden or inspected alone

Kobina, 22 Dec 2026: "in the new sea entity. I want to be able to hide the individiual parts (top, underwater, animals, plants, bed items; all well
names) and inspect".

One **Sea** row, opening into these. Every row has an eye; hiding a parent hides what is in it.

| Part | Rows in it |
|---|---|
| **Surface** | Water, Foam, Reflections, Spray, and the drawn Surf, Rip currents and Water looks |
| **Underwater** | Haze and colour, Sun shafts, Drifting specks |
| **Sea animals** | a row a kind by its own name (Round sardinella, Red pandora, Scalloped hammerhead, ...), and Hunts |
| **Sea plants** | a row a kind (Seagrass, Sargassum, Sea lettuce, Sea fan, Sea whip, Sponge, Encrusting sponge, Tape grass) |
| **Sea bed items** | Reef rocks, Rock outcrops, Rock ledges, Boulder piles, and anything placed on the bed (a wreck, an anchor) |
| **Sea bed** | the bed itself: its shape and sand, Beach beds, Sandbars, Rock shelves, Harbour floors |

- **Names are what he would call the thing.** Never a code's word (no "uw", "s", "spec", "ambient", "layer").
- **The eye** works as every other row's: undone with undo, saved with the world. Hidden costs nothing: no layout, no draw, no pass, no memory where it can be let go.
- **Surface hidden** shows the bed dry through where the water was. **Underwater hidden** leaves the water clear when the camera is in it.
  **Sea bed hidden** shows the underside of the water, for looking at waves alone.
- **Inspect**, a button on every row (and a double-click on it): that part alone, everything else out of the picture, the camera brought to it. For an animal,
  plant or rock kind, the nearest one, turning slowly, at each level of detail. A bar across the top says what is being inspected, with **Next**, **Previous**
  and **Done**. Escape is Done. It is a way of looking: nothing is saved, and Done puts back every eye and the camera as they were.
- **Properties** of a part, first section **What is here**: how many are drawn now, of which kinds, triangles, draws and memory, read from the parts' own counters
  only while the pane is open. Then its settings. A kind has its own (how many, size, depth range, colours), so animals and plants are edited and removed one kind at a time.
- **Picking in the 3D view**: a click on a fish, plant or rock picks its row; a click on the water picks Surface; under it, the bed. The drawn areas of sea life
  stay as they are and get the same kinds inside.
- Ready for it: every kind is already a mesh of its own (`src/render/seaLife/index.ts`, `sealife_<id>_<level>`), with `plantsOn` and `fishOn`; the surface is
  gpuocean's frame and its pass (`GpuSea.on`), the underwater look `pass.under`, sun shafts and specks have amounts of their own.
- The rows replace today's Sea row and the separate Sea life group. **Every setting they have today is kept**, and the same world file loads.

## The objects

All lines and outlines use `definePath` (`src/editor/pathKind.ts`), so nodes, Draw, Merge, Break apart, Join, Duplicate, Back and the Path
section come with it. `off` needs a reason. Ctrl or ⌘ adds to a selection; Shift is a run of nodes.

### Sea session

| Object | Shape | What you set | What deleting it does |
|---|---|---|---|
| **Surf** | line along a shore | height, period, how many in a set and how far apart, direction, how it breaks (left to the bed, or pushed towards spilling or crashing), foam, how far the wash runs. Height also **by node**, so a stretch can fade out | that shore only laps |
| **Sandbar** | line | depth over its top, width, height. **Its breaks are its rip gaps**: Break apart makes one | waves pass over and break at the beach |
| **Beach bed** | outline | face slope, terrace depth and width, cusps (size, spacing), how it joins the bed round it | the bed goes back to how the pipeline made it |
| **Rock shelf** | outline | height, roughness, cracks, pools | sand |
| **Rip current** | line, runs out to sea | strength, width. It drags swimmers and canoes and shows as a dark smooth lane. One is made at each gap in a bar; a drawn one is extra | no pull |
| **Harbour water** | outline | floor depth, and by node whether that side is a wall or slopes | depth goes back to the distance from land |
| **Water look** | outline | colour, cloudiness, foam, calm, light net (0) | the sea's own look |
| **Wave style** | a kind, in a window | a named set of Surf's numbers | rows using it keep their numbers |
| **Sea** (exists) | its row | tide: on, high, low, hours, or held at a level; and what it has now | not deletable |

### Shore session

| Object | Shape | What you set | What deleting it does |
|---|---|---|---|
| **Sand patch** | outline | its sand kind, dampness, trodden, wind ripples, sparkle, how deep feet sink, how long prints last. Edge natural or sharp **by node**, as grass has it | the beach's own sand |
| **Sand kind** | a kind, in a window | scan, tint, relief, tile size, sparkle, how soft | patches using it take the kind it was copied from |
| **Wrack line** | line | weed, shells, litter, width, how broken up | clean sand |
| **Track** | line | whose: feet, a hoof, a tyre, a dragged canoe; how old. A trail laid by hand for a scene | gone |
| **Print shape** | a kind, in a window | a stamp: outline, depth, rim. Feet come from Adam's own shoes and soles | things that used it leave a plain dent |
| **Splash point** | point | size, how often, tied to the surf or on its own: spray on rocks, a blowhole | no spray |
| **Hull hole** | point on a boat | size, plugged or open | the hull is whole |
| **Boat** (exists) | its row | load, age, engine, water inside | |

Prints, splashes and rings made in play are not objects. **Clear prints** is a button on the beach's row and on a patch.

## How a change reaches the picture

| Object | Baked into | Size |
|---|---|---|
| Surf, sandbar, bed, rock shelf, rips | shore columns: one record every 4 m along the coast, and the bed's heights where changed | about 64 bytes a column [estimate] |
| Harbour water, water look | one byte a cell (which look) on the coast field's grid, and a table of looks | small |
| Sand patches, wrack | one byte a cell (which kind) and its edge, in tiles round the camera, as the grass patches' map | under 1 MB on High [estimate] |
| Kinds and styles | a table of at most 32 rows | bytes |

- World file: `surf`, `seabars`, `seabeds`, `rockShelves`, `rips`, `harbourWater`, `waterLooks`, `waveStyles`, `sandPatches`, `sandKinds`,
  `wracks`, `tracks`, `printShapes`, `splashPoints`, `hullHoles`. A city row that was edited is saved as its edit, a deleted one as deleted.
  No marker or replaced list is kept beside it.
- A drag shows live. The bake follows within a fifth of a second for the piece touched, and never on the main thread.
- The game reads the same tables, so waves, prints and boats behave the same on every preset.

## The nine sands are the first nine rows

They ship as records, with today's numbers from 02, section 8. The shader reads a table; no kind is written into it. A preset caps how many
**scans** are bound (Low 1, Medium 2, High and Ultra all), never how many kinds there are. A new scan is a pipeline step.

## Character: "style that makes the game come alive"

Each beach is a small set of these objects, so each can feel different, and he can change any of it. First set, all at his calmer size:

| Place | Made of |
|---|---|
| **Labadi** | long clean rollers, one bar with two rip gaps, a steep face that thumps at high tide, cusps |
| **Laboma** | the same bar running on, smaller waves, more wash |
| **Kokrobite** | wider spacing, a deeper bar, wind-rippled sand above |
| **Jamestown** | rock shelf and breakwater: spray, pools at low tide, little beach |
| **Tema** | harbour water at its real depth, no surf inside, waves only on the outer wall |
| **Korle's mouth** | a water look running out from the lagoon, dark into turquoise |

These are design, not survey: no bed survey of these beaches was found.

## Not done until

For every kind above: drawn new, picked, every field moves something you can see, reshaped, broken apart, merged, copied, hidden, deleted, undone,
saved, loaded again. `__pathKinds()` lists it with no feature off without a reason.
