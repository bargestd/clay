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
