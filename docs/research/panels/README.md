# On-screen panels

The research: [panels.md](panels.md) (2 Jan 2027, engines, large games, twelve real screens). Its first stage was built the same day.
Try it: `/playground/panels.html`; the window on the same files: `/playground/editor.html?panels=samples`. How it is used: [kit.md, section 8](../../game/kit.md).

## Found

- Panels had no lists, no states, no looks of their own, no sums and one action per button. The mall's till had six hand-made buttons for that reason.
- Unreal, Unity and Godot agree on: pins outside and flow inside; part, then named style, then theme; states that keep only what differs; lists that make only what is seen; nothing
  asked about every frame.

## Decided

- **Still JSON, drawn as page elements.** Old files open as they were: the 12 panels of before are the same to the pixel at two sizes (`tools/panelcheck.mjs --only=old`).
- **Formulas are read once into a small tree**, never run as JavaScript. A changed value wakes only what reads it.
- **A panel never changes the game's money.** It asks; the game answers.
- **Money has no sign of its own.** Ways of writing a number, colours, styles, moves and pieces are made, named and deleted by whoever makes the game. Accra's ₵ is in Accra's `theme.json`.
- **Long lists are chosen and sorted in Rust** (`wasm/clay-panel`), from 200 rows: 286 to 98 µs at 2,000 rows. At 20 rows TypeScript is as fast and stays; sorting by a name stays
  TypeScript too, for the browser's own order of letters.
- **No Quality field**: the cost is the panel's own and under 0.01 ms when nothing changes, on every preset.

## Open

- Not built from the research: a timeline for motion, parts that follow something in the world, the map, meter and live model as parts, dragging by the player, slots in pieces, making a graph
  from rules, key prompts made by themselves, a contrast warning in the editor, text at 200%, a high contrast set of colours.
- Scripts (`src/script`) do not reach panels; graphs and the engine's own code do.
- A game exported from Clay carries the engine's three menus alone (`src/player/menu.ts`), not panels made in the window.
- Pieces and prefabs each keep "only what differs" in a way of their own; the research wanted one way for both.
- The train's ticket panel (`src/rail/play.ts`) still fills hand-made rows, as the till did.
