# The editor's new frame (26 Dec 2026)

Kobina approved the drawing (`docs/research/surfaces-editor/page/editor.html`) and asked for it in the real editor. It is
the editor only (`__EDITOR__`): nothing of it is in the shipped game, and it does no work per frame.

## What is where

- `src/editor/frame/`: `TopBar` (Clay menu, documents, undo, Save, Play), `Toolbox` (tools, camera), `DockSide` (the dock's
  panels, its rail, the list's pane) on the model in `dock.ts`, `dockDrag.ts`, `Wide` (Assets and Sounds as a window or a
  bottom pane), `Settings`, `keys.ts` (the keymap), `Find`, `DebugSearch`, `SoundDebug`, `frame.css`.
- `src/editor/ui/dockFloat.tsx`: tabs in windows of their own, on the same model.
- `src/editor/modules/soundDomes.ts`: how far each sound carries, over the city (Debug, Sound, or Shift+L).
- Gone: Clay's toolbar, left rail, dock groups and floor strip; the Roads tab (now the options bar, Debug and a road's
  Properties); the Buildings tab (now in Assets).

## Found while testing

- **Hiding a parent.** Lock reaches everything inside, on all 77 parents. Hide does too, but the rows inside Sky, Sea, City
  and Street life did not show it, so it looked as if nothing had happened. A row now dims when anything it is in is hidden.
- What Assets holds is drawn through a portal, so its window did not hear a card being clicked and stayed over the city.

## Checks

All passed: `tools/editor/dockcheck.mjs` (rewritten, about 15 s); `toolscheck` groups, clear, keys, scrollsel, avail;
`powercheck` keys, tips; `reloadcheck` flyout, seg; `selectcheck`. Seen at 1024, 1280, 1512 and 1920 px wide, on Low.
Changed but not run: `reloadcheck` reload, `editprof`, and `toolscheck`'s road-panel step. No frame time was measured.

## The other editors (later the same day)

Kobina: "are you even done with the new UI migration?" The frame had only the city. Now every editor is a document in it:

- `src/editor/frame/docs.ts` (which are open, which is in front) and `DocShell.tsx` / `docs.css` (the frame round one: options
  bar, list, toolbox, dock, status bar). The dock's model takes a kit, so each document has panels of its own.
- Models (`model/ModelEditor.tsx`), Adam (`human/HumanWindow.tsx`, his window only: nothing of how he is made or looks),
  vehicles, street people, blocks, graphs. Open them from +, or from where they opened before. Unsaved work asks on closing.
- Graphs also stay in the dock. There is one canvas: what is not saved goes with it between the tab and the dock.
- Sounds: a white listener ball over the city to drag (Debug, Sound), hear from the camera or from it, mute, only this one.
- His hair editor is drawn smaller where it is narrower than 1,240 px: its panels lay over each other.

Found while testing: the graph's unsaved change was lost on its way to the dock; Assets stayed open behind a new document and
ate its keys; Adam's own page had none of the frame's icons; the surf page showed the options bar unstyled.
**`tools/human/editor_shots.mjs` pressed Save for real**: since Adam lives in Clay that wrote its two made-up characters into
`public/edits/world.json`. Taken out again (the file is as committed), and the check now keeps what is saved to itself.

Checks, all passed: dockcheck, reloadcheck, modelcheck, vehcheck, vehedit, vehtopo, vehshapes, blockmenucheck, selectcheck,
toolscheck, powercheck, carscheck; Adam's expr_ui, head_shots, editor_shots. Seen on Low at 1024 to 1920 px. Not run:
the wardrobe's `i_flows`, `partsheet`. Save & pack of the vehicles was not pressed. No frame time was measured (editor only).
