# Openings session: doors, windows, porches, garages, carports (12 Dec 2026)

Kobina, 12 Dec 2026: "let's move on to the building's other settings. balconies, doors, windows, porches, garage etc.
each of these should be customisable." Balconies have their own session (`docs/worklog/balconies-session.md`); this one
is doors, windows, porches, garages and carports, in that order. Research: `docs/research/houses/parts-research.md`
(§3 doors, §4 windows, §5 porches, §6 garages and carports, §9 defaults by era).

## Step 1: doors and windows (Quality.openings)

### How it works

- **Planned once a building, in the gen worker** (`src/gen/openings.ts`): `planOpenings()` picks the building's era
  (A colonial bungalow, B post-independence modern, C storey house, D contemporary) from its type, district, roof and
  storeys, then the door (kind, grille gate, fanlight, brass, colour, age, wall, bay), the windows (kind, glass tint,
  frame colour, sills, hoods), the bars (pattern, storeys, colour, rust) from the research's shares by era. Every
  editor field overrides its part. Houses only (compound, bungalow, villa, block, unfinished, mixed); other types keep
  the shader's own look (kind 0).
- **A record a building**, 12 RGBA8 texels (`writeRecord`; layout in the file's head), in one records texture
  (`src/render/openings.ts` OpeningsStore: 1,536 texels wide, rows allocated per chunk, grown by doubling, updated by
  row ranges) with a 16 x 16 page table by chunk (ci & 15, cj & 15).
- **A tag a vertex** from the roof kernel (`wasm/accra-gen` roof.rs `Mesh::open`, lib.rs `set_open_tag`): [outer-ring
  edge (255 none), the building's index in the chunk (12 bits), ci & 15, cj & 15 | 128]: `aOpen`, 4 bytes a vertex.
- **The vertex shader looks the record up** (`OPENINGS_VERT`: the page, then three texels) and passes the door, the
  windows and where the record is on as flat varyings; the fragment shader fetches only a colour, and only in a door,
  frame or bar pixel. The first version fetched per pixel: +0.9 ms at street level and +1.1 ms from 300 m (Ultra).
- **The facade shader draws them** (`src/render/openingsGlsl.ts`, included in `FACADE_GLSL`, materials.ts): doors by
  kind (timber double and single with panels and grain, pressed steel single, one and a half and double, aluminium
  and glass, flush), the grille gate over a door, the fanlight, handles; windows by kind (aluminium sliders with the
  meeting stile and the net sash, glass louvres on their carriers at 135 mm, casements with a top light, picture glass,
  timber shutters shut or open); seven bar patterns over them, rusting low; sills (render, tile) and hoods (sunshade,
  surround, keystone arch); the glass's tint into the glass block (clear, bronze, grey, blue and silver reflective,
  green, obscure). The wall's finishes, relief and weathering stay off the openings (`fOpen`).
- **Ultra (OPENINGS 2)** sets the glass and the door back 0.12 and 0.10 m in their reveals by parallax (the view across
  the wall, computed before `facade()` from derivatives), the reveal in the wall's colour in shade, faded out by 25 to
  40 m.
- **The balconies session's seam**: `facadeBays()` (the shader's bay layout in TS) and `addBalconyDoor(rec, edge,
  bay0, bay1, floorMask)`: up to four spans, each a glazed sliding door to near the floor. Message sent to that session.
- **The door canopy** (`src/gen/buildingDetail.ts`, the houses session's file, one hunk): follows a door set in the
  editor (`doorCanopy`), none where the door is taken away.

### Quality.openings

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| openings | 0 (M0 shells) | 0 (M0 shells) | 1 flat in the facade | 2 set back in their reveals |

0 means no attribute, no texture, no define: the shader as before. `?qset=openings:0` for an A/B with a reload;
`openings.ts OPEN_LIVE.uOpenOn = 0` draws every building as without on the same programs (the profiler's switch).

### The editor

`src/editor/panels/openings.tsx` (`openingsSections`, in `building.tsx` after the balconies): Doors and windows (era),
Front door (kind, colour from the finishes or its own, age, wall by side, place along the wall, grille gate,
fanlight), Windows (kind, glass, frame, sills, hoods), Burglar bars (pattern, storeys, colour). Data: `era`, `door`,
`windows`, `bars` in the entity's data and in `BuildingEdit` (world.json); `openingsData` / `openingsEdit` in
`modules/buildings.tsx`. Reset clears them.

### Tools

- `tools/looks/openings.mjs`: loads the game with `?opendbg=1` (each chunk mesh then carries its doors' spots),
  picks doors of each kind round a place and shoots each (front, close, obliques, grazing, windows beside it, mid,
  round the house, from the air, straight down), each view moved to a clear sight line. Shader errors end the run.
- `tools/looks/openprof.mjs`: the frame with and without on one page (uOpenOn), interleaved rounds, six poses.
- `tools/looks/openvcount.mjs`: vertices and attribute bytes of the chunks on a page.

### Measured

On the M3 Pro, 1080p, uncapped, `tools/looks/openprof.mjs` (with and without on one page, interleaved rounds, the
median of 240 frames each, the paired difference). **The machine was loaded throughout** (load average 6 to 15:
Kobina's browser, Spotlight, media analysis, other sessions), frames 35 to 60 ms against about 20 on a quiet machine,
so the run-to-run noise is about 1 ms. Treat these as rough.

| Pose | First version (fetch a pixel) | Now (lookup a vertex, 200 to 280 m reach) |
|---|---|---|
| Ultra, street at a door | +0.82 ms (paired +0.91) | +0.47 ms (paired +0.20) |
| Ultra, drone 22 m | +0.94 (paired +4.38, noisy) | +0.73 (paired +0.73) |
| Ultra, city from 300 m | +0.54 (paired +1.13) | +0.07 (paired -0.17) |
| High, street at a door | | +0.64 (paired +0.42) |
| High, drone 22 m | | +2.63 (paired +3.39): noise (rounds 31 to 44 ms) |
| High, city from 300 m | | +1.13 (paired +1.54): noise; nothing is drawn differently there |

- Draw calls and triangles: unchanged (the same meshes, one more attribute).
- Programs: none added. The define changes the building program; a preset has one of it.
- GPU memory: the tag, 4 bytes a vertex: Ultra at Legon, 116 chunks, 1.77 M vertices: +7.1 MB (+13% of the
  buildings' attribute bytes). The records texture: 1.5 MB to start (256 rows), doubling as needed; a building is 48
  bytes. Inside High's 50 MB and Ultra's 100 MB.
- Main thread: a chunk's records copied into the texture when it shows, its rows as update ranges. Not measured yet.
- Worker: planOpenings a building (a few table picks) in the chunk build. Not measured yet.
- Ultra fits its 1.0 ms allowance at these poses. High's allowance is zero by the budgets (High has not met its gate
  since October) and its numbers here are noise: **High needs a quiet-machine run before it can be called inside**.

### Look check, so far

Shot in the game (`tools/looks/openings.mjs`, `docs/screens/looks/openings/t3` to `t7`, `h1`; git-ignored): doors of
every kind (timber double and single, steel single, one and a half and double with the grille gate, glass, flush) from
the front at 4 and 1.8 m, 45° both sides and grazing; the windows beside them (sliders, louvres, bars of every pattern,
sills) at eye level; the house from 60 m in the air; Ultra and High. Fixed on the way: bare-block walls painted their
finish, mortar lines and relief over the door (nearly invisible), now kept off (`fOpen`).
**Not yet looked at**: night (lit glass, the glass door's room), upper floors close, hoods (none fell in the sample),
shutters and casements close, obscure and reflective glass close, the 200 to 280 m change-over from a moving camera,
a reshaped outline's door, the editor panes in the running editor.

### Open

- Porches, carports, garages: steps 2 to 4.
- Hero (authored) buildings: their own facades; not tagged yet.
- Placed buildings' door spots (debug only) are not merged into `openDoors`.
- Dev server on :5331 started by hand (this session could not add a `.claude/launch.json` entry: the hook refused).

## Step 2: porches (Quality.porches)

### How it works

- Planned in the building detail job beside the balconies (`src/gen/balconyChunk.ts` calls `planPorch` right after
  `planBalconies`), from the openings' plan (the era; the door's wall and bay) and the seed, the editor's
  `BuildingEdit.porch` over it (`src/gen/porches.ts`).
- Kinds by era (§5 of the parts research; shares are estimates): A verandah 70 / slab 30, B slab 75 / canopy 25,
  C columns 60 / giant 25 / slab 15, D canopy 60 / slab 25 / giant 15. Houses only (unknown, bungalow, villa,
  compound), with a door. Share with one: A 75%, B 45%, C 60%, D 50%.
- A porch is one plan of the balconies' SPEC floats with shape 7. `wasm/accra-gen/src/balcony/porch.rs` (a child
  module of balcony.rs; three lines there hand shape 7 over) lays it out in the balconies' own parts: plinth and tiled
  floor, steps (full width or a flight at the door), Tuscan / plain round lathes on square bases, square piers or slim
  steel posts, the roof slab with soffit, drip and fascia, rails in any balcony rail style (a gap at the door's
  flight), a breeze-block screen (the perforated card) at either side, a rail round its roof. Drawn by the balconies'
  renderer: no draw call, program or mesh of its own.
- Under a first-floor balcony over the door, the balcony is the porch's roof (columns to its slab's foot, its depth at
  most the balcony's); a giant porch stands in front of it; a canopy goes under it.
- The floor at the building's datum, raised to the ground along its wall (at most 0.35 m), steps of 0.16 m down to
  the ground in front.
- **Room** (`src/gen/porchRoom.ts`): the first shots had a porch through the compound wall and into the street. Once
  a chunk, the compound walls of the chunk and its neighbours (the walls tile, fetched once and cached in the worker)
  and every outline go into a 4 m grid; a porch reads the cells in front of it, keeps 0.6 m (a canopy 0.3) clear past
  its steps, is made shallower or narrower about the door until it fits (a verandah's ends meet the walls that join
  the house's corners), and is left out below 1.3 m (a canopy 0.9).
- The houses session's door canopy (`buildingDetail.ts` doorCanopy) is left out where a porch stands.

### Quality.porches

| Preset | Value | |
|---|---|---|
| Low | 0 | none |
| Medium | 0 | none (balconies are 0 too) |
| High | 1 | within the balconies' 250 m, fine parts to 60 m |
| Ultra | 1 | within 400 m, fine parts to 100 m |

Needs `Quality.balconies > 0` (the renderer). `?porch=kind:columns,posts:square,...` forces every house's porch for the
look checks.

### The editor

Properties, a Porch section: on/off, kind, width, depth, columns (Tuscan, round, square, steel), columns across, rail,
side screen, a rail on its roof, steps the whole width, slab / column / floor / rail colours, age, "as generated".

### Measured

`tools/looks/balconyprof.mjs --balc=on:false` (balconies forced off, so the balconies' renderer holds the porches
alone; shown and hidden on one page, 240 uncapped frames a side, paired), 1080p, the M3 Pro, load 4.5 to 7:

| Pose | Ultra | High |
|---|---|---|
| Legon street, a porch 5 m off filling a fifth of the screen (69 porches, 1,159 parts in range) | **+1.05 ms** (8 pairs, 0.92 to 1.65; a quieter run: frames 19 ms) | +0.44 (noisy) |
| Legon 12 m up | +0.33 | +0.61 (pairs -0.5 to +0.9) |
| Legon 60 m | about 0 (two pairs of 4 hit by stalls) | |
| Nima street (75 porches) | +0.02 (8 pairs) | +0.12 |
| Nima 22 m | +0.21 | +0.12 |

- **Where the 1 ms goes: the pixels the parts cover, at the balconies' material's cost per pixel.** Hiding only
  the porches' shadows: no change (+1.15). Drawing them before the buildings (renderOrder -1): no change (+1.16).
  The coarse parts' `discard` compiled out: no change (+1.13). The same parts in a plain material: +0.04 (the parts
  then collapse: only says it is the material's work, not the geometry's). About 2.5 ns a pixel over ~0.4 M pixels.
  A balcony filling the screen costs the same (the balconies session's material, `src/render/balconies.ts`).
- Draw calls: +13 a frame averaged over the shadow cascades' three-frame cycle (a single frame reads anywhere from -100
  to +120, by which cascades redraw in it). No program added (shape 7 is a plan, not a material).
- Triangles: 985 boxes (12 each), 96 lathes (192 each): about 30 k, times the passes.
- GPU memory: the parts, 64 bytes each, in the balconies' buffers: ~75 kB for 1,159.
- Worker: planPorch a house (a few table picks, a room query reading a few cells) and porchRoomChunk once a chunk
  (every wall and outline segment of the chunk into the grid, the walls tile fetched once and cached). Not timed yet.
 --url=porch=kind:<k>` (straight on at 9 m and 45° both sides, both sides at
5 m, low, under the roof looking up, at the door looking out, from above), Ultra, Legon (`p1`, `p2`, `pk_*`):
columns (Tuscan on plinths, tiled floor, a step, the slab's shadow on the wall), slab with bars and screens both
sides, giant (on a one-storey house: the same as columns there), verandah (square piers, low wall, gap at the door),
canopy (thin slab, two steel posts). Fixed: through the compound wall (room), the floor under the ground (raised to it),
verandahs dropped (narrowed instead).
**Not yet looked at**: High; night; a giant porch on a storey house with its balcony behind; a porch under a balcony
in the game; a pediment (none: the parts have no triangle); the editor section in use; the change-over at 250/400 m.

### Porches' 1 ms, follow-up (13 Dec)

The balconies session bisected its parts material at my pose (`balc=on:false`, 7 to 9 interleaved pairs, Ultra
1080p): as it was +1.04 ms; a sin-free hash for its weathering noise +0.87 (kept, in `src/render/balconies.ts`); one
sky-light lookup for rough parts +1.14 (no gain, dropped); a colour-only fragment +0.73 to +1.61 (noise about half a
millisecond). So a porch up close is now about **+0.85 ms** at Ultra, and what is left is covering those pixels (post
passes on a near surface), not its shading. The rest would come from fewer or smaller parts or a shorter range. Not
re-measured by me yet: the machine ran at load 7 to 9 with frames of 22 to 40 ms (see carports, Measured).

## Step 3: carports (Quality.carports)

### Kobina's corrections, and what they changed

The first carports (12 Dec, a mono-pitch, an arched one and an RC slab, put just inside the vehicle gate across the
drive) were wrong twice over:

- "these car ports look ugly lmao. car ports in ghana don't even look like that. stop making them. google for photos
  of carports and make them like that": `Quality.carports` set to 0 on every preset; nine photos of Accra carport
  firms' work (Google Images, "carport ghana house": `docs/screens/looks/carports/refs/`, git-ignored) and the models
  remade after them.
- "nobody puts a carport right after their entrance ... how will they enter their house if a car if parked there", then
  "carport are usually by the right or left wall of a house. orthogonal to the entrance": the placement remade, below.
- "if there's anything you're doing that can be moved to rust/wasm, do it": the whole search is Rust (`yard.rs`).

### How it works

- **Where** (`wasm/accra-gen/src/yard.rs`, `Yard::carport`; glue in `src/gen/porchRoom.ts`, the gen worker's one
  `Yard`): once a building-detail job, the compound walls and their gates (walls pack), every building's outline (the
  pack, the editor's reshaped ones), the road surfaces (carriageways, pavements, shoulders: the road pack `r_*`, which
  the buildings' pack does not hold) and the plants over 2 m (plants pack) go into a 4 m grid. Per house with a vehicle
  gate (2.4 m and wider, within 30 m): its front is the wall its door is in (`doorSpot`, the door the openings plan
  gives), else the wall nearest the gate; its side walls are those at right angles to it (within 0.3 of square),
  2 m long or more, the one nearer the gate first. The carport goes along a side wall, 0.5 m out (eaves), its open end
  to the front, from 0.8 m ahead of the front corner back to 1.6 m behind it, as deep as fits (4.6 to 5.65 m): free of
  walls, houses, road surfaces and other carports across its width along its whole depth; 3 m of free ground in front
  of it (a car's run); no compound wall between it and the gate (same yard); 1.8 m clear of the door, 2.2 m of the
  yard tanks, out from under tree crowns. Its outline is then placed, so what comes after keeps clear of it.
  Houses of one or two floors only (a block of flats parks in its yard; its balconies came down to a carport's roof).
- The frame at each side wall is square and local to its front corner: in world coordinates (8 km out) a wall a
  degree off square put carports 9 to 20 m from their houses (look check r8; test
  `carport_by_a_skew_house_far_from_the_origin`).
- `Yard::placed_hits(ring)`: whether a footprint overlaps a placed carport. The balconies session calls it in its
  planner (`src/gen/balconies.ts`): a first-floor balcony over a carport becomes a juliet (0.4 m), its door kept.
- **What** (`src/gen/carports.ts`): kind by the house (storey houses and villas lean to the steel ones, bungalows to
  the fabric), single 3.2 m or double 5.8 m, colour from the kind's list, depth step and age: one record
  (`BPROP.carport` = 36, 6 floats) among the chunk's props. Models in `src/render/carports.ts` after the photos:
  cantilever (ref1, ref9: box posts down one side, curved rafters on struts, ribbed sheet), arched (ref3 to ref6: four
  posts, arched polycarbonate), flat (ref7: posts at the back, smoked panels on a frame hung from rods), tensile (ref2:
  white tube posts and arms, a fabric pillow). Polycarbonate and fabric undersides are their colour brightened so they
  read lit from below (the props' material, no shader of its own).

### Quality.carports

A range in metres: within it the full models, beyond it a far form. **0 on every preset** until Kobina has seen the
remake; the proposal stays High 120, Ultra 200 (Low, Medium 0). Tests: `--qset=carports:200`.

| Model (single / double) | Near triangles | Far |
|---|---|---|
| cantilever | 1,038 / 2,056 | 32 / 44 |
| arched | 1,396 / 1,796 | 56 / 56 |
| flat | 308 / 394 | 36 / 46 |
| tensile | 380 / 456 | 56 / 76 |

### Measured

- Counts at Ultra, range 200: Legon street 6 near and 63 far carports, 12 draws (props' material, shadows included);
  Nima street 0 near, 8 far, 4 draws. About 11 k triangles near, 3 k far, times the passes. No program added. GPU memory:
  16 small geometries and the instance buffers, under 1 MB.
- **Frame time: not measured cleanly.** `cpab.mjs` (scratch: carports shown and hidden on one page, 6 to 8 interleaved
  pairs of 240 uncapped frames, 1080p) ran with the machine at load 7 to 9: frames 22 to 40 ms on Ultra, pairs
  scattered by ±1 to ±12 ms (Ultra Legon street +1.35 / -0.24, Legon by a carport +0.76 / +0.48, 60 m -0.53 / +0.92,
  Nima -0.72 / +0.36; High +0.25 to +2.52). Chrome's GPU timer read 69 to 107 ms for those frames (not usable). To be
  run again on a quiet machine. From the porches' finding, expect a carport filling a fifth of the view to cost about
  what a porch does (its pixels' post passes), and the far forms nothing measurable.
- Worker: the yard gather (walls, outlines, roads, plants) and the search are Rust, once a job and once a house. Not
  timed yet.

### Look check (13 Dec), Ultra, day

`tools/looks/carports.mjs` (15 views a carport: street straight and 45° both sides, both sides, behind, under looking
up, under, above, air 40 m, 100 m and 250 m away, straight down from 25, 60 and 150 m), Legon (8061,2652: r9, r10) and
Nima (3020,-1573: r11), sheet against the photos `docs/screens/looks/carports/carports-sheet.jpg` (git-ignored).

- Fixed on the way: a carport outside its compound and on the pavement in front of houses with no street wall (r4,
  r6: compound check, road surfaces); carports 9 to 20 m from their house (r8: the skewed frame); an arched carport
  under a block's first-floor balconies (r9: one and two floors only, juliets over carports); a fabric shade in front
  of a door (r2: door kept clear). The tensile underside's brightness turned down (1.7 to 1.35), the cantilever's foot
  plates made smaller.
- Now: each kind along a house's side wall between it and the compound wall, open end to the front, posts on the
  ground, roofs clear of walls and eaves.
- **Differences from the photos**: the photos' carports stand on a paved pad (interlocking pavers, ref1 to ref9); the
  game's stand on the yard's bare earth. The photos' tensile shades are mostly blue (the game's colour list has blue,
  teal, green, white; Nima's happened to be white). The flat one at Legon has a tree crown at its side.
- **Not yet looked at**: night, High, the far change-over at 200 m in motion, the editor's Carport section in use.

### Open

- A paved pad under each carport (the photos all have one): the ground's own paving, not a new texture; needs the
  grounds session's paver material or a decal.
- Frame time on a quiet machine, then Kobina's look and the presets' values.
