# Paths in the editor: one definition

Kobina, 5 Dec 2026: "since a number of entities use this path (open/closed), nodes style to make them editable. why not
assess all of them, list out all their features and create a single definition like a parent class with all those
features from which descendants inherit ... I'm tired of telling you to add support for things I expect we already
have."

Every line or outline you edit by its nodes is now defined once, in `src/editor/pathKind.ts` (`definePath`). A kind
says what its rows are: how its nodes are read and written, whether it is a line or an outline, and how a new row of its
own is made. It then gets every feature below. To leave a feature out, a kind must say why (`off: { feature: reason }`).
It can also change how a feature behaves through its spec (its own merge refusals, its own Turn round, its own heights).
A new kind gets all of these features without any extra wiring.

The live table is `__pathKinds()` in the editor's console. `node tools/editor/pathscheck.mjs --only=table` writes it to
`docs/editor-paths.json`, which is where the table below comes from.

## The features

| Feature | What it is |
|---|---|
| nodes | Drag nodes. Ctrl or ⌘ picks more or draws a box round them; Shift picks a run along the line; Delete removes them; a double-click on the line adds a node and on a node removes it; right-click a node for its menu |
| bodyAdd | A double-click on the thing itself (a hedge's leaves, a wall's face), not only its drawn line, adds a node there |
| round | Round a corner (the node's menu). A pavement's kerb, or a kerb's pavement, goes round with it |
| parts | One line in parts: Break apart, Join, Break away, Delete this stretch |
| merge | Pick several (Ctrl or ⌘-click), then Merge (right-click). Lines join end to end and outlines become one. The merged row takes the look of the first one picked, and the old rows are deleted |
| draw | A Draw tool |
| snap | A point you draw snaps to a node of the same kind nearby |
| move | Move (M) and Turn (R) move the whole row |
| flip | Turn round (it runs the other way) |
| back | Back to where it was: a city row that was moved or reshaped goes back to the city's place |
| stats | The Path section in Properties: length, nodes, parts, and a tip listing exactly what this kind can do |
| copy | Duplicate |
| raise | Ctrl or ⌘ and a drag on a node raises or lowers it (bridges) |

## Who has what

| Kind | Shape | nodes | bodyAdd | round | parts | merge | draw | snap | move | flip | back | stats | copy | raise |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kerbs | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Walls | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Drains | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | – |
| Lane markings | line or outline | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| Hedges | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | – |
| Power lines | line | ✓ | ✓ | – | ✓ | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | – |
| Bridges | line | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ |
| Water walls and laminar jets | line | ✓ | ✓ | – | – | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | – |
| Surfaces (and pavements) | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | – |
| Grass areas | outline | ✓ | – | ✓ | – | ✓ | – | – | ✓ | – | – | ✓ | ✓ | – |
| Planted areas | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Fishing beaches | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Sea life areas | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Settlements | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Trigger areas | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Water bodies (and the sea) | line or outline | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Named areas | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | – | – | – | ✓ | – | – |
| Car parks | outline | ✓ | – | ✓ | – | – | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | – |
| Street paths | line | ✓ | ✓ | – | – | – | ✓ | ✓ | – | ✓ | ✓ | ✓ | – | – |
| Sand patches | outline | ✓ | – | ✓ | – | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | – |
| Wrack lines | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | ✓ | – |
| Tracks (prints laid by hand) | line | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | – |

Why a feature is off (the reason each kind gives in its definition, or the base gives for what its data lack):

- **Drains**: *flip*: it is the same either way round.
- **Sand patches**, **wrack lines**, **tracks**: *back*: nothing to go back to: every one is the editor's own. **Wrack lines**: *flip*: the same either way round.
  Each has **Inspect** (`src/editor/shoreInspect.ts`): it alone, the rest of what is laid on the beach out of the picture for the while.
- **Hedges**: *flip*: it is the same either way round; *back*: nothing to go back to: every one is the editor's own.
- **Power lines**: *round*: a pole stands on each node: a rounded corner would be a run of poles a few centimetres apart; *flip*: it is the same either way round; *back*: nothing to go back to: every one is the editor's own.
- **Bridges**: *parts*: a deck is one run of road: two bridges are two rows, and Merge joins them; *back*: nothing to go back to: every one is the editor's own.
- **Water walls and laminar jets**: *round*: a wall's corner is a joint of its panels, a jet's node where an arc lands: neither is rounded; *parts*: kept as one run (its data has no gaps); *back*: nothing to go back to: every one is the editor's own.
- **Surfaces (and pavements)**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *flip*: an outline has no way round.
- **Grass areas**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *draw*: a grass area is the city's grass picked (a click on it): a Draw Grass tool is a follow-up; *snap*: no Draw tool; *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own.
- **Planted areas**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *move*: its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own; *copy*: Duplicate would lay a second on top of it (Draw another, or Merge).
- **Fishing beaches**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *move*: its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own; *copy*: Duplicate would lay a second on top of it (Draw another, or Merge).
- **Sea life areas**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *move*: its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own; *copy*: Duplicate would lay a second on top of it (Draw another, or Merge).
- **Settlements**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *move*: its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own; *copy*: Duplicate would lay a second on top of it (Draw another, or Merge).
- **Water bodies (and the sea)**: *parts*: kept as one run (its data has no gaps); *move*: its outline is kept in world metres (data.pts): Move and Turn would leave it behind (a follow-up); *flip*: a river runs downhill from its first node: turned round it would run uphill; *back*: nothing to go back to: every one is the editor's own; *copy*: Duplicate would lay a second on top of it (Draw another, or Merge).
- **Named areas**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *move*: its outline is kept in world metres: Move and Turn would leave it behind (a follow-up); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own; *copy*: a name belongs to one place: a copy would name a second.
- **Car parks**: *bodyAdd*: an outline: a double-click on its line adds a node; *parts*: an outline is one closed ring: parts are a line's; *merge*: a car park's bays are laid out in a convex outline only: two merged would be their hull, bays across what lay between (draw it again round both); *flip*: an outline has no way round; *back*: nothing to go back to: every one is the editor's own.
- **Street paths** (9 Dec 2026): *round*: a junction is where sections meet: reshape the section's middle nodes instead; *parts*: one section runs between two junctions; *merge*: a section runs between two junctions: draw a path across instead; *move*: its ends are junctions other sections share: drag an end node to move the junction; *copy*: a copy would lie on top of it (Draw Street Path lays another).

"Raise" is left out of the reasons above: it belongs to bridges, and every other kind lies on the ground.

## New with the base (5 Dec 2026)

- **Lane markings merge**. Lines join end to end; a directed line (an arrow, a dashed line beside a solid one) is never
  turned round to fit. Hatched areas merge into one area. A line and a hatched area together are refused, with the
  reason given.
- **Hedges have parts** (Break apart, Join, Break away, Delete this stretch) and **merge**. A hedge in parts keeps its
  gaps in its record (`HedgeLine.gaps`), and the game draws each part (`src/gen/lines.ts` `hedgeParts`).
- **Planted areas, fishing beaches, sea life areas, settlements, drawn lakes, named areas, water walls and grass areas
  merge**. Laminar jets do not merge (their arcs keep settings by node), and neither do the sea, the city's water or
  rivers drawn as water bodies.
- **Every kind has the Path section** in Properties, with a tip written from what that kind actually has.
- **Draw Surface and Draw Pavement snap** to the surfaces' corners and to each other's.
- **A one-sided guard rail has Turn round**: its beams move to the other side.
- While any Draw tool is drawing, a press on the selected row's nodes is a point drawn, not a node dragged. This is the
  same for every kind now; before, only some kinds checked their own tool.

## Not on the base, and why

- **Rivers** (the fountain project's rivers, `src/editor/modules/rivers.tsx`) are shaped with Kobina's own river tool
  (`vendor/river/editor.ts`), used as is. It has handles for the banks that the base doesn't have.
- **City roads** (`src/editor/modules/cityRoads.tsx`) and **roads drawn in the editor** (Clay's,
  `src/editor/modules/drawnRoads.tsx`) have their own node systems: junctions, lanes, and anchors that keep a road's
  ends on other roads. Putting them on the base is a separate piece of work.
- **The polygon marquee** (`mask.poly`) uses the outline drawing tool, but it is a selection, not something kept.

## Follow-ups the table points to

- **Move and Turn for the kinds whose outline is in world metres**: planted areas, fishing beaches, sea life,
  settlements, water bodies and named areas. Their outline has to be turned with the row (as grass areas already do).
- **A Draw Grass tool**, so a grass area can be drawn and not only picked from the city's grass.
- **Back to where it was for the city's water** (it keeps its original outline, `orig`).

## Checks

- `tools/editor/pathscheck.mjs`: the table, marking merge, hedge parts, a double-click on a hedge, the area kinds
  merging, the Path section, and Draw snapping.
- `tools/editor/mergecheck.mjs` and `tools/editor/partscheck.mjs`: the existing kerb, surface, wall and drain merge and
  parts checks. Both still pass on the base.
