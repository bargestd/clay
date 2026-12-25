# Sea and shore

Kobina, 22 Dec 2026: the shore's waves, water and foam are poor and distorted; the sand has no depth, grain, sparkle or
kinds; nothing touches either; anything that can be Rust becomes Rust. Research first, then a page, then two sessions.

- **The page**: `page/index.html` (a live beach, foam and water close up, a canoe you can hole, a cut through the surf, the game's own shots with the faults marked, the
  decisions, the cost, his calls). Open it through a dev server at `/docs/research/sea-shore/page/index.html`.
- **Reports**: [01 sea and breaking waves](01-sea-and-breaking-waves.md), [02 sand and wet shore](02-sand-and-wet-shore.md),
  [03 interaction](03-interaction.md), [04 Rust inventory](04-rust-inventory.md),
  [05 his three links, close water, boats](05-references-and-boats.md), **[06 everything as an object you can make, edit and
  delete](06-editable.md), which comes first**. Each claim has its link and its trust mark.
- The game's shots in `page/img/` are not in git (`.gitignore`).

Nothing was benchmarked, by his word on the beach. Every cost is an estimate.

## Where it stands, 24 Dec 2026, 15:35

- **Timed on the shore test page** (High, 1920 x 1080; `docs/worklog/sea-session.md`, `docs/perf/2026-12-24-seaab-*.json`). Whole picture beside the sea: 19.0 ms in the morning, 11.1 ms after the sea session's speed work, 6.9 ms with the old sea. **The new sea is still slower than the old one on every preset**, so his wish for a faster one is not met yet.
- That speed work is not committed. All switches are still 0. Not timed: the full city, night, rain.
- What could be done next, ranked: `docs/research/sea-speed/README.md` (15 measures; every gain is an estimate, nothing built).

## Where it stands, 24 Dec 2026, 05:30

- **All of it is committed** (sea db7fcaef, shore 8a28d2a5, the beaches 8c2db77f, the animals 002180d2), not pushed. A clean copy of b5d1f4cc type-checks with no error, so the note on commits below is settled.
- Open: the final sea in the full game on every preset, all timing, switching it on, Labadi's run-up against the front tables.

## Where it stands, 24 Dec 2026, 05:15

- **The sea session is done with its list** (its word from him: "finish in 15 mins"): the white block at high tide is gone, the wash comes in lobes, Low and Medium's sheet is made again, boats have wakes. Seen on the small page only.
  Left: a dark bar on an unbroken wave from above, a nearly black sea on a moonless night, hard sun spots on Low and Medium, one graphics error at load.
- **In git**: the shore's own files (e1aae1e5, 2a004639), not pushed. A clean copy of that commit has 113 type errors, none of them there before these two commits. **The sea's files alone do not mend it**: it also needs the
  shore's lines in shared files (editor kinds and tools, `terrain.ts`, `main.ts`, `game.ts`, `kit/material.ts`) and the animals' `src/animals`. Commit them together and type-check a clean copy first.
- **Already in the working game, not switched off**: the canoes' new motor, painted sides and levels of detail (`assetLods`), and the new sea bed rocks on High and Ultra. Not timed.

## Where it stands, 24 Dec 2026, 04:15

- **The rebuilt wave was seen in the full game on High**, at Labadi (03:45 to 04:12, his word: "take the lock and finish your work"): three sets of 41 pictures. The wave itself holds up from the side. Mended on the way: canoes
  not drawn on High, foam ending in ruled lines after a hitch, dust over the wash, thrown water like cotton balls.
- **The sea's faults there**: the foam runs up the sand as a combed white sheet with a cut end; the thin water ends in a straight line on the sand; an unbroken wave from above is a short dark bar; the turquoise turns dark in a plain
  step 70 to 80 m out; at night the wash is a pale blue sheet beside a nearly black sea.
- The sea session is stopped, by him, and waits for his word. Low and Medium need its rebuild before anyone looks; Ultra not seen since these changes.
- Labadi: most waves now turn at 9 to 12 m, the highest reached 14 m; the front tables stand at 12 to 13 m. Still his call.
- Still 0 on every preset in the live game, not timed, not committed.

## Where it stands, 23 Dec 2026, 11:50

- **Checked in the full game** by the shore session (10:06 to 11:00, his word: "Check it in game"), all four presets at Labadi, switched on through the address only. It found the city not loading at all and four faults
  that were in the live game too; all mended (shore log, "In the full game").
- **The crashing wave was rebuilt** (his word, 10:36: "Rebuild it"): a thick, lumpy white roller, torn foam, water thrown up along the crest. Seen on the small page only; he has not judged it yet.
- **Waiting for him**: is the wave good enough; the High pictures in the full game (the shore session is paused); at Labadi the waves run 19 to 22 m up the sand near high tide and the front tables stand at 12 to 13 m.
- Still 0 on every preset in the live game, not timed, not committed. Low and Medium have only the flat wave.

## Where it stands, 23 Dec 2026, 07:00 (before the check in the game and the rebuilt wave)

Both sessions finished their steps on the small test pages. What each made, chose, checked and left wrong: `docs/worklog/sea-session.md`, `docs/worklog/shore-session.md`. Checked again here on 23 Dec:

- `surf`, `hulls` and the shore's ten `Quality` fields are 0 on all four presets, and nothing new is in `world.json`. The whole project type-checks; `tools/sea/washcheck.mjs 24`: the same to the bit.
- **Already on in the live game, whatever those fields say**: the wash and wave height in Rust, and the fixes to sun shafts, dark dashes on the water, fish tails and the ring round boulders. The full game
  has not been opened since. For 40 minutes on 23 Dec (02:37 to 03:17) it could not start; mended by reading, not seen running.
- **Seen in the pictures and still wrong**: Medium and Low have flat white bands with hard edges and, on Medium, a dark strip of sand between them in every shot from above; from 150 m the swell's shaded side is a dark
  band; tyre ruts are smooth, even channels without a tread. The rest is in the two logs.
- **Not checked**: any time or frame rate of the new version, the full game, Jamestown's rocks, Tema's harbour, Korle's mouth, and the sea's own drawn objects in the editor.
- **His call**: two of the three foam pictures in the live game (`public/water/foam_mid.jpg`, `foam_dense.jpg`) carry the four-pointed star that Google's Gemini puts on pictures it makes. They came with gpuocean; `ATTRIBUTION.md`
  has no source for them. New ones are a download.

## Found

1. **No wave breaks.** The game's waves are 22 m long and 0.3 m high; Accra's swell is about 1.4 m at 10 to 15 s. Nothing
   shoals, steepens or curls. Foam is laid by water depth, not by a wave.
2. **The sea bed decides whether waves crash.** On today's bed (0.035, then 1:50) a 1.4 m swell spills about 110 m out and
   reaches the sand as low white water. A steep face, a short terrace, a trough and a bar make it break again at the beach. For
   his calmer waves the shape was searched again on 22 Dec: 19 of 20 mixes of tide and size crash, none on today's bed (01,
   "The bed for calmer waves"; computed in the page's model, not measured). It costs no frame time.
3. **"Distorted" has seven causes** in `vendor/shaders/ocean.wgsl` (01, section 6). Five are nearly free to fix.
4. **Games move a stored wave shape** along the crest (Horizon Forbidden West is the best documented). No live simulation of
   the main break was found in any game.
5. **Nothing says "a foot landed here".** Three workers know it; none sends it.
6. **Close up the water smears** because no ripple is under 26 cm, four fifths run one way, the mirrored sky is a smooth blend and
   small ripples vanish without leaving roughness (05, section 1).
7. **The sea stands inside every floating canoe** (05, section 4). The physics has no water, so nothing floats or floods.
8. **The net of light at the shore is wrong** (he saw it, 22 Dec 2026), and the sea ignores rain, cloud, wind and shadows; harbours get beaches; Korle
   Lagoon is emerald; above and under water are two different seas (01, section 6.1).
9. **Almost no sea code is Rust.** The wash (`chain.js`, about 1 ms of the main thread by its own note) is first.

## Decided (22 Dec 2026)

| | Decision | Turned down |
|---|---|---|
| Swell | A repeatable train of waves in sets; Rust works out each wave once from a baked travel-time map of the coast | A live 2D simulation of the whole surf; filmed fluid waves |
| Break | One overturning profile table swept along each crest, one mesh strip a wave, replacing the shore ribbon | Depth-faded FFT or Gerstner waves alone |
| Wash | Stays on the CPU, in Rust, in a worker, driven by the white water that arrives | A GPU shallow-water wash: the edge would not be known to the game |
| Foam | Born from the wave, then ages by time since the last bore; lit and grey. A shore-fixed buffer on High and Ultra later | Foam by depth |
| Foam's look | Three layers on their own clocks (raised front, trail, what stays on the sand), bubbles within about 4 m; after anywater (MIT, to be credited) | One flat picture; anywater's baked loop |
| Water close up | Three sizes of ripple with roughness for what is lost, the real sky in the mirror, a small hot sun | One finer ripple size (tried in the game, not enough) |
| Light net | **None** where waves break or the wash runs, nor on the lagoons (22 Dec 2026). Changed 23 Dec 2026 ("I no more see caustics."): with the new sea it lies on the open water's bed, in the shallows and on hulls | Scaling it by depth, my first plan; none anywhere (22 to 23 Dec) |
| Weather on the sea | It takes rain, cloud cover, wind and the game's shadows; moonlight and sky from the game's sky | A sea with its own fixed fair day |
| Harbours, lagoons | Quays marked, with a dredged floor beside them; Korle dark and murky | Depth by distance to land alone; one look for all lagoons |
| Drops | Near ones bend the scene and stretch with speed; crown and web as small tearing sheets (built 23 Dec 2026: stretched, lit by sun and sky, not bending the scene, no web. **Changed 24 Dec 2026** on "emerge and drop splash droplets": what a thing throws up near the eye is round drops that bend the scene, a crown that tears, and a web and strings as it is lifted out, `Quality.shoreDrops`; the small splashes of feet and wheels stay as they were) | White dots near the camera |
| Boats | Each hull is a volume the sea is not drawn in; holes let it in by size and depth; water inside has weight; plug, bail, sink, break in two (built 23 Dec 2026, all but drifting and breaking in two) | A lid or a screen mask; a sinking animation; ready-made damaged boats |
| Sand | Nine kinds laid by the place; `Ground080` (on disk, unused) as the trodden sand; three layers in the ground's normal array, one read each | A finer mesh round the camera; computer-made sand; touching the colour array |
| Wetness | One number sets colour, roughness, grain and sparkle; colour goes first, shine last | Wet band fixed by height only |
| Sparkle | Single grains fixed in the sand, each with its own tilt, lit when sun, grain and eye line up; about 1 to 3 a square metre; no texture, sun and moon only, to 14 m (High) and 22 m (Ultra) | Deliot and Belcour's glints: about 0.6 ms on a stronger card |
| Touch | One stream of 32-byte events from physics, animals and the crowd | Drawing every body from below into a map |
| Sand's depth | Parallax occlusion mapping, prints and the scans' hollows in one march; 4 steps Medium, 10 High, 18 Ultra (23 Dec 2026, his word; it was one offset read) | A finer mesh |
| Sand map | A window round the camera in WebGL2: R depth, G rim, B turned sand, A wetness | A CPU copy sent to both devices |
| Water map | A small wave window in WebGPU, where the sea is drawn | iWave's kernel; a 3D fluid |
| Splashes | Drops worked out from a seed and the clock, sized by speed, mass and width | Particles simulated on the CPU |
| Rain | By formula | Drop by drop |

**The agreement between the two halves** ([CONTRACT.md](CONTRACT.md)): `water_at(x, z, t)` and the list of wash edges per column, both from the Rust wash.
The sea makes them, the shore reads them, and the page sends the same edges to both devices in the same frame.

## His calls (answered)

- **22 Dec 2026, the salmon page's code**: "I think we can use salmon code if we need to, and attribute as well. I'll tell the dev."
  It was ideas only until then. The list is in 05, section 3.1.
- **22 Dec 2026, a holed canoe**: "depends on the condition. Wallow sometimes or sink sometimes". Decided by what she carries against
  what her wood can lift, less what damage and age took away (05, section 4.3). Never by chance.
- **22 Dec 2026, the sand's sparkle**: "you occasionally see individual sparkling particles", as on his sand racer link. Rare single grains; it
  replaces the choice between 8 and 25 a square metre (02, sections 3.4 and 7).
- **22 Dec 2026, caustics at the shore**: "does't make sens". Taken out (01, section 6.1).
- **22 Dec 2026, what can hole a boat** (crashes, rocks, gunfire, only him): "All the above".

- **22 Dec 2026, his answers from the page** (then: "add the other things let's cook"):

  | Asked | His answer | What it means |
  |---|---|---|
  | The sea bed | "Yes, a real beach bed but with style that makes the game come alive" | each beach gets its own character (06) |
  | Size of the waves | Calmer | about 0.8 m, sets to about 1.2 m. The crash comes from the steep face, not from height |
  | The tide | Moves with the game clock | about a metre, twice a day |
  | The water's colour | Keep the turquoise | only the hard line to navy and the distortion are fixed. No sandy green, no murk in the surf |
  | What first | Free and cheap parts | spray and swirling foam wait for a saving |
  | How long prints stay | About 15 minutes | |
  | Two sand scans | Yes, both | downloaded 22 Dec, 2K: `pipeline/cache/textures/polyhaven2k/sand_03`, `damp_beach_sand_02` (21 MB, not in git) |
  | Labadi's sand | As now | |
  | Point 4 | left empty | closed; not to be asked again |

- **22 Dec 2026, it is an engine**: "beyond default values. this is a game engine where things are supposed to be creatable/editable/deletable".
  All of it is objects: [06](06-editable.md). It overrides the other reports where they have a constant.
- **22 Dec 2026, the Sea's parts**: "I want to be able to hide the individiual parts (top, underwater, animals, plants, bed items; all well names) and
  inspect". The Sea opens into Surface, Underwater, Sea animals, Sea plants, Sea bed items and Sea bed; each has an eye and an Inspect that shows it alone
  ([06](06-editable.md), "The Sea in Entities"). The sea session builds it first.
- **23 Dec 2026, 18:19, the net of light changed**: in a list of faults he gave the sea session: "I no more see caustics." Read as wanting it back, away from the shore, where he had said on 22 Dec that it "does't make sens". With the new sea on
  (`surf` 2, High and Ultra) it lies on the open water's bed and on what stands in it, and not where the waves break or the wash runs (`gpuocean/params.ts` `SEA_NET`). The live game still has none.
- **22 Dec 2026, evening, done**: the light net is out of the game, above and under the water, sea and inland (`gpuocean/params.ts`, `inland.ts`, `water/ocean.ts`,
  the saved 0.15 in `world.json`). At 0 the shaders skip its texture reads. It was also the static over the sea from 60 m (01 section 6.1, row G). The slider stays in Properties.
  What it was hiding: the sand under the water is one flat colour. Looked at in `playground/surf.html`, not in the full game.
- **22 Dec 2026, speed**: "I'll be very happy if the new version's perf is better that what we have today". The goal is a sea and beach that cost **less**
  than today's on every preset, not merely fit. See "Paying for it".
- **22 Dec 2026, testing**: "test in isolation so not load the machine". One small page, one system, one page open at a time (CONTRACT, "Testing").

- **24 Dec 2026, evening, what he has not seen**: rain that is real (drops, things that collect them, ground that wets over time, rings on water), splash drops going in and coming out, boats that keep the sea out until
  holed, the Λ behind boats and jet skis, sand and water together; "for some of them there's not tool in the play ground to test them". What was found, and who does which, is in [CONTRACT.md](CONTRACT.md), "five things he has
  not seen". Three decisions change with it: drops near the eye **do** bend the scene and the web on leaving the water **is** built (both were left out on 23 Dec), and rain is more than a formula on the sand. All of it is reached by
  a button on one page.

## His calls (open)

None. What he has not been asked about is decided here and shown to him in the playground.

## Paying for it

Faster than today means taking out before putting in. In this order, each behind its switch so before and after are the same build:

| Out | Why it saves |
|---|---|
| The light net, above, below and on the sea life | two texture reads a pixel of shallow water, and noise on every pixel of bed under water |
| The wash on the main thread | noted as about 1 ms a frame in our own code; Rust, in a worker |
| Nearest stretch of coast, wave height lookups | thousands of lookups a frame in TypeScript |
| Water drawn where foam, sand or land hides it | shaded today and then covered |
| The bed's refraction picture where the water is too deep to see through | drawn for the whole frame today |
| Three texture reads for a sand layer that needs one | 02, section 9 |

Then the new parts are fitted into what was freed, preset by preset. A part that does not fit waits, and he is told.
**No timing is run until he says so**; the switches make the comparison possible any day.

### Timed: today's sea, 23 Dec 2026 (his word, for this run only)

Median ms a picture over 5 rounds of 90 drawn frames, sea on and off in turns, 1920x1080, M3 Pro, on `playground/surf.html` (ground, sky and sea only).
Code of 00:18: today's sea with the sea session's show/hide switches in it, all on; the new sand off. `node tools/seaprof.mjs <high|ultra> <tag>`; results
in `docs/perf/2026-12-23-sea-before-{high,ultra}.json`.

| View | High: page, **sea's part** | Ultra: page, **sea's part** |
|---|---|---|
| Standing at the water, looking out | 6.1, **2.2** | 8.0, **4.1** |
| The edge of the wash, looking down | 7.4, **2.5** | 9.4, **4.6** |
| From 30 m, slanting | 7.4, **2.9** | 10.8, **6.3** |
| From 600 m | 5.1, **1.8** | 7.5, **3.8** |
| Under water | 5.2, **2.1** | 6.5, **3.4** |
| The first view again, at the end | 6.5, **2.6** | 9.0, **5.1** |

- **The first view cost 0.4 ms (High) and 1.0 ms (Ultra) more at the end**, over the 0.3 ms limit, so the script marks the run "not usable". Without the
  sea that view was the same both times (3.86 and 3.83; 3.91 and 3.91), so the machine was steady and the sea itself had become dearer. **Cause not
  found**: the sea session should look (what is still on after a dive or a move; the foam building up). Until then a change smaller than 0.5 ms on High or
  1 ms on Ultra says nothing, and an "after" goes through the same views in the same order.
- "Off" draws the bare bed where the water was. The full game was not timed, nor Low and Medium, which do not draw this sea.
- A first run the same night was thrown away (it timed frames handed over, not frames drawn).

## Order

Sea: the net of light out (back in open water since 23 Dec 2026), weather and shadows in; the wash and wave height in Rust; distortion, the close-up water and foam; swell as white water; the bed, then the lip; light and spray.
Shore: the events; the sand and its kinds; the sand map; the wash wiping it; ripples, splashes, drips, rain, sound; then floating and
flooding in the physics. The sea kept out of hulls is small and can go in early, on its own.
Both in a playground first. Nothing in the live game changes until he has seen it.
**On in the live game since 25 Dec 2026, on all four presets** (Kobina: "turn the new sea on as default for the game and commit"): the sea, the shore, the rain and the wet ground together, as he tried them on
`playground/shore.html`. The values are in `src/core/quality.ts`; what was put right on the way is in `docs/worklog/shore-session.md`, "Live". Not timed in the full game.
