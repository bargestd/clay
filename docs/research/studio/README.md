# Clay as an engine others can use: blank projects, building together, desktop apps, plugins

31 Dec 2026. Kobina asked for an audit of our code against five areas, the worst knots first, then a plan taken a step at a time.
The page to look at and answer on is [`page/index.html`](page/index.html); on the dev server it also opens a live try-out
(`/playground/studio.html`), made from the empty-floor editor.

| Report | Holds |
|---|---|
| [`01-desktop.md`](01-desktop.md) | Tauri, Electron, web views, the local program, how Figma and VS Code do it |
| [`02-live-sync.md`](02-live-sync.md) | Figma, CRDTs, ready-made servers, how engines share a level, locks |
| [`03-packages-scripts-plugins.md`](03-packages-scripts-plugins.md) | Workspaces, blank templates, scripts, plugins, setup, assets, licences |
| [`04-later-trim-chromium.md`](04-later-trim-chromium.md) | Set aside: a lighter Electron |

Counts below were taken from the code at `4905f9d4` by search and an import trace (static imports, tracked files). Lines marked **tried** were
run on this Mac. Sizes: S is days, M a week or two, L several weeks. They are guesses.

## 1. The audit: worst knot first

### Knot 1. Edits are changed in place, so nothing can be sent, refused or owned

- The world's edits are one object (`WorldEdits.data`, `src/data/worldEdits.ts`). **73 files** reach into it.
- There is no moment at which "an edit" exists as a thing. It is worked out afterwards by comparing the whole object with what was read
  (`changesOf`, `src/data/changes.ts`). A person can only be stopped, credited or undone where edits exist one by one.
- Undo is a stack of 60 pictures of every entity (`HISTORY_LIMIT`, vendored `state/store.ts`). With two people, my undo would take back your work.
- `changesOf` treats most things as wholes: two people changing one bridge's width and colour clash. `sculpt` is one 1.2 MB value.

*Blocks:* live work, claims, roles, plugins, history by name. **This is the one to fix first among the deep ones.**

### Knot 2. The engine's back end is the dev server

- **18 addresses** (`/__world`, `/__asset`, `/__bake`, `/__model`…) live inside Vite plugins in `tools/`. They save, bake, start Blender, Python and Node.
- A built editor has none of them: it can only save into the browser. So there is nothing for a desktop app to ship.
- None of them asks who is calling. That is fine on one's own machine and wrong the day a second person connects.

*Blocks:* desktop apps, the local program, live work.

### Knot 3. The engine imports the editor

- `src` is **one knot of 25 folders**: each can reach every other in a circle. No folder can be lifted out as a package today.
- 25 of the game's own files import editor code at run time (50 imports): roads (`src/roads`, `src/workers/drawnRoads.ts`), placed assets (`src/render/placedAssets.ts`),
  sounds, bridges, people's rigs. Most want small pure files that only happen to live under `src/editor/vendor`.
- `main.ts` is 2,696 lines with 156 direct imports. It is the engine's start, the city's start and the wiring between them.

*Blocks:* the package split, a small blank project.

### Knot 4. The city is inside the engine

- **Tried:** the empty-floor editor (`playground/editor.html`), which loads no city, still opens with **296 entities**: 70 landmarks, 67 mall
  shops, 56 parts of the sea, 16 footprints. They come from code, not data (`src/editor/seed.ts` and the modules' own seeds).
- It imports **910 files**. `src/render/engine.ts` does not exist: there is no "just the engine" to import.
- `EditorHost` (`src/editor/host.ts`) is the only seam, about 100 members, and most name one city system each (`mall()`, `beach()`, `fountains()`).
- The grid is 116 × 68 blocks of 500 m, from the city's `manifest.json`. Data is read from fixed paths (`/data/v1/…`).
- Quality has 376 fields, many for one city feature. Every crate but one is called `accra-…`.

*Blocks:* blank projects, a template, outside contributors.

### Knot 5. A block's lock has no owner

- It is one yes/no in the world file (`blocks["ci,cj"].locked`, `src/editor/blockMeta.ts`). No name, no time, no role; anyone can take it off.
- It is asked in the view, the Blocks window and the map. It is **not** asked where edits are written, so a change made another way (a row in
  Entities, a script, a path that crosses the block) is not stopped. *Found by reading, not tried.*
- Others learn of it only after a Save and a reload.
- "Isolated" and "locked" are mixed: a locked block cannot be isolated. With claims, looking at it alone should still be allowed.
- No block is locked today, so nothing has to be carried over.

### Smaller ones

| | Found | Matters for |
|---|---|---|
| Rust | 48 crates, 48 lock files, no workspace: each builds its own copy of everything. 46 share one release profile; two differ | setup, disk |
| Pins | No `rust-toolchain.toml`; the version of `wasm-bindgen` is pinned in the crates only | setup |
| Browser stores | `localStorage` in 36 files, `indexedDB` in 3, keys starting `accra.` | two projects open at once would mix |
| Files | Nothing opens a folder or file on the drive today | drive browser |
| Build-time lookups | Screens, tables and extensions are found by `import.meta.glob`: adding one means building again | plugins |
| Records | `cityWater` has no ids; everything else in a list has | live work |

### What we already have, and will use

| We have | Becomes |
|---|---|
| The empty-floor host (`src/playground/editor.ts`) | the blank project, once the city's rows are out |
| `changes.ts`, `editFile.ts`, `tools/guard.mjs`, `kept.ts` | the shape of an edit, laying mine over yours, and work kept through a crash |
| `AccraModule`, `extensions.ts`, `definePath`, `game.kit`, the graph nodes | the plugin and script surface: they are registries already |
| `CompactTabbedView`, the Assets browser | the list's tabs and the look of the two new ones |
| `tools/core/corecheck.mjs` and `npm run check` | where the "engine must not import editor" rule is enforced |
| 47 of the 48 crates already build as plain Rust libraries as well as wasm; their tests run natively | the same crate can bake in `clay-host` and run in the browser |

## 2. What was tried in the Mac's own web view

Tauri draws with the system's web view, so this decides how far Tauri can carry us. A throwaway window was used on this Mac (macOS 15.8.6, screen at 60 Hz).

| | Result |
|---|---|
| Shared memory with workers, threads and SIMD in wasm | works, on a `http://127.0.0.1` page |
| WebGL2: 16 textures, reversed depth, multi-draw, BC and ASTC textures | all there |
| Drawing off the page (`OffscreenCanvas`) | there |
| **WebGPU** | **not there** on this macOS. The sea and rivers on High and Ultra use it, so they would drop to the plain version |
| Folder picker | not there: a Tauri app must bring its own |
| The editor on an empty floor | opens, in about 4 s, and draws at the screen's 60 |
| The city, High, first start | ready in 43 s with a warm dev server, and drawn (one view looked at, not a look check). Its first try was still preparing materials at 55 s |

**Not measured:** any frame rate worth quoting. The Mac was busy, and its screen is at 60 Hz, so the 120 Hz limit reported by others could not be seen.

## 3. Decisions

### D1. Desktop: one app, two shells, one local program

**Electron is the main desktop app, Tauri the second**, both opening the same editor from the same local program, `clay-host`.

- Tauri's speed is in its Rust side, not in drawing: the page is drawn by the system's web view. On a Mac that view is held near 60 frames
  a second unless a private switch is used, and has WebGPU only from macOS 26 ([report](01-desktop.md)). Our target is 120.
- Electron is the browser we already measure in, on every system.
- **Both get the same native speed**, because the heavy Rust work sits in `clay-host` and not in either shell.
- *Turned down:* only Tauri (our target and the sea fail on many Macs); a second renderer in native `wgpu` (a rewrite); Tauri with Chromium inside
  (still an alpha; looked at again when it is not).

Kobina leans to native. This keeps that: the desktop app comes first and the browser follows. If the measurements in step 0 favour Tauri, the order swaps and nothing else changes.

**Built 31 Dec 2026** (`apps/desktop`; checked by `apps/desktop/check.mjs` on the packed apps). Both are a thin window: they start `clay-host`, open its page, and it ends with them. The page has no more rights than in a browser.
In `apps/desktop`, `npm run electron:pack` and `npm run tauri:pack` make a Clay.app each.

| | Electron | Tauri |
|---|---|---|
| Size on disk | 330 MB | 69 MB |
| Open a project's folder from the Finder, anywhere on the disk | yes | yes |
| Open Project… in the menu | yes, not tried by hand | yes, not tried by hand |
| Save and Undo in the menu | yes | by their keys only |
| WebGPU water | yes | not on this macOS (15.8.6) |
| Drive tab: folders and links | the browser's own folder picker, not tried by hand | not there: the web view has no folder picker |
| Trackpad taps | not built | not built |

- A project opened from outside Clay's folder is known by its folder's name and a short sum of its path. Only the app can open one: no page can ask `clay-host` for a folder.
- The apps do not carry the city, so their list of projects leaves it out. Run from the checkout they are meant to have it; that was not tried.
- They are signed by nobody yet, so another Mac will refuse them: step 10. Only the Mac was tried. No frame rate was measured: step 0 is now possible.
- Built 31 Dec 2026 (step 10): **new versions come by themselves**. `clay-host` looks at a list on GitHub at the start and every six hours, takes only what is signed with our own key (Ed25519; not Apple's), checks its sum, makes it ready beside the app, and puts it in place when Clay is closed or at once if asked. Off until the key is made (`npm run release -- key`) and a first version is out.
- Built 31 Dec 2026 (step 10): **Intel Macs**. Both apps, each from its installer, through the whole desktop check in Apple's emulator. Not tried on a real Intel Mac.

### D2. `clay-host`: the back end as one file

A Rust library with a thin program round it. It serves the editor, the project's files and the live session, watches folders and bakes on all cores.

- Desktop: the app starts it. Browser: run it yourself and open the address it prints, with no other server needed. Team: the same file on a shared machine.
- It listens on this machine only until told otherwise, checks who is asking (`Host`, `Origin`) and wants a key made at each start.
- It keeps one fixed address, since a browser ties its stored data to the address.
- **Reaching it from another machine: HTTPS in Clay itself** (Kobina, 31 Dec 2026, asked for what another company could use too), by the open library `rustls`, never encryption of our own. A small team: one machine hosts, and the invitation carries
  that machine's fingerprint. A company: the same file on its own server, with its own address and certificate. *Turned down as a requirement:* Tailscale, which every company would have to install and manage; Clay still works over it.
  Built 31 Dec 2026 (step 10): backups. `clay-host` keeps a project's world as it was before it is written over, every ten minutes while it is worked on, in `projects/<id>/backups`: all of the last hour, then one in ten minutes for two hours, one an hour for two days, one a day for a month, one a week for a year. A model deleted from the project is kept for as long as a kept world has it. Share, Backups: admins and owners bring one back, for everyone in the project; what is there now is kept first. They are on the same disk as the project, so they do not save it from a lost disk.
  Built 31 Dec 2026 (step 10): signing in with Google. An admin invites an address, or a whole company as `@company.com`; the invitation has no secret in it. They sign in in their own browser, and their Clay is given a key that lasts a month. The company's own client at Google is set up under Share, and its secret never leaves that machine. Someone is who Google says by its own number for them, not by their address; a company is Google's word (`hd`), not the end of an address. With a company's own certificate it is all in the browser. Tried against a stand-in for Google, never yet against Google itself: that needs a client of a company's own.
  Many people (`manycheck.mjs`, all on one machine): 40 at four edits a second each and 100 at two all ended with the same world; an edit reached the others in 12 and 36 ms (the middle one). 150 did not work: the host takes 256 connections at once.
  Mac installers (his call, 31 Dec 2026: unsigned first): `npm run dmg` in `apps/desktop` makes a disk image of each packed app, 166 MB (Electron) and 48 MB (Tauri), for Apple chips. The Mac warns the first time; a page in the image says how to open it. Third-party licences are in the app, and the home folder of whoever packs is taken out of it.
  Left: signing with Apple, updates, Macs with an Intel chip, Windows, company sign-in.
- *Turned down:* Rust loaded into Electron as an add-on (a build for every system, and still a copy of the data).

**Built 31 Dec 2026** (`wasm/clay-host`, no outside crates; checked by `tools/host/samecheck.mjs` and `hostcheck.mjs`). `npm run build:host` builds the editor for it, `npm run host` runs it and prints the address with its key.

- Rust has the files: the built page, `public/`, the city's edits and world, models, projects, the engine's tables and screens, and the watching. Each answers as the dev server does, request for request.
- What starts Python, Blender or Node tools (the roads' bake, the cars, hair, Adam's Wardrobe, the live road preview, the graphs) still runs the dev server's own code, in a Node helper that `clay-host` starts the first time one is asked for and ends with itself. Baking on all cores in Rust is not built.
- Folders are looked at about once a second or less, not told of by the system.
- The key is asked for once and kept as a cookie; a page from another site is refused.

### D3. Live work: the server is in charge

Every edit is a small operation. The server puts them in order, checks each, writes it down and sends it on. The latest value of a field wins.

- This is how Figma works. Shared-editing libraries (Yjs, Automerge, Loro) merge everything and cannot refuse; Loro's own guide sends exclusive ownership to a central authority ([report](02-live-sync.md)).
  Claims and roles are about refusing.
- One Rust crate, `clay-doc`, holds the records, the rules and the undo. It is wasm in the browser and plain Rust in `clay-host`, so both judge alike.
  **Built 31 Dec 2026** (`wasm/clay-doc`, `src/data/editFile.ts`, `src/editor/steps.ts`; checked by `tools/editor/daycheck.mjs` and `changescheck.mjs`). The editor's own undo still puts its rows back as before, with
  other people's changes to them laid over again (`takeTheirs` in the store); `clay-doc`'s undo by person is for the server. Nothing sends other people's changes yet: that is step 7.
- Your own edit shows at once and is taken back if refused. Working offline is allowed and laid over the newest on return.
- *Turned down:* a CRDT for the world (kept in mind for long shared text); both side by side (two undo lists, two histories); a ready-made
  server (none had Rust, offline work, per-record refusal and an open licence together).
- *What it costs:* two people changing the same field offline keep only one value. The return screen lists what lost.

**The host's side built 31 Dec 2026** (`wasm/clay-live`, `wasm/clay-host/src/live.rs`; checked by `tools/host/livecheck.mjs`): order, claims, roles, forcing, handing over, half an hour away, proposals, drafts, history, invitations, and coming back to only what was missed.
An invitation's key opens one project and nothing else. 
**The editor's side and other machines built 31 Dec 2026** (`src/editor/live`, `wasm/clay-host/src/far.rs`; checked by `tools/host/togethercheck.mjs`, with `--far` on two Clays, and `farcheck.mjs`):
- People, blocks, what waits and history are under Share in the top bar. A project nobody was invited to keeps its Save.
- The owner turns on "Other machines" (or starts `clay-host --share`). Until then Clay listens on this machine only. From another machine nothing is shown to who was not invited, and the owner's own key opens nothing.
- A teammate pastes the invitation where their own Clay lists projects. Their Clay checks that the machine is the one the invitation names before it says anything, then passes the project on; the page itself never leaves their machine.
- A company starts the same file on its server with its own certificate: `clay-host --share --far=0.0.0.0:443 --cert=<file> --cert-key=<file> --name=<its name>`. Its people come in by any browser. The owner works on the server's own address, through `ssh -L 5280:localhost:5280`.
- **Not yet:** a long road is held whole and not a stretch at a time; a proposal waits as a whole, not only the part inside the other block; both sides must run the same version; across the internet the host's port must be reachable (a server, a router's setting or a VPN); not tried on two real machines, only on two Clays on one.

### D4. Claims

- A claim is `{ blocks, holder, number, since }`. Every edit carries the number it was made under; the server checks role, claim and number in one step.
- **A block is claimed before it is touched** (Kobina, 31 Dec 2026; open to every builder was proposed). To keep that from being a chore, the first edit in a free block claims it and says so. A claimed block is read-only for others and still changes live before their eyes.
- Several blocks are claimed all or none.
- Closing the laptop does not lose a claim. After 30 minutes away, others may take it.
- **An admin or owner can release or hand over any claim.** The number goes up, so late edits from the old holder are refused, but kept for them as a draft. It is written in the history with both names.
- **Things that cross blocks own themselves** (Kobina, 31 Dec 2026: "the superior more modern industry standard"; "every block free or yours" was proposed):
  - A road, bridge, river or power line is a record of its own with a claim of its own. You claim the road, not the six blocks under it, and its neighbours go on working. This is what Unreal does with [One File Per Actor](https://dev.epicgames.com/documentation/en-us/unreal-engine/one-file-per-actor-in-unreal-engine): the thing is what is checked out, not the part of the map it stands in.
  - Long ones are claimed a stretch at a time, junction to junction, so one person never holds a whole highway.
  - What it does to the ground (levelling, kerbs, cleared grass) is a layer worked out from it and never painted into the block. Unreal's [landscape spline layer](https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-splines-in-unreal-engine) does the same. So it still updates inside a block someone else holds, and undoing the road puts their ground back.
  - Taking it **into** a block somebody else holds is a proposal: they see it drawn, and accept it or send it back. Everything outside that block goes in at once. *(Our own addition; not found in another engine.)*
  - Rejected: whole-map claims, and giving the thing to the block its middle is in (how World Partition loads things, not how it shares them).

| | Look | Edit open blocks | Claim | Force, hand over | Invite viewers and builders | Add and change scripts | Make admins, delete project |
|---|---|---|---|---|---|---|---|
| Viewer | yes | | | | | | |
| Builder | yes | yes | yes | | | uses those there are | |
| Admin | yes | yes | yes | yes | yes | yes | |
| Owner | yes | yes | yes | yes | yes | yes | yes |

**The engine is for any team, not for one person** (Kobina, 31 Dec 2026: "This engine will be made available to other people and their own teams so it should not be about me. Admins and super admin"). So:
- Kobina, the same day: "Instead of Super admin, let's call that role Owner".
- There is no single owner. A team has as many owners as it likes; an owner makes the others. Nobody takes out or changes their equal.
- Whoever works on the machine the project is on is an owner nobody can take out, since the files are in their hands anyway. Reaching that machine from others is their switch.
- A script runs on the machine of everybody who opens the project, so admins and owners add and change them, and builders use the ones that are there.

### D5. Packages

One repository. Arrows go one way; a check fails otherwise, and one check builds the template with the city and the editor taken out.

```
engine-contracts  <-  engine-core  <-  engine-editor  <-  engine-web, engine-desktop
                          ^
                          +---- game-template, games/accra
```

```
packages/
  engine-contracts/    types and schemas only: records, operations, PlatformHost, scripts, plugins
  engine-core/         renderer, streaming, physics, sound, graphs, kit. No city, no editor
  engine-editor/       the editor, the list and its tabs, windows
  engine-web/          the browser target
  engine-desktop/      electron/  tauri/        thin: windows, menus, haptics
templates/game-template/
games/accra/           the city: its systems, landmarks, data, pipeline
crates/
  clay-doc/  clay-host/  clay-bake/             new
  engine/…  city/…                              today's 48, sorted by who needs them
Cargo.toml  rust-toolchain.toml  package.json
```

```toml
# Cargo.toml
[workspace]
resolver = "3"
members = ["crates/*", "crates/engine/*", "crates/city/*", "packages/engine-desktop/tauri"]
[workspace.dependencies]
wasm-bindgen = "=0.2.129"
[profile.release]            # the browser's modules, as 46 of 48 crates have it today
opt-level = 3
lto = true
codegen-units = 1
panic = "abort"
[profile.native]             # clay-host: one bad file must not end the program
inherits = "release"
panic = "unwind"
```

- `engine-core` lists what may be imported in its `exports`; anything else is refused by TypeScript and Vite.
- A game registers its systems with the engine. `main.ts` splits into the engine's start and `games/accra`'s list.
- We stay on npm. pnpm is stricter about undeclared imports, but it is one more thing to install and our own check covers the rule that matters.
- *Turned down:* separate repositories (every change across the seam would need several pull requests).

### D6. A blank project

`npm create clay my-world`, or **New project** in the editor's start screen. What a project is:

```
my-world/
  clay.project.json     name, engine version, block size, grid, plugins, quality
  world/                settings.json, and blocks/<x>,<y>.json as they are made
  assets/               imported files, each with a small .clay.json beside it (its id, licence, how it was imported)
  scripts/  graphs/  screens/  tables/
```

- It starts with a floor, a sky and a sun, and one block round the middle. **Add block** makes the next one beside it.
- One file a block means two people's work rarely meets in git. The city keeps its `world.json` until it is moved by a script that proves both read the same.
- The template ships its own small assets, with their licences. It needs none of the city's 2.7 GB.

**Built 31 Dec 2026** (`project.html`, `src/editor/blank`, `tools/vite.projects.ts`; checked by `tools/editor/blankprojectcheck.mjs`). What differs from the above:

- One `world.json` a project, not a file a block: saving compares one file with the one it was read from. The split comes with live building (D3, D4), which needs it.
- `clay.project.json` holds the name, the engine's version, the block size and the grid. Plugins and quality are added when something reads them.
- No `scripts/`, `graphs/`, `screens/` or `tables/`. Those windows still save into the city's folders, so a project does not offer them, nor Play, sounds or trigger areas.
- It has a sky and a sun, a floor, lights, and models from the engine's library or imported. Roads, walls, plants and water join when what draws them is untied from the city.
- Projects are folders in `projects/` of this checkout, not in git. `npm create clay` needs the engine published first.

### D7. What differs by platform goes through one door

The editor never asks "is this Tauri?". It asks what can be done.

```ts
export interface PlatformHost {
  readonly kind: 'web' | 'electron' | 'tauri';
  readonly can: Readonly<Record<'folders' | 'watch' | 'haptics' | 'bake' | 'menus', boolean>>;
  files: {
    pickFolder(o?: { write?: boolean }): Promise<FolderRef | null>;
    list(at: FolderRef, path: string): Promise<Entry[]>;
    read(at: FolderRef, path: string): Promise<ArrayBuffer>;
    write(at: FolderRef, path: string, data: ArrayBuffer, onto?: string): Promise<{ version: string }>;
    watch(at: FolderRef, path: string, f: (c: FileChange[]) => void): () => void;
  };
  dialogs: { confirm(o: ConfirmOptions): Promise<boolean>; save(o: SaveOptions): Promise<FolderRef | null> };
  feel(kind: 'snap' | 'step' | 'limit'): void;          // nothing where there is no trackpad for it
  bake: { start(job: BakeJob): BakeRun };                // clay-host on all cores; in a browser alone, a worker
  session: { open(url: string): LiveSession };
}
```

```rust
pub trait Host: Send + Sync {
    fn files(&self) -> &dyn Files;      // rooted: a path outside the folder is refused
    fn watch(&self, at: &Root, tx: Sender<Vec<FileChange>>) -> Result<WatchId>;
    fn bake(&self, job: BakeJob) -> Result<BakeRun>;
}
// features: "server" (default), "watch", "bake"; haptics and menus live in the shells
```

| | Browser alone | Browser with `clay-host` | Electron | Tauri |
|---|---|---|---|---|
| Open a folder | Chrome and Edge | yes | yes | yes |
| Reload a changed texture or GLB by itself | Chrome and Edge | yes | yes | yes |
| Bake on all cores | in a worker, slower | yes | yes | yes |
| Trackpad taps (Mac) | no | no | with a small add-on | yes |
| WebGPU water | where the browser has it | same | yes | by system |

A changed file is read, checked, converted as its import settings say, and swapped under the same id. If it fails, the old one stays and the row says why.

**Built 31 Dec 2026** (`src/platform`, `src/editor/watch.ts`): `kind`, `can.folders`, `can.watch`, `can.bake` and `files.watch`. A changed GLB, KTX2 or picture shows in the open page within about a second; a broken one leaves what was there. Not yet: the row saying why; a texture file whose number of layers changed, which needs a reload; pictures that do not come through the shared loader (people, plants, cars). Since step 6, `kind` says `electron` or `tauri`, and `city` whether the city is there. Menus and dialogs are the apps' own and need nothing of the page. Not built: `feel`, and `files.pickFolder` for Tauri.

### D8. The list becomes three compact tabs

| Tab | Holds | Is not |
|---|---|---|
| **Scene entities** (today's Entities) | what stands in this world | |
| **Drive** | folders you opened on this machine, and drives | part of the project. Nothing here is used until imported |
| **Project** | what this project owns: imported files, where each is used, what is missing | |

The **Assets browser** stays what it is: a library to choose from. Placing something from it adds it to Project.
**Embed or link** (Kobina, 31 Dec 2026: both, with one the default). Embed is the default. Either can be turned into the other at any time, and nothing placed has to be placed again.

| | **Embed** (default) | **Link** |
|---|---|---|
| Where it lives | a copy in the project | where it is on your drive |
| The original changes | the row says *Newer version*, and you choose **Update** | it reloads by itself |
| The original is gone | nothing happens | the last good copy is used, the row says *Missing*, and you can **Find it** |
| Someone else opens the project | works | they get the last good copy |
| Shipping | ready | **Embed all links** first; the build does it and says so |

The common practice joined up: Unreal copies in and remembers where from, so it can [import again](https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-assets-using-interchange-in-unreal-engine);
Adobe's Links panel [embeds, unembeds](https://helpx.adobe.com/indesign/desktop/add-graphics-and-media/manage-links/embed-unembed-images.html) and marks what is missing or changed;
Blender 5 [keeps linked data inside the file](https://developer.blender.org/docs/release_notes/5.0/core/), so losing the library loses nothing.
A file is known by its id, not its name, so renaming breaks nothing.

**Built 31 Dec 2026** (`src/editor/project`, checked by `tools/editor/projectcheck.mjs`). A link keeps its last good copy in the project's own files, so a missing one needs no
stand-in. Placing from the Assets browser is not written down as a list of its own: Project works out what of the library is used from what stands. Not yet: files other than models; Safari and Firefox; the build embedding
links by itself (**Embed all links** is a button for now).

### D9. Scripts on blocks and things

```ts
import { Script, prop, onBlock } from 'engine-core/script';

export default class Fountain extends Script {
  static props = { height: prop.number(4, { min: 0, max: 20, unit: 'm' }), spray: prop.asset('effect') };
  start() { this.on('player:near', () => this.world.effects.play(this.props.spray, this.entity)); }
  update(dt: number) {}                 // called only if it is written
  stop() {}
}
export const nightMarket = onBlock({       // a script on a block: runs while the block is loaded
  load(block) { block.find('stall').forEach((s) => s.set('open', block.world.hour > 18)); },
  unload(block) {},
});
```

- `props` draw themselves in Properties and as inputs in Graphs.
- Changing a script while playing keeps its props; anything else moves over in `swap(old)`.
- Scripts are glue. Loops over many things are asked for in one call and run in Rust, as our own rules say.
- A script may use Rust: a wasm file beside it, loaded by `this.world.wasm(...)`.
- **Built 31 Dec 2026** (`public/clay`, `src/script`, `src/editor/scripts`; checked by `tools/editor/scriptcheck.mjs`, which runs every example of the guide as it is printed). What differs from the above:
  - It is imported as `clay/script`, and is plain JavaScript that needs no building. A script on a block is put there under the Floor's Properties.
  - Play runs them where the editor stands. What they do is only shown: Stop puts all back, and the project is never changed. In a team everybody plays for themself.
  - "Somebody near" is where you look from: a blank project has nobody to walk about in it yet.
  - A script that goes wrong is stopped alone, and the window says in which line. A name in a world that is not one of the project's own scripts is never fetched, so a builder cannot make a page run anything else.
  - Not built: props in Graphs, `prop.asset`, effects and sounds from a script, clicking on things, wasm beside a script, scripts in the city, stopping a loop that never ends.
- *Turned down:* asking newcomers to learn an entity-component system first; wasm components as the first format (browsers do not run them directly).

### D10. Plugins

One file says what a plugin is; one call gives it what it may touch.

```json
{ "id": "ama.road-kit", "version": "1.2.0", "api": "1", "main": "main.js", "ui": "panel.html",
  "adds": { "tools": ["lay-road"], "panels": ["road-kit"], "importers": [".osm"] },
  "permissions": ["world:read", "world:edit", "assets:add"], "network": ["https://api.example.org"] }
```

```ts
export default (clay: Clay) => {
  clay.tools.add({ id: 'lay-road', icon: 'road', onDrag: (path) => clay.world.edit('Lay a road', (w) => w.add('road', { path })) });
};
```

- `clay.world.edit` makes the same operations a person makes. **Claims, roles, undo and history hold for plugins without a line of their own.**
- **Trusted** plugins (ours, and those in your own project) run in the page at full speed. **Community** ones run in a worker, with their
  window in a closed frame, and get only what they asked for.
- The API has three labels: stable, trial, internal. A change to a stable part shows up in a file that must be reviewed.
- Docs are made from the code; every example is a page the checks open. First plugin: `src/editor/ext/plants`, moved over as proof.
- *Turned down:* everything in the page (Obsidian's way; hard to take back later); every plugin in a small interpreter (Figma's way; slow for big data).
- **Proved 31 Dec 2026** (`tools/host/jailcheck.mjs`): code in a worker, made inside a closed frame, cannot reach the network, our host, our storage or our page. Fourteen ways were tried, in Chromium, Electron and the web view Tauri uses on a Mac. From an open page the same tries arrive. Not tried: Windows and Linux.
- **Decided from it:** a community plugin's code runs only in that worker. Its window is described with the same items as our own Properties and drawn by Clay, not a page of its own: a page can still send itself to another address or open a call, which a worker cannot. This replaces "their window in a closed frame".

- **Built 31 Dec 2026** (`src/plugin`, `src/editor/plugins`; proof `tools/editor/plugincheck.mjs`). What came out different from the above:
  - `main.js` is the one code file, and `adds`, `main` and `ui` are gone: what a plugin adds is known when it adds it. An id is always who and what: `ama.row`.
  - A project's plugins are files in it (`plugins/<id>`). Which run, and what each may do, is in `plugins/allowed.json`, written by admins and owners only. A new version that asks for more waits until it is allowed.
  - **Every plugin is shut in until an admin or an owner trusts it, those of one's own project too.** Trusting is a button pressed twice. (It said: those of your own project are trusted.)
  - The reference (`public/clay/plugin.d.ts`) is written by hand beside the code; the guide's examples are run by the check, word for word.
  - The plants are a plugin that comes with Clay. They also use the editor's own hooks (`clay.internal`), which no other plugin is given: their rows, brushes and pictures go deeper than the open API does.
  - Not built: other kinds of thing than placed models (roads, lights, blocks) in `clay.world`; the Plugins window in the city; a place to find plugins; a list of the API's parts that must be reviewed when it changes.

### D11. Setup

```
npm install && npm start          the blank project in the browser. No Rust needed
npm run native                    the same in the desktop app
npm run city                      the city (asks before it fetches its data)
npm run check
```

- `rust-toolchain.toml` names the toolchain and the wasm target; the workspace says the oldest Rust that will do. Rust is needed only to change a crate: the built wasm is in git today (20 MB) and stays.
- `cargo xtask wasm|host|check` replaces `tools/build-wasm.mjs` for those who write Rust. Not `just`: it would have to be installed first.
- The city's data gets a list in git (path, size, fingerprint, licence) and a place to fetch it from. Where that is, and what may be shared at all, is Kobina's call: some models may not be passed on.

### D12. The website and its docs

Asked for by Kobina, 31 Dec 2026: "we need to plan a website for our engine and a docs side of it. App, help, setup guides, API docs etc." **Built 2 Jan 2027, in `website/`, not online yet**: [the worklog](../../worklog/website-session.md). What it holds:

| Part | For | Comes from |
|---|---|---|
| Front page | what Clay is, seen working | the game's own shots |
| App | download for each system, or open it in the browser; what is new | step 10's installers |
| Setup guides | alone, a team on one machine, a company's server | `docs/editor`, step 7's words |
| Help | the editor, tool by tool | `docs/editor`, which is written already |
| API | scripts, plugins, the host's commands | made from the code, never by hand; every example a page the checks open (D10) |
| Examples | projects to open and take apart | the blank template and the playgrounds |

- The help inside the app and on the site are one text, so they cannot disagree.
- The pages for scripts begin with step 8 and those for plugins with step 9, as each is built. The site gathers them.
- **Decided with Kobina, 2 Jan 2027:** its address is `clay.bargestudios.com`, on a server of our own, as plain files. He saw the design and had the rest built in it.
- **What makes the pages:** one Node script with no package (`website/build.mjs`). A site generator was turned down: it would bring hundreds of packages for some thirty pages, and the reference has to be read from our own files either way.
- **Pictures stay out of git.** One command takes them, from the real editor and from the exported examples, and they go up with the built site.
- **The Accra game is not shown on it for now**: it is a game made with Clay, not Clay.
- **Researched in short** (engines' sites and well-made product docs). PlayCanvas leads with one button to a first app, where Unity and three.js open on long lists; Godot sorts by experience; Obsidian begins with making something; Figma keeps its guides apart from its reference, with "On this page" and "Next"; Linear's entries are short and named for a task; Diátaxis parts learning, doing, looking up and understanding. So: one button to a first project, guides named for what one wants to do, and a reference apart from them. Blender's manual could not be opened, and Epic's gave only its contents.

### D13. The desktop window's own bar

Asked for by Kobina, 31 Dec 2026: "for visual consistency sake, we'll build a custom title bar like figma does but in our design style so web doesn't look too different from desktop. maintaining our top bar height across the board". The system's title bar goes; Clay's top bar is the window's, at the same height as on the web, with the Mac's three buttons at its left end. The bar's empty parts drag the window. The page of projects has the same strip.

Built 31 Dec 2026, on the Mac. The app says how much room its buttons need and the page does the rest (`src/platform/bar.ts`, `bar.css`); in full screen the room goes. In Tauri the page may move and zoom its own window, and every other command of Tauri's stays shut (`capabilities/bar.json`). On Windows the system's bar stays for now: the menu is in it, and there was no Windows PC to try another on.

### D14. What a project is built for

Asked for by Kobina, 31 Dec 2026: "a project must define build targets, either at inception or later. we already support web." **Researched the same day, with sources: [docs/research/targets](../targets/README.md)** (its decisions T1 to T6 and its order stand in place of the table's last column where they differ). His five calls are recorded there. **Its step A is built: targets in the project, and the export for the web.** A project says its targets in `clay.project.json`; they are picked when it is made and changed in its settings later.

| Target | What it stands on | What is missing |
|---|---|---|
| Web | today's page | nothing: built, 31 Dec 2026 |
| Mac, Windows, in the app's shell | Electron or Tauri round the same page, as Clay itself is | the export; a Windows PC to build and try it on; signing on both |
| Mac, Windows, native | the Rust crates, compiled for the machine | a renderer in Rust (Metal, Direct3D 12): three.js and its GLSL need a browser. What is still TypeScript in the game, in Rust. Input, sound and files without a browser. How scripts run without a browser |
| Xbox | native Windows first | Microsoft's developer programme, its kit and a test console |
| PS5 | the same native game | Sony's approval, its kit and SDK, a back end of the renderer for its own graphics interface. All of it under NDA, so not in a public repository |

One renderer in Rust is what the last three wait for, and it is the largest piece of work in this plan. Both consoles are out of reach of a page in a shell. A trial of one view comes before any promise.

### D15. Signing in without a set-up of one's own

Asked by Kobina, 31 Dec 2026: everybody who uses Clay would have to make a Google client of their own, "which is clanky and we don't want to do saas. Everyone should manage their own thing. We need a way to make sign in and auth work with a self set up. What are the options?" **His call, not made yet.**

| Way | Set up by a team | Set up by us, once | What to know |
|---|---|---|---|
| **A. The invitation is the sign-in** (built: `live.rs`) | nothing | nothing | A link lets one person in, and their Clay keeps a key. Works offline. Missing: a second computer of the same person's, and a short code to say to somebody instead of a link |
| **B. A Google client that comes with Clay** | nothing | one free client at Google, and a home page for Clay | Google's desktop apps [cannot keep a secret](https://developers.google.com/accounts/docs/OAuth2InstalledApp), so the client may be in the app. No server of ours: each project's machine asks Google itself. Only `openid email profile`, for which [full verification is not mandatory](https://support.google.com/cloud/answer/13463073), only that of the name and logo. If Google shuts that client, it is shut for everybody: A must go on working |
| **C. GitHub, by a code** | nothing | one free app at GitHub, with [the device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) on | It is said to [need no secret](https://redirect.github.com/octokit/auth-oauth-device.js). Good for those who program; artists often have no account |
| **D. A company's own** (Google is built; Microsoft, Okta and the like by the same standard are not) | a client of their own | nothing | For companies whose rules ask for it |
| **E. Passkeys** | a real address and a certificate browsers trust | nothing | [Not possible on a bare IP address](https://web.dev/articles/webauthn-rp-id), which is where most teams' machines are |
| **F. A link by e-mail, or passwords** | a mail server; or passwords to look after | nothing | the most work for a team, and the weakest |

**Recommended:** A for everybody, from the first minute, with the two missing parts built; B on top of it as a button; D kept for companies. A client shared by all is safe here because what Google signs names the certificate of the one machine it was asked for (`google.rs`, the nonce), so a dishonest project cannot use it to get into another.

## 4. The plan

| Step | What | Size | Done when |
|---|---|---|---|
| **0** | **Measure the shells.** Our city in Chrome, Electron, Tauri, and Tauri with the 120 Hz switch; all four presets | S | a table of frame times on one 120 Hz Mac; D1 kept or swapped. *Needs downloads: asked first* |
| **1** ✓ 31 Dec | **Untie.** The 25 files stop importing the editor; the check that keeps it so; one Cargo workspace; pinned Rust | M | the check passes with no exceptions, the city's pictures are the same before and after, `npm run check` passes as before |
| **2** ✓ 31 Dec | **The list's tabs.** Entities becomes Scene entities; Drive and Project beside it, on Chrome's folder access first | M | a GLB goes from Drive to Project to the floor, is renamed, and still stands |
| **3** ✓ 31 Dec | **Blank projects.** The city's rows and systems register from `games/accra`; `clay.project.json`; the template | L | a new project opens with 0 city rows and asks for no city file; the city looks and runs the same |
| **4** ✓ 31 Dec | **Edits as operations.** `clay-doc`; the 73 files go through `world.edit(...)`, a module at a time; undo by person | L | `world.json` comes out the same as by the old way over a recorded day of edits; undo takes back only your own |
| **5** ✓ 31 Dec | **`clay-host`.** The 18 addresses move from Vite, one at a time; `PlatformHost`; folder watching | M | the editor runs with Vite not running, saves, bakes, and a changed texture shows by itself |
| **6** ✓ 31 Dec | **Desktop apps.** Electron and Tauri shells, menus, dialogs, trackpad taps, linked assets | M | both open a project from the Finder with no network |
| **7** *(built)* | **Together.** Live session, people shown in the view, claims, roles, forcing, offline return, history | L | two machines on one world for an hour: nothing lost; a forced release keeps the old holder's draft |
| **8** | **Scripts on blocks** | M | a stranger adds a working script to the template from the docs alone |
| **9** *(built)* | **Plugins and docs** | L | the plants extension runs as a plugin; a community one is refused what it did not ask for |
| **10** | **Give it out.** Signing, updates, installers | M | a fresh Mac and a fresh Windows PC install and update it |
| **10b** | **The desktop window's own bar** (D13) | S | web and desktop held side by side: one bar, one height |
| **11** | **The website and its docs** (D12) | L | somebody who has never seen Clay goes from the front page to a project of their own, and finds the call they need, without asking anybody |
| **12** | **Build targets** (D14) | XL | researched first; then a project exported for the web and for the desktop shells, and the native renderer decided on its own |

Steps 0, 1 and 2 do not wait for each other. 4 comes before 7 and 9 because both stand on operations; 3 needs 1; 6 needs 5.

**The frame.** None of this may cost the game a frame. In play there is no session, no plugin worker and no host call. While editing: incoming
operations are applied in one batch a frame with a limit; other people are at most one drawn marker each, sent 10 to 20 times a second and only on change. Each step is measured before and after.

### Step 1, in detail

1. The import check, listing today's offenders so the number can only go down.
2. The pure files (`roadClasses`, `furnitureLimits`, `meshBuilder`, `skeleton`, `soundCatalogue`, `assetFit`, `prng`…) move out of `src/editor` to where the engine can own them. The vendored copies stay as they are: they are moved whole, not rewritten.
3. The Cargo workspace over today's folders, no renames yet.
4. Pinned Rust. Then the folders move into `packages/` one at a time, engine first.

1 to 4 and the pinned Rust are built (31 Dec 2026; `tools/core/borders.mjs`, no exceptions). The move into `packages/` is still to do: step 3 put the city's list of rows, panes and windows in `games/accra`, and its data and drawing stay where they were.

Other sessions share this checkout. Big folder moves are done in one short go, when they have committed.

## 5. Kobina's calls (answered 31 Dec 2026)

1. **Desktop:** Electron leads, Tauri second.
2. **A block nobody claimed:** claimed before it is touched.
3. **A holder who is away:** others may take it after 30 minutes.
4. **Things that cross blocks:** the modern standard. They own themselves (D4).
5. **Importing:** both embed and link, embed the default (D8).
6. **Plugins:** trusted ones first, other people's next.
7. **Where a team meets:** one of your own machines.
8. **Licence:** MIT (`LICENSE`). What it does not cover is in `ATTRIBUTION.md` and the README.
9. **Start:** steps 1 and 2 together.
