# Graphs as a dock tab, every dock tab pops out, the game's values in graphs (12 Dec 2026)

Kobina, 12 Dec 2026: "for things like the control of the speed of the AC where values are involved, I want to be able
to control them through the game graph (which require a bump up in UI and functionality as it seems incomplete and
doesn't dictate as much as expect; also currently it appears in a full screen modal but I want it now to be a bottom
right dock tab item with the ability to pop it out as a floating resizable modal-like window, a new feature to add to
the dock tabs)."

Then, mid-task: "when some entities (you can choose which) are selected, we can edit their settings with their graphs
(showing their graphs only) like we do in the properties pane. syncing them as well."


## What was built

### Any dock tab pops out (`src/editor/ui/dockFloat.tsx`, `dockFloat.css`)

- A pop-out button first in every dock group's actions (Clay's `DockGroup.tsx`). The active tab goes into a window of
  its own: car-editor glass style, moved by its header, resized from all eight edges and corners, raised on a click,
  docked back by its Dock back button or a double-click on the header. Its zone is minimised while it is out; the
  tab's place in the dock says "X is in a window of its own" with Bring it forward and Dock it back.
- **State is kept** both ways: each tab's content is drawn once, through a portal into a detached `display: contents`
  div, and that div is moved between the dock slot and the window (`appendChild`), so React never unmounts it.
  `TabPortals` is mounted after the chrome so the slots exist before the content's layout effects.
- Windows and their rectangles are kept in localStorage (`accra.dockFloat.v1`); several can be out at once, stacked by
  the last one touched.
- Wired in Clay's `dockTabs.ts` (`buildDockTabs` maps every tab through `docked`) and `App.tsx`
  (`FloatingDockWindows`, `TabPortals`, only while the editor's chrome shows). README updated.

### Graphs is a dock tab (`src/editor/ui/GraphEditor.tsx`, `graphEditor.css`)

- Bottom right by default (`defaultZoneFor('graphs')`), icon `graphs` (Workflow). The full-screen modal and its
  `useHoldGame` are gone: the game keeps running beside the graph. `GraphsButton` opens the editor if needed and
  reveals the tab (or raises its window).
- The tab's layout for a narrow dock: one toolbar (list, Graph/JSON, title, follow-selection pin, Live, Lay out, Save,
  fit, help, details), the node list and the details as side panes that fold away, a 24 px status bar.

### The game's values (`src/game/graph/params.ts`, `src/game/params.ts`)

- A catalogue of named values (key, group, label, unit, doc, default, min, max, step): `acUnits.fanSpeed` (rad/s,
  0..60, 7.5), `wind.speed`, `wind.from`, `wind.gust`. Adding one is a row there and a `bindParam` where the system
  lives.
- The page's registry: `bindParam(key, get, set)` (main.ts binds the fans to `acUnits.spin` without touching
  `src/render/acUnits.ts`; the wind to `src/core/wind.ts`), `getParam`, `setParam` (clamped, nothing done when
  unchanged, held until its system binds), `onParam`. `__accra.params` for the console.
- Nodes: **Set game value** (`param.set`, a key and a value) and **Game value** (`param.get`), new category `values`.
  In the game worker they go through `Ctx.setParam`/`Ctx.param`, a mirror of the page's values; a set posts one message
  to the page only when the value changes, and the page sends changes back (`params` message, `GameRequest`).
- **When the world loads** (`event.load`): runs once on the page at load, without the game (the worker only boots on
  Play). The compiler refuses anything after it that needs the game, with a fix line. `src/game/graphLoad.ts` runs it.
- `src/game/graphs/world.values.graph.json` ("The world's values"): world load → fans at 7.5, Kobina's value, so
  nothing changes until he edits it.
- In the tab, a Set game value node shows the value's range as a slider and the live value beside it; with Live on
  (the default), moving it sets the game at once, before Save.

### An entity's settings as a graph

- With an entity selected that has a Properties pane, and the follow pin on, the tab shows **its Settings**: a node
  per section of its pane, each node the same `Panel` items the Properties pane draws, so an edit in either is the
  other's at once (they are the same builders and the same store). The Object group is left out. Node positions are
  kept per kind (`accra.graphs.settings.<kind>`).
- The list then shows only that entity's Settings and the graphs made for its kind: a graph file has `for: [kinds]`
  (schema and types), and a new graph made with an entity selected gets `for: [its kind]`.

### What was incomplete in the graph, and fixed

- It held the game still in a full-screen modal; now a tab or window beside the running game.
- Shift-drag boxed nodes (ReactFlow's default), against CLAUDE.md "Editor input": now Ctrl/⌘ adds and boxes, Shift
  picks nothing.
- Keys typed in the canvas (Delete, letters) reached the world editor's hotkeys: the tab now stops every key that is
  not a Ctrl/⌘ shortcut.
- No node could read or set a system's value; now Set game value / Game value.
- Only `event.start`, which needs the game booted; now When the world loads.
- No tie between graphs and entities; now `for` and the Settings graph.
- The status said "1 error" before a graph was loaded; now "Listing the graphs…" / "No graph open".
- A number field kept its text when clicked into, so typing added to it ("7.5" and 0 made "7.50"): now its text is
  picked on focus.

### Fixed while checking the windows

- Entities popped out drew six rows in a tall window: Layers' windowed rows hold on to the dock's scroll box from
  their first mount. `dockFloat` now sends `accra:dock-moved` on a tab's slot each time it changes host, and Layers
  (`Hierarchy.tsx`, marked) binds to the new box. Any other tab that measures the box round it can listen the same way.
- Docking back left the zone minimised (the tab back but not shown): `dockBack` now reveals the tab in its zone.
- A popped-out window took the whole workspace's size (there is no `.dock-group` wrapper; the header sits straight in
  the grid): now sized from the tab's header, a side tab a narrow window (to 520 × 620), Graphs or a wide strip's tab
  a wide one (960 × 560).

## Checks

- `npx tsc --noEmit -p tsconfig.json`: clean for these files.
- `npm run graphs -- --schema`: 9 graphs compiled, `docs/game/nodes.md` and `graph.schema.json` regenerated, no
  other generated file changed.
- The compiler: When the world loads → a vehicle node gives the two errors meant; → Game value × 2 → Set game value
  compiles to `c.setParam("acUnits.fanSpeed", (c.param("wind.speed") * 2))`.
- In the game (the look server :5271, no hot reload; High, 1440×900, sounds off), shots in
  `docs/screens/look/graphs-dock/` (git-ignored): `sheet.jpg`, `fan-0-vs-7.5.jpg`.
  - The fan: the unit at Legon (8047.7, 2661.7, 58.1; the one beside it at 8050.8 is one of the still units, a
    quarter of them by design). Set game value typed to 0 → `acUnits.spin` 0; two screenshots half a second apart
    are the same picture (mean difference 0.0); at 7.5 the blades move between them (4.99). Left at 7.5, unsaved:
    `world.values.graph.json` still says 7.5.
  - Graphs docked, popped out, docked back with its state (the graph open, the entity's settings); Entities popped out
    over it (every tab has the button) and docked back shown.
  - Weather selected: its settings graph (the entity node, Settings and Weather section nodes); Wind moved on the
    graph's node to 7.0 → Properties 7.0 and `wind.speed` 7.0 in the game; undone (⌘Z five times) to 4.5, nothing
    left unsaved.
- Not checked in the browser: Shift-drag and Ctrl/⌘ in the graph canvas (set in code: ReactFlow's
  `selectionKeyCode` and `multiSelectionKeyCode` are Meta/Control); window resize from each edge (worked before the
  sizing fix, not shot); a graph's Set game value run by the game worker in Play (compiled and typed, not run).

## Perf

```
Perf: game values in graphs, dock windows, Graphs tab
Scales with: nothing per frame. A value's set is one field or uniform write (acUnits.spin, setWind), on change only.
Frame, before -> after: not measured with the bench (nothing added to the frame loop; the fans' shader and draw unchanged)
Draws / triangles / GPU MB: unchanged
Main thread: 0 per frame. At load: the generated graphs and the node library now load on the page once (runLoadGraphs)
Worker: one message to the page when a graph sets a value to something new
Per preset: the same on all four; no Quality field, as it draws nothing and costs nothing per frame
Bench flight: not run, as nothing in the frame changed
Not measured: the page's load-time cost of importing the graph modules (small, not timed)
```

The dock windows and the Graphs tab are editor-only UI (the shipped build has no editor).

## Not done or not checked

- My own launch entry (`accra-graphs-dock`, :5333) could not be added: the hook says `.claude/` is another session's.
  Used `accra-m5` (:5175).
- After the dock's layout changes, the 3D view is blank navy for a second or two, then draws again (the game's canvas
  resized); not from this work, seen in passing.

## Committed, and what waits for other sessions' commits

Committed 12 Dec 2026 with only this session's lines in the shared files (main.ts, game.ts, shared.ts,
game.worker.ts, boot.tsx). Three pieces stay in the working tree because what they use is other sessions' uncommitted
work, and go in with it:

- `src/main.ts`: `bindParam('acUnits.fanSpeed', ...)`: needs `acUnits` (the houses session's `src/render/acUnits.ts`).
  Until then a graph's fan speed is held by the registry and applied when the fans bind.
- `src/game/params.ts`: the wind's three bindings and `onWind`: need `src/core/wind.ts` (untracked).
- `src/editor/ui/GraphEditor.tsx`: `reorder={false}` on the settings nodes' `Panel`: Panel's reorder is another
  session's uncommitted change.

## The dock tabs' menu (12 Dec 2026, later)

Kobina: "dock tabs (and by extension their windows) should now have a menu button after their minimise button for
controlling them." A ⋮ button (`DockMenuButton`, `src/editor/ui/dockFloat.tsx`) after each dock group's minimise
button (Clay's `DockGroup.tsx`) and after a window's Dock back button. It opens Clay's own context menu under it:

- docked: Pop out into a window, Move to (Left side, Right side, Bottom left, Bottom right; the one it is in ticked),
  Minimise;
- in a window: Dock it back, Dock it into (the four docks), Fill the work area / Restore its size (the size before is
  kept with the window), Back to its first size, in the middle;
- both: Docks: Dock every window back (greyed with the reason when none is out), Put every tab back where it began
  (every window docked, every tab moved to its first zone, each zone on its first tab).

Menu icons registered in `src/editor/icons.tsx`. The pop-out sizing became one function (`firstRect`) the button and the
menu share. Seen in the editor (:5271, 1440×900): the button after minimise on Entities, Properties and Graphs and after
Dock back in a window; Entities moved to the right side; Graphs popped out from the menu, made to fill the work area,
restored to 960 × 560, docked into the bottom left; every tab put back. Not seen: Minimise from the menu, Back to its
first size. A graph's view does not re-fit when its window changes size (press fit).

## Re-fit, buttons always shown, right-click (12 Dec 2026, later still)

Kobina: "1. make the graph re-fit when its window resizes 2. the dock tab action buttons should always be visible.
3. make the menu button respond to right click the same way it responds to left click and make the dock tab head
respond to right clicks with opening the menu".

1. `GraphEditor.tsx`: a ResizeObserver on the graph's stage fits the graph (or the Settings graph) 150 ms after its size
   settles: a window moved to a new size, filled, restored, popped out, docked back, or the dock resized. A stage hidden
   (minimised) is skipped, so coming back at the same size keeps the view as it was panned. Checked against the Fit
   button: after a resize to 640 × 420 the view was scale 0.18, after 1190 × 740 0.43, docked with the strip made taller
   0.198, and pressing Fit changed none of them. (The pane drew at about 1 frame a second, so the fit's animation took
   seconds there; reads under a second caught it part way.)
2. Clay's `styles.css`: `.dock-group-actions` at full opacity always (pop out, minimise, menu), on all four headers.
3. `dockFloat.tsx`: the menu button opens on a right click as on a left one (under the button); `dockHeadMenu` opens the
   tab's menu at the pointer on a right-click on a dock header (side column and strip, `DockGroup.tsx`) or a window's
   head. The browser's own menu is held back there (`defaultPrevented` checked on all three).

Shots: `docs/screens/look/graphs-dock/rightclick-sheet.jpg` (git-ignored).

## Node fields fill their rows; the scrubby slider on nodes (12 Dec 2026, late)

Kobina: "nodes' inputs on a row should fill the available horizontal space and labels clearly separated", then "the
sliders in the nodes should be our scrubby slider".

- `GraphEditor.tsx` / `graphEditor.css`: an input that shows a field (`gx-in-field`) takes the row's free width. Its
  label sits in the node's label column (`--lw`, the longest such label, up to 14 ch), muted, 10 px from the field; the
  field (number, text, list, vector, slider) runs to the node's edge, or stops before an output pin on the same row. A
  row with no output no longer keeps an empty output cell (`.gx-out:empty`). Nodes are at least 200 px wide (was 180).
  Measured on all nine graphs: no field over its label, at least 10 px between every label and its field, every field
  at the row's end except those that stop before an output pin on the same row.
- A game value's range on a node is now the editor's ScrubField (Kobina's ScrubbySlider), a new `node` variant in
  `ScrubField.tsx` / `scrub.css` (label as tooltip, since the node draws its own). It is used for every range there,
  not only ranges of 60 steps or fewer as in the panes (the fan's is 600 steps). Dragged on the node: 7.5 → 38.9 on the
  node and in the game, Live on, the node did not move; reloaded unsaved, back to 7.5, `world.values` unchanged.
- Shots: `docs/screens/look/graphs-dock/fields-sheet.jpg`.

Perf: editor only (the shipped build has no editor); nothing in the game's frame.

## Editing basics (12 Dec 2026, late)

Kobina, after the list of what the graph lacks next to Unreal and Blender: "start on the editing basics".

- New `src/editor/ui/graphEditing.tsx`: the comment box node (`CommentNode`), the node search (`NodeSearch`), the
  clipboard, `commentOf`. Wired into `GraphEditor.tsx`; styles in `graphEditor.css`.
- **Undo and redo in the graph** (⌘/Ctrl Z, Shift Z or Y): what the canvas held before each change, 200 steps; a
  field's changes one after another (a slider drag, typing) are one step, a delete of nodes with their wires is one.
  Kept through a save; dropped when another graph is opened. The keys stay in the graph (the world's undo is not
  touched: checked with a listener on the window, nothing reached it).
- **Copy, cut, paste, duplicate, select all** (⌘/Ctrl C, X, V, D, A): the selected nodes, the wires among them and the
  selected comments; pasted at the pointer with new ids (`horn` → `horn2`), duplicated beside them. Also written to
  the system clipboard as JSON (`{accraGraphNodes}`), best effort.
- **A wire let go on the background** opens the node search with only the nodes that fit it (from an output: nodes
  with an input it can feed; from an input: nodes with an output that can feed it; exec with exec). The picked node
  goes where the wire was let go and is wired on to its first fitting pin.
- **Right-click on the background**: the same search, every node plus Comment, added there.
- **Comment boxes** (C, or Comment in the search): round the selected nodes, or at the pointer; title typed at once,
  renamed with a double-click; seven colours while selected; resized by their corners; dragging one carries the nodes
  fully inside it. Saved in the graph file as `comments` (`types.ts`, `schema.ts`, `docs/game/graph.schema.json`);
  the compiler ignores them and Lay out leaves them where they are.
- After a pick from the search the canvas takes the keys back (⌘Z works without a click).

Checked in the editor (graph window 1400 × 800, nothing saved; `world.values.graph.json` unchanged): each of the above
by hand, positions and wires read from the page after each step; undo of an add with its wire, of a comment drag (box
and carried node back together), of a resize (colour kept), of Lay out. `npm run graphs -- --check`: 9 graphs, the
generated code unchanged. tsc clean. Shots: `docs/screens/look/graphs-dock/editing-sheet.jpg`.

Not done (they change the compiler): reroute dots on wires, and muting a node. Open: a ⌘-click from the test tool
does not add to a selection (React Flow takes ⌘ from its key-down, which the tool does not send); with a real ⌘ press
it does.

Perf: editor only; nothing in the game's frame.
