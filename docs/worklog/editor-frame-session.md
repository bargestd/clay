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

## Properties, the list and the options bar to the design (the same day)

Kobina: "Properties, the list and the options bar first; menus, windows and other tabs later". The look is chapter 8 of
`docs/editor`; what is left is the table in chapter 9.

- `frame/props.css` holds the look, scoped to `.fr-props` (the Inspector), `.hierarchy` and `.fr-opts`, so the other tabs keep
  theirs until their turn: put `fr-props` on a pane to bring it over.
- `frame/Picked.tsx`: icon, name, folder, Open, and frame, alone, hide, lock. A band named after the thing picked draws no head
  (`PaneName`), and every number in Properties is a scrub field (`AllFields`), every tick a switch.
- `frame/ListHead.tsx`: the count and the list's menu. The search is at the top; what is done to the picked is along the foot.
- `frame/BarFields.tsx`: X, Y and Z with the letter inside; the pane's first three choices or numbers; one line always, the rest
  behind "…". Its number field drags from where the value is: the scrub field takes the value under the pointer, and at 62 px wide
  12 px of a drag made an 8 m building 84 m.
- A drag in Position, Rotation or Scale is now one undo step (each keystroke was one before).
- Inter is still not loaded: it has to be downloaded.

Checks, all passed: dockcheck; toolscheck groups, clear, keys, scrollsel, avail; powercheck, all six parts; selectcheck;
reloadcheck flyout, seg; `check.mjs` editor; vehcheck; carscheck; modelcheck (its first argument is the output folder, and it needs a server that
starts with it: `tools/vite.model.config.ts` on :5391, warm). Not run: reloadcheck resume and reload. Seen on Medium.

## The rest to the design (the same day)

Kobina: "do the rest. one after the other". Menus, windows, the other dock tabs, the other editors.

- `frame/menus.css`: every menu, the history lists, Debug, hover names. `frame/docparts.css`: the documents (chips, list search, rows, tiles,
  graph cards, switches); `frame/browse.css`: Assets, Sounds, Settings.
- `frame/Browser.tsx` + `browse.ts`: Assets and Sounds as categories, cards and the picked one. **A click picks; the button, a double-click or
  Enter places** (one click placed before). `frame/Sounds.tsx`: hear, see and place. Plants, buildings and assets give lists of items
  (`useItems`) in place of sections; `ui/AssetCard.tsx` is gone, nothing used it.
- `DocShell`: `chips` over the view, `list.find` for a search (`frame/listFind.ts`: `useKeeps`), the count beside the title. The chips move aside
  when the toolbox folds into two or three columns.
- Adam: only his window's look. Framing, lens and level stayed in the options bar (his age ruler needs the room over the view); the light is in the
  status bar.
- Checks changed to the new ways in: `check.mjs` (plant, layers, layermenu, blocks), `toolscheck.mjs` (panel), `vehcheck`, `carscheck`.

Checks, all passed: dockcheck; toolscheck panel, history, clear, groups; check.mjs editor, plant, layers, layermenu, statusbar, assets, sound, text, sky, block,
blocks, debug; selectcheck; reloadcheck flyout, seg, resume, reload; vehcheck; vehedit (picks, views, tools); carscheck; powercheck, all six;
modelcheck; Adam's editor_shots (its own server start fails on this Node: run with `vite --config tools/vite.human.config.ts` and `--base`; its old pictures
put back). Seen at 1600 x 920 on Medium and 1100 x 720 on Low. Not run: check.mjs road, sculpt, lines and the like (tools whose working did not change), Save & pack,
Adam's wardrobe `i_flows`.

## Inter, and the windows left over (the same day)

Kobina: "download the Inter font and use it and then continue with the rest of the UI".

- Inter 6.0.0 (npm `@fontsource-variable/inter`, OFL): two files, 128 KB, `frame/fonts/`, `frame/font.css`. Buttons, fields, codes and keys inherit it;
  the vendored number slider is told from outside. In the editor's own folder, so the shipped game has none of it.
- `frame/windows.css`, one sheet for every window that asks or tells and every list that opens: help, add, new, save, Copyright, node search, Fly to,
  pick-lists, the list's filter, Adam's Wet and Dirt, Inspect's bar, a graph's JSON.
- Broken, now right: New character was squeezed into the list's column (it is put over the whole editor now); the graph's JSON began under the toolbox and
  chips; in Blocks a long line of changes lay over the block's name; Debug's search ring was cut.
- The emoji locks and ruler are line icons (`.lk`, `padlock` in `ui/BlockMap.tsx`).
- Kept: the picked wardrobe layer's orange outline (Kobina's, 25 Nov); orange ticks (the design's).
- Checks, all passed on Medium: dockcheck; toolscheck panel, history, clear, groups; check.mjs editor, plant, layers, layermenu, statusbar, debug, assets, sound,
  text, search, sky, block, blocks (**blocks needs `editor` in the same `--steps`**); vehcheck; reloadcheck, all four; selectcheck; blockmenucheck; carscheck;
  modelcheck (hung once with its browser's graphics process dead: run it with a time limit). Seen at 1600 x 920 on Medium and 1100 x 720 on Low. Not run: Adam's editor_shots, powercheck, vehedit; no frame time measured.

## The toolbox, the keymap, the head of Properties (the same day)

Kobina: the last-used tool on a family's button; hover opens the next family; the handle; "the keymap setting screen is not the one we made which has
a way to set custom shortcuts"; the head's buttons very small, beside the name.

- `frame/Toolbox.tsx`: `FrameSet.last` keeps the tool used last by family, however it was taken. Hover opens at once when the pointer goes up or down, after
  160 ms going across. The handle and the bar are one shape; it could be cut at the view's top (now 12 px clear at least).
- `frame/Keymap.tsx`, the drawing's screen whole. `frame/keyTable.ts`: every editor's actions. `frame/keys.ts`: the sets, clashes by editor, the file.
- `frame/docKeys.ts`: each editor's handler still knows its own keys; `docKey` turns a changed key into the one the handler knows, and returns the press
  itself where nothing was changed. Not while figures or a move are in hand. `keyHere` gives tooltips and menus the key as it is now.
- The head: `frame/Picked.tsx`. A band with no head sends its tip up there (`useHeadHints`, `TabShown` in `vendor/sculptor/ui/controls.tsx`, marked ACCRA).

## The Assets window (the same day)

Kobina: pictures and right icons, a window and three panes that can be sized, action buttons in the preview, research first. Findings and his open calls:
`docs/research/asset-browser`.

- `assetPics.ts` photographs library models in a small scene of its own (drawing in the game's scene gave blanks), `frame/Pic.tsx` shows them as cards come into sight.
- What the game draws itself has a ready picture in `frame/pics`, made by `tools/editor/assetpics.mjs` (two parts at once, then `--only=plant`). **Run it again when
  one of those is added or changes its look**, then restart a running dev server: it does not notice new pictures.
- `frame/resize.ts`, `Wide.tsx`, `Browser.tsx`: the sizes, kept in the frame's settings. The window never passes a small screen's edges.
- `assetActs.ts`: the buttons. Starred and Placed lately are lists in `Browser.tsx`.
- Found, not changed: the arrangements Beach, Car Park and Roadside place plain white boxes for pieces that have no model.
- Checks passed on High: `tools/editor/assetscheck.mjs`, dockcheck, toolscheck panel, history, clear, groups; check.mjs editor, plant, assets, sound. Seen at 1440 x 900 and 1600 x 920 on High, 1100 x 720 on Low. Medium and Ultra not looked at.

## The editor on nothing (the same day)

Kobina: a blank canvas to test the UI, since every change loaded the city again. `playground/editor.html`, `src/playground/editor.ts`: the real editor with a host
of its own (a flat floor; a game system not there takes any call and does nothing), up in about a second. Writes to the dev server are refused in the page, the
city's lists come back empty, and Vite's "reload" is passed over for files the page did not load. Only what comes from Assets is drawn when placed. A new host member
the editor calls may need a line there: `tools/editor/blankcheck.mjs` (`--part=rows` and `--part=tools` at once, about 30 s) says so.

## Holding undo, Find, bridges' kinds, Assets' arrangements (the same day)

Kobina's list after using it. Research on what the engine lacks: `docs/research/engine-gaps`.

- Undo and redo: held 350 ms for the list, no chevrons (`UndoRedoOf` in `ui/HistoryMenu.tsx`, the model editor's too).
- Find any tool was broken: its class `.fr-find` was also the documents' list search, which squashed it to one line. Its own class now (`.fr-fnd`), and rebuilt.
- `frame/kinds.ts`: a tool's kinds as `<tool>=<kind>`, read by the toolbox, Find, the options bar (`KindButton`) and the panes (`KindTiles`; a `select` with `kinds`).
- The Bridges tab as drawn (`panels/bridges.tsx`). It had never been brought over. A bridge's band left the tab: it is in its Properties.
- Assets and Sounds: `FrameSet.arr`, one arrangement for the window and one for the bottom pane.
- A dock drop is a straight line (`::after`), where the shadow followed the button's corners.
- Checks that import a module of the page must use the page's own address of it: after an edit Vite serves it as `?t=…`, and a plain import is a second copy.

## Place in the foot, the status bar's menus, no Bridges tab (the same day)

- Assets and Sounds: the buttons are in the foot after the slider, `Place` last. "Put it where the view looks" and "Show the placed" are gone; Swap, Edit its model
  and Open in Blender show only when they can be used.
- One slider for every editor, with an upright block for its thumb (`frame.css`).
- Status bar: Fly to is a button with a drop-up (`ui/SearchBox.tsx`); place and camera as drawn (`ui/GameStatus.tsx`).
- The Bridges dock tab is gone. Its "Crossings to separate" and "Build" had been empty since 14 Oct: nothing ever sent Clay's bridge report. The crossings are now found
  when a road is picked (`useCrossings`, about 2 ms) and are in its Properties; the read-out was dropped.
- Checks passed: type check, blankcheck, dockcheck, assetscheck, check.mjs search and statusbar. Seen in the city on Low at 1600 x 920.
- The documentation's pictures of the editor as it is now: `tools/editor/docpics.mjs` (`--part=frame` and `--part=tabs` at once), into `docs/editor/img/now-*.jpg`, on this Mac
  only. The ones from before the rebuild stay beside them for chapter 9. The new slider was seen in Vehicles and Street people there.
- 27 Dec: the picked asset's details stand under its picture, at the bottom, in both arrangements; the picture takes the rest (`browse.css`). In the bottom pane with the preview on top they are on one line.

## Graphs along the bottom, sharper previews (27 Dec 2026)

- `frame/graphView.ts`: the four places for the graphs (dock, window, bottom, own tab), one at a time, the last one kept (`graphs` in the frame's settings). The switch is
  in the graph's bar (`ViewSwitch`), in Settings too. Along the bottom the graph's bar is drawn into the pane's own head. The new look is on all four, not only the own tab.
- Fixed on the way: wires lost their colours when a graph was loaded again; the bar was wider than a narrow dock; the details ran off their column.
- The Assets preview has a picture of its own, 1280 x 960 (it was the card's 480 x 360): the library's models are photographed when picked (`bigPic`), what the city draws
  itself is kept in `frame/pics/large` (228 files, 14 MB, fetched one at a time). `tools/editor/assetpics.mjs` makes both; `--large` only these. Change no code while it runs:
  the dev server loads its page again.
- Checks passed: type check, blankcheck, dockcheck, assetscheck. The frame rate was not measured.

## Movement and the buttons' states (27 Dec 2026)

- `frame/motion.ts` (started in `boot.tsx`): one watcher on the page. A choice that loses its light to a neighbour gives it over by a slide; menus, trays, windows and the
  bottom pane fade in and out; an opened section settles. `frame/motion.css`: hovered and pressed for every button, at no weight where a part has its own.
- The toolbox's orange was on the tool in hand while another family's tray was open. It is on the open family now (`lit`), the one in hand keeps a tint.
- "Less movement" and the computer's own setting put `data-calm` on the page; menus outside the editor's own box heed it too.
- `tools/editor/motioncheck.mjs` (`--part=docks|windows|docs|moves`, `--doc=<name>`): every kind of button opened in the editor is hovered and pressed by force and must
  change. It found some fifteen kinds with no answer to the pointer; all have one now.
- `assetscheck.mjs --base=http://localhost:5173/` with a slash at its end asks for `//?q=...`, and that stops the dev server (`new URL` in vite.config.ts). The check takes the
  slash off now; the server itself is as it was.
