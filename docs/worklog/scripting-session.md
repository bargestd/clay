# Scripting completed (2 January 2027)

Kobina's twelve points on scripting in Clay, and five more as it was built. The guide for who writes scripts: `public/clay/scripts.md`.

## What each point came to

| Point | What there is | Where |
|---|---|---|
| Accra had no scripts | The whole game has a scripts folder of its own (`public/edits/scripts`), asked for at `/__city/scripts`. It opens, writes and runs as in a project | `routes.rs`, `src/script/city.ts` |
| 1. Hooks | On any row (things, lights, sounds, effects, texts, areas), on every model of a kind (those within 150 m, 24 at most), on the whole game, on a trigger area, on sixteen moments (`car:crashed`, `rain:started`…), and by name | `src/script/{area,moments,kinds,run}.ts`, `src/editor/scripts/hooks.ts` |
| 2, 3. Tabs, two views | The compact tabs, as high as a dock's header; dragged or sent between two views; the last one shut shuts its view | `views.ts`, `Write.tsx`, `CompactTabbedView.tsx` |
| 4. Console | Along the bottom, in the dock or in a window; where it was is kept | `Console.tsx` |
| 5, 8. Menus | On the list, a script, a tab and the code | `acts.ts`, `CodeBox.tsx` |
| 6. Status bar | The code's own line is in the frame's status bar | `Scripts.tsx` |
| 7. Colours | In the guide and the reference, with the scheme picked | `Ink.tsx` |
| 9, 10. Editing | Cmd click, usages, rename, F1, several carets; the text tools, in Rust | `link.ts`, `words.ts`, `wasm/clay-text` |
| 11. Elsewhere | Open in another program, or show its folder; only for whoever sits at the machine | `show.rs` |
| 12. Languages | Rust, Zig and C++ on one boundary (`scripting-languages` part of `docs/research/script-editor`) | `native.rs`, `clay.{rs,zig,hpp}` |

Asked for on the way: animals are noticed by trigger areas (`wasm/accra-areas`, one rule for the physics' worker and the animals'); Atom Material's file icons, in colour or plain
(Settings, Code); Cmd U goes through the ways of writing a word; icons in the menus, 1.15 thick; the new script is a small modal; `npm run clay`.

## The text tools: taken and left

Taken from what the String Manipulation plugin does: ways of writing a name, sort (also by length, by number, mixed, turned round), lines once or only those that come twice, no empty lines, lining up, count
up and number on, trim, swap, quotes, escapes (code, JSON, HTML, SQL), web addresses, hex, Unicode forms, accents, dates and milliseconds, copying a line with its number moved on, carets on a pattern.
Left: PHP's and C#'s own escapes, a toggle for each pair of ways (Cmd U does it), Spring's variables, sorting lines by a part picked in them, JSON to YAML, and actions of one's own in Settings.

## `npm run clay`

Builds the page, the player and clay-host from this folder side by side (2 s when the Rust has not changed) and opens the desktop app on them, beside the packed one and with the same projects. Enter builds again.

## Perf: scripts in a game

    Scales with: the scripts that are on something; on every model of a kind, 24 at most; areas: those who move near them, ten times a second for animals
    Frame, uncapped interval over 480 frames, pages in turns, M3 Pro, 1280 x 720, the hero's house, no script -> three (one on the game, one on an area that notices all four, one on a thing):
      low:  2.17 -> 2.15 ms (three pages each)
      high: 7.98 -> 8.68, 8.98 -> 8.70 and, last, 8.75 -> 8.90 to 9.82 ms. The sign turns with the order of the pages: below what this can tell apart, at most a few tenths
    Main thread for 1,500 things (langcheck): JavaScript 0.4 to 0.7 ms, Rust 0.1 to 0.15, C++ 0.14 to 0.25, Zig 0.17 to 0.9
    With no script: nothing is fetched and nothing is called (`cityscriptcheck`, its first line)
    Per preset: the same on all four; what a script does is play, not picture
    Not measured: the bench flight, Medium and Ultra; the machine was busy with other sessions

## TypeScript left, and why

`run.ts` and its neighbours: they hand over to scripts that are JavaScript themselves. The editor's parts are page work. Who stands in an area, the text tools, the loop guard and everything in clay-host are Rust.

## Not done, or not tried

- What the city is made of (roads, walls, gates, houses, street lamps) can be read and hears events; a script cannot change it yet.
- A loop that never ends is stopped in the editor and in an exported project. In the city as published the guard is not put in.
- Rust, Zig and C++ have colours, errors at their line and a reference, but no lists of words as one types, and no values beside the code.
- Zig and C++ were tried on a Mac with Apple silicon only. Zig is in `~/.clay-tools/zig-0.17.1` (422 MB), outside git.

## Checks

`scriptcheck`, `jscheck`, `tabscheck`, `hookcheck`, `cityscriptcheck`, `langcheck`, `nativecheck`, `codecheck`, `guardcheck`, `loopcheck`, `samecheck`, `exportcheck`. Each makes a folder of its own; none writes the real world.

What is committed was also built by itself, without other sessions' unfinished work, and `scriptcheck`, `hookcheck` and `cityscriptcheck` passed on it. `node tools/check.mjs` (53 checks): 47 passed at once. `export`, `jail`,
`mac` and `project` passed when run again on a quieter machine; `rail` had met another session's half-written code and passed after it. `engine` still fails two counts of buttons on a panel, and fails the same without this work.
