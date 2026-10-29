# Work log: play slower than the editor

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "playmode" (Claude Desktop, the shared checkout), 25 Oct 2026. Kobina: "the game in the editor is really
fast but in play mode is oddly slow. why? let's fix it". Nothing committed.

## What play does that the editor does not

Same build, same pose, same page; only the editor opened and shut (`tools/editor/playprof.mjs`):

1. **The canvas is the whole window.** With the docks open the editor draws 1300 x 703 (0.91 Mpx) of a 1920 x 1080
   window; play draws all of it (2.07 Mpx, 2.3 times the pixels). Play drawn at the editor's size has the editor's
   median, so this part is pixels, as expected: 10.4 ms against 12.9 ms (uncapped, High, bench pose).
2. **Two blurred panels over the canvas (the cause).** In play the HUD (`#hud.panel`, 242 x 111) and the status bar
   (`.editor.playing .statusbar`, 1920 x 33) sit over the canvas with `backdrop-filter: blur(8px)`; while editing the
   HUD is hidden (`editor.css`, `.editor.editing #top`) and the status bar is outside the view. Either one alone is
   enough: Chromium then composites the whole canvas through a pass of its own every frame, on the game's GPU, and
   the game's GL calls wait for it. Uncapped this shows as a pair of frames (about 20 ms, then 6 ms) twice every
   16 frames or so; at 60 Hz as a third of the frames missed.

Ruled out on the way, each with a measurement: the labels (`setLabels(false)`: no change), the camera drifting at rest
(no movement in 2 s), layers hidden in the editor (none on a fresh page), the status bar alone, the HUD alone (each
still leaves the other), any JS function only play runs (CDP CPU profile, play against edit at one canvas size: the
difference is all GL calls waiting, `uniformMatrix4fv` 1.57 s against 1.38 s of 4 s).

Why the perf tools never saw it: the bench and `tools/profile.mjs` load the page as `harness`, which mounts no UI.
`tools/editor/uiprof.mjs` and `playprof.mjs` keep the UI.

## The change

- `src/style.css` `.panel`: no `backdrop-filter`; `--panel` more opaque in its place (light 0.80 -> 0.88, dark
  0.72 -> 0.84). The HUD, the perf overlay (P) and the old toolbox panel use it, in the shipped build too.
- `src/editor/editor.css` `.editor.playing .statusbar`: no `backdrop-filter`; background 0.78 -> 0.9.
- Left as they are: the car editor's glass (`src/editor/ui/carsLibrary.css`), drawn while its modal holds the game
  still; Clay's `.profiler` (vendored, not mounted).

Pictures before and after (HUD and status bar, light and dark): the HUD reads the same, the bar a touch darker.

## Numbers

Apple M3 Pro, headless Chromium (`tools/lib.mjs`), 1920 x 1080, High, the :5173 dev server, bench pose
(1452, -7145, 150 m, heading 0, pitch -18) unless said; median of 3 interleaved rounds x 300 frames.

Taken at 09:32-09:34, load average 5-6.5, the editor's reference steady at 10.1 ms. "no blur" is the same build with
every `backdrop-filter` taken off by injected CSS, which is what the change does (the panels' opacity costs nothing):

| | play | play, no blur | editor |
|---|---|---|---|
| uncapped bench: median / p90 | 13.00 / 21.9 ms | 12.67 / 15.9 ms | 10.14 / 12.2 ms (1300 x 703) |
| uncapped street (1089.5, -4326.9, 1.7 m, 77, -3) | 13.66 / 24.7 ms | 13.98 / 17.7 ms | 13.18 / 15.8 ms |
| 60 Hz vsync bench: median, frames over 20 ms of 300 | 19.3 ms, 122 / 0 / 88 | 16.67 ms, 1 / 1 / 1 | 16.67 ms, 1 / 0 / 1 |
| uncapped, play at 1300 x 703: frames over 15 ms of 300 | 40 / 39 / 38 | 2 / 0 / 2 | 1 / 4 / 1 |

After the change (09:40-09:43): the GPU was at 90-100 % before any run (Brave and Chrome drawing: likely Kobina's own
game tab, which had the CSS hot-reloaded), the editor's reference at 18 ms instead of 10, so these are relative only.
Putting the blur back on the changed build ("play-blur") against play: 60 Hz median 31.8 ms against 25.3, 298 of 300
frames late against about 250; uncapped p90 39.6 ms against 28.1.

Repeat:

```bash
node tools/editor/playprof.mjs --url=http://127.0.0.1:5173/ --small=0 --vsync=1 \
  '--variants={"play":{"over":20},"play-blur":{"over":20,"css":".panel,.editor.playing .statusbar{backdrop-filter:blur(8px)!important}"},"edit":{"edit":true,"over":20}}'
```

## Open

- A quiet "after" on the changed build (the GPU was busy with other tabs at the time).
- Play at the full window is still about 2.5 ms over the editor's view at the same pose: pixels. On this dev server
  and this load both are over High's 7 ms p50 gate; the bench (production build) is the place to read that.

## Driving and crowded cars (25 Oct 2026, afternoon)

Kobina: "when driving I see significant frame rate drop ... when a lot of cars are on one place the fps goes down
significantly too. Is there something wrong with the vehicles rendering?" (and the NPC launched upwards and the car's
feel: handed to a helper working natively in wasm/accra-phys; its findings are in docs/worklog/game-session.md).

There was no editor-only speed-up to carry over: the editor only drew fewer pixels (its docks) and had no blurred panel
over the view (above).

**Cause: the converted cars' near level is their source's full geometry.** Since 21 Oct (Kobina's rule for the cars he
downloaded: "geometry untouched") every converted car within the near range (42 m High, 65 m Ultra) is drawn at its
source's triangles: Accent 1,049,840, Veloster 265,684, Voxy 235,598, RAV4 225,315, Frontier 224,125, Corolla 146,590
(`Quality.lifeCars`' comment still says 7,300 to 22,400). Weighted by how often each is picked, a near sedan averaged
about 300,000 triangles. At 42 m a car is about 100 px wide. The game's own cars (the player's) are drawn from the same
level, and a dent re-deforms and re-uploads every vertex of it (`game.worker.ts dents`, `draw.ts dent`; up to 21 MB for
an Accent, at most every 0.2 s a car), the first dent of a model copying all of them on the main thread (`baseOf`).

Measured with a jam test (`tools/npc/jamprof.mjs`): the busiest
spot near a pose, the camera 14 m off at eye height, street life frozen (src/core/freeze.ts) so every variant has the
same cars, variants swapped live on the page (the converted cars' near groups given other geometry); High, 1920 x 1080,
uncapped, median of 3 interleaved rounds x 240 frames; the GPU 60 to 95 % busy with Kobina's Brave tab throughout
(relative numbers only):

| spot | converted cars in the near level | as now | built models (2,400 tris) | not drawn |
|---|---|---|---|---|
| kerb (2123, -6135) | 6, three Frontiers | 11.94 ms, 6.08 M tris | 10.09 | 10.04 |
| junction (6070, -2419) | 15, three Accents | 17.33 ms, 7.91 M tris | 9.41, 3.41 M | 9.30 |
| junction, `?car=car-hyundai-accent` | 14, five Accents | 21.64 ms, 9.89 M tris | 10.27 | 10.50 |

`tools/gameprof.mjs` at Makola (driving 8 s at 93 km/h, `--b=&qset=lifeCars:0`): no difference there (10.4 ms both,
rounds 1 and 2; round 0 is the fresh browser's first page): few converted cars came near.

**Reduction tried in the page first** (meshoptimizer `simplifyWithAttributes`, same frozen junction): a budget with a
relative error of 5 % (about 25 cm) crumpled the Frontier's bumper and opened its wing at 4 and 9 m (Kobina's complaint
about the first decimated cars); an absolute limit of 1 cm left it the same at 4 m (a hint of facets on a fog lamp)
at 61,000 of its 224,000 triangles. 16.1 ms as now, 13.1 (5 mm), 12.7 (1 cm), 11.1 with the built models.

**The change.** `tools/npc/carlod.mjs` reduces each converted car's near level (vehicles0c.bin) until a surface would
move 5 mm (a pixel at 4.5 m), every vertex where two parts meet held (wheels, lamps, glass, plates keep their edges;
each kept vertex keeps its normal, part, colour and atlas place), into `vehicles0g.bin` with a `g` record a car and
`near_g` in vehicles.json; `pack_models.py --vehicles` runs it after writing the vehicles, so the editor's repack keeps
it. `src/npc/assets.ts` draws `g` when every converted car has one; `?carlod=full` draws the source. vehicles0c.bin is
untouched: the car editor shows and edits the source. The cabin (parts 10 to 12, seen only through the tinted glass) is
taken to 2 cm first. All 16: 2,408,790 -> 806,096 triangles; the file the game fetches 81.2 -> 35.2 MB; 1.7 s to run.
Still heavy: the Accent (257,625, of which its cabin 147,000: a source of many separate pieces, every seam held; prune
was tried on the cabin pass and also took small outside pieces, so not used) and the Voxy (124,000).

After (same jam test, the page loaded with `?carlod=full`, the shipped `g` level swapped in by the game's own
functions; junction, 14 converted cars in the near level, two Accents; GPU 77 to 88 % busy with Brave; relative):

| | p50 | p90 | triangles |
|---|---|---|---|
| source (as before) | 18.78 ms | 23.59 | 6.85 M |
| shipped (`vehicles0g.bin`) | 13.20 ms | 20.29 | 4.55 M |
| built models | 11.51 ms | 14.17 | 3.34 M |

Pictures at 4 m from the spot, source against shipped: the Yaris (31,000 -> 17,000) and the RAV4 behind it the same at
full size (plate, grille, wheels, mirror, wipers). The player's car is drawn from the same level, so its dents are 3
to 4 times lighter too (the Accent's 896,000 vertices -> 353,000).

The NPC launched upwards (the helper's fix, `character.rs` knock: a person taken from the street had no earlier pose,
so the ragdoll got each bone's height over one step as its speed, 120 to 190 m/s up), checked in the page:
`node tools/gametraffic.mjs --url=http://127.0.0.1:5173/ --bm=makola` (phase 3 now prints the person's highest
point): taken at up to 20 km/h, down, getting up, up, handed back 10.5 s later, their body at most 0.20 m over the
ground. The interchange (the tool's default) had no person near in 25 s.

## The outer rung (25 Oct 2026, evening)

Kobina: "Yes, build the middle rung for the converted cars beyond about 12 m, and show me pictures before it goes live."
Built, measured, photographed; **left off** (`Quality.lifeCarOuter` 0 on all four): no limit held every car.

- Simulation: groups near, outer, middle, far (`B_VEH_OUT` = 32 .. 63 between near and middle, so the drivers' and the
  headlights' "below the middle groups" take the outer cars too); `Cfg::veh_outer` = cfg[17]; the horns' events moved
  from float 292 to 356 (`out.rs`, `lib.rs`, `src/npc/layout.ts`; wasm rebuilt, 333,714 bytes). Parked cars: near within
  the outer range, outer to 30 m.
- Page: `src/npc/assets.ts` makes `outer`/`outerGlass` from `near_o` when the field is above 0; `src/npc/life.ts` adds
  the outer groups (`veh0_o<m>`, `vehglass_o<m>`; a built model there draws its near level) and passes cfg[17];
  `src/npc/headlights.ts` loops to the middle groups' end. With the field at 0: no group, no fetch, outer = near.
- Packer: `tools/npc/carlod.mjs --outer-err=<m>` writes `vehicles0o.bin` and `o` records; without it none (and it
  removes an old one).

Tried (jam test, the junction, `--back=20`, the cars in the band frozen; pictures `carshots.mjs` in the scratchpad: each
heavy car framed along its road at 13, 20, 30, 40 m, near against outer):

| outer level | triangles, all 16 | frame, outer as near -> outer | what showed |
|---|---|---|---|
| per part collapse + clustering (sloppy), 2 cm | 332,000 | 9.47 -> 8.40 ms | white flecks on a Yaris door (a kept vertex's normal on faces it no longer matched), ragged Frontier tyres |
| collapse across seams (Permissive), 2 cm | 234,000 | 10.38 -> 8.70 | Corolla's grille colour bled into the bumper, a Corolla's paint darker, gaps round a Frontier wheel |
| the same, wheels held, colour weighted 4x | 346,000 | | a tan patch on the RAV4's white bonnet |
| plain collapse 2 cm, Permissive in the cabin only | 527,000 | 9.75 -> 8.95 | the RAV4's tan patch, a Corolla's lower bumper lumpy at 13 m |
| the same at 1 cm | 596,000 | | a fainter smudge on the RAV4; the Corolla clean |

The cause: these sources lay surfaces within a centimetre of each other (the RAV4's white bonnet over a tan one), so
letting the outer one move 1 to 2 cm shows the one under it; at 5 mm (the shipped near level) it does not. Street life
checked on the new layout (day and night: cars, people, drivers, tail lights and beams; no errors) and the game's street
person hit at Makola again (taken, down, up, handed back, at most 0.20 m up).

## Open (vehicles)

- An outer level made car by car: the largest limit whose pictures match the near level at 13 m from several sides
  (the converter's way: tools/models/convert.mjs checks its levels against the source), plugged into the rung above.
- Or lighter sources for the five that carry the cost: Accent (258,000 at the near level, its cabin 147,000), Voxy
  (124,000, 68,000 of it one "plastic" material), Veloster (92,000), Frontier (77,000), RAV4 (69,000).
- The Accent's cabin by hand (or another Accent): 258,000 triangles, a quarter of a junction's cars' cost alone.
- The game's own taken cars are drawn at the near level at any distance (`draw.ts`, one draw each): few, not measured.
