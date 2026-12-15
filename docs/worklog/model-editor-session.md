# Model editor session

## 18 Nov 2026: a model maker/editor, in a window and in the game

Kobina: "using the same tools from the car editing modal and more tools as exists in other 3D authoring tools, relevant
to us, let's build a model maker/editor. this is so that I can hand edit a model, in game (with only the blocks where it
appears showing) or in a modal without going to blender."

Read as: the hand-built models (the landmarks: what has "Open in Blender" today), their shape and materials edited by
hand in the editor itself, in two places with one toolbox. Built that; not committed.

### What there is

- **Two places, one editor.** A model's right-click menu and its Properties have **Edit model here** and **Edit in a
  window**; the window's top bar switches between **Window** and **In the game**.
  - Window: the model alone in a studio (its own renderer, a floor grid of 1 m and 10 m squares), in the car editor's
    look (its CSS classes, panels, bars, help card, close prompt).
  - In the game: only the model's blocks shown (the editor's own isolation), the game's copy of the model hidden, the
    objects in hand drawn by the game's own landmark materials and placed by the game's own rules (ground groups,
    draped parts, perched instances, the model as moved in the editor), casting shadows. The world editor's toolbox and
    docks make way; the game's view takes the whole window.
- **Objects.** A model is its objects (the file's nodes): listed at the left (eye, rename by double click, Ctrl/⌘ adds a
  row, Shift a run of rows), picked whole, moved, duplicated, joined, deleted; a selection can be made an object.
- **The car editor's tools, unchanged underneath** (`carMesh.ts` operations, `carTopo.ts`, `carShapes.ts`): Select
  (picks: Object, Face, Triangle, Joined, Material; a box; Ctrl/⌘ adds or takes out, Alt takes away), Move / Turn /
  Stretch with the gizmo, Select Vertices and Edges, Line, Rectangle / Circle / Polygon, Push/Pull, typed measurements,
  the right-click menu, erase / merge / close.
- **Added, as other modelling tools have them:**
  - a face moved takes its corners with it, so what joins it stretches (Lift off: it comes away instead);
  - Inset (I): a face's edge drawn again inside it; Slice (K): an edge cut round an object or the selection, level or
    upright (Tab turns it); Measure (T); Paint bucket (B, Alt-click picks a material up); Eraser (E);
  - Add a shape (G, a group): box, cylinder, cone, ball, plane, roof, steps, as a new object where clicked;
  - Duplicate, Mirror (east-west, north-south, top-bottom, with or without the original), Two-sided, Split, Flip;
  - a grid for moves, drawings, pushes and slices (1 cm to 1 m; turns every 15°);
  - views: materials, objects in colours, plain; mesh; see through; only the object worked in; a triangle count with
    how many more or fewer than when the model opened.
- **Materials** in the landmarks' own terms (the look is the material's name): kind (solid, mirror glass, clear glass,
  mural), finish, colour, rough, metal, wear; the object's, the model's and new ones as swatches; a change on the
  selection, or wherever the model has that material.
- **Undo / redo with their lists, Save (Ctrl/⌘+S), a question before leaving unsaved work.** Undo is the editor's own
  (the document before each step), not the world editor's.

### How saving works

- Save sends only the objects touched by hand (`writeOverlay`) to the dev server (`POST /__model`). It keeps them in
  `blender/landmarks/edits/<file>.web.glb` and `.web.json`, keeps the script's own output in
  `models/model-source/<root>/landmarks/`, lays the hand's objects over it (`tools/models/glbmerge.mjs`) and writes the
  file the game loads. The game's copy is made again at once.
- **Nothing is added to the game:** the game loads one file as before. No new pass, draw, download or per-frame code.
- **An object changed by hand is the hand's from then on.** The Blender script still makes the others; at the end of
  `write_glb` (`blender/lib/accra.py`) the hand's objects are laid over what the script wrote, each time it runs.
- An unedited round trip is the source to the bit (the merge puts back the script's exact vertices where a triangle is
  still the script's own). Edited smooth faces keep byte normals (up to 0.67° off); flat faces come back exact.
- A model's far version (`-low.glb`, which is also what cars hit for the cuttings) is a file of its own: opened from
  Model > File on the right, edited and saved on its own. An edit to the model does not change its far version.

### Files

- `src/editor/model/`: `glb.ts` (read a landmark file into objects, write the hand's objects), `doc.ts` (the document:
  objects, operations, undo, the store), `ops.ts` (move with joins, duplicate, mirror, inset, slice, primitives,
  separate, join), `stage.ts` (drawing, picking by an id pass, snaps, marks, gizmo: for both places), `studio.ts` (the
  window's renderer and camera), `world.ts` (the game's placement rules, isolation, hiding the game's copy),
  `session.ts` (what a press, a drag, a key does), `ModelEditor.tsx` + `model.css` (the window), `looks.ts` (materials).
- `src/editor/modules/models.tsx`: the game view's presses routed to the model editor while a model is in hand; the
  menu rows. Registered first in `modules/index.ts`. `boot.tsx` mounts `ModelEditorHost`.
- `src/editor/carMesh.ts`: two operations added (`LOOK` 12, `TURN` 13), never made for a car. `src/editor/carTopo.ts`:
  `buildTopo(m, weld?)`: a building welds its corners within 0.3 mm on hashed cells (the car's 0.02 mm cells run out
  beyond 10 m and float32 places at 300 m are 0.03 mm apart); a car's welding is as it was.
- `src/gen/landmark.ts`: `parseLook`, `FIN`, `ROUGH`, `sanitize`, `Look` exported (no behaviour changed).
  `src/editor/host.ts` + `src/main.ts`: `landmarkMats` on the editor's host.
- `tools/vite.world.ts`: `/__model` (GET the saved record, POST a save). `tools/models/glbmerge.mjs` (the merge and a
  CLI), `tools/models/glbcheck.mjs` (the files' check). `tools/vite.model.config.ts` + launch `accra-model` (:5291).

### Checked

- `node tools/models/glbcheck.mjs`: 79 landmark files, read, written, merged, deleted from, added to; what the game
  draws from an unedited round trip is the source to the bit. (Helper's run, 30 s.)
- In the pane (hidden: pictures from the page's own canvases, `docs/screens/look/model/`), Black Star Square on a
  scratch copy of the data (`?data=mdl`, the city's files untouched):
  - window: select (click, box, picks), push/pull typed, rectangle, inset, slice, add a box, stretch and move by the
    gizmo's own events, duplicate, mirror, join, vertices moved, paint, undo/redo, real pointer and key events, the
    right-click menu, the unsaved question, help;
  - save: only the scratch copy written; reopened with the edit and the object marked as the hand's;
  - in the game: the model in place with the game's materials and shadows; click, box, snap hover, drag-to-orbit and
    keys through the world editor's own routing (its selection untouched; T does not close the editor); saved there,
    the game's own copy made again; left, the game's own copy shows the pulled-out panel and the added cylinder.
  - Law Courts (instanced windows) and the UG stadium (105,351 triangles) open and draw.
- Types: `tsc` clean over the tree.

### Not done, not checked

- **No person has used it yet**: the gizmo was driven through its events, not a hand; the chrome was seen as a picture
  made from the page (no backdrop blur) at 1280 x 800 only.
- No full look-check ring (aerial, far, eye level all round, from below): two views of one model in the game.
- The Blender hook was run by the helper against a scratch folder, not on a real landmark.
- Instanced objects (seats, windows drawn many times) are shown and can be hidden or deleted; their shape is not
  edited yet. A selection of faces is within one object (objects are selected together whole).
- The window shows a finish's colour, roughness and metal; its pattern (render, tile, brick) shows in the game.
- Only hand-built models open. Imported GLB assets and a "new model" file of its own are not wired (new shapes are
  added as objects of a model). Flat shading/smoothing, bevel, arrays, reference pictures: not built.
- Frame time while a model is edited in the game: not measured.

### Perf

```
Perf: model editor (editor only; not in the shipped build)
Scales with: nothing in the game. While a model is edited in the game: its own triangles, drawn once (the game's copy
  is hidden), in a draw per object and material class instead of the model's two or three merged draws.
Frame, before -> after: not measured (no game code runs per frame; a model's file is loaded as before)
Draws / triangles: unchanged outside the editor. Black Star Square in hand: 30,312 triangles, up to 39 draws
Main thread: 0 ms a frame with no model open (the frame hook exists only while one is edited in the game)
Download: unchanged; an edited model's file differs by its edits (Black Star Square 1.415 -> 1.417 MB with a box added)
Per preset: nothing to set; no Quality field (nothing runs in the game)
Bench flight: not run (no game code changed but two exports and one field on the editor's host)
Not measured: the frame while editing in the game; the pane was hidden throughout
```

### Traps met

- The look page (`tools/look/run.html`) with the editor booted starves the page: its frame driver posts every 16 ms and
  frames take longer, so nothing else gets a turn (a plain `javascript_tool` call times out). Add `&tick=70`.
- A new dev server's first dependency scan takes about five minutes; a config change starts it again.
- Saving `tools/vite.world.ts` restarts every running dev server.
- A scratch data copy for trying saves: `public/data/mdl` (links to v1, `landmarks` copied); its hand edits are kept in
  `models/model-source/mdl/`, not beside the Blender scripts.

## 19 Nov 2026: the window's own frame, the game held, Offset, Follow Me, sculpting

Kobina: "Edit in game should still open those blocks in the modal (and maybe unload the tools in the main editor to
save memory). and like all modals, when I'm editing a model stop the game from rendering. let's make this modal a bit
different because it needs more tools": a top bar (title and file name; save, undo, redo; the tool's options and the
camera's tools; close), "the tab groups system used in the main editor ... bottom groups not filling the entire width
of the screen ... but rather sharing the same vertical space with the top group" (Objects top left, Edit top right,
Material bottom right), a status bar (stats, polygon view toggles, the normal / texture / clay views), the toolbox
floating at the bottom; SketchUp's Push/Pull, Follow Me and Offset; sculpting tools. (His list had an empty item 5.)

### What changed

- **One window, two views.** The model editor is always the window. "In the game" (status bar, bottom left; the Model
  tab; the landmark's menu and Properties) shows the model's blocks of the city in the window's view: the game's own
  canvas is laid where the view is (`body.model-world`, the view's rectangle in `--mdl-x/y/w/h`), the frame round it.
- **The game is held under it, always** (`useHoldGame('model', true)`). In the game's view it draws on demand:
  `EditorHost.holdDraw(frames)` (main.ts: a counter looked at only while held). 45 frames after a press, drag, wheel or
  key in the window, 2 after a hover, 3 when the document or selection changed, 600 on entry and 300 on a fly (blocks
  arriving, the camera settling), and a beat of one frame every 250 ms. Idle measured: 4 game frames a second.
- **The main editor's toolbox, options and docks are not mounted while a model is open** (`chrome` in the vendored
  `App.tsx`). They mount again on close; what a dock tab held in its own React state (not its store) starts fresh.
- **The frame** (ModelEditor.tsx, model.css): `mdl-top` (name + file; Save, undo/redo with lists; options; Orbit, Pan,
  Zoom, Frame, Home; help, close), `Rail` + `Column` either side (the main editor's rail, group and header classes; a
  top and a bottom cluster a side, the two groups sharing the column's height by a bar; tabs dragged between
  clusters; widths dragged; all kept in `tk.zones`), tabs Objects, Edit, Material, Model; `mdl-foot` (Studio / In the
  game; triangles, objects, selected, history, not saved; the status line; Mesh, See through, Only this object,
  Objects in colours; Textured / Clay / Normals as the main editor's balls); `mdl-toolbox` floating in the view.
- **Offset** (was Inset, key I): in from a face's edge as before, or out past it (`offsetOutOps`: a border of new
  faces in the face's plane, a face a side). Refused where the face has a surface round it in its own plane.
- **Follow Me** (U; `followOps`, `chainOf`): click the face to carry, then the face whose edge it goes round; or select
  a path's edges first and click the face. Walls from the profile's rim, mitred at each turn; an open path ends in a
  copy of the profile, a closed one takes the profile away. Flat faces a side (no smoothing along a curved path).
- **Sculpt** (Q; sculpt.ts): Draw, Grab, Smooth, Flatten, Inflate, Pinch on the object's welded vertices; size and
  strength; Alt the other way, Shift smooths, [ and ] the size; the selection, where there is one, is all it moves;
  More detail splits triangles in four. A stroke is shown on arrays of the picture's own and lands as one step
  (`OP.VPUT` 14 in carMesh.ts: corners put at places with normals; never made for a car).
- **Zoom camera tool** (Z), a Normals view.

### Checked (the pane, 1280 x 800, scratch data `?data=mdl`)

- The frame as drawn: bar, groups, status bar, toolbox (a small picture: the pane was 536 px wide). Tabs shut, opened,
  moved to another cluster; with a column shut the view (and in the game, the game's canvas) takes the room.
- Sculpt: Draw, Grab and Smooth strokes through the session's own press/move/release made steps (230, 139, 181
  vertices); a brush smaller than the surface's triangles moves nothing and says why. Flatten, Inflate, Pinch: not run
  (the test's point had moved off the surface).
- Offset out 0.5 m and in 0.2 m on a box's top; Follow Me of a panel round the top's edge (32 triangles). The first
  Follow Me try (a face lying along its path) made spikes: fixed (the way round is chosen by the profile's facing; a
  profile along its path is refused).
- In the game: blocks in the view, click selects, drag orbits (real pointer events), idle 4 frames a second; closing
  brings the main editor's toolbox and docks back and the game runs again.
- `tsc` clean.

### Not checked

- No hand has used it: drags of tabs and bars, the brush ring, the look of a sculpted surface up close, Follow Me on an
  open path and on real cornices, the zoom tool, a save after sculpting (VPUT through bake and the overlay).
- No look-check ring; no full-size picture of the frame.
- The earlier list still stands (instanced shapes, per-object face selections, patterns only in the game).

```
Perf: model editor, the game held (editor only; not in the shipped build)
Scales with: nothing in the game. Held, the frame loop does one compare a tick.
Frame, before -> after: not measured (the game's frame is unchanged when no model is open)
While a model is open: the game draws 0 frames (studio) or on demand (in the game: 4 a second idle, measured by
  renderer.info.render.frame at 16 render calls a frame; full rate while the pointer or keys are at work)
Main thread: one integer compare per held tick; nothing while the game runs
Per preset: nothing to set
Bench flight: not run (one branch inside the held path)
Not measured: memory given back by unmounting the main editor's chrome; the frame while a drag is on in the game
```

## 19 Nov 2026, later: Align, Remesh, the gizmo that would not let go, more brushes, icon cursors

Kobina: "1. a tool that when I select a group of triangles, i can align all of them to point. like flatten down, so all
of them align with the lowest 2. I have built tools for re-meshing in /Users/kobina/WebstormProjects/remesh. bring it in
as a tool to remeshing selected objects, groups of polygons, parts or whole models ... 3. when using the move tool
gizmo, I can't let go. 4. we have some sculpting tools missing. let's add them 5. tool mouse cursors should be the tool
icons except in special cases".

- **The gizmo (3).** The studio's view took hold of the pointer (`setPointerCapture`) on every press, after the gizmo
  had taken hold of it on the canvas for its own drag, so the gizmo never heard the release. The view now takes hold
  only for its own drags. Checked with real mouse drags in the pane, studio and game view: one step, let go, the
  pointer moved afterwards moves nothing. (My earlier checks used made-up events, which cannot be held, so they passed.)
- **Align (1; J).** `Session.align`, `Stroke.level`: the faces, vertices and edges, or objects selected brought to
  their lowest, middle or highest along a way (height, east-west, north-south), made flat (onto the flat through their
  middle), or to the level of a point clicked with the tool. What joins them stretches. One step.
- **Remesh (2; Y).** His remesher copied with cp (`src/editor/vendor/remesh`, crate source `wasm/remesh-core`; see the
  README there); `src/editor/model/remesh.ts` hands it an object's triangles and makes arrays of the answer. Works on
  the objects selected, else the faces selected (put back beside the rest of their object), else every object of the
  model. Fewer triangles (edge collapse; hard edges and borders kept) or even quads; share of faces kept, sharp angle,
  relaxing. Each new triangle takes the material of the old triangle nearest it; the remesher's texture bake is not
  used (the worker is let go when the mesh arrives). Texture coordinates are not carried (murals on a remeshed object
  lose theirs). One undo step for the lot.
- **Brushes (4).** Added Clay, Layer, Crease, Fill, Scrape, Snake hook, Nudge, Twist (fourteen with the six before);
  falloff (soft, sharp, none) and Mirror (east-west or north-south about the object's middle). The Edit tab shows the
  tool in hand's settings (Sculpt, Remesh, Align) where the bar has no room.
- **Cursors (5).** Every tool's cursor is the pointer with the tool's icon (`pointerCursor`), but: Select Vertices and
  Edges (the node pointer), Sculpt (a cross: the brush's ring is its cursor), and Select / Move / Turn / Stretch (the
  main editor's own, which are those icons). In the game view the cursor is set with `!important` over the editor's.

Checked in the pane (scratch data): align to highest (205 vertices); remesh of the arch 1,076 → 525 triangles in 0.7 s
and of the gate as quads 2,000 → 1,854; all fourteen brushes made steps (with Mirror on); cursors per tool by computed
style; the gizmo as above; `tsc` clean. The quad remesh of the gate (a hard-edged building at about 900 quads) came out
lumpy with blotched materials: quads are for round shapes, as his README says. Not checked: a save after a remesh or a
sculpt, remesh of a part's seam with the rest, the brushes' look by hand, a look-check ring.

## 19 Nov 2026, fourth pass: drawing on open ground, arc and spline, live mesh while sculpting, the Look panel

Kobina's list (verbatim in the session): mesh lines vanish while sculpting; strength too weak and its maximum too
small; scrubby sliders in the options bar; the main editor's Raise and Lower; shortcuts for the tools without; "the
push/pull tool seems to be creating new triangle along the direction of pull but it should" (cut off there: read as
"should not", SketchUp's way); no arc tool, no spline path tool; "I've not been able to draw a shape with the rectangle,
circle (which should be ellipse), polygon, line tools"; the materials pane like the vehicles'; the line tool with no
chevron, its bottom left the hotspot. And before it, of the cursors: "did you make new cursors for all the tools? when
some already exist ... why does every tool have a chevron pointer cursor?"

- **Why he could not draw (8).** Two causes. A shape could only start on a face (his screen showed "Start the polygon
  on a face"): now a shape begun on open ground is drawn on the model's ground level and becomes a new object (one
  face; Push/Pull raises it), and the Line tool on open ground draws a loop that becomes a face when it comes back to
  its first point (or Enter, or a double click). And a shape cut into a wall had its edge hidden as if it were the
  wall's own triangulation (`stage.soft`): a face the editor made keeps its edge now. Still not there: a line begun
  inside a face (the Line tool on the model goes from vertices and edges).
- **Ellipse** (C): corner to corner of its box; Ctrl/⌘ a circle. **Arc** (⇧A): its ends, then its bow; with its chord
  it is cut into the face, or a new face on open ground. **Spline** (⇧S): a closed smooth curve through clicked points.
  Both are closed outlines, made the way the shapes are; an open path of loose edges is not built.
- **Push/Pull (6).** Where every face round the one pulled runs along the pull, they stretch and no new walls are made
  (`wallsAlong`, then a vertex move); Ctrl/⌘ still leaves a face behind and makes walls.
- **Sculpt.** The mesh's lines and dots follow the stroke (`sculptShow` moves the marks' points by each vertex's
  shift); every brush about 2.5 times as strong and Strength now to 5; Raise and Lower (straight up and down); each
  brush has Shift + a letter, Q again the next brush, G again the next shape to add, / only this object, 0 home.
- **Options bar**: Sides, Size, Strength, Keep as scrub fields (`ScrubField variant="bar"`).
- **Material tab**: the vehicles window's `LookPanel` (Color / Material / a third tab), given new optional props for
  what is here and not there: `more` (the model's other materials, the starters), `finishes` (a hand-built model's
  finishes in place of the textures), `simple`, `extra` (kind, wear, rooms, a mural's tile, change everywhere, the
  name). `looks.ts toMaterial / fromMaterial` say a landmark material as a surface material and back.
- **Cursors**: the main editor's own for Select, Move, Turn, Stretch, Orbit, Pan, Zoom; the car editor's for vertices
  and for the rectangle, ellipse, polygon and Push/Pull; the Line's pencil alone with its point (3, 21) the hotspot;
  every other tool its own icon by the main editor's maker.

Checked in the pane: a rectangle on open ground by real clicks; ellipse, arc, spline, a line loop through the session;
Push/Pull's stretch on the arch (by a click that missed its target); the mesh's lines shown and moving mid-stroke; the
Look panel drawn with the model's materials. Not checked: scrub fields by hand, the cursors' look, the brushes' new
strength by eye, the Look panel's Color tab and library tiles end to end, Shift keys in the game view (W, A, D, X fly
there, so ⇧A, ⇧D, ⇧X are the camera's).

**A fault of mine:** restarting the `accra-model` server through the pane (`preview_start`) loads the pane's tab
afresh. Kobina was trying the editor in that tab (Alajo Bridge open, a box and a ball added, not saved) and the restart
took his unsaved trial with it. Nothing had been saved and the page was on the scratch data (`?data=mdl`), so no file
was touched. Before a restart: look at the tab (is a model open, is it unsaved) and ask.

### 19 Nov, after: "the way it works in sketchup"; the Material tab's own rows

- Push/Pull as SketchUp's, confirmed by Kobina as the reading of point 6: walls that run along the pull stretch, others
  get new walls, Ctrl/⌘ leaves a face behind; added its double click (a face pulled as far as the last pull went).
  Not built: a push through to the far face cutting a hole.
- The Material tab's rows under the look panel (kind, wear, mirror, rooms, tile, change everywhere, the name) laid out
  as a section of their own (`mdl-look-extra`), the numbers as scrub fields. Typechecked only: Kobina was using the
  pane's tab with unsaved work, so the server was not restarted and the change was not looked at.
- **Corner shaping** (Kobina: "add corner shaping (rounding/fillet, scallop, chamfer) to polygons/triangle/
  rectangles"): `ops.ts shapeCorners`, on the rectangle's and the polygon's outline (a triangle is a polygon of three
  sides); Corners (Sharp, Rounded, Scooped, Cut) and By (metres along each side, half the shorter side at most) in the
  options bar, kept in `tk.corner`, `tk.cornerR`. Seen in the pane after the restart he allowed: a scooped rectangle
  and a rounded one on the ground, a cut triangle; and the Material tab's rows as a section with the Wear scrub field.
  Not checked: the corners on a shape cut into a face, typed sizes with shaped corners.
- **Corners after the shape is drawn** (Kobina: "I should be able to edit the corner shaping value after the shape has
  been drawn"): `Session.lastShape` keeps the shape just drawn (its plain outline, where it was drawn, the document
  before and after); while it is still the last step, a change of Corners or By makes it again with the new corners in
  the same undo step (`reshape`, from `apply`). The bar says "shapes the one just drawn" while that holds. Checked on a
  rectangle on open ground: sharp 2 triangles, rounded 26, cut 6, scooped 26, one undo step throughout. Not built: a
  shape's corners changed after other steps (a shape is not kept as a shape once something else is done).

## 19 Nov 2026, fifth pass: the remesher's own tools as a tab, its preview as a window; the eraser's pass

Kobina: "the remesh is underwhelming. bring the tools from the origin into a tab of its own and the remesh preview into
a modal that can be toggled from options bar when remeshing. it's options at it's top to the options bar too"; and
"let's add a feature where the eraser tool keeps deleting anything it can delete in it's path while shift is held down".

- **Remesh as his page has it.** Copied with cp besides the worker, protocol and core: `viewer.ts` (the original and
  the result under one camera across a divider) and `exporters.ts`. His `main.ts` is bound to his page's HTML, so what
  it does is in `src/editor/model/remesh.ts` (a store `useRemesh`, one worker kept alive, load / run / bake, his default
  count and his choice of quads or triangles by open edges, Apply, the saves).
  - **Remesh tab** (`RemeshTab`, a tab of its own beside Edit; shown when the tool is taken): Model (triangles,
    vertices welded, open edges), Reduce (kind, count with his logarithmic slider and share, Relax, Hard edges), Bake
    (texture size, chart angle, four samples), Remesh / Apply to the model / Preview, Result (faces, triangles drawn,
    vertices, distance from the original, open edges, UV charts, time, the three baked maps), Save (GLB, OBJ, textures).
  - **Options bar** (`RemeshBar`): Remesh, Apply, Preview; with the preview open, his page's toolbar: Compare /
    Original / Remeshed, Textured / Clay / Normals, Wireframe, Baked normals.
  - **Preview** (`RemeshPreview`): a window over the view with his viewer, the divider dragged, the two tags, the
    progress of the bake.
  - What is selected is read in as ONE surface (objects whole, the faces selected, or every object) when the tool is in
    hand and the selection changes; Apply gives each new triangle to the object, with the material, of the old triangle
    nearest it; an object none of the new mesh fell to is left as it was. The old blind `Session.remesh` is gone.
- **Eraser, Shift held**: `eraseSweep`: whatever is under the pointer is erased as it moves (button down or not), every
  4 px, the whole pass one undo step.

Typechecked only. Kobina was working in the pane's tab (44 unsaved steps), so the server was not restarted and none of
this was looked at: the tab, the bar, the preview window, the viewer in a second WebGL context, the saves, Apply over
several objects, and the eraser's pass are all unseen.
- **Merge into flat faces** (Kobina: "merge triangles that form a face into one quad poly to reduce poly count from ctx
  menu"): `ops.ts mergeFlatOps`, `Session.mergeFlat`; in the right-click menu and the Edit tab's Change it. Each run of
  the selection's triangles that joins, lies in one plane and has one material is made again from its outline alone
  (ear clipping over its loops, holes kept); a point along a straight side stays where a triangle outside the run uses
  it, so no crack opens.
- Seen in the pane after the restart he asked for: Merge on a stand (10 triangles into 8: one face had anything to
  gain, the rest held by neighbours' points); the eraser's pass with Shift (60 things, one undo step); the Remesh tab,
  the bar and the preview window with the gate remeshed (2,000 triangles to 397 quads, remesh 178 ms, bake 1.0 s; the
  original left of the divider, the quads right, the model's colours baked). Not tried: Apply from the new flow, the
  saves, the divider by hand, the preview in the game view.
- Remesh's controls moved as Kobina laid them out: the preview's header with no ground or line (over the picture),
  Wireframe and Baked normals in its middle with icons, what is shown and the shading at the foot's middle; in the tab,
  Kind a segmented control, the preview and apply buttons gone; in the bar, Apply to the model a green button and
  Preview a switch. Seen in the pane, with Apply run from the new flow (the gate, 2,000 to 794 triangles, one step).
  His message ended "rem", cut off. The prompt's place under the header was changed after the look and is unseen.
- Kobina: "Compare / Original / Remeshed is broken". With real clicks the three switched views as they should once a
  result was on show; what read as broken was the state with none (before Remesh, and after Apply, which reads the
  model in again): Compare and Remeshed quietly showed the original. They are now off until there is a result, with
  Original lit and the reason in their tooltips and in the prompt. A black preview he had (Remeshed and Normals chosen,
  after an undo) I could not make happen again. Also at his word: the shading as the status bar's three balls; the
  toolbox greyed and its keys held while the preview is open (Esc closes the preview; undo, redo, Save stay).
- The preview's Compare / Original / Remeshed made as tall as the shading's box (30 px, was 36) and, with the tab's
  Kind, given a lit ground that slides to the choice (`SlideSeg`: 0.2 s on its place and width). Measured in the pane:
  both 30 px; the ground at 2 px for Compare, 141 px for Remeshed.
- The Remesh tab as Kobina ordered it: the preview on by default; Kind and Count as his scrub field and a segmented
  control filling its cell (both 30 px tall); the groups Reduce (with a large Remesh button across its foot), Bake and
  Result (folded), Save (open), Model (last). A group that held one section no longer has it: its fields sit in the
  group itself (`gbody`), in the Remesh tab and in the Edit tab's Sculpt, Align and object groups and the Model tab.
  Seen in the pane; the Edit and Model tabs' groups were not looked at after the change.

## 15 Dec 2026: new models, the assets, opacity, the axis lock, the rotation origin

Kobina's six asks (one message): a new model in the studio or in the game; open a model and add it to the assets; add a
model to the assets store; the opacity of an object or of the game behind while drawing; an axis lock for every
transform tool, by Alt/Option-click on a view gizmo ball or Alt/Option + X|Y|Z ("I asked for this feature before, I'm
not sure how to use this, completed or even if it's been done"); a rotation origin moved by a handle in the Turn gizmo
(free, or on one axis with Ctrl/⌘), the rings going with it, a double-click putting it back. Mid-way: "in axis locked
mode, the other handles for the other axes should not be hidden but disabled and grayed out".

What there was before: a lock only for the key-driven moves (Blender's G/R/S or Clay's M/R/S pressed again, then X, Y
or Z; twice the object's own axis; Shift the plane). The gizmo had none. That is still there, and now starts from the
lock set here.

Built:
- **New model** (`src/editor/model/assetModel.ts`, new): Files menu (sculptor Toolbar) and the Assets library's
  buttons: "New model", "New model in the game" (the spot at the middle of the view; the blocks round it isolated, the
  camera flown there: `world.ts` `enterSpot`, `SpotPlacer`), "Open a model file…" / "Open a .glb to edit…" (any .glb;
  its colours, roughness and metalness become the editor's looks; textures are not carried).
- **Assets**: an asset model's Save writes it whole (`writeOverlay`) to the library through the dev server's
  `/__asset` (public/edits/assets/<name>.glb, `assetFiles` in the world edits, kept by the main editor's Save). A new
  model made in the game is placed where it was made (`placeAtOrigin`, its absolute height). Any other model (a
  landmark, a host's) gets "Add to the assets" in the top bar and the Model tab: a copy under a name, the original not
  touched. Library: double-click a card, or a placement's right-click "Edit <name> in the game / alone"; in the game
  the placement is held out of the game's drawing while it is in hand (`holdAsset`). New Asset tab (name, where it
  stands, counts, Save).
- **Opacity**: Objects tab Opacity scrub for the selected objects (or the active one), a % badge on faded rows,
  "Solid" to undo all; row menu and the picture's right-click have an Opacity submenu. In the game, the status bar's
  "Game" scrub fades the game toward the backdrop (a full-screen veil before the depth clear) and draws the model's
  hidden parts over it (`echoMaterial`), so what is inside or under the game's buildings shows.
- **Axis lock**: Alt/Option + X|Y|Z or Alt/Option-click on a view gizmo ball (ringed when on; the view gizmo is shown in
  the game too); "Lock X Y Z" buttons in the options of Move, Turn, Stretch and Line. Under a lock the gizmo keeps every
  handle in sight; the others are grey and a press on them goes through to the view (`stage.ts` `lockGrey`, after three's
  own updateMatrixWorld: grey materials once a handle material, pick shapes off). The keys' moves and the Line pen keep
  to it too.
- **Rotation origin**: a dot in the Turn gizmo; drag it (free, on the plane facing the camera; on the lock's axis; with
  Ctrl/⌘ on the axis nearest the drag), the rings go with it and turns go round it; double-click or "Origin: reset"
  in the options puts it back; a new selection starts from its middle.
- Fixes met on the way: a new, empty model has a floor grid and a 10 m view; the studio's framing also checks the box's
  eight corners (a cube seen from its corner overran the view at the sphere's three quarters); "1 object".

Checked in the pane (accra-model :5291, 1280x800, sounds off): New model (studio) and in the game; box added; Alt+X /
Alt+Y and Alt-click on the Y ball; grey handles on Move, Turn and Stretch, a press on a grey arrow does not move the
box, colours back when unlocked; origin dragged free (3.09 m), Ctrl-dragged on Y, turn about it, double-click reset;
object opacity 55% / 40% (grid seen through); Game 0% / 60% / 100% (a box sunk under a roof shows at 60%, hidden at
100%); Save of a new model in the game (file 1,764 bytes, one box, placed at the spot with its absolute height, the
game's instance found there); library card double-click opens it; a .glb opened from file (unsaved, colour kept);
Jamestown Lighthouse "Add to the assets" as "zz test lighthouse" (3 objects, 9 looks, 0.11 MB; the landmark's files
unchanged). Test files deleted afterwards; world.json not saved.

Not checked: opening a placed asset "in the game" from its right-click (the held placement then let go); switching an
asset model between studio and game; Opacity from the row and picture menus; the Line pen under a lock; Blender-key
moves under a lock; a re-saved asset's placements (they show the change only after a reload: the drawer keeps a model
by id); instanced objects are not drawn over the faded game; faded objects are still picked (Lock, ⇧⌘L, clicks
through). No look-check ring: these are editor drawings, seen in the studio and the game only as above.

```
Perf: model editor features (opacity, game fade, axis lock, rotation origin, assets)
Scales with: the open model's objects (editor only); nothing in the shipped build (__EDITOR__) or with no model open
Frame: not measured (one measurement queue; editor-only work). Game fade adds one full-screen veil and one draw a
  model object while it is under 100%; a faded object's material is one clone per 5% step (one program variant)
Per preset: no Quality field: editor only, never in the game's frame
Bench flight: not run (editor only)
```

TypeScript left in what this touched: `glb.ts` reader and writer (byte packing: could be Rust, not ported in this pass:
a follow-up), `assetModel.ts` reading a GLB's JSON chunk (JSON.parse is the browser's), `docBox` and `stage.bounds`
(vertex loops: could be Rust with the model's mesh in wasm), the studio's corner check (eight projections through
three's camera: glue), `lockGrey` and the origin handle (three.js objects and DOM: must stay TS).

### 15 Dec 2026, later: the GLB reader and writer in Rust (wasm/accra-model)

The TypeScript left from the work above, `glb.ts`, is ported under the Rust rule. A new crate, `wasm/accra-model`
(`npm run wasm -- model` → `src/wasm/model`, 41 KB), holds what loops:
- the nodes' world matrices: one call for the whole tree (`worlds`);
- each object's vertices set in the model's frame, the normals in bytes, the colours, slots, texture coordinates
  through their box, and the triangles (`GlbFile.object`);
- the overlay's primitives: vertices welded, set back in the node's own axes, index lists and instances shared by
  their bytes, the binary chunk and the file (`Overlay`).

`glb.ts` keeps the engine's JSON.parse and JSON.stringify. The file's bytes are the engine's number printing, so the
JSON stays JS. It also keeps the checks on each accessor (in the same words), the names, and the materials made from
them. `readModelTs` and `writeOverlayTs` are the TypeScript as it was. It runs until the module loads, if the module
fails to load, and with `?glb=ts`. The editor starts loading the module when `glb.ts` is imported, and every async open
and save waits for it.

Proof (`node tools/models/glbrs.mjs`): Rust and TypeScript are the same to the bit on all 79 models, each as it is,
turned, and turned and scaled unevenly (a sheared world). The comparison covers:
- the read: every array's bytes and every number;
- the written file: all objects, every other one, the largest moved, none;
- each written file read back again.

It also covers files and objects made for what the models never have:
- Uint8 and Uint32 indices, primitives without indices, points and lines;
- NaN positions and normals, and a zero normal;
- a zero scale, which both refuse to write with the same words;
- a 72,000-vertex primitive written as Uint32;
- texture coordinates on some primitives of an object only, and instances;
- a world with no inverse, and an index past its vertices: both throw the same words.

Changing one float by 1e-6 changes the file, so the comparison can fail. `glbcheck.mjs`, which now runs Rust by default
(`--ts` for the old path), passes all 79 models against the game's own reader. In the editor page (:5291), Rust loads,
reading and writing three landmarks gives the same bytes both ways, the stadium opens (14 objects, 105,351 triangles),
and `?glb=ts` gives the TypeScript.

Bench (`glbrs.mjs --bench`: Node 26, median of 7 after a warm-up, niced, load about 2; the 237 files are the 79 models
in their three forms):

| | TypeScript | Rust | |
|---|---|---|---|
| read, every file | 206.9 ms | 172.7 ms | 1.20x |
| write, every file | 240.0 ms | 136.1 ms | 1.76x |
| read, the largest (3.7 MB) | 8.3 ms | 3.5 ms | 2.40x |
| write, the largest | 5.9 ms | 3.2 ms | 1.87x |

Rust is faster in every row, so the TypeScript is kept only for the A/B. The read over every file gains least: the
JSON parse is the same both ways, and the file is copied into the module and the arrays copied out.

TypeScript left in `glb.ts`, and why: JSON.parse and JSON.stringify (the engine's; the file's bytes are its number
printing); the per-accessor checks and the node walk (they read the parsed JSON's objects); the names, `nameColour` and
`materialOf` (string handling into the JSON; `materialOf`'s sRGB pow is V8's, and Rust's libm pow could differ in the
last bit and change the file). The vertex-free `materialsOf` in assetModel.ts is also left, for the same reason.

Perf: editor only (the model editor's open and save); nothing in the game or the shipped build changes. No Quality
field, and no game bench (one measurement queue).
