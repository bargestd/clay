# JavaScript scripts, better to write (1 Jan 2027)

Asked for: values kept when a script is saved while it plays, values and times to be seen, ready scripts to start from, and a stop to loops
that never end. Notes and sources: `docs/research/script-editor/README.md`. For those who write scripts: `public/clay/scripts.md`.

## What is where

| | |
|---|---|
| `src/script/run.ts`, `files.ts` | What an exported game runs too. Only opened up: `begin`, and how a file is brought in, can be replaced |
| `src/editor/scripts/watched.ts` | The editor's `Run`: goes on with what was held, says what each holds, measures |
| `src/editor/scripts/keep.ts` | What is kept of an old version, and what is put back. The rule is at its head |
| `src/editor/scripts/guard.ts` | A count in each loop; and a file others take in (`./ease.js`) is taken up when it is saved, which it was not before |
| `src/editor/code/reads.ts` | What is read out of a script's text: what it takes in, where it sets what |
| `src/editor/code/live.ts`, `src/editor/scripts/values.tsx` | Values beside the code; the eye, Values, Time, and the list under Properties |
| `src/editor/scripts/starters/` | The ready ones, each a file as it is made, and their list |

Reused: the code box's own JavaScript parser (no package added), the window's docks and lists, `NameNew`, the panel's `custom`, the guide's
own examples as four of the starters, `drawn` for the icons.

## Decided

- The new version's `start()` runs, then the old fields go back in. The other way (no `start()`) would leave its listeners and timers out.
- A field that is *written* to start otherwise takes the new start: somebody who changes a number wants to see it.
- Values are looked at from outside, never by code put in the script. So a function's own `const` and `let` are not shown, and a getter is
  never asked.
- No way to make new things exists for scripts, so "One after another" shows hidden ones placed beforehand.

## Mended on the way

- Saved twice quickly, a script could be said to be changed by somebody else, and an older text put over the newer (`scriptChanged` held on
  to what it knew before it read the file). `jscheck` makes that happen: it failed without the change and passes with it.
- A new script called `script` or `math` made a class that hid what it needed. It is now `MyScript`, `MyMath`.

## Checked

`tools/editor/keepcheck.mjs` (no browser) and `tools/editor/jscheck.mjs` (by hand in a real editor; `--part=live|starters`) are new, and in
`npm run check`. `scriptcheck`, `codecheck`, `nativecheck`, `corecheck`, `borders` and the types pass.

```
Perf: looking at scripts while they play (editor only)
Scales with: the fields of one script, and the lines that can be seen; Time with how many scripts run
Script time a frame, 1,500 things moved by one script, median of 5 x 1.5 s, M3 Pro, 1440 x 900, High:
  as written 0.51 ms (0.41 to 0.65), with the count in its loops 0.70 ms (0.50 to 0.89)
Main thread, ms of work a second, median of 4 x 2 s, runs from 87 to 202:
  nothing shown 158, beside the code 150, Values 155, Time 133: no difference that can be told from the noise
Draws, triangles, GPU memory: none. Exported games: nothing of this is in the player (looked for in its build)
Not measured: other machines; the city's own frame (this is the editor of a project, and no quality preset changes)
```

TypeScript left: all of it. It runs a person's JavaScript, looks at that script's own objects, and draws the editor; none of that can be
done from wasm.

## Loops in Rust (later the same day)

Kobina: "stop endless loops in Rust scripts too". `wasm/clay-guard` is new: nothing we have reads or writes a module's instructions, and
`wasm-opt` is a program of its own, not in the editor. It is one crate for both ends: the page's (`guard`) and clay-host's (`lined`). Reused:
the clock and the three seconds of `guard.ts`, `Placed` for the line. An instruction it does not know leaves the module as it was built.

`tools/editor/guardcheck.mjs` (new, no browser) puts the count in all 50 modules of the repository and asks the validator; `nativecheck` has
three loops that never end, each told at its line, and looks that the exported module has no count. Cost: in the research notes; no difference
on a real script that can be told from the noise. Draws and memory: none. TypeScript left: the hand-over (a table, an import), 20 lines.

## Loops in exported games (later still)

Kobina: "add it with the 10 second limit for both". `src/script/limit.ts` holds the clock for both, three seconds in the editor and ten in the
player; `wasm/clay-guard/src/js.rs` (new) puts the count in JavaScript, for clay-host's export and in place of the editor's own; the one that was
in `reads.ts` is gone. Found by the checks on the way: a loop in a `try` inside another loop was never left with one count for all loops (a turn
after a stop asks again at once now), and the line said was that of the count itself (`placeOf` passes over it).

Checks: `guardcheck` (every loop of every package's file), `loopcheck` (new: an exported game with one of each that never ends, and a slow one that
does), `loopcheck --time` for the cost. TypeScript left: the clock, a table and a message, which are the browser's.

## Open

- A script in Rust keeps its values to itself.
