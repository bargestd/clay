# The editor: two rails, files in folders, git, scripts as graphs (2 Jan 2027)

Kobina: "extend the editor experience": names asked for in a window and not in lists; scripts in directories with Atom's icons; "can we go from
graphs to scripts and vice versa? then let's do it"; git. And, for plugins, the frame's parts made opt-in.

## The frame (`src/editor/frame`)

- A root tab says what it has: `makeKit(id, layout, { rails, bar, home })` (`ui/dockFloat.tsx`), and `DocShell`'s `list` may be left out. All have
  the options bar, the list and the right rail as before but **Scripts**, which has no bar, no list, and both rails: Files and Git on the left.
- A dock tab is carried to any group of either rail; it is kept, and "Put every tab back where it began" undoes it.
- `frame/Ask.tsx` (`askName`) asks for every name: files, folders, tables, panels, graphs, project files, poses, models. The rows that were typed in are gone.
- `frame/accent.ts`: the editor's colour, of eleven or one's own (Settings, Interface). Not changed by it: what is drawn in the 3D view (blocks,
  roads) and the start page, which have orange as their own.
- Assets and Sounds are one component (`frame/Wide.tsx`); its window is carried by its head, and never out of reach.

## Scripts (`src/editor/scripts`)

- **Folders.** A script's name is its path. Made, moved and deleted by `wasm/clay-host/src/folders.rs`, the same in the dev server; what a script is put on and
  what takes it in follow (`folders.ts`). Exports carry the folders. Icons: `code/folderIcons.tsx`.
- **Git** (`Git.tsx`, `history.ts`, `wasm/clay-host/src/git.rs`): the computer's own git, run by clay-host, only for who has the project on their own
  computer. Status, commit of what is ticked, what changed, throw away, branches, history, send and get. No password is asked for or kept. Not in the dev server.
- **As a graph** (`graph/`): the script's text is the only copy. `read.ts` draws it, `write.ts` puts a change into the text at the place it stands and nowhere
  else; what no node says is a Code node. `kinds.ts` is the one table for both ways: a new call of `clay/script` is a row there.
  While a graph cannot be written the script stays, and why is said. Where nodes stand is in the browser, not the project.
- **A graph of the game's as a script** (`graph/fromGame.ts`; "Make a script of it" in Graphs). What a script cannot do yet (gestures, spawning,
  keys, the physics' values) is a comment with its name, and nothing that turns on it is run. The graph still runs: one of the two is to be kept.

## The same day, his seven points

- **Names for every region**, and how a window turns each on: `docs/editor/11-regions.md`. New ones a window can have: an **under pane** and a **bottom
  pane** (`frame/lows.ts`, `LowPane.tsx`; the console stands in either, in the dock or in a window) and a **view bar** (`frame/ViewBar.tsx`).
- **One window** for Settings, Assets, Sounds, names asked for, New script and Copyright (`frame/Modal.tsx`): carried by its head. "Are you sure" is `askSure`; no
  menu has a list of one line for it any more.
- **Code, Graph, Both** in the view bar; split only when asked. The tabs' ⋮: split, unsplit, orientation, sync scroll, close all, settings (`acts.ts`, `views.ts`).
- **Commit tab** as his WebStorm's: toolbar, tree (by directory, by repository, ignored files), ticks, amend, shelf, commit and push. Ticked at first: what git
  knows and new scripts; other new files are not, but for a first commit. Not there: its AI buttons.
- **What changed** (`changes.ts`, `GitDiff.tsx`): the code's colours, unified or split with ribbons. How the two sides scroll and a ribbon's outline are his document
  diff's own files (`src/vendor/document-diff`, byte-identical). The comparing is git's; only lines on the screen are drawn.

## The accent kept rare, one file at a time

- **Nothing that is only on or chosen is in the accent colour**: ticks, switches, sliders, segments, rows and cards in every window are white or a lighter grey
  (`--ui-on`, `--ui-seg`, `--ui-ring`, `frame/frame.css`; the rule in `docs/editor/08-visual-style.md`). Left: the tool in hand, what is picked in the world, where a
  thing will land, the line under an open tab, Adam's age line.
- **A commit shows one file at a time** (`partsOf`): its files stand under it in History and in the header; the arrows go on into the next. Settings, Code, "All files in one
  place" has them one under another.
- Checks that build `dist-editor` (`--build`) must not run beside each other: two at once leave it half made, and backups and Google then fail for no reason of their own.

## The Mac export's check, which hung

`maccheck` stuck in about one launch in four, and the game was never at fault. Playwright's `_electron.launch` looks into a packaged app as soon as it has a window; where that is
before the window has come to its page, it waits for ever to be told of a page that has come already. The check now opens the app itself and looks in once the page is
there. 13 runs in a row pass, 7 s each. `apps/desktop`'s three checks and `tools/perf/shell.mjs` launch the old way still and could stick the same way; not seen.

## Found on the way

- Save pressed while a save was going did nothing. They are made one after another now, and what was put back as it was in between is saved too.
- A game with prefabs, played before the editor was ever opened, gave its scripts only the prefabs' parts (`play.ts`, `things`).
- Esc on what changed in git closed the whole window.

## Checked

New: `filescheck` (real editor: rails, folders, git, graph, colour), `graphcheck` (no page: every starter and example of the guide drawn and written again letter for
letter, 213 single changes each of one line, the city's nine graphs as scripts). `samecheck` has the folders; `cityscriptcheck` makes a script of Road rage.

Perf: nothing of this is in the game's frame. The editor's own: no measure taken.

TypeScript left: the editor's drawing and its text work on a person's JavaScript (Lezer's tree, which is JavaScript). Files and git are Rust.

## Open

- Graphs are of JavaScript only. The city's graph nodes with no words in `clay/script` want those words first.
- Git is the computer's own: where there is none, it is said, with where it comes from.
