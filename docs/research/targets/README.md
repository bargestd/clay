# Build targets

Asked for by Kobina, 31 Dec 2026: "a project must define build targets, either at inception or later. we already support web. what will be needed to support mac, windows(by extension X box), ps5, natively?" Researched the same day from all four kinds of source. The interactive page: [page/index.html](page/index.html). **Steps A and B are built, and the trial of step C is run** (31 Dec 2026, below); the Windows game has not yet been opened on a Windows PC, and the trial was not run on one. The rest is not built.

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
- **How it opens** (31 Dec 2026): Settings, Builds has **Icon** and **Loading picture**. Any picture the browser reads is made to fit (512 x 512 PNG; at most 1920 px, JPEG) and kept as `icon.png` and `loading.jpg` in the project; admins and owners change them. Without them the game has Clay's icon, and its name over a bar.
- The loading screen is in the page itself, so it is there before the engine is. It goes with the first picture drawn.
- **Full screen**: a button in the corner that goes while the mouse rests. An iPhone's browser has no such thing for a page: there the game is put on the Home Screen, and opens without the browser round it (`manifest.json`).
- **Touch**: a stick to move, up and down, and a finger on the picture looks round; two fingers pinch and turn as before. It comes with the first finger, or at once on a phone.
- **Not yet**: quality sets and overrides of a target (the second half of T2: a target is kept as `{}`); a Publish button; keys and touch that a script can hear. Tried in Chromium at a phone's size, not on a real phone, nor in Safari or Firefox.

## Step B, the Mac, as built (31 Dec 2026)

- Settings, Builds, **Export** beside Mac; or `clay-host --export=<project> --target=mac`. It writes `<project>/builds/mac/<name>.app`: Electron, taken from Clay's own app (or from `apps/desktop/node_modules` in a checkout), with Clay taken out and the game put in.
- The app is one window on the game (`apps/desktop/game/main.js`). No server and no address on the network: its files are read out of the app, and nothing outside the game can be asked for. The game's files are the ones the web export makes.
- It is **signed by nobody**: it opens on the Mac that made it, and another Mac warns until its owner allows it. A signature needs an Apple developer account of whoever makes the game.
- For the kind of Mac that Clay itself runs on (Apple's chips or Intel), as it is Clay's own Electron that goes in.
- **The shell costs nothing** (31 Dec 2026, `tools/perf/shell.mjs`: the same page from the same server, uncapped, in turns, 240 frames a round, Apple M3 Pro). Middle frame, ms:

  | | Chromium 159, street | Electron 156, street | Chromium, Makola | Electron, Makola |
  |---|---|---|---|---|
  | Low 1600x900 | 2.33 | 2.42 | 2.89 | 2.93 |
  | Medium 1600x900 | 2.87 | 2.86 | | |
  | High 1920x1080 | 10.57 | 10.52 | 11.42 | 11.35 |
  | Ultra 2560x1440, alone | 25.25 | 25.43 | 26.07* | 26.13* |

  \* Both held in memory at once, as on the other rows; Ultra's street was timed again with each alone, as both had stalls of 100 to 665 ms together and none over 46 ms alone. One stall of 153 ms in Electron on High, once in 720 frames at Makola, is not explained. Not measured: a real window on a 120 Hz screen, Medium at Makola, Windows.
- What the city itself does at these two places is over its own budget on High and Ultra (8.3 and 16.7 ms), in either. That is the city's, not the shell's.
- Proof: `tools/host/maccheck.mjs` (and with `--electron=<Clay.app>`, out of a packed Clay).
- Apple's `codesign` crashes on a program whose file name has a letter like é or ɛ: the program inside has a plain name, the app the real one.
- **Not yet**: the project's own icon on the app (the game in it has it), its version (it says 1.0).

## Step B, Windows, as built (31 Dec 2026)

- Settings, Builds, **Export** beside Windows; or `clay-host --export=<project> --target=windows`. It writes `<project>/builds/windows/<name>/` with `<name>.exe` in it: the whole folder is the game (380 MB, 162 MB zipped). Made on any computer.
- Electron's Windows files are not in Clay. The first export fetches them from Electron's page on GitHub (159 MB), holds them to the sum Electron publishes, and keeps them in `~/.clay/shells` (`wasm/clay-host/src/windows.rs`). A new Electron in `apps/desktop/package.json` needs its number, sum and size there: a test says so.
- The program says the game's name and shows Clay's icon: written by our own Rust (`pe.rs`), nothing else in it moved. Names Windows refuses are changed.
- The window and the game's files are the Mac's own. For Intel and AMD PCs (x64); an ARM PC runs it through Windows' own translation, not tried.
- Proof: `tools/host/wincheck.mjs`. **Not proved: that it opens.** No Windows PC here.
- **Not yet**: an installer, a signature, an icon of the project's own.

## Step C, the trial, as built (31 Dec 2026)

One real frame of the city is taken down whole in the browser: every draw with its state, buffers, textures and shaders. The same frame is then drawn three ways: by its own WebGL calls in Chrome, by Rust (wgpu) in Chrome over WebGPU, and by the same Rust with no browser. All three do the same work, so what differs is the road to the graphics card.

- **Where**: `engine/native`, a workspace of its own. `shaders` writes our GLSL again as WGSL, `replay` draws the frame, `tools` records, compares and times. Nothing of it is in the game.
- **Shaders**: all 95 programs of the first frame recorded (High, Makola) came out as WGSL that wgpu's own checker accepts, about a second for the lot. None was rewritten by hand.
- **The pictures**, against today's, at two places on each preset (share of pixels within 2 steps of 255; share off by more than 8):

  | | Chrome WebGPU, street | Native, street | Chrome WebGPU, Makola | Native, Makola |
  |---|---|---|---|---|
  | Low | 100.00%; 0.000% | 98.14%; 0.034% | 100.00%; 0.000% | 99.94%; 0.001% |
  | Medium | 99.98%; 0.005% | 98.14%; 0.036% | 99.90%; 0.014% | 99.66%; 0.008% |
  | High | 99.60%; 0.091% | 95.98%; 0.232% | 99.84%; 0.020% | 99.29%; 0.053% |
  | Ultra | 99.61%; 0.086% | 94.03%; 0.391% | 99.78%; 0.024% | 98.83%; 0.081% |

  Why native is a little further off than the same code in Chrome was not found.
- **The times** (`tools/race.mjs`, uncapped, in turns, 4 rounds of 100 frames, two frames on their way at most; Apple M3 Pro, headless Chromium). Middle frame, ms:

  | | Today's calls (WebGL) | The same in Chrome over WebGPU | Native |
  |---|---|---|---|
  | Low, street | 2.49 | 1.80 | 1.48 |
  | Low, Makola | 2.68 | 2.00 | 1.80 |
  | Medium, street | 2.60 | 1.90 | 1.92 |
  | Medium, Makola | 2.76 | 3.00 | 2.90 |
  | High, street | 9.95 | **7.50** | 8.40 |
  | High, Makola | 10.14 | **8.10** | 9.39 |
  | Ultra, street | 22.43 | **18.10** | 19.58 |
  | Ultra, Makola | 25.84 | **20.90** | 22.78 |

- **What they say**: on High and Ultra, WebGPU in the browser takes 19 to 25% off today's frame; native takes 7 to 16% off, so it is the slower of the two there. On Low native is ahead, by 0.2 to 0.3 ms. On Medium the two are level, and at Makola neither beats today's.
- **The processor** (all processes, a frame on High): 13 to 14 ms with today's calls, 4.9 over WebGPU, 3.2 to 3.3 native. Part of today's is waiting, not work.
- **Native's frames are the evenest**: on High, 99 in 100 come within 0.2 ms of the middle one; 0.5 to 1.2 ms over WebGPU, 1.3 to 1.8 with today's calls.
- **Why native is slower than Chrome on High and Ultra was not found.** On High at Makola most of the gap is in the main picture's pass. Metal's language version, its fast maths and its strict-position setting, wgpu's own checks and the number of vertex buffers were tried: none explains it.
- **Recommended**: no native renderer for Mac and Windows now. The gain is WebGPU's, and a player gets it in the browser and in the shell. If the renderer is moved, it is moved to WebGPU and WGSL, which is also the first half of the way to a console. How much of the 19 to 25% is left with the game's own work in the frame is not known. Kobina's call, open.
- **What the replay leaves out**: a few buffer updates, one copy and one set of smaller texture levels in the middle of Ultra's frame at Makola.
- **What it does not show**: the game's own work each frame (three.js, streaming, simulation), since the frame is a recording; a moving camera; Windows, as there is no PC here.
- **First start**: 40 s once, while the Mac compiled 105 pipelines one after another. Later starts took 0.4 to 3 s. A real renderer would have to compile ahead.

## His calls (Kobina, 31 Dec 2026)

**After the trial** (31 Dec 2026): "we're not moving to desktop platform rendering/distribution today. i just want desktop engine works and web platform rendering/distribution". So games go out on the web; native drawing and the Mac and Windows exports wait. The renderer stays as it is.


1. First: web, Mac and Windows, in the shell.
2. The native renderer: try one view (step C), then decide on its numbers.
3. If it goes ahead, one language for all shaders: WGSL.
4. First console: Xbox.
5. The trial starts after A and B.

## Not known

Whether Electron paces its frames as well as Chrome on a real 120 Hz screen (the cost of a frame is the same, step B). What Sony or Microsoft say of Rust, of WGSL or of a script engine inside a game. Any licensed console game out with wgpu or Dawn. How fast our crates run natively: they were compiled, not run.
