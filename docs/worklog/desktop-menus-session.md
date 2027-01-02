# The desktop apps' menus, and the trackpad's feedback (2 Jan 2027)

Kobina: "extend the mac app menu in menu bar and other menu bar items (including edit and view) with clay menu items and also sync them. with a
similar strategy for windows as well. on mac os the slider and some tools should get the haptic feedback from the trackpad".

## Menus: one source

- **What is in them is the editor's own rows** (`src/editor/frame/menus.ts`, taken out of `TopBar.tsx`; the tools from `Toolbox.tsx`, Play's from
  `Play.tsx`): the menus inside the editor draw from it, and `src/editor/frame/appMenu.ts` hands the same rows to the app. Names, keys, ticks and
  greys have no second list.
- **Where they go is `apps/desktop/menu.json`**, for both apps: `mac`, and `other` for Windows (no app menu: Settings and Exit in File, About and
  updates in Help).
- The page sends the rows only when something in them is other (looked at 150 ms after a press or a click; making them takes 0.08 ms).
  `electron/menu.mjs` and `tauri/src/menu.rs` change ticks and greys in place, and make the bar again only when its rows are others.
- **Keys.** A Mac's menu takes a key before the page does, also while one types: only keys with ⌘ are real keys there, and a tool's letter stands
  in its name ("Move (M)"). A press with ⌘ goes to the page first, and to the menu only when the page left it: `keepMenu` sees to it that one the
  page has had is not done twice. On Windows keys are only written, and stay the page's.
- **Undo and redo while one types are the text's own.** The editor used to take them, and undid the world instead (`bootstrap.ts`).
- Tauri has no list of projects opened last and no developer tools row: those two are Electron's alone.

## Feedback: one place

- `src/platform/haptics.ts`. `feelPage()` hears the whole page, so what is added later has it too: a slider's ends, its middle, the value it was
  picked up at, `data-home`, and its steps (where there are more than 20, round marks as on a ruler); a switch or check box turned over; a field
  pressed into; a row, tab or card dragged by the browser's own drag (picked up, each place that would take it, let go). Nothing done by the keys.
- What sizes something by dragging holds its size with `feelSize(from, lo, hi, first)`: felt at the smallest, the largest and its first size.
- What cannot be done is two short taps (`feelNo`; in the editor `refuse(why)`, `src/editor/refuse.ts`, which also says why): a locked thing,
  a tool that is not to be had, a greyed button, a drop or a wire that is not taken. Graph wires are heard in `feelPage`, for every graph.
- A thing carried into the view is taken only where there is something to stand on (before, the sky said yes and nothing was placed). And the
  Assets window, unseen while one carries, still caught what was carried: nothing could be let go in the view from it. Put right.
  Check: `node tools/editor/feltcheck.mjs` (`felt` in `npm run check`), half a minute.
- What drags with the pointer itself says so: the dock's tabs and windows (`dockDrag.ts`), the groups in Properties (`Panel.tsx`).
- Snapping: the turn ring, drawn outlines, a building's corners, the model and car editors' points, Adam's age stages.
- On a Mac it is `NSHapticFeedbackManager` through our own Rust (`apps/desktop/haptics/src/tap.rs`, one file for both apps: a Node addon of no
  dependencies for Electron, a command for Tauri), so `macos-haptics` was not added. `web-haptics` is fetched only where a finger touches the
  screen; it has no way to a Mac's trackpad. In a browser on a Mac there is none to be had.
- The switch is in Settings, and only where there is something to feel.

## Checks

Two of `npm run check` fail with and without this change: `merge` (every edit undone) and `blank-tools` (never ends, 240 s).

`node apps/desktop/menucheck.mjs` on the packed apps (`--dev`: as they stand in the folder). Tauri's bar is read from AppKit itself, and keys are
pressed as the system hands them over. TypeScript left: menus and events of the page, which wasm cannot reach.

**Not tried: Windows** (only its layout, made on a Mac), **and how the taps feel**, which takes a finger on a trackpad.
