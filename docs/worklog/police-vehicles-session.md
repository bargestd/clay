# Police vehicles and motorbikes session

## Status and handoff (keep this section current)

Last updated 7 Nov 2026. **Live** in public/data/v1 (cars catalogue and npc vehicles pack; generated, not in git) and
**committed** on Kobina's word (the commit that adds this worklog: this session's files and hunks only, the sim's wasm
built from that commit's sources; the other sessions' hunks in quality.ts, ATTRIBUTION.md, world.json, graph.rs and
ped.rs stay in the working tree). The live pack before this session is kept in `models/police-backup/live-before`
(npc/vehicles*, cars/cars.json): copy those back to undo.

Second commit, 7 Nov 2026 afternoon (on Kobina's "commit"; the one after a8ec791, own files only): plates (GP, the
stencilled numbers, the blue motorbike plate, rare CD and GV), his helmet on every rider, and the editor and packer
fixes below (the G-Class left out, packed kinds b/l, Close on any three corners and Select common sibling vertex, the
cabin box's outside faces, paint edits followed, added triangles flat, parts' usual colours, the livery, materials
setting parts). Backups of the live pack at each step in `models/police-backup/` (before-gclass-fix, before-cabin-fix).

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

## Plates (7 Nov 2026, later; live, uncommitted)

Kobina: police vehicles carry no ordinary plates, "just GP and a number"; army vehicles and the police armoured car have
"just numbers written with grunge stencil text"; motorbike plates are blue (his picture of Ghana's plate kinds); add the
diplomats' red and the government's green plates, rare.

- Atlas (pack_models.py build_atlas): police plates "GP nnnn" (black on white) at A_POLICE (0.5, 0.375), four tiles two by
  two as the white and yellow ones, low in the atlas so the shader never swaps them; diplomatic "CD nnn nn" (white on red)
  at A_CD (0, 0.8125) and government "GV nnn-nn" (white on teal) at A_GV (0, 0.6875), the flag box at the right as on
  his picture; the motorbike's plate blue, two lines ("M-21-GR", a ring, "618", flag and GH) at a new A_MOTO on a blue
  field (the okada's moves with it at pack time). New stroke glyphs P, C, D, V.
- Shader (materials.ts): a private vehicle's white plate becomes a diplomat's on PLATE_CD 1.2% and the government's on
  PLATE_GV 2.5% of vehicles (by the record's colour word), a step left of the white tiles; taxis stay yellow.
- carpack: POLICE_PLATES (the saloon, the pickup and Vladek's two police vans) use the GP tiles; the motorbikes' plate
  is the blue one; the armoured car and the Ural get no plates but stencilled numbers (police.py STENCILS: front and
  back, decals as the lettering is), part 21 STENCIL. A stencil's cell is a mask (white on black, DIN Condensed Bold
  with the stencil's bridges cut and paint worn in blotches and specks): the near shader mixes STENCIL_INK (0.78 linear)
  over the body's own colour by the mask, the middle level has the mix baked into its vertex colours. Armoured: "GP
  2084" on the lower front panel and the left rear door; Ural: "48 517" on the front bumper (inboard of its lamp) and
  the tailgate's plank.
- Atlas 79 -> 128 kB. No new draw, program or texture; one branch more per plate vertex and per textured pixel.
- Checked in Blender renders of the live pack (plate swaps forced on two cars to check the tiles); not seen in the game.

## Riders' helmets (7 Nov 2026, later; live, uncommitted)

Kobina: "time to upgrade the helmet of the motor riders ... models/helmet.obj ... beat it down the more and add the
glass and glossy paint material"; then, of my first fit: "too wide on either side", to look like his Maya picture of it.

- blender/npc/helmet.py: his full-face helmet (2,832 triangles, a shell and a visor material; models/helmet.obj is
  git-ignored like every source model) put on every motorbike rider in place of the open-face ellipsoid helmet and the
  face it framed: the okada's (accra_vehicles.py rider(), so accra_vehicles.glb was rebuilt; the old one is kept in
  models/police-backup/accra_vehicles-before-helmet.glb) and the ARCADE bikes' (riders.py; riders.npz rebuilt, old in
  models/police-backup/riders-before-helmet.npz). Reshaped first (_shape): the source runs 1.5 times its width front to
  back and narrows to a point behind; it is drawn in (SHORTEN 0.72 behind the head, 0.88 ahead, 0.95 up and down) and
  its back filled out towards a rounded box (a super-ellipsoid, ROUND_N 2.6, ROUND_FILL 0.95), never in, the neck's
  opening left: 0.32 x 0.26 x 0.32 m. Then reduced (Blender's collapse, symmetric): about 295 triangles near, 180 middle.
  Sized 0.262 m across (WIDTH); the head's middle at the okada rider's M_HELMET centre.
- Parts: the shell is the helmet part (19), the visor a new part 26 (VISOR). materials.ts: helmet rough 0.22, visor
  0.04; vehicleLook.ts (High/Ultra): the shell a glossy paint under a clear coat (lCoat 1, lCoatR 0.035), the visor glass
  (lIn 3.5); the paint and bowed-panel tests now stop at part 25 so the visor is not paint. src/game/draw.ts: the visor
  is the rider's (riderless) and the thrown helmet's (helmetOf) with the shell.
- The far level (moto_l2: the rider as boxes) is unchanged. The okada's near level 4,195 triangles (was 4,196), middle
  1,300; the ARCADE riders 1,315 near (was 1,272), 458 middle (was 440).
- Seen in Blender (Workbench: colours, not the finish). The glossy coat and the glass are not seen in the game yet.

## The G-Class left out of the pack (7 Nov 2026, 06:10; live, uncommitted)

Kobina packed from the editor at 06:00 and "one of the g wagons I packed is no more in the list". It was the Sketchfab
`mercedes-benz-g-class-w263` (the low-poly `lp-mercedes-amg-g63` stayed). He had designated panels on it in the editor
(`:b` marks: the left front door, both bumpers), and it has no outlines (no panels.json entry). `cut_panels` gave those
marked panels an empty outline, the first loop skipped them, the cutting loop did not: `poly.min` threw on the empty
array, and `carpack.cars` caught it and left the car out ("one bad file does not stop the others"), so the pack still
ended well. Broken since 2d943b8 (30 Oct), first hit now. Fixed in `tools/npc/carpack.py` (a marked panel with no
outline is not cut; its marked triangles go whole, sealed: 152 triangles), and repacked with
`pack_models.py --vehicles --edits=f0179e75` (the hash his 06:00 pack had, the same as world.json's then). 43 models;
the 06:00 pack is in `models/police-backup/before-gclass-fix`. Seen in data only (the model list, its panels: 745
vertices of the left door, all on the left), not in the viewer.

Then, on his yes: `src/npc/carEdits.ts` PACKED_KINDS gains `b` (panel marks) and `l` (outlines), which the packer reads
(carpack `edited_panels`, `panel_specs`) and the hash left out, so the viewer never asked for a pack after panels were
designated or outlined. That changes every hash, so the vehicles were packed again with the new one (8d41334f, 06:14;
world.json unchanged during it). Checked in the editor on his dev server (:5173): `editsHash()` 8d41334f, the pack's
the same, 43 models with the G-Class.

## Open

1. The dirt bike for the police motorbike: capture it from the Sketchfab viewer (it is not in the Ultimate Pack's
   capture), then it replaces car_08 as lp-police-motorbike's source (decal places and rider points change).
2. The frame cost, on a quiet machine with the pane in view: same-page A/B by hiding the new slots' groups (the session
   left `__ab` in no file: port jamprof's variant loop to javascript_tool, groups `g.off` for the seven slots).
3. The game's driving of the new motorbikes (the player on them, ride.rs seat/grips) was not tried.
4. Police people (above).

## Close on vertices, and Select common sibling vertex (7 Nov 2026, 06:30; uncommitted)

Kobina: Close (the car editor's vertices and edges: two edges that meet closed into a triangle) "doesn't seem to work for
me ... selecting both doesn't show me the `close` context menu option"; asked for "select common sibling vertex" after
two vertices are selected, and "close should work if all 3 vertices of 2 edges with a common connected vertex are
selected" ("if it currently for edges only, let's make it work for nodes too").

Why it did not show: Close was offered only for exactly two edges and no vertices; vertices never qualified. A second
cause where edges look as if they meet: corners weld into one vertex only within 0.02 mm (carTopo Welder), so a seam
in a model leaves two vertices a hair apart, and nothing joins the two far ends.

- `src/editor/carTopo.ts`: `siblings(T, p, q)` (joined to both by edges seen, else hidden ones too; a triangle without
  a face first, then the nearest to their middle), `nearMiss` (an edge of each ending within 2 mm at two vertices),
  `noSiblingWhy`, `closeVertices(T, vs, eye)` (three corners, two pairs joined by edges: closeTriangle on those two;
  else why, naming a near miss in mm).
- `src/editor/ui/VehiclesLibrary.tsx`: Close for two edges or any selection of three corners (vertices, edge and
  vertex); two vertices alone: Close shown greyed with why, and "Select common sibling vertex" (right-click) / "Common
  vertex" (Edit panel) adds the joining vertex. Help rows updated.
- Checked: tsc clean; carTopo on hand-made meshes in the pane (sibling found; three corners close as the two edges do,
  any order; a 0.05 mm split corner reported for both; one edge only and closed already refused). Not clicked through
  in the window (the pane was hidden, the page starved). Editor only: not in the shipped game, no frame cost.

Then (06:45), Kobina: the sibling selected, all three selected, Close greyed: "it says the triangle will lie over a face
there". Cause: `siblings` took the nearest of the vertices joined to both to the middle of the two; around a gap the two
ends share its corner and a vertex of the surface behind it, and where the corner is near one end the one behind is
nearer the middle, and its triangle lies over the faces between. Reproduced on a hand-made mesh (a sliver gap p-r-q, r
near p; x behind it): by distance x, Close "would lie over a face there". Now `siblings` ranks by `fills` (not there
already, not over a face) first, then edges with a face on one side at most (a gap's rim) before those with faces on both,
then distance: r, and Close closes it; with x lifted 5 cm off the plane (where the over-a-face test cannot see it) r
still first. The status line says when the vertex picked fills no gap.

Then (07:00), Kobina: "even if triangle will lie on face allow closing. if I want to. this should be a free editing
tool; if it doesn't work I will undo". `closeTriangle` no longer refuses a triangle over a face; it returns `over`, and
the status line and the undo step's label say "closed over a face". Refused still, as there is no triangle to make: the
face is there already, the edges lie in a line, they do not meet / one edge only. (The Line tool's own closing of a
triangle as a line is drawn still skips one over a face: it is not asked for there.) Checked on the hand-made mesh: the
triangle over the faces closes (over: true), the gap's closes (over: false), in a line and closed already refused.

Then (07:10), on his "Yes, any three": `closeVertices` closes any three corners, joined by edges or not (two pairs with
edges: closeTriangle as before; else the face over the three by loopFace, its sides edges with it, turned by an open
edge of theirs else to the eye). Refused only: the face there already, the three in a line. A corner that is two
vertices a hair apart no longer refuses: the status line notes it (Merge to join it). Help row and the Edit panel's
tooltip say so. Checked on hand-made meshes: no edges and one edge close; the split corner closes with its note; in a
line and closed already refused.

## Black triangles after packing, paint edits, added triangles' gradient (7 Nov 2026, 13:30-14:30; live, uncommitted)

Kobina: black triangles beside the G63's rear window after packing ("happens to a number of vehicles in random places
after packing"); "manually changing it to car paint does nothing", "not ... even in the vehicle editor preview"; then
"sometimes I get this gradient kind of thing when I put triangles where they are missing. I should be able to fix these
manually and the packer has to follow what I have done."

- Cause of the black: carpack `classify` takes every face inside the cabin's box (from the glass) as the cabin's
  (TRIM); since 82fa7a7 (5 Nov) a cabin of the paint's material is coloured the trim's colour (dark) in `corner`. The
  box's corners took in outside faces: the G63's D-pillar faces beside the rear screen, the Golf's whole C-pillars, the
  police saloon's, the Escalade's, a van's windscreen surround. Fixed: `_seen_outside` (a face near the box's walls,
  turned away from its middle, from which a ray along its normal or leaning 35° leaves the car crossing nothing, the
  glass counted) is the body's. Checked on drawings of the pack, before/after (models/police-backup/g63-before-after.png)
  and magenta sheets of 11 cars: every face it frees is on the outside.
- Why paint did nothing: the packer re-applied the editor's parts over the cabin's trim except paint (kept for a taxi's
  wings), and the trim colour is baked into the vertices of the copy the editor edits; paint multiplies the body's colour
  by the vertex colour (materials.ts `c *= paint`), so a repainted face drew dark and glossy. Now paint set in the editor
  wins too (not over a taxi's wings), and is not given the trim's colour. Consequence shown to Kobina: the G63's own paint
  edits cover its dash, console, boot floor and walls (203 triangles, models/police-backup/g63-cabin-paint.png): they draw
  in the body's colour now; set them to trim if not meant.
- The gradient: an added triangle's corners each took their own point's normal and colour (carMesh.ts `point`, carpack
  `apply_ops`), so a face joining a window's frame, its glass and the cabin shaded across. Now flat (its own normal) and
  one colour and material (the point whose part it takes), in the editor and the packer alike. Checked: the Golf's,
  Escalade's and G63's added triangles all flat and one colour.
- Pack time: the ray test first took the pack from 28 s to 104 s; chunked by the box of each stretch (30 cm, then 15 cm),
  a 10 cm grid of triangles, and a disk cache of results (models/cache/outside, by a hash of the car's triangles and the
  faces asked about, newest 400 kept): full pack 29.8 s cold, 27.2 s warm. Same counts throughout (20 on the G63, 140 on
  the Golf ...).
- Backups: models/police-backup/before-cabin-fix (the pack before). Live pack edits hash 72087995 (his edits at 14:20).
- Not seen in the editor or the game by me: drawings from the packed data only.

## Parts set in the editor take their colour; police paint is the livery (7 Nov 2026, 14:40; live, uncommitted)

Kobina, on the police saloon's white strip between its windows: "why is it that me changing the type of piece/triangle
to paint or police paint not change the color to match the vehicle's color. even manually setting the color does
nothing ... why does it not just change to what I make it"; "why are multiplying color instead of just setting the
material?"; "this should be a fix applicable to all vehicles".

- Why: a part set kept the surface's own vertex colour. Paint is the car's paint times the vertex colour (one mesh drawn
  in every car's colour, the packer making paint's vertices white); police paint (25) is the vertex colour itself, made
  the livery by tools/npc/police.py repaint, which took only parts 1 and 24: a surface made police paint kept the
  source's white, in the editor (carMesh withParts set white for 1/24 only) and the pack. A colour picked in the Look
  panel is skipped on paint parts by the shader (materials.ts: "paint keeps the vehicle's colour"); the panel makes a
  painted selection its own colour (part 0) first, but only for parts 1/24 and only where the selection was one part.
- Fixed: repaint takes part 25 too; vehicles.json carries a police model's `livery` (sRGB); withParts gives 25, and on a
  police vehicle 1/24 too (as 25), the livery, as the pack does; Body colour on a police car is its livery. A colour
  picked on any car makes every paint, wings or police-paint surface of the selection its own colour, surface by
  surface (several parts at once too). The shader is unchanged (no game cost).
- Checked: the pack's police paint vertices on the saloon, armoured car and motorbike all the livery (decal edges aside);
  the saloon drawn from the pack, no white left. Not seen in the editor (reload it).
- Open, asked: whether "Make it" plastic / chrome / trim should also set those parts' usual colour.

Then (15:00), on his "yes set it. also when I change a parts material and color in the material panel, set it too":
- `src/npc/partColours.json`: each part's usual colour (sRGB): chrome, plastic, rubber the material library's; lamps their
  lenses' (the shader's lensOf keeps the face's own colour unless it is dark: a lamp made of a white face drew a white
  lens); a fog lamp dark (white ahead, red behind by the shader); cabin trim dark grey. Read by carMesh.ts withParts and
  carpack classify (after the cabin's trim colouring, for the triangles the editor set that part).
- Make it (menu, panel, parts brush) gives up a surface's own look in the same step, so the part's look shows.
- The Look panel: a library material picked makes the selection the part it is (metals chrome, plastics and grilles
  plastic, rubber rubber; paints, leathers, fabrics, wood, Standard its own colour, part 0; glass glass as before).
- Checked: the police saloon's edited chrome and plastic pack in their usual colours (225 and 84 vertices); the rest as
  the model has them. Repacked live. Not seen in the editor.
