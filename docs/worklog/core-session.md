# The core: one list of everything drawn, and who sees it

30 Dec 2026. The map is `docs/core/README.md`; this is parts 1 and 2 of it, built (`Quality.seen`, 64 m on every preset; `?qset=seen:0` is the
old way). Uncommitted.

## What was built

- `wasm/accra-core` (35 KB): rows, boxes by squares of ground, four boxes at a time against the picture's sides. 6 tests.
- `src/core/scene/index.ts`: the scene's `add`, `remove` and `attach` patched, so nested things are caught; what moved or was filled again boxed
  again. `corners.ts` reads each shader once as it goes to the GPU.
- `wasm/accra-vis`: the walls' edges pulled in by the eye's own pace, column by column and row by row; the walls drawn wider than the view by its
  turning; an answer says whether a box went on past the side. 4 tests, one of them against exact lines of sight, and it fails with the edges left alone.
- `wasm/accra-tops` `walls_of`: the compound walls' solid faces, made with the mesh in the worker, hide what is behind them (and the street's cars).
- `playground/core.html`, `tools/core/{seen,pagecheck,corners}.mjs`, `tools/perf/ab.mjs` (two settings of one field in turns, one page drawing at a time).

## What went wrong on the way, and is caught now

- A box that crossed the picture's side was called hidden by the part of it in view: a quick turn could leave out what had just come into sight.
  It was so before the list too. The proof had not shown it, by luck; it turns fast now.
- What is warmed at load counts its own draws and leaves when it has had enough. Left out, 34 of the props' stood for ever and cast shadows (162
  shadow draws a frame for 105). The core tells such a thing by itself now; `pagecheck.mjs` tries one.
- The first timing had the street's traffic in it: 60 car draws on one page, 4 on the other. Hold draws against each other with
  `--qset=traffic:0,people:0,birds:0`.

## Numbers

Uncapped frame, p50, M3 Pro, 1920 x 1080, no traffic, people or birds, 3 or 4 rounds in turns (`tools/perf/ab.mjs`). Old: `seen:0`.

| Preset | Street, old to new | Makola, old to new | On the page, a frame |
|---|---|---|---|
| Low | 2.63 to 2.71 ms (noise) | 3.21 to 2.89 ms (rounds differ by 0.5) | 0.04 ms |
| Medium | 5.69 to 5.61 | 5.70 to 5.76 | 0.04 to 0.06 |
| High | 11.36 to 10.58 | 11.33 to 10.98 | 0.17 to 0.18 |
| Ultra | 16.72 to 16.13 | 16.32 to 15.79 | 0.25 to 0.29 |

High at the mall's front: 11.14 to 10.47 ms, 0.42 ms on the page. In the worker 1.9 to 2.1 ms an asking (1.2 before the edges and the walls).

Main-view draws with no pixel in the picture, High: street 138 of 233 to 92 of 182; Makola 321 of 384 to 206 of 268.

## Not met, not done

- Under 0.1 ms on the page: not on High and Ultra. Every thing is asked each frame whether it changed; being told instead is the way.
- Under 25 % of draws for nothing: 51 and 77 %. Draws with copies all over the market (part 5), and with traffic the street's life.
- High is still over its gate (7.0 ms) at both streets, as before.
- Not timed: the bench flight, with traffic, any other machine.
- TypeScript left: the patches of three's own functions, reading its objects, handing arrays to wasm, and the shader reader (text, once a shader).

## 30 Dec, evening: parts 3 to 7

Kobina: "Yes do all these tasks till finish". The map (`docs/core/README.md`) says what each part is now; here is what is not in it.

**The find: loops.** Medium's surfaces cost 2.7 of 5.6 ms with the lamps' loop in them, by day, no lamp lit. Not one part of the loop did it, and an
empty walk cost the same: a loop with no fixed last step does (ANGLE, Metal). Both given one, 2.9 ms. 23 of ours mended: lights, bottles, terrain, sea, boats' holes, retro,
racks, saloon, blinks. The old loops put back into the finished shader bring the cost back (2.55 ms by day, 3.3 by night, 1.3 at Makola): `tools/perf/shade.mjs --cuts=FILE`.

**Traps**
- A shader that fails to build says nothing in the game (`checkShaderErrors` off) and its things are not drawn: it reads as a great saving. `shade.mjs` holds the picture against
  the first now and prints how far it is; `tools/core/shaders.mjs` builds every program at five places (255 on High).
- After a material is changed its program is compiled beside the frame and its things wait: time only once as much is drawn as before (`shade.mjs` does).
- Turn the eye with `V.look` (`TURNER` in `waste.mjs`), never the drawing camera: the game puts it back, and every system has chosen for the old way. A "missing" roof house was only that.
- Two halves of the settings that each save much and little together (`fields.mjs`): one page was timed half loaded. A half is believed when its own halves add up.
- Street traffic differs from load to load: `--qset=traffic:0,people:0,birds:0`.

**Tools**: `tools/core/{same,seen,shaders,loops,plancheck,planpage,who}.mjs`, `tools/perf/{shade,fields,ab,passes,waste,cpuprof}.mjs`.

**The gap at a corner** (found by a failing test, which itself was only a stale build). Two walls that meet at one line of sight were a closed wall to the worker, and a step aside opens them. No
picture check had met it. `give` in `wasm/accra-vis` lets both sides of an edge give way; `draw_short` draws each run of walls again, cut in plan by the two lines from the eye that pass its free
ends by `side`; `sides` cuts the picture's own sides last. Safe each alone, so the nearer of the two is. The first alone cost 54 to 81 draws at the two streets; with the second there are 20 to 32
fewer than before. After it: 96 views on all presets, by day and night, in the mall, the station and low in the air: no pixel differs from drawing everything.

**Old against new, close to each converted thing** (`copyspots.mjs` finds them, `same.mjs` holds them): what differs is not theirs. Hold the old code against itself by the same way there first:
a market stand stands on the ground as it was when it came (up to a hand's breadth by the order things load in, before and now), a window's reflection is from where it was last taken, and far
road sheen differs from load to load (250 to 660 pixels).

## 31 Dec: the street's people, the last timings

- **People** go by the cars' cut: `Cull::person` (a box of 1.15 m to each side, 2.35 high; the clips need 1.0 and 2.07), classes in `out.rs`, their counts, their hair's and their shadows' in the second
  header row (`layout.ts` C.ped, C.hair, C.shade). A variant's shadows are drawn whole or not at all. One aboard a train is always drawn. The cut needs the vehicles' pack: with `traffic:0` it is off, so
  time it with traffic on.
- **How it was nearly missed**: the cost had been noted as 0.1 to 0.2 ms. `tools/perf/without.mjs` (draws swallowed on the way to the card, in turns) says 0.8 to 1.0 for all of them, and an occlusion query a
  draw that 5 of 51 show anything.
- **Two traps in a check that draws what the game left out**: three makes a mesh's `modelViewMatrix` only for what it draws itself, and sends an attribute only then. Both have to be done by hand, or
  the check draws the wrong person through an old view and calls it a fault of the game.
- **Late things' shadows**: pictures with and without the one line (`drawn.deep` in `lighting/index.ts`) at the N6 footbridge: no shadow on the road before, one now. 7.10 to 7.17 ms.
- `ab.mjs`: for a second after a page is let go its frames come in pairs of 3 and 14 ms; `--warm=1500` waits that out. Ultra's p99 (34 to 35 ms) is the same old and new; not looked into.
