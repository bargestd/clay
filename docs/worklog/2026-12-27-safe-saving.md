# Work kept by itself, the guard on Save, one check command (27 Dec 2026)

Kobina: "Start with 1, 2 and 3 / Self-saving, old tab protection and one check command; the rest waits".

## Where it is

- `src/data/changes.ts`: what differs between two copies of an edit file, and that laid over a third. A thing in a list goes by its id.
- `src/data/editFile.ts`: one file as the page read it, its version, and a Save onto it. `src/data/kept.ts`: what is not saved, in IndexedDB.
- `src/editor/unsaved.tsx`: when to keep, the warning on closing, the three windows (bring back, both changed it, throw away).
- `tools/guard.mjs`: the dev server writes only onto the version the page read (`x-onto`, the file's SHA-256), else 409.
  Used by `/__world` and `/__edits`. A page that sends no version is refused.
- `tools/check.mjs` (`npm run check`), `tools/vite.check.config.ts`: its server, with no hot reload.

## Things to know

- `worldEdits.save()` no longer says "browser" when the dev server fails: it throws `NotSaved`, and nothing is marked saved.
- What the editor's rows write otherwise than the file has it, with nothing edited (a new field), is not counted as an edit (`EditFile.untouched`).
- A put into IndexedDB as a page goes is not sure to land. The tab's session storage carries it too, where it fits.
- The blank editor page never reads a file, so it keeps nothing and never warns.
- A dev reload brings the work back with no question; a check that reloads to drop its edits must use a new context.

## TypeScript left, and why

Comparing and laying over (`changes.ts`) works on objects the page already holds: 5 to 10 ms for the 3.4 MB world, less than the 8 to 18 ms it takes
only to write that world out as text for wasm to read. The rest is browser calls, windows and a Node server.

## Cost

Nothing in play: no `Quality` field, no work a frame. In the editor, 1.5 s after an edit (never mid-drag): about 30 ms once (24 the rows, 6 the
comparing; M3 Pro, Low, Independence Square, other checks running). Dev load: one hash and one copy of the world.

## Checked

`tools/editor/changescheck.mjs` (random edits by two people, the guard), `tools/editor/savecheck.mjs` (the browser killed mid-edit, a page that loads
itself again, closing, two people saving; the real files are not written).

## The first run of every check in the table

26 of 36 older ones passed at first; `power` and `parts` only needed longer and pass since. Failing, none looked into beyond this (none of them touches saving):

| Check | What it says |
|---|---|
| towers | the walker never reaches the tower's leg, so nothing is proved |
| drains | finds no open city drain near its camera (many are covered since 10 Dec) |
| fuel | Fly-to does not list fuel stations as a group |
| sea-programs | one view of the sea differs a little between its two programs; then its own time runs out |

`pick`, `stands`, `streetedit` and `surfaces` are mended since, the same day:

- **A real fault, in `src/editor/interaction.ts`**: a click's length was taken by the clock when the page got round to the press and the release,
  so a 40 ms click that met a slow frame of over 0.6 s was dropped (4 of 4 at 0.7 s, 4 of 4 at 1.2 s), and a slow double-click on a pavement's edge
  went to the kerb. Times are now the events' own `timeStamp`. `pickcheck` holds the page up for 0.8 s in a click (`--only=slow`).
- **The checks were behind**: they took the city file for empty (it has heads, gates, kerbs and 736 dropped kerbs of its own), expected a deleted
  stretch as a cut line (it is one path with a gap), and looked for a bar's tables at Makola (they are at Labadi). They now compare with
  what was there when the page opened.

Three old proofs of ports are left out of the table with the reason (`npm run check -- --list`).
