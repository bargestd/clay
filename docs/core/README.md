# The core decides what runs

Kobina, 30 Dec 2026: "I don't want one off rules... I want these optimisations... to be built into the very core of the engine so that add
new things won't have use redoing them again." This is the map: what is global, how each part is built to be fast, what a new thing gets
without asking, what it may turn down, and the order of building. The rule for every session is in `CLAUDE.md` ("The core decides what runs").

**State, 31 Dec 2026:** built: the list of everything drawn (1), who sees it, in the main view and in the shadows (2, 3), the plan of the frame (4),
the store of copies (5), shader loops with a fixed end (6), what solid things hide wherever they stand (7), and the check (8). What is not built, and
why, is said in each part. See parts 1, 2 and 5 at work: `/playground/core.html`.

## What is wrong today, measured

High, 1920x1080, development machine, `tools/perf/waste.mjs`. "Less" is what a frame gets shorter by when those draws are left out, so it is
the most a perfect test could give, not a promise.

| Place | A frame | Main-view draws no pixel of which is seen | Sun-shadow draws whose shadow can fall on nothing in the picture | Less, both |
|---|---|---|---|---|
| A street | 11.9 ms | 56 % of about 290 | 78 % of 303 | 2.2 ms |
| Makola, street level | 13.9 ms | 85 to 87 % of about 500 | 77 % of 420 | 3.9 ms |
| 150 m up | 14.0 ms | 21 to 25 % | 63 to 70 % | 0.8 ms |
| 600 m up | 14.5 ms | 12 % | 79 % of 626 | 1.1 ms |
| Medium, street / Makola | 5.9 / 5.7 ms | 58 % / 58 % | (no sun-shadow draws) | 1.2 / 0.7 ms |
| Low, street / Makola | 2.8 / 2.8 ms | 55 % / 51 % | (none) | 0.5 / 0.8 ms |

Ultra was not measured in the city.

(Taken before anything here was built; what it is now: "Where it stands", below the parts.) **Where High's street stands now**, 10.5 ms, by leaving parts out (`shade.mjs`, `passes.mjs`, `fields.mjs`):
shading 4.4 (the surfaces' own look 2.7, light 1.7, of which the sun's shadow lookups 1.0); the sun's shadow maps drawn 0.2 to 0.5; every pass after the
picture 0.6 together; a perfect test of what is hidden would take off 1.3 more, needless shadow casters 0.06. The page's own work is 3.4 ms beside
that, 2.9 of it handing over the draws. **So High's gate (7.0 ms) is not reached by leaving out what nobody sees**: what is left is the picture itself.

**Why it happens.** Everything is asked for by name, in separate lists: `occlusion.ts` PREFIXES, `lighting/index.ts` CASTERS, the lists in
`mainCull.ts`. A new system is in none of them, so it gets nothing. The scene is watched for direct children only, so a mesh added later inside
a group is never seen by any list. `tools/core/corecheck.mjs` counts what grew round that: 196 places out of every shared test, 51 refills on a
turn, 58 frame loops, 88 off-screen pictures, 13 watches on the scene, 12 shadow flags, 8 view tests.

## The parts

### 1. One list of everything drawn (built 30 Dec, `src/core/scene`, `wasm/accra-core`)

- **What**: every mesh, line, point cloud and instanced mesh, at any depth of the scene, has a row from the moment it is added until it is
  removed. Nobody registers anything. This is what makes the rest inherited.
- **How**: `Object3D.add`, `remove` and `attach` are patched once. A row holds boxes, one for each 64 m square of the ground the thing has
  anything in (copies: 32 m), so one mesh that spans the city is judged square by square. Corners and placements are read in Rust. What moved
  (told by `stillMatrices.ts`), was filled again or was given other geometry is boxed again before the next picture.
- **Shaders that move things** are read once, as they go to the GPU (`corners.ts`): one that leaves its corners alone is judged by them, one
  that moves them is judged by its sphere, or not at all if it comes in copies. **What a new shader says**, on the very line that moves a
  corner: `/* core: room 2 */` (no farther than 2 m), or `/* core: corners aA aB aC aD */` (a face an instance, its corners in those).
- **What a new thing may say**: `core(o, { seen: 'always', why })`, `core(o, { bounds: box, why })` for one whose place only it knows.
- **Drawn as ever, unasked**: skins, what is drawn over everything, and what stands out of three's own test with something waiting on its
  draw (all that is warmed at load: left out, 34 of the props' stood for ever and cast shadows).
- **Not yet through it**: the street's life, trees, grass, terrain, the sea (each has a cut of its own in Rust; they say nothing of their
  place yet, so they are drawn as ever); the lighting's own list of casters; the 13 watches.

### 2. One answer to "who sees it" (built 30 Dec for the main view and the sun's shadows; the reflection picture and the lamps' own shadows are design)

- **What**: one call a frame says which rows are out of the picture or behind walls, and `mainCull.ts` leaves those out of the main view.
- **Behind walls**: the occlusion worker (`wasm/accra-vis`) has the same boxes by the same numbers. The walls are the buildings', the
  hand-built models', and now the compound walls' too (a wall a car has gone through is not among them).
- **An answer some frames old is still right**: boxes are no longer widened by 1.5 m. The edges of the drawn walls are pulled in by exactly as
  much as the eye's own pace can move them, and the walls are drawn over a wider view than the camera's, by as much as it is turning. Farther
  than that, the answer is not used.
- **Proof**: `tools/core/seen.mjs` draws the same moment with everything and with what is left out. 136 views (all presets, streets, the mall,
  from the air, by night, walking, running and turning fast): not one pixel differs. On High everything; the mall, Ultra, Medium and Low
  without the later change that draws a little more (what waits for its draw).
- **Cost on the page**: 0.04 ms a frame on Low and Medium, 0.17 on High's streets, 0.24 to 0.29 on Ultra, 0.42 in the mall. **The target was
  0.1: not met on High and Ultra.** What is left is asking 2,000 to 6,000 things each frame whether they changed.
- **Main-view draws nobody sees**, High, without traffic: street 138 to 92 (59 to 51 %), Makola 321 to 206 (84 to 77 %). **The target was
  under 25 %: not met.** What is left is mostly draws whose many copies are spread over the market, kept whole for one copy that may show:
  that is part 5. With traffic, the street's life too.
- **A wall gives way at both sides of every corner (30 Dec, evening).** The answer is some frames old, so what it hides must be hidden from every place the eye can have got to. Near walls'
  corners gave way before, and what is farther was taken to run on behind them; it may end just there, and a step aside opened a gap still called covered. Now both sides of a corner count as
  unknown, and every wall is drawn a second time with its own free ends and top shortened by what a step can matter, so a wall that does go on behind a corner hides there. Held against 2.4
  million exact lines of sight round random buildings (`cargo test` in `wasm/accra-vis`; the old way fails it). It hides more as well: High, main-view draws, street 182 to 150, Makola 256 to 236.
- **Boxes in runs of 32**: a run out of the picture is one test for all of its boxes. The look is 0.06 ms standing and 0.09 turning on High's street.
- **The street's people (31 Dec)**, their hair and their shadows go by the cars' own cut (`Quality.lifeCull`, `cull.rs` in `wasm/accra-sim`): those nobody can see stand last in their group and
  are not drawn. Makola, High: 174 people within range, 115 drawn, about 0.4 ms less (12.1 to 11.7); nothing to measure on Medium, Ultra or the street. An earlier note here, that the unseen cost
  0.1 to 0.2 ms, was wrong: all of them cost 0.8 to 1.0. Held by `tools/occlusion/people.mjs` (nobody left out would have shown: four presets, day and night) and `peoplebounds.mjs` (the room
  each is given). Those who still go to waste stand behind market stands, which hide nothing yet.
- **Not through it, with the reason**: the grid's thin wires and the masts' cards (their corners come from a table, their own kernel chooses them), so they are drawn whenever chosen.
- **The most that is left to win**: 1.3 ms at both High streets. Nearly all of it is meshes of a whole chunk seen through a gap: 8 of 18 building chunks at
  the street with no pixel in the picture. The next step is a chunk drawn by its squares, those seen alone.

### 3. Sun shadows only where a shadow can be seen

- **a. No sun, no shadows (built 30 Dec).** By night the sun's strength is 0 and the whole city was still drawn into its shadow maps: 287
  draws and 3.2 million triangles a frame at the street, about 1.0 ms. Now none. The shadows come back whole at dawn (checked: night and day
  again, two places). `lighting/index.ts`, `viewCull.ts`.
- **b. Only casters whose shadow reaches something in the picture (built 30 Dec, `Quality.shadeSeen`).** The occlusion worker knows how far one sees in
  each part of the picture; it marks the parts of each cascade between the eye and there, and a caster that touches none is left out
  (`lighting/seenShades.ts`). With it, High street 12.02 to 11.69 ms, Makola 11.91 to 11.28, Ultra street 18.71 to 17.69.
- **Things that come late (30 Dec).** A mesh put inside a group after load neither cast nor took a shadow, and was drawn into the reflection picture: whole footbridges, late street props, the
  market's glass. The list tells the lighting of each now. **This changes the picture**, for the better; 0.07 ms on High beside a footbridge.
- **c. Still things drawn once: turned down.** All that the sun's shadow draws still cost is 0.2 to 0.5 ms on High; keeping a second atlas would win less
  than it costs in memory.
- **d. Heavy cloud: nothing rests.** Under the heaviest cloud 18 % of the sun is left and its shadows still show. Letting them go would change the picture: Kobina's call.

### 4. One plan of the frame (built 30 Dec, `src/core/frame/plan.ts`)

- **What**: a pass, a bake or a choice says once what it **needs** (the sun, night, rain, wet ground, water, the open air, a low eye, the picture shown) and what
  makes its last result old (the camera gone or turned so far, so many frames, something changed). `part.due()` answers; resting is what happens by itself.
- **On it**: the ground's choice of pieces (8 % of frames with the eye still), the puddles' mirror; under the full-screen map plants, leaves, grass and fountains rest.
  The lamps' block is sent once when it is empty, not each frame; the clouds rest behind roofs; the walk over the scene passes by single things that stand.
- **Proof**: `tools/core/plancheck.mjs` (2.9 ns an asking) and `planpage.mjs`: in sun, rain, after rain and at night in rain, on High and Ultra, the picture is
  the same with its parts resting and with every one made to run.
- **Cost of the page standing still**: 0.5 ms beside handing over the draws. **Target, under 1 ms: met.**

### 5. One store of copies (built 30 Dec, `CopyStore`, `src/core/scene/copies.ts`)

- **What**: give it the placements and the model's levels; it keeps the lists for the view and for the shadows apart in Rust, a cell at a time, picks the
  level, fades, and caps by the preset. A system whose own kernel makes its lists uses the **chosen** form (`chooseBy`).
- **On it**: roof tanks, street lamps, shelters, shop gates, carports, air-conditioners, wall spikes, props, yard plants, signal poles and heads, aerials, bins and refuse,
  billboards, masts. On the same view test in Rust (`wasm/accra-view`) but with lists of their own: signs, the grid, the market, balconies and gates (`accra-gen`).
- **A view test in a kernel** is `accra_view::View` (`sees`, `how`) and its lists `accra_view::List`: never written again.
- **Proof**: `tools/core/same.mjs` holds the old code's page against the new one's; `seen.mjs` everything against what is left out.

### 6. Shading: no loop without a fixed end (built 30 Dec); the rest measured, and left

- **Every shader loop has a fixed last step.** Chrome on a Mac guards a loop that might never end (a `while`; `i < n` with n worked out in the shader), and
  the guard slows the whole shader for every pixel, run or not. The lamps' two loops did that to every lit surface. **Medium: street 5.6 to 2.9 ms, by night 6.7 to
  3.4, Makola 5.6 to 4.3.** Same sums, same picture. High and Ultra did not change. `corecheck.mjs` fails on a new one; `shaders.mjs` lists those of code from outside.
- **Turned down, measured on High's street**: programs made without the lamps' loop where no lamp reaches (0.2 ms once the loops are mended), no shadow lookup on faces turned from the
  sun (0.06), `discard` out of opaque things (0.1), the local reflection probe (0.03).
- **Not built**: one shadow sample first, the soft edge only where it is needed. There is at most some 0.5 ms in it, and thin shadows would go missing.
- **What is left is the look**: roads about 2.0 ms and buildings 1.6 to 2.1 of High's street. Their detail already ends with distance.

### 7. Whatever is solid hides what is behind it (built 30 Dec)

- **What**: `occlusion.standing(mesh, on)`: a thing that stands still gives its upright faces to the occlusion worker, which finds them itself, and hides what is behind
  them as a building does. Stations use it: in Afienya's hall and on its platform up to a third of the draws go (280 to 187 looking south, 281 to 228 west).
- **Not one thing with the mall's sight** (`wasm/accra-mall`): that knows openings and floors, and stays the mall's.

### 8. The check (built 30 Dec)

- `npm run check` runs `tools/core/corecheck.mjs`: a file with more one-off copies than it had on 30 Dec 2026 fails, and the message says what to use
  instead. What was there is in `tools/core/allowed.json`, which only goes down (`--lower`).
- `tools/perf/waste.mjs` measures what is drawn for nothing at any place, on any preset; `--check` holds the pictures against each other.
- `tools/perf/ablate.mjs`, `passes.mjs` and `cpuprof.mjs` work out in the city now, not only in the mall.

## Where it stands (31 Dec 2026)

Uncapped frame, ms, p50 / p99, M3 Pro, 1920x1080, no traffic, people or birds, old code and new in turns (`tools/perf/ab.mjs --was=`).

| Preset (gate) | Street, old to new | Makola, old to new |
|---|---|---|
| Low (3.0 / 5.0) | 2.69 to 2.56 / 3.6 | 3.18 to 3.14 (rounds differ by more) |
| Medium (6.5 / 8.3) | 5.77 / 7.3 to **2.78 / 4.2** | 5.42 / 6.7 to **4.22 / 5.6** |
| Medium by night | 7.30 / 8.3 to **3.78 / 4.3** | 6.56 / 7.9 to **5.18 / 6.2** |
| High (7.0 / 8.3) | 11.40 / 14.5 to 10.49 / 13.0 | 11.26 / 14.5 to 10.58 / 13.0 |
| Ultra (14.0 / 16.7) | 16.85 / 34.4 to 15.81 / 34.1 | 15.91 / 35.4 to 15.58 / 35.0 |

The old code here already had the first steps of 30 Dec in it (its field was off), so the fields show what they do and the loops what they did. Draws, High: street 457 to 275, Makola 618 to 367;
triangles 4.3 to 2.3 and 4.1 to 2.3 million. The mall now: Medium front 3.3, main hall 2.9, hall 2.6, court 3.2; High 10.5, 5.9, 7.8, 7.5.

**Low misses its gate by a hair at Makola, High and Ultra miss theirs.** High needs 3.5 ms more out of the picture itself (part 6).

## What a new thing gets, and what it may turn down

It inherits all of this by being added to the scene. To turn a part down it says so, with the reason, on the object:
`core(mesh, { ... , why: '...' })`. An opt-out with no reason fails the check.

| It gets by itself | It may say | When that is right |
|---|---|---|
| left out when out of view, too small, or behind walls | `seen: 'always'` | a full-screen quad, the sky |
| casts when its shadow can be seen | `cast: 'never'`, `cast: 'near'` | flat things on the ground; small things |
| receives shadow | `receive: false` | it glows |
| left out of the reflection picture when small | `probe: true` | a landmark seen in glass |
| light its place can get | `light: { lamps: false }` | no lamp ever reaches it |
| rests when nothing changed | `every: 1` | the player, his car |
| levels, fade and caps by the preset | its own `Quality` field | as in `perf-gate` |

**Never by default, always asked for**: anything that changes the picture (a shorter range, a coarser level near by, fewer shadows).

## The order

(All seven were taken, in this order; 3c and most of 6 were measured and turned down.) Each step is on by a `Quality` field, compared with the old way on one page, its pictures held against each other, and the old way taken out
once Kobina has seen it.

1. Registry (1), with today's lists read from it. No change to the picture or the time; everything later stands on it.
2. Who sees it (2): the largest sure win at street level, on all four presets.
3. Shadow casters (3b), then heavy cloud (3d).
4. The missing 5 ms split, then light and detail (6): the most to win on High, and the least known.
5. The frame's plan (4).
6. The store of instances (5), a system at a time.
7. Still shadows (3c), if 3b leaves enough to win. Rooms (7) for the stations.

## What others do

Read as talks, slides and published code; numbers are theirs, on their machines.

- **Flat arrays instead of trees for culling**: Frostbite rewrote its culling that way for Battlefield 3
  ([talk](https://www.ea.com/frostbite/news/culling-the-battlefield-data-oriented-design-in-practice)). Part 2.
- **Casters tested against a mask of what receives**: Bittner and others, 2011: three times fewer casters in the one view shown
  ([paper](https://www.cg.tuwien.ac.at/research/publications/2011/bittner-2011-scc/bittner-2011-scc-draft.pdf)). Part 3b.
- **Shadow updates capped and spread over frames**: Cyberpunk 2077
  ([talk](https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Dybisz_Shadows-Optimizations-in-Cyberpunk-2077.pdf)). Part 3c.
- **A frame as a graph, with what nothing needs left out**: Frostbite
  ([talk](https://www.gdcvault.com/play/1024612)), Filament ([notes](https://google.github.io/filament/notes/framegraph.html)). Part 4.
- **Light culled by zones and depth slices**: Call of Duty Infinite Warfare, 17.5 to 14.4 ms in one scene
  ([slides](https://www.advances.realtimerendering.com/s2017/2017_Sig_Improved_Culling_final.pdf)). Part 6a.
- **Programs without what a surface does not use**: Blender on Apple's chips, 58 to 12.5 ms
  ([Apple](https://developer.apple.com/videos/play/wwdc2023/10127/)). Part 6a.
- **Shadow filtering only at the edges**: GTA V ([study](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)). Part 6b.
- **Rooms and portals**: Doom 3 ([review](https://mail.fabiensanglard.net/doom3/renderer.php)). Part 7.
- **Apple's chips reject hidden pixels before shading them, and `discard` stops that**
  ([Apple](https://developer.apple.com/videos/play/wwdc2020/10602/)). Part 6d.
- **Looked at and turned down**: virtual shadow maps, a visibility buffer and classic deferred shading (WebGL2 cannot do them well); asking the
  GPU in the same frame what is hidden (it waits). How Spider-Man, Fortnite and The Last of Us Part II do it: unverified.
