# Work log: looks (buildings' materials, vehicles, sea life, god rays)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "looks" (Claude Desktop), started 20 Oct 2026. Shares the checkout with the other sessions: stage by path or
hunk only, never stash / reset / `add -A`. Dev server: preview `accra-looks` on :5187 (HMR off, its own dependency
cache, `tools/vite.looks.config.ts`).

**Committed on Kobina's word, 20 Oct 2026, from a temporary index with only this session's hunks** (each commit's
tree typechecked on its own in a scratch checkout): 8ffead8 buildings, ebb26a7 god rays, then the sea life. **The
vehicles are not committed**: their hunks in `src/npc/life.ts`, `assets.ts`, `materials.ts` and
`tools/npc/pack_models.py` sit inside the hair session's uncommitted work (19 Oct: `src/npc/hairLook.ts`,
`tools/npc/people/lowhair.py`), and the drivers draw their hair through it (`ppl.cuts`, `peopleMaterial(..., cut)`),
so they can only be committed with it or after it. Also left out: the editor session's 18 Oct float work (overlay,
afloat gizmo, buoyancy calm, the canoes' rest heights, FLOAT marks in the composite) and `public/edits/world.json`.
The sea life went in with its first version from 18 Oct (that session never committed it) and the coast strip of
`inlandLevel` it is built on. The god rays' march in the committed composite ends at the scene as the committed
composite does; the working tree's float test there goes in with the float work.

## The request (Kobina, 20 Oct 2026, in his words, shortened)

- Buildings: "most of them due to their generic drawing nature look flat ... glassed reflects, and you can kind of see
  through like is possible with the blender ones, metal looks like metal, plastered walls have that texture up close,
  concrete doesn't just appear like concrete but up close the texture should appear as well."
- Vehicles: more detail up close, keep the turning front wheels and spinning wheels; "looks flat and great for low to
  medium but looks toy-ish for high to ultra": body reflections, specular highlights, window glass reflections and
  translucence, side mirror reflections (cheap), and "a togglable realistic, and very high quality in appearance yet
  very cheap driver in car".
- Sea life ("I asked you do start work on it a while a go, I don't know where you got to"): sardines, tuna, tiger
  mackerel, snapper, catfish and mudfish (fresh water only), white shark, hammerhead, blue marlin; sharks chasing a
  school in random places; plankton, random seaweed and underwater rock formations.
- God rays in the sea, "togglable in gpu ocean water".
- For all of it: cull aggressively, LODs, streaming and "optimistic windowing".

How the work was split: buildings in this session; vehicles, sea life and god rays each by a helper agent working in
this checkout at the same time (their sections below).

## Buildings: glass, relief and weathering close up

Two Quality fields (`src/core/quality.ts`, after `heroPack`): `facadeGlass` (0 / 0 / 2 / 2) and `facadeRelief` (m:
0 / 0 / 60 / 90). Low and Medium draw the M0 shells, which have neither; with both at 0 the M5 shader is the one before
20 Oct (the new code is behind `#if`).

### What it does

- **Glass of the procedural buildings** (`src/render/materials.ts` FACADE_GLSL, `createBuildingMaterial`): every
  window and curtain-wall pane records its glass share and the room behind it (`fGlass`, `fRoomP`, `fRoom`, `fWin`,
  `fKind`). The pane is then shaded as glass: metalness 1 with a tinted F0 (homes: 55% clear float glass, the rest
  bronze or green tinted and some mirrored; offices' curtain walls coated, F0 0.12 to 0.34 and tinted blue-green,
  bronze, grey-blue or green), each pane a little out of true so reflections break up pane by pane, louvre blades
  tipped 18 degrees with a dark line at each blade's edge.
- **The city in the glass**: the lighting's reflection probe (one PMREM capture of the city per 400 m cell, which the
  authored glass already used) is handed to this glass only (`src/render/surfaces.ts` CITY_PROBE, set from
  `lighting/probes.ts` after each capture, which now captures even without an authored-glass target: `always`). The
  walls keep the sky environment they were tuned under. Sampled with three's CubeUV lookup copied with the capture's
  sizes as uniforms (WebGLProgram makes them defines from the scene environment's size, which is not the probe's on
  Ultra). Before the first capture: the sky above the horizon and a hazy-city stand-in below, as the authored glass
  does. On Ultra the offices' curtain walls within 250 m mark themselves for the screen-space reflections pass
  (`FACADE_SSR`; house panes were marked at first and cost +0.5 ms on Oxford Street).
- **Seen through** (`facadeGlass` 2, `m5Room`): a ray from the pane into a box behind it. Homes: curtains 9 cm behind
  the glass (two panels drawn from the sides by a random amount, some closed, some a sheer net; six fabric colours,
  folds every 12 cm), pastel walls, a tiled floor, a wardrobe or cabinet and a picture on the back wall, a door in a
  side wall, a tube in the ceiling; offices: ceiling panels, desks and partitions. Daylight falls off into the room;
  at night a lit room (the same 40% as the old lit panes) is lit by its lamp and its curtains glow. Beyond a pixel of
  3 to 11 cm the room fades to the old average (dark by day, the old warm glow at night).
- **Relief** (`facadeRelief`): a 256 x 256 three-layer array made once at load (`surfaces.ts reliefTexture`, 0.8 MB
  with mips): layer 0 a render's sand finish (grains in a trowelled skin), layer 1 concrete and sandcrete's pores and
  aggregate, both stored as their slope; layer 2 weathering (streaks of rain and mould, repainted patches). The shader
  bends the normal by the slope (a cotangent frame from the screen derivatives of position and uv, taken before any
  branch) per surface class: render (walls, gables, parapets, soffits, compound walls: coarse sand finish 3 to 7 mm,
  trowel waves), sandcrete block (pores, joints raked back between 450 x 200 mm blocks), flat concrete roofs (screed
  and pores), corrugated sheet roofs and cladding (ribs every 7.6 cm as normals, bare zinc where the sheet is grey,
  ribs smaller than a pixel turned into a broader highlight), clay tiles (courses tipped and stepped, the pans'
  curve). Mipmaps flatten what is under a pixel; the branch is skipped beyond the range.
- **Weathering** (to 1.8 times the relief's range, one fetch): rain and mould streaks of random length running down,
  repainted patches, and on half the rendered blockwork the blocks' joints ghosting through.
- **Sheet roofs**, with the relief on: less patchwork between sheets (0.93 to 1.05 instead of 0.84 to 1.14) and rust
  running down the slope from the laps instead of round blots.
- **Authored buildings** (`src/render/heroMaterial.ts`, `HERO_RELIEF`, not the hand-built landmarks whose uv is the
  model's): the same relief by finish: render, concrete and precast, stone and brick (their joints raked back),
  brushed metal, ribbed cladding. Their glass already had rooms and the probe.

### Look

Shots: `node tools/looks/facadeshots.mjs --tag=x --poses=... --approach=3,9 --variants='{"off":"facadeGlass:0,facadeRelief:0","on":""}'`
(into `docs/screens/looks/buildings/`, git-ignored; `--approach` walks up to the wall in the middle of the view;
`--night`). Sun from the south-west at 38 degrees by default, so sunlit walls are seen looking north-east (heading 35).

### Cost

`node tools/looks/facadeprof.mjs [--rounds=4]`: both switched live on one page (`FACADE.uFacade`), interleaved.
First run (High, 1920 x 1080, uncapped, 4 rounds, machine loaded 7 to 12 by the helpers' browsers: noisy, not a
result): wall close up +0.3 ms, Oxford Street +0.8 (one round 15.7), Nima +0.2, towers +0.1, CBD from 300 m within noise.
After that run the weathering went from three fetches to one and the fine grain to pixels under 15 mm.

Final, on a quieter machine (load 3.5 to 6, no other browser of ours running, Kobina's Brave open), High, 1920 x
1080, 6 interleaved rounds: wall close up 8.2 -> 8.2 ms (+0.0), Oxford Street 8.3 -> 8.4 (+0.1), Nima 8.8 -> 8.8
(+0.0), beside the towers 8.9 -> 9.0 (+0.1), CBD from 300 m 10.1 -> 10.3 (+0.2; a second A/B there with and without
the probe's lookup read 10.0 / 10.0 / 9.9: noise). Ultra, 1920 x 1080, 5 to 7 rounds (load 6 to 7): wall +0.0,
Oxford +0.7 with every house pane marked for the screen-space reflections, +0.2 after only offices' curtain walls
within 250 m were marked (the pass marches 40 steps a marked pixel); towers +0.2 / +0.3, CBD +0.2.
Memory: the relief array 0.8 MB (`surfaceRelief`). Programs: the building's key now carries the two levels
(`building-m5-210`), one program as before.

## Everything together: the bench flight (20 Oct 2026, 22:00)

Built once (`OUT_DIR=dist-looks PREVIEW_PORT=4192 npm run bench -- looks --presets=high`), then the same build with
every field of today's work off (`--qset=facadeGlass:0,facadeRelief:0,lifeGloss:0,lifeGlass:0,lifeDriver:0,godRays:0,
seaAmbient:0,seaChase:0,plankton:0`), then on again; load 4.8 to 6.4.

| High | on | off | on again |
|---|---|---|---|
| p50 | 8.9 ms | 8.6 | 8.8 |
| p99 | 19.0 ms | 17.8 | 18.3 |
| worst after 2 s (gate) | | | 30.8 |
| draws max | 786 | 763 | 786 |
| triangles max | 8.17 M | 7.84 | 8.2 |
| GPU MB max | | 479 | 488 |

Ultra (off, then on): p50 21.0 -> 21.6 ms, p99 53.5 -> 53.2, draws 938 -> 942, triangles 9.72 -> 10.0 M.
The gate fails on High and Ultra with today's work off as well (High p50 8.6 against 7.0, triangles 7.84 M against
6): the frame was over budget before this session. Today's work adds about +0.2 ms p50 on High's flight and +0.6 on
Ultra's. The water is not in these numbers (the bench has no WebGPU); its costs are in the sea life's and god rays'
sections, measured with their own profilers.

## Sea life: every species asked for, chases, plankton, seaweed and rock everywhere (helper, 20 Oct 2026)

**What existed (18 Oct, editor session, uncommitted):** `src/render/seaLife/{species,models,index}.ts`,
`src/gen/place/seaLife.ts` (place worker), the editor's Sea Life tool (`modules/seaLife.tsx`, `panels/seaLife.tsx`,
world.json `sealife`), `tools/editor/sealifeprof.mjs`, `Quality.seaLife/seaLifeCap/fish`. Seven plant kinds at three
levels and four fish (round sardinella, red pandora, grey triggerfish, blackchin tilapia) at two, swum in the vertex
shader, drawn only with the camera in the water, and **only inside Sea life areas drawn in the editor**: none are saved
in world.json, so the game showed bare sand under the water (before shots).

**Added:**
- Species (`species.ts` FISH, `models.ts` SHAPES/fishModel): Madeiran sardinella; chub mackerel (Scomber colias) for
  "tiger mackerel" (its back is barred with dark zigzags; it schools in the Gulf of Guinea and is the mackerel Accra's
  cold stores sell); yellowfin tuna (golden band, yellow sickle fins and finlets, lunate tail, keels); African red
  snapper (Lutjanus agennes); silver catfish (Chrysichthys nigrodigitatus, the lagoons' catfish: barbels, adipose fin,
  forked tail) and "mudfish" = the African mud catfish (Clarias: eel-like, flat head, long dorsal and anal fins,
  marbled, barbels), both inland only; great white (ragged counter-shading line, gill slits, near-lunate tail);
  scalloped hammerhead (cephalofoil with a scalloped, notched front and the eyes at its ends, tall first dorsal, long
  upper tail lobe); blue marlin (bill, dorsal high in front then low, pale cobalt stripes, lunate tail). Fine marks in
  the fish fragment shader (`MARKS_GLSL`) from each vertex's place round the body (`aBody`). Each species its own
  swimming (`uSwim`: the body's wave and beat; the envelope baked per vertex: tuna and marlin tail only, sharks a slow
  sweep from mid body with the hammerhead's head swing, the mudfish's whole-body wriggle).
- Chases (`seaLayout.ts buildChase`, vertex shader roles): a bait ball (sardinella, Madeiran or mackerel) milling round
  its axis on a slow path; 1 to 6 predators (white, hammerhead, marlin, a school of tuna) on a four-petalled rose
  through it, fastest through the middle, rising from below; the ball squeezes as one comes and parts round its path.
  All from the clock and 16 numbers a fish; nothing per frame on the CPU.
- Plankton (`plankton.ts`): opaque motes in a 12 m box wrapping round the camera, one draw, under the water only.
  gpuocean's `particleDensity` is in its land shader, which this game does not draw, so nothing drew any before.
- The ambient layer (`seaAmbient.ts`): everywhere under the water, derived per 32 m cell (plants, rock formations) and
  128 m cell (fish groups, chases) by seeded rules, made nearest first under a 6 ms budget an ask, ahead along the
  camera's velocity (2.5 s prefetch), dropped least-recently-used beyond a bound (420 / 64 cells). Inland, the water is
  the body the camera is in (the page's level: the place worker's walk to a body's point finds the first body it meets).
- Rock formations: outcrop (layered sandstone, terraced), ledge (undercut slab), boulder pile; levels by size
  (`FORMATION_LODS`), stone mottled in the fragment shader, the caustics; plants keep off their feet.
- Culling: the worker chooses plants and fish groups in range AND in a cone 20 degrees wider than the view's half
  diagonal (asks on 2 m of travel or 12 degrees of turn); the fish vertex shader drops a fish out of its level's band or
  behind the camera before its path, chase and bend are worked out; the draw range is cut to where the water leaves 1%
  of the light (in the sea's clear water that is beyond the Quality range); no shadows received (nothing casts one).
- Depth tint (`slDeep`): the sea life darkens and loses red with depth as the terrain's bed does, so it is not lit
  brighter than the bed.
- Editor: new kinds in the area pane (Rock formations section; fish in Small fish / Big fish / Fresh water; Chases);
  the Sea life group's own row (`seaLifeGroupModule`) with "Everywhere under the water", Density, Chases, saved as
  world.json `sealifeAmbient`. Ambient plants keep out of drawn areas.
- Place worker fix (`place.worker.ts inlandLevel`): open sea deeper than any inland bed (-4.5 m) is never walked, and a
  walk that found no body marks every cell it went through; before, each new 10 m cell of sea classed as water walked
  up to 400,000 cells and an ask took 0.1 to 0.7 s.

Quality (after `fish`): `seaAmbient` 0 / 0 / 1 / 1, `seaChase` 0 / 0 / 1 / 2, `plankton` 0 / 0 / 1500 / 3000; `fish`
raised 500 -> 700 (High), 1200 -> 1400 (Ultra) so a chase and a few shoals fit; Ultra's `seaLife` range 90 -> 70 m
(measured +1.1 to +2.2 ms on the bank's slope at 90, +0.7 at 70). Low and Medium: 0, their water is the opaque plane.

Perf (`tools/editor/sealifeprof.mjs`, uncapped, on against off on one page (SeaLife.suspended), interleaved rounds of
240 frames, the machine loaded 5.8 to 9.0 by the other helpers' browsers, rounds bimodal: read the paired quiet
rounds). High 1920 x 1080: shelf 8.0 -> 8.0 ms (29 draws, 123 k triangles, 1,431 plants, 19 fish), slope 8.4 -> 8.8
(+0.4; 33 draws, 186 k, 1,156 plants, 287 fish), deep 7.7 -> 7.5 (noise; 19 draws, 73 k), Weija 7.1 -> 7.3 (+0.2; 11
draws, 50 k), beside a chase 13.5 -> 13.6 (+0.1; 21 draws, 127 k, 252 fish), above the water and in the air 0 draws
(10.3 -> 9.9 and 7.8 -> 7.7: noise). Ultra 2560 x 1440 at 70 m: slope 59.1 -> 59.8 (+0.7; 33 draws, 216 k, 1,640
plants). Place worker: an ask 0.7 to 1.0 ms warm (worst 4.1), 7.4 to 8.7 ms with its cells to make (worst 13.7); the
page puts an answer in in 0.0 to 0.1 ms. GPU memory registered `sealife`: 3.78 MB High, 7.05 MB Ultra (was nothing with
no area drawn). Not measured: a quiet machine, the bench flight (aerial, no WebGPU in its browser: nothing under the
water to see), other hardware.

Not done: fish do not steer round rock formations; a group's height is set over the highest bed round its path, not
followed over the bed; deep water (40 m and more) is dark in the game's underwater light, so chases there are dim; Korle
Lagoon's water lets 20 m be seen and the test pose there shows few plants; the two sardinellas differ only in their
marks, as they do; `inlandLevel`'s change was not re-checked with `tools/editor/buoyprof.mjs`.

Tools: `node tools/editor/sealifeshots.mjs --tag=x [--poses=...] [--show=species,...] [--chase=white,tuna,...]`
(dev-only `window.__seaShow` pins a fish or a chase in front of the camera and holds the clock);
`node tools/editor/sealifeprof.mjs [--q=ultra --w=2560 --h=1440] [--rounds=6] [--poses=...]`. Screens:
`docs/screens/looks/sealife/` (before-*, after-*, before-after-sheet.jpg, species-sheet.jpg).

## Vehicles up close: finish, windows, cabins, drivers (helper, 20 Oct 2026)

Kobina: "bump up the appearance ... looks toy-ish for high to ultra. let's add body reflections, specular highlights,
window glass reflections, and translucence, side mirror reflections. let's use cheap reflections for the side mirror.
if we can add a togglable realistic, and very high quality in appearance yet very cheap driver in car." Kept: the
wheels spinning and steering up close, vehicles that just appear, the shadows under them, the night lamps.

Three Quality fields (`src/core/quality.ts`, after `lifeWheels`), Low / Medium / High / Ultra:

| field | values | what |
|---|---|---|
| `lifeGloss` | 0 / 0 / 2 / 2 | the finish of the near and middle levels; 2 adds metallic flakes within a few metres |
| `lifeGlass` | 0 / 0 / 42 / 65 m | the near level's windows as their own blended draw, the cabin behind them drawn, closed glass by the range's end |
| `lifeDriver` | 0 / 0 / 30 / 45 m | drivers at the wheel (needs the two above); the V key turns them off and on (remembered per browser) |

Low and Medium are as they were (the plain programs; Medium has no near level).

### What it does

- **Paint** (`src/npc/vehicleLook.ts` LOOK_PARTS, COAT_FRAG; `src/npc/materials.ts` vehicleMaterial with a `look`): the
  near and middle programs are three's physical material with the clear coat set per pixel from the vertex shader:
  coat 1.0 at roughness 0.03 to 0.08 on most private cars, 0.7 / 0.2 on one in five (older), 0.8 / 0.09 on taxis,
  0.55 / 0.16 on trotros, lorries and buses; road dust low on the body takes some of the shine. About half the private
  cars metallic (base half metal, roughness 0.34), with flakes (0.55 mm cells as tiny tilted mirrors in the base layer)
  that fade to the base before a cell is under a pixel. The painted panels' normals are bowed a little (by model:
  cars 0.14 to 0.16, the trotro 0.08, lorry and bus 0), so a street mirrors as a curve; the creases stay crisp.
- **The city in it** (`MAPS_FRAG`, second pass): the lighting's reflection probe read through its own uniforms, as the
  buildings' glass reads it (`src/render/surfaces.ts` CITY_PROBE, `probeCity`), in place of three's lights_fragment_maps
  for the vehicles' programs: their envMap stays the scene environment, so a capture's arrival, of any size (512 on
  Ultra), makes no program. Below the horizon the probe (captured 35 m up) sees roofs where a car at the kerb mirrors the
  road: greyed there. Before a capture: the sky environment with the authored glass's stand-in below the horizon.
  Reflections are lifted 1.35 on paint and 2.5 on glass (the probe's sky is the dome's, dimmer than the sky as seen).
- **Chrome, wheel discs, lamp lenses** shine (metal 0.95 at 0.2; lenses under a coat).
- **Door mirrors**: a mirror-glass quad in a dark rim on the back of each car's mirror housing (`tools/npc/cars.py` part
  9); the trotro's own mirror glass, and the lorry's and the bus's (dark faces facing back beyond the body at the front,
  given vertices of their own) marked part 9 at packing (`pack_models.py mirror_glass`), each mirror's normals leaned
  out from its middle (a convex mirror's wider view; the glass stays flat). Metal, the probe's sharpest level in the
  reflected direction; no render of its own.
- **Windows** (`PANE_PARTS`, `PANE_FRAG`, `paneMaterial`): the near level's glass is split out at load
  (`src/npc/assets.ts` splitNear) and drawn per model after the opaque scene, premultiplied (src ONE, dst
  ONE_MINUS_SRC_ALPHA, the target's alpha kept for the SSR marks), two-sided in one pass: Fresnel reflection of the
  probe, the sun's glint, a film of dust that scatters 3 per cent of the light on the pane whatever is behind (glass
  never reads as a hole), and as much of what is behind as the tint lets through: windscreens 0.78; a private car's
  front side windows 0.58 to 0.75 (the driver is seen); its rear and rear side windows (behind the driver's seat) 0.10
  to 0.22 for six cars in ten, 0.35 to 0.6 for the rest; taxis, trotros, lorries, buses 0.72. The see-through fades to closed glass
  between 0.72 and 1 of the range, which is `lifeGlass`, or `lifeDriver` while drivers are drawn (so a driver is never
  seen to vanish).
- **Cabins** (`tools/npc/cabin.py`, appended to each model's near level by `pack_models.py --vehicles`; parts 10 trim,
  11 seats, 12 dash and wheel): floor, headliner, door trims, B pillars, firewall, a dash, a steering wheel where the
  seated driver's hands are, front seats with rounded edges and headrests (the trotro a bench for two), the rows
  behind (a car's bench, the trotro's four benches, the bus's 13 rows of pairs either side of an aisle), a console.
  250 (cars 610 to 680 with the wheel) to 2,500 (bus) triangles. Occlusion baked against the body without its glass.
  Seats a colour per vehicle in the shader (black, greys, beige, tan, navy, maroon). Lit by `cabinLight`: per vertex,
  a ray to the sun out of the cabin's box, lit only where it leaves through glass, dim ambient inside, the street
  lamps' light at night a third.
- **Drivers** (`src/npc/driver.ts`): Kobina's Sketchfab people (lp_m_tee, lp_f_casual) drawn by the people's own
  programs (faces, head shapes, hair, skin from the libraries), the program patched at four named places by
  `driverMaterial` (it draws nothing and says so if the people's shader has changed there): the person's record is
  made in the vertex shader from the vehicle's (face, hairstyle, hair colour, skin, shirt, cap, earrings, sunglasses by
  the vehicle's colour, which is near unique to it), the skinning is a seated pose for that skeleton (tools/npc/cabin.py
  `driver()`, in vehicles.json: reclined 20 degrees, hands at ten and two, arms solved per skeleton so a shorter
  person's hands are on the rim too), a small drift and an occasional glance of the head from the clock. Which
  vehicles have one is the simulation's (`wasm/accra-sim/src/out.rs`): moving (a parked car's wheel-turn number is now
  below zero), near, within the range, inside the view's cone itself, not the okada; a private car's driver a woman one
  time in three. Their records are copied into four groups (man / woman, at the people's near level within 13 or 20 m
  and the middle level beyond), at most 48 (`layout.ts` DRV_CAP, H.event moved 192 -> 200 to fit the header). Legs
  below the knee and the phone left out of the triangles. Up to eight draws, none when empty.
- Street life's meshes now stay drawn with no instance until the first snapshot (three's first use of each program
  while the simulation loads), and the vehicles' and drivers' with one instance whose vertices are all sent off screen
  (`lifeWarm`), so the GPU's first real draw of each of their programs happens then too.

### Tools

- `node tools/npc/vehprof.mjs --poses=tudu-low,junction-eye,tudu --mode=look|drivers [--q=high] [--repeat=8]
  [--rounds=8]`: on one page (`?vehab=1` builds the plain programs too; `StreetLife.debugLook`, `setDrivers`), off
  and on interleaved, the paired difference; `--repeat=k` draws the vehicles' near and middle groups, windows and
  drivers k times a frame (`debugRepeat`), so a cost under the noise of the shared machine is k times larger.
- `vehshots.mjs` gained `--driven` (not a parked car) and `--fwd= --left=` (look at a seat or a mirror).
- `cd pipeline && uv run python ../tools/npc/cabin.py`: a side sheet of every cabin with the seated skeleton
  (`docs/screens/looks/vehicles/cabin/cabins.png`); then `pack_models.py --vehicles`.
- Shots: `docs/screens/looks/vehicles/before/`, `after/` (git-ignored).

### Cost

`tools/npc/vehprof.mjs`, Apple M3 Pro, Chromium uncapped, one page per run, off and on interleaved, the median of each
round's difference. The machine was shared with the other helpers' browsers all evening (load 4.6 to 9; the same pose
measured 7.5 ms in one run and 24 ms in another), so single on/off pairs are noise; the costs below are from runs that
draw the vehicles' near and middle groups, windows and drivers 8 times a frame (`--repeat=8`), difference over 8.
Poses: `tudu-low` (9 m over a queue at Tudu, near vehicles filling the lower half), `junction-eye` (2.2 m, street level
at a junction), `tudu` (30 m over the dense junction).

| High 1920 x 1080, ms a frame | tudu-low | junction-eye | tudu |
|---|---|---|---|
| finish alone (`lifeGlass:0,lifeDriver:0`), two runs | +0.000, +0.025 | +0.037, +0.050 | |
| finish, windows, cabins (`lifeDriver:0`), two runs | +0.050, +0.075 | +0.050, +0.037 | |
| everything, drivers at one level (three runs) | +0.31, +0.78, +0.05 | +0.49, +0.86, +0.20 | +0.56, +0.11 |
| drivers alone, one level, before the simulation chose them (all near vehicles) | +0.13, +0.19 | +0.26, +0.08 | +0.05 |
| drivers alone, one level, chosen by the simulation | +0.09, +0.19 | +0.15, +0.23 | +0.19, +0.06 |
| everything, final (drivers at two levels) | +0.14 | +0.06 | +0.03 |
| drivers alone, final | +0.03 | +0.05 | -0.04 |
| final, not repeated: frame off -> on (paired) | 8.2 -> 8.3 (+0.1) | 11.3 -> 11.2 (+0.3) | 7.5 -> 7.5 (0.0) |

Ultra 2560 x 1440 (drivers at one level, loaded: frames 35 to 55 ms): everything +0.51 / +0.49 / +0.34, drivers alone
+0.15 / +0.10 / +0.04. Not re-run with the drivers' two levels.

Draws (final, not repeated, medians of moving traffic): +9 at tudu-low, about +5 to +10 elsewhere (a window draw per
near model in view, up to eight driver draws). Triangles: +0.02 to +0.15 M at these poses (the cabins of the near
vehicles and the drivers). GPU memory (`life`): 27.86 -> 28.31 MB on High
(the first with the old pack), 29.08 on Ultra. Download: the near vehicles' file 0.995 -> 1.327 MB (cabins and
mirrors; fetched on High and Ultra only); vehicles.json 2.6 -> 8.4 kB (the poses). Worker: one more pass over the drivers'
list (at most 48 copies of 12 floats) a snapshot; wasm 243 -> 245 kB. Main thread: nothing per frame added (the V key,
and a uniform when it is pressed).

Second pass (probe through its uniforms, mirrors, glass film and tints, the warm draws), tudu-low, 8 rounds drawn 8
times, load 7 to 10: everything +0.075 ms a frame, drivers alone +0.075; draws +15 a frame (glass and drivers),
triangles +0.11 M. Programs (`tools/firstuse.mjs`, production build, 12 s of the bench flight): High 120, Ultra 123,
none made in flight; the vehicles' and drivers' all made with street life at -2.4 s (after the city is flyable at
-4.2 / -5.4 s, as street life always loads; before the flight); in flight only the birds' program (#113, not this
work) is first drawn. And on the dev server (scratch `latefirst.mjs`): after street life started, three cells crossed and
three probe captures on Ultra, the program count stayed 123 and no vehicle or driver program was first drawn.

Not measured: Low and Medium (their code paths are the old ones but for one more branch in the plain program that keeps
a mirror's glass dark, and two more empty groups in the snapshot's header); the bench flight; any other GPU.

### Not done, or open

- The trotro's windows are all glass in the model: none open.
- A driver's hands are a flat paddle on the rim (the rig has one hand bone, no fingers).
- The probe is the 400 m cell's capture 35 m up: a car, and a door mirror, mirror the city as seen from above its own
  street (a mirror shows rooftops, sharp but from the wrong height); by design ("cheap"). The trotro's mirrors are flat
  fans in its model, so their convexity is in the normals only, as everyone's.
- Only Kobina's two Sketchfab people drive (a man's tee, a woman's casual), not the people built here.
- The lorry and the bus these cabins sit in are spiderbench's models, a project that is not Kobina's (its licence is
  view-only: see the vegetation session's notes); nothing of it was added here.

### Sea life, second pass (20 Oct 2026, evening): habitats, real rock, canoes checked

The lead's review: the shelf read as props spread evenly over the sand; the rocks as smooth dark low-poly lumps.

- Habitats (`seaAmbient.ts`): the bed is now bare rippled sand by default; seagrass (inland, tape grass) only in
  meadows (`meadowAt`, a field some 48 m across, soft edges over a few metres, the heart a carpet: one to two more tufts
  per spot); reefs where `reefAt` (120 m and 38 m) runs high, with one to five formations a 32 m cell (sometimes a 9 to
  15 m outcrop, drawn to 1.35 x the range as a landmark), a lone boulder pile on the sand now and then. The rock's plants
  (sea fans, whips, sponges, sargassum, sea lettuce) grow on the formations' tops (each formation's top surface as a
  64 x 64 field from its near mesh, `models.ts formationTops`; a plant there stands on it, not where it is steeper than
  about 50 degrees) and round their feet, thinning to nothing 4.5 m off. Formations are cells of their own
  (`formCell`, cached, 1,600 kept); a plant cell reads its neighbours' rock. The reef fish (pandora, triggerfish,
  snapper) keep by a formation. Same caps.
- Sponges: a cluster of a ragged-rimmed vase, leaning tubes and a lobed mound, lumpy, dull (orange, ochre, dull purple,
  brown); a new kind, the encrusting sponge (`spongeLobe`: low lobes and a few chimneys), on rock.
- Rock (`models.ts rockMass`, `index.ts SL_ROCK`): the near level finer (detail 14, a ridged noise of crests and facets
  at 5% of its radius), an overhang under one side; what grows on it drawn a pixel at a time: coralline pink crusts on
  the sides, green-brown turf on the tops, sponges as round spots (12% of a 0.6 m grid); its grain as a bump up close
  (none where seen edge-on, where the screen's derivatives streak, never tipped past about 35 degrees); the caustic web
  by how much it faces up; a sand skirt hugging its outline at the bed (`sandSkirt`), darker by the rock. Gotchas found
  on the way: noise of world coordinates (kilometres) in fp32 drew golden streaks: the patterns now use each rock's own
  coordinates (`vSeaL`); a sloping skirt stood over the bank's falling bed and ran through neighbouring rocks: it is now
  narrow and drops into the bed at once.
- Canoes after the `inlandLevel` change (a scratch check, canoe `accra/canoe#20`, its draft 0.28 m): on the sea 300 m
  off Jamestown at rest -0.280 m; in the surf strip off the beach west of the lighthouse -0.280 m (the sea's, not Korle's
  as before 18 Oct); on Korle Lagoon 1.020 m (its level 1.3 less the draft). Pictures:
  `docs/screens/looks/sealife/canoe-{sea,surf,korle}.jpg`. `tools/editor/buoyprof.mjs` (4 rounds, load 4.6 to 6.6): 60
  canoes, buoyancy on 18.7 against off 18.3 ms (noise at that load); an ask 18.7 ms there and back (the page's frame at
  the load; 18 Oct's 6.1 was at a 6.2 ms frame).

Perf (sealifeprof, High, 1920 x 1080, uncapped, interleaved): shelf 7.9 -> 8.1 ms (+0.2; 8 rounds at load 6.1 to 4.7, all
rounds within 0.2: 32 draws, 220 k triangles, 915 plants, 289 fish); slope 8.0 -> 8.1 (+0.1; the three quiet rounds of 8
at load 11 to 7: 29 draws, 143 k triangles). An ask 0.3 to 0.4 ms warm (worst 2.1), 7.6 ms with its cells to make (worst
8.7). GPU memory 4.12 MB (was 3.78: the encrusting sponge's buffers, finer rock).

Pictures: `pass2-before-after.jpg` (shelf, slope, deep, a rock: pass 1 left, pass 2 right; pass 1 had no close rock
shot, its nearest is a rock behind the triggerfish), `pass2-habitats.jpg` (a meadow's edge, a reef, the two sponges, the
deep rock), `p2-*.jpg`.
