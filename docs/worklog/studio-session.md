# Clay for other people

The plan and Kobina's nine calls: [`docs/research/studio/README.md`](../research/studio/README.md). Steps 1 to 4 are built (31 Dec 2026).

## Step 1, untie

- The engine's files no longer import the editor. 147 files moved, the vendored ones whole and byte-identical: `src/editor/vendor` is `src/vendor`; `skeleton`, `roadIndex`, `search/engine` and `resume` stand outside
  the editor; the node cursor is `src/ui/nodeCursor.ts`; `MakeFabric` is with the fabrics.
- `node tools/core/borders.mjs` (in `npm run check`) fails when an engine file reaches the editor, an app or a playground. No exceptions but the one door: `src/main.ts` opens the editor.
- One Cargo workspace in `wasm/`: one lock, one `wasm/target`, one release profile. `rust-toolchain.toml` names the toolchain. `engine/physics/crate` and the crates under `tools/` stay on their own.
- The city's pictures before and after are the same but for what moves. Rust: 781 tests pass. The trees' old example programs were mended. Those of `accra-leaves` (`calm`, `gusts`, `lift`, `soak`, `sweep`) do not compile: that
  crate moved on without them, before this. So: `cargo test --release --workspace --lib --bins --tests --offline`.

## Step 2, the list's tabs

- `src/editor/frame/SceneList.tsx` hosts Scene entities, Drive and Project in the CompactTabbedView. `src/editor/project`: `drive.ts` (folders and their handles, kept in this browser), `files.ts` (import, embed, link, update,
  find, rename, take out), the two panes.
- A project file is a row of `assetFiles` in `world.json`: `from` says where it came from, `link` that it follows it, `v` its version. It is known by its id. Every import goes through `bringIn`: a file is tried whole before it takes the place
  of a good one, and `PlacedAssets.renew` swaps what is drawn without a reload.
- The originals are looked at when the page is come back to, and every 3 s while something is linked. Never in play.
- Check: `node tools/editor/projectcheck.mjs` (writes nothing of the repository's).
- Found on the way: the blank editor had a nameless row, from the railway's missing answer in `src/playground/editor.ts`. Fixed.

Reused: CompactTabbedView, the asset store, the place worker, `/__asset`, the Assets window's pictures and buttons.
TypeScript left: browser file handles, panes, messages. Reading the model itself stays in the place worker as it was.

Not yet: files other than models; Safari and Firefox; the build embedding links by itself; undo of an import or a rename. Frame rates were not measured.

## Step 3, blank projects

- `project.html` is the start page: New project, the list, and the city. `?p=<id>` opens `projects/<id>`. `tools/vite.projects.ts` makes, reads and saves them (dev server only). A save goes only onto the version that was read, a page of
  another site may write nothing, and only a project's own files can be named.
- `src/data/project.ts` says which project a page has open: where its world and models are, and the name its unsaved work is kept under in the browser. The city is the default and its names are as they were.
- `src/editor/game.ts`: what the editor is open on, handed to `boot`. The city's list is `games/accra` (the same 71 registrations in the same order, its people, vehicle and block windows, its library pages). A project's is
  `src/editor/blank/game.ts`. The editor's frame asks it and names no game.
- `src/editor/blank/bare.ts` is the host with no city, taken out of the empty-floor test page, which now stands on it too. `src/render/floor.ts` draws the floor: one draw for all blocks, the lines by the pixel.
- Found on the way: saved models were not drawn when a project was opened again; lamps stayed off at night; another site could have made a project. All three are in the check or fixed at the source.

Reused: the sky, the placed lights and their lamps, the placed models' drawer, the asset library, the settings rows, the guarded saving, the empty-floor page's host.
TypeScript left: the page, the panes, the dev server's files. The floor has nothing to compute.
Not yet: see D6 in the README. No frame rate was measured.

- Checks after it: 65 of 70 of the editor, plain and quick game checks. The five: `drains` and `fuel` (known); `homewaste` and `bins` call parts of the bins that 4905f9d4 took out; `merge` ends on the railway's own clearances (`rail.made`)
  worked out anew while the page is open (when, not looked into); the merges themselves undo cleanly. This step touched neither.

## Step 4, edits as operations

- `wasm/clay-doc`: the world file as one document with every edit an operation (whose, which step, what it is called, which parts changed). It finds the changes, lays them over somebody else's file, says what clashes, writes the file
  and takes back one person's own work. Eight tests.
- The world is read only in the editor's code now, and changed by `worldEdits.set`, `put`, `editBlock`, `edit` and `replace` alone (`src/data/worldEdits.ts`). Some 55 files were moved over; the compiler refuses a write past them.
  What it cannot see (a thing changed inside a list) is looked for at every Save and as the page goes, kept all the same, and said in the console.
- The document is told at the end of a step or when it is asked, not at every move of a slider (`EditFile.note`, `tell`). `src/editor/steps.ts` ties the steps to the undo list.
- Undo: Clay's snapshots stay. Other people's changes to rows (`takeTheirs`, in the vendored store, marked) are laid over what an undo or a redo brings back. Nothing calls it yet but the check.
- `src/data/changes.ts` keeps only what a change is and how it is said in words.
- Proof: `node tools/editor/daycheck.mjs` plays 182 edits over 62 kinds of row in the real game. Against the build before it (`--against`), the world in the morning, at night, undone and done again is the same byte for byte. On the
  file's 14 versions in git, the Rust finds the same 1,380 changes the TypeScript did.
- Times: finding the changes after one edit was 5.8 ms, is under 0.4 ms. A look at the whole file (Save, leaving the page) is about 20 ms. After an edit settles, every list is written out again as before and the document is told:
  up to 20 ms, once, when idle, where it was 5.8. No frame rate was measured.

Reused: the rules of `changes.ts`, the guarded saving, the kept unsaved work, Clay's undo.
TypeScript left: the hand-over to the document, the fetches and the asking; the undo rows, which live in the editor's store.
Not yet: an edit written only at `save()` (roads, groups, settings) counts to the step it is written in, up to 1.5 s later.

## Step 5, clay-host

- `wasm/clay-host`: a small web server in Rust with no outside crates. It gives out the editor, `public/` and the projects, takes the Saves, watches folders, and listens on this machine only, with a key made at each start.
- `tools/host/helper.mjs` runs the dev server's own plugins without Vite (`shim.mjs`), for what starts Python, Blender or Node. `clay-host` starts it when first asked and passes those requests on.
- `tools/vite.host.config.ts` builds the editor for it in about two seconds, into `dist-editor/` (not in git). `src/core/served.ts` says a server keeps this page's files: twelve files asked "is this the dev server?" for that, and ask it instead.
- `src/platform` is the one door for what differs by where it runs. `src/editor/watch.ts` shows a file that changed on the disk: models through `PlacedAssets.renew`, textures through the shared loader (`renewLoaded` in `src/render/ktx2.ts`, kept in the editor's build only) and plain pictures (`src/render/renewTexture.ts`).
- Proof: `samecheck.mjs` asks both servers the same hundred or so things and holds answers and files against each other. `hostcheck.mjs` runs the real editor on it with no Vite, on a clone: a project made, edited, saved, opened again; a model and the roads' texture changed on the disk; the city opened and saved twice with nothing else changed.
- Found on the way: with the helper running, the list of baked roads was a 404; the helper took its own folder for the project's. Both fixed, the first is in the check.
- The first Save of any world also tidies `blocks`, `powerLines`, `substations` and `rail` (order, middle points, the railway's sums). The dev server's does the same; it was so before.

Reused: every address's own code in `tools/vite.*.ts`, `PlacedAssets.renew`, the shared texture loader, the blank template.
TypeScript left: the page's side (fetches, the event stream, three.js textures) and the helper's plugins, which start other programs.
Not run: a real bake through clay-host (it would write the city's roads); its state is read and the same code starts it. The hair editor's page still needs Vite. Changed tables, screens and graphs show after the next `build:host`. No frame rate was measured.

## Step 6, the desktop apps

- `apps/desktop/electron` and `apps/desktop/tauri`: a window on `clay-host`, which each starts with `--shell` and which ends when they do. `carry.mjs` gathers what both carry: the built editor, `clay-host`, the blank template, icons and the texture decoder.
- `wasm/clay-host/src/places.rs`: projects in a folder of their own (`--projects`), and those opened from anywhere, asked for on standard input by the app alone. They are listed, watched and saved in place.
- `src/platform` says which app it is and whether the city is there; the start page leaves the city out where it is not.
- Proof: `apps/desktop/check.mjs` on the packed apps. Both: a project opened as the Finder opens it, and saved into its own folder. In Electron also: saved through the menu, there after a reload, no request left the machine, nothing missing, another site refused. In Tauri, the picture the editor drew was looked at.
- Found on the way: a window's title said "Clay" and not the project's name (it was read before the project named the page); quitting could end in an error box, the app taking its own stopping of `clay-host` for a crash.

Reused: `clay-host`, the blank template, the page and its keys, the icon.
JavaScript left: Electron's side, which is Electron's own calls. Tauri's is Rust.
Not built: trackpad taps; the Drive tab in Tauri. Not tried: Windows, Linux, the apps run from the checkout (`npm run electron`, `npm run tauri`), the folder dialogs by hand, Drive in Electron. No frame rate was measured.

## Step 7, building together: the host's side

- `wasm/clay-live`: the rules, with no clock and no socket. What owns a change is read from the thing's own fields (a line or an outline owns itself; something in one place belongs to its block; a move asks for both blocks), so no list of kinds is kept.
- `wasm/clay-host/src/live.rs`: one room a project. News go out as server-sent events, edits come in as requests. The room alone writes `world.json` while it is open, takes in what another program changed there, and keeps claims, drafts and history in `live.json` and people in `people.json` (sums of keys, never keys).
- A guest reaches the page, their own project's files and its room; the city's tools, the other projects and their list are refused.
- Proof: nine tests in `clay-live` (4,000 random moves by three people end the same everywhere), and `tools/host/livecheck.mjs` with four people on a real `clay-host`.

Reused: `clay-doc`, `clay-host`'s door, files and JSON.
TypeScript left: none in this part.

## Step 7, building together: the editor's side

- `src/editor/live/room.ts`: the page in its project's room. An edit shows at once and is sent a moment later, one post at a time; the news are laid under what this page has not sent (`clay-doc`: `mine`, `hear`, `back`, `whole`, `quiet`), then into the rows by `takeTheirs`, so an undo takes back one's own work only. Nothing is laid in during a drag. Cut off, the page goes on, and what was made goes up thing by thing with the numbers of the claims held then.
- `Share.tsx`, `over.ts`: people's initials and Share in the top bar; People, Blocks, Waiting and History; names in the view where the others are and on what they picked; a line round each held block. Click a person to fly to them.
- A project nobody was invited to keeps its Save. The first invitation opens the room, and from then on it is saved as it is made.
- A module may say its rows with nothing else done (`rows`) and be told the order (`laid`): assets and lights do.
- Changed on the way: one light, and one group of a layer, is now a thing of its own; before, all of a project's lights were one claim.
- Proof: `clay-live`'s `pages_end_as_the_room` (three pages, 60 rounds of 400 random moves, refusals and falling behind among them), and `tools/host/togethercheck.mjs`: two real editors through a line that is cut, both pages and the file compared after each part.
- Found on the way: whoever was taken out was never told; the plants' check had been broken since step 5 (it had no Vite values).

Reused: `takeTheirs`, the editor's menus, faces of its style, the blocks' numbering, `clay-host`'s room.
TypeScript left: the event stream, requests, the store's rows and the panel. Which edits are this page's, and laying others' under them, is Rust.
Not built: a long road claimed a stretch at a time; only the part of an edit inside another's block waiting. The city is not joined, only projects. Each tab keeps two of the browser's six connections to one address open. No frame rate was measured; the names in the view are drawn only while somebody else is there.

## Step 7, other machines

- `wasm/clay-host/src/far.rs`: the owner's switch, this machine's certificate, invitations with its sum, and another machine's project opened here. `wire.rs`: a connection, plain or encrypted; `http.rs` speaks through it. `Req.far` says which, and `door.rs` never takes the owner's key from there.
- What the program keeps for a person is in `~/.clay`, which only their account can read: its certificate and key, and the ways in to other people's projects. Nothing is made there until the switch is turned on or a project is joined.
- Downloaded: `rustls` and `rcgen` with `ring`, about twenty small libraries. `ring` is marked as having no key exchange against quantum machines; the other choice needs more tools to build.
- Proof: `tools/host/farcheck.mjs` (not invited, the owner's key, a machine in another's place, not encrypted, three hundred silent connections, a 20 MB model both ways, 150 edits, switched off, a company's certificate), and `togethercheck.mjs --far`.

TypeScript left: the switch and the paste box.
Not done: two real machines; Windows and Linux; a limit for each address that knocks (three hundred silent ones hold the places for other machines for ten seconds; the owner's own pages go on).
Next: step 8, scripts on blocks.

## Roles for any team

The roles are viewer, builder, admin and owner, as many of each as a team likes, changed from People under Share. Whoever is at the machine itself is an owner nobody can take out. Admins and owners will add scripts, builders use them. The website and its docs are step 11 of the plan (D12).

## Step 8, scripts: where they are kept

A project's scripts are files in its `scripts` folder, read by everybody in it and written by admins and owners only; the host decides that before a request is read (`for_guests`), and never saves one over a version somebody else changed. Proof: `tools/host/livecheck.mjs`.

## Step 8, scripts: running them

- `public/clay`: what a script imports (`script.js`), all it can do (`script.d.ts`) and the guide (`scripts.md`). The window shows those same two texts, and the website will take them from there.
- `src/script`: reading and keeping scripts (`files.ts`), and running them (`run.ts`), which knows nothing of the editor. `src/editor/scripts`: Play, the Scripts window, and the Scripts parts of Properties for a placed thing and for the floor's blocks.
- Drawn by what was there: `placedAssets.moveAll` moves the instances of what a script changed, and the lights' book takes a script's values over its own while it plays (`LightBook.playing`).
- Reused: the document windows and list of the engine tables, the Properties items, the faults list, the host's file watch, the lights' `derive`.
- Found and fixed on the way: the space bar could not be typed in any large text box (the camera took it, `src/camera/freecam.ts`); Reset on the floor would have taken its blocks and scripts away.
- Proof: `tools/editor/scriptcheck.mjs`; two people in `togethercheck.mjs`; the dev server and the host alike in `samecheck.mjs`.
- A thousand things moved in one frame take 0.4 ms of the page's time, on this machine. Nothing runs while nothing plays. The frame rate with many scripts was not measured.

TypeScript left: it runs people's own JavaScript, so it cannot be Rust; the window; who is near, ten times a second over the scripts that ask.
Next: step 9, plugins.

## Step 9, plugins: the proof first

`tools/host/jailcheck.mjs` (row `jail`): a hostile plugin shut in a worker inside a closed frame, against a server that counts what arrives, in Chromium, Electron and WKWebView (by a few lines of Swift). Each is tried from an open page first, so that a check that counts nothing cannot pass. Nothing arrived. In Apple's view it can open a cache, but one of its own with nothing of ours in it.
Not tried: Tauri's own window, WebView2 on Windows, WebKitGTK on Linux.

## Step 9, plugins: built

- `src/plugin`: what a plugin is given (`face.js`), the closed frame and worker it runs in (`frame.ts`; the jail check runs these very texts), starting, stopping and permissions (`run.ts`), its files (`files.ts`). It knows nothing of the editor.
- `src/editor/plugins`: what each call does (`host.ts`), which run (`store.ts`), the window (`Plugins.tsx`), panels and tool options (`Pane.tsx`), those that come with Clay (`builtin.ts`: the plants).
- `public/clay/plugins.md` and `plugin.d.ts`: the guide and the reference, shown in the window; the website will take them from there. The guide's three examples are run as printed.
- An edit by a plugin goes through the rows as a person's does: one undo step, all of it or none.
- Reused: the Scripts window's code box, guide and list; Properties items; the dock's tabs; the file watch; the brushes' strokes.
- Found and fixed: a plugin said "got it" before it ran, so one that hung was never stopped. `draw.ts` and the path kinds loaded each other in a ring that held by luck; what they register is now in `drawKinds.ts`, which loads nothing.
- Proof: `plugincheck.mjs` (a thief, a loop, a flood, a forged message, one asking for more), `plantscheck.mjs` (the plants in the city), and lines in `livecheck` and `samecheck`.

TypeScript left: it runs people's own JavaScript and hands messages over; the window.
Not measured: the editor's frame rate with many plugins. Not tried: a plugin's edit while two people build; a real site over the network.
Seen, not this step's: `mergecheck` ends with six of the railway's clearances changed (`rail.made.clear`) and a station's fields in another order.
Next: step 10.

## Step 10, giving it out: backups, and many people at once

- `wasm/clay-host/src/backups.rs`: the world as it was, kept before each write over it (a Save, and the room's own), thinned as it ages, brought back through the room so that everybody has it at once. For admins and owners (`for_guests`).
- Share has a Backups tab, there also for somebody alone in a project.
- Reused: the room's way of taking in a world file changed on the disk (`from_file`), which brings one back; `whole`; Share's rows and its two-press button.
- Not in the dev server, which is for work on Clay itself: `samecheck` leaves the backups folder out of what it compares. The city's own world has no backups either: git has it.
- Found and fixed: a backup made just before one is brought back was thinned out at once if another was close to it in time.
- Proof: `backupcheck.mjs` (row `backups`), `manycheck.mjs` (row `many`), lines in `livecheck.mjs`, tests in `backups.rs`.
- 150 people at once did not work: 256 connections are the host's limit.

TypeScript left: the tab.
Next: signing, installers and updates.

## Step 10: Mac installers, unsigned (Kobina's call, 31 Dec 2026)

- `apps/desktop`: `npm run electron:pack`, `npm run tauri:pack`, `npm run dmg`: `out/installers/Clay-<version>-mac-arm64.dmg` (Electron, 166 MB) and `…-small.dmg` (Tauri, 48 MB). Made with the Mac's own `hdiutil`: nothing was downloaded.
- What Rust builds names the home folder of who built it (91 times in `clay-host` alone, and in some thirty wasm files): `carry.mjs` puts other letters of the same number in its place, and signs again.
- Licences: the page's by Vite's own list, the Rust parts' from cargo (`licences.mjs`), Inter's, Electron's and Chromium's.
- Proof: `node check.mjs --dmg` puts each on from its installer and runs the whole desktop check on the copy. macOS's own check (`spctl`) refuses both, as it does anything unsigned: that is the warning.
- Not tried: another Mac, macOS 13, 14 or 26, the warning itself clicked through. Not made: Intel, Windows, updates. Both apps are called Clay, so one put in Applications takes the other's place.

## Step 10: updates by themselves, Intel Macs, signing in with Google (31 Dec 2026)

- `wasm/clay-host/src/update.rs`: fetches with the system's `curl`, checks with `ring` (both there already), swaps the app after it has closed, puts the old one back if that fails. The shells only pass `--app` and leave when told (`leave`). `src/editor/update.tsx`: the Update button, the menu row, the switch in Settings. `apps/desktop/release.mjs`: the key, the list, the release on GitHub. Nothing was published and no key was made: both are Kobina's.
- `wasm/clay-host/src/google.rs`, with `far.rs` (the way in), `live.rs` (who it is), `door.rs` (the one door open to strangers). Reused: the invitations, the pinned certificate, `curl`, Share's rows.
- `--arch=x64` for `electron:pack` and `tauri:pack`; `dmg` makes an installer of each app that is packed.
- One version for all: `carry.mjs` stops if `package.json`, `tauri.conf.json` and `clay-host` disagree.
- Proof: `apps/desktop/updatecheck.mjs` (both apps really brought from one version to the next; a list signed by another, a spoilt file and an older version refused), `tools/host/googlecheck.mjs` (row `google`), tests in both Rust files, `check.mjs --dmg [--arch=x64]`.
- Found: the apps would not start at first, as `clay-host` ends on an argument it does not know.
- Not tried: Google itself; an update from GitHub itself; a real Intel Mac.
- Found: Save did nothing in a blank project once `EditorHost` had an optional `saveAlone`: `blank/bare.ts` answers for whatever it has not got with a stand-in, which is truthy. An optional member that is asked `if (host().x)` has to be named there as undefined. `backupcheck` catches it.

TypeScript left: the button, the window, the page of projects.

## The desktop window's own bar (D13, 31 Dec 2026)

- `src/platform/bar.ts`, `bar.css`: Clay's top bar takes the title bar's place, 46 px as on the web. Nothing of it runs in a browser.
- Electron: `titleBarStyle: 'hidden'`. Tauri: the overlay style, with one capability for moving and zooming the window.
- Found: macOS puts the buttons back in its own place whenever a window's title is set, and Tauri does not notice. `again` in `tauri/src/main.rs` has the view drawn again, which puts them in ours.
- Proof: `check.mjs` measures the bar in both apps, in and out of full screen in Electron, and that Tauri refuses the page any other command. Seen: Electron's window with its buttons. Tauri's buttons were measured in the running app (18 px from the left, in the middle of the bar), not seen in a picture; its full screen was not tried.

TypeScript left: two attributes and a style on the page.
Next: build targets (D14) want research first; then the website and its docs (D12).

## Updates switched on, build targets, sign-in (31 Dec 2026)

- **The update key** is made. Its public half is in `wasm/clay-host/src/update.pub`; the secret half is outside the repository.
- **Packed from a clean copy.** The first installers held another session's unfinished car interiors, because everybody works in one folder. `release.mjs publish` now refuses anything but a clean copy of a commit that is on GitHub.
- **Sent file by file.** The first upload died after nine minutes on a slow line. It now goes into a draft nobody sees, goes on where it stopped, and is public only when every file is there and whole.
- **Four checks failed with nothing wrong**: the screen was locked, so no full screen, and web views asleep. The same files passed when it was unlocked. `check.mjs` now says so and stops.
- Checked on the files that are sent: `check.mjs --dmg` for both chips, `updatecheck.mjs`.
- **Build targets** researched: [docs/research/targets](../research/targets/README.md). **Sign-in without a set-up**: D15 in [the plan](../research/studio/README.md). Both wait for Kobina.
- Not tried: an update from GitHub to a newer version (it needs a second version), a real Intel Mac, another Mac.

## Our own icons, and the quick row (31 Dec 2026)

- **Clay 0.1.0 is out**, and a packed Clay reads its list from GitHub: up to date.
- **Icons** (`src/editor/frame/drawn.tsx`, in the registry as `g:<name>`), after Kobina's pictures: car as the game draws it, parts (a door in the parts'
  colours), panels, pack preview, mesh, see through, rig, pose, motion, hand, foot; triangle, joined triangles, face, object, material; the car's piece, part and
  wheel redrawn. First drawn with a 1.6 line, which was too thick for him: **the family's line is 1.15**. Used in the vehicle, model, people and Adam windows.
- **The quick row** (`src/editor/ui/QuickMenu.tsx`): over a right-click menu (the menu leaves it room at any edge) or alone after a selection.
- `tools/editor/quickcheck.mjs`: thirteen checks on the blank editor, nothing saved.

TypeScript left: icons, buttons and where they stand; nothing here computes.

## The vehicles' menu folded, and a project exported for the web (31 Dec 2026)

- **The menu**: Change, Select and View open as rows of their own. 306 px, where it filled the window. Nothing left out. **The mesh icon** is in a square.
- **Build targets, step A** ([as built](../research/targets/README.md)). One exporter, in Rust (`wasm/clay-host/src/export.rs`): the dev server starts it too.
- The editor and the exported game share the scene and the scripts' stage: taken out of `src/editor/blank` and `src/editor/scripts` into `src/player/scene.ts` and `src/script/stage.ts`.
- **Found on the way**: the library's own models need `public/textures/props*` (1.6 MB), which the desktop app did not carry. **In Clay 0.1.0 those models do not show.** `carry.mjs` takes them now; the next release has the fix.
- Checks: `exportcheck.mjs` (new), more in `samecheck.mjs` and `quickcheck.mjs`; the first and the last are in `npm run check`.

TypeScript left: the player's page (WebGL, the DOM, the order of loading), the Builds page and the two addresses of the dev server. None of it computes.
Next: step B, Mac and Windows in the shell, with the city measured in Chrome and in Electron on all four presets first.

## A project made into an app for the Mac (31 Dec 2026)

- **Build targets, step B, the Mac** ([as built, with the numbers](../research/targets/README.md)): an Export row for each target that can be built; the app is Clay's own Electron with the game in it. Reused: the web export whole, `carry.mjs`, Clay's icon.
- The city costs the same in Electron as in Chromium on all four presets (`tools/perf/shell.mjs`, new).
- Checks: `maccheck.mjs` (new, in `npm run check`), from the checkout and out of a packed Clay; `exportcheck` presses the button too; `samecheck`, clay-host's tests, `borders`, `corecheck`, and the packed app's own check.

TypeScript and JavaScript left: the game's window (Electron's own calls) and the Builds page. The exporter is Rust.

## ... and into a folder for Windows (31 Dec 2026)

- [As built](../research/targets/README.md): Electron's files fetched once and held to their sum (downloaded with Kobina's yes), the program given the game's name and icon by our own Rust (`wasm/clay-host/src/pe.rs`). Reused: the Mac's window, the web export, the updater's fetch.
- Checks: `wincheck.mjs` (new, in `npm run check`; it reads the program with electron-packager's reader), `exportcheck` presses the button, and a packed Clay made a game for Windows.
- **Not opened on Windows.** A test game to try is made in `apps/desktop/out/Clay test for Windows.zip` (not in git).

Next: the Windows game opened on a PC. Then step C, the trial of one view (wgpu: a download, to ask for).

## One view drawn without a browser: the trial (31 Dec 2026)

- **Build targets, step C** ([as built, with the pictures compared](../research/targets/README.md)): `engine/native`. wgpu was downloaded with Kobina's yes. Reused: `clay-host`, the places of `tools/perf/waste.mjs`, the browser of `tools/lib.mjs`.
- **Wrong on the way, and found only by laying the pictures on each other**: the sun's shadow map was not bound (a list of one, named without its `[0]`); Chrome's WebGPU drew nothing at first (it takes 8 vertex buffers, six programs used more) while its time looked splendid; source and destination of the blending were swapped, which showed on the street and not at Makola; Low's edge smoothing was missing. **Times taken before these were put right are thrown away.**
- A `flat` value is the last corner's in WebGL and the first one's in WebGPU: the triangles are turned round by one corner at load.
- **Result**: Chrome over WebGPU takes 19 to 25% off High's and Ultra's frame, native 7 to 16%. The gain is WebGPU's, not the missing browser's.
- Run: `node engine/native/tools/record.mjs --to=<folder>`, `page.mjs`, `hold.py`, and `race.mjs` for the times.

JavaScript left: the recorder (it hooks the page's own WebGL calls) and the tools that open browsers. Python: the picture comparison, a tool.

## The web export finished: icon, loading picture, full screen, touch (31 Dec 2026)

- [As built](../research/targets/README.md). Reused: `FreeCamera.bindTouch` and the gestures of `MouseNav`, which had no buttons in a game; the stick is new, as neither had one.
- New: `src/player/shell.ts`; `icon.png` and `loading.jpg` of a project on both servers (`export.rs`, `routes.rs`, `tools/vite.projects.ts`).
- Proof: `tools/host/exportcheck.mjs`, with a phone's size and two fingers at once.
- Nothing new runs in a frame but one test of the stick. Frame rate not measured.

TypeScript left: the page's own buttons and fingers, and fitting a picture, which is the browser's decoder and canvas.

## Updates from GitHub itself, and Release Please (31 Dec 2026)

- **A demo release** (`apps/desktop/updatedemo.mjs`): a pre-release, so no Clay out there is told of it; its list is signed with a key made for the one run and stays on this machine. The release and its tag are removed at the end.
- **What it found**: a download had about five minutes in all, and began again from nothing six hours later, so on a slow line Clay never updated. Now it goes on for as long as anything comes, from where it stopped, also after Clay was closed (`update.rs`, `bring`). The Windows export's files come the same way. 0.1.0 still has the fault: on a slow line its next version is fetched by hand.
- **Release Please**: `.github/workflows/release-please.yml`, [how a version goes out](../releasing.md), the rule for commits in `CLAUDE.md`. `release.mjs publish` now needs its draft, and takes its notes from there.
- Not done: a whole release by the new way (its pull request is open, for Kobina to merge).

## A whole game's folder opened in the installed app (31 Dec 2026)

- File, Open Project takes the city's own folder. `clay-host` then gives out that folder's built editor at `/`, with its files, Saves and tools, and remembers it in `~/.clay/game.txt`; the start page has the row it had in a checkout. `places.rs` (`CITY`, `whole_game`), `routes.rs` (`game`).
- It is the folder's own editor that opens, not the app's: the city's code is the city's. It needs `npm run build:host` there once, and again to see newer code.
- Only this machine's owner reaches it; a guest of a shared project does not.
- An app opened from the Finder is not told where Node is: the tools ask the person's own terminal (`helper.rs`).
- Proof: `tools/host/hostcheck.mjs --as-app`.

## 31 Dec 2026: the box scripts are written in

Asked for: writing scripts as in WebStorm, in its Cobalt colours, presets, IntelliJ schemes taken in. Notes and decisions:
`docs/research/script-editor/README.md`.

- `src/editor/code/`: CodeMirror 6 in Scripts and Plugins, fetched when first opened (245 KB packed). `scheme.ts` reads an `.icls` into our
  JSON; `keys.ts` is WebStorm's keymap as a table; `help.ts` and `talk.ts` are the page's end of TypeScript's language server.
- `wasm/clay-host/src/code.rs` starts `tsc --lsp` in a folder of its own with only Clay's reference in it, for the owner of the machine only.
- The server has no fix for a misspelt name yet: ours takes the nearest from the names it lists. It renames an import as an alias unless told
  `useAliasesForRenames: false`.
- Scripts has a Console tab (console.log, with the line); Save writes every changed script. Settings has a page Code.
- The desktop app carries TypeScript's program for its own kind of machine (28 MB on disk). Intel Macs and Windows: not fetched yet, coloured only.
- TypeScript left: all of `src/editor/code` (CodeMirror's objects, the page's messages; the XML is read by the browser's own reader).
- Checks: `tools/editor/codecheck.mjs` (new, in `npm run check` as `code`), `scriptcheck`, `plugincheck`, clay-host's 17 tests.

## 31 Dec 2026: scripts in Rust, and Find as in Kobina's WebStorm

- `public/clay/clay.rs` is what a script uses; `wasm/clay-host/src/native.rs` builds it with the person's rustc; `src/script/native.ts` runs it as
  any other script (`Run` does not know the difference). `Thing.give` and `take` carry many places at once; through the scripts' own faces it was
  four times slower than now, and slower than JavaScript.
- TypeScript left: `native.ts` and `give`/`take` (they hand over between the page's objects and the module's memory).
- `src/editor/code/Find.tsx`: Find and Replace after his picture, over CodeMirror's search: where to look, Exclude, capitals kept, searched before.
  Under the code: the scheme's dot, LF, UTF-8, what a line is set in by (read from the file), a lock.
- `apps/desktop/out` is out of the type check: the app carries TypeScript's own `lib.dom.d.ts`, and two of it broke every event's type.
- Two sessions building `dist-editor` at once break each other's checks: `CLAY_PAGE=<folder>` gives `codecheck`, `nativecheck` and `scriptcheck` another.
- Checks: `tools/editor/nativecheck.mjs` (new, `native` in `npm run check`), `codecheck` (Find, set in, lock).
