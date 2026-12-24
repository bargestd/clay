# Balconies session (12 Dec 2026)

Kobina, 12 Dec 2026: "another problem I see is with balconies. you only cover the front but not the sides and there's
only one shape plus not modern styles", and each part customisable. Started from the houses session
(docs/worklog/houses-session.md); sizes and shares from docs/research/houses/parts-research.md §2.

Before: the ordinary (M5) houses had no balconies at all; the authored buildings (HeroSpec `balconies`,
src/gen/hero/build.ts) a projecting slab with one rail, on the sides they list.

## What is built

- **Planner** `src/gen/balconies.ts` (`planBalconies`): per building in the generation worker, seeded, from its era
  (the openings' plan, src/gen/openings.ts), type, outline and storeys, with the editor's `BuildingEdit.balcony` over
  it. Types: houses, compounds, villas, blocks, shop-houses, midrises, hotels, two storeys or more. Shares: era A 40%,
  B 30%, C 50%, D 70%, flats 90%, shop-houses 45%.
  - Walls: front (always when it has any), left and right 20% each, back 15%, by their facing against the front edge;
    corner wraps round the front's far corner (square or rounded).
  - Shapes: projecting, semi-recessed (cheek walls, a hood on the top one), wrap, curved (bowed in plan), juliet,
    verandah (whole wall, on columns to the ground, posts up to the storey above). "Recessed" is drawn semi-recessed
    until the roof kernel can cut a real recess (see Open).
  - Layout: per bay (the middle bay, or two spread on a wall of five bays or more; a bay too narrow for a door takes
    two), the whole wall, or staggered (odd storeys one bay, even the next).
  - Storeys: every upper storey (70%) or the first only; a storey must have its wall above the slab.
  - Rails by era (A balusters, timber; B bars, solid parapets, horizontal bars; C balusters, ornamental, glass on posts;
    D frameless glass, glass on posts, horizontal bars, perforated, slats, louvres), heights 0.95 to 1.05 m.
  - Slab edge (slim on D, band on A and C, picture frame on half of B), supports (verandahs' columns; brackets or
    columns under deep C slabs), planters (30% of D), colours (slab in the wall's colour or a contemporary grey/white;
    rails by kind), age by era.
  - The door behind each: `addBalconyDoor` (the doors session's openings record) on the bays and storeys it covers; the
    facade shader paints a glazed sliding door there. Planned again in the shell's job for that
    (`balconyDoorsFor`, one call in buildingsM5.ts planRecord), the same seed so the same plan.
- **Layout** `wasm/accra-gen/src/balcony.rs` (`BalconyLayout`): each plan (28 floats) laid out as parts, a record of
  16 floats each, in seven lists (coarse boxes, fine boxes, coarse lathes, fine lathes, cards, far cards, glass), and an
  index a balcony (centre, radius, its run in each list). Slab (strips for a bowed one, a fan of wedges for a rounded
  corner), edge band, rail along the slab's edge and back to the wall at each end, the rail's own parts by style
  (plinth, top rail, posts every 2.2 m, balusters at 180 mm; bars at 120 mm; slats at 90 mm; louvres, horizontal bars;
  glass in a channel or between tube posts under a top rail; ornamental and perforated panels), cheek walls and hood,
  planters, brackets, columns.
- **Job** `src/gen/balconyChunk.ts`: in the building detail job (`gen.worker.ts` bdetail), same buildings, same skip,
  the editor's outlines (`ed.geo`). Results go with the detail's (`GenChunkResult.balc`), attached by the building
  detail layer (`layers.ts` buildingDetailLayer's new third argument).
- **Renderer** `src/render/balconies.ts`: three archetypes stretched by the record in the vertex shader: BOX (taper,
  skewed depth, rising bottom), LATHE (8 sides, 12 rings, four profiles: bottle and double balusters, Tuscan column,
  tube), CARD (patterns cut out in the fragment shader: balusters, bars, slats as the far form; ornamental lattice,
  scrolls and sunbursts, perforated, laser cut as panels). Six meshes, one interleaved instance buffer each; the fine
  ones fade out by a dither over the last 15% of Quality.balconyFine as their cards fade in. Balconies chosen by
  centre (distance, viewCull) every 8 m or on a change, their runs copied. Small shadow casters ('props'), a depth
  material with the same corners and cut-outs. No tiled texture: colour, finish and weathering (streaks down the
  faces, dust on top, rust at the steel's feet, the soffit and its drip line, timber grain) from the part's place and
  age.
- **Quality** `balconies` (the range, m) and `balconyFine` (the fine parts' range): Low 0/0, Medium 0/0 (no M5
  facades there), High 250/60, Ultra 400/100.
- **Editor** a "Balconies" section in a building's Properties (`src/editor/panels/balcony.tsx`): on/off, walls, round
  the corner, storeys, layout, per wall, shape, rounded corner, depth, rail, rail height, slab edge, held up by,
  planter, slab/rail/trim colours, age, "as generated". `BuildingEdit.balcony` (src/data/worldEdits.ts), the entity's
  `data.balcony` (src/editor/modules/buildings.tsx).
- **Tools** `tools/looks/balconies.mjs` (the ring of views round the nearest balconies, `--balc=` forces a shape and
  rail on every building), `tools/looks/balconyprof.mjs` (shown against hidden, paired, per pose). Dev server
  `accra-balconies` on :5335.

## Look checks (12 Dec, Ultra, the Legon blocks at 8061,2652; shots in docs/screens/looks/balconies/, git-ignored)

Each style forced on every building with `--balc=` and shot from the street (five spots round it), from below the
slab looking up, and on the balcony (out, along, over the rail); the default generation shot from 28 m, 80 and 150 m,
straight down from 25, 60 and 150 m, and a 30 m oblique.

| Tag | Shape, rail | What the shots show |
|---|---|---|
| s1 | projecting, turned balusters, per bay | balusters, plinth, posts, top rail, returns to the wall; door behind |
| s2 | wrap, rounded corner, glass on posts | the slab round the corner as a curve, tube posts, rail, glass |
| s3 | curved (bowed), steel bars | bowed slab and rail, bars |
| s4 | juliet, ornamental | ledge and scroll panel in front of a full-height door |
| s5 | verandah, square balusters | whole wall on Tuscan columns, posts up; the top one had nothing on its posts: fixed (roof slab) |
| s6 | semi-recessed, solid parapet | cheek walls, hood on the top one |
| s7 | projecting, laser cut, staggered, brackets | first drawn as noise (read as camouflage): redrawn as quatrefoils and diamonds |
| s8 | wrap, timber slats, planter | slats, planter with leaves inside the rail |
| s9 | projecting, horizontal bars, picture frame | frame cheeks and hood, bars |
| s10 | projecting, louvres, round columns, whole wall | louvres, columns from the ground |
| ring | as generated | slabs and rails read from 28 to 150 m; from straight down only the slab edges show (eaves over them) |

Fixed after looking: the laser-cut pattern, the top verandah's roof, the frameless glass too faint from the street
(alpha 0.16 to 0.30 at face-on).

Still wrong: **a sawtooth of shadow steps on the wall under every slab** (the slab's shadow edge in the near cascade,
at a grazing angle). Not fixed; it is the shadow map's resolution against a thin caster. The 30 m oblique shows the
frameless glass rails barely at all. Not shot: night, Low/Medium (no balconies there), other districts' buildings.

## Perf (Apple M3 Pro, Chromium uncapped, 1920x1080; the machine under load from other sessions, frames 19-44 ms)

`node tools/looks/balconyprof.mjs`: balconies shown against hidden at each pose, 5 pairs of 240 frames, median of the
pairs' differences.

| Pose | Ultra | High |
|---|---|---|
| legon-street (eye level among balconied flats) | +0.51 ms; draws 360 -> 378; triangles 3.75 -> 4.91 M (all passes); 151 balconies, 5,388 parts | +0.32 ms (pairs -0.6 to +8.7, noisy); 312 -> 326; 2.74 -> 3.06 M; 60 balconies |
| legon-12m | +0.30 ms; 414 -> 452; 5.68 -> 6.66 M | |
| nima-street | +0.30 ms; 14 balconies | +0.01 ms |
| nima-22m | -0.11 ms (noise) | +0.25 ms |

Worker: the layout 1.3 to 5.2 ms a 500 m chunk (8 chunks round Legon), 0.33 to 0.88 MB of records a chunk held on the
page while the chunk is loaded. Main thread: the pick of balconies every 8 m of camera move (two passes over the index,
no allocation). Programs: 6 materials + 6 depth materials, warmed at load.

Per preset: Low 0 and Medium 0 (cost nothing: no renderer, no job); High 250 m (fine parts 60 m); Ultra 400 m (fine 100
m). Worst measured +0.51 ms on Ultra at street level among blocks of flats.

**Ultra's fine range cut 100 -> 60 m** (Kobina said cut and re-measure, 12 Dec). Measured on one page with the range
switched live (`Balconies.setFine`, `balconyprof.mjs --fine=100,60`, 7 pairs a pose), the machine loaded (frames 34 to
44 ms, load average 6 to 9, the dev page reloaded by other sessions' edits mid-run, those poses measured again):

| Pose | 100 m against 60 m | parts shown, 100 -> 60 |
|---|---|---|
| legon-street | +0.09 ms (pairs -14.3 to +2.3: noise) | 6,463 (triangle snapshot 5.12 M against 3.96 M) |
| legon-12m | +0.11 ms (one pair +15.7) | 4,549 |
| nima-street | -0.25 ms | 1,688 |

So the cut is not measurable in frame time here; it takes 440 to 660 parts out at the street poses (`band` shots).
The same run, balconies shown against hidden at 60 m: legon-street +1.21 ms (pairs 0.0 to +1.7, steadier than the
earlier +0.51 with 151 balconies: 220 were loaded this time and the frame was twice as slow), legon-12m +0.11,
nima-street -0.50 (noise). Most of the balconies' cost is then the coarse parts and their shadows, not the fine
parts. Look: `tools/looks/balconies.mjs --views=band --fines=100,60` shoots 70 m out with both ranges on the same
page; the two crops (band/b0, b1) cannot be told apart. Kept at 60 m on Ultra (as High). Not measured: a quiet
machine, the bench flight.
Bench flight: not run (the machine was loaded by other sessions' builds and pages).

## Loggias (real recesses, 12 Dec evening, agreed with the doors session)

- `wasm/accra-gen/src/cuts.rs`: a hole in an outer wall and the recess behind it. The wall is drawn as a grid of
  cells round the holes (same u and v as the whole quad, so the facade shader's bays and windows stay put); behind
  each hole the back wall on the same edge, class and u (the shader paints the balcony door there), the sides, ceiling
  and floor with open edge 255 and the party class (no windows). One test (the wall's area less the hole, the floor
  facing up); `cargo test --release` 25 pass.
- `roof.rs`: `Roofer.cuts`, `Mesh::vert_w` pub(crate), one branch in `wall_segments` for an outer edge with a cut.
  `lib.rs`: `pub mod cuts;`, `BuildingMesher::set_cuts` (7 floats a hole: building, edge, u0, u1, y0, y1, depth).
- Planner: a recessed balcony asks for a cut a storey (floor to 0.1 m under the next slab, 0.9 to 2.4 m deep, the
  balcony's depth); out front only a 0.12 m ledge and the rail at the wall's face, no cheeks, hood or supports.
  `buildingsM5.ts` planRecord gathers the chunk's cuts, `kernel.set_cuts` before the shells' `add`. Only where the
  openings are on (Quality.openings > 0, the shells' job plans them); without, recessed is drawn semi-recessed.
- Where no record is made (openings off, a building past OPEN_MAX): with the openings off, recessed falls back to
  semi-recessed (`balconyCutsOn`); past the cap, planRecord still runs for the cuts (no record written). The placed
  buildings (built after the pack's, `openBase` > 0) get no balcony doors and no cuts: the balcony job plans only the
  pack's buildings (`balcHere` in buildingsM5.ts). Pointed out by the doors session.
- Shots `l1` (per bay, balusters) and `l2` (whole wall, frameless glass): the holes, ceilings, sides, back walls with
  windows and the sliding doors read from the street. Wrong: **the wall AC units (acUnits.ts, another session's)
  stay on the old wall line and float in front of a loggia** (l2); they need to skip the cut bays. The "on the
  balcony" views of the tool stand 0.12 m out (the ledge), so the inside of a loggia was not shot from within.

## Open

- AC units over loggias (above).
- The authored buildings (HeroSpec balconies) still draw their own (src/gen/hero/build.ts); bringing them onto this
  renderer is next.


## The selection moved to Rust in a worker (12 Dec, late)

Kobina: "if anything contributing to this code that can't be moved to rust/wasm let's do it". What ran on the main
thread was the choice of lists: every camera move of 8 m or view change walked every loaded balcony's index and copied
the chosen runs in JavaScript. Now:

- `wasm/accra-gen/src/balcony_select.rs` (`BalconySelect`, one test) holds the loaded chunks' parts and does the choice:
  range, viewCull's `keeps` (ported, the same numbers: `ViewCull.pack`), the fine range and the cards beyond it, the
  copy into one output with each mesh's region at a fixed place.
- `src/workers/balcony.worker.ts` runs it; `src/render/balconyWire.ts` is the messages. A chunk's parts go from the
  generation worker through the page to it untouched (transferred: `buildingDetailLayer` counts their bytes first).
- The page (`src/render/balconies.ts`) keeps two buffers, sends the free one with the camera and view, and points the
  meshes' attributes at the answer's regions; over a cap, both grow by half and it asks again. It holds no balcony.
- `Balconies.near(x, y, r)` asks the worker for the balconies round a place (the look tool uses it).

Measured at Ultra, 1280x720, a refresh forced 120 to 300 times at each pose (`balmain.mjs` in the scratchpad), the
balconies and parts shown the same before and after (220/5192, 89/1688, 218/4479):

| Pose | Main thread a refresh, before | after | worker a refresh |
|---|---|---|---|
| legon-street | 0.185 ms (worst 2.40) | 0.035 ms (worst 0.31) | 0.095 ms |
| nima-street | 0.085 ms (worst 2.21) | 0.040 ms (worst 0.15) | 0.115 ms |
| legon-60m | 0.160 ms (worst 2.57) | 0.040 ms (worst 0.08) | 0.160 ms |

What is left on the main thread: posting the request, pointing six attributes at the answer, and three's upload of
the chosen records (bufferSubData) and the draws. A frame's GPU work is unchanged (the same parts). Look check after
the move: `w1` (street round, below, on the deck, mid, far, down 25/60/150, oblique 30) all drawn as before.

Not moved: the planner (`src/gen/balconies.ts`). It already runs in the generation worker, not on the page, and it
leans on the openings' plan (`facadeBays`, `addBalconyDoor`, `planOpenings`, TypeScript the doors session is changing
now); moving it alone would mean crossing into wasm and back for every wall. It goes to Rust with the openings or not
at all.

## What a balcony costs where it fills the view

The doors session measured a porch 5 m away at +1.05 ms and put it on this material's pixels. Taken apart on one page
with the material's variants swapped onto the meshes (7 pairs, Ultra 1920x1080, `balfrag.mjs` in the scratchpad):

| View | as it is | no shadow | colour only (trivial fragment) | trivial, no shadow |
|---|---|---|---|---|
| under a slab, looking up (fills the view, sky behind) | +2.92 | +3.21 | +2.49 | +2.83 |
| from the street at 7 m | +0.96 | +3.55 | +1.80 | +1.69 |
| over the rail | +1.88 | +1.45 | +0.85 | +0.83 |

(against hidden; the machine loaded, so single numbers swing by a millisecond). A fragment that only writes its colour
costs nearly what the material does, and shadows make no difference: what is paid is covering those pixels at all
(the post chain's work on a surface where there was sky or something farther, and the parts' vertices), not the
balcony's shading. A plain material swapped onto these meshes draws nothing where they stand (it does not place the
instances), which is why it measured +0.04.

## The parts material made cheaper (12-13 Dec, with the doors session)

The doors session (asked by Kobina to cut porches' 1 ms) bisected the material on a loaded machine: the sky light (IBL)
the dearest piece, then bLook. Tried as live variants on one page, at their pose (Ultra 1080p, 8048,2645 at 1.7 m,
porches only, 7 pairs against hidden):

| Variant | porch | street 7 m |
|---|---|---|
| as it was | +1.04 | +1.00 |
| bHash without sin (Dave Hoskins' hash12) | +0.87 | +0.88 |
| one sky-light lookup for rough, non-metal parts (specular = irradiance / PI) | +1.14 | +1.83 |
| both | +0.89 | +0.77 |

Kept: the hash (0.15 to 0.2 ms less, the look the same: noise of the same scale). Not kept: the one-lookup sky light
(no gain, and it would change the look). After it, at the porch pose (9 pairs): as it is +0.84, bLook taken out +0.58,
a fragment that only writes its colour +0.73 and +1.61 (the same variant twice: the noise is half a millisecond). So
what a porch still costs is covering those pixels, not shading them.

Fixed in passing: on level faces (floors, slab tops, porch floors) the weathering noise was laid in the wall's plane
(x + z, y), which on a level face is one line, so it ran in diagonal stripes; it now uses the ground's plane there.
Shots h2 (porch floor below, down 25 m) and h3 (deck along, down 25, oblique; steel bars rusted at age 1): no stripes.

## Balconies over carports (13 Dec, the doors session's check)

Carports now stand along a house's side wall, 0.5 m out, roofs 2.3 to 3.55 m up (src/gen/carports.ts), so a
first-floor balcony on that wall can come down on one. The planner (`put` in src/gen/balconies.ts) asks the doors
session's `yard().placed_hits` with the balcony's footprint (each wall segment out by its depth, `onCarport`), and on a
hit makes that first-floor balcony a juliet: 0.4 m out it clears a carport 0.5 m from the wall, and it keeps its door
(the shells' job, which plans the doors, places no carports, so dropping the balcony would leave a door over nothing).
A loggia goes into the wall and is left alone; a juliet gets no columns. Only with carports on (Quality.carports, 0 on
every preset for now); the check is one wasm call per first-floor balcony then.

Checked at Legon with balconies on every side and carports on everywhere: 19 of 402 first-floor balconies became
juliets (none with carports off). Shots cj2 (8063.8,2728.2: street, mid, oblique 30 m): the juliet over the cantilever
carport, its roof clear below the rail, nothing through anything.
