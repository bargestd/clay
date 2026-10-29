# Low-poly cars session

## Status and handoff (keep this section current; Kobina may finish this from another account)

Last updated 28 Oct 2026, 04:25. Nothing is committed: every change below is in the working tree of the shared
checkout (other sessions have uncommitted work in the same files; stage only these).

**Done (Phase 1, live in public/data/v1):**
- 23 of Kobina's 24 picks are in the traffic (list and ids: tools/models/lowpoly/picks.json; his picks also in the
  picker artifact's store, https://claude.ai/artifact/QhBKiT8a5RCxq1vADmoBc8, doc `picks/kobina`). The BMW M3 G80
  (bmw-00) is held: it was captured with its doors open, and Phase 2's hinges are what shut them.
- The 14 old downloaded cars are out of the catalogue (moved to models/removed-cars, `tools/models/catalogue.py
  restore <id>` brings one back); the G-wagon and the Cybertruck stay.
- Sim model slots 32 -> 40: wasm/accra-sim/src/lib.rs N_MODEL, out.rs H_EVENT 404, src/npc/layout.ts N_MODEL and
  H.event; src/wasm/sim rebuilt (`npm run wasm -- sim`).
- Lamp chrome archived: src/core/quality.ts lifeLamps High/Ultra 2 -> 1 (bowls off; code kept; ?qset=lifeLamps:2).
- New cars get number plates where the editor set none: tools/npc/carpack.py default_plates (twin of the editor's
  defaultPlates), for ids starting `lp-`; packed live and seen (a Ghanaian plate on the pickup's front bumper).
- Credits: ATTRIBUTION.md "Street vehicles from Sketchfab"; src/editor/ui/Credits.tsx.
- Measured (below, "Phase 1 numbers"): High -0.66 ms at the busiest junction, Ultra no change within noise.

**Files of this session** (stage only these when committing): tools/models/lowpoly/* (capture.py, render.py,
overview.py, sheet.py, export.py, picks.json, convert_picks.mjs, stage.py, farm.sh), tools/vite.lowpoly.config.ts,
.claude/launch.json (the two accra-lowpoly entries), tools/npc/carpack.py (OVERRIDES for the liveried picks,
default_plates), tools/npc/jamprof.mjs (N_MODEL from layout.ts), wasm/accra-sim/src/lib.rs + out.rs (N_MODEL,
H_EVENT lines only: both files carry other sessions' uncommitted work), src/wasm/sim/*, src/npc/layout.ts (the two
lines), src/core/quality.ts (lifeLamps lines), src/editor/ui/Credits.tsx, ATTRIBUTION.md, this worklog; for the taxis: src/npc/assets.ts (taxiStandIn lines),
wasm/accra-sim/src/veh.rs and park.rs (the `if taxi { kind }` lines only), tools/models/lowpoly/taxicheck.mjs,
public/edits/world.json (the nine `lp-...:x` keys; the file has other sessions' uncommitted edits).
Data (not in git): public/data/v1/cars, public/data/v1/npc/vehicles*, models/lowpoly-*, models/removed-cars.
TRAP: .gitignore's `models/` also matches tools/models/, so `git add -f tools/models/lowpoly/...` when committing
(the converter's files there were force-added the same way).

**How to rebuild** (from the repo root):
1. `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/models/lowpoly/capture.py --
   "models/new low poly set/LOW POLY 22 SEDAN  PACK" <split>/sedan` (likewise SUV, HATCHBACK; BMW with
   `"<pack>/none.png" 1`): the capture packs split into pack.blend files. (Done; the split dir was the session's
   scratchpad, so redo it if export.py is to run again.)
2. `Blender -b --factory-startup -P tools/models/lowpoly/export.py -- tools/models/lowpoly/picks.json <pack>
   "models/new low poly set" <split> models/lowpoly-export` for each pack (sedan suv hatch passenger mini6 mini7 civil
   ural), then `node tools/models/lowpoly/convert_picks.mjs --jobs=4`.
3. `cd pipeline && uv run python ../tools/models/lowpoly/stage.py --live` (catalogue + pack into public/data/v1; about
   15 s). Without --live it stages into models/lowpoly-stage; then `sh tools/models/lowpoly/farm.sh` and the
   `accra-lowpoly-new` dev server (:5206) serves it. `accra-lowpoly-old` (:5205) serves the old 16 cars rebuilt in
   models/lowpoly-old, for A/B.
4. Measure: `node tools/npc/jamprof.mjs --url=http://127.0.0.1:5206/ --q=high --variants=now,none --rounds=3`
   against :5205, alternating (old, new, old, new).

**Next, in order:**
1. (done: plates packed.) Check every pick's plates sit on its bumper (trucks' bumpers are higher than the 42 cm
   default; move them in the car editor, which saves `<id>:n`).
2. (done 04:25, Kobina: "set the sports and luxury picks to never be taxis, and leave taxis to the built sedan and
   hatch until I pick ordinary cars".) public/edits/world.json settings.cars `<id>:x` 0 for the eight sedan/hatch
   picks and the held BMW G80 (inserted as text: a JSON rewrite reformats the file's floats). With no taxi weight
   above zero the sim used to make a taxi of any sedan or hatch; now it is the built saloon or hatchback
   (wasm/accra-sim veh.rs spawn_at and park.rs: `if taxi { kind }`; src/npc/assets.ts makes those two models,
   `taxiStandIn`, though the picks take their place in the rest of the traffic). Checked with
   tools/models/lowpoly/taxicheck.mjs: 106 taxis seen, all built sedan/hatch; no pick a taxi. When ordinary cars are
   picked, their default taxi weight (their weight) makes them the taxis again.
3. Fix: the rubbish truck's and the Ural's wheels do not turn (three axles: carpack.find_wheels returns nothing
   unless the tyres fall in exactly two groups along x; the part byte's axle bits 32/64 hold 0..3 and uAxle is a vec4
   a model, so a third axle fits the format; check materials.ts's use of uAxle, assets.ts's axle table, the editor's
   wheel moves (axles 0-1 only, uWheelAt) and the game's tyres before allowing three); the
   ambulance has no cabin (no driver); the Sprinters' and the Ural's headlamps are not found (no HEAD part).
4. Phase 2 (doors, bonnet, boot, bumpers, door glass), then Phase 3 (round wheels): plan below ("Build plan"). The
   vertex format has no spare bits in the part byte (wheels use 32/64/128): the panel id needs the near vertex's
   atlas coordinate (converted cars mark materials there as uv = (1, slot)) or a wider vertex.
5. Bench: High run (docs/perf/2026-10-28-lowpoly-cars-high.json): gate FAILED as before (p50 10.39 / 7, p99 26.19 /
   8.3, worst 99.7, 27 frames over 33 ms, 7.85 M tris max / 6). The last High bench on record (22 Oct, flags7) read
   p50 9.0, p99 19.4, 3 frames over 33 ms, 123 programs (now 133), but six days of other sessions' work lie between:
   not a before. A same-build pair (old vehicles vs new) on the flight is still to do: build once, serve dist with
   public/data/v1/npc/vehicles* swapped to models/lowpoly-old/v1/npc and back. Ultra not benched.

## 28 Oct 2026: the new set, pictured for picking

Kobina's ask: the downloaded cars in the traffic cost too much to draw. Remove them all except the G-wagon
(mercedes-benz-g-class-w263) and the Cybertruck (tesla-cybertruck), and use low-poly cars from
`models/new low poly set` instead. He picks which ones. Every picked car keeps what the cars have now (plates,
lights, customisation) and gains doors, bonnet and boot that open, bumpers that can fall off (where the model has
them), and door glass that winds up and down. The lamp chrome shader (reflector bowls, LAMP_FRAG) is to be
archived, not deleted. Later he added that the models' wheels are faceted: they get replaced with smooth round ones
after the other changes.

Picker page (his ticks save to its store, doc `picks/kobina`: `{ids, note, count, at}`):
https://claude.ai/artifact/QhBKiT8a5RCxq1vADmoBc8. Read with ArtifactData `get` collection `picks`, doc `kobina`.

### What the set holds (101 vehicles, 8 sources)

| Source | Vehicles | Triangles | Licence | Parts |
|---|---|---|---|---|
| LOW POLY 22 SEDAN PACK (OBJ capture) | 36 (22 + tuned versions) | 13.6k-30k | none found | body one shell; side glass, seats, dash, wheels separate |
| LOW POLY 9 SUV PACK (OBJ capture) | 10 (Range Rover twice) | 18.9k-27k | none found | as the sedans |
| generic_passenger_car_pack.glb | 10 | 6k-8k | CC BY 4.0, Comrade1280 | body + glass/optics materials; wheels separate |
| low_poly_vehicle_mini_pack_6.glb | 8 (4 cars x 2 paints) | 6.4k-12.3k | Sketchfab Standard, Vladek | body, glass, trim, 4 wheels separate |
| low_poly_vehicle_mini_pack_7.glb | 25 Sprinter variants | 5.5k-14.5k | CC BY 4.0, Vladek | body (glass in it), wheels separate |
| generic_civil_service_vehicles_pack.glb | 10 | 6k-12.7k | CC BY 4.0, Comrade1280 | body with wheels in it; glass, lights, decals separate |
| Mid Poly BMW G80 M3 With Interior (OBJ capture) | 1 | 34.7k | none found | separate doors (captured with one open), interior, no paint textures |
| 350z (Blender, sub-d) | 1 | 1.86M applied | none found | not low poly |

The game's cars now, near level after the 5 mm reduction: 7.7k (Cybertruck) to 258k (Accent), median about 18k.
The zips hold the same models as the GLBs (FBX + textures); the folders are their unpacked copies.

### The OBJ captures

`model_N.obj` with no .mtl: raw draw calls, batched across several cars per file, many files duplicated (repeated
passes), triangle strips with degenerate joins, centimetres (BMW: metres). `tools/models/lowpoly/capture.py` puts
them back into one object per vehicle: dedupes batches by vertex count + box, welds at 0.2 mm, drops degenerates,
finds pieces from the short triangles only (edges <= 0.8 m), clusters pieces by overlapping ground boxes, then gives
each long triangle to the vehicle whose box holds it (strip joins otherwise bridge neighbouring cars with slivers).
Paint is a palette texture (`car_texture.png`); the six `LP_Veh_Sedan_NN_Texture_*.png` liveries share its layout
but which car uses which is unknown, so some sedan panels render dark grey. Capture lengths read about 12% long
(Silvia S15 5.36 m against 4.45 m real): scale each car to its real length.

### Tools (tools/models/lowpoly)

- `capture.py`: `Blender -b --factory-startup -P capture.py -- <pack dir> <out dir> [texture] [scale=0.01]`
  writes `pack.blend` (car_00...) and `cars.json`. BMW needs `none.png 1`.
- `render.py`: `Blender -b <pack.blend> -P render.py -- <out> <prefix>` or `--factory-startup ... <out> <prefix>
  <file.glb|.blend> [-y|out|in]`. Front and rear three-quarter Workbench pictures plus `<prefix>.json`. The civil
  and passenger GLBs are laid out in a ring: civil faces `out`, passenger faces `in`.
- `overview.py`, `sheet.py`: layout picture of a scene; contact sheet of pictures.

### Next

1. Read his picks; settle where each sits (role: sedan, hatch, SUV, pickup, trotro, taxi, police...).
2. Ask where the two capture packs and the BMW came from before they ship (no licence).
3. Load perf-gate before any game change. Then: cut doors/bonnet/boot/bumpers out of the shells with hinges,
   split door glass per window, new round wheels, plates/lights/customisation onto the new models, the old
   downloaded cars out (G-wagon and Cybertruck stay), the lamp chrome shader archived behind its Quality field.

## 28 Oct 2026, later: his first 20 picks, two more packs

Picks (store `picks/kobina`, also pasted by him): sedan-11 C63 Coupé, sedan-14 GT86, sedan-23 M3 E46, suv-00
Cayenne, suv-01 G63, suv-02 Urus, suv-05 Escalade (2015+), suv-08 Range Rover Sport, passenger-05 Pickup, mini6-03
BMW 4 Series G22, mini6-05 DB11, mini7-01 ambulance, mini7-02 panel van, mini7-11 police van with grille guard,
mini7-17 minibus, mini7-24 police minibus, civil-02 fire engine, civil-03 rubbish truck, civil-09 flatbed tow truck,
bmw-00 M3 G80. Nine of them (sedans, SUVs, BMW) are viewer captures with no licence.

Added to the picker (version 2): LOW POLY HATCHBACK PACK (capture, 5 cars: hatch-00 AMG A45, -01 Focus RS 2009, -02
Mini JCW, -03 WRX STI hatch, -04 Golf GTI Mk7; 19.6k-22.7k tris) and Ural Truck Diorama Low Poly by thcyrax
(Sketchfab download, CC BY; ural-00, 30.3k tris without the diorama's trees and ground; reads 9.3 m, real 7.4 m).
render.py now takes an .fbx (scenery over 9.5 m left out, textures found beside source/).

Where the downloads came from (macOS kMDItemWhereFroms): every zip and GLB says sketchfab.com except the 350Z
(turbosquid.com). The Sketchfab Download button gives source/ + textures/ folders (civil, passenger, mini 7, Ural);
the sedan, SUV, hatchback and BMW zips are model_N.obj viewer captures instead, so no licence came with them.

## 28 Oct 2026: picks final (24), licence risk accepted

Final picks (store `picks/kobina` version 29, matches his pasted list): the first 20 plus hatch-01 Focus RS,
hatch-02 Mini JCW, hatch-04 Golf GTI Mk7, ural-00 Ural-4320. Kobina, on the captured packs: "Use the captured
models as they are; this is a personal project and I accept the licence risk." Credit the CC BY ones anyway
(Comrade1280: passenger-05, civil-02/03/09; Vladek: mini7-*; thcyrax: ural-00).

For the build: 24 picks + G-wagon + Cybertruck + the 8 built role models = 34 models, past the sim's
`N_MODEL = 32` (wasm/accra-sim/src/lib.rs, layout.ts): raise it (per-model arrays only) or drop built roles.

## Build plan (28 Oct 2026)

Kobina: "Plan first and build." Three phases; each lands only with its before/after numbers (perf-gate).

### Phase 1: the 24 cars in, the old downloads out

1. Each pick exported as one GLB (tools/models/lowpoly/export.py): one vehicle, materials named for what they are
   (paint, glass, lamps, tyres) so carpack's guesses hold. Converted as the catalogue's cars are (convert.mjs
   `--lods=0,4000,1500`, `--length=` the real car's length, `--turn=` so it faces +x).
2. The sim's model slots raised 32 -> 40 (wasm/accra-sim lib.rs N_MODEL, out.rs H_EVENT, src/npc/layout.ts): 8
   built role models + G-wagon + Cybertruck + 24 picks = 34. Per-model uniform arrays grow by a quarter.
3. Packed into a staging folder first (catalogue + npc pack), served by its own dev server, so the game and the other
   sessions keep the old cars until the numbers and pictures are in.
4. Measured: the same build, old cars against new, at the jam pose (tools/npc/jamprof.mjs) and on street, High and
   Ultra, interleaved page loads (A, B, A). Pictures at 4, 9 and 20 m.
5. Then live: tools/models/catalogue.py remove for the 14 old downloads (moved to models/removed-cars, not
   deleted), the 24 added, one live pack.
6. Lamp chrome archived: Quality.lifeLamps 0 on every preset (no bowl or reflector code compiled; `?qset=lifeLamps:2`
   still shows it; the code stays). Its saving measured with the rest.

Costs to watch: triangles at the near level (old 7.7k-258k per car, new 5.5k-35k before the 5 mm reduction);
draw calls, one per model per level with vehicles in it, so more kinds of car can mean a few more draws at a
junction; download (vehicles0c/0g.bin).

### Phase 2: doors, bonnet, boot, bumpers, door glass

- Each model's panels marked per vertex (door FL/FR/RL/RR, bonnet, boot, bumper front/rear, door glass x4): a first
  guess from the geometry (the shell's panel seams, the separate side-window pieces the captures have), corrected
  with the car editor's part brush as a new "Panels" pick.
- The packer cuts each panel free, closes what it opened (a door jamb and an inner skin in the body colour), and
  writes each panel's hinge (axis, limits) to a per-model table, like the materials' table.
- Drawn in the vertex shader: a panel's vertices turned about its hinge by a per-instance angle, door glass slid
  down by a per-instance amount, a fallen bumper not drawn. The state rides in the vehicle record; a vehicle with
  everything shut pays one branch per vertex.
- In ?game=1 the physics (wasm/accra-phys) decides: doors open when someone gets in or out, a bumper hit hard falls
  off as a loose body (the debris path the game already has). Done with the game session, whose files these are.
- A Quality field (lifePanels): Low draws panels shut and drops a fallen bumper without a loose piece; the gameplay
  (what fell, what opened) is the same on every preset.

### Phase 3: round wheels

- One wheel made once (a lathed tyre and rim, smooth normals, a few hundred triangles), fitted by the packer to each
  model's measured wheel radius and width in place of the model's faceted wheels; it spins as wheels do now.

## 28 Oct 2026: Phase 1 built and live

- 23 picks in the traffic (the BMW M3 G80 held: it was captured with its doors open; Phase 2 shuts them). The 14
  downloaded cars other than the G-wagon and the Cybertruck moved out with catalogue.py remove (models/removed-cars).
- Tools, in order: `tools/models/lowpoly/capture.py` (split; one material a batch now), `export.py` (picks.json ->
  models/lowpoly-export/<id>.glb: front +x, flat colours, paint/glass/lamps named), `convert_picks.mjs` (convert.mjs a
  car into models/lowpoly-converted/<id>; `turn: 360` in picks.json pins the facing where the mirror guess fails, the
  flatbed), `stage.py` (catalogue + pack into models/lowpoly-stage, or `--live`), `farm.sh` (a public folder of links
  with staged vehicles). carpack OVERRIDES: the seven liveried picks keep their colours.
- The capture packs' batches: sedan glass model_42, tails 24/45, signals 23; SUV glass 14, tails 8/13, signals 9/10;
  hatch glass 10/22, tail 9, signals 4/7; other untextured batches are interior trim.
- Sim model slots 32 -> 40 (lib.rs N_MODEL, out.rs H_EVENT 404, layout.ts), sim wasm rebuilt (only those two files had
  changed since its last build). jamprof reads N_MODEL from layout.ts now.
- Quality.lifeLamps: High and Ultra 2 -> 1 (the reflector bowls archived; ?qset=lifeLamps:2 shows them).
- Dev servers: accra-lowpoly-old :5205 (models/lowpoly-old: the old 16 rebuilt from models/removed-cars, for A/B),
  accra-lowpoly-new :5206 (the staged new set, same as live).
- Credits: ATTRIBUTION.md "Street vehicles from Sketchfab", src/editor/ui/Credits.tsx.

Open after Phase 1: no number plates on the new cars (none modelled; the car editor's plates, or automatic ones);
the rubbish truck's and the Ural's wheels do not turn (three axles: carpack finds two); the ambulance has no cabin, so
no driver; the Sprinters' and the Ural's headlamps were not found (part HEAD empty); the luxury picks become taxis by
default (taxi weight = their weight) and the taxi wings cut across their large triangles.

### Phase 1 numbers (28 Oct 2026)

Perf: the low-poly picks in place of the downloaded cars
Scales with: vehicles at the near level (Quality.traffic cap and the near range per preset); one draw per model per
level that has vehicles in view
Frame (uncapped interval, median of 3 x 240 frames, M3 Pro, Chromium, 1920 x 1080, jamprof: the busiest junction
near 2123,-6134, camera 9 m off, street life frozen; old = :5205, new = :5206, same build, run old/new/old/new; the
spot moves a little between runs because the traffic differs):
  High, all vehicles drawn: old 9.92, 10.36, 10.92 (median 10.36) -> new 9.70, 9.54, 9.70, 9.93 (median 9.70): -0.66
  High, what the near converted cars cost ("now" minus "none"): old +0.68, +0.94, +1.02 -> new +0.25, +0.31, +0.44, +0.70
  Ultra, all drawn: old 18.69, 19.52 -> new 19.26, 19.66: no change beyond the run-to-run spread (about 0.5 ms)
Triangles in frame: High old 5.2-6.3 M -> new 5.05-5.09 M; Ultra old 6.1-6.3 M -> new 5.2-5.8 M. Draws: High old
487-621 -> new 500-506; Ultra old 563-592 -> new 532-580.
Data: the game's near level of the converted cars (vehicles0g.bin) 806,096 -> 310,513 triangles over 16 -> 25 cars
(about 50k -> 12k a car), 35.2 -> 11.9 MB; the editor's source (vehicles0c.bin) 81 -> 14 MB.
Per preset: all four draw the same models; Low and Medium never fetch the near level (lifeDetail < 2), so they gain
only the smaller middle level files. lifeLamps 2 -> 1 on High/Ultra: the bowls measured at most +0.1 ms by the looks
session (23 Oct), not measured again here (below one pair's resolution).
Model slots 40: per-model uniform arrays in the vehicles' vertex programs grow by a quarter (uAxle, uWheel, uBox,
uCabin, uSeat, uHalf, uRole, uPaintFin): about 9 vectors a model, ~290 -> ~360 vertex uniform vectors. Fine on this
machine (1024); WebGL2's floor is 256, which the 32 already passed.
Bench flight (High): gate failed, p50 10.39, p99 26.19, worst 99.7 ms; no same-build before (see handoff step 5).
Not measured: other hardware; Low and Medium; night (headlights on the new cars).
