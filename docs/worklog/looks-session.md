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

**21 Oct 2026, asked to commit again:** only the water worker's handler fix could go alone (dfa7b6e). The rest of the
vehicles (the traffic's cars, drivers, taxis, the vehicles viewer and its editor, the cars in the Assets browser, the
packer) still stands on two other sessions' uncommitted work: the hair (water session, 19 Oct: `ppl.cuts`,
`hairLook.ts`, materials.ts's hair uniforms) and the freeze-frame button (`src/core/freeze.ts`, main.ts `frozenMs`,
which the game's hold under the editor's windows adds to). It goes in after those, or with them on Kobina's word, from a
temporary index with only this session's hunks (about 300 over 33 shared files) and the tree typechecked on its own.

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

## Model converter: SketchUp / COLLADA / Sketchfab into game-ready glTF (21 Oct 2026)

Kobina: "can we build a tool for converting .skp and .dae to glb, and also clean them up and reduce triangle count? I
have a number of car models that look really good" (on `/Volumes/Arx 1T`: Sketchfab .glb, 3D Warehouse .skp and
COLLADA zips; Corolla, Yaris, Tacoma, Tucson, Accent, Accord, Civic, CR-V, Sprinter).

`node tools/models/convert.mjs <files, folders or zips...> [--out=models/converted] [--lods=15000,4000,1000]
[--tex=1024] [--length=m] [--turn=deg] [--tol=0.006,0.012,0.025,0.04] [--jobs=2]`, one background Blender 5.2 a model
(`tools/models/convert.py`), outputs git-ignored (`models/`):

- Reads .glb/.gltf/.fbx/.obj with Blender, .dae with `tools/models/collada.py` (Blender 5.0 removed COLLADA: checked,
  5.2.2 has FBX, glTF, OBJ only). A zip is unpacked and its model picked; a COLLADA file saved as .zip is recognised.
- `.skp` is not read: the files are SketchUp 2026 format (26.1), this Mac's SketchUp 2023 cannot open them and does
  not run a startup script unattended (it stops at its welcome screen). The tool says to take the 3D Warehouse's
  "Collada File" download instead.
- One mesh in metres, length along +X, front at +X (found from the door mirrors: the widest points above the wheels
  are ahead of the middle on every car, van and pickup), footprint centred, on z = 0. Known models are scaled to their
  real length when off by more than 8% (`KNOWN` in convert.mjs): the Sketchfab Tucson came in 31 m long, the
  2016 Civic 0.88 m.
- Clean: loose edges and points, weld 0.5 mm (halves SketchUp's two-sided exports), degenerate and duplicate faces,
  normals outward for .dae, shading by 35 degrees, duplicate materials merged, textures to 1024 px, WebP in the glb.
- Levels: collapse decimation checked against the source (its surface's distance from the source's and back, 98th
  percentile, against a share of the length, and the outline from three sides); a level that does not hold is made
  again with more triangles. Lower levels drop the smallest parts first. Where collapse cannot make a low level (open,
  double-skinned panels have a floor: the 2021 CR-V stops at ~10,000 triangles whatever it is asked), a voxel shell
  (1.2% of the length a voxel, coarser if decimation tears it) with the source's colours, seen from outside, baked
  into its vertices and one material. Failing all, the level above is reused rather than a torn one written.
- Credits in each node's extras and in `models/converted/index.json`: Sketchfab's licence/author/source; COLLADA's
  authors, marked as the 3D Warehouse licence (not CC).
- Sheet per model (`<name>-sheet.jpg`): the source and each level from front-left and back-right; all twelve on
  `models/converted/all-cars-sheet.jpg`.

Result (12 models, 83 s with three Blenders): top levels 7,300 to 22,400 triangles from 15k to 1.27 M, all close to
their sources; middle 4,000; far 1,000 to 1,500. The Accent's top level stays at 170,815 (its interior has parts
collapse cannot reduce; a looser tolerance tore its panels): it needs a hand clean-up in Blender. Not converted
(SketchUp only): Accord 2016, Tacoma (`Componente_4.skp`), RAV4 (`Untitled.skp`), white Sprinter (`Untitled+bbb.skp`).
Licences: Corolla, Yaris, Tucson, Accent CC-BY-4.0; Veloster "Sketchfab Standard"; Traffic Rider pack CC-BY-NC (not
converted); the 3D Warehouse models under Trimble's General Model License, not CC.

## Kobina's cars in the traffic (21 Oct 2026)

**First pass: decimated converted cars.** `tools/npc/carpack.py` packs the converted cars after the eight built ones
(sorting triangles into paint, wings, glass, lamps, rubber, chrome, mirror glass, cabin trim; wheels from round pieces
on the ground; the cabin box from the glass), `Quality.lifeCars` 0/1/2 (2: they replace the built models of the roles
they fill), the sim picks a model per vehicle by weight within its role (`lib.rs pick_model`, `Vehicles::model`,
`Parked::model`), the far level is the role's built one (`vehicleRole` uniform). Kobina: "I don't like the quality of
the close ups ... the shapes are messed up (which leads to poor painting) especially the wheels". Windows made about
half as see-through the same day (`PANE_PARTS` in vehicleLook.ts: windscreen 0.52, front sides 0.34-0.46, rear 0.05-0.32).

**Rebuilding in Blender, abandoned.** `blender/cars/fit_car.py` (a subdivision cage fitted to the reference by rays:
outline 84-94% of the reference's, surfaces soft, "a cloth over a car") and `blender/cars/build_car.py` (a measured
builder: shoulder ring, lower body columns with exact arches, a top grid whose rows follow the window edges, glass set
back with rubber seals, hinged doors/bonnet/boot, procedural wheels; reads as a car from the side, crumpled at the ends).
Kobina stopped it: "better to use well made hand made models". Helpers kept: `tools/models/carref.py` (reference and
landmarks), `tools/models/fitcheck.py`, `blender/cars/carlib.py`.

**Downloaded models at full geometry.** Kobina downloaded models himself into `models/vehicle models` from the links I
scouted in his Chrome (`models/car-links.md`: Sketchfab by its API, CGTrader once he was logged in; TurboSquid's free
branded cars are editorial-only, Free3D's are 3ds Max files). His rule: geometry untouched, only textures and materials
compressed; of several of one car, the lowest-poly. Converter additions: .blend (modifiers applied) and .rar, flat
backdrops dropped (the CGTrader Corolla's "Plane" made it 0.87 m tall), a units guess for unknown models, ~30 real
lengths in `KNOWN`, `--lods=0,...` keeps a level whole, `--ref=1` the cleaned full car, greyscale textures made RGBA
(Blender writes no WebP for them: the Corolla's body texture was being dropped). Packer and loader: 32-bit indices past
65,535 vertices (`i32` on a level), the converted cars' near levels in `vehicles0c.bin`, 32 model slots (`N_MODEL`,
`H_EVENT` 292). `?car=<id>` makes every vehicle of that car's role that car, for looking and measuring.

19 cars (near level = source triangles after cleaning): Accent 1,049,851; Veloster 265,680; Voxy 235,602; RAV4 2016
225,276; Nissan Frontier 224,121; Corolla 2020 146,590; Prius 75,945; Elantra 59,456; Hilux 49,912 (AI-made); CR-V
48,204 (AI-made, Tripo: one mesh, one texture, so the packer paints it whole); Audi Q7 39,175; Tucson 33,152; Yaris S
31,313; i30 estate 31,129; Mercedes saloon 27,694; Civic LX 18,636; HiAce 17,910; Sprinter passenger 11,374; G-Class
1,524. Near file 86.6 MB (was 7.95 MB decimated). Dropped as heavier duplicates: CGTrader Corolla 444k, 2022 Civic 934k,
both Civic Type Rs (354k, 2.9M), 2019 Yaris 179k, 2013 CR-V 281k, CR-V Touring 995k, ix35 165k, Sprinter DHL 15k.

Cost (`tools/npc/carprof.mjs`, High 1080p, camera 9 m from a cluster of the car with two of it within 14 m, other
traffic as it comes, two rounds, machine loaded 4-8): every saloon the Civic LX p50 8.2-8.3 ms / p90 9.7; the Corolla
8.3-8.5 / 10.0; the Accent 9.9 / 11.4 (+1.6 ms). Fixed poses (`tools/profile.mjs`) cannot show it: whether cars are near
is chance.

### The vehicles' viewer in the editor (21 Oct 2026)

Kobina: "I want to be able to view the vehicles in the assets browser like the people". The Assets panel has a
Vehicles section (shut at first: nothing read until it is opened) with a card for each of the 27 models the traffic
draws (the eight built here, the converted cars), by role; a card opens a window like the people library's: cards at
the left, the vehicle large and turning in the middle, what it is and costs at the right (role, size, its share of its
role in traffic, wheels found or not, licence and source, and per level its triangles, vertices, download and where
each preset draws it).
- `src/editor/vehiclePreview.ts` draws it with the game's own geometry builders (`vehicleGeometry`, `toGeometry`,
  `splitNear`, now exported from `src/npc/assets.ts`; nothing else changed there) and the game's own programs
  (`vehicleMaterial` with the finish), fed a snapshot texture of one record the stage writes: turn, paint (nudged a
  step or two so the programs' hash gives the finish asked for: metallic, solid, older), taxi, brakes, night, steering.
  The city probe and the night light map belong to the game's renderer; the stage binds its own (a RoomEnvironment
  studio, no street lamps). Its own WebGL renderer, alive only while the window is open; it draws on a change or a drag,
  not every frame.
- Fetches: vehicles.json, vehicles.bin (1 MB) and the atlas when the section opens; a built model's near level from
  vehicles0.bin (1.3 MB, all eight); a converted car's near level alone by an HTTP range of vehicles0c.bin (the Corolla
  5.3 MB, the Accent 34 MB). Four near levels kept, the oldest dropped. Card pictures: every model's middle level, 0.3
  to 1 s for all 27.
- Check: `node tools/editor/vehcheck.mjs --out=<dir> [--car=car-hyundai-accent]` (editor dev server :5186). 21 Oct: no
  errors; Corolla near 146,590 triangles, middle 1,000, far 208; Accent near 1,049,851; Esc closes, arrows step.
- Game frame: unchanged (editor only; the shipped build has no editor).

### Editing the cars by hand, and two new cars (21 Oct 2026)

Kobina: "yes build them" (tools to edit the cars like the people's), "then replace the G wagon ... drop it" (the new
one: `mercedes_benz_g-class_w263.glb`, Lexyc16, CC BY 4.0), and a Tesla Cybertruck (Lexyc16, CC BY 4.0).

**New cars.** Converted with `--lods=0,4000,1500` into models/converted-full (the G 12,508 triangles at 4.66 m, the
Cybertruck 8,006 at 5.68 m: `KNOWN` gained `cyber-?truck`), published (publish.py: the old G-Class out of `CARS` and its
published folder removed, `tesla-cybertruck` a pickup at weight 0.2), packed. Neither had glass the packer could see
(their windows are an opaque dark material), so no cabin and no driver: fixed with the new tools below (G: 102 triangles
to glass, the Cybertruck 34), and the packer now closes a cabin at the side windows' back where there is no rear screen
(the Cybertruck's bed cover). Both now have a cabin box and a driver's seat.

**The edit tools** (the vehicles' viewer's Edit tab, converted cars only; the eight built ones are cars.py's):
- Parts: the near level in false colours (Show parts); a part chosen from twelve swatches; Piece (click: what is joined
  to the triangle as packed, within a colour tolerance and up to edges sharper than a limit; a piece of one or two
  triangles, as a flat-shaded model's, grows over touching surfaces of the same part), Brush (paints what is under a
  ring of pixels, only what is in view), Erase (back to the packer's guess), Alt-click a piece back. Shown at once: each
  edited triangle gets vertices of its own with the new part (`withParts`). Picking: the vertices' numbers drawn into a
  target the size of the brush round the pointer (`gl_VertexID`, flat), read back, and each pixel's ray tested against
  that vertex's triangles.
- Wheels: front and rear axle, radius, track, steering, with rings on the picture; the packer turns the pieces wholly
  inside each ring (`carpack.wheels_at`).
- How common: a weight, live in the traffic (`wasm/accra-sim set_model_weights`, worker message `modelWeights`,
  `src/npc/carEdits.ts`), read from the world edits when street life starts.
- Pack: Save, then the dev server runs `pack_models.py --vehicles` (tools/vite.world.ts `/__carpack`, about 12 s); the
  pack now writes each vehicle file whole and renames it (a page loading meanwhile never reads half a file).
- Kept in the world edits' `settings.cars` (`<id>:p` parts runs over the near level's triangles, which are the source's
  in order: carpack's `_split` keeps them; `<id>:w` wheels; `<id>:k` weight), the Cars row under Street life
  (src/editor/modules/carEdits.tsx). The packer checks the triangle count the parts were made on.
- Checks: `node tools/editor/vehedit.mjs --car=<id> --steps="tool:piece;part:Glass;click:x,y;..."` (`pack` and `save`
  steps write the edit files); live weight: the Cybertruck at weight 40 was 5 of 5 new pickups (0 of 9 before), at 0
  none.
- Found: the editor's Save rewrote unrelated parts of public/edits/world.json (the two sculpt layers swapped, four block
  coordinates rounded) and city-edits.json's savedAt; after each of my saves both files were put back as they were
  plus `settings.cars` only. The editor session's to look at.
- The :5186 editor server (not mine, HMR off) has no `/__carpack` until it is restarted; :5187 has it.

Perf: no per-frame code. A weight change is 32 floats to the worker; the edits are applied at packing. The two new
cars' marked glass gives them the window draw and driver every converted car with glass has (one draw per near model).
vehicles0c.bin 86.76 -> 87.41 MB (the two cars in, the old G out). Frame not measured: nothing per frame changed.

### The car editor, second pass (21 Oct 2026, afternoon)

Kobina: "the car editor UI is confusing and incomplete and not premium enough": the turn tool as the orbit tool with its
icon and cursor; tools to select parts (wheels, panels) with transform tools, the main editor's transform tools and
gizmos made reusable and used; a way to remove a model's own number plates, and tools to show, place, size and preview
ours (the old ones were stretched); the driver re-posed, arms too; a taxi option and a taxi weight; the mesh shown, and
triangles moved, re-parted, deleted, split.

- **Shared tools** (`src/editor/gizmo.ts`): the transform tools (Select V, Move M, Turn R, Stretch S), the camera tools
  (Orbit O, Pan H), their cursors (Clay's icon cursors) and the gizmo (three's TransformControls as the editor sets it
  up, and the turn ring). The main toolbar and `interaction.ts` now make theirs from it; the car editor uses the same.
- **The Edit tab**: the tools down the picture's left (`.tool` buttons, the editor's icons and cursors), the brush (B,
  E) for parts; options above (Select's Triangle / Piece / Part; the brush's part and size); views at the top right
  (finish, parts in false colours, the mesh's edges). Select: click (Shift adds, Alt takes away), a box, or the panel's
  All / None / Invert, the wheels (all, FL, FR, RL, RR) and every triangle of a part. The selection: moved, turned or
  stretched with the gizmo (shown as it is dragged: the triangles on vertices of their own, their positions updated),
  made a part, deleted (Delete), split into four, flipped. Ctrl+A all, Esc lets go (then closes).
- **Triangle edits** (`src/editor/carMesh.ts`, `tools/npc/carpack.py apply_ops`): operations by triangle id (the
  source's, then those splits make, in order), kept as `<id>:g`; the packer does the same to the source. Checked: the
  Cybertruck with a move, a delete, two splits, a flip and a turn-and-stretch (some on ids splits made): the same 7,996
  of 8,036 ids drawn by both, the largest difference of a triangle's middle 0.005 mm. A car with edits has its near
  level as it came packed too (`vehicles0e.bin`, `base` in vehicles.json: the editor's, never fetched by the game).
- **Number plates** (`<id>:n`): front and rear, each on or off, place, turn and size, at the atlas's 4:1 by default;
  shown in the viewer by the game's programs (the atlas's plates), selected by a click or "Select it" and moved, turned
  or sized with the gizmo; packed as two quads each (part 23, the white plate's tile). With them, what the model calls
  its plates keeps its own colours (select them and Delete to take them away). "Place the plates" starts them where the
  model's own are (4:1, its width) or on the bumpers.
- **Driver** (`<id>:d`: seat x, y, z, recline, the wheel forward and up, the grip): `src/npc/driverPose.ts` is
  cabin.py's pose in TypeScript (checked: the packer's pose to 5e-5); vehicles.json's `driver` now has each skeleton's
  rest joints and the pose's numbers. In the game a car posed again reads its driver's bones from a small texture
  (55 x 64, a row a car and sex; its seat's fourth number 2), the others from the uniforms as before. Live from the
  editor; read from the world edits when street life starts. The viewer draws the man or the woman at the wheel by the
  game's drivers' program (the people's models fetched when first asked for). The G-Class is right-hand drive: its
  driver sits on the passenger side until moved across (0.36 m).
- **Taxi** (`<id>:x`): whether and how often a car is a taxi's (`wasm/accra-sim set_model_taxi`, worker `modelTaxi`;
  a fifth of the spawns are taxis, the model by these weights). By default a sedan's or a hatchback's own weight:
  so the taxis' mix follows the cars' weights (about three in four sedans) where it was half sedans, half hatchbacks.
  Checked live: the Cybertruck at taxi weight 60 was 4 of 4 new taxis, back to default none of 8.
- Checks: `node tools/editor/vehedit.mjs --car=<id> --steps="..."` (keys, picks, clicks, boxes, gizmo drags, panel
  buttons, data, pack); `tools/editor/vehcheck.mjs` (the viewer) no errors.

Perf: the frame's only change is the drivers' program: a car whose driver is posed again reads 13 texels a driver vertex
(its own); the rest read the uniforms as before. `tools/npc/vehprof.mjs --mode=drivers --repeat=8 --rounds=8`, High
1920 x 1080, built cars only (`qset=lifeCars:0`: the full-geometry cars change the scene between off and on), load 4 to
5: drivers alone +0.15 / +0.14 / +0.05 ms (tudu-low / junction-eye / tudu); with every driver read from the texture
+0.06 / +0.18 / +0.06; 20 Oct +0.03 / +0.05 / -0.04. Runs of the same build differ by up to 0.09 ms: within noise.
Taxi weights: 32 floats to the worker when changed. Packs: `vehicles0e.bin` only for cars with triangle or plate edits
(none saved yet). Not measured: Ultra; a car with a posed driver against one without (none saved).

### Fixes (21 Oct 2026, evening)

- **Selecting after a part change failed** (WebGL "drawElementsInstanced: no buffer is bound to enabled attribute"):
  the selection's marks were a geometry over the near level's own vertices, given back (disposed) at every new
  selection, which took the vertices' GPU buffer from the level's other draws while their vertex arrays still pointed
  at it; the picking draw then failed. Now each near level has its marks' geometry, its index as long as the level's and
  rewritten in place (draw range), given back only with the level (`vehiclePreview.ts` Near.marks).
- **"Cannot destructure property 'w' of 'g'" (seaOutline.ts, again and again)**: `gpuocean/scenes.ts` imports numbers
  from `water.worker.ts`, so the page ran the worker's module too, and its `self.onmessage = ...` made the window's
  message handler the water worker's: any window message (an extension's, a frame's) came in as a sea request without
  its heightmaps. The handler is now installed in a worker only (`typeof document === 'undefined'`). Checked: the
  window has no handler, a window message does nothing, the three water requests still go, the sea is drawn.
- **The game held still under the editor's windows** (Kobina: "pause the game's drawing while the people or vehicles
  window (in fact every modal) is open"): `EditorHost.hold(why, on)` (main.ts: while any hold is on, the frame loop
  returns at once; the time held goes to the freeze's `frozenMs`, so the scene's clock carries on where it was) and
  `useHoldGame` (`src/editor/hold.ts`) in the people and vehicles libraries, the city's blocks and the credits. The
  layer filter is a popover, not held. Checked by counting draw calls on the game's canvas: 23,310 a second with the
  editor open, 0 with each of the four windows open, 23,310 again after each closes. Cost: one comparison a frame.
- **What a selection is now** (Kobina: "when I select a piece, part or range of similar polygon, show what it currently
  is"): the stage counts the selection's parts as drawn (`partsNow`); the panel's "It is" row has a chip a part (with
  its share where there are several) and whether it was set here or is the packer's guess, the "Make it" buttons mark
  the parts it is now with a count, and the options bar over the picture shows the count and the first parts. Counted
  after the stage has the edits, so a change shows at once.
- **Adding to a selection is Ctrl / ⌘** (Kobina: "change the modifier key you hold to select multiple triangles to
  ctrl/cmd"): a click, a box or a part's swatch with Ctrl (⌘ on a Mac) adds; Alt takes away; Shift no longer adds. The
  hints name the key as the platform has it. Checked (vehedit.mjs `cclick`, `cdrag`): 11, ⌘ 21, ⌘ 33; Shift-click
  replaces (18); ⌘-box 18 to 478; a plain click replaces.
- **Triangles grouped as a piece, or a part** (Kobina: "make it possible to group select triangles in to a piece ... or
  part"): the selection's "Group it": As a piece (⌘G / Ctrl+G; ⇧⌘G takes them out), named Piece 1, 2 ... (renamed in
  the Pieces list, which also selects or ungroups each), kept as `<id>:q` (JSON names and id runs; the editor's alone,
  the packer ignores it); or as a part (the part buttons, as before: the Part pick takes every triangle of one). The
  Piece pick takes a grouped piece whole, wherever its triangles are; a triangle is in one piece at most; a split's
  new triangles join their piece (one undo step with the split). "It is" names the piece. Checked: three windows
  grouped (33), a Piece click on one takes all 33, Triangle takes 1, ungrouped a Piece click takes its own 10.
- **A right-click menu on the picture, and V cycling the pick** (Kobina: "add a context menu for this as well, then add a
  Shortcut that cycles between triangle, piece part"): the main editor's own menu (`@sculptor/ui/ContextMenu`
  `openMenuAt`), opened by a right-click that does not drag (a right-drag still turns the car) or a Ctrl-click on a
  Mac (where ⌘ is the add key). It acts on the selection, or on what is under the pointer, which it selects first as a
  click would. Its sections: the selection (its count and piece) with Group as a piece, Ungroup, Make it a part (the
  parts, the one it is ticked); Move / Turn / Stretch, Split, Flip, Parts as packed, Delete; Select (what a click takes,
  All, None, Invert, the wheels, every one of a part, a grouped piece); View (finish or parts, the mesh). On a number
  plate: move, turn, size it, take it off. The verbs take the triangles the menu opened on, so a stale selection
  cannot be hit. While the menu is open its keys are its own (Esc closes only it). With Select on, V again cycles
  Triangle, Piece, Part; 1, 2, 3 choose one (and Select). Checked (vehedit.mjs `rclick`, `menu:`, `kclick`): V V V
  goes Part, Triangle, Piece; 3 1 2 likewise; a right-click took a piece of 612 and opened the menu, Group as a piece
  wrote `:q` and the menu then named Piece 1, Esc closed the menu and kept the selection, Ungroup took `:q` away, the
  part submenu ticks Paint; a Ctrl-click opens it, a right-drag does not; on Triangle a right-click takes the one
  triangle and Flip writes its op. No errors. Editor only (not in the shipped build); nothing a frame.
- **The vehicles' window made premium** (Kobina, 22 Oct 2026: "the vehicle viewing canvas should fill the width of the
  screen minus the 18px padding ... the top should be 50px ... a help icon ... frosted glass modal ... the two side
  panels should be floating; and collapsible ... the three toolbars should all be floating at the bottom ... View/Edit
  should move to the top right corner ... all the panels, toolbars should have frosted glass backgrounds"). Its own
  class `veh-win` over `.fmod` (the people's window keeps the grid): the picture is the whole window less 18 px round it
  and 50 at the top; the header has help at the far left, the title in the middle, close at the right, no help text.
  The list (300 px) and the details or edits (340 px) float over the picture, each hidden to a button by its own (kept
  while the window moves from car to car); the list is panel groups by role ("Sedans · 7", collapsible). The car is
  framed in the room between the panels: `VehicleStage.inset` moves the projection's middle (a view offset) and fits
  the car to the room's width; the picking pass, its rays and the gizmo use the same projection (checked: vehedit.mjs
  `probe`, five points under four framings, every picked triangle holds its point as drawn). The bars float along the
  bottom between the panels: the options at the left, the tools in the middle, the views at the right (a narrow room:
  options and views above, the tools under them); View / Edit at the picture's top right, left of the right panel or
  its button. The options bar has the tool's options only (the picks; the brush's part and size), no selection. The
  right panel quieter: the details in four short rows and the levels as one table (where each is drawn: its tip); the
  selection's long notes gone (into the help), the piece pick's two sliders in a closed "What a piece reaches" shown
  with the Piece pick only, "Make it" (a piece, or a part), the edit counts in a closed "Changes", the wheels', plates',
  driver's and pack's notes to a line. Help (the ? button, or ?): a frosted card over a blurred window, seven cards
  (look around, the window, view, the tools, selecting, changing, keeping it) with the keys as the platform has them;
  Esc closes it alone. Frosted glass: `--glass` rgba(26,27,31,.58), blur 20 px, saturate 1.6, a hairline and a soft
  shadow, on the panels, bars, tabs, round buttons and help. Checked at 1600 x 960 and 1280 x 800, View and Edit,
  both panels, either, none; no errors. Editor only, not in the shipped build; the blur costs the compositor while the
  window is open (the game is held then); not measured.
- **Muted text on the glass** (Kobina: "the gray panel labels don't work well for the frosted glass. if they are to be
  muted, muted them with transparent primary text color"): inside `veh-win`, `--muted` is `--text-strong` at 52%
  (color-mix with transparent), so every muted label, section title, hint and the panels' heads take the glass's tint.
- **Muted at 60%; the picks as icons** (Kobina: "make it 60% ... change the Triangle/Piece/Part buttons to icons
  buttons ... SVGs from the attached images ... part use outline with filled door, piece use outline with filled car
  window glass ... the triangle icon, a square with a diagonal line ... one of the tris filled ... with the accent
  color"). `src/editor/ui/pickIcons.tsx` (PickIcon): the car traced from his outline drawing in plain Python (PIL only:
  regions labelled, the body's outer line traced over pixel corners, Douglas-Peucker, Catmull-Rom to cubic Beziers; the
  wheels fitted circles; the glass and the front door their regions closed and grown to the lines' middles, the front
  window its convex hull so the mirror on its sill leaves no notch), 52 x 18.7 units, drawn 40 px wide; lines
  currentColor at 1.5 px (non-scaling), fills var(--accent). The chosen pick is lit with light glass (not the accent,
  which would hide the fills). The trace script is not kept in the repo (its input is the picture he attached).
- **SketchUp's line tool, and vertices and edges selected and erased** (Kobina, 22 Oct 2026: "a path (line) tool that
  enables drawing paths that become a face when three path points join ... start a point from any part of a triangle
  (edge or vertex) and end at another part to form new faces ... select edges and vertices ... deleting a vertex deletes
  all adjoining edges. deleting an edge, will join faces on the same normal together and break those not on the same
  normal in to incomplete triangle ... a path select tool ... the same icon and cursor as the path no[de] cursor").
  Researched on SketchUp's help (the line tool, inference, faces from closed loops, splitting faces and edges, the
  eraser's healing, select clicks) and the Vertex Tools extension (vertex selection, Merge). Built:
  - `src/editor/carTopo.ts`: the edited near level as SketchUp sees it, made once an edit: vertices (corners within
    0.02 mm welded, a 0.2 mm grid), edges (the triangles' sides and the editor's lines), faces (a triangle, or the
    triangles an edit made one face, the edges between hidden). The rules: erasing an edge erases the faces it bounds
    unless the two faces on it are coplanar (1.5°, 1 mm), when they heal: made again without the vertices left inside
    (ear clipping in their plane; a vertex in a flat fan goes and two triangles with it), or where nothing is left
    inside the same triangles, one face, the edge hidden; a face that loses an edge to an erased face goes too; the
    erased faces' other edges stay as lines of the editor's own ("incomplete triangles"); erasing a vertex erases every
    edge on it (a vertex inside a face of several: the face made again without it). Merge: vertices meet at their
    middle, the triangles with no area left go. The line: an end on an edge splits the triangles there (each one face
    still); along an edge already, nothing; over a hidden edge, the face parted along it; else a new edge, and a face
    on each side where it closes a loop (the shortest, at most seven edges, over the editor's lines and the open edges,
    flat within 1.5 mm, turned as the faces it meets, or to the camera).
  - `src/editor/carMesh.ts` operations add (triangles from points on triangles: an id and two weights, what a point
    carries interpolated, one part a triangle), vmove, vset, edge and unedge (the editor's lines, which the packer
    leaves out); `tools/npc/carpack.py` does add, vmove and vset the same. Checked: the G-Class with every rule below,
    the packer's and the editor's triangles the same 12,504 ids, their middles within 0.0002 mm.
  - The stage (`vehiclePreview.ts`): snapping under the pointer in the picture (a vertex within 10 px, an edge's middle
    or an edge within 7, perspective-correct along it), the visible edges drawn (the mesh's view too: hidden edges left
    out), every vertex small with the selection tool, the vertices and edges selected large over everything, a box of
    vertices seen, the gizmo moving vertices (the corners as they were when the drag began are what the move moves).
  - The window: Select Vertices and Edges (A; Both / Vertices / Edges; click, box, Ctrl/⌘ adds, Alt takes away; its
    icon Kobina's node arrow, its cursor the main editor's NODE_CURSOR, src/editor/handleHover.ts) and Line (L; its
    cursor the path tools' pointer with a pencil, src/editor/pathCursor.ts pointerCursor); the line's marks as SketchUp's
    (a green Endpoint, a cyan Midpoint, a red square On Edge, with its name; the line from the last point); Delete
    erases, the menu has Erase, Merge, Select their faces; the panel's selection group; Esc steps back (the line, the
    selection, the tool, then the window); the Triangle pick takes a whole face; the help has a card for it.
  - Checked (`tools/editor/vehtopo.mjs`, the page finding a place for each): a flat vertex erased 12,508 → 12,506
    healed; a vertex on a bend erased, its seven faces gone (a hole); the hole closed with five lines' faces (the last
    but one line closing both sides); a line from a vertex to the middle of a face's far edge, it and the face beyond
    split (+2); an edge between coplanar faces erased, the same triangles, one edge fewer seen; an edge merged, the two
    triangles on it gone; a vertex moved with the gizmo (a vmove of its five corners). No errors.
  - Cost: editor only (the shipped game draws what is packed: fewer triangles where vertices were erased). The model's
    topology 6–9 ms for the G-Class (12,508 triangles), 160–195 ms for the RAV4 (225,276); a line from an edge's point
    tries its operations once or twice more (as long again each); snapping 1.5–2.4 ms a frame of hovering. The 1M
    triangle Accent would take about a second an edit.

## Surfaces: lamps, materials, wheels, insides, cabins, paint finish, studio light (23 Oct 2026)

Kobina: "it good that we're able to select a part/piece/triangle (from hereon ... called section, let's find an
appropriate name for it in app) and make it a head lamp or tail lamp. but ... 1. during the day when the lamp is off the
head lamps look like flat white/red patches ... 2. turn signal section 3. ... own color, we should be able to set the
color and material and/or texture 4. ... glass ... color, transparency, reflectiveness 5. reflectiveness settings for
the body paint and more lights to the viewing area 6. ... wheels have sections detached from them ... 7. ... through the
glass you don't see the back of the doors ... some cars also don't have seats ... 8. ... a material and texture editing
section ... generic", then "the head light show no beam and doesn't shed light on the surroundings (add settings for
these as well)" and "vehicles also have fog lights".

- **The name**: what is selected is a **Surface** ("Surface · 612 triangles"); its group has what it is and can be.
- **Lamps off** (Quality.lifeLamps 0 / 1 / 2 / 2): head lamp (7), tail lamp (8), turn signal (4, new) and fog lamp (13,
  new). 1: a glossy lens over a reflector (smooth, mostly metal, tinted by the lens). 2, on the near level with the
  finish: `LAMP_FRAG` (vehicleLook.ts), reflector bowls in parallax behind the lens: a grid (6.5 cm a head lamp's, 5
  a tail's, 4 a turn signal's or fog lamp's) on the plane across the model axis the lens faces most along (the pixel's
  own normal made the grid swim on a curved lens: 2.3 m from the origin, a degree is half a cell), each a chrome
  sphere's inside seen through the lens (the eye's ray against it), a frosted bulb in its middle, dark housing between,
  the lens's coat on top, the light that goes round inside a lamp in the day, faded to even chrome before a bowl is a
  few pixels across. `lensOf`: a lamp whose own colour is too dark to be a lens (the G-Class's lamps came black: their
  look was a texture lost in converting, so they did not light at night either) takes the lens's usual tint.
- **Turn signals** (part 4, amber): blink on the side the vehicle steers to past 0.16 rad of steering (the record's
  steering; Ghana's left is the model's -Z), 1.45 Hz, each vehicle at its own phase; amber light whatever the lens.
  A GPU rule, no simulation change: lane changes and the run-up to a turn do not signal (that needs the simulation's
  intent in the record).
- **Fog lamps** (part 13): lit at night on about a third of the vehicles (by the paint's hash), white ahead, red behind.
- **Materials** (src/render/surfaceMaterial.ts, generic: name, colour, roughness, metal, clear coat, reflections,
  glass clarity, texture and its size; finishes Matte / Satin / Gloss / Metal / Chrome; textures Brushed metal,
  Leather, Carbon fibre, Woven fabric, Tread plate, Perforated, Fine grain, drawn per pixel on the plane across the
  axis a surface faces most along, band-limited, with a bump from the screen's derivatives, no texture coordinates or
  fetch). The panel's editor is src/editor/ui/materialPanel.tsx (`materialItems`), for any asset later. A car has up
  to 15 (`<id>:m` JSON, `<id>:u` runs of slot over ids as the parts' are); the Surface group's Material section gives
  the selection one, makes a new one or a new glass, edits it, takes it away, deletes it. In the game: the packer
  (carpack.py) gives a material's triangles its colour (the middle level takes it from them) and their own vertices
  marked with the atlas coordinate (1, slot) (never an atlas place: 1.0 is the atlas's edge), and writes vehicles.json
  `mats` (twelve numbers a slot); the game reads them into one 48 x 32 float texture (vehicleLook.ts vehicleMats, 6 KB),
  and the near programs fetch three texels a marked vertex: colour, finish, coat, reflections, the texture; glass in
  the windows' draw its tint (in the reflection and the film: single-alpha blending cannot tint what is behind),
  clarity and reflections. The viewer writes its model's row as the material is edited (no geometry made again).
  Checked: carbon fibre on the G-Class's plastic, red glass on its windows (viewer); the packer's test (no file
  written): 146 vertices marked with slots 1 and 2, 24 numbers in the record.
- **Paint finish** (`<id>:f`: gloss, clear coat, metallic share, flakes, -1 as by default): live in the traffic and
  the viewer (vehicleLook.ts vehiclePaint, per-model uniforms the look programs read; carEdits.ts writes them by slot,
  the viewer telling it the slots where street life is not running). The Edit tab's Paint finish group.
- **Studio light** (the viewer's alone): Studio (a dark room with softboxes: a long strip overhead, one down each side,
  a tall one behind, a rim light), a lit room, or a sky over a street, as the reflection environment; brightness and
  turn. The panel's Studio light group in both tabs.
- **Wheel sections** (`<id>:j`: 1 front left .. 4 rear right): the Surface group's Wheel section; the packer gives such
  triangles their own vertices marked as that axle's wheel (they turn, and steer at the front); the parts view tints
  them. Checked in the packer's test.
- **Inside faces** (op `back`, 10, carMesh.ts and carpack.py the same): each triangle copied facing the other way,
  its own new id, made cabin trim; the Surface group's Edit it. Checked: 8 made in the packer's test.
- **Cabin** (`<id>:c`: on, trim, front seats, rear seats, dash and wheel, the floor's height, the rear seats' place):
  for a converted car with no inside, tools/npc/cabin.py `build` (which `interior` now calls) from the cabin its glass
  bounds, appended to its near level after the source's triangles, in the editor's copy too (the viewer shows it after
  Pack). Checked in the packer's test: 602 triangles, a rear bench.
- Headlight beams and the light they throw: a helper agent's (its section below).

## Lamp reflectors: one large and one small, settable, off to the lens alone (23 Oct 2026)

Kobina: "the reflector cells should be max 2 (value settable); one large one and one small one. and togglable (off just
shows the glass/prespex)."

- **The grid is gone.** `LAMP_FRAG` (vehicleLook.ts) draws one or two bowls a lamp, laid out from where the lamp is:
  src/npc/reflectors.ts measures each of a model's lamps (head, tail, turn signal, fog lamp; front and rear each: eight)
  in its lens's plane, and lays the bowls out in it. The axis is forwards (backwards at the rear) wherever a fifth of
  the lamp's area faces that way (the 2020 Corolla's head lamps sweep back over the wings and face up more than
  forwards: bowls on their top were wrong), else the one it faces most along; the extent is the **largest patch** of
  its triangles facing that way (drawn into a grid of at most 128 cells, pieces two cells apart one patch: the G-Class
  has head-lamp triangles by the grille, and its whole extent put the bowls between the two). Two bowls: the large one
  0.85 of the lamp's height (or 0.62 of its width, where that is less), the small one 0.6 of it, along the lamp's long
  side, spaced evenly, the large one outermost; one bowl: in the middle. Each a sphere's cap 0.75 of its radius deep,
  seen through the lens in parallax, its rim soft over a pixel, darker housing round it; chrome of the lens's hue but not
  its darkness (the Corolla's lens texture is dark grey: the bowls came out black). Off, unmeasured or unpacked: the
  lens alone (the Quality.lifeLamps 1 look).
- **Settings** (`<id>:r`, five numbers a kind of lamp, -1 as by default: on, one or two bowls, the large one's size, the
  small one's, the large one outermost or innermost; defaults head and tail two, turn signal and fog lamp one): the Edit
  tab's Lamp reflectors group, one section a kind, and the selection's kind in the Surface group when it is all one
  lamp. Live in the viewer and the traffic (carEdits.ts pushes them by slot into vehicleLook.ts setLampSettings).
- **Data**: vehicles.json `lamps` (40 numbers a model, tools/npc/pack_models.py lamp_extents, the same as reflectors.ts
  lampExtents; the viewer measures its edited mesh at each build). The table (vehicleMats) is 64 texels wide now (16
  after the materials' 48: two a lamp, the bowls' centres, radii and axis): 32 KB. The fragment reads it (two fetches a
  pixel of an unlit lamp); the lamp's mark (the flakes' slot below zero) carries its kind and model.
- **Checked**: the packer and the viewer give the same extents (G-Class head lamps |z| 0.528–0.727, y 0.786–0.977;
  Corolla's head, tail and fog lamps the same in both); 38 and 166 ms a car in the packer. The viewer: G-Class and
  Corolla, two bowls, one, off, the large one innermost, live from the setting. The game: a Corolla at the kerb with
  `lamps` added to vehicles.json in the browser only (a scratch copy of vehshots.mjs routing the file): two chrome
  bowls mirroring the street. **The game shows them after the cars are packed again** (until then no model has
  `lamps`, and its lamps are the lens alone).
- The place on the model the fragment works from (`vLObj`) is now taken before the climb's shear (`lp0`): on a hill
  the bowls, the flakes and the textures stayed put only on the flat.
- **Chrome and the lens cover** (Kobina: "only issue ... the missing chrome look for the bowls and the glass/perspex
  cover"; laid against his reference, a VW Golf 7 head lamp: faceted chrome bowls, a bulb in each, a dark housing, a
  chrome lip round each bowl, a clear cover). Smooth bowls mirrored one soft gradient, and the viewer's studio is dark
  in front of the car: grey discs. Now each bowl is **faceted** as a reflector is pressed (three rings of 6, 12 and 18
  flat mirrors on the sphere, each tilted a little its own way, thin seams; smooth again before a facet is a few pixels
  across), mirror-polished (roughness 0.04); the eye's ray off a facet shows the world where it leaves through the
  lens (three's reflections, the city's probe in the game), the bowl's other side where it meets it first, and the
  **bulb** at the focus where it passes it (mirrored large, moving with the eye: what makes a reflector read bright);
  the bulb itself sits at the focus, a clear capsule with a chrome tip (a white one with a dark cap read as an
  eyeball). Round each bowl a rounded chrome lip; the housing dark plated (0.14). The **lens**: its coat's reflections
  lifted 2.2 times on top of the lamp's 2 (MAPS_FRAG, `lLens`), and a faint veil of scattered light, so the cover shows
  over the chrome; in the game it carries the sky and the street. Narrow details fade before they sparkle (the lip's
  roundness under three pixels, the seams under about 1 % of a bowl a pixel). Checked: the Corolla in the viewer
  (studio, sky) and in the game at the kerb (vehicle at 3 and 4 m: chrome mirroring the buildings, the bulb, the cover
  carrying the sky), the G-Class's round lamps in the viewer.

## Head lamps that light the street, and their beams (helper, 23 Oct 2026)

Kobina: "the head light show no beam and doesn't shed light on the surroundings (add settings for these as well)".
The lamps glowed (part 7, `src/npc/materials.ts`) and lit nothing. Now, at night on the lit pipeline (High, Ultra),
the nearest moving vehicles' head lamps light the road and whatever stands ahead, and the nearest few show their beam
in the air.

### What it does
- **Where**: the night light pass (`src/render/lighting/nightLights.ts`) has a **dynamic block**: a fixed number of
  entries (16 floats a vehicle) written in place every frame and uploaded whole (at most cap x 64 bytes; three's
  update ranges would cost an object and a sort a frame for no fewer bytes worth counting), drawn by its own program
  as its own instanced draw, so the lobbies' static lights are never rebuilt for it and their program carries none of
  its work. Not the same instance buffers as the static lights: a different program (pair, cone, beam) and no gap of
  dead instances between the two runs.
- **The light**: one box a vehicle, warped in the vertex shader onto the wedge its cones fill (convex: a pixel drawn
  once). The pair is one cone with a mouth as wide as the lamps are apart, twice as bright (what two cones a metre
  apart are a few metres out): one surface rebuild and one light a pixel. Shaped as a **low beam**: across, a hot middle
  in a soft edge; up and down, brightest along the aim (1 degree down), a sharp cut-off above it and a dim floor below,
  so the road is lit about evenly from a few metres out (the inverse square alone put it all at the bumper). Windowed
  inverse square to the reach (30 m), the cosine eased a little towards grazing (^0.85: the road meets a bumper-high
  lamp at a few degrees), and the brightest light eased down (`e / (1 + 2 L)`): the pass does not know the surface's
  colour, and a car close ahead in a queue went flat white. All in view space: the surface from the depth along the
  corner's view ray, no matrix a pixel.
- **The beam**: the view ray's piece inside the wedge's first 20 m, up to the surface (a wall or the road ends it; the
  in-scatter shrinks smoothly to nothing there, no line), integrated in five pieces cut at **equal steps of the inverse
  square's arctangent** (the falloff integrated exactly, the pieces crowding near the lamp), the cone, the fade along
  the beam and Henyey-Greenstein (g 0.6, a quarter isotropic: strongest looking along it) at each piece's middle. A
  plain march needed jitter, and the grain showed; this is smooth with no jitter.
- **Resolution** (`Quality.lifeHeadlightRes`): full size straight into the scene buffer after the lobbies' lights; or
  half size into a target of its own (alpha: each texel's distance) and added by a full-screen composite that takes the
  four nearest texels weighted by distance (one depth read a pixel, none where nothing round it is lit). The half-size
  draw goes first so the static lights and the composite share one pass over the scene buffer.
- **Where the lamps are** (`src/npc/headlights.ts`, once at load): each model slot's near level, vertices of part 7
  ahead of the middle, left (z < 0) and right: centroid, lens radius; one lamp where both sides are within 0.15 m of
  the middle (the okada); a side missing is the other's mirror; else the middle level; else half the length ahead, a
  third of the height, +-0.35 of the width. Read from the packs (sedan 2.18 / 0.61 / +-0.60;
  bus 6.07 / 0.70 / +-0.94; moto one lamp at 0.56 / 0.88): 22 of the 28 have them at the near level; the i30 estate,
  2016 Civic, RAV-4, CR-V, Sprinter and Hilux have none at either level and take the guess.
- **Which vehicles**: per snapshot, the near and middle groups' records (vehicles in view to the middle range) with the
  night flag (bit 2: moving and lit; parked cars have their lamps out), the nearest `lifeHeadlightMax` within
  `lifeHeadlights` m by an insertion into a fixed list one longer than kept, their two places copied out. A light fades
  to nothing as it nears the first one left out (or the reach), the beams the same at their own count, so one taking
  another's place brightens from nothing. Per frame each is placed as its vertex shader places it (uAlpha between the
  two places, the yaw less a quarter turn, the climb's shear, turnY, the group origin), nothing allocated.
- **Hook** (`src/npc/life.ts`, five lines marked "the headlights'"): made after the meshes are warm, with the lighting's
  pass from `scene.userData.nightLights` (set in `src/render/lighting/index.ts`, so street life never imports the
  lighting's chunk); `snap` in onSnap, `frame` in update, `clear` when street life is turned off. Its programs are
  compiled and used once at load (an entry far below the ground), not on the first night frame with a car in it.
- **Settings**: `Quality.lifeHeadlights` (reach, m), `lifeHeadlightMax` (vehicles), `lifeBeams` (vehicles with beams),
  `lifeHeadlightRes` (1 or 0.5): Low and Medium 0 (no lit pipeline); High 80 m, 8, 2, full size; Ultra 120 m, 14, 4,
  half size. Per model slot (for the car editor, not wired): `setHeadlightLook(model, Partial<HeadlightLook>)`,
  `headlightLook(model)`, `HEADLIGHT_DEFAULT`; a look is `length` (m, 30), `spread` (half width, 24 degrees),
  `spreadV` (the floor below the aim, 12), `aim` (1 degree down), `intensity` (200), `warmth` (0 LED .. 1 halogen,
  0.55), `haze` (1). Defaults by role at load for slots nobody set: the okada narrower and dimmer, trotro / lorry / bus
  warmer, the newest cars (Cybertruck, G-Class, Q7, 2019/2020 models) cool LEDs. Global `setHeadlightHaze(k)`.
- **Fixed on the way**: the lobbies' program normalised a zero cross product where the depth is flat: a NaN, which
  bloom spreads over the frame. Now a safe normal there.

### Tools (scratchpad, not in the repo)
`headprof.mjs` (night, a pose: off / light / light and beams / off again in interleaved rounds, the A/A as the noise;
`--repeat=k` draws the block k times, `--crepeat=k` the composite), `headab.mjs` (half against full size), `shots.mjs`
(off / light / beams screenshots), `cpu.mjs` (the main thread's time in snap and frame), `lamps.mjs` (the lamps read
from the packs). Debug: `__accra.life.headlights.debug({ lights, beams })`, `__accra.lighting.nightLights.dynamicRepeat`,
`compositeRepeat`, `dynamicFull` (where the half path was made).

### Cost (23 Oct, M3 Pro, Chromium uncapped, the dev server; the machine shared with other sessions all afternoon:
load 3 to 13, the A/A difference's 75th percentile 0.2 to 2.4 ms, so take these as +-0.3 ms)
```
Perf: head lamps' light and beams (Quality.lifeHeadlights, lifeHeadlightMax, lifeBeams, lifeHeadlightRes)
Scales with: pixels the wedges cover (vehicles near the camera, the camera in a wedge of a car behind it), times the
  vehicles (High 8, Ultra 14) and beams (2, 4); nothing by day, nothing on Low and Medium
Frame, off -> light -> light and beams (uncapped interval, median of 16 x 150 frames, paired with the offs either side):
  High 1920 x 1080, full size:  tudu (30 m up)  8.5 -> +0.00 -> +0.00 ms
                                 kerbup (9 m)   11.9 -> +0.25 -> +0.25
                                 junction-eye   8.7 -> +0.20 -> +0.25
                                 tudu-low       10.2 -> +0.30 -> +0.50
                                 kerb (1.8 m, eight cars about, one behind lighting the road ahead) 11.7 -> +0.45 -> +0.45
  Ultra 2560 x 1440, half size (12 x 120-180 frames): tudu 22 -> +0.45 -> +0.55; kerb 39 -> +0.65 -> +1.05;
                                 tudu-low 26 -> +0.6 -> +0.6; junction-eye 30 -> +0.65 (with beams)
Half against full (with beams): High tudu +0.30 / +0.05, kerb +0.35 / +0.15, junction-eye +0.35 / +0.40, kerbup
  +0.20 / +0.15 (full wins: the target and composite cost more than the pixels saved); Ultra tudu +0.40 / +0.05, kerb
  +0.05 / +0.85, junction-eye +0.65 / +0.85 (half wins in traffic)
Draws: +1 (High), +2 (Ultra: the half-size draw and the composite); triangles +12 a vehicle
GPU MB: High +0 (buffers 0.5 KB); Ultra +7.4 MB (the half-size target at 2560 x 1440, registered as 'headlights')
Main thread: 10 to 13 us a snapshot, 3 to 5 us a frame   Worker: nothing   Download: nothing
Per preset: low 0 (no lit pipeline), medium 0 (none), high 80 m / 8 / 2 / full (+0 to +0.5 ms), ultra 120 m / 14 / 4 /
  half (+0.05 to +1.0 ms)
Bench flight: not run (the flight is by day, where this is off and its code returns at a comparison; and the shared
  machine's noise was larger than the effect)
Not measured: other GPUs; the composite's own pass over the scene buffer where no lobby light opens it (every pose
  measured had 480 to 1,575 lobby lights loaded)
```
High had no allowance (budgets.md: its gate is already missed), so this is a regression of up to about half a
millisecond at street level at night: told to Kobina through the caller. The cheapest further step: fold the
half-size composite into the night grade's EffectPass (`src/render/lighting/post.ts`), which already reads the scene
buffer, instead of a pass of its own; and fewer vehicles on High (cost is pixels: the camera inside a wedge of a car
behind it is the worst case).

### Not done, or open
- The car editor's UI for the per-model looks (the API is here).
- No shadows: a lamp lights through the car ahead onto the road beyond it, and through walls.
- The light assumes an albedo (0.35, as the lobbies do): a dark car lit by the one behind it shows grey, a red one
  pinkish, not its own colour darkened. Knowing the colour needs the scene read in the pass (a copy) or the grade pass.
- Vehicles the simulation leaves out (behind the camera beyond its 9 m margin) light nothing: the road ahead of the
  camera loses the light of a car well behind it, which comes back when it enters the view.
- Black frames at night on High looking south-west from the kerb (heading 190 to 210, and the art-front pose):
  reproduced with `lifeHeadlights:0` and `sky=0`, gone with `bloom:0`, so a NaN elsewhere in the scene that bloom
  spreads. Not from this work; not chased.
- Screenshots: /private/tmp/claude-501/-Users-kobina-WebstormProjects-accra-above-1-files/1db6e922-a66f-4ef2-ae4c-dbb9ba5aa02a/scratchpad/headlights/final-*.png
  (off, light, beams at tudu-low, kerb, kerbup, junction-eye on High; tudu-low and kerbup on Ultra).

## Headlights in the car editor, and what the reflectors cost (23 Oct 2026)

- **Headlights group** (the Edit tab): reach, width, height, aim down, brightness, warmth (LED to halogen), beam in the
  air, and As by default, for every one of the car in the game at once (`<id>:h`, src/npc/headlights.ts
  HEADLIGHT_FIELDS, -999 each as by default: aim can be below zero). headlights.ts keeps the editor's numbers per slot
  over the slot's default by its role (`setHeadlightEdits`; `headlightDefault` what they go back to), so a reset
  returns to the role's look whichever loads first, the edits or street life. carEdits.ts pushes them by slot with the
  finishes and reflectors. The light shows in the game behind the viewer, at night, on High and Ultra; the viewer's
  studio has no night light pass. Checked: the Corolla's slot from 30 m, 230, warmth 0.1 (its role's LED) to 60 m,
  400, 0 with the rest kept.
- **The reflectors' cost** (tools/npc/vehprof.mjs's way, a scratch copy toggling every model's lamp extents live:
  none is the lens alone after two fetches; the extents those the next pack writes, measured from the packed near
  levels by pack_models.lamp_extents, 27 of 28 models in 1.6 s; no file of the game's written):

```
Perf: lamp reflectors (Quality.lifeLamps 2: High, Ultra; faceted chrome bowls, bulb, lip, housing, lens)
Scales with: the pixels of unlit lamps on the near level, faded out before a bowl is a few pixels across
Frame, bowls off -> on (uncapped, paired rounds of 150 frames, vehicles drawn 8 times and the difference divided by 8,
  M3 Pro, 1920 x 1080, High, day; machine load 2 to 3):
  kerb (worst: 330 to 396 vehicles drawn): +0.087, +0.100 ms (two runs, 10 and 14 rounds)
  junction-eye: +0.038 ms
  tudu-low: +0.000 ms
Draws / triangles: +0 / +0. GPU: the table 6 -> 32 KB. vehicles.json: +40 numbers a model (about 4 KB)
Main thread: nothing a frame; a row of the table when a car's lamps or settings change
Per preset: low 0 (no lamp look), medium 1 (the lens alone, unchanged), high 2, ultra 2
Bench flight: not run (by day the bowls are a near-level detail the flight passes over)
Not measured: Ultra, other GPUs, parked cars with unlit lamps at night
```
- **Kobina's call on the headlights' cost** (24 Oct 2026), told +0.2 to +0.5 ms on High at night at street level where
  High had no allowance left, and that the beams add up to 0.2 of it: "Keep the headlights and beams on High as they
  are." The Quality values stay (High 80 m, 8 lamps, 2 beams, full size; Ultra 120 m, 14, 4, half size).

## The Look panel: Color, Material, Textures (24 Oct 2026)

Kobina: "the materials panel group is very bad and confusing ... let's completely remake it. the edit panel should now
be two rows of resizable panels ... the second is the new one for color/material/texture as in the attached shot ...
generic enough so we can reuse it later for other models/assets ... materials like the ones we have for cars and more,
and textures like we have for cars and more plus settings to customise them" (shot: a pill tab bar Color | Material |
Textures, swatches as spheres with names, the chosen outlined; Jig's help centre for the settings).

- **Research**: Jig keeps colour as a tint over the material (a material chosen later puts its own colour back) and folds
  roughness, metalness, normal intensity and emission under Advanced settings; Sayduck and Mimeeq configurators the
  same (presets first, sliders under them). Jig's pages name no presets and have no Textures tab: the shot's convention
  is followed for the layout.
- **The panels**: in Edit the right column is two floating panels, Edit over Look, the gap between them dragged to share
  the height (`--veh-split`, kept in localStorage; a double click shares it as at first). The old Material section of the
  Surface group (a select, "+ A new material", slots to manage) is gone, src/editor/ui/materialPanel.tsx with it.
- **Generic** (src/editor/ui/look): `LookPanel` edits a MaterialSpec and knows nothing of cars: the host gives the look,
  writes what comes back, opens an undo step for a drag (`begin`), may offer a choice before the palette (`body`) and a
  Reset. `Swatch` / preview.ts: a sphere of 14 cm in a lit room (three's RoomEnvironment) in its own small renderer, the
  textures by the cars' own GLSL, 4 drawn a frame, kept by what they show (400 at most). look.css.
- **Color**: Body colour (each car's paint in the traffic: the surface made part Paint), a palette of 40, the last 8
  used, a colour of one's own (saturation/brightness square, hue strip, code) and the screen's eyedropper where the
  browser has one. A colour on a painted surface makes it its own colour (part 0).
- **Material**: 26 for solids (Standard, Car paint, Metallic paint, Matte paint, Chrome, Brushed aluminium, Steel,
  Gunmetal, Brass, Bronze, Copper, Gold, Gloss plastic, Matte plastic, Powder coat, Rubber, Carbon fibre, Leather,
  Quilted leather, Suede, Fabric, Wood, Tread plate, Honeycomb grille, Hammered metal, Lit strip) and 8 for windows
  (Clear, Tinted, Privacy, Green, Blue, Bronze, Mirrored, Frosted); Advanced: roughness, metalness, clear coat,
  reflections, glow (glass: clarity, reflections, smoothness). A material that is not paint on a painted surface makes it
  its own colour; a paint keeps the body colour.
- **Textures**: 14 (the 7 before, kept at their numbers, and Honeycomb mesh, Ribbed, Hammered, Knurled, Wood grain,
  Suede, Quilted), shown in the look's hue at a middle brightness and a duller finish so they read; Advanced: size,
  turn, relief, contrast.
- **Slots behind the scenes**: a change is the selection's own material: edited in place when only the selection has
  that slot, else a new slot (or a slot alike shared), slots no surface has dropped and the rest renumbered (15 at most;
  past that the status line says to reuse a look). Read from the record at the time (a drag's steps outrun the panel).
- **Seeing it**: the selection's orange tint lifts while the pointer is over the Look panel (VehicleStage.markClear).
- **Data**: MaterialSpec gains preset, glow, rotate, relief, contrast (world edits' short keys p, g, a, b, q; old saves
  read as before). Sixteen numbers a slot now (four texels: colour + clarity; roughness, metal, coat, reflections;
  texture, size, turn, relief; contrast, glow): vehicleLook.ts table 80 x 32 (40 KB), materials.ts fetches the third and
  fourth texel on marked vertices, `vLPat` a vec4 (texture + turn as one number, size, relief, contrast), glow into the
  emissive the lamps use; carpack.py mat_numbers the same (checked: 16 a slot, a 45° turn 0.7854).
- **Checked** in the viewer: Corolla's paint part to Chrome (part to Own colour, one slot), then red, then carbon fibre
  (the same slot edited in place), Brass, Hammered, Car paint; its windows to Green tint (Textures greyed); the bar
  dragged; nothing selected shows the hint. The game drew a Corolla with the changed programs, no errors.
- Perf: nothing in the game has a material yet (none packed), so there is nothing to measure there yet; the added work
  is on material-marked vertices (one or two fetches) and textured pixels (the texture's turn, its contrast and relief),
  plus two varying components on the near programs with textures. The swatch renderer is the editor's alone (a second
  small WebGL context, about 50 swatches drawn once, 4 a frame).

## Glass as a material, the vehicles' list managed, wheels moved, Save beside Edit; High and Ultra's people (24 Oct 2026)

Kobina: "you did not add a glass material to the materials. add it with changeable color, opacity etc"; "since high
and ultra are the highend graphics tiers of the game, let's ensure that only good looking assets show up ... start
with the NPCs and vehicles": delete the Honda CR-V, Toyota Prius and Hyundai i30; add a vehicle, remove one, toggle
whether one is in the game, select one or more wheels and move them; Save out of the Edit panel into a group beside View
| Edit (undo / redo as the main editor's, Save without packing, Save and pack); the close button asks to save and pack
when that is not done; "for the NPCs only sketch fab people / custom models and ones created out of them should show in
high and ultra".

- **Glass** (src/render/surfaceMaterial.ts GLASSES, `isGlass`; src/editor/ui/look): a Glass group after the 26 solids in
  the Material tab, for any surface: Glass (new: light tint, 30% opaque) and the eight tints. Its colour is the tint
  (Color tab); Advanced: Opacity (%), Reflections, Smoothness. The panel takes glass-ness from the material, not the
  surface. In the car editor a glass makes the selection a window (part Glass: see-through near on High and Ultra, the
  cabin behind), a solid on a window makes it solid (part Own colour), only the window triangles of a mixed selection.
  The pane shader already read a slot's tint and clarity (`lCoat = 0.65 * clarity`). Checked: the Corolla's rear door
  to Glass, drawn as glass.
- **Removed** (tools/models/catalogue.py remove): CR-V (2017-22), Prius (2010), i30 estate: their folders and records
  moved to models/removed-cars (removed.json; nothing deleted), out of publish.py's CARS, packed: 25 models (8 built,
  17 converted). Their edits stay in world.json (the packer reads only catalogue cars).
- **Add, remove, restore** from the viewer: + in the list's header opens a dialog (a model file dropped or chosen:
  glTF, FBX, OBJ, COLLADA, Blender, or a zip/rar of one; name, make, role, how common, author, licence, source; length
  and turn where the file is off). The dev server (tools/vite.world.ts /__cars) keeps the file in models/incoming,
  runs tools/models/catalogue.py add (convert.mjs into models/converted-full with `--lods=0,4000,1500` as the 21 Oct cars,
  publish.py's new `record`, cars.json updated in place), then the viewer packs and opens it. Remove this vehicle… (View
  and Edit, In the game) asks, moves it out (catalogue.py remove) and packs; Removed at the bottom of the list restores
  one. publish.py now keeps editor-added cars and skips removed ones. Checked end to end with a spare converted CR-V:
  converted (14,832 triangles), published, packed (26 models), shown; removed and packed (25); its files then moved to
  the scratchpad and its index entry dropped.
- **In the game** (carEdits.ts `<id>:o` 0): the simulation stops choosing it at once (weightNow 0); the packer puts an
  out car's near level in vehicles0e.bin (the editor's file, `e` 1) and marks it `off`, so the game neither makes nor
  downloads it; the card dims, "not in game". A slot packed with no weight now stays out whatever the edits say (no
  invisible cars from a weight raised on a slot with no model).
- **Wheels moved** (carEdits.ts `<id>:v`: x, y, z for FL, FR, RL, RR, the left at -z): a fourth pick, Wheel (4; its
  icon the outline with the wheels filled), or Wheels: All / FL / FR / RL / RR (Ctrl/Cmd adds, also the menu's Wheels)
  selects whole wheels and puts the Move gizmo on them (move only); a drag adds to their moves (one undo step). The
  viewer moves the wheel vertices (bit 128, axle bits, side by z) and their rings; the packer the same at the near
  level (carpack.wheel_moves) and writes each wheel's centre (`at` in the wheel record); the near programs turn and
  steer a moved wheel about its own centre (materials.ts: one texelFetch of a 4 x 32 table, `VehicleWheels.at`, for
  wheel vertices of the first two axles only). The packer keeps the copy as it came (`base`) whenever wheels are
  moved, so the viewer never moves them twice. Wheels group: Move them (the moves in cm, Back where they were), and the
  rings' sliders under Where they are found. Checked: FL dragged up (record 0.2694 m, one step, the wheel in the arch),
  undo, redo.
- **Keeping the changes** (top right, between View | Edit and the right panel): the main editor's UndoRedo (with its
  lists), Save (saveAll, no pack; "Saved" when nothing is new), Save & pack (lit when the game lacks changes). The Pack
  group left the Edit panel; the pack's lines show under the bar and can be hidden. Whether the game has the changes:
  carPack.ts `editsHash` (FNV-1a over the keys the packer reads, PACKED_KINDS p w g n m u j c o v, each value's hash
  kept by identity so a drag does not rehash 124 KB), written into vehicles.json `edits` by the editor's packs
  (/__carpack?edits=); a pack from the command line has none, and the edits when first read are taken as packed.
- **Closing** (× and Esc): with changes not saved or not packed it asks: Save and pack / Save only / Close without
  saving (or packing) / Cancel; while a pack runs it closes.
- **People on High and Ultra** (Quality.peopleBuilt, new: Low 2, Medium 4, High 0, Ultra 0; was 2/4/6/8 by lifeDetail):
  only his Sketchfab people and the variants made of them (his tee, her casual, her dress, the beach's) on High and
  Ultra. The simulation (ped.rs dress) makes no child where no built body can carry one (a child is drawn on a built
  body; the Sketchfab bodies use aChild for their faces), and a jogger whose outfit is not for running takes the first
  plain one (was variant 0, which is now the beach's bikini). Sim rebuilt (npm run wasm -- sim, 292 KB).
- Lorries, buses and okadas on High and Ultra are still the built models up close (no converted car plays those roles):
  the Add button is the way to bring better ones in.
- **Perf** (24 Oct, M3 Pro, Chromium uncapped, the dev server, 1920x1080 High; the machine shared: load average 6 to
  16, Photo Booth and a Brave window open, other sessions measuring):
  - People, street life's own cost (tools/npc/lifeprof.mjs: street life off and on in one page, 3 rounds, two pages each
    way, before = `qset=peopleBuilt:6`): kerb +2.20 / +2.80 -> +1.50 / +2.70 ms, makola +0.60 / +0.60 -> +0.70 / +0.20,
    art-people +2.50 / +2.90 -> +2.10 / +0.50. No regression; people drawn in 67 / 37 / 42 -> 56 / 21 / 30 draws; street
    life's GPU memory 109.47 -> 107.92 MB. Triangles vary with the crowd more than with the change (more of it at the
    close level with hair layers now, since everyone near is a Sketchfab person). The plain page-to-page frame A/B
    (poseprof) was unusable: draws moved by up to 100 between pages of the same build.
  - The moved wheels' centre fetch (one texelFetch per wheel vertex, axles 0 and 1, near programs): worst case, every
    sedan the 1M-triangle Accent (`car=car-hyundai-accent`), kerb and cars-zoom, the fetch switched off in the source
    between pages, A B A B: street life +5.70 / +6.00 with it, +2.40 / +5.70 without at kerb; +6.50 / +4.70 against
    +10.60 / +6.20 at cars-zoom. Not resolvable: the pages differ by 2 to 5 M triangles as the Accents come and go.
    What it adds is bounded by the near cars' wheel vertices; nothing per pixel.
  - Hidden and removed cars: no geometry made, nothing downloaded for them (vehicles0c.bin now 82.6 MB for the 17).
  - Bench flight not run (the machine was loaded; the flight sees no near street life at 150 m).
- **Note**: the test Add and Remove each saved first (packCars saves), which rewrote world.json and city-edits.json
  from the editor's state loaded minutes before: both came out as loaded (world.json's savedAt stayed 02:04, city-edits
  only its old savedAt); the one session running then was measuring. Save & pack saves the whole world edits, as the
  old Pack button did.

## The line tool's fixes; shapes and Push/Pull (24 Oct 2026)

Kobina: with Select Vertices and Edges (A) "sometime when you delete and edge or vertex with it you get following
error: TypeError: Cannot read properties of undefined (reading 'a') at SnapMarks"; the line tool: "I expect that when I
draw a line joining 2 vertices whose edges share a common vertex on the opposite side, the triangle is closed with a
face" and "when I click and drag the camera moves instead of a point getting set and a line being drawn ... it should
not move the camera"; "Add a tool group for shapes (rectangle, circle, polygon (with ctr/cmd constrain), and a
extrude/pull tool)"; then "group the shape tools, like the tools groups in the main editor tool box that show when you
long click".

- **The crash**: the hover snap kept the edge number of the model before the edit; an erase makes a model with fewer
  edges, and SnapMarks read `T.edges[hover.e].a` of the new one. A snap now carries the model it was found on (`of`);
  the marks draw only a snap of the model shown, and the line tool finds an end's edge on the snap's own model.
- **Closing triangles** (carTopo.ts connect): a line between two vertices joined to a third by edges seen (any: open,
  the editor's lines, or edges with two faces) makes the triangle a face, unless it lies over a face there already (on
  its plane within 1.5° and a millimetre and overlapping a triangle at its corners: a line across a face does not stack
  a face on it); two faces at most (an edge has two sides), then the longer loops as before over open edges and lines.
- **Press, drag, let go** with the line tool (and the shapes and Push/Pull): the press is a click and the release after
  a drag another; the camera stays (right-drag still turns it, middle-drag pans).
- **Shapes** (src/editor/carShapes.ts; Rectangle ⇧R, Circle C, Polygon N, one toolbar button with the main editor's
  long-press list above it, its face the last chosen): drawn on the plane of the face under the first click (its side
  seen), the sides along the car's axes as they lie in it; first point snaps to vertices and edges. Rectangle: two
  corners, ⌘/Ctrl a square. Circle: 24 sides (Sides in the options bar, or 32s typed). Polygon: 6 sides, ⌘/Ctrl upright
  (a side level at its foot). Measurements typed while drawing (mm, 400,200; a radius) and Enter; Backspace, Esc.
  - Wholly inside a flat face (a face the editor made, or the source's coplanar triangles that join the one clicked,
    up to 20,000) it is cut in: the face made again round it (its rim loops, holes bridged in, ear-cut) and the shape a
    face of its own, as a delete and an add of points on the face (SketchUp: a shape on a face splits it); else it stands
    on its own 0.5 mm off the plane, a plate, as the new **shape** operation.
- **Push/Pull** (P): the face under the pointer (the flat region as above), or the selection when the pointer is on it,
  moved along its normal (where the pointer's ray passes nearest the normal's line; a face square to the view by the
  pointer's rise), walls from its rim where it was to where it goes (each side one face); a face standing free (every
  rim edge open: a plate drawn) keeps a floor where it was, facing the other way (back), as does any with ⌘/Ctrl.
  Distance typed (mm, −15 pushes in). Its rim lit on hover; while pushing, the rim where it was, where it goes, posts.
- **New operation `shape` (11)**: triangles at places of their own (the car's frame), flat normals, each carrying what
  one point carries (colour, texture, part; the packer's corners and primitive); in carMesh.ts and tools/npc/carpack.py.
  Made triangles take the per-id part, material and wheel of the triangle they were made from.
- Checked (`tools/editor/vehshapes.mjs`, G-Class, the page finding a place for each): an edge erased with the pointer on
  it, no error; a line pressed, dragged, let go between two vertices round a bend, the camera unturned (2.350), the
  triangle closed (12,508 → 12,509), undone; a rectangle on a flat panel cut in (delete 2, add 10), pulled by a drag
  (walls 8, move), pushed in by a typed −15 (a 15 mm move); the Shapes group's long press lists Rectangle, Circle,
  Polygon, Circle picked; a circle on a curve standing (22 triangles); an upright hexagon (4), pulled with its floor
  (back 4, walls 12, move); all undone to where it began; the packer's apply_ops on the same edits: all 12,574 triangles
  by id, worst 0.0 mm apart. No errors. Nothing saved (world.json untouched since 16:21).
- Cost: editor only; the game draws what is packed (a shape's few triangles: a rectangle cut in 10, pulled 8 more). The
  packer's shape operation runs offline. No game code changed, so no frame measured.
- Not done: a line across several faces does not split them where it crosses (only along a face's hidden edges, as
  before); shapes do not cut curved panels (they stand on them); push/pull does not merge walls with coplanar faces
  beside them (SketchUp does).

## Marks of the faces seen only; See through behind a toggle (24 Oct 2026)

Kobina: with the Select tool's mesh on and the vertex and edge tools, "the edges and/vertices of faces behind the faces
facing camera also show which makes it difficult to edit the part that are facing the camera. let's make it such that
the only edges and/vertices that show are those facing the camera. then put the current behaviour behind a toggle."

- Why they showed: the marks were drawn a fixed step nearer in depth (6e-4 of clip depth: 10 to 30 cm at the viewer's
  distances), so the wheels' insides, a fender's inner skin and anything a hand's width behind a face passed the test,
  and nothing behind the glass was hidden.
- Now: the near level's faces are drawn once more in depth alone (the occluder: no colour, pushed back by polygon
  offset 1/1, after the car's opaque meshes so the cabin and the driver behind the glass still show), and the marks are
  pulled towards the eye by 0.15% of their distance (9 mm at 6 m): only the edges, the vertices and the editor's lines of
  the faces you see are drawn. Selected vertices and edges stay over everything.
- **See through** (X, the eye button beside Mesh, the View menu): the old way, the fixed step and no occluder.
- The triangle readout leaves the occluder out (12,510 either way on the G-Class).
- Checked (vehedit.mjs, G-Class, A and V with Mesh, X off and on): off, the wheels show their outer spokes only and the
  fenders their outer skin; on, as before. No errors.
- Cost: editor only, and only while marks show: one depth-only draw of the near level (12,508 triangles for the G-Class,
  a million for the Accent). The game is not touched.

## Close: two edges that meet made a triangle (24 Oct 2026)

Kobina: with Select Vertices and Edges (A), "if the 2 edges are selected and they share a common vertex, the context
menu after right clicking show also show a new option, `Close` which completes the triangle with the last edge and its
face".

- carTopo.ts `closeTriangle`: the face over the two edges and the edge between their far ends (one add; the editor's
  lines along it become its edges), turned as an open edge of theirs is, else facing the eye. Offered whenever exactly
  two edges are selected, greyed with the reason where it cannot be: they do not meet, the face is there already, they
  lie in a line, or it would lie over a face there. Also a Close button in the Edit panel's selection group; the help
  lists it. One undo step.
- Checked (`tools/editor/vehshapes.mjs` 7): a vertex on a bend erased (12,574 → 12,569), two rim edges that meet
  selected (Edges, ⌘-click), right-click, Close: one face (12,570); the same two again, Close greyed (closed already).
  All the earlier checks still pass; the packer the same by id (12,570, 0.0 mm). No errors. Editor only.

## The model's own materials in the Look panel; its sections collapsible (25 Oct 2026)

Kobina: "the car paint material the cars come with is not available in the materials panel. make it such that the
model's materials show up in the material panel for selection and application. this mean now the materials tab will
have three sections. they should be collapsible".

- src/editor/carSource.ts: the near level's file (public/data/v1/cars/<id>/<file>.glb) read for its first mesh's
  primitives in order, each one's material name and triangles (the JSON chunk only, by two range requests; cached by
  url). The packer merges them in that order (carpack.py read, merged), so each material's source triangle ids are
  runs. What each became in the game comes from the packed near level (VehicleStage.packedTris: each source triangle's
  part and mean colour): a material's commonest part and its colour; materials drawn alike are one look (every paint
  one, every glass one; otherwise a part and a colour within 12/255).
- Names: the model's, without what every name shares ("_2017_Toyota_Voxy_GR-S_", "W222 - ") and exporters' tails
  ("__native_UV_glTF__binding_..", ".001"); a name that says nothing ("Material.004", "Color_D05", "Index_0_1") or is
  another's too shows what the game made of it, part and colour ("Chrome, grey", "Tail lamp, red"); paint is "Car
  paint", glass "Glass". The tip has the part, the triangles and the file's names.
- Picked (VehiclesLibrary pickModel): the selection's own triangles go back to as the model has them (no look, part as
  packed); others take its part and its look as a slot of their own (named "<name> (the model's)"), except paint and
  glass, which take the part alone: the car's own colour in the traffic, a window. Lit: the look the selection is,
  untouched, or a slot made from it, or the paint or glass part with no look of its own.
- LookPanel: a generic `own` list (label, items) shown first; Materials and Glass after; each section folds by its
  heading (caret, count), remembered (localStorage accra.look.folded).
- Checked (a scratch script, G-Class and Audi Q7): sections The model's 12 / Materials 26 / Glass 9; the G-Class's
  "Car paint, Chrome grey, Rubber black, Chrome white, Plastic black, ... Glass, Tail lamp dark red, Head lamp black";
  the Q7's "Black plastic, Chrome, Car paint, Sits leather, Wheel rubber, Glass, ..."; a chrome triangle's own look lit;
  Materials folded (no tiles) and opened; Car paint on the chrome triangle: its part 1, no look of its own, Car paint
  lit; undone. No errors. Editor only.
