# Police vehicles and motorbikes session

## Status and handoff (keep this section current)

Last updated 7 Nov 2026. **Live** in public/data/v1 (cars catalogue and npc vehicles pack; generated, not in git) and
**committed** on Kobina's word (the commit that adds this worklog: this session's files and hunks only, the sim's wasm
built from that commit's sources; the other sessions' hunks in quality.ts, ATTRIBUTION.md, world.json, graph.rs and
ped.rs stay in the working tree). The live pack before this session is kept in `models/police-backup/live-before`
(npc/vehicles*, cars/cars.json): copy those back to undo.

**Police personnel come later** (Kobina, 7 Nov 2026: "in future we'll add police personnel"). Until then the police
cars are driven by the street's ordinary drivers (src/npc/driver.ts) and the police motorbike carries the okada's
rider in a police uniform's colours (navy shirt, dark trousers, white helmet: blender/npc/riders.py). When police people
are made, they take the driver's seat of the four police models (`police: 1` in vehicles.json marks them) and the
motorbike's rider (parts 16-19 of lp-police-motorbike) can be dropped for one of them.

## What Kobina asked (7 Nov 2026)

Police vehicles: one saloon, a pickup, a motorbike, an armoured car; light bars on the saloon and the pickup; POLICE
lettering as in his photos (Ghana Police Service vehicles) and the crest he attached; one colour always: dark blue with
white lettering for the cars, white with dark blue lettering for the motorbike.
1. The pickup: the one the traffic has (lp-generic-pickup, Comrade1280's).
2. The saloon: the car in `models/ARCADE Update - UVP 8.4` (its bikes not used).
3. From `models/UPDATE (September 2021)_ ARCADE Ultimate Pack`: the police motorbike, the armoured car, and civilian
   motorbikes (delivery bikes among them): the ones in his attachments 4 to 8 (a yellow delivery bike, a white and red
   scooter, a grey standard bike with an orange seat, a light blue armoured car, a green dirt bike numbered 28).
Notes: low poly, so the wheels need the treatment the other picks had; maybe scaling; the treatment the older vehicles
had; police colours fixed.

## What was built

| id | from | role, weight | near / middle triangles (game's near after carlod) |
|---|---|---|---|
| lp-police-saloon | UVP 8.4 car_01 (a BMW M4-like coupé, 4.79 m) | sedan 0.15, never a taxi (`:x` 0 in world.json) | 7,844 (6,012) / 2,736 |
| lp-police-pickup | lp-generic-pickup's export, copied | pickup 0.25 | 10,644 (8,643) / 3,866 |
| lp-police-armoured | Ultimate Pack car_03 (the armoured truck, 5.3 m) | suv 0.05 | 7,710 (6,600) / 3,336 |
| lp-police-motorbike | Ultimate Pack car_08 (the standard bike; see the dirt bike below) | moto 0.12 | 5,846 / 2,664 |
| lp-moto-standard | Ultimate Pack car_08 | moto 0.8 | 5,558 / 2,394 |
| lp-moto-scooter | Ultimate Pack car_06 | moto 0.4 | 4,970 / 1,792 |
| lp-moto-delivery | Ultimate Pack car_07 (its box takes the paint too) | moto 0.5 | 6,008 / 2,502 |

The okada (the built moto) stays in the traffic beside the new motorbikes: assets.ts no longer hides a role's built
model for the motorbikes (`filled` leaves moto out), so about two motorbikes in three are the new ones.

**The green dirt bike (attachment 8) is not in the Ultimate Pack capture.** The capture holds nine vehicles in five colour
rows: a taxi, a police Crown Victoria, a sedan, the armoured truck, and five bikes (a cruiser, a sport bike, the
scooter, the delivery bike, the standard bike). Its textures have no "28" decal. The police motorbike is the standard
bike until he captures the dirt bike; then it is a pick of its own in picks.json and the same id.

### The pipeline (how to rebuild)

1. Split the captures (done; kept in `models/arcade-split/{arcade,uvp}/pack.blend`, git-ignored):
   `Blender -b --factory-startup -P tools/models/lowpoly/capture.py -- "models/UPDATE (September 2021)_ ARCADE Ultimate Pack" <out> "<that dir>/Vehicles_Color_1_Tex.png" 1 Z 0.3,1.2`
   and for UVP 8.4: `... "models/ARCADE Update - UVP 8.4" <out> "<dir>/ColorVar1_Texture.png" 0.01 Y 0.3,1.2`.
   capture.py gained the up axis (the Ultimate Pack's is Z) and the smallest vehicle's size (bikes are 0.7 m wide).
   The Ultimate Pack stands its vehicles turned 60 degrees: picks.json `front` [-0.5, -0.866] (their noses point to 240).
2. Export: `Blender -b --factory-startup -P tools/models/lowpoly/export.py -- tools/models/lowpoly/picks.json arcade models models/arcade-split models/lowpoly-export`
   (and `uvp`). The police pickup's export is `lp-generic-pickup.glb` copied (the passenger pack's GLB is no longer in
   models/new low poly set). export.py's new options are in picks.json's `_`.
3. Convert: `node tools/models/lowpoly/convert_picks.mjs lp-police-saloon ...` (every new pick has `turn` 360: the
   converter guessed the saloon's front from its mirrors and turned it round).
4. Riders: `Blender -b --factory-startup --python blender/npc/riders.py` -> public/data/v1/npc/src/riders.npz.
5. Pack: `cd pipeline && uv run python ../tools/models/lowpoly/stage.py [--live]` (staged: models/lowpoly-stage, served
   by accra-lowpoly-new on :5206 after `sh tools/models/lowpoly/farm.sh`).

### How each thing works

- **Colour variants of the Ultimate Pack.** Its textures (ColorVar1-5) are greyscale; the colours in his screenshots were
  the Sketchfab viewer's tints. ColorVar2 is white wherever there is paint, so it is the paint mask (`paint_min` 199:
  every channel 0xc7 up). The saloon's body is three greys (`paint_min` 112) and its windows three dark greys
  (`glass_rgb`), its roof stays black (`glass_up` keeps the roof off the glass).
- **Police livery (tools/npc/police.py, hooked into carpack.pack).** Paint and taxi wings become part 25 POLICE_PAINT
  (materials.ts: the paint's finish, the vertex's own colour, not the street's). Light bar lenses are part 20 SIREN:
  the armoured car's own (red and blue lamp lenses high up), and a bar made for the saloon and the pickup (red on the
  driver's side, a clear middle, blue; 72 triangles). materials.ts flashes them on SIREN_SHARE 0.35 of police vehicles
  (by the record's colour word), red and blue by turns, twice each, about 1.1 cycles a second; lit as lamps (glow 7, 10
  at night). The rest show glossy dark red and blue lenses.
- **Decals.** Cells in the vehicles' atlas (the free corner x < 512, y < 384): POLICE white on the navy, the crest on the
  navy edged in white, then both on the motorbike's white with navy lettering (Arial Bold, the macOS system font). A
  decal is a 12 x 3 (the crest 6 x 6) grid of quads laid 4 mm off the body by rays along the face's inward normal; its
  vertices carry the atlas coordinate (near level) and the cell's colours blurred to the grid (middle level, Medium).
  The cell's background is `texel_of(paint)`: the sRGB texel the GPU decodes to the square of the paint's vertex colour,
  as the shader makes it, so no patch shows round the letters. A corner whose ray meets glass, a lamp, a mirror or the
  cabin first is off (its quads dropped); handles and seam strips under 3.5 cm let it pass under them. Each decal vertex
  takes the panel (door) its ray hit, so lettering swings with the door. carlod.mjs holds every vertex with an atlas
  place, so the 5 mm reduction does not slide letters; the middle level takes the decals as they are.
- **Motorbikes.** Lamps at any height (a bike's headlamp is at its bars); tyres found by colour beyond 45% of the wheel
  (a scooter's deep tyre) and lathed round across the middle (carpack.bike_tyres, 28 sides); wheel track 0 so the front
  wheel steers about the fork's line; the okada's plate (A_MOTO) behind, under the tail lamp, no car plates; middle level
  at 2 cm; carlod leaves moto-role models as packed. Riders: blender/npc/riders.py, the okada's rider() re-posed onto
  each bike's hip, grip and ankle (measured from the bikes: BIKES table) with two-bone reach for arms and legs; parts
  16-19 as the okada's, so the game's riderless index and thrown rider work as they do for the okada. A shirt the model
  has white takes the street's colour as before; a police rider's navy shirt stays (materials.ts).
- **Panels.** panels.json: the pickup's outlines copied; the saloon (door, bonnet, boot, bumpers) and the armoured car
  (door, bonnet) drawn from their side views. The armoured car's driver's sill is high: carpack gave it steps.
- **Slots.** 43 models > 40: N_MODEL 48 (wasm/accra-sim lib.rs, out.rs H_EVENT 404 -> 452, src/npc/layout.ts). The sim
  was rebuilt (`npm run wasm -- sim`); the build also took in another session's 04:22 edit to accra-sim/src/game.rs and
  examples/streetcheck.rs, which compiled.
- **Quality.** `lifePolice` and `lifeMotos` (true on all four presets): off = those models' weights 0, nothing of theirs
  made or drawn. On Low the street draws the roles' far models only, so neither shows there.
- **Editor.** vehiclePreview.ts PARTS: Police paint (25), Light bar lens (20, a lamp in the parts explorer).

### Pictures

Blender renders of the live pack's own near levels (vehicles0c.bin with the atlas): the scratch tool packrender.py
(this session's scratchpad; rebuild from this description: read a model's lods[0] from vehicles.json, 24-byte vertices,
texture where the atlas coordinate is set, else the vertex colour). Seen in the game on :5206 (police pickup at the
National Theatre kerb, police motorbike beside it). Sheet: models/police-backup/police-vehicles.png (not in git).

## Perf

```
Perf: police vehicles and ARCADE motorbikes (Quality.lifePolice, lifeMotos)
Scales with: vehicles of these models in view (a draw a model a level, as every converted car); the street's caps per preset
Frame, before -> after: NOT MEASURED. The Browser pane ran at 1.5 fps (the machine was loaded: Firefox, Brave, Spotlight
  indexing; load average 4.2), and Playwright is off the table, so no frame time was taken.
Triangles a vehicle (game's near / middle): police 6,012-8,643 / 2,736-3,866 (the pick average is about 25,000 near);
  motorbikes with riders 4,970-6,008 / 1,792-2,664 against the okada's 4,152 / 1,281 (riders 1,272 / 440)
Draws: +1 near (+1 windows for the police cars on High/Ultra) and +1 middle per new model with a vehicle in view; worst
  case all seven in view +17
Shader: one branch more in the vehicle vertex program (the siren part), none per pixel; per-model uniform arrays 40 -> 48
  (vehicle vertex program on Medium about 192 vectors of the 256 a weak phone has)
Download: vehicles.bin 4.06 -> 4.68 MB (Medium up), vehicles0g.bin 14.42 -> 15.85 MB (High/Ultra), atlas 64 -> 79 kB
Per preset: Low on (far models only: no cost), Medium on (middle levels), High/Ultra on
Bench flight: not run (Playwright)
Not measured: the frame on any preset; phones' uniform limits
```

## Open

1. The dirt bike for the police motorbike: capture it from the Sketchfab viewer (it is not in the Ultimate Pack's
   capture), then it replaces car_08 as lp-police-motorbike's source (decal places and rider points change).
2. The frame cost, on a quiet machine with the pane in view: same-page A/B by hiding the new slots' groups (the session
   left `__ab` in no file: port jamprof's variant loop to javascript_tool, groups `g.off` for the seven slots).
3. The game's driving of the new motorbikes (the player on them, ride.rs seat/grips) was not tried.
4. Police people (above).
