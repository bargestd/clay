# Clay: the editor, documented

Every part of the editor's interface as it stood on 26 December 2026, after the move to the one frame.
Its look was then rebuilt to the design: chapter 8 says how it looks, chapter 9 what still differs.

| Chapter | What is in it |
|---|---|
| [1. The frame](01-frame.md) | The screen, top bar, menus, tabs, toolbox, list, dock, Assets, Sounds, settings, every key, status bar, Debug, mouse, right-click menus |
| [2. Tools](02-tools.md) | Every tool in the toolbox: what it is for, how to use it, its options; drawing lines and areas; nodes |
| [3. Properties](03-properties.md) | Every control in the dock, for every kind of thing in the city |
| [4. Models](04-models.md) | The model editor |
| [5. Adam](05-adam.md) | The people maker |
| [6. Vehicles, people, graphs, blocks](06-vehicles-people-graphs-blocks.md) | The four other tabs |
| [7. What is wrong or missing](07-found.md) | Faults met while writing this, worst first. None is fixed yet |
| [8. The visual language](08-visual-style.md) | **The approved design's look**: every colour, text size, measure, icon rule, part and state, with pictures |
| [9. How the game's editor looks today](09-game-editor-today.md) | What still differs from the design, and how it looked before |
| [10. The engine's windows](10-engine-windows.md) | Tables, Panels, Errors, trigger areas, play from here, watching a graph |
| [11. The regions](11-regions.md) | **The name of every part of the screen**, and how a window turns each on |

## In one minute

1. **T** opens Clay. Orbit with a drag, pan with a right-drag, zoom with the wheel. **/** flies to a place by name.
2. Click something to pick it. **Ctrl/⌘-click** adds or takes out. Its settings are in **Properties**, on the right.
3. **M** moves, **R** turns, **S** stretches, **⌘D** copies, **Del** deletes.
4. To make something, take a tool from the strip at the top left, or press **⌘K** and type its name.
5. A line or an area: click its points, then **Enter**. **Esc** drops it.
6. **⌘Z** undoes. **⌘S** saves. What is not saved is kept in the browser, and offered back after a crash.
7. **T** closes Clay and leaves you flying; **▶ Play** puts you on foot.

## Which editor for what

| To change | Go to |
|---|---|
| Something in the city: a wall, a lake, a road, a light, the sky | The City tab: pick it, then Properties |
| The shape of a model | ＋ ▸ Open a model file, or right-click it ▸ Edit |
| How a person looks, dresses or moves | ＋ ▸ People (Adam) |
| The street people's older faces, hair and outfits | ＋ ▸ People library |
| A car, bus or bike | ＋ ▸ Vehicles |
| What the game does when something happens | ＋ ▸ Graphs |
| Prices, speeds and other values in rows and columns | ＋ ▸ Tables |
| A menu or a read-out over the game | ＋ ▸ Panels |
| Which part of the city is open for editing | **G**, City blocks |

## The editor on its own

`/playground/editor.html` on the dev server opens this editor on an empty floor: no map, no buildings, up in about a second. Everything
in the UI works; what a tool places shows only if it comes from Assets, and the rest shows as its row, nodes and lines. Save keeps
nothing there. The page reloads for the editor's own files, not for the game's. Checked by `tools/editor/blankcheck.mjs`.

## How it was checked

The chapters were written from the code. The frame and the tools were then checked in the running editor, on Low, Medium and High: the
menus, trays, dock tabs, settings pages, Debug groups, the tools that are greyed, tool keys, the right-click menus, placing a light,
drawing a drain, and undo. **Chapters 3 to 6 were not walked through control by control on screen**; only the faults marked
"seen" in chapter 7 were tried. If a label there differs from what you see, the screen is right.

Chapter 8 was read, measured and photographed from the design, `docs/research/surfaces-editor/page/editor.html`; chapter 9 from the
running editor. Chapters 1 to 7 describe the running editor, not the design. The pictures (`img/`) stay on Kobina's Mac, out of git.

Not built yet, so not here: the material library, and the paint and UV tools drawn in
[the research page](../research/surfaces-editor/README.md).
