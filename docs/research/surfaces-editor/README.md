# Surfaces and editors: research (22 Dec 2026)

Kobina asked for the game's materials (POM ones too, as La-Palm's thatch) on things in the model editor, every texture
under one roof, painting, segmentation and UV tools, and a rethink of every editor's look and feel. This is research
and a concept. Nothing in the game or the editors was changed, and no benchmark was run.

- `page/index.html`: the findings, with a working mock-up of the editors in one frame (materials, relief, painting,
  UV sheet, density, search, undo). Open it through the dev server: `/docs/research/surfaces-editor/page/index.html`.
- `01-painting-uv-segmentation.md`, `02-material-library.md`, `03-editor-experience.md`: the three reports, with sources
  and what each could not verify.

- `page/editor.html` (26 Dec 2026): the whole editor as a click-through, after Kobina called the first mock-up "a huge
  simplification without enough reference to full editor detail". Every city tool, with where its click leads; the city, a
  model, a vehicle, a person, the blocks and a graph; dock tabs, compact tabs and the full status bar. The view is a
  still picture. `editor-data.js` is generated: panels, options and icons read off the running editor.

`page/mock.js` and `page/mock.css` are the concept editor, `page/view.js` its small WebGL2 view, `page/page.js` the rest
of the page. The scans in `page/tex` are CC0 (Poly Haven, ambientCG), the icons Lucide (ISC). `page/img` holds
screenshots, so it stays out of git.

## In short

1. The editors feel off because there are several of them: tools, undo, theme and close button sit in different places.
2. There are nine ways to say what a surface is made of. Thatch is missing from the model editor's list, and needs
   coordinates that run with the roof, which a plain face does not have.
3. Proposal: one record per material and one picker; coordinates by box, from an edge, along a path or unwrapped;
   relief capped by the preset; painting as small masks over tiled materials, never one huge picture per building.
4. Proposal: every editor in one frame. Edit a thing where it stands, tools always in the same place, seven tool
   families in place of 27 tools, one accent colour, regular and compact rows.
5. Order: quick relief, records and picker, materials on models, the frame, parts and trims, rules then paint, UVs and
   decals, one packing.

Open: Kobina's calls are listed at the end of the page.

Correction, 22 Dec 2026: thatch, zinc and bamboo do go on any sloping face without coordinates of its own (`src/gen/landmark.ts`
`finish`); only flat faces, the fringe, the cut edge and the underside need more. They are in the finish list since the
quick relief (`docs/worklog/editor-relief-session.md`). Kobina, 22 Dec: things are edited in the city by default.

## Changed on 26 Dec 2026, after Kobina's review

The first full click-through was turned down the same day: "lacks class and cleanliness and clarity in path". He asked for
a new toolbar, Assets and Sounds as windows, no dock rail on the left, and Entities on its own. The second drawing:

- Entities (Objects, Vehicles, Characters, Blocks, Graphs in the other documents) is a plain list on the left, not a tab.
- Dock tabs only on the right: one rail, its upper and lower tabs opening the upper and lower half.
- Assets and Sounds are windows: choose, "Place in the city", click the ground. Presets and graph nodes work the same way.
- One palette at the top left of the view, beside the list (it was at the foot; he moved it), replaces the tool rail and
  the options bar. A family opens its tools beside it, by
  name; the tool in hand shows its settings and what to do next in that same spot. The camera is in the view's corner.
- The palette is icons only (he had the labels taken off); a name and its key show on hover.
- Position, Rotation and Scale are at the top of Properties, under the thing's name.
- The compact tabs and every status bar control stay. The city is always open; things opened get a tab beside it.
- Pictures in the windows are placeholders (Kobina: "this is a mock up use placeholders").

**Third drawing, the same day** ("great job", then his list). It replaces what the lines above say about the palette,
the tool's settings and Position, Rotation and Scale:

- The toolbox moves: a handle shows above its first tool on hover; double-click puts it back. Tools, camera buttons and dock
  tabs are one button, 30 by 30.
- The options bar is back as one row of constant height under the top bar: the tool's settings, what to do next, Undo point
  and Finish; or the picked thing's position, rotation, scale and first settings. What does not fit is behind three dots.
- Fly to is a field in the status bar again, opening upwards, with today's keys (/, arrows, Enter, Shift+Enter for the road
  there, Esc). Added: where you were, recent places, a picture for each kind.
- The top tabs are named **Workspaces** (my name for them; his to change). Every workspace's list has the same search,
  kinds filter, Ctrl/⌘ and Shift picks, right-click menu and actions along its foot.
- The Clay icon stands at the top left; the list's switch is in its menu (⌘\), and a double-click on the list's title hides it.
- The Roads tab is gone (making roads: the Roads tool's options; its figures: Debug). The Buildings tab is gone (its 24
  kinds: Assets, under Buildings).
- Own drawings for the 24 building kinds, five bridge types, three decks, six footbridge designs, three interchanges and
  the Build and Bridges tools: `page/editor-icons.js`.
- Dock behaviours as today: tabs reorder and change halves by dragging, panels pop out, minimise, size from any edge and
  dock on a double-click; groups in a panel reorder by their grip.

Found in today's editor while reading it (not fixed): 16 tools have no options bar and show a code name (`place.gate`,
`kerb.draw`, `place.light` and others), and a sculpt stroke or painted plants are not selected once made.
Made up in the page: which thing a click on the still picture picks, positions, and the wires of the graph (9 of 22 nodes).

**Fourth drawing, 26 Dec 2026** (his asks: settings with a keymap, the list as a dock tab with three groups, Sounds and
Assets as a window or a pane along the bottom, and the old sound dome back, better):

- **Settings** (Clay menu, ⌘,): Interface, Keymap, Editing, Camera and view, Saving, Picture and speed, Sound. One search over
  settings and keys; a changed row has a way back; kept in the browser. Interface and Keymap work in the
  page; the other sections are drawn only.
- **Keymap**: every action of every workspace. A keyboard shows which keys are taken, per workspace and with ⇧ or ⌘. Click a
  key, press the new one; a taken key says whose it is and can be given over; keys the browser keeps are refused. Clay's is
  the default, Blender's is the other (today only the model editor has it). Menus and hover names follow.
- **The list**: a pane on the left (default) or a tab in the dock. In the dock it has a group of its own, the first. Its double-click, key,
  pop-out and moving work in both places.
- **Assets and Sounds**: a window (default) or a pane the width of the window above the status bar, sized by its top edge.
  The pane stays open while things are put down, and things can be dragged out of it into the city. With both set to the
  pane they share it as two tabs. A button on each switches between the two forms. On a short view the toolbox folds into columns.
- **The dock** (his asks, 26 Dec 2026): one to five groups of tabs. A tab dragged out of the rail becomes a window, and a window
  is no longer in the rail; a window dropped on a group, in the rail or on its panel, docks there. The Clay menu has Dock tabs:
  add a group, tick tabs on and off, dismiss a group with its tabs. What is dismissed stays away, also from tools and picks that
  open it, until it is ticked; it then joins the first group. The layout is kept per kind of workspace. While a tab or window is
  dragged a plus shows where a new group can go. Lines between sections of a panel stop short of its edges; lines between
  groups run the full width. `page/editor-dock.js`.
- **The toolbox's handle** is not shown until the pointer is at the toolbox's top; it takes 1 px.
- **Debug**: every group starts closed (Kobina, 26 Dec 2026). It has a search over every group (his ask, the same day).
- **Seeing sound**: switched on in Debug, where its options are too (Kobina, 26 Dec 2026), or with ⇧L. The Sounds tool's icon
  is a waveform. A picked sound shows its own reach whether or not it is on, as today. Clay's first editor drew two wire shells;
  the city's editor keeps two flat rings (`src/editor/modules/sound.tsx`). Here: a dome with its full-volume core and its
  edge, coloured by loudness or by kind, or flat rings; the edge, the core and the sound itself can be dragged;
  Everything or What I hear; a time of day, so sounds with hours go quiet. **What I hear** has a listener to drag about and
  a card: who is heard, how far, which side, how loud, only this one, mute, and who the quality setting leaves out
  (`Quality.sounds`: 4, 6, 8, 12). It can include what the city makes itself (engines, horns, voices). A sound's Properties
  open with its loudness by distance.

Made up in the page: where the sounds stand and some reaches, the camera fitted to the still picture, and Listen, which plays nothing.
Files: `page/editor-settings.js`, `page/editor-sound.js`.

**Fifth drawing, 26 Dec 2026** (his asks: the list's icons as the original's, rows that show they can be dragged, the water and lake
icons changed over, an icon for erosion, selected dock tabs not orange, and whatever the running editor has that the drawing had not):

- **The list**: each kind has the running editor's own icon. A row shows a grip and a grab hand when pointed at, and drags to a
  place or into a group. F2 renames, a double-click shows a thing alone (or opens its workspace where it has one).
- **Icons**: the Water tools have the drop, the lake the waves; erosion is a worn slope.
- **A selected dock tab is grey** with a white icon. Orange is kept for the tool in hand.
- **Added from the running editor**: right-click menus in the view (on the ground: place here, the block, camera; on a thing: all it
  can do, with Rename and Ungroup; on a line: its nodes, joining and breaking), the axis gizmo at the bottom right, the bar for
  looking at one thing alone (its place among its kind, its levels, previous, next, Done), what is still being made and
  the count of changes not saved in the status bar, and in the keymap J, Ctrl or ⌘ K, zoom and frame all.
  `page/editor-more.js`.
- What a game engine needs beyond this: `docs/ENGINE-GAPS.md`.

**In the real editor, 26 Dec 2026** (Kobina: "let's build this new UI"): `src/editor/frame/`, `docs/worklog/editor-frame-session.md`.
Carried over the same day: every other workspace as a document in the frame (models, vehicles, Adam, street people,
graphs, blocks), each a tab in the top bar with its own list, tools, options, dock and undo; and the sound view's listener
(drag it, or hear from the camera), mute and "only this one". The material library, paint and UV tools drawn for a model
are not built: they wait for the calls above.
