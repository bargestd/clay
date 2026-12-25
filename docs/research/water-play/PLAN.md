# Riding on water, swimming, better fish: the plan and the agreement

25 Dec 2026. Kobina's words are at the end of this file. He said "plan this well and do it, making the best decisions" and "group
the tasks well and use sub sessions", so no research page was asked about; each session does the short research its part needs and
writes it, with links, in its worklog.

Five sessions work in this one checkout. This file says who owns what and what passes between them. Change it only after
writing to the session it touches, then here, with the time.

| Session | Makes | Worklog |
|---|---|---|
| **craft** | the models: a real jet ski, the fishing boat, the fishing rod, large and small Ghanaian canoes, paddles; the quad looked at again | `docs/worklog/craft-models-session.md` |
| **ride** | riding them: jet ski, paddled canoe, canoe with an outboard, fishing boat; the quad finished | `docs/worklog/water-ride-session.md` |
| **swim** | water in the physics; wading, swimming, treading water, standing on the bed, diving, climbing into a craft | `docs/worklog/swim-session.md` |
| **moves** | the clips from Mixamo (seats, swimming, paddling, fishing, climbing out), and clips that share parts | `docs/worklog/moves-share-session.md` |
| **fish** | the fish kit in place of our fish; last, fishing with the rod | `docs/worklog/fish-session.md` |
| *lead* (the session that wrote this) | the tyre marks and what is left of the sea's and shore's TypeScript to Rust; every credit; the last look | here |

## What is there today (read on 25 Dec; paths checked by reading only)

- **A quad bike can already be ridden** (F at a hire quad on the beach: `wasm/accra-phys/src/ride.rs`, `docs/worklog/quads-session.md`).
  Left: fingers do not close on the grips, no playground button, no key to call one.
- Vehicles are our own body with ray wheels on Rapier (`wasm/accra-phys/src/vehicle.rs`), roles 0 to 9, 16 at most. The snapshot's
  vehicle record of 32 floats is full.
- **The physics knows nothing of water.** The player walks down the sea bed.
- The sea's height is `Sea.level` in `wasm/accra-sea`; what floats rides `buoy.rs` in the place worker; the wash is the sea block read by
  `read.rs water_at`. Boats under way follow a table on a clock (`run.rs`). Flooding is `wasm/accra-shore/src/boats.rs`.
- One canoe size (14 m), a cheap jet ski, an outboard. No paddle, rod or fishing boat.
- Clips: `people.bin` 39 + `bar.bin` 9 = 48, and 48 is the limit (`N_CLIP`). Four fifths of every row is each body's own joint places,
  repeated for 12 skeletons. Every woman at a table has one and the same sitting clip.
- Fish: 13 kinds made in TypeScript, no pictures on them, 300 to 1,000 triangles near and 40 to 150 far; swum in the vertex shader.

## The models, looked at on 25 Dec (Blender, four sides each)

The external drive is read only: copy what you need into `models/` (git-ignored) and leave the drive as it is.

| File | What it is | Credit |
|---|---|---|
| `/Volumes/Arx 1T/Jet Ski.zip` | the jet ski to use: a two-seat runabout, 43,192 triangles, colour, metal, rough and normal maps; black, so other paints are easy. `model_1.obj` is a small stray part far off: look what it is | none in the file: **unknown** |
| `/Volumes/Arx 1T/fishing_ship_game-ready_asset.glb` | a wooden fishing boat with a wheelhouse and a wheel in it, 22,506 triangles, eight pictures | "Fishing Ship game-ready asset", Dominik Biały, CC BY 4.0 |
| `/Volumes/Arx 1T/fishing_rod_rigged_and_animated.glb` | rod, reel and line, 23,276 triangles, 11 joints, one animation | "Fishing Rod, Rigged and Animated", Ergin ERYILDIR, CC BY 4.0 |
| `models/quad_bike_3d.glb` | the quad in the game | "Quad Bike 3d", Tech developers, CC BY 4.0 |
| `/Volumes/Arx 1T/Outboard motor - Pamaha 5HP.zip` | the outboard in the game | none: **unknown** |
| `/Volumes/Arx 1T/fish-kit.zip` | 157 kinds of fish, two levels each, their swimming as shader code, and the scripts that made them | CC0 1.0 |

`/Volumes/Arx 1T/Girl 15 - Female Riding Jetski.zip` is **not to be unpacked, opened or drawn by anyone**: its jet ski is the same one
as in `Jet Ski.zip` (43,258 triangles against 43,192), and the rest is an undressed person. People come from Adam.

Every model from outside goes through the remesher step by step (CLAUDE.md). The old jet ski goes when the new one is in: no unused data
is kept.

## Who owns which files

| Session | Owns |
|---|---|
| **craft** | `tools/models/**`, `src/render/craft.ts`, `src/render/assetGeo.ts`, `wasm/accra-sea/src/{craft,levels}.rs`, the canoe in `src/render/kit/models.ts`, `public/textures/craft*`, the Boat part of `src/editor/panels/asset.tsx` |
| **ride** | new `wasm/accra-phys/src/{boat,craft_ride}.rs`, `ride.rs`, `vehicle.rs`, `board.rs`, `src/game/{draw,sound,input}.ts`, `wasm/accra-sea/src/{run,wake,spray}*.rs`, `src/render/water/{boatRuns,boatSpray,wakeRibbon}.ts`, new `src/playground/shoreRide.ts` |
| **swim** | new `wasm/accra-phys/src/water.rs`, `character.rs`, `character/**`, `stamina.rs`, `camera.rs`, new `src/playground/shoreSwim.ts` |
| **moves** | `tools/npc/**`, `public/data/v1/npc/**`, `src/npc/{assets,barClips,materials}.ts`, `src/human/rig/clips.ts`, `wasm/accra-phys/src/anim.rs`, `wasm/accra-sim/src/{hawk,ped}.rs`, the clip parts of `src/workers/game.worker.ts` |
| **fish** | `src/render/seaLife/**`, `src/render/fountain/riverLife.ts`, `wasm/accra-sea/src/life.rs`, new `tools/fish/**`, `public/fish/**`, `src/editor/modules/seaLife.tsx`, the species lists; last, `wasm/accra-phys/src/rod.rs` |
| **lead** | `src/game/tyres.ts`, `src/render/grassWear.ts`, `wasm/accra-ground/**`, `ATTRIBUTION.md`, `src/editor/ui/Credits.tsx`, this file |

**Shared, a few lines each, read again right before every edit, never rewritten whole:** `src/core/quality.ts`, `src/main.ts`,
`src/game/{game,shared}.ts`, `src/workers/game.worker.ts`, `wasm/accra-phys/src/{lib,layout,tune}.rs`, `wasm/accra-sea/src/lib.rs`,
`src/playground/{shore.tsx,shoreLife.ts,hub.ts}`, `src/data/worldEdits.ts`, `src/sea/objects.ts`, the editor's module and panel indexes,
`tools/build-wasm.mjs`, `.claude/launch.json`.

`accra-phys` and `accra-sea` have several writers, so: **the crate compiles whenever you leave it** (`cargo check` before you turn to anything
else), new work goes into files of your own with a line or two in `lib.rs`, and a wasm build is made under its lock
(`mkdir /tmp/accra-phys.lock`, `mkdir /tmp/accra-sea.lock`; `rmdir` after). A build that fails in someone else's file: tell them, wait, do other work.

**Uncommitted work of another session is in these files** (the player's shadow, `gameShadows`: `git diff` shows it, and
`docs/worklog/game-shadows-session.md` lists it). Leave it as it is, working.

## What passes between them

1. **Craft kinds**, one number each, never reordered: the five in `src/render/craft.ts` keep theirs; new ones are appended in this order: canoe small
   (one or two paddlers), canoe large, canoe largest (the purse-seine canoes), fishing boat. The new jet ski takes the old one's number.
2. **The craft table** (craft makes it, in Rust, `wasm/accra-sea/src/craft.rs`, no dependency on wasm-bindgen, so `accra-phys` can take it as
   it takes `read.rs`; first version in the first half hour, with plain numbers, so nobody waits): for each kind length, beam, depth, draught, mass, the hull's section for
   buoyancy and collision; seats (place, way faced, what is done there: steer, paddle left, paddle right, sit, stand), grips, foot places,
   where a swimmer climbs in at the water line, where the motor and its screw are, how fast. Metres, the craft's own axes: x ahead, y up, z to the right.
3. **Water in the physics** (swim makes it, `wasm/accra-phys/src/water.rs`, first of all, also with a plain flat version within the first half hour):
   `Water::at(x, z) -> Option<At { level, bed, slope_x, slope_z, flow_x, flow_z }>`, world metres, the game's axes, at the physics' own time.
   It is the water that is drawn: swell, surf, wind waves, wash, tide, and the lagoons and rivers, so a boat or a head is never seen above or under its
   own water. The same Rust answers on both sides; nothing is asked of the page or the GPU each step.
4. **Getting in** (ride makes it): `craft_seat_free(craft)`, `craft_board(person, craft, seat, from_water)`. swim calls it from the water; ride from the beach and from
   a craft alongside. The person in the water beside a craft holds on, then climbs in over its side or, on the jet ski, over its stern.
5. **Clip names** (moves makes them; ask for more by message): `swimCrawl`, `swimBreast`, `swimUnder`, `tread`, `standUnder`, `floatIdle`, `climbOut`, `holdSide`,
   `paddleL`, `paddleR`, `tiller`, `skiSit`, `helm`, `rodIdle`, `rodCast`, `rodReel`. Until a clip is in, use a pose made by the two-bone IK there is; the feature does not wait.
6. **A craft taken by the player** leaves the drawn, placed set and becomes one of the game's bodies; left, it floats or lies where it was left. Its
   wake is a trail of where it has been, not a table. Holes and flooding are the shore's (`wasm/accra-shore/src/boats.rs`), and a hard knock on a rock can make one.

## Rules for everyone

- CLAUDE.md in full: load `perf-gate` before game code, `look-check` before saying anything is done. Rust for what computes. A `Quality` field with a value for all
  four presets. Levels of detail near, middle, far. No visible repeat. Adam for people. Editable things have their object in the editor.
- **No frame timings, no benchmark flight** (Kobina's word on the beach still holds, and he passed the question over: do not ask him). Do say what each thing costs in triangles, draws,
  bytes and download, and run the small bench every port to Rust needs.
- **One test page open at a time over all sessions**: `mkdir /tmp/accra-sea-shore.lock` and write your name in `owner` in it; give it back after, also when a test fails
  (`location.replace('about:blank')` first). Hold it for one set of pictures, not for a morning. While you wait, work.
- `cargo` with `nice -n 15` and at most 4 jobs. Slow commands in the background. No more than one heavy job a session.
- **Every feature ends as a plain button** on a playground page opened from the hub, that takes the eye to where it shows. The water's are on `playground/shore.html`, a
  group of their own; the fish's on `playground/surf.html`. Press every one before saying done.
- On in the game by default once it has been looked at in the full game, on all four presets. Nothing is written into `public/edits/world.json`.
- **Nothing is committed or pushed.** Kobina has not asked for it. Never `git checkout`, `stash`, `restore` or `reset` in this checkout.
- Downloads: only clips from mixamo.com, by **moves**, in Kobina's own Chrome, as he asked. Nothing else.
- Show a picture early. Decide what can be decided; write a choice made for him in your worklog. Ask the lead, not him.
- Report to the lead when a step is done: what works, what was looked at, what is wrong, the pictures' paths, the credits for anything from outside.

## Kobina's words, 25 Dec 2026

"I have other jet ski models in the external drive. the cheapest one which we added doesn't look realistic to me (too simplistic). Just like we're able to ride bike and
drive cars. let's add the ability to ride a quad bike, jet ski, paddle a canoe or ride a canoe moved with an outboard motor, ride a fishing boat (model in external drive). I
want to add swiming, resting pose standind under water on the bed or suspending in water with head above (treading water), climbing a boat/canoe/jetski from water. some canoes
used in Ghana are large. make those variations as well. i also added a fishing rod mode in the external drive. I also downloaded from [a models gallery], fish kit, which is a
collection of high quality fish models. they are wayyy better fish models. the scripts for making them is also there downloaded if you prefer that. replace our lower quality
fishes with them. [...] attribute models, we got from external source. if you can tell source just say unknown for now as placeholder. there are mocap anims for most of these on
mixamo. also the sitting pose as the beach is only one. please get some more at mixamo (if you can extend animations/poses so that if there are ones with shared parts they are kind of
reference/instanced/shared to reduce storage/download/memory footprint, let's explore it). plan this well and do it, making the best decisions. LODs, rust/wasm. group the tasks
well and use sub sessions."

## The lead's log

### Tyre marks to Rust (25 Dec 2026, done, not committed)

`src/game/tyres.ts`'s loop (where each tyre stands, marks, smoke, dust, mud, what the grass wears) is Rust: `wasm/accra-ground/src/tyres.rs`, with
`wear.rs`. There and not in `accra-phys`, because a tyre stands on the ground as drawn, which that module holds on the page.

- **Proof**: `node tools/game/tyrecheck.mjs` runs the TypeScript as it was (`tools/game/ts/tyres.ts`) and the game's class on the same drives, sixteen
  vehicles over the city's own ground: 3,600 frames, 15,533 marks, none of the numbers differ (marks, puffs, how loud, what is shown), at three sizes of the rings, with
  the ground's height in the kernel and from the page. The grass's wear: no texel differs.
- **Bench**, same script, 25 rounds each in turn: TypeScript 4.7 microseconds a frame, Rust 3.4, Rust with the grass worn 3.6 (16 vehicles).
- **Mended on the way**: (1) the wear's map was laid round the oldest worn mark once the player had gone 16 m, not round the player, and again at every frame after: the grass by the
  player showed no wear and 64 kB went to the GPU each frame. It stays round the player. (2) A track had a gap wherever a tyre went from one kind of ground to another: it runs on.
  (3) The screech went to nothing on every frame that had no new snapshot. (4) Rows of the wear's map were lost if no grass was drawn on the frame they were written.
- **Looked at** in the game: High at Achimota (grass worn, tracks), Low, Medium and Ultra at Black Star Square (rubber, smoke, dust, tracks over
  dirt and concrete), and `playground/drive.html` (its ground's height comes from the page). Not looked at: mud in rain.
- **TypeScript left in it, and why**: the two draws and their shaders, sending the rings (WebGL), the sound's nodes (WebAudio), copying the vehicles' records in, and `soilAt` in `src/main.ts` (what the
  ground under a tyre is: two looks in tables the page alone has, the painted classes, the rain and the waves' uniforms).
- `accra-sea` had not compiled without its page part since 24 Dec (`js.rs` behind the wasm feature), so `ground` and `gen` could not be built. Mended by the session craft.

### Credits (25 Dec 2026, done for what is in the game, not committed)

- One list, `src/credits/models.json` (108 rows, 17 of them "unknown"), shown by the editor's window and written by `node tools/credits.mjs` into `public/credits.html`, which the
  full-screen map (M) links to: the game that ships had no credits at all, since the editor is not in it. `ATTRIBUTION.md` put right beside it.
- **Every session: when a model, clip or picture of yours goes into the game, add its row to both files yourself** (author, licence, link, what it is here; "unknown" where it cannot be told), take out
  the row of what it replaces, run `node tools/credits.mjs`, and say so in your worklog.
- Not cleared, to settle before publishing: spiderbench's pieces, the cars and motorbikes saved from viewers, the main character's body and clothes, the stock pictures of leaves. The list is in `ATTRIBUTION.md`.

### The one test page: a line, in the order asked (25 Dec 2026, 06:50)

- `tools/look/turn.sh run <name> <command...>` for a script: it waits in line, runs with the page and gives it back however it ends. It sets `ACCRA_TURN=1`; a tool with
  the old lock built in (`tools/fish/kit.mjs`, `tools/swim/withpage.sh`) leaves its own lock out when that is set.
- `tools/look/turn.sh take <name>` and `give <name>` for work by hand in the browser pane. "Not yet": do other work and call `take` again; asking again within the wait keeps the place in line.
  `who` tells who has it and who waits.
- One set of pictures a turn, about 5 minutes. Page to about:blank and give it back **before** building, editing or reading code.
- Nobody takes the lock by `mkdir` any more, nor takes away another session's. Held for over 10 minutes: tell the lead.

**25 Dec, 13:40: all sessions paused on Kobina's word** (free the computer). They go on only when he says so. Each one's
last message lists what it has left. Build folders deleted, so the first build of each is a full one: every crate but
`accra-phys` (its release build is kept), `accra-gen`, `accra-ground`, `accra-sea` and `accra-shore`. The page servers
on :5271, :5401 and :5403 are stopped. `accra-solids` has an edit in `src/bin/pick.rs` that has not been built yet.

**25 Dec, 15:16: going again on Kobina's word** ("go on, resume the sessions"). Order: the session riding puts craft's free-hand
patch in and builds the physics once; swim, craft and moves use that build. One heavy Rust build at a time over all sessions
(`pgrep -x cargo` first), 4 jobs, `nice -n 15`. Page servers are started again from `.claude/launch.json`, one of each.

**25 Dec, 15:19, lead: ground and sand on Low and Medium looked at** after `#c { background: #000 }` (`src/style.css`, fish's). It stays: before it a tenth
of the page's colour (`--page-bg`) lay over all ground on Low and Medium, about +20 of 255 in a light theme and almost nothing in a dark one. Low's and
Medium's sand is now near High's (Labadi, eye level: 182,165,138 / 185,161,135 / 202,180,152). Pictures in `docs/screens/look/ground-lm`.
Found while looking: the wet edge of the wash is drawn in steps on Low and has a hard straight edge on Medium (`wash-steps.jpg`): shore's.

### First sight of the sea: the page stood still for seconds on High (lead, 25 Dec 2026, 18:15 to 18:55)

A program compiled ahead (`compileAsync`) is not finished: on a Mac the driver makes its pipeline on the first draw, and once more for every other kind of target it is drawn into. The graphics
process waits for it, and with it the page. The system keeps what it made, so it shows on a first visit and after the shaders changed, not in the runs after: a page that is quick the second
time proves nothing. Seen by a mark in every shader that no cache knows (another each run), a list of each program's first draw into each target, and `sample` on the graphics process
while the page stands (it waited in Metal's compiler). In the full game at Labadi, from cold:

- **Mended: the kit's fish** came with their pictures when the eye first came to the water, and their programs' first draw with them (the old fish had theirs while the game loads). Now stand-ins
  of no size, with a blank picture, are drawn while it loads (`kitFish.ts` `fishStandIns`, `index.ts` `standIn`): the four levels, the one on a hook, the splash.
- **Mended: plants, fish and splashes were drawn into the glass's reflection picture**, six faces a cell of 400 m, each a further pipeline: they are on `NO_PROBE_LAYER` now, as small things are.
- First ride from cold: a stop of about 5 s and one of 2.5 s before; one of about 3 s after, none of it the sea's. One run each, not a timing.
- **Left, older and not the sea's**: the two water features (all their programs in one frame, in the first half minute after loading; `docs/worklog/water-ride-session.md`, Open), and the reflection
  picture's first look at placed things, stalls and boards (five programs; what is added to its group late is not taken off that layer by `lighting/index.ts` `flag`).
- The shore's test page still stands for 7 to 19 s from cold: it draws everything at once, with no loading screen to do it behind.
- A shadow sampler with no texture: three binds a colour texture for it and the whole draw is lost, the sea with it (`composite.ts` `NO_SHADOW`).
