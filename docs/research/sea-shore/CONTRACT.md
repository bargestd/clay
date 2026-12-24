# The agreement between the sea session and the shore session

22 Dec 2026. Two sessions work in this one checkout. This says who owns what and what passes between them. Change it only by
writing to the other session first, then here, with the date.

## Who owns which files

| | Sea session | Shore session |
|---|---|---|
| Rust | `wasm/accra-sea` (new): the wash, wave height, wave arrivals, breaking, profile table, foam age | `wasm/accra-shore` (new): events, prints, splashes, drips, rain, the sand map's packing |
| Render | `src/render/gpuocean/**` (the marked `ACCRA` seams in `vendor/`), `src/render/water/**`, `accraCoast.ts` | the beach part of `src/render/terrain.ts`, `src/render/shore/**` (new), the sand layers in `pipeline/accra_pipeline/textures.py` |
| Playground | `playground/surf.html`, `src/playground/surf.ts*`, `tools/vite.surf.config.ts`, port 5401 | `playground/shore.html`, `src/playground/shore.ts*`, `tools/vite.shore.config.ts`, port 5403 |
| Worklog | `docs/worklog/sea-session.md` | `docs/worklog/shore-session.md` |
| `Quality` fields | `surf`, `hulls` | `sandKinds`, `sandSparkle`, `shoreSand`, `shorePrints`, `shoreWater`, `shoreSplash`, `shoreRain` |

Shared, a few added lines each, re-read right before every edit: `src/core/quality.ts`, `src/playground/hub.ts`,
`tools/build-wasm.mjs`, `.claude/launch.json`, `ATTRIBUTION.md`.

The water window (ripples from legs, wheels and hooves) is WGSL inside the sea's shader. The shore session writes it as its own
file, `src/render/shore/ripples.wgsl`, with one function `shore_ripple(xz) -> vec3f` (height, slope x, slope z). The sea session
adds the call to `ocean.wgsl`.

## What passes between them: the sea block

One flat block of 32-bit floats, written by `accra-sea` once a wash step, read by everyone else. World metres, the game's axes.

```
header, 16 floats
  0 version (1)      1 time, s          2 columns C         3 floats a column (8)
  4 nodes a column N 5 offset of columns 6 offset of nodes  7 tide level, m
  8 longest run-up, m (22)   9 to 15 zero
columns, C x 8, in order along the shore
  0 x, 1 z   the still shoreline         2 nx, 3 nz  unit vector pointing up the beach
  4 tip      metres up the beach from the still shoreline to the wash's edge now (negative when drawn back)
  5 speed    of the edge, m/s, positive up the beach
  6 high     the furthest the wash reached lately; falls back slowly; damp sand below it
  7 foam     0 to 1 at the edge
nodes, C x N x 2
  water depth in m, speed in m/s, from the foot of the wash to its longest run-up
```

One reader, in Rust with no dependencies: `wasm/accra-sea/src/read.rs`, `water_at(block, x, z) -> { level, depth, speed, s, tip, high }`.
`accra-shore` and `accra-phys` take it as a path dependency (`default-features = false`). Seaward of the wash it answers from the
sea's own wave height, so the reader also takes the wave tables; until they are there it answers with the tide level.

**Until the sea session has the block running**, the shore session fills one itself with a simple back-and-forth edge in the
same layout, in its playground only. Swapping it for the real one is then one line.

**The same frame.** The page hands the same block to WebGL (the sand is wiped) and to WebGPU (the wash is drawn). It is never
recomputed on either side.

## What the shore gives the sea

`Disturb` events, 32 bytes each, as in [03-interaction.md](03-interaction.md) section 4.1. The sea only reads those that touch water.

**As built, 23 Dec 2026** (`wasm/accra-touch`, one crate for every writer and reader): `Touch`, 32 bytes, little end first. It differs from 03, 4.1 in three
places, marked *.

```
0  f32 x, z     metres from the list's own origin (x east, z south)
8  f32 y        height there, m. A reader that has the terrain uses the terrain's, not this one
12 f32 t        *seconds from the moment the list was sent: under 0 before it, over 0 ahead of it
16 f32 dir      ahead is (sin, cos) in x, z. With a len: the way it went
20 u32 kind     bits 0-7 what (1 foot, 2 hoof, 3 cloven hoof, 4 paw, 5 claw, 6 wheel, 7 body)
                bits 8-15 *size in half centimetres (a foot's length, a tyre's width)
                bits 16-19 flags (1 left, 2 slid or rolled, 4 running, 8 hind), 20-23 the sole (0 trainer, 1 leather, 2 flat, 3 bare), 24-31 whose
24 f32 press    ground pressure, kPa; against water, its speed, m/s
28 f32 len      m slid or rolled to here; against water, the mass that counts, kg
```

*A list begins with a header of the same 32 bytes: origin x and z (two f64), how many follow, how many did not fit, who wrote it (1 the game, 2 the street,
3 the animals), 0. One line (`MessagePort`) a writer goes straight to the shore's worker (`src/shore/touch.ts`), which keeps the marks. What the sea needs of
them it gets from the shore's worker, not from the writers.

## Added 22 Dec 2026: close water, foam's layers, drops, boats

From his three links ([05-references-and-boats.md](05-references-and-boats.md)). The page's live views (`page/close.js`, `edge.js`,
`boat.js`) show the look that was meant; they are sketches, not code to copy into the game.

| Part | Who | Notes |
|---|---|---|
| Three ripple sizes, roughness, real sky in the mirror, sun | Sea | Replaces `rippleScale`, `rippleAniso`, `rippleBias` as set today |
| Foam: raised front and trail | Sea | Edge from the block's `tip` and `speed` |
| Foam left on the sand | Shore | Written into the sand window when `tip` falls back; the sea never draws it |
| Lens drops, crown, web | Shore | One drop shader for splashes and drips; the sea's spray uses it near the camera |
| The sea not drawn inside hulls | Sea | In `ocean.wgsl` and the WebGL sea; reads the hull block |
| Floating, holes, flooding, the water inside | Shore, last step | `wasm/accra-phys`; writes the hull block; replaces `src/gen/place/buoy.ts` |

**His answers, 22 Dec 2026:** a holed boat wallows or sinks by her condition (load and engine against the wood's lift, less damage and
age), and crashes, rocks, gunfire and the player all make holes. The rule is in 05, section 4.3. One call for all of them, in Rust:
`hole(hull, place, radius)`.

**The hull block**, 32-bit floats, at most 8 hulls, nearest first: a header (count, stations = 16, floats a hull), then per hull its
place and turn (7), length, a circle's radius, the level and lean of the water inside (3), and for each station half-width, floor and
side height. Until the physics writes it, the sea session fills it from the place worker's boats, with no water inside: that alone
takes the sea out of the canoes.

`Quality` fields: `hulls` (sea), `floodBodies` (shore).

## Added 22 Dec 2026: weather, shade, light on the bed, sparkle

- **Changed 23 Dec 2026** ("I no more see caustics"): the net is back with the new sea, on the open water's bed only, never where waves break or the wash runs. What follows holds for the shore and the live game.
- **No net of light** on the sea bed, from either side. The sea session takes it out of `ocean.wgsl`; the shore session takes the under-water one
  out of `terrain.ts` in the same step, so the two never disagree. The page's own beach no longer has one.
- The sea takes from the game each frame: rain, cloud cover, wind (`weather.ts`), the sun's or moon's colour after cloud, and the shadow map.
  Four floats and one texture; nothing is recomputed on the sea's side.
- **One table of clearness and colour** by place (surf, outside, harbour, Korle, other lagoons), owned by the sea session, read by `terrain.ts`.
- Quays and breakwaters as a marked line layer, and the bed beside them, are pipeline work: they go with the new bed, under the same warning to
  the beach session.
- **Sparkle**: single fixed grains as in 02, section 7. Shore session.
- The full list of faults is in 01, section 6.1.

## Added 22 Dec 2026, evening: his answers, objects, testing

- **His answers** are in the README. Colour: keep the turquoise. Waves: about 0.8 m, sets to 1.2 m. The tide moves.
- **Everything is an object** ([06-editable.md](06-editable.md)): its first table is the sea session's, its second the shore session's. Each session makes the
  object, its module (`src/editor/modules/<kind>.tsx`), its panel (`src/editor/panels/<kind>.tsx`) and its record in `src/data/worldEdits.ts` **in the same step as the
  thing itself**. A feature without its object is not done.
- Shared as well, a few added lines each, re-read right before every edit: `src/data/worldEdits.ts`, `src/editor/modules/index.ts`, `src/editor/panels/index.ts`,
  `src/editor/icons.tsx`, `src/editor/pathCursor.ts`, `src/editor/toolAvailability.ts`, the toolbar in `src/editor/vendor/sculptor`.
- **The Sea's named parts come first** (06, "The Sea in Entities"): the sea session builds that tree, its eyes and Inspect before new water, since
  everything after it hangs in it. It keeps today's settings and world file.
- **Changed 23 Dec 2026**, see "No net of light" above; this line holds for the live game and the shore.
- **The light net is already out** (`src/render/gpuocean/params.ts`, `inland.ts`, `src/render/water/ocean.ts`, and the saved 0.15 taken out of `public/edits/world.json`): do not port it. ("Do not bring it back" was lifted for the open water on 23 Dec 2026: "I no more see caustics.")

### Added 23 Dec 2026 by the sea session (told to the shore session first)

- **`src/editor/inspect.tsx`** (with `inspect.css`) is a general Inspect: one part alone, brought close, with Previous, Next, Done and Escape, saving nothing.
  Any module has it by giving `inspect` on its `AccraModule` (`src/editor/modules/seaParts.tsx` shows how); its row in Entities then gets the button and
  the double-click. Free for the Sand patch and Sand kind. The file itself is the sea session's: ask before changing it.
- `src/render/water/plainSea.ts` is the plain sea of Low and Medium, moved out of `src/main.ts` as it was.
- The sea session's worklog is `docs/worklog/sea-session.md`; its `Quality` fields are `surf` and `hulls` (the table above is corrected).

### Testing (Kobina, 22 Dec 2026: "test in isolation so not load the machine")

- One system on one small page: `playground/surf.html` for the sea (it exists: `src/playground/surf.ts`, 2 s to load; `?hold=1` draws only when asked,
  `__surf.look`, `__surf.draw(n)`), `playground/shore.html` for the sand. A patch of coast, no city, no traffic, no
  people, no sound. The whole game page starts about 15 workers: it is opened only for a last look, and Kobina is told before it is.
- **One test page open at a time, over both sessions.** Take the lock first and give it back after, also when the test fails:
  `mkdir /tmp/accra-sea-shore.lock` (it fails if the other session has it: wait, do other work), then `rmdir /tmp/accra-sea-shore.lock`.
  A browser is closed when its shots are taken. No run in parallel.
- `cargo` and `wasm-opt` under `nice -n 15`, `CARGO_BUILD_JOBS=4`, under the same lock.
- The dev server on 5173 reloads a page when any session saves a file: a shot script tries again when its page was reloaded.
- Editor work is tested on the same small page with the editor's panel, as `playground/grass.html` does.

**Known faults to look at** (seen on `playground/surf.html`, 22 Dec 2026, after the light net went): the sand under the water is one flat colour (sea and
shore together: the shore's sand kinds and ripples carry on under the water); thin dark lines run along the dry beach, cause not looked for (shore);
flat white patches of foam and a saw-tooth waterline under water (sea). **The bed**: use the shape in 01, "The bed for calmer waves", not the older one.

## Go on through every step (Kobina, 23 Dec 2026: "do all the steps don't wait for me")

- After each step: the pictures, the checks and what is still wrong go in the worklog, then the next step starts. No stop to ask for a go-ahead.
- A choice that comes up is made from the README, 06 and his answers, built as a setting he can change, and listed under **"Choices made for Kobina"** in
  the worklog, for him to look at in the end.
- What his word did not cover stays as it was: no timings, no new downloads, nothing new switched on in the live game, nothing committed, the full
  game page not opened. What needs one of those is listed and stepped round, not waited for.
- When one session needs something from the other, it messages it, uses a stand-in of the agreed data and goes on with what it can. The joins: the
  wash in Rust (sea step 2) before the wash wipes the sand (shore step 4); the new bed (sea step 3) with the sand under the water (shore); the sea kept
  out of hulls (sea step 4) with floating, holes and flooding (shore step 5).
- Both stop, with a last report, when all their steps are done.

## Rules for both

- Playground first. In the live game every new thing sits behind its `Quality` field, off on all four presets, until Kobina
  has seen it and said yes.
- His answers (README, 22 Dec 2026) are the starting settings of objects he can edit. A new choice about the look goes to him, never decided quietly.
- **No benchmarks or timings until he says so.** Write the bench a Rust port needs, do not run it. Proof that the results match
  is run.
- No more downloads without his yes. The two sand scans he allowed are on disk (`pipeline/cache/textures/polyhaven2k/sand_03`, `damp_beach_sand_02`; looked at in 02) and credited.
- anywater is MIT: what is taken from it is credited in `ATTRIBUTION.md`. 
- Salmon Run's **code** may be used too, with credit (Kobina, 22 Dec 2026; he tells the developer). What to take and how to mark it:
  05, section 3.1; copy in `ref/salmon/`, never committed. Not its models, pictures or sounds. Water Pro stays ideas only.

## The beach session's work in these files: keep it

From the session "Labadi beach scene with animals" (`local_d9a2b5e4-1517-47da-b911-3699325391ad`), 22 Dec 2026. All of it is
uncommitted. The reasons are in `docs/worklog/beach-session.md`, "Sand, sea, trees" and "Night".

| File | What is there |
|---|---|
| `src/render/terrain.ts` | The beach's own sand (`bLab`, `cBeach`), the damp and wet bands, and a steep bank of the beach drawn as sand, not rock (`rk *= 1.0 - cBeach * bLab`). Without that line a pink strip of rock comes back under the Stilt Bar at Labadi |
| `src/render/gpuocean/vendor/shaders/ocean.wgsl` | Two marked seams, `accraBedCol` and `ownSand` |
| `src/render/gpuocean/composite.ts`, `index.ts` | `nightGain` 0.018: foam at night was 23 of 255 beside sand at 3 to 8. New foam must be checked at night too |
| `pipeline/accra_pipeline/textures.py` | The sand's changes |
| `wasm/accra-phys` | The bars' ramps, stairs and floors are solid, not ground (`col_slope`). After any change to the character or the colliders run `examples/barwalk.rs`, which walks every bar. `src/character/` and `quad.rs` carry the quad bike |

**A new sea bed or beach slope undoes work on the beach.** People and riders walk on points in `traffic.bin`, seats keep clear of
today's high water, and the bars' floors, steps and ramps follow `blender/sites/{labadi,laboma}-beach-heights.json`. So:

- The new bed and slope stay in the playground. **Tell the beach session before either goes live.** Then
  `accra_pipeline.beach` runs again, `--people` after it, and bars near changed ground are rebuilt.
- A full ground stage, or a run of `vegetation.py`, needs `python -m accra_pipeline.beach --floors` or `--fell` after it, then a
  second call with `--people`.
- A tide that moves, or a wash that reaches 22 m, also reaches the seats: check it against them first.

**Changed later on 22 Dec, by the same session** (`docs/worklog/beach-session.md`, "Brown bands in the shallows"). This overrides
the reports, `04-rust-inventory.md` and the sessions' briefs where they differ:

- **"Is any water in view" is already Rust**: `wasm/accra-ground/src/seen.rs`, checked by `node tools/terrain/seencheck.mjs`. Do not
  port it again. Its page side is `src/render/gpuocean/scenes.ts` (not `src/render/water/scenes.ts`). It counts the shore up to
  `WASH = 12` m up the beach: **a wash that runs to 22 m must raise `WASH`**, or the sea is switched off when you look at your feet.
- `ribbonVertex` in `ocean.wgsl` places the ribbon's sea side by the shore's distance field, one marked step. The field runs 0.3 to
  1.8 m short of the true distance, and bare sand showed in bands 7 to 8 m out. Any new shore mesh must not bring those back: look
  straight down from 16 to 25 m along the shore. The wave strips that replace the ribbon need the same care where they meet the grid.
- The refraction read past the frame's edge is mirrored now, not clamped. That is part of distortion cause 1 or 2 already treated;
  `REFR_CLAMP` 0.08 is unchanged.
- `createGpuSea` takes `ground: () => GroundTerrain`.
- Line numbers in report 01 for `ocean.wgsl` have moved. Find the places by name.

Port 5391 is the beach session's page server, in use by the drinks session.

**Added on 23 Dec by the sea session** (the shore session was told first):

- `src/sea/**` is the sea session's: what is drawn on the sea (`objects.ts`), its shape packed for the kernels (`shape.ts`), and the page's side of it for the game and the test page
  (`live.ts`). So are the new files in its folders: `src/render/water/{floats,hullGlsl,beach,beachGlsl,plainSurf,rockShelf,swell}.ts`, `src/render/gpuocean/{hull,surf,surfMesh}.wgsl`.
- **The hull block is written** (`wasm/accra-sea/src/hull.rs`: header 3, then 60 numbers a hull: place and turn 0 to 6, length 7, circle 8, the water inside 9 to 11 as its level and its lean along and
  across, then half-width, floor and side at 16 stations; a level of -1000 is no water). `src/render/water/floats.ts` fills it from the place worker's boats. Built and seen working on High
  (23 Dec, 04:12): dry inside from three sides; the composite reads the block too (`pass.hulls`), so the drowned ground is not tinted inside a hull either. Low, Medium and Ultra not looked at yet.
- The new bed, tide and longer wash are still in the playground only.
- (23 Dec, asked for by the shore session) **The drawn water's level at one place**: `Shore.level(sea, x, z)` in `src/sea/live.ts` (three.js x, z; m over the mean sea; as of the last frame), out past
  the wash. High and Ultra: the waves, the surf and the tide (`Sea::level`). Low and Medium: their flat sheet's own height, the tide and 0.36 m, for waves are only shaded on it. Asked once for each
  splash made, never each frame.
- (23 Dec, 05:30) The new bed is deeper than 01 has it, so that waves crash at the shore: bar's top 2.2 m under at 40 m off, trough 2.8 m, 3.5 m past it (`Bed::default` in `wasm/accra-sea/src/bed.rs`).
- **The sea block from outside** (23 Dec, at the shore session's asking): `GpuOcean.block(on)` on High and Ultra; on Low and Medium the same layout from the plain sheet's own wash
  (`wasm/accra-sea/src/plain.rs`, 128 columns, 16 nodes, run-up 10 m: read the header's numbers), only with `Quality.surf` over 0. `Shore.block(sea, on, x, z)` in `src/sea/live.ts` is the one call for both.
- **The rings' slot**: the sea reads them itself (`src/render/gpuocean/ripple.wgsl`), so the shore's `ripples.wgsl` holds only what makes them and `shore_ripple` is not needed. Group 0 of the sea's
  shaders: 22 the picture (rgba16float: height in m, slope along x, along z, foam 0 to 1), 23 its sampler, 24 a 32-byte uniform (least x, least z, one over the side, strength, four spare).
  `GpuOcean.gpu` is the device, `GpuOcean.setRipples` binds them once. Compiled in only with `ripples` in `createGpuSea`'s options (`Quality.shoreWater` over 0).

**Added on 23 Dec by the shore session, as built:**

- **Marks** (`wasm/accra-touch`, 32 bytes): a tyre's shape bits say car 0, quad 1, bike 2. `BODY` (7) is a thing that went through the sea's level: `press` its speed
  (m/s), `len` its mass (kg), size half its width. `accra-phys` writes it (`touch.rs`, `touch_sea(level)`); on the sand it is nothing.
- **The sand's window**: B is turned sand over 0 and foam under 0; A is when it was last wet.
- **Splashes** go from the shore's worker to the page as one sheet (drops in groups of 16, crowns, rings, dark spots; 12 floats each). Drops of kind 7 spout in through
  a hull's hole and are added by the page (`src/render/shore/boats.ts`).
- **Depths for the ripples**: `washTell(block, deeps)` asks the shore's worker for the water's depth on the ripples' grid from the same sea block (`Touches::deeps`).
- **The rings** fill the sea's slot (22 to 24) from `src/render/shore/ripples.ts`; on Low and Medium rings are quads of the splashes.
- **A boat with something wrong** is put by hand each frame: `HullBlock.place(boat, matrix, share, open)` (`wasm/accra-sea/src/hull.rs`, `Floats.place` in
  `src/render/water/floats.ts`). `share` is how much of the sea's moving she still takes; `open`: the sea stands in her, so it is drawn in her again.
- **Holes in what is drawn**: `src/render/kit/material.ts` with `KIT_HOLES` cuts them from a table (`boatHoles`) by the hull's own along and round, on the raw model, so the cut
  goes with her however she lies. `aLean` lowers and tilts her waterline.
- **One call holes a boat, whatever struck her**: `Floods.strike(at, BLOWS.crash(kJ) | rock(kJ) | bullet() | blow())` (`src/render/shore/boats.ts`, `src/shore/boats.ts`).
