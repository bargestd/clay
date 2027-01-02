# Low-poly cars session

## Status and handoff (keep this section current; Kobina may finish this from another account)

Last updated 29 Oct 2026. Phase 1 is committed (1991f2d, in the 29 Oct sweep of every session's work); the 29 Oct
fixes below ("29 Oct 2026: phase 1's faults") and phase 2 ("29 Oct 2026: phase 2") are live and in the working tree,
uncommitted: tools/models/lowpoly/export.py, picks.json, doorcheck.mjs (new), tools/npc/carpack.py, pack_models.py,
panels.json (new), jamprof.mjs, src/core/quality.ts (lifePanels), src/npc/{assets,materials,life,layout,driver,
headlights}.ts, src/game/{draw,game,shared}.ts and src/workers/game.worker.ts (the game session's files: the door and
knock lines only), .claude/launch.json (accra-lowpoly-live), this worklog; data in public/data/v1 (not in git).
public/edits/world.json shows changes that are not this session's: leave it to its owner.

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
(.gitignore's `models/` used to match tools/models/ too; it is `/models/` since 29 Oct, so a plain `git add` works.)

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
3. (done 29 Oct: "29 Oct 2026: phase 1's faults" below.) Three-axle wheels turn, the ambulance has its cabin, the
   Sprinters and the Ural have headlamps; found on the way and fixed: the Ural drawn black, every car's wheel centre
   1-2.5 cm low, the fire engine's and the ambulance's red bodywork lit as tail lamps. Still open: small reddish lamps
   at the front of the civil trucks and the Ural read as tail lamps (lit red on braking, 0.01-0.05 m2 each); the
   capture packs' signal_lamp batches become head/tail lamps, never turn signals (TURN is the editor's only). The
  editor's wheels (`<id>:w`, carpack.wheels_at) and wheel moves (`<id>:v`) know two axles: setting a three-axle
  truck's wheels in the editor would leave its middle axle still.
4. (done 29 Oct, live: "29 Oct 2026: phase 2" below.) Doors, bonnet, boot, bumpers and door glass on all 23 picks;
   the game swings the driver's door and drops knocked bumper halves. Its open items are listed there (loose bumpers,
   bonnet/boot/windows in the game, the editor's Panels pick, the G80). Next: Phase 3 (round wheels).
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

### Phase 2 plan in detail (29 Oct 2026, from reading the code and the models)

What the models give: the shells are decimated triangles with almost no panel seams as edges (sides drawn from the
packer's own mesh, every pick); the captures have inner door cards (TRIM 0.2-0.3 m inside the skin), the GLB packs
mostly none. So panels are not found, they are drawn: an outline per panel per model, cut by the packer.

- **Where a panel is said** (tools/npc/panels.json, per car id): a polygon in the side view (x, y) and a range across
  (z), and a hinge kind: door (front edge, vertical), sliding door, barn door (outer edge), bonnet (rear edge), boot lid
  (front edge), tailgate (top edge), bumper. Doors mirrored to both sides unless one is named. Checked by pictures
  of every pick with its panels coloured, and corrected there.
- **The cut** (carpack.py): every triangle in a panel's box split along the outline's edges and the range's ends
  (planes across the projection), so the panel's triangles stand apart; the seam's vertices come in pairs (one the
  body's, one the panel's: the panel is in the vertex split's key). Bumpers also cut at z = 0 (a half can hang).
  Wheels, the cabin's seats and dash never join a panel.
- **The vertex says which**, in the part byte's bits 32 and 64, free on every vertex that is not a wheel's (bit 128):
  1 door, 2 lid, 3 bumper. No format change, no bytes: every reader takes the part as `& 31` and the wheel as 128
  (materials.ts, assets.ts, headlights.ts, reflectors.ts, draw.ts, damage.rs, carMesh.ts, vehiclePreview.ts), and
  carlod.mjs already keeps a seam wherever the byte differs. Which door of four, which lid, which bumper half: from the
  vertex's side (z) and end (x against the model's door split, or 0). Door glass is a door's GLASS: it winds down by
  closing onto the door's belt line (no glass pokes out of the door below).
- **Hinges**: a table per model in vehicles.json (`panels`: per slot of 12 its pivot, axis, full angle, belt, slide),
  as a small float texture beside uWheelAt (37 texels x 40 models).
- **The state of each vehicle**: most vehicles have none. A vehicle with something open carries a panel slot (1-16)
  in its record's flags-and-kind float (flags + 8 x kind + 512 x slot: exact in a float to 2^24, the kind still
  `mod 64`), and slot s's state (doors 4, windows 4, lids 4, bumpers 4: 16 floats, four texels) sits in row 0 of the
  record texture after the horns (float 448: the snapshot's header row has 588 floats free there; the game's own record
  texture has row 0 empty). The street's simulation writes slot 0 (nobody gets in or out of a parked car yet: the street
  mind's work); the game writes one slot per game vehicle (src/game/draw.ts).
- **The shader**: on the near level of the converted cars, in the body's, the windows' and the shadow's programs: if
  the vehicle has a slot and the vertex a panel, one texel of state, and where it is open two of hinge, a turn about
  the hinge (or a slide, or the glass closing onto its belt, or a bumper half dropped, or gone: its vertices onto one
  point). A vehicle with none pays a compare per vertex, uniform across the instance.
- **The game** (?game=1): the driver's door opens and shuts as the player gets in or out (the door sound is already
  there: sound.ts); a hard hit at an end drops that bumper half, then the bumper (gone, its loose piece the debris
  path's: a second phase of this, with the game session's files).
- **Quality.lifePanels**: 0 Low, Medium (they never draw the near level); 1 High, Ultra; 2 a check (every near vehicle
  with all its panels open, for pictures and the worst case). The gameplay is the same on every preset.
- **Costs to measure**: triangles added by the cuts (expected a few hundred a car), the near level's bytes, the per
  vertex compare with everything shut (the jam pose), and the worst case (lifePanels 2, every panel open).

### Phase 3: round wheels

- One wheel made once (a lathed tyre and rim, smooth normals, a few hundred triangles), fitted by the packer to each
  model's measured wheel radius and width in place of the model's faceted wheels; it spins as wheels do now.

### Plan, 29 Oct 2026 (Kobina: "yes. and also add: tyre grooves, appropriately; a refinement pass for the doors and
### parts; explore the parts in the vehicles editor modal (open the openable parts, view selected parts only etc.)")

1. **Round tyres** (carpack.py): each wheel's own tyre (its RUBBER triangles, the ring outside 0.72 of the radius) out,
   a lathed tyre in, fitted to what it replaced (outer and inner radius, inner and outer face, per axle and side): 36
   segments, a rounded profile (bead, sidewall bulge, shoulders, tread), smooth normals, about 500 triangles a tyre.
   The model's own rims stay (their design is the car's). carlod.mjs keeps the tyres' vertices (its 5 mm would take a
   36-gon back to about 18 sides). The middle level keeps its wheels (beyond 42 m).
2. **Tread grooves** (materials.ts, near level, tyres only): drawn per pixel on the tread band, not modelled: lateral
   grooves staggered across circumferential ones, their pitch scaled to the tyre (a lorry's chunkier), the pattern in the
   wheel's own frame so it turns with it, faded where a groove is under a pixel or the wheel spins fast (as the spokes
   blur). A few dozen instructions on tyre pixels; nothing elsewhere.
3. **Parts in the vehicles editor** (src/editor: vehiclePreview.ts, ui/VehiclesLibrary.tsx): in View, a Parts group:
   each door, window, bonnet, boot and bumper half the car has, opened by a slider (the game's own program, the panel
   state in the viewer's record texture), Open all / Shut all; Show only: doors, bonnet, boot, bumpers, body, glass,
   wheels, lamps, cabin (an index of the chosen triangles, made when the choice changes). View shows the near level as
   packed (cut), Edit the uncut copy: the packer writes one (`base`) for every car with panels, since the editor edits
   by the source's triangles and the cut reorders them.
4. **Refinement pass**: every pick looked at opened, in the editor and in the game: outlines (the 4 Series' and DB11's
   roof strip, door gaps, what a bonnet or tailgate takes), hinge angles, the Sprinters' sliding door's path; and the
   parts still wrong (the reddish front lamps lit as tail lamps; the capture packs' signal lamps never turn signals).
5. Measured as before (jamprof on one page, the cuts' and tyres' triangles, the download), live after the pictures.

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

## 29 Oct 2026: phase 1's faults

What the handoff listed (three-axle wheels, the ambulance's cabin, the Sprinters' and the Ural's headlamps), and what
turned up looking at them. Each found from the packed data, not guessed: the scratch checks printed, per car, the
wheels' vertices against their centre and the parts' areas and places (stage.py's area shares diffed before and after
every change; only the cars named below moved).

- **Three axles** (rubbish truck, Ural): carpack.find_wheels takes two to four groups of tyres now. The axles go in
  the wheel record front, rearmost, then the ones between (rubbish truck [2.56, -1.94, -0.88], Ural [2.43, -2.47,
  -1.09]), so whatever reads the first two as front and rear (the game's physics and tyre marks, game.worker.ts; the
  editor's wheel record and moves) has the whole wheelbase; the shader already turned axle slots 2 and 3 (uAxle.z/w).
  The game had no wheels for these two before (its defaults: axles at +/-1.3 m, radius 0.31); it has their own now.
  Tyres up to 1.3 m across (the Ural's are 1.25).
- **The Ural's front wheels** were modelled steered 27 degrees (the diorama): export.py turns the objects picks.json
  `straighten` names (Cylinder.028, .029) back straight about their own upright, so they turn about their axle.
- **Every car's wheel centre was 1-2.5 cm low** (the record's radius is also the height the wheels turn about, and it
  was the mean of every round piece on the ground, rims and sidewall rings with the tyre): it is each axle's largest
  tyre's centre now, and on all 25 cars the turning vertices span exactly r either side of it (before, they wobbled
  by the difference). Radii rose 0.001-0.025 m.
- **The Ural was drawn black**: its FBX brings vertex colours (COLOR_0, COLOR_1) through export.py into the GLB, the
  converter then reads every material as the same (base colour linked to the colours) and merged 26 into 3, the first
  one's colour (0.005 grey) for all. export.py drops colour attributes now; 26 materials stay 26, the near file 1495 ->
  1040 kB. No other pick carried vertex colours (all 23 checked).
- **Sprinter headlamps and windows**: mini pack 7's lamps and windows are palette cells, and the headlamps' white is
  the white vans' paint white once quantised (so the panel van's lamps were painted). picks.json `head_uv` (0.970,
  0.010; front half: the same cell at the back is the reversing lamps), `tail_uv` (0.826, 0.930; back half) and
  `glass_uv` (0.992, 0.7815, the 0x383838 the window rule found on the other vans) mark them in export.py.
- **The ambulance**: its windows were never glass. Its body is taller (2.70 m with the light bar), so export.py's
  window rule (the darkest colour with a fair share of the band 0.6-0.88 of the height) looked above the cab windows
  and took the red livery stripe instead: drawn as dark glass, its front end lit as headlamps. With `glass_uv` the
  rule does not run on it, the stripe is red again, the cab windows are glass (2.3 -> 4.9 m2 of glass, the stripe out
  and the windows in), and the cabin is found (driver, cabin light).
- **Lenses that were windows**: carpack's lens test (see-through, at an end, under 62% of the height) also took the
  ambulance's rear door windows (lit red as tail lamps) and the rubbish truck's windscreen foot (lit as headlamps): a
  see-through lens must now be below the side windows' foot and in a piece under 0.3 m2. The rubbish truck's
  headlamps are its real ones by the grille (0.08 m2, 0.82-0.89 m up).
- **Red bodywork as tail lamps**: "red at the back is a tail lamp whatever it is made of" lit 5 m2 of the fire
  engine and the ambulance's stripe on braking. Not on a car that keeps its livery now (carpack OVERRIDES paint False):
  their lamps are named, or marked as above. Fire engine tail 0.034 -> 0.001 of its area, ambulance 0.031 -> 0.003.
- **Mini pack 6** (BMW 4 Series, DB11) re-exported: the phase 1 export had dark reds where the source has teal accents
  (by the mirrors, round the grille: rendered from the source's own textures); today's export has the teal. Cause not
  found (no change of export.py's colour reading since; Blender unchanged since 15 Sep).

Tools: scratch checks only (not kept). The A/B servers: accra-lowpoly-live :5207 serves `public` (what is live),
accra-lowpoly-new :5206 the staged set (farm.sh).

Live 29 Oct (`stage.py --live`; public/data/v1/npc matches what was measured, file for file).

```
Perf: phase 1's faults fixed (wheel records, parts, the Ural's materials, the Sprinters' lamps and glass)
Scales with: nothing new: the same vehicles, triangles and draws; a third axle's wheel vertices take the wheel branch
  the shader already had (two rare trucks)
Frame (uncapped interval, p50 median of 3 x 240 frames a run, M3 Pro, Chromium, 1920 x 1080, High, jamprof at the
busiest junction near 2140,-6066, camera 9 m off, street life frozen; live = :5207 serving public, staged = :5206,
same build; runs live/staged x2 then staged/live x2; machine load rose 4.2 -> 6.6 during them):
  all drawn:            live 8.27 8.33 8.47 8.58 (median 8.40) -> staged 8.63 8.58 8.32 8.67 (median 8.61)
  near converted none:  live 8.18 8.20 8.08 8.31 (median 8.19) -> staged 8.38 8.39 8.21 8.31 (median 8.35)
  near cars' own cost (all - none): live +0.20 -> staged +0.22 (median)
  The offset is the same with the near cars hidden (where nothing changed is drawn up close) and follows the order
  (staged second: +0.3; staged first: 8.50 vs 8.53): within the spread, not the change.
Draws / triangles at the spot: the same per set of cars (494-501 draws, 4.37-4.50 M with the converted near).
Data: vehicles0g.bin 11.95 -> 12.02 MB (+71 kB: the Ural's 26 colours split vertices its 3 merged materials shared),
  vehicles0c.bin +64 kB, vehicles.bin +11 kB; the Ural's converted near file 1495 -> 1040 kB.
Per preset: all four draw the same models; Low and Medium never fetch the near files.
Bench flight: not run (no change to what the flight draws beyond the above).
Not measured: Ultra; night (the new headlamps); a pose with the Ural or the rubbish truck near (none at the spot);
  other hardware.
```

## 29 Oct 2026: phase 2, doors, bonnet, boot, bumpers, door glass

Built to the plan above ("Phase 2 plan in detail"); live 29 Oct (`stage.py --live`: public/data/v1/npc matches the
staged set file for file), uncommitted.

- **Outlines**: tools/npc/panels.json, all 23 picks: door (front doors), door2 (rear doors; the Sprinters' sliding
  door, right side only, `hinge: slide`), bonnet, boot (boot lid hinged at its front; tailgate `top`; the pickup's and
  the Ural's bed gates `bottom`; the Sprinters' barn doors `outer`; the G63's side-hung back door `right`; the rubbish
  truck's hopper `top` at `deg` 55), bumper, bumper2. Each is a polygon in the side view in the packer's own frame (x
  forwards, y up, footprint centred), read off grid pictures (the scratch grid.py: the packer's mesh over a 10 cm grid,
  from the side, top and back) and checked by tinted cut pictures of every pick from both sides. The trucks have no
  bonnet (cab-overs) or boot except where said; the fire engine's lockers and the rubbish truck's rear bumper are left.
- **The cut** (carpack.py cut_panels, `_cut`): every triangle of the shell (pieces with paint, over 1 m2, glass) and of
  any piece reaching out of the outline, split along the outline's edges (each edge's plane only near the edge) and,
  for lids, at |z| = w, for bumpers at z = 0; pieces of their own wholly inside (door cards, handles, mirrors) go with
  a door whole. A door's depth: 0.3 m inside its skin (where most of what faces its side inside the outline is, by
  area). A door takes its side glass however far it leans in; a bonnet and a boot lid never take glass, a tailgate its
  window. The panel is in the vertex split's key, so seam vertices come in pairs; checked: no triangle of the game's
  near level joins two panels (scratch mixed.mjs). Not in the editor's own copy (`base`).
- **Ids** (PANEL_IDS): 1 door, 2 door2, 3 bonnet, 5 boot, 6 bumper, 7 bumper2, in the part byte's bits 32/64 with the
  occlusion byte's lowest bit above them (4 skipped: a panel's part bits are never 00, so carlod.mjs keeps every seam
  as it keeps a part's). pack_models.put writes them (`pan`).
- **Hinges**: carpack.hinges -> vehicles.json `panels` (12 slots: front doors, rear doors, bonnet, boot, front bumper,
  rear bumper, each left then right: kind, pivot, angle, axis, the door's belt, slide) -> src/npc/assets.ts setPanels,
  a 36 x 40 float texture.
- **The shader** (materials.ts panelGlsl, near level's body and windows): slot from the record's flags float
  (`floor(y / 512)`), state from row 0 at PANEL_AT (layout.ts), a turn about the hinge (Rodrigues), a slide (out
  7 cm, then back), a window closed onto its door's belt, a bumper's half dropped (or, at 2, its vertices on one point).
  Every reader of the kind takes it `mod 64` now (materials.ts x2, driver.ts x2, headlights.ts).
- **Double-sided where it opens**: the game's vehicles' materials (life.ts vehKit) and the check draw both faces, so an
  open door, bonnet or boot shows its inside in the body's colour and the far side closes the cabin from within; the
  street's hundreds keep one face.
- **Quality.lifePanels**: 0 Low/Medium (no code; they never draw the near level), 1 High/Ultra, 2 the check (every near
  vehicle with everything open: `?qset=lifePanels:2`).
- **The game** (src/game: the game session's files, small changes): the worker posts `door` on getting in or out
  (EV_ENTER/EV_LEAVE) and `knock` on a hit of 4 m/s and more (game.worker.ts events); draw.ts swings the driver's door
  (front left) open and shut over 0.8 s (in) or 1.25 s (out), and drops the knocked end's bumper half (dv 3 to 9
  m/s: 0 to 1, 9 and more: gone), kept while the vehicle is the game's; a slot in the flags while anything is not
  shut. Checked with tools/models/lowpoly/doorcheck.mjs (a taken C63: flags 80 -> 592, door 1 at 0.45 s, 0 at 1.65 s,
  its front right bumper half 2) and pictured (docs/screens/citylife/lowpoly/panels-wip, not in git).

Open:
- The 4 Series' and the DB11's frameless doors carry a thin strip of the roof's edge (their outlines' tops a few cm
  high).
- A bumper that comes off is gone, not a loose piece (the debris path: with the game session); nothing in the game
  opens a bonnet or boot or winds a window yet (the state is there: texels 1 and 2 of a slot); the door's sound
  (sound.ts: 0.15 s after getting in, 0.6 s after out) is not timed to the drawn door (shut at 0.8 s and 1.25 s).
- The street's simulation never opens anything (slot 0): people getting in and out of parked cars is the street mind's.
- The middle level has no cuts: a vehicle beyond the near level (42 m High, 65 m Ultra) shows everything shut.
- The editor's viewer does not show panels and has no Panels pick yet; outlines are edited in panels.json.
- The BMW G80 is still held (its captured doors open: shutting them is a turn of its door objects on export).

Tools: tools/models/lowpoly/doorcheck.mjs (the game's door and knock on a taken car, read back and pictured);
tools/npc/jamprof.mjs variants `poff`, `pon`, `pall` with `--extra=&panelab=1` (src/npc/life.ts panelAb: the near
programs without the panels' code, with it, with every panel open, swapped on one page). Scratch only (rebuild from
here if needed): grid pictures (the packer's mesh over a 10 cm grid from the side, top or back, panels tinted) for
authoring and checking outlines; an offline opener (the shader's turn in numpy over the packed near level).

```
Perf: phase 2, panels (doors, bonnet, boot, bumpers, door glass)
Scales with: the converted cars' near-level vertices in view (a compare each, the same for the whole instance); where
  a vehicle has a panel slot (the game's, at most 16) a texel and a turn on its panels' vertices
Frame (uncapped interval, p50 median of 6 x 240 frames, M3 Pro, Chromium, 1920 x 1080, High, jamprof at the busiest
junction near 2140,-6066: M3 E46, G63, 2 Range Rovers, Mini, 2 Sprinter minibuses within 20 m; street life frozen;
machine load 3 to 6.5):
  the panels' code with everything shut, same page (poff -> pon): 8.32 -> 8.35, 8.31 -> 8.34 (+0.03, two page loads)
  every near car with every panel open, both faces, same page (pon -> pall): 8.31 -> 8.34 (+0.03)
  the cuts' triangles (live data :5207 -> staged :5206, page loads in turn, the near cars' own cost "now" - "none"):
    +0.26 -> +0.26, +0.18 -> +0.31: within the page-to-page spread (0.4 ms between loads of one setting)
Draws: unchanged (613 to 616 at the spot). Triangles: the converted cars' near level 311,825 -> 324,836 (+4.2%; 1.8 to
  10.3% a car)
  the game (?game=1, tools/gameprof.mjs on :5207, lifePanels 0 -> 1: its vehicles drawn on both faces with the panels'
    code; 3 rounds, page loads in turn, Makola): standing p50 8.56 -> 8.59, p99 15.09 -> 14.58; driving 8 s p50 8.83 ->
    8.86 (median of rounds; the first page's drive 9.41 paid its first uses); the game's update 0.03 ms either way
Main thread: src/game/draw.ts 16 floats a game vehicle a frame, nothing allocated. Worker: two small messages on a door or
  a knock.
Download: vehicles0g.bin 12.02 -> 12.66 MB (+0.64); vehicles0c.bin (the editor's, not fetched by the game) 14.19 ->
  15.74 MB; vehicles.json the hinge tables (12 rows of 11 numbers a car)
Per preset: Low 0, Medium 0 (no code; neither draws the near level), High 1, Ultra 1; 2 a check
Bench flight: not run (the street's drawing changes by the near level's 4% more triangles and a compare a vertex)
Not measured: Ultra; night; other hardware; a game car's door or bumper open in the game's frame (the check's worst
  case, every near car open, stands for it)
```

## 29 Oct 2026, later: round tyres, their tread, parts in the editor, a refinement pass

Kobina: "yes [phase 3]. and also add: tyre grooves, appropriately; a refinement pass for the doors and parts; I want to
be able to explore the parts in the vehicles editor modal (open the openable parts, view selected parts only etc.)".

- **Round tyres** (carpack.py round_tyres, the picks only): each wheel's own tyre (its RUBBER triangles) out, a lathed
  tyre in, fitted per axle and side to what it replaced (outer and inner radius about the wheel's centre, inner and
  outer face; 99.5th and 1st percentiles): 28 segments (a 2.1 mm chord on a 0.34 m tyre), 8 profile points (bead,
  sidewall bulge, rounded shoulders, a flat tread), smooth normals, 392 triangles a tyre. A dark grey, the tread a little
  greyer than the sidewalls (sRGB 38 to 50; the old tyres were 26, too black for a groove to show). The model's own
  rims stay. carlod.mjs locks the tyres' vertices (its 5 mm would take 28 sides back to about 18). The G-wagon's and the
  Cybertruck's own tyres are kept (modelled, and not faceted). The middle level keeps its wheels.
- **The tread** (materials.ts TREAD_FRAG, Quality.lifeTread: High and Ultra): per pixel on the tread band (radius over
  0.955 of the wheel's): two grooves round the tyre each side of the middle, blocks across it staggered side to side
  and slanted; pitch 0.085 of the radius (0.11 on a lorry's, its blocks further apart); the place is the wheel's own
  frame before it turns, so the pattern turns with the wheel; each groove fades out before it is under a pixel, the
  ones across as the wheel spins (8 to 25 rad/s). It shows on the built and the kept cars' tyres too (they are RUBBER).
- **Parts in the vehicles editor** (src/editor/vehiclePreview.ts, ui/VehiclesLibrary.tsx): View's right panel has a
  Parts group: a slider for each door, window, bonnet, boot (the vans' two rear doors apart) and bumper half the car has,
  Front/Rear bumper off, Open all, Shut all, and Show only (Doors, Bonnet, Boot, Bumpers, Body, Glass, Wheels, Lamps,
  Cabin: any together; Everything); Edit's right-click View menu has Selection only. The viewer draws with the game's
  programs, the panels' state in its record texture (now 256 texels: PANEL_AT), both faces while anything is open;
  Show only and Selection only are an index of their own over the level's vertices, rewritten in place. The packer now
  writes an uncut copy (`base`, vehicles0e.bin 0.77 -> 14 MB, the editor's file) for every car with panels: the editor
  edits by the source's triangles, which the cut reorders; Edit shows that copy, View the level as packed (cut, round
  tyres), so View is what the game draws and Edit what is edited (changes not packed yet show in Edit).
  tools/models/lowpoly/partsheet.mjs pictures every pick opened in the editor from both sides (or `--only=Doors`).
- **Refinement**: every pick looked at opened from both sides in the editor (the sheet: docs/screens/citylife/lowpoly/
  parts, not in git). The 4 Series' and DB11's door tops lowered 3 cm. A red lens at the front was lit as a tail lamp
  (the trucks' small reddish lamps): it is a turn signal now, and so are the lamps named as signals (the capture packs'
  signal_lamp batches): 0.01 to 0.06 m2 of indicators on every pick but the Sprinters (theirs are palette cells, not
  named: open). The editor fetched the packed copy only for a car shown first (a car loaded earlier never got it):
  fixed (loadPacked).

Open: the 4 Series and the DB11 keep a thin line along the door's top when it is open (the wound-down glass seen edge
on, and a few triangles a few cm past the outline); the Sprinters' amber indicators; the fire engine's cab doors are
small (above the front wheel, as on the model); the editor's Show only draws glass as the body's dark glass (one
program for what is shown).

Live 29 Oct evening (`stage.py --live`, public/data/v1/npc the staged set file for file), uncommitted. Files: carpack.py
(round_tyres, the indicators, `base` for panel cars), carlod.mjs (tyres locked), panels.json, src/npc/materials.ts
(TREAD_FRAG, `treads`), life.ts (lifeTread, the switch's no-tread program), src/core/quality.ts (lifeTread),
src/editor/vehiclePreview.ts and ui/VehiclesLibrary.tsx (the looks session's files: the Parts group, Selection only,
the packed copy), tools/npc/jamprof.mjs (`ptread0`), vehshots.mjs (all 32 converted slots), tools/models/lowpoly/
partsheet.mjs (new).

```
Perf: round tyres, their tread, the indicators (and the editor's parts explorer, which the game does not run)
Scales with: the near level's tyres in view (392 triangles a tyre; the tread's few dozen operations on tyre pixels,
  four gradients on a near vehicle's other pixels)
Frame (uncapped interval, p50 median of 6 x 240 frames (same page) or 5 (page loads), M3 Pro, Chromium, 1920 x 1080,
High, jamprof at the busiest junction near 2140,-6066: M3 E46, G63, 2 Range Rovers, Mini, 2 Sprinter minibuses;
street life frozen; machine load 2 to 4.2):
  the tread, same page (ptread0 -> pon): 8.26 -> 8.34 (+0.08); a second page's run is not used (its scene changed
    between variants: 5.39 -> 4.38 M triangles)
  the panels' code with everything shut, same page (poff -> pon): 8.29 -> 8.34 (+0.05)
  the new data (live :5207 -> staged :5206, page loads in turn; the near cars' own cost, "now" - "none"):
    +0.16 -> +0.28, +0.22 -> +0.28; the whole frame 8.41 -> 8.34, 8.31 -> 8.13 (no slower: page-to-page spread)
Triangles: the converted cars' near level 324,836 -> 334,277 (+2.9%: the tyres; the Ural -30%, its tyres were dense;
  the Sprinters +13 to +23%, theirs were 96 triangles each). Draws: unchanged.
Download: vehicles0g.bin 12.66 -> 12.37 MB; vehicles0e.bin (the editor's) 0.77 -> 14 MB, never fetched by the game.
Per preset: Low, Medium: nothing (no near level; lifeTread false); High, Ultra: the tyres and the tread.
Bench flight: not run.
Not measured: Ultra; night; other hardware. Each cost is within about 0.1 ms of the noise: small, not nothing.
```

## 29 Oct 2026, night: panels marked by hand in the vehicles editor

Kobina: "I like the doors and parts set up. problem is that for most of them you cut out the parts (doors, trunks,
bonnets, bumpers) in the wrong places. is there a way I can demarcate which polygons make up a part (in a way like we
do for the paint and lights)? if not can we do it I can edit them". There was not (outlines in panels.json only).

Plan:
- **Marks** per source triangle, as the wheels' (`<id>:j`): `<id>:b` in the world edits' cars, runs of a panel id
  (1 front doors, 2 rear doors (a van's sliding door), 3 bonnet, 5 boot, 6 front bumper, 7 rear bumper; 0 body, no
  panel; 255 as packed). The side is the triangle's own (z), as in the game.
- **The packer**: a car with marks is not cut along its outlines: its panels are its marks, and where it has none the
  outlines' guess on whole triangles (a triangle in an outline by its middle) — what the editor shows. Panels marked
  that have no outline get the usual hinge for their kind (panels.json still names a panel's hinge where it is
  other). The editor's uncut copy carries the outlines' guess in its vertices, so the editor can show it.
- **The editor**: the Paint Part brush's choice gets the panels (body included) as a group of their own; the
  selection's panel gets a Panel section (as Wheel's); the View menu a Panels view (the car coloured by panel); Erase
  takes painted panels back to as packed. Where a seam has no edge, the Line tool splits the faces first.

Then Kobina: "can you incorporate your design with the outlines as well?" (asked which way: "Also edit the outlines"),
and "when the doors are cut there's usually space between the outer door panel and the inner plastic lining panel, we
need to be able to seal it". Built:

- **The packer** (carpack.py): the outlines still cut; the marks (`<id>:b`, edited_panels) then set every piece the cut
  made of a marked triangle; a car's outlines are panels.json's with the editor's redrawn ones over them (`<id>:l`,
  JSON of panels.json's shape, a panel null where taken away: panel_specs); a panel marked with no outline gets its
  kind's usual hinge. The editor's uncut copy carries the outlines' guess on whole triangles in its vertices.
  vehicles.json now carries each car's panels.json outlines (`outlines`) for the editor.
- **Seals** (carpack.py seal_panels): along each panel's seam with the body, a strip from the skin inwards as deep as
  the panel is (a door's from its skin to its lining by default, 8 cm where it has none; a lid's and a bumper's none
  unless its outline says `seal`), on the panel and the same on the body (the opening's jamb); the seam walked as
  chains, each run straight within 8 mm one segment, the strip's vertices shared along it; the face beside it gives
  the colour and part (glass's edge as trim). +5.7% triangles on the near level (334,251 -> 353,262), vehicles0g.bin
  12.37 -> 13.15 MB.
- **The editor** (src/editor/carPanels.ts new; vehiclePreview.ts, ui/VehiclesLibrary.tsx; carEdits.ts the two keys):
  - Edit's Panels view (View menu): the car coloured by panel (front doors red, rear doors amber, bonnet blue, boot
    green, bumpers purple and pink, body grey), as the packer will make it: the outlines' guess (worked out here from
    the outlines as they are now) under the marks; the outlines drawn over the side the camera is on.
  - Marks: the Paint Part brush's choice has a Panels group (the six and Body); with one chosen it marks, and Erase
    takes the marks back to as packed; a selection has a Panel section (the six, Body, As packed).
  - Panel Outline tool (K): the chosen panel's outline with its points: drag one, click its edge for a new one, Delete
    takes the one in hand away; its Outline group (right): the panel, its hinge (a lid at its front, a tailgate at its
    top, drops down, two doors, one door hung left or right, a van's sliding door), the sides a door is on, a lid's
    half width, the seal (doors: to its lining, or cm), how far it opens (its hinge's usual angle until moved,
    carPanels.ts usualDeg; none for a sliding door), As packed, Remove, New outline.
  Checked by script (tools/editor/vehedit.mjs on :5206): a door point dragged writes `<id>:l`; a piece marked Bonnet
  writes `<id>:b` and shows blue at once. Save & pack makes them the game's.

Live 29 Oct night (stage.py --live, public/data/v1/npc the staged set file for file); committed 30 Oct.
Perf: the seals' frame cost is not measured: the machine was loaded (another session compiling Rust and wasm, load 5
-> 34; frames 12.5 to 14 ms against 8.3 earlier), so the pair taken is not used. By their triangles (+5.7% on the near
cars, whose own cost was 0.2 to 0.3 ms) the expectation is about 0.015 ms; to be measured on a quiet machine. The
editor's parts are the editor's only (the shipped build has no editor).

## 30 Oct 2026: the near/middle swap, and the taxis

Kobina: "the swap should be imperceptible but sadly it is, because even at a fairly close distance, the middle one still
shows before changing the near after getting closer." Then, mid-turn: "I see vehicles designated far only in close
proximity. why?"

**The swap.** The sim (wasm/accra-sim out.rs) puts a converted car at the near level within 42 m (High; 65 Ultra; a
parked car within 30), the middle level beyond, with no fade. Photographed at 41 and 43 m (the game's 62 degrees, 1080p;
scratch swapcheck.mjs: a car in frozen traffic, the level the sim gave it read from the snapshot), the middle level was
not the same car: it was the converted LOD2 (1,500 triangles, convert_picks --lods=0,4000,1500) coloured per vertex
from the nearest near triangle, so a Sprinter's windows were white, a Focus lost its lamps and went dark, a Mini lost its
stripes and roof colour, the pickup its grille, and the wheels were blobs. The distance was not the fault: that model
would show at any distance where a car is 40 pixels long.

Tried first, in the page (meshoptimizer on the near group, swapped live): reducing the near level by a triangle budget
or an error stalls at 11-14k on most picks (19k near): every vertex where two parts meet held, and seams (normals,
colours) everywhere. Across the seams (Permissive), with only the vertices where two parts meet held and the cabin left
out, it goes to about 5k at 3 cm, 4k at 5 cm, 3.5k at 8 cm, and at 41 m all three look as the near level does
(lamps, stripes, windows, wheels).

Built:
- **The middle level is the near one reduced** (tools/npc/carpack.py middle_level, MID_ERR 5 cm: about a pixel of
  1080p at 42 m, a third at 65): the near level as packed (its parts, colours, editor materials, round tyres, plates,
  wheels) without the cabin (TRIM and the packer's seats and dash: this level's glass is closed) and without the panels'
  seals (seen only with a panel open; they are the cut mesh's last triangles, cut_panels now says how many), reduced by
  tools/npc/midlod.mjs (meshoptimizer, ErrorAbsolute + Permissive, the vertices where two parts or a wheel meet held,
  colour weighted over the normal). Its wheels are the near level's, with the near level's wheel record.
- **The middle level's wheels turn on High and Ultra too** (src/npc/life.ts midWheels; Quality.lifeWheels' comment):
  they turned only on the nearest level a preset had, so a moving car's wheels stopped at the swap.
- Middle level triangles: 39,907 -> 99,206 over the 25 converted cars (1,500 each -> 1,800 to 6,700; Sprinters about
  2,000, cars 3,000-5,400, trucks 5,800-6,700). vehicles.bin (middle and far levels, fetched on Medium, High, Ultra):
  1.70 -> 3.80 MB. The near level unchanged (vehicles0g.bin 13.15 -> 13.16 MB: the wings' cuts).
- Pictures (scratch after-sheet.png): at 43 m each car's middle level now reads as its near one at 41 m.

**Far only, close.** The library's "far only" are the built models whose role a pick fills; but the taxis were the built
saloon and hatchback (28 Oct: "leave taxis to the built sedan and hatch until I pick ordinary cars"), drawn at every
distance. Read from the snapshot at the junction: 5 built hatch taxis near and middle, nothing else of the far only
models (the built motorbike is drawn near: it has no pick, and is labelled "built"). Asked: the taxis are to be the
Golf, the Focus and the Mini. public/edits/world.json settings.cars `<id>:x`: 0 -> 0.5 (Focus, Mini) and 1 (Golf), as
the editor's Taxi switch writes (its weight, at least 0.5), as text. taxicheck.mjs: 146 taxis seen, Golf 59, Mini 57,
Focus 30, no built saloon or hatchback in traffic at all.
- **Their wings cut straight** (carpack.py cut_wings, sedan and hatch roles only): a wing was whole triangles (the
  Golf's rear one a ragged patch); the paint is now split along the wing's lines (a quarter of the length from either
  end, the belt) first, and each piece is a wing or paint by where it is (86-200 triangles a car). Facing is judged by
  the corners' normals, not the face's: the Focus's wings had thin upward-facing fold triangles across them, left as
  paint stripes.

vehshots.mjs puts --out under docs/screens/citylife even when it is absolute: give it a relative path climbing out
(seven ../ to /), or the pictures land in the repo.

Live 30 Oct (models/lowpoly-stage, then stage.py --live; the live npc folder checked identical to the staged one).

```
Perf: the converted cars' middle level made of their near one, its wheels turning
Scales with: converted cars at the middle level (High 42-170 m, Ultra 65-260 m, Medium 0-110 m; Low none), capped by
  Quality.traffic (220 / 380 / 600)
Frame (uncapped interval, scratch midprof.mjs, median of 4 rounds x 240 frames, M3 Pro, Chromium, 1920x1080, High):
  60 m from jamprof's busiest junction, life frozen, 15-19 converted cars at the middle level:
  one new / old pair: within the noise (machine load 5-12 from other sessions, frames 15-18 ms, not 8)
  the middle groups drawn 8 times over (indices repeated): +0.53, +0.58, +0.41 ms per 8 -> +0.05 to 0.07 ms a frame
  (an upper bound, from a loaded machine)
Draws: unchanged (one a model and level). Triangles: middle level 1,500 -> 1,800-6,700 a car (39,907 -> 99,206 in all)
Main thread: none. Worker: none (the sim's levels are unchanged)
Download: vehicles.bin 1.70 -> 3.80 MB on Medium, High, Ultra, fetched after flyable (street life loads after the world)
Per preset: low unchanged (far models only); medium, high, ultra the new middle level, its wheels turning
Bench flight: not run (the flight is aerial: no car at the middle level is near enough to matter)
Not measured: Medium, Ultra, a quiet machine, other hardware
```

## 30 Oct 2026, afternoon: open doors' insides (done from the game session)

The player now gets into the driver's seat by Mixamo's clips, so a driver's door stands wide open for a few seconds each
time (docs/worklog/game-session.md, "Getting in and out by Mixamo's clips"). Its inside drew as black blocks with a
saw-tooth lower edge and a long fin over the window, on every converted car with doors.

Found (a probe on carpack.cut_panels per car, and the near level as the game draws it decoded and drawn by depth):

| Cause | Where | Now |
|---|---|---|
| The seal strip went one depth all round: the door's "skin to lining" on the whole (0.28 m on the C63, the cap 0.3), straight in from every point of the seam. Round the window frame, where the door is only a frame round its glass, that is a fin 0.28 m wide; under the sill, where the skin tucks in, it reached 0.55 m into the cabin: 1.77 m2 of the C63's door more than 0.25 m in was seal | `seal_panels` | each point of a door's seam is sealed as deep as the door's own inside (its faces towards the cabin) is behind it within 10 cm across, at most the old depth; 5 cm (a frame) where there is none (`_seal_depths`). An outline's own `seal` is still one depth |
| A door took a cut triangle of the body by its middle alone: a large triangle of a cabin piece (a Range Rover's, 0.18 m2) went with the door and stood out of it as a spike | `cut_panels` | every corner inside the door's outline and depth too, give or take 2 cm (`_near_inside`); glass as before. No door skin is left on the body by it (checked on eight cars: 0 triangles) |

The inside is still dark on most cars: their door cards are the models' own dark trim (BMW M3 and Escalade 0.7-0.8 m2 at
32, 32, 32); the C63's door has hardly any card, and shows its paint's back (the game's cars draw a panel's both faces).

Over the 23 converted cars (scratch doorcompare.py, the game's near level): a door's area more than 0.25 m inside its
paint 66.0 -> 19.6 m2 (what is left is mostly the thick SUV doors' real cards); near level 334,582 -> 333,067 triangles
(-0.45%), vehicles0g.bin 13.15 -> 13.09 MB, vehicles0c.bin 16.17 -> 16.12 MB; hinges' pivots moved 1-3 mm (measured on
the door's vertices, seals included); middle levels a few vertices. Live (stage.py into models/lowpoly-stage, then its
vehicle files copied into public/data/v1/npc; the set before is in the game session's scratchpad). Pictures before and
after, the same door at the same angle in the foot playground (the player getting out, paused with the door wide): C63,
BMW M3, Escalade, Golf, Urus, GT86 clean.

Then the Range Rover Sport's door card (Kobina: "Fix it here"): a zigzag of red and white when it opened. Three causes, all
the model's whole inside being its paint's material (white in the source: the paint's colour stands for the body's):

| Cause | Where | Now |
|---|---|---|
| The cabin's box (from the windows, which lean in) has its side at the windows' width less 6 cm: it ran through the door card (|z| 0.57-0.69 against 0.67), so the card's triangles were cabin trim and paint by turns | `classify` | a face turned to the cabin short of the flank (4 cm) is the cabin's too |
| The cabin made of the paint's material kept the paint's white (TRIM shows its own colour): the Range Rover's, the G63's and the Mini's whole insides drew white (16.5, 16.4, 10.6 m2; patches on the Escalade, DB11, Cayenne, Urus, 4 Series) | `classify` | in the car's own trim's colour (the area mean of its other trim), or `CABIN_GREY` (0.015 linear) where it has under 0.3 m2 of its own; in `corner`, so the editor's materials still go over it |
| Below the cabin's box, faces turned down, and the card's triangles wound the wrong way (0.33 m2 on the Range Rover's front door) stayed paint: drawn from inside (the game's cars draw a panel's both faces) they were red | `cut_panels`, after the cut | a door's paint turned however little to the cabin and 3 cm behind its skin, or anything below its window 12 cm behind its skin, is trim in the cabin's colour |

Checked: no trim within 15 cm of any car's flank facing out (the middle level leaves trim out: nothing outside goes dark
or missing); the G63's new trim facing out is all inside the cabin. Pictures (foot playground, the door held open): the
Range Rover, G63 and Mini's door cards and cabins dark and whole, the Golf and C63 as after the seals.

All three passes together over the 23 converted cars: the game's near level 353,489 -> 351,270 triangles (all models;
-0.6%), the middle level 92,083 -> 92,303 (+0.24%: more part boundaries held by its reduction; the Sprinter police van
2,428 -> 2,660 the most), vehicles0g.bin 13.15 -> 13.09 MB, vehicles.bin 3.77 -> 3.78 MB. Not measured: the frame (near
triangles down, middle up a quarter of a percent); the editor's pictures (partsheet.mjs did not open the vehicles
window on :5173). A step-down: the door's paint deeper than 12 cm below the window is trim even where a model meant it
painted (a shut face's inner part).


## 30 Oct 2026, evening: steps up to the trucks' doors (done from the game session)

For the player climbing into a truck (docs/worklog/game-session.md, "Up a truck's steps to its door"), with Kobina's
yes to plain steps where a model has none: `carpack.py steps_under` and `step_mesh`. Where the driver's door's sill is
over 0.6 m (fire engine, rubbish truck, tow truck, Ural), steps up to it no more than 0.42 m apart: the model's own
where it has them (the Ural's plate at 0.81 m), plain dark grey treads on two brackets added for the rest, on both
sides, under the door's back part or just ahead of the front wheel's arch on the cab-overs. 72 to 96 triangles a model;
vehicles.json `steps` {y, x, z, sill, back}. Their front doors open 83 degrees, not 66 (`STEP_DOOR`). Staged, then live;
the files before are in the game session's scratchpad (climb/veh-before).

Open, for Kobina: the three cab-overs' seats sit level with their door outline's foot (fire engine 1.07 against 1.15,
rubbish truck 1.19 / 1.15, tow truck 1.04 / 1.02; the seat is the window belt less 0.40 m). Either the outlines are
drawn too high or the seats are too low.

## 31 Oct 2026: panels designated as parts are

Kobina: a toggle for the Panels view in the view tools; "I want the panel designation experience to be like the part
designation experience. the outline approach is confusing and imprecise. leave the outlines as they exist but we need a
way to toggle between outline and designation with selection and coloring like we do for the parts"; the Panel
section's items with their colour before the name, as the parts have.

- **The view tools** (bottom right) have Panels after Parts (a door, lucide DoorOpen, `car.panels`; the View menu's
  Panels takes it too): on, each panel in its colour and the body grey; again, back to the parts.
- **A Panels group** heads the Edit panel in the Panels view (or with the Panel Outline tool): Designate or Outline.
  Designate is the Select tool (whatever pick) with the outlines hidden: they are drawn now only with the outline tool
  (VehiclesLibrary st.outline), so what shows is the colours alone. Outline is the Panel Outline tool (K) and its group,
  as before.
- **The selection's Panel section** is PanelPicker: the panels and Body as swatches with their names, in two columns,
  how many of the selection each holds (as Make it's parts do), and As outlined (the marks taken off). First after
  Select in the Panels view; where it was otherwise.
- **"It is"** shows the selection's panels as chips in the Panels view (as outlined / set here, by the marks).
- **Select** has a Panel row in the Panels view: a swatch a panel, every triangle of it (Ctrl/Cmd adds), its count in
  the tip. VehicleStage.ofPanel, panelsNow, panelCounts read the drawn near mesh's panel bits (carPanels.panelOf,
  exported), as the Panels view's material does.
- Help: a Panels row under Surfaces.
- tools/editor/vehedit.mjs: `wire` found the Mesh button by place (now by its title, the Panels button sits before
  it); `view:panels`.

Checked with vehedit.mjs on the Golf (:5207): the view button, the switch, a piece put in the front doors ("It is: Front
doors, set here", the picker's "all"), Outline showing the outlines and Designate hiding them. Nothing saved.

Perf: the vehicles editor only (not in the shipped build, not in the game's frame). A panel's triangles are found on a
click and counted when the edits change in the Panels view, one pass over the near level's 20k triangles each.

### Later 31 Oct: Open, and the switch in the Panel section

Kobina: "add opening and closing of panels (based on current designation. saved or not) toggle to the panel section.
move Designate outline toggle to panel section and remove the stupid help text in UI it's noisy."

- **The Panel section** holds the Designate / Outline switch and an **Open** switch, and is the first thing under
  Surface in the Panels view (or with the outline tool), selection or not. Under them: the panel swatches with a
  selection, or the outline's settings when outlining. The Panels group and the Outline group are gone, and with them
  both notes.
- **Open** swings every door, lid and bumper half open as designated now, the edits unsaved included: the hinges are
  made from the editor's mesh (carPanels.ts panelHinges, carpack.py hinges' rules: a panel's hinge its outline's or its
  kind's usual, `deg` its outline's) and put in the pack's table for that car while Open is on (VehicleStage.openHere;
  the pack's own go back when it is off, on another car, and on close). In the finish view the game's program opens
  them; in the Panels and Parts views a copy of the mesh is opened on the CPU (carPanels.ts openedMesh, the shader's
  turn, slide and drop) and drawn in the views' colours. Made again only when the mesh or the toggle changes.
- Checked with vehedit.mjs on the Golf: opened in the Panels view, a piece put in the front doors swinging with them at
  once, Outline with its settings in the section, the finish view opened, then shut.

Perf: editor only. A change of the designation with Open on costs one pass over the near level's vertices (20k) for
the hinges and one for the opened copy; nothing per frame.
- The car's context menu (Kobina, with pictures): **Make it a panel** after Make it a part, its submenu the panels and
  Body as radios (the one ticked when the whole selection is in it, as drawn) and As outlined; Select has **Every one of
  a panel**; the four "A click takes a ..." radios are one submenu, **A click takes** (A triangle, A piece, A part, A
  wheel; 1-4). Built cars have no panel items. Checked with vehedit.mjs `rclick` and `menu:`.
- The Panels view's body is a darker grey (carPanels.ts BODY_COLOUR #5c5c5c, the material reads it; was 0.62).
- **A free camera in Edit** (Kobina: "make the orbit and pan camera free so I can view the model how I want"): where
  the camera looks is kept in the car's own frame (panX/Y/Z), so turning the car orbits about the place looked at, not
  the car's middle; a pan moves across the picture as it is seen (the camera's right and its tilted up), not along the
  car's axes; the tilt runs from under the car to straight over it (±89°; View keeps 0 to 83°); the wheel zooms from
  0.2 to 60 (0.6 to 12 in View); the near and far planes follow the camera's distance from the car, so it can go close
  or inside. F puts the camera back (the whole car, a little above). Checked: a pan, the car seen from under, F.
- **The view gizmo in Edit** (Kobina: "bring the xyz view gizmo we have in the main editor here as well"): the main
  editor's (src/editor/ui/ViewGizmo.tsx) split into its drawing and a driver (`ViewGizmoDriver`: the axes' turn into
  the camera's frame, a frame callback, drag, look, the tips, the bubbles it cannot take). Without a driver it is the
  game's camera exactly as before (checked: +X turns to yaw 90, the middle to north 35° down, a drag orbits, −Y greyed).
  The vehicles editor's driver (VehiclesLibrary `gizmo`): the car's own axes (X the nose, Y up, Z its right, through
  VehicleStage.axesInView), a drag turns the car as the picture's drag does, a click turns over 0.35 s to look along an
  axis (level from the ends and sides, nose up the picture from above and under: −Y too, here), the middle puts the
  whole view back (turn, tilt, pan, zoom); its frames are requestAnimationFrame while Edit is open (a quaternion compare
  a frame, the bubbles moved only when the view turned). Over the views at the room's right (carsLibrary.css).
  Checked: +Y, −Z, +X and the middle on the Golf.

## 31 Oct 2026: where the hands go (grips), done from the game session

Kobina asked for "car designations like the doors, trunk etc for door handle(s) position, steering wheel position" (the
game puts hands on them: docs/worklog/game-session.md, "Hands where they go"). In carpack.py: `grips` finds the steering
wheel (`_rim`: a circle through three corners that most corners of a piece ahead of the seat lie on, facing back and up,
0.15 to 0.28 m, the larger of two rings) and each door's handles (outside: what stands out of the skin below the window's
back corner, else back + 0.10, belt - 0.12; inside: the card's inmost face at 0.42 of the door's length, belt - 0.20),
with the editor's `<id>:i` over them; vehicles.json `grips` {wheel: [x, y, z, face x, y, z, r], doors: [[outside xyz,
inside xyz] x 4]}. The wheel's vertices (its pieces' corners within 4 cm of its plane) are marked as the fourth axle's
wheel (`WHEEL_TURNS` 4: no model has four axles) and turn in materials.ts with the steering; they are left out of the
middle level. The driver's seat moves across to the wheel's middle. The editor: Panel section, Hands (G), with
`GripsOverlay`, `fitRim` and `rimAt` (vehiclePreview.ts); 'i' is in PACKED_KINDS. Staged and live 31 Oct 07:00 (the
vehicle files before it in the game session's scratchpad, marks/veh-before). Found on 16 of 33: not the Sprinters, the
BMW 4, the Aston, the fire engine, the tow truck, the Ural.

## 12 Nov 2026: Open, panel by panel; picking on open panels; hinges moved; linings; the Hands icon

Kobina, with pictures of a door swung clear of its car and a door's inside in the body's paint: with Open on he could
not select and designate, could not open panels one at a time, could not move a hinge, and a door's inside had no
lining; the Hands tool had Pan's hand for an icon and grip dots for a cursor.

- **Picking with panels open** (vehiclePreview.ts): `under` draws the opened copy for the ids (both faces, so a door's
  inside is picked) and tests the ray against its places; `surfaceAt` meets the triangle where it is drawn and gives
  the place back on it shut (barycentric), so Hands places a handle on an open door; the selection's mark is drawn on
  the opened copy (`opened.marks`: the copy's index over the opened places). The opened copy is made in every view now,
  not only Panels and Parts. Not done: the Move/Turn/Stretch gizmo and the vertex and edge marks still sit where the
  car is shut.
- **Open, each panel on its own**: `VehicleStage.openMask` (bit i, PANEL_KINDS[i]) in place of `openHere`;
  carPanels.ts `hingesOpen` zeroes the rows of what stays shut. Panel section: a chip a panel under Open.
- **Hinges** (`<id>:e`, carEdits.ts hingesKey, in PACKED_KINDS): JSON by panel {at, hinge, deg} over the outline's and
  the kind's usual; a sided panel's z is its distance out, the same both sides. carPanels.ts `panelHinges(m, outlines,
  own)`, `HingeOverlay`; the stage's `hinge`, `attachHinge` (the gizmo on the pivot when no transform tool is chosen;
  the panel swings as it is dragged, `hingeDraft`), `hingePlace`. Panel section: Hinge (the panel in hand), Hung, Opens,
  Along / Up / Out, As found. carpack.py `own_hinges` puts them in the regions; `hinges` takes `at`. Not packed or
  tried in the game yet.
- **Linings** (materials.ts, `lining`): in the program that draws both faces (`panels.inside`: the game's own vehicles,
  the check, the editor's Open), the back of every panel triangle but its glass is a dark matt trim (0.022 linear,
  roughness 0.9, no coat, no metal, no glow). The street's program is unchanged. The Panels and Parts views draw both
  faces while anything is open, a panel's back darker.
- **Hands**: `car.grip` is a hand on a steering wheel traced from his picture (src/editor/ui/gripIcon.ts GRIP_PATH, a
  filled path): the left hand out, the rim one line, the right hand and arm scaled 0.8 about their bottom left corner
  onto it. Two drawn by hand first were refused ("the hand looks like shit", "why not trace what I gave you"): trace
  what he gives. The cursor is the pointer with it at its corner (pathCursor.ts filledPointerCursor), as the road
  tools'. The traced icon was looked at as a rendered picture, not yet in the toolbar.

Checked in the Browser pane on the Golf: front doors opened alone, a piece selected on the open door and marked there,
the front doors' hinge dragged by the gizmo (record `{"door":{"at":[0.5943,0,0.8571]}}`, then As found), the finish
view's door inside dark, the cursor's image. Nothing saved.

Perf: linings
Scales with: the pixels of panels' back faces on vehicles drawn with both faces (the game's own few; none on the street)
Frame, before -> after: not measured (the pane was hidden for most of the run, and Playwright is not to be used)
Draws / triangles / GPU MB: unchanged. Programs: the same count (the both-faces program's text changed, key +I)
Per preset: follows Quality.lifePanels; Low/Medium as before
Not measured: the frame cost in ?game=1 with a door open, close up

Later 12 Nov, his three follow-ups:
- "remove the arm, leave the hand": the icon is the wheel and the fist alone (shut at its cuff), where it sat.
- "i want to be able to open the front doors separately": `openMask` is by the hinges' slot now (bit k: PANEL_KINDS[k >> 1],
  left then right; carPanels.ts OPEN_ALL); the doors' chips are Front left door, Front right door (rear the same), the
  lids and bumpers one chip each. Checked on the Golf: the left door alone.
- "move the studio light settings in the edit panel into a toolbox at the top right corner of the canvas area and make
  the max brightness 3x": the Studio light group is out of the right panel (View and Edit); a toolbox (`.veh-light`:
  the light, Bright, Turn), brightness to 7.5 (was 2.5). First put at the top right; he meant the top left ("my bad"):
  now at the picture's top left, right of the left panel (`--veh-tl`).

## 12 Nov 2026, later: the driver's size and legs, triangles on open panels, Pack preview, doors closed into boxes

Kobina, with a picture of the C63's door open in the triangles view: no driver settings for size, height, thighs, legs,
knees, feet; the triangles view drew the car shut with panels open; he wants to see the door trim before packing; cars
with inner panels have holes between the outer and inner panel once cut.

- **Driver: Body and Legs** (VehiclesLibrary Driver group): Size (×, about the hips), Height (×, the body stretched along
  its length), Thighs up, Thighs apart, Thigh length, Knees, Leg length (the shins), Feet. They are `<id>:d` numbers 7
  to 14 (src/npc/driver.ts BODY_KEYS, bodyOf; shorter edits read as BODY_DEFAULTS). src/npc/driverPose.ts: the rest
  joints scaled about the hips (S), the thighs and shins stretched along themselves (A), a vertex of bone b posed by
  W A S, so the arms still solve to the wheel. Checked (scratch posetest.ts): with nothing set the matrices equal HEAD's
  exactly (max difference 0); each setting moves the joint it names; the hands stay on the rim. The editor draws the
  driver's shins and feet (driverGeometry `legs`); the game still leaves them out (the door and dash hide them).
- **Triangles on open panels** (vehiclePreview.ts baseMarks): with Open on, the edges and vertex dots are drawn where
  each triangle is opened (an edge on a door's seam twice, on the door and on the body), the occluder is the opened copy.
- **Pack preview** (the view toolbar's package button, Edit): this car packed alone by carpack itself from the edits as
  they are, saved or not (tools/npc/carpreview.py through the dev server's POST /__carpreview, about 2 s, into the
  system temp dir), drawn in place of the editor's copy in the finished view, opened as Open says. Nothing under public/
  is written. A click packs afresh (so it is the packer as it is now) or hides it; a dot when the edits changed since.
  The editor copy's edge marks are not drawn over it.
- **Doors closed into boxes** (carpack.seal_panels, DOOR_BOX; _plate): below the window, a door's seal goes to the card
  where the card is within 10 cm of the seam, else to a plate in the card's trim 5 mm behind the card's face (the depth
  three quarters of the card's area below the window is nearer the cabin than), over what the door's skin covers seen
  from the side (its outward skin triangles' union, not the outline: the M3's doors are marked wider than drawn). No
  plate where the skin comes within 1.5 cm of it. The window's slot along the sill stays open, as on a real door.
  Measured (scratch doorgap.py: the band along a door's skin edge below its window, from the card's face out to the skin,
  with no surface within 1.2 cm): 9.31 -> 4.23 m2 over every car's doors; C63 0.98 -> 0.58 (what is left is the window
  slot), GT86 0.54 -> 0.05, M3 1.44 -> 0.58, Range Rover 1.32 -> 0.33, Golf 0.08 -> 0.01; trucks without a card as they
  were. Picture: the C63's front left door before and after, from the cabin, its front edge and below (scratch).

Not packed into the game: the doors change when Kobina packs (Save & pack).

Perf: driver body and legs; triangles on open panels; Pack preview; door boxes
Scales with: the drivers' poses, made when a car's pose is edited or loaded (none a frame); the editor only (marks,
  preview); the door boxes with the converted cars' near level triangles
Frame: not measured (the pane was hidden and the page kept reloading; Playwright is not to be used)
Triangles, near level, all converted cars: 518,947 -> 519,695 (+748, +0.14%); middle level 120,422 -> 120,422
Main thread: none a frame. Worker: none. Download: vehicles0c/0g grow by the plates (about 18 kB, not measured packed)
Per preset: the same data on all four; the plates are panel triangles, drawn where the near level is
Not measured: the frame at the jam pose, the packed files' sizes

Then (Kobina, pictures of the GT86's door open: "the doors have funny extraneous parts"): blades standing into the cabin
and black strips in the opening. Drawn apart (scratch sealpic.py: door, its seals, plate), they were seal strips, there
before today too: the card's own cut edges sealed further inward, and the window frame sealed 5 cm all round where
nothing is behind it, each mirrored on the body as a jamb strip. Now, on a door closed into a box: a seam point is
sealed to the door's inside where that is within reach, else below the window to the plate, else not at all; nothing
on the card's own edges (the point no further out than the card's face). Doors without a card as before. Open band
4.23 -> 4.28 m2 (the same doors closed); near level, all converted cars, 518,947 before today -> 512,039 now (-1.33%: fewer strips), middle 120,422 -> 120,342;
the GT86 28,220 -> 27,796 drawn. Left: slivers the outline's cut makes of the model's own triangles round the window
frame's corner (white, on the door and the pillar), as before.

Then "Yes, clean slivers": carpack.cut_panels, after the panels and marks are set (SLIVERS, SLIVER = 0.06 m, 0.35; off
with CARPACK_SLIVERS=0): a piece of a triangle the outline cut, under 6 cm high and under 35% of that triangle's area,
not glass, not a wheel, and not the side's skin facing out (there the straight cut is the seam), goes with the panel
that has most of that triangle. The GT86: 320 pieces moved; the wedge at its door's top rear corner (a pillar
triangle's tip that swung out with the door, its stump left jagged on the pillar) back on the pillar; the front corner
by the mirror clean. Tried first and dropped: dropping slivers (740 triangles off the GT86, the door/body seam broken, the
open band 4.28 -> 6.73 m2, the middle level +5.6%); a narrower rule (3 cm, 15%; a cut makes three pieces, the door's up
to a third); the rule on the skin too (door skin up to +0.18 m2, the seam zigzagging along the model's triangles). Now:
outward door skin unchanged on every car (largest change 0.0 m2); open band 4.33 m2; near level 518,947 before today ->
512,783 (-1.19%); middle 120,422 -> 119,675. Left: a point or two at the GT86's rear frame corner.

Then (Kobina: "add wrist and fingers posing too for grip posing, foot side angle ... generic enough to be used in other
char poses, although the vehicle posing should be a sub set of the full posing"):
- **src/npc/pose.ts**, a person's posing on the people's rig: a turn per bone (rest frame, L = Rz Ry Rx under the
  parent), size, height, bone lengths, arms reaching for grips (two-bone, elbow to a pole), the hand's own turn after the
  reach. CONTROLS: the full set (Body, Torso, Head, Arms, Hands, Legs, Feet), each a turn of named bones about an axis or
  a size or length; `…L`/`…R` one side, the ones without both, mirrored (a turn about Y or Z the other way on the right).
  applyControls(values) -> turns, sizes; posePerson(rest, …) -> skinning matrices.
- **driverPose.ts** is now the driver's base (recline, the head level, the packer's legs) + its controls + the reach to
  the rim; DRIVER_CONTROLS is its subset in `<id>:d` order from the 8th number: size, height, thighUp, thighOut,
  thighLen, knee, shinLen, foot (as before), then wristBend, wristSide, wristTwist, footOut, footTilt (new). Checked
  (scratch posetest.ts): with nothing set, both people at three turns of the wheel, equal to HEAD's (max difference 0);
  each new control moves the hand's or the toe's point, the two sides mirrored.
- **src/editor/ui/poseItems.ts**: the sliders for any list of control keys, by group; the Driver group shows its subset.
- **Fingers: not possible on this rig.** The people have 18 bones; a hand is one bone from the wrist. Posing fingers needs
  finger bones in the people's pack (rig.py, the Sketchfab people's hands weighted to them, the clips, N_BONE in the
  shaders and textures): not started, asked Kobina.
Perf: none a frame (a pose is made when edited or loaded); the drivers' poses texture unchanged in size.

## Fingers: the plan (12 Nov 2026, asked for; not started)

Found: Kobina's two Sketchfab people (low_poly_male/female.glb, 66 and 71 joints) have Mixamo's full hands: a thumb and
four fingers, four joints each, weighted. tools/npc/people/lowpoly.py rig_bones folds every `…Hand…` joint into the
rig's hand bone; the rig (rig.py BONES, 18) is shared by the street's shader (materials.ts NB 18, the clips texture:
NB x 3 texels a frame), the game (src/game/draw.ts NB, wasm/accra-phys anim.rs NB, ragdolls) and the drivers.

Design: fingers as **hand shapes**, not clip data. The clips, the simulation, the game's physics and the clips texture
stay at 18 bones; nobody's walk changes or costs more.
1. Pack (lowpoly.py, pack_models.py): the near and close levels keep the finger joints as bones 18+ (per hand: thumb
   and four fingers, three joints each: 30), their rest joints in the people's json; the middle and far levels fold them
   into the hand as now.
2. Shader (materials.ts skinning): a vertex of a finger bone is posed by its hand's matrix times that joint's turn in a
   small table of hand shapes (relaxed, the steering grip, a fist, open, pointing; 30 joints x 3 texels a shape). Which
   shape and how far: a person's record (a few bits), or a driver's pose row. Only finger vertices of the near and close
   levels pay: two more texel fetches and a matrix product each.
3. pose.ts: finger bones in the rig's list; controls Fingers curl, Thumb curl, Fingers spread (and each finger's curl,
   one side or both) in a Hands group; posePerson writes the finger joints' matrices.
4. Drivers: each car's pose row gains the finger joints (POSE_W 55 -> 145 texels, 64 rows: +45 kB), so the grip on the
   rim is posed per car; the Driver group shows curl, thumb, spread.
5. The game: the main character and the game's people take a shape by what they do (the grip when holding, a fist in a
   fight) from the same table; their bones and physics unchanged.
6. The people built here (Low/Medium; extremities.py rod fingers) stay one hand bone at first; their fingers can follow
   later with weights by rod.
Check: the driver's hands round the rim in the car editor; the street's people at a junction unchanged (a pixel
compare); perf A/B at the jam pose (finger vertices, the extra fetches), the pack's size (bones 18+ only near/close).
Open questions for Kobina: which shapes the street's people use (relaxed only, or some carrying with a grip); whether
the built people need fingers.

## 12 Nov 2026, later: fingers built (staged, not live)

Kobina: "yes build it"; grips for "the phone holding and things carrying people"; no fingers for the people built here.
- **Pack** (tools/npc/people/lowpoly.py, pack_models.py): the Sketchfab people's Mixamo finger joints kept: `fw` per
  vertex (each finger joint's share; the hand's `w` column still holds hand + fingers, so nothing else changes meaning),
  carried by part/sub/join/split/loop; FINGER_REST per skeleton (the joints moved with their hand into the rest pose).
  pack_models.with_fingers makes them bones 18..47 (left thumb, index, middle, ring, pinky x 3 joints, then right) at
  the near and close levels; the middle and far fold them. people.json `fingers` {parents, rest per skeleton, grips}.
  hand_frame (the phone in the palm) counts a hand's fingers with it: without that the phone moved up to 11 cm.
  GRIP_CLIPS: walkPhone, walkPhoneF, phone (right hand), walkLoad (right hand on the load's rim). cabin.driver appends
  the finger rest to the drivers' rest skeletons (in vehicles.json at the next vehicles pack; the drivers take theirs
  from the people pack meanwhile: PeopleModels.fingerRest).
  Checked against live: the Sketchfab people's near and close levels differ only in their bones (764-1,042 near and
  2,341-3,176 close vertices on finger bones); every other byte of every level, people.bin (middle, far, all clips)
  identical; people.json gains `fingers` only.
- **Posing** (src/npc/pose.ts): finger bones in the general posing; a joint curls about an axis made from the hand
  (square to the finger and the palm's normal), the first joint spreads towards the index's side. Controls in a Fingers
  group: Fingers curl, Thumb curl, Fingers spread, each finger's curl, a hand's curl and thumb alone. fingerSkins: the
  finger bones' matrices with the hand still (a hand shape). Checked on the man's joints: grip brings each tip in and up
  towards the palm, fist further, open fans them; left and right mirror exactly.
- **Street** (src/npc/fingers.ts, materials.ts skinGlsl): a finger bone = its hand's matrix x its place in a shape
  (relaxed, grip, fist, open, point) from a 90-texel-a-row texture (skeleton x shape); the grip while the clip (by its
  first row) holds something in that hand. Near level only (four bones; the close level is drawn by it). The pose layer
  and spiderbench's bodyShape (via a macro over aSI) read a finger as its hand.
- **Drivers** (driver.ts): a hand shape a car and sex in a 90 x 80 texture; default the grip (Fingers curl 60, thumb 35);
  the Driver group's Fingers section sets them per car (`<id>:d` numbers 20-22).
- **Quality.lifeFingers**: High, Ultra true; Low, Medium false (they do not draw the near level). false: no textures, a
  finger bone read as its hand (rigid, as before).
- Seen in the Browser pane on the staged pack (server accra-fingers :5243, public = links + models/fingers-stage/npc via
  `node tools/npc/clothes_stage.mjs --stage=fingers-stage`): the Golf's driver, curl 60 wrapped over the rim, 0 straight
  up past it; the people viewer's texting man, the phone hand closed round the phone (the free hand was a claw while the
  clip had both hands: walkPhone now the right only); the head load's raised hand curled on the rim. No console errors
  with lifeFingers on or off.
LIVE 12 Nov 2026 on his word ("Make it live now"), frame cost unmeasured; the pack before is in
models/fingers-stage/live-backup-12nov (people.json, people0.bin, people00.bin). How it went live: copy
models/fingers-stage/npc/{people.json,people0.bin,people00.bin} over public/data/v1/npc (people.bin and the faces are
byte-identical), after a backup.

Perf: fingers (Quality.lifeFingers)
Scales with: Sketchfab people drawn at the near and close levels (their finger vertices: ~1,000 of 5,000-7,500 near,
  ~2,300-3,200 of 21,000-23,000 close), drivers near (their near level)
Frame: not measured. The session was not open in a window, so the pane was hidden: the game loop does not run there, no
  street people were spawned (every people draw had 0 instances), and Playwright is not to be used
Draws / triangles: unchanged. Programs: the near people's and drivers' programs get a variant key (f / h), same count
GPU MB: +0.02 (shapes) + 0.12 (drivers' shapes) on High/Ultra; Download: people.json +1.7 kB; bins the same size
Main thread: shapes made at load (30 bones x 5 shapes x 2 skeletons), a driver's on edit
Not measured: the frame at a crowded street pose, on and off

## 31 Dec 2026: The panel outline retired

Kobina: "the cuts with the straight line aren't great (it cuts in the wrong places)", then "pls use the triangle one and
maybe decommision the outline since it's bad, usually cutting the top side of doors wrongly". Doors, bonnet, boot and
bumpers now come from triangles only.

- **What a panel is**: whole triangles, `src/npc/paneltris.json` (all 28 vehicles that have panels), with his marks
  (`<id>:b` in world.json) over it. A triangle made since (split in the editor) takes the panel of the nearest old one.
- **tools/npc/panels.json** holds only how a panel is hung where it is not the usual: hinge, deg, sides. The outlines
  (`at`, `w`, `inner`) are in git before this day.
- **tools/npc/carpack.py**: no cutting along a line, no slivers, no seal settings an outline carried; a door is still
  sealed to its lining unless `WHOLE`. A plate rides on the lid or bumper behind a quarter of it or more. The steps under
  a high door take its sill from the door's own triangles (`_foot`).
- **The editor**: Panel Outline (K), its overlay and its settings are gone; "As outlined" is "As found". Hinges as before.
  An old `<id>:l` record still gives its hinge and angle (none exist in world.json today).
- **Checked aside, not packed live**: 28 vehicles packed with the old and the new packer. Every panel's triangles and all
  geometry the same, but for: the rear plate's panel on the Golf, M3, Mini, Cayenne and Cybertruck and the fire engine's
  front one, and the added steps of the fire engine, rubbish truck, tow truck, Ural and armoured police truck (moved by a
  few centimetres; the fire engine's sill is read 27 cm lower, so its steps are lower).
- **To mind at the next pack**: `tools/npc/cabinpack.py` reads `outlines[..]['at']` and the bonnet's `w` from
  vehicles.json; both go when the vehicles are packed again. `paneltris.py` run again starts from the present file.
