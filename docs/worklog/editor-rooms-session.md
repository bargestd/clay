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
