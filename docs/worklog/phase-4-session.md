# Phase 4 session (20 Nov 2026)

Adam, Phase 4 of `docs/adam/PLAN.md` (the editor MVP). It followed Phase 3 under the standing instruction
to chain phases. Clay was read only and never built, run or benchmarked. No dependency was added: React, zustand,
three and lucide come from Clay's `node_modules` through the link, as before. Phase 4b (the face library) was not
touched: every step of it still waits for Kobina's go-ahead. Proof at the end.

## Built

- **The live drag** (ADR-0001, amended):
  - the core bakes a parameter's slopes (`api.rs live`): the DNA a step up and a step down, positions and normals;
  - the worker answers a `live` request with the bake and the four slopes;
  - the stage carries them as vertex attributes, and two uniforms carry the drag, in one program;
  - a new live set is asked for once the drag is half a step from the one on show (the latest wins);
  - the release writes one undo step and bakes exactly.
- **The window** (`src/editor/human/HumanWindow.tsx`, `human.css`), in the frame of Clay's model editor
  (`ModelEditor.tsx`, `model.css`: `mdl-v2`), at Kobina's word mid-phase (ADR-0005 amended, `ui-spec.md` §1):
  - the top bar: the character and its row id; Save; undo and redo with their lists (Clay's `UndoRedo`); the tool's
    options (Parameters: find a parameter, Changed only, the pins' count; Measurements: units, Solve; Presets: find);
    the camera's tools (orbit, pan), Frame, Home, the framings (keys 1 to 5) and the lens (35 to 100 mm); help, close;
  - the model editor's tab groups: a rail of tabs at each edge, a top and a bottom group per column, the columns'
    widths and shares dragged, a tab dragged to another group, the layout kept per browser. Left: **Characters** (the
    model editor's object rows; Ctrl/⌘ toggles, Shift picks a run, a double click renames; New, Duplicate, Remove)
    over **Presets**. Right: **Body** (the tool's properties, a Clay `<Panel>`) over **Character** (name, row, where it
    is kept, the bake's stature and face distance, the validator's notes, the pins with unpin, Duplicate, Reset the
    body);
  - the view: the view gizmo at its top right (Clay's `ViewGizmo` over the stage's camera: an axis click looks along
    it, a drag turns), and the toolbox at its foot: Presets; Blend (off until there are body presets), Parameters (P),
    Measurements (M); the later modes, off, each naming the phase that brings it;
  - the status bar: Studio or In the game (the game's sun over Accra at an hour); triangles, characters, the bake, the
    live set, drag to pixel, the history, "not saved"; the bake's message; the tool's hint; Mesh (W) and the look's
    balls (skin, clay);
  - help (?): the keys and gestures, in the model editor's help sheet;
  - keys: Esc (closes the help, or asks to save if the characters changed), Tab and Shift+Tab, P, M, 1 to 5, F, Home,
    W, O and H, ← →, L + drag turns the light; Ctrl/⌘ Z, Y and S go through to Clay.
- **Body › Parameters:** the six macros (height in cm, from the bake's stature), the 72 proportion controls in seven
  sections and the 33 regional ones in four, each with its own range. Every row is a `paramField`:
  - Clay's scrub field;
  - reset;
  - a pin, written to the DNA's `pins` (the schema keeps 32).
- **Body › Measurements:** the eleven measurements in cm or inches. Typing or dragging one pins it and solves the body
  to every pin (the worker's Levenberg–Marquardt). ↺ lets a pin go, and the solve's result is shown.
- **Presets:** a grid of the pack's 16 faces, each drawn on the character's body by a second small stage. A click
  starts the face from that preset. They are placeholders made from random face controls until the face library
  exists.
- **The state** (`model.ts`):
  - the characters live in one editor row, `humans` (id → the DNA's canonical JSON), as Clay's Faces row keeps the
    faces, so Clay's history undoes them and Clay's Save writes them;
  - a new character is a draft until its first change;
  - the window follows the row, so an undo shows at once.
- **The stage** (`stage.ts`, HumanStage):
  - the body in skin or clay, with its mesh over it or not;
  - its shadow on the floor and on itself, the shadow pass moving with a drag as the picture does;
  - studio lights, or the sun and sky by the hour;
  - framings fitted to the room between the panels, with the camera's view offset to centre that room;
  - orbit, pan, and zoom toward the pointer; a look along an axis for the gizmo;
  - it draws only when something moved.
- **In Clay's editor** (`clay.tsx`, imported first by `apps/sandbox/street.ts`), through Clay's own hooks at run time,
  with no Clay file changed:
  - `registerAccra` gives the `humans` row under Street life, its pane, and its save into `settings.humans`;
  - `addAssetSection` adds "Open Adam" in Assets;
  - the window is its own React root on `<body>`, shown while editing, with the game held still under it
    (`useHoldGame`);
  - Clay's `streetlife` icon is a car, so a standing person is registered as `chm.human`.
- **The save overlay** (`tools/sandbox-server.mjs`):
  - a POST of the world edits keeps `settings.humans` alone, in `data/edits/world.overlay.json`;
  - the world edits are served as Clay's live file with the overlay laid over it;
  - the city edits' POST is answered and not kept;
  - the overlay is kept in git (`.gitignore`), as Clay keeps its `world.json`.
- **The window on its own page** (`apps/sandbox/human.html`), for checks and shots:
  - Clay's editor store, with the undo, redo and save keys given there;
  - a stand-in for Clay's host, which Clay's editor modules reach for.
- **The acceptance** (`npm run shots:editor`, `tools/human/editor_shots.mjs`), all in a real browser:
  - a 60-move drag with Playwright's mouse, matched move by move to the frames;
  - undo and redo;
  - a pinned waist;
  - Ctrl+S and the file read back;
  - Clay's editor path against the stand-in host;
  - the shots.

  The overlay as it was before is put back afterwards.

## Numbers

| Check | Result |
|---|---|
| Drag to pixel (Weight, 60 moves, dev build, the final window) | every move that changed the value drawn in the **next frame**: 54 of 54. Event to draw p50 13.1 ms, p95 15.9 ms, max 34.0 ms. Uniform to draw 7.8 ms on average. No long task |
| The move's handler (React included) | p50 6.7 ms, max 18.8 ms (8 to 13 ms before the window's subscriptions were narrowed) |
| A live set in the worker | 3.6 to 4.5 ms (three bakes), 0.7 MB |
| A bake in the worker | 1.2 to 2.8 ms |
| Undo, redo | weight 0.36 → 0.50 → 0.36 |
| Measurements | waist pinned 6 cm in: 66.78 → 60.80 cm (asked 60.78); converged, worst 0.0002 % |
| Save | `data/edits/world.overlay.json`: `{v, settings: {humans}}`, two characters, 2,009 B. Served back over Clay's settings (cars, sea, sky, hero) |
| Clay's editor path (stand-in host) | seed gives the `humans` row under `life`; save writes the store's two characters; `openAdam()` shows the window and holds the game (`Adam:true`), and closing lets go |
| `cargo test --locked --release` | 49 passed (20 unit, 6 API, 8 bake, 1 fuzz, 5 measure, 5 pose, 4 rig) |
| `npm run typecheck` | clean |
| wasm | 329.1 KB (325.7 after Phase 3) |

Shots, in `docs/adam/phase-4/`:

- `body-parameters.png`: a new character;
- `body-after-drag.png`;
- `framing-face.png`;
- `lighting-game.png`;
- `look-topo-feet.png`: clay with its mesh, the feet;
- `gizmo-side.png`: the gizmo's look from their left;
- `body-measurements.png`: the pinned waist;
- `presets.png`;
- `help.png`;
- `saved.png`;
- `acceptance.json`: the numbers above.

## Decisions

- **The live set is the parameter's slopes, not 64 target layers** (ADR-0001's amendment): exact for a control, a
  1 mm secant for a macro, at 0.7 MB.
- **The characters are an editor row**, like Clay's Faces. Clay's undo, dirty flag and Save then work unchanged.
- **The window is not added to Clay's boot.** It is a root of its own, so no Clay file needs changing.
- **The window is in the model editor's frame**, not the People window's (Kobina). Its rail, columns and toolbox are
  Adam's own code with the model editor's classes, since the model editor doesn't export them; `check-clay` now
  follows `ModelEditor.tsx` and `model.css`. At Phase 12 the frame's pieces are what to propose exporting.
- **The body takes its own shadow** (armpits, ears), with a shadow pass that moves with a drag.
- **Height is shown in cm**, from the last bake's stature and MakeHuman's z-score factor. It is exact after each
  bake.

## Open

- **The window inside Clay's editor has not been driven.** Clay's game is not run here, so the path was checked
  against a stand-in host instead (seed, save, the window opened, the game held). Kobina can see it with `npm run dev`
  → the street page → the editor (T) → Assets › Adam.
- **The presets are 16 placeholders.** The face library (Phase 4b) replaces them, on Kobina's go-ahead per step.
- **Not in Phase 4's checklist, so not built yet:**
  - the top bar's Randomise, Bake and A/B compare;
  - the measurement tape guides drawn on the body;
  - Body's Blend (it waits for body presets);
  - batch actions on a multi-selection.
- **Drag timings are from the dev build** (React's development mode). The production build is faster.
- `apps/sandbox/rig.ts` keeps its own worker client; `src/human/client.ts` could replace it.

## Mistakes and fixes on the way

- **The skin was faceted, and the first diagnosis was wrong.** The bake's normals were right (0.992 against normals
  recomputed from the mesh), and turning the body's own shadow off seemed to cure it, so that was taken as the cause.
  It came back in the new frame on the first character only, and stayed with recomputed normals and with the
  environment's units checked. The cause: the stage drew the body once with its constructor's empty geometry, which
  has no normals, so three made the skin's program flat-shaded and kept it for the real geometry. Fix: the materials'
  programs are made again when the topology is set, and the body is drawn only once it has a bake. The body's own
  shadow is back on.
- **The presets' pictures were blank.** The small stage's canvas is made at 160 px, so the renderer already had that
  size and the stage never took it: the face was framed for a 1 × 1 room, the camera inside the head. The stage now
  compares its own size.
- **New, Duplicate and Remove left the old character picked** in the list. A character selected from outside the
  picked rows is now picked alone.
- **The gizmo's look during a framing's ease** turned from the view half way through it. It turns from where the
  ease is going.
- **`PCFSoftShadowMap`** is gone from three 0.186, which warned on every stage: the stages ask for PCF.
- **The framings fit the whole canvas**, under the panels: the feet stood at the edges. The stage now takes the room
  the panels and bars leave, as the People window's stage does.
- **The 14 tabs ran under the characters panel**, hiding Presets. They now wrap inside the room and are narrower.
- **A live set at every move** sent 0.7 MB a move, and the whole window re-rendered on each one (8 to 13 ms a move).
  Two fixes:
  - a new set only every half step;
  - the shell, the status line, the panel and the list each subscribe to their own fields.
- **The first latency check counted moves inside the slider's drag threshold** as late. They change nothing; only the
  moves that change the value are counted now.
- **The standalone page threw "editor: no host"**: Clay's `draw.ts` follows the store's selection. The page now
  installs a stand-in host first.
- **Clay's panel turns `tip` and `info` notes into icons.** The solve's result and the warnings are inline notes.
- **The game's light under Accra's high sun left the body's front black.** The room's environment now stands in for
  the sky's bounce, dimmer.

## Clay untouched

Nothing of this session was written to Clay. Clay changed under its owner while the session ran, and that is
recorded here, not undone:

- Clay's HEAD: `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- `node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`: differs only by four new untracked
  files, Clay's own work:
  - `src/editor/ui/CompactTabbedView.tsx`, `src/editor/ui/compactTabbedView.css`;
  - `src/editor/ui/demo/compact-tabs.html`, `src/editor/ui/demo/compactTabsDemo.tsx`.

  They were written at 04:47:08 to 04:48:29 and are headed "Kobina, 20 Nov 2026". This session's last browser run had
  ended at 04:47, and none of its writes went to Clay.
- `find ../accra-above-1-files -newer <session start marker>` (outside `.git`): those files and their folders, and
  `node_modules/.vite-temp`, an empty folder touched at 04:48:40. That folder is where Vite puts a bundled config
  while it starts. This session's Vite runs load the config natively (`configLoader: 'native'`), which writes nothing
  there, and none was running at 04:48:40.
- `npm run check-clay`: ok. It now follows `ModelEditor.tsx` and `model.css`, and recorded them in `clay-pin.json`.
