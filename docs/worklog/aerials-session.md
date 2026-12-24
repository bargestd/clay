# Aerials session: TV antennas and satellite dishes (14 Dec 2026)

One of four parallel houses sessions (yard-bins, compound-ground, yard-plants are the others; the keeper is
local_8978d825, "Accra house assets upgrade"; this session is roof-antennas, local_f0f463f4).
Status, 15 Dec 2026: **built and type-checking; the first look job and the CPU bench are queued (look1); not yet
look-checked or measured, so not done.** Nothing committed. Claims are in the shared notes folder
(`aerials-claims.md`): PROP/BPROP id 40 `aerial`, rand01 salts 600-649.

## What Accra has (references)

- Nima rooftops, Wikimedia Commons "View of Houses" 1, 3, 4, 6 and 9 (Category:Nima (Greater Accra)). What they show:
  - small white or light grey offset dishes (60 and 80 cm), faces nearly upright, all on a roof turned the same way;
  - most on short galvanised pipes or wooden sticks standing up through the iron sheets, some on wall brackets;
  - compound houses carry several dishes, one a household (photo 9: a dozen in a few roofs);
  - Yagi-type antennas on tall thin poles (galvanised pipe or wood/bamboo), several leaning or bent;
  - an occasional old large dish, rusted orange (photo 3, bottom left).
- Satellites, worked out for Accra (5.6 N, 0.19 W):
  - DStv: Intelsat 20 at 68.5 E. Azimuth 92 deg (due east, a hair south), elevation about 13 deg. An offset dish's
    face sits about 23 deg below its beam, so it looks slightly down, as the photos show.
  - Multi TV (free to air): Astra 2F at 28.2 E (one source says SES-5 at 5 E). Azimuth 100 deg, elevation about 56 deg.
  - The brief's "south-east, 5 to 15 deg" is right on elevation for DStv; the bearing is east.
  - GOtv is terrestrial (DVB-T2 UHF): that is what the Yagis are for. The transmitter's bearing was not found, so the
    Yagis' bearing is an estimate (one constant) for Kobina to correct.
- Rates (estimates from the photos; no census table found):

| Building | Has dishes | How many | Yagi |
|---|---|---|---|
| compound, unknown (informal) | 75% | 1: 40%, 2: 30%, 3: 20%, 4: 10% (4 only over 150 m2) | 30% |
| bungalow | 60% | 1, sometimes 2 (15%) | 15% |
| villa | 55% | 1 | 8% |
| block of flats | 70% | 2 to 6 | 15% |
| mixed | 45% | 1 to 3 | 20% |
| unfinished | 20% | 1 | 15% |
| institutional, hotel (hotel 70%) | 25% | 1 to 2 | 0 |
| church, mosque | 15% | 1 | 0 |
| kiosk, shed, hut | 5% | 1 | 0 |

  Context scale: informal 1.0 (Yagi 1.3), planned 1.0, estate 0.85 (Yagi 0.5), commercial 0.7, sparse 0.8,
  industrial 0.3. 80 cm dishes 30%. Paint: white 60%, light grey 25%, dark grey 10%, black 5%. Pointed at Multi TV:
  20%. Old big dish: 4% of bungalows and villas (planned and estate), 1% elsewhere. Yagi poles: galvanised 55%, wood
  or bamboo 45% (60% in informal areas). Bent: 25%.

## Design (to build next)

- **Models made in Rust**, once at load: no download. They use the props kit's scanned surfaces (public/textures/
  props_*.ktx2, src/render/kit/build.ts `L`: galvanised, sheet_painted, steel_rusty, rust, timber, plastic). No new
  texture is needed, so nothing to download or ask about. Three models, each at three levels:
  1. offset dish: the real paraboloid section (D 0.6, f 0.38, 0.02 m clearance: face 23 deg off the beam), rolled
     rim, ribs on the back, clamp, arm, LNB with feed horn. Uniform scale 1.33 gives the 80 cm dish;
  2. old 1.5 m prime-focus dish: f/D 0.35, petals, three struts, an az-el mount on a 76 mm pole, rusty;
  3. UHF Yagi: a 1.3 m boom, about 12 elements, a reflector, a mast.
  - Thin members are rods drawn as camera-facing ribbons, a pixel wide at least (as powerLines.ts does): poles, arms,
    elements, coax. Their normal across is worked out in the fragment shader. Near, middle and far levels differ only
    in the solid parts: the dish is 32x8 near, 12x3 middle, a flat 8-gon far. The Yagi far keeps only its pole, boom
    and two elements.
- **Model frame**: the origin is the pivot axis at the foot. Per-vertex flags (Uint8 x4): lift (the pole's top and the
  head move up by the instance's lift), head (turned about Y by the instance's turn), and bits for
  tilt/reach/wall-only/plate-only/element/paint/pole-surface. A fourth byte marks the ribbon side. Per instance,
  aInst = (lift, turn, reach, bits + age). One dish model covers four mounts:
  - wall bracket: lift 0, reach 0.25;
  - stand-off pole beside a wall: reach = overhang + 0.12;
  - pole through the roof;
  - pole on a slab (plate).
  Multi TV dishes tilt their head 43.6 deg up. A bent Yagi's elements droop by a hash of their z.
- **Material**: kitMaterial's chunks plus the vertex patch above and a per-unit age (zinc dulling, white rust, rust on
  painted steel, the sun yellowing white paint, harmattan dust on top, grime streaks). One new program, warmed, plus a
  customDepthMaterial (as balconies.ts does) with the same lift, turn and reach, at the rods' true width.
- **Placement in Rust**: a new crate, `wasm/accra-aerials` (one entry in tools/build-wasm.mjs CRATES).
  - `place(rings f32, ring_len u16, params f32, seeds u32, share)` returns Props records of type 40. The variant holds
    model, lift in dm, lean, 80 cm, paint, pole kind, mount and Multi TV.
  - buildingDetail.ts only gathers each building's ring and plan inside its loop, makes one call after the loop, and
    gates the old `BPROP.dish` line with `!aerialsOn`.
  - Spots:
    - east-facing walls (within 70 deg of 92, not party walls, at least 1.5 m long) take a wall bracket at the eave
      less 0.9 m (55%);
    - otherwise a pole stands through a pitched roof on its east side. The sheet's height there is yEave + min(d *
      pitch, maxRise), less 0.35 m so the foot sinks in: that is safe at reflex corners;
    - flat roofs take a pole on the slab 0.5 m in from the east edge, rising above the parapet by 0.3 m;
    - Yagis stand near the ridge or the slab's corner, 2 to 4.5 m tall;
    - the old dish stands on the ground 1.2 m off an east wall.
- **Page**: `src/render/aerials.ts` (like acUnits.ts). The Rust `Aerials` struct keeps each chunk's records, with each
  instance's matrix and aInst made when the chunk arrives. `select(view pack of 33 floats, camera xyz, near, mid,
  far)` runs on refresh (8 m of travel or a viewCull.version change). It bins by 3D distance and copies its buffers
  into 9 InstancedMeshes (3 models x 3 levels) through memory views, as ladder.ts does.
  `Quality.aerials` = near metres: Low 0, Medium 0, High 25, Ultra 40. The middle level runs to 3.5x that, the far
  one to 200 m, and none beyond (0.8 m is 3.7 px at 200 m).
- **Expected cost** (to be measured through the queue): at most 9 draws plus near/middle shadow casters. Near dish
  about 600 triangles, middle about 120, far about 14, Yagi about 30 at every level. Nothing a frame but a refresh
  every 8 m. No download.
- **Remesher**: not used. The meshes are made to measure at each level from their formulas, so his remesher would
  only lose shape on tubes and ribbons. Say so to Kobina.
- **Editor**: BuildingEdit `aerials` (count; -1 auto, 0 none) on the building's Properties. Check src/editor/ui/panel
  first.

## What was built (14-15 Dec 2026)

Mostly as the design above, with these differences:
- **The old dish stands on a flat slab, never on the ground.** compound-ground owns the yard ground's height, so
  nothing of mine stands on it. 4% of planned/estate flat roofs, 1% elsewhere.
- **Triangles at near / middle / far**: dish 1,004 / 194 / 44; old dish about 1,150 / 186 / 46; Yagi 198 / 150 / 32.
  At the far level the dish keeps its rim outline, pipe and LNB arm; the plates and the coax down the wall are dropped.
- **Yagis point at an estimated bearing**: YAGI_AZ = 250 deg (lib.rs), plus or minus 9 deg each. I could not find
  where the GOtv/DTT transmitters stand relative to the city, so this is a guess for Kobina to correct. Dishes point
  at a computed bearing: DStv (Intelsat 20, 68.5 E) at azimuth 92.2 deg, elevation 12.7 deg; Multi TV (Astra 2F,
  28.2 E) at 100.2 deg, 56.3 deg.
- **Rates are estimates** from the Commons pictures of Nima and the other references above, not from a census. They
  are per typology times per district (place.rs: rates by TYP; CTX_DISH [1.0, 0.7, 1.0, 0.85, 0.3, 0.8]; CTX_YAGI
  [1.3, 0.6, 1.0, 0.5, 0.3, 0.9]).
- **Remesher not used**: the models are formulas made to measure at each level.
- **Editor**: a building's Properties has a "TV aerials" section with a satellite-dishes count (0-6, unset = generated)
  and a Yagi switch (generated / yes / no). They are written to world.json as BuildingEdit `aerials` / `yagi` and read
  by buildingDetail's placement call. It shows only where Quality.aerials > 0.
- **Nothing downloaded**: the props kit's scans are CC0 (props_textures.py) and already credited, so ATTRIBUTION.md
  is unchanged. New on the page: a 60 KB module, one program and its depth twin.

### TypeScript left, and why
- src/render/aerials.ts: three.js objects, the shader text, and copying Rust's lists into the instance buffers (two
  `set` calls a list on refresh). It cannot be Rust: these are GL and three.js calls.
- src/gen/aerials.ts: gathers each building's ring and plan into typed arrays inside buildingDetail's existing TS
  loop (a copy, no maths) and hands them to Rust once a job. It stays TS while buildingDetail is TS.
- src/editor/panels/aerials.tsx: UI.

### Files (all uncommitted, for Kobina's commit)
New, all mine:
- wasm/accra-aerials/ (Cargo.toml, Cargo.lock, src/lib.rs, src/models.rs, src/place.rs; target/ is ignored)
- src/wasm/aerials/ (the built module: accra_aerials.js, .d.ts, _bg.wasm, _bg.wasm.d.ts)
- src/gen/aerials.ts, src/render/aerials.ts, src/editor/panels/aerials.tsx
- tools/looks/aerials.mjs (look driver), tools/looks/aerialprof.mjs (frame A/B), tools/looks/aerialbench.mjs (Node CPU
  bench), tools/vite.aerials.config.ts (the jobs' server on :5363, HMR off)
- docs/worklog/aerials-session.md

My hunks in shared files (each a small insert; the rest of each file's diff is other sessions'):
- src/core/quality.ts: the `aerials: number;` field and its comment after `acUnits: number;`; ` aerials: N,` right
  after `acUnits: N,` on the four preset lines (0, 0, 25, 40).
- src/render/props.ts: `aerial: 40` in PROP (with its comment); the `aerials` hook after `carports`;
  `this.aerials?.setShown(on);` in setShown's building line; `this.aerials?.set(chunkKey, props);` after
  `this.ac?.set`; `t === PROP.aerial ||` in drawnElsewhere.
- src/gen/buildingDetail.ts: the import of AerialBatch/aerialsOn and `const aerialBatch`; `aerial: 40` in BPROP; the
  `aerials`/reset line after `const decks`; the `aerialBatch.add(...)` block after `decks.set(...)`; `!aerials &&` on
  the old dish line; the `aerialBatch.place(...)` line after tanksOnDecks.
- src/data/worldEdits.ts: `aerials?: number;` and `yagi?: boolean;` in BuildingEdit after `carport?`.
- src/workers/protocol.ts: GenInit `aerials?: boolean` after carportForce.
- src/workers/gen.worker.ts: the aerials import, `setAerials(m.aerials === true);`, and the `aerialsLoading()` await
  before buildBuildingDetail.
- src/main.ts: the Aerials import; `aerials?: Aerials | null;` in the api type; `aerials: q.m5 && q.aerials > 0,` in
  pool.init; the `const aerials = ...` and `props.aerials = aerials;` lines after `props.ac = acUnits;`; the load after
  `ready`; `api.aerials = aerials;`; `aerials?.update(camera, renderer);` after `acUnits?.update`.
- src/editor/panels/building.tsx: the aerialsSection import and call after groundSection; `aerials: -1, yagi: ''` in
  the reset's data.
- src/editor/modules/buildings.tsx: the aerialsData/aerialsEdit import and calls after openingsData/openingsEdit.
- tools/build-wasm.mjs: the `aerials` CRATES entry after tops.

### Faults found and fixed
- 15 Dec: load threw "reading 'clone'" (the warm-up indexed geometry 9 of 0..8): the far warm mesh is now index 6. It
  showed in another session's look run. The page carried on, but no aerials were drawn.
- The shader patch first hooked `#include <beginnormal_vertex>`, which the kit's material doubles inside its unused
  float branch, and `#include <normal_fragment_maps>`, which the kit replaces. The shape now goes in before
  `defaultnormal_vertex`, and the rods' round normal goes in before the kit's normal map.

## Look 1 (High, 15 Dec 2026, job 20261214T214151-roof-antennas-look1; shots docs/screens/looks/aerials/a1, 188)

0 page errors. Aerials within 260 m: Nima 540 (181 on walls, 237 on pipes or slabs, 3 old dishes, 119 Yagis), Legon
360, Madina 284, Jamestown 120. Draws 1 to 9.
CPU bench (Node, the built module): `place` 0.282 ms a chunk of 600 buildings (828 aerials); `set` 0.071 ms a chunk;
`select` 0.133 ms a refresh over 49,698 held.

What was wrong, shot by shot (the sheets and full-size crops looked at):
- **Every dish's face was striped and blotched**: dark with white specks in shade, grey with rust spots in sun. Cause:
  the dish used the painted corrugated sheet scan (chipped paint, corrugations). Fixed: the plastic scan, painted all
  over (models.rs DISH).
- **Pipes and masts were striped**: the "galvanised" kit layer is corrugated roofing. Fixed: the bare steel scan
  (layer 11) for pipes, arms, booms and elements; the shader's zinc dulling and rust follow it.
- **A bar ran across the front of the dish**: the two back ribs were straight chords between rim points, and a chord
  of a paraboloid passes in front of its middle. Fixed: each rib now follows the back of the dish in four pieces,
  16 mm behind it.
- **Wall dishes cut into the eaves** (Nima a0: the top of the dish through the fascia). The foot stood 0.95 m under the
  wall's top, but the head reaches 0.74 m up (0.79 m turned up for Multi TV; 4/3 that for the 80 cm dish). Fixed: the
  foot now stands DISH_HEAD_TOP (0.80, held by a test) times the scale, plus 0.12 m, under the wall's top.
- **A wall dish stood under a porch roof** (Legon a0). Fixed: no wall bracket on the front door's wall (where porches
  and canopies stand), nor on shared walls (aerialWalls in src/gen/aerials.ts).
- The Yagi read right at near range (boom, 11 directors, folded dipole, reflector, against the sky).
- The old dish read right on its slab (grey and rust, 56 deg up, on a plate and a rusty pipe).
- **The driver's own faults**, fixed:
  - the down views took the height above the sea as the height above the ground, so they sat at the wrong heights;
  - the eye views at a site's middle landed against walls;
  - the near rings aimed at the foot of a Yagi's mast, not its head;
  - the "below" view of a slab mount stood inside the building;
  - a wall dish's ring went round to the inside of the wall.
- Not seen well enough to judge, so look again: dishes from 30 to 150 m (a handful of pixels), and the far level from
  above. From 60 m up and 70 m off, the dishes in the obliques show as small dark specks (the far level, edge-on and in
  shade). Look2 is to check this after the surface fix.

## Rework: Kobina's dishes and the mounts (15 Dec 2026, late)

Kobina, 15 Dec 2026, on the coded dishes: "i don't like the satelite dishes you made they look like crap", with four
asks: (1) his three dish models from the drive, their brands replaced with the Asstv logo he attached; (2) the mesh
dish only on concrete roofs or the concrete parts of roofs, and very rare; (3) the small dishes' turn and tilt set by
the editor and at random, never pointing down, so they do not all look the same; (4) dishes and antennas only on
concrete parts of roofs, fascia boards or the sides of buildings, never on roofing sheets or tiles, never on windows.
The look2 and cost1 jobs were withdrawn from the queue before they ran.

### What changed
- **Models** (tools/aerials/dishes.py, Blender, reads the drive only):
  - white: davidtsoenyane's "DSTV Dish" (Sketchfab Standard), 0.60 m.
  - blue: Majorwillsstudio's "DSTV DISH" (CC BY 4.0), 0.80 m.
  - mesh: CGAxis's "Black Satellite Dish", 2.4 m, on a tripod.
  - Each is turned to the game's axes, with the head split from the bracket and a pivot on the clamp.
  - The white dish's bracket arm is lengthened by 17 cm. As made it allowed only 5° of turn; now it turns ±55°.
  - The blue dish is decimated from 294,000 triangles to 7,230. Its bolts and cable were most of them.
  - A coded post (on slabs) and far forms are added to each.
  - public/textures/dishes.bin: 0.9 MB.
- **Textures** (tools/aerials/dishtex.py):
  - The old logos are painted out by inpainting. The white dish also gets its scratched grain put back over the patch.
  - Asstv goes on each dish front, upright as seen from in front: blue on the white dish, white on the blue dish.
  - The logo art is saved cropped as public/brand/asstv.png and asstv-white.png.
  - The mesh dish is painted black over ambientCG PaintedMetal006 (CC0), keeping only the cores of the rust.
  - Ten layers: dishes_{albedo,normal,orm}.ktx2, 347 + 496 + 82 KB.
- **Middle level** (tools/aerials/dishmid.py, using his remesher tools/houses/acremesh as it is). Head and bracket
  are done apart, so the middle level turns its head too:

  | Part | Triangles |
  |---|---|
  | white head / bracket | 315 / 90 |
  | blue head / bracket | 398 / 78 |
  | mesh frame | 640 |

  The mesh dish's surface is a coded bowl of 198 triangles. dishmid.bin is 94 KB; its textures are 63 + 321 + 53 KB.
- **Triangles per dish level, near / middle / far:**

  | Dish | Near | Middle | Far |
  |---|---|---|---|
  | white | 2,952 | 429 | 74 |
  | blue | 7,229 | 500 | 74 |
  | mesh | 8,860 | 838 | 174 |

  The mesh dish is selected at twice the others' reach.
- **The coded dishes are deleted** from wasm/accra-aerials models.rs. Only the Yagi is still coded.
- **Placement** (place.rs, rewritten; P 14 → 18). Each small dish is white or blue (45/55) and mounted on one of:
  - a wall bracket on a **pier**. The piers come from the facade shader's own bays: openings.ts facadeBays, ported to
    Rust as `bays()`, with the same seed byte and edge numbering. The head's swept half-width must fit the pier, so
    it never sits over a window.
    - The pier is under the eaves by 0.3 m (pitched roofs: the fascia hangs 0.225 m) or under the slab by 0.12 m.
    - The dish's bottom must be at least 1.9 m off the ground.
    - Shared walls, the front door's wall and curtain walls (no piers) are excluded.
  - the **fascia board** of a pitched roof that has one and no gutter (the plan comes from typology.ts planRoofParts,
    as the roof parts kernel gets it). The plate sits on the board's face at the overhang's edge. On a gable roof only
    the long walls qualify, because the gable ends have barge boards.
  - the **outer face of a parapet** of 0.3 m or more (flat and secret roofs).
  - a **post on a flat slab**, 0.5 to 2.2 m in from the edge, lifted over the parapet.

  Never through a roof sheet or tile: the pipe-through-the-roof mount is gone.
- **Yagis**: lashed to a wall at a pier, standing off the eaves, or on a plate on a flat slab. The through-the-sheet
  mast is gone.
- **The mesh dish**: on flat slabs (style 0) only, at least 2.05 m in from every edge, on house types 0 to 4 of
  100 m² or more:

  | Areas | Share of slabs |
  |---|---|
  | planned and estate | 0.8% |
  | elsewhere | 0.25% |

  The test over 4,000 slabs found it on under 2%.
- **Turn and tilt**:
  - Each small dish's turn is up to ±55° off its wall's outward way. Often it is aimed near DStv's azimuth (92°), as
    installed.
  - Its tilt up is 0 to 22°, mostly low. The editor allows up to 40°. It is never negative: the variant stores it
    unsigned.
  - On a post, the whole mount takes the dish's heading.
  - Variant bits: 8-14 turn, 15-19 tilt, 20 on a post.
  - The editor sets them per building: "Dish turn °" (−55..55) and "Dish tilt up °" (0..40), with a "Turn and tilt
    at random" button. They are written to world.json as BuildingEdit.dishYaw / dishTilt.
- **Renderer** (src/render/aerials.ts): a dish material reading the texture arrays (the AC units' way).
  - The vertex shader turns and tilts the head about its pivot, keeps the post only on a slab and lets its foot down
    by the lift.
  - The mesh panel is cut to its mesh near (1.2 cm cells) and drawn as a 4×4 ordered dither of the wires' share
    (59%) once the cells are under a couple of pixels.
  - The far level reads its layer at mip 5, flat.
  - Age adds yellowing, run-off and dust. The street lights light the dishes at night.
  - It has a shadow-depth twin. Two programs are warmed: the Yagi's kit and the dishes'.
  - There are 12 lists (4 models × 3 levels).
- **Reading the bins is Rust** (dishbin.rs, the `DishMesh` wasm class): the dishes.bin and dishmid.bin parsing, by
  the CLAUDE.md rule.

### Tests (cargo test, 10 pass)
- `dishes_go_on_piers_not_windows`: 300 buildings, every wall dish's head clear of the windows either side and under
  the fascia.
- `fascia_dishes_sit_on_the_board`; none on a board with a gutter.
- `slabs_take_posts_and_mesh_dishes_are_rare`: the posts reach the slab, and the mesh dish is well in from the edges
  and on under 2% of slabs.
- `the_editor_sets_count_turn_and_tilt`; `random_tilt_never_points_down`; `no_dish_on_a_shared_wall_or_a_curtain_wall`.
- `a_dish_keeps_its_turn_and_tilt`; `select_bins_by_distance`.
- `reads_the_built_files`: every model and level parses.

`npx tsc --noEmit` for the whole tree: 0 errors.

### Checked so far, and not yet
- Checked: Blender renders of the textured dishes, front and back (scratchpad prev/tview.jpg). Asstv reads upright and
  unmirrored, and the old logos are gone.
- Checked: binview renders of dishes.bin: the head turns on its pivot, the post stretches, the far forms.
- **Not yet seen in the game**: job 20261215T234238-roof-antennas-look3 (High, then Ultra) is queued. Until its shots
  are looked at, nothing here is called done.
- **Not measured**: job 20261215T234239-roof-antennas-cost2 is queued.
- Open:
  - CGAxis's free-model licence for use in a game is to confirm (marked in ATTRIBUTION.md).
  - With Quality.roofParts off, a fascia dish would hang where no board is drawn. On High and Ultra roofParts is
    150 m, past the dishes' reach.
  - The parapet dish assumes the parapet's outer face is flush with the wall.

### Files of this rework (uncommitted)
New, all mine:
- tools/aerials/dishes.py, dishtex.py, dishmid.py
- wasm/accra-aerials/src/dishbin.rs
- public/brand/asstv.png, asstv-white.png (git-tracked folder)
- The built data is git-ignored: public/textures/dishes.bin, dishes_*.ktx2, dishmid.bin, dishmid_*.ktx2.

Changed, mine: wasm/accra-aerials/src/{lib.rs, models.rs, place.rs}, src/wasm/aerials/*, src/gen/aerials.ts,
src/render/aerials.ts, src/editor/panels/aerials.tsx, tools/looks/aerials.mjs.

My hunks in shared files, added to those listed above:
- src/gen/buildingDetail.ts: the import now also takes `aerialParts`. The `aerialBatch.add(...)` call gains
  `aerialParts(bp), bp.wallCls === CLS.glass,` and `ae?.dishYaw, ae?.dishTilt`.
- src/data/worldEdits.ts: `dishYaw?: number; dishTilt?: number;` with their comment, after `yagi?`.
- src/editor/panels/building.tsx: `dishYaw: -999, dishTilt: -1,` in the reset's data after `yagi: ''`.
- ATTRIBUTION.md: the section "The satellite dishes", after the air conditioners'.

### TypeScript left in what this rework touched
- src/render/aerials.ts: three.js objects, the GLSL text, the fetches, and the instance-buffer copies.
- src/gen/aerials.ts: copies into typed arrays, plus `aerialParts`, which calls typology.ts planRoofParts, the same TS
  function the roof parts kernel's plan uses (porting it alone would make two copies of the rates).
- src/editor/panels/aerials.tsx: UI.

## Left to do
1. Look 3 (job 20261215T234238-roof-antennas-look3: High, then Ultra): look at every shot (the dishes on piers, fascias,
   parapets and posts; the logo; the mesh dish; turn and tilt), fix, shoot again.
2. Frame A/B (job 20261215T234239-roof-antennas-cost2: High and Ultra), then the perf-gate report here.
