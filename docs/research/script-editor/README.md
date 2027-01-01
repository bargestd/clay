# Writing scripts: the code box, its colours, and scripts in Rust and C++

31 Dec 2026. Asked for: an editor for scripts that is a pleasure to work in, "think WebStorm", with its Cobalt colours, a few presets, and
IntelliJ schemes taken in; and scripts in Rust or C++ that become wasm now and native later. Kobina chose short notes over a page, all four
kinds of source, CodeMirror 6, and the order: open the city, then the city's systems and this side by side, then native scripts.
"Tried" was run on this Mac; "unverified" has no source we opened.

## What was decided

| | Decided | Turned down |
|---|---|---|
| The box | [CodeMirror 6](https://codemirror.net/examples/bundle/), MIT, fetched when a script is first opened (245 KB packed with four languages) | A text area with colours laid under it; Monaco (unverified: several times the size) |
| What words mean | TypeScript's own language server, `tsc --lsp`, started by clay-host (`wasm/clay-host/src/code.rs`) and talked to over `/__code`. Tried: ready in 42 ms, names after a dot in 74 ms | The parser alone: [it cannot tell a parameter from a local](https://github.com/lezer-parser/javascript/blob/main/src/highlight.js). [TypeScript's wasm build](https://www.npmjs.com/package/@typescript/typescript-wasip1-wasm): 57.6 MB and experimental |
| Colours | JSON of our own with some thirty roles (`src/editor/code/scheme.ts`). An IntelliJ [`.icls`](https://github.com/JetBrains/intellij-community/blob/master/platform/editor-ui-ex/src/com/intellij/openapi/editor/colors/impl/ColorsSchemeSerDe.java) is read once and kept as that: what falls back on what is worked out then, and drawing never sees XML | Keeping the XML |
| Presets | Cobalt (from Kobina's WebStorm), Clay, Dracula, One Dark, Solarized Light, GitHub Light | Darcula and JetBrains' own files: the licence is not cleared |
| Keys | WebStorm's, for [the Mac](https://github.com/JetBrains/intellij-community/blob/master/platform/platform-resources/src/keymaps/Mac%20OS%20X%2010.5%2B.xml) and [elsewhere](https://github.com/JetBrains/intellij-community/blob/master/platform/platform-resources/src/keymaps/%24default.xml), one table (`src/editor/code/keys.ts`) | CodeMirror's own |
| Breakpoints | None of ours: the desktop app has the browser's tools | Building a debugger first |

The help sees a folder of its own with only Clay's reference in it; scripts are told to it as they stand in the window. So it writes nothing,
reads nothing of the project, and works for a project on somebody else's machine. Guests and other machines cannot reach it.

## The tools, what others have, and where we are

| Tool | Who has it | Here |
|---|---|---|
| Names completed from the engine's own reference, imports added | all | done |
| Mistakes as they are written, fixes with Alt Enter | IDEs, [Roblox](https://create.roblox.com/docs/studio/script-editor) | done |
| Go to, usages, rename across scripts, structure, search everywhere | IDEs | done |
| Reformat, surround, short words that become whole pieces | IDEs | done |
| A change saved while it plays is taken up | [Godot](https://github.com/godotengine/godot-docs/blob/master/tutorials/scripting/debug/overview_of_debugging_tools.rst), [Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-live-coding-to-recompile-unreal-engine-applications-at-runtime) | done |
| An error, and a console line, lead to their line | all | done |
| ... and keeps what it held | [Unity](https://docs.unity3d.com/ru/2020.2/Manual/script-Serialization.html) | done, 1 Jan: the rule is in the guide |
| What a script holds, shown while it plays | Unity, Godot | done, 1 Jan: beside the code, in Values, under Properties. Not a function's own variables |
| Time each script takes | [Roblox](https://create.roblox.com/docs/studio/optimization/scriptprofiler) | done, 1 Jan: JavaScript and Rust |
| A loop that never ends, stopped | | done, 1 Jan, in the editor, for JavaScript |
| Ready-made scripts to start from | [Godot](https://github.com/godotengine/godot-docs/blob/master/tutorials/scripting/creating_script_templates.rst) | done, 1 Jan: eight and an empty one |
| VS Code's colour schemes | | later, as asked |

## Scripts in Rust and C++

One small boundary with a version (`public/clay/clay.rs`, its end; `src/script/native.ts`, ours): a module gives `clay_start`, `clay_update`,
`clay_save`, `clay_load` and a few more; Clay gives it ten functions; only numbers and places in the module's memory cross it. The same source then builds to wasm for the web, and to a library for other platforms.

- **Rust: done**, by the person's own rustup (`wasm32-unknown-unknown`): `scripts/<name>.rs`, built as it is saved (about a second), the `.wasm`
  kept beside it so that nobody else needs Rust. One file, no packages, nothing taken in from the disk; only the machine's owner builds.
  1,500 things moved each frame: 0.14 ms, 0.3 to 0.5 ms for the same in JavaScript (M3 Pro, 240 frames, a busy machine).
- **C++: waits** for [`zig c++`](https://ziglang.org/download/), 54 MB, MIT, fetched only
  on a yes. Apple's clang cannot make wasm (tried). clay-host builds; the web only runs what is built.
- A new build is swapped in as [Fyrox does it](https://fyrox-book.github.io/beginning/hot_reloading.html): `save`, a new module, `load`.
- Turned down: [the component model](https://github.com/bytecodealliance/jco) (browsers need it translated), Emscripten (brings its own runtime).
- Still to prove: `zig c++` against the boundary, and what a limit on endless loops costs in Rust, where such a loop still stops the page.
  Scripts for blocks are JavaScript only.

## A limit on loops in JavaScript (1 Jan 2027)

The editor puts a count into each loop of a script before it runs it; every 256 turns the clock is read, and after three seconds the script
is stopped with the line of its loop. Tried, in Node on this Mac (median of 11, a busy machine):

| A loop of | Without | With |
|---|---|---|
| nothing, 50 million turns | 20.5 ms | 81.9 ms, about 1.2 ns a turn |
| 1,500 things and a sine | | 12% more |
| 300 by 300 pairs | | 7% more |

Counting down, or reading the clock every 1,024 turns, was no cheaper. So it is in the editor only: an exported game runs what was written.
Turned down: running scripts in a worker that can be killed (every thing they touch would have to cross to it), and a parser of its own (the
code box's reads JavaScript already).

## Left open

- Help while writing goes only where TypeScript's program does: this Mac's kind is here; Intel Macs and Windows need theirs fetched.
- JetBrains Mono is used when the computer has it; it is not carried (it could be: OFL).
