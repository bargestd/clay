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
  8 longest run-up, m (22)   9 how much the coast field rises a metre up the beach near the eye (0: a metre; Low and Medium tell it)   10 to 15 zero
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

## Added 24 Dec 2026, 21:30: five things he has not seen (his words), and who does which

Kobina: "things in our plan I'm yet to see or experience fully. even though you've made nice versions of some of them in the interactive doc. for some of them there's not tool in the play ground to test
them, if they're in place. 1. the rain you implemented is shit. no realistic rain droplets. no objects around collecting droplets. no ground showing rain drops and getting wetter over time. no ripples
from raindrops on water surface. 2. emerge and drop splash droplets. 3. Boats that keep the sea out, until you hole them 4. Λ or ripples from jet skis and boats movement 5. sand and water work together"

Looked at on 24 Dec, 21:10 to 21:25, High, both test pages (`docs/screens/look/shore/five-*.jpg`, `docs/screens/look/sea/five-*.jpg`):

| His point | What is there | What is wrong |
|---|---|---|
| 1 Rain | `surf.html`: thin white streaks. `shore.html`: none fall at all, only `__shore.rain()` from the console wets the sand | Streaks read as sticks under a bright blue sky; no ring to be seen on the sea from 1.4 m up; nothing on the canoes; the sand is wet at once and all over; no control on the shore page |
| 2 Drop, lift | `__shore.drop()` from the console | A coconut is a small white puff with no ring; 80 kg is a frosted bowl, then streaks, gone in half a second; no round drops; no way to lift a thing out; no tool |
| 3 Boats | Works, and looks right, but only with `?wash=2` typed in the address | A click cannot reach a plank under the water, so an axe and a rock both left her dry; "Whole" is shown with two holes in her; the water in a flooding boat is hard to see |
| 4 Λ | Wakes are a strip of foam behind the boat | The two arms of the Λ do not show from behind, above or the side, though `wake.wgsl` has them |
| 5 Together | The new sand and the real sea meet only with `?wash=2`; `surf.html` has the old sand | No page shows both by default |

**Who does which**

| | Sea session | Shore session |
|---|---|---|
| 1 Rain | What falls (`src/render/weather.ts`), the sky and light under it, rings on every water (sea, lagoons, plain sheet), spray it knocks up on the sea | What it lands on: ground, sand, roads, boats and things (`materials.ts` `wetPatch`, `sandGlsl.ts`, `splash.ts`) |
| 2 Drop, lift | Rings on the water: `ripple.wgsl` as it reads them | All of it |
| 3 Boats | The sea not drawn in her, let in when she is under (`hull.wgsl`) | Holes, the tool, the water in her |
| 4 Λ | All of it, on all four presets | A button on the page |
| 5 Together | The wash's edge as it is drawn | The page, wet sand, foam left, cloudy water, prints and ruts under water |

- **One page for all five: `playground/shore.html`**, the shore session's, opened from the hub with the real sea, the new sand, rain, boats under way and the canoe, each with a button or a slider. No address setting is
  needed for any of it. `surf.html` stays the sea session's bench, with a card in the hub.
- **Today's rain is live** (`Quality.rain`): the new one is a field of its own, 0 in the game on all four presets, on in the playground. The same for the ground's and the things' wetness.
- One number says how hard it rains, one how long it has (`Weather`), and both sides read them: nobody keeps a wetness of their own.
- People's wetness is Adam's (`src/human/wet.ts`), taken as it is.
- **The shore's part is built** (24 Dec, 23:30; `docs/worklog/shore-session.md`, "The five things"). Its three new fields, 0 on all four presets in the game and on in the playground: `shoreDrops` (drop and lift), `rainWet`
  (ground and things in the rain), `shoreCloud` (sand stirred up under the water). It reads `Weather` for how hard and how long, and `BoatRuns.sentAt()` for the boat it follows.

### Looked at from the page's own buttons, 24 Dec 2026, 23:33 to 23:42, High (main session)

All five are there and reached by a button. Not looked at then: Low, Medium, Ultra, the live game. Nothing timed. What is still wrong (pictures `docs/screens/look/five/fault-*.jpg`):

| | Fault | Whose |
|---|---|---|
| 1 | Wet concrete and road go strong blue under a grey sky | shore |
| 1 | Puddles are flat pale cut-outs with hard edges; no rings to be seen in them | shore |
| 1 | No beads to be seen on the canoe from the page's own view of her; sand soaked for a quarter of an hour is dark and dull, with no shine close to | shore |
| 1 | Near streaks are solid white sticks; the sea stays turquoise with a sharp horizon at 60% | sea |
| 3 | A holed canoe taken away leaves the water that was in her standing in the sea (twice out of twice; a whole one leaves nothing) | shore |
| 4 | The arms of the Λ are broken strips of foam; no waves stand along them; from the beach it can hardly be seen | sea |
| 5 | "Close to the water" sets the waves to 10 cm and they stay so for every other group | shore |
| 5 | Shoes look dry and stand on the water, on High too | both |
| Page | "Drop it" while facing inland drops it out of sight; "Walk through the wash" shows nothing for some 10 s while he loads | shore |

**The shore's rows mended, 25 Dec 2026, 00:25** (shore session; looked at on Low, Medium, High and Ultra, on the page only; before beside after: `docs/screens/look/five/mended.jpg`). What was done and what is still wrong:
`docs/worklog/shore-session.md`, "The five looked at from the buttons". The shoes: the shore fills the sea's `pass.waders` (`src/render/shore/waders.ts`, `wade.rs`) and the sea's pass draws what is under that level as under water.
Seen on the way and the sea's: the rain's 44 m curtain (`rainMesh.children[3]`) draws a hard curved line across the beach where it meets the ground.

### Looked at again after the mending, 25 Dec 2026, 00:53 to 00:57 (main session)

By the page's own buttons on High, and the feet on Medium; pictures `docs/screens/look/five/again/`. Not looked at by the main session: Low, Ultra, night, the live game. Nothing timed.

**Holds:** the Λ whole from above and behind (jet ski, canoe) at 0.80 m waves; the soles in the water on High, the shoes under it on Medium; nothing left when a holed canoe is taken away; "Drop it" from the beach's own view turns to
the water; the waves go back to 0.80 m and the page says so; wet concrete grey; beads on the canoe; the canoe mirrored in the puddle; the sea grey-green in rain.

**Still wrong, new or left:**

| | Fault | Whose |
|---|---|---|
| 1 | "The sea" after 18 minutes of rain at 60%: smooth brown patches with hard curved edges lie on the sand the waves have wet, gone when it is dried (`fault-patches-glints.jpg`). Standing water on the wash's own film, it seems; from 30 m up the puddles read as dark stains (`rain-30m.jpg`) | shore |
| 1 | Under the full rain cloud the sun still glitters on wet sand and on the sea to its right (same picture), and things throw a hard sun shadow (the horse: `fault-sun-shadow.jpg`; the dog from 30 m) | shadow and sand: shore; the sea's glints: sea |
| 1 | What is mirrored in a puddle has blocky edges close to | shore |
| 4 | From the beach the canoe's Λ cannot be seen in 0.80 m waves (`canoe-from-beach.jpg`) | sea |

**The shore's three rows are mended** (shore session, 25 Dec, 01:35; `docs/worklog/shore-session.md`, "Three rain faults"), looked at by the buttons on all four presets. The sun's shape under a thing is shared code, the shadow session's
(`castSun` in `src/npc/materials.ts`); this page sets it from the weather, the live game does not until Kobina says so. The sea's own glints under the cloud are still the sea's. By 01:50 also: the mirror fades up the
sand in place of ending in a line, and the waves' wet line is soft in the rain. Still stepped in the mirror: the horse's legs and tail. What is left is listed there.

### Third look, 25 Dec 2026, 01:46 to 01:49, High (main session)

Pictures `docs/screens/look/five/third/`. **Holds:** no brown patches at "The sea", no dark stains from 30 m up, the puddle's mirror smooth at the jerrycans, no sun's shadow under the canoe and the car in rain; the glitter on
wet sand goes out as the cloud closes, and none was seen on the sea. **Still wrong:**

- **Shore, new:** once a boat view follows ("From behind", "From the side", "From the beach"; "From above" goes the same way in the code), no other view button moves the eye until "Send it away": `ride` in
  `shoreFive.ts` puts it back each frame, and `look` in `shore.tsx` does not let go of `ship.follow` as a drag does (`moved()`).
  **Mended, 25 Dec, 01:58 (shore session):** any sending of the eye lets go of the boat (`free` in `shoreFive.ts`), and of two asked for the last wins, also while a boat or the canoe is still coming. Tried on High: all 33 view buttons
  after each of the four boat views, 132 of 132 let go, landed where the button puts the eye and stayed.
- **Sea:** from the new, higher "From the beach" the canoe's wake shows behind her, but as a few thin lines, not a clear Λ; the jet ski's is one strip of foam.
  **Mended, 25 Dec (sea session):** the eye now goes along the water's edge 62 m behind her and 25 m up (`ride` in `shoreFive.ts`; the wake itself unchanged): beside her both arms lie on one line, from
  behind they open. Two arms seen on all four presets at 0.80 m waves, canoe and jet ski. It is no longer what a man on the sand sees: from his height the Λ stays lost in the waves. Glints on the sea at 60% rain: none on all four.

**Both seen mended by the main session, 25 Dec, 02:08 to 02:10, High:** two arms from "From the beach" for the canoe and the jet ski (`five/third/canoe-from-beach-2.jpg`, `jetski-from-beach-2.jpg`); 43 of 43 presses of a view
button let go of the boat, 28 of them after the new "From the beach". Still open: the Λ from a standing man's height; clothes and shoes darkening when wet (Adam's); Ultra's `programscheck`, older than this work; night and
rain over 60% not looked at after the mending; the joining to `main.ts`; timings (his word first).

## Rules for both

- Playground first. In the live game every new thing sits behind its `Quality` field, off on all four presets, until Kobina
  has seen it and said yes. (He said yes to all that was built on 25 Dec 2026: the eighteen fields are on in the game. For
  anything newer the rule stands.)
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

- The new bed and slope stay in the playground (live since 25 Dec 2026). **Tell the beach session before either goes live.** Then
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
- The new bed, tide and longer wash are still in the playground only. (In the game since 25 Dec 2026. The street's people stay out of water deeper than 0.3 m by the tide: `wasm/accra-sim/src/ped.rs`,
  told the sea's level by `src/npc/life.ts` `sea`; none is told where there is no new sea, and they walk as before.)
- (23 Dec, asked for by the shore session) **The drawn water's level at one place**: `Shore.level(sea, x, z)` in `src/sea/live.ts` (three.js x, z; m over the mean sea; as of the last frame), out past
  the wash. High and Ultra: the waves, the surf and the tide (`Sea::level`). Low and Medium: their flat sheet's own height, the tide and 0.36 m, for waves are only shaded on it. Asked once for each
  splash made, never each frame.
- (23 Dec, 05:30) The new bed is deeper than 01 has it, so that waves crash at the shore: bar's top 2.2 m under at 40 m off, trough 2.8 m, 3.5 m past it (`Bed::default` in `wasm/accra-sea/src/bed.rs`).
- **The sea block from outside** (23 Dec, at the shore session's asking): `GpuOcean.block(on)` on High and Ultra; on Low and Medium the same layout from the plain sheet's own wash
  (`wasm/accra-sea/src/plain.rs`, 128 columns, 16 nodes, run-up 12 m: read the header's numbers), only with `Quality.surf` over 0. `Shore.block(sea, on, x, z)` in `src/sea/live.ts` is the one call for both.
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
