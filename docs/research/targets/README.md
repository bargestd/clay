# Build targets

Asked for by Kobina, 31 Dec 2026: "a project must define build targets, either at inception or later. we already support web. what will be needed to support mac, windows(by extension X box), ps5, natively?" Researched the same day from all four kinds of source. The interactive page: [page/index.html](page/index.html). **Step A is built** (31 Dec 2026, below); the rest is not.

Reports, with a link for each claim and what could not be established: [consoles and desktops](01-consoles-and-desktops.md), [our own code, counted](02-our-own-code.md), [how engines declare and build targets](03-how-engines-do-targets.md), [drawing without a browser](04-drawing-without-a-browser.md).

## What was found

1. **There are two kinds of target, not five.** Web, Mac, Windows and Linux can run today's page in a shell. Xbox and PS5 cannot: Xbox takes no web-view game that we could find a way in for, and [no more UWP games](https://learn.microsoft.com/windows/uwp/xbox-apps/frequently-asked-questions). They need a player of our own.
2. **Our Rust is ready to be tried, our drawing is not.** All 51 crates compile for a plain Mac. About 40,700 lines of shader code are written for the browser, and 221 places change three.js's own shaders.
3. **No open renderer publicly reaches a console.** [wgpu](https://github.com/gfx-rs/wgpu) lists none; [Dawn](https://github.com/google/dawn/blob/main/docs/support.md) says Xbox is not supported. Each console needs a part of its own.
4. **three.js's new renderer is no short cut.** Its manual calls it [experimental](https://threejs.org/manual/pages/webgpurenderer), and our way of changing shaders does not work in it, so all of them would be rewritten and consoles still not reached.
5. **Scripts must not count on being compiled while the game runs.** V8's makers say [consoles forbid it](https://v8.dev/blog/jitless). Neither Microsoft's nor Sony's own words on it were found.
6. **Xbox is the easier console.** Since 2 Dec 2026 a member needs [no approval of the idea first, and can use a shop-bought Xbox](https://news.xbox.com/en-us/2026/12/02/making-easier-build-and-ship-games-xbox/) to build on. PS5 starts with [Sony's partner programme](https://sonyinteractive.com/en/news/blog/complimentary-development-hardware/).
7. **It is long.** Figma's move to a second graphics interface took ["a year of hard work"](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/). Detroit's to PC took [5 developers 18 months](https://blog.quanticdream.com/?p=1445).

## Decided here, unless Kobina says otherwise

| | Decision | Why | Turned down |
|---|---|---|---|
| T1 | `targets` in `clay.project.json`; web alone by default; changed at any time in the project's settings | Unity, Unreal and Godot all keep it in the project | Asked once and fixed for good |
| T2 | A target holds only what differs from the project: named quality sets and a few overrides. The engine knows the rest (texture formats, who can build it, whether it is gated) | A project should not go stale when the engine learns something | A full copy of the settings for each target |
| T3 | A target says how it stands: ready, needs a kit, needs a licence, Clay cannot build this yet. Worked out, never saved | So that Xbox and PS5 can be on the list without a false promise | Hiding what cannot be built |
| T4 | Warn while editing, stop only at the build | as Unreal does | Blocking work for a target nobody builds today |
| T5 | Mac and Windows first, in the Electron shell | Same code, same picture. Tauri on a Mac [is held near 60 fps on 120 Hz screens](https://github.com/wailsapp/wails/issues/6056) on some systems, which breaks our own target | Waiting for a native renderer |
| T6 | Console code in a private add-on; the public code has the name, the status and an empty socket | The kits are under NDA. Defold, SDL and MonoGame do the same | A console folder in the public repository |

Cost on each preset: none. A target is a choice in a file and work at build time; nothing of it runs in the game.

```json
"targets": { "web": {}, "mac": {}, "windows": { "profiles": ["low", "medium", "high", "ultra"] },
             "xbox": { "profiles": ["quality", "performance"], "overrides": { "textures.maxSize": 2048 } } }
```

## Order proposed

| Step | What | Size | Done when |
|---|---|---|---|
| A | Targets in the project, chosen when it is made and in its settings; export for the web | days | a blank project exported and opened from a plain web server |
| B | Export for Mac and Windows in the shell | a week or two | the exported game opens by itself, without the editor. Windows needs a Windows PC |
| C | A trial: one heavy view of the city drawn by Rust (wgpu), beside today's | several weeks | the pictures laid on each other and the frame times on a Mac, on Windows and in the browser. **Then** the native renderer is decided, or dropped |
| D | The renderer moved over piece by piece, each shader written once | many months | every view the same as today's, no preset slower |
| E | Xbox, then PS5 | unknown | needs C and D, the makers' approval and their kits |

Sizes are guesses. C is the one to spend before promising D or E.

## Step A, as built (31 Dec 2026)

- **What a project is for**: ticked on the start page as it is made (web alone at first), changed in Settings, **Builds**. One table, `src/data/targets.ts`, says how each stands. Admins and owners change it.
- **Export for the web**: Settings, Builds, **Export**; or `clay-host --export=<project>`. It writes `<project>/builds/web`: the player (`play.html`, `src/player`, 4.1 MB with none of the editor), and of the project only its name, world, scripts and the models it uses. Who is in it, its backups and its plugins stay out. The last export is replaced only when the new one is whole, and a folder that is not an export of ours is left alone.
- It opens from any web server, in any folder of it, with no special headers; where the editor was looking when it was exported. The sky, floor, lights and scripts are the editor's own code (`src/player/scene.ts`, `src/script/stage.ts`), not a copy.
- Proof: `tools/host/exportcheck.mjs`.
- **Not yet**: quality sets and overrides of a target (the second half of T2: a target is kept as `{}`); a loading picture, an icon, full screen; touch buttons.

## His calls (Kobina, 31 Dec 2026)

1. First: web, Mac and Windows, in the shell.
2. The native renderer: try one view (step C), then decide on its numbers.
3. If it goes ahead, one language for all shaders: WGSL.
4. First console: Xbox.
5. The trial starts after A and B.

## Not known

Whether 120 fps holds in Electron for this city. What Sony or Microsoft say of Rust, of WGSL or of a script engine inside a game. Any licensed console game out with wgpu or Dawn. How fast our crates run natively: they were compiled, not run.
