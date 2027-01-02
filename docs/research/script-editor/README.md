# Writing scripts: the code box, its colours, and scripts in Rust, Zig and C++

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
| Time each script takes | [Roblox](https://create.roblox.com/docs/studio/optimization/scriptprofiler) | done, 1 Jan: whatever the language |
| A loop that never ends, stopped | | done, 1 Jan, whatever the language: after 3 s in the editor, 10 s in an exported game |
| Ready-made scripts to start from | [Godot](https://github.com/godotengine/godot-docs/blob/master/tutorials/scripting/creating_script_templates.rst) | done, 1 Jan: eight and an empty one |
| VS Code's colour schemes | | later, as asked |

## Scripts in Rust, Zig and C++

One small boundary with a version (`public/clay/clay.rs`, its end; `src/script/native.ts`, ours): a module gives `clay_start`, `clay_update`,
`clay_save`, `clay_load` and a few more; Clay gives it ten functions, and two more to one on a block; only numbers and places in the module's memory cross it. The same source then builds to wasm for the web, and to a library for other platforms.

- **Rust: done**, by the person's own rustup (`wasm32-unknown-unknown`): `scripts/<name>.rs`, built as it is saved (about a second), the `.wasm`
  kept beside it so that nobody else needs Rust. One file, no packages, nothing taken in from the disk; only the machine's owner builds.
  1,500 things moved each frame: 0.14 ms, 0.3 to 0.5 ms for the same in JavaScript (M3 Pro, 240 frames, a busy machine).
- **Zig and C++: done, 2 Jan 2027**, by [Zig 0.17.1](https://ziglang.org/download/) (MIT, 54 MB; its clang builds the C++). Kobina said yes to the download. It lies in
  `~/.clay-tools/zig-0.17.1`, out of git, its signature checked against the key Zig prints. clay-host takes the newest one there, or the one
  a terminal has. `public/clay/clay.zig` and `clay.hpp` are their ends of the same boundary. Apple's clang cannot make wasm (tried).
- **Scripts for blocks: done** in all three. **Values**: a module may give `clay_values`, asked only while the editor shows them: a game never calls it.
  In Rust by `#[derive(Debug)]`, in Zig by what the compiler knows of a struct, in C++ by the fields named in `CLAY_SCRIPT(…)`.
- **The line of what goes wrong**: the browser says where in the module it was, and a list kept in it (`clay.lines`) says which line that is. In C++ an index
  past the end falls in the library's code, so clay-host also reads who called for it. The list stays out of exported games.
- **Nothing of the computer in it**: what takes in a file is refused before the build (by reading the text, notes too: `asm` and `##` go as well), no setting of the
  machine reaches the compiler, and a module that asks for anything but Clay's own is refused after it. That reader is a list of ours, not a sandbox: it
  stands between an owner and a script they were given, and only the owner builds.

- A new build is swapped in as [Fyrox does it](https://fyrox-book.github.io/beginning/hot_reloading.html): `save`, a new module, `load`.
- Turned down: [the component model](https://github.com/bytecodealliance/jco) (browsers need it translated), Emscripten (brings its own runtime).
- Turned down: a compiler carried with Clay (420 MB unpacked), and downloading it without asking.

Measured, M3 Pro, a busy machine, 2 Jan, the middle frame of four seconds, 1,500 things moved by one script:

| | ms a frame | built, first and after | size in a game |
|---|---|---|---|
| Rust | 0.15 | 1 to 5 s, about 1 s | 122 KB |
| Zig | 0.17 | 2 to 3 s, under 1 s | 74 KB |
| C++ | 0.16 | 17 to 89 s (its library, once), 1 to 2.5 s | 188 KB |
| JavaScript | 0.52 | | |

## A limit on loops in JavaScript (1 Jan 2027)

The editor puts a count into each loop of a script before it runs it; every 256 turns the clock is read, and after three seconds the script
is stopped with the line of its loop. Tried, in Node on this Mac (median of 11, a busy machine):

| A loop of | Without | With |
|---|---|---|
| nothing, 50 million turns | 20.5 ms | 81.9 ms, about 1.2 ns a turn |
| 1,500 things and a sine | | 12% more |
| 300 by 300 pairs | | 7% more |

Counting down, or reading the clock every 1,024 turns, was no cheaper. Turned down: running scripts in a worker that can be killed (every thing they touch
would have to cross to it). It was in the editor only at first; since later that day it is in exported games too (below).

## The same in Rust (1 Jan 2027)

The count goes into the module a script was built to, as the editor brings it in (`wasm/clay-guard`, 32 KB, fetched with the first script in
Rust). What is on the disk is as it was built. So it reaches every loop, those inside Rust's own library too.

The line comes from the compiler's line table (`debuginfo=line-tables-only`). Tried: the code is the same size to the byte and the build no
slower. clay-host notes one line for each loop in the module (`clay.loops`) and takes the table out: it is four times the script, and names folders.

Measured, M3 Pro, a busy machine: 1,500 things in one script, without the page's part, 17 to 23 µs a frame either way; 50 million turns of
next to nothing 78 and 82 ms; a module of 64 KB is made ready in under 2 ms.

Turned down: fuel counted in the module alone (turns are not seconds), putting it in the source (Rust's own loops are not in it), and building
twice, for the editor and for games.

## In exported games too (1 Jan 2027)

Kobina: "yes, add it with the 10 second limit for both". clay-host puts the count in as it exports, so a game made from the command line has
it too. Ten seconds and not three: a player's computer may be far slower. The script is stopped, the game plays on.

For JavaScript that needed a reader of its own in Rust (`wasm/clay-guard/src/js.rs`): CodeMirror's is not there when clay-host works alone,
no parser in Rust was on this machine, and one carried in every game would be downloaded by every player. It only finds loops. Held against a
whole parser (oxc, in Vite) on the 3,932 files of every package here: 10,900 loops, each counted, nothing else changed. A file it cannot read
to its end goes out as it was written. The editor uses the same one now, so what is tried there is what is played.

The cost in a game, M3 Pro, a busy machine, ms a frame, two runs each way: 1,500 things moved 0.40 and 0.30 as written, 0.40 and 0.40 with the
count; a million turns of next to nothing 0.90 and 0.80, and 2.00 and 2.00. So about 1.1 ns a turn in JavaScript; in Rust none that can be told.

## Left open

- Help while writing goes only where TypeScript's program does: this Mac's kind is here; Intel Macs and Windows need theirs fetched.
- JetBrains Mono is used when the computer has it; it is not carried (it could be: OFL).
